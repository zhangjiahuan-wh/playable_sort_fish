import { assetManager } from 'cc';

// Unity clips; both modes share the 57-second BGM. Music/victory use 64 kbps MP3.
// Keep AudioRuntimeMgr effect volume scales and the shared track's original gain.
const clips = {
    music: { uuid: 'ae712656-c665-4dfe-bac6-11b44c1349f2', ext: '.mp3', volume: 1 },
    pop: { uuid: 'da146247-ebac-4818-994a-f6afb1f2f2dd', ext: '.mp3', volume: 1.5 },
    countdown: { uuid: '46d4b2f5-6219-496a-855e-76151577f71c', ext: '.mp3', volume: 1 },
    land: { uuid: '564d59ab-fff7-4672-82b4-84d47298cda8', ext: '.wav', volume: .6 },
    select: { uuid: 'd894e08a-a9db-4b4b-ac08-63e7c8699dcc', ext: '.wav', volume: .5 },
    fail: { uuid: '3b045490-253a-4305-9fa8-b6d6cf8c6abc', ext: '.mp3', volume: 1 },
    victory: { uuid: '75879c3f-fb8b-46ff-8909-12d9feeae668', ext: '.mp3', volume: 1 },
};
type Clip = keyof typeof clips;
export type Sound = Exclude<Clip, 'music'>;
interface Voice { layers: HTMLAudioElement[]; active: boolean; count: number }

export class UnityAudio {
    private readonly pools = new Map<Clip, Voice[]>();
    private readonly music: Clip = 'music';
    private unlocked = false;
    private paused = true;
    private ended = false;
    private disposed = false;
    private combo = 0;
    private comboRemaining = 0;
    private readonly pendingLoads = new Set<() => void>();
    private readonly objectUrls = new Set<string>();

    async load() {
        const names: Clip[] = [this.music, 'pop', 'countdown', 'land', 'select', 'fail', 'victory'];
        await Promise.all(names.map(async name => {
            const clip = clips[name], url = assetManager.utils.getUrlWithUuid(clip.uuid, { isNative: true, nativeExt: clip.ext });
            // The single-file adapter intercepts fetch and serves embedded bytes.
            // Media elements cannot use its resource paths directly. A blob URL
            // works in both Creator preview and isolated/offline HTML, including
            // cloned voices. Use arrayBuffer: the adapter has no Response.blob().
            let source: string;
            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const bytes = await response.arrayBuffer();
                if (this.disposed) return;
                source = URL.createObjectURL(new Blob([bytes], { type: clip.ext === '.wav' ? 'audio/wav' : 'audio/mpeg' }));
                this.objectUrls.add(source);
            } catch (error) {
                console.warn(`[UnityAudio] 音频加载失败：${name}`, error); return;
            }
            const audio = new Audio(source);
            audio.preload = 'auto'; audio.loop = name === this.music;
            const voice = { layers: [audio], active: false, count: 1 };
            this.pools.set(name, [voice]);
            await new Promise<void>(resolve => {
                const done = () => {
                    clearTimeout(timeout); audio.removeEventListener('canplaythrough', done); audio.removeEventListener('error', failed);
                    this.pendingLoads.delete(done); resolve();
                };
                const failed = () => { console.warn(`[UnityAudio] 音频暂不可用：${name}`); done(); };
                const timeout = setTimeout(failed, 10000);
                this.pendingLoads.add(done);
                audio.addEventListener('canplaythrough', done, { once: true }); audio.addEventListener('error', failed, { once: true });
                audio.load();
            });
        }));
        this.resume();
    }
    unlock() { this.unlocked = true; this.resume(); }
    setPaused(value: boolean) {
        this.paused = value;
        if (value) {
            for (const pool of this.pools.values()) for (const voice of pool) for (const layer of voice.layers) layer.pause();
        } else this.resume();
    }
    private resume() {
        // Attempt BGM as soon as gameplay is ready. Browsers/WebViews that
        // permit autoplay need no gesture; restrictive browsers reject play()
        // and the next real pointer event retries the active voice.
        if (this.paused || this.disposed) return;
        if (!this.ended) {
            const voice = this.pools.get(this.music)?.[0];
            if (voice && !voice.active) this.start(voice, clips[this.music].volume, 1);
        }
        for (const pool of this.pools.values()) for (const voice of pool) if (voice.active)
            for (let i = 0; i < voice.count; i++) {
                const layer = voice.layers[i];
                if (layer.paused && !layer.ended) this.playLayer(layer);
            }
    }
    play(name: Sound, volume = 1, pitch = 1) {
        if (!this.unlocked || this.paused || this.disposed || this.ended && name !== 'fail' && name !== 'victory') return;
        const pool = this.pools.get(name);
        if (!pool) return;
        let voice = pool.find(v => !v.active);
        if (!voice) {
            // Independent voices preserve simultaneous selections/landings/bursts.
            // Bound each pool so a long session cannot accumulate media elements.
            if (pool.length < 8) { voice = { layers: [pool[0].layers[0].cloneNode() as HTMLAudioElement], active: false, count: 1 }; pool.push(voice); }
            else { voice = pool.shift()!; this.stop(voice); pool.push(voice); }
        }
        this.start(voice, clips[name].volume * volume, pitch);
    }
    private start(voice: Voice, volume: number, pitch: number) {
        // Unity layers AudioSources for gain above 1; HTML media volume is also
        // capped at 1. Up to three layers cover the source's maximum 2.25 gain.
        const count = Math.min(3, Math.ceil(volume));
        voice.count = count;
        while (voice.layers.length < count) voice.layers.push(voice.layers[0].cloneNode() as HTMLAudioElement);
        voice.active = true;
        voice.layers[0].onended = () => { voice.active = false; };
        for (let i = 0; i < voice.layers.length; i++) {
            const layer = voice.layers[i];
            layer.pause();
            try { layer.currentTime = 0; } catch { /* Metadata may still be loading. */ }
            if (i >= count) continue;
            layer.volume = Math.min(1, volume - i); layer.playbackRate = pitch;
            // Unity pitch changes both speed and pitch, unlike media's default.
            layer.preservesPitch = false;
            this.playLayer(layer);
        }
    }
    private playLayer(layer: HTMLAudioElement) {
        void layer.play().then(() => {
            this.unlocked = true;
            if (this.paused || this.disposed) layer.pause();
        }).catch(() => { /* Retry active voices on the next user gesture/resume. */ });
    }
    private stop(voice: Voice) {
        voice.active = false;
        for (const layer of voice.layers) {
            layer.pause();
            try { layer.currentTime = 0; } catch { /* Metadata may still be loading. */ }
        }
    }
    advance(dt: number) {
        if (!Number.isFinite(dt) || dt <= 0) return;
        this.comboRemaining = Math.max(0, this.comboRemaining - dt);
        if (!this.comboRemaining) this.combo = 0;
    }
    recordGroups(groups: number) {
        if (groups <= 0) return;
        this.combo = this.comboRemaining > 0 ? this.combo + groups : groups - 1;
        // Unity's built-in combo_config: both gameplay windows are 10 seconds.
        this.comboRemaining = 10;
    }
    burst(merge: boolean) {
        this.play('pop', merge ? Math.min(1 + this.combo * .1, 1.5) : 1,
            merge ? Math.min(1 + this.combo * .06, 1.42) : 1);
    }
    finish(won: boolean) {
        if (this.ended) return;
        this.stopAll(); this.ended = true;
        this.play(won ? 'victory' : 'fail');
    }
    reset() { this.stopAll(); this.ended = false; this.combo = 0; this.comboRemaining = 0; this.resume(); }
    stopAll() { for (const pool of this.pools.values()) for (const voice of pool) this.stop(voice); }
    dispose() {
        this.disposed = true; this.stopAll();
        for (const done of this.pendingLoads) done();
        for (const pool of this.pools.values()) for (const voice of pool) for (const layer of voice.layers) {
            layer.onended = null; layer.removeAttribute('src'); layer.load();
        }
        this.pools.clear();
        for (const url of this.objectUrls) URL.revokeObjectURL(url);
        this.objectUrls.clear();
    }
}
