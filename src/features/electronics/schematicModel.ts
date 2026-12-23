export const componentKinds = ['resistor','capacitor','polarCap','inductor','diode','zener','led','source','battery','switch','fuse','crystal','pot','transistor','transistorNpn','transistorPnp','mosfet','mosfetN','mosfetP','opamp','relay','transformer','ic','ic8','ic14','ic16','ic20','ground','connector','connector4','testpoint','junction'] as const;
export type Kind = typeof componentKinds[number];
export type Point = { x: number; y: number };
export type Part = Point & { id: string; kind: Kind; value: string; rotation: number; resistor?: ResistorSnapshot };
export type Endpoint = Point | { part: string; pin: number };
export type Wire = { id: string; from: Endpoint; to: Endpoint };
export type Schematic = { version: 1; name: string; parts: Part[]; wires: Wire[] };
export const definitions: Record<Kind, { name: string; prefix: string; value: string; pins: Point[] }> = {
  resistor: { name: 'Resistor', prefix: 'R', value: '1 kΩ', pins: [{x:-2,y:0},{x:2,y:0}] },
  capacitor: { name: 'Capacitor', prefix: 'C', value: '100 nF', pins: [{x:-2,y:0},{x:2,y:0}] },
  polarCap: { name: 'Capacitor polarizado', prefix: 'C', value: '100 µF', pins: [{x:-2,y:0},{x:2,y:0}] },
  inductor: { name: 'Indutor', prefix: 'L', value: '10 mH', pins: [{x:-2,y:0},{x:2,y:0}] },
  diode: { name: 'Diodo', prefix: 'D', value: '1N4148', pins: [{x:-2,y:0},{x:2,y:0}] },
  zener: { name: 'Diodo Zener', prefix: 'D', value: '5,1 V', pins: [{x:-2,y:0},{x:2,y:0}] },
  led: { name: 'LED', prefix: 'LED', value: 'Vermelho', pins: [{x:-2,y:0},{x:2,y:0}] },
  source: { name: 'Fonte CC', prefix: 'V', value: '5 V', pins: [{x:-2,y:0},{x:2,y:0}] },
  battery: { name: 'Bateria', prefix: 'BT', value: '9 V', pins: [{x:-2,y:0},{x:2,y:0}] },
  switch: { name: 'Chave', prefix: 'SW', value: 'Aberta', pins: [{x:-2,y:0},{x:2,y:0}] },
  fuse: { name: 'Fusível', prefix: 'F', value: '1 A', pins: [{x:-2,y:0},{x:2,y:0}] },
  crystal: { name: 'Cristal', prefix: 'Y', value: '16 MHz', pins: [{x:-2,y:0},{x:2,y:0}] },
  pot: { name: 'Potenciômetro', prefix: 'RV', value: '10 kΩ', pins: [{x:-2,y:0},{x:2,y:0},{x:0,y:2}] },
  transistor: { name: 'Transistor BJT', prefix: 'Q', value: '2N3904 · NPN', pins: [{x:-2,y:0},{x:2,y:-1},{x:2,y:1}] },
  transistorNpn: { name: 'BJT NPN', prefix: 'Q', value: '2N3904', pins: [{x:-2,y:0},{x:2,y:-1},{x:2,y:1}] },
  transistorPnp: { name: 'BJT PNP', prefix: 'Q', value: '2N3906', pins: [{x:-2,y:0},{x:2,y:-1},{x:2,y:1}] },
  mosfet: { name: 'MOSFET', prefix: 'Q', value: 'IRLZ44N · canal N', pins: [{x:-2,y:0},{x:2,y:-1},{x:2,y:1}] },
  mosfetN: { name: 'MOSFET canal N', prefix: 'Q', value: 'IRLZ44N', pins: [{x:-2,y:0},{x:2,y:-1},{x:2,y:1}] },
  mosfetP: { name: 'MOSFET canal P', prefix: 'Q', value: 'IRF9540', pins: [{x:-2,y:0},{x:2,y:-1},{x:2,y:1}] },
  opamp: { name: 'Amplificador operacional', prefix: 'U', value: 'Op-amp', pins: [{x:-2,y:-1},{x:-2,y:1},{x:2,y:0},{x:0,y:-2},{x:0,y:2}] },
  relay: { name: 'Relé', prefix: 'K', value: '5 V', pins: [{x:-2,y:-1},{x:-2,y:1},{x:2,y:-1},{x:2,y:1}] },
  transformer: { name: 'Transformador', prefix: 'T', value: '1:1', pins: [{x:-2,y:-1},{x:-2,y:1},{x:2,y:-1},{x:2,y:1}] },
  ic: { name: 'Circuito integrado', prefix: 'U', value: 'CI', pins: [{x:-2,y:-1},{x:-2,y:1},{x:2,y:-1},{x:2,y:1}] },
  ic8: { name: 'CI de 8 pinos', prefix: 'U', value: 'CI', pins: [-3,-1,1,3].map(y => ({x:-2,y})).concat([-3,-1,1,3].map(y => ({x:2,y}))) },
  ic14: { name: 'CI de 14 pinos', prefix: 'U', value: 'CI', pins: [-3,-2,-1,0,1,2,3].map(y => ({x:-2,y})).concat([-3,-2,-1,0,1,2,3].map(y => ({x:2,y}))) },
  ic16: { name: 'CI de 16 pinos', prefix: 'U', value: 'CI', pins: [-3,-2,-1,0,1,2,3,4].map(y => ({x:-2,y})).concat([-3,-2,-1,0,1,2,3,4].map(y => ({x:2,y}))) },
  ic20: { name: 'CI de 20 pinos', prefix: 'U', value: 'CI', pins: Array.from({length:10},(_,i) => ({x:-2,y:i-5})).concat(Array.from({length:10},(_,i) => ({x:2,y:i-5}))) },
  ground: { name: 'Terra', prefix: 'GND', value: '', pins: [{x:0,y:-1}] },
  connector: { name: 'Conector', prefix: 'J', value: '2 pinos', pins: [{x:-2,y:-1},{x:-2,y:1}] },
  connector4: { name: 'Conector 4 pinos', prefix: 'J', value: '4 pinos', pins: [{x:-2,y:-2},{x:-2,y:-1},{x:-2,y:1},{x:-2,y:2}] },
  testpoint: { name: 'Ponto de teste', prefix: 'TP', value: '', pins: [{x:0,y:0}] },
  junction: { name: 'Junção', prefix: 'N', value: '', pins: [{x:0,y:0}] },
};
export const GRID = 20;
export const WIDTH = 48;
export const HEIGHT = 30;
export function pinNumber(kind: Kind, index: number): number {
  if (['ic','ic8','ic14','ic16','ic20'].includes(kind)) {
    const count = definitions[kind].pins.length;
    return index < count / 2 ? index + 1 : count - (index - count / 2);
  }
  return index + 1;
}
export function pinPosition(part: Part, pin: number): Point {
  const p = definitions[part.kind].pins[pin] ?? {x:0,y:0};
  let x = p.x, y = p.y;
  for (let i = 0; i < part.rotation; i++) [x,y] = [-y,x];
  return { x: part.x + x, y: part.y + y };
}
export function resolveEndpoint(endpoint: Endpoint, parts: Part[]): Point | null {
  if ('part' in endpoint) {
    const part = parts.find(p => p.id === endpoint.part);
    return part && definitions[part.kind].pins[endpoint.pin] ? pinPosition(part, endpoint.pin) : null;
  }
  return endpoint;
}
export function wirePath(a: Point, b: Point): string {
  return a.y === b.y ? `M ${a.x * GRID} ${a.y * GRID} H ${b.x * GRID}` : `M ${a.x * GRID} ${a.y * GRID} V ${b.y * GRID} H ${b.x * GRID}`;
}
export function normalizeWires(wires: Wire[], parts: Part[]): Wire[] {
  let result=wires.filter(w=>{const a=resolveEndpoint(w.from,parts),b=resolveEndpoint(w.to,parts);return !!a&&!!b&&(a.x!==b.x||a.y!==b.y);});
  let changed=true;
  while(changed){changed=false;outer:for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++){
    const a=result[i]!,b=result[j]!,aa=resolveEndpoint(a.from,parts)!,ab=resolveEndpoint(a.to,parts)!,ba=resolveEndpoint(b.from,parts)!,bb=resolveEndpoint(b.to,parts)!;
    const candidates:Array<[Point,Endpoint,Point,Endpoint]>=[[ab,a.to,ba,b.from],[ab,a.to,bb,b.to],[aa,a.from,ba,b.from],[aa,a.from,bb,b.to]];
    const shared=candidates.find(([p,,,q])=>{const rp=resolveEndpoint(p,parts)!,rq=resolveEndpoint(q,parts)!;return rp.x===rq.x&&rp.y===rq.y;});
    if(!shared)continue;const [joint,ja,,jbEnd]=shared;
    const degree=result.reduce((n,w)=>n+([w.from,w.to].filter(e=>{const p=resolveEndpoint(e,parts)!;return p.x===joint.x&&p.y===joint.y;}).length),0);
    const otherA=sameEndpoint(ja,a.from)?ab:aa,otherB=sameEndpoint(jbEnd,b.from)?bb:ba;
    const horizontal=otherA.y===joint.y&&otherB.y===joint.y&&aa.y===ab.y&&ba.y===bb.y;
    const vertical=otherA.x===joint.x&&otherB.x===joint.x&&aa.x===ab.x&&ba.x===bb.x;
    if(degree!==2||(!horizontal&&!vertical))continue;
    const outerA=sameEndpoint(ja,a.from)?a.to:a.from,outerB=sameEndpoint(jbEnd,b.from)?b.to:b.from;
    result=[...result.filter((_,k)=>k!==i&&k!==j),{id:a.id,from:outerA,to:outerB}];changed=true;break outer;
  }}
  return result;
}
function sameEndpoint(a:Endpoint,b:Endpoint):boolean{return 'part' in a&&'part' in b?a.part===b.part&&a.pin===b.pin:!('part' in a)&&!('part' in b)&&a.x===b.x&&a.y===b.y;}
export function makePart(kind: Kind, x: number, y: number, parts: Part[]): Part {
  const def = definitions[kind];
  let n = 1;
  while (parts.some(p => p.id === `${def.prefix}${n}`)) n++;
  return { id: `${def.prefix}${n}`, kind, x, y, rotation: 0, value: def.value };
}
export function makeId(): string { return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
export function blankSchematic(): Schematic { return { version: 1, name: 'Meu esquema', parts: [], wires: [] }; }
export function exampleSchematic(): Schematic {
  return { version: 1, name: 'Divisor de tensão', parts: [
    { id:'V1',kind:'source',x:9,y:13,rotation:1,value:'5 V' },
    { id:'R1',kind:'resistor',x:23,y:8,rotation:0,value:'1 kΩ' },
    { id:'R2',kind:'resistor',x:33,y:18,rotation:1,value:'1 kΩ' },
    { id:'GND1',kind:'ground',x:20,y:24,rotation:0,value:'' },
  ], wires: [
    {id:'w1',from:{part:'V1',pin:0},to:{part:'R1',pin:0}},
    {id:'w2',from:{part:'R1',pin:1},to:{part:'R2',pin:0}},
    {id:'w3',from:{part:'R2',pin:1},to:{part:'GND1',pin:0}},
    {id:'w4',from:{part:'V1',pin:1},to:{part:'GND1',pin:0}},
  ] };
}
export type TemplateKind = 'divider' | 'led' | 'rc' | 'zener' | '555';
export function templateSchematic(kind: TemplateKind): Schematic {
  if (kind === 'divider') return exampleSchematic();
  if (kind === 'zener') return {version:1,name:'Regulador Zener',parts:[
    {id:'V1',kind:'source',x:8,y:13,rotation:1,value:'9 V'},
    {id:'R1',kind:'resistor',x:20,y:8,rotation:0,value:'330 Ω'},
    {id:'D1',kind:'zener',x:29,y:17,rotation:3,value:'5,1 V'},
    {id:'R2',kind:'resistor',x:39,y:17,rotation:1,value:'1 kΩ'},
    {id:'GND1',kind:'ground',x:23,y:26,rotation:0,value:''}
  ],wires:[
    {id:'w1',from:{part:'V1',pin:0},to:{part:'R1',pin:0}},
    {id:'w2',from:{part:'R1',pin:1},to:{part:'D1',pin:1}},
    {id:'w3',from:{part:'D1',pin:1},to:{part:'R2',pin:0}},
    {id:'w4',from:{part:'D1',pin:0},to:{part:'GND1',pin:0}},
    {id:'w5',from:{part:'R2',pin:1},to:{part:'GND1',pin:0}},
    {id:'w6',from:{part:'V1',pin:1},to:{part:'GND1',pin:0}}
  ]};
  if (kind === '555') return {version:1,name:'Temporizador 555 astável',parts:[
    {id:'V1',kind:'source',x:6,y:13,rotation:1,value:'5 V'},
    {id:'R1',kind:'resistor',x:14,y:7,rotation:1,value:'1 kΩ'},
    {id:'R2',kind:'resistor',x:14,y:15,rotation:1,value:'10 kΩ'},
    {id:'C1',kind:'capacitor',x:14,y:23,rotation:1,value:'100 nF'},
    {id:'U1',kind:'ic8',x:29,y:14,rotation:0,value:'NE555'},
    {id:'C2',kind:'capacitor',x:40,y:23,rotation:1,value:'10 nF'},
    {id:'TP1',kind:'testpoint',x:41,y:12,rotation:0,value:''},
    {id:'GND1',kind:'ground',x:25,y:28,rotation:0,value:''}
  ],wires:[
    {id:'w1',from:{part:'V1',pin:0},to:{part:'R1',pin:0}},
    {id:'w2',from:{part:'R1',pin:1},to:{part:'R2',pin:0}},
    {id:'w3',from:{part:'R1',pin:1},to:{part:'U1',pin:5}},
    {id:'w4',from:{part:'R2',pin:1},to:{part:'C1',pin:0}},
    {id:'w5',from:{part:'R2',pin:1},to:{part:'U1',pin:1}},
    {id:'w6',from:{part:'U1',pin:1},to:{part:'U1',pin:6}},
    {id:'w7',from:{part:'V1',pin:0},to:{part:'U1',pin:4}},
    {id:'w8',from:{part:'U1',pin:4},to:{part:'U1',pin:3}},
    {id:'w9',from:{part:'U1',pin:0},to:{part:'GND1',pin:0}},
    {id:'w10',from:{part:'V1',pin:1},to:{part:'GND1',pin:0}},
    {id:'w11',from:{part:'C1',pin:1},to:{part:'GND1',pin:0}},
    {id:'w12',from:{part:'U1',pin:7},to:{part:'C2',pin:0}},
    {id:'w13',from:{part:'C2',pin:1},to:{part:'GND1',pin:0}},
    {id:'w14',from:{part:'U1',pin:2},to:{part:'TP1',pin:0}}
  ]};
  if (kind === 'led') return { version:1, name:'LED com resistor', parts:[
    {id:'V1',kind:'source',x:9,y:14,rotation:1,value:'5 V'},
    {id:'R1',kind:'resistor',x:23,y:9,rotation:0,value:'150 Ω'},
    {id:'LED1',kind:'led',x:34,y:16,rotation:1,value:'Vermelho'},
    {id:'GND1',kind:'ground',x:21,y:25,rotation:0,value:''},
  ], wires:[
    {id:'w1',from:{part:'V1',pin:0},to:{part:'R1',pin:0}},
    {id:'w2',from:{part:'R1',pin:1},to:{part:'LED1',pin:0}},
    {id:'w3',from:{part:'LED1',pin:1},to:{part:'GND1',pin:0}},
    {id:'w4',from:{part:'V1',pin:1},to:{part:'GND1',pin:0}},
  ]};
  return { version:1, name:'Filtro RC', parts:[
    {id:'V1',kind:'source',x:9,y:14,rotation:1,value:'5 V'},
    {id:'R1',kind:'resistor',x:23,y:9,rotation:0,value:'10 kΩ'},
    {id:'C1',kind:'capacitor',x:34,y:16,rotation:1,value:'100 nF'},
    {id:'GND1',kind:'ground',x:21,y:25,rotation:0,value:''},
  ], wires:[
    {id:'w1',from:{part:'V1',pin:0},to:{part:'R1',pin:0}},
    {id:'w2',from:{part:'R1',pin:1},to:{part:'C1',pin:0}},
    {id:'w3',from:{part:'C1',pin:1},to:{part:'GND1',pin:0}},
    {id:'w4',from:{part:'V1',pin:1},to:{part:'GND1',pin:0}},
  ]};
}
export function removePart(doc: Schematic, id: string): Schematic {
  const attached = (e: Endpoint) => 'part' in e && e.part === id;
  return { ...doc, parts: doc.parts.filter(p => p.id !== id), wires: doc.wires.filter(w => !attached(w.from) && !attached(w.to)) };
}
export function isSchematic(value: unknown): value is Schematic {
  if (!value || typeof value !== 'object') return false;
  const d = value as Schematic;
  if (d.version !== 1 || typeof d.name !== 'string' || d.name.length > 120 || !Array.isArray(d.parts) || !Array.isArray(d.wires) || d.parts.length > 500 || d.wires.length > 1500) return false;
  const point = (p: Point) => !!p && Number.isSafeInteger(p.x) && Number.isSafeInteger(p.y);
  if (!d.parts.every(p => p && typeof p.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(p.id) && componentKinds.includes(p.kind) && point(p) && typeof p.value === 'string' && p.value.length <= 80 && Number.isInteger(p.rotation) && p.rotation >= 0 && p.rotation <= 3 && (p.resistor===undefined || p.kind==='resistor'&&isResistorSnapshot(p.resistor)))) return false;
  if (new Set(d.parts.map(p => p.id)).size !== d.parts.length) return false;
  const endpoint = (e: Endpoint) => !!e && typeof e === 'object' && (('part' in e) ? typeof e.part === 'string' && Number.isInteger(e.pin) && e.pin >= 0 && !!d.parts.find(p => p.id === e.part && e.pin < definitions[p.kind].pins.length) : point(e));
  return d.wires.every(w => w && typeof w.id === 'string' && w.id.length <= 80 && endpoint(w.from) && endpoint(w.to)) && new Set(d.wires.map(w => w.id)).size === d.wires.length;
}
export function unconnectedPins(doc: Schematic): string[] {
  const connected = new Set<string>();
  for (const wire of doc.wires) for (const e of [wire.from, wire.to]) {
    if ('part' in e) connected.add(`${e.part}:${e.pin}`);
    else for (const p of doc.parts) definitions[p.kind].pins.forEach((_, i) => {
      const at = pinPosition(p, i);
      if (at.x === e.x && at.y === e.y) connected.add(`${p.id}:${i}`);
    });
  }
  return doc.parts.filter(p => p.kind !== 'junction' && p.kind !== 'ground').flatMap(p => definitions[p.kind].pins.flatMap((_,i) => connected.has(`${p.id}:${i}`) ? [] : [`${p.id} · pino ${pinNumber(p.kind,i)}`]));
}
export function unconnectedPinPoints(doc:Schematic):Array<{id:string;label:string;point:Point}>{
  const connected=new Set<string>();for(const w of doc.wires)for(const e of [w.from,w.to])if('part'in e)connected.add(`${e.part}:${e.pin}`);else for(const p of doc.parts)definitions[p.kind].pins.forEach((_,i)=>{const at=pinPosition(p,i);if(at.x===e.x&&at.y===e.y)connected.add(`${p.id}:${i}`);});
  return doc.parts.filter(p=>!['junction','ground'].includes(p.kind)).flatMap(p=>definitions[p.kind].pins.flatMap((_,i)=>connected.has(`${p.id}:${i}`)?[]:[{id:`${p.id}:${i}`,label:`${p.id} · pino ${pinNumber(p.kind,i)}`,point:pinPosition(p,i)}]));
}
import { isResistorSnapshot, type ResistorSnapshot } from './resistorLibrary';
