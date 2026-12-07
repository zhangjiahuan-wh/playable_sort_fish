import { _decorator, Component, JsonAsset, EffectAsset, SpriteFrame, Material, resources, Vec4, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { UnityMesh } from './UnityMesh';
import { ConveyorPath } from './core/Conveyor';
import { parseLevel } from './core/Level';
import { animationCurve } from './core/UnityCurves';
const {ccclass,property,executeInEditMode}=_decorator;

/** Original current material and path; source values remain in presentation.json. */
@ccclass('UnityCurrent')
@executeInEditMode
export class UnityCurrent extends Component {
    @property(JsonAsset) source:JsonAsset|null=null;
    @property(JsonAsset) level:JsonAsset|null=null;
    @property conveyorIndex=0;
    @property previewTime=30;
    @property autoplay=true;
    private mesh!:UnityMesh;
    private material?:Material;
    private path?:ConveyorPath;
    private clock=0;
    private flow=0;
    private move=0;
    private phaseOffset=0;
    private lengthScale=1;
    private multiplier=1;
    private ready=false;
    private loading=false;
    private radius=154;
    private speed=1;
    onEnable(){this.initialize();}
    private async initialize(){
        if(this.loading||this.ready||!this.source?.json||!this.level?.json)return;this.loading=true;
        const definition=this.source.json.current,level=parseLevel(this.level.json),belt=level.conveyors[this.conveyorIndex];if(!belt)return;
        this.radius=(belt.type===1?154:68)*level.bubbleSize;this.speed=belt.speed/100;this.path=new ConveyorPath(belt.nodes,definition.segmentsPerSpan);
        const load=<T>(url:string,type:any)=>new Promise<T>((resolve,reject)=>resources.load(url,type,(e,v)=>e?reject(e):resolve(v as T)));
        const [effect,uniformAsset,white]=await Promise.all([load<EffectAsset>('unity/effects/source-current',EffectAsset),load<JsonAsset>('unity/current-uniforms',JsonAsset),load<SpriteFrame>('unity/ui/white/spriteFrame',SpriteFrame)]);
        if(!this.isValid)return;
        const material=this.material=new Material();material.initialize({effectAsset:effect});this.mesh=this.node.getComponent(UnityMesh)??this.node.addComponent(UnityMesh);if(EDITOR)this.mesh._objFlags |= 8;white.packable=false;this.mesh.spriteFrame=white;this.mesh.customMaterial=material;
        const uniforms=uniformAsset.json!;
        const color=(v:any)=>new Vec4(v.r,v.g,v.b,v.a);
        for(const key of uniforms.vectors){
            const transform=key.endsWith('_ST')?definition.textureTransforms[key.slice(0,-3)]:null;
            if(transform)material.setProperty(key,new Vec4(transform.m_Scale.x,transform.m_Scale.y,transform.m_Offset.x,transform.m_Offset.y));
            else if(definition.colors[key])material.setProperty(key,color(definition.colors[key]));
        }
        for(let i=0;i<uniforms.scalars.length;i+=4){const values=uniforms.scalars.slice(i,i+4).map((k:string)=>definition.floats[k]??0);while(values.length<4)values.push(0);material.setProperty('source'+i/4,new Vec4(...values as [number,number,number,number]));}
        await Promise.all(uniforms.samplers.map(async(key:string)=>{
            const resource=key==='_GrabTexture'?'unity/ui/background':definition.textures[key];if(!resource)return;
            const frame=await load<SpriteFrame>(resource+'/spriteFrame',SpriteFrame);frame.packable=false;material.setProperty(key,frame.texture);
            if(key==='_BubbleTex'||key==='_StarTex')material.setProperty(key+'_TexelSize',new Vec4(1/frame.originalSize.width,1/frame.originalSize.height,frame.originalSize.width,frame.originalSize.height));
        }));
        if(!this.isValid)return;
        // Unity uses different reference lengths for motion (8) and appearance (11.3),
        // and BoardWidth / DesignScreenWidth world units for the final fitted path.
        const length=this.path.length*definition.worldUnitsPerPixel;
        this.lengthScale=definition.flowReferenceLength>0&&length>.0001?definition.flowReferenceLength/length:1;
        const appearance=definition.bubbleAppearanceReferenceLength>0?length/definition.bubbleAppearanceReferenceLength:1;
        const grid=definition.colors._BubbleGrid;
        if(grid)material.setProperty('_BubbleGrid',new Vec4(grid.r*appearance,grid.g*appearance,grid.b,grid.a));
        const scalarValues=uniforms.scalars.map((k:string)=>definition.floats[k]??0);
        const setScalar=(name:string,value:number)=>{const i=uniforms.scalars.indexOf(name);if(i<0)return;scalarValues[i]=value;const offset=Math.floor(i/4)*4,values=scalarValues.slice(offset,offset+4);while(values.length<4)values.push(0);material.setProperty('source'+offset/4,new Vec4(...values as [number,number,number,number]));};
        setScalar('_BubbleSize',definition.floats._BubbleSize*appearance);
        setScalar('_BubbleSpeed',definition.floats._BubbleSpeed*appearance);
        setScalar('_FlowLengthScale',this.lengthScale);
        // Encoded time anchor supplies already integrated flow/move times, preserving speed changes.
        setScalar('_FlowSpeedMultiplier',0);
        // GamePlayView initializes independent playback phases after fitting the paths.
        const playback=EDITOR?this.previewTime:Math.random()*120;
        this.phaseOffset=playback;this.flow=playback;this.move=playback*this.lengthScale;
        this.geometry();this.ready=true;this.loading=false;this.sample(0);
    }
    private geometry(){
        const path=this.path!,definition=this.source!.json!.current,v:number[]=[],indices:number[]=[];
        for(let i=0;i<path.points.length;i++){const p=path.points[i],a=path.points[Math.max(0,i-1)],b=path.points[Math.min(path.points.length-1,i+1)],t=path.length?path.distances[i]/path.length:0;
            const mag=Math.hypot(b.x-a.x,b.y-a.y)||1,width=this.radius*definition.width*animationCurve(definition.parameters.widthCurve,t)*.5;
            for(const side of [-1,1])v.push(p.x-(b.y-a.y)/mag*width*side,p.y+(b.x-a.x)/mag*width*side,t,side<0?0:1,1,1,1,1);
            if(i){const j=i*2;indices.push(j-2,j-1,j,j-1,j+1,j);}}
        this.mesh.setGeometry([{v,i:indices,add:false}]);
    }
    sample(dt:number,multiplier=1){if(!this.ready)return;
        // Rebase the elapsed interval at the previous rate, then apply a new rate to
        // future intervals, as WaterCurrentPath.SetFlowRates does with Time.time.
        this.clock+=dt;this.flow+=dt*this.speed*this.multiplier;this.move+=dt*this.speed*this.multiplier*this.lengthScale;this.multiplier=multiplier;
        this.material!.setProperty('timing',new Vec4(this.clock,0,0,0));this.material!.setProperty('_FlowTimeAnchor',new Vec4(this.clock,this.flow,this.move,this.phaseOffset));}
    update(dt:number){if(!this.ready){this.initialize();return;}if(EDITOR){this.clock=this.previewTime;this.flow=this.previewTime;this.move=this.previewTime*this.lengthScale;this.phaseOffset=0;this.sample(0);}else if(this.autoplay)this.sample(dt);}
    onDestroy(){if(isValid(this.material,true))this.material!.destroy();if(EDITOR && isValid(this.mesh,true))this.mesh.destroy();}
}
