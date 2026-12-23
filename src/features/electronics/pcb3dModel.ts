import { cleanBoardPixels } from './pcb3dClean';
import { isResistorSnapshot, type ResistorSnapshot } from './resistorLibrary';
export type Shape3D = 'box'|'cylinder'|'toroid';
export const componentKinds=['capacitor-vertical','capacitor-axial','capacitor-film','capacitor-ceramic','inductor-vertical','inductor-ring','inductor-box','transformer','diode','resistor','ic','ic-dip','ic-sop','connector','relay','varistor','transistor','led','other'] as const;
export type ComponentKind=typeof componentKinds[number];
export type Body3D = {id:string;label:string;shape:Shape3D;x:number;y:number;w:number;d:number;h:number;color:string;texture:boolean;origin:'auto'|'manual';finish?:'plain'|'metal-cap';review?:boolean;kind?:ComponentKind;value?:string;confidence?:number;orientation?:'vertical'|'horizontal';heightOverride?:boolean;resistor?:ResistorSnapshot};
export type Model3D = {version:1;renderVersion?:2|3;name:string;width:number;depth:number;photo:string;parts:Body3D[]};
export const empty3D=():Model3D=>({version:1,renderVersion:3,name:'PCB 3D',width:100,depth:140,photo:'',parts:[]});
export const clamp3=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function estimatedHeight(shape:Shape3D,w:number,d:number) {
  const short=Math.min(w,d);
  return shape==='cylinder'?clamp3(short*.42,1,8):shape==='toroid'?clamp3(short*.65,.6,8):clamp3(short*.25,.5,6);
}
// Older projects projected the entire photograph onto every component top.
export function upgrade3D(model:Model3D):Model3D {
  if(model.renderVersion===3)return model;
  return {...model,renderVersion:3,parts:model.parts.map(p=>{
    const legacy=String(p.shape)==='axial',shape:Shape3D=legacy?'box':p.shape;
    return {...p,shape,texture:false,review:legacy||!p.kind||p.kind==='other'||p.origin==='auto'||p.review,
      h:p.origin==='auto'?Math.min(p.h,estimatedHeight(shape,p.w,p.d)):p.h};
  })};
}
export function valid3D(v:unknown):v is Model3D {
  if(!v||typeof v!=='object')return false;const m=v as Model3D;
  const num=(n:number)=>typeof n==='number'&&Number.isFinite(n);
  return m.version===1&&(m.renderVersion===undefined||m.renderVersion===2||m.renderVersion===3)&&typeof m.name==='string'&&m.name.length<=120&&num(m.width)&&num(m.depth)&&m.width>=10&&m.depth>=10&&m.width<=1000&&m.depth<=1000&&
    typeof m.photo==='string'&&m.photo.length<6_000_000&&(!m.photo||/^data:image\/(jpeg|png|webp);base64,/i.test(m.photo))&&Array.isArray(m.parts)&&m.parts.length<=300&&
    m.parts.every(p=>p&&typeof p.id==='string'&&p.id.length<=60&&typeof p.label==='string'&&p.label.length<=80&&(m.renderVersion===3?['box','cylinder','toroid']:['box','cylinder','axial','toroid']).includes(p.shape)&&num(p.x)&&num(p.y)&&num(p.w)&&num(p.d)&&num(p.h)&&p.x>=0&&p.y>=0&&p.w>0&&p.d>0&&p.h>0&&p.h<=200&&p.x+p.w<=m.width+0.01&&p.y+p.d<=m.depth+0.01&&/^#[0-9a-f]{6}$/i.test(p.color)&&typeof p.texture==='boolean'&&(p.finish===undefined||p.finish==='plain'||p.finish==='metal-cap')&&(p.review===undefined||typeof p.review==='boolean')&&(p.kind===undefined||componentKinds.includes(p.kind))&&(p.value===undefined||typeof p.value==='string'&&p.value.length<=80)&&(p.confidence===undefined||num(p.confidence)&&p.confidence>=0&&p.confidence<=1)&&(p.orientation===undefined||['vertical','horizontal'].includes(p.orientation))&&(p.heightOverride===undefined||typeof p.heightOverride==='boolean')&&(p.resistor===undefined||p.kind==='resistor'&&isResistorSnapshot(p.resistor))&&['auto','manual'].includes(p.origin))&&new Set(m.parts.map(p=>p.id)).size===m.parts.length;
}
export function loadImage3D(src:string):Promise<HTMLImageElement> {
  return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('Não foi possível abrir a imagem.'));i.src=src;});
}
export function newBody(shape:Shape3D,x:number,y:number,w:number,d:number):Body3D {
  return {id:globalThis.crypto?.randomUUID?.()??`b-${Date.now()}-${Math.random().toString(36).slice(2)}`,label:shape==='cylinder'?'Componente cilíndrico':shape==='toroid'?'Componente toroidal':'Componente retangular',shape,x,y,w,d,h:shape==='cylinder'?Math.min(25,Math.max(w,d)*1.15):shape==='toroid'?Math.min(w,d):3,color:'#343a42',texture:true,origin:'manual'};
}
export function example3D():Model3D {
  const model=empty3D();model.name='Placa de exemplo';
  const specs:Array<[Shape3D,number,number,number,number,number,string,string]>=[
    ['cylinder',9,12,12,12,22,'#283240','C1'],['cylinder',28,15,9,9,15,'#344050','C2'],
    ['box',13,38,24,18,19,'#d3a42b','T1'],['box',52,13,30,7,9,'#e7dfc6','J1'],
    ['box',58,44,13,10,4,'#25282b','U1'],['cylinder',15,75,15,15,25,'#303842','C3'],
    ['box',42,82,18,9,5,'#292e34','U2'],['box',65,112,24,7,9,'#ddd5bd','J2'],
    ['box',73,67,6,3,2,'#41444a','D1']
  ];
  const kinds:ComponentKind[]=['capacitor-vertical','capacitor-vertical','transformer','connector','ic','capacitor-vertical','ic','connector','diode'];
  model.parts=specs.map(([shape,x,y,w,d,h,color,label],i)=>({...newBody(shape,x,y,w,d),h,color,label,kind:kinds[i]!,texture:false,finish:kinds[i]==='capacitor-vertical'?'metal-cap':'plain'}));
  const c=document.createElement('canvas');c.width=800;c.height=1120;const ctx=c.getContext('2d')!;ctx.scale(8,8);
  ctx.fillStyle='#287353';ctx.fillRect(0,0,100,140);ctx.strokeStyle='#3c8762';ctx.lineWidth=.55;
  for(let i=0;i<28;i++){const x=4+i*3.3,y=6+(i*17)%120;ctx.beginPath();ctx.moveTo(x,4);ctx.lineTo(x,y);ctx.lineTo(Math.min(97,x+8),y+8);ctx.stroke();}
  for(const p of model.parts){ctx.fillStyle=p.color;ctx.strokeStyle='#d0b66e';ctx.lineWidth=.5;
    if(p.shape==='cylinder'){ctx.beginPath();ctx.ellipse(p.x+p.w/2,p.y+p.d/2,p.w/2,p.d/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle='#aeb9bd';ctx.beginPath();ctx.ellipse(p.x+p.w/2,p.y+p.d/2,p.w*.38,p.d*.38,0,0,Math.PI*2);ctx.fill();}
    else{ctx.fillRect(p.x,p.y,p.w,p.d);ctx.strokeRect(p.x,p.y,p.w,p.d);}
    ctx.fillStyle='#eef2d8';ctx.font='2px sans-serif';ctx.fillText(p.label,p.x,p.y-1);
  }
  ctx.fillStyle='#dbe4cb';ctx.font='3px sans-serif';ctx.fillText('PCB 3D',7,136);model.photo=c.toDataURL('image/jpeg',.87);return model;
}
export function textures3D(model:Model3D,image:HTMLImageElement|null):{photo:HTMLCanvasElement;base:HTMLCanvasElement} {
  const photo=document.createElement('canvas'),s=image?Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)):1;
  const blankScale=1000/Math.max(model.width,model.depth);
  photo.width=image?Math.max(1,Math.round(image.naturalWidth*s)):Math.max(1,Math.round(model.width*blankScale));photo.height=image?Math.max(1,Math.round(image.naturalHeight*s)):Math.max(1,Math.round(model.depth*blankScale));
  const p=photo.getContext('2d')!;
  if(image)p.drawImage(image,0,0,photo.width,photo.height);
  else {p.fillStyle='#276c4d';p.fillRect(0,0,photo.width,photo.height);p.fillStyle='#c9a45a';
    for(const part of model.parts){const x=part.x/model.width*photo.width,y=part.y/model.depth*photo.height,w=part.w/model.width*photo.width,h=part.d/model.depth*photo.height;
      p.strokeStyle='#d3e1c5';p.lineWidth=2;p.strokeRect(x,y,w,h);}}
  const base=document.createElement('canvas');base.width=photo.width;base.height=photo.height;const b=base.getContext('2d')!;b.drawImage(photo,0,0);
  const pixels=b.getImageData(0,0,base.width,base.height);
  pixels.data.set(cleanBoardPixels(pixels.data,base.width,base.height,model));
  b.putImageData(pixels,0,0);
  return {photo,base};
}
