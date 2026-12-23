import { footprints, padPosition, visibleOn, type Board } from './pcbModel';
import { clamp3, type ComponentKind, type Model3D } from './pcb3dModel';
import { makeTypedBody } from './pcb3dComponents';
export function modelFromBoard(board:Board):Model3D {
  const canvas=document.createElement('canvas'),scale=Math.min(10,1600/Math.max(board.width,board.height));
  canvas.width=Math.max(1,Math.round(board.width*scale));canvas.height=Math.max(1,Math.round(board.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas indisponível.');
  ctx.scale(scale,scale);ctx.fillStyle='#276c4d';ctx.fillRect(0,0,board.width,board.height);
  ctx.strokeStyle='#c9984e';ctx.lineCap='round';ctx.lineJoin='round';
  for(const t of board.traces.filter(t=>t.side==='top')){ctx.lineWidth=t.width;ctx.beginPath();t.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();}
  for(const p of board.parts.filter(p=>visibleOn(p,'top'))){
    for(const pad of footprints[p.footprint]!.pads){const at=padPosition(p,pad);ctx.fillStyle='#d2a255';ctx.beginPath();ctx.arc(at.x,at.y,Math.max(pad.w,pad.h)/2,0,Math.PI*2);ctx.fill();
      if(pad.drill){ctx.fillStyle='#1c4032';ctx.beginPath();ctx.arc(at.x,at.y,pad.drill/2,0,Math.PI*2);ctx.fill();}}
  }
  const photo=board.photos.top||canvas.toDataURL('image/jpeg',.86);
  const parts=board.parts.filter(p=>p.side==='top'&&p.footprint!=='via'&&p.footprint!=='padSmd').slice(0,300).flatMap(p=>{
    const fp=footprints[p.footprint]!;let w=fp.w,d=fp.h;if(p.rotation%2)[w,d]=[d,w];
    w=Math.min(w,board.width);d=Math.min(d,board.height);
    const kind:ComponentKind=p.footprint==='radial'?'capacitor-vertical':p.footprint==='led5'?'led':
      p.footprint.startsWith('dip')||p.footprint.startsWith('soic')?'ic':
      p.footprint.startsWith('header')||p.footprint.startsWith('terminal')?'connector':
      ['to92','to220','sot23','sot223'].includes(p.footprint)?'transistor':'other';
    const body=makeTypedBody(kind,clamp3(p.x-w/2,0,board.width-w),clamp3(p.y-d/2,0,board.height-d),w,d);
    body.label=p.id;body.origin='manual';body.review=kind==='other';return [body];
  });
  return {version:1,renderVersion:3,name:board.name,width:board.width,depth:board.height,photo,parts};
}
