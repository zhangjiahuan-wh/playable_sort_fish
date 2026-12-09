// Live Creator validation. Does not build/export HTML or import new art.
const assert = require('node:assert/strict'), fs = require('node:fs');
let pw;try{pw=require('playwright');}catch{pw=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');}
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const errors=[];fs.mkdirSync('temp/preview',{recursive:true});
 try{
  const page=await browser.newPage({viewport:{width:600,height:1000}});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(()=>{window.CustomGameData={levelId:10,timeLimit:60};});
  await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');
  await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent,null,{timeout:60000});
  await page.evaluate(()=>{window.subject=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();});
  if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
  await page.waitForFunction(()=>subject.session.board.bubbles.some(b=>b.visible&&subject.session.board.falling.bodies[b.id].impact.ellipse?.compression>.005),null,{timeout:15000});
  const impact=await page.evaluate(()=>{
   subject.hostPause();const board=subject.session.board;
   const b=board.bubbles.find(b=>b.visible&&board.falling.bodies[b.id].impact.ellipse?.compression>.005),film=board.field.large[b.id],visual=subject.filmNodes.get(b.id);
   if(!film.radii?.some((r,i)=>Math.abs(r-film.contactRadii[i])>.2))throw Error('missing impact deformation');
   const shaderHasContour=subject.filmEffect.shaders.some(s=>s.glsl3?.frag.includes('float contourRadius'));
   return {id:b.id,compression:board.falling.bodies[b.id].impact.ellipse.compression,gpuSamples:visual.material.getProperty('filmCounts').w,shaderHasContour,texture:visual.texture.width,center:{...b.center},shape:[...film.radii],contact:[...film.contactRadii]};
  });
  assert.equal(impact.gpuSamples,64);assert.equal(impact.shaderHasContour,true);assert.ok(impact.texture>0);
  await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(id=>[...subject.session.board.field.large[id].radii],impact.id),impact.shape);
  await page.screenshot({path:'temp/preview/falling-impact.png'});
  await page.evaluate(()=>subject.hostResume());
  await page.waitForFunction(()=>subject.session.board.falling.settled,null,{timeout:30000});
  const pointer=await page.evaluate(()=>{
   const b=subject.session.board,active=b.bubbles.filter(v=>b.falling.operable(v));
   let choice;
   for(const target of active){
    for(let i=0;i<64;i++){
     const a=i*Math.PI/32,p={x:target.center.x+Math.cos(a)*(target.radius+45),y:target.center.y+Math.sin(a)*(target.radius+45)};
     if(Math.abs(p.x)>440||p.y< -900||p.y>800||active.some(v=>Math.hypot(p.x-v.center.x,p.y-v.center.y)<v.radius+8))continue;
     const source=active.find(v=>v!==target&&v.front.length>0&&Math.hypot(p.x-v.center.x,p.y-v.center.y)>v.radius+200);
     if(source){choice={target,source,p};break;}
    }
    if(choice)break;
   }
   if(!choice)throw Error('missing exterior soft-contact fixture');
   const {target,source,p}=choice,id=source.front[0],r=document.querySelector('#GameCanvas').getBoundingClientRect(),scale=Math.min(r.width/1080,r.height/2340);
   const screen=p=>({x:r.left+r.width/2+p.x*scale,y:r.top+r.height/2-p.y*scale});
   return {id,target:target.id,from:screen(subject.painted.get(id)),to:screen(p)};
  });
  await page.mouse.move(pointer.from.x,pointer.from.y);await page.mouse.down();await page.mouse.move(pointer.to.x,pointer.to.y,{steps:20});
  await page.waitForFunction(id=>subject.session.board.field.membrane.contours.get(id)?.contact.some(r=>r<subject.session.board.bubbles[id].radius-2),pointer.target);
  const soft=await page.evaluate(({id,target})=>{
   const b=subject.session.board,film=b.field.large[target],visual=subject.filmNodes.get(target),o=b.falling.bodies[target].avoidance;
   if(b.drag?.fish!==id)throw Error('real pointer did not start drag');
   return {target,minimum:Math.min(...film.radii),radius:film.radius,avoidance:Math.hypot(o.x,o.y),gpuSamples:visual.material.getProperty('filmCounts').w,proxySamples:b.field.membrane.contours.get(-id-1)?.radii.length};
  },pointer);
  assert.ok(soft.minimum<soft.radius-2);assert.ok(soft.avoidance<=36.01);assert.equal(soft.proxySamples,64);assert.equal(soft.gpuSamples,64);
  await page.screenshot({path:'temp/preview/falling-soft-contact.png'});
  await page.evaluate(()=>subject.cancelInput());await page.mouse.up();
  await page.waitForFunction(()=>subject.session.board.stable&&subject.session.board.falling.settled);
  // Observe two former 10-second hint intervals using the real preview clock.
  const idle=await page.evaluate(async()=>{
   const b=subject.session.board,start=subject.activeTime;
   let frames=0,maxScaleError=0,maxSlotOffset=0,maxNodeScaleError=0;
   while(subject.activeTime-start<21){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(subject.session.state!=='playing')throw Error('game ended during idle observation');
    for(const p of b.poses()){
     const slot=b.slot(b.bubbles[p.bubble],b.fishes.get(p.id).slot),node=subject.fishNodes.get(p.id);
     maxScaleError=Math.max(maxScaleError,Math.abs(p.scale-1));
     maxSlotOffset=Math.max(maxSlotOffset,Math.hypot(p.x-slot.x,p.y-slot.y),Math.hypot(node.position.x-slot.x,node.position.y-slot.y));
     maxNodeScaleError=Math.max(maxNodeScaleError,Math.abs(node.scale.x/b.fishSize(p.id).x-1));
    }
    frames++;
   }
   return {seconds:subject.activeTime-start,frames,maxScaleError,maxSlotOffset,maxNodeScaleError};
  });
  assert.ok(idle.frames>100);assert.ok(idle.maxScaleError<1e-6);assert.ok(idle.maxSlotOffset<1e-4);assert.ok(idle.maxNodeScaleError<1e-6);
  const selection=await page.evaluate(()=>{
   const b=subject.session.board,p=b.poses().find(p=>b.pickable(p.id)&&Math.abs(p.x)<440&&p.y> -900&&p.y<800),r=document.querySelector('#GameCanvas').getBoundingClientRect(),scale=Math.min(r.width/1080,r.height/2340);
   if(!p)throw Error('missing pickable fish');
   return {id:p.id,x:r.left+r.width/2+p.x*scale,y:r.top+r.height/2-p.y*scale};
  });
  await page.mouse.click(selection.x,selection.y);
  await page.waitForFunction(id=>subject.selected===id&&Math.abs(subject.fishNodes.get(id).scale.x/subject.session.board.fishSize(id).x-1.1)<1e-6,selection.id);
  await page.evaluate(()=>subject.cancelInput());
  const performance=await page.evaluate(async()=>{
   const times=[];let last;
   for(let i=0;i<121;i++)await new Promise(resolve=>requestAnimationFrame(time=>{if(last!==undefined)times.push(time-last);last=time;resolve();}));
   subject.hostPause();const b=subject.session.board;
   const samples=[];for(let i=0;i<240;i++){const t=window.performance.now();b.advance(1/60);samples.push(window.performance.now()-t);}
   samples.sort((a,c)=>a-c);times.sort((a,c)=>a-c);
   return {frameMedianMs:times[Math.floor(times.length*.5)],frameP95Ms:times[Math.floor(times.length*.95)],coreMeanMs:samples.reduce((a,c)=>a+c,0)/samples.length,coreP95Ms:samples[Math.floor(samples.length*.95)],visible:b.bubbles.filter(v=>v.visible).length};
  });
  assert.deepEqual(errors,[]);
  fs.writeFileSync('temp/preview/falling-motion-report.json',JSON.stringify({impact,soft,idle,selectionFeedback:true,performance,errors,htmlExported:false},null,2));
  console.log('PASS: native V1 contour, pause and drag; no idle enlargement/rise for 21 seconds; real click retains selection feedback.',{idle,performance});
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
