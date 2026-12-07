import fs from 'node:fs';
import YAML from 'yaml';
export function unityYaml(file) {
    const text = fs.readFileSync(file, 'utf8'), headers = [...text.matchAll(/^--- !u!(\d+) &(-?\d+).*$/gm)];
    const docs = headers.map((h,i) => ({ id:h[2], type:Number(h[1]), ...YAML.parse(text.slice(h.index + h[0].length, headers[i+1]?.index ?? text.length), {intAsBigInt:false}) }));
    return docs.map(d=>({id:d.id,type:d.type,name:Object.keys(d).find(k=>!['id','type'].includes(k)),data:d[Object.keys(d).find(k=>!['id','type'].includes(k))]}));
}
