import { Board } from './Board';
import { Level } from './Level';

export type SessionState = 'playing' | 'won' | 'timeout' | 'deadlock' | 'closed';
export class Session {
    board: Board;
    state: SessionState = 'playing';
    started = false;
    elapsed = 0;
    remainingBudget = 180;
    paused = false;
    onSelect?: () => void;
    onCountdown?: () => void;
    constructor(readonly level: Level, budget = 180) { this.remainingBudget = budget; this.board = this.create(); }
    private create() { const b = new Board(this.level); b.onSelect = () => this.select(); return b; }
    get remaining() { return Math.max(0, Math.min(this.level.timeLimit - this.elapsed, this.remainingBudget)); }
    get acceptsInput() { return this.state === 'playing' && !this.paused && this.remaining > 0; }
    select() { if (this.acceptsInput) { this.started = true; this.onSelect?.(); } }
    restart() {
        if (this.state === 'closed' || this.remainingBudget <= 0) return false;
        this.board = this.create(); this.elapsed = 0; this.started = false; this.state = 'playing'; return true;
    }
    pause(value: boolean) { if (this.state === 'closed') return; if (value) this.board.cancel(); this.paused = value; }
    close() { this.board.cancel(); this.state = 'closed'; }
    advance(dt: number) {
        if (this.paused || !Number.isFinite(dt) || dt <= 0 || this.state === 'closed' || this.state === 'won' || this.state === 'deadlock') return;
        const activeTime = this.state === 'playing' ? (this.started && !this.board.committed ? Math.min(dt, this.remaining) : dt) : 0;
        if (this.state === 'playing' && this.started && !this.board.committed) {
            const previous = this.remaining;
            const used = Math.min(dt, this.remaining);
            this.elapsed += used; this.remainingBudget = Math.max(0, this.remainingBudget - used);
            if (previous > 30 && this.remaining <= 30) this.onCountdown?.();
        }
        const expired = this.remaining <= 0 && !this.board.committed;
        if (expired) { this.state = 'timeout'; this.board.cancel(); }
        this.board.advance(Math.min(dt, .25), activeTime);
        if (this.board.won && this.state !== 'timeout') { this.state = 'won'; }
        else if (this.state === 'playing' && this.board.deadlocked && (this.level.type === 1 || this.board.freeSlots === 0)) this.state = 'deadlock';
    }
}
