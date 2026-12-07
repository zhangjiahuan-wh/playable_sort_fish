const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const build=process.env.BUBBLE_SORT_TEST_BUILD;
const {Board}=require(path.join(build,'Board.js')),{parseLevel}=require(path.join(build,'Level.js'));
const {BubbleFilm,FilmShaderData,maximumSmallDent,compressionAreaScale}=require(path.join(build,'BubbleFilm.js'));
function board(count=2){return new Board(parseLevel({id:1,type:2,version:2,bubbleSize:1,positions:Array.from({length:count},(_,id)=>({id,type:1,x:id*340,y:0,queue:[[1,2]]}))}));}
function hold(b){const id=b.bubbles[0].front[0];assert.ok(b.begin(id,1,b.slot(b.bubbles[0],0)));return id;}
function at(b,x,y=0){b.drag.position={x,y};b.field.update(b);}
test('entry squeezes before joining, exit neck follows history, return resets extraction with subpixel tolerance',()=>{
 const b=board(),id=hold(b);at(b,-300);assert.equal(b.field.contactPhase(id,0),'separate');
 at(b,-180);assert.equal(b.field.contactPhase(id,0),'compressing');assert.equal(b.field.small.length,1);assert.equal(b.field.large[0].actors[0].kind,'dent');assert.ok(b.field.small[0].compressionScale>1);
 at(b,-153);assert.equal(b.field.contactPhase(id,0),'inside');assert.equal(b.field.small.length,0);
 at(b,-170);assert.equal(b.field.contactPhase(id,0),'extracting');const wide=b.field.contacts.get(id).blend;
 at(b,-220);assert.ok(b.field.contacts.get(id).blend<wide);at(b,-219.95);assert.equal(b.field.contactPhase(id,0),'extracting');at(b,-219.8);assert.equal(b.field.contactPhase(id,0),'compressing');
 at(b,-150);at(b,-267);assert.equal(b.field.contactPhase(id,0),'separate');assert.equal(b.field.small.length,1);
});
test('capacity does not change membrane ownership; visibility, depth and conveyor generation reset pair history',()=>{
 const b=board(),id=hold(b),other=b.bubbles[1];other.front.push(999);at(b,340);assert.equal(b.field.contacts.get(id).owner,1);at(b,510);assert.equal(b.field.contactPhase(id,1),'extracting');other.generation++;b.field.update(b);assert.equal(b.field.contactPhase(id,1),'compressing');
 at(b,340);at(b,510);other.depth++;b.field.update(b);assert.equal(b.field.contactPhase(id,1),'compressing');at(b,340);other.visible=false;b.field.update(b);assert.equal(b.field.contactPhase(id,1),'separate');
});
test('visual drop receives a connected extraction cap but rejects detached neck and full targets',()=>{
 const b=board();hold(b);at(b,-170);assert.equal(b.field.visualDrop(b,{x:-170,y:0}),0);
 b.fishes.set(98,{id:98,species:1,slot:0});b.fishes.set(99,{id:99,species:2,slot:2});b.bubbles[0].front.push(98,99);assert.equal(b.field.visualDrop(b,{x:-170,y:0}),-1);b.bubbles[0].front.splice(-2);
 at(b,-250);assert.equal(b.field.visualDrop(b,{x:-250,y:0}),-1);
});
test('Unity dense-board fixture retains 127 neighbours and packs actors across texture rows',()=>{
 const b=board(128);for(let i=1;i<128;i++)b.bubbles[i].center={x:340,y:0};hold(b);at(b,170);
 const film=b.field.large[0];assert.equal(film.neighbours.length,127);assert.equal(film.actors[0].kind,'satellite');const data=new FilmShaderData();data.pack(film,32);assert.ok(data.height>1);assert.equal(data.pixels[3],Math.fround(film.actors[0].blend));
 for(let i=0;i<127;i++)assert.equal(data.pixels[(film.actors.length*2+i)*4],340);
});
test('129 simultaneous contacts survive packing, shrink and tiny position updates without a four-actor limit',()=>{
 const f=new BubbleFilm();for(let i=0;i<129;i++)f.actors.push({kind:['satellite','compression','dent'][i%3],center:{x:i,y:-i},axis:{x:1,y:0},radius:68,blend:20,depth:4,inset:60,compensation:3,areaScale:1.1});
 for(let i=0;i<130;i++)f.neighbours.push({center:{x:i,y:20},radius:154});
 const d=new FilmShaderData();d.pack(f,32);assert.ok(d.height>1);assert.equal(d.pixels[128*8],128);assert.equal(d.pixels[128*8+3],-2);const pixels=d.pixels;d.pack(f,32);assert.equal(d.changed,false);
 f.actors[0].center.x=.000001;d.pack(f,32);assert.equal(d.changed,true);assert.ok(d.pixels[0]>0);f.actors=[];f.neighbours=[];d.pack(f,32);assert.equal(d.pixels,pixels);
 assert.throws(()=>{const e=new FilmShaderData();f.neighbours=Array.from({length:17},()=>({center:{x:0,y:0},radius:154}));e.pack(f,4);},/capacity/);
});
test('64-direction small-film area stays constant under multiple directional squeezes',()=>{
 const r=68,max=maximumSmallDent(r,104,76),contacts=[0,Math.PI*.7,Math.PI*1.3].map(a=>({axis:{x:Math.cos(a),y:Math.sin(a)},depth:max*.8}));const scale=compressionAreaScale(r,contacts,max);assert.ok(scale>1&&scale<2);
 const f=new BubbleFilm();f.radius=r;f.smallRadius=r;f.fishWidth=104;f.fishHeight=76;f.compressionScale=scale;f.actors=contacts.map(c=>({kind:'compression',center:{x:0,y:0},radius:0,blend:0,inset:0,compensation:0,areaScale:1,...c}));
 let area=0;for(let i=0;i<64;i++){let lo=0,hi=150,a=i*Math.PI/32;for(let j=0;j<30;j++){const mid=(lo+hi)*.5;if(f.distance({x:Math.cos(a)*mid,y:Math.sin(a)*mid})<=0)lo=mid;else hi=mid;}area+=lo*lo;}assert.ok(Math.abs(area/64-r*r)<.0001);
});
test('pickup adds no pressure; pushing a held fish moves neighbours inside their own slot sectors',()=>{
 const b=board(),bubble=b.bubbles[0],held=hold(b),other=bubble.front[0];
 const anchor=b.slot(bubble,b.fishes.get(other).slot),atPickup=b.poses().find(p=>p.id===other);assert.equal(atPickup.x,anchor.x);assert.equal(atPickup.y,anchor.y);
 at(b,anchor.x,anchor.y);const moved=b.poses().find(p=>p.id===other);assert.ok(Math.hypot(moved.x-anchor.x,moved.y-anchor.y)>5);
 const x=moved.x-bubble.center.x,y=moved.y-bubble.center.y;assert.equal(y>=Math.abs(x)/Math.sqrt(3)?0:x<=0?1:2,b.fishes.get(other).slot);
 assert.equal(b.fishes.get(held).eliminated,false);at(b,-400);const restored=b.poses().find(p=>p.id===other);assert.equal(restored.x,anchor.x);assert.equal(restored.y,anchor.y);
});
