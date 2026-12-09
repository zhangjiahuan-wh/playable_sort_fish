// Live Creator validation only. Does not build or export HTML.
const assert = require('node:assert/strict'), fs = require('node:fs');
let pw;try{pw=require('playwright');}catch{pw=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');}
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const errors=[],reports=[];fs.mkdirSync('temp/preview',{recursive:true});
 try{
  for(const [id,total] of [[3,60],[24,60]]){
   const page=await browser.newPage({viewport:{width:600,height:1000}});
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await page.addInitScript(id=>{window.CustomGameData={levelId:id,timeLimit:60};},id);
   await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');
   await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent,null,{timeout:60000});
   await page.evaluate(()=>{window.subject=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();});
   if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
   await page.waitForFunction(()=>subject.currentNodes.every(c=>c.ready));
   const initial=await page.evaluate(()=>({id:subject.session.level.id,total:subject.session.board.total,state:subject.session.state,avatarAbsent:!subject.find('rect_avatar_bg')&&!subject.find('txt_title'),frames:subject.fishAtlases.size,animatedSpecies:[...subject.animations.keys()].filter(k=>/^fish-\d+$/.test(k)).length,shared:subject.session.board.shared.length,belts:subject.session.board.belts.length,fishNodes:subject.fishNodes.size,scoreAbsent:!subject.find('score')&&!subject.find('ScoreFeedback'),rewardEffects:subject.particles.filter(p=>p.effectName.startsWith('reward')).length,error:subject.error}));
   assert.equal(initial.id,id);assert.equal(initial.total,total);assert.equal(initial.avatarAbsent,true);assert.equal(initial.scoreAbsent,true);assert.equal(initial.rewardEffects,0);assert.equal(initial.state,'playing');assert.equal(initial.error,'');assert.equal(initial.frames,20);assert.equal(initial.animatedSpecies,20);assert.ok(initial.fishNodes>0);
   await page.screenshot({path:`temp/preview/level-${id}.png`});
   // Move the third matching fish into the first pair through actual pointer input.
   const points=await page.evaluate(()=>{const b=subject.session.board,target=b.bubbles[0],species=b.fishes.get(target.front[0]).species,source=b.bubbles.find(v=>v!==target&&v.visible&&v.front.some(f=>b.fishes.get(f).species===species));if(!source)throw Error('missing initial triple');const fish=source.front.find(f=>b.fishes.get(f).species===species),r=document.querySelector('#GameCanvas').getBoundingClientRect(),s=Math.min(r.width/1080,r.height/2340);const screen=p=>({x:r.left+r.width/2+p.x*s,y:r.top+r.height/2-p.y*s});return {from:screen(b.slot(source,b.fishes.get(fish).slot)),to:screen(target.center)};});
   await page.mouse.move(points.from.x,points.from.y);await page.mouse.down();await page.mouse.move(points.to.x,points.to.y,{steps:16});await page.mouse.up();
   await page.waitForFunction(()=>subject.session.board.merges.some(g=>g.elapsed>=.5),null,{timeout:15000});
   const flight=await page.evaluate(()=>{
    subject.hostPause();
    const group=subject.session.board.merges.find(g=>g.elapsed>=.5), ids=group.fishes;
    const before=ids.map(id=>{
     const node=subject.fishNodes.get(id),mesh=node.getComponent('UnityMesh');
     if(!node.active||!mesh?.enabled||node.getChildByName('HudFish'))throw Error('flight must retain the animated mesh');
     if(mesh.spriteFrame!==subject.fishAtlases.get(subject.session.board.fishes.get(id).species))throw Error('flight atlas changed');
     return JSON.stringify(mesh.geometry);
    });
    const time=subject.activeTime;subject.activeTime+=.2;subject.render();
    const animated=ids.every((id,i)=>JSON.stringify(subject.fishNodes.get(id).getComponent('UnityMesh').geometry)!==before[i]);
    subject.activeTime=time;subject.render();return {count:ids.length,animated,scoreFeedbackAbsent:!subject.find('ScoreFeedback')&&!subject.find('Art.star'),rewardEffects:subject.particles.filter(p=>p.effectName.startsWith('reward')).length};
   });
   assert.equal(flight.count,3);assert.equal(flight.animated,true);assert.equal(flight.scoreFeedbackAbsent,true);assert.equal(flight.rewardEffects,0);
   await page.screenshot({path:`temp/preview/level-${id}-animated-flight.png`});
   await page.evaluate(()=>subject.hostResume());
   await page.waitForFunction(()=>subject.session.board.eliminated>=3,null,{timeout:15000});
   await page.waitForFunction(()=>subject.session.board.stable);assert.equal(await page.evaluate(()=>subject.session.board.eliminated),3);
   await page.screenshot({path:`temp/preview/level-${id}-merge.png`});
   await page.evaluate(()=>subject.restart());assert.equal(await page.evaluate(()=>subject.session.level.id),id);assert.equal(await page.evaluate(()=>subject.session.board.total),total);assert.equal(await page.evaluate(()=>subject.session.board.eliminated),0);
   reports.push({...initial,realMouseTriple:true,animatedFlight:flight,restart:true});await page.close();
  }
  // No host selector preserves the saved/default Inspector level.
  const page=await browser.newPage();await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent);
  assert.equal(await page.evaluate(()=>{const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');return [3,10,24].includes(c.levelId)&&c.session.level.id===c.levelId;}),true);await page.close();
  assert.deepEqual(errors,[]);fs.writeFileSync('temp/preview/levels-report.json',JSON.stringify({reports,errors,htmlExported:false},null,2));console.log('PASS: levels 3/24 load, original fish counts/assets, real pointer triple, chosen-level restart and default Inspector fallback.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
