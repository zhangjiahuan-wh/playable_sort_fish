const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {Board} = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Board.js'));
const {parseLevel} = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Level.js'));
const {FishGuide,findGuideMove,guideMoveCurrent} = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Guide.js'));
const board = (front, rear=[]) => new Board(parseLevel({id:1,type:2,version:2,bubbleSize:1,positions:front.map((q,id)=>({id,type:1,x:id*300-300,y:0,queue:[...(q.length?[q]:[]),...(rear[id]||[])]}))}));
const settle = b => {for(let i=0;i<2500&&!b.stable;i++) b.advance(1/60);assert.ok(b.stable);};

test('guide chooses a visible pair and third fish; following it really eliminates three',()=>{
 const b=board([[1,1],[2,1],[3]]),before=b.revision,m=findGuideMove(b);
 assert.equal(m.target,0);assert.equal(m.source,1);assert.equal(b.fishes.get(m.fish).species,1);
 assert.equal(b.revision,before);assert.ok(guideMoveCurrent(b,m));
 assert.ok(b.clickMove(m.fish,m.target,b.slot(b.bubbles[m.target],m.slot)));settle(b);assert.equal(b.eliminated,3);
});

test('guide excludes hidden rear fish, hidden bubbles and changing boards',()=>{
 const b=board([[1,1],[2],[3]],[[],[[1]],[]]);assert.equal(findGuideMove(b),null);
 const c=board([[1,1],[1],[2]]);c.bubbles[1].visible=false;assert.equal(findGuideMove(c),null);
 c.bubbles[1].visible=true;const m=findGuideMove(c);c.bubbles[1].generation++;assert.equal(guideMoveCurrent(c,m),false);
 c.bubbles[1].reveal=.2;assert.equal(findGuideMove(c),null);c.bubbles[1].reveal=0;
 c.begin(c.bubbles[1].front[0],7,c.bubbles[1].center);assert.equal(findGuideMove(c),null);
 c.cancel();assert.equal(findGuideMove(c),null);settle(c);assert.ok(findGuideMove(c));
});

test('scattered triples, mixed targets and small targets do not offer a multi-move hint',()=>{
 for (const front of [[[1],[1],[1],[2,3]],[[1,2],[1,3],[1,4],[]],[[1,2],[1,3],[1,4]]]) {
  const b=board(front),g=new FishGuide();assert.equal(findGuideMove(b),null);g.tick(20,b,true,false);assert.equal(g.move,null);
 }
 const b=board([[1,1],[1]]);b.bubbles[0].type=2;assert.equal(findGuideMove(b),null);
});

test('conveyor bubbles are excluded as both source and destination, including belt zero or stopped belts',()=>{
 for (const index of [0,1]) {
  const b=board([[1,1],[1]]),old=findGuideMove(b);b.bubbles[index].conveyor=0;
  assert.equal(findGuideMove(b),null);assert.equal(guideMoveCurrent(b,old),false);
  const g=new FishGuide();g.tick(20,b,true,false);assert.equal(g.move,null);
 }
 const b=board([[1,1],[1],[1]]);b.bubbles[1].conveyor=0;assert.equal(findGuideMove(b).source,2);
 const c=board([[1,1],[1,1],[1]]);c.bubbles[0].conveyor=0;assert.equal(findGuideMove(c).target,1);
});

test('startup and restart prompt immediately; idle waits 10s and held pointers, pause and endings suppress the hand',()=>{
 const b=board([[1,1],[1],[2]]),g=new FishGuide();
 g.tick(0,b,false,false);assert.equal(g.move,null);g.tick(0,b,true,false);assert.ok(g.move);
 g.tick(.5,b,true,false);assert.equal(g.animationTime,.5);
 g.activity();assert.equal(g.move,null);g.tick(9.99,b,true,false);assert.equal(g.move,null);g.tick(.02,b,true,false);assert.ok(g.move);
 g.tick(20,b,true,true);assert.equal(g.move,null);g.tick(9,b,true,false);assert.equal(g.move,null);
 g.tick(100,b,false,false);assert.equal(g.move,null);g.tick(1.01,b,true,false);assert.ok(g.move);
 g.tick(0,b,false,false);assert.equal(g.move,null);g.reset();g.tick(0,b,true,false);assert.ok(g.move);
});

test('busy boards retry when stable and generation changes invalidate stale paths',()=>{
 const b=board([[1,1],[1],[2]]),g=new FishGuide();b.bubbles[0].reveal=.2;
 g.tick(0,b,true,false);assert.equal(g.move,null);b.bubbles[0].reveal=0;g.tick(.01,b,true,false);assert.ok(g.move);
 const old=g.move;b.bubbles[old.source].generation++;g.tick(.01,b,true,false);assert.notEqual(g.move,old);assert.equal(g.animationTime,0);
 b.bubbles[old.source].visible=false;g.tick(.01,b,true,false);assert.equal(g.move,null);
});


test('guide skips fixed fish outside the visible play area',()=>{
 const b=board([[1,1],[1],[1]]),inView=p=>p.x<200;
 const m=findGuideMove(b,inView);assert.equal(m.source,1);
 b.bubbles[1].center.x=900;assert.equal(guideMoveCurrent(b,m,inView),false);
 assert.equal(findGuideMove(b,inView),null);
 b.bubbles[2].center.x=100;assert.equal(findGuideMove(b,inView).source,2);
});


test('interaction before startup is ready waits the full idle interval',()=>{
 const b=board([[1,1],[1],[2]]),g=new FishGuide();
 b.bubbles[0].reveal=.2;g.tick(0,b,true,false);assert.equal(g.move,null);g.activity();b.bubbles[0].reveal=0;
 g.tick(9.99,b,true,false);assert.equal(g.move,null);g.tick(.02,b,true,false);assert.ok(g.move);
});

test('configured guide delay applies on startup, activity and restart without counting pause', () => {
    const b = board([[1,1],[2,1],[3]]), guide = new FishGuide();
    guide.configure(false, 4);
    for (const prepare of [() => {}, () => guide.activity(), () => guide.reset()]) {
        prepare();
        guide.tick(3, b, true, false);
        guide.tick(10, b, false, false);
        assert.equal(guide.move, null);
        guide.tick(1, b, true, false);
        assert.ok(guide.move);
    }
    guide.configure(true, 20);
    guide.tick(0, b, true, false);
    assert.ok(guide.move);
});
