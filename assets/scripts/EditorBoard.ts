import { _decorator, Component, Sprite, Vec4, UITransform } from 'cc';
import { EDITOR } from 'cc/env';
const { ccclass, executeInEditMode } = _decorator;
/** Authored preview remains visible in Scene; Playable owns the live board on Play. */
@ccclass('EditorBoard')
@executeInEditMode
export class EditorBoard extends Component {
    onEnable() {
        this.node.active = EDITOR;
        if(!EDITOR)return;
        for(const n of this.node.children)if(n.name.startsWith('Bubble.')){
            const material=n.getComponent(Sprite)?.getMaterialInstance(0);
            const radius=n.getComponent(UITransform)!.contentSize.width/3.8;
            material?.setProperty('filmCenter',new Vec4(n.position.x,-n.position.y,radius,radius*1.9));
        }
    }
}
