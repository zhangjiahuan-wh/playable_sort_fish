import { Point } from './Level';

// Ported from BubbleFishV1/GamePlayMembraneRuntime.cs and BubbleFishV1Settings.asset.
// Coordinates here remain Y-up. Rendering flips the polar sample angle once.
export const V1_MOTION = { frequency: 3, damping: .3, wallCompression: .06, bubbleCompression: .05, fullSpeed: 12, minimumSpeed: 1.25 };
const TAU = Math.PI * 2, EPS = 1e-6;
const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const smooth = (v: number) => { v = clamp(v); return v * v * (3 - 2 * v); };
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
export const MEMBRANE_DIRECTIONS = Array.from({ length: 64 }, (_, i) => ({ x: Math.cos(i * TAU / 64), y: Math.sin(i * TAU / 64) }));

/** Analytic damped oscillator; no Euler drift or render-frame-dependent damping. */
export class ImpactMotion {
    private x = 0; private y = 0; private vx = 0; private vy = 0;
    private readonly omega = TAU * V1_MOTION.frequency;
    private readonly decay = V1_MOTION.damping * this.omega;
    private readonly damped = this.omega * Math.sqrt(1 - V1_MOTION.damping ** 2);
    private readonly impulseScale = this.omega * Math.exp(this.decay * Math.acos(V1_MOTION.damping) / this.damped);
    private readonly maximumEnergy = (-Math.log(1 - .45) * this.impulseScale / this.omega) ** 2;
    get active() { return this.x !== 0 || this.y !== 0 || this.vx !== 0 || this.vy !== 0; }
    get ellipse() { const magnitude = Math.hypot(this.x, this.y); return magnitude > 1e-6 ? { axis: { x: this.x / magnitude, y: this.y / magnitude }, compression: 1 - Math.exp(-magnitude) } : undefined; }
    advance(dt: number, radius: number) {
        if (!this.active || dt <= 0) return;
        const attenuation = Math.exp(-this.decay * dt), sine = Math.sin(this.damped * dt) / this.damped, cosine = Math.cos(this.damped * dt);
        const a = attenuation * (cosine + this.decay * sine), b = attenuation * sine, c = -(this.omega ** 2) * b, d = attenuation * (cosine - this.decay * sine);
        const x = this.x, y = this.y;
        this.x = a * x + b * this.vx; this.y = a * y + b * this.vy;
        this.vx = c * x + d * this.vx; this.vy = c * y + d * this.vy;
        const tolerance = .1 / (radius + .1);
        if (this.x ** 2 + this.y ** 2 <= tolerance ** 2 && (this.vx ** 2 + this.vy ** 2) / this.omega ** 2 <= tolerance ** 2) this.clear();
    }
    start(normal: Point, strength: number) {
        const length2 = dot(normal, normal);
        if (!(strength > 0) || !Number.isFinite(strength) || length2 <= EPS ** 2) return;
        const impulse = -Math.log(1 - Math.min(.45, strength)) * this.impulseScale;
        const dx = impulse * (normal.x ** 2 - normal.y ** 2) / length2, dy = impulse * 2 * normal.x * normal.y / length2;
        const vx = this.vx / this.omega, vy = this.vy / this.omega, ix = dx / this.omega, iy = dy / this.omega;
        const remaining = Math.max(0, this.maximumEnergy - this.x ** 2 - this.y ** 2 - vx ** 2 - vy ** 2);
        const square = ix ** 2 + iy ** 2, projection = vx * ix + vy * iy;
        const scale = Math.min(1, Math.max(0, (Math.sqrt(projection ** 2 + square * remaining) - projection) / square));
        this.vx += dx * scale; this.vy += dy * scale;
    }
    clear() { this.x = this.y = this.vx = this.vy = 0; }
}

export interface MembraneBody {
    id: number; center: Point; radius: number; entering: boolean; impact?: ImpactMotion;
    // Proxy bodies skip their own host, but still deform other neighbours.
    skip?: number; stiffness?: number;
}
export interface MembraneBounds { left: number; right: number; top: number; bottom: number }
interface Boundary { normal: Point; distance: number; curved: boolean; inside: boolean; arc: Point; arcRadius: number }
export interface MembraneContour {
    radii: Float64Array; contact: Float64Array; recovered: Float64Array;
    maximum: number; signature: number[]; body: MembraneBody; boundaries: Boundary[]; strain: number;
}
const plane = (normal: Point, distance: number, radius: number): Boundary => ({ normal, distance: Math.max(radius * EPS, distance), curved: false, inside: false, arc: { x: 0, y: 0 }, arcRadius: 0 });

/** V1 contact planes, complementary curved faces, area recovery and impact publication. */
export class FallingMembrane {
    readonly contours = new Map<number, MembraneContour>();
    builds = 0;
    private readonly bounds = new Float64Array(64);
    private radii = new Float64Array(64); private next = new Float64Array(64);
    private slopes = new Float64Array(64); private nextSlopes = new Float64Array(64);
    rebuild(bodies: MembraneBody[], bounds: MembraneBounds) {
        this.builds = 0;
        const ids = new Set(bodies.map(b => b.id));
        for (const id of this.contours.keys()) if (!ids.has(id)) this.contours.delete(id);
        const active = bodies.map(body => {
            let c = this.contours.get(body.id);
            if (!c) { c = { body, radii: new Float64Array(64), contact: new Float64Array(64), recovered: new Float64Array(64), maximum: body.radius, signature: [], boundaries: [], strain: 0 }; this.contours.set(body.id, c); }
            c.body = body; c.boundaries = []; c.strain = 0; return c;
        });
        const paired: [MembraneContour, Boundary, MembraneContour, Boundary][] = [];
        for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
            const a = active[i], b = active[j], ra = a.body.radius, rb = b.body.radius;
            if (a.body.skip === b.body.id || b.body.skip === a.body.id) continue;
            const dx = b.body.center.x - a.body.center.x, dy = b.body.center.y - a.body.center.y, distance = Math.hypot(dx, dy), overlap = ra + rb - distance;
            if (overlap <= 0) continue;
            const nx = distance > 1e-9 ? dx / distance : 1, ny = distance > 1e-9 ? dy / distance : 0;
            const complianceA = ra / (a.body.stiffness ?? 950000), complianceB = rb / (b.body.stiffness ?? 950000);
            const depth = clamp(overlap * complianceA / (complianceA + complianceB), Math.max(0, overlap - rb * (1 - EPS)), Math.min(overlap, ra * (1 - EPS)));
            const pa = plane({ x: nx, y: ny }, ra - depth, ra), pb = plane({ x: -nx, y: -ny }, rb - (overlap - depth), rb);
            a.boundaries.push(pa); b.boundaries.push(pb);
            a.strain += (ra - pa.distance) / ra; b.strain += (rb - pb.distance) / rb;
            paired.push([a, pa, b, pb]);
        }
        for (const [a, pa, b, pb] of paired) this.curveContact(a, pa, b, pb);
        for (const c of active) {
            this.walls(c, bounds, -Infinity, c.body.radius);
            const signature = [c.body.radius, ...c.boundaries.flatMap(p => [p.normal.x, p.normal.y, p.distance, +p.curved, +p.inside, p.arc.x, p.arc.y, p.arcRadius])];
            if (signature.length !== c.signature.length || signature.some((v, i) => v !== c.signature[i])) {
                this.buildShape(c); c.signature = signature; this.builds++;
            }
        }
        // Recovered bulges may overlap a neighbour even when the logical circles do not.
        for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
            const a = active[i], b = active[j], deformedA = a.signature.length > 1, deformedB = b.signature.length > 1;
            if ((!deformedA && !deformedB) || a.body.skip === b.body.id || b.body.skip === a.body.id) continue;
            const dx = b.body.center.x - a.body.center.x, dy = b.body.center.y - a.body.center.y, d = Math.hypot(dx, dy), ra = a.body.radius, rb = b.body.radius;
            if (d <= EPS || d > a.maximum + b.maximum || d < ra + rb) continue;
            const contact = (d + ra - rb) * .5;
            if (deformedA) a.boundaries.push(plane({ x: dx / d, y: dy / d }, deformedB ? contact : d - rb, ra));
            if (deformedB) b.boundaries.push(plane({ x: -dx / d, y: -dy / d }, deformedA ? d - contact : d - ra, rb));
        }
        for (const c of active) {
            const shapeCount = (c.signature.length - 1) / 8;
            this.walls(c, bounds, c.body.radius, c.maximum);
            for (let i = 0; i < 64; i++) {
                let r = c.recovered[i];
                for (let j = shapeCount; j < c.boundaries.length; j++) r = Math.min(r, this.boundaryRadius(c.boundaries[j], MEMBRANE_DIRECTIONS[i]));
                c.contact[i] = r;
            }
            this.publish(c, bounds);
        }
    }
    private walls(c: MembraneContour, bounds: MembraneBounds, minimum: number, maximum: number) {
        const p = c.body.center;
        for (const [x, y, d] of [[1, 0, bounds.right - p.x], [-1, 0, p.x - bounds.left], [0, -1, p.y - bounds.bottom], [0, 1, c.body.entering ? Infinity : bounds.top - p.y]]) {
            if (d >= minimum && d < maximum) c.boundaries.push(plane({ x, y }, d, c.body.radius));
        }
    }
    private curveContact(a: MembraneContour, pa: Boundary, b: MembraneContour, pb: Boundary) {
        const da = pa.distance, db = pb.distance, ra = a.body.radius, rb = b.body.radius;
        const half2 = Math.max(0, Math.min(ra ** 2 - da ** 2, rb ** 2 - db ** 2)), half = Math.sqrt(half2);
        const curvature = ((1 + a.strain + (ra - da) / ra) / ra - (1 + b.strain + (rb - db) / rb) / rb) * .5;
        if (half < EPS || Math.abs(curvature) * half < .0001) return;
        const positive = curvature > 0, high = positive ? da : db, low = positive ? db : da;
        const minimum = Math.max(Math.sqrt(high ** 2 + half2), high > half ? (high ** 2 + half2) / (2 * high) : 0, low < half ? (low ** 2 + half2) / (2 * low) : 0);
        const radius = Math.max(1 / Math.abs(curvature), minimum * (1 + EPS));
        if (half / radius < .0001) return;
        const offset = Math.sqrt(Math.max(0, radius ** 2 - half2)) * (positive ? 1 : -1);
        pa.curved = pb.curved = true; pa.arcRadius = pb.arcRadius = radius;
        pa.arc = { x: pa.normal.x * (da - offset), y: pa.normal.y * (da - offset) };
        pb.arc = { x: pb.normal.x * (db + offset), y: pb.normal.y * (db + offset) };
        pa.inside = positive; pb.inside = !positive;
    }
    private boundaryRadius(p: Boundary, direction: Point) {
        const alignment = dot(p.normal, direction);
        if (!p.curved) return alignment > 1e-9 ? p.distance / alignment : Infinity;
        const along = dot(p.arc, direction), distance = dot(p.arc, p.normal), line = alignment > 1e-9 ? distance / alignment : Infinity;
        const discriminant = p.arcRadius ** 2 - dot(p.arc, p.arc) + along ** 2;
        if (discriminant < 0) return p.inside ? line : Math.max(0, line);
        const root = Math.sqrt(discriminant);
        if (p.inside) {
            const exit = Math.max(0, along + root);
            if (alignment <= 0 && (distance >= 0 || distance / alignment <= exit)) return Infinity;
            return alignment > 0 ? Math.max(exit, line) : exit;
        }
        const near = along - root;
        return Math.max(0, Math.min(line, near > 0 ? near : Infinity));
    }
    private buildShape(c: MembraneContour) {
        const radius = c.body.radius;
        let constrained = false, maximum = radius;
        for (let i = 0; i < 64; i++) {
            let bound = Infinity;
            for (const p of c.boundaries) bound = Math.min(bound, this.boundaryRadius(p, MEMBRANE_DIRECTIONS[i]));
            this.bounds[i] = Math.max(radius * EPS, bound); maximum = Math.max(maximum, this.bounds[i]); constrained ||= bound < radius;
        }
        if (!constrained) { c.recovered.fill(radius); c.maximum = radius; return; }
        const restArea = Math.PI * radius ** 2;
        let { area: baseArea, derivative } = this.shapeArea(radius), freeRadius = radius, evaluated = radius;
        const target = baseArea + Math.max(0, restArea - baseArea) * .95;
        for (let iteration = 0; iteration < 6; iteration++) {
            let area = baseArea;
            if (iteration > 0) ({ area, derivative } = this.shapeArea(freeRadius));
            evaluated = freeRadius;
            if (Math.abs(target - area) < restArea * .00001 || derivative < radius * EPS) break;
            freeRadius = clamp(freeRadius + (target - area) / derivative, radius, maximum);
        }
        if (evaluated !== freeRadius) this.shapeArea(freeRadius);
        c.recovered.set(this.radii); c.maximum = Math.max(...c.recovered);
    }
    private shapeArea(freeRadius: number) {
        for (let i = 0; i < 64; i++) { this.radii[i] = Math.min(freeRadius, this.bounds[i]); this.slopes[i] = freeRadius < this.bounds[i] ? 1 : 0; }
        for (let pass = 0; pass < 6; pass++) {
            for (let i = 0; i < 64; i++) {
                const previous = (i + 63) % 64, next = (i + 1) % 64, envelope = Math.min(freeRadius, this.bounds[i]);
                const average = (this.radii[previous] + 2 * this.radii[i] + this.radii[next]) * .25, relaxed = average < envelope;
                this.next[i] = relaxed ? average : envelope;
                this.nextSlopes[i] = relaxed ? (this.slopes[previous] + 2 * this.slopes[i] + this.slopes[next]) * .25 : freeRadius < this.bounds[i] ? 1 : 0;
            }
            [this.radii, this.next] = [this.next, this.radii]; [this.slopes, this.nextSlopes] = [this.nextSlopes, this.slopes];
        }
        let area = 0, derivative = 0;
        for (let i = 0; i < 64; i++) { const next = (i + 1) % 64; area += this.radii[i] * this.radii[next]; derivative += this.slopes[i] * this.radii[next] + this.slopes[next] * this.radii[i]; }
        return { area: area * Math.PI / 64, derivative: derivative * Math.PI / 64 };
    }
    private publish(c: MembraneContour, bounds: MembraneBounds) {
        const ellipse = c.body.impact?.ellipse;
        if (!ellipse) { c.radii.set(c.contact); return; }
        const minor = 1 - ellipse.compression, major = 1 / minor, p = c.body.center;
        for (let i = 0; i < 64; i++) {
            const dir = MEMBRANE_DIRECTIONS[i];
            const alignment = ellipse.axis.x * (dir.x ** 2 - dir.y ** 2) + ellipse.axis.y * 2 * dir.x * dir.y;
            const alongSquared = .5 * (1 + clamp(alignment, -1, 1)), offset = 1 / Math.sqrt(alongSquared / minor ** 2 + (1 - alongSquared) / major ** 2) - 1;
            const r = c.contact[i];
            if (offset <= 0) { c.radii[i] = r * (1 + offset); continue; }
            const bulge = c.body.radius * offset, x = Math.abs(dir.x), y = Math.abs(dir.y);
            const horizontalGap = (dir.x >= 0 ? bounds.right - p.x : p.x - bounds.left) - x * r;
            const verticalGap = (dir.y >= 0 ? c.body.entering ? Infinity : bounds.top - p.y : p.y - bounds.bottom) - y * r;
            const fade = (gap: number, projected: number) => projected <= 0 || gap >= 2 * projected ? 1 : gap <= 0 ? 0 : smooth(gap / (2 * projected));
            c.radii[i] = r + bulge * fade(horizontalGap, x * bulge) * fade(verticalGap, y * bulge);
        }
    }
}
