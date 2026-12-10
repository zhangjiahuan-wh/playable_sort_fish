import { ConveyorConfig, Level, Point } from './Level';
import { ConveyorPath, distance } from './Conveyor';
import { BubbleDistanceField } from './BubbleFilm';
import { slideToward } from './BubbleSliding';
import { mergeFlight } from './UnityCurves';
import { FallingSimulation } from './Falling';
export const REVEAL_DURATION = .8666667342185974;
export const FUSION_DURATION = .5;
export const FISH_HUD = { x: -114.5, y: 1112 };

export interface Fish { id: number; species: number; slot: number; eliminated: boolean }
export interface Bubble { id: number; type: 1 | 2; radius: number; center: Point; visible: boolean; generation: number; depth: number; front: number[]; rear: number[][]; phase: number; reveal: number; conveyor?: number }
export interface Move { fish: number; origin: number; originSlot: number; target: number; slot: number; position: Point; pickup: Point; pointer: number; offset: Point; side: Map<number, number> }
export interface Merge { bubble: number; fishes: number[]; offsets: Point[]; elapsed: number; center: Point; refilled: boolean; detached: boolean }
export interface Belt { config: ConveyorConfig; path: ConveyorPath; travel: number; spacing: number; cycle: number; multiplier: number }
export interface Pose extends Point { id: number; species: number; depth: number; scale: number; alpha: number; moving: boolean; escaping: boolean; bubble: number }
export const capacity = (b: Bubble) => b.type === 1 ? 3 : 1;

export class Board {
    readonly falling?: FallingSimulation;
    readonly fishHud = { ...FISH_HUD };
    readonly bubbles: Bubble[] = [];
    readonly field = new BubbleDistanceField();
    private fishRatios = new Map<number, number>();
    fishSize(id: number): Point { const width = 136 * 1.229412 * this.level.bubbleSize; return { x:width, y:width * (this.fishRatios.get(this.fishes.get(id)!.species) ?? 76 / 104) }; }
    setFishRatio(species: number, ratio: number) { if (Number.isFinite(ratio) && ratio > 0) this.fishRatios.set(species, ratio); }
    readonly fishes = new Map<number, Fish>();
    readonly moves: Move[] = [];
    readonly merges: Merge[] = [];
    readonly belts: Belt[] = [];
    readonly shared: number[][][];
    drag: Move | null = null;
    eliminated = 0;
    groups = 0;
    revision = 0;
    onSelect?: () => void;
    onLand?: () => void;
    constructor(readonly level: Level) {
        let next = 0;
        const createBatch = (batch: number[]) => batch.map((species, slot) => { const id = next++; this.fishes.set(id, { id, species, slot, eliminated: false }); return id; });
        for (const p of level.positions) {
            const queue = p.queue.map(createBatch);
            this.bubbles.push({ id: p.id, type: p.type, radius: (p.type === 1 ? 154 : 68) * level.bubbleSize, center: { x: p.x, y: p.y }, visible: true, generation: 0, depth: 0, front: queue.shift() ?? [], rear: queue, phase: 0, reveal: 0, conveyor: p.conveyor });
        }
        this.shared = level.shared.map(q => q.map(createBatch));
        for (const b of this.bubbles) { this.arrangeRear(b, b.rear); this.claimShared(b); }
        for (const config of level.conveyors) {
            const path = new ConveyorPath(config.nodes), spacing = this.bubbles[config.bubbleIds[0]].radius * 2 + config.gap;
            const belt = { config, path, spacing, cycle: Math.max(path.length, config.bubbleIds.length * spacing), travel: 0, multiplier: 1 };
            this.belts.push(belt); this.positionBelt(belt);
        }
        if (level.type === 1) this.falling = new FallingSimulation(this);
        this.checkMatches(); this.field.update(this);
    }
    get total() { return this.fishes.size; }
    get stable() { return !this.drag && !this.moves.length && !this.merges.length && this.bubbles.every(b => b.phase === 0 && b.reveal <= 0); }
    get won() { return this.total > 0 && !this.falling?.pending && this.eliminated === this.total && this.stable; }
    get committed() { return this.total > 0 && !this.falling?.pending && this.eliminated + this.merges.reduce((sum, g) => sum + g.fishes.length, 0) === this.total; }
    get freeSlots() {
        return this.bubbles.reduce((n, b) => {
            if (!this.falling) return n + capacity(b) - b.front.length;
            if (!this.falling.operable(b) || b.type === 2 || b.phase) return n;
            const used = this.reservations(b);
            return n + [0, 1, 2].filter(slot => !used.has(slot) && this.falling!.insideOperation(this.slot(b, slot))).length;
        }, 0);
    }
    get deadlocked() {
        if (!this.stable || !this.total || this.eliminated === this.total) return false;
        if (this.falling) {
            if (!this.falling.settled || this.falling.waitingForSupply) return false;
            const counts = new Map<number, { large: number; small: number }>();
            for (const b of this.bubbles) if (this.falling.operable(b) && !b.phase) for (const id of b.front) {
                if (!this.falling.insideOperation(this.slot(b, this.fishes.get(id)!.slot))) continue;
                const s = this.fishes.get(id)!.species, c = counts.get(s) ?? { large: 0, small: 0 };
                if (b.type === 1) c.large++; else c.small++;
                counts.set(s, c);
            }
            const free = this.freeSlots;
            return counts.size > 0 && (free === 0 || !Array.from(counts.values()).some(c => c.large + c.small >= 3 && c.large + free >= 3));
        }
        let free = 0, rear = false;
        const counts = new Map<number, number>();
        for (const b of this.bubbles) {
            if ((!b.front.length && this.hasRear(b)) || this.match(b)) return false;
            rear ||= this.hasRear(b); free += capacity(b) - b.front.length;
            for (const id of b.front) { const s = this.fishes.get(id)!.species; counts.set(s, (counts.get(s) ?? 0) + 1); }
        }
        if (rear && free >= 3) return false;
        if (!free) return true;
        return !Array.from(counts.values()).some(n => n >= 3);
    }
    slot(b: Bubble, index: number, rear = false): Point {
        if (b.type === 2) return { ...b.center };
        if (this.falling) { const angle = Math.PI / 2 + index * Math.PI * 2 / 3; return { x: b.center.x + Math.cos(angle) * b.radius * .52, y: b.center.y + Math.sin(angle) * b.radius * .52 }; }
        const offsets = [{ x: 0, y: 57 / 154 }, { x: -62 / 154, y: -44 / 154 }, { x: 62 / 154, y: -44 / 154 }];
        const o = offsets[index] ?? offsets[0], r = b.radius * (rear ? .9 : 1);
        return { x: b.center.x + o.x * r, y: b.center.y + o.y * r };
    }
    private reservations(b: Bubble, except = -1) {
        const result = new Set<number>();
        for (const id of b.front) if (id !== except) result.add(this.fishes.get(id)!.slot);
        for (const m of this.drag ? [...this.moves, this.drag] : this.moves) if (m.fish !== except && m.origin === b.id) result.add(m.originSlot);
        return result;
    }
    occupied(b: Bubble, except = -1) { return this.reservations(b, except).size; }
    private freeSlot(b: Bubble, p: Point, except: number) {
        const used = this.reservations(b, except); let best = -1, dist = Infinity;
        for (let slot = 0; slot < capacity(b); slot++) if (!used.has(slot)) { const d = distance(p, this.slot(b, slot)); if (d < dist) { best = slot; dist = d; } }
        return best;
    }
    pickable(id: number) { return !this.won && this.bubbles.some(b => b.visible && !b.phase && b.front.includes(id)); }
    begin(id: number, pointer: number, point: Point): boolean {
        if (this.drag || !this.pickable(id)) return false;
        const b = this.bubbles.find(b => b.front.includes(id))!;
        const index = this.moves.findIndex(m => m.fish === id), old = index >= 0 ? this.moves.splice(index, 1)[0] : undefined;
        const position = old?.position ?? this.slot(b, this.fishes.get(id)!.slot);
        this.drag = old ?? { fish: id, origin: b.id, originSlot: this.fishes.get(id)!.slot, target: b.id, slot: this.fishes.get(id)!.slot, position: { ...position }, pickup: { ...position }, pointer, offset: { x: 0, y: 0 }, side: new Map() };
        this.drag.pointer = pointer; this.drag.pickup = { ...position };
        this.drag.offset = { x: point.x - position.x, y: point.y - position.y };
        b.front.splice(b.front.indexOf(id), 1); this.revision++; this.onSelect?.(); this.field.update(this); return true;
    }
    dragTo(pointer: number, point: Point) { if (this.drag?.pointer === pointer) { this.drag.position = { x: point.x - this.drag.offset.x, y: point.y - this.drag.offset.y }; this.field.update(this); } }
    private acceptsFish(b: Bubble, origin?: number) {
        return b.visible && !b.phase && (!this.falling || b.id === origin || b.type === 1 && this.falling.operable(b));
    }
    target(point: Point, origin?: number) {
        return this.bubbles.find(b => this.acceptsFish(b, origin) && distance(b.center, point) <= b.radius);
    }
    drop(pointer: number, point: Point): boolean {
        if (!this.drag || this.drag.pointer !== pointer) return false;
        this.dragTo(pointer, point);
        const b = this.target(point, this.drag.origin) ?? this.bubbles[this.field.visualDrop(this, point)];
        if (!b || !this.acceptsFish(b, this.drag.origin)) { this.cancel(); return false; }
        const slot = this.acceptsFish(b) ? this.freeSlot(b, point, this.drag.fish) : this.drag.originSlot;
        if (slot < 0) { this.cancel(); return false; }
        this.release(b, slot); return true;
    }
    clickMove(id: number, target: number, point: Point): boolean {
        const b = this.bubbles[target];
        if (!b || !this.acceptsFish(b)) return false;
        const slot = this.freeSlot(b, point, id);
        const source = this.bubbles.find(s => s.front.includes(id));
        if (slot < 0 || !source || !this.begin(id, -1, this.moves.find(m => m.fish === id)?.position ?? this.slot(source, this.fishes.get(id)!.slot))) return false;
        this.release(b, slot); return true;
    }
    cancel() { if (this.drag) this.release(this.bubbles[this.drag.origin], this.drag.originSlot); }
    private release(b: Bubble, slot: number) {
        const m = this.drag!;
        m.target = b.id; m.slot = slot;
        this.fishes.get(m.fish)!.slot = slot;
        b.front.push(m.fish); this.moves.push(m); this.drag = null; this.revision++;
    }
    private hasRear(b: Bubble) { return b.rear.some(q => q.length) || this.shared.some(c => c.some(q => q.length)); }
    private arrangeRear(b: Bubble, layers: number[][]) {
        let upper = b.front;
        for (const layer of layers) {
            const occupied = new Set(upper.map(id => this.fishes.get(id)!.slot));
            const slots = Array.from({ length: capacity(b) }, (_, i) => i).sort((a, c) => Number(occupied.has(a)) - Number(occupied.has(c))).slice(0, layer.length).sort();
            layer.forEach((id, i) => this.fishes.get(id)!.slot = slots[i]); upper = layer;
        }
    }
    private claimShared(b: Bubble) { if (!b.rear.length && this.shared.length) { const layers = this.shared.shift()!; this.arrangeRear(b, layers); b.rear.push(...layers); } }
    private refill(b: Bubble) {
        this.claimShared(b);
        while (b.rear.length) {
            b.front = b.rear.shift()!;
            this.claimShared(b); if (b.front.length) break;
        }
        b.depth++; b.reveal = b.front.length ? REVEAL_DURATION : 0; this.revision++;
    }
    private match(b: Bubble) { return b.front.length === 3 && b.front.every(id => this.fishes.get(id)!.species === this.fishes.get(b.front[0])!.species); }
    private involving(b: Bubble) { return this.drag?.origin === b.id || this.moves.some(m => m.origin === b.id || m.target === b.id); }
    private checkMatches() {
        for (const b of this.bubbles) {
            if (!b.visible || b.phase || b.reveal > 0 || this.involving(b)) continue;
            if (this.falling) {
                const entered = this.falling.operable(b);
                if (!b.front.length && (entered || b.type === 2)) {
                    this.falling.remove(b, b.type === 1);
                    continue;
                }
                if (!entered) continue;
            }
            if (!b.front.length && this.hasRear(b)) { this.refill(b); continue; }
            if (!this.match(b)) continue;
            const offsets = b.front.map(id => { const p = this.slot(b, this.fishes.get(id)!.slot); return { x: p.x - b.center.x, y: p.y - b.center.y }; });
            this.merges.push({ bubble: b.id, fishes: b.front.splice(0), offsets, elapsed: 0, center: { ...b.center }, refilled: false, detached: false });
            b.phase = 1; this.groups++; this.revision++;
        }
    }
    private positionBelt(belt: Belt) {
        belt.config.bubbleIds.forEach((id, i) => {
            const d = (belt.travel + i * belt.spacing) % belt.cycle, b = this.bubbles[id];
            b.visible = d <= belt.path.length; b.center = belt.path.sample(d);
        });
    }
    private advanceBelts(dt: number) {
        for (const belt of this.belts) {
            const empty = belt.config.bubbleIds.filter(id => { const b = this.bubbles[id]; return !b.phase && !this.occupied(b) && !b.rear.some(q => q.length); }).length;
            belt.multiplier = Math.max(belt.multiplier, 1 + Math.min(1, empty / Math.max(1, belt.config.bubbleIds.length - 1)));
            if (!belt.path.length) continue;
            const step = belt.config.speed * belt.multiplier * dt;
            belt.config.bubbleIds.forEach((id, i) => {
                const d = (belt.travel + i * belt.spacing) % belt.cycle, b = this.bubbles[id];
                for (const g of this.merges) if (g.bubble === id && !g.refilled && !g.detached) {
                    const pos = d + belt.config.speed * belt.multiplier * Math.min(dt, Math.max(0, FUSION_DURATION - g.elapsed));
                    g.center = belt.path.sample(pos); g.detached = pos >= belt.path.length;
                }
                if (d + step >= belt.cycle) b.generation++;
            });
            belt.travel = (belt.travel + step) % belt.cycle; this.positionBelt(belt);
        }
    }
    private navigate(m: Move, target: Point, amount: number) {
        if (m.origin === m.target && m.originSlot === m.slot) {
            const d = distance(m.position,target), t = d ? Math.min(1,amount/d) : 1;
            m.position = {x:m.position.x+(target.x-m.position.x)*t,y:m.position.y+(target.y-m.position.y)*t}; return;
        }
        let max = Infinity;
        for (let i=0;i<this.bubbles.length;i++) for (let j=i+1;j<this.bubbles.length;j++) if(this.bubbles[i].visible&&this.bubbles[j].visible) max=Math.min(max,distance(this.bubbles[i].center,this.bubbles[j].center)*.5-2);
        const obstacles=this.bubbles.filter(b=>b.visible&&!b.phase&&this.occupied(b,m.fish)>=capacity(b)).map(b=>({id:b.id,center:b.center,radius:Math.min(max,Math.max(2,b.radius+this.fishSize(m.fish).x*.5-34))}));
        m.position=slideToward(m.position,target,amount,obstacles,m.side);
    }
    advance(dt: number, beltTime = dt) {
        if (!Number.isFinite(dt) || dt <= 0 || this.won) return;
        if (Number.isFinite(beltTime) && beltTime > 0) this.advanceBelts(beltTime);
        // 长帧不跨过汇聚/补层边界；轨道按真实秒数推进，动画按小步收敛。
        let remaining = dt;
        const fallingTimeRatio = Number.isFinite(beltTime) ? Math.max(0, Math.min(1, beltTime / dt)) : 0;
        while (remaining > 1e-7) {
            const step = Math.min(remaining, .04); remaining -= step;
            this.falling?.advance(step * fallingTimeRatio);
            for (const b of this.bubbles) b.reveal = Math.max(0, b.reveal - step);
            for (let i = this.moves.length - 1; i >= 0; i--) {
                const m = this.moves[i], b = this.bubbles[m.target], target = this.slot(b, m.slot);
                const belt = this.belts.find(c => c.config.id === b.conveyor);
                const speed = 2400 + (belt ? belt.config.speed * belt.multiplier : 0);
                this.navigate(m, target, speed * step);
                if (distance(m.position, target) < .5) { this.moves.splice(i, 1); this.revision++; this.onLand?.(); }
            }
            for (let i = this.merges.length - 1; i >= 0; i--) {
                const g = this.merges[i]; g.elapsed += step;
                if (!g.refilled && g.elapsed >= FUSION_DURATION) { g.refilled = true; const b = this.bubbles[g.bubble]; if (this.falling) this.falling.remove(b); else this.refill(b); b.phase = 0; }
                if (g.elapsed >= FUSION_DURATION + mergeFlight(g.center, this.fishHud, 0, 0).duration) {
                    for (const id of g.fishes) { this.fishes.get(id)!.eliminated = true; this.eliminated++; }
                    this.merges.splice(i, 1); this.revision++;
                }
            }
            this.checkMatches(); this.field.update(this);
        }
    }
    private fishOverlap(offset: Point, first: number, second: number) {
        const a=this.fishSize(first),b=this.fishSize(second);
        return Math.max(0,1-Math.hypot(offset.x/((a.x+b.x)*.5+8),offset.y/((a.y+b.y)*.5+12)));
    }
    // Source BubbleFishBoard.Avoid: display-only movement within each fish's own slot sector.
    private avoid(b: Bubble, anchor: Point, id: number, slot: number): Point {
        const actors=this.drag?[...this.moves,this.drag]:this.moves;
        if(b.type===2||!actors.length)return anchor;
        const pressure=(p:Point,m:Move)=>{
            if(m.fish===id||distance(m.position,b.center)>=b.radius+68*this.level.bubbleSize)return 0;
            const overlap=this.fishOverlap({x:p.x-(m.position.x-b.center.x),y:p.y-(m.position.y-b.center.y)},id,m.fish);
            const initial=this.fishOverlap({x:anchor.x-(m.pickup.x-b.center.x),y:anchor.y-(m.pickup.y-b.center.y)},id,m.fish);
            return Math.max(0,overlap-initial);
        };
        if(!actors.some(m=>pressure(anchor,m)>.001))return anchor;
        const avoidanceCost=(p:Point)=>{
            let result=(p.x-anchor.x)**2+(p.y-anchor.y)**2;
            for(const m of actors)result+=pressure(p,m)**2*2000000;
            for(const other of b.front){const os=this.fishes.get(other)!.slot;if(os===slot||this.moves.some(m=>m.fish===other))continue;const op=this.slot(b,os),o={x:op.x-b.center.x,y:op.y-b.center.y},initial=this.fishOverlap({x:anchor.x-o.x,y:anchor.y-o.y},id,other),overlap=Math.max(0,this.fishOverlap({x:p.x-o.x,y:p.y-o.y},id,other)-initial);result+=overlap**2*600000;}
            return result;
        };
        let best=anchor,bestCost=avoidanceCost(best);
        for(let ring=0;ring<=3;ring++)for(let i=0;i<48;i++){const a=i*Math.PI/24,r=ring*26*b.radius/154,p={x:Math.cos(a)*r,y:Math.sin(a)*r},sector=p.y>=Math.abs(p.x)/Math.sqrt(3)?0:p.x<=0?1:2;if(sector!==slot)continue;const cost=avoidanceCost(p);if(cost<bestCost){best=p;bestCost=cost;}}
        return best;
    }
    poses(): Pose[] {
        const poses: Pose[] = [], movingIds = new Set(this.moves.map(m => m.fish));
        const add = (id: number, p: Point, b: number, depth = 0, scale = 1, alpha = 1, moving = false, escaping = false) => poses.push({ id, species: this.fishes.get(id)!.species, ...p, bubble: b, depth, scale, alpha, moving, escaping });
        for (const b of this.bubbles) if (b.visible) {
            if (b.rear[0]) b.rear[0].forEach(id => add(id, this.slot(b, this.fishes.get(id)!.slot, true), b.id, 1, .9, .698039));
            for (const id of b.front) if (!movingIds.has(id)) { const slot=this.fishes.get(id)!.slot,p=this.slot(b,slot),local=this.avoid(b,{x:p.x-b.center.x,y:p.y-b.center.y},id,slot); add(id,{x:b.center.x+local.x,y:b.center.y+local.y},b.id,0,1-b.reveal*.8,1-b.reveal*2); }
        }
        for (const m of this.moves) add(m.fish, m.position, m.target, 0, 1, 1, true);
        if (this.drag) add(this.drag.fish, this.drag.position, this.drag.origin, 0, 1, 1, true);
        for (const g of this.merges) g.fishes.forEach((id, i) => {
            const t = Math.min(1, g.elapsed / FUSION_DURATION), offset = g.offsets[i];
            const flying = Math.max(0, (g.elapsed - FUSION_DURATION) / Math.max(.001, mergeFlight(g.center, this.fishHud, 0, 0).duration));
            add(id, { x: g.center.x + offset.x * (1 - t) + (i - 1) * 45 * flying, y: g.center.y + offset.y * (1 - t) + flying * 500 }, g.bubble, 0, 1 - flying * .8, 1 - flying, true, true);
        });
        return poses;
    }
}
