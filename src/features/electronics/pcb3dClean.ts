import type { Body3D, Model3D } from './pcb3dModel';

// Fill the photographed footprints using nearby board colors. The original
// photo remains untouched and can still be explicitly projected on a top.
export function cleanBoardPixels(source:Uint8ClampedArray,w:number,h:number,model:Pick<Model3D,'width'|'depth'|'parts'>):Uint8ClampedArray {
  const result=new Uint8ClampedArray(source),mask=new Uint8Array(w*h);
  const regions=model.parts.filter(p=>!p.review).map(p=>{
    const pad=p.origin==='auto'?.35:0,rx=(p.w/2*(p.origin==='auto'?1.08:1)+pad)*w/model.width;
    const ry=(p.d/2*(p.origin==='auto'?1.08:1)+pad)*h/model.depth;
    return {p,cx:(p.x+p.w/2)*w/model.width,cy:(p.y+p.d/2)*h/model.depth,rx:Math.max(1,rx),ry:Math.max(1,ry)};
  });
  const distance=(p:Body3D,x:number,y:number)=>p.shape==='cylinder'||p.shape==='toroid'?Math.hypot(x,y):Math.max(Math.abs(x),Math.abs(y));
  for(const r of regions){
    for(let y=Math.max(0,Math.floor(r.cy-r.ry));y<Math.min(h,Math.ceil(r.cy+r.ry));y++)
      for(let x=Math.max(0,Math.floor(r.cx-r.rx));x<Math.min(w,Math.ceil(r.cx+r.rx));x++){
        if(distance(r.p,(x-r.cx)/r.rx,(y-r.cy)/r.ry)<=1)mask[y*w+x]=1;
      }
  }
  const median=(a:number[])=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]??0;
  const fallback:number[][]=[[],[],[]];
  for(let i=0;i<w*h;i+=Math.max(1,Math.floor(w*h/1200)))if(!mask[i])for(let c=0;c<3;c++)fallback[c]!.push(source[4*i+c]!);
  const board=fallback.map(median);
  for(const r of regions){
    const samples:Array<{x:number;y:number;rgb:number[]}>=[];
    for(let j=0;j<32;j++){
      const a=j*Math.PI/16,dx=Math.cos(a),dy=Math.sin(a),div=r.p.shape==='cylinder'||r.p.shape==='toroid'?1:Math.max(Math.abs(dx),Math.abs(dy));
      const x=Math.round(r.cx+dx/div*r.rx*1.12),y=Math.round(r.cy+dy/div*r.ry*1.12);
      if(x<0||x>=w||y<0||y>=h||mask[y*w+x])continue;
      const i=(y*w+x)*4;samples.push({x,y,rgb:[source[i]!,source[i+1]!,source[i+2]!]});
    }
    const mid=samples.length?[0,1,2].map(c=>median(samples.map(s=>s.rgb[c]!))):board;
    const good=samples.filter(s=>Math.hypot(...s.rgb.map((v,c)=>v-mid[c]!))<65);
    for(let y=Math.max(0,Math.floor(r.cy-r.ry));y<Math.min(h,Math.ceil(r.cy+r.ry));y++)
      for(let x=Math.max(0,Math.floor(r.cx-r.rx));x<Math.min(w,Math.ceil(r.cx+r.rx));x++){
        const d=distance(r.p,(x-r.cx)/r.rx,(y-r.cy)/r.ry);if(d>1)continue;
        const rgb=[0,0,0];let total=0;
        for(const s of good){const weight=1/Math.max(1,(x-s.x)**2+(y-s.y)**2);total+=weight;for(let c=0;c<3;c++)rgb[c]!+=s.rgb[c]!*weight;}
        const at=(y*w+x)*4,alpha=Math.min(1,Math.max(0,(1-d)*Math.min(r.rx,r.ry)/2));
        for(let c=0;c<3;c++){const fill=total?rgb[c]!/total*.7+mid[c]!*.3:mid[c]!;result[at+c]=Math.round(source[at+c]!*(1-alpha)+fill*alpha);}
      }
  }
  return result;
}
