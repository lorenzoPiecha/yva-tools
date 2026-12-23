import { loadImage3D, type Body3D, type Model3D } from './pcb3dModel';

// Quantized dominant color inside the footprint. Exclude colors matching the
// surrounding board and avoid the outer edge, where the bbox often includes glue.
export function sampleBodyColor(data:Uint8ClampedArray,width:number,height:number,p:Body3D,board:Pick<Model3D,'width'|'depth'>):string {
  const x0=p.x/board.width*width,y0=p.y/board.depth*height,w=p.w/board.width*width,h=p.d/board.depth*height;
  const bins=new Map<string,{n:number;r:number;g:number;b:number}>(),background=new Map<string,number>();
  const step=Math.max(1,Math.floor(Math.min(w,h)/28));
  const keyFor=(r:number,g:number,b:number)=>[r,g,b].map(c=>Math.floor(c/24)).join(',');
  for(let y=Math.max(0,Math.floor(y0-h*.15));y<Math.min(height,y0+h*1.15);y+=step)
    for(let x=Math.max(0,Math.floor(x0-w*.15));x<Math.min(width,x0+w*1.15);x+=step){
      if(x>=x0&&x<x0+w&&y>=y0&&y<y0+h)continue;
      const i=(y*width+x)*4,key=keyFor(data[i]!,data[i+1]!,data[i+2]!);
      background.set(key,(background.get(key)??0)+1);
    }
  for(let y=Math.max(0,Math.floor(y0));y<Math.min(height,y0+h);y+=step)
    for(let x=Math.max(0,Math.floor(x0));x<Math.min(width,x0+w);x+=step){
      const dx=(x-x0)/w*2-1,dy=(y-y0)/h*2-1;
      if(Math.abs(dx)>.9||Math.abs(dy)>.9||((p.shape==='cylinder'||p.shape==='toroid')&&dx*dx+dy*dy>.85))continue;
      if(p.kind==='capacitor-vertical'&&dx*dx+dy*dy<.28)continue;
      const i=(y*width+x)*4,r=data[i]!,g=data[i+1]!,b=data[i+2]!;
      if(data[i+3]!<128||Math.max(r,g,b)>244&&Math.min(r,g,b)>225)continue;
      const key=keyFor(r,g,b);
      const bin=bins.get(key)??{n:0,r:0,g:0,b:0};bin.n++;bin.r+=r;bin.g+=g;bin.b+=b;bins.set(key,bin);
    }
  const best=[...bins.entries()].sort(([ka,a],[kb,b])=>
    b.n/(1+(background.get(kb)??0)*.08)-a.n/(1+(background.get(ka)??0)*.08))[0]?.[1];
  if(!best)return p.color;
  return '#'+[best.r,best.g,best.b].map(v=>Math.round(v/best.n).toString(16).padStart(2,'0')).join('');
}
export async function colorBodiesFromPhoto(parts:Body3D[],model:Model3D):Promise<Body3D[]> {
  const img=await loadImage3D(model.photo),canvas=document.createElement('canvas');
  const scale=Math.min(1,2000/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return parts;
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  return parts.map(p=>({...p,color:sampleBodyColor(data,canvas.width,canvas.height,p,model)}));
}
