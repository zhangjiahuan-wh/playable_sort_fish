import { Board, Bubble, capacity } from './Board';
import { Point } from './Level';
type InView = (point: Point) => boolean;
const anywhere: InView = () => true;

export interface GuideMove {
    fish: number; source: number; target: number; slot: number;
    sourceGeneration: number; targetGeneration: number; revision: number;
}

const fixedIdle = (bubble: Bubble) => bubble.conveyor === undefined && bubble.visible && bubble.phase === 0 && bubble.reveal <= 0;
const pairSpecies = (board: Board, target: Bubble) => {
    if (capacity(target) !== 3 || target.front.length !== 2) return undefined;
    const species = board.fishes.get(target.front[0])!.species;
    return board.fishes.get(target.front[1])!.species === species ? species : undefined;
};

/** One move must complete a triple, using only fixed bubbles for both endpoints. */
export function findGuideMove(board: Board, inView: InView = anywhere): GuideMove | null {
    if (!board.stable || board.won || board.falling && !board.falling.settled) return null;
    const bubbles = board.bubbles.filter(b => fixedIdle(b) && (!board.falling || board.falling.operable(b)));
    for (const target of bubbles) {
        const species = pairSpecies(board, target);
        if (species === undefined) continue;
        const used = new Set(target.front.map(id => board.fishes.get(id)!.slot));
        const slot = [0, 1, 2].find(s => !used.has(s) && inView(board.slot(target, s)));
        if (slot === undefined) continue;
        for (const source of bubbles) {
            if (source === target) continue;
            for (const fish of source.front) {
                if (board.fishes.get(fish)!.species !== species || !inView(board.slot(source, board.fishes.get(fish)!.slot))) continue;
                return { fish, source: source.id, target: target.id, slot,
                    sourceGeneration: source.generation, targetGeneration: target.generation, revision: board.revision };
            }
        }
    }
    return null;
}

export function guideMoveCurrent(board: Board, move: GuideMove, inView: InView = anywhere): boolean {
    const source = board.bubbles[move.source], target = board.bubbles[move.target];
    return board.stable && !!source && !!target
        && (!board.falling || board.falling.settled && board.falling.operable(source) && board.falling.operable(target))
        && board.revision === move.revision && fixedIdle(source) && fixedIdle(target)
        && source.generation === move.sourceGeneration && target.generation === move.targetGeneration
        && source.front.includes(move.fish) && pairSpecies(board, target) === board.fishes.get(move.fish)!.species
        && inView(board.slot(source, board.fishes.get(move.fish)!.slot)) && inView(board.slot(target, move.slot))
        && !target.front.some(id => board.fishes.get(id)!.slot === move.slot);
}

/** Nonblocking hand: startup and idle prompting share the same move eligibility. */
export class FishGuide {
    constructor(private readonly inView: InView = anywhere) {}
    move: GuideMove | null = null;
    animationTime = 0;
    private onStart = true;
    private interval = 10;
    private idleTime = this.interval;
    configure(onStart: boolean, seconds: number) {
        this.onStart = onStart;
        this.interval = Number.isFinite(seconds) ? Math.min(180, Math.max(1, seconds)) : 10;
        this.reset();
    }
    reset() { this.dismiss(); this.idleTime = this.onStart ? this.interval : 0; }
    activity() { this.dismiss(); this.idleTime = 0; }
    dismiss() { this.move = null; this.animationTime = 0; }
    tick(dt: number, board: Board, enabled: boolean, pointerHeld: boolean) {
        if (!enabled) { this.dismiss(); return; }
        if (pointerHeld) { this.activity(); return; }
        if (!Number.isFinite(dt) || dt < 0) return;
        this.idleTime += dt;
        if (this.move && !guideMoveCurrent(board, this.move, this.inView)) this.dismiss();
        if (this.move) { this.animationTime += dt; return; }
        if (this.idleTime < this.interval) return;
        this.move = findGuideMove(board, this.inView);
    }
}
