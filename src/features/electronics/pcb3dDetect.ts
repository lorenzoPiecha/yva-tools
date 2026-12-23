import { clamp3, estimatedHeight, loadImage3D, newBody, type Body3D, type Shape3D } from './pcb3dModel';

type Candidate={x:number;y:number;w:number;h:number;shape:Shape3D;score:number;r:number;g:number;b:number};

// Image-space proposals from several brightness and color bands. Keeping bands
// separate helps adjacent components of different colors remain separate.
export function detectPixels3D(data:Uint8ClampedArray,w:number,h:number,width:number,depth:number,sensitivity=55):Body3D[] {
  if(w<3||h<3||data.length<w*h*4||width<=0||depth<=0)return [];
  const size=w*h,lum=new Float32Array(size),chroma=new Float32Array(size),hue=new Uint8Array(size);
  const samples:number[]=[];
  for(let i=0;i<size;i++){
    const r=data[4*i]!,g=data[4*i+1]!,b=data[4*i+2]!,hi=Math.max(r,g,b),lo=Math.min(r,g,b);
    lum[i]=.299*r+.587*g+.114*b;chroma[i]=hi-lo;
    if(hi-lo>18){const v=hi===r?(g-b)/(hi-lo):hi===g?2+(b-r)/(hi-lo):4+(r-g)/(hi-lo);
      const degrees=(v*60+360)%360;hue[i]=degrees>=165&&degrees<270?1:degrees>=15&&degrees<75?2:degrees>=270||degrees<15?3:4;}
    if(i%Math.max(1,Math.floor(size/1800))===0)samples.push(lum[i]!);
  }
  samples.sort((a,b)=>a-b);const bg=samples[Math.floor(samples.length*.7)]??220;
  const strength=clamp3(sensitivity,25,100),scale=Math.min(w/width,h/depth);
  const radius=clamp3(Math.round(scale*.18),1,3),stride=w+1;
  const mask=new Uint8Array(size),spread=new Uint8Array(size),integral=new Int32Array((w+1)*(h+1)),stack=new Int32Array(size);
  const local=new Float32Array(size),sums=new Float64Array((w+1)*(h+1)),windowRadius=clamp3(Math.round(scale*3),4,32);
  for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=lum[y*w+x]!;sums[(y+1)*stride+x+1]=sums[y*stride+x+1]!+sum;}}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const x0=Math.max(0,x-windowRadius),x1=Math.min(w,x+windowRadius+1),y0=Math.max(0,y-windowRadius),y1=Math.min(h,y+windowRadius+1);
    local[y*w+x]=(sums[y1*stride+x1]!-sums[y0*stride+x1]!-sums[y1*stride+x0]!+sums[y0*stride+x0]!)/((x1-x0)*(y1-y0));
  }
  const candidates:Candidate[]=[];
  // Find circular rims independently of the filled-region detector. Electrolytic
  // capacitors and wound inductors often have a bright top and a dark rim.
  const gx=new Float32Array(size),gy=new Float32Array(size),mag=new Float32Array(size),edges:number[]=[];
  const edgeMin=Math.max(22,55-strength*.28);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x;gx[i]=lum[i+1]!-lum[i-1]!;gy[i]=lum[i+w]!-lum[i-w]!;mag[i]=Math.hypot(gx[i]!,gy[i]!);
    if(mag[i]!>edgeMin&&x%2===0&&y%2===0)edges.push(i);
  }
  const radii:number[]=[];
  for(let r=Math.max(6,scale*3.1);r<=Math.min(65,scale*13,w/4,h/4);r*=1.18)radii.push(r);
  const acc=new Float32Array(size);
  for(const radiusPx of radii){
    acc.fill(0);
    for(const i of edges){const x=i%w,y=Math.floor(i/w),dx=gx[i]!/mag[i]!*radiusPx,dy=gy[i]!/mag[i]!*radiusPx;
      for(const sign of [-1,1]){const xx=Math.round(x+sign*dx),yy=Math.round(y+sign*dy);
        if(xx>=2&&xx<w-2&&yy>=2&&yy<h-2)acc[yy*w+xx]!+=1;}
    }
    const peaks:Array<{x:number;y:number;v:number}>=[];
    for(let y=Math.ceil(radiusPx);y<h-radiusPx;y+=2)for(let x=Math.ceil(radiusPx);x<w-radiusPx;x+=2){
      let v=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)v+=acc[(y+dy)*w+x+dx]!;
      if(v>radiusPx*.65)peaks.push({x,y,v});
    }
    peaks.sort((a,b)=>b.v-a.v);const accepted:Array<{x:number;y:number}>=[];
    for(const peak of peaks.slice(0,1500)){
      if(accepted.length>=100)break;
      if(accepted.some(p=>Math.hypot(p.x-peak.x,p.y-peak.y)<radiusPx*.7))continue;
      let hits=0;
      for(let j=0;j<32;j++){
        const a=j*Math.PI/16,dx=Math.cos(a),dy=Math.sin(a);let best=0;
        for(const dr of [-1.5,0,1.5]){
          const x=clamp3(Math.round(peak.x+dx*(radiusPx+dr)),1,w-2),y=clamp3(Math.round(peak.y+dy*(radiusPx+dr)),1,h-2),i=y*w+x;
          best=Math.max(best,Math.abs(gx[i]!*dx+gy[i]!*dy));
        }
        if(best>edgeMin)hits++;
      }
      if(hits<22)continue;
      if(peak.x<scale*3||peak.y<scale*3||peak.x>w-scale*3||peak.y>h-scale*3)continue;
      let contrast=0,contrastHits=0,outerSum=0,innerSum=0,rimSum=0;
      for(let j=0;j<24;j++){
        const a=j*Math.PI/12,dx=Math.cos(a),dy=Math.sin(a);
        const at=(r:number)=>lum[clamp3(Math.round(peak.y+dy*radiusPx*r),0,h-1)*w+clamp3(Math.round(peak.x+dx*radiusPx*r),0,w-1)]!;
        const outer=at(1.45),inside=Math.min(at(.72),at(.92)),delta=outer-inside;
        contrast+=Math.max(0,delta);outerSum+=outer;innerSum+=(at(.25)+at(.5)+at(.7))/3;rimSum+=at(.92);if(delta>18)contrastHits++;
      }
      const ring=Math.abs(outerSum-innerSum)/24<18&&innerSum/24-rimSum/24>24;
      if(contrastHits<17||contrast/24<25||(!ring&&outerSum/24-innerSum/24<12))continue;
      accepted.push(peak);
      const x=peak.x-radiusPx,y=peak.y-radiusPx,diam=radiusPx*2,ix=clamp3(Math.round(peak.x),0,w-1),iy=clamp3(Math.round(peak.y),0,h-1),i=(iy*w+ix)*4;
      candidates.push({x:x*width/w,y:y*depth/h,w:diam*width/w,h:diam*depth/h,shape:ring?'toroid':'cylinder',score:.77+hits/32*.2+Math.min(.25,contrast/24/250),r:data[i]!,g:data[i+1]!,b:data[i+2]!});
    }
  }
  const bands=[0,1,2,3,4,5,6,7,8,9,10,11,12,13];
  for(const band of bands){
    for(let i=0;i<size;i++){
      const l=lum[i]!,c=chroma[i]!;
      if(band===7){
        const x=i%w,y=Math.floor(i/w);
        mask[i]=x>0&&x<w-1&&y>0&&y<h-1&&Math.hypot(lum[i-1]!-lum[i+1]!,lum[i-w]!-lum[i+w]!)>Math.max(26,65-strength*.35)?1:0;
        continue;
      }
      mask[i]=+(band===12?local[i]!-l>Math.max(15,38-strength*.24):band===13?l-local[i]!>Math.max(18,42-strength*.24):band===10?l<bg-(55-strength*.25)&&c<42:band===11?l<Math.min(105,bg-65):band===8?l<bg-(105-strength*.55):band===9?l<bg-(70-strength*.42):band===0?l<bg-(105-strength*.55):band===1?l<bg-(70-strength*.42):
        band===2?l<bg-(46-strength*.30)&&c<65:band<=5?hue[i]===band-2&&c>Math.max(20,57-strength*.35)&&l<245:
        c>Math.max(30,80-strength*.4)&&l<235);
    }
    integral.fill(0);
    for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=mask[y*w+x]!;integral[(y+1)*stride+x+1]=integral[y*stride+x+1]!+sum;}}
    if(band===8||band===9){
      // Opening removes thin printed strokes and bridges before grouping bodies.
      const r=clamp3(Math.round(scale*.65),2,6);
      const sumAt=(x:number,y:number)=>{
        const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
        return [integral[y1*stride+x1]!-integral[y0*stride+x1]!-integral[y1*stride+x0]!+integral[y0*stride+x0]!, (x1-x0)*(y1-y0)];
      };
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const [sum,area]=sumAt(x,y);spread[y*w+x]=+(sum!>=area!*.88);}
      integral.fill(0);
      for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=spread[y*w+x]!;integral[(y+1)*stride+x+1]=integral[y*stride+x+1]!+sum;}}
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[y*w+x]=+(sumAt(x,y)[0]!>0);
      integral.fill(0);
      for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=mask[y*w+x]!;integral[(y+1)*stride+x+1]=integral[y*stride+x+1]!+sum;}}
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const x0=Math.max(0,x-radius),x1=Math.min(w,x+radius+1),y0=Math.max(0,y-radius),y1=Math.min(h,y+radius+1);
      spread[y*w+x]=+(integral[y1*stride+x1]!-integral[y0*stride+x1]!-integral[y1*stride+x0]!+integral[y0*stride+x0]!>0);
    }
    for(let i=0;i<size;i++){
      if(!spread[i])continue;
      let n=1,minX=w,minY=h,maxX=0,maxY=0,count=0,r=0,g=0,b=0;stack[0]=i;spread[i]=0;
      while(n){const k=stack[--n]!,x=k%w,y=Math.floor(k/w);
        if(mask[k]){count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);r+=data[4*k]!;g+=data[4*k+1]!;b+=data[4*k+2]!;}
        if(x>0&&spread[k-1]){spread[k-1]=0;stack[n++]=k-1;}
        if(x<w-1&&spread[k+1]){spread[k+1]=0;stack[n++]=k+1;}
        if(y>0&&spread[k-w]){spread[k-w]=0;stack[n++]=k-w;}
        if(y<h-1&&spread[k+w]){spread[k+w]=0;stack[n++]=k+w;}
      }
      if(!count)continue;
      const pw=maxX-minX+1,ph=maxY-minY+1,bw=pw*width/w,bd=ph*depth/h,area=bw*bd,fill=count/(pw*ph),ratio=Math.max(bw,bd)/Math.min(bw,bd);
      // Reject thin silkscreen, board edges and large connected backgrounds.
      if(Math.min(bw,bd)<.85||area<2.5||area>width*depth*.16||fill<(band===7?.12:.38)||ratio>9)continue;
      let corner=0,center=0,cn=0,mn=0;
      for(let yy=0;yy<ph;yy++)for(let xx=0;xx<pw;xx++){
        const dx=Math.abs((xx+.5)/pw-.5),dy=Math.abs((yy+.5)/ph-.5),v=mask[(minY+yy)*w+minX+xx]!;
        if(dx>.34&&dy>.34){corner+=v;cn++;}else if(dx<.23&&dy<.23){center+=v;mn++;}
      }
      let outline=0;
      if(band===7){
        if(area<6||Math.min(bw,bd)<1.5)continue;
        const t=Math.max(1,Math.round(Math.min(pw,ph)*.14));
        const sides=[new Uint8Array(pw),new Uint8Array(pw),new Uint8Array(ph),new Uint8Array(ph)];
        for(let yy=0;yy<ph;yy++)for(let xx=0;xx<pw;xx++)if(mask[(minY+yy)*w+minX+xx]){
          if(yy<t)sides[0]![xx]=1;if(yy>=ph-t)sides[1]![xx]=1;if(xx<t)sides[2]![yy]=1;if(xx>=pw-t)sides[3]![yy]=1;
        }
        const coverage=sides.map(s=>s.reduce((a,b)=>a+b,0)/s.length).sort((a,b)=>b-a);
        if(coverage[2]!<.65||coverage[3]!<.4)continue;
        outline=coverage.reduce((a,b)=>a+b,0)/4;
      }
      const round=band!==7&&ratio<1.5&&cn>0&&mn>0&&corner/cn<(center/mn)*.7&&fill<.94;
      const shape:Shape3D=round?'cylinder':'box';
      const score=(band===7?.48+outline*.2:fill)-(band>=12?.08:0)+(round?.2:0)+(ratio>=1.75&&ratio<=7?.08:0)+Math.min(.15,Math.log1p(area)*.035)-(ratio>5?.12:0);
      candidates.push({x:minX*width/w,y:minY*depth/h,w:bw,h:bd,shape,score,r:r/count,g:g/count,b:b/count});
    }
  }
  const intersection=(a:Candidate,b:Candidate)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  candidates.sort((a,b)=>b.score-a.score);
  const kept:Candidate[]=[];
  for(const c of candidates){
    if(kept.some(k=>{const i=intersection(c,k),small=Math.min(c.w*c.h,k.w*k.h),union=c.w*c.h+k.w*k.h-i;
      return i/small>.62||i/union>.32;}))continue;
    kept.push(c);if(kept.length>=200)break;
  }
  return kept.sort((a,b)=>a.y-b.y||a.x-b.x).map((c,i)=>{
    const p=newBody(c.shape,c.x,c.y,c.w,c.h);
    const hex=(v:number)=>Math.round(clamp3(v*.8,0,255)).toString(16).padStart(2,'0');
    p.color='#'+hex(c.r)+hex(c.g)+hex(c.b);p.origin='auto';p.texture=false;p.h=estimatedHeight(c.shape,c.w,c.h);
    if(c.shape==='cylinder'){
      const sample=(radius:number)=>{
        const rgb=[0,0,0];
        for(let j=0;j<24;j++){
          const a=j*Math.PI/12,x=clamp3(Math.round((c.x+c.w*(.5+Math.cos(a)*radius))*w/width),0,w-1);
          const y=clamp3(Math.round((c.y+c.h*(.5+Math.sin(a)*radius))*h/depth),0,h-1),k=(y*w+x)*4;
          for(let channel=0;channel<3;channel++)rgb[channel]!+=data[k+channel]!/24;
        }
        return rgb;
      };
      const center=sample(.18),rim=sample(.42),light=(v:number[])=>.299*v[0]!+.587*v[1]!+.114*v[2]!;
      if(light(center)>105&&Math.max(...center)-Math.min(...center)<48&&light(center)-light(rim)>18)p.finish='metal-cap';
      p.color='#'+rim.map(hex).join('');
    }
    // Large inferred footprints are especially prone to merging neighboring
    // parts or glue. Leave them on the plan until the user confirms them.
    p.review=Math.max(c.w,c.h)>9;
    p.label=`${c.shape==='cylinder'?'Cilíndrico':c.shape==='toroid'?'Toroidal':'Retangular'} ${i+1}`;return p;
  });
}

export async function detectBodies(src:string,width:number,depth:number,sensitivity=55):Promise<Body3D[]> {
  const img=await loadImage3D(src),canvas=document.createElement('canvas'),s=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*s));canvas.height=Math.max(1,Math.round(img.naturalHeight*s));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('Imagem indisponível.');
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return detectPixels3D(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,width,depth,sensitivity);
}
