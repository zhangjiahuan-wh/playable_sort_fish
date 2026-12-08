// Verify the settlement textures and browser gestures in Creator; never exports HTML.
const assert = require('node:assert/strict'), fs = require('node:fs');
let pw; try { pw = require('playwright'); } catch { pw = require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
const texts = require('../assets/resources/bus-ui/texts.json');
(async () => {
 const browser = await pw.chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const errors = [], results = [];
 try {
  fs.mkdirSync('temp/preview', {recursive:true});
  for (const language of ['zh-cn','zh-Hant-HK','ja-JP','ar-SA','xx-XX']) {
   const page = await browser.newPage({viewport:{width:360,height:780},hasTouch:true,locale:language});
   page.on('pageerror', e => errors.push(e.message));
   page.on('console', m => {if(m.type()==='error') errors.push(m.text());});
   await page.addInitScript(() => {
    // Bus chooses the browser language; the former custom selector must be ignored.
    window.CustomGameData = {language:'ko',levelId:3,timeLimit:60}; window.downloadCalls = 0;
    window.supermagic = () => window.downloadCalls++;
   });
   const url = new URL(process.env.CREATOR_PREVIEW_URL || 'http://localhost:7456/');
   url.searchParams.set('lang', 'ko'); // Former URL selector must also be ignored.
   await page.goto(url.href);
   await page.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent);
   await page.evaluate(()=>{window.subject=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();});
   // Creator preview remembers the selected orientation independently of viewport size.
   if (await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;})) await page.getByRole('button',{name:'Rotate',exact:true}).click();
   const lang = await page.locator('#fish-ad-ui').getAttribute('lang');
   assert.equal(lang, {'zh-cn':'zh-cn','zh-Hant-HK':'zh-tw','ja-JP':'ja','ar-SA':'ar','xx-XX':'en'}[language]);
   assert.equal(await page.evaluate(()=>subject.session.level.id), 3);
   assert.equal(await page.evaluate(()=>subject.session.level.timeLimit),60);
   assert.equal(await page.evaluate(()=>subject.timer.string),'01:00');
   const footerStyle=await page.locator('#fish-download').evaluate(e=>{const s=getComputedStyle(e);return {image:s.backgroundImage,border:s.borderWidth};});
   assert.ok(footerStyle.image.startsWith('url("data:image/png;base64,'));assert.equal(footerStyle.border,'0px');
   assert.equal(await page.evaluate(()=>!subject.find('rect_avatar_bg')), true);
   assert.equal(await page.locator('#fish-download').innerText(), texts.play_more[lang]);
   await page.screenshot({path:`temp/preview/footer-${lang}.png`});
   await page.locator('#fish-download').tap(); assert.equal(await page.evaluate(()=>window.downloadCalls),0);
   // Select a real fish using the public input surface, so the independent CTA gesture unlocks normally.
   const point = await page.evaluate(()=>{const b=subject.session.board,p=b.slot(b.bubbles[0],0),r=document.querySelector('#GameCanvas').getBoundingClientRect(),s=Math.min(r.width/1080,r.height/2340);return {x:r.left+r.width/2+p.x*s,y:r.top+r.height/2-p.y*s};});
   await page.touchscreen.tap(point.x,point.y);
   assert.equal(await page.evaluate(()=>subject.session.started),true);
   await page.locator('#fish-download').tap(); assert.equal(await page.evaluate(()=>window.downloadCalls),1);
   await page.evaluate(()=>document.querySelector('#fish-download').click()); assert.equal(await page.evaluate(()=>window.downloadCalls),1);
   await page.evaluate(()=>{subject.session.elapsed=60;});
   await page.waitForFunction(()=>subject.adUI.failRoot?.active&&subject.adUI.failLabel.scale.x>=.99&&subject.adUI.elapsed<1);
   await page.evaluate(()=>subject.hostPause());
   const failure=await page.evaluate(()=>{const ui=subject.adUI,l=ui.failLabel.getComponent('cc.Label');return {text:l.string,fontSize:l.fontSize,bold:l.isBold,outline:l.enableOutline,shadow:l.enableShadow,elapsed:ui.elapsed,active:ui.endRoot.active,card:ui.shown};});
   assert.equal(failure.text,texts.level_failed[lang]);assert.equal(failure.fontSize,100);assert.equal(failure.bold,true);assert.equal(failure.outline,true);assert.equal(failure.shadow,true);assert.equal(failure.active,false);assert.equal(failure.card,false);
   await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>subject.adUI.elapsed),failure.elapsed);
   await page.evaluate(()=>subject.hostResume());
   assert.equal(await page.locator('#fish-result').isVisible(),false);
   assert.equal(await page.locator('#fish-download').isVisible(),false);
   await page.screenshot({path:`temp/preview/level-fail-${lang}.png`});
   await page.locator('#fish-result').waitFor({state:'visible'}); await page.waitForTimeout(900);
   assert.equal(await page.evaluate(()=>subject.adUI.failRoot.active),false);
   const labels = await page.evaluate(()=>{const ui=subject.adUI;return {title:ui.logo.getChildByName('TitleText').getComponent('cc.Label').string,button:ui.playButton.getChildByName('DownloadText').getComponent('cc.Label').string,panel:ui.logo.getComponent('cc.Sprite').spriteFrame.name,buttonAsset:ui.playButton.getComponent('cc.Sprite').spriteFrame.name,active:ui.endRoot.active,systemFont:!ui.logo.getChildByName('TitleText').getComponent('cc.Label').font&&ui.logo.getChildByName('TitleText').getComponent('cc.Label').isBold};});
   assert.equal(labels.title,texts.end_card_title[lang]);assert.equal(labels.button,texts.download_now[lang]);assert.equal(labels.panel,'end-card-panel');assert.equal(labels.buttonAsset,'end-card-button');assert.equal(labels.active,true);assert.equal(labels.systemFont,true);
   assert.equal(await page.locator('#fish-download').isVisible(),false);
   await page.screenshot({path:`temp/preview/bus-${lang}.png`});
   await page.locator('#fish-end-download').tap({force:true});assert.equal(await page.evaluate(()=>window.downloadCalls),2);
   await page.evaluate(()=>subject.hostPause());const elapsed=await page.evaluate(()=>subject.adUI.elapsed);await page.waitForTimeout(200);
   assert.equal(await page.evaluate(()=>subject.adUI.elapsed),elapsed);assert.equal(await page.locator('#fish-ad-ui').isVisible(),false);assert.equal(await page.evaluate(()=>subject.adUI.endRoot.active),false);
   await page.evaluate(()=>subject.hostResume());await page.locator('#fish-result').waitFor({state:'visible'});
   assert.equal(await page.locator('#fish-download').isVisible(),false);
   await page.setViewportSize({width:780,height:360});
   // Creator's device toolbar can stretch its canvas without updating the engine frame.
   await page.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();cc.view.setFrameSize(r.width,r.height);});
   await page.waitForTimeout(200);
   const b=await page.locator('#fish-end-download').boundingBox();assert.ok(Math.abs(b.width/b.height-800/213)<.02);assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=780&&b.y+b.height<=360);
   await page.screenshot({path:`temp/preview/bus-${lang}-landscape.png`});
   // Restart restores the footer; every ending hides it before failure/card animation.
   for (const reason of ['won','deadlock','timeout']) {
    await page.evaluate(()=>subject.adUI.reset());
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#fish-download').isVisible(),true);
    assert.equal(await page.locator('#fish-result').isVisible(),false);
    await page.evaluate(reason=>subject.adUI.finish(reason),reason);
    if (reason !== 'won') {
     assert.equal(await page.locator('#fish-download').isVisible(),false);
     const stages=await page.evaluate(reason=>{const ui=subject.adUI;ui.reset();ui.finish(reason);ui.tick(.65);const label={active:ui.failRoot.active,scale:ui.failLabel.scale.x,card:ui.shown};ui.tick(.4);const shrinking=ui.failLabel.scale.x;ui.tick(.134);const gap={active:ui.failRoot.active,card:ui.shown,mask:ui.endRoot.active};ui.tick(.501);return {label,shrinking,gap,card:ui.shown};},reason);
     assert.equal(stages.label.active,true);assert.equal(stages.label.scale,1);assert.equal(stages.label.card,false);assert.ok(stages.shrinking>1);assert.deepEqual(stages.gap,{active:false,card:false,mask:true});assert.equal(stages.card,true);
    } else assert.equal(await page.evaluate(()=>subject.adUI.failRoot.active),false);
    await page.locator('#fish-result').waitFor({state:'visible'});
    assert.equal(await page.locator('#fish-download').isVisible(),false);
   }
   const resetDuringFailure=await page.evaluate(()=>{const ui=subject.adUI;ui.reset();ui.finish('timeout');ui.tick(.65);ui.reset();return {root:ui.endRoot.active,failure:ui.failRoot.active,status:ui.failStatus.hidden,footer:ui.footer.hidden};});
   assert.deepEqual(resetDuringFailure,{root:false,failure:false,status:true,footer:false});
   await page.evaluate(()=>{subject.adUI.finish('deadlock');subject.adUI.tick(.65);subject.hostClose();});assert.equal(await page.locator('#fish-ad-ui').isVisible(),false);assert.equal(await page.evaluate(()=>subject.adUI.endRoot.active),false);
   results.push({language, resolved:lang,failure,...labels});await page.close();
  }
  assert.deepEqual(errors,[]);fs.writeFileSync('temp/preview/bus-ui-report.json',JSON.stringify({results,errors,htmlExported:false},null,2));
  console.log('PASS Bus failure label/animation/transition, countdown parameter, yellow CTA, 5 locales, trusted jumps, footer visibility for every ending/reset, pause, close and landscape.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
