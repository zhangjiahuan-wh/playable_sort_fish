// Materializes the imported Unity UI as editable Cocos scene nodes. No web build.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url), uuid=()=>crypto.randomUUID();
const template=JSON.parse(fs.readFileSync('assets/resources/unity/ui/info.png.meta'));
function meta(file,importer){if(fs.existsSync(file+'.meta'))return JSON.parse(fs.readFileSync(file+'.meta'));let m={ver:importer==='typescript'?'4.0.24':'1.0.0',importer,imported:false,uuid:uuid(),files:[],subMetas:{},userData:{}};
if(importer==='image'){m=structuredClone(template);m.uuid=uuid();m.imported=false;const b=fs.readFileSync(file),w=b.readUInt32BE(16),h=b.readUInt32BE(20);for(const [id,s]of Object.entries(m.subMetas)){s.uuid=m.uuid+'@'+id;s.imported=false;s.userData.imageUuidOrDatabaseUri=m.uuid+(id==='f9941'?'@6c48a':'');if(id==='f9941')Object.assign(s.userData,{rawWidth:w,rawHeight:h,width:w,height:h,trimX:0,trimY:0,offsetX:0,offsetY:0,trimType:'none',packable:false,vertices:undefined});}m.userData.redirect=m.uuid+'@6c48a';}
fs.writeFileSync(file+'.meta',JSON.stringify(m,null,2));return m;}
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(/\.(png|json|ts|ttf|effect)$/.test(f))meta(f,({png:'image',json:'json',ts:'typescript',ttf:'ttf',effect:'effect'})[path.extname(f).slice(1)]);}}walk('assets');
function asset(resource,sprite=false){const base='assets/resources/'+resource,ext=sprite?'.png':fs.existsSync(base+'.json')?'.json':'.ttf';const m=meta(base+ext,sprite?'image':ext==='.json'?'json':'ttf');return {__uuid__:m.uuid+(sprite?'@f9941':''),__expectedType__:sprite?'cc.SpriteFrame':ext==='.json'?'cc.JsonAsset':'cc.Font'};}
function spriteBorder(resource,border){if(!border)return;const file='assets/resources/'+resource+'.png.meta',m=JSON.parse(fs.readFileSync(file)),data=m.subMetas.f9941.userData;[data.borderLeft,data.borderBottom,data.borderRight,data.borderTop]=border;fs.writeFileSync(file,JSON.stringify(m,null,2));}
function classId(name){const hex=meta('assets/scripts/'+name+'.ts','typescript').uuid.replaceAll('-',''),chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let result=hex.slice(0,5);for(let i=5;i<32;i+=3){const v=parseInt(hex.slice(i,i+3),16);result+=chars[v>>6]+chars[v&63];}return result;}
const a=JSON.parse(fs.readFileSync('assets/scenes/Main.scene')).slice(0,19);a[2]._children=[{__id__:3}];a[18].__type__=classId('Playable');
const ref=id=>({__id__:id}),vec=(x=0,y=0,z=0)=>({__type__:'cc.Vec3',x,y,z}),color=(c={r:1,g:1,b:1,a:1})=>({__type__:'cc.Color',...Object.fromEntries(Object.entries(c).map(([k,v])=>[k,Math.round(v*255)]))});
function comp(node,type,data={}){const id=a.length;a.push({__type__:type,_name:'',_objFlags:0,__editorExtras__:{},node:ref(node),_enabled:true,__prefab:null,...data,_id:uuid()});a[node]._components.push(ref(id));return id;}
function node(name,parent,w=1080,h=2340,x=0,y=0,anchor={x:.5,y:.5}){const id=a.length;a.push({__type__:'cc.Node',_name:name,_objFlags:0,__editorExtras__:{},_parent:ref(parent),_children:[],_active:true,_components:[],_prefab:null,_lpos:vec(x,y),_lrot:{__type__:'cc.Quat',x:0,y:0,z:0,w:1},_lscale:vec(1,1,1),_mobility:0,_layer:33554432,_euler:vec(),_id:uuid()});a[parent]._children.push(ref(id));comp(id,'cc.UITransform',{_contentSize:{__type__:'cc.Size',width:w,height:h},_anchorPoint:{__type__:'cc.Vec2',...anchor}});return id;}
function sprite(n,res,c,type=0,material=null){return comp(n,'cc.Sprite',{_visFlags:0,_customMaterial:material,_srcBlendFactor:2,_dstBlendFactor:4,_color:color(c),_spriteFrame:asset(res,true),_type:type,_fillType:0,_sizeMode:0,_fillCenter:{__type__:'cc.Vec2',x:0,y:0},_fillStart:0,_fillRange:0,_isTrimmedMode:false,_useGrayscale:false,_atlas:null});}
function label(n,value,size,c,font){return comp(n,'cc.Label',{_visFlags:0,_customMaterial:null,_color:color(c),_string:value,_horizontalAlign:1,_verticalAlign:1,_fontSize:size,_fontFamily:'Arial',_lineHeight:size*1.2,_overflow:2,_enableWrapText:false,_font:asset(font||'unity/ui-source/LibreFranklin-Bold'),_isSystemFontUsed:false,_isItalic:false,_isBold:false,_isUnderline:false,_cacheMode:0});}
const root=node('PlayableRoot',2);sprite(node('Unity.GamePlayBg',root,1755,2340),'unity/ui/background',{r:.812,g:.812,b:.812,a:1});
for(const name of ['OceanCurrents','Unity.BurstEffects','RearFish','DistanceFilm','FrontFish','MovingFish','Unity.MergeEffects'])node(name,root);
const presentation=JSON.parse(fs.readFileSync('assets/resources/unity/presentation.json'));
const demo=JSON.parse(fs.readFileSync('assets/resources/levels/demo.json'));
const avatarColor=demo.difficulty===3?{r:92/255,g:7/255,b:190/255,a:1}:demo.difficulty===2?{r:190/255,g:6/255,b:55/255,a:1}:{r:7/255,g:60/255,b:190/255,a:1};
const currents=a.findIndex(n=>n._name==='OceanCurrents');
for(let i=0;i<2;i++){const n=node('OceanCurrent.'+i,currents);comp(n,classId('UnityCurrent'),{source:asset('unity/presentation'),level:asset('levels/demo'),conveyorIndex:i,autoplay:false,previewTime:30});}
function ui(source,parent,p={w:1080,h:2340,pivot:{x:.5,y:.5}}){const w=p.w*(source.anchorMax.x-source.anchorMin.x)+source.size.x,h=p.h*(source.anchorMax.y-source.anchorMin.y)+source.size.y;
const x=(source.anchorMin.x+(source.anchorMax.x-source.anchorMin.x)*source.pivot.x-p.pivot.x)*p.w+source.position.x,y=(source.anchorMin.y+(source.anchorMax.y-source.anchorMin.y)*source.pivot.y-p.pivot.y)*p.h+source.position.y;
const n=node(source.name,parent,w,h,x,y,source.pivot);a[n]._active=source.active;a[n]._lscale=vec(source.scale.x,source.scale.y,1);
if(source.sprite){spriteBorder(source.sprite,source.border);sprite(n,source.sprite,source.name==='img_level_bg'?avatarColor:source.color,source.spriteType===1?1:0);}
if(source.name==='mask')comp(n,'cc.Mask',{_type:3,_segments:64,_inverted:false,_alphaThreshold:.1});
if(source.text){let value=source.text.value;if(source.name==='txt_title')value='Level 1';if(source.name==='txt_fish_count')value='21';if(source.name==='txt_score')value='0';label(n,value,source.text.size,source.name==='txtFishRescued'?{r:1,g:1,b:1,a:1}:source.text.color,source.text.font);
if(source.text.outline){const l=a[a[n]._components.find(c=>a[c.__id__].__type__==='cc.Label').__id__];Object.assign(l,{_enableOutline:true,_outlineColor:color(source.text.outline.color),_outlineWidth:source.text.outline.width});}
if(source.text.gradient){const unpack=v=>({__type__:'cc.Color',r:v&255,g:v>>>8&255,b:v>>>16&255,a:v>>>24});comp(n,classId('UnityLabelStyle'),{effect:{__uuid__:meta('assets/resources/unity/effects/source-label.effect','effect').uuid,__expectedType__:'cc.EffectAsset'},top:unpack(source.text.gradient.top),bottom:unpack(source.text.gradient.bottom)});} }
for(const c of source.children)ui(c,n,{w,h,pivot:source.pivot});
if(source.name==='rect_countdown'){
    sprite(n,'unity/ui/info');
    label(node('txt_countdown',n,163.1962,75,-.2748,0),'03:00',46,{r:.49411765,g:.11764706,b:.09803922,a:1},'unity/ui-source/LibreFranklin-Black');
    const clock=node('transClock',n,80.4,74.50333,0,60);comp(clock,classId('UnityMotion'),{motion:asset('unity/motion/clock'),atlas:asset('unity/motion/clock',true),loop:true,autoplay:false,previewTime:0});
    const warning=node('transWarnEffect',n,100,100);comp(warning,classId('UnityMotion'),{motion:asset('unity/motion/clock-warning'),atlas:asset('unity/motion/clock-warning',true),loop:true,autoplay:false,previewTime:0});a[warning]._active=false;
}return n;}
ui(presentation.ui.hud,root);
// Toggle a catalog child in Scene to scrub the original source effect without entering Play.
const catalog=node('EffectsCatalog (enable a child to preview)',root);a[catalog]._active=false;
for(const key of Object.keys(presentation.particles)){const n=node('Fx.'+key,catalog);a[n]._active=false;comp(n,classId('UnityParticles'),{source:asset('unity/presentation'),effectName:key,unitScale:['arrival','rewardArrival','rewardTrail'].includes(key)?1:100,autoplay:false,oneShot:!['water','drag','flight','rewardTrail'].includes(key),previewTime:.12});}
// Separate immutable sample board used only in Scene view.
execFileSync(process.execPath,['/Applications/Cocos/Creator/3.8.7/CocosCreator.app/Contents/Resources/resources/3d/engine/node_modules/typescript/bin/tsc','--outDir','temp/scene-core','--module','commonjs','--target','es2020','--strict','--skipLibCheck','assets/scripts/core/Board.ts']);
const {Board}=require('../temp/scene-core/Board.js'),{parseLevel}=require('../temp/scene-core/Level.js'),b=new Board(parseLevel(JSON.parse(fs.readFileSync('assets/resources/levels/demo.json'))));
const preview=node('BoardPreview (Scene only)',root);comp(preview,classId('EditorBoard'));
const water=node('Fx_Water',preview);comp(water,classId('UnityParticles'),{source:asset('unity/presentation'),effectName:'water',unitScale:100,autoplay:true,oneShot:false,previewTime:30});a[water]._lpos=vec(0,-850,0);
const matfile='assets/resources/unity/effects/film.mtl',matmeta=meta(matfile,'material');fs.writeFileSync(matfile,JSON.stringify({__type__:'cc.Material',_name:'Unity.DistanceFilm',_objFlags:0,__editorExtras__:{},_native:'',_effectAsset:{__uuid__:meta('assets/resources/unity/effects/bubble-film.effect','effect').uuid},_techIdx:0,_defines:[{FILM_ACTORS:0,FILM_NEIGHBOURS:0}],_states:[{}],_props:[{}]},null,2));
for(const bubble of b.bubbles)if(bubble.visible){const bn=node('Bubble.'+bubble.id,preview,bubble.radius*3.8,bubble.radius*3.8,bubble.center.x,bubble.center.y);sprite(bn,'unity/ui/white',undefined,0,{__uuid__:matmeta.uuid,__expectedType__:'cc.Material'});}
for(const p of b.poses()){const n=node(`Fish.${p.id} (species ${p.species})`,preview,1,1,p.x,p.y);a[n]._lscale=vec(136*1.229412*p.scale,136*1.229412*p.scale,1);comp(n,classId('UnityMotion'),{motion:asset(`unity/motion/fish-${p.species}`),atlas:asset(`unity/motion/fish-${p.species}`,true),loop:true,autoplay:true,previewTime:p.id*.137,tint:p.depth?{__type__:'cc.Color',r:67,g:74,b:111,a:255}:{__type__:'cc.Color',r:255,g:255,b:255,a:255}});if(p.depth)comp(n,'cc.UIOpacity',{_opacity:178});}
// Place editor board below HUD while preserving live render layer order.
a[root]._children=a[root]._children.filter(c=>c.__id__!==preview);a[root]._children.splice(a[root]._children.findIndex(c=>a[c.__id__]._name==='UIGameLevelView'),0,ref(preview));
fs.writeFileSync('assets/scenes/Main.scene',JSON.stringify(a,null,2));console.log(`Authored Main.scene: ${a.filter(o=>o.__type__==='cc.Node').length} editable nodes.`);
