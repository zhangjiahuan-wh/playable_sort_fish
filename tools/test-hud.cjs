// Inspect the authored HUD in Creator's live preview. No HTML export.
const assert=require('node:assert/strict'),fs=require('node:fs');
const modules='/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/';
let playwright,sharp;try{playwright=require('playwright');}catch{playwright=require(modules+'playwright');}try{sharp=require('sharp');}catch{sharp=require(modules+'sharp');}
(async()=>{
 const browser=await playwright.chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:600,height:1000},deviceScaleFactor:2}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');
  await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.session);
  await page.evaluate(()=>cc.profiler.hideStats());
  if(await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await page.getByRole('button',{name:'Rotate',exact:true}).click();
  await page.waitForTimeout(700);
  const hud=await page.evaluate(()=>{
   const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable'),top=c.find('top_bg'),sprite=top?.getComponent('cc.Sprite');
   const label=name=>c.find(name)?.getComponent('cc.Label');
   return {fonts:['txt_title','txt_fish_count','txt_countdown','txt_score'].map(n=>[n,label(n)?.font?.name]),top:{active:top?.active,sliced:sprite?.type===1,insets:sprite?.spriteFrame&&[sprite.spriteFrame.insetLeft,sprite.spriteFrame.insetBottom,sprite.spriteFrame.insetRight,sprite.spriteFrame.insetTop]},skin:c.find('img_level_bg').getComponent('cc.Sprite').color.toHEX(),timer:c.timer.string,total:c.progress.string};
  });
  for(const [name,font]of hud.fonts)assert.equal(font,'LibreFranklin-Black',`${name} must retain its source Black font after load`);
  assert.equal(hud.top.active,true);assert.equal(hud.top.sliced,true);assert.deepEqual(hud.top.insets,[139,140,137,140]);assert.equal(hud.skin,'5c07be');assert.equal(hud.timer,'03:00');assert.equal(hud.total,'21');
  fs.mkdirSync('temp/hud-fix',{recursive:true});
  const crop=async file=>{const png=await page.locator('#GameCanvas').screenshot(),size=await sharp(png).metadata();const viewport=await page.evaluate(()=>{const r=cc.view.getViewportRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});await sharp(png).extract({left:Math.round(viewport.x),top:Math.round(size.height-viewport.y-viewport.height),width:Math.round(viewport.width),height:Math.round(viewport.height)}).resize({width:688}).extract({left:0,top:0,width:688,height:148}).png().toFile(file);};
  await crop('temp/hud-fix/current.png');
  // Isolated visual fixture only: match the user's Unity screenshot values.
  // No level/session JSON, timer budget or gameplay data is changed.
  await page.evaluate(()=>{const c=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');c.enabled=false;c.find('txt_title').getComponent('cc.Label').string='Level 60';c.progress.string='180';c.timer.string='10:00';c.score.string='0';const color=c.find('img_level_bg').getComponent('cc.Sprite').color.clone();color.r=0x5c;color.g=0x07;color.b=0xbe;c.find('img_level_bg').getComponent('cc.Sprite').color=color;c.find('transClock').getComponent('UnityMotion').sample(0);});
  await page.waitForTimeout(100);await crop('temp/hud-fix/reference-values.png');
  assert.deepEqual(errors,[]);
  fs.writeFileSync('temp/hud-fix/report.json',JSON.stringify({date:new Date().toISOString(),hud,errors,referenceValues:'Visual fixture only: Level 60 / 180 / 10:00 / 0 / Very_Hard purple',htmlExported:false},null,2));
  console.log('PASS: source HUD Black fonts, top panel nine-slice, difficulty skin and playable values.',hud);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
