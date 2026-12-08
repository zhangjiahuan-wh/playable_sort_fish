'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const { assertExportCopy, trimFish, selectedFish } = require('../tools/optimize-export.cjs');
const root = path.resolve(__dirname, '..');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
function fixture(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fish-export-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const project = path.join(dir, 'temp/playable-export/20990101-000000/project');
    fs.mkdirSync(path.join(project, 'assets/resources/fish'), {recursive: true});
    return project;
}
test('optimizer refuses the editable project', () => assert.throws(() => assertExportCopy(root), /isolated/));
test('trimming keeps scene-referenced fish and identifies both legacy shared and rear queues', t => {
    const project = fixture(t), fish = path.join(project, 'assets/resources/fish');
    for (const id of [1,2,3,4]) {
        fs.writeFileSync(path.join(fish,`fish-${id}.png`), Buffer.from([id]));
        fs.writeFileSync(path.join(fish,`fish-${id}.png.meta`), JSON.stringify({uuid:`00000000-0000-0000-0000-00000000000${id}`}));
    }
    fs.mkdirSync(path.join(project,'assets/resources/levels'));
    fs.writeFileSync(path.join(project,'assets/resources/levels/legacy.json'), JSON.stringify({id:1,type:2,version:1,bubbleSize:1,
        layout:{bases:[{id:0,x:0,y:0}]},bubbles:[{type:1,fishes:[1],layers:[[2]]},{type:1,fishes:[2],layers:[]}]}));
    fs.mkdirSync(path.join(project,'assets/scripts/core'),{recursive:true});
    fs.copyFileSync(path.join(root,'assets/scripts/core/Level.ts'),path.join(project,'assets/scripts/core/Level.ts'));
    fs.writeFileSync(path.join(project,'assets/test.scene'), JSON.stringify([{__uuid__:'00000000-0000-0000-0000-000000000003@f9941'}]));
    const selection = selectedFish(project, process.env.COCOS_CREATOR || '/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/MacOS/CocosCreator');
    assert.deepEqual(Array.from(selection.used).sort(),[1,2]);
    const report = trimFish(project,selection);
    assert.deepEqual(report.retained.map(r => r.id),[1,2,3]);
    assert.deepEqual(report.removed.map(r => r.path),['assets/resources/fish/fish-4.png']);
    assert(!fs.existsSync(path.join(fish,'fish-4.png.meta')));
    assert(fs.existsSync(path.join(fish,'fish-3.png')));
});
test('lossless export preserves hidden RGB, partial alpha, geometry and UUID; larger encodings retain PNG', t => {
    const project = fixture(t), directory = path.join(project,'assets/resources/fish');
    execFileSync(python,['-c',`from PIL import Image
import sys
import random
from pathlib import Path
p=Path(sys.argv[1])
im=Image.new('RGBA',(128,128),(13,77,150,0))
for y in range(32,96):
 for x in range(32,96): im.putpixel((x,y),(190,25,77,128))
im.save(p/'fish-1.png',compress_level=0)
r=random.Random(4)
Image.frombytes('RGBA',(8,8),r.randbytes(8*8*4)).save(p/'fish-2.png')`,directory]);
    const meta = {importer:'image',uuid:'keep-uuid',files:['.json','.png'],subMetas:{frame:{userData:{trimX:32,width:64,rawWidth:128}}}};
    for(const id of [1,2]) fs.writeFileSync(path.join(directory,`fish-${id}.png.meta`),JSON.stringify(meta));
    const original = fs.readFileSync(path.join(directory,'fish-1.png'));
    fs.writeFileSync(path.join(project,'original.png'),original);
    const report = JSON.parse(execFileSync(python,[path.join(root,'tools/encode-export-images.py'),project,'lossless'],{encoding:'utf8'}));
    assert(report.images[0].changed); assert(report.images.every(r=>r.rgbaIdentical && r.alphaIdentical));
    const result = JSON.parse(fs.readFileSync(path.join(directory,'fish-1.webp.meta')));
    assert.equal(result.uuid,meta.uuid);assert.deepEqual(result.subMetas,meta.subMetas);
    execFileSync(python,['-c',`from PIL import Image
import sys
assert Image.open(sys.argv[1]).convert('RGBA').tobytes()==Image.open(sys.argv[2]).convert('RGBA').tobytes()`,path.join(project,'original.png'),path.join(directory,'fish-1.webp')]);
    assert(fs.existsSync(path.join(directory,'fish-2.png')));assert(!fs.existsSync(path.join(directory,'fish-2.webp')));
});
