import { clamp3, newBody, type Body3D, type ComponentKind, type Shape3D } from './pcb3dModel';

export const kindLabels:Record<ComponentKind,string>={
  'capacitor-vertical':'Capacitor eletrolítico radial','capacitor-axial':'Capacitor axial',
  'capacitor-film':'Capacitor de filme','capacitor-ceramic':'Capacitor cerâmico de disco',
  'inductor-vertical':'Indutor radial','inductor-ring':'Indutor toroidal','inductor-box':'Indutor de bloco',
  transformer:'Transformador',diode:'Diodo axial',resistor:'Resistor axial',ic:'Circuito integrado',
  'ic-dip':'CI DIP','ic-sop':'CI SOP',connector:'Conector',relay:'Relé',varistor:'Varistor de disco',
  transistor:'Transistor',led:'LED',other:'Não identificado'
};
export const kindColors:Record<ComponentKind,string>={
  'capacitor-vertical':'#384450','capacitor-axial':'#3670a0','capacitor-film':'#3878a1','capacitor-ceramic':'#357da2',
  'inductor-vertical':'#444348','inductor-ring':'#aa743d','inductor-box':'#51483d',transformer:'#b68d28',
  diode:'#38383a',resistor:'#b49b72',ic:'#30343a','ic-dip':'#30343a','ic-sop':'#30343a',
  connector:'#d8cfb6',relay:'#42464b',varistor:'#387a90',transistor:'#30343a',led:'#ad3931',other:'#59616a'
};
// Estimates for a single top view. Height = shortest footprint dimension * ratio,
// bounded in millimetres. These are visual defaults, editable in the inspector.
export const dimensionRules:Record<ComponentKind,{ratio:number;min:number;max:number}>={
  'capacitor-vertical':{ratio:1.7,min:2,max:60},'capacitor-axial':{ratio:.85,min:1,max:20},
  'capacitor-film':{ratio:1.15,min:2,max:35},'capacitor-ceramic':{ratio:1.25,min:2,max:25},
  'inductor-vertical':{ratio:1.1,min:2,max:40},'inductor-ring':{ratio:.55,min:2,max:35},
  'inductor-box':{ratio:.65,min:1,max:30},transformer:{ratio:.85,min:4,max:65},
  diode:{ratio:.8,min:.7,max:12},resistor:{ratio:.85,min:.7,max:15},
  ic:{ratio:.22,min:.7,max:8},'ic-dip':{ratio:.32,min:1,max:10},'ic-sop':{ratio:.18,min:.5,max:4},
  connector:{ratio:.8,min:2,max:35},relay:{ratio:.85,min:4,max:45},varistor:{ratio:1.2,min:2,max:25},
  transistor:{ratio:.65,min:1,max:22},led:{ratio:1.25,min:1,max:15},other:{ratio:.3,min:.5,max:10}
};
export function shapeForKind(kind:ComponentKind):Shape3D {
  if(kind==='inductor-ring')return 'toroid';
  if(['capacitor-vertical','inductor-vertical','led'].includes(kind))return 'cylinder';
  return 'box';
}
export function heightFor(kind:ComponentKind,w:number,d:number) {
  const rule=dimensionRules[kind];return clamp3(Math.min(w,d)*rule.ratio,rule.min,rule.max);
}
export function makeTypedBody(kind:ComponentKind,x:number,y:number,w:number,d:number):Body3D {
  return {...newBody(shapeForKind(kind),x,y,w,d),kind,label:kindLabels[kind],color:kindColors[kind],
    texture:false,h:heightFor(kind,w,d),orientation:['capacitor-axial','diode','resistor'].includes(kind)?'horizontal':'vertical',
    finish:kind==='capacitor-vertical'?'metal-cap':'plain'};
}
export function generateTypedParts(parts:Body3D[]):Body3D[] {
  return parts.map(p=>p.review&&p.kind&&p.kind!=='other'?{...p,shape:shapeForKind(p.kind),texture:false,review:false}:p);
}
