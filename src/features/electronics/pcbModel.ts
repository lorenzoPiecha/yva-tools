import { definitions, pinNumber, pinPosition, resolveEndpoint, type Kind, type Schematic } from './schematicModel';
export type XY = { x:number; y:number };
export type Side = 'top' | 'bottom';
export type Pad = XY & { number:number; w:number; h:number; drill:number };
export type FootprintDef = { name:string; pads:Pad[]; w:number; h:number; through:boolean };
const pad = (number:number,x:number,y:number,w=1.8,h=w,drill=0.9): Pad => ({number,x,y,w,h,drill});
const dip = (n:number): FootprintDef => {
  const half=n/2, pitch=2.54, span=(half-1)*pitch;
  return {name:`DIP-${n} · 7,62 mm`,through:true,w:8.5,h:span+2.5,pads:[
    ...Array.from({length:half},(_,i)=>pad(i+1,-3.81,-span/2+i*pitch)),
    ...Array.from({length:half},(_,i)=>pad(half+i+1,3.81,span/2-i*pitch))
  ]};
};
const inline = (name:string,n:number,pitch:number): FootprintDef => ({name,through:true,w:n*pitch,h:4,pads:Array.from({length:n},(_,i)=>pad(i+1,(i-(n-1)/2)*pitch,0))});
const soic = (n:number):FootprintDef => {
  const half=n/2,pitch=1.27,span=(half-1)*pitch;
  return {name:`SOIC-${n} · genérico`,through:false,w:4,h:span+1.8,pads:[
    ...Array.from({length:half},(_,i)=>pad(i+1,-2.7,-span/2+i*pitch,1.6,.65,0)),
    ...Array.from({length:half},(_,i)=>pad(half+i+1,2.7,span/2-i*pitch,1.6,.65,0))
  ]};
};
export const footprints: Record<string,FootprintDef> = {
  axial: {name:'Resistor / diodo axial 7,62 mm',through:true,w:6.5,h:2.5,pads:[pad(1,-3.81,0),pad(2,3.81,0)]},
  radial: {name:'Capacitor radial 2,5 mm',through:true,w:5,h:5,pads:[pad(1,-1.25,0),pad(2,1.25,0)]},
  led5: {name:'LED 5 mm · passo 2,54',through:true,w:5,h:5,pads:[pad(1,-1.27,0),pad(2,1.27,0)]},
  smd0805: {name:'SMD 0805',through:false,w:2,h:1.25,pads:[pad(1,-0.95,0,1,1.4,0),pad(2,0.95,0,1,1.4,0)]},
  smd0402: {name:'SMD 0402',through:false,w:1,h:.5,pads:[pad(1,-.5,0,.6,.6,0),pad(2,.5,0,.6,.6,0)]},
  smd0603: {name:'SMD 0603',through:false,w:1.6,h:.8,pads:[pad(1,-.8,0,.8,.9,0),pad(2,.8,0,.8,.9,0)]},
  smd1206: {name:'SMD 1206',through:false,w:3.2,h:1.6,pads:[pad(1,-1.5,0,1.2,1.8,0),pad(2,1.5,0,1.2,1.8,0)]},
  padSmd: {name:'Pad SMD individual · 1,5 mm',through:false,w:1.5,h:1.5,pads:[pad(1,0,0,1.5,1.5,0)]},
  sot23: {name:'SOT-23 · 3 pinos',through:false,w:2.9,h:1.3,pads:[pad(1,-.95,-1,1,.7,0),pad(2,-.95,1,1,.7,0),pad(3,.95,0,1,.7,0)]},
  sot223: {name:'SOT-223 · genérico',through:false,w:6.5,h:3.5,pads:[pad(1,-2.3,-2.8,1.1,2,0),pad(2,0,-2.8,1.1,2,0),pad(3,2.3,-2.8,1.1,2,0),pad(4,0,2.8,3.5,2,0)]},
  soic8: soic(8), soic14: soic(14), soic16: soic(16),
  to92: inline('TO-92 · genérico',3,1.27),
  to220: inline('TO-220 · genérico',3,2.54),
  header2: inline('Conector 2 · 2,54 mm',2,2.54),
  header3: inline('Conector 3 · 2,54 mm',3,2.54),
  header4: inline('Conector 4 · 2,54 mm',4,2.54),
  header5: inline('Conector 5 · 2,54 mm',5,2.54),
  terminal2: inline('Borne 2 · 5,08 mm',2,5.08),
  terminal3: inline('Borne 3 · 5,08 mm',3,5.08),
  dip8: dip(8), dip14: dip(14), dip16: dip(16), dip20: dip(20),
  via: {name:'Via / ponto de teste',through:true,w:1.8,h:1.8,pads:[pad(1,0,0,1.8,1.8,0.8)]},
};
export type Placed = XY & {id:string; footprint:string; value:string; rotation:number; side:Side; nets:Record<string,string>};
export type Trace = {id:string; side:Side; width:number; net:string; points:XY[]};
export type Board = {version:1; name:string; width:number; height:number; outline:XY[]; photos:Partial<Record<Side,string>>; parts:Placed[]; traces:Trace[]};
export const rectangle = (w:number,h:number): XY[] => [{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];
export const blankBoard = (): Board => ({version:1,name:'Minha PCB',width:100,height:70,outline:rectangle(100,70),photos:{},parts:[],traces:[]});
export function rotatePoint(p:XY,rotation:number): XY {
  let {x,y}=p; for (let i=0;i<rotation;i++) [x,y]=[-y,x]; return {x,y};
}
export function padPosition(part:Placed,p:Pad): XY {
  const q=rotatePoint({x:part.side === 'bottom' && !footprints[part.footprint]!.through ? -p.x : p.x,y:p.y},part.rotation);
  return {x:part.x+q.x,y:part.y+q.y};
}
export function visibleOn(part:Placed,side:Side) { return footprints[part.footprint]!.through || part.side===side; }
export function makeBoardId() { return globalThis.crypto?.randomUUID?.() ?? `p-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
export function makePlaced(footprint:string,x:number,y:number,side:Side,parts:Placed[]): Placed {
  const prefix=footprint==='via' ? 'V' : 'P'; let n=1; while(parts.some(p=>p.id===`${prefix}${n}`)) n++;
  return {id:`${prefix}${n}`,footprint,x,y,side,value:footprints[footprint]!.name,rotation:0,nets:{}};
}
export function schematicFootprint(kind:Kind): string {
  const map: Partial<Record<Kind,string>> = {resistor:'axial',diode:'axial',zener:'axial',fuse:'axial',inductor:'axial',capacitor:'radial',polarCap:'radial',led:'led5',transistor:'to92',mosfet:'to220',pot:'header3',opamp:'header5',ic:'header4',ic8:'dip8',ic14:'dip14',ic16:'dip16',ic20:'dip20',connector:'header2',connector4:'header4',relay:'header4',transformer:'header4',crystal:'axial',switch:'header2',source:'header2',battery:'header2',testpoint:'via'};
  return map[kind] ?? 'via';
}
export function boardFromSchematic(doc:Schematic): Board {
  const logical=doc.parts.filter(p=>!['ground','junction'].includes(p.kind));
  if(logical.length>200) throw new Error('Máximo de 200 componentes por importação.');
  const parent=new Map<string,string>();
  const key=(p:XY)=>`${p.x},${p.y}`;
  const root=(k:string):string=>{const p=parent.get(k); if(!p || p===k){parent.set(k,k);return k;} const r=root(p);parent.set(k,r);return r;};
  const join=(a:string,b:string)=>{const x=root(a),y=root(b);if(x!==y) parent.set(x,y);};
  for(const w of doc.wires){const a=resolveEndpoint(w.from,doc.parts),b=resolveEndpoint(w.to,doc.parts);if(a&&b)join(key(a),key(b));}
  const grounds=new Set(doc.parts.filter(p=>p.kind==='ground').map(p=>root(key(pinPosition(p,0)))));
  const netNames=new Map<string,string>(); let n=1;
  const name=(k:string)=>{const r=root(k);if(grounds.has(r))return 'GND';if(!netNames.has(r))netNames.set(r,`N${n++}`);return netNames.get(r)!;};
  const cols=8, rows=Math.ceil(logical.length/cols), width=Math.max(100,cols*15+10), height=Math.max(70,rows*20+10);
  const parts:Placed[]=logical.map((p,i)=>{
    const fp=schematicFootprint(p.kind), nets:Record<string,string>={};
    definitions[p.kind].pins.forEach((_,j)=>{
      const k=key(pinPosition(p,j));
      // Only assign a net when this pin participates in a wire.
      const linked=doc.wires.some(w=>[w.from,w.to].some(e=>{const q=resolveEndpoint(e,doc.parts);return q&&key(q)===k;}));
      if(linked && footprints[fp]!.pads.some(a=>a.number===pinNumber(p.kind,j))) nets[String(pinNumber(p.kind,j))]=name(k);
    });
    return {id:p.id,footprint:fp,value:p.value,x:12+(i%cols)*15,y:12+Math.floor(i/cols)*20,rotation:0,side:'top',nets};
  });
  return {...blankBoard(),name:doc.name,width,height,outline:rectangle(width,height),parts};
}
export function isBoard(input:unknown):input is Board {
  if(!input||typeof input!=='object')return false;
  const b=input as Board, finite=(n:number)=>Number.isFinite(n);
  if(b.version!==1||typeof b.name!=='string'||b.name.length>120||!finite(b.width)||!finite(b.height)||b.width<10||b.height<10||b.width>1000||b.height>1000||!Array.isArray(b.outline)||b.outline.length<3||b.outline.length>200||!Array.isArray(b.parts)||b.parts.length>500||!Array.isArray(b.traces)||b.traces.length>3000||!b.photos||typeof b.photos!=='object')return false;
  const point=(p:XY)=>!!p&&finite(p.x)&&finite(p.y)&&p.x>=0&&p.y>=0&&p.x<=b.width&&p.y<=b.height;
  const photo=(s:unknown)=>s===undefined||(typeof s==='string'&&s.length<5_000_000&&/^data:image\/(jpeg|png|webp);base64,/i.test(s));
  if(!b.outline.every(point)||!photo(b.photos.top)||!photo(b.photos.bottom))return false;
  if(!b.parts.every(p=>p&&point(p)&&typeof p.id==='string'&&p.id.length<=40&&Object.prototype.hasOwnProperty.call(footprints,p.footprint)&&typeof p.value==='string'&&p.value.length<=80&&Number.isInteger(p.rotation)&&p.rotation>=0&&p.rotation<4&&['top','bottom'].includes(p.side)&&p.nets&&typeof p.nets==='object'&&Object.values(p.nets).every(n=>typeof n==='string'&&n.length<=40)))return false;
  return new Set(b.parts.map(p=>p.id)).size===b.parts.length&&b.traces.every(t=>t&&typeof t.id==='string'&&['top','bottom'].includes(t.side)&&finite(t.width)&&t.width>=0.1&&t.width<=5&&typeof t.net==='string'&&t.net.length<=40&&Array.isArray(t.points)&&t.points.length>=2&&t.points.length<=2000&&t.points.every(point));
}
