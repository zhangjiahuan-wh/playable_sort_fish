// Creator live preview only; never builds or exports HTML.
const assert=require('node:assert/strict'), fs=require('node:fs');
let pw;try{pw=require('playwright');}catch{pw=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');}
(async()=>{
 const browser=await pw.chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const errors=[],reports=[];fs.mkdirSync('temp/preview',{recursive:true});
 async function open(data, expectHint=true){
  const page=await browser.newPage({viewport:{width:600,height:1000}});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(data=>{window.CustomGameData=data;},data);
  await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');
  await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent,null,{timeout:60000});
  await page.evaluate(()=>{window.subject=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();});
  if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
  await page.waitForTimeout(1100);assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
  if(expectHint) await page.waitForFunction(()=>subject.guideHand?.node.active && subject.guideHand.node.children.some(n=>n.getComponent('UnityMesh')?.geometry.length),null,{timeout:12000});
  else assert.equal(await page.evaluate(()=>{subject.tickGuide(11);return subject.guideHand.node.active;}),false);
  return page;
 }
 try{
  for(const id of [3,24]){
   const page=await open({levelId:id,timeLimit:180});
   const initial=await page.evaluate(()=>{const m=subject.guide.move,b=subject.session.board;return {started:subject.session.started,elapsed:subject.session.elapsed,sourceFixed:b.bubbles[m.source].conveyor===undefined,targetFixed:b.bubbles[m.target].conveyor===undefined,targetCount:b.bubbles[m.target].front.length,species:b.fishes.get(m.fish).species,targetSpecies:b.fishes.get(b.bubbles[m.target].front[0]).species,geometry:subject.guideHand.node.children.some(n=>n.getComponent('UnityMesh')?.geometry.length)};});
   assert.equal(initial.started,false);assert.equal(initial.elapsed,0);assert.equal(initial.sourceFixed,true);assert.equal(initial.targetFixed,true);assert.equal(initial.targetCount,2);assert.equal(initial.species,initial.targetSpecies);assert.ok(initial.geometry);
   await page.evaluate(()=>{subject.guide.animationTime=subject.animations.get('guide-finger').duration+.3;subject.tickGuide(0);});
   await page.screenshot({path:`temp/preview/guide-level-${id}.png`});
   const blank=await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect(),s=Math.min(r.width/1080,r.height/2340);return{x:r.left+r.width/2,y:r.top+r.height/2+850*s};});
   await page.mouse.move(blank.x,blank.y);await page.mouse.down();
   assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
   // A stationary held pointer cannot trigger the 10s hint.
   assert.equal(await page.evaluate(()=>{subject.tickGuide(11);return subject.guideHand.node.active;}),false);
   await page.mouse.up();
   if(id===3){
    await page.waitForTimeout(9200);assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
    await page.waitForFunction(()=>subject.guideHand.node.active,null,{timeout:2500});
   }else{
    await page.evaluate(()=>{subject.guide.tick(9,subject.session.board,true,false);subject.hostPause();});
    const idle=await page.evaluate(()=>subject.guide.idleTime);await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>subject.guide.idleTime),idle);assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
    await page.evaluate(()=>subject.hostResume());await page.waitForFunction(()=>subject.guideHand.node.active,null,{timeout:2500});
   }
   assert.equal(await page.evaluate(()=>subject.session.started),false);
   const points=await page.evaluate(()=>{const m=subject.guide.move,b=subject.session.board,p=subject.painted.get(m.fish),to=b.slot(b.bubbles[m.target],m.slot),r=document.querySelector('#GameCanvas').getBoundingClientRect(),s=Math.min(r.width/1080,r.height/2340),screen=p=>({x:r.left+r.width/2+p.x*s,y:r.top+r.height/2-p.y*s});return {from:screen(p),to:screen(to)};});
   await page.mouse.move(points.from.x,points.from.y);await page.mouse.down();assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
   await page.mouse.move(points.to.x,points.to.y,{steps:16});await page.mouse.up();
   await page.waitForFunction(()=>subject.session.board.eliminated>=3,null,{timeout:15000});
   assert.equal(await page.evaluate(()=>subject.session.started),true);
   await page.evaluate(()=>subject.restart());await page.waitForTimeout(1100);assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
   await page.evaluate(()=>subject.guide.tick(8,subject.session.board,true,false));await page.waitForFunction(()=>subject.guideHand.node.active,null,{timeout:3000});
   assert.equal(await page.evaluate(()=>subject.session.started),false);
   await page.setViewportSize({width:1000,height:600});await page.evaluate(()=>cc.view.setFrameSize(1000,600));
   await page.waitForFunction(()=>{const v=cc.view.getVisibleSize(),f=cc.view.getFrameSize();return f.width>f.height && Math.abs(v.width/v.height-f.width/f.height)<.001;},null,{timeout:5000});
   await page.waitForTimeout(150);
   assert.equal(await page.evaluate(()=>{const h=subject.guideHand.node,p=subject.guide.move;return h.active&&Number.isFinite(h.position.x)&&p!==null;}),true);
   await page.screenshot({path:`temp/preview/guide-level-${id}-landscape.png`});
   await page.evaluate(()=>{subject.session.select();subject.session.elapsed=180;subject.update(0);});
   assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
   await page.evaluate(()=>subject.hostClose());assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
   reports.push({id,initial,realDragTriple:true,idleTenSeconds:id===3,pause:id===24,restart:true,landscape:true,endHidden:true});await page.close();
  }
  const level={id:1,type:2,version:2,bubbleSize:1,positions:[{id:0,type:1,x:200,y:100,queue:[[1,1]]},{id:1,type:1,queue:[[1]]}],conveyors:[{id:0,type:1,speed:40,gap:200,nodes:[{position:{x:-250,y:-250},incoming:{x:-250,y:-250},outgoing:{x:-250,y:-250}},{position:{x:250,y:-250},incoming:{x:250,y:-250},outgoing:{x:250,y:-250}}],bubbleIds:[1]}]};
  const excluded=[];
  for(const [name,fixture] of [
   ['conveyor-source',level],
   ['conveyor-target',{...level,positions:[{id:0,type:1,queue:[[1,1]]},{id:1,type:1,x:200,y:100,queue:[[1]]}],conveyors:[{...level.conveyors[0],bubbleIds:[0]}]}],
   ['scattered-fixed',{id:1,type:2,version:2,bubbleSize:1,positions:[-300,0,300].map((x,id)=>({id,type:1,x,y:0,queue:[[1]]})),conveyors:[]}]
  ]) {
   const page=await open({level:fixture,timeLimit:180},false);
   await page.waitForTimeout(250);
   assert.equal(await page.evaluate(()=>subject.guideHand.node.active),false);
   await page.screenshot({path:`temp/preview/guide-excluded-${name}.png`});
   excluded.push(name);await page.close();
  }
  assert.deepEqual(errors,[]);fs.writeFileSync('temp/preview/guide-report.json',JSON.stringify({reports,excluded,errors,htmlExported:false},null,2));
  console.log('PASS: original hand, no startup hint, real 10s startup/idle, held-pointer suppression, real triple drag, pause, restart, conveyor source/target exclusion, no multi-move hints, landscape and ending cleanup.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
