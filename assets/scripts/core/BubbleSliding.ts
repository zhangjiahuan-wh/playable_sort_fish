// Unity BubbleGeometry.cs/BubbleSliding: segment first-hit followed by circular arcs.
import { Point } from './Level';
import { distance } from './Conveyor';
export interface RimObstacle {id:number;center:Point;radius:number}
export function slideToward(from:Point,target:Point,budget:number,obstacles:RimObstacle[],sides:Map<number,number>):Point {
    if(!obstacles.length&&budget>=distance(from,target))return {...target};
    let position={...from};
    for(const o of obstacles)if(distance(from,o.center)>o.radius+12)sides.delete(o.id);
    for(let iteration=0;budget>.001&&iteration<2500;iteration++){
        const remaining=distance(position,target);if(remaining<.05)return {...target};
        const step=Math.min(4,budget,remaining);let proposed={x:position.x+(target.x-position.x)/remaining*step,y:position.y+(target.y-position.y)/remaining*step};
        for(const o of obstacles){const d=distance(position,o.center);if(d>=o.radius-.1)continue;if(distance(proposed,o.center)<=d)proposed={x:position.x+(d>.001?(position.x-o.center.x)/d:1)*step,y:position.y+(d>.001?(position.y-o.center.y)/d:0)*step};break;}
        let hitIndex=-1,hitT=Infinity;const velocity={x:proposed.x-position.x,y:proposed.y-position.y},l2=velocity.x**2+velocity.y**2;
        for(let i=0;i<obstacles.length&&l2>1e-12;i++){const o=obstacles[i],ox=position.x-o.center.x,oy=position.y-o.center.y,r=o.radius+.12,c=ox*ox+oy*oy-r*r;if(c<-.1)continue;const dot=ox*velocity.x+oy*velocity.y,det=dot*dot-l2*c;if(det<0||dot>=0)continue;const t=Math.max(0,(-dot-Math.sqrt(det))/l2);if(t<=1&&t<hitT){hitIndex=i;hitT=t;}}
        if(hitIndex<0){position=proposed;budget-=step;continue;}
        const hit=obstacles[hitIndex],contact={x:position.x+velocity.x*hitT,y:position.y+velocity.y*hitT},r=hit.radius+.12,normal={x:(contact.x-hit.center.x)/r,y:(contact.y-hit.center.y)/r};
        const cross=normal.x*(target.y-hit.center.y)-normal.y*(target.x-hit.center.x),inside=distance(target,hit.center)<hit.radius;
        if(inside&&Math.abs(cross)<.5)return contact;
        let sign=inside?Math.sign(cross):(sides.get(hit.id)||Math.sign(cross));if(!sign)sign=1;
        const angle=Math.atan2(normal.y,normal.x);let arc=Math.max(.05,step*(1-hitT))/r;
        if(inside){const goal=Math.atan2(target.y-hit.center.y,target.x-hit.center.x)-angle;arc=Math.min(arc,Math.abs(Math.atan2(Math.sin(goal),Math.cos(goal))));}
        let accepted=false;
        for(let attempt=0;attempt<2;attempt++){const direction=attempt===0?sign:-sign,candidate={x:hit.center.x+Math.cos(angle+direction*arc)*r,y:hit.center.y+Math.sin(angle+direction*arc)*r};if(obstacles.some((o,i)=>i!==hitIndex&&distance(candidate,o.center)<o.radius+.02))continue;position=candidate;sides.set(hit.id,direction);accepted=true;break;}
        if(!accepted)return contact;budget-=step;
    }
    return position;
}
