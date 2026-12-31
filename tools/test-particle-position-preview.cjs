// Actual Creator particle simulation: the first burst must start at its own anchor.
const { launchIsolated, previewURL } = require('./qa/environment.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const previewAddress = await previewURL();
 const browser = await launchIsolated();
 try{
  const page=await browser.newPage({viewport:{width:600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>window.CustomGameData={levelId:24});
  await page.goto(previewAddress);
  await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent,null,{timeout:60000});
  await page.evaluate(()=>{window.c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();c.hostPause();});
  const results=[];
  for(const dt of [1/120,1/60,1/59,1/30,.1]){
   await page.evaluate(()=>{window.p=c.particle('burst',-320,-600,96.25);});
   await page.waitForFunction(()=>p.initialized);
   results.push(await page.evaluate(dt=>{
    p.tick(dt);
    const inspect=()=>p.emitters.filter(e=>['da','glow'].includes(e.source.name)).map(e=>({name:e.source.name,positions:e.particles.map(v=>({x:v.x,y:v.y}))}));
    const first=inspect();p.reset();p.follow(300,500);p.tick(dt);const reset=inspect();
    p.node.destroy();c.particles=c.particles.filter(v=>v!==p);
    return {dt,first,reset};
   },dt));
  }
  fs.mkdirSync('temp/burst-position',{recursive:true});
  fs.writeFileSync('temp/burst-position/position-report.json',JSON.stringify({results,errors,htmlExported:false},null,2));
  for(const result of results)for(const [stage,target] of [['first',{x:-320,y:-600}],['reset',{x:300,y:500}]]){
   assert.equal(result[stage].length,2);
   for(const system of result[stage]){assert.ok(system.positions.length,`${system.name} emitted`);for(const p of system.positions)assert.ok(Math.hypot(p.x-target.x,p.y-target.y)<1e-6,`${system.name} ${stage} at dt=${result.dt}: expected ${JSON.stringify(target)}, got ${JSON.stringify(p)}`);}
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: initial and reset bursts stay at their anchors at 120/60/59/30 FPS and 100 ms frames.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
