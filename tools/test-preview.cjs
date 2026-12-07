// Validates the live Creator preview, without building/exporting HTML.
const assert=require('node:assert/strict'),fs=require('node:fs');
let playwright;try{playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright');}catch{playwright=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');}
const {chromium}=playwright;
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:600,height:1000},hasTouch:true}),errors=[];page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.session);
 await page.waitForTimeout(1000);
 await page.evaluate(()=>cc.profiler.hideStats());
 if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
 fs.mkdirSync('temp/preview',{recursive:true});
 await page.waitForFunction(()=>window.previewSubject||cc.director.getScene().getChildByName('Canvas').getComponent('Playable').currentNodes.every(c=>c.ready));
 await page.locator('#GameCanvas').screenshot({path:'temp/preview/initial.png'});
 const sourceEffects=await page.evaluate(()=>Object.keys(cc.director.getScene().getChildByName('Canvas').getComponent('Playable').presentation.json.particles));assert.equal(sourceEffects.length,7);assert.ok(sourceEffects.includes('rewardTrail')&&sourceEffects.includes('rewardArrival'));
 assert.ok(await page.evaluate(()=>{const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');return c.find('transClock')?.getComponent('UnityMotion')?.motion?.json.animation==='normal';}));
 await page.evaluate(()=>{const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');c.particle('rewardTrail',0,0,1,false);c.particle('rewardArrival',0,0,1);});
 await page.waitForFunction(()=>['rewardTrail','rewardArrival'].every(k=>cc.director.getScene().getChildByName('Canvas').getComponent('Playable').particles.some(p=>p.effectName===k&&p.particleCount>0)));
 await page.evaluate(()=>{const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');for(const p of c.particles)if(p.effectName==='rewardTrail')p.stopEmission();});
 const initial=await page.evaluate(()=>{const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');window.previewSubject=c;return {error:c.error,total:c.session.board.total,preview:c.find('BoardPreview (Scene only)').active,hud:c.progress.node.position,timer:c.timer.string,water:c.particles.map(p=>[p.effectName,p.particleCount]),result:!!c.find('Result')};});assert.equal(initial.error,'');assert.equal(initial.preview,false);assert.equal(initial.total,21);assert.equal(initial.timer,'03:00');assert.equal(initial.result,false);console.log('Initial',initial);
 // Exercise the actual Creator pointer input before advancing the remaining board through its public actions.
 async function screen(point){const box=await page.locator('#GameCanvas').boundingBox();const scale=Math.min(box.width/1080,box.height/2340);return {x:box.x+box.width/2+point.x*scale,y:box.y+box.height/2-point.y*scale};}
 async function drag(from,to,hold=false){const a=await screen(from),b=await screen(to);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:16});if(!hold)await page.mouse.up();}
 const from=await page.evaluate(()=>{const b=window.previewSubject.session.board;return b.slot(b.bubbles[0],0);});
 await drag(from,{x:-150,y:150},true);
 await page.waitForFunction(()=>window.previewSubject.particles.some(p=>p.effectName==='drag'&&p.particleCount>0));
 const outside=await screen({x:-480,y:900});await page.mouse.move(outside.x,outside.y);await page.mouse.up();await page.waitForFunction(()=>window.previewSubject.session.board.stable);
 // Conveyor entry/exit are outside the viewport; wait for a fully reachable source.
 await page.waitForFunction(()=>{const b=window.previewSubject.session.board.bubbles[5];return b.visible&&b.center.x>-380&&b.center.x<380;},{},{timeout:30000});
 const move=await page.evaluate(()=>{const b=window.previewSubject.session.board;return {from:b.slot(b.bubbles[5],0),to:b.bubbles[0].center};});
 await drag(move.from,move.to);
 await page.waitForFunction(()=>window.previewSubject.bursts.size>0);
 await page.waitForFunction(()=>window.previewSubject.particles.some(p=>p.effectName==='burst'&&p.particleCount>0));const burst=await page.evaluate(()=>({effects:window.previewSubject.effectNodes.size,particles:window.previewSubject.particles.map(p=>[p.effectName,p.particleCount]),trails:window.previewSubject.trails.size}));console.log('Merge',burst);assert.ok(burst.effects>0);assert.ok(burst.particles.some(p=>p[0]==='burst'&&p[1]>0));
 await page.evaluate(()=>window.previewSubject.hostPause());const paused=await page.evaluate(()=>({t:window.previewSubject.activeTime,particles:window.previewSubject.particles.map(p=>p.particleCount),fx:[...window.previewSubject.effectNodes.values()].map(e=>e.time)}));await page.waitForTimeout(300);assert.deepEqual(await page.evaluate(()=>({t:window.previewSubject.activeTime,particles:window.previewSubject.particles.map(p=>p.particleCount),fx:[...window.previewSubject.effectNodes.values()].map(e=>e.time)})),paused);await page.evaluate(()=>window.previewSubject.hostResume());
 await page.waitForFunction(()=>window.previewSubject.session.board.eliminated>=3);await page.waitForTimeout(2200);assert.equal(await page.evaluate(()=>window.previewSubject.effectNodes.size),0);assert.equal(await page.evaluate(()=>window.previewSubject.trails.size),0);
 // A hidden Sprite loses its material instance in Creator 3.8.7. Check the
 // material actually submitted by Sprite, rather than the cached wrapper alone.
 const revealedFilm=await page.evaluate(()=>{
  const c=window.previewSubject,b=c.session.board.bubbles[0],v=c.filmNodes.get(0),sprite=v.node.getComponent('cc.Sprite'),m=sprite.getRenderMaterial(0),f=c.session.board.field.large[0],center=m.getProperty('filmCenter');
  return {depth:b.depth,reveal:b.reveal,radius:b.radius,scale:v.node.scale.x,active:v.node.active,sameInstance:m===v.material,passes:m.passes.length,center:center&&[center.x,center.y,center.z,center.w],expected:[f.center.x,f.center.y,f.radius,f.extent],width:v.node.getComponent('cc.UITransform').width,textureRestored:!v.texture||m.getProperty('filmDataTexture')===v.texture};
 });
 assert.equal(revealedFilm.depth,1);assert.equal(revealedFilm.reveal,0);assert.equal(revealedFilm.active,true);assert.equal(revealedFilm.scale,1);assert.equal(revealedFilm.sameInstance,true,'reveal must update the live Sprite material');assert.equal(revealedFilm.passes,1);assert.deepEqual(revealedFilm.center,revealedFilm.expected);assert.equal(revealedFilm.width,revealedFilm.expected[3]*2);assert.equal(revealedFilm.textureRestored,true);
 await page.locator('#GameCanvas').screenshot({path:'temp/preview/revealed-layer.png'});console.log('Revealed film',revealedFilm);
 console.log('After arrival',await page.evaluate(()=>({count:window.previewSubject.progress.string,score:window.previewSubject.score.string,particles:window.previewSubject.particles.map(p=>[p.effectName,p.particleCount])})));
 // Finish the remaining species through Board's normal accepted move path.
 await page.evaluate(()=>{window.previewSubject.session.remainingBudget=180;});
 for(let species=1;species<=7;species++){
  const deadline=Date.now()+45000;
  while(true){const result=await page.evaluate(s=>{const c=window.previewSubject,b=c.session.board;if([...b.fishes.values()].filter(f=>f.species===s).every(f=>f.eliminated))return true;if(!b.moves.length&&!b.drag){const host=b.bubbles.find(v=>v.type===1&&v.visible&&!v.phase&&v.reveal<=0&&v.front.some(id=>b.fishes.get(id).species===s));const target=host&&(host.front.length>1||s===7)?host:b.bubbles.find(v=>v.type===1&&v.visible&&!v.front.length&&!v.phase);const source=target&&b.bubbles.find(v=>v!==target&&v.visible&&!v.phase&&v.front.some(id=>b.fishes.get(id).species===s));if(source&&target)b.clickMove(source.front.find(id=>b.fishes.get(id).species===s),target.id,target.center);}return false;},species);if(result)break;assert.ok(Date.now()<deadline,`species ${species} did not finish`);await page.waitForTimeout(100);}
 }
 await page.waitForFunction(()=>window.previewSubject.session.state==='won');
 await page.waitForFunction(()=>window.previewSubject.scoreFlights.length===0&&window.previewSubject.scoreTime>=.2);
 const finalScore=await page.evaluate(()=>Number(window.previewSubject.score.string));
 assert.equal(await page.evaluate(()=>window.previewSubject.session.board.eliminated),21);
 assert.equal(await page.evaluate(()=>!!window.previewSubject.find('Result')),false);
 assert.ok(await page.evaluate(()=>[...window.previewSubject.filmNodes.values()].some(v=>v.node.active)));
 console.log('Completed without settlement UI',{finalScore});
 await page.locator('#GameCanvas').screenshot({path:'temp/preview/completed-board.png'});
 await page.evaluate(()=>window.previewSubject.restart());assert.equal(await page.evaluate(()=>window.previewSubject.session.state),'playing');await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>window.previewSubject.score.string),'0');
 const touchPoint=await page.evaluate(()=>{const b=window.previewSubject.session.board;return b.slot(b.bubbles[0],0);});const touch=await screen(touchPoint);await page.touchscreen.tap(touch.x,touch.y);await page.waitForFunction(()=>window.previewSubject.session.started);
 await page.evaluate(()=>{window.previewSubject.session.elapsed=171;});await page.waitForFunction(()=>window.previewSubject.find('transWarnEffect').active);
 await page.evaluate(()=>{window.previewSubject.session.elapsed=179.99;});await page.waitForFunction(()=>window.previewSubject.session.state==='timeout');
 assert.equal(await page.evaluate(()=>!!window.previewSubject.find('Result')||!!window.previewSubject.find('FailurePanel')||!!window.previewSubject.find('WinBanner')),false);
 await page.waitForTimeout(500);await page.locator('#GameCanvas').screenshot({path:'temp/preview/timeout-board.png'});
 await page.evaluate(()=>window.previewSubject.restart());
 assert.deepEqual(errors,[]);fs.writeFileSync('temp/preview/report.json',JSON.stringify({date:new Date().toISOString(),creator:'3.8.7',url:process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/',total:21,eliminated:21,score:finalScore,sourceParticlePrefabs:7,pageErrors:errors,inputs:['mouse drag: invalid drop and triple','touch selection'],fullClear:'Board accepted actions after mouse triple',revealedFilm,checks:['HUD/clock','reward particles','pause freezes particles','merge/arrival tails','revealed layer restores live Sprite material, original radius, scale and data texture','21 fish cleared; board remains without settlement UI or victory rewards','restart','final-ten-second warning','timeout without settlement UI'],htmlExported:false},null,2));console.log('PASS: Creator preview load, authored UI, mouse drag, touch selection, move trail, merge burst, pause, arrival, reveal material/size, full 21-fish clear, UI-free victory/timeout and internal restart.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
