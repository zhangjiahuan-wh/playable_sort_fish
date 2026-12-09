import { Node, Sprite, SpriteFrame, UITransform, Material, EffectAsset, Texture2D, Vec4, gfx, director } from 'cc';
import { BubbleFilm, FilmShaderData } from './core/BubbleFilm';
/** Owns the original dynamic float-data texture contract. No actor-count truncation. */
export class UnityFilm {
    material: Material;
    private readonly sprite: Sprite;
    private base = new Material();
    private actorCount=-1; private neighbourCount=-1;
    private readonly data = new FilmShaderData();
    private texture?: Texture2D;
    private capacity = 0;
    constructor(readonly node: Node, effect: EffectAsset, white: SpriteFrame) {
        const sprite=this.sprite=node.addComponent(Sprite);sprite.spriteFrame=white;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        this.base.initialize({effectAsset:effect,defines:{FILM_ACTORS:0,FILM_NEIGHBOURS:0}});sprite.customMaterial=this.base;this.material=sprite.getMaterialInstance(0)!;
    }
    paint(f:BubbleFilm,time:number,phase:number,scale=1,opacity=1,scaleY=scale,tint=[1,1,1]) {
        this.node.active=f.opacity*opacity>0&&scale>0;if(!this.node.active)return;
        // Sprite.onDisable destroys its material instance. Reacquire it AFTER
        // activation, and restore shader variants and texture bindings on reveal.
        const material=this.sprite.getMaterialInstance(0)!;
        const restored=material!==this.material;
        if(restored){this.material=material;this.actorCount=-1;this.neighbourCount=-1;}
        if(this.actorCount!==f.actors.length||this.neighbourCount!==f.neighbours.length){this.actorCount=f.actors.length;this.neighbourCount=f.neighbours.length;this.material.recompileShaders({FILM_ACTORS:this.actorCount,FILM_NEIGHBOURS:this.neighbourCount});}
        const device=director.root!.device;
        this.data.pack(f,device.capabilities.maxTextureSize);
        if(this.data.pixels.length && this.capacity!==this.data.pixels.length){
            if(!(device.getFormatFeatures(gfx.Format.RGBA32F)&gfx.FormatFeatureBit.SAMPLED_TEXTURE))throw new Error('Bubble film requires RGBA32F sampling');
            this.texture?.destroy();this.texture=new Texture2D();this.texture.reset({width:this.data.width,height:this.data.height,format:Texture2D.PixelFormat.RGBA32F,mipmapLevel:1});
            this.texture.setFilters(Texture2D.Filter.NEAREST,Texture2D.Filter.NEAREST);this.texture.setMipFilter(Texture2D.Filter.NONE);this.texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE,Texture2D.WrapMode.CLAMP_TO_EDGE);
            this.capacity=this.data.pixels.length;this.material.setProperty('filmDataTexture',this.texture);this.material.setProperty('filmDataSize',new Vec4(1/this.data.width,1/this.data.height,this.data.width,this.data.height));
        }
        if(restored&&this.texture){this.material.setProperty('filmDataTexture',this.texture);this.material.setProperty('filmDataSize',new Vec4(1/this.data.width,1/this.data.height,this.data.width,this.data.height));}
        if(this.data.changed)this.texture!.uploadData(this.data.pixels);
        const extent=f.extent;this.node.setPosition(f.center.x,-f.center.y);this.node.setScale(scale,scaleY,1);this.node.getComponent(UITransform)!.setContentSize(extent*2,extent*2);
        this.material.setProperty('filmCenter',new Vec4(f.center.x,f.center.y,f.radius,extent));
        this.material.setProperty('filmCounts',new Vec4(f.actors.length,f.neighbours.length,f.hasCompensation?1:0,f.radii?64:0));
        this.material.setProperty('compressionShape',new Vec4(f.smallRadius,f.maximumDent,f.compressionScale,0));
        this.material.setProperty('shape',new Vec4(0,f.opacity*opacity,1,0));
        this.material.setProperty('filmTint',new Vec4(.58*tint[0],.82*tint[1],tint[2],1));
        this.material.setProperty('filmMotion',new Vec4(time,phase,1,0));
    }
    destroy(){this.texture?.destroy();this.material.destroy();this.base.destroy();this.node.destroy();}
}
