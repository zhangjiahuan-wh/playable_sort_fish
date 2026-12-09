// Creator live preview only. No build or HTML export.
const assert = require('node:assert/strict');
const fs = require('node:fs');
let pw; try { pw = require('playwright'); } catch { pw = require('/Users/liuwankun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
(async () => {
    const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
    const errors = [];
    fs.mkdirSync('temp/preview', { recursive: true });
    try {
        const page = await browser.newPage({ viewport: { width: 600, height: 1000 } });
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        await page.addInitScript(() => { window.CustomGameData = { levelId: 10, timeLimit: 60 }; });
        await page.goto(process.env.CREATOR_PREVIEW_URL || 'http://localhost:7456/');
        await page.waitForFunction(() => window.cc?.director.getScene()?.getChildByName('Canvas')?.getComponent('Playable')?.readySent, null, { timeout: 60000 });
        await page.evaluate(() => { window.subject = cc.director.getScene().getChildByName('Canvas').getComponent('Playable'); cc.profiler?.hideStats(); });
        if (await page.evaluate(() => { const r = document.querySelector('#GameCanvas').getBoundingClientRect(); return r.width > r.height; })) await page.getByRole('button', { name: 'Rotate', exact: true }).click();
        await page.waitForFunction(() => subject.session.board.falling.settled && subject.currentNodes.every(c => c.ready), null, { timeout: 30000 });
        const initial = await page.evaluate(() => ({ id: subject.session.level.id, type: subject.session.level.type, total: subject.session.board.total, pending: subject.session.board.falling.pending, visible: subject.session.board.bubbles.filter(b => b.visible).length, state: subject.session.state, error: subject.error }));
        assert.equal(initial.id, 10); assert.equal(initial.type, 1); assert.equal(initial.total, 60); assert.ok(initial.pending > 0); assert.equal(initial.state, 'playing'); assert.equal(initial.error, '');
        await page.screenshot({ path: 'temp/preview/falling-level-10.png' });
        await page.evaluate(() => subject.hostPause());
        const frozen = await page.evaluate(() => JSON.stringify({ centers: subject.session.board.bubbles.map(b => b.center), pending: subject.session.board.falling.pending }));
        await page.waitForTimeout(350);
        assert.equal(await page.evaluate(() => JSON.stringify({ centers: subject.session.board.bubbles.map(b => b.center), pending: subject.session.board.falling.pending })), frozen);
        await page.evaluate(() => subject.hostResume());
        const points = await page.evaluate(() => {
            const b = subject.session.board, target = b.bubbles[0], source = b.bubbles.find(v => v !== target && b.falling.operable(v) && v.front.some(id => b.fishes.get(id).species === 1));
            const fish = source.front.find(id => b.fishes.get(id).species === 1), r = document.querySelector('#GameCanvas').getBoundingClientRect(), scale = Math.min(r.width / 1080, r.height / 2340);
            const screen = p => ({ x: r.left + r.width / 2 + p.x * scale, y: r.top + r.height / 2 - p.y * scale });
            return { from: screen(subject.painted.get(fish)), to: screen(target.center), target: target.id };
        });
        await page.mouse.move(points.from.x, points.from.y); await page.mouse.down(); await page.mouse.move(points.to.x, points.to.y, { steps: 16 }); await page.mouse.up();
        await page.waitForFunction(() => subject.session.board.eliminated === 3, null, { timeout: 15000 });
        assert.equal(await page.evaluate(id => subject.session.board.bubbles[id].visible, points.target), false);
        await page.waitForFunction(pending => subject.session.board.falling.pending < pending, initial.pending, { timeout: 15000 });
        await page.screenshot({ path: 'temp/preview/falling-level-10-after-merge.png' });
        // Complete the source level via accepted action APIs; the first triple above used a real pointer.
        const result = await page.evaluate(() => {
            const session = subject.session, b = session.board;
            for (let frame = 0; frame < 15000 && session.state === 'playing'; frame++) {
                if (b.stable) {
                    const active = b.bubbles.filter(v => v.visible && !v.phase && b.falling.operable(v)), candidates = [];
                    for (let species = 1; species <= 20; species++) {
                        const count = v => v.front.filter(id => b.fishes.get(id).species === species).length;
                        if (active.reduce((n, v) => n + count(v), 0) < 3) continue;
                        for (const target of active.filter(v => v.type === 1 && count(v) > 0 && v.front.length === count(v) && v.front.length < 3)) candidates.push({ species, target, count: count(target) });
                    }
                    candidates.sort((a, c) => c.count - a.count);
                    if (candidates.length) {
                        const { species, target } = candidates[0], source = active.find(v => v !== target && v.front.some(id => b.fishes.get(id).species === species));
                        if (!b.clickMove(source.front.find(id => b.fishes.get(id).species === species), target.id, target.center)) throw Error('solver move rejected');
                    }
                }
                session.advance(1 / 60);
            }
            subject.render();
            return { state: session.state, eliminated: b.eliminated, groups: b.groups, pending: b.falling.pending };
        });
        assert.deepEqual(result, { state: 'won', eliminated: 60, groups: 20, pending: 0 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: 'temp/preview/falling-level-10-cleared.png' });
        await page.evaluate(() => subject.restart());
        assert.equal(await page.evaluate(() => subject.session.board.eliminated), 0);
        assert.equal(await page.evaluate(() => subject.session.level.id), 10);
        assert.deepEqual(errors, []);
        fs.writeFileSync('temp/preview/falling-report.json', JSON.stringify({ initial, pauseFreezes: true, realPointerTriple: true, supplyResumed: true, fullClear: result, restart: true, errors, htmlExported: false }, null, 2));
        console.log('PASS: level 10 loads, falls, blocks supply, freezes on pause, accepts real mouse triple, resumes supply, clears all 60 fish and restarts.');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
