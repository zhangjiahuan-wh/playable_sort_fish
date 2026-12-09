// Exercises shared compressed BGM and Unity effects through the live Creator preview; never builds/exports.
const assert = require('node:assert/strict'), fs = require('node:fs');
let pw; try { pw = require('playwright'); } catch { pw = require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
(async () => {
    const executablePath=process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const browser = await pw.chromium.launch({executablePath,headless:true,args:['--autoplay-policy=document-user-activation-required']});
    const errors = [], reports = [];
    try {
        for (const type of [2,1]) {
            const page = await browser.newPage({viewport:{width:600,height:1000},hasTouch:true});
            page.on('pageerror', e => errors.push(e.stack));
            page.on('console', m => { if (m.type() === 'error' || m.text().includes('[UnityAudio]')) errors.push(m.text()); });
            await page.addInitScript(type => {
                // Deterministic policy denial: headless Chromium may permit
                // autoplay for local previews despite the policy flag.
                const play=HTMLMediaElement.prototype.play;
                window.autoplayBlocked=0;
                window.audioGesture=false;
                for(const name of ['mousedown','touchstart'])window.addEventListener(name,e=>{if(e.isTrusted)window.audioGesture=true;},true);
                HTMLMediaElement.prototype.play=function(){
                    if(!window.audioGesture){
                        window.autoplayBlocked++;
                        return Promise.reject(new DOMException('User gesture required','NotAllowedError'));
                    }
                    return play.call(this);
                };
                const batches = [[1,1],[1],[2,2],[2]];
                window.CustomGameData = {timeLimit:60,level:type === 1
                    ? {id:10,type:1,version:1,bubbleSize:1,bubbles:batches.map(fishes=>({type:1,fishes}))}
                    : {id:1,type:2,version:2,bubbleSize:1,positions:batches.map((q,id)=>({id,type:1,x:id%2?300:-300,y:id<2?150:-350,queue:[q]}))}};
            }, type);
            await page.goto(process.env.CREATOR_PREVIEW_URL || 'http://localhost:7456/');
            await page.waitForFunction(() => window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent,null,{timeout:60000});
            await page.evaluate(() => {
                window.subject = cc.director.getScene().getChildByName('Canvas').getComponent('Playable'); cc.profiler?.hideStats();
                window.sounds = [];
                const play = subject.audio.play.bind(subject.audio);
                subject.audio.play = (name,volume=1,pitch=1) => { sounds.push({name,volume,pitch,state:subject.session.state}); play(name,volume,pitch); };
            });
            const loaded = await page.evaluate(() => Promise.all([...subject.audio.pools].map(async ([name,pool]) => {
                const a=pool[0].layers[0],bytes=await (await fetch(a.src)).arrayBuffer();
                const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
                return {name,ready:a.readyState,error:a.error?.message,paused:a.paused,duration:a.duration,loop:a.loop,bytes:bytes.byteLength,sha256};
            })));
            assert.equal(loaded.length,7); assert.ok(loaded.every(v=>v.ready===4&&!v.error&&v.paused),JSON.stringify({loaded,policy:await page.evaluate(()=>({blocked:window.autoplayBlocked,active:navigator.userActivation.hasBeenActive}))}));
            assert.ok(await page.evaluate(()=>autoplayBlocked>0),'BGM must attempt autoplay before any input');
            const music=loaded.find(v=>v.name==='music'),victory=loaded.find(v=>v.name==='victory');
            assert.ok(music.loop&&music.duration>57&&music.duration<57.5);
            assert.ok(!victory.loop&&victory.duration>2&&victory.duration<2.2);
            for(const [clip,file] of [[music,'gameplay_2.mp3'],[victory,'game_victory.mp3']]){
                const bytes=fs.readFileSync(`assets/resources/unity/audio/${file}`);
                assert.equal(clip.sha256,require('node:crypto').createHash('sha256').update(bytes).digest('hex'),'preview must load the newly compressed bytes');
            }
            if (await page.evaluate(() => { const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height; })) await page.getByRole('button',{name:'Rotate',exact:true}).click();
            if (type===1) await page.waitForFunction(()=>subject.session.board.falling.pending===0&&subject.session.board.falling.settled,null,{timeout:20000});
            async function screen(point) {
                const box=await page.locator('#GameCanvas').boundingBox(),scale=Math.min(box.width/1080,box.height/2340);
                return {x:box.x+box.width/2+point.x*scale,y:box.y+box.height/2-point.y*scale};
            }
            const point=await page.evaluate(()=>{const b=subject.session.board;return b.poses().find(f=>f.id===b.bubbles[1].front[0]);});
            const start=await screen(point);
            await page.mouse.click(start.x,start.y);
            await page.waitForFunction(()=>sounds.some(s=>s.name==='select'));
            await page.waitForFunction(()=>{const v=subject.audio.pools.get(subject.audio.music)[0];return v.layers.every(a=>!a.paused&&a.currentTime>0);});
            assert.equal(await page.evaluate(()=>sounds.filter(s=>s.name==='select').length),1);
            assert.equal(await page.evaluate(()=>subject.audio.pools.get('select')[0].layers[0].volume),.5);
            await page.evaluate(()=>{const a=subject.audio.pools.get('music')[0].layers[0];a.currentTime=a.duration-.15;});
            await page.waitForFunction(()=>{const a=subject.audio.pools.get('music')[0].layers[0];return !a.seeking&&!a.paused&&a.currentTime>0&&a.currentTime<1;});
            // Pause freezes BGM and an in-flight sound; resume retains their playheads.
            await page.evaluate(()=>subject.audio.play('countdown'));
            await page.waitForFunction(()=>subject.audio.pools.get('countdown')[0].layers[0].currentTime>0);
            await page.evaluate(()=>subject.hostPause());
            const before=await page.evaluate(()=>[...subject.audio.pools.values()].flatMap(p=>p.flatMap(v=>v.layers.map(a=>a.currentTime))));
            await page.waitForTimeout(200);
            const paused=await page.evaluate(()=>({times:[...subject.audio.pools.values()].flatMap(p=>p.flatMap(v=>v.layers.map(a=>a.currentTime))),all:[...subject.audio.pools.values()].every(p=>p.every(v=>v.layers.every(a=>a.paused)))}));
            assert.ok(paused.all); assert.deepEqual(paused.times,before);
            await page.evaluate(()=>subject.hostResume());
            await page.waitForFunction(()=>!subject.audio.pools.get(subject.audio.music)[0].layers[0].paused);
            // Game hide/show shares the browser visibility lifecycle handler.
            await page.evaluate(()=>subject.onHide());
            assert.ok(await page.evaluate(()=>[...subject.audio.pools.values()].every(p=>p.every(v=>v.layers.every(a=>a.paused)))));
            await page.evaluate(()=>subject.onShow());
            await page.waitForFunction(()=>!subject.audio.pools.get(subject.audio.music)[0].layers[0].paused);
            // Drag starts a fresh selection; release outside returns to origin and lands once.
            const source=await page.evaluate(()=>{const b=subject.session.board;return b.poses().find(f=>f.id===b.bubbles[1].front[0]);});
            const from=await screen(source),outside=await screen({x:480,y:850});
            await page.mouse.move(from.x,from.y); await page.mouse.down(); await page.mouse.move(outside.x,outside.y,{steps:10}); await page.mouse.up();
            await page.waitForFunction(()=>sounds.some(s=>s.name==='land'));
            assert.equal(await page.evaluate(()=>sounds.filter(s=>s.name==='land').length),1);
            assert.equal(await page.evaluate(()=>subject.audio.pools.get('land')[0].layers[0].volume),.6);
            // Cross the actual timer threshold, then force a second frame: only one warning.
            await page.evaluate(()=>{subject.session.elapsed=29.99;window.warningBefore=sounds.filter(s=>s.name==='countdown').length;});
            await page.waitForFunction(()=>sounds.filter(s=>s.name==='countdown').length===warningBefore+1);
            await page.waitForTimeout(100);
            assert.equal(await page.evaluate(()=>sounds.filter(s=>s.name==='countdown').length-warningBefore),1);
            await page.evaluate(()=>{subject.session.elapsed=0;subject.session.remainingBudget=180;const b=subject.session.board;b.clickMove(b.bubbles[1].front[0],0,b.bubbles[0].center);});
            await page.waitForFunction(()=>sounds.some(s=>s.name==='pop'));
            const burst=await page.evaluate(()=>{const v=subject.audio.pools.get('pop')[0];return {layers:v.layers.length,volume:v.layers.map(a=>a.volume),pitch:v.layers[0].playbackRate,preservesPitch:v.layers[0].preservesPitch,active:v.layers.some(a=>!a.paused)};});
            assert.equal(burst.layers,2);assert.deepEqual(burst.volume,[1,.5]);assert.equal(burst.pitch,1);assert.equal(burst.preservesPitch,false);assert.equal(burst.active,true);
            // Two simultaneous pops use independent voices and apply Unity combo tuning.
            await page.evaluate(()=>{subject.audio.recordGroups(1);subject.audio.burst(true);subject.audio.burst(true);});
            const overlap=await page.evaluate(()=>subject.audio.pools.get('pop').filter(v=>v.active).map(v=>v.layers[0].playbackRate));
            assert.ok(overlap.length>=2);assert.ok(overlap.includes(1.06));
            await page.waitForFunction(()=>subject.session.board.eliminated===3);
            await page.evaluate(()=>{const b=subject.session.board;b.clickMove(b.bubbles[3].front[0],2,b.bubbles[2].center);});
            await page.waitForFunction(()=>subject.session.state==='won');
            assert.equal(await page.evaluate(()=>sounds.filter(s=>s.name==='victory').length),1);
            await page.waitForFunction(()=>subject.audio.pools.get('victory')[0].layers[0].currentTime>0);
            assert.ok(await page.evaluate(()=>subject.audio.pools.get(subject.audio.music)[0].layers.every(a=>a.paused)));
            // Restart rebuilds Board event bindings and re-arms the countdown.
            await page.evaluate(()=>{subject.restart();subject.session.select();});
            await page.waitForFunction(()=>!subject.audio.pools.get(subject.audio.music)[0].layers[0].paused);
            if(type===1)await page.waitForFunction(()=>subject.session.board.falling.pending===0&&subject.session.board.falling.settled);
            await page.evaluate(()=>{const b=subject.session.board;b.begin(b.bubbles[1].front[0],8,b.bubbles[1].center);b.cancel();window.landBefore=sounds.filter(s=>s.name==='land').length;});
            await page.waitForFunction(()=>sounds.filter(s=>s.name==='land').length===landBefore+1);
            await page.evaluate(()=>{window.warningBefore=sounds.filter(s=>s.name==='countdown').length;subject.session.elapsed=29.99;});
            await page.waitForFunction(()=>sounds.filter(s=>s.name==='countdown').length===warningBefore+1);
            await page.evaluate(()=>{subject.session.elapsed=59.99;});
            await page.waitForFunction(()=>subject.session.state==='timeout');
            await page.waitForFunction(()=>subject.audio.pools.get('fail')[0].layers[0].currentTime>0);
            assert.equal(await page.evaluate(()=>sounds.filter(s=>s.name==='fail').length),1);
            if(type===2){
                await page.evaluate(()=>{
                    subject.restart(); const b=subject.session.board;
                    b.bubbles.splice(2);b.bubbles[0].front=[0,1,3];b.bubbles[1].front=[2,4,5];
                    b.bubbles.forEach(v=>v.front.forEach((id,slot)=>b.fishes.get(id).slot=slot));
                });
                await page.waitForFunction(()=>subject.session.state==='deadlock');
                assert.equal(await page.evaluate(()=>sounds.filter(s=>s.name==='fail').length),2);
            }
            await page.evaluate(()=>subject.hostClose());
            assert.ok(await page.evaluate(()=>[...subject.audio.pools.values()].every(p=>p.every(v=>v.layers.every(a=>a.paused)))));
            await page.evaluate(()=>subject.onDestroy());
            assert.equal(await page.evaluate(()=>subject.audio.pools.size),0);
            reports.push({type,loaded,burst,overlap,events:await page.evaluate(()=>sounds),checks:['gesture unlock','compressed BGM/victory hashes and durations','music loops at track end','selection','cancel return landing','30-second threshold once','overlap','combo pitch/gain','pause/resume','victory','restart event bindings','timeout','host close','dispose']});
            await page.close();
        }
        // A real touch gesture must unlock playback as well as select a fish.
        const touch=await browser.newPage({viewport:{width:600,height:1000},hasTouch:true});
        touch.on('pageerror',e=>errors.push(e.stack));
        await touch.addInitScript(()=>{window.CustomGameData={levelId:3};});
        await touch.goto(process.env.CREATOR_PREVIEW_URL || 'http://localhost:7456/');
        await touch.waitForFunction(()=>window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent);
        await touch.evaluate(()=>{window.subject=cc.director.getScene().getChildByName('Canvas').getComponent('Playable');});
        if(await touch.evaluate(()=>{const r=document.querySelector('#GameCanvas').getBoundingClientRect();return r.width>r.height;}))await touch.getByRole('button',{name:'Rotate',exact:true}).click();
        const point=await touch.evaluate(()=>{const b=subject.session.board,p=b.slot(b.bubbles[0],0),r=document.querySelector('#GameCanvas').getBoundingClientRect(),s=Math.min(r.width/1080,r.height/2340);return {x:r.left+r.width/2+p.x*s,y:r.top+r.height/2-p.y*s};});
        await touch.touchscreen.tap(point.x,point.y);
        await touch.waitForFunction(()=>subject.session.started&&subject.audio.pools.get('music')[0].layers[0].currentTime>0&&subject.audio.pools.get('select')[0].layers[0].currentTime>0);
        await touch.close();
        // A permissive ad WebView/browser must start music with no interaction.
        const autoplay=await pw.chromium.launch({executablePath,headless:true,args:['--autoplay-policy=no-user-gesture-required']});
        try {
            for(const type of [1,2]){
                const page=await autoplay.newPage();
                page.on('pageerror',e=>errors.push(e.stack));
                await page.addInitScript(type=>{window.CustomGameData={levelId:type===1?10:3};},type);
                await page.goto(process.env.CREATOR_PREVIEW_URL || 'http://localhost:7456/');
                await page.waitForFunction(type=>{
                    const c=window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable'),v=c?.audio.pools.get('music')?.[0];
                    return c?.readySent && !c.session.started && v.layers.every(a=>!a.paused&&a.currentTime>0);
                },type,{timeout:60000});
                await page.close();
            }
        } finally {await autoplay.close();}
        assert.deepEqual(errors,[]);
        fs.mkdirSync('temp/preview',{recursive:true});fs.writeFileSync('temp/preview/audio-report.json',JSON.stringify({reports,errors,autoplayWithoutGesture:true,blockedAutoplayRecoversOnGesture:true,touchUnlock:true,deadlockFailure:true,hideShow:true,htmlExported:false},null,2));
        console.log('PASS: V1/V2 shared compressed music + six sounds decoded and played; real pointer selection/return, landing, countdown, merge, overlap/combo, pause, victory/failure, restart, close and disposal.');
    } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
