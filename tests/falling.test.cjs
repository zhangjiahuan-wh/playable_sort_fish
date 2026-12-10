const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseLevel } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Level.js'));
const { selectLevel } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'LevelCatalog.js'));
const { Board, capacity } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Board.js'));
const { Session } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Session.js'));
const { findGuideMove, guideMoveCurrent } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Guide.js'));
const { FALLING_OPERATION_BOUNDS } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Falling.js'));
const raw = JSON.parse(fs.readFileSync('assets/resources/levels/lv_10_f.json', 'utf8'));
const config = bubbles => ({ id: 10, type: 1, version: 1, bubbleSize: 1.2, bubbles: bubbles.map(fishes => ({type:1,fishes})) });
function tick(board, seconds) { for (let t = 0; t < seconds - 1e-6; t += 1/60) board.advance(1/60); }
function settleActions(board, fallingTime = 1/60) { for (let n=0; n<1200 && !board.stable; n++) board.advance(1/60, fallingTime); assert.ok(board.stable); }
function conserved(board) {
    const ids = board.bubbles.flatMap(b => b.front).concat(board.merges.flatMap(g=>g.fishes), board.drag ? [board.drag.fish] : [], [...board.fishes.values()].filter(f=>f.eliminated).map(f=>f.id));
    assert.equal(ids.length, board.total); assert.equal(new Set(ids).size, board.total);
    for (const b of board.bubbles) assert.ok(board.occupied(b) <= capacity(b));
}

test('the 17 imported falling levels retain source data and use available fish species', () => {
    const manifest = JSON.parse(fs.readFileSync('tests/fixtures/gameplay1-import.json', 'utf8'));
    const { createHash } = require('node:crypto');
    assert.deepEqual(manifest.map(entry => entry.id), [9,10,11,15,16,21,22,26,27,31,32,36,37,41,42,46,47]);
    for (const entry of manifest) {
        assert.equal(selectLevel({levelId:entry.id},3).path, entry.path);
        const bytes = fs.readFileSync(`assets/resources/${entry.path}.json`);
        assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, entry.source);
        const data = JSON.parse(bytes), before = JSON.stringify(data), level = parseLevel(data), board = new Board(level);
        assert.equal(level.id, entry.id); assert.equal(level.type, 1); assert.equal(level.version, entry.version);
        assert.equal(level.bubbleSize, entry.bubbleSize); assert.equal(board.total, entry.total);
        assert.equal(board.bubbles.length, entry.bubbles); assert.equal(board.falling.pending, entry.bubbles);
        assert.deepEqual(level.positions.map(p => p.queue[0]), data.bubbles.map(b => b.fishes));
        const counts = new Map();
        for (const fish of board.fishes.values()) counts.set(fish.species, (counts.get(fish.species) || 0) + 1);
        assert.equal(counts.size, entry.species);
        for (const [species, count] of counts) {
            assert.ok(species >= 1 && species <= 20, `level ${entry.id}: fish ${species}`);
            assert.equal(count % 3, 0);
            for (const ext of ['json', 'png']) assert.ok(fs.existsSync(`assets/resources/unity/motion/fish-${species}.${ext}`));
        }
        tick(board, 10); conserved(board); assert.equal(board.won, false); assert.equal(board.deadlocked, false);
        assert.equal(JSON.stringify(data), before);
    }
});

test('falling JSON preserves level 10 queue, 60 fish and source data; rejects mixed formats', () => {
    const before=JSON.stringify(raw), level=parseLevel(raw), board=new Board(level);
    assert.deepEqual(selectLevel({levelId:10},3),{kind:'resource',path:'levels/lv_10_f'});
    assert.equal(level.type,1); assert.equal(board.total,60); assert.equal(board.bubbles.length,28);
    assert.equal(new Set([...board.fishes.values()].map(f=>f.species)).size,20);
    assert.equal(board.falling.pending,28); assert.equal(board.bubbles.filter(b=>b.visible).length,0);
    assert.deepEqual(level.positions.map(p=>p.queue[0]),raw.bubbles.map(b=>b.fishes));
    tick(board,10); conserved(board); assert.equal(JSON.stringify(raw),before);
    for(const change of [d=>d.positions=[],d=>d.layout={},d=>d.conveyors=[],d=>d.version=2,d=>d.bubbles[0].layers=[],d=>d.bubbles[0].fishes=[0],d=>d.bubbles[0].type=3,d=>d.bubbles[0].fishes=[1,2,3,4]]) {
        const invalid=structuredClone(raw);change(invalid);assert.throws(()=>parseLevel(invalid));
    }
    assert.equal(parseLevel({id:1,type:1,bubbles:[]}).bubbleSize,1);
});

test('supply drops from the top, collides with walls and other bubbles, blocks and resumes', () => {
    const board = new Board(parseLevel(raw));
    board.advance(1/60);
    assert.equal(board.falling.pending,27); assert.ok(board.bubbles[0].center.y>board.falling.entryLineY);
    assert.equal(board.falling.operable(board.bubbles[0]),false,'entering bubbles cannot receive fish');
    const start=board.bubbles[0].center.y;board.advance(.1);assert.ok(board.bubbles[0].center.y<start);
    tick(board,40);
    const pending=board.falling.pending;assert.ok(pending>0,'a full stack retains queued bubbles');
    tick(board,2);assert.equal(board.falling.pending,pending,'blocked time cannot build up a spawn backlog');
    const active=board.bubbles.filter(b=>b.visible);
    for(const b of active) {
        assert.ok(b.center.x-b.radius>=board.falling.wallBounds.left-.1);assert.ok(b.center.x+b.radius<=board.falling.wallBounds.right+.1);
        assert.ok(b.center.y-b.radius>=board.falling.wallBounds.bottom-.1);
        for(const other of active)if(other!==b)assert.ok(Math.hypot(b.center.x-other.center.x,b.center.y-other.center.y)>=b.radius+other.radius-2,'resting bubbles must not interpenetrate');
    }
    // Clear a real pair using the third matching fish, through the normal action API.
    const target=board.bubbles[0],source=active.find(b=>b!==target&&b.front.some(id=>board.fishes.get(id).species===1));
    assert.ok(source);assert.ok(board.clickMove(source.front.find(id=>board.fishes.get(id).species===1),target.id,target.center));
    settleActions(board);tick(board,8);assert.ok(board.falling.pending<pending,'removing a bubble frees room for queued supply');conserved(board);
});

test('the viewport controls entry and the padded wall independently of the operation area', () => {
    const board = new Board(parseLevel(config([[1]])));
    const falling = board.falling, bubble = board.bubbles[0], step = 1 / 120;
    falling.setViewportTop(1280);
    assert.equal(falling.entryLineY, 1280);
    assert.equal(falling.wallBounds.top, 1304);

    board.advance(step);
    assert.ok(bubble.center.y - bubble.radius > falling.entryLineY);
    for (let i = 0; i < 120 && bubble.center.y + bubble.radius > falling.entryLineY; i++) {
        assert.equal(board.target(bubble.center), undefined);
        board.advance(step);
    }
    assert.ok(bubble.center.y + bubble.radius <= falling.entryLineY);
    assert.ok(bubble.center.y + bubble.radius > FALLING_OPERATION_BOUNDS.top);
    assert.equal(board.target(bubble.center), bubble);
    assert.equal(falling.insideOperation({ x: 0, y: FALLING_OPERATION_BOUNDS.top }), false);

    falling.setViewportTop(1170);
    bubble.center.y = falling.wallBounds.top - bubble.radius + 40;
    board.advance(step);
    assert.equal(falling.wallBounds.top, 1194);
    assert.equal(bubble.center.y + bubble.radius, falling.wallBounds.top);
    assert.ok(bubble.center.y + board.field.large[bubble.id].contactRadii[16] <= falling.wallBounds.top + 1e-8);
    assert.equal(board.target(bubble.center), bubble, 'an entered bubble stays eligible when the viewport shrinks');
});

test('entering bubbles supply fish and accept only a return to the reserved slot', () => {
    for (const type of [1, 2]) {
        const data = config([[2, 3], [1]]);
        data.bubbles[1].type = type;
        const board = new Board(parseLevel(data));
        tick(board, 5);
        const [receiver, entering] = board.bubbles;
        const fish = entering.front[0], other = receiver.front[0];
        const slot = board.fishes.get(fish).slot;
        // Hold the source at the entrance while settling transfers so it cannot finish entering mid-test.
        board.falling.bodies[entering.id].entering = true;
        entering.center = { x: -100, y: board.falling.entryLineY - entering.radius + 32 };
        assert.ok(board.pickable(fish));
        assert.equal(board.target(entering.center), undefined);
        assert.equal(board.clickMove(other, entering.id, entering.center), false);
        assert.ok(board.begin(other, 1, board.slot(receiver, 0)));
        board.dragTo(1, entering.center);
        assert.notEqual(board.field.contacts.get(other).owner, entering.id);
        assert.equal(board.drop(1, entering.center), false);
        settleActions(board, 0);
        assert.deepEqual(entering.front, [fish]);

        assert.ok(board.begin(fish, 2, board.slot(entering, slot)));
        board.dragTo(2, { x: entering.center.x, y: entering.center.y - entering.radius - 80 });
        assert.equal(board.occupied(entering), 1, 'the source slot stays reserved while dragging');
        assert.ok(board.drop(2, board.slot(entering, 2)));
        settleActions(board, 0);
        assert.deepEqual(entering.front, [fish]);
        assert.equal(board.fishes.get(fish).slot, slot);
        assert.ok(board.pickable(fish));

        assert.ok(board.begin(fish, 3, board.slot(entering, slot)));
        assert.ok(board.drop(3, receiver.center));
        settleActions(board, 0);
        assert.ok(receiver.front.includes(fish));
        assert.equal(entering.visible, type === 1, 'an emptied small bubble frees the entrance upon transfer');
        conserved(board);
    }
});

test('invalid drop and pause return fish to the moving source; empty source is removed after transfer', () => {
    const session=new Session(parseLevel(config([[1,1],[1],[2,2]]))),board=session.board;
    tick(board,5);const source=board.bubbles[1],id=source.front[0],target=board.bubbles[0];
    assert.ok(board.begin(id,7,source.center));board.dragTo(7,{x:800,y:800});
    assert.equal(board.drop(8,{x:0,y:0}),false);assert.ok(board.drag);
    assert.equal(board.drop(7,{x:800,y:800}),false);settleActions(board);
    assert.ok(source.visible);assert.deepEqual(source.front,[id]);
    assert.ok(board.begin(id,9,source.center));session.pause(true);
    const frozen=board.bubbles.map(b=>({...b.center})),pending=board.falling.pending;
    session.advance(5);assert.deepEqual(board.bubbles.map(b=>b.center),frozen);assert.equal(board.falling.pending,pending);
    session.pause(false);for(let i=0;i<120;i++)session.advance(1/60);
    assert.ok(board.pickable(id));assert.ok(board.clickMove(id,target.id,target.center));settleActions(board);
    assert.equal(source.visible,false);assert.equal(target.visible,false);assert.equal(board.eliminated,3);assert.equal(board.groups,1);conserved(board);
    assert.ok(session.restart());assert.equal(session.board.falling.pending,3);assert.equal(session.board.eliminated,0);
    assert.equal(session.board.total,5);assert.ok(session.started===false);
});

test('small bubbles fall with one fish, can supply large bubbles and cannot receive transfers', () => {
    const data=config([[1,1]]);data.bubbles.push({type:2,fishes:[1]});
    const board=new Board(parseLevel(data));tick(board,5);
    const [large,small]=board.bubbles,id=small.front[0];
    assert.equal(board.clickMove(large.front[0],small.id,small.center),false);
    assert.ok(board.clickMove(id,large.id,large.center));settleActions(board);
    assert.equal(board.eliminated,3);assert.equal(small.visible,false);assert.ok(board.won);conserved(board);
});

test('pending fish prevent early victory; only a stable board without incoming supply can deadlock', () => {
    const session=new Session(parseLevel(config([[1,2,3],[4,5,6]])));
    assert.equal(session.board.deadlocked,false);
    for(let i=0;i<1200 && session.state==='playing';i++)session.advance(1/60);
    assert.equal(session.state,'deadlock');assert.equal(session.board.falling.pending,0);
    const board=new Board(parseLevel(config([[1,1,1],[2,2]])));tick(board,5);
    assert.equal(board.eliminated,3);assert.equal(board.won,false);assert.equal(board.committed,false);
    const final=new Session(parseLevel(config([[1,1],[1]]),1));tick(final.board,4);
    assert.ok(final.board.clickMove(final.board.bubbles[1].front[0],0,final.board.bubbles[0].center));
    while(!final.board.merges.length)final.advance(.01);
    final.elapsed=.999;for(let i=0;i<180;i++)final.advance(1/60);
    assert.equal(final.state,'won');assert.equal(final.board.eliminated,3);
    const full=new Board(parseLevel(config([[1,1,2],[1,2,2]])));tick(full,8);
    assert.equal(full.freeSlots,0);assert.equal(full.deadlocked,true,'scattered triples cannot move on a full board');
});

test('timeout freezes falling supply and bodies; hints wait for settled, operable bubbles', () => {
    const session=new Session(parseLevel(config([[1,1],[1],[2,2]]),1)),board=session.board;
    board.advance(.4);assert.equal(findGuideMove(board),null);
    tick(board,6);const move=findGuideMove(board);assert.ok(move);assert.ok(guideMoveCurrent(board,move));
    board.falling.bodies[move.source].entering=true;assert.equal(guideMoveCurrent(board,move),false);
    board.falling.bodies[move.source].entering=false;
    session.select();session.advance(1);
    assert.equal(session.state,'timeout');
    const centers=board.bubbles.map(b=>({...b.center})),pending=board.falling.pending;
    for(let i=0;i<180;i++)session.advance(1/60);
    assert.deepEqual(board.bubbles.map(b=>b.center),centers);assert.equal(board.falling.pending,pending);
});

test('the supplied 60-fish level can be cleared through accepted transfers while supply continues', () => {
    const session=new Session(parseLevel(raw)),board=session.board;
    for(let frame=0;frame<15000 && session.state==='playing';frame++) {
        if(board.stable) {
            const active=board.bubbles.filter(b=>b.visible&&!b.phase&&board.falling.operable(b));
            const candidates=[];
            for(let species=1;species<=20;species++) {
                const count=b=>b.front.filter(id=>board.fishes.get(id).species===species).length;
                if(active.reduce((n,b)=>n+count(b),0)<3)continue;
                // Gather into a pure large bubble so the solver cannot shuttle fish between mixed bubbles.
                for(const target of active.filter(b=>b.type===1&&count(b)>0&&b.front.length===count(b)&&b.front.length<3))candidates.push({species,target,count:count(target)});
            }
            candidates.sort((a,b)=>b.count-a.count);
            if(candidates.length) {
                const {species,target}=candidates[0],source=active.find(b=>b!==target&&b.front.some(id=>board.fishes.get(id).species===species));
                assert.ok(board.clickMove(source.front.find(id=>board.fishes.get(id).species===species),target.id,target.center));
            }
        }
        session.advance(1/60);
        if(frame%60===0)conserved(board);
    }
    assert.equal(session.state,'won',`state=${session.state}, eliminated=${board.eliminated}, pending=${board.falling.pending}`);
    assert.equal(board.eliminated,60);assert.equal(board.groups,20);assert.equal(board.falling.pending,0);conserved(board);
});
