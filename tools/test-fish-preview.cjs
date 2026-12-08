// Validate the actual 20 source animations in Creator preview. No HTML export.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
let pw;try{pw=require('playwright');}catch{pw=require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');}
const source=process.env.UNITY_SORT_FISH_ASSETS||'/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish';
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
for(let id=1;id<=20;id++){
 const base=`assets/resources/unity/motion/fish-${id}`,a=JSON.parse(fs.readFileSync(base+'.json'));
 assert.equal(hash(base+'.png'),hash(`${source}/Bundles/UI/Spine/Fish/Role_Fish_${String(id).padStart(3,'0')}.png`));
 assert.equal(a.animation,'idle');assert.equal(a.fps,24);assert.ok(a.duration>0&&a.frames.length>1);
 for(const frame of a.frames){assert.ok(frame.length>0);for(const p of frame){assert.equal(p.v.length%8,0);assert.equal(p.i.length%3,0);assert.ok(p.v.every(Number.isFinite));assert.ok(p.i.every(i=>Number.isInteger(i)&&i>=0&&i<p.v.length/8));}}
 assert.ok(a.frames.some(f=>JSON.stringify(f)!==JSON.stringify(a.frames[0])),`fish ${id}: animated geometry`);
}
(async()=>{
 const browser=await pw.chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(()=>{window.CustomGameData={levelId:24};});
  await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');
  await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent,null,{timeout:60000});
  if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
  const checked=await page.evaluate(()=>{
   cc.profiler?.hideStats();const g=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');g.session.paused=true;g.enabled=false;
   const meshType=[...g.fishNodes.values()].map(n=>n.getComponent('UnityMesh')).find(Boolean).constructor;
   for(const n of g.root.children)if(n.name!=='Unity.GamePlayBg')n.active=false;
   const result=[];
   for(let id=1;id<=20;id++){
    const a=g.animations.get(`fish-${id}`),atlas=g.art.get(`fish-${id}`);
    if(!a||!atlas)throw Error(`fish ${id}: missing loaded animation/atlas`);
    const node=g.makeNode(`AnimationCheck.${id}`,g.root,1,1);node.setPosition(((id-1)%6)*170-425,650-Math.floor((id-1)/6)*235);node.setScale(180,180,1);
    const mesh=node.addComponent(meshType);mesh.spriteFrame=atlas;mesh.sample(a,0);const first=JSON.stringify(mesh.geometry);
    let changed=false;for(let frame=1;frame<a.frames.length;frame++){mesh.sample(a,frame/a.fps);changed ||= JSON.stringify(mesh.geometry)!==first;}
    if(!changed)throw Error(`fish ${id}: live mesh did not animate`);
    node.active=false;node.active=true;mesh.sample(a,a.duration/2);
    const vertices=mesh.geometry.reduce((n,p)=>n+p.v.length/8,0);if(mesh.renderData.vertexCount!==vertices)throw Error(`fish ${id}: invalid restored mesh`);
    const caption=g.makeNode(`Number.${id}`,g.root,150,40);caption.setPosition(node.position.x,node.position.y-95);const label=caption.addComponent(cc.Label);label.string=String(id);label.fontSize=32;label.lineHeight=36;
    result.push(id);
   }
   return result;
  });
  assert.deepEqual(checked,Array.from({length:20},(_,i)=>i+1));await page.screenshot({path:'temp/preview/fish-1-20.png'});assert.deepEqual(errors,[]);
  fs.writeFileSync('temp/preview/fish-animation-report.json',JSON.stringify({checked,originalAtlasPixels:true,animatedGeometry:true,errors,htmlExported:false},null,2));
  console.log('PASS: all 20 original atlases match Unity; every idle animation has valid moving geometry and renders/restores in live Creator preview.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
