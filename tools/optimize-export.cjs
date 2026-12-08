'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { execFileSync } = require('node:child_process'), assert = require('node:assert/strict');
const { files, sha } = require('./playable-integrity.cjs');

function assertExportCopy(project) {
    const parts = fs.realpathSync(project).split(path.sep);
    assert(parts.at(-1) === 'project' && /^\d{8}-\d{6}$/.test(parts.at(-2)) && parts.at(-3) === 'playable-export'
        && parts.at(-4) === 'temp', 'Optimization may only modify an isolated export project');
}
function selectedFish(project, creator) {
    const resources = path.join(project, 'assets/resources');
    // Use the game's parser, including legacy shared queues, rather than maintaining a second level schema.
    const compiler = process.env.COCOS_TSC || path.resolve(path.dirname(creator), process.platform === 'darwin'
        ? '../Resources/resources/3d/engine/node_modules/typescript/bin/tsc' : 'resources/resources/3d/engine/node_modules/typescript/bin/tsc');
    const ts = require(path.resolve(path.dirname(compiler), '..'));
    const source = fs.readFileSync(path.join(project, 'assets/scripts/core/Level.ts'), 'utf8'), exports = {};
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports });
    const used = new Set(), levels = [];
    for (const row of files(path.join(resources, 'levels')).filter(r => r.path.endsWith('.json'))) {
        const level = exports.parseLevel(JSON.parse(fs.readFileSync(row.file)));
        for (const p of level.positions) for (const layer of p.queue) for (const id of layer) used.add(id);
        for (const queue of level.shared) for (const layer of queue) for (const id of layer) used.add(id);
        levels.push({ path: 'assets/resources/levels/' + row.path, sha256: sha(fs.readFileSync(row.file)) });
    }
    assert(levels.length, 'No saved export levels');
    for (const id of used) for (const ext of ['json','png'])
        assert(fs.existsSync(path.join(resources, `unity/motion/fish-${id}.${ext}`)), 'Missing fish animation for saved level: ' + id);
    return { used, levels };
}
function trimFish(project, selection) {
    const assets = path.join(project, 'assets'), directory = path.join(assets, 'resources/fish');
    // Scene/prefab/material references also keep an image alive, even if no exported JSON currently uses it.
    const references = files(assets).filter(r => /\.(scene|prefab|mtl|json)$/.test(r.path)).map(r => fs.readFileSync(r.file, 'utf8')).join('\n');
    const removed = [], retained = [];
    for (const row of (fs.existsSync(directory) ? files(directory) : []).filter(r => /^fish-\d+\.png$/.test(r.path))) {
        const id = Number(row.path.match(/\d+/)[0]), meta = JSON.parse(fs.readFileSync(row.file + '.meta'));
        const hex = meta.uuid.replaceAll('-', ''), compressed = hex.slice(0, 2) + Buffer.from(hex.slice(2), 'hex').toString('base64');
        const referenced = references.includes(meta.uuid) || references.includes(compressed);
        if (selection.used.has(id) || referenced) { retained.push({ id, reason: selection.used.has(id) ? 'saved-level' : 'asset-reference' }); continue; }
        const bytes = fs.readFileSync(row.file);
        removed.push({ path: 'assets/resources/fish/' + row.path, bytes: bytes.length, sha256: sha(bytes), uuid: meta.uuid });
        fs.unlinkSync(row.file); fs.unlinkSync(row.file + '.meta');
    }
    return { levels: selection.levels, levelSpecies: Array.from(selection.used).sort((a,b) => a-b), retained, removed,
        removedBytes: removed.reduce((sum,r) => sum+r.bytes, 0) };
}
function optimize(project, creator, profile) {
    assertExportCopy(project); assert(['lossless', 'compact'].includes(profile));
    const fish = trimFish(project, selectedFish(project, creator));
    const output = execFileSync(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
        [path.join(project, 'tools/encode-export-images.py'), project, profile], { encoding: 'utf8', timeout: 300000, maxBuffer: 10*1024*1024 });
    const images = JSON.parse(output);
    assert.equal(images.status, 'PASSED');
    return { schemaVersion: 1, status: 'PASSED', profile, fish, ...images, sourceArtworkModified: false,
        animationDataModified: false };
}
module.exports = { optimize, assertExportCopy, selectedFish, trimFish };
