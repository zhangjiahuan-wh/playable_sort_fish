const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const core = name => require(path.join(process.env.BUBBLE_SORT_TEST_BUILD, name+'.js'));
const { ImpactMotion, FallingMembrane } = core('FallingMotion');
const { BubbleFilm, FilmShaderData, contourRadius } = core('BubbleFilm');
const { Board } = core('Board');
const { Session } = core('Session');
const { parseLevel } = core('Level');
const bounds={left:-540,right:540,bottom:-1000,top:950};
const config=()=>parseLevel({id:10,type:1,version:1,bubbleSize:1.2,bubbles:[[1,1],[1],[2,2]].map(fishes=>({type:1,fishes}))});
const tick=(board,time)=>{for(let i=0;i<Math.round(time*120);i++)board.advance(1/120);};
const area=r=>r.reduce((a,v,i)=>a+v*r[(i+1)%r.length],0)*Math.PI/r.length;
const near=(actual,expected,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<=epsilon,`${actual} != ${expected}`);

test('V1 impact matches analytic source first peak, axis symmetry, damping and frame partitions',()=>{
    const a=new ImpactMotion(),b=new ImpactMotion(),reversed=new ImpactMotion();
    a.start({x:1,y:0},.06);b.start({x:1,y:0},.06);reversed.start({x:-1,y:0},.06);
    const omega=2*Math.PI*3,peakTime=Math.acos(.3)/(omega*Math.sqrt(1-.3**2));
    a.advance(peakTime,180);for(let i=0;i<12;i++)b.advance(peakTime/12,180);reversed.advance(peakTime,180);
    near(a.ellipse.compression,.06);near(a.ellipse.compression,b.ellipse.compression);near(a.ellipse.axis.x,1);near(reversed.ellipse.compression,.06);
    a.advance(.14,180);assert.ok(a.ellipse.axis.x<0,'the long and short axes must exchange after a half-cycle');
    for(let i=0;i<600;i++)a.advance(1/120,180);assert.equal(a.active,false);
    const vertical=new ImpactMotion();vertical.start({x:0,y:1},.05);vertical.advance(peakTime,180);near(vertical.ellipse.axis.x,-1);
    const flood=new ImpactMotion();for(let i=0;i<500;i++){flood.start({x:1,y:1},.45);flood.advance(1/120,180);assert.ok(flood.ellipse.compression<.6);}
});

test('V1 soft contact restores area, shares curved faces and caches unchanged shapes',()=>{
    const membrane=new FallingMembrane(),bodies=[{id:0,center:{x:-90,y:0},radius:100,entering:false},{id:1,center:{x:90,y:0},radius:100,entering:false}];
    membrane.rebuild(bodies,bounds);const [a,b]=[membrane.contours.get(0),membrane.contours.get(1)];
    near(a.contact[0],90);near(b.contact[32],90);assert.ok(a.contact[32]>100,'unconstrained side must recover lost area');
    assert.ok(area(a.recovered)/(Math.PI*10000)>.99);assert.ok(area(a.recovered)/(Math.PI*10000)<1);
    membrane.rebuild(bodies,bounds);assert.equal(membrane.builds,0);
    const unequal=[{id:0,center:{x:0,y:0},radius:140,entering:false},{id:1,center:{x:190,y:0},radius:80,entering:false}];
    membrane.rebuild(unequal,bounds);const large=membrane.contours.get(0),small=membrane.contours.get(1);
    assert.ok(large.boundaries[0].curved);assert.equal(large.boundaries[0].inside,!small.boundaries[0].inside);
    near(large.boundaries[0].arcRadius,small.boundaries[0].arcRadius);
    near(large.boundaries[0].arc.x,190+small.boundaries[0].arc.x);
    for(const c of [large,small])for(const r of c.radii)assert.ok(Number.isFinite(r)&&r>0);
    membrane.rebuild([],bounds);assert.equal(membrane.contours.size,0);
});

test('impact keeps free ellipse area, clips at walls and leaves contact geometry unchanged',()=>{
    const impact=new ImpactMotion(),membrane=new FallingMembrane();impact.start({x:1,y:0},.06);impact.advance(.07,100);
    const body={id:0,center:{x:0,y:0},radius:100,entering:false,impact};
    membrane.rebuild([body],bounds);const c=membrane.contours.get(0);
    for(const r of c.contact)near(r,100);
    near(c.radii[0]*c.radii[16],10000);assert.ok(Math.abs(area(c.radii)/(Math.PI*10000)-1)<.001);
    body.center.y=850;membrane.rebuild([body],bounds);
    c.radii.forEach((r,i)=>assert.ok(body.center.y+Math.sin(i*Math.PI/32)*r<=950+1e-8));
    const film=new BubbleFilm();film.radius=100;film.radii=c.radii;film.contactRadii=c.contact;
    near(film.distance({x:100,y:0},true),0);assert.ok(film.distance({x:100,y:0})>0,'render wobble cannot change logical contact');
    impact.clear();membrane.rebuild([body],bounds);assert.deepEqual([...c.radii],[...c.contact]);
});

test('V1 contour texture uses 64 Y-flipped samples, cap offsets and grows an existing texture safely',()=>{
    const film=new BubbleFilm(),data=new FilmShaderData();
    film.radii=Float64Array.from({length:64},(_,i)=>100+i);data.pack(film,32);const old=data.pixels;
    for(let i=0;i<64;i++)near(data.pixels[i],film.radii[(64-i)%64]);
    near(contourRadius(film.radii,{x:0,y:-1},100),116);
    data.pack(film,32);assert.equal(data.changed,false);
    const cap=Float64Array.from({length:64},(_,i)=>50+i);
    film.actors.push({kind:'satellite',center:{x:100,y:0},axis:{x:0,y:0},radius:50,blend:12,depth:0,inset:0,compensation:0,areaScale:1,radii:cap});
    data.pack(film,32);assert.notEqual(data.pixels,old);assert.ok(data.pixels.length>=8+64*2);
    assert.equal(data.pixels[7],19,'cap begins after two actor texels and sixteen base-shape texels, with +1 sentinel');
    near(data.pixels[8],100);near(data.pixels[72],50);
});

test('native drag softens neighbours with bounded temporary avoidance, then restores the anchored stack',()=>{
    const board=new Board(config());tick(board,6);
    const source=board.bubbles[0],other=board.bubbles[2],id=source.front[0];
    assert.ok(board.begin(id,1,board.slot(source,0)));
    // Enter just the exterior of a neighbour; the drag body must indent both outlines.
    board.dragTo(1,{x:other.center.x+other.radius+40,y:other.center.y});tick(board,.15);
    const offset=board.falling.bodies[other.id].avoidance;
    assert.ok(Math.hypot(offset.x,offset.y)>0);assert.ok(Math.hypot(offset.x,offset.y)<=36+1e-8);
    const c=board.field.membrane.contours.get(other.id);assert.ok(c.contact.some(r=>r<other.radius-1));
    assert.ok(board.field.membrane.contours.get(-id-1).radii.some(r=>r<.76*108*board.level.bubbleSize));
    board.cancel();tick(board,4);assert.equal(board.drag,null);assert.equal(board.moves.length,0);
    assert.deepEqual(board.falling.bodies[other.id].avoidance,{x:0,y:0});assert.ok(source.front.includes(id));
});

test('ordinary V1 pickup has no exterior lobe; exposure grows continuously at the source rim',()=>{
    const board=new Board(config());tick(board,6);const host=board.bubbles[0],id=host.front[0];
    assert.ok(board.begin(id,1,board.slot(host,board.fishes.get(id).slot)));
    assert.equal(board.field.contacts.get(id).weight,0);assert.equal(board.field.large[host.id].actors.length,0);
    const small=.76*108*board.level.bubbleSize,inner=Math.max(host.radius*.52,host.radius-small*.78);
    board.dragTo(1,{x:host.center.x,y:host.center.y+inner+.1});const first=board.field.contacts.get(id).weight;
    board.dragTo(1,{x:host.center.x,y:host.center.y+(host.radius+inner)*.5});const middle=board.field.contacts.get(id).weight;
    assert.ok(first>0&&first<.01);assert.ok(middle>first&&middle<1);
    board.dragTo(1,{x:host.center.x,y:host.center.y+host.radius+1});near(board.field.contacts.get(id).weight,1);
});

test('falling fish stay at normal scale and slot positions through idle periods and pick up without a jump',()=>{
    const session=new Session(config()),board=session.board;tick(board,6);
    const slots=board.bubbles.map(b=>b.front.map(id=>board.slot(b,board.fishes.get(id).slot))),free=board.freeSlots,locked=board.deadlocked;
    for(let i=0;i<2400;i++){
        session.advance(1/120);
        for(const p of board.poses()){
            const slot=board.slot(board.bubbles[p.bubble],board.fishes.get(p.id).slot);
            near(p.scale,1);near(p.x,slot.x);near(p.y,slot.y);
        }
    }
    assert.equal(session.started,false);
    board.bubbles.forEach((b,i)=>b.front.forEach((id,j)=>{const p=board.slot(b,board.fishes.get(id).slot);near(p.x,slots[i][j].x);near(p.y,slots[i][j].y);}));assert.equal(board.freeSlots,free);assert.equal(board.deadlocked,locked);
    const selected=board.poses()[0];assert.ok(board.begin(selected.id,1,selected));near(board.drag.position.x,selected.x);near(board.drag.position.y,selected.y);
    session.pause(true);const centers=board.bubbles.map(b=>({...b.center})),shapes=board.field.large.map(f=>f.radii&&[...f.radii]);session.advance(3);
    assert.deepEqual(board.bubbles.map(b=>b.center),centers);assert.deepEqual(board.field.large.map(f=>f.radii&&[...f.radii]),shapes);
});
