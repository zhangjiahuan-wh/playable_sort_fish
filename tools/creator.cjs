const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const creator = process.env.COCOS_CREATOR || '/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/MacOS/CocosCreator';
const compiler = process.env.COCOS_TSC || path.resolve(path.dirname(creator), '../Resources/resources/3d/engine/node_modules/typescript/bin/tsc');
const html = path.join(root, 'build/playable/playable_sort_fish.html');
function checkPackage() {
    const bytes = fs.statSync(html).size;
    if (!bytes || (process.env.ENFORCE_SIZE === '1' && bytes >= 5_000_000)) throw new Error(`HTML 大小不达标：${bytes} bytes`);
    console.log(`${html}\n${bytes.toLocaleString()} bytes（当前优先画面还原，ENFORCE_SIZE=1 可启用 5MB 门槛）`);
}
const command = process.argv[2];
if (command === 'typecheck') {
    const result = spawnSync(process.execPath, [compiler, '--noEmit', '-p', 'tsconfig.json'], { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
} else if (command === 'build') {
    fs.mkdirSync(path.join(root, 'temp'), { recursive: true });
    const log = path.join(root, 'temp/playable-build.log'), fd = fs.openSync(log, 'w'), started = Date.now();
    console.log('正在通过 Creator 3.8.7 和 playable-ads-adapter 构建…');
    const result = spawnSync(creator, ['--project', root, '--build', `configPath=${path.join(root, 'tools/build-options.json')}`], { cwd: root, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    if (result.error) throw result.error;
    const finished = /build Task \(web-mobile\) Finished/.test(fs.readFileSync(log, 'utf8'));
    if (!finished || !fs.existsSync(html) || fs.statSync(html).mtimeMs < started) throw new Error(`构建未产生新的 HTML，查看 ${log}（退出码 ${result.status}）`);
    checkPackage(); console.log(`构建日志：${log}`);
} else if (command === 'size') checkPackage();
else throw new Error('用法：node tools/creator.cjs typecheck|build|size');
