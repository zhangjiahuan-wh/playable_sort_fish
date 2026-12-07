import { _decorator, Component, JsonAsset, SpriteFrame, Node, UITransform, Color, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { UnityMesh, BakedAnimation, MeshPart } from './UnityMesh';
const { ccclass, property, executeInEditMode } = _decorator;

/** Original Spine geometry, including slot order and normal/additive blend runs. */
@ccclass('UnityMotion')
@executeInEditMode
export class UnityMotion extends Component {
    @property(JsonAsset) motion: JsonAsset | null = null;
    @property(JsonAsset) idle: JsonAsset | null = null;
    @property(SpriteFrame) atlas: SpriteFrame | null = null;
    @property(Node) follower: Node | null = null;
    @property boneName = '';
    @property(Color) tint = Color.WHITE.clone();
    @property loop = true;
    @property previewTime = 0;
    @property autoplay = true;
    private elapsed = 0;
    private meshes: { mesh: UnityMesh; add: boolean }[] = [];
    onEnable() { this.elapsed = 0; this.paint(EDITOR ? this.previewTime : 0); }
    update(dt: number) { if (!EDITOR && this.autoplay) this.elapsed += dt; if (EDITOR || this.autoplay) this.paint(EDITOR ? this.previewTime : this.elapsed); }
    sample(time: number) { this.elapsed = time; this.paint(time); }
    onDestroy(){if(EDITOR)for(const v of this.meshes)if(isValid(v.mesh?.node,true))v.mesh.node.destroy();}
    private paint(time: number) {
        if (!this.motion?.json || !this.atlas) return;
        this.atlas.packable = false;
        let animation = this.motion.json as BakedAnimation;
        if(this.idle?.json && time>=animation.duration){time-=animation.duration;animation=this.idle.json as BakedAnimation;time%=animation.duration;}
        const elapsed = this.loop ? time % animation.duration : Math.min(time, animation.duration);
        const index=Math.min(animation.frames.length - 1, Math.floor(elapsed * animation.fps + 1e-6));
        const frame = animation.frames[index];
        const bone=(animation as BakedAnimation & {followers?:Record<string,number[][]>}).followers?.[this.boneName]?.[index];
        if(this.follower && bone){this.follower.setPosition(bone[0],bone[1]);this.follower.angle=bone[2];this.follower.setScale(bone[3],bone[4],1);}
        const runs: { add: boolean; parts: MeshPart[] }[] = [];
        for (const part of frame) {
            let run = runs[runs.length - 1];
            if (!run || run.add !== part.add) { run = { add: part.add, parts: [] }; runs.push(run); }
            run.parts.push(part);
        }
        for (let i = 0; i < runs.length; i++) {
            const run = runs[i]; let visual = this.meshes[i];
            if (visual && visual.add !== run.add) { visual.mesh.node.destroy(); visual = undefined!; }
            if (!visual) {
                const n = new Node(`SpineSlotRun.${i}`); if(EDITOR)n._objFlags |= 8 | 1024; n.layer = this.node.layer; this.node.addChild(n); n.addComponent(UITransform);
                const mesh = n.addComponent(UnityMesh); if (run.add) mesh.setAdditive();
                visual = { mesh, add: run.add }; this.meshes[i] = visual;
            }
            visual.mesh.node.active = true; visual.mesh.color=this.tint; visual.mesh.spriteFrame = this.atlas; visual.mesh.setGeometry(run.parts);
        }
        for (let i = runs.length; i < this.meshes.length; i++) this.meshes[i].mesh.node.active = false;
    }
}
