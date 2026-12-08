// Unity sources are read-only. Imports authored HUD geometry, particle curves and art.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { unityYaml } from './unity-yaml.mjs';
const source=process.env.UNITY_SORT_FISH_ASSETS || '/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish';
const assetsRoot=path.resolve(source,'..'), index={};
function scan(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,entry.name);if(entry.isDirectory())scan(f);else if(f.endsWith('.meta')){const guid=fs.readFileSync(f,'utf8').match(/^guid: (\w+)/m)?.[1];if(guid)index[guid]=f.slice(0,-5)}}}scan(assetsRoot);
const imported=[], textures=new Map(), owners=new Map();
export function copyArt(file,namespace='ui-source'){
    if(!file || !fs.existsSync(file))return null;
    const ext=path.extname(file),name=path.basename(file,ext).replace(/[^a-zA-Z0-9_+-]/g,'_');
    let out=`assets/resources/unity/${namespace}/${name}${ext.toLowerCase()}`;
    const owner=owners.get(out);if(owner && owner!==file && !fs.readFileSync(owner).equals(fs.readFileSync(file)))out=`assets/resources/unity/${namespace}/${name}-${crypto.createHash('sha256').update(path.relative(assetsRoot,file)).digest('hex').slice(0,8)}${ext.toLowerCase()}`;
    owners.set(out,file);
    fs.mkdirSync(path.dirname(out),{recursive:true});fs.copyFileSync(file,out);
    imported.push({source:file,target:out});textures.set(name,out);return out.replace('assets/resources/','').slice(0,-ext.length);
}
function extractUI(file,allowed){
    const docs=unityYaml(path.join(source,file)), gos=new Map(docs.filter(d=>d.name==='GameObject').map(d=>[Number(d.id),d.data]));
    const transforms=docs.filter(d=>d.name==='RectTransform'&&d.data.m_GameObject),byId=new Map(transforms.map(t=>[Number(t.id),t]));
    function location(t){let p=byId.get(t.data.m_Father?.fileID);return (p?location(p)+'/':'')+gos.get(t.data.m_GameObject.fileID)?.m_Name;}
    function convert(t){const go=gos.get(t.data.m_GameObject.fileID),p=location(t);if(!allowed(p))return null;
        const components=docs.filter(d=>d.name==='MonoBehaviour'&&d.data.m_GameObject?.fileID===t.data.m_GameObject.fileID);
        let image=components.find(c=>c.data.m_Sprite?.guid),text=components.find(c=>c.data.m_FontData),mask=components.some(c=>index[c.data.m_Script?.guid]?.endsWith('/Mask.cs'));
        const outline=components.find(c=>c.data.m_Enabled && c.data.m_EffectColor && c.data.m_EffectDistance?.x>0);
        const gradient=components.find(c=>c.data.m_Enabled && c.data.topColor && c.data.bottomColor);
        const spriteSource=image&&index[image.data.m_Sprite.guid];let sprite=copyArt(spriteSource);let fontSource=text&&index[text.data.m_FontData.m_Font.guid];let font=fontSource&&copyArt(fontSource);
        // Unity sprite border controls nine-slice behavior.
        let border=spriteSource&&fs.readFileSync(spriteSource+'.meta','utf8').match(/spriteBorder: \{x: ([\d.]+), y: ([\d.]+), z: ([\d.]+), w: ([\d.]+)\}/)?.slice(1).map(Number);
        const maxWidth=components.find(c=>c.data.m_Enabled&&index[c.data.m_Script?.guid]?.endsWith('/UILayoutMaxWidthAdapter.cs'))?.data.maxLayoutWidth;
        return {name:go.m_Name,path:p,active:!!go.m_IsActive,position:t.data.m_AnchoredPosition,size:t.data.m_SizeDelta,pivot:t.data.m_Pivot,anchorMin:t.data.m_AnchorMin,anchorMax:t.data.m_AnchorMax,scale:t.data.m_LocalScale,maxWidth,sprite,spriteType:image?.data.m_Type,border,color:image?.data.m_Color,mask,text:text?{value:text.data.m_Text??'',font,size:text.data.m_FontData.m_FontSize,color:text.data.m_Color,gradient:gradient?{top:gradient.data.topColor.rgba,bottom:gradient.data.bottomColor.rgba}:null,outline:outline?{color:outline.data.m_EffectColor,width:outline.data.m_EffectDistance.x}:null,alignment:text.data.m_FontData.m_Alignment,lineSpacing:text.data.m_FontData.m_LineSpacing}:null,children:(t.data.m_Children||[]).map(c=>byId.get(c.fileID)).filter(Boolean).map(convert).filter(Boolean)};
    }
    return convert(transforms.find(t=>!t.data.m_Father?.fileID));
}
const hud=extractUI('Bundles/Prefab/UI/GameView/UIGameLevelView.prefab',p=>{
    const relative=p.replace('UIGameLevelView/root/trans_top/adapter_top','');
    return ['UIGameLevelView','UIGameLevelView/root','UIGameLevelView/root/top_bg','UIGameLevelView/root/trans_top'].includes(p)||['','/rect_countdown'].some(a=>a?relative===a||relative.startsWith(a+'/'):relative==='');
});
// The simplified HUD contains only the countdown, centered in the viewport.
function centerCountdown(node){
    if(['adapter_top','rect_countdown'].includes(node.name))node.position.x=0;
    for(const child of node.children)centerCountdown(child);
}
centerCountdown(hud);
// SpriteRenderer Simple mode uses texture pixels / pixelsPerUnit, not m_Size.
const edgeFile='Bundles/GamePlay/BubbleFishLevelV2.prefab',edgeDocs=unityYaml(path.join(source,edgeFile));
const edgeTransforms=edgeDocs.filter(d=>d.name==='Transform'),edgeGos=new Map(edgeDocs.filter(d=>d.name==='GameObject').map(d=>[Number(d.id),d.data]));
const edgeRoot=edgeTransforms.find(t=>edgeGos.get(t.data.m_GameObject.fileID)?.m_Name==='board_edge');
function extractEdge(t){
    const go=edgeGos.get(t.data.m_GameObject.fileID),r=edgeDocs.find(d=>d.name==='SpriteRenderer'&&d.data.m_GameObject.fileID===t.data.m_GameObject.fileID)?.data;
    let sprite,size;
    if(r){const file=index[r.m_Sprite.guid],meta=fs.readFileSync(file+'.meta','utf8'),pixelsPerUnit=Number(meta.match(/spritePixelsToUnits: ([\d.]+)/)[1]),b=fs.readFileSync(file);
        sprite=copyArt(file);size=r.m_DrawMode===0?{x:b.readUInt32BE(16)/pixelsPerUnit,y:b.readUInt32BE(20)/pixelsPerUnit}:r.m_Size;}
    return {name:go.m_Name,position:t.data.m_LocalPosition,scale:t.data.m_LocalScale,sprite,size,color:r?.m_Color,sortingOrder:r?.m_SortingOrder,children:t.data.m_Children.map(c=>extractEdge(edgeTransforms.find(v=>Number(v.id)===c.fileID)))};
}
const boardEdge={source:edgeFile,worldUnitsPerPixel:10/1080,...extractEdge(edgeRoot)};
// HUD-only iterations keep the already baked particles and Spine assets intact.
if(process.argv.includes('--ui-only')){
    const file='assets/resources/unity/presentation.json',previous=JSON.parse(fs.readFileSync(file));
    fs.writeFileSync(file,JSON.stringify({...previous,ui:{...previous.ui,hud},boardEdge}));
    const reportFile='docs/art/presentation-import.json',report=JSON.parse(fs.readFileSync(reportFile));
    for(const entry of imported)if(!report.imported.some(e=>e.source===entry.source&&e.target===entry.target))report.imported.push(entry);
    fs.writeFileSync(reportFile,JSON.stringify(report,null,2));
    console.log('Imported source HUD layout only.');process.exit(0);
}
const particleFiles={burst:'Fx_BubbleBoom',drag:'Fx_FishTrail01',flight:'Fx_FishTrail',arrival:'Fx_Fisharrive',water:'Fx_Water'};
const particles={};
for(const [key,name] of Object.entries(particleFiles)){
    const file=path.join(source,'Vfx/Prefab',name+'.prefab'),docs=unityYaml(file),systems=[];
    const transforms=new Map(docs.filter(d=>['Transform','RectTransform'].includes(d.name)).map(d=>[Number(d.id),d.data]));
    const transformFor=id=>docs.find(d=>['Transform','RectTransform'].includes(d.name)&&d.data.m_GameObject?.fileID===id)?.data;
    function worldScale(t){const parent=transforms.get(t.m_Father?.fileID);const s=parent?worldScale(parent):{x:1,y:1,z:1};return {x:s.x*t.m_LocalScale.x,y:s.y*t.m_LocalScale.y,z:s.z*t.m_LocalScale.z}}
    const subIds=new Set(docs.filter(d=>d.name==='ParticleSystem').flatMap(d=>d.data.SubModule?.enabled?d.data.SubModule.subEmitters.map(e=>e.emitter.fileID):[]));
    for(const d of docs.filter(d=>d.name==='ParticleSystem')){
        const p=d.data,go=docs.find(g=>Number(g.id)===p.m_GameObject.fileID)?.data,t=transformFor(p.m_GameObject.fileID);
        const renderer=docs.find(r=>r.name==='ParticleSystemRenderer'&&r.data.m_GameObject.fileID===p.m_GameObject.fileID)?.data;
        const matfile=index[renderer?.m_Materials[0]?.guid],mat=matfile&&unityYaml(matfile)[0].data,props=mat?.m_SavedProperties;
        const floats=Object.assign({},...props?.m_Floats||[]),colors=Object.assign({},...props?.m_Colors||[]),tex=Object.assign({},...props?.m_TexEnvs||[]);
        const shader=index[mat?.m_Shader.guid]||'',isAddShader=shader.endsWith('/Add.shader'),main=isAddShader?'_Textures':shader.endsWith('/Almighty_Additive.shader')?'_Main_Tex':'_MainTex';
        const texture=copyArt(index[tex[main]?.m_Texture.guid],'particles')??(go.m_Name==='glow'?'unity/particles/default-particle':null);
        const modules=Object.fromEntries(Object.entries(p).filter(([k,v])=>v?.enabled!==undefined&&v.enabled));
        systems.push({id:Number(d.id),name:go.m_Name,active:!!go.m_IsActive,subEmitter:subIds.has(Number(d.id)),duration:p.lengthInSec,loop:!!p.looping,delay:p.startDelay,world:p.moveWithTransform===0,position:t.m_LocalPosition,rotation:t.m_LocalRotation,scale:worldScale(t),modules,renderer:{mode:renderer.m_RenderMode,lengthScale:renderer.m_LengthScale,velocityScale:renderer.m_VelocityScale,sort:renderer.m_SortingOrder},material:{name:mat?.m_Name,shader,texture,additive:isAddShader||shader.includes('Additive')||floats._DstBlend===1,alphaFromRed:isAddShader&&!floats._TextureAlpha,color:colors[isAddShader?'_Color':main==='_Main_Tex'?'_Main_Color':'_Color']??{r:1,g:1,b:1,a:1},brightness:floats._Brightness??1,alpha:floats._Alpha??floats._AlphaValue??1,uv:tex[main],floats,colors,textureTransforms:tex,textures:Object.fromEntries(Object.entries(tex).filter(([k,v])=>index[v.m_Texture.guid]).map(([k,v])=>[k,copyArt(index[v.m_Texture.guid],'particles')]))}});
    }
    const trails=docs.filter(d=>d.name==='TrailRenderer').map(d=>{
        const r=d.data,matfile=index[r.m_Materials[0]?.guid],mat=matfile&&unityYaml(matfile)[0].data,props=mat?.m_SavedProperties;
        const tex=Object.assign({},...props?.m_TexEnvs||[]),floats=Object.assign({},...props?.m_Floats||[]),colors=Object.assign({},...props?.m_Colors||[]);
        const main=tex._Textures?.m_Texture.guid?tex._Textures:tex._MainTex;
        return {name:docs.find(g=>Number(g.id)===r.m_GameObject.fileID)?.data.m_Name,life:r.m_Time,minDistance:r.m_MinVertexDistance,parameters:r.m_Parameters,material:{texture:copyArt(index[main?.m_Texture.guid],'particles'),uv:main,color:colors._Color??{r:1,g:1,b:1,a:1},floats}};
    });
    particles[key]={source:file,systems,trails};
}
// Unity built-in ParticleSystem default round falloff is embedded in the editor engine.
const defaultParticle='/Applications/Unity/Hub/Editor';
// Use Unity project's own radial glow for the built-in particle slot when no external texture exists.
const glow=Object.values(index).find(f=>f.endsWith('/glow_particle_01.png'))||Object.values(index).find(f=>f.endsWith('/round_particle_01.png'));
if(glow){const f=copyArt(glow,'particles');for(const p of Object.values(particles))for(const s of p.systems)if(s.material.texture==='unity/particles/default-particle')s.material.texture=f;}
const flowDocs=unityYaml(path.join(source,'Vfx/Prefab/Vfx_FlowPath.prefab'));
const flowLine=flowDocs.find(d=>d.name==='LineRenderer').data, flowMat=unityYaml(index[flowLine.m_Materials[0].guid])[0].data;
const flowPath=flowDocs.find(d=>d.data.flowReferenceLength!==undefined).data;
const gameDefines=fs.readFileSync(path.join(source,'Scripts/Runtime/GamePlay/BubbleFishV2/Defines/GamePlayDefines.cs'),'utf8');
const adaptDefines=fs.readFileSync(path.join(source,'Scripts/Runtime/UI/Utls/AdaptUtil.cs'),'utf8');
const worldUnitsPerPixel=Number(gameDefines.match(/BoardWidth\s*=\s*([\d.]+)f/)[1])/Number(adaptDefines.match(/DesignScreenWidth\s*=\s*(\d+)/)[1]);
const flowProps=flowMat.m_SavedProperties,flowTex=Object.assign({},...flowProps.m_TexEnvs),flowFloats=Object.assign({},...flowProps.m_Floats),flowColors=Object.assign({},...flowProps.m_Colors);
const current={width:flowLine.m_Parameters.widthMultiplier,parameters:flowLine.m_Parameters,segmentsPerSpan:flowPath.segmentsPerSpan,flowReferenceLength:flowPath.flowReferenceLength,bubbleAppearanceReferenceLength:flowPath.bubbleAppearanceReferenceLength,worldUnitsPerPixel,floats:flowFloats,colors:flowColors,textureTransforms:flowTex,textures:Object.fromEntries(Object.entries(flowTex).filter(([k,v])=>index[v.m_Texture.guid]).map(([k,v])=>[k,copyArt(index[v.m_Texture.guid],'particles')]))};
const ui={hud};
fs.writeFileSync('assets/resources/unity/presentation.json',JSON.stringify({source,ui,particles,current,boardEdge}));
process.env.PRESENTATION_ONLY='1';const {bake}=await import('./import-unity-art.mjs');
bake('Bundles/UI/Spine/Bubble/Break/Ui_Main_BubbleBreak','bubble-break','low',false,[],60);
bake('Bundles/UI/Spine/Clock/anim_fx_clock','clock','normal');
fs.writeFileSync('docs/art/presentation-import.json',JSON.stringify({source,imported,particles:Object.fromEntries(Object.entries(particles).map(([k,v])=>[k,v.systems.map(s=>s.name)]))},null,2));
console.log(`Imported HUD and ${Object.values(particles).reduce((n,p)=>n+p.systems.length,0)} source particle systems.`);
