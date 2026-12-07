// Read-only Unity asset import. Spine 4.1 is sampled at Unity's 24 Hz idle cadence;
// the Cocos build renders the original meshes and atlas pixels, not replacement art.
import fs from 'node:fs';
import path from 'node:path';
import { TextureAtlas, FakeTexture, AtlasAttachmentLoader, SkeletonBinary, SkeletonJson, Skeleton, RegionAttachment, MeshAttachment, ClippingAttachment, SkeletonClipping, AttachmentTimeline, MixBlend, MixDirection, Color } from '@esotericsoftware/spine-core';
const source = process.env.UNITY_SORT_FISH_ASSETS || '/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish';
const target = 'assets/resources/unity';
fs.mkdirSync(target, { recursive: true });
const copied = [];
function copy(from, to) { const dest = path.join(target, to); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(path.join(source, from), dest); copied.push({ source: from, target: dest, bytes: fs.statSync(dest).size }); }
copy('Bundles/Textures/GamePlayBg.png', 'ui/background.png');
copy('Bundles/UI/Common/CommonBg/img_info_bg.png', 'ui/info.png');
copy('Bundles/Fonts/LibreFranklin-Bold.ttf', 'ui/LibreFranklin-Bold.ttf');
copy('Vfx/Texture/fx_water_current_streaks.png', 'ui/current.png');
for (let id = 1; id <= 64; id++) {
    const file = `Role_Fish_${String(id).padStart(3, '0')}`;
    // Restore unmodified full-resolution static fallback. Keep existing Cocos UUIDs.
    fs.copyFileSync(path.join(source, `Bundles/UI/GamePlay/fish/${file}.png`), `assets/resources/fish/fish-${id}.png`);
}
function load(base) {
    const atlas = new TextureAtlas(fs.readFileSync(path.join(source, base + '.atlas.txt'), 'utf8'));
    for (const page of atlas.pages) page.setTexture(new FakeTexture({ width: page.width, height: page.height }));
    const loader = new AtlasAttachmentLoader(atlas), binary = path.join(source, base + '.skel.bytes');
    const data = fs.existsSync(binary) ? new SkeletonBinary(loader).readSkeletonData(new Uint8Array(fs.readFileSync(binary))) : new SkeletonJson(loader).readSkeletonData(JSON.parse(fs.readFileSync(path.join(source, base + '.json'), 'utf8')));
    return { atlas, data, skeleton: new Skeleton(data) };
}
const round = (v, n = 10000) => Math.round(v * n) / n;
function geometry(skeleton, cx, cy, canvas) {
    const result = [], clipper = new SkeletonClipping();
    for (const slot of skeleton.drawOrder) {
        const a = slot.getAttachment();
        if (!a || !slot.bone.active) { clipper.clipEndWithSlot(slot); continue; }
        if (a instanceof ClippingAttachment) { clipper.clipStart(slot, a); continue; }
        let xy, uv, indices;
        if (a instanceof RegionAttachment) { xy = new Float32Array(8); a.computeWorldVertices(slot, xy, 0, 2); uv = a.uvs; indices = [0, 1, 2, 2, 3, 0]; }
        else if (a instanceof MeshAttachment) { xy = new Float32Array(a.worldVerticesLength); a.computeWorldVertices(slot, 0, xy.length, xy, 0, 2); uv = a.uvs; indices = a.triangles; }
        else { clipper.clipEndWithSlot(slot); continue; }
        const color = new Color(slot.color.r * a.color.r, slot.color.g * a.color.g, slot.color.b * a.color.b, slot.color.a * a.color.a);
        if (color.a > .001) {
            const v = [];
            if (clipper.isClipping()) {
                clipper.clipTriangles(xy, xy.length, indices, indices.length, uv, color, new Color(), false);
                const cv = clipper.clippedVertices;
                for (let i = 0; i < cv.length; i += 8) v.push(round((cv[i] - cx) / canvas), round((cv[i + 1] - cy) / canvas), round(cv[i + 6]), round(cv[i + 7]), round(cv[i + 2], 1000), round(cv[i + 3], 1000), round(cv[i + 4], 1000), round(cv[i + 5], 1000));
                indices = clipper.clippedTriangles;
            } else for (let i = 0; i < xy.length; i += 2) v.push(round((xy[i] - cx) / canvas), round((xy[i + 1] - cy) / canvas), round(uv[i]), round(uv[i + 1]), round(color.r, 1000), round(color.g, 1000), round(color.b, 1000), round(color.a, 1000));
            if (indices.length) result.push({ v, i: Array.from(indices), add: slot.data.blendMode === 1 });
        }
        clipper.clipEndWithSlot(slot);
    }
    return result;
}
export function bake(base, name, animationName, isFish = false, followBones = [], fps = 24) {
    const { atlas, data, skeleton } = load(base), animation = data.findAnimation(animationName);
    if (!animation || atlas.pages.length !== 1) throw new Error(`${base}: expected one atlas and ${animationName}`);
    animation.apply(skeleton, -1, 0, false, [], 1, MixBlend.setup, MixDirection.mixIn); skeleton.updateWorldTransform();
    const bounds = skeleton.getBoundsRect(), cx = isFish ? bounds.x + bounds.width / 2 : 0, cy = isFish ? bounds.y + bounds.height / 2 : 0;
    const count = Math.max(1, Math.ceil(animation.duration * fps)), frames = [], followers = Object.fromEntries(followBones.map(n => [n, []]));
    for (let frame = 0; frame <= count; frame++) {
        skeleton.setToSetupPose(); animation.apply(skeleton, -1, Math.min(frame / fps, animation.duration), false, [], 1, MixBlend.setup, MixDirection.mixIn); skeleton.updateWorldTransform();
        frames.push(geometry(skeleton, cx, cy, isFish ? 217.5 : 1));
        for (const n of followBones) { const b=skeleton.findBone(n); followers[n].push([b.worldX,b.worldY,b.getWorldRotationX(),b.getWorldScaleX(),b.getWorldScaleY()]); }
    }
    const folder = path.posix.dirname(base);
    copy(`${folder}/${atlas.pages[0].name}`, `motion/${name}.png`);
    fs.writeFileSync(`${target}/motion/${name}.json`, JSON.stringify({ source: base, version: data.version, animation: animationName, fps, duration: animation.duration, frames, followers }));
    return { name, frames: frames.length, duration: animation.duration, bounds };
}
if (process.env.PRESENTATION_ONLY !== '1') {
const demo = JSON.parse(fs.readFileSync('assets/resources/levels/demo.json'));
const species = new Set(demo.positions.flatMap(p => p.queue.flat()));
const animations = [];
if (!process.argv.includes('--curves-only')) for (const id of species) animations.push(bake(`Bundles/UI/Spine/Fish/Role_Fish_${String(id).padStart(3, '0')}`, `fish-${id}`, 'idle', true));
if (!process.argv.includes('--curves-only')) for (const [base, name, animation] of [
    ['Bundles/UI/Spine/Bubble/MergeBoom/Main_Vfx_MergeBoom', 'merge-boom', 'start'],
    ['Bundles/UI/Spine/Bubble/Break/Ui_Main_BubbleBreak', 'bubble-break', 'low']
]) {
    const { data } = load(base); const anim = data.findAnimation(animation)?.name;
    if(!anim)throw new Error(`${base}: missing source animation ${animation}`);
    console.log(base, data.animations.map(a => `${a.name}:${a.duration}`)); animations.push(bake(base, name, anim, false, [], 60));
}
// Preserve exact appear/merge bone curves used by the Unity V2 view.
const base = 'Bundles/UI/Spine/Bubble/MergeBoom/Main_Vfx_MergeFish';
const { data, skeleton } = load(base), motion = {};
for (const name of ['appear', 'merge']) {
    const a = data.findAnimation(name), frames = [];
    for (let f = 0; f <= Math.ceil(a.duration * 60); f++) {
        skeleton.setToSetupPose(); a.apply(skeleton, -1, Math.min(f / 60, a.duration), false, [], 1, MixBlend.setup, MixDirection.mixIn); skeleton.updateWorldTransform();
        const bones = ['Fish03', 'Fish02', 'Fish0'].map(n => { const b = skeleton.findBone(n), slot = skeleton.findSlot(n); return [b.worldX, b.worldY, b.getWorldScaleX(), b.rotation - b.data.rotation, slot.color.r, slot.color.g, slot.color.b, slot.color.a].map(v => round(v)); });
        const b = skeleton.findBone('Bubble'), slot = skeleton.findSlot('bubble');
        frames.push({ fish: bones, parentScale: b.parent.scaleX, bubble: [b.getWorldScaleX(), b.getWorldScaleY(), slot.color.a, !!slot.getAttachment(), slot.color.r, slot.color.g, slot.color.b] });
    }
    const bubbleSlot=skeleton.findSlot('bubble');
    const attachments=a.timelines.find(t=>t instanceof AttachmentTimeline&&t.slotIndex===bubbleSlot.data.index);
    const hidden=attachments?.attachmentNames.findIndex(n=>n===null);
    motion[name] = { duration: a.duration, fps: 60, frames, ...(name==='merge'?{bubbleHideTime:hidden>=0?attachments.frames[hidden]:undefined}:{}) };
    if(name==='merge'&&!(motion[name].bubbleHideTime>0))throw new Error('merge: missing original bubble-hide keyframe');
}
fs.writeFileSync(`${target}/motion/bubble-curves.json`, JSON.stringify(motion));
fs.mkdirSync('docs/art', { recursive: true });
fs.copyFileSync('node_modules/@esotericsoftware/spine-core/LICENSE', 'docs/art/SPINE-RUNTIMES-LICENSE.txt');
if (!process.argv.includes('--curves-only')) fs.writeFileSync('docs/art/unity-import.json', JSON.stringify({ date: new Date().toISOString(), source, copied, animations }, null, 2) + '\n');
console.log(JSON.stringify(animations));

}
