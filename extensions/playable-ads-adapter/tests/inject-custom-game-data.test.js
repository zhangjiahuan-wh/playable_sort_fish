'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IOS_LINK = 'https://example.test/ios-store-marker';
const ANDROID_LINK = 'https://example.test/android-store-marker';

function writeFixture(projectRoot, bodyMarker) {
    const scriptsDir = path.join(projectRoot, 'assets', 'scripts');
    const buildDir = path.join(projectRoot, 'build');
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(buildDir, { recursive: true });
    fs.writeFileSync(
        path.join(projectRoot, 'package.json'),
        JSON.stringify({ name: 'StoreLinkFixture' }),
        'utf8'
    );
    fs.writeFileSync(
        path.join(scriptsDir, 'ChannelManager.ts'),
        'const iosLink = "' + IOS_LINK + '";\n' +
        'const androidLink = "' + ANDROID_LINK + '";\n',
        'utf8'
    );
    fs.writeFileSync(
        path.join(buildDir, 'single-file-3x.html'),
        '<!doctype html><html><head></head><body>' + bodyMarker + '</body></html>',
        'utf8'
    );
}

function assertNoStoreLinkInjection(content) {
    assert.strictEqual(content.indexOf('window.Playable' + 'StoreLinks'), -1);
    assert.strictEqual(content.indexOf('window.CustomGameData.' + 'iosLink'), -1);
    assert.strictEqual(content.indexOf('window.CustomGameData.' + 'androidLink'), -1);
    assert.strictEqual(content.indexOf('__PLAYABLE_ADAPTER_' + 'IOS_LINK__'), -1);
    assert.strictEqual(content.indexOf('__PLAYABLE_ADAPTER_' + 'ANDROID_LINK__'), -1);
    assert.strictEqual(content.indexOf(IOS_LINK), -1);
    assert.strictEqual(content.indexOf(ANDROID_LINK), -1);
}

function assertPreservedBuildData(content, expectedTime = 180, expectedLevelId = 3) {
    assert.strictEqual(content.indexOf('playableDebug'), -1);
    assert.notStrictEqual(content.indexOf('window.CustomGameData.maxClickCount = 0'), -1);
    assert.strictEqual(content.indexOf('window.CustomGameData.hintDelaySeconds'), -1);
    assert.notStrictEqual(content.indexOf("window.addEventListener('bubble-sort:ready'"), -1);
    assert.strictEqual(content.indexOf('每天玩30分钟'), -1);
    const dataScript = Array.from(content.matchAll(/<script>([\s\S]*?)<\/script>/g))
        .map(match => match[1]).find(script => script.includes('window.CustomGameData ='));
    const window = { CustomGameData: { level: { type: 2, id: 6 }, levelId: 48, timeLimit: 12 } };
    require('node:vm').runInNewContext(dataScript, { window });
    assert.strictEqual(window.CustomGameData.level.id, 6);
    assert.strictEqual(window.CustomGameData.levelId, 48);
    assert.strictEqual(window.CustomGameData.timeLimit, 12);
    assert.strictEqual(window.CustomGameData.maxClickCount, 0);
    const defaults = {};
    require('node:vm').runInNewContext(dataScript, { window: defaults });
    assert.strictEqual(defaults.CustomGameData.levelId, expectedLevelId);
    assert.strictEqual(defaults.CustomGameData.timeLimit, expectedTime);
}

function run() {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'playable-store-links-'));
    const previousEditor = global.Editor;
    const previousLevelId = process.env.PLAYABLE_DEFAULT_LEVEL_ID;
    const previousTimeLimit = process.env.PLAYABLE_DEFAULT_TIME_LIMIT;

    try {
        writeFixture(tempRoot, 'first-build');
        global.Editor = { Project: { path: tempRoot } };
        const adapter = require('../inject-custom-game-data.js');
        const outputPath = path.join(tempRoot, 'build', 'playable', 'StoreLinkFixture.html');

        adapter.run();
        const firstOutput = fs.readFileSync(outputPath, 'utf8');
        assertNoStoreLinkInjection(firstOutput);
        assertPreservedBuildData(firstOutput);
        assert.notStrictEqual(firstOutput.indexOf('first-build'), -1);

        writeFixture(tempRoot, 'second-build');
        fs.mkdirSync(path.join(tempRoot, 'assets/scenes'), { recursive: true });
        fs.writeFileSync(path.join(tempRoot, 'assets/scenes/Main.scene'), JSON.stringify([{ node: { __id__: 2 }, levelId: 24, timeLimit: 75 }]));
        adapter.run();
        const secondOutput = fs.readFileSync(outputPath, 'utf8');
        assertNoStoreLinkInjection(secondOutput);
        assertPreservedBuildData(secondOutput, 75, 24);
        assert.notStrictEqual(secondOutput.indexOf('second-build'), -1);
        assert.strictEqual(secondOutput.indexOf('first-build'), -1);

        process.env.PLAYABLE_DEFAULT_LEVEL_ID = '45';
        process.env.PLAYABLE_DEFAULT_TIME_LIMIT = '30';
        writeFixture(tempRoot, 'third-build');
        adapter.run();
        const exportedDefaults = fs.readFileSync(outputPath, 'utf8');
        assertPreservedBuildData(exportedDefaults, 30, 45);
    } finally {
        global.Editor = previousEditor;
        if (previousLevelId === undefined) delete process.env.PLAYABLE_DEFAULT_LEVEL_ID;
        else process.env.PLAYABLE_DEFAULT_LEVEL_ID = previousLevelId;
        if (previousTimeLimit === undefined) delete process.env.PLAYABLE_DEFAULT_TIME_LIMIT;
        else process.env.PLAYABLE_DEFAULT_TIME_LIMIT = previousTimeLimit;
        fs.rmSync(tempRoot, { recursive: true, force: true });
    }

    console.log('PASS: 构建不注入商店链接或模板业务，保留启动关卡/时限并使用真实就绪信号');
}

run();
