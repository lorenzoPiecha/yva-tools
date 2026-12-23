import type { XY } from './pcbModel';
export type Detection = 'copper'|'holes';
// Suggest isolated, approximately round regions. Results require human review.
export async function suggestPads(src:string,width:number,height:number,kind:Detection,threshold=85):Promise<XY[]> {
  const image=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Falha ao ler a foto.'));img.src=src;});
  const canvas=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Leitura de imagem indisponível.');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const {width:w,height:h}=canvas,data=ctx.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h);
  for(let i=0;i<mask.length;i++){
    const r=data[i*4]!,g=data[i*4+1]!,b=data[i*4+2]!;
    mask[i]=kind==='copper' ? +(r>threshold+20&&r>g*1.08&&g>b*1.15) : +(Math.max(r,g,b)<threshold&&Math.max(r,g,b)-Math.min(r,g,b)<38);
  }
  const stack=new Int32Array(w*h),found:XY[]=[];
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    let n=1,count=0,sx=0,sy=0,minX=w,maxX=0,minY=h,maxY=0;stack[0]=i;mask[i]=0;
    while(n){
      const j=stack[--n]!,x=j%w,y=Math.floor(j/w);count++;sx+=x;sy+=y;
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      for(const k of [x>0?j-1:-1,x<w-1?j+1:-1,y>0?j-w:-1,y<h-1?j+w:-1])if(k>=0&&mask[k]){mask[k]=0;stack[n++]=k;}
    }
    const dx=(maxX-minX+1)*width/w,dy=(maxY-minY+1)*height/h,ratio=Math.min(dx,dy)/Math.max(dx,dy);
    const fill=count/((maxX-minX+1)*(maxY-minY+1));
    if(dx>=0.5&&dy>=0.5&&dx<=4&&dy<=4&&ratio>=0.55&&fill>=0.2&&fill<=0.98&&found.length<300)
      found.push({x:(sx/count+0.5)*width/w,y:(sy/count+0.5)*height/h});
  }
  return found;
}
