// Focused, read-only import: writes only the guide animation and its atlas.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { TextureAtlas, FakeTexture, AtlasAttachmentLoader, SkeletonBinary, Skeleton, RegionAttachment, MeshAttachment, MixBlend, MixDirection } from '@esotericsoftware/spine-core';
const source = process.env.UNITY_SORT_FISH_ASSETS || '/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish';
const base = 'Bundles/UI/Spine/finger/Ui_Guide_Finger';
const atlas = new TextureAtlas(fs.readFileSync(path.join(source, base + '.atlas.txt'), 'utf8'));
for (const page of atlas.pages) page.setTexture(new FakeTexture({ width: page.width, height: page.height }));
const data = new SkeletonBinary(new AtlasAttachmentLoader(atlas)).readSkeletonData(new Uint8Array(fs.readFileSync(path.join(source, base + '.skel.bytes'))));
const skeleton = new Skeleton(data), animation = data.findAnimation('ready'), fps = 60;
if (!animation || atlas.pages.length !== 1) throw Error('Expected original ready animation and one atlas');
const round = n => Math.round(n * 10000) / 10000, frames = [];
for (let f = 0; f <= Math.ceil(animation.duration * fps); f++) {
 skeleton.setToSetupPose(); animation.apply(skeleton, -1, Math.min(f / fps, animation.duration), false, [], 1, MixBlend.setup, MixDirection.mixIn); skeleton.updateWorldTransform();
 const parts = [];
 for (const slot of skeleton.drawOrder) {
  const a = slot.getAttachment(); if (!a || !slot.bone.active) continue;
  let xy, uv, indices;
  if (a instanceof RegionAttachment) { xy = new Float32Array(8); a.computeWorldVertices(slot, xy, 0, 2); uv = a.uvs; indices = [0,1,2,2,3,0]; }
  else if (a instanceof MeshAttachment) { xy = new Float32Array(a.worldVerticesLength); a.computeWorldVertices(slot, 0, xy.length, xy, 0, 2); uv = a.uvs; indices = a.triangles; }
  else throw Error('Unsupported guide attachment: ' + a.name);
  const color = ['r','g','b','a'].map(k => slot.color[k] * a.color[k]); if (color[3] <= .001) continue;
  const v = []; for (let i = 0; i < xy.length; i += 2) v.push(...[xy[i],xy[i+1],uv[i],uv[i+1],...color].map(round));
  parts.push({v,i:Array.from(indices),add:slot.data.blendMode === 1});
 }
 frames.push(parts);
}
const dest = 'assets/resources/unity/motion/guide-finger';
fs.writeFileSync(dest + '.json', JSON.stringify({source:base,version:data.version,animation:'ready',fps,duration:animation.duration,frames}));
fs.copyFileSync(path.join(source,path.dirname(base),atlas.pages[0].name),dest+'.png');
for (const ext of ['json','png']) if (!fs.existsSync(dest+'.'+ext+'.meta')) {
 const meta = JSON.parse(fs.readFileSync('assets/resources/unity/motion/clock.'+ext+'.meta','utf8'));
 const old = meta.uuid, uuid = crypto.randomUUID();
 let text = JSON.stringify(meta).replaceAll(old,uuid).replaceAll('clock','guide-finger');
 if (ext === 'png') { const m=JSON.parse(text),u=m.subMetas.f9941.userData; Object.assign(u,{width:316,height:192,rawWidth:316,rawHeight:192}); delete u.vertices; text=JSON.stringify(m); }
 fs.writeFileSync(dest+'.'+ext+'.meta',text+'\n');
}
console.log(JSON.stringify({source:base,animations:data.animations.map(a=>[a.name,a.duration]),duration:animation.duration,frames:frames.length,bounds:skeleton.getBoundsRect()}));
