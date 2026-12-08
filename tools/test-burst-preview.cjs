// Regression for an unwanted second bubble and burst occluding fish, in real Creator GPU preview.
const fs=require('node:fs'),assert=require('node:assert/strict');
let playwright;try{playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright')}catch{playwright=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
(async()=>{const browser=await playwright.chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});try{
 const page=await browser.newPage({viewport:{width:600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.addInitScript(level=>{window.CustomGameData={...window.CustomGameData,level};},JSON.parse(fs.readFileSync('tests/fixtures/board-regression.json','utf8')));
 await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.session);
 await page.evaluate(()=>{window.c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();c.hostPause();window.pb=c.particle('burst',0,0,154/.8*.5)});await page.waitForFunction(()=>pb.initialized);
 const evidence='temp/burst';fs.mkdirSync(evidence,{recursive:true});
 const boundaries=[];
 for(const time of [.1,.3,.5,.625,1.05,2.2,2.6]){
  const state=await page.evaluate(t=>{pb.tick(t-pb.elapsed);return {time:pb.elapsed,systems:pb.emitters.map(e=>({name:e.source.name,bursts:[...e.burst],maxBursts:e.source.modules.EmissionModule?.m_Bursts?.length??0,alive:e.particles.length}))}},time);
  for(const s of state.systems){assert.ok(s.bursts.length<=s.maxBursts,`${s.name} must not repeat a one-shot burst at ${time}s`);assert.ok(s.bursts.every(k=>k<1000));}
  if(time===.625){for(const name of ['da','glow','pp'])assert.equal(state.systems.find(s=>s.name===name).alive,0,`${name} must finish without a second central bubble`);await page.locator('#GameCanvas').screenshot({path:`${evidence}/no-second-bubble.png`});}
  boundaries.push(state);
 }
 const timeline=await page.evaluate(()=>{
  c.restart();c.hostPause();const b=c.session.board;b.belts.forEach(v=>v.config.speed=0);b.clickMove(b.bubbles[5].front[0],0,b.bubbles[0].center);for(let i=0;i<500&&!b.merges.length;i++)b.advance(1/120,0);if(!b.merges.length)throw Error('normal move did not start merge');
  window.g=b.merges[0];b.advance(.39-g.elapsed,0);c.render();const before={elapsed:g.elapsed,effects:c.effectNodes.size,film:c.filmNodes.get(0).node.active};b.advance(.02,0);c.render();window.e=[...c.effectNodes.values()][0];
  return {before,after:{elapsed:g.elapsed,effects:c.effectNodes.size,film:c.filmNodes.get(0).node.active,refilled:g.refilled},hideTime:c.curves.merge.bubbleHideTime,boomScale:e.boom.node.scale.x,breakScale:e.burst.node.scale.x,particleScale:e.particles.unitScale,boomFps:e.boom.motion.json.fps,breakFps:e.burst.motion.json.fps,boomAnimation:e.boom.motion.json.animation,breakAnimation:e.burst.motion.json.animation,scoreLogicAbsent:!['scoreValue','scoreDisplay','scoreFrom','scoreTime','scorePulse','combo','comboUntil','scoreFlights','scorePopups','scorePopup'].some(key=>key in c),order:e.particles.node.getSiblingIndex()<e.node.getSiblingIndex(),layers:c.root.children.map(n=>n.name),burstParents:[e.node.parent.name,e.particles.node.parent.name]};
 });
 assert.equal(timeline.before.effects,0);assert.equal(timeline.before.film,true);assert.equal(timeline.after.effects,1);assert.equal(timeline.after.film,false);assert.equal(timeline.after.refilled,false);assert.ok(timeline.hideTime>.4&&timeline.hideTime<.401);assert.ok(Math.abs(timeline.boomScale-.9625)<1e-6);assert.ok(Math.abs(timeline.breakScale-1.078)<1e-6);assert.equal(timeline.particleScale,96.25);assert.equal(timeline.boomAnimation,'start');assert.equal(timeline.breakAnimation,'low');assert.equal(timeline.boomFps,60);assert.equal(timeline.breakFps,60);assert.equal(timeline.scoreLogicAbsent,true);assert.equal(timeline.order,true);assert.deepEqual(timeline.burstParents,['Unity.BurstEffects','Unity.BurstEffects']);for(const name of ['RearFish','FrontFish','MovingFish'])assert.ok(timeline.layers.indexOf('Unity.BurstEffects')<timeline.layers.indexOf(name),`burst must draw behind ${name}`);assert.ok(timeline.layers.indexOf('MovingFish')<timeline.layers.indexOf('Unity.MergeEffects'),'moving-fish effects stay above fish');
 await page.waitForFunction(()=>e.particles.initialized);
 const checkpoints=[];
 for(const time of [0,.05,.15,.3,.5,.625,.7,1]){
  await page.evaluate(t=>{const dt=t-e.time;c.tickEffects(dt);c.session.board.advance(dt,0);c.render()},time);
  await page.locator('#GameCanvas').screenshot({path:`${evidence}/merge-${String(time).replace('.','_')}.png`});
  const drawOrder=await page.evaluate(()=>[...c.fishNodes.values()].filter(n=>n.active).every(n=>n.parent.parent===c.root&&n.parent.getSiblingIndex()>c.burstLayer.getSiblingIndex()));assert.ok(drawOrder,`all active fish must draw above burst at ${time}s`);
  checkpoints.push(await page.evaluate(()=>({time:e.time,refilled:g.refilled,reveal:c.session.board.bubbles[0].reveal,breakActive:e.burst.node?.active??false,boomActive:e.boom.node?.active??false,effects:c.effectNodes.size,da:e.particles.emitters.find(v=>v.source.name==='da').particles.length})));
 }
 assert.equal(checkpoints.find(p=>p.time===.625).da,0);assert.equal(checkpoints.find(p=>p.time===.7).breakActive,false);assert.equal(checkpoints.at(-1).effects,0);assert.equal(await page.evaluate(()=>!!c.find('ScoreFeedback')||c.particles.some(p=>p.effectName.startsWith('reward'))),false);
 // Force parent opacity dirty: Cocos must retain each slot's fading alpha on GPU vertices.
 const alpha=await page.evaluate(()=>{c.burst({x:0,y:0},154);window.fade=[...c.effectNodes.values()].at(-1);c.tickEffects(.2);const opacity=c.burstLayer.getComponent('cc.UIOpacity')||c.burstLayer.addComponent(cc.js.getClassByName('cc.UIOpacity'));opacity.opacity=128;return true});
 await page.waitForTimeout(80);
 const gpu=await page.evaluate(()=>fade.boom.meshes.filter(v=>v.mesh.node.active).map(v=>{const m=v.mesh,buf=m.renderData.chunk.vb,stride=m.renderData.floatStride,expected=m.geometry.flatMap(p=>Array.from({length:p.v.length/8},(_,i)=>p.v[i*8+7]*m.node._uiProps.opacity));return {fill:m.getFillColorType(),expected,actual:expected.map((_,i)=>buf[i*stride+8])}}));
 assert.ok(gpu.length);for(const run of gpu){assert.equal(run.fill,1);for(let i=0;i<run.expected.length;i++)assert.ok(Math.abs(run.expected[i]-run.actual[i])<1e-5,'GPU must retain slot alpha through opacity updates');}
 assert.deepEqual(errors,[]);fs.writeFileSync(`${evidence}/report.json`,JSON.stringify({date:new Date().toISOString(),boundaries,timeline,checkpoints,gpu,errors,htmlExported:false},null,2));console.log('PASS: no repeated one-shot bursts; original hide-frame trigger, source scales/order/animations, 60 Hz samples, independent effect completion, bursts behind every fish layer and GPU alpha.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
