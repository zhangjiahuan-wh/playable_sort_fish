export interface Point { x: number; y: number }
export interface Position extends Point { id: number; type: 1 | 2; queue: number[][]; conveyor?: number }
export interface PathNode { position: Point; incoming: Point; outgoing: Point }
export interface ConveyorConfig { id: number; type: 1 | 2; speed: number; gap: number; nodes: PathNode[]; bubbleIds: number[] }
export interface Level { id: number; type: 1 | 2; version: 1 | 2; bubbleSize: number; timeLimit: number; positions: Position[]; conveyors: ConveyorConfig[]; shared: number[][][] }

function fail(path: string): never { throw new Error(`关卡配置无效：${path}`); }
function number(v: unknown, path: string): number { return typeof v === 'number' && Number.isFinite(v) ? v : fail(path); }
function integer(v: unknown, path: string, min = 0): number { const n = number(v, path); return Number.isInteger(n) && n >= min ? n : fail(path); }
function array(v: any, path: string): any[] { return Array.isArray(v) ? v : fail(path); }
function kind(v: any, path: string): 1 | 2 { return v === 1 || v === 2 ? v : fail(path); }
function point(v: any, path: string): Point { return { x: number(v?.x, `${path}.x`), y: number(v?.y, `${path}.y`) }; }
function batch(v: any, path: string, min: number, max: number): number[] {
    const a = array(v, path);
    if (a.length < min || a.length > max) fail(path);
    return a.map((n, i) => integer(n, `${path}[${i}]`, 1));
}

// 配置只在加载时复制，局内搬运不回写原 JSON。
export function parseLevel(raw: any, timeLimit = 180): Level {
    if (!raw || (raw.type !== 1 && raw.type !== 2)) fail('type 必须为 1（下落玩法）或 2（固定底座玩法）');
    const version = raw.version ?? (raw.type === 1 || raw.layout && raw.bubbles && !raw.positions ? 1 : 0);
    if (version !== 1 && version !== 2) fail('version');
    const size = number(raw.bubbleSize ?? (raw.type === 1 ? 1 : undefined), 'bubbleSize');
    if (size <= 0) fail('bubbleSize');
    const limit = number(raw.timeLimit ?? timeLimit, 'timeLimit');
    const budget = number(timeLimit, '试玩 timeLimit');
    if (limit <= 0 || budget <= 0) fail('timeLimit');
    const level: Level = { id: integer(raw.id, 'id'), type: raw.type, version, bubbleSize: size, timeLimit: Math.min(180, limit, budget), positions: [], conveyors: [], shared: [] };
    if (level.type === 1) {
        if (version !== 1 || 'positions' in raw || 'conveyors' in raw || 'layout' in raw) fail('下落玩法仅支持 version=1 和 bubbles');
        level.positions = array(raw.bubbles, 'bubbles').map((b, id) => {
            const type = kind(b?.type, `bubbles[${id}].type`);
            if ('layers' in b) fail(`bubbles[${id}].layers 不属于下落玩法`);
            const fishes = batch(b.fishes, `bubbles[${id}].fishes`, type === 2 ? 1 : 0, type === 2 ? 1 : 3);
            return { id, type, x: 0, y: 0, queue: fishes.length ? [fishes] : [] };
        });
        return level;
    }
    if (version === 1) {
        if ('positions' in raw || 'conveyors' in raw) fail('version=1 不允许 positions/conveyors');
        const bases = array(raw.layout?.bases, 'layout.bases');
        const bubbles = array(raw.bubbles, 'bubbles');
        if (bases.length > 24 || (!bases.length && bubbles.length)) fail('layout.bases');
        const contents = bubbles.map((b, i) => {
            const type = kind(b?.type, `bubbles[${i}].type`);
            const layers = array(b.layers ?? [], `bubbles[${i}].layers`);
            if (layers.length > (type === 1 ? 7 : 0)) fail(`bubbles[${i}].layers`);
            return [batch(b.fishes, `bubbles[${i}].fishes`, type === 2 ? 1 : 0, type === 2 ? 1 : 3),
                ...layers.map((v, j) => batch(v, `bubbles[${i}].layers[${j}]`, 0, 3))];
        });
        level.positions = bases.map((b, i) => {
            if (b?.id !== i) fail(`layout.bases[${i}].id`);
            return { id: i, type: 1, ...point(b, `layout.bases[${i}]`), queue: contents[i] ?? [] };
        });
        level.shared = contents.slice(bases.length);
        return level;
    }
    if ('layout' in raw || 'bubbles' in raw) fail('version=2 不允许 layout/bubbles');
    const positions = array(raw.positions, 'positions');
    level.positions = positions.map((p, i) => {
        if (p?.id !== i) fail(`positions[${i}].id`);
        const type = kind(p.type, `positions[${i}].type`);
        const hasXY = 'x' in p;
        if (hasXY !== ('y' in p) || (hasXY && type === 2)) fail(`positions[${i}].x/y`);
        return { id: i, type, ...(hasXY ? point(p, `positions[${i}]`) : { x: 0, y: 0 }),
            queue: array(p.queue, `positions[${i}].queue`).map((q, j) => batch(q, `positions[${i}].queue[${j}]`, 1, type === 1 ? 3 : 1)) };
    });
    const ids = new Set<number>();
    level.conveyors = array(raw.conveyors ?? [], 'conveyors').map((c, i) => {
        const id = integer(c?.id, `conveyors[${i}].id`);
        if (ids.has(id)) fail(`conveyors[${i}].id 重复`);
        ids.add(id);
        const type = kind(c.type, `conveyors[${i}].type`);
        const speed = number(c.speed, `conveyors[${i}].speed`), gap = number(c.gap, `conveyors[${i}].gap`);
        if (speed <= 0 || gap < 0) fail(`conveyors[${i}].speed/gap`);
        const nodes = array(c.nodes, `conveyors[${i}].nodes`).map((n, j) => ({ position: point(n?.position, `nodes[${j}].position`), incoming: point(n?.incoming, `nodes[${j}].incoming`), outgoing: point(n?.outgoing, `nodes[${j}].outgoing`) }));
        const bubbleIds = array(c.bubbleIds, `conveyors[${i}].bubbleIds`).map((v, j) => integer(v, `bubbleIds[${j}]`));
        if (nodes.length < 2 || !bubbleIds.length) fail(`conveyors[${i}].nodes/bubbleIds`);
        for (const bid of bubbleIds) {
            const p = level.positions[bid];
            if (!p || p.type !== type || p.conveyor !== undefined || 'x' in positions[bid]) fail(`conveyors[${i}].bubbleIds: ${bid}`);
            p.conveyor = id;
        }
        return { id, type, speed, gap, nodes, bubbleIds };
    });
    for (const p of level.positions) if (p.conveyor === undefined && !('x' in positions[p.id])) fail(`positions[${p.id}] 缺少坐标或传送带`);
    return level;
}
