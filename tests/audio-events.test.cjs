const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { parseLevel } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Level.js'));
const { Session } = require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, 'Session.js'));
const config = limit => parseLevel({id:1,type:2,version:2,bubbleSize:1,timeLimit:limit,positions:[
    {id:0,type:1,x:-300,y:0,queue:[[1,1]]}, {id:1,type:1,x:300,y:0,queue:[[1]]},
    {id:2,type:1,x:0,y:-350,queue:[[2,2,2]]},
]});

test('countdown sound crosses 30 once, respects pause/start and re-arms on restart', () => {
    const s = new Session(config(60)); let warnings = 0, selections = 0;
    s.onCountdown = () => warnings++; s.onSelect = () => selections++;
    s.advance(31); assert.equal(warnings,0);
    s.select(); assert.equal(selections,1);
    s.pause(true); s.select(); s.advance(31); assert.equal(warnings,0); assert.equal(selections,1);
    s.pause(false); s.advance(29.9); assert.equal(warnings,0);
    s.advance(.1); assert.equal(warnings,1);
    s.advance(1); s.advance(1); assert.equal(warnings,1);
    assert.ok(s.restart()); s.select(); s.advance(30); assert.equal(warnings,2);
    s.close(); s.select(); s.advance(100); assert.equal(warnings,2); assert.equal(selections,2);
    const short = new Session(config(30)); short.onCountdown = () => warnings++;
    short.select(); short.advance(.1); assert.equal(warnings,2,'Unity only warns when crossing from above 30');
});

test('landing sound fires on actual arrival, including cancel return, and selection survives new boards', () => {
    const s = new Session(config(180)); let selects = 0, lands = 0;
    s.onSelect = () => selects++;
    let b = s.board; b.onLand = () => lands++;
    const id = b.bubbles[1].front[0], origin = b.slot(b.bubbles[1],0);
    assert.equal(b.begin(-1,7,origin),false); assert.equal(selects,0);
    assert.ok(b.begin(id,7,origin)); assert.equal(selects,1);
    b.dragTo(7,{x:600,y:800}); assert.equal(b.drop(7,{x:600,y:800}),false);
    assert.equal(lands,0,'release is not an arrival');
    while(b.moves.length)b.advance(1/60);
    assert.equal(lands,1);
    assert.ok(b.clickMove(id,0,b.bubbles[0].center)); assert.equal(selects,2); assert.equal(lands,1);
    while(b.moves.length)b.advance(1/60);
    assert.equal(lands,2); assert.ok(b.merges.some(g=>g.bubble===0));
    b.advance(2); assert.equal(lands,2,'idle/render frames must not replay landing');
    assert.ok(s.restart()); b=s.board;
    assert.ok(b.begin(b.bubbles[1].front[0],9,b.bubbles[1].center)); assert.equal(selects,3);
});
