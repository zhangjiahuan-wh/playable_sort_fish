import { _decorator, Component, JsonAsset, SpriteFrame, resources, Node, UITransform, Color, EffectAsset, Material, Vec4, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { UnityMesh, MeshPart } from './UnityMesh';
import { minMax, minMaxColor, animationCurve } from './core/UnityCurves';
const { ccclass, property, executeInEditMode } = _decorator;
interface Particle { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; rotation: number; random: number; color: number[] }
interface Trail {source:any;mesh:UnityMesh;points:{x:number;y:number;age:number}[]}
interface Emitter { source: any; mesh: UnityMesh; particles: Particle[]; rate: number; distance: number; burst: Set<number>; frame?: SpriteFrame; material?:Material }

/** Billboard particles with the source prefab's lifetime, emission, curves, gradients and flipbook. */
@ccclass('UnityParticles')
@executeInEditMode
export class UnityParticles extends Component {
    @property(JsonAsset) source: JsonAsset | null = null;
    @property effectName = 'burst';
    @property unitScale = 100;
    @property autoplay = true;
    @property oneShot = false;
    @property previewTime = .12;
    private emitters: Emitter[] = [];
    private trails: Trail[] = [];
    private elapsed = 0;
    private randomState = 1729;
    private origin = { x: 0, y: 0 };
    private last: { x: number; y: number } | null = null;
    private loading = false;
    private initialized = false;
    private materials: Material[] = [];
    private previewed = -1;
    private stopped = false;
    get alive() { return !this.initialized || this.trails.some(t=>t.points.length) || this.emitters.some(e => e.particles.length || (!this.stopped && !e.source.subEmitter && (e.source.loop || this.elapsed < e.source.duration + minMax(e.source.delay)))); }
    get particleCount() { return this.emitters.reduce((n, e) => n + e.particles.length, 0); }
    onEnable() { this.initialize(); }
    private async initialize() {
        if (this.loading || this.initialized || !this.source) return;
        this.loading = true;
        const definition = this.source.json!.particles[this.effectName];
        if (!definition) throw new Error(`Missing Unity particle prefab: ${this.effectName}`);
        for (const s of definition.systems) {
            if (!s.active || !s.material.texture) continue;
            const frame = resources.get(`${s.material.texture}/spriteFrame`,SpriteFrame) ?? await new Promise<SpriteFrame>((resolve, reject) => resources.load(`${s.material.texture}/spriteFrame`, SpriteFrame, (err, value) => err ? reject(err) : resolve(value)));
            if (!this.isValid) return;
            frame.packable = false;
            const n = new Node(s.name); if(EDITOR)n._objFlags |= 8 | 1024; n.layer = this.node.layer; this.node.addChild(n); n.addComponent(UITransform).setContentSize(1080, 2340);
            const mesh = n.addComponent(UnityMesh); mesh.spriteFrame = frame;
            if (s.material.additive) mesh.setAdditive();
            let material:Material|undefined;
            if(s.material.shader.endsWith('/Almighty_Additive.shader')){
                const effect=resources.get('unity/effects/source-particle',EffectAsset) ?? await new Promise<EffectAsset>((resolve,reject)=>resources.load('unity/effects/source-particle',EffectAsset,(e,v)=>e?reject(e):resolve(v)));
                material=new Material();material.initialize({effectAsset:effect});mesh.customMaterial=material;
                const props=s.material, transforms=props.textureTransforms??{};
                const bind=async (uniform:string,key:string,st:string)=>{
                    const path=props.textures[key];if(path){const tex=resources.get(`${path}/spriteFrame`,SpriteFrame) ?? await new Promise<SpriteFrame>((resolve,reject)=>resources.load(`${path}/spriteFrame`,SpriteFrame,(e,v)=>e?reject(e):resolve(v)));tex.packable=false;material!.setProperty(uniform,tex.texture);}
                    const uv=transforms[key];if(uv)material!.setProperty(st,new Vec4(uv.m_Scale.x,uv.m_Scale.y,uv.m_Offset.x,uv.m_Offset.y));
                };
                await Promise.all([bind('mainTexture','_Main_Tex','mainST'),bind('turbulenceTexture','_Turb_Noise','turbST'),bind('dissolveTexture','_Diss_Noise','dissST'),bind('maskTexture','_Mask','maskST'),bind('secondTexture','_Tex_2','secondST')]);
                const c=props.colors,f=props.floats;
                material.setProperty('scroll',new Vec4(c._Main_UV?.r??0,c._Main_UV?.g??0,c._Turb_UV?.r??0,c._Turb_UV?.g??0));
                material.setProperty('scroll2',new Vec4(c._Diss_UV?.r??0,c._Diss_UV?.g??0,c._Tex_2_UV?.r??0,c._Tex_2_UV?.g??0));
                material.setProperty('switches',new Vec4(f._Mask_R??0,f._Tex_2_Alpha??0,f._Diss_Reverse??0,props.alphaFromRed?1:0));this.materials.push(material);
            }
            this.emitters.push({ material, source: this.oneShot ? { ...s, loop: false } : s, mesh, frame, particles: [], rate: 0, distance: 0, burst: new Set() });
        }
        for(const source of definition.trails??[]) {
            if(!source.material.texture)continue;
            const frame=resources.get(`${source.material.texture}/spriteFrame`,SpriteFrame) ?? await new Promise<SpriteFrame>((resolve,reject)=>resources.load(`${source.material.texture}/spriteFrame`,SpriteFrame,(e,v)=>e?reject(e):resolve(v)));
            if(!this.isValid)return;frame.packable=false;
            const n=new Node(source.name);if(EDITOR)n._objFlags |= 8 | 1024;n.layer=this.node.layer;this.node.addChild(n);n.addComponent(UITransform);const mesh=n.addComponent(UnityMesh);mesh.spriteFrame=frame;mesh.setAdditive();this.trails.push({source,mesh,points:[]});
        }
        this.loading = false; this.initialized = true;
    }
    update(dt: number) {
        if (!this.initialized) { this.initialize(); return; }
        if (EDITOR) {
            if (this.previewed !== this.previewTime) { this.reset(); this.tick(this.previewTime); this.previewed = this.previewTime; }
        } else if (this.autoplay) this.tick(dt);
    }
    reset() { this.elapsed = 0; this.last = null; this.stopped = false; this.randomState = 1729; for(const t of this.trails)t.points.length=0; for (const e of this.emitters) { e.particles.length = 0; e.rate = e.distance = 0; e.burst.clear(); } }
    stopEmission() { this.stopped = true; }
    follow(x: number, y: number) { this.origin = { x, y }; }
    private random() { this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) | 0; return (this.randomState >>> 0) / 4294967296; }
    tick(dt: number) {
        if (!this.initialized) return;
        if (dt > 0) {
            // A new effect starts at its anchor; only interpolate actual movement
            // after the first simulated tick, never from the scene origin.
            const last = this.last ?? this.origin;
            const distance = Math.hypot(this.origin.x - last.x, this.origin.y - last.y);
            const steps = Math.max(1, Math.ceil(dt * 60)), step = dt / steps;
            const destination={...this.origin};
            for (let k = 0; k < steps; k++){this.origin={x:last.x+(destination.x-last.x)*(k+1)/steps,y:last.y+(destination.y-last.y)*(k+1)/steps};this.simulate(step, distance / steps);}
            this.last = { ...this.origin };
            for(const t of this.trails) {
                for(const p of t.points)p.age+=dt;
                t.points=t.points.filter(p=>p.age<t.source.life);
                const last=t.points[t.points.length-1];
                if(!this.stopped&&(!last||Math.hypot(last.x-this.origin.x,last.y-this.origin.y)>=t.source.minDistance*this.unitScale))t.points.push({...this.origin,age:0});
            }
        }
        this.paint();
    }
    private spawn(e: Emitter, count: number, at = this.origin) {
        const s = e.source, m = s.modules, initial = m.InitialModule, shape = m.ShapeModule;
        const scale = this.unitScale, sx = s.scale.x * scale, sy = s.scale.y * scale;
        for (let i = 0; i < count && e.particles.length < initial.maxNumParticles; i++) {
            const random = this.random(), angle = this.random() * Math.PI * 2, radius = Math.sqrt(this.random()) * (shape?.radius?.value ?? 0);
            const box = shape?.type === 5, x = shape ? box ? (this.random() - .5) * shape.m_Scale.x : Math.cos(angle) * radius * shape.m_Scale.x : 0, y = shape ? box ? (this.random() - .5) * shape.m_Scale.y : Math.sin(angle) * radius * shape.m_Scale.y : 0;
            const speed = minMax(initial.startSpeed, 0, this.random());
            const radial = shape && [0, 1, 10].includes(shape.type), direction = radial ? angle : Math.PI * .5;
            const limit = m.ClampVelocityModule, maxSpeed = limit ? minMax(limit.magnitude) : Infinity;
            const v = Math.min(speed, maxSpeed || speed);
            e.particles.push({ x: at.x + x * sx + s.position.x * scale, y: at.y + y * sy + s.position.y * scale, vx: Math.cos(direction) * v * sx, vy: Math.sin(direction) * v * sy, age: 0, life: Math.max(.001, minMax(initial.startLifetime, 0, this.random())), size: minMax(initial.startSize, 0, this.random()), rotation: minMax(initial.startRotation, 0, this.random()), random, color: minMaxColor(initial.startColor, 0, this.random()) });
        }
    }
    private simulate(dt: number, distance: number) {
        const previous = this.elapsed; this.elapsed += dt;
        for (const e of this.emitters) {
            const s = e.source, m = s.modules, delay=minMax(s.delay), clock=this.elapsed-delay, phase = s.loop ? Math.max(0,clock) % s.duration : clock;
            if (!this.stopped && !s.subEmitter && clock>=0 && (s.loop || previous-delay < s.duration)) {
                const emission = m.EmissionModule;
                if (emission) {
                    e.rate += minMax(emission.rateOverTime, phase / s.duration) * dt;
                    e.distance += minMax(emission.rateOverDistance, phase / s.duration) * distance / Math.max(1, this.unitScale);
                    const n = Math.floor(e.rate) + Math.floor(e.distance); e.rate %= 1; e.distance %= 1;
                    this.spawn(e, n);
                    for (let i = 0; i < (emission.m_Bursts?.length ?? 0); i++) {
                        // Only looping systems start a new burst cycle. The final
                        // step of a one-shot may cross duration, but must not emit again.
                        const b = emission.m_Bursts[i], cycle = s.loop ? Math.floor(Math.max(0,clock) / s.duration) : 0, key = i + cycle * 1000;
                        if (phase >= b.time && !e.burst.has(key)) { e.burst.add(key); this.spawn(e, Math.round(minMax(b.countCurve, 0, this.random()))); }
                    }
                }
            }
            for (let i = e.particles.length - 1; i >= 0; i--) {
                const p = e.particles[i]; p.age += dt;
                if (p.age >= p.life) {
                    for (const sub of m.SubModule?.subEmitters ?? []) if (sub.type === 2) { const child = this.emitters.find(c => c.source.id === sub.emitter.fileID); if (child) this.spawn(child, 1, p); }
                    e.particles.splice(i, 1); continue;
                }
                const t = p.age / p.life, velocity = m.VelocityModule, force = m.ForceModule;
                let vx = p.vx, vy = p.vy;
                if (velocity) { vx += minMax(velocity.x, t, p.random) * this.unitScale * s.scale.x; vy += minMax(velocity.y, t, p.random) * this.unitScale * s.scale.y; }
                if (force) { p.vx += minMax(force.x, t, p.random) * dt; p.vy += minMax(force.y, t, p.random) * dt; }
                p.vy -= 9.81 * minMax(m.InitialModule.gravityModifier, t, p.random) * this.unitScale * dt;
                const drag = m.ClampVelocityModule ? minMax(m.ClampVelocityModule.drag, t, p.random) : 0;
                if (drag) { p.vx *= Math.exp(-drag * dt); p.vy *= Math.exp(-drag * dt); }
                p.x += vx * dt; p.y += vy * dt;
                if (m.RotationModule) p.rotation += minMax(m.RotationModule.curve, t, p.random) * dt;
            }
        }
    }
    onDestroy(){for(const m of this.materials)if(isValid(m,true))m.destroy();if(EDITOR){for(const e of this.emitters)if(isValid(e.mesh?.node,true))e.mesh.node.destroy();for(const t of this.trails)if(isValid(t.mesh?.node,true))t.mesh.node.destroy();}}
    private paint() {
        for(const trail of this.trails){
            const v:number[]=[],indices:number[]=[],p=trail.points,source=trail.source;
            for(let i=0;i<p.length;i++){
                const age=p[i].age/source.life,a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],len=Math.hypot(b.x-a.x,b.y-a.y)||1;
                const width=source.parameters.widthMultiplier*this.unitScale*animationCurve(source.parameters.widthCurve,age)*.5;
                const gradient=minMaxColor({minMaxState:1,maxGradient:source.parameters.colorGradient},age),c=source.material.color;const tint=gradient.map((n:number,j:number)=>n*[c.r,c.g,c.b,c.a][j]);
                for(const side of [-1,1])v.push(p[i].x-(b.y-a.y)/len*width*side,p[i].y+(b.x-a.x)/len*width*side,1-age,side<0?0:1,...tint);
                if(i){const k=i*2;indices.push(k-2,k-1,k,k-1,k+1,k);}
            }
            trail.mesh.setGeometry(v.length>16?[{v,i:indices,add:true}]:[]);
        }
        for (const e of this.emitters) {
            const s = e.source, m = s.modules, v: number[] = [], indices: number[] = [];
            if(e.material)e.material.setProperty('control',new Vec4(this.elapsed,s.material.floats._Turb_Value??0,s.material.floats._Diss_value??0,s.material.floats._Soft_value??0));
            for (const p of e.particles) {
                const t = p.age / p.life, size = m.SizeModule, sx = p.size * s.scale.x * this.unitScale * (size ? minMax(size.curve, t, p.random) : 1), sy = p.size * s.scale.y * this.unitScale * (size ? minMax(size.separateAxes ? size.y : size.curve, t, p.random) : 1);
                const c = m.ColorModule ? minMaxColor(m.ColorModule.gradient, t, p.random) : [1, 1, 1, 1], mat = s.material, tint = mat.color;
                const color = c.map((n, i) => n * p.color[i] * [tint.r, tint.g, tint.b, tint.a][i] * (i === 3 ? mat.alpha : mat.brightness));
                let u = 0, w = 1, uv = m.UVModule;
                let vv = 0, h = 1;
                if (uv) { const tiles = uv.tilesX * uv.tilesY, f = Math.min(tiles - 1, Math.floor(minMax(uv.frameOverTime, t, p.random) * tiles)); w = 1 / uv.tilesX; h = 1 / uv.tilesY; u = f % uv.tilesX * w; vv = Math.floor(f / uv.tilesX) * h; }
                const rotation=s.renderer.mode===1?Math.atan2(p.vy,p.vx)-Math.PI*.5:p.rotation;
                const stretch=s.renderer.mode===1?Math.max(1,s.renderer.lengthScale+Math.hypot(p.vx,p.vy)/Math.max(.001,sy)*s.renderer.velocityScale):1;
                const cos = Math.cos(rotation), sin = Math.sin(rotation), base = v.length / 8;
                for (const [x, y, tx, ty] of [[-.5, -.5, u, vv + h], [.5, -.5, u + w, vv + h], [.5, .5, u + w, vv], [-.5, .5, u, vv]]) v.push(p.x + x * sx * cos - y * sy * stretch * sin, p.y + x * sx * sin + y * sy * stretch * cos, tx, ty, ...color);
                indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            }
            e.mesh.setGeometry(v.length ? [{ v, i: indices, add: s.material.additive }] : []);
        }
    }
}
