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
    fs.mkdirSync(path.join(project,'assets/resources/unity/motion'),{recursive:true});
    for (const id of [1,2]) for (const ext of ['png','json'])
        fs.writeFileSync(path.join(project,`assets/resources/unity/motion/fish-${id}.${ext}`),'fixture');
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
    // Animated-only projects no longer have a standalone static fish directory.
    fs.rmSync(fish,{recursive:true});
    const animatedOnly=trimFish(project,selectedFish(project,process.env.COCOS_CREATOR || '/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/MacOS/CocosCreator'));
    assert.deepEqual(animatedOnly.retained,[]);assert.deepEqual(animatedOnly.removed,[]);
    assert.deepEqual(animatedOnly.levelSpecies,[1,2]);
    fs.unlinkSync(path.join(project,'assets/resources/unity/motion/fish-2.png'));
    assert.throws(()=>selectedFish(project,process.env.COCOS_CREATOR || '/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/MacOS/CocosCreator'),/Missing fish animation/);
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

test('compact resizes static fish with matching sprite metadata, preserves atlas alpha and retains original particle files', t => {
    const project = fixture(t);
    execFileSync(python, ['-c', `from PIL import Image
from pathlib import Path
import sys, json
p=Path(sys.argv[1])
for name in ['fish/fish-1', 'unity/motion/fish-1', 'unity/particles/spark', 'unity/ui/current', 'unity/ui-source/left_edge', 'unity/ui-source/right_edge']:
 f=p/'assets/resources'/(name+'.png');f.parent.mkdir(parents=True,exist_ok=True)
 im=Image.new('RGBA',(870,870),(33,177,95,0))
 for y in range(100,770):
  for x in range(100,770): im.putpixel((x,y),(x%256,y%256,(x+y)%256,(x+y)%256))
 im.save(f,compress_level=0)
 meta={'importer':'image','uuid':name,'files':['.json','.png'],'subMetas':{'frame':{'importer':'sprite-frame','userData':{'rawWidth':870,'rawHeight':870,'trimX':100,'trimY':100,'width':670,'height':670,'vertices':{'uv':[100,100,770,770],'nuv':[100/870,100/870,770/870,770/870],'rawPosition':[-335,-335,0,335,335,0]}}}}}
 Path(str(f)+'.meta').write_text(json.dumps(meta))`, project]);
    const particlePath=path.join(project,'assets/resources/unity/particles/spark.png');
    const particleBytes=fs.readFileSync(particlePath),particleMeta=fs.readFileSync(particlePath+'.meta');
    const report = JSON.parse(execFileSync(python, [path.join(root,'tools/encode-export-images.py'),project,'compact'], {encoding:'utf8'}));
    assert.equal(report.dimensionsChanged,true);
    const fish = report.images.find(i=>i.input.path==='assets/resources/fish/fish-1.png');
    assert.equal(fish.width,435);assert.equal(fish.height,435);assert.equal(fish.codec,'webp-q90');assert.equal(fish.resized,true);
    const meta = JSON.parse(fs.readFileSync(path.join(project,fish.output.path+'.meta')));
    assert.equal(meta.uuid,'fish/fish-1');assert.equal(meta.subMetas.frame.userData.rawWidth,435);
    assert.deepEqual(meta.subMetas.frame.userData.vertices.uv,[50,50,385,385]);
    assert.deepEqual(meta.subMetas.frame.userData.vertices.nuv,[100/870,100/870,770/870,770/870]);
    for (const i of report.images) assert.equal(i.alphaIdentical,true);
    const atlas=report.images.find(i=>i.input.path.includes('/motion/'));
    assert.equal(atlas.width,870);assert.equal(atlas.resized,false);assert.equal(atlas.codec,'webp-q90');
    for(const name of ['left_edge','right_edge']){
        const edge=report.images.find(i=>i.input.path.endsWith(`/${name}.png`));
        assert.equal(edge.codec,'webp-q90');assert.equal(edge.resized,false);
        assert.equal(edge.width,870);assert.equal(edge.height,870);assert.equal(edge.alphaIdentical,true);
    }
    const shader=report.images.find(i=>i.input.path.includes('/ui/'));
    assert.equal(shader.rgbaIdentical,true);assert.equal(shader.resized,false);
    const particle=report.images.find(i=>i.input.path.includes('/particles/'));
    assert.equal(particle.codec,'original-png');assert.equal(particle.changed,false);
    assert.deepEqual(particle.output,particle.input);
    assert.deepEqual(fs.readFileSync(particlePath),particleBytes);
    assert.deepEqual(fs.readFileSync(particlePath+'.meta'),particleMeta);
    assert(!fs.existsSync(particlePath.replace('.png','.webp')));
    const losslessReport=JSON.parse(execFileSync(python,[path.join(root,'tools/encode-export-images.py'),project,'lossless'],{encoding:'utf8'}));
    assert.equal(losslessReport.images.find(i=>i.input.path.includes('/particles/')).changed,false);
    assert.deepEqual(fs.readFileSync(particlePath),particleBytes);
    assert.deepEqual(fs.readFileSync(particlePath+'.meta'),particleMeta);
    execFileSync(python,['-c',`from PIL import Image
from pathlib import Path
import sys
p=Path(sys.argv[1]);out=Image.open(p/'assets/resources/fish/fish-1.webp').convert('RGBA')
# Validate the exported fish alpha against the independently resized original.
im=Image.new('RGBA',(870,870),(33,177,95,0))
for y in range(100,770):
 for x in range(100,770):im.putpixel((x,y),(x%256,y%256,(x+y)%256,(x+y)%256))
assert out.getchannel('A').tobytes()==im.resize((435,435),Image.Resampling.LANCZOS).getchannel('A').tobytes()`,project]);
});
