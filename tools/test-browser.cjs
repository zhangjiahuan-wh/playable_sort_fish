const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
let playwright;
try { playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); }
catch { playwright = require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
const root = path.resolve(__dirname, '..'), html = path.resolve(process.env.PLAYABLE_HTML || path.join(root, 'build/playable/playable_sort_fish.html'));
const bytes = fs.statSync(html).size; assert.ok(bytes > 0); if (process.env.ENFORCE_SIZE === '1') assert.ok(bytes < 5_000_000);
const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-sort-html-'));
fs.copyFileSync(html, path.join(isolated, 'playable.html'));
const url = pathToFileURL(path.join(isolated, 'playable.html')).href;
const outputs = path.resolve(process.env.PLAYABLE_REPORT_DIR || path.join(root, 'temp/browser')); fs.mkdirSync(outputs, { recursive: true });
const reports = [], errors = [], external = [];
const record = message => { reports.push(message); console.log(message); };
let browser;
async function setup(options = {}) {
    const context = await browser.newContext({ viewport: options.desktop ? { width: 1000, height: 850 } : { width: 360, height: 780 }, hasTouch: !options.desktop, isMobile: !options.desktop });
    await context.addInitScript(({ limit, preclose }) => {
        window.__testSignals = { ready: 0, playableReady: 0, ended: [], analytics: [] };
        window.CustomGameData = limit ? { timeLimit: limit } : {};
        window.addEventListener('bubble-sort:ready', () => window.__testSignals.ready++);
        window.addEventListener('playable:ready', () => window.__testSignals.playableReady++);
        window.addEventListener('bubble-sort:ended', e => window.__testSignals.ended.push(e.detail.reason));
        window.addEventListener('playable:analytics', e => {
            window.__testSignals.analytics.push(e.detail.name);
            if (preclose && e.detail.name === 'LOADING') queueMicrotask(() => window.gameClose());
        });
    }, { limit: options.limit, preclose: options.preclose });
    await context.route('**/*', route => {
        const u = route.request().url();
        if (/^(file|blob|data):/.test(u)) return route.continue();
        external.push(u); return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', e => { errors.push(e.message); console.error('PAGE ERROR:', e.message); });
    page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.error('CONSOLE ERROR:', m.text()); } });
    let frame;
    if (options.iframe) {
        fs.writeFileSync(path.join(isolated, 'harness.html'), '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:360px;height:780px}</style><iframe src="playable.html"></iframe>');
        await page.goto(pathToFileURL(path.join(isolated, 'harness.html')).href);
        frame = await (await page.locator('iframe').elementHandle()).contentFrame();
    } else { await page.goto(url); frame = page.mainFrame(); }
    await frame.waitForFunction(() => window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.session, null, { timeout: 60000 });
    await frame.waitForFunction(() => cc.director.getScene().getChildByName('Canvas').getComponent('Playable').currentNodes.every(c => c.ready), null, { timeout: 30000 });
    return { page, frame, context, mobile: !options.desktop, cdp: await context.newCDPSession(page) };
}
async function state(t) {
    return t.frame.evaluate(() => {
        const c = cc.director.getScene().getChildByName('Canvas').getComponent('Playable'), s = c.session, b = s.board;
        const effects = [...c.effectNodes.values()];
        return { state: s.state, started: s.started, remaining: s.remaining, budget: s.remainingBudget, selected: c.selected, pointer: !!c.pointer, drag: !!b.drag, eliminated: b.eliminated, total: b.total, stable: b.stable, moves: b.moves.length, phase: b.belts.map(b => b.travel), bubbles: b.bubbles.map(b => ({ id: b.id, type: b.type, visible: b.visible, phase: b.phase, center: b.center, radius: b.radius, front: b.front })), poses: b.poses(), signals: window.__testSignals, hasResult: !!c.find('Result'), fishNodes: c.fishNodes.size, error: c.error,
            effects: { count: effects.length, particles: effects.some(e => e.particles.particleCount > 0), order: effects.every(e => e.node.parent.name === 'Unity.BurstEffects' && e.particles.node.parent.name === 'Unity.BurstEffects'), oneShot: effects.every(e => e.particles.emitters.every(em => [...em.burst].every(k => k < 1000))) } };
    });
}
async function screen(t, p) {
    const v = await t.frame.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const box = t.frame === t.page.mainFrame() ? { x: 0, y: 0 } : await t.page.locator('iframe').boundingBox();
    const scale = Math.min(v.w / 1080, v.h / 2340);
    return { x: box.x + v.w / 2 + p.x * scale, y: box.y + v.h / 2 - p.y * scale };
}
async function tap(t, p) { const a = await screen(t, p); if (t.mobile) await t.page.touchscreen.tap(a.x, a.y); else await t.page.mouse.click(a.x, a.y); }
async function drag(t, from, to) {
    const a = await screen(t, from), b = await screen(t, to);
    if (!t.mobile) { await t.page.mouse.move(a.x, a.y); await t.page.mouse.down(); await t.page.mouse.move(b.x, b.y, { steps: 12 }); await t.page.mouse.up(); }
    else {
        await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 11 }] });
        for (let i = 1; i <= 12; i++) await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12, id: 11 }] });
        await t.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
}
async function settled(t) { await t.frame.waitForFunction(() => cc.director.getScene().getChildByName('Canvas').getComponent('Playable').session.board.stable, { timeout: 10000 }); }
(async () => {
    browser = await playwright.chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] });
    let t = await setup({ desktop: true }); let s = await state(t);
    assert.equal(s.error, ''); assert.equal(s.total, 21); assert.equal(s.signals.ready, 1); assert.equal(s.signals.playableReady, 1);
    const artState = () => t.frame.evaluate(() => {
        const c = cc.director.getScene().getChildByName('Canvas').getComponent('Playable');
        const mesh = [...c.fishNodes.values()][0].getComponent('UnityMesh');
        return { mesh: mesh.geometry[0].v, atlasWidth: mesh.spriteFrame.texture.width, filmUV: [...c.filmNodes.values()][0].node.getComponent(cc.Sprite).spriteFrame.uv, motions: c.animations.size, activeTime: c.activeTime };
    });
    const artBefore = await artState(); await t.page.waitForTimeout(230); const artAfter = await artState();
    assert.ok(artBefore.atlasWidth >= 128); assert.equal(artBefore.motions, 9);
    assert.notDeepEqual(artBefore.mesh, artAfter.mesh, 'original fish mesh must animate');
    assert.equal(Math.min(...artBefore.filmUV), 0); assert.equal(Math.max(...artBefore.filmUV), 1);
    assert.equal(s.hasResult, false);
    record('Unity art: original atlas meshes animate, nine fish/effect motions loaded, film UV keeps full original domain');
    await tap(t, { x: 490, y: 560 }); assert.equal((await state(t)).started, false);
    const fish = s.bubbles[0].front[0];
    await tap(t, s.poses.find(p => p.id === fish)); assert.equal((await state(t)).selected, fish);
    await tap(t, s.bubbles[3].center); await settled(t); assert.ok((await state(t)).bubbles[3].front.includes(fish));
    await t.frame.evaluate(() => cc.director.getScene().getChildByName('Canvas').getComponent('Playable').restart()); s = await state(t); assert.equal(s.bubbles[3].front.length, 0); assert.ok(s.budget < 180);
    const f2 = s.bubbles[0].front[0]; await drag(t, s.poses.find(p => p.id === f2), s.bubbles[4].center); await settled(t); assert.ok((await state(t)).bubbles[4].front.includes(f2));
    await t.frame.evaluate(() => pauseGame()); s = await state(t); await t.page.waitForTimeout(400); let paused = await state(t); assert.equal(paused.remaining, s.remaining); assert.deepEqual(paused.phase, s.phase);
    const still = await artState(); await t.page.waitForTimeout(180); assert.deepEqual(await artState(), still);
    await t.frame.evaluate(() => resumeGame()); await t.page.waitForTimeout(150); assert.ok((await state(t)).remaining < s.remaining);
    await t.page.screenshot({ path: path.join(outputs, 'desktop.png') });
    await t.frame.evaluate(() => { gameClose(); gameClose(); gameStart(); resumeGame(); }); await t.page.waitForTimeout(100); s = await state(t); assert.equal(s.state, 'closed'); assert.deepEqual(s.signals.ended, ['closed']);
    await tap(t, { x: 0, y: -175 }); assert.equal((await state(t)).state, 'closed');
    record('Desktop: blank clicks, click transfer, drag, restart budget, pause/resume, close terminal and idempotent'); await t.context.close();

    t = await setup(); s = await state(t); let burstFrames = 0, particleFrames = 0;
    await t.page.screenshot({ path: path.join(outputs, 'mobile.png') });
    // Exercise every demo layer and both belt sizes using real touch drags.
    for (let species = 1; species <= 7; species++) {
        const deadline = Date.now() + 60000;
        while (true) {
            s = await state(t);
            if (s.effects.count) { burstFrames++; if (s.effects.particles) particleFrames++; assert.ok(s.effects.order, 'burst must remain behind fish'); assert.ok(s.effects.oneShot, 'one-shot bursts must not repeat'); }
            if (!s.poses.some(p => p.species === species) && s.eliminated >= species * 3) break;
            assert.ok(Date.now() < deadline, `species ${species} failed to complete`);
            assert.ok(['playing', 'winning', 'won'].includes(s.state), s.state);
            if (s.moves || s.drag) { await t.page.waitForTimeout(100); continue; }
            const visible = s.bubbles.filter(b => b.visible && !b.phase && Math.abs(b.center.x) < 450);
            const host = visible.find(b => b.type === 1 && s.poses.some(p => p.bubble === b.id && !p.depth && !p.escaping && p.species === species));
            const target = host && (host.front.length > 1 || species === 7) ? host : visible.find(b => b.type === 1 && !b.front.length);
            const source = target && s.poses.find(p => p.bubble !== target.id && p.species === species && !p.depth && !p.escaping && Math.abs(p.x) < 450 && s.bubbles[p.bubble].visible && !s.bubbles[p.bubble].phase);
            if (target && source) await drag(t, source, target.center);
            await t.page.waitForTimeout(120);
        }
    }
    await t.frame.waitForFunction(() => cc.director.getScene().getChildByName('Canvas').getComponent('Playable').session.state === 'won');
    s = await state(t); assert.equal(s.eliminated, 21); assert.deepEqual(s.signals.ended, ['won']); assert.equal(s.hasResult, false); assert.ok(burstFrames > 0 && particleFrames > 0);
    await t.page.screenshot({ path: path.join(outputs, 'mobile-win.png') });
    record('360×780 mobile touch: 21 fish cleared through rear queues and both conveyors; natural burst particles behind fish without repeated one-shot emissions; no settlement UI'); await t.context.close();

    t = await setup({ limit: 1.5, iframe: true }); s = await state(t); assert.ok(s.remaining <= 1.5);
    await t.page.screenshot({ path: path.join(outputs, 'mobile-iframe.png') });
    await tap(t, s.poses.find(p => p.id === s.bubbles[0].front[0]));
    await t.frame.waitForFunction(() => cc.director.getScene().getChildByName('Canvas').getComponent('Playable').session.state === 'timeout');
    s = await state(t); assert.equal(s.remaining, 0); assert.deepEqual(s.signals.ended, ['timeout']);
    assert.equal(s.hasResult, false);
    record('360×780 iframe: touch coordinates and configurable short timeout without settlement UI'); await t.context.close();

    t = await setup({ preclose: true }); s = await state(t); assert.equal(s.state, 'closed'); assert.equal(s.signals.ready, 0); assert.equal(s.signals.playableReady, 0);
    record('Host close before engine load remains closed and never reports ready'); await t.context.close();
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    const report = { date: new Date().toISOString(), html, bytes, sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(html)).digest('hex'), status: 'PASSED', results: reports, burstFrames, particleFrames, errors, externalRequests: external, physicalDevices: 'NOT_TESTED' };
    fs.writeFileSync(path.join(outputs, 'report.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify(report, null, 2));
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { if (browser) await browser.close(); fs.rmSync(isolated, { recursive: true, force: true }); });
