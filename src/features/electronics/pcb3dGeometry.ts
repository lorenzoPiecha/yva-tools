import type { Model3D } from './pcb3dModel';
import { resistorBandHex } from './resistorLibrary';
export type V3=[number,number,number];
export type UV=[number,number];
export type Mesh={positions:number[];normals:number[];uv:number[];colors:number[]};
export type Scene={solid:Mesh;base:Mesh;photo:Mesh};
const mesh=():Mesh=>({positions:[],normals:[],uv:[],colors:[]});
const rgb=(hex:string):V3=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255) as V3;
function tri(m:Mesh,p:[V3,V3,V3],n:[V3,V3,V3],uv:[UV,UV,UV],color:V3) {
  // glTF uses counterclockwise front faces. Match winding to the supplied normals.
  const a=p[0],b=p[1],c=p[2],u=b.map((v,i)=>v-a[i]!),v=c.map((q,i)=>q-a[i]!);
  const cross=[u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!];
  if(cross.reduce((s,q,i)=>s+q*(n[0][i]!+n[1][i]!+n[2][i]!),0)<0){
    [p[1],p[2]]=[p[2],p[1]];[n[1],n[2]]=[n[2],n[1]];[uv[1],uv[2]]=[uv[2],uv[1]];
  }
  for(let i=0;i<3;i++){m.positions.push(...p[i]!);m.normals.push(...n[i]!);m.uv.push(...uv[i]!);m.colors.push(...color);}
}
function quad(m:Mesh,a:V3,b:V3,c:V3,d:V3,n:V3,color:V3,uv:[UV,UV,UV,UV]=[[0,0],[1,0],[1,1],[0,1]]) {
  tri(m,[a,b,c],[n,n,n],[uv[0],uv[1],uv[2]],color);tri(m,[a,c,d],[n,n,n],[uv[0],uv[2],uv[3]],color);
}
export function buildScene(model:Model3D):Scene {
  const out:Scene={solid:mesh(),base:mesh(),photo:mesh()},white:V3=[1,1,1],w=model.width,d=model.depth;
  const pos=(x:number,y:number,z:number):V3=>[x-w/2,y,z-d/2];
  const uv=(x:number,z:number):UV=>[x/w,z/d];
  const a=pos(0,0,0),b=pos(w,0,0),c=pos(w,0,d),e=pos(0,0,d);
  const aa=pos(0,-1.6,0),bb=pos(w,-1.6,0),cc=pos(w,-1.6,d),ee=pos(0,-1.6,d);
  quad(out.base,a,b,c,e,[0,1,0],white,[[0,0],[1,0],[1,1],[0,1]]);
  quad(out.solid,ee,cc,bb,aa,[0,-1,0],rgb('#25634d'));
  const edge=rgb('#b5a778');
  quad(out.solid,a,aa,bb,b,[0,0,-1],edge);quad(out.solid,b,bb,cc,c,[1,0,0],edge);
  quad(out.solid,c,cc,ee,e,[0,0,1],edge);quad(out.solid,e,ee,aa,a,[-1,0,0],edge);
  const detailBox=(x:number,z:number,ww:number,dd:number,lo:number,hi:number,col:V3)=>{
    const a=pos(x,lo,z),b=pos(x+ww,lo,z),c=pos(x+ww,lo,z+dd),d=pos(x,lo,z+dd);
    const A=pos(x,hi,z),B=pos(x+ww,hi,z),C=pos(x+ww,hi,z+dd),D=pos(x,hi,z+dd);
    quad(out.solid,A,B,C,D,[0,1,0],col);quad(out.solid,a,b,B,A,[0,0,-1],col);quad(out.solid,b,c,C,B,[1,0,0],col);
    quad(out.solid,c,d,D,C,[0,0,1],col);quad(out.solid,d,a,A,D,[-1,0,0],col);
  };
  const packageBody=(x:number,z:number,ww:number,dd:number,lo:number,hi:number,col:V3)=>{
    const cut=Math.min(ww,dd)*.14,bevel=Math.min(cut,(hi-lo)*.22);
    const ring=(inset:number,y:number):V3[]=>{
      const l=x+inset,r=x+ww-inset,t=z+inset,b=z+dd-inset,c=cut*.7;
      return [[l+c,t],[r-c,t],[r,t+c],[r,b-c],[r-c,b],[l+c,b],[l,b-c],[l,t+c]].map(([xx,zz])=>pos(xx!,y,zz!));
    };
    const bottom=ring(0,lo),shoulder=ring(0,hi-bevel),top=ring(bevel,hi),up:V3=[0,1,0];
    for(let i=0;i<8;i++){
      const j=(i+1)%8,a=bottom[i]!,b=bottom[j]!,dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)||1;
      const n:V3=[dz/l,0,-dx/l],s:V3=[n[0]*.75,.66,n[2]*.75];
      quad(out.solid,a,b,shoulder[j]!,shoulder[i]!,n,col);quad(out.solid,shoulder[i]!,shoulder[j]!,top[j]!,top[i]!,s,col);
      tri(out.solid,[pos(x+ww/2,hi,z+dd/2),top[i]!,top[j]!],[up,up,up],[[0,0],[1,0],[1,1]],col);
    }
  };
  for(const p of model.parts){
    if(p.review)continue;
    const inset=['ic','ic-dip','ic-sop'].includes(p.kind??'')&&p.shape==='box',alongX=p.w>=p.d;
    const ix=inset?(alongX?p.w*.04:p.w*.22):0,iz=inset?(alongX?p.d*.22:p.d*.04):0;
    const x=p.x+ix,z=p.y+iz,x1=p.x+p.w-ix,z1=p.y+p.d-iz,h=p.h,col=rgb(p.color),top=p.texture?out.photo:out.solid,tc=p.texture?white:col;
    // Axial packages are cylinders along the board, with separate metal leads.
    if(['diode','resistor','capacitor-axial'].includes(p.kind??'')){
      const length=alongX?p.w:p.d,short=alongX?p.d:p.w,center=alongX?p.y+p.d/2:p.x+p.w/2;
      const start=alongX?p.x:p.y,rad=Math.min(short*.46,h*.5),cy=h*.5;
      const point=(t:number,a:number,r:number):V3=>alongX?pos(start+t,cy+Math.sin(a)*r,center+Math.cos(a)*r):pos(center+Math.cos(a)*r,cy+Math.sin(a)*r,start+t);
      const normal=(a:number):V3=>alongX?[0,Math.sin(a),Math.cos(a)]:[Math.cos(a),Math.sin(a),0];
      const tube=(from:number,to:number,r:number,color:V3)=>{
        for(let i=0;i<24;i++){
          const a=i*Math.PI/12,b=(i+1)*Math.PI/12,A=point(from,a,r),B=point(to,a,r),C=point(to,b,r),D=point(from,b,r);
          tri(out.solid,[A,B,C],[normal(a),normal(a),normal(b)],[[0,0],[1,0],[1,1]],color);
          tri(out.solid,[A,C,D],[normal(a),normal(b),normal(b)],[[0,0],[1,1],[0,1]],color);
        }
      };
      const lead=rgb('#b5b9bb');tube(0,length,Math.max(.06,rad*.17),lead);
      tube(length*.17,length*.83,rad,col);
      const bandPositions=p.resistor?.bandCount===4?[.27,.43,.59,.78]:p.resistor?.bandCount===5?[.24,.37,.50,.63,.78]:p.resistor?.bandCount===6?[.21,.34,.47,.60,.71,.81]:[.29,.42,.56,.72];
      const bands=p.kind==='diode'?[{at:.71,color:'#b4bac0'}]:p.kind==='resistor'&&p.resistor?p.resistor.colors.map((color,index)=>({at:bandPositions[index]!,color:resistorBandHex[color]??'#80613e'})):p.kind==='resistor'?bandPositions.map(at=>({at,color:'#80613e'})):[{at:.70,color:'#b4bac0'}];
      for(const band of bands)tube(length*band.at,length*(band.at+.035),rad*1.012,rgb(band.color));
      continue;
    }
    // Ceramic discs and varistors stand on two leads. Their broad face follows
    // the longer footprint axis, and the thin dimension is the body thickness.
    if(p.kind==='capacitor-ceramic'||p.kind==='varistor'){
      const length=alongX?p.w:p.d,thickness=(alongX?p.d:p.w)*.3,centerX=p.x+p.w/2,centerZ=p.y+p.d/2;
      const v=(a:number,b:number):V3=>{
        const wide=Math.cos(a)*Math.sin(b)*length*.44,thin=Math.cos(b)*thickness*.5;
        return pos(centerX+(alongX?wide:thin),h*.57+Math.sin(a)*Math.sin(b)*h*.4,centerZ+(alongX?thin:wide));
      };
      const n=(a:number,b:number):V3=>alongX?[Math.cos(a)*Math.sin(b),Math.sin(a)*Math.sin(b),Math.cos(b)]:[Math.cos(b),Math.sin(a)*Math.sin(b),Math.cos(a)*Math.sin(b)];
      for(let i=0;i<24;i++)for(let j=0;j<12;j++){
        const a=i*Math.PI/12,b=(i+1)*Math.PI/12,c=j*Math.PI/12,d=(j+1)*Math.PI/12;
        tri(out.solid,[v(a,c),v(b,c),v(b,d)],[n(a,c),n(b,c),n(b,d)],[[0,0],[1,0],[1,1]],col);
        tri(out.solid,[v(a,c),v(b,d),v(a,d)],[n(a,c),n(b,d),n(a,d)],[[0,0],[1,1],[0,1]],col);
      }
      for(const sign of [-1,1]){
        const dx=alongX?sign*length*.23:0,dz=alongX?0:sign*length*.23;
        detailBox(centerX+dx-.09,centerZ+dz-.09,.18,.18,0,h*.3,rgb('#aeb3b6'));
      }
      continue;
    }
    if(p.kind==='capacitor-film'||p.kind==='relay'){
      packageBody(x,z,p.w,p.d,0,h,col);
      const m=Math.min(p.w,p.d)*.14;
      detailBox(x+m,z+m,Math.max(.1,p.w-2*m),Math.max(.1,p.d-2*m),h,h+.025,rgb(p.kind==='relay'?'#555b60':'#4986ad'));
      for(const t of [.22,.78]){
        if(alongX)detailBox(x+p.w*t,z+p.d*.18,p.w*.06,p.d*.64,0,h*.12,rgb('#aeb3b6'));
        else detailBox(x+p.w*.18,z+p.d*t,p.w*.64,p.d*.06,0,h*.12,rgb('#aeb3b6'));
      }
      continue;
    }
    if(p.kind==='connector'){
      const wall=Math.min(p.w,p.d)*.13,plastic=col,inside=rgb('#736c5a'),metal=rgb('#c8b77e');
      detailBox(x,z,p.w,p.d,0,h*.24,plastic);
      detailBox(x,z,p.w,wall,h*.24,h,plastic);detailBox(x,z1-wall,p.w,wall,h*.24,h,plastic);
      detailBox(x,z+wall,wall,Math.max(.01,p.d-2*wall),h*.24,h,plastic);
      detailBox(x1-wall,z+wall,wall,Math.max(.01,p.d-2*wall),h*.24,h,plastic);
      detailBox(x+wall,z+wall,Math.max(.01,p.w-2*wall),Math.max(.01,p.d-2*wall),h*.24,h*.25,inside);
      const count=Math.max(2,Math.min(24,Math.round((alongX?p.w:p.d)/2.5))),pin=Math.min(wall*.55,1.2);
      for(let i=0;i<count;i++){
        const xx=alongX?x+wall+(p.w-2*wall)*(i+.5)/count:(x+x1)/2;
        const zz=alongX?(z+z1)/2:z+wall+(p.d-2*wall)*(i+.5)/count;
        detailBox(xx-pin/2,zz-pin/2,pin,pin,h*.25,h*.76,metal);
      }
      continue;
    }
    if(p.kind==='transformer'){
      const core=rgb('#4c4c47'),copper=rgb('#b7782c'),tape=col,margin=Math.min(p.w,p.d)*.19;
      packageBody(x,z,p.w,p.d,0,h*.23,core);
      if(alongX){
        detailBox(x,z,margin,p.d,h*.23,h,core);detailBox(x1-margin,z,margin,p.d,h*.23,h,core);
      }else{
        detailBox(x,z,p.w,margin,h*.23,h,core);detailBox(x,z1-margin,p.w,margin,h*.23,h,core);
      }
      packageBody(x+(alongX?margin:0),z+(alongX?0:margin),p.w-(alongX?2*margin:0),p.d-(alongX?0:2*margin),h*.23,h*.88,tape);
      for(const level of [.34,.49,.64])detailBox(x+(alongX?margin:0),z+(alongX?0:margin),p.w-(alongX?2*margin:0),p.d-(alongX?0:2*margin),h*level,h*(level+.018),copper);
      continue;
    }
    if(p.shape==='box'&&['diode','resistor','capacitor-axial'].includes(p.kind??'')){
      const length=alongX?p.w:p.d,short=alongX?p.d:p.w,end=length*.16,metal=rgb('#aeb3b6');
      const bx=alongX?x+end:x,bz=alongX?z:z+end,bw=alongX?p.w-2*end:p.w,bd=alongX?p.d:p.d-2*end;
      packageBody(bx,bz,bw,bd,0,h,col);
      if(alongX){detailBox(x,z+short*.24,end,short*.52,0,h*.42,metal);detailBox(x1-end,z+short*.24,end,short*.52,0,h*.42,metal);}
      else{detailBox(x+short*.24,z,short*.52,end,0,h*.42,metal);detailBox(x+short*.24,z1-end,short*.52,end,0,h*.42,metal);}
      if(p.kind==='diode'||p.kind==='resistor'){
        const positions=p.resistor?.bandCount===4?[.25,.43,.61,.78]:p.resistor?.bandCount===5?[.22,.36,.50,.64,.78]:p.resistor?.bandCount===6?[.19,.32,.45,.58,.70,.80]:[.25,.46,.67];
        const bands=p.kind==='diode'?[{at:.76,color:'#c5c8c8'}]:p.resistor?p.resistor.colors.map((color,index)=>({at:positions[index]!,color:resistorBandHex[color]??'#756b60'})):positions.map(at=>({at,color:'#756b60'}));
        for(const band of bands){
          const at=band.at,c=rgb(band.color),th=Math.max(.03,short*.09);
          if(alongX)detailBox(x+length*at,z+short*.19,th,short*.62,h+.005,h+.018,c);
          else detailBox(x+short*.19,z+length*at,short*.62,th,h+.005,h+.018,c);
        }
      }
    }else if(p.shape==='box'&&p.kind==='transistor'){
      const metal=rgb('#aeb3b6');
      if(alongX){
        packageBody(x,z,p.w,p.d*.68,0,h,col);
        detailBox(x+p.w*.18,z+p.d*.62,p.w*.64,p.d*.18,0,h*.32,metal);
        for(let i=0;i<3;i++)detailBox(x+p.w*(.12+i*.3),z+p.d*.72,p.w*.12,p.d*.28,0,h*.18,metal);
      }else{
        packageBody(x,z,p.w*.68,p.d,0,h,col);
        detailBox(x+p.w*.62,z+p.d*.18,p.w*.18,p.d*.64,0,h*.32,metal);
        for(let i=0;i<3;i++)detailBox(x+p.w*.72,z+p.d*(.12+i*.3),p.w*.28,p.d*.12,0,h*.18,metal);
      }
    }else if(p.shape==='box'){
      const lo=[pos(x,0,z),pos(x1,0,z),pos(x1,0,z1),pos(x,0,z1)] as [V3,V3,V3,V3];
      const hi=[pos(x,h,z),pos(x1,h,z),pos(x1,h,z1),pos(x,h,z1)] as [V3,V3,V3,V3];
      const normals:V3[]=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]];
      if(inset)packageBody(x,z,x1-x,z1-z,0,h,col);
      else{
        for(let i=0;i<4;i++){const j=(i+1)%4;quad(out.solid,lo[i]!,lo[j]!,hi[j]!,hi[i]!,normals[i]!,col);}
        quad(top,hi[0],hi[1],hi[2],hi[3],[0,1,0],tc,[uv(x,z),uv(x1,z),uv(x1,z1),uv(x,z1)]);
      }
      if(inset){
        const mark=Math.min(x1-x,z1-z)*.12;
        detailBox(x+mark,z+mark,mark,mark,h,h+.015,rgb('#85898b'));
        const count=Math.max(2,Math.min(20,Math.round(Math.max(p.w,p.d)/2))),metal=rgb('#a9aeb0');
        for(let i=0;i<count;i++)for(const side of [0,1]){
          if(alongX)detailBox(p.x+p.w*(i+.25)/count,p.y+(side?p.d-iz:0),p.w*.5/count,iz,h*.12,h*.28,metal);
          else detailBox(p.x+(side?p.w-ix:0),p.y+p.d*(i+.25)/count,ix,p.d*.5/count,h*.12,h*.28,metal);
        }
      }
      if(p.kind==='inductor-box'){
        const m=Math.min(p.w,p.d)*.18;
        detailBox(x+m,z+m,Math.max(.1,x1-x-2*m),Math.max(.1,z1-z-2*m),h,h+.06,rgb('#64605a'));
      }
    }else if(p.shape==='toroid'){
      const cx=x+p.w/2,cz=z+p.d/2;
      const vertex=(a:number,b:number):{p:V3;n:V3;uv:UV}=>{
        const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),rad=.68+.32*cb;
        const xx=cx+ca*p.w/2*rad,zz=cz+sa*p.d/2*rad,yy=h/2+sb*h/2;
        const nx=ca*cb/p.w,ny=sb/h,nz=sa*cb/p.d,l=Math.hypot(nx,ny,nz);
        return {p:pos(xx,yy,zz),n:[nx/l,ny/l,nz/l],uv:uv(xx,zz)};
      };
      for(let i=0;i<40;i++)for(let j=0;j<16;j++){
        const a=i*Math.PI/20,aa=(i+1)*Math.PI/20,b=j*Math.PI/8,bb=(j+1)*Math.PI/8;
        const v=vertex(a,b),u=vertex(aa,b),q=vertex(aa,bb),r=vertex(a,bb),surface=j<8?top:out.solid,tint=j<8?tc:col;
        tri(surface,[v.p,u.p,q.p],[v.n,u.n,q.n],[v.uv,u.uv,q.uv],tint);
        tri(surface,[v.p,q.p,r.p],[v.n,q.n,r.n],[v.uv,q.uv,r.uv],tint);
      }
    }else{
      const cx=x+p.w/2,cz=z+p.d/2,segments=32,bodyHeight=p.kind==='led'?h*.62:h;
      for(let i=0;i<segments;i++){
        const t=i/segments*Math.PI*2,u=(i+1)/segments*Math.PI*2;
        const x0=cx+Math.cos(t)*p.w/2,z0=cz+Math.sin(t)*p.d/2,x2=cx+Math.cos(u)*p.w/2,z2=cz+Math.sin(u)*p.d/2;
        const n0:V3=[Math.cos(t),0,Math.sin(t)],n1:V3=[Math.cos(u),0,Math.sin(u)];
        const l0=pos(x0,0,z0),l1=pos(x2,0,z2),h0=pos(x0,bodyHeight,z0),h1=pos(x2,bodyHeight,z2);
        const sideColor=p.kind==='capacitor-vertical'&&i>=6&&i<9?rgb('#737d87'):col;
        tri(out.solid,[l0,l1,h1],[n0,n1,n1],[[0,0],[1,0],[1,1]],sideColor);tri(out.solid,[l0,h1,h0],[n0,n1,n0],[[0,0],[1,1],[0,1]],sideColor);
        if(p.kind==='inductor-vertical')for(const level of [.28,.58,.82]){
          const rad=1.002,lo=h*level,hi=lo+h*.035,shade=rgb('#5b5d5e');
          const A=pos(cx+(x0-cx)*rad,lo,cz+(z0-cz)*rad),B=pos(cx+(x2-cx)*rad,lo,cz+(z2-cz)*rad);
          const C=pos(cx+(x2-cx)*rad,hi,cz+(z2-cz)*rad),D=pos(cx+(x0-cx)*rad,hi,cz+(z0-cz)*rad);
          quad(out.solid,A,B,C,D,n0,shade);
        }
        const n:V3=[0,1,0];
        if(p.kind==='led'){
          for(let j=0;j<8;j++){
            const v=j*Math.PI/16,q=(j+1)*Math.PI/16;
            const dome=(a:number,b:number):V3=>pos(cx+Math.cos(a)*Math.cos(b)*p.w/2,bodyHeight+Math.sin(b)*(h-bodyHeight),cz+Math.sin(a)*Math.cos(b)*p.d/2);
            const dn=(a:number,b:number):V3=>[Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)];
            const A=dome(t,v),B=dome(u,v),C=dome(u,q),D=dome(t,q),N=dn(t,v),M=dn(u,v),Q=dn(u,q),R=dn(t,q);
            tri(out.solid,[A,B,C],[N,M,Q],[[0,0],[1,0],[1,1]],col);tri(out.solid,[A,C,D],[N,Q,R],[[0,0],[1,1],[0,1]],col);
          }
        }else tri(top,[pos(cx,h,cz),h0,h1],[n,n,n],[uv(cx,cz),uv(x0,z0),uv(x2,z2)],tc);
      }
      if(p.finish==='metal-cap'){
        const n:V3=[0,1,0],metal=rgb('#aab4bc'),groove=rgb('#606a72'),level=h+.025;
        for(let i=0;i<segments;i++){
          const t=i*Math.PI*2/segments,u=(i+1)*Math.PI*2/segments;
          const a=pos(cx+Math.cos(t)*p.w*.41,level,cz+Math.sin(t)*p.d*.41);
          const b=pos(cx+Math.cos(u)*p.w*.41,level,cz+Math.sin(u)*p.d*.41);
          tri(out.solid,[pos(cx,level,cz),a,b],[n,n,n],[[0,0],[1,0],[1,1]],metal);
        }
        const dx=p.w*.29,dz=p.d*.29,th=Math.min(p.w,p.d)*.018,y=level+.012;
        quad(out.solid,pos(cx-dx,y,cz-th),pos(cx+dx,y,cz-th),pos(cx+dx,y,cz+th),pos(cx-dx,y,cz+th),n,groove);
        quad(out.solid,pos(cx-th,y,cz-dz),pos(cx+th,y,cz-dz),pos(cx+th,y,cz+dz),pos(cx-th,y,cz+dz),n,groove);
      }
    }
  }
  return out;
}
export function exportGlb(model:Model3D,scene:Scene,photo:HTMLCanvasElement,base:HTMLCanvasElement):Blob {
  const chunks:Uint8Array[]=[],views:Array<Record<string,number>>=[],accessors:Array<Record<string,unknown>>=[];
  let offset=0;
  const append=(bytes:Uint8Array,target?:number)=>{
    const pad=(4-offset%4)%4;if(pad){chunks.push(new Uint8Array(pad));offset+=pad;}
    const i=views.length;views.push({buffer:0,byteOffset:offset,byteLength:bytes.byteLength,...(target?{target}:{})});
    chunks.push(bytes);offset+=bytes.byteLength;return i;
  };
  const attribute=(values:number[],type:string,position=false)=>{
    const arr=new Float32Array(position?values.map(v=>v*.001):values),view=append(new Uint8Array(arr.buffer),34962);
    const size=type==='VEC2'?2:3,acc:Record<string,unknown>={bufferView:view,componentType:5126,count:arr.length/size,type};
    if(position){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){const j=i%3;min[j]=Math.min(min[j]!,arr[i]!);max[j]=Math.max(max[j]!,arr[i]!);}acc.min=min;acc.max=max;}
    accessors.push(acc);return accessors.length-1;
  };
  const images=[base,photo].map(c=>{
    const raw=atob(c.toDataURL('image/jpeg',.9).split(',')[1]!);const bytes=Uint8Array.from(raw,s=>s.charCodeAt(0));
    return {bufferView:append(bytes),mimeType:'image/jpeg'};
  });
  const primitives:Array<Record<string,unknown>>=[];
  [scene.solid,scene.base,scene.photo].forEach((m,material)=>{
    if(!m.positions.length)return;
    primitives.push({attributes:{POSITION:attribute(m.positions,'VEC3',true),NORMAL:attribute(m.normals,'VEC3'),TEXCOORD_0:attribute(m.uv,'VEC2'),COLOR_0:attribute(m.colors.map(v=>Math.pow(v,2.2)),'VEC3')},material,mode:4});
  });
  const json={asset:{version:'2.0',generator:'YVA Tools PCB 3D'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:model.name}],meshes:[{primitives}],
    materials:[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.72},doubleSided:true},
      {pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.9},doubleSided:true},
      {pbrMetallicRoughness:{baseColorTexture:{index:1},metallicFactor:0,roughnessFactor:.75},doubleSided:true}],
    textures:[{source:0},{source:1}],images,buffers:[{byteLength:Math.ceil(offset/4)*4}],bufferViews:views,accessors};
  const encoded=new TextEncoder().encode(JSON.stringify(json)),jsonLen=Math.ceil(encoded.length/4)*4,binLen=Math.ceil(offset/4)*4,total=12+8+jsonLen+8+binLen;
  const out=new Uint8Array(total),dv=new DataView(out.buffer);dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,total,true);
  dv.setUint32(12,jsonLen,true);dv.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jsonLen);out.set(encoded,20);
  const head=20+jsonLen;dv.setUint32(head,binLen,true);dv.setUint32(head+4,0x004e4942,true);let at=head+8;
  for(const chunk of chunks){out.set(chunk,at);at+=chunk.length;}
  return new Blob([out],{type:'model/gltf-binary'});
}
