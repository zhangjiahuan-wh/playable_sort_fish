// Source-bound regression for current widths and shader timing in the real Creator preview.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let playwright;try{playwright=require('playwright')}catch{playwright=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')}
const near=(a,b,label,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${label}: ${a} != ${b}`);
(async()=>{
 const {unityYaml}=await import('./unity-yaml.mjs'),source=process.env.UNITY_SORT_FISH_ASSETS||'/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish';
 const docs=unityYaml(path.join(source,'Vfx/Prefab/Vfx_FlowPath.prefab')),line=docs.find(d=>d.name==='LineRenderer').data,behaviour=docs.find(d=>d.data.flowReferenceLength!==undefined).data;
 const defines=fs.readFileSync(path.join(source,'Scripts/Runtime/GamePlay/BubbleFishV2/Defines/GamePlayDefines.cs'),'utf8'),adapt=fs.readFileSync(path.join(source,'Scripts/Runtime/UI/Utls/AdaptUtil.cs'),'utf8');
 const units=Number(defines.match(/BoardWidth\s*=\s*([\d.]+)f/)[1])/Number(adapt.match(/DesignScreenWidth\s*=\s*(\d+)/)[1]);
 const browser=await playwright.chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});try{
  const page=await browser.newPage({viewport:{width:1180,height:2500}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addInitScript(level=>{window.CustomGameData={...window.CustomGameData,level};},JSON.parse(fs.readFileSync('tests/fixtures/board-regression.json','utf8')));
 await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.session&&cc.director.getScene().getChildByName('Canvas').getComponent('Playable').currentNodes.length===2&&cc.director.getScene().getChildByName('Canvas').getComponent('Playable').currentNodes.every(c=>c.ready));
  const imported=await page.evaluate(()=>{window.c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');c.hostPause();cc.profiler.hideStats();c.restart();return c.presentation.json.current});
  await page.waitForFunction(()=>c.currentNodes.length===2&&c.currentNodes.every(v=>v.ready));
  assert.equal(imported.segmentsPerSpan,behaviour.segmentsPerSpan);assert.equal(imported.flowReferenceLength,behaviour.flowReferenceLength);assert.equal(imported.bubbleAppearanceReferenceLength,behaviour.bubbleAppearanceReferenceLength);near(imported.worldUnitsPerPixel,units,'world units');assert.deepEqual(imported.parameters,JSON.parse(JSON.stringify(line.m_Parameters)));
  // Evaluate the source Hermite curve independently of the shipped TS evaluator.
  const curve=(t)=>{const keys=line.m_Parameters.widthCurve.m_Curve;if(t<=keys[0].time)return keys[0].value;for(let i=1;i<keys.length;i++)if(t<=keys[i].time){const a=keys[i-1],b=keys[i],dt=b.time-a.time,u=(t-a.time)/dt;assert.equal(a.weightedMode,0);assert.equal(b.weightedMode,0);return (2*u**3-3*u*u+1)*a.value+(u**3-2*u*u+u)*dt*a.outSlope+(-2*u**3+3*u*u)*b.value+(u**3-u*u)*dt*b.inSlope}return keys.at(-1).value};
  const geometry=await page.evaluate(()=>c.currentNodes.map((v,i)=>({index:i,radius:v.radius,length:v.path.length,points:v.path.points,geometry:v.mesh.geometry[0].v,width:v.source.json.current.width,config:c.session.level.conveyors[i]})));
  const widths=[];
  for(const g of geometry){
   assert.equal(g.points.length,(g.config.nodes.length-1)*behaviour.segmentsPerSpan+1);let expectedLength=0,previous;
   // Unity RefreshPath: 12 equal parameter steps in each authored cubic span.
   const expected=[];for(let k=1;k<g.config.nodes.length;k++){const a=g.config.nodes[k-1],b=g.config.nodes[k];for(let j=k===1?0:1;j<=behaviour.segmentsPerSpan;j++){const t=j/behaviour.segmentsPerSpan,u=1-t;expected.push({x:u**3*a.position.x+3*u*u*t*a.outgoing.x+3*u*t*t*b.incoming.x+t**3*b.position.x,y:u**3*a.position.y+3*u*u*t*a.outgoing.y+3*u*t*t*b.incoming.y+t**3*b.position.y})}}
   for(let i=0;i<expected.length;i++){const p=expected[i];near(g.points[i].x,p.x,'source path X');near(g.points[i].y,p.y,'source path Y');if(previous)expectedLength+=Math.hypot(p.x-previous.x,p.y-previous.y);previous=p;}
   near(g.length,expectedLength,'source sampled length');
   const measured=[];for(let i=0;i<g.points.length;i++){const v=g.geometry,o=i*16,t=v[o+2],width=Math.hypot(v[o]-v[o+8],v[o+1]-v[o+9]),sourceWidth=g.radius*line.m_Parameters.widthMultiplier*curve(t);near(width,sourceWidth,'width curve');near((v[o]+v[o+8])/2,g.points[i].x,'strip center X');near((v[o+1]+v[o+9])/2,g.points[i].y,'strip center Y');measured.push(width);}
   widths.push({index:g.index,radius:g.radius,min:Math.min(...measured),max:Math.max(...measured),previousConstantWidth:g.radius*3,worldLength:expectedLength*units});
  }
  const rates=await page.evaluate(keys=>c.currentNodes.map(v=>{
   const read=()=>({clock:v.clock,flow:v.flow,move:v.move,phaseOffset:v.phaseOffset}),scalar=name=>{const i=keys.indexOf(name);return v.material.getProperty('source'+Math.floor(i/4))['xyzw'[i%4]]};
   v.sample(0,1);const initial=read();v.sample(1,1);const normal=read();v.sample(0,2);const changed=read();v.sample(.5,2);const doubled=read();v.sample(0,0);v.sample(.75,0);const stopped=read();v.sample(0,1);
   return {initial,normal,changed,doubled,stopped,speed:v.speed,lengthScale:v.lengthScale,bubbleSpeed:scalar('_BubbleSpeed'),bubbleSize:scalar('_BubbleSize'),grid:v.material.getProperty('_BubbleGrid'),shaderLengthScale:scalar('_FlowLengthScale'),shaderMultiplier:scalar('_FlowSpeedMultiplier')};
  }),JSON.parse(fs.readFileSync('assets/resources/unity/current-uniforms.json')).scalars);
  for(let i=0;i<rates.length;i++){const r=rates[i],length=widths[i].worldLength,ratio=length/behaviour.bubbleAppearanceReferenceLength;near(r.lengthScale,behaviour.flowReferenceLength/length,'motion length');near(r.shaderLengthScale,r.lengthScale,'GPU length');near(r.bubbleSpeed,imported.floats._BubbleSpeed*ratio,'GPU bubble speed');near(r.bubbleSize,imported.floats._BubbleSize*ratio,'GPU bubble size');near(r.grid.x,imported.colors._BubbleGrid.r*ratio,'GPU density X');near(r.grid.y,imported.colors._BubbleGrid.g*ratio,'GPU density Y');near(r.initial.move,r.initial.flow*r.lengthScale,'initial fitted phase');near(r.normal.flow-r.initial.flow,r.speed,'flow rate');near(r.normal.move-r.initial.move,r.speed*r.lengthScale,'movement rate');near(r.changed.move,r.normal.move,'no phase jump on rate change');near(r.doubled.move-r.changed.move,r.speed*r.lengthScale,'double speed over half a second');near(r.stopped.move,r.doubled.move,'zero speed keeps movement phase');near(r.stopped.flow,r.doubled.flow,'zero speed keeps wave phase');near(r.stopped.phaseOffset,r.initial.phaseOffset,'star time offset survives rate change');
   r.fishPixelsPerSecond=Math.abs(geometry[i].length*r.lengthScale*r.bubbleSpeed/r.grid.x*r.speed);const expectedSpeed=Math.abs(behaviour.flowReferenceLength/units*imported.floats._BubbleSpeed/imported.colors._BubbleGrid.r*r.speed);near(r.fishPixelsPerSecond,expectedSpeed,'length-independent fish texture speed');
  }
  const host=await page.evaluate(()=>{const read=()=>c.currentNodes.map(v=>({clock:v.clock,flow:v.flow,move:v.move}));const paused=read();c.update(.6);const afterPause=read();c.hostResume();const beforeLong=read();c.update(.6);const afterLong=read();c.hostPause();return {paused,afterPause,beforeLong,afterLong}});assert.deepEqual(host.paused,host.afterPause);
  for(let i=0;i<rates.length;i++){near(host.afterLong[i].clock-host.beforeLong[i].clock,.6,'uncapped current time');near(host.afterLong[i].flow-host.beforeLong[i].flow,.6*rates[i].speed,'long frame rate');}
  // One deterministic phase for visual evidence; application still starts at random Unity phases.
  await page.evaluate(()=>{for(const v of c.currentNodes){v.clock=30;v.flow=30;v.move=30*v.lengthScale;v.phaseOffset=0;v.sample(0)}c.render()});
  fs.mkdirSync('temp/current',{recursive:true});await page.locator('#GameCanvas').screenshot({path:'temp/current/source-width.png'});
  await page.evaluate(()=>{for(const v of c.currentNodes)v.sample(1)});await page.locator('#GameCanvas').screenshot({path:'temp/current/one-second-later.png'});
  assert.deepEqual(errors,[]);fs.writeFileSync('temp/current/report.json',JSON.stringify({date:new Date().toISOString(),sourcePrefab:'Vfx/Prefab/Vfx_FlowPath.prefab',references:{motion:behaviour.flowReferenceLength,appearance:behaviour.bubbleAppearanceReferenceLength,worldUnitsPerPixel:units,segments:behaviour.segmentsPerSpan},widths,rates,host,errors,htmlExported:false},null,2));console.log('PASS: source width curve, 12-step Bezier geometry, world-unit conversion, separate reference lengths, GPU fish speed compensation, initial phases, acceleration, pause and long frames.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
