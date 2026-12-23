import { useState } from 'react';
import type { XY, Side } from './pcbModel';

export function loadBoardPhoto(file:File):Promise<string> {
  return new Promise((resolve,reject)=>{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20_000_000){reject(new Error('Use PNG, JPEG ou WebP de até 20 MB.'));return;}
    const url=URL.createObjectURL(file), image=new Image();
    image.onload=()=>{try {
      const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error();
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
      resolve(canvas.toDataURL('image/jpeg',0.88));
    } catch {reject(new Error('Não foi possível ler a foto.'));} finally {URL.revokeObjectURL(url);} };
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Não foi possível abrir a foto.'));};image.src=url;
  });
}
function imageFrom(src:string):Promise<HTMLImageElement> {
  return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
}
// Solve the projective mapping from the board rectangle to the four photo corners.
function homography(corners:XY[]):number[] {
  const turns=corners.map((p,i)=>{const q=corners[(i+1)%4]!,r=corners[(i+2)%4]!;return (q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x);});
  if(turns.some(n=>n<=1e-6))throw new Error('Marque os quatro cantos em ordem, formando um quadrilátero convexo.');
  const uv=[[0,0],[1,0],[1,1],[0,1]];
  const m:number[][]=[];
  uv.forEach(([u,v],i)=>{const {x,y}=corners[i]!;m.push([u!,v!,1,0,0,0,-x*u!,-x*v!,x],[0,0,0,u!,v!,1,-y*u!,-y*v!,y]);});
  for(let col=0;col<8;col++){
    let pivot=col;for(let r=col+1;r<8;r++)if(Math.abs(m[r]![col]!)>Math.abs(m[pivot]![col]!))pivot=r;
    if(Math.abs(m[pivot]![col]!)<1e-8)throw new Error('Os quatro cantos precisam formar um quadrilátero válido.');
    [m[col],m[pivot]]=[m[pivot]!,m[col]!];
    const divisor=m[col]![col]!;for(let j=col;j<=8;j++)m[col]![j]=m[col]![j]!/divisor;
    for(let r=0;r<8;r++)if(r!==col){const factor=m[r]![col]!;for(let j=col;j<=8;j++)m[r]![j]=m[r]![j]!-factor*m[col]![j]!;}
  }
  return [...m.map(row=>row[8]!),1];
}
export async function rectifyPhoto(src:string,corners:XY[],width:number,height:number):Promise<string> {
  const image=await imageFrom(src), h=homography(corners);
  const input=document.createElement('canvas');input.width=image.naturalWidth;input.height=image.naturalHeight;
  const a=input.getContext('2d');if(!a)throw new Error();
  a.drawImage(image,0,0);const source=a.getImageData(0,0,input.width,input.height).data;
  const out=document.createElement('canvas'), scale=1400/Math.max(width,height);
  out.width=Math.max(1,Math.round(width*scale));out.height=Math.max(1,Math.round(height*scale));
  const b=out.getContext('2d');if(!b)throw new Error();
  const result=b.createImageData(out.width,out.height), dst=result.data;
  for(let y=0;y<out.height;y++)for(let x=0;x<out.width;x++){
    const u=x/Math.max(1,out.width-1),v=y/Math.max(1,out.height-1),den=h[6]!*u+h[7]!*v+1;
    const sx=Math.max(0,Math.min(input.width-1,(h[0]!*u+h[1]!*v+h[2]!)/den));
    const sy=Math.max(0,Math.min(input.height-1,(h[3]!*u+h[4]!*v+h[5]!)/den));
    const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(input.width-1,x0+1),y1=Math.min(input.height-1,y0+1),fx=sx-x0,fy=sy-y0;
    const d=(y*out.width+x)*4;
    for(let c=0;c<3;c++)dst[d+c]=source[(y0*input.width+x0)*4+c]!*(1-fx)*(1-fy)+source[(y0*input.width+x1)*4+c]!*fx*(1-fy)+source[(y1*input.width+x0)*4+c]!*(1-fx)*fy+source[(y1*input.width+x1)*4+c]!*fx*fy;
    dst[d+3]=255;
  }
  b.putImageData(result,0,0);return out.toDataURL('image/jpeg',0.82);
}
export function PhotoCalibration({src,side,width,height,onApply,onCancel}:{src:string;side:Side;width:number;height:number;onApply:(src:string)=>void;onCancel:()=>void}) {
  const [size,setSize]=useState({w:1,h:1}),[points,setPoints]=useState<XY[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const apply=async(corners:XY[])=>{setBusy(true);try{onApply(await rectifyPhoto(src,corners,width,height));}catch(e){setError(e instanceof Error?e.message:'Falha ao ajustar a foto.');}finally{setBusy(false);}};
  const labels=['superior esquerdo','superior direito','inferior direito','inferior esquerdo'];
  return <section className="se-calibration"><h3>Alinhar foto · {side==='top'?'face superior':'face inferior'}</h3>
    <p>Marque os cantos da placa na ordem indicada. Próximo canto {points.length<4 ? labels[points.length] : 'concluído'}.</p>
    <svg viewBox={`0 0 ${size.w} ${size.h}`} className="se-photo-preview" onClick={e=>{
      if(points.length>=4)return;const el=e.currentTarget,m=el.getScreenCTM?.();
      if(m&&el.createSVGPoint){const p=el.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(m.inverse());setPoints(a=>[...a,{x:q.x,y:q.y}]);}
      else {const r=el.getBoundingClientRect();setPoints(p=>[...p,{x:(e.clientX-r.left)/r.width*size.w,y:(e.clientY-r.top)/r.height*size.h}]);}
    }}>
      <image href={src} width={size.w} height={size.h}/>
      {points.length>1&&<polyline points={points.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke="#35e5b2" strokeWidth={Math.max(size.w,size.h)/250}/>}
      {points.map((p,i)=><g key={i}><circle cx={p.x} cy={p.y} r={Math.max(size.w,size.h)/65} fill="#0b6b54"/><text x={p.x} y={p.y+Math.max(size.w,size.h)/150} fontSize={Math.max(size.w,size.h)/45} textAnchor="middle" fill="white">{i+1}</text></g>)}
    </svg>
    <img className="se-photo-loader" src={src} alt="" onLoad={e=>setSize({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})}/>
    <div className="se-tools"><button type="button" disabled={busy||points.length!==4} onClick={()=>void apply(points)}>Corrigir perspectiva</button>
      <button type="button" disabled={busy} onClick={()=>void apply([{x:0,y:0},{x:size.w-1,y:0},{x:size.w-1,y:size.h-1},{x:0,y:size.h-1}])}>Usar foto inteira</button>
      <button type="button" onClick={()=>setPoints(p=>p.slice(0,-1))}>Desfazer ponto</button><button type="button" onClick={onCancel}>Cancelar</button></div>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
