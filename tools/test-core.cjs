const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const compiler = process.env.COCOS_TSC || '/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/Resources/resources/3d/engine/node_modules/typescript/bin/tsc';
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bubble-sort-tests-'));
try {
    execFileSync(process.execPath, [compiler, '--outDir', out, '--module', 'commonjs', '--target', 'es2020', '--lib', 'es2020,dom', '--strict', '--skipLibCheck', ...['Level', 'LevelCatalog', 'Conveyor', 'Board', 'Session', 'DownloadController', 'Localization', 'Guide'].map(n => `assets/scripts/core/${n}.ts`)], { stdio: 'inherit' });
    execFileSync(process.execPath, ['--test', 'tests/core.test.cjs', 'tests/audio-events.test.cjs', 'tests/falling.test.cjs', 'tests/falling-motion.test.cjs', 'tests/guide.test.cjs', 'tests/film.test.cjs', 'tests/playable-ad.test.cjs'], { stdio: 'inherit', env: { ...process.env, BUBBLE_SORT_TEST_BUILD: out } });
} finally { fs.rmSync(out, { recursive: true, force: true }); }
