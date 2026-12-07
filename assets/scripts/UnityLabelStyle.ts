import { _decorator, Component, Label, EffectAsset, Material, Color, Vec4, UITransform, isValid } from 'cc';
const {ccclass,property,executeInEditMode}=_decorator;
/** Source single-line text gradients, retaining the native dark outline. */
@ccclass('UnityLabelStyle')
@executeInEditMode
export class UnityLabelStyle extends Component {
    @property(EffectAsset) effect:EffectAsset|null=null;
    @property(Color) top=new Color(255,253,241);
    @property(Color) bottom=new Color(255,244,183);
    private material?:Material;
    onEnable(){const label=this.getComponent(Label);if(!label||!this.effect)return;if(!this.material){this.material=new Material();this.material.initialize({effectAsset:this.effect,defines:{USE_TEXTURE:true}});}label.customMaterial=this.material;label.color=Color.WHITE;this.update();}
    update(){if(!this.material)return;const label=this.getComponent(Label)!;if(label.ttfSpriteFrame)label.ttfSpriteFrame.packable=false;const size=this.getComponent(UITransform)!.contentSize;this.material.setProperty('top',new Vec4(this.top.r/255,this.top.g/255,this.top.b/255,1));this.material.setProperty('bottom',new Vec4(this.bottom.r/255,this.bottom.g/255,this.bottom.b/255,1));this.material.setProperty('geometry',new Vec4(size.height/label.fontSize,0,0,0));}
    onDestroy(){if(isValid(this.material,true))this.material!.destroy();}
}
