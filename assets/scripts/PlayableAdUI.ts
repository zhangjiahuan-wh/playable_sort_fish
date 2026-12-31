import { Canvas, Color, Graphics, instantiate, Label, Node, Prefab, Sprite, Texture2D, UITransform, Vec3 } from 'cc';
import { DownloadController } from './core/DownloadController';
import { Localization } from './core/Localization';
import { hostCSS, hostMarkup } from './bus/HostMarkup';

type Result = 'won' | 'timeout' | 'deadlock';
interface Options {
    canvas(): HTMLCanvasElement | null;
    parent: Node;
    endCard: Prefab;
    levelFail: Prefab;
    showFooter: boolean;
    active(): boolean;
    bridge(): (() => void) | undefined;
    report(name: string): void;
    locale: Localization;
}

/** Bus footer and authored Cocos end card, shared by preview and requested exports. */
export class PlayableAdUI {
    readonly download: DownloadController;
    private readonly element = document.createElement('div');
    private readonly footer: HTMLElement;
    private readonly result = document.createElement('section');
    private readonly title = document.createElement('h1');
    private readonly endButton = document.createElement('button');
    private readonly endRoot: Node;
    private readonly logo: Node;
    private readonly playButton: Node;
    private readonly shade: Graphics;
    private readonly failRoot: Node;
    private readonly failLabel: Node;
    private readonly failStatus = document.createElement('div');
    private reason: Result | null = null;
    private elapsed = 0;
    private shown = false;
    private disposed = false;
    private readonly gestureStart = (e: Event) => {
        if (e instanceof KeyboardEvent && !['Enter', ' '].includes(e.key)) return;
        if (e.isTrusted && this.options.active()) this.download.gesture(true);
    };
    private readonly gestureEnd = (e: Event) => {
        if (e.isTrusted && this.options.active()) this.download.gesture(true, 'end');
    };

    constructor(private readonly options: Options) {
        this.download = new DownloadController({ now: () => performance.now(), canDownload: () => !this.disposed && options.active(),
            bridge: options.bridge, clicked: () => options.report('CTA_CLICKED') });
        const l = options.locale;
        this.element.id = 'fish-ad-ui';
        this.element.lang = l.language;
        this.element.dir = l.direction;
        this.element.hidden = true;
        const style = document.createElement('style');
        // Reuse Bus's actual footer rules without changing the Creator viewport or body.
        style.textContent = hostCSS.slice(hostCSS.indexOf('.city-label')).replace(/#GameDiv,#Cocos3dGameContainer[^}]+}/g, '') + `
#fish-ad-ui[hidden],#fish-ad-ui [hidden]{display:none!important}
#fish-ad-ui{font-family:Arial,sans-serif;position:fixed;inset:0;z-index:10000;pointer-events:none}
#fish-result{position:fixed;inset:0;pointer-events:auto;touch-action:none;overscroll-behavior:contain}
#fish-result-title,.fish-accessible-text{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#fish-end-download{position:fixed;border:0;padding:0;background:transparent;color:transparent;cursor:pointer;touch-action:manipulation;pointer-events:auto;border-radius:24px}
#fish-end-download:focus-visible{outline:3px solid #ffe183;outline-offset:4px}
#fish-ad-ui .city-label{z-index:21}
#fish-download{width:clamp(160px,44vw,240px);height:auto;aspect-ratio:800/213;border:0;border-radius:0;box-shadow:none;background-color:transparent;background-size:100% 100%;background-repeat:no-repeat;color:#703a09;font-size:clamp(14px,4vw,18px);padding:0 16px}
#fish-download:active{box-shadow:none}
@media(orientation:landscape){#fish-download{width:160px;font-size:14px}}
`;
        const template = document.createElement('template'); template.innerHTML = hostMarkup;
        this.footer = template.content.querySelector('footer')!;
        this.footer.hidden = !options.showFooter;
        const footerButton = this.footer.querySelector('button')!;
        footerButton.id = 'fish-download';
        footerButton.textContent = l.text('play_more'); footerButton.setAttribute('aria-label', l.text('play_more'));
        this.result.id = 'fish-result'; this.result.hidden = true;
        this.result.setAttribute('role', 'dialog'); this.result.setAttribute('aria-modal', 'true');
        this.result.setAttribute('aria-labelledby', 'fish-result-title');
        // Cocos renders the authored prefab. This transparent hit surface adds keyboard
        // access and trusted browser gestures at exactly the rendered button bounds.
        this.title.id = 'fish-result-title'; this.title.textContent = l.text('end_card_title');
        this.endButton.id = 'fish-end-download'; this.endButton.type = 'button';
        const buttonText = document.createElement('span'); buttonText.className = 'fish-accessible-text';
        buttonText.textContent = l.text('download_now'); this.endButton.append(buttonText);
        this.endButton.setAttribute('aria-label', l.text('download_now'));
        this.result.append(this.title, this.endButton);
        this.failStatus.id = 'fish-level-fail'; this.failStatus.className = 'fish-accessible-text';
        this.failStatus.setAttribute('role', 'status'); this.failStatus.hidden = true;
        this.failStatus.textContent = l.text('level_failed');
        footerButton.addEventListener('click', e => { if (e.isTrusted) this.download.request('footer'); });
        this.endButton.addEventListener('click', e => { if (e.isTrusted) this.download.request('end-card'); });
        this.element.append(style, this.failStatus, this.result, this.footer); document.body.appendChild(this.element);
        document.addEventListener('pointerdown', this.gestureStart, true);
        document.addEventListener('keydown', this.gestureStart, true);
        document.addEventListener('pointerup', this.gestureEnd, true);

        this.endRoot = instantiate(options.endCard); this.endRoot.setParent(options.parent);
        const mask = new Node('BusResultMask'); mask.layer = options.parent.layer;
        mask.addComponent(UITransform).setContentSize(10000, 10000);
        this.shade = mask.addComponent(Graphics); mask.setParent(this.endRoot); mask.setSiblingIndex(0);
        this.logo = this.endRoot.getChildByName('Logo')!;
        this.playButton = this.endRoot.getChildByName('PlayButton')!;
        this.failRoot = instantiate(options.levelFail); this.failRoot.setParent(this.endRoot);
        this.failLabel = this.failRoot.getChildByName('Label')!;
        this.failLabel.getComponent(Label)!.string = l.text('level_failed');
        this.logo.active = false; this.playButton.active = false; this.failRoot.active = false;
        // Share the already loaded button artwork with the DOM footer. A data URL
        // also works in single-file ads without requesting another image URL.
        const buttonImage = (this.playButton.getComponent(Sprite)!.spriteFrame!.texture as Texture2D).image!;
        const footerArt = document.createElement('canvas');
        footerArt.width = buttonImage.width; footerArt.height = buttonImage.height;
        footerArt.getContext('2d')!.drawImage(buttonImage.data as CanvasImageSource, 0, 0);
        footerButton.style.backgroundImage = `url("${footerArt.toDataURL('image/png')}")`;
        this.logo.getChildByName('TitleText')!.getComponent(Label)!.string = l.text('end_card_title');
        this.playButton.getChildByName('DownloadText')!.getComponent(Label)!.string = l.text('download_now');
        this.endRoot.active = false;
        this.tick(0);
    }
    confirmGameplayInteraction(): void { this.download.confirmGameplayInteraction(); }
    finish(reason: Result): void {
        if (this.reason || this.disposed) return;
        this.reason = reason; this.elapsed = 0;
        this.footer.hidden = true;
        this.tick(0);
    }
    reset(): void {
        this.reason = null; this.elapsed = 0; this.shown = false;
        this.result.hidden = true; this.endRoot.active = false;
        this.failRoot.active = false; this.failStatus.hidden = true;
        this.logo.active = false; this.playButton.active = false;
        this.footer.hidden = !this.options.showFooter;
    }
    private pop(t: number): number {
        if (t < 0) return 0;
        if (t < .133) return t / .133 * 1.1;
        if (t < .2) return 1.1 - (t - .133) / .067 * .15;
        if (t < .25) return .95 + (t - .2) / .05 * .05;
        return 1;
    }
    tick(dt: number): void {
        if (this.disposed) return;
        const r = this.options.canvas()?.getBoundingClientRect();
        const active = this.options.active();
        this.element.hidden = !active || !r || r.width <= 0 || r.height <= 0;
        this.endRoot.active = !this.element.hidden && !!this.reason;
        if (this.element.hidden || !r) return;
        if (!this.reason) return;
        this.elapsed += Math.max(0, dt);
        // Bus: show failure for 1s, hide over .05 + .133s, then wait .5s.
        const failed = this.reason !== 'won';
        const wait = failed ? 1 + .05 + .133 + .5 : 0;
        this.shade.clear(); this.shade.fillColor = new Color(0, 0, 0, Math.round(128 * Math.min(1, this.elapsed / .25)));
        this.shade.rect(-5000, -5000, 10000, 10000); this.shade.fill();
        this.failRoot.active = failed && this.elapsed < 1.183;
        this.failStatus.hidden = !this.failRoot.active;
        const failScale = this.elapsed < 1 ? this.pop(this.elapsed - .3)
            : this.elapsed < 1.05 ? 1 + (this.elapsed - 1) / .05 * .1
            : Math.max(0, 1.1 * (1 - (this.elapsed - 1.05) / .133));
        this.failLabel.setScale(failScale, failScale, 1);
        if (this.elapsed < wait) return;
        if (!this.shown) {
            this.shown = true; this.endRoot.active = true;
            this.logo.active = true; this.playButton.active = true;
            this.footer.hidden = true;
            this.result.dataset.reason = this.reason; this.result.hidden = false;
            this.options.report('END_CARD_SHOWN');
        }
        const t = this.elapsed - wait;
        const logoScale = this.pop(t - .367), buttonPop = this.pop(t - .5);
        const pulseTime = Math.max(0, t - .75) % 2;
        const buttonScale = t < .75 ? buttonPop : 1 + .1 * (pulseTime < 1 ? pulseTime : 2 - pulseTime);
        this.logo.setScale(logoScale, logoScale, 1); this.playButton.setScale(buttonScale, buttonScale, 1);
        // Project through Creator's camera so the hit surface also follows editor
        // viewport stretching, device pixel ratio and landscape preview changes.
        const canvas = this.options.canvas()!;
        const camera = this.options.parent.parent!.getComponent(Canvas)!.cameraComponent!;
        const transform = this.playButton.getComponent(UITransform)!;
        const left = -transform.width * transform.anchorX, bottom = -transform.height * transform.anchorY;
        const low = camera.worldToScreen(transform.convertToWorldSpaceAR(new Vec3(left, bottom, 0)));
        const high = camera.worldToScreen(transform.convertToWorldSpaceAR(new Vec3(left + transform.width, bottom + transform.height, 0)));
        Object.assign(this.endButton.style, {left: `${r.left + low.x / canvas.width * r.width}px`,
            top: `${r.top + (1 - high.y / canvas.height) * r.height}px`,
            width: `${(high.x - low.x) / canvas.width * r.width}px`,
            height: `${(high.y - low.y) / canvas.height * r.height}px`});
        this.endButton.hidden = buttonScale <= 0;
    }
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true; this.download.dispose();
        document.removeEventListener('pointerdown', this.gestureStart, true);
        document.removeEventListener('keydown', this.gestureStart, true);
        document.removeEventListener('pointerup', this.gestureEnd, true);
        this.element.remove(); this.endRoot.destroy();
    }
}
