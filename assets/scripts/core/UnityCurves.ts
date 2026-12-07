/** Unity AnimationCurve / MinMaxCurve / Gradient sampling in source units. */
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
export const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export function animationCurve(curve: any, time: number): number {
    const keys = curve?.m_Curve; if (!keys?.length) return 1;
    if (time <= keys[0].time) return keys[0].value;
    for (let i = 1; i < keys.length; i++) if (time <= keys[i].time) {
        const a = keys[i - 1], b = keys[i], dt = b.time - a.time, t = (time - a.time) / dt;
        if (!Number.isFinite(a.outSlope)) return a.value;
        // Unity weighted keys are cubic Bezier curves in the time/value plane.
        const weighted = (a.weightedMode & 2) || (b.weightedMode & 1);
        if (weighted) {
            const wa = a.weightedMode & 2 ? a.outWeight : 1 / 3, wb = b.weightedMode & 1 ? b.inWeight : 1 / 3;
            let low = 0, high = 1, u = t;
            for (let k = 0; k < 16; k++) { const q = 1 - u, x = 3 * q * q * u * wa + 3 * q * u * u * (1 - wb) + u * u * u; if (x < t) low = u; else high = u; u = (low + high) * .5; }
            const q = 1 - u;
            return q * q * q * a.value + 3 * q * q * u * (a.value + a.outSlope * dt * wa) + 3 * q * u * u * (b.value - b.inSlope * dt * wb) + u * u * u * b.value;
        }
        const t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * a.value + (t3 - 2 * t2 + t) * dt * a.outSlope + (-2 * t3 + 3 * t2) * b.value + (t3 - t2) * dt * b.inSlope;
    }
    return keys[keys.length - 1].value;
}
export function minMax(c: any, time = 0, random = .5): number {
    if (!c) return 0;
    switch (c.minMaxState) {
        case 1: return c.scalar * animationCurve(c.maxCurve, time);
        case 2: return c.scalar * (animationCurve(c.minCurve, time) * (1 - random) + animationCurve(c.maxCurve, time) * random);
        case 3: return c.minScalar * (1 - random) + c.scalar * random;
        default: return c.scalar;
    }
}
function gradient(g: any, t: number): number[] {
    const channel = (prefix: string, count: number, component: string) => {
        if (!count) return 1;
        let a = 0;
        for (let i = 1; i < count; i++) { const next = g[`${prefix}${i}`] / 65535; if (t <= next) { const start = g[`${prefix}${a}`] / 65535, q = g.m_Mode === 1 ? 0 : clamp01((t - start) / (next - start)); return g[`key${a}`][component] * (1 - q) + g[`key${i}`][component] * q; } a = i; }
        return g[`key${a}`][component];
    };
    return ['r', 'g', 'b'].map(c => channel('ctime', g.m_NumColorKeys, c)).concat(channel('atime', g.m_NumAlphaKeys, 'a'));
}
export function minMaxColor(c: any, t = 0, random = .5): number[] {
    if (!c) return [1, 1, 1, 1];
    const color = (v: any) => [v.r, v.g, v.b, v.a];
    if (c.minMaxState === 0) return color(c.maxColor);
    if (c.minMaxState === 1) return gradient(c.maxGradient, t);
    const a = c.minMaxState === 2 ? color(c.minColor) : gradient(c.minGradient, t), b = c.minMaxState === 2 ? color(c.maxColor) : gradient(c.maxGradient, t);
    return a.map((v, i) => v * (1 - random) + b[i] * random);
}
export function mergeFlight(from: { x: number; y: number }, target: { x: number; y: number }, index: number, elapsed: number, scale = 1.1) {
    const dx = target.x - from.x, dy = target.y - from.y, duration = Math.hypot(dx, dy) / 1200 * scale;
    const fishDuration = duration - index * Math.min(.08, duration * .1), t = smooth(fishDuration > 0 ? elapsed / fishDuration : 1), q = 1 - t;
    const depth = dy * .25, control = { x: target.x, y: Math.max(-1170, from.y - depth + (index === 1 ? Math.abs(depth) : index === 2 ? -Math.abs(depth) : 0)) };
    const x = q * q * from.x + 2 * q * t * control.x + t * t * target.x, y = q * q * from.y + 2 * q * t * control.y + t * t * target.y;
    const tx = q * (control.x - from.x) + t * (target.x - control.x), ty = q * (control.y - from.y) + t * (target.y - control.y);
    return { x, y, rotation: Math.atan2(ty, tx) * 180 / Math.PI - 180, duration, arrived: elapsed >= fishDuration };
}
