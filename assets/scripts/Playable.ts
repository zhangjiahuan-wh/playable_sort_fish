import { _decorator, Component, Node, UITransform, Color, Label, Sprite, SpriteFrame, UIOpacity, resources, JsonAsset, input, Input, EventTouch, EventMouse, Vec3, view, ResolutionPolicy, game, Game, EffectAsset, Font } from 'cc';
import { parseLevel } from './core/Level';
import { Board, Bubble, Pose, Merge, REVEAL_DURATION, FUSION_DURATION, FISH_HUD } from './core/Board';
import { distance } from './core/Conveyor';
import { Session } from './core/Session';
import { UnityMesh, BakedAnimation } from './UnityMesh';
import { UnityFilm } from './UnityFilm';
import { BubbleFilm } from './core/BubbleFilm';
import { UnityMotion } from './UnityMotion';
import { UnityCurrent } from './UnityCurrent';
import { UnityParticles } from './UnityParticles';
import { mergeFlight, smooth } from './core/UnityCurves';
const { ccclass } = _decorator;
type Host = Window & { gameReady?: () => void; pauseGame?: () => void; resumeGame?: () => void; CustomGameData?: { level?: unknown; timeLimit?: number }; ALPlayableAnalytics?: { trackEvent: (name: string) => void }; __playableAdapter?: { trackAnalytics: (name: string) => void }; __playableLifecycle?: { closed: boolean; paused: boolean } };
const ink = new Color(126, 30, 25);

@ccclass('Playable')
export class Playable extends Component {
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
    private arrivals = new Set<number>();
    private bursts = new Set<object>();
    private scorePopups = new Set<object>();
    private score!: Label;
    private scoreValue = 0;
    private scoreDisplay = 0;
    private scoreFrom = 0;
    private scoreTime = 1;
    private scorePulse = 0;
    private combo = -1;
    private comboUntil = -1;
    private hudPulse = 0;
    private scoreFlights: { node: Node; star: Node; from: {x:number;y:number}; elapsed:number; value:number; launched:boolean; radius:number;trail?:UnityParticles }[] = [];
    private font?: Font;
    private activeTime = 0;
    private renderDelta = 0;
    private painted = new Map<number,{x:number;y:number;pivotX:number;pivotY:number;moving:boolean;depth:number}>();
    private curves: any;
    private frontLayer!: Node;
    private rearLayer!: Node;
    private timer!: Label;
    private progress!: Label;
    private caption!: Label;
    private session?: Session;
    private frames = new Map<number, SpriteFrame>();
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
    private host = window as Host;
    private originalPause?: () => void;
    private originalResume?: () => void;
    private readonly hostPause = () => { this.hostPaused = true; this.syncPause(); };
    private readonly hostResume = () => { this.hostPaused = false; this.syncPause(); };
    private readonly hostClose = () => { this.hostClosed = true; this.pointer = null; this.selected = -1; this.session?.close(); };
    private readonly visibility = () => { this.hidden = document.hidden; this.syncPause(); };

    onLoad() {
        this.hidden = document.hidden;
        this.hostClosed = this.host.__playableLifecycle?.closed ?? false;
        this.hostPaused = this.host.__playableLifecycle?.paused ?? false;
        view.setDesignResolutionSize(1080, 2340, ResolutionPolicy.SHOW_ALL);
        this.root = this.node.getChildByName('PlayableRoot')!;
        if (!this.root) throw new Error('Open assets/scenes/Main.scene: authored gameplay nodes are required.');
        this.background = this.root.getChildByName('Unity.GamePlayBg')!.getComponent(Sprite)!;
        this.trackLayer = this.root.getChildByName('OceanCurrents')!;
        this.rearLayer = this.root.getChildByName('RearFish')!;
        this.filmLayer = this.root.getChildByName('DistanceFilm')!;
        this.frontLayer = this.root.getChildByName('FrontFish')!;
        this.movingLayer = this.root.getChildByName('MovingFish')!;
        this.effectsLayer = this.root.getChildByName('Unity.MergeEffects')!;
        this.burstLayer = this.root.getChildByName('Unity.BurstEffects')!;
        this.timer = this.find('txt_countdown')!.getComponent(Label)!;
        this.progress = this.find('txt_fish_count')!.getComponent(Label)!;
        this.score = this.find('txt_score')!.getComponent(Label)!;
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
            const asset = await new Promise<JsonAsset>((resolve, reject) => resources.load('levels/demo', JsonAsset, (e, v) => e ? reject(e) : resolve(v)));
            if (!this.alive) return;
            this.levelSource=new JsonAsset();this.levelSource.json=this.host.CustomGameData?.level as object ?? asset.json;
            const level = parseLevel(this.host.CustomGameData?.level ?? asset.json, this.host.CustomGameData?.timeLimit ?? 180);
            const species = new Set<number>();
            for (const p of level.positions) for (const q of p.queue) for (const s of q) species.add(s);
            for (const c of level.shared) for (const q of c) for (const s of q) species.add(s);
            const loadFrame = (key: string, url: string) => new Promise<void>((resolve, reject) => resources.load(`${url}/spriteFrame`, SpriteFrame, (e, frame) => {
                if (e) reject(e); else { if (key === 'white' || key.startsWith('fish-') || ['merge-boom', 'bubble-break', 'current'].includes(key)) frame.packable = false; this.art.set(key, frame); resolve(); }
            }));
            const loadMotion = (key: string) => new Promise<void>((resolve, reject) => resources.load(`unity/motion/${key}`, JsonAsset, (e, value) => {
                if (e) reject(e); else { this.animations.set(key, value.json as BakedAnimation); this.motionAssets.set(key, value); resolve(); }
            }));
            await Promise.all([
                loadFrame('star','unity/ui-source/img_ic_point'),
                ...Array.from('+0123456789',char=>loadFrame(`digit-${char}`,`unity/ui-source/${char}`)),
                ...['background', 'info', 'white', 'current'].map(key => loadFrame(key, `unity/ui/${key}`)),
                new Promise<void>((resolve, reject) => resources.load('unity/effects/bubble-film', EffectAsset, (e, v) => { if (e) reject(e); else { this.filmEffect = v; resolve(); } })),
                new Promise<void>((resolve, reject) => resources.load('unity/ui/LibreFranklin-Bold', Font, (e, v) => { if (e) reject(e); else { this.font = v; resolve(); } })),
                new Promise<void>((resolve, reject) => resources.load('unity/motion/bubble-curves', JsonAsset, (e, v) => { if (e) reject(e); else { this.curves = v.json; resolve(); } })),
                ...Array.from(species, async id => {
                    await new Promise<void>((resolve, reject) => resources.load(`fish/fish-${id}/spriteFrame`, SpriteFrame, (e, frame) => {
                        if (e) reject(new Error(`鱼种 ${id} 缺少资源`)); else { this.frames.set(id, frame); resolve(); }
                    }));
                    if (resources.getInfoWithPath(`unity/motion/fish-${id}`, JsonAsset)) await Promise.all([loadMotion(`fish-${id}`), loadFrame(`fish-${id}`, `unity/motion/fish-${id}`)]);
                }),
                new Promise<void>((resolve, reject) => resources.load('unity/presentation', JsonAsset, (e, v) => { if (e) reject(e); else { this.presentation = v; resolve(); } })),
                ...['merge-boom', 'bubble-break'].flatMap(key => [loadMotion(key), loadFrame(key, `unity/motion/${key}`)])
            ]);
            if (!this.alive) return;
            await this.preloadParticles();
            if(!this.alive)return;
            this.applyArt();
            this.find('txt_title')!.getComponent(Label)!.string = `Level ${level.id}`;
            const difficulty=this.levelSource.json?.difficulty;
            this.find('img_level_bg')!.getComponent(Sprite)!.color = difficulty===3 ? new Color(0x5C,0x07,0xBE) : difficulty===2 ? new Color(0xBE,0x06,0x37) : new Color(0x07,0x3C,0xBE);
            const water=this.particle('water',0,-850,100,false); water.node.setParent(this.trackLayer);
            this.session = new Session(level); this.configureFishSizes(); if (this.hostClosed) this.session.close(); this.syncPause(); this.drawTracks(); this.render();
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
    private image(key: string, x: number, y: number, w: number, h: number, parent: Node, action?: () => void) {
        const node = this.makeNode(`Art.${key}`, parent, w, h); node.setPosition(x, y);
        const sprite = node.addComponent(Sprite); sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = this.art.get(key) ?? null;
        if (action) {
            node.on(Node.EventType.TOUCH_END, (e: EventTouch) => { e.propagationStopped = true; action(); });
            node.on(Node.EventType.MOUSE_UP, (e: EventMouse) => { e.propagationStopped = true; if (Date.now() - this.lastTouch > 500) action(); });
        }
        return node;
    }
    private applyArt() {
        const walk = (node: Node) => {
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
        const scale = Math.max(1080 / 1755, 2340 / 2340);
        this.background.node.getComponent(UITransform)!.setContentSize(1755 * scale, 2340 * scale);
    }
    private drawTracks() {
        for(const child of [...this.trackLayer.children])if(child.getComponent(UnityCurrent))child.destroy();this.currentNodes=[];
        for(let index=0;index<this.session!.board.belts.length;index++){
            const n=this.makeNode(`OceanCurrent.${index}`,this.trackLayer);n.active=false;const current=n.addComponent(UnityCurrent);current.source=this.presentation;current.level=this.levelSource;current.conveyorIndex=index;current.autoplay=false;n.active=true;this.currentNodes.push(current);
        }
    }
    private configureFishSizes() {
        for(const [species,frame] of this.frames) this.session!.board.setFishRatio(species,frame.originalSize.height/frame.originalSize.width);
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
        for (const group of this.session!.board.merges) {
            if(group.elapsed >= this.curves.merge.bubbleHideTime && !this.bursts.has(group)){
                this.bursts.add(group); this.burst(group.center, this.session!.board.bubbles[group.bubble].radius, group);
            }
            if(group.elapsed >= FUSION_DURATION && !this.scorePopups.has(group)){
                this.scorePopups.add(group);this.scorePopup(group.center, this.session!.board.bubbles[group.bubble].radius);
            }
        }
    }
    private scorePopup(center: {x:number;y:number}, radius:number) {
        const n = this.makeNode('ScoreFeedback', this.effectsLayer); n.setPosition(center.x, center.y + radius + 50);
        this.combo = this.activeTime < this.comboUntil ? this.combo + 1 : 0; this.comboUntil = this.activeTime + 10;
        n.addComponent(UIOpacity);
        const value = this.combo < 5 ? 100 + this.combo * 50 : Math.min(1000, 300 + (this.combo - 4) * 100);
        for (const [i, char] of Array.from(`+${value}`).entries()) this.image(`digit-${char}`, (i - (`+${value}`.length - 1) / 2) * 40, 0, 48, 64, n);
        const star = this.image('star', center.x, center.y, 90, 90, this.effectsLayer); star.active = false;
        this.scoreFlights.push({node:n,star,from:{...center},elapsed:0,value,launched:false,radius});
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
        for(let i=this.scoreFlights.length-1;i>=0;i--){const f=this.scoreFlights[i]; f.elapsed+=dt;
            const t=f.elapsed; f.node.setPosition(f.from.x, f.from.y + f.radius + 50 + 60*(1-Math.pow(1-Math.min(1,t/.5),2)));
            const transfer=Math.max(0,Math.min(1,(t-.55)/.3));const scale=t<.15?1-Math.pow(1-t/.15,2):transfer<.5?1+.2*smooth(transfer*2):1.2*(1-smooth(transfer*2-1));f.node.setScale(scale,scale,1);f.node.getComponent(UIOpacity)!.opacity=255*(1-smooth(transfer*2-1));
            if(t>=.85){f.star.active=true;const path=mergeFlight({x:f.from.x,y:f.from.y+f.radius+110},{x:386,y:1115},0,t-.85,1);if(!f.trail)f.trail=this.particle('rewardTrail',path.x,path.y,1,false);f.trail.follow(path.x,path.y);f.star.setPosition(path.x,path.y);f.star.setRotationFromEuler(0,0,(t-.85)*540);
                if(path.arrived){this.scoreFrom=this.scoreDisplay;this.scoreTime=0;this.scoreValue+=f.value;this.scorePulse=.25;f.trail.stopEmission();this.particle('rewardArrival',386,1115,1);f.node.destroy();f.star.destroy();this.scoreFlights.splice(i,1);}
            }
        }
        this.scoreTime+=dt;this.scoreDisplay=this.scoreFrom+(this.scoreValue-this.scoreFrom)*Math.min(1,this.scoreTime/.2);this.score.string=String(Math.round(this.scoreDisplay));
        this.scorePulse=Math.max(0,this.scorePulse-dt);const scoreScale=this.scorePulse>.15?1+(.25-this.scorePulse)/.1*.2:1+this.scorePulse/.15*.2;this.find('img_star')!.setScale(scoreScale,scoreScale,1);
        this.hudPulse=Math.max(0,this.hudPulse-dt);
        const hud=this.find('img_fish_count')!;const pulse=this.hudPulse>.15?1+( .25-this.hudPulse)/.1*.2:1+this.hudPulse/.15*.2;hud.setScale(pulse,pulse,1);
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
        // Source timed-level warning loops over the final ten seconds.
        const warning=this.find('transWarnEffect');
        if(warning){warning.active=seconds>0 && seconds<=10 && this.session.state==='playing';if(warning.active)warning.getComponent(UnityMotion)?.sample(this.activeTime);}

        this.progress.string = `${board.total - Math.max(board.eliminated, this.arrivals.size)}`;
        const ended = ['won', 'timeout', 'deadlock', 'closed'].includes(this.session.state);
        if (ended && this.endState !== this.session.state) {
            this.endState = this.session.state;
            this.report(this.session.state === 'won' ? 'CHALLENGE_SOLVED' : 'CHALLENGE_FAILED');
            window.dispatchEvent(new CustomEvent('bubble-sort:ended', { detail: { reason: this.session.state } }));
        }
    }
    private renderFish(p: Pose) {
        let node = this.fishNodes.get(p.id);
        const animation = this.animations.get(`fish-${p.species}`);
        if (!node) {
            node = this.makeNode(`Fish-${p.id}`, this.frontLayer, 80, 80);
            if (animation) { const mesh = node.addComponent(UnityMesh); mesh.spriteFrame = this.art.get(`fish-${p.species}`)!; }
            else { const sprite = node.addComponent(Sprite); sprite.spriteFrame = this.frames.get(p.species)!; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false; }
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
            const path = mergeFlight(merge.center, FISH_HUD, merge.fishes.indexOf(p.id), merge.elapsed - FUSION_DURATION);
            x=path.x; y=path.y; rotation=path.rotation; presentationScale=1; alpha=path.arrived?0:1;
            if(path.arrived&&!this.arrivals.has(p.id)) {this.arrivals.add(p.id);this.particle('arrival',FISH_HUD.x,FISH_HUD.y,1);this.hudPulse=.25;}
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
        if(previous&&!previous.moving&&!p.moving&&!p.escaping&&previous.depth===p.depth&&this.session!.board.bubbles[p.bubble].reveal<=0){const t=1-Math.exp(-Math.max(0,this.renderDelta)*20);x=previous.x+pivot.x-previous.pivotX+(x-previous.x-pivot.x+previous.pivotX)*t;y=previous.y+pivot.y-previous.pivotY+(y-previous.y-pivot.y+previous.pivotY)*t;}
        this.painted.set(p.id,{x,y,pivotX:pivot.x,pivotY:pivot.y,moving:p.moving||p.escaping,depth:p.depth});
        node.setPosition(x, y); node.setRotationFromEuler(0, 0, rotation);
        const width = 136 * 1.229412 * this.session!.level.bubbleSize;
        const selected = p.id === this.selected ? 1.1 : 1;
        const mesh = node.getComponent(UnityMesh);
        const flying = !!merge && merge.elapsed >= FUSION_DURATION;
        if (mesh && flying) {
            mesh.enabled=false; let child=node.getChildByName('HudFish');
            if(!child){child=this.makeNode('HudFish',node);const sprite=child.addComponent(Sprite);sprite.spriteFrame=this.frames.get(p.species)!;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;}
            child.active=true;const frame=this.frames.get(p.species)!; child.getComponent(UITransform)!.setContentSize(width,width*frame.originalSize.height/frame.originalSize.width);node.setScale(1,1,1);
        } else if (mesh) {
            node.setScale(width * presentationScale * selected, width * presentationScale * selected, 1);
            const child=node.getChildByName('HudFish');if(child)child.active=false;mesh.enabled=true;
            mesh.color = tint; mesh.sample(animation!, this.activeTime + p.id * .137);
        } else {
            node.setScale(presentationScale * selected, presentationScale * selected, 1);
            const sprite = node.getComponent(Sprite)!, frame = this.frames.get(p.species)!;
            node.getComponent(UITransform)!.setContentSize(width, width * frame.originalSize.height / frame.originalSize.width); sprite.color = tint;
        }
        node.getComponent(UIOpacity)!.opacity = Math.round(Math.max(0, alpha) * 255);
    }
    update(dt: number) {
        if (!this.session) return;
        if (!this.session.paused && !['closed', 'won', 'deadlock'].includes(this.session.state)) this.activeTime += Math.min(dt, .25);
        this.renderDelta=this.session.paused||this.hostClosed?0:Math.min(dt,.25); this.session.advance(dt); this.render();
        const effectDt=this.session.paused||this.hostClosed?0:Math.max(0,dt);
        this.tickEffects(Math.min(effectDt,.25),effectDt);
    }
    private toPoint(e: EventTouch | EventMouse) { const p = e.getUILocation(); const v = this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x, p.y, 0)); return { x: v.x, y: v.y }; }
    private down(id: number, p: { x: number; y: number }) {
        if (!this.session?.acceptsInput || this.pointer || p.y > 950 || p.y < -1040) return;
        const b = this.session.board;
        const fish = b.poses().filter(f => !f.depth && !f.escaping && b.pickable(f.id) && Math.abs(f.x - p.x) < 65 * this.session!.level.bubbleSize && Math.abs(f.y - p.y) < 65 * this.session!.level.bubbleSize).sort((a, c) => distance(a, p) - distance(c, p))[0];
        const target = b.target(p);
        this.pointer = { id, from: p, point: p, fish: fish?.id ?? -1, bubble: target?.id ?? -1, generation: target?.generation ?? -1, revision: b.revision, dragged: false };
    }
    private move(id: number, p: { x: number; y: number }) {
        if (!this.pointer || this.pointer.id !== id || !this.session?.acceptsInput) return;
        const press = this.pointer;
        if (!press.dragged && distance(p, press.from) > 15) {
            press.dragged = true; this.selected = -1;
            if (press.fish >= 0) this.session.board.begin(press.fish, id, press.from);
        }
        this.session.board.dragTo(id, p); press.point = p;
    }
    private up(id: number, p: { x: number; y: number }) {
        if (!this.pointer || this.pointer.id !== id || !this.session) return;
        this.move(id, p); const press = this.pointer, b = this.session.board; this.pointer = null;
        if (!this.session.acceptsInput) { b.cancel(); return; }
        if (press.dragged) b.drop(id, p);
        else if (press.fish >= 0 && b.pickable(press.fish)) { this.selected = press.fish; this.session.select(); }
        else {
            const fish = this.selected; this.selected = -1;
            const target = b.bubbles[press.bubble];
            if (fish >= 0 && target && target.generation === press.generation && b.revision === press.revision) b.clickMove(fish, target.id, press.from);
        }
    }
    private touchStart(e: EventTouch) { this.lastTouch = Date.now(); const id = e.getID(); if (id !== null) this.down(id, this.toPoint(e)); }
    private touchMove(e: EventTouch) { this.lastTouch = Date.now(); const id = e.getID(); if (id !== null) this.move(id, this.toPoint(e)); }
    private touchEnd(e: EventTouch) { this.lastTouch = Date.now(); const id = e.getID(); if (id !== null) this.up(id, this.toPoint(e)); }
    private touchCancel(e: EventTouch) { this.lastTouch = Date.now(); if (this.pointer?.id === e.getID()) this.cancelInput(); }
    private mouseDown(e: EventMouse) { if (e.getButton() === 0 && Date.now() - this.lastTouch > 500) this.down(-2, this.toPoint(e)); }
    private mouseMove(e: EventMouse) { if (Date.now() - this.lastTouch > 500) this.move(-2, this.toPoint(e)); }
    private mouseUp(e: EventMouse) { if (e.getButton() === 0 && Date.now() - this.lastTouch > 500) this.up(-2, this.toPoint(e)); }
    private cancelInput() { this.pointer = null; this.selected = -1; this.session?.board.cancel(); }
    private onHide() { this.hidden = true; this.syncPause(); }
    private onShow() { this.hidden = false; this.syncPause(); }
    private syncPause() { this.cancelInput(); this.session?.pause(this.hidden || this.hostPaused); }
    private restart() {
        if (!this.session?.restart()) return;
        for(const p of this.particles)p.node.destroy();this.particles=[];this.trails.clear();this.arrivals.clear();this.bursts.clear();this.scorePopups.clear();
        for(const f of this.scoreFlights){f.node.destroy();f.star.destroy();}this.scoreFlights=[];this.scoreValue=this.scoreDisplay=this.scoreFrom=0;this.scoreTime=1;this.scorePulse=0;this.combo=-1;this.comboUntil=-1;this.score.string='0';
        this.painted.clear();this.cancelInput(); this.endState = ''; this.configureFishSizes();
        for (const n of this.fishNodes.values()) n.destroy(); this.fishNodes.clear();
        this.activeTime = 0; for (const v of this.filmNodes.values()) { v.destroy(); } this.filmNodes.clear();
        for (const v of this.movingFilms.values()) { v.destroy(); } this.movingFilms.clear();
        for(const v of this.detachedFilms.values())v.destroy();this.detachedFilms.clear();
        for (const v of this.effectNodes.values()) v.node.destroy(); this.effectNodes.clear();
        this.particle('water',0,-850,100,false).node.setParent(this.trackLayer);this.drawTracks(); this.report('CHALLENGE_RETRY'); this.render();
    }
    onDestroy() {
        this.alive = false; this.session?.close();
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
