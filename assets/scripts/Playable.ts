import { _decorator, Component, Node, UITransform, Color, Label, Sprite, SpriteFrame, UIOpacity, resources, JsonAsset, input, Input, EventTouch, EventMouse, Vec3, view, ResolutionPolicy, game, Game, EffectAsset, Font, Prefab, sys, Enum } from 'cc';
import { parseLevel } from './core/Level';
import { BUILD, PREVIEW } from 'cc/env';
import { previewLevelId, selectLevel } from './core/LevelCatalog';
import { Board, Bubble, Pose, Merge, REVEAL_DURATION, FUSION_DURATION } from './core/Board';
import { distance } from './core/Conveyor';
import { Session } from './core/Session';
import { FALLING_OPERATION_BOUNDS } from './core/Falling';
import { FishGuide } from './core/Guide';
import { UnityMesh, BakedAnimation } from './UnityMesh';
import { UnityFilm } from './UnityFilm';
import { BubbleFilm } from './core/BubbleFilm';
import { UnityMotion } from './UnityMotion';
import { UnityCurrent } from './UnityCurrent';
import { UnityParticles } from './UnityParticles';
import { UnityAudio } from './UnityAudio';
import { mergeFlight } from './core/UnityCurves';
import { PlayableAdUI } from './PlayableAdUI';
import { Localization, TextOverrides } from './core/Localization';
const { ccclass, property } = _decorator;
type Host = Window & { gameReady?: () => void; pauseGame?: () => void; resumeGame?: () => void; supermagic?: () => void; CustomGameData?: { level?: unknown; levelId?: number | string; timeLimit?: number; ctaText?: string }; __I18N_OVERRIDES__?: TextOverrides; ALPlayableAnalytics?: { trackEvent: (name: string) => void }; __playableAdapter?: { trackAnalytics: (name: string) => void }; __playableLifecycle?: { closed: boolean; paused: boolean } };
const ink = new Color(126, 30, 25);
interface HudRect {
    name: string; position: {x:number;y:number}; size: {x:number;y:number};
    pivot: {x:number;y:number}; anchorMin: {x:number;y:number}; anchorMax: {x:number;y:number};
    maxWidth?: number; children: HudRect[];
}

@ccclass('Playable')
export class Playable extends Component {
    @property({ type: Enum({
        'Level 1': 1, 'Level 2': 2, 'Level 3': 3, 'Level 4': 4, 'Level 5': 5,
        'Level 6': 6, 'Level 7': 7, 'Level 8': 8, 'Level 9 · 下落玩法': 9, 'Level 10 · 下落玩法': 10,
        'Level 11 · 下落玩法': 11, 'Level 12': 12, 'Level 13': 13, 'Level 14': 14, 'Level 15 · 下落玩法': 15,
        'Level 16 · 下落玩法': 16, 'Level 17': 17, 'Level 18': 18, 'Level 19': 19, 'Level 20': 20,
        'Level 21 · 下落玩法': 21, 'Level 22 · 下落玩法': 22, 'Level 23': 23, 'Level 24': 24, 'Level 25': 25,
        'Level 26 · 下落玩法': 26, 'Level 27 · 下落玩法': 27, 'Level 28': 28, 'Level 29': 29, 'Level 30': 30,
        'Level 31 · 下落玩法': 31, 'Level 32 · 下落玩法': 32, 'Level 33': 33, 'Level 34': 34, 'Level 35': 35,
        'Level 36 · 下落玩法': 36, 'Level 37 · 下落玩法': 37, 'Level 38': 38, 'Level 39': 39, 'Level 40': 40,
        'Level 41 · 下落玩法': 41, 'Level 42 · 下落玩法': 42, 'Level 43': 43, 'Level 44': 44, 'Level 45': 45,
        'Level 46 · 下落玩法': 46, 'Level 47 · 下落玩法': 47, 'Level 48': 48, 'Level 49': 49, 'Level 50': 50,
    }), group: { id: '1', name: '关卡' }, displayName: '选择关卡',
        tooltip: '启动时选择内置关卡；宿主 CustomGameData.levelId 可覆盖，完整 level JSON 优先。修改后重新预览。' })
    levelId = 3;

    @property({ group: { id: '1', name: '关卡' }, displayName: '关卡倒计时（秒）', min: 1, max: 180, step: 1,
        tooltip: '单局倒计时上限，默认 180 秒；宿主 CustomGameData.timeLimit 优先。最终取选定参数、关卡 JSON 时限与 180 秒中的最小值，首次有效选鱼后开始计时。修改后重新预览。' })
    timeLimit = 180;

    @property({ group: { id: '2', name: '引导' }, displayName: '开局立即提示',
        tooltip: '开启后，开局和重开时有一步三消就显示手指；关闭后等到空闲时间届满。' })
    guideOnStart = true;

    @property({ group: { id: '2', name: '引导' }, displayName: '空闲提示间隔（秒）', min: 1, max: 180, step: 1,
        tooltip: '最后一次操作后等待多久再次提示；暂停及按住时不计时。' })
    guideIdleSeconds = 10;

    @property({ group: { id: '3', name: '表现' }, displayName: '鱼待机动画倍速', min: 0.25, max: 3, step: 0.05,
        tooltip: '只改变鱼自身的游动动画，不改变下落、触控或消除判定。' })
    fishIdleSpeed = 1;

    @property({ group: { id: '3', name: '表现' }, displayName: '显示底部下载按钮',
        tooltip: '只控制局内常驻按钮，不影响结算按钮和真实手势校验。' })
    showFooter = true;

    private root!: Node;
    private background!: Sprite;
    private trackLayer!: Node;
    private filmLayer!: Node;
    private effectsLayer!: Node;
    private burstLayer!: Node;
    private movingLayer!: Node;
    private filmEffect!: EffectAsset;
    private art = new Map<string, SpriteFrame>();
    private animations = new Map<string, BakedAnimation>();
    private filmNodes = new Map<number, UnityFilm>();
    private movingFilms = new Map<number, UnityFilm>();
    private detachedFilms = new Map<object, UnityFilm>();
    private currentNodes: UnityCurrent[] = [];
    private levelSource!:JsonAsset;
    private effectNodes = new Map<object, { node: Node; boom: UnityMotion; burst: UnityMotion; time: number; follow?: Merge; particles: UnityParticles }>();
    private motionAssets = new Map<string, JsonAsset>();
    private presentation!: JsonAsset;
    private particles: UnityParticles[] = [];
    private trails = new Map<number, UnityParticles>();
    private bursts = new Set<object>();
    private font?: Font;
    private activeTime = 0;
    private renderDelta = 0;
    private painted = new Map<number,{x:number;y:number;pivotX:number;pivotY:number;moving:boolean;depth:number}>();
    private curves: any;
    private frontLayer!: Node;
    private rearLayer!: Node;
    private timer!: Label;
    private caption!: Label;
    private session?: Session;
    private fishAtlases = new Map<number, SpriteFrame>();
    private fishNodes = new Map<number, Node>();
    private selected = -1;
    private pointer: { id: number; from: { x: number; y: number }; point: { x: number; y: number }; fish: number; bubble: number; generation: number; revision: number; dragged: boolean } | null = null;
    private lastTouch = 0;
    private hostPaused = false;
    private hostClosed = false;
    private hidden = false;
    private endState = '';
    private alive = true;
    private error = '';
    private readySent = false;
    private frameWidth = 0;
    private frameHeight = 0;
    private host = window as Host;
    private locale = new Localization(sys.languageCode, this.host.__I18N_OVERRIDES__);
    private adUI?: PlayableAdUI;
    private guide = new FishGuide(p => {
        const halfWidth = Math.min(540, view.getVisibleSize().width / 2);
        return Math.abs(p.x) <= halfWidth - 45 && p.y >= -980 && p.y <= 900;
    });
    private guideHand?: UnityMotion;
    private readonly audio = new UnityAudio();
    private audioGroups = 0;
    private originalPause?: () => void;
    private originalResume?: () => void;
    private readonly hostPause = () => { this.hostPaused = true; this.syncPause(); };
    private readonly hostResume = () => { this.hostPaused = false; this.syncPause(); };
    private readonly hostClose = () => { this.hostClosed = true; this.pointer = null; this.selected = -1; this.session?.close(); this.audio.setPaused(true); this.audio.stopAll(); this.hideGuide(); this.adUI?.tick(0); };
    private readonly visibility = () => { this.hidden = document.hidden; this.syncPause(); };
    private readonly onWindowResize = () => {
        if (this.session?.board.falling) this.refreshViewport();
    };

    onLoad() {
        this.guide.configure(this.guideOnStart, this.guideIdleSeconds);
        this.hidden = document.hidden;
        this.hostClosed = this.host.__playableLifecycle?.closed ?? false;
        this.hostPaused = this.host.__playableLifecycle?.paused ?? false;
        this.root = this.node.getChildByName('PlayableRoot')!;
        if (!this.root) throw new Error('Open assets/scenes/Main.scene: authored gameplay nodes are required.');
        this.background = this.root.getChildByName('Unity.GamePlayBg')!.getComponent(Sprite)!;
        this.refreshViewport();
        view.on('canvas-resize', this.refreshViewport, this);
        window.addEventListener('resize', this.onWindowResize);
        this.trackLayer = this.root.getChildByName('OceanCurrents')!;
        this.rearLayer = this.root.getChildByName('RearFish')!;
        this.filmLayer = this.root.getChildByName('DistanceFilm')!;
        this.frontLayer = this.root.getChildByName('FrontFish')!;
        this.movingLayer = this.root.getChildByName('MovingFish')!;
        this.effectsLayer = this.root.getChildByName('Unity.MergeEffects')!;
        this.burstLayer = this.root.getChildByName('Unity.BurstEffects')!;
        this.timer = this.find('txt_countdown')!.getComponent(Label)!;
        this.caption = this.text('', 0, -1045, 30, Color.WHITE, this.root, 950, 90);
        input.on(Input.EventType.TOUCH_START, this.touchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.touchMove, this);
        input.on(Input.EventType.TOUCH_END, this.touchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.touchCancel, this);
        input.on(Input.EventType.MOUSE_DOWN, this.mouseDown, this);
        input.on(Input.EventType.MOUSE_MOVE, this.mouseMove, this);
        input.on(Input.EventType.MOUSE_UP, this.mouseUp, this);
        game.on(Game.EVENT_HIDE, this.onHide, this); game.on(Game.EVENT_SHOW, this.onShow, this);
        window.addEventListener('playable:close', this.hostClose);
        window.addEventListener('playable:pause', this.hostPause);
        window.addEventListener('playable:resume', this.hostResume);
        window.addEventListener('playable:start', this.hostResume);
        document.addEventListener('visibilitychange', this.visibility);
        this.originalPause = this.host.pauseGame; this.originalResume = this.host.resumeGame;
        this.host.pauseGame = this.hostPause; this.host.resumeGame = this.hostResume;
        this.load();
    }
    private async load() {
        try {
            const [texts, endCard, levelFail] = await Promise.all([
                new Promise<JsonAsset>((resolve, reject) => resources.load('bus-ui/texts', JsonAsset, (e, v) => e ? reject(e) : resolve(v))),
                new Promise<Prefab>((resolve, reject) => resources.load('bus-ui/BusEndCard', Prefab, (e, v) => e ? reject(e) : resolve(v))),
                new Promise<Prefab>((resolve, reject) => resources.load('bus-ui/BusLevelFail', Prefab, (e, v) => e ? reject(e) : resolve(v)))
            ]);
            if (!this.alive) return;
            this.locale.setTexts(texts.json as TextOverrides, this.host.CustomGameData?.ctaText);
            this.adUI = new PlayableAdUI({ canvas: () => game.canvas, parent: this.root, endCard, levelFail, showFooter: this.showFooter,
                active: () => this.alive && this.readySent && !this.error && !this.hostClosed && !this.hidden && !this.hostPaused && !this.session?.paused,
                bridge: () => typeof this.host.supermagic === 'function' ? () => this.host.supermagic!() : undefined,
                report: name => this.report(name), locale: this.locale });
            const selected = PREVIEW && !BUILD ? previewLevelId(window.location.search, this.levelId) : this.levelId;
            const request = selectLevel(this.host.CustomGameData, selected);
            const raw = request.kind === 'inline' ? request.json
                : (await new Promise<JsonAsset>((resolve, reject) => resources.load(request.path, JsonAsset, (e, v) => e ? reject(e) : resolve(v)))).json;
            if (!this.alive) return;
            this.levelSource=new JsonAsset();this.levelSource.json=raw as object;
            const level = parseLevel(raw, this.host.CustomGameData?.timeLimit ?? this.timeLimit);
            await this.audio.load();
            if (!this.alive) return;
            const species = new Set<number>();
            for (const p of level.positions) for (const q of p.queue) for (const s of q) species.add(s);
            for (const c of level.shared) for (const q of c) for (const s of q) species.add(s);
            const loadFrame = (key: string, url: string) => new Promise<void>((resolve, reject) => resources.load(`${url}/spriteFrame`, SpriteFrame, (e, frame) => {
                if (e) reject(e); else { if (key === 'white' || key.startsWith('fish-') || ['merge-boom', 'bubble-break', 'current', 'guide-finger'].includes(key)) frame.packable = false; this.art.set(key, frame); resolve(); }
            }));
            const loadMotion = (key: string) => new Promise<void>((resolve, reject) => resources.load(`unity/motion/${key}`, JsonAsset, (e, value) => {
                if (e) reject(e); else { this.animations.set(key, value.json as BakedAnimation); this.motionAssets.set(key, value); resolve(); }
            }));
            await Promise.all([
                ...['background', 'info', 'white', 'current'].map(key => loadFrame(key, `unity/ui/${key}`)),
                new Promise<void>((resolve, reject) => resources.load('unity/effects/bubble-film', EffectAsset, (e, v) => { if (e) reject(e); else { this.filmEffect = v; resolve(); } })),
                new Promise<void>((resolve, reject) => resources.load('unity/ui/LibreFranklin-Bold', Font, (e, v) => { if (e) reject(e); else { this.font = v; resolve(); } })),
                new Promise<void>((resolve, reject) => resources.load('unity/motion/bubble-curves', JsonAsset, (e, v) => { if (e) reject(e); else { this.curves = v.json; resolve(); } })),
                ...Array.from(species, async id => {
                    if (!resources.getInfoWithPath(`unity/motion/fish-${id}`, JsonAsset)) throw new Error(`鱼种 ${id} 缺少动画资源`);
                    await Promise.all([loadMotion(`fish-${id}`), loadFrame(`fish-${id}`, `unity/motion/fish-${id}`)]);
                    this.fishAtlases.set(id, this.art.get(`fish-${id}`)!);
                }),
                new Promise<void>((resolve, reject) => resources.load('unity/presentation', JsonAsset, (e, v) => { if (e) reject(e); else { this.presentation = v; resolve(); } })),
                ...['merge-boom', 'bubble-break', 'guide-finger'].flatMap(key => [loadMotion(key), loadFrame(key, `unity/motion/${key}`)])
            ]);
            if (!this.alive) return;
            await this.preloadParticles();
            if(!this.alive)return;
            this.applyArt();
            const guideNode = this.makeNode('Unity.GameGuideView', this.root, 200, 200);
            guideNode.active = false;
            this.guideHand = guideNode.addComponent(UnityMotion);
            this.guideHand.autoplay = false; this.guideHand.loop = false;
            this.guideHand.motion = this.motionAssets.get('guide-finger')!;
            this.guideHand.atlas = this.art.get('guide-finger')!;
            const water=this.particle('water',0,-850,100,false); water.node.setParent(this.trackLayer);
            this.session = new Session(level); this.bindSessionAudio(); this.refreshViewport(); this.configureFishSizes(); if (this.hostClosed) this.session.close(); this.syncPause(); this.drawTracks(); this.render();
            this.caption.string = '';
            this.report('LOADED');
            if (!this.readySent && !this.hostClosed) { this.readySent = true; this.host.gameReady?.(); window.dispatchEvent(new CustomEvent('bubble-sort:ready')); }
        } catch (e) {
            if (!this.alive) return;
            this.error = e instanceof Error ? e.message : String(e);
            this.caption.string = this.error; this.timer.string = '--:--'; console.error('[BubbleSort]', this.error);
        }
    }
    private descendants(n: Node): Node[] { return [n, ...n.children.flatMap(c => this.descendants(c))]; }
    private find(name: string) { return this.descendants(this.root).find(n => n.name === name); }
    private async preloadParticles(){
        const paths=new Set<string>();
        for(const p of Object.values(this.presentation.json!.particles) as any[]) {for(const s of p.systems)for(const path of Object.values(s.material.textures) as string[])paths.add(path);for(const t of p.trails??[])if(t.material.texture)paths.add(t.material.texture);}
        // Creator's release transform assumes array spread operands are arrays; Set must be materialized explicitly.
        await Promise.all(Array.from(paths).map(path=>new Promise<void>((resolve,reject)=>resources.load(`${path}/spriteFrame`,SpriteFrame,(e,v)=>{if(e)reject(e);else{v.packable=false;resolve();}}))));
        await new Promise<void>((resolve,reject)=>resources.load('unity/effects/source-particle',EffectAsset,e=>e?reject(e):resolve()));
    }
    private report(name: string) { if (this.host.__playableAdapter) this.host.__playableAdapter.trackAnalytics(name); else this.host.ALPlayableAnalytics?.trackEvent?.(name); }
    private makeNode(name: string, parent: Node, w = 1080, h = 2340) { const n = new Node(name); n.layer = this.node.layer; parent.addChild(n); n.addComponent(UITransform).setContentSize(w, h); return n; }
    private text(value: string, x: number, y: number, size: number, color: Color, parent: Node, width = 950, height = 80) {
        const n = this.makeNode('Text', parent, width, height); n.setPosition(x, y);
        const l = n.addComponent(Label); l.string = value; l.fontSize = size; l.lineHeight = size * 1.2; l.color = color;
        l.horizontalAlign = Label.HorizontalAlign.CENTER; l.verticalAlign = Label.VerticalAlign.CENTER; l.overflow = Label.Overflow.SHRINK; return l;
    }
    private applyArt() {
        const walk = (node: Node) => {
            if (node.name === 'BusEndCard') return; // Preserve end-card and nested failure label styling.
            if (node.name.startsWith('Art.')) node.getComponent(Sprite)!.spriteFrame = this.art.get(node.name.slice(4)) ?? null;
            const label = node.getComponent(Label);
            // Authored labels retain their exact Unity font (HUD uses Black, dialogs use Bold).
            if (label && !label.font && /^[\x00-\x7F]*$/.test(label.string)) { label.font = this.font ?? null; label.isBold = false; }
            for (const child of node.children) walk(child);
        };
        this.background.spriteFrame = this.art.get('background')!; this.drawBackground(); walk(this.root);
    }
    private drawBackground() {
        // Unity BubbleFishLevelV2.LateUpdate: cover the viewport and retain RGB .812.
        const visible = view.getVisibleSize();
        const scale = Math.max(visible.width / 1755, visible.height / 2340);
        this.background.node.getComponent(UITransform)!.setContentSize(1755 * scale, 2340 * scale);
    }
    private refreshViewport() {
        const frame = view.getFrameSize();
        if (frame.width <= 0 || frame.height <= 0) return;
        if (frame.width !== this.frameWidth || frame.height !== this.frameHeight) {
            this.frameWidth = frame.width; this.frameHeight = frame.height;
            // Unity CanvasReferenceResolutionAdapter: contain the board while the
            // canvas expands along the other axis, so backgrounds fill the screen.
            const policy = frame.width / frame.height >= 1080 / 2340 ? ResolutionPolicy.FIXED_HEIGHT : ResolutionPolicy.FIXED_WIDTH;
            view.setDesignResolutionSize(1080, 2340, policy);
        }
        this.drawBackground();
        if (!this.presentation) return;
        const visible = view.getVisibleSize();
        const layout = (source: HudRect, parent: Node, pw: number, ph: number, pivot = {x:.5,y:.5}) => {
            const n = parent.getChildByName(source.name)!;
            const w = source.maxWidth ? Math.min(pw, source.maxWidth) : pw * (source.anchorMax.x-source.anchorMin.x) + source.size.x;
            const h = ph * (source.anchorMax.y-source.anchorMin.y) + source.size.y;
            n.getComponent(UITransform)!.setContentSize(w, h);
            n.setPosition((source.anchorMin.x+(source.anchorMax.x-source.anchorMin.x)*source.pivot.x-pivot.x)*pw+source.position.x,
                (source.anchorMin.y+(source.anchorMax.y-source.anchorMin.y)*source.pivot.y-pivot.y)*ph+source.position.y);
            for (const c of source.children) layout(c, n, w, h, source.pivot);
        };
        layout(this.presentation.json!.ui.hud, this.root, visible.width, visible.height);
        if (this.session) {
            const viewportTop = visible.height / 2;
            this.session.board.falling?.setViewportTop(viewportTop);
            // With the fish counter removed, rescued fish leave above the viewport.
            Object.assign(this.session.board.fishHud, {x:0,y:viewportTop+160});
        }
        // Keep the source inner boundaries; extend only the outer dark fills
        // and vertical coverage when the browser reveals extra canvas area.
        const edges = this.root.getChildByName('board_edge')!;
        const sourceEdges = this.presentation.json!.boardEdge, unit = 1/sourceEdges.worldUnitsPerPixel;
        for (let i = 0; i < edges.children.length; i++) {
            const edge = edges.children[i], source = sourceEdges.children[i];
            const edgeUI = edge.getComponent(UITransform)!;
            edgeUI.height = Math.max(source.size.y*unit, visible.height);
            for (let j = 0; j < edge.children.length; j++) {
                const mask = edge.children[j], sourceMask = source.children[j], left = source.position.x < 0;
                const width = sourceMask.size.x*unit;
                const inner = edge.position.x+sourceMask.position.x*unit+(left?width/2:-width/2);
                const outer = left ? Math.min(-visible.width/2, inner-width) : Math.max(visible.width/2, inner+width);
                mask.getComponent(UITransform)!.setContentSize(Math.abs(outer-inner), Math.max(sourceMask.size.y*unit, visible.height));
                mask.setPosition((inner+outer)/2-edge.position.x, 0);
            }
        }
    }
    private drawTracks() {
        for(const child of [...this.trackLayer.children])if(child.getComponent(UnityCurrent))child.destroy();this.currentNodes=[];
        for(let index=0;index<this.session!.board.belts.length;index++){
            const n=this.makeNode(`OceanCurrent.${index}`,this.trackLayer);n.active=false;const current=n.addComponent(UnityCurrent);current.source=this.presentation;current.level=this.levelSource;current.conveyorIndex=index;current.autoplay=false;n.active=true;this.currentNodes.push(current);
        }
    }
    private configureFishSizes() {
        // Keep the original square fish interaction canvas; an atlas contains
        // separate body parts, so its aspect ratio is unrelated to the fish.
        for(const species of this.fishAtlases.keys()) this.session!.board.setFishRatio(species,1);
    }
    private makeFilm(name:string) { return new UnityFilm(this.makeNode(name,this.filmLayer),this.filmEffect,this.art.get('white')!); }
    private filmSample(elapsed:number,appear:boolean) {
        const curve=appear?this.curves.appear:this.curves.merge;
        const index=Math.min(curve.frames.length-1,Math.floor(elapsed*curve.duration*60/(appear?REVEAL_DURATION:FUSION_DURATION)));
        const sample=curve.frames[Math.max(0,index)].bubble;
        // Attachment keys use exact source times (the hide key is slightly
        // greater than .4); do not delay hiding until the next sampled frame.
        if(!appear&&elapsed>=curve.bubbleHideTime){const hidden=[...sample];hidden[3]=false;return hidden;}
        return sample;
    }
    private drawFilm(b: Bubble, board: Board) {
        let visual=this.filmNodes.get(b.id);
        if(!visual){visual=this.makeFilm(`Film.${b.id}`);this.filmNodes.set(b.id,visual);}
        let sample:any[]=[1,1,1,true,1,1,1];
        const merge=board.merges.find(g=>g.bubble===b.id&&!g.refilled&&!g.detached);
        if(merge)sample=this.filmSample(merge.elapsed,false);
        else if(b.reveal>0)sample=this.filmSample(REVEAL_DURATION-b.reveal,true);
        visual.paint(board.field.large[b.id],this.activeTime,b.id*2.39996,Math.abs(sample[0]),sample[3]?sample[2]:0,Math.abs(sample[1]),(sample.length>=7?sample.slice(4,7):[1,1,1]));
    }
    private renderMovingFilms() {
        const board=this.session!.board,seen=new Set<number>();
        for(const film of board.field.small){seen.add(film.fishId);let v=this.movingFilms.get(film.fishId);if(!v){v=this.makeFilm(`HeldFilm.${film.fishId}`);this.movingFilms.set(film.fishId,v);}v.paint(film,this.activeTime,film.fishId*2.39996);}
        for(const [id,v] of this.movingFilms)if(!seen.has(id)){v.destroy();this.movingFilms.delete(id);}
        const detached=new Set<object>();
        for(const group of board.merges)if(group.detached&&!group.refilled){detached.add(group);let v=this.detachedFilms.get(group);if(!v){v=this.makeFilm('DetachedMergeFilm');this.detachedFilms.set(group,v);}const f=new BubbleFilm();f.center={x:group.center.x,y:-group.center.y};f.radius=board.bubbles[group.bubble].radius;const sample=this.filmSample(group.elapsed,false);v.paint(f,this.activeTime,0,Math.abs(sample[0]),sample[3]?sample[2]:0,Math.abs(sample[1]),(sample.length>=7?sample.slice(4,7):[1,1,1]));}
        for(const [group,v] of this.detachedFilms)if(!detached.has(group)){v.destroy();this.detachedFilms.delete(group);}
    }
    private particle(name: string, x: number, y: number, scale = 100, oneShot = true) {
        const node = this.makeNode(`Fx.${name}`, name === 'burst' ? this.burstLayer : this.effectsLayer);
        node.active = false;
        const p = node.addComponent(UnityParticles); p.source = this.presentation; p.effectName = name; p.unitScale = scale; p.oneShot = oneShot; p.autoplay = false; p.follow(x, y);
        node.active = true; this.particles.push(p); return p;
    }
    private burst(center: {x:number;y:number}, radius: number, follow?: Merge) {
        // Keep the entire burst behind fish, with particles → MergeBoom → BubbleBreak inside it.
        // Its prefab uses world units, while SkeletonData assets use scale .01.
        this.audio.burst(!!follow);
        const particles=this.particle('burst', center.x, center.y, radius / .8 * .5);
        const node = this.makeNode('Unity.MergeBurst', this.burstLayer);
        const motion = (key: string, scale: number) => {
            const n = this.makeNode(key, node); n.active = false; n.setScale(scale, scale, 1);
            const m = n.addComponent(UnityMotion); m.motion = this.motionAssets.get(key)!; m.atlas = this.art.get(key)!; m.loop = false; m.autoplay = false; n.active = true; return m;
        };
        node.setPosition(center.x, center.y);
        const boom = motion('merge-boom', radius / .8 * .5 * .01), burst = motion('bubble-break', radius * .7 * .01);
        this.effectNodes.set(node, {node, boom, burst, time:0, follow, particles});
    }
    private renderEffects() {
        const falling = this.session!.board.falling;
        if (falling) for (const event of falling.bursts.splice(0)) this.burst(event.center, event.radius);
        for (const group of this.session!.board.merges) {
            if(group.elapsed >= this.curves.merge.bubbleHideTime && !this.bursts.has(group)){
                this.bursts.add(group); this.burst(group.center, this.session!.board.bubbles[group.bubble].radius, group);
            }

        }
    }
    private tickEffects(dt:number,currentDt=dt) {
        this.currentNodes.forEach((c,i)=>c.sample(currentDt,this.session!.board.belts[i].multiplier));
        for (const [key,e] of this.effectNodes) {
            if(e.follow){e.node.setPosition(e.follow.center.x,e.follow.center.y);e.particles.follow(e.follow.center.x,e.follow.center.y);}
            e.time += dt; e.boom.sample(e.time); e.burst.sample(e.time);
            // Unity releases each one-shot as soon as its own track completes.
            if(e.time>=this.animations.get('merge-boom')!.duration)e.boom.node.active=false;
            if(e.time>=this.animations.get('bubble-break')!.duration)e.burst.node.active=false;
            if (e.time > Math.max(this.animations.get('merge-boom')!.duration, this.animations.get('bubble-break')!.duration)) { e.node.destroy(); this.effectNodes.delete(key); }
        }
        for (let i=this.particles.length-1;i>=0;i--) { const p=this.particles[i]; p.tick(dt); if (!p.alive) {p.node.destroy(); this.particles.splice(i,1);} }
        const moving = new Set<number>();
        for (const pose of this.session!.board.poses()) if (pose.moving) {
            const node=this.fishNodes.get(pose.id); if (!node?.active) continue;
            moving.add(pose.id); let trail=this.trails.get(pose.id);
            if (!trail) { trail=this.particle(pose.escaping?'flight':'drag',node.position.x,node.position.y,pose.escaping?50:100,false); this.trails.set(pose.id,trail); }
            trail.follow(node.position.x,node.position.y);
        }
        for(const [id,p] of this.trails)if(!moving.has(id)){p.stopEmission();this.trails.delete(id);}

    }
    private render() {
        if (!this.session) return;
        const board = this.session.board;
        board.field.update(board);
        for (const b of board.bubbles) this.drawFilm(b, board);
        this.renderMovingFilms();
        const poses = board.poses(), seen = new Set<number>();
        for (const pose of poses) { seen.add(pose.id); this.renderFish(pose); }
        this.renderEffects();
        for (const [id, n] of this.fishNodes) if (!seen.has(id)) n.active = false;
        if (this.selected >= 0 && !board.pickable(this.selected)) this.selected = -1;
        const seconds = Math.ceil(this.session.remaining);
        this.timer.string = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
        this.timer.color = seconds < 30 ? Color.RED : ink;
        this.find('transClock')?.getComponent(UnityMotion)?.sample(this.session.started ? this.activeTime : 0);

        const ended = ['won', 'timeout', 'deadlock', 'closed'].includes(this.session.state);
        if (ended && this.endState !== this.session.state) {
            this.endState = this.session.state;
            if (this.session.state === 'closed') this.audio.stopAll();
            else this.audio.finish(this.session.state === 'won');
            this.cancelInput(); this.hideGuide();
            if (this.session.state !== 'closed') {
                this.report(this.session.state === 'won' ? 'CHALLENGE_SOLVED' : 'CHALLENGE_FAILED');
                this.adUI?.finish(this.session.state as 'won' | 'timeout' | 'deadlock');
            }
            window.dispatchEvent(new CustomEvent('bubble-sort:ended', { detail: { reason: this.session.state } }));
        }
    }
    private renderFish(p: Pose) {
        let node = this.fishNodes.get(p.id);
        const animation = this.animations.get(`fish-${p.species}`)!;
        if (!node) {
            node = this.makeNode(`Fish-${p.id}`, this.frontLayer, 80, 80);
            const mesh = node.addComponent(UnityMesh); mesh.spriteFrame = this.fishAtlases.get(p.species)!;
            node.addComponent(UIOpacity); this.fishNodes.set(p.id, node);
        }
        node.active = true;
        const parent = p.depth ? this.rearLayer : p.moving || p.escaping || p.id === this.selected ? this.movingLayer : this.frontLayer;
        if (node.parent !== parent) node.setParent(parent);
        let x = p.x, y = p.y, rotation = 0, alpha = p.alpha, presentationScale = p.scale;
        let tint = p.depth ? new Color(67, 74, 111) : Color.WHITE;
        const merge = p.escaping ? this.session!.board.merges.find(g => g.fishes.includes(p.id)) : undefined;
        if (merge && merge.elapsed < FUSION_DURATION) {
            const curve = this.curves.merge, f = Math.min(curve.frames.length - 1, Math.floor(merge.elapsed / FUSION_DURATION * curve.duration * 60));
            const index = merge.fishes.indexOf(p.id), current = curve.frames[f].fish[index], start = curve.frames[0].fish[index], end = curve.frames[curve.frames.length - 1].fish[index];
            const sx = start[0] - end[0], sy = start[1] - end[1], px = current[0] - end[0], py = current[1] - end[1];
            const target = merge.offsets[index], denominator = sx * sx + sy * sy || 1;
            const real = (sx * target.x + sy * target.y) / denominator, imaginary = (sx * target.y - sy * target.x) / denominator;
            x = merge.center.x + px * real - py * imaginary; y = merge.center.y + px * imaginary + py * real;
            rotation = current[3]; presentationScale = current[2]; alpha = current[7];
            tint = new Color(current[4] * 255, current[5] * 255, current[6] * 255);
        } else if (merge) {
            const target = this.session!.board.fishHud;
            const path = mergeFlight(merge.center, target, merge.fishes.indexOf(p.id), merge.elapsed - FUSION_DURATION);
            x=path.x; y=path.y; rotation=path.rotation; presentationScale=1; alpha=path.arrived?0:1;
        } else if (!p.depth && !p.moving) {
            const bubble = this.session!.board.bubbles[p.bubble];
            if (bubble.reveal > 0) {
                const curve = this.curves.appear, f = Math.min(curve.frames.length - 1, Math.floor((1 - bubble.reveal / REVEAL_DURATION) * curve.duration * 60));
                const frame = curve.frames[f], fish = frame.fish[0];
                x = bubble.center.x + (x - bubble.center.x) * frame.parentScale; y = bubble.center.y + (y - bubble.center.y) * frame.parentScale;
                presentationScale = fish[2]; alpha = .698039 + .301961 * Math.max(0, Math.min(1, (fish[7] - .4275) / .5725));
                tint = new Color(fish[4] * 255, fish[5] * 255, fish[6] * 255);
            }
        }
        const previous=this.painted.get(p.id),pivot=this.session!.board.bubbles[p.bubble].center;
        // V1 already integrates temporary avoidance; display it without another smoothing delay.
        if(!this.session!.board.falling&&previous&&!previous.moving&&!p.moving&&!p.escaping&&previous.depth===p.depth&&this.session!.board.bubbles[p.bubble].reveal<=0){const t=1-Math.exp(-Math.max(0,this.renderDelta)*20);x=previous.x+pivot.x-previous.pivotX+(x-previous.x-pivot.x+previous.pivotX)*t;y=previous.y+pivot.y-previous.pivotY+(y-previous.y-pivot.y+previous.pivotY)*t;}
        this.painted.set(p.id,{x,y,pivotX:pivot.x,pivotY:pivot.y,moving:p.moving||p.escaping,depth:p.depth});
        node.setPosition(x, y); node.setRotationFromEuler(0, 0, rotation);
        const width = 136 * 1.229412 * this.session!.level.bubbleSize;
        const selected = p.id === this.selected ? 1.1 : 1;
        const mesh = node.getComponent(UnityMesh)!;
        node.setScale(width * presentationScale * selected, width * presentationScale * selected, 1);
        mesh.enabled=true; mesh.color = tint;
        mesh.sample(animation, this.activeTime * this.fishIdleSpeed + p.id * .137);
        node.getComponent(UIOpacity)!.opacity = Math.round(Math.max(0, alpha) * 255);
    }
    update(dt: number) {
        if (!this.session) return;
        if (!this.session.paused && !['closed', 'won', 'deadlock'].includes(this.session.state)) this.activeTime += Math.min(dt, .25);
        if (this.session.acceptsInput) this.audio.advance(dt);
        this.renderDelta=this.session.paused||this.hostClosed?0:Math.min(dt,.25); this.session.advance(dt);
        this.audio.recordGroups(this.session.board.groups - this.audioGroups); this.audioGroups = this.session.board.groups;
        this.render();
        const effectDt=this.session.paused||this.hostClosed?0:Math.max(0,dt);
        this.tickEffects(Math.min(effectDt,.25),effectDt);
        this.adUI?.tick(effectDt);
        this.tickGuide(dt);
    }
    private hideGuide() { this.guide.dismiss(); if (this.guideHand) this.guideHand.node.active = false; }
    private guideActivity() { this.guide.activity(); if (this.guideHand) this.guideHand.node.active = false; }
    private tickGuide(dt: number) {
        if (!this.session || !this.guideHand) return;
        const enabled = this.alive && this.readySent && !this.error && !this.hostClosed && !this.hidden && !this.hostPaused && this.session.acceptsInput;
        this.guide.tick(dt, this.session.board, enabled, !!this.pointer);
        const move = this.guide.move, hand = this.guideHand.node;
        hand.active = !!move;
        if (!move) return;
        const from = this.painted.get(move.fish), target = this.session.board.bubbles[move.target];
        if (!from) { this.hideGuide(); return; }
        const to = this.session.board.slot(target, move.slot);
        // GameGuideView.ShowDrag: ready once, 1s InOutSine drag, .5s hold.
        // Follow the rendered fish position without restarting the gesture.
        const ready = this.animations.get('guide-finger')!.duration;
        const time = this.guide.animationTime % (ready + 1 + .5);
        const progress = Math.max(0, Math.min(1, time - ready));
        const t = .5 - .5 * Math.cos(progress * Math.PI);
        hand.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
        this.guideHand.sample(Math.min(time, ready));
    }
    private toPoint(e: EventTouch | EventMouse) { const p = e.getUILocation(); const v = this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x, p.y, 0)); return { x: v.x, y: v.y }; }
    private down(id: number, p: { x: number; y: number }) {
        if (!this.session?.acceptsInput || this.pointer) return;
        this.guideActivity();
        const b = this.session.board;
        const operationTop = b.falling ? FALLING_OPERATION_BOUNDS.top : 950;
        if (p.y > operationTop || p.y < -1040) return;
        const fish = b.poses().filter(f => !f.depth && !f.escaping && b.pickable(f.id) && Math.abs(f.x - p.x) < 65 * this.session!.level.bubbleSize && Math.abs(f.y - p.y) < 65 * this.session!.level.bubbleSize).sort((a, c) => distance(a, p) - distance(c, p))[0];
        const target = b.target(p);
        this.pointer = { id, from: p, point: p, fish: fish?.id ?? -1, bubble: target?.id ?? -1, generation: target?.generation ?? -1, revision: b.revision, dragged: false };
    }
    private move(id: number, p: { x: number; y: number }) {
        if (!this.pointer || this.pointer.id !== id || !this.session?.acceptsInput) return;
        this.guideActivity();
        const press = this.pointer;
        if (!press.dragged && distance(p, press.from) > 15) {
            press.dragged = true; this.selected = -1;
            if (press.fish >= 0 && this.session.board.begin(press.fish, id, press.from)) this.adUI?.confirmGameplayInteraction();
        }
        this.session.board.dragTo(id, p); press.point = p;
    }
    private up(id: number, p: { x: number; y: number }) {
        if (!this.pointer || this.pointer.id !== id || !this.session) return;
        this.move(id, p); const press = this.pointer, b = this.session.board; this.pointer = null;
        if (!this.session.acceptsInput) { b.cancel(); return; }
        if (press.dragged) b.drop(id, p);
        else if (press.fish >= 0 && b.pickable(press.fish)) { this.selected = press.fish; this.session.select(); this.adUI?.confirmGameplayInteraction(); }
        else {
            const fish = this.selected; this.selected = -1;
            const target = b.bubbles[press.bubble];
            if (fish >= 0 && target && target.generation === press.generation && b.revision === press.revision) b.clickMove(fish, target.id, press.from);
        }
    }
    private touchStart(e: EventTouch) { this.lastTouch = Date.now(); this.audio.unlock(); const id = e.getID(); if (id !== null) this.down(id, this.toPoint(e)); }
    private touchMove(e: EventTouch) { this.lastTouch = Date.now(); const id = e.getID(); if (id !== null) this.move(id, this.toPoint(e)); }
    private touchEnd(e: EventTouch) { this.lastTouch = Date.now(); const id = e.getID(); if (id !== null) this.up(id, this.toPoint(e)); }
    private touchCancel(e: EventTouch) { this.lastTouch = Date.now(); if (this.pointer?.id === e.getID()) this.cancelInput(); }
    private mouseDown(e: EventMouse) { if (e.getButton() === 0 && Date.now() - this.lastTouch > 500) { this.audio.unlock(); this.down(-2, this.toPoint(e)); } }
    private mouseMove(e: EventMouse) { if (Date.now() - this.lastTouch > 500) this.move(-2, this.toPoint(e)); }
    private mouseUp(e: EventMouse) { if (e.getButton() === 0 && Date.now() - this.lastTouch > 500) this.up(-2, this.toPoint(e)); }
    private cancelInput() { if (this.pointer) this.guideActivity(); this.pointer = null; this.selected = -1; this.session?.board.cancel(); }
    private onHide() { this.hidden = true; this.syncPause(); }
    private onShow() { this.hidden = false; this.syncPause(); }
    private bindSessionAudio() {
        this.session!.onSelect = () => this.audio.play('select');
        this.session!.onCountdown = () => this.audio.play('countdown');
        this.session!.board.onLand = () => this.audio.play('land');
        this.audioGroups = 0;
    }
    private syncPause() {
        this.cancelInput(); this.session?.pause(this.hidden || this.hostPaused); this.hideGuide(); this.adUI?.tick(0);
        this.audio.setPaused(this.hidden || this.hostPaused || this.hostClosed || !this.session);
    }
    private restart() {
        if (!this.session?.restart()) return;
        this.bindSessionAudio(); this.audio.reset(); this.syncPause();
        this.adUI?.reset(); this.hideGuide();
        for(const p of this.particles)p.node.destroy();this.particles=[];this.trails.clear();this.bursts.clear();
        this.painted.clear();this.cancelInput(); this.guide.reset(); this.endState = ''; this.configureFishSizes();
        for (const n of this.fishNodes.values()) n.destroy(); this.fishNodes.clear();
        this.activeTime = 0; for (const v of this.filmNodes.values()) { v.destroy(); } this.filmNodes.clear();
        for (const v of this.movingFilms.values()) { v.destroy(); } this.movingFilms.clear();
        for(const v of this.detachedFilms.values())v.destroy();this.detachedFilms.clear();
        for (const v of this.effectNodes.values()) v.node.destroy(); this.effectNodes.clear();
        this.particle('water',0,-850,100,false).node.setParent(this.trackLayer);this.refreshViewport();this.drawTracks(); this.report('CHALLENGE_RETRY'); this.render();
    }
    onDestroy() {
        this.alive = false; this.session?.close(); this.audio.dispose(); this.hideGuide();
        view.off('canvas-resize', this.refreshViewport, this);
        window.removeEventListener('resize', this.onWindowResize);
        this.adUI?.dispose();
        for(const v of this.detachedFilms.values())v.destroy();
        for (const v of this.filmNodes.values()) v.destroy();
        for (const v of this.movingFilms.values()) v.destroy();
        input.off(Input.EventType.TOUCH_START, this.touchStart, this); input.off(Input.EventType.TOUCH_MOVE, this.touchMove, this); input.off(Input.EventType.TOUCH_END, this.touchEnd, this); input.off(Input.EventType.TOUCH_CANCEL, this.touchCancel, this);
        input.off(Input.EventType.MOUSE_DOWN, this.mouseDown, this); input.off(Input.EventType.MOUSE_MOVE, this.mouseMove, this); input.off(Input.EventType.MOUSE_UP, this.mouseUp, this);
        game.off(Game.EVENT_HIDE, this.onHide, this); game.off(Game.EVENT_SHOW, this.onShow, this);
        window.removeEventListener('playable:close', this.hostClose); window.removeEventListener('playable:pause', this.hostPause); window.removeEventListener('playable:resume', this.hostResume); window.removeEventListener('playable:start', this.hostResume);
        document.removeEventListener('visibilitychange', this.visibility);
        if (this.host.pauseGame === this.hostPause) this.host.pauseGame = this.originalPause;
        if (this.host.resumeGame === this.hostResume) this.host.resumeGame = this.originalResume;
    }
}
