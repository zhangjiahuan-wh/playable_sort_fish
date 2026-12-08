// Creator live preview only; never builds or exports HTML.
const assert = require('node:assert/strict'), fs = require('node:fs');
let pw; try { pw = require('playwright'); } catch { pw = require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
(async()=>{
    const browser = await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
    const errors = [], reports = [];
    fs.mkdirSync('temp/adaptation',{recursive:true});
    try {
        const page = await browser.newPage({viewport:{width:1080,height:1000},deviceScaleFactor:1});
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
        await page.addInitScript(()=>{window.CustomGameData={levelId:24};});
        await page.goto(process.env.CREATOR_PREVIEW_URL||'http://localhost:7456/');
        await page.waitForFunction(()=>{
            const c = window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable');
            return c?.readySent && c.find('board_edge') && c.session.board.fishHud && c.currentNodes.every(n=>n.ready);
        },null,{timeout:60000});
        await page.evaluate(()=>{window.subject=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');cc.profiler?.hideStats();});
        for (const [width,height] of [[360,780],[390,844],[360,900],[768,1024],[1024,768]]) {
            await page.evaluate(({width,height})=>cc.view.setFrameSize(width,height),{width,height});
            await page.waitForTimeout(250);
            const r = await page.evaluate(()=>{
                const c=subject,visible=cc.view.getVisibleSize(),viewport=cc.view.getViewportRect(),root=c.root.getComponent('cc.UITransform');
                const position=name=>{const p=root.convertToNodeSpaceAR(c.find(name).worldPosition);return {x:p.x,y:p.y};};
                const size=name=>{const s=c.find(name).getComponent('cc.UITransform').contentSize;return {width:s.width,height:s.height};};
                const edges=c.find('board_edge');
                return {levelId:c.session.level.id,belts:c.session.board.belts.length,visible,viewport,frame:cc.view.getFrameSize(),top:position('trans_top'),countdown:position('rect_countdown'),content:size('adapter_top'),background:size('Unity.GamePlayBg'),topBg:size('top_bg'),fishCounterAbsent:!c.find('txt_fish_count')&&!c.find('img_fish_count'),target:c.session.board.fishHud,scoreAbsent:!c.find('score')&&!c.find('img_star'),
                    edges:edges.children.map(n=>({name:n.name,x:n.position.x,size:size(n.name),sprite:!!n.getComponent('cc.Sprite').spriteFrame,masks:n.children.map(m=>({color:m.getComponent('cc.Sprite').color.toHEX(),size:size(m.name)}))})),
                    order:edges.getSiblingIndex()>c.movingLayer.getSiblingIndex()&&edges.getSiblingIndex()<c.find('UIGameLevelView').getSiblingIndex(),rootScale:c.root.scale,error:c.error};
            });
            const near=(a,b)=>assert.ok(Math.abs(a-b)<.1,`${a} != ${b}`);
            assert.equal(r.levelId,24);assert.equal(r.belts,1);
            near(r.visible.width/r.visible.height,width/height);
            assert.ok(r.visible.width>=1080-.1 && r.visible.height>=2340-.1);
            near(r.viewport.x,0);near(r.viewport.y,0);
            near(r.top.y,r.visible.height/2);near(r.countdown.x,0);
            near(r.content.width,Math.min(r.visible.width,1200));
            assert.ok(r.topBg.width>=r.visible.width-.1 && r.background.width>=r.visible.width-.1 && r.background.height>=r.visible.height-.1,JSON.stringify({visible:r.visible,topBg:r.topBg,background:r.background}));
            assert.equal(r.fishCounterAbsent,true);near(r.target.x,0);near(r.target.y,r.visible.height/2+160);assert.equal(r.scoreAbsent,true);
            assert.equal(r.order,true);assert.equal(r.edges.length,2);assert.equal(r.error,'');
            assert.equal(r.rootScale.x,1);assert.equal(r.rootScale.y,1);
            for(const e of r.edges){assert.equal(e.sprite,true);assert.ok(e.size.height>=r.visible.height-.1);assert.equal(e.masks.length,1);assert.equal(e.masks[0].color,'04071a');}
            await page.locator('#GameCanvas').screenshot({path:`temp/adaptation/${width}x${height}.png`});
            reports.push({width,height,...r});
        }
        await page.evaluate(()=>subject.restart());
        assert.equal(await page.evaluate(()=>Math.abs(subject.session.board.fishHud.y-cc.view.getVisibleSize().height/2-160)<.1),true);
        assert.deepEqual(errors,[]);
        fs.writeFileSync('temp/adaptation/report.json',JSON.stringify({reports,errors,htmlExported:false},null,2));
        console.log('PASS: five viewport ratios, full background, top-anchored HUD, 1200 width cap, source edge overlays, dynamic flight targets and restart.');
    } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
