'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { parseArgs } = require('node:util');
const { root, tsc, previewURL } = require('./environment.cjs');
const ts = require(path.resolve(path.dirname(tsc), '..'));

// Use the same dependency-free parser and resource paths as Playable.
function core(name) {
    const source = fs.readFileSync(path.join(root, 'assets/scripts/core', name + '.ts'), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
    const exports = {};
    vm.runInNewContext(code.outputText, { exports });
    return exports;
}
function catalog() {
    const { LEVEL_PATHS } = core('LevelCatalog');
    const { parseLevel } = core('Level');
    const records = require('../../AiHelper/levels.json');
    const assets = path.join(root, 'assets/resources');
    const files = new Set(fs.readdirSync(path.join(assets, 'levels')).filter(f => f.endsWith('.json')));
    const scene = JSON.parse(fs.readFileSync(path.join(root, 'assets/scenes/Main.scene')));
    const saved = scene.find(c => c.node && 'levelId' in c && 'timeLimit' in c);
    assert(saved && LEVEL_PATHS[saved.levelId], '场景关卡缺失');
    const rows = [];
    for (const [id, resource] of Object.entries(LEVEL_PATHS)) {
        const file = resource + '.json';
        assert(files.delete(path.basename(file)), '资源缺失或重复：' + file);
        const level = parseLevel(JSON.parse(fs.readFileSync(path.join(assets, file))), saved.timeLimit);
        assert.equal(level.id, Number(id), file);
        const fish = [...level.positions.flatMap(p => p.queue), ...level.shared.flat()].flat();
        const species = new Set(fish);
        for (const n of species) for (const ext of ['png', 'json'])
            assert(fs.existsSync(path.join(assets, 'unity/motion/fish-' + n + '.' + ext)), '缺少鱼资源：' + n);
        const meta = records[id];
        assert(meta && ['batch', 'material', 'status'].every(k => typeof meta[k] === 'string') && meta.status,
            '请补齐 AiHelper/levels.json：L' + id);
        rows.push({ id: level.id, type: level.type, total: fish.length, species: species.size, seconds: level.timeLimit,
            batch: meta.batch, material: meta.material, status: meta.status, file, saved: saved.levelId === level.id });
    }
    assert(!files.size, '未登记的关卡文件：' + [...files]);
    for (const id of Object.keys(records)) assert(Object.hasOwn(LEVEL_PATHS, id), '管理表中多余的关卡：' + id);
    return rows;
}
async function main() {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
        type: { type: 'string' }, batch: { type: 'string' }, json: { type: 'boolean' },
    } });
    if (values.type && !['1', '2'].includes(values.type)) throw Error('--type 只能是 1（下落）或 2（固定）');
    const rows = catalog();
    const ids = new Set();
    for (const range of positionals.flatMap(p => p.split(','))) {
        const m = /^(\d+)(?:-(\d+))?$/.exec(range);
        if (!m || +m[1] > +(m[2] || m[1])) throw Error('关卡范围错误：' + range);
        for (let n = +m[1]; n <= +(m[2] || m[1]); n++) {
            if (!rows.some(r => r.id === n)) throw Error('未知关卡：' + n);
            ids.add(n);
        }
    }
    const list = rows.filter(r => (!ids.size || ids.has(r.id)) && (!values.type || r.type === +values.type)
        && (!values.batch || r.batch === values.batch));
    if (!list.length) throw Error('无匹配关卡');
    if (values.json) return console.log(JSON.stringify(list, null, 2));
    let base;
    try { base = await previewURL(); } catch (e) { console.warn(e.message); }
    console.log('关卡   玩法  鱼数/种  时限   需求  素材  状态  配置和预览（* 场景默认）');
    for (const r of list) {
        const link = base && new URL(base);
        if (link) link.searchParams.set('level', r.id);
        console.log((r.saved ? '*' : ' ') + 'L' + String(r.id).padStart(3, '0'), r.type === 1 ? '下落' : '固定',
            r.total + '/' + r.species, r.seconds + 's', r.batch || '-', r.material || '-', r.status, r.file, link?.href || '');
    }
    console.log('筛选 ' + list.length + ' / ' + rows.length + ' 关，全部关卡数据已校验');
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { catalog };
