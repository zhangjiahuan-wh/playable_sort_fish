// Mechanical HLSL -> GLSL port of the authored current fragment equations.
import fs from'node:fs';
const source=fs.readFileSync((process.env.UNITY_SORT_FISH_ASSETS || '/Users/liuwankun/unity-sort-fish/SortFish/Assets/SortFish')+'/Vfx/shader/WaterCurrentStreaks.shader','utf8');
const declarations=source.slice(source.indexOf('            sampler2D _Textures;'),source.indexOf('            struct appdata'));
const uniforms=[...declarations.matchAll(/(?:float|half|fixed)(4?)\s+([^;]+);/g)].flatMap(m=>m[2].split(',').map(n=>({name:n.trim(),vector:!!m[1]})));
const vectors=uniforms.filter(v=>v.vector),scalars=uniforms.filter(v=>!v.vector);
const props={},defines=[];for(const v of vectors)props[v.name]=[0,0,0,0];for(let i=0;i<scalars.length;i++){const packed='source'+Math.floor(i/4);props[packed]??=[0,0,0,0];defines.push(`#define ${scalars[i].name} ${packed}.${'xyzw'[i%4]}`);}
props.timing=[0,0,0,0];props.backgroundST=[.6153846,1,.1923077,0];
const samplers=[...declarations.matchAll(/sampler2D (\w+);/g)].map(m=>m[1]);
let body=source.slice(source.indexOf('                // 所有移动'),source.indexOf('            ENDCG'));
body=body.slice(0,body.lastIndexOf('            }'));
body=body.replaceAll('_Time.y','timing.x').replaceAll('i.uv','uv0').replaceAll('i.color','color').replace('i.grabPos.xy / i.grabPos.w','screenCoord.xy / screenCoord.w');
body=body.replace(/TRANSFORM_TEX\(([^,]+),\s*(\w+)\)/g,(_,uv,tex)=>`(${uv} * ${tex}_ST.xy + ${tex}_ST.zw)`);
body=body.replace(/\b(?:float|half|fixed)([234])\b/g,(_,n)=>'vec'+n).replace(/\b(?:half|fixed)\b/g,'float').replaceAll('lerp(','mix(').replaceAll('frac(','fract(').replaceAll('ddx(','dFdx(').replaceAll('ddy(','dFdy(').replaceAll('tex2D(','sampleSource(');
body=body.replace('vec2 offset = 0;','vec2 offset = vec2(0);').replace('vec3 refracted = 0;','vec3 refracted = vec3(0);').replace('vec3 bubbleLight = 0;','vec3 bubbleLight = vec3(0);').replace('vec3 starLight = 0;','vec3 starLight = vec3(0);');
body=body.replace('sampleSource(_GrabTexture, saturate(screenUV + offset))','texture(_GrabTexture, vec2(clamp(screenUV.x + offset.x,0.0,1.0),1.0-clamp(screenUV.y+offset.y,0.0,1.0))*backgroundST.xy+backgroundST.zw)');
body=body.replace(/(?<![\w.])\d+(?:\.\d*)?(?:e[-+]?\d+)?/gi,n=>/[.e]/i.test(n)?n:n+'.0');
// GLSL requires explicit scalar overloads for mix/step/smoothstep; GLSL already handles these forms.
const film=fs.readFileSync('assets/resources/unity/effects/bubble-film.effect','utf8');let vert=film.slice(film.indexOf('CCProgram film-vs'),film.indexOf('CCProgram film-fs')).replace('film-vs','current-vs').replace('out vec2 uv0;','out vec2 uv0;\n  out vec4 screenCoord;').replace('uv0 = a_texCoord;','screenCoord = vec4(pos.xy * .5 + pos.ww * .5, 0.0, pos.w);\n    uv0 = a_texCoord;');
let header=`CCEffect %{\n  techniques:\n  - passes:\n    - vert: current-vs:vert\n      frag: current-fs:frag\n      depthStencilState: { depthTest: false, depthWrite: false }\n      blendState:\n        targets:\n        - { blend: true, blendSrc: one, blendDst: one_minus_src_alpha, blendSrcAlpha: one, blendDstAlpha: one_minus_src_alpha }\n      rasterizerState: { cullMode: none }\n      properties:\n`;
for(const name of samplers)header+=`        ${name}: { value: ${name==='_Textures'?'black':'white'} }\n`;
for(const [name,value]of Object.entries(props))header+=`        ${name}: { value: [${value.join(', ')}] }\n`;
header+='}%\n';
const frag=`CCProgram current-fs %{\n  #pragma extension([GL_OES_standard_derivatives, __VERSION__ < 300])\n  precision highp float;\n  in vec2 uv0;\n  in vec4 color;\n  in vec4 screenCoord;\n${samplers.map(n=>'uniform sampler2D '+n+';').join('\n')}\n uniform SourceCurrent {\n${Object.keys(props).map(n=>'vec4 '+n+';').join('\n')}\n };\n${defines.join('\n')}\nfloat saturate(float x){return clamp(x,0.0,1.0);}\nvec2 saturate(vec2 x){return clamp(x,vec2(0),vec2(1));}\nvec3 saturate(vec3 x){return clamp(x,vec3(0),vec3(1));}\nvec4 sampleSource(sampler2D tex, vec2 uv){return texture(tex,fract(uv));}\nvec4 frag(){\n${body}\n}\n}%\n`;
fs.writeFileSync('assets/resources/unity/effects/source-current.effect',header+vert+frag);
fs.writeFileSync('assets/resources/unity/current-uniforms.json',JSON.stringify({vectors:vectors.map(v=>v.name),scalars:scalars.map(v=>v.name),samplers}));
