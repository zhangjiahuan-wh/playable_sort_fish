// Custom Cocos 3.8.7 UI mesh assembler. Buffer layout follows Cocos' MIT-licensed
// sprite simple assembler (Copyright 2017–2023 Xiamen Yaji Software Co., Ltd.).
// This keeps the original Spine 4.1 atlas UVs and deformed mesh vertices intact.
import { _decorator, Sprite, gfx } from 'cc';
const { ccclass } = _decorator;
export interface MeshPart { v: number[]; i: number[]; add: boolean }
export interface BakedAnimation { duration: number; fps: number; frames: MeshPart[][] }

const assembler = {
    createData(sprite: UnityMesh) {
        const rd = sprite.requestRenderData(); rd.dataLength = 4; rd.resize(4, 6);
        rd.chunk.setIndexBuffer(new Uint16Array([0, 1, 2, 2, 3, 0])); return rd;
    },
    updateUVs() {},
    updateColor() {},
    updateRenderData(sprite: UnityMesh) {
        const rd = sprite.renderData;
        if (rd && sprite.spriteFrame) rd.updateRenderData(sprite, sprite.spriteFrame);
    },
    fillBuffers(sprite: UnityMesh) {
        const rd = sprite.renderData; if (!rd || !sprite.geometry.length) return;
        const chunk = rd.chunk, buffer = chunk.vb, stride = rd.floatStride;
        const m = sprite.node.worldMatrix, tint = sprite.color, opacity = (sprite.node as any)._uiProps.opacity;
        let vertex = 0;
        for (const part of sprite.geometry) for (let i = 0; i < part.v.length; i += 8) {
            const v = part.v, x = v[i], y = v[i + 1], offset = vertex++ * stride;
            buffer[offset] = m.m00 * x + m.m04 * y + m.m12;
            buffer[offset + 1] = m.m01 * x + m.m05 * y + m.m13;
            buffer[offset + 2] = m.m02 * x + m.m06 * y + m.m14;
            buffer[offset + 3] = v[i + 2]; buffer[offset + 4] = v[i + 3];
            buffer[offset + 5] = v[i + 4] * tint.r / 255;
            buffer[offset + 6] = v[i + 5] * tint.g / 255;
            buffer[offset + 7] = v[i + 6] * tint.b / 255;
            buffer[offset + 8] = v[i + 7] * tint.a / 255 * opacity;
        }
        const mesh = chunk.meshBuffer, indices = mesh.iData; let offset = mesh.indexOffset, base = chunk.vertexOffset;
        for (const part of sprite.geometry) { for (const i of part.i) indices[offset++] = base + i; base += part.v.length / 8; }
        mesh.indexOffset = offset; rd.vertDirty = false;
    }
};

@ccclass('UnityMesh')
export class UnityMesh extends Sprite {
    geometry: MeshPart[] = [];
    setAdditive() {
        this._srcBlendFactor = gfx.BlendFactor.SRC_ALPHA;
        this._dstBlendFactor = gfx.BlendFactor.ONE;
        this._updateBlendFunc();
    }
    private geometryKey = -1;
    private sampledAnimation?: BakedAnimation;
    private vertexCount = 0;
    private indexCount = 0;
    protected _flushAssembler() {
        // The assembler already applies cascaded opacity to each Spine/particle
        // vertex. Cocos' COLOR mode would replace those fading slot alpha values.
        (this as any).setFillColorType(1); // Creator 3.8.7 internal: RenderEntityFillColorType.VERTEX
        if (this._assembler !== assembler) { this.destroyRenderData(); this._assembler = assembler; }
        if (!this._renderData) {
            this._renderData = assembler.createData(this);
            this._renderData.material = this.getRenderMaterial(0); this.markForUpdateRenderData();
        }
    }
    sample(animation: BakedAnimation, time: number, loop = true) {
        const elapsed = loop ? time % animation.duration : Math.min(time, animation.duration);
        const frame = Math.min(animation.frames.length - 1, Math.floor(elapsed * animation.fps + 1e-6));
        if (frame === this.geometryKey && this.sampledAnimation === animation) return;
        this.sampledAnimation = animation;
        this.geometryKey = frame; this.setGeometry(animation.frames[frame]);
    }
    setGeometry(parts: MeshPart[]) {
        this.geometry = parts;
        const vertices = parts.reduce((n, p) => n + p.v.length / 8, 0), indices = parts.reduce((n, p) => n + p.i.length, 0);
        if (!vertices) { this.enabled = false; return; }
        this.enabled = true; this._flushAssembler();
        const rd = this.renderData!;
        if (this.vertexCount !== vertices || this.indexCount !== indices) {
            rd.dataLength = vertices; rd.resize(vertices, indices);
            const iData: number[] = []; let base = 0;
            for (const part of parts) { for (const i of part.i) iData.push(base + i); base += part.v.length / 8; }
            rd.chunk.setIndexBuffer(new Uint16Array(iData)); this.vertexCount = vertices; this.indexCount = indices;
        }
        rd.vertDirty = true; this.markForUpdateRenderData();
    }
}
