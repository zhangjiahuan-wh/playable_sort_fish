// Direct port of Unity BubbleFishV2/Bubble{DistanceField,Film,FilmGeometry}.
// Film coordinates follow Unity (Y down); the board and Cocos nodes use Y up.
import { Board, Bubble, capacity } from './Board';
import { Point } from './Level';
import { distance } from './Conveyor';
import { FallingMembrane, MembraneBody } from './FallingMotion';
import { FALLING_BOUNDS } from './Falling';
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const length = (p: Point) => Math.hypot(p.x, p.y);
const flip = (p: Point): Point => ({ x: p.x, y: -p.y });
export function smoothMin(a: number, b: number, k: number) { if (k <= 0) return Math.min(a, b); const h = clamp(.5 + .5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); }
export function smoothContactMax(a: number, b: number, k: number) { if (k <= 0) return Math.max(a, b); const w = Math.max(0, 1 - Math.abs(a - b) / k); return Math.max(a, b) + k * w * w * w / 6; }
export function combineDents(a: number, d: number, max: number) { return a + (1 - a / max) * d; }
export function compressionDent(p: Point, axis: Point, depth: number) { const l = length(p); if (l < .0001) return depth; const facing = Math.max(0, (p.x * axis.x + p.y * axis.y) / l); return depth * facing ** 3; }
export function maximumSmallDent(r: number, w: number, h: number) { const depth = .3 * r, envelope = Math.hypot(w, h) * .5; return envelope < r ? Math.min(depth, Math.max(depth * .15, r - envelope - .5)) : depth; }
export function compressionInset(d: number, r: number, small: number, max: number) { return small - max * smooth((r + small - d) / small); }
export interface FilmActor { kind: 'satellite' | 'compression' | 'dent'; center: Point; axis: Point; radius: number; blend: number; depth: number; inset: number; compensation: number; areaScale: number; radii?: Float64Array; weight?: number }
function actor(kind: FilmActor['kind'], center: Point, data: Partial<FilmActor>): FilmActor { return { kind, center, axis: {x:0,y:0}, radius:0, blend:0, depth:0, inset:0, compensation:0, areaScale:1, weight:1, ...data }; }
const directions = Array.from({ length:64 }, (_, i) => ({ x:Math.cos(i * Math.PI / 32), y:Math.sin(i * Math.PI / 32) }));
export function compressionAreaScale(r: number, contacts: FilmActor[], max: number) {
    if (!contacts.length) return 1;
    let area = 0;
    for (const dir of directions) { let dent = 0; for (const c of contacts) dent = combineDents(dent, compressionDent(dir, c.axis, c.depth), max); area += (r - dent) ** 2; }
    return r / Math.sqrt(area / directions.length);
}
export interface FilmNeighbour { center: Point; radius: number }
// Native V1 samples are Y-up; V2 field offsets are Y-down.
export function contourRadius(radii: Float64Array | undefined, offset: Point, radius: number) {
    if (!radii) return radius;
    const turns = -Math.atan2(offset.y, offset.x) / (Math.PI * 2), index = (turns - Math.floor(turns)) * radii.length, start = Math.floor(index), t = index - start;
    return radii[start % radii.length] * (1 - t) + radii[(start + 1) % radii.length] * t;
}
export class BubbleFilm {
    fishId = -1; center: Point = {x:0,y:0}; radius = 154; opacity = 1; compressionScale = 1;
    smallRadius = 68; fishWidth = 104; fishHeight = 76;
    actors: FilmActor[] = []; neighbours: FilmNeighbour[] = [];
    radii?: Float64Array;
    contactRadii?: Float64Array;
    get maximumDent() { return maximumSmallDent(this.smallRadius, this.fishWidth, this.fishHeight); }
    get hasCompensation() { return this.actors.some(a => a.compensation > 0); }
    get extent() { let e = (this.radii ? Math.max(...this.radii) : this.radius) * this.compressionScale + (this.hasCompensation ? this.radius * .12 : 0) + 16; for (const a of this.actors) if (a.kind === 'satellite') e = Math.max(e, distance(a.center, this.center) + (a.radii ? Math.max(...a.radii) : a.radius) * a.areaScale + a.blend + 16); return e; }
    distance(p: Point, contact = false) {
        const offset = sub(p, this.center), l2 = offset.x ** 2 + offset.y ** 2;
        let compensation = 0;
        for (const a of this.actors) if (a.compensation > 0) { const tangent = offset.x * -a.axis.y + offset.y * a.axis.x, w = tangent * tangent / Math.max(l2, .0001); compensation += a.compensation * w * w * Math.min(1, l2 / this.radius ** 2); }
        let field = length(offset) - contourRadius(contact ? this.contactRadii : this.radii, offset, this.radius) - Math.min(this.radius * .12, compensation), smallDent = 0;
        for (const a of this.actors) {
            if (a.kind === 'dent') continue;
            if (a.kind === 'compression') smallDent = combineDents(smallDent, compressionDent(sub(p, a.center), a.axis, a.depth), this.maximumDent);
            else {
                let other = distance(p, a.center) - contourRadius(a.radii, sub(p, a.center), a.radius), dent = 0;
                for (const n of this.neighbours) { const o = sub(n.center, a.center), d = length(o); if (d < .001 || d >= a.radius + n.radius) continue; const axis = {x:o.x/d,y:o.y/d}, inset = compressionInset(d, n.radius, this.smallRadius, this.maximumDent); dent = combineDents(dent, compressionDent(sub(p,a.center), axis, this.smallRadius-inset), this.maximumDent); }
                other += a.radius - (a.radius - dent) * a.areaScale;
                field += (smoothMin(field, other, a.blend) - field) * (a.weight ?? 1);
            }
        }
        field += this.radius - (this.radius-smallDent)*this.compressionScale;
        for (const a of this.actors) if (a.kind === 'dent') { const overlap = this.radius+this.smallRadius-distance(this.center,a.center), gap = 2*smooth(overlap/8), o = sub(p,a.center); const smallField = length(o)-(this.smallRadius-compressionDent(o,{x:-a.axis.x,y:-a.axis.y},this.smallRadius-a.inset))*a.areaScale; field = smoothContactMax(field,-smallField+gap*a.areaScale,Math.min(this.smallRadius*.5,overlap)); }
        return field;
    }
}
export type ContactPhase = 'separate' | 'compressing' | 'inside' | 'extracting';
interface Pair { depth: number; generation: number; wasInside: boolean; peak: number; phase: ContactPhase }
interface Contact { fish: number; owner: number; position: Point; size: Point; blend: number; max: number; area: number; compression: FilmActor[]; pairs: Map<number, Pair>; small: BubbleFilm; weight: number }
export class BubbleDistanceField {
    large: BubbleFilm[] = []; small: BubbleFilm[] = [];
    readonly contacts = new Map<number, Contact>();
    readonly membrane = new FallingMembrane();
    contactPhase(fish: number, bubble: number): ContactPhase { return this.contacts.get(fish)?.pairs.get(bubble)?.phase ?? 'separate'; }
    update(board: Board) {
        const actors = board.drag ? [...board.moves, board.drag] : board.moves;
        for (const id of this.contacts.keys()) if (!actors.some(a=>a.fish===id)) this.contacts.delete(id);
        const sr = (board.falling ? .76 * 108 : 68) * board.level.bubbleSize, fw = 136 * 1.229412 * board.level.bubbleSize, fh = fw * 76 / 104;
        for (const a of actors) {
            let c = this.contacts.get(a.fish);
            if (!c) { c = {fish:a.fish,owner:-1,position:flip(a.position),size:board.fishSize(a.fish),blend:0,max:0,area:1,compression:[],pairs:new Map(),small:new BubbleFilm(),weight:1}; this.contacts.set(a.fish,c); }
            c.position = flip(a.position); c.size = board.fishSize(a.fish);
            const previous = c.owner; let inside = -1, extracting = -1, nearest = Infinity;
            for (const b of board.bubbles) {
                let pair = c.pairs.get(b.id);
                if (!pair) { pair = {depth:b.depth,generation:b.generation,wasInside:false,peak:0,phase:'separate'}; c.pairs.set(b.id,pair); }
                if (!b.visible) { pair.wasInside=false;pair.phase='separate';continue; }
                if (pair.depth!==b.depth||pair.generation!==b.generation) {pair.wasInside=false;pair.phase='separate';pair.depth=b.depth;pair.generation=b.generation;}
                const d = distance(c.position,flip(b.center));
                const join = b.phase === 0 && (b.id === a.origin || !board.falling?.bodies[b.id].entering);
                if (pair.phase==='extracting' && d < pair.peak-.1) pair.wasInside=false;
                if (join && d < b.radius) {pair.wasInside=true;pair.peak=d;pair.phase='inside';inside=b.id;}
                else if (join && pair.wasInside && d < b.radius+sr*1.65) {pair.peak=Math.max(pair.peak,d);pair.phase='extracting';if(d<nearest){nearest=d;extracting=b.id;}}
                else {pair.wasInside=false;pair.phase=b.radius>1&&d<b.radius+sr?'compressing':'separate';}
            }
            c.owner=inside>=0?inside:previous>=0&&c.pairs.get(previous)?.phase==='extracting'?previous:extracting;
            c.blend=0;
            if(c.owner>=0){const b=board.bubbles[c.owner],outward=Math.max(0,distance(c.position,flip(b.center))-b.radius),neck=30*sr/68;c.blend=neck*(1-clamp((outward-neck)/(sr*1.65-neck)));}
            c.weight=1;
            if(board.falling&&c.owner===a.origin&&a.target===a.origin){
                const host=board.bubbles[c.owner],offset=sub(c.position,flip(host.center)),d=length(offset);
                const radius=contourRadius(this.large[c.owner]?.contactRadii,offset,host.radius),inner=Math.min(radius,Math.max(host.radius*.52,radius-sr*.78));
                if(d<=inner)c.weight=0;
                else if(d<radius){const protrusion=d+sr-radius;c.weight=protrusion<=0?0:Math.min(1,(d-inner)/protrusion)+(1-Math.min(1,(d-inner)/protrusion))*(d-inner)/(radius-inner);}
            }
        }
        while(this.large.length<board.bubbles.length)this.large.push(new BubbleFilm());this.large.length=board.bubbles.length;
        for(const b of board.bubbles){const f=this.large[b.id];f.center=flip(b.center);f.radius=b.radius;f.opacity=b.visible&&b.radius>1?1:0;f.smallRadius=sr;f.fishWidth=fw;f.fishHeight=fh;f.actors=[];f.neighbours=[];f.radii=f.contactRadii=undefined;}
        for(const c of this.contacts.values())if(c.owner>=0)this.large[c.owner].fishHeight=Math.max(this.large[c.owner].fishHeight,c.size.y);
        for(const c of this.contacts.values()) {
            const f=c.owner>=0?this.large[c.owner]:undefined;c.max=maximumSmallDent(sr,f?.fishWidth??c.size.x,f?.fishHeight??c.size.y);c.compression=[];
            const cap=(center:Point,r:number)=>{const o=sub(center,c.position),d=length(o);if(r<=1||d<.001||sr+r-d<=0)return;const inset=compressionInset(d,r,sr,c.max);c.compression.push(actor('compression',c.position,{axis:{x:o.x/d,y:o.y/d},depth:sr-inset}));};
            for(const b of board.bubbles)if(b.visible&&b.id!==c.owner)cap(flip(b.center),b.radius);
            if(c.owner<0)for(const other of this.contacts.values())if(other!==c)cap(other.position,sr);
            c.area=board.falling?1:compressionAreaScale(sr,c.compression,c.max);
            if(board.falling)c.compression=[];
        }
        for(const b of board.bubbles){const f=this.large[b.id];if(f.opacity<=0)continue;
            for(const c of this.contacts.values())if(c.owner===b.id&&c.weight>0)f.actors.push(actor('satellite',c.position,{radius:sr,blend:c.blend,areaScale:c.area,weight:c.weight}));
            if(!board.falling&&f.actors.length)for(const other of board.bubbles)if(other.visible&&other.id!==b.id&&other.radius>1&&Array.from(this.contacts.values()).some(c=>c.owner===b.id&&distance(c.position,flip(other.center))<other.radius+sr+14))f.neighbours.push({center:flip(other.center),radius:other.radius});
            if(!board.falling)for(const c of this.contacts.values())if(c.owner!==b.id){const o=sub(c.position,f.center),d=length(o),overlap=f.radius+sr-d;if(d<.001||overlap<=0)continue;const inset=compressionInset(d,f.radius,sr,c.max),depth=overlap-(sr-inset*c.area)+2*smooth(overlap/8),chord=clamp((f.radius-depth)/f.radius),area=f.radius*f.radius*(Math.acos(chord)-chord*Math.sqrt(1-chord*chord)),comp=area*.65/(.75*Math.PI*f.radius);f.actors.push(actor('dent',c.position,{axis:{x:o.x/d,y:o.y/d},inset,compensation:comp,areaScale:c.area}));}
        }
        this.small=[];for(const c of this.contacts.values())if(c.owner<0){const f=c.small;f.fishId=c.fish;f.center=c.position;f.radius=sr;f.smallRadius=sr;f.fishWidth=c.size.x;f.fishHeight=c.size.y;f.compressionScale=c.area;f.actors=c.compression;this.small.push(f);}
        if (board.falling) {
            const bodies: MembraneBody[] = board.bubbles.filter(b => b.visible).map(b => ({ id: b.id, center: b.center, radius: b.radius, entering: board.falling!.bodies[b.id].entering, impact: board.falling!.bodies[b.id].impact }));
            for (const c of this.contacts.values()) if(c.weight>0)bodies.push({ id: -c.fish - 1, center: flip(c.position), radius: sr, entering: true, skip: c.owner >= 0 ? c.owner : undefined, stiffness:950000*c.weight });
            this.membrane.rebuild(bodies, FALLING_BOUNDS);
            for (const b of bodies) if (b.id >= 0) {
                const c = this.membrane.contours.get(b.id)!, f = this.large[b.id]; f.radii = c.radii; f.contactRadii = c.contact;
            }
            for (const c of this.contacts.values()) {
                const contour = this.membrane.contours.get(-c.fish - 1);
                if(!contour){c.small.radii=c.small.contactRadii=undefined;continue;}
                c.small.radii = contour.radii; c.small.contactRadii = contour.contact;
                if (c.owner >= 0) {
                    const cap = this.large[c.owner].actors.find(a => a.kind === 'satellite' && a.center === c.position);
                    if (cap) cap.radii = contour.radii;
                }
            }
        }
    }
    visualDrop(board: Board, pointer: Point) {
        const drag=board.drag,c=drag&&this.contacts.get(drag.fish);if(!drag||!c||c.owner<0)return -1;
        const owner=board.bubbles[c.owner],f=this.large[c.owner],p=flip(drag.position),d=distance(p,f.center);
        if(d>=owner.radius+f.smallRadius+c.blend*.5||board.occupied(owner,drag.fish)>=capacity(owner)||f.distance(p,true)>0)return -1;
        const samples=Math.max(1,Math.ceil(d/4));for(let i=0;i<=samples;i++)if(f.distance({x:f.center.x+(p.x-f.center.x)*i/samples,y:f.center.y+(p.y-f.center.y)*i/samples},true)>.1)return -1;
        const size=board.fishSize(drag.fish),onFish=Math.abs(pointer.x-drag.position.x)<=size.x*.5&&Math.abs(pointer.y-drag.position.y)<=size.y*.5;
        return onFish||f.distance(flip(pointer),true)<=0?c.owner:-1;
    }
    clear(){this.contacts.clear();this.large=[];this.small=[];this.membrane.contours.clear();}
}
/** Exact GPU contract: two RGBA32F texels per actor, neighbours follow in order. */
export class FilmShaderData {
    pixels=new Float32Array(0);width=0;height=0;changed=false;
    pack(f:BubbleFilm,max:number){const shapeStart=f.actors.length*2+f.neighbours.length,shapes=[...(f.radii?[f.radii]:[]),...f.actors.flatMap(a=>a.radii?[a.radii]:[])],count=shapeStart+shapes.length*16;this.changed=false;
        if(count*4>this.pixels.length){if(max<=0||count>max*max)throw new Error(`Film data ${count} exceeds texture capacity ${max}`);let w=1;while(w<count&&w<max)w=Math.min(w*2,max);let h=1;while(h<Math.ceil(count/w))h=Math.min(h*2,max);this.width=w;this.height=h;this.pixels=new Float32Array(w*h*4);this.changed=true;}
        let i=0;const write=(v:number)=>{v=Math.fround(v);if(this.pixels[i]!==v){this.pixels[i]=v;this.changed=true;}i++;};
        let shapeOffset=shapeStart+(f.radii?16:0);
        for(const a of f.actors){for(const v of [a.center.x,a.center.y,a.kind==='satellite'?a.radius:a.kind==='compression'?a.depth:a.inset,a.kind==='satellite'?a.blend:a.kind==='compression'?-1:-2,a.kind==='satellite'?(a.weight??1):a.axis.x,a.axis.y,a.areaScale,a.radii?shapeOffset+1:a.compensation])write(v);if(a.radii)shapeOffset+=16;}
        for(const n of f.neighbours)for(const v of [n.center.x,n.center.y,n.radius,0])write(v);
        for(const radii of shapes)for(let sample=0;sample<64;sample++)write(radii[(64-sample)%64]);
    }
}
