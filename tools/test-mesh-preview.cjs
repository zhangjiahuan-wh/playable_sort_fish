// Exercise the actual Creator renderer lifecycle; never builds/exports HTML.
const assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
(async () => {
 const browser = await pw.chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try {
  const page = await browser.newPage({viewport:{width:600,height:1000}}), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.CustomGameData={levelId:24};});
  await page.goto('http://localhost:7456/');
  await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent);
  const result=await page.evaluate(async()=>{
   const game=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');
   game.session.paused=true;
   const meshes=[...game.fishNodes.values()].map(n=>n.getComponent('UnityMesh')).filter(m=>m&&m.node.activeInHierarchy);
   const faults=[], checked=[];
   function verify(m,stage){
    const rd=m.renderData, vertices=m.geometry.reduce((n,p)=>n+p.v.length/8,0),indices=m.geometry.reduce((n,p)=>n+p.i.length,0);
    if(!rd||rd.vertexCount!==vertices||rd.indexCount!==indices||rd.chunk.vb.length!==vertices*rd.floatStride)faults.push({stage,node:m.node.name,vertices,actual:rd?.vertexCount,indices,actualIndices:rd?.indexCount});
    else if([...rd.chunk.vb].some(v=>!Number.isFinite(v)))faults.push({stage,node:m.node.name,nonFinite:true});
   }
   for(const mesh of meshes){
    const fish=game.session.board.fishes.get(Number(mesh.node.name.split('-')[1]));
    const animation=game.animations.get(`fish-${fish.species}`),time=game.activeTime+fish.id*.137;
    mesh.sample(animation,time);verify(mesh,'initial');
    for(let cycle=0;cycle<3;cycle++){
     mesh.node.active=false;mesh.node.active=true;mesh.sample(animation,time);verify(mesh,'same frame after visibility');
     mesh.enabled=false;mesh.enabled=true;mesh.sample(animation,time+1/60);verify(mesh,'next frame after component enable');
     mesh.sample(animation,time);
    }
    checked.push(mesh.node.name);
   }
   // Run the conveyor itself through two complete cycles with real render frames.
   game.enabled=false;game.session.paused=false;
   const belt=game.session.board.belts[0],seconds=2*belt.cycle/belt.config.speed;
   const hidden=new Set(),returned=new Set();
   for(let step=0;step<Math.ceil(seconds/.25);step++){
    game.update(.25);
    for(const [id,node] of game.fishNodes){
     if(!node.activeInHierarchy)hidden.add(id);
     else {if(hidden.has(id))returned.add(id);const m=node.getComponent('UnityMesh');if(m)verify(m,'conveyor cycle');}
    }
    await new Promise(requestAnimationFrame);
   }
   game.session.paused=true;
   return {checked,faults,returned:returned.size};
  });
  assert.ok(result.checked.length>0);assert.ok(result.returned>0);assert.deepEqual(result.faults,[]);assert.deepEqual(errors,[]);
  await page.screenshot({path:'temp/preview/mesh-lifecycle.png'});
  console.log(`PASS: ${result.checked.length} animated fish retain correct buffers across visibility/component toggles and same/next frames; ${result.returned} fish reappear through two conveyor cycles.`);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
