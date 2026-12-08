// Append only the imported edge hierarchy, preserving all existing scene nodes.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function appendBoardEdge(scene, root, source) {
    const ref = id => ({__id__:id});
    const transformTemplate = scene.find(v => v.__type__ === 'cc.UITransform');
    const spriteTemplate = scene.find(v => v.__type__ === 'cc.Sprite');
    const unit = 1/source.worldUnitsPerPixel;
    const component = (node, value) => {
        const id = scene.length;
        scene.push({...value, node:ref(node), _id:crypto.randomUUID()});
        scene[node]._components.push(ref(id));
    };
    const add = (data, parent) => {
        const id = scene.length, size = data.size || {x:10,y:2340/unit};
        const node = structuredClone(scene[root]);
        Object.assign(node, {_name:data.name, _parent:ref(parent), _children:[], _components:[],
            _id:crypto.randomUUID(), _lpos:{__type__:'cc.Vec3',x:data.position.x*unit,y:data.position.y*unit,z:0},
            _lscale:{__type__:'cc.Vec3',x:data.scale.x,y:data.scale.y,z:1}});
        scene.push(node); scene[parent]._children.push(ref(id));
        component(id, {...structuredClone(transformTemplate), _contentSize:{__type__:'cc.Size',width:size.x*unit,height:size.y*unit},_anchorPoint:{__type__:'cc.Vec2',x:.5,y:.5}});
        if (data.sprite) {
            const file = `assets/resources/${data.sprite}.png`;
            if (!fs.existsSync(file+'.meta')) {
                const meta = JSON.parse(fs.readFileSync('assets/resources/unity/ui/info.png.meta'));
                const bytes = fs.readFileSync(file), w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
                meta.uuid = crypto.randomUUID(); meta.imported = false;
                for (const [key,s] of Object.entries(meta.subMetas)) {
                    s.uuid = meta.uuid+'@'+key; s.imported = false; s.displayName = data.name;
                    s.userData.imageUuidOrDatabaseUri = meta.uuid+(key==='f9941'?'@6c48a':'');
                    if (key==='f9941') Object.assign(s.userData,{rawWidth:w,rawHeight:h,width:w,height:h,trimX:0,trimY:0,offsetX:0,offsetY:0,trimType:'none',packable:false,borderLeft:0,borderRight:0,borderTop:0,borderBottom:0,vertices:undefined});
                }
                meta.userData.redirect = meta.uuid+'@6c48a';
                fs.writeFileSync(file+'.meta',JSON.stringify(meta,null,2));
            }
            const meta = JSON.parse(fs.readFileSync(file+'.meta'));
            component(id, {...structuredClone(spriteTemplate),_customMaterial:null,_type:0,_sizeMode:0,
                _color:{__type__:'cc.Color',...Object.fromEntries(Object.entries(data.color).map(([k,v])=>[k,Math.round(v*255)]))},
                _spriteFrame:{__uuid__:meta.uuid+'@f9941',__expectedType__:'cc.SpriteFrame'}});
        }
        for (const child of data.children) add(child,id);
        return id;
    };
    return add(source,root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const file = 'assets/scenes/Main.scene', scene = JSON.parse(fs.readFileSync(file));
    if (scene.some(v=>v._name==='board_edge')) throw new Error('board_edge already exists; preserve the authored hierarchy.');
    const root = scene.findIndex(v=>v._name==='PlayableRoot');
    const edge = appendBoardEdge(scene,root,JSON.parse(fs.readFileSync('assets/resources/unity/presentation.json')).boardEdge);
    const children = scene[root]._children;
    children.pop(); children.splice(children.findIndex(c=>scene[c.__id__]._name==='UIGameLevelView'),0,{__id__:edge});
    fs.writeFileSync(file,JSON.stringify(scene,null,2));
    console.log('Added source board_edge without regenerating existing scene nodes.');
}
