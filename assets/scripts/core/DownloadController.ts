export type DownloadSource = 'footer' | 'end-card' | 'compatibility';
export type DownloadResult =
    | { status: 'invoked'; source: DownloadSource }
    | { status: 'rejected'; reason: 'inactive' | 'gesture' | 'gameplay-required' | 'throttled' | 'disposed'; source: DownloadSource }
    | { status: 'unavailable'; source: DownloadSource }
    | { status: 'error'; message: string; source: DownloadSource };

/** 只报告平台函数是否被调用；商店是否打开由广告容器验收。 */
export class DownloadController {
    private lastGesture = -Infinity;
    private gestureSequence = 0;
    private gameplayGesture: number | null = null;
    private lastAttempt = -Infinity;
    private disposed = false;
    lastResult: DownloadResult | null = null;
    constructor(private readonly options: {
        now(): number;
        canDownload(): boolean;
        bridge(): (() => void) | undefined;
        clicked(): void;
    }) {}
    gesture(trusted: boolean, phase: 'start' | 'end' = 'start'): void {
        if (!trusted || this.disposed) return;
        if (phase === 'start') this.gestureSequence++;
        this.lastGesture = this.options.now();
    }
    /** 由车辆操作完成通知确认；CTA、空白点击与统计事件不能解锁。 */
    confirmGameplayInteraction(): void {
        if (this.disposed || this.gameplayGesture !== null || !this.options.canDownload()) return;
        if (!this.gestureSequence || this.options.now() - this.lastGesture > 1200) return;
        this.gameplayGesture = this.gestureSequence;
    }
    request(source: DownloadSource): DownloadResult {
        const result = this.attempt(source);
        this.lastResult = result;
        return result;
    }
    private attempt(source: DownloadSource): DownloadResult {
        if (this.disposed) return { status: 'rejected', reason: 'disposed', source };
        if (!this.options.canDownload()) return { status: 'rejected', reason: 'inactive', source };
        const now = this.options.now();
        if (now - this.lastGesture > 1200) return { status: 'rejected', reason: 'gesture', source };
        // CTA事件记录真实点击意图；首击拒绝、平台缺失／报错不应被误算为没有点击。
        // 在桥接前记录，避免平台同步离开页面；统计异常不能阻断后续门控和跳转。
        try { this.options.clicked(); } catch (error) { console.error('[DownloadController]', error); }
        // 试玩手势结束不能补跳；必须再有一次独立的 CTA 手势。
        if (this.gameplayGesture === null || this.gestureSequence <= this.gameplayGesture)
            return { status: 'rejected', reason: 'gameplay-required', source };
        if (now - this.lastAttempt < 700) return { status: 'rejected', reason: 'throttled', source };
        const bridge = this.options.bridge();
        if (typeof bridge !== 'function') return { status: 'unavailable', source };
        // 平台调用可同步重入，先登记本次尝试。
        this.lastAttempt = now;
        try { bridge(); }
        catch (error) { return { status: 'error', message: String(error), source }; }
        return { status: 'invoked', source };
    }
    dispose(): void { this.disposed = true; }
}
