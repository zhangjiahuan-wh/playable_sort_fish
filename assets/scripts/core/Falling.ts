import type { Board, Bubble } from './Board';
import { Point } from './Level';
import { ImpactMotion, MembraneBounds, V1_MOTION } from './FallingMotion';

interface Body { velocity: Point; spawned: boolean; entering: boolean; removed: boolean; impact: ImpactMotion; avoidance: Point }
export const FALLING_OPERATION_BOUNDS = { left: -540, right: 540, bottom: -1000, top: 950 };
const UNIT = 108; // Unity board width 10 → design width 1080.
const FIXED_STEP = 1 / 120;
const TOP_WALL_PADDING = 24;

/** V1 supply and centre physics. Fish transfers keep their source body reserved. */
export class FallingSimulation {
    readonly bodies: Body[];
    readonly bursts: { center: Point; radius: number }[] = [];
    private next = 0;
    private leftCount = 0;
    private remaining = 0;
    private accumulator = 0;
    private stillTime = 0;
    private randomState: number;
    private viewportTop = 2340 / 2;
    private readonly physicalBounds = { ...FALLING_OPERATION_BOUNDS, top: this.viewportTop + TOP_WALL_PADDING };
    constructor(private readonly board: Board) {
        this.randomState = (board.level.id + 1) >>> 0;
        this.bodies = board.bubbles.map(b => {
            b.visible = false;
            b.radius = (b.type === 1 ? 1.44 : .76) * UNIT * board.level.bubbleSize;
            return { velocity: { x: 0, y: 0 }, spawned: false, entering: false, removed: false, impact: new ImpactMotion(), avoidance: { x: 0, y: 0 } };
        });
    }
    get entryLineY() { return this.viewportTop; }
    get wallBounds(): Readonly<MembraneBounds> { return this.physicalBounds; }
    setViewportTop(y: number) {
        if (!Number.isFinite(y) || y <= 0 || y === this.viewportTop) return;
        this.viewportTop = y;
        this.physicalBounds.top = Math.max(FALLING_OPERATION_BOUNDS.top, y + TOP_WALL_PADDING);
        this.stillTime = 0;
        this.board.revision++;
    }
    get pending() { return this.bodies.length - this.next; }
    get settled() { return this.stillTime >= .25 && this.board.bubbles.every(b => !b.visible || Math.hypot(this.bodies[b.id].avoidance.x, this.bodies[b.id].avoidance.y) <= .05); }
    operable(b: Bubble) { const body = this.bodies[b.id]; return body.spawned && !body.removed && !body.entering; }
    insideOperation(p: Point) {
        const { left, right, bottom, top } = FALLING_OPERATION_BOUNDS;
        return p.x >= left && p.x <= right && p.y >= bottom && p.y <= top - .76 * UNIT * this.board.level.bubbleSize;
    }
    private random() { this.randomState = (Math.imul(1664525, this.randomState) + 1013904223) >>> 0; return this.randomState / 4294967296; }
    private get blocked() {
        return this.board.bubbles.some(b => b.visible && b.center.y + b.radius > this.entryLineY - 2);
    }
    get waitingForSupply() { return this.pending > 0 && !this.blocked; }
    remove(b: Bubble, burst = false) {
        if (this.bodies[b.id].removed) return;
        this.bodies[b.id].removed = true; b.visible = false; b.generation++;
        this.bodies[b.id].impact.clear();
        if (burst) this.bursts.push({ center: { ...b.center }, radius: b.radius });
        this.stillTime = 0; this.board.revision++;
    }
    private spawn() {
        if (!this.pending || this.remaining > 0 || this.blocked) return;
        const b = this.board.bubbles[this.next], body = this.bodies[this.next];
        const { left: wallLeft, right: wallRight, top: wallTop } = this.wallBounds;
        const min = wallLeft + b.radius + 13, max = wallRight - b.radius - 13;
        const left = this.leftCount > this.next - this.leftCount ? false : this.leftCount < this.next - this.leftCount ? true : this.random() < .5;
        b.center = { x: left ? min + this.random() * -min : this.random() * max, y: wallTop + b.radius + 13 };
        b.visible = true; body.spawned = true; body.entering = true; body.velocity.y = -20 * UNIT;
        if (left) this.leftCount++;
        this.next++; this.remaining = .15; this.stillTime = 0; this.board.revision++;
    }
    private inverseMass(b: Bubble) {
        const { bottom, top } = FALLING_OPERATION_BOUNDS;
        const t = Math.max(0, Math.min(1, (b.center.y - bottom - b.radius) / (top - bottom - 2 * b.radius)));
        return 1 / ((b.type === 1 ? 1 : 3) * (1 - .9 * .5 * t * (1 + t)));
    }
    private walls(b: Bubble) {
        const body = this.bodies[b.id], p = b.center, v = body.velocity;
        const wall = (axis: 'x' | 'y', limit: number, sign: number) => {
            if (p[axis] * sign <= limit * sign) return;
            p[axis] = limit;
            if (v[axis] * sign > 0) {
                const speed = Math.abs(v[axis]);
                this.impact(b, axis === 'x' ? { x: sign, y: 0 } : { x: 0, y: sign }, speed, true);
                v[axis] = speed > V1_MOTION.minimumSpeed * UNIT ? -v[axis] * .85 : 0;
            }
        };
        const { left, right, bottom, top } = this.wallBounds;
        wall('x', left + b.radius, -1); wall('x', right - b.radius, 1);
        wall('y', bottom + b.radius, -1);
        if (!body.entering) wall('y', top - b.radius, 1);
    }
    advance(dt: number) {
        this.accumulator += Math.min(dt, .25);
        while (this.accumulator + 1e-9 >= FIXED_STEP) { this.accumulator -= FIXED_STEP; this.step(FIXED_STEP); }
    }
    private impact(b: Bubble, normal: Point, speed: number, wall: boolean) {
        const threshold = Math.max(60 * FIXED_STEP, V1_MOTION.minimumSpeed) * UNIT;
        if (speed <= threshold) return;
        const amount = (wall ? V1_MOTION.wallCompression : V1_MOTION.bubbleCompression) * Math.min(1, (speed - threshold) / (V1_MOTION.fullSpeed * UNIT - threshold));
        this.bodies[b.id].impact.start(normal, amount);
    }
    private updateAvoidance(active: Bubble[], dt: number) {
        const sources = this.board.drag ? [...this.board.moves, this.board.drag] : this.board.moves;
        const maximum = 36, small = .76 * UNIT * this.board.level.bubbleSize;
        const { left, right, bottom, top } = this.wallBounds;
        for (const b of active) {
            const offset = this.bodies[b.id].avoidance;
            let tx = 0, ty = 0;
            for (const source of sources) {
                // The owner/receiving bubble may deform, but cannot translate away.
                const owner = this.board.field.contacts.get(source.fish)?.owner;
                if (owner === b.id || source.target === b.id || b.type === 2 && source.origin === b.id) continue;
                const dx = b.center.x - source.position.x, dy = b.center.y - source.position.y, d = Math.hypot(dx, dy), overlap = b.radius + small - d;
                if (overlap > 0) { const push = Math.min(maximum, overlap); tx += (d > 1e-9 ? dx / d : 1) * push; ty += (d > 1e-9 ? dy / d : 0) * push; }
            }
            const length = Math.hypot(tx, ty);
            if (length > maximum) { tx *= maximum / length; ty *= maximum / length; }
            const blend = 1 - Math.exp(-(length > 0 ? 18 : 10) * dt);
            offset.x += (tx - offset.x) * blend; offset.y += (ty - offset.y) * blend;
            if (!length && Math.hypot(offset.x, offset.y) < maximum * .0001) offset.x = offset.y = 0;
            offset.x = Math.max(Math.min(0, left + b.radius - b.center.x), Math.min(Math.max(0, right - b.radius - b.center.x), offset.x));
            offset.y = Math.max(Math.min(0, bottom + b.radius - b.center.y), offset.y);
            if (!this.bodies[b.id].entering) offset.y = Math.min(Math.max(0, top - b.radius - b.center.y), offset.y);
            b.center.x += offset.x; b.center.y += offset.y;
        }
    }
    private step(dt: number) {
        this.remaining = Math.max(0, this.remaining - dt); this.spawn();
        const active = this.board.bubbles.filter(b => b.visible);
        // Rise anchors carry natural physics; temporary drag avoidance never adds velocity.
        for (const b of active) { const body = this.bodies[b.id]; b.center.x -= body.avoidance.x; b.center.y -= body.avoidance.y; body.impact.advance(dt, b.radius); }
        const before = active.map(b => ({ ...b.center }));
        for (const b of active) {
            const body = this.bodies[b.id], resistance = Math.exp(-5 * dt);
            body.velocity.x *= resistance; body.velocity.y = body.velocity.y * resistance - 60 * UNIT * (1 - resistance) / 5;
            b.center.x += body.velocity.x * dt; b.center.y += body.velocity.y * dt;
            this.walls(b);
        }
        // Sequential contact projection prevents penetration in a resting stack.
        for (let iteration = 0; iteration < 16; iteration++) {
            for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
                const a = active[i], b = active[j], dx = b.center.x - a.center.x, dy = b.center.y - a.center.y;
                const d = Math.hypot(dx, dy), overlap = a.radius + b.radius - d;
                if (overlap <= .01) continue;
                const nx = d > .001 ? dx / d : 1, ny = d > .001 ? dy / d : 0;
                const ma = this.inverseMass(a), mb = this.inverseMass(b), sum = ma + mb;
                a.center.x -= nx * overlap * ma / sum; a.center.y -= ny * overlap * ma / sum;
                b.center.x += nx * overlap * mb / sum; b.center.y += ny * overlap * mb / sum;
                const va = this.bodies[a.id].velocity, vb = this.bodies[b.id].velocity;
                const closing = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
                if (closing < 0) {
                    this.impact(a, { x: nx, y: ny }, -closing, false); this.impact(b, { x: -nx, y: -ny }, -closing, false);
                    const impulse = -closing * (Math.abs(closing) > 1.25 * UNIT ? 1.5 : 1) / sum;
                    va.x -= nx * impulse * ma; va.y -= ny * impulse * ma;
                    vb.x += nx * impulse * mb; vb.y += ny * impulse * mb;
                }
            }
            for (const b of active) this.walls(b);
        }
        let moved = false;
        active.forEach((b, i) => {
            if (Math.hypot(b.center.x - before[i].x, b.center.y - before[i].y) > .05) moved = true;
            const body = this.bodies[b.id];
            if (body.entering && b.center.y + b.radius <= this.entryLineY) { body.entering = false; this.board.revision++; }
        });
        this.stillTime = moved ? 0 : this.stillTime + dt;
        this.updateAvoidance(active, dt);
        for (const g of this.board.merges) if (!g.refilled) Object.assign(g.center, this.board.bubbles[g.bubble].center);
    }
}
