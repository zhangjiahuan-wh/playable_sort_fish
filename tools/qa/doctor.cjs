'use strict';
const fs = require('node:fs');
const { creator, tsc, chrome, previewURL, unityAssets } = require('./environment.cjs');
function check(label, fn, optional = false) {
    try { console.log('✓', label, fn()); }
    catch (e) {
        console.error(optional ? '可选项未就绪：' : '检查失败：', label, e.message);
        if (!optional) process.exitCode = 1;
    }
}
async function main() {
    console.log('Fish Sort · 只读环境检查 · Node', process.version);
    for (const [name, file] of Object.entries({ creator, tsc, chrome }))
        check(name, () => { fs.accessSync(file, name === 'tsc' ? fs.constants.R_OK : fs.constants.X_OK); return file; });
    for (const name of Object.keys(require('../../package.json').devDependencies))
        check(name, () => require.resolve(name), true);
    check('运行资源', () => {
        const entries = [...require('../../docs/art/unity-import.json').copied, ...require('../../docs/art/presentation-import.json').imported];
        for (const { target } of entries) fs.accessSync(target, fs.constants.R_OK);
        return entries.length + ' 条导入清单目标可读';
    });
    check('关卡', () => {
        const rows = require('./levels.cjs').catalog();
        const falling = rows.filter(r => r.type === 1).length;
        const saved = rows.find(r => r.saved);
        return rows.length + ' 关（下落 ' + falling + '，固定 ' + (rows.length - falling) + '），场景 L' + saved.id + ' / ' + saved.seconds + 's';
    });
    check('Unity 源目录（仅重导或比对需要）', unityAssets, true);
    try { console.log('✓ Creator 预览', await previewURL()); }
    catch (e) { console.warn('预览未连接：', e.message); }
}
main();
