'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const chrome = '/Users/lowe/.codex/cft/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const creator = process.env.COCOS_CREATOR || '/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/MacOS/CocosCreator';
const tsc = process.env.COCOS_TSC || path.resolve(path.dirname(creator), '../Resources/resources/3d/engine/node_modules/typescript/bin/tsc');

function unityAssets() {
    const dir = process.env.UNITY_SORT_FISH_ASSETS;
    if (!dir || !fs.existsSync(path.join(dir, 'Bundles'))) {
        throw Error('缺少 Unity 源目录：请设置 UNITY_SORT_FISH_ASSETS 指向包含 Bundles 的 Assets/SortFish。');
    }
    return path.resolve(dir);
}

// Multiple open projects must not silently share a preview. Probe only this
// project's Creator listeners, and verify the page even for an explicit URL.
function candidates() {
    if (process.env.CREATOR_PREVIEW_URL) return [process.env.CREATOR_PREVIEW_URL];
    if (process.platform !== 'darwin') return ['http://localhost:7456/'];
    const urls = new Set();
    const ps = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' });
    for (const line of ps.split('\n')) {
        const match = line.match(/^\s*(\d+) .*\/CocosCreator --project (.+?)(?: --|$)/);
        if (!match || path.resolve(match[2]) !== root) continue;
        const listeners = execFileSync('lsof', ['-nP', '-a', '-p', match[1], '-iTCP', '-sTCP:LISTEN', '-Fn'], { encoding: 'utf8' });
        for (const [, port] of listeners.matchAll(/^n(?:\*|127\.0\.0\.1|\[::1\]):(\d+)$/gm))
            urls.add('http://localhost:' + port + '/');
    }
    return [...urls];
}

async function previewURL() {
    for (const address of candidates()) {
        const url = new URL(address);
        if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.protocol !== 'http:')
            throw Error('CREATOR_PREVIEW_URL 只接受本机 HTTP 预览');
        try {
            const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(2500) });
            if (response.ok && /<title>\s*Cocos Creator - playable_sort_fish\s*<\/title>/.test(await response.text()))
                return url.href;
        } catch { /* Not a running Creator HTTP preview. */ }
    }
    throw Error('未找到 Fish Sort 实时预览。请检查 Creator 项目或设置 CREATOR_PREVIEW_URL，不能使用其他游戏的端口。');
}

// Only for regression scripts requiring independent contexts. Playwright's
// non-persistent launch creates a unique temp profile, removed by browser.close().
function launchIsolated(args = []) {
    fs.accessSync(chrome, fs.constants.X_OK);
    return require(process.env.PLAYWRIGHT_MODULE || 'playwright').chromium.launch({
        executablePath: chrome, headless: true, args,
    });
}
module.exports = { root, creator, tsc, chrome, unityAssets, previewURL, launchIsolated };
