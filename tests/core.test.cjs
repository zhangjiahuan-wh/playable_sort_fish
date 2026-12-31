const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseLevel } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Level.js'));
const { previewLevelId, selectLevel } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'LevelCatalog.js'));
const { Board, capacity } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Board.js'));
const { Session } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Session.js'));
const { ConveyorPath, distance } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Conveyor.js'));
const demo = JSON.parse(fs.readFileSync('tests/fixtures/board-regression.json', 'utf8'));

test('preview query selects one known ID and cannot replace host data', () => {
    const id = previewLevelId('?foo=1&level=3', 10);
    assert.equal(id, 3);
    assert.equal(selectLevel(undefined, id).path, 'levels/lv_3_f2');
    assert.equal(selectLevel({levelId:24}, id).path, 'levels/lv_24_f2');
    assert.equal(selectLevel({level:demo}, id).json, demo);
    for (const query of ['', '?level=', '?level=03', '?level=3&level=9', '?level=999', '?level=../demo', '?level=constructor'])
        assert.equal(previewLevelId(query, 10), 10);
});

test('built-in level selection keeps inline JSON priority and rejects unknown IDs', () => {
    assert.deepEqual(selectLevel(undefined, 3), {kind:'resource',path:'levels/lv_3_f2'});
    assert.deepEqual(selectLevel({levelId:24}, 3), {kind:'resource',path:'levels/lv_24_f2'});
    assert.deepEqual(selectLevel({levelId:'3'}, 24), {kind:'resource',path:'levels/lv_3_f2'});
    assert.equal(selectLevel({level:demo,levelId:999}, 3).json, demo);
    for (const levelId of [0,999,'../demo','03',true,{},NaN]) assert.throws(()=>selectLevel({levelId},3), /关卡选择无效/);
});

test('all imported C2 levels match the import manifest and have valid rules and animated resources', () => {
    const manifest=JSON.parse(fs.readFileSync('tests/fixtures/gameplay2-import.json','utf8'));
    const {createHash}=require('node:crypto');
    assert.equal(manifest.length,33);
    for(const entry of manifest){
        const request=selectLevel({levelId:entry.id},3); assert.equal(request.path,entry.path);
        assert.deepEqual(selectLevel({levelId:String(entry.id)},3),request);
        const bytes=fs.readFileSync(`assets/resources/${request.path}.json`);
        assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,entry.source);
        const raw=JSON.parse(bytes),before=JSON.stringify(raw),level=parseLevel(raw),board=new Board(level);
        assert.equal(level.id,entry.id);assert.equal(level.type,2);assert.equal(level.version,entry.version);
        assert.equal(board.total,entry.total);assert.equal(board.belts.length,entry.conveyors);
        const counts=new Map();
        for(const f of board.fishes.values())counts.set(f.species,(counts.get(f.species)||0)+1);
        assert.equal(counts.size,entry.species);
        for(const [species,count] of counts){
            assert.equal(count%3,0,`level ${entry.id}: incomplete triple for species ${species}`);
            for(const ext of ['json','png'])assert.ok(fs.existsSync(`assets/resources/unity/motion/fish-${species}.${ext}`),`level ${entry.id}: missing ${species}.${ext}`);
        }
        for(let i=0;i<120;i++)board.advance(1/60);
        conserved(board);assert.equal(board.won,false);assert.equal(board.deadlocked,false);
        assert.equal(JSON.stringify(raw),before);
    }
});

test('imported Unity levels retain legacy shared queues and v2 conveyor content', () => {
    for (const [id, total, species, shared, conveyors] of [[3,60,20,22,0],[24,60,20,0,1]]) {
        const raw = JSON.parse(fs.readFileSync(`assets/resources/levels/lv_${id}_f2.json`, 'utf8'));
        const before = JSON.stringify(raw), level = parseLevel(raw), board = new Board(level);
        assert.equal(level.id,id); assert.equal(board.total,total); assert.equal(level.shared.length,shared);
        assert.equal(level.conveyors.length,conveyors); assert.equal(new Set([...board.fishes.values()].map(f=>f.species)).size,species);
        board.advance(5); conserved(board); assert.equal(JSON.stringify(raw),before);
        assert.equal(board.won,false); assert.equal(board.deadlocked,false);
        const counts = new Map();
        for (const fish of board.fishes.values()) {
            assert.ok(fish.species >= 1 && fish.species <= 20);
            for (const ext of ['png','json']) assert.ok(fs.existsSync(`assets/resources/unity/motion/fish-${fish.species}.${ext}`));
            counts.set(fish.species, (counts.get(fish.species) || 0) + 1);
        }
        for (const count of counts.values()) assert.equal(count % 3, 0, 'each species must form complete triples');
    }
});
function config(front, rear = []) { return { id: 1, type: 2, version: 2, bubbleSize: 1, positions: front.map((q, id) => ({ id, type: 1, x: id * 300 - 300, y: 0, queue: [...(q.length ? [q] : []), ...(rear[id] || [])] })) }; }
function settle(b) { for (let i = 0; i < 2500 && !b.stable; i++) b.advance(1 / 60); assert.ok(b.stable, 'accepted actions must settle'); }
function transfer(b, from, target, index = 0) { const id = b.bubbles[from].front[index]; assert.ok(b.clickMove(id, target, b.bubbles[target].center)); settle(b); return id; }
function conserved(b) {
    const ids = b.bubbles.flatMap(v => [...v.front, ...v.rear.flat()]);
    ids.push(...b.shared.flat(2), ...b.merges.flatMap(g => g.fishes));
    if (b.drag) ids.push(b.drag.fish);
    ids.push(...Array.from(b.fishes.values()).filter(f => f.eliminated).map(f => f.id));
    assert.equal(new Set(ids).size, b.total); assert.equal(ids.length, b.total);
    for (const bubble of b.bubbles) assert.ok(b.occupied(bubble) <= capacity(bubble));
}

test('JSON copied without mutation; malformed or non-gameplay2 config rejected', () => {
    const original = JSON.stringify(demo); const b = new Board(parseLevel(demo)); b.advance(10); assert.equal(JSON.stringify(demo), original); conserved(b);
    for (const mutation of [d => d.type = 1, d => d.version = 3, d => d.bubbleSize = NaN, d => d.positions[0].queue = [[]], d => d.conveyors[0].bubbleIds.push(5), d => d.positions[8].x = 0]) {
        const d = structuredClone(demo); mutation(d); assert.throws(() => parseLevel(d));
    }
    assert.equal(parseLevel({ ...demo, timeLimit: 999 }).timeLimit, 180);
    assert.equal(parseLevel(demo, 15).timeLimit, 15);
    assert.throws(() => parseLevel(demo, NaN));
});
test('front triple only, invalid drops restore original fish; no early refill', () => {
    const b = new Board(parseLevel(config([[1, 1], [1], [2, 3]], [[], [[4]], []])));
    const id = b.bubbles[1].front[0]; b.begin(id, 7, b.bubbles[1].center);
    b.advance(.3); assert.equal(b.bubbles[1].rear.length, 1);
    assert.equal(b.drop(8, b.bubbles[0].center), false); assert.ok(b.drag);
    assert.equal(b.drop(7, { x: 5000, y: 5000 }), false); settle(b);
    assert.equal(b.bubbles[1].front[0], id); assert.equal(b.groups, 0);
    transfer(b, 1, 0); assert.equal(b.eliminated, 3); assert.equal(b.groups, 1);
    assert.equal(b.fishes.get(b.bubbles[1].front[0]).species, 4); conserved(b);
});
test('target capacity and original reservation survive regrab and cancellation', () => {
    const b = new Board(parseLevel(config([[1, 2], [3, 4], []])));
    const id = b.bubbles[0].front[0];
    assert.ok(b.clickMove(id, 1, b.bubbles[1].center));
    assert.equal(b.occupied(b.bubbles[1]), 3); assert.equal(b.occupied(b.bubbles[0]), 2);
    assert.equal(b.clickMove(b.bubbles[0].front[0], 1, b.bubbles[1].center), false);
    const move = b.moves[0]; assert.ok(b.begin(id, 3, move.position)); b.cancel(); settle(b);
    assert.ok(b.bubbles[0].front.includes(id)); conserved(b);
});
test('own position queues stay independent across simultaneous and chained merges', () => {
    const b = new Board(parseLevel(config([[1, 1, 1], [2, 2, 2]], [[[3, 3, 3]], [[4, 4, 4]]])));
    assert.equal(b.groups, 2); b.advance(1.45); assert.equal(b.groups, 4);
    assert.equal(b.eliminated, 0); settle(b); assert.equal(b.eliminated, 12); assert.ok(b.won); conserved(b);
});
test('legacy shared batches are claimed in clear order after native rear layers', () => {
    const raw = { id: 9, type: 2, bubbleSize: 1, bubbles: [{ type: 1, fishes: [1], layers: [[2]] }, { type: 1, fishes: [3] }, { type: 1, fishes: [4] }, { type: 1, fishes: [5] }], layout: { bases: [{ id: 0, x: -300, y: 0 }, { id: 1, x: 300, y: 0 }] } };
    const b = new Board(parseLevel(raw));
    transfer(b, 1, 0); assert.equal(b.fishes.get(b.bubbles[1].front[0]).species, 4);
    transfer(b, 0, 1); transfer(b, 0, 1); assert.equal(b.fishes.get(b.bubbles[0].front[0]).species, 2); conserved(b);
});
test('front deadlock counts hidden conveyor fish and distinguishes vacancies', () => {
    const full = new Board(parseLevel(config([[1, 2, 3], [1, 2, 3]]))); assert.ok(full.deadlocked);
    const vacancy = new Board(parseLevel(config([[1, 2, 3], [1, 2]]))); assert.equal(vacancy.deadlocked, true); assert.equal(vacancy.freeSlots, 1);
    const solvable = new Board(parseLevel(config([[1, 2, 3], [1, 1]]))); assert.equal(solvable.deadlocked, false);
    const rear = new Board(parseLevel(config([[1, 2, 3], []], [[[4]], []]))); assert.equal(rear.deadlocked, false);
    full.bubbles[0].visible = false; assert.equal(full.deadlocked, true);
});
test('arc-length path uses handles, frame partitions preserve belt phase and monotonic acceleration', () => {
    const a = new Board(parseLevel(demo)), b = new Board(parseLevel(demo));
    a.advance(2); for (let i = 0; i < 120; i++) b.advance(1 / 60);
    for (let i = 5; i < 11; i++) assert.ok(distance(a.bubbles[i].center, b.bubbles[i].center) < .001);
    const belt = a.belts[0], first = a.bubbles[5];
    first.front = []; first.rear = []; a.advance(.01); const speed = belt.multiplier; assert.ok(speed > 1);
    first.front = b.bubbles[5].front.slice(); a.advance(.01); assert.equal(belt.multiplier, speed);
    assert.equal(new Board(parseLevel(demo)).belts[0].multiplier, 1);
    assert.ok(belt.path.length > distance(belt.path.points[0], belt.path.points.at(-1)));
    const zero = new ConveyorPath([{ position: {x:0,y:0}, incoming: {x:0,y:0}, outgoing: {x:0,y:0} }, { position: {x:0,y:0}, incoming: {x:0,y:0}, outgoing: {x:0,y:0} }]); assert.deepEqual(zero.sample(10), {x:0,y:0});
});
test('moving targets and hidden returns eventually settle and retain ownership', () => {
    const b = new Board(parseLevel(demo));
    const fish = b.bubbles[0].front[0]; assert.ok(b.clickMove(fish, 5, b.bubbles[5].center));
    settle(b); assert.ok(b.bubbles[5].front.includes(fish)); conserved(b);
    const from = b.bubbles[5].front[0]; assert.ok(b.begin(from, 2, b.slot(b.bubbles[5], b.fishes.get(from).slot)));
    b.advance(32); b.cancel(); settle(b); conserved(b); assert.ok(b.bubbles[5].front.includes(from));
});
test('conveyor merge remains at its exit instead of jumping to the next cycle', () => {
    const raw = structuredClone(demo); raw.positions[5].queue = [[1, 1, 1]];
    const b = new Board(parseLevel(raw)), belt = b.belts[0], group = b.merges.find(g => g.bubble === 5);
    // Crossing the visible exit and loop boundary during fusion must retain the old exit.
    belt.travel = belt.cycle - 1; b.advance(.1);
    assert.ok(group.detached); assert.ok(b.bubbles[5].center.x < -500);
    for (const id of group.fishes) assert.ok(b.poses().find(p => p.id === id).x > 500);
    conserved(b);
});
test('demo is completable without props through every layer and both conveyors', () => {
    const b = new Board(parseLevel(demo));
    for (let species = 1; species <= 7; species++) {
        for (let attempts = 0; attempts < 12000; attempts++) {
            if (Array.from(b.fishes.values()).filter(f => f.species === species).every(f => f.eliminated)) break;
            const host = b.bubbles.find(v => v.type === 1 && v.visible && !v.phase && v.front.some(id => b.fishes.get(id).species === species));
            const target = host && (host.front.filter(id => b.fishes.get(id).species === species).length > 1 || species === 7) ? host : b.bubbles.find(v => v.type === 1 && v.visible && !v.front.length && !v.phase);
            const source = b.bubbles.find(v => v.visible && v !== target && v.front.some(id => b.fishes.get(id).species === species));
            if (target && source && !b.moves.length && !b.drag) {
                const id = source.front.find(id => b.fishes.get(id).species === species);
                b.clickMove(id, target.id, target.center);
            }
            b.advance(1 / 30); conserved(b);
            if (attempts === 11999) assert.fail(`species ${species} failed to complete`);
        }
    }
    settle(b); assert.ok(b.won); assert.equal(b.eliminated, 21);
});
test('time budget starts on selection, pauses, clamps and survives restart; closed never revives', () => {
    const session = new Session(parseLevel(demo)); session.advance(60); assert.equal(session.remaining, 180);
    assert.ok(Math.abs(session.board.belts[0].travel - (60 * 65) % session.board.belts[0].cycle) < .001);
    session.select(); session.advance(25); assert.equal(session.remainingBudget, 155);
    session.pause(true); const phase = session.board.belts[0].travel; session.advance(50); assert.equal(session.remainingBudget, 155); assert.equal(session.board.belts[0].travel, phase);
    session.pause(false); session.restart(); assert.equal(session.remaining, 155);
    session.select(); session.advance(200); assert.equal(session.state, 'timeout'); assert.equal(session.remaining, 0); assert.equal(session.restart(), false);
    session.close(); session.pause(false); assert.equal(session.state, 'closed'); assert.equal(session.restart(), false);
});
test('final committed triple beats deadline; empty board never wins', () => {
    const s = new Session(parseLevel(config([[1, 1], [1]])), .01);
    const id = s.board.bubbles[1].front[0]; s.board.clickMove(id, 0, s.board.bubbles[0].center);
    settle(s.board); s.advance(10); assert.equal(s.state, 'won');
    const empty = new Board(parseLevel(config([[]]))); empty.advance(1); assert.equal(empty.won, false); assert.equal(empty.deadlocked, false);
});
test('third fish still travelling at expiry settles without changing timeout into victory', () => {
    const s = new Session(parseLevel(config([[1, 1], [1]])), .01);
    s.board.clickMove(s.board.bubbles[1].front[0], 0, s.board.bubbles[0].center);
    s.advance(.02); assert.equal(s.state, 'timeout');
    for (let i = 0; i < 150; i++) s.advance(1 / 30);
    assert.ok(s.board.stable); assert.equal(s.state, 'timeout'); assert.equal(s.remaining, 0);
});

test('original fusion and rear reveal boundaries prevent early chained elimination', () => {
    const b = new Board(parseLevel(config([[1,1,1]], [[[2,2,2]]])));
    b.advance(.49); assert.equal(b.bubbles[0].phase,1); assert.equal(b.bubbles[0].rear.length,1);
    b.advance(.02); assert.equal(b.bubbles[0].phase,0); assert.equal(b.bubbles[0].front.length,3);
    assert.ok(b.bubbles[0].reveal>.8); b.advance(.7); assert.equal(b.groups,1);
    b.advance(.2); assert.equal(b.groups,2); settle(b); assert.equal(b.eliminated,6);
});
test('original HUD flight reaches exact target, staggers three arrivals and clamps lower bend', () => {
    const { mergeFlight } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD,'UnityCurves.js'));
    const from={x:300,y:-900},target={x:-114.5,y:1112};
    const duration=mergeFlight(from,target,0,0).duration;
    assert.deepEqual({x:mergeFlight(from,target,0,0).x,y:mergeFlight(from,target,0,0).y},from);
    assert.equal(mergeFlight(from,target,0,duration-.04).arrived,false);
    assert.equal(mergeFlight(from,target,1,duration-.04).arrived,true);
    assert.equal(mergeFlight(from,target,2,duration-.1).arrived,true);
    for(let i=0;i<3;i++){const end=mergeFlight(from,target,i,duration);assert.equal(end.x,target.x);assert.equal(end.y,target.y);for(let t=0;t<=duration;t+=.01)assert.ok(mergeFlight(from,target,i,t).y>=-1170);}
});
test('tall-screen HUD target delays elimination until the fish actually arrive', () => {
    const { mergeFlight } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD,'UnityCurves.js'));
    const b = new Board(parseLevel(config([[1,1,1]])));
    b.fishHud.y += 600;
    b.advance(.01);
    const merge = b.merges[0];
    const oldArrival = .5 + mergeFlight(merge.center,{x:-114.5,y:1112},0,0).duration;
    const newArrival = .5 + mergeFlight(merge.center,b.fishHud,0,0).duration;
    b.advance(oldArrival);
    assert.equal(b.eliminated,0); assert.equal(b.won,false);
    b.advance(newArrival-oldArrival+.04);
    assert.equal(b.eliminated,3); assert.equal(b.won,true);
    const other = new Board(parseLevel(config([[1,1,1]])));
    assert.deepEqual(other.fishHud,{x:-114.5,y:1112});
});

test('management records match every runtime level and the Inspector choices', () => {
    const { LEVEL_PATHS } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'LevelCatalog.js'));
    const records = require('../AiHelper/levels.json');
    const ids = Object.keys(LEVEL_PATHS);
    assert.deepEqual(Object.keys(records), ids);
    const inspector = fs.readFileSync('assets/scripts/Playable.ts', 'utf8');
    const choices = Array.from(inspector.matchAll(/'Level (\d+)( · 下落玩法)?': (\d+)/g));
    assert.deepEqual(choices.map(m => m[3]), ids);
    for (const [, id, falling, value] of choices) {
        assert.equal(id, value);
        const level = JSON.parse(fs.readFileSync('assets/resources/' + LEVEL_PATHS[id] + '.json'));
        assert.equal(level.id, Number(id));
        assert.equal(level.type, falling ? 1 : 2);
        assert.ok(records[id].status);
    }
});
