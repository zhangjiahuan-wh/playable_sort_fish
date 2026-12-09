'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process'), assert = require('node:assert/strict');
const { files, sha, check } = require('./playable-integrity.cjs');
const root = path.resolve(__dirname, '..');
function creatorPath() {
    const candidates = [process.env.COCOS_CREATOR];
    if (process.platform === 'darwin') candidates.push('/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/MacOS/CocosCreator');
    if (process.platform === 'win32') for (const drive of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:/Cocos']) if (drive)
        candidates.push(path.join(drive, 'CocosCreator/3.8.7/CocosCreator.exe'), path.join(drive, 'Creator/3.8.7/CocosCreator.exe'));
    const found = candidates.find(p => p && fs.existsSync(p));
    assert(found, 'Creator 3.8.7 not found. Set COCOS_CREATOR to its executable.'); return path.resolve(found);
}
function run(executable, args, cwd, log, extraEnv = {}) {
    return new Promise((resolve, reject) => {
        const fd = fs.openSync(log, 'wx'), env = { ...process.env, ...extraEnv };
        if (executable === creatorPath()) delete env.ELECTRON_RUN_AS_NODE;
        const proc = spawn(executable, args, { cwd, env, stdio: ['ignore', fd, fd], timeout: 600000, windowsHide: true });
        proc.once('error', error => { fs.closeSync(fd); reject(error); });
        proc.once('close', (code, signal) => { if (fs.existsSync(log)) { try { fs.closeSync(fd); } catch {} } signal ? reject(Error('Process stopped: ' + signal)) : resolve(code); });
    });
}
function versionNow() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts().map(p => [p.type,p.value]));
    return `${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`;
}
function savedPlayableParameters(project) {
    const scenePath = path.join(project, 'assets/scenes/Main.scene');
    if (!fs.existsSync(scenePath)) return {};
    const scene = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
    const playable = scene.find(item => item.node && Object.hasOwn(item, 'levelId') && Object.hasOwn(item, 'timeLimit'));
    return playable ? {
        PLAYABLE_DEFAULT_LEVEL_ID: String(playable.levelId),
        PLAYABLE_DEFAULT_TIME_LIMIT: String(playable.timeLimit),
    } : {};
}
async function main() {
    assert.equal(process.argv.length, 2, 'Use npm run export:playable; ENFORCE_SIZE=1 enables the 5 MB gate.');
    const creator = creatorPath(), version = versionNow(), optimization = process.env.EXPORT_OPTIMIZATION || 'compact';
    assert(['none', 'lossless', 'compact'].includes(optimization), 'EXPORT_OPTIMIZATION must be none, lossless or compact');
    const dir = path.join(root, 'temp/playable-export', version), project = path.join(dir, 'project'), adapter = path.join(dir, 'adapter');
    assert(!fs.existsSync(dir), 'Export version already exists'); fs.mkdirSync(dir, { recursive: true });
    const record = { schemaVersion: 1, version, state: 'preparing', startedAt: new Date().toISOString(), inputMode: 'saved-files', imageOptimization: optimization,
        creator: '3.8.7', adapter: { version: '1.3.10', coreSha256: '0f4559105c28c278f3f993f209d7bca024fa33722aeb1de241ef6d3ebf0be14a' }, platform: os.platform(), evidence: [] };
    const save = () => fs.writeFileSync(path.join(dir, 'export-record.json'), JSON.stringify(record, null, 2) + '\n');
    save(); console.log('本次版本：' + version + '\n固定磁盘已保存内容；仅优化隔离导出副本，配置：' + optimization + '。日志：' + dir);
    try {
        const entries = ['assets','settings','.creator','tools','package.json','package-lock.json','tsconfig.json','engine-mangle-config.json','docs/art','tests/fixtures'];
        if (fs.existsSync(path.join(root, 'build-templates'))) entries.push('build-templates');
        const sourceRows = () => [...entries, 'extensions/playable-ads-adapter'].flatMap(entry => {
            const p = path.join(root,entry);
            return fs.statSync(p).isDirectory() ? files(p).map(row => ({ path: entry+'/'+row.path, sha256: sha(fs.readFileSync(row.file)) })) : [{path:entry,sha256:sha(fs.readFileSync(p))}];
        });
        const before = sourceRows();
        for (const entry of entries) fs.cpSync(path.join(root,entry), path.join(project,entry), { recursive: true, filter: p => path.basename(p) !== '.DS_Store' });
        // Keep the plugin outside extensions/, so Creator cannot invoke its packaging hooks.
        fs.cpSync(path.join(root,'extensions/playable-ads-adapter'), adapter, { recursive: true, filter: p => path.basename(p) !== '.DS_Store' });
        assert.deepEqual(sourceRows(), before, 'Source changed while copying. Retry after saving.');
        record.inputs = before; record.inputSha256 = sha(JSON.stringify(before));
        const frozen = path.join(dir,'source-snapshot'); fs.cpSync(project,frozen,{recursive:true});
        fs.cpSync(adapter,path.join(frozen,'extensions/playable-ads-adapter'),{recursive:true});
        if (optimization !== 'none') {
            console.log('正在按已保存关卡裁减鱼图并压缩图片（compact 缩小静态鱼图；保留动画数据）…');
            record.optimization = require('./optimize-export.cjs').optimize(project,creator,optimization);
            fs.writeFileSync(path.join(dir,'optimization.json'),JSON.stringify(record.optimization,null,2)+'\n');
            save();
            console.log(JSON.stringify({ removedFish: record.optimization.fish.removed.length, removedFishBytes: record.optimization.fish.removedBytes,
                imagesBefore: record.optimization.inputImageBytes, imagesAfter: record.optimization.outputImageBytes }));
        }
        const options = JSON.parse(fs.readFileSync(path.join(project,'tools/build-options.json')));
        options.buildPath = 'project://build'; options.outputName = 'web-mobile'; options.skipCompressTexture = true; options.packAutoAtlas = false;
        const config = path.join(project,'export-build.json'); fs.writeFileSync(config,JSON.stringify(options,null,2));
        console.log('正在使用 Creator 3.8.7 构建隔离副本…');
        const code = await run(creator,['--project',project,'--build','configPath='+config,...(process.platform==='win32'?[]:['--force'])],project,path.join(dir,'creator-build.log'));
        assert.equal(code,36,'Creator build failed: exit '+code+'; see creator-build.log');
        const web = path.join(project,'build/web-mobile'), settingsFile = path.join(web,'src/settings.json');
        const settings = JSON.parse(fs.readFileSync(settingsFile)); assert.equal(settings.CocosEngine,'3.8.7');
        settings.splashScreen = { ...settings.splashScreen, totalTime: 0 }; delete settings.splashScreen.logo; delete settings.splashScreen.background; delete settings.splashScreen.bgBase64;
        fs.writeFileSync(settingsFile,JSON.stringify(settings));
        // Retain the existing targeted binary-loader compatibility patch.
        require(path.join(adapter,'inject-custom-game-data.js')).patchWebMobileSpineLoader({ platform:'web-mobile', buildPath:path.join(project,'build'), outputName:'web-mobile' });
        const stage = path.join(dir,'packaging'); fs.mkdirSync(stage);
        fs.cpSync(web,path.join(stage,'build/web-mobile'),{recursive:true});
        fs.cpSync(path.join(project,'package.json'),path.join(stage,'package.json'));
        fs.cpSync(path.join(project,'docs/art'),path.join(stage,'docs/art'),{recursive:true});
        console.log('正在通过固定版本插件封装单文件 HTML…');
        assert.equal(await run(process.execPath,[path.join(project,'tools/adapter-worker.cjs'),adapter,stage],project,path.join(dir,'adapter.log'),savedPlayableParameters(project)),0,'Adapter failed; see adapter.log');
        const html = path.join(stage,'build/playable/playable_sort_fish.html');
        record.manifest = check(html,web); assert(process.env.ENFORCE_SIZE !== '1' || record.manifest.under5MB,'HTML exceeds 5 MB gate');
        record.state = 'verifying'; save();
        console.log('正在验证准确的 HTML：独立加载、真实交互、特效、通关与宿主生命周期…');
        const verification = path.join(dir,'verification');
        assert.equal(await run(process.execPath,[path.join(project,'tools/test-browser.cjs')],root,path.join(dir,'browser.log'),{PLAYABLE_HTML:html,PLAYABLE_REPORT_DIR:verification}),0,'Browser verification failed; see browser.log');
        const report = JSON.parse(fs.readFileSync(path.join(verification,'report.json'))); assert.equal(report.sha256,record.manifest.sha256);
        const output = path.join(root,'output',version), records = path.join(root,'records',version);
        assert(!fs.existsSync(output)&&!fs.existsSync(records),'Refusing to overwrite an archived version');
        const outStage = path.join(dir,'archive-output'), recordsStage = path.join(dir,'archive-records'); fs.mkdirSync(outStage); fs.mkdirSync(recordsStage);
        fs.copyFileSync(html,path.join(outStage,'playable_sort_fish.html'));
        fs.cpSync(verification,path.join(recordsStage,'verification'),{recursive:true}); fs.cpSync(frozen,path.join(recordsStage,'source-snapshot'),{recursive:true});
        for (const name of ['creator-build.log','adapter.log','browser.log']) fs.copyFileSync(path.join(dir,name),path.join(recordsStage,name));
        if (record.optimization) fs.copyFileSync(path.join(dir,'optimization.json'),path.join(recordsStage,'optimization.json'));
        record.state='verified';record.completedAt=new Date().toISOString();record.output=path.relative(root,path.join(output,'playable_sort_fish.html'));record.records=path.relative(root,records);
        record.devices=[{environment:'Android/iOS physical devices and ad platform',status:'NOT_TESTED'}];
        fs.writeFileSync(path.join(recordsStage,'manifest.json'),JSON.stringify(record.manifest,null,2)+'\n');
        fs.writeFileSync(path.join(recordsStage,'export-record.json'),JSON.stringify(record,null,2)+'\n');
        fs.mkdirSync(path.dirname(output),{recursive:true}); fs.mkdirSync(path.dirname(records),{recursive:true});
        fs.renameSync(recordsStage,records);
        try { fs.renameSync(outStage,output); } catch(error) { fs.renameSync(records,recordsStage); throw error; }
        save(); console.log(JSON.stringify({ output:record.output,records:record.records,bytes:record.manifest.bytes,under5MB:record.manifest.under5MB,sha256:record.manifest.sha256 },null,2));
    } catch(error) { record.state='failed';record.failure=String(error);save();throw error; }
}
main().catch(error => { console.error(error); process.exitCode=1; });
