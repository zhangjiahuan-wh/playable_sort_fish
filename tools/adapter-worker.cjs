'use strict';
// Run the pinned adapter in its own process, outside Creator's build hooks.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const assert = require('node:assert/strict');
const adapter = path.resolve(process.argv[2]), stage = path.resolve(process.argv[3]);
const core = path.join(adapter, 'playable-adapter-core-a6b0687e.js');
const expected = '0f4559105c28c278f3f993f209d7bca024fa33722aeb1de241ef6d3ebf0be14a';
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(core)).digest('hex'), expected, 'Adapter core changed');
assert.equal(JSON.parse(fs.readFileSync(path.join(adapter, 'package.json'))).version, '1.3.10');
global.Editor = { Project: { path: stage } };
require(core).exec3xAdapter({ buildFolderPath: path.join(stage, 'build'), adapterBuildConfig: {
    buildPlatform: 'web-mobile', exportChannels: { length: -1 }, tinify: false, isZip: true, enableSplash: false,
} }, { mode: 'serial' }).then(() => {
    // Preserve this project's host bridge and artwork notice in the isolated output.
    require(path.join(adapter, 'inject-custom-game-data.js')).run();
    assert(fs.statSync(path.join(stage, 'build/playable/playable_sort_fish.html')).size > 0);
}).catch(error => { console.error(error); process.exitCode = 1; });
