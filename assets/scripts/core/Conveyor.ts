import { PathNode, Point } from './Level';

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export class ConveyorPath {
    readonly points: Point[] = [];
    readonly distances: number[] = [0];
    readonly length: number;
    constructor(nodes: PathNode[], segmentsPerSpan?: number) {
        this.points.push({ ...nodes[0].position });
        for (let i = 1; i < nodes.length; i++) {
            const a = nodes[i - 1].position, b = nodes[i - 1].outgoing, c = nodes[i].incoming, d = nodes[i].position;
            if (segmentsPerSpan === undefined) this.flatten(a, b, c, d, 0);
            else {
                // WaterCurrentPath.RefreshPath samples each span at equal Bezier parameters.
                const steps = Math.max(2, Math.min(32, Math.floor(segmentsPerSpan)));
                for (let j = 1; j <= steps; j++) { const t = j / steps, u = 1 - t; this.points.push({ x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x, y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y }); }
            }
        }
        for (let i = 1; i < this.points.length; i++) this.distances[i] = this.distances[i - 1] + distance(this.points[i - 1], this.points[i]);
        this.length = this.distances[this.distances.length - 1];
    }
    private flatten(a: Point, b: Point, c: Point, d: Point, depth: number) {
        if (depth >= 16 || distance(a, b) + distance(b, c) + distance(c, d) - distance(a, d) <= .01) { this.points.push({ ...d }); return; }
        const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d), abc = midpoint(ab, bc), bcd = midpoint(bc, cd), m = midpoint(abc, bcd);
        this.flatten(a, ab, abc, m, depth + 1); this.flatten(m, bcd, cd, d, depth + 1);
    }
    sample(value: number): Point {
        if (value <= 0 || !this.length) return { ...this.points[0] };
        if (value >= this.length) return { ...this.points[this.points.length - 1] };
        let lo = 0, hi = this.distances.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.distances[m] <= value) lo = m; else hi = m; }
        const t = (value - this.distances[lo]) / (this.distances[hi] - this.distances[lo]);
        return { x: this.points[lo].x + (this.points[hi].x - this.points[lo].x) * t, y: this.points[lo].y + (this.points[hi].y - this.points[lo].y) * t };
    }
}
