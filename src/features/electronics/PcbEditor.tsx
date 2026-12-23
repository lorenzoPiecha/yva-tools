import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { blankBoard, boardFromSchematic, footprints, isBoard, makeBoardId, makePlaced, padPosition, rectangle, visibleOn, type Board, type Placed, type Side, type XY } from './pcbModel';
import { isSchematic } from './schematicModel';
import { loadBoardPhoto, PhotoCalibration } from './PhotoCalibration';
import { suggestPads, type Detection } from './photoPads';
import './pcb-editor.css';

type Mode = 'select'|'place'|'route'|'outline';
type Selection = {type:'part'|'trace';id:string} | null;
type Route = {points:XY[]; net:string; side:Side; pads:Array<{id:string;number:number}>};
const DRAFT='yva-pcb-draft-v1';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const equal=(a:XY,b:XY)=>Math.abs(a.x-b.x)<1e-6&&Math.abs(a.y-b.y)<1e-6;
const pointsString=(pts:XY[])=>pts.map(p=>`${p.x},${p.y}`).join(' ');
const orthogonal=(pts:XY[],p:XY):XY[]=>{
  const last=pts[pts.length-1];if(!last)return [p];if(equal(last,p))return pts;
  const corner={x:p.x,y:last.y};return [...pts,...(!equal(last,corner)&&!equal(corner,p)?[corner]:[]),p];
};
function readBoard():Board {
  try{const b:unknown=JSON.parse(localStorage.getItem(DRAFT)??'null');return isBoard(b)?b:blankBoard();}catch{return blankBoard();}
}
function download(name:string,body:BlobPart,type:string) {
  const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const safeName=(name:string)=>name.trim().replace(/[^a-zA-Z0-9_-]+/g,'-')||'pcb';
const sideName=(side:Side)=>side==='top'?'superior':'inferior';
function FootprintDrawing({part,side,selected}:{part:Placed;side:Side;selected:boolean}) {
  const fp=footprints[part.footprint]!;
  const flip=part.side==='bottom'&&!fp.through ? -1 : 1;
  return <g transform={`translate(${part.x} ${part.y}) rotate(${part.rotation*90}) scale(${flip} 1)`}>
    <rect className={selected?'pcb-body pcb-selected':'pcb-body'} x={-fp.w/2} y={-fp.h/2} width={fp.w} height={fp.h} rx=".4" data-editor-only="true"/>
    {fp.pads.map(p=><g key={p.number} data-part={part.id} data-pad={p.number}>
      {fp.through?<circle className="pcb-pad" cx={p.x} cy={p.y} r={p.w/2}/>:<rect className="pcb-pad" x={p.x-p.w/2} y={p.y-p.h/2} width={p.w} height={p.h} rx=".2"/>}
      {p.drill>0&&<circle className="pcb-hole" cx={p.x} cy={p.y} r={p.drill/2}/>}
      <circle cx={p.x} cy={p.y} r={Math.max(1.1,p.w/2)} fill="transparent" data-editor-only="true"/>
      {selected&&<text className="pcb-pad-label" x={p.x} y={p.y-1.25} textAnchor="middle" data-editor-only="true">{p.number}</text>}
    </g>)}
    {part.side===side&&<text className="pcb-label" data-editor-only="true" x="0" y={-fp.h/2-1.2} textAnchor="middle" fontSize="1.7">{part.id}</text>}
  </g>;
}
export function PcbEditor() {
  const [board,setBoard]=useState<Board>(readBoard);const current=useRef(board);
  const [past,setPast]=useState<Board[]>([]),[future,setFuture]=useState<Board[]>([]);
  const [side,setSide]=useState<Side>('top'),[mode,setMode]=useState<Mode>('select');
  const [footprint,setFootprint]=useState('axial'),[width,setWidth]=useState('100'),[height,setHeight]=useState('70');
  const [selection,setSelection]=useState<Selection>(null),[padNumber,setPadNumber]=useState('1');
  const [editing,setEditing]=useState<{id:string;value:string}|null>(null);
  const editRef=useRef<string|null>(null);
  const [route,setRoute]=useState<Route|null>(null),[net,setNet]=useState('N1'),[trackWidth,setTrackWidth]=useState('0.5');
  const [cursor,setCursor]=useState<XY|null>(null),[outline,setOutline]=useState<XY[]>([]);
  const [showPhoto,setShowPhoto]=useState(true),[opacity,setOpacity]=useState(55),[rats,setRats]=useState(true);
  const [zoom,setZoom]=useState(100),[snap,setSnap]=useState('0.5'),[message,setMessage]=useState('');
  const [calibration,setCalibration]=useState<{src:string;side:Side}|null>(null);
  const [detection,setDetection]=useState<Detection>('holes');
  const [threshold,setThreshold]=useState(85);
  const [candidates,setCandidates]=useState<XY[]>([]);
  const [detecting,setDetecting]=useState(false);
  const detectionRun=useRef(0);
  const clearDetection=()=>{detectionRun.current++;setDetecting(false);setCandidates([]);};
  const canvas=useRef<SVGSVGElement>(null),photoInput=useRef<HTMLInputElement>(null),projectInput=useRef<HTMLInputElement>(null);
  const drag=useRef<{id:string;origin:XY;before:Board;pointer:number}|null>(null);
  const publish=(b:Board)=>{current.current=b;setBoard(b);};
  const record=(b:Board)=>{setPast(p=>[...p.slice(-49),b]);setFuture([]);};
  const change=(b:Board)=>{record(current.current);publish(b);};
  useEffect(()=>{try{localStorage.setItem(DRAFT,JSON.stringify(board));}catch{setMessage('Armazenamento local cheio. Exporte o projeto JSON para guardar as fotos.');}},[board]);
  const undo=()=>{if(!past.length)return;const b=current.current;setFuture(f=>[...f,b]);setPast(p=>p.slice(0,-1));publish(past[past.length-1]!);setSelection(null);setRoute(null);setOutline([]);};
  const redo=()=>{if(!future.length)return;const b=current.current;setPast(p=>[...p,b]);setFuture(f=>f.slice(0,-1));publish(future[future.length-1]!);setSelection(null);setRoute(null);setOutline([]);};
  const selectedPart=selection?.type==='part'?board.parts.find(p=>p.id===selection.id):undefined;
  const beginEdit=(id:string)=>{
    const p=current.current.parts.find(a=>a.id===id);if(!p)return;
    editRef.current=id;setEditing({id,value:p.value});setSelection({type:'part',id});
  };
  const finishEdit=(save:boolean)=>{
    if(!editing||editRef.current!==editing.id)return;editRef.current=null;
    if(save){const b=current.current;if(b.parts.find(p=>p.id===editing.id)?.value!==editing.value)change({...b,parts:b.parts.map(p=>p.id===editing.id?{...p,value:editing.value}:p)});}
    setEditing(null);
  };
  const choose=(m:Mode)=>{setMode(m);setRoute(null);setOutline([]);setCursor(null);setSelection(null);};
  const remove=()=>{if(!selection)return;const b=current.current;change(selection.type==='part'?{...b,parts:b.parts.filter(p=>p.id!==selection.id)}:{...b,traces:b.traces.filter(t=>t.id!==selection.id)});setSelection(null);};
  const rotate=()=>{if(!selectedPart)return;const b=current.current;change({...b,parts:b.parts.map(p=>p.id===selectedPart.id?{...p,rotation:(p.rotation+1)%4}:p)});};
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.target instanceof HTMLElement&&['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)redo();else undo();}
      else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}
      else if(e.key==='Escape')choose('select');
      else if(e.key==='Delete'||e.key==='Backspace'){if(selection){e.preventDefault();remove();}}
      else if(e.key.toLowerCase()==='r'&&selectedPart)rotate();
    };window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  });
  const pointAt=(e:ReactPointerEvent<SVGSVGElement>):XY=>{
    const el=canvas.current!,matrix=el.getScreenCTM?.();let x:number,y:number;
    if(matrix&&el.createSVGPoint){const p=el.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(matrix.inverse());x=q.x;y=q.y;}
    else {const r=el.getBoundingClientRect();x=(e.clientX-r.left)/(r.width||1)*(board.width+8)-4;y=(e.clientY-r.top)/(r.height||1)*(board.height+8)-4;}
    if(side==='bottom')x=board.width-x;const s=Number(snap);
    return {x:clamp(Math.round(x/s)*s,0,board.width),y:clamp(Math.round(y/s)*s,0,board.height)};
  };
  const padAt=(target:Element):{point:XY;id:string;number:number;net:string}|null=>{
    const el=target.closest('[data-pad]');if(!el)return null;
    const id=el.getAttribute('data-part')!,number=Number(el.getAttribute('data-pad')),part=current.current.parts.find(p=>p.id===id);
    const pad=part&&footprints[part.footprint]?.pads.find(p=>p.number===number);
    if(!part||!pad||!visibleOn(part,side))return null;
    return {point:padPosition(part,pad),id,number,net:part.nets[String(number)]??''};
  };
  const finishRoute=(r:Route)=>{
    if(r.points.length<2){setRoute(null);return;}
    const b=current.current;
    const parts=b.parts.map(p=>{const refs=r.pads.filter(a=>a.id===p.id);if(!refs.length)return p;const nets={...p.nets};refs.forEach(a=>nets[String(a.number)]=r.net);return {...p,nets};});
    change({...b,parts,traces:[...b.traces,{id:makeBoardId(),side:r.side,width:Number(trackWidth),net:r.net,points:r.points}]});
    setRoute(null);setMessage('Trilha adicionada.');
  };
  const down=(e:ReactPointerEvent<SVGSVGElement>)=>{
    if(e.button!==0)return;const at=pointAt(e),target=e.target as Element;
    const candidate=target.closest('[data-candidate]');
    if(candidate){acceptCandidates([Number(candidate.getAttribute('data-candidate'))]);return;}
    if(mode==='route'){
      if(board.traces.length>=3000){setMessage('Limite de trilhas atingido.');return;}
      const pad=padAt(target),p=pad?.point??at;
      if(!route){const name=(pad?.net||net).trim().slice(0,40);if(!name){setMessage('Informe o nome da rede.');return;}
        setNet(name);setRoute({points:[p],net:name,side,pads:pad?[{id:pad.id,number:pad.number}]:[]});return;}
      if(pad?.net&&pad.net!==route.net){setMessage('O pad pertence a outra rede. Escolha uma rede compatível.');return;}
      const next={...route,points:orthogonal(route.points,p),pads:[...route.pads,...(pad?[{id:pad.id,number:pad.number}]:[])]};
      if(pad&&next.points.length>1)finishRoute(next);else setRoute(next);
      return;
    }
    if(mode==='outline'){setOutline(o=>[...o,at]);return;}
    if(mode==='place'){
      if(board.parts.length>=500){setMessage('Limite de componentes atingido.');return;}
      const p=makePlaced(footprint,at.x,at.y,side,board.parts);change({...board,parts:[...board.parts,p]});setSelection({type:'part',id:p.id});setPadNumber('1');return;
    }
    const part=target.closest('[data-part]'),trace=target.closest('[data-trace]');
    if(part){const id=part.getAttribute('data-part')!;setSelection({type:'part',id});setPadNumber(target.closest('[data-pad]')?.getAttribute('data-pad')??'1');
      drag.current={id,origin:at,before:current.current,pointer:e.pointerId};e.currentTarget.setPointerCapture?.(e.pointerId);}
    else setSelection(trace?{type:'trace',id:trace.getAttribute('data-trace')!}:null);
  };
  const move=(e:ReactPointerEvent<SVGSVGElement>)=>{
    const at=pointAt(e);setCursor(c=>c&&equal(c,at)?c:at);
    const d=drag.current;if(!d||d.pointer!==e.pointerId)return;const p=d.before.parts.find(a=>a.id===d.id);if(!p)return;
    const x=clamp(p.x+at.x-d.origin.x,0,board.width),y=clamp(p.y+at.y-d.origin.y,0,board.height);
    publish({...d.before,parts:d.before.parts.map(a=>a.id===d.id?{...a,x,y}:a)});
  };
  const end=()=>{const d=drag.current;if(!d)return;const a=d.before.parts.find(p=>p.id===d.id),b=current.current.parts.find(p=>p.id===d.id);if(a&&b&&!equal(a,b))record(d.before);drag.current=null;};
  const resize=()=>{
    const w=Number(width.replace(',','.')),h=Number(height.replace(',','.'));
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<10||h<10||w>1000||h>1000){setMessage('Use dimensões entre 10 e 1.000 mm.');return;}
    const b=current.current;
    if(b.parts.some(p=>p.x>w||p.y>h)||b.traces.some(t=>t.points.some(p=>p.x>w||p.y>h))){setMessage('As novas dimensões cortariam componentes ou trilhas.');return;}
    change({...b,width:w,height:h,outline:rectangle(w,h)});clearDetection();setMessage('Dimensões atualizadas. O contorno voltou a ser retangular.');
  };
  const importProject=async(f?:File)=>{
    if(!f)return;
    try{if(f.size>12_000_000)throw new Error('Arquivo muito grande.');const data:unknown=JSON.parse(await f.text());
      const next=isBoard(data)?data:isSchematic(data)?boardFromSchematic(data):null;if(!next)throw new Error('Arquivo incompatível.');
      change(next);clearDetection();setWidth(String(next.width));setHeight(String(next.height));choose('select');setMessage('Projeto importado.');
    }catch(e){setMessage(e instanceof Error?e.message:'Falha ao importar.');}
    if(projectInput.current)projectInput.current.value='';
  };
  const importSchematic=()=>{
    try{const d:unknown=JSON.parse(localStorage.getItem('yva-schematic-draft-v1')??'null');if(!isSchematic(d))throw new Error('Nenhum esquema local encontrado.');
      const b=boardFromSchematic(d);change(b);clearDetection();setWidth(String(b.width));setHeight(String(b.height));choose('select');setMessage('Componentes e redes do esquema importados. Confira os footprints e pinos.');
    }catch(e){setMessage(e instanceof Error?e.message:'Falha ao importar esquema.');}
  };
  const photo=async(f?:File)=>{if(!f)return;try{setCalibration({src:await loadBoardPhoto(f),side});}catch(e){setMessage(e instanceof Error?e.message:'Falha ao abrir foto.');}if(photoInput.current)photoInput.current.value='';};
  const detect=async()=>{
    const src=board.photos[side];if(!src)return;const run=++detectionRun.current;setDetecting(true);
    try{const found=await suggestPads(src,board.width,board.height,detection,threshold);
      if(run!==detectionRun.current)return;
      setCandidates(found.map(p=>side==='bottom'?{x:board.width-p.x,y:p.y}:p));
      setShowPhoto(true);choose('select');setMessage(`${found.length} candidato(s). Revise e clique nos círculos para aceitar.`);
    }catch{if(run===detectionRun.current)setMessage('Não foi possível analisar a foto.');}finally{if(run===detectionRun.current)setDetecting(false);}
  };
  const acceptCandidates=(indices:number[])=>{
    const b=current.current,selected=new Set(indices);let parts=[...b.parts];
    for(const i of indices){const p=candidates[i];if(!p||parts.length>=500)continue;
      const kind=detection==='holes'?'via':'padSmd';
      if(parts.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<1))continue;
      parts.push(makePlaced(kind,p.x,p.y,side,parts));
    }
    if(parts.length!==b.parts.length)change({...b,parts});
    setCandidates(c=>c.filter((_,i)=>!selected.has(i)));
  };
  const exportLayer=()=>{
    if(!canvas.current)return;const clone=canvas.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('[data-editor-only]').forEach(n=>n.remove());clone.removeAttribute('class');clone.removeAttribute('style');
    clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.setAttribute('viewBox',`0 0 ${board.width} ${board.height}`);clone.setAttribute('width',`${board.width}mm`);clone.setAttribute('height',`${board.height}mm`);
    const style=document.createElementNS('http://www.w3.org/2000/svg','style');style.textContent='.pcb-track{fill:none;stroke:#bd702b;stroke-linecap:round;stroke-linejoin:round}.pcb-pad{fill:#bd702b}.pcb-hole{fill:white}.pcb-outline{fill:white;stroke:#333;stroke-width:.2}';clone.prepend(style);
    download(safeName(board.name)+'-'+side+'.svg',new XMLSerializer().serializeToString(clone),'image/svg+xml');
  };
  const nets=new Map<string,XY[]>();
  for(const p of board.parts)for(const pad of footprints[p.footprint]!.pads){const name=p.nets[String(pad.number)];if(name){const a=nets.get(name)??[];a.push(padPosition(p,pad));nets.set(name,a);}}
  const selectedFp=selectedPart?footprints[selectedPart.footprint]:undefined;
  const viewTransform=side==='bottom'?`translate(${board.width} 0) scale(-1 1)`:undefined;
  return <section className="web-tool-panel se-editor pcb-editor">
    <header className="web-panel-heading"><h2>Editor de PCB</h2><p>Digitalize a placa com uma foto de referência, posicione footprints e desenhe trilhas nas duas faces.</p></header>
    <p><a className="text-button" href="/ferramentas/editor-esquemas">Abrir editor de esquemas</a> <a className="text-button" href="/ferramentas/pcb-3d">Visualizar em 3D</a></p>
    <div className="se-project">
      <label className="text-field"><span>Nome da PCB</span><input value={board.name} maxLength={120} onChange={e=>change({...board,name:e.target.value})}/></label>
      <button type="button" onClick={()=>{change(blankBoard());clearDetection();setWidth('100');setHeight('70');choose('select');}}>Nova PCB</button>
      <button type="button" onClick={importSchematic}>Importar esquema local</button>
      <button type="button" onClick={()=>projectInput.current?.click()}>Abrir JSON</button>
      <button type="button" onClick={()=>download(safeName(board.name)+'.json',JSON.stringify(board),'application/json')}>Salvar JSON</button>
      <input hidden ref={projectInput} type="file" accept=".json,application/json" onChange={e=>void importProject(e.target.files?.[0])}/>
    </div>
    <div className="se-project">
      <label className="text-field"><span>Largura (mm)</span><input value={width} onChange={e=>setWidth(e.target.value)}/></label>
      <label className="text-field"><span>Altura (mm)</span><input value={height} onChange={e=>setHeight(e.target.value)}/></label>
      <button type="button" onClick={resize}>Aplicar dimensões</button>
      <label>Face <select value={side} onChange={e=>{clearDetection();setSide(e.target.value as Side);setRoute(null);setOutline([]);setSelection(null);}}><option value="top">Superior</option><option value="bottom">Inferior</option></select></label>
      <button type="button" onClick={()=>photoInput.current?.click()}>Carregar foto da face</button>
      <input hidden ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void photo(e.target.files?.[0])}/>
      {board.photos[side]&&<button type="button" onClick={()=>{const photos={...board.photos};delete photos[side];change({...board,photos});clearDetection();}}>Remover foto</button>}
    </div>
    {calibration&&<PhotoCalibration key={calibration.src} src={calibration.src} side={calibration.side} width={board.width} height={board.height} onCancel={()=>setCalibration(null)} onApply={src=>{const b=current.current;change({...b,photos:{...b.photos,[calibration.side]:src}});clearDetection();setCalibration(null);setShowPhoto(true);setMessage('Foto alinhada à área da placa.');}}/>}
    {board.photos[side]&&<div className="se-tools">
      <label>Procurar na foto <select value={detection} onChange={e=>{clearDetection();setDetection(e.target.value as Detection);}}><option value="holes">Furos escuros</option><option value="copper">Cobre dourado isolado</option></select></label>
      <label>Limiar <input type="range" min="30" max="160" value={threshold} onChange={e=>{clearDetection();setThreshold(Number(e.target.value));}}/> {threshold}</label>
      <button type="button" disabled={detecting} onClick={()=>void detect()}>{detecting?'Analisando…':'Sugerir pads'}</button>
      {candidates.length>0&&<><button type="button" onClick={()=>acceptCandidates(candidates.map((_,i)=>i))}>Aceitar todos ({candidates.length})</button><button type="button" onClick={()=>setCandidates([])}>Descartar sugestões</button></>}
    </div>}
    <div className="se-tools">
      {([['select','Selecionar'],['place','Colocar footprint'],['route','Desenhar trilha'],['outline','Editar contorno']] as Array<[Mode,string]>).map(([m,label])=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>choose(m)}>{label}</button>)}
      <button type="button" disabled={!past.length} onClick={undo}>Desfazer</button><button type="button" disabled={!future.length} onClick={redo}>Refazer</button>
      <button type="button" disabled={!selectedPart} onClick={rotate}>Girar</button><button type="button" disabled={!selection} onClick={remove}>Excluir</button>
      <button type="button" disabled={!selectedPart} onClick={()=>selectedPart&&beginEdit(selectedPart.id)}>Editar valor</button>
      <button type="button" onClick={exportLayer}>Exportar face SVG</button>
      <label>Zoom <select value={zoom} onChange={e=>setZoom(Number(e.target.value))}>{[75,100,125,150,200].map(n=><option key={n} value={n}>{n}%</option>)}</select></label>
    </div>
    <div className="se-project">
      <label className="text-field"><span>Biblioteca de footprints</span><select value={footprint} onChange={e=>{setFootprint(e.target.value);choose('place');}}>{Object.entries(footprints).map(([k,v])=><option key={k} value={k}>{v.name}</option>)}</select></label>
      <button type="button" onClick={()=>choose('place')}>Adicionar footprint</button>
      <label className="text-field"><span>Rede da trilha</span><input value={net} maxLength={40} onChange={e=>setNet(e.target.value)}/></label>
      <label className="text-field"><span>Largura da trilha (mm)</span><select value={trackWidth} onChange={e=>setTrackWidth(e.target.value)}>{['0.25','0.4','0.5','0.75','1','1.5','2','3'].map(n=><option key={n}>{n}</option>)}</select></label>
      <label className="text-field"><span>Grade (mm)</span><select value={snap} onChange={e=>setSnap(e.target.value)}>{['0.25','0.5','1','2.54'].map(n=><option key={n}>{n}</option>)}</select></label>
    </div>
    <div className="se-tools">
      <label><input type="checkbox" checked={showPhoto} onChange={e=>setShowPhoto(e.target.checked)}/> Foto</label>
      <label>Opacidade <input type="range" min="0" max="100" value={opacity} onChange={e=>setOpacity(Number(e.target.value))}/></label>
      <label><input type="checkbox" checked={rats} onChange={e=>setRats(e.target.checked)}/> Linhas de rede</label>
      {route&&<button type="button" onClick={()=>finishRoute(route)}>Concluir trilha</button>}
      {mode==='outline'&&<button type="button" disabled={outline.length<3} onClick={()=>{change({...board,outline});choose('select');}}>Concluir contorno</button>}
    </div>
    <p className="se-hint">{mode==='place'?'Clique na placa para colocar o footprint.':mode==='route'?'Clique em um pad ou ponto para iniciar. Continue clicando e finalize em outro pad. Use uma via para ligar as faces.':mode==='outline'?'Clique nos vértices do contorno em ordem e conclua.':'Selecione e arraste. Clique em um pad para editar sua rede.'} Face {sideName(side)}.</p>
    <div className="se-scroll"><svg ref={canvas} className="pcb-canvas" viewBox={`-4 -4 ${board.width+8} ${board.height+8}`} style={{width:`${zoom}%`,aspectRatio:`${board.width+8}/${board.height+8}`}} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={()=>{if(!drag.current)setCursor(null);}} onDoubleClick={e=>{const p=(e.target as Element).closest('[data-part]');if(p&&mode==='select')beginEdit(p.getAttribute('data-part')!);}} aria-label="Editor visual de PCB">
      <defs data-editor-only="true"><pattern id="pcb-grid" width={Number(snap)} height={Number(snap)} patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r=".09" fill="#72938a"/></pattern><clipPath id="pcb-outline-clip"><polygon points={pointsString(board.outline)}/></clipPath></defs>
      <g transform={viewTransform}>
        <polygon className="pcb-outline" points={pointsString(board.outline)}/>
        {showPhoto&&board.photos[side]&&<g data-editor-only="true" clipPath="url(#pcb-outline-clip)"><image href={board.photos[side]} x="0" y="0" width={board.width} height={board.height} preserveAspectRatio="none" opacity={opacity/100} transform={side==='bottom'?`translate(${board.width} 0) scale(-1 1)`:undefined}/></g>}
        <polygon data-editor-only="true" points={pointsString(board.outline)} fill="url(#pcb-grid)" pointerEvents="none"/>
        {rats&&<g data-editor-only="true" className="pcb-rats">{Array.from(nets.entries()).flatMap(([n,pts])=>pts.slice(1).map((p,i)=><line key={n+i} x1={pts[i]!.x} y1={pts[i]!.y} x2={p.x} y2={p.y}/>))}</g>}
        {board.traces.filter(t=>t.side===side).map(t=><g key={t.id}><polyline className={selection?.type==='trace'&&selection.id===t.id?'pcb-track pcb-track-selected':'pcb-track'} points={pointsString(t.points)} strokeWidth={t.width}/>
          <polyline data-editor-only="true" data-trace={t.id} className="pcb-track-hit" points={pointsString(t.points)} strokeWidth={Math.max(1.4,t.width)}/></g>)}
        {board.parts.filter(p=>visibleOn(p,side)).map(p=><g key={p.id} data-part={p.id}><FootprintDrawing part={p} side={side} selected={selection?.type==='part'&&selection.id===p.id}/></g>)}
        {candidates.map((p,i)=><circle key={i} data-editor-only="true" data-candidate={i} className="pcb-candidate" cx={p.x} cy={p.y} r="1.3"/>)}
        {route&&<polyline data-editor-only="true" className="pcb-route-preview" points={pointsString(cursor?orthogonal(route.points,cursor):route.points)} strokeWidth={Number(trackWidth)}/>}
        {outline.length>0&&<polyline data-editor-only="true" className="pcb-route-preview" points={pointsString(outline)} strokeWidth=".4"/>}
      </g>
      {editing&&(()=>{const p=board.parts.find(a=>a.id===editing.id);if(!p)return null;const x=side==='bottom'?board.width-p.x:p.x;
        const w=Math.min(24,board.width),h=Math.min(6,board.height);
        return <foreignObject data-editor-only="true" x={clamp(x-w/2,0,board.width-w)} y={clamp(p.y-h/2,0,board.height-h)} width={w} height={h} onPointerDown={e=>e.stopPropagation()}>
          <input className="pcb-inline-value" aria-label={`Valor de ${p.id}`} autoFocus maxLength={80} value={editing.value} onFocus={e=>e.target.select()} onChange={e=>setEditing({...editing,value:e.target.value})} onBlur={()=>finishEdit(true)} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();finishEdit(true);}if(e.key==='Escape'){e.preventDefault();finishEdit(false);}}}/>
        </foreignObject>;
      })()}
    </svg></div>
    {selectedPart&&selectedFp&&<div className="se-properties">
      <strong>{selectedPart.id}</strong>
      <label className="text-field"><span>Footprint</span><select value={selectedPart.footprint} onChange={e=>change({...board,parts:board.parts.map(p=>p.id===selectedPart.id?{...p,footprint:e.target.value,nets:Object.fromEntries(Object.entries(p.nets).filter(([n])=>footprints[e.target.value]!.pads.some(a=>a.number===Number(n))))}:p)})}>{Object.entries(footprints).map(([k,v])=><option key={k} value={k}>{v.name}</option>)}</select></label>
      {!selectedFp.through&&<label className="text-field"><span>Face do componente</span><select value={selectedPart.side} onChange={e=>change({...board,parts:board.parts.map(p=>p.id===selectedPart.id?{...p,side:e.target.value as Side}:p)})}><option value="top">Superior</option><option value="bottom">Inferior</option></select></label>}
      <label className="text-field"><span>Pad</span><select value={padNumber} onChange={e=>setPadNumber(e.target.value)}>{selectedFp.pads.map(p=><option key={p.number} value={p.number}>{p.number}</option>)}</select></label>
      <label className="text-field"><span>Rede do pad</span><input maxLength={40} value={selectedPart.nets[padNumber]??''} onChange={e=>change({...board,parts:board.parts.map(p=>p.id===selectedPart.id?{...p,nets:{...p.nets,[padNumber]:e.target.value}}:p)})}/></label>
    </div>}
    <p className="se-status" role="status">{message||'Rascunho salvo neste navegador quando há espaço disponível.'}</p>
    <p className="electronics-note">A foto serve de referência e é alinhada pelos cantos escolhidos. Confira a escala, os passos e a pinagem dos footprints no datasheet. Redes importadas são guias para roteamento manual. O SVG é uma visualização da face escolhida, com a face inferior vista por baixo. Este editor não gera Gerber nem verifica regras de fabricação.</p>
  </section>;
}
