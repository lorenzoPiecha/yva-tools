import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { PhotoCalibration, loadBoardPhoto } from './PhotoCalibration';
import { isBoard } from './pcbModel';
import { modelFromBoard } from './pcb3dImport';
import { clamp3, componentKinds, empty3D, example3D, loadImage3D, textures3D, upgrade3D, valid3D, type Body3D, type ComponentKind, type Model3D } from './pcb3dModel';
import { analyzeGroq, createGroqCheckpoint, matchesGroqCheckpoint, groqStatus, type AnalysisReport, type GroqCheckpoint, type GroqMetric } from './pcb3dGroq';
import { heightFor, kindLabels, makeTypedBody, shapeForKind } from './pcb3dComponents';
import { buildScene, exportGlb } from './pcb3dGeometry';
import { Pcb3DView } from './Pcb3DView';
import { formatResistorValue, readMyResistors, type ResistorSnapshot } from './resistorLibrary';
import './schematic-editor.css';
import './pcb-editor.css';
import './pcb3d.css';
import './pcb3d-identify.css';

const KEY='yva-pcb-3d-draft-v1';
const read=()=>{try{const v:unknown=JSON.parse(localStorage.getItem(KEY)??'null');return valid3D(v)?upgrade3D(v):empty3D();}catch{return empty3D();}};
function saveFile(name:string,blob:Blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
const filename=(s:string)=>s.trim().replace(/[^a-zA-Z0-9_-]+/g,'-')||'pcb-3d';
function NumberInput({label,value,min,max,onChange}:{label:string;value:number;min:number;max:number;onChange:(n:number)=>void}) {
  return <label className="text-field"><span>{label}</span><input key={value} type="number" step="any" min={min} max={max} defaultValue={Number(value.toFixed(2))}
    onBlur={e=>{const n=Number(e.target.value);if(e.target.value&&Number.isFinite(n))onChange(clamp3(n,min,max));else e.target.value=String(value);}}
    onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>;
}
function overlap(a:Pick<Body3D,'x'|'y'|'w'|'d'>,b:Pick<Body3D,'x'|'y'|'w'|'d'>) {
  const area=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.d,b.y+b.d)-Math.max(a.y,b.y));
  return area/Math.min(a.w*a.d,b.w*b.d)>.5;
}
function withoutCoveredAuto(parts:Body3D[]) {
  const manual=parts.filter(p=>p.origin==='manual');
  return parts.filter(p=>p.origin==='manual'||!manual.some(q=>overlap(p,q)));
}
export function Pcb3DEditor() {
  const [model,setModel]=useState<Model3D>(read),current=useRef(model);
  const [renderModel,setRenderModel]=useState(model);
  const [image,setImage]=useState<HTMLImageElement|null>(null);
  const [past,setPast]=useState<Model3D[]>([]),[future,setFuture]=useState<Model3D[]>([]);
  const [selected,setSelected]=useState<string|null>(null),[mode,setMode]=useState<'select'|'draw'>('select');
  const [drawKind,setDrawKind]=useState<ComponentKind>('capacitor-vertical');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [groq,setGroq]=useState<{configured:boolean;model:string;minIntervalMs?:number}|null>(null);
  const [detailed,setDetailed]=useState(true),[groqRunning,setGroqRunning]=useState(false);
  const [debug,setDebug]=useState(false),[report,setReport]=useState<AnalysisReport|null>(null);
  const [savedResistors]=useState<ResistorSnapshot[]>(readMyResistors),[savedResistorId,setSavedResistorId]=useState('');
  const groqAbort=useRef<AbortController|null>(null);
  const groqCheckpoint=useRef<GroqCheckpoint|null>(null);
  const [resumeGroq,setResumeGroq]=useState(false);
  const [flow,setFlow]=useState<{pending:number[];failures:Record<number,string>;metrics:GroqMetric[];elapsedMs:number;truncated:number[]}|null>(null);
  useEffect(()=>()=>groqAbort.current?.abort(),[]);
  useEffect(()=>{let active=true;void groqStatus().then(s=>{if(active)setGroq(s);}).catch(()=>{if(active)setGroq({configured:false,model:''});});return()=>{active=false;};},[]);
  const [calibration,setCalibration]=useState(false),[width,setWidth]=useState(String(model.width)),[depth,setDepth]=useState(String(model.depth));
  const [preview,setPreview]=useState<{x:number;y:number;w:number;d:number}|null>(null);
  const photoInput=useRef<HTMLInputElement>(null),projectInput=useRef<HTMLInputElement>(null),plan=useRef<SVGSVGElement>(null);
  const task=useRef(0),drag=useRef<{type:'draw'|'move'|'resize';id?:string;start:{x:number;y:number};before:Model3D;pointer:number}|null>(null);
  const publish=(m:Model3D)=>{current.current=m;setModel(m);};
  const record=(m:Model3D)=>{setPast(p=>[...p.slice(-39),m]);setFuture([]);};
  const change=(m:Model3D)=>{record(current.current);publish(m);};
  useEffect(()=>{const timer=window.setTimeout(()=>setRenderModel(model),180);return()=>window.clearTimeout(timer);},[model]);
  useEffect(()=>{setWidth(String(Number(model.width.toFixed(2))));setDepth(String(Number(model.depth.toFixed(2))));},[model.width,model.depth]);
  useEffect(()=>{let active=true;setImage(null);if(model.photo)void loadImage3D(model.photo).then(i=>{if(active)setImage(i);}).catch(()=>{if(active)setMessage('Não foi possível abrir a textura.');});return()=>{active=false;};},[model.photo]);
  useEffect(()=>{const timer=window.setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(model));}catch{setMessage('Armazenamento local cheio. Salve o projeto em JSON.');}},450);return()=>window.clearTimeout(timer);},[model]);
  const chosen=model.parts.find(p=>p.id===selected);
  const undo=()=>{if(!past.length)return;const m=current.current;setFuture(f=>[...f,m]);setPast(p=>p.slice(0,-1));publish(past[past.length-1]!);setSelected(null);};
  const redo=()=>{if(!future.length)return;const m=current.current;setPast(p=>[...p,m]);setFuture(f=>f.slice(0,-1));publish(future[future.length-1]!);setSelected(null);};
  const updatePart=(patch:Partial<Body3D>)=>{
    if(!chosen)return;const b={...chosen,...patch,origin:'manual' as const};
    b.w=clamp3(b.w,.3,model.width);b.d=clamp3(b.d,.3,model.depth);b.h=clamp3(b.h,.2,200);
    if(patch.h!==undefined)b.heightOverride=true;
    else if((patch.w!==undefined||patch.d!==undefined)&&b.kind&&!b.heightOverride)b.h=heightFor(b.kind,b.w,b.d);
    b.x=clamp3(b.x,0,model.width-b.w);b.y=clamp3(b.y,0,model.depth-b.d);
    change({...model,parts:withoutCoveredAuto(model.parts.map(p=>p.id===b.id?b:p))});
  };
  const remove=()=>{if(!chosen)return;change({...model,parts:model.parts.filter(p=>p.id!==chosen.id)});setSelected(null);};
  const rotateChosen=()=>{if(!chosen)return;const w=chosen.d,d=chosen.w;updatePart({x:chosen.x+(chosen.w-w)/2,y:chosen.y+(chosen.d-d)/2,w,d,orientation:chosen.orientation==='horizontal'?'vertical':'horizontal'});};
  const importSavedResistor=()=>{
    const saved=savedResistors.find(item=>item.id===savedResistorId);if(!saved)return;
    if(model.parts.length>=300){setMessage('Limite de 300 componentes atingido.');return;}
    const w=Math.min(10,model.width-2),d=Math.min(3,model.depth-2);
    let position:{x:number;y:number}|null=null;
    for(let y=1;y<=model.depth-d&&!position;y+=d+2)for(let x=1;x<=model.width-w;x+=w+2){
      const candidate={x,y,w,d};if(!model.parts.some(part=>overlap(candidate,part))){position={x,y};break;}
    }
    if(!position){setMessage('Não há espaço livre para colocar o resistor.');return;}
    const part=makeTypedBody('resistor',position.x,position.y,w,d);
    part.label=saved.name||`Resistor ${formatResistorValue(saved.ohms)}`;part.value=formatResistorValue(saved.ohms);part.resistor={...saved,colors:[...saved.colors]};part.review=false;part.origin='manual';
    change({...model,parts:[...model.parts,part]});setSelected(part.id);setMessage(`${part.label} importado com as faixas salvas.`);
  };
  const assignKind=(id:string,kind:ComponentKind)=>{
    const live=current.current;
    change({...live,parts:live.parts.map(p=>{
      if(p.id!==id)return p;
      const typed=makeTypedBody(kind,p.x,p.y,p.w,p.d);
      return {...p,kind,label:(!p.kind||p.kind==='other')&&!/^[A-Z]{1,3}\d+$/i.test(p.label)?kindLabels[kind]:p.label,shape:shapeForKind(kind),color:typed.color,h:typed.h,heightOverride:false,finish:typed.finish,texture:false,review:true};
    })});
  };
  const generateIdentified=()=>{
    const live=current.current,count=live.parts.filter(p=>p.review===false&&p.kind&&p.kind!=='other').length;
    if(!count)return;
    change({...live,parts:live.parts.map(p=>p.review===false&&p.kind&&p.kind!=='other'?{...p,shape:shapeForKind(p.kind),texture:false}:p)});setMessage(`${count} componente(s) confirmados no modelo 3D.`);
  };
  const clearDetections=()=>{const live=current.current,parts=live.parts.filter(p=>p.origin!=='auto');if(parts.length!==live.parts.length){change({...live,parts});setSelected(null);setMessage('Detecções apagadas. Componentes manuais foram mantidos.');}};
  const applyDetected=(detected:Body3D[],source:Model3D)=>{
    const live=current.current;if(live.photo!==source.photo||live.width!==source.width||live.depth!==source.depth)return;
    const added:Body3D[]=[];
    for(const p of detected){
      if(p.x<0||p.y<0||p.w<=0||p.d<=0||p.x+p.w>live.width||p.y+p.d>live.depth)continue;
      if(live.parts.some(q=>q.origin!=='auto'&&overlap(p,q))||added.some(q=>overlap(p,q)))continue;
      if(live.parts.filter(q=>q.origin!=='auto').length+added.length>=300)break;
      added.push({...p,review:true,origin:'auto'});
    }
    const retained=live.parts.filter(p=>p.origin!=='auto');
    if(JSON.stringify(live.parts.filter(p=>p.origin==='auto'))!==JSON.stringify(added))change({...live,parts:[...retained,...added]});
  };
  const runGroq=async()=>{
    const initial=current.current;if(!initial.photo||!groq?.configured)return;
    if(initial.parts.some(p=>p.origin==='auto'))change({...initial,parts:initial.parts.filter(p=>p.origin!=='auto')});
    const next=current.current;setSelected(null);
    const token=++task.current,controller=new AbortController();groqAbort.current=controller;setGroqRunning(true);setBusy(true);setMessage('A Groq está analisando a foto…');
    if(!groqCheckpoint.current||!matchesGroqCheckpoint(groqCheckpoint.current,next,detailed,groq.model))groqCheckpoint.current=createGroqCheckpoint(next,detailed,groq.model);
    const checkpoint=groqCheckpoint.current;
    try{
      let result:AnalysisReport|null=null;
      const detected=await analyzeGroq(next,detailed,controller.signal,(n,total)=>setMessage(`Groq analisando recorte ${n} de ${total}…`),r=>{result=r;},
        checkpoint,undefined,{modelId:groq.model,minIntervalMs:groq.minIntervalMs,
          onPartial:parts=>{if(token===task.current)applyDetected(parts,next);},
          onPending:(pending,failures)=>{if(token===task.current)setFlow({pending,failures,metrics:[...checkpoint.metrics],elapsedMs:Date.now()-checkpoint.startedAt,truncated:[...checkpoint.truncated]});},
          onWait:(seconds,reason,n,total)=>setMessage(`Recorte ${n} de ${total} · aguardando ${seconds} s (${reason==='rate'?'limite da Groq':'intervalo entre chamadas'}).`)
        });if(token!==task.current)return;
      const pending=Array.from({length:detailed?4:1},(_,i)=>i).filter(i=>!(i in checkpoint.results));
      setResumeGroq(pending.length>0);if(!pending.length)groqCheckpoint.current=null;
      setReport(result);
      const live=current.current;
      if(live.photo!==next.photo||live.width!==next.width||live.depth!==next.depth){setMessage('A placa mudou durante a análise. Execute novamente.');return;}
      applyDetected(detected,next);
      const failure=pending.map(i=>checkpoint.failures[i]?`Recorte ${i+1}: ${checkpoint.failures[i]}`:'').filter(Boolean).join(' · ');
      setMessage(pending.length?`Recortes pendentes · ${pending.map(i=>i+1).join(', ')}. ${failure||'Os resultados concluídos estão na planta.'}`:
        `${detected.length} componentes identificados. Confira os tipos na lista e gere o 3D.`);
    }catch(e){if(token===task.current){
      setResumeGroq(!!groqCheckpoint.current&&(groqCheckpoint.current.completed>0||groqCheckpoint.current.notBefore>Date.now()));
      setMessage(controller.signal.aborted?'Análise pausada. Você pode retomar os recortes concluídos.':e instanceof Error?e.message:'Falha na análise Groq.');
    }}
    finally{if(groqAbort.current===controller){groqAbort.current=null;setGroqRunning(false);}if(token===task.current)setBusy(false);}
  };
  const upload=async(f?:File)=>{
    if(!f)return;groqCheckpoint.current=null;setResumeGroq(false);const token=++task.current;setBusy(true);setCalibration(false);
    try{
      const photo=await loadBoardPhoto(f),img=await loadImage3D(photo);if(token!==task.current)return;
      const next:Model3D={...empty3D(),name:f.name.replace(/\.[^.]+$/,'').slice(0,120)||'PCB 3D',width:100,depth:clamp3(100*img.naturalHeight/img.naturalWidth,10,1000),photo};
      change(next);setReport(null);setWidth(String(next.width));setDepth(String(Number(next.depth.toFixed(2))));setSelected(null);
      setMessage('Foto carregada. Clique em Analisar com Groq para identificar os componentes.');
    }catch(e){if(token===task.current)setMessage(e instanceof Error?e.message:'Falha ao carregar a foto.');}
    finally{if(token===task.current)setBusy(false);if(photoInput.current)photoInput.current.value='';}
  };
  const importFile=async(f?:File)=>{
    if(!f)return;
    try{if(f.size>9_000_000)throw new Error('Arquivo muito grande.');const data:unknown=JSON.parse(await f.text());
      const next=valid3D(data)?upgrade3D(data):isBoard(data)?modelFromBoard(data):null;if(!next)throw new Error('JSON incompatível.');
      groqAbort.current?.abort();task.current++;setBusy(false);change(next);setWidth(String(next.width));setDepth(String(next.depth));setSelected(null);setCalibration(false);setMessage('Projeto aberto.');
    }catch(e){setMessage(e instanceof Error?e.message:'Falha ao abrir projeto.');}
    if(projectInput.current)projectInput.current.value='';
  };
  const importPcb=()=>{
    try{const data:unknown=JSON.parse(localStorage.getItem('yva-pcb-draft-v1')??'null');if(!isBoard(data))throw new Error('Nenhuma PCB local encontrada.');
      const next=modelFromBoard(data);groqAbort.current?.abort();task.current++;setBusy(false);change(next);setWidth(String(next.width));setDepth(String(next.depth));setSelected(null);setMessage('PCB local importada. Confira as alturas estimadas.');
    }catch(e){setMessage(e instanceof Error?e.message:'Falha ao importar PCB.');}
  };
  const resize=()=>{
    const w=Number(width.replace(',','.')),d=Number(depth.replace(',','.'));
    if(!Number.isFinite(w)||!Number.isFinite(d)||w<10||d<10||w>1000||d>1000){setMessage('Informe dimensões entre 10 e 1.000 mm.');return;}
    const sx=w/model.width,sy=d/model.depth;
    change({...model,width:w,depth:d,parts:model.parts.map(p=>({...p,x:p.x*sx,y:p.y*sy,w:p.w*sx,d:p.d*sy,h:p.kind&&!p.heightOverride?heightFor(p.kind,p.w*sx,p.d*sy):p.h}))});setMessage('Escala atualizada. Alturas estimadas foram recalculadas.');
  };
  const point=(e:ReactPointerEvent<SVGSVGElement>)=>{
    const el=plan.current!,matrix=el.getScreenCTM?.();let x:number,y:number;
    if(matrix&&el.createSVGPoint){const p=el.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(matrix.inverse());x=q.x;y=q.y;}
    else{const r=el.getBoundingClientRect();x=(e.clientX-r.left)/(r.width||1)*model.width;y=(e.clientY-r.top)/(r.height||1)*model.depth;}
    return {x:clamp3(x,0,model.width),y:clamp3(y,0,model.depth)};
  };
  const down=(e:ReactPointerEvent<SVGSVGElement>)=>{
    if(e.button!==0||model.parts.length>=300&&mode!=='select')return;
    const at=point(e),target=e.target as Element,part=target.closest('[data-body]'),handle=target.closest('[data-resize]');
    if(mode==='select'&&!part){setSelected(null);return;}
    const id=part?.getAttribute('data-body')??undefined;
    if(id)setSelected(id);
    drag.current={type:mode!=='select'?'draw':handle?'resize':'move',id,start:at,before:current.current,pointer:e.pointerId};
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move=(e:ReactPointerEvent<SVGSVGElement>)=>{
    const g=drag.current;if(!g||g.pointer!==e.pointerId)return;const at=point(e);
    if(g.type==='draw'){setPreview({x:Math.min(at.x,g.start.x),y:Math.min(at.y,g.start.y),w:Math.abs(at.x-g.start.x),d:Math.abs(at.y-g.start.y)});return;}
    const p=g.before.parts.find(a=>a.id===g.id);if(!p)return;
    const next=g.type==='move'?{...p,x:clamp3(p.x+at.x-g.start.x,0,model.width-p.w),y:clamp3(p.y+at.y-g.start.y,0,model.depth-p.d),origin:'manual' as const}:
      {...p,w:clamp3(at.x-p.x,.3,model.width-p.x),d:clamp3(at.y-p.y,.3,model.depth-p.y),origin:'manual' as const};
    if(g.type==='resize'&&next.kind&&!next.heightOverride)next.h=heightFor(next.kind,next.w,next.d);
    publish({...g.before,parts:g.before.parts.map(a=>a.id===p.id?next:a)});
  };
  const end=(e:ReactPointerEvent<SVGSVGElement>)=>{
    const g=drag.current;if(!g||g.pointer!==e.pointerId)return;
    if(g.type==='draw'&&mode==='draw'){
      const at=point(e),x=Math.min(at.x,g.start.x),y=Math.min(at.y,g.start.y),w=Math.abs(at.x-g.start.x),d=Math.abs(at.y-g.start.y);
      if(w>=.5&&d>=.5){const p=makeTypedBody(drawKind,x,y,w,d);change({...current.current,parts:withoutCoveredAuto([...current.current.parts,p])});setSelected(p.id);setMode('select');}
    }else if(current.current!==g.before){publish({...current.current,parts:withoutCoveredAuto(current.current.parts)});record(g.before);}
    drag.current=null;setPreview(null);
  };
  const exportModel=()=>{
    void (async()=>{const img=model.photo?await loadImage3D(model.photo):null;
      const t=textures3D(model,img);saveFile(filename(model.name)+'.glb',exportGlb(model,buildScene(model),t.photo,t.base));setMessage('Modelo GLB exportado.');
    })().catch(()=>setMessage('Não foi possível exportar o modelo.'));
  };
  return <section className="web-tool-panel se-editor pcb3d-editor">
    <header className="web-panel-heading"><h2>Reconstrução 3D de PCB</h2><p>Identifique os componentes na foto com a Groq, revise os tipos e gere os modelos 3D.</p></header>
    <div className="se-project">
      <label className="text-field"><span>Nome do modelo</span><input value={model.name} maxLength={120} onChange={e=>change({...model,name:e.target.value})}/></label>
      <button type="button" disabled={busy} onClick={()=>photoInput.current?.click()}>Enviar foto da placa</button>
      <input hidden ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>void upload(e.target.files?.[0])}/>
      <button type="button" onClick={importPcb}>Importar PCB local</button>
      <button type="button" onClick={()=>projectInput.current?.click()}>Abrir JSON</button>
      <input hidden ref={projectInput} type="file" accept=".json,application/json" onChange={e=>void importFile(e.target.files?.[0])}/>
      <button type="button" onClick={()=>saveFile(filename(model.name)+'.json',new Blob([JSON.stringify(model)],{type:'application/json'}))}>Salvar JSON</button>
      <button type="button" disabled={busy} onClick={exportModel}>Exportar 3D GLB</button>
    </div>
    <div className="se-project">
      <NumberInput label="Largura real (mm)" value={Number(width)||100} min={10} max={1000} onChange={n=>setWidth(String(n))}/>
      <NumberInput label="Altura da placa (mm)" value={Number(depth)||140} min={10} max={1000} onChange={n=>setDepth(String(n))}/>
      <button type="button" onClick={resize}>Aplicar escala</button>
      {model.photo&&<><button type="button" onClick={()=>setCalibration(!calibration)}>Alinhar foto pelos cantos</button><span className="se-hint">Se a foto tiver borda ou perspectiva, alinhe os 4 cantos antes de analisar.</span></>}
    </div>
    <div className="se-project">
      <button type="button" disabled={!model.photo||busy||!groq?.configured} onClick={()=>void runGroq()}>{resumeGroq&&groqCheckpoint.current&&matchesGroqCheckpoint(groqCheckpoint.current,model,detailed,groq?.model)?'Tentar recortes pendentes':'Analisar com Groq'}</button>
      <label><input type="checkbox" checked={detailed} disabled={busy} onChange={e=>setDetailed(e.target.checked)}/> Análise detalhada (4 recortes sobrepostos)</label>
      {groqRunning&&<button type="button" onClick={()=>groqAbort.current?.abort()}>Cancelar análise</button>}
      <span className="se-hint">{groq===null?'Verificando Groq…':groq.configured?`Modelo ${groq.model}`:'Configure GROQ_API_KEY no servidor. Veja docs/PCB_GROQ.md.'}</span>
    </div>
    <p className="se-hint">{detailed?'Estimativa: 4 chamadas sem falhas, até 12 tentativas no total.':'Modo econômico: 1 chamada sem falhas, até 3 tentativas.'} Cada resposta é limitada a 2.500 tokens. Recortes em cache não fazem chamadas. Intervalo mínimo de {Math.round((groq?.minIntervalMs??8000)/1000)} s.</p>
    {calibration&&model.photo&&<PhotoCalibration src={model.photo} side="top" width={model.width} height={model.depth} onCancel={()=>setCalibration(false)} onApply={src=>{setCalibration(false);change({...model,photo:src,parts:[]});setSelected(null);setMessage('Foto alinhada. Analise novamente com Groq.');}}/>}
    <div className="se-tools">
      <button type="button" disabled={!past.length||busy} onClick={undo}>Desfazer</button><button type="button" disabled={!future.length||busy} onClick={redo}>Refazer</button>
      <button type="button" disabled={busy} onClick={()=>{const m=example3D();change(m);setSelected(null);setCalibration(false);setMessage('Exemplo carregado.');}}>Carregar exemplo</button>
      <button type="button" onClick={()=>{groqAbort.current?.abort();task.current++;setBusy(false);change(empty3D());setReport(null);setWidth('100');setDepth('140');setSelected(null);setCalibration(false);}}>Novo modelo</button>
      {savedResistors.length?<><label>Meus resistores <select aria-label="Resistor salvo" value={savedResistorId} onChange={e=>setSavedResistorId(e.target.value)}><option value="">Selecione</option>{savedResistors.map(item=><option key={item.id} value={item.id}>{item.name||formatResistorValue(item.ohms)}</option>)}</select></label><button type="button" disabled={!savedResistorId} onClick={importSavedResistor}>Importar salvo</button></>:<span className="se-hint">Meus resistores está vazio. <a href="/ferramentas/codigo-cores-resistor">Salvar um na calculadora</a>.</span>}
    </div>
    <p role="status" className="se-status">{message||'Envie uma foto frontal e bem iluminada. As medidas e alturas serão estimadas.'}</p>
    {report&&<p className="se-hint">Análise · {report.received} registros recebidos · {report.invalid} inválidos · {report.duplicates} duplicatas · {report.retried} recorte(s) reprocessado(s) · {report.accepted} únicos.</p>}
    {flow&&<details><summary>Diagnóstico da análise Groq</summary>
      <p>Tempo decorrido · {(flow.elapsedMs/1000).toFixed(1)} s · {flow.metrics.length} chamadas · {flow.metrics.filter(m=>m.status===429).length} respostas 429.</p>
      {!!flow.pending.length&&<p>Pendentes · {flow.pending.map(i=>i+1).join(', ')}. {Object.entries(flow.failures).map(([i,msg])=>`Recorte ${Number(i)+1}: ${msg} `)}</p>}
      {!!flow.truncated.length&&<p>Resposta parcial recuperada nos recortes {flow.truncated.map(i=>i+1).join(', ')}. Confira a cobertura na planta.</p>}
      <ul>{flow.metrics.map((m,i)=><li key={i}>Recorte {m.crop??'—'} · HTTP {m.status} · entrada {m.inputTokens??'—'} · saída {m.outputTokens??'—'} tokens · {m.elapsedMs} ms · limite {m.limit??'—'}{m.truncated?' · resposta parcial recuperada':''}</li>)}</ul>
      <button type="button" onClick={()=>saveFile('diagnostico-groq.json',new Blob([JSON.stringify({...flow,componentes:current.current.parts.map(({label,kind,x,y,w,d,h,value})=>({label,kind,x,y,w,d,h,value}))},null,2)],{type:'application/json'}))}>Salvar diagnóstico JSON</button>
    </details>}
    <section className="pcb3d-identifications">
      <h3>1. Revisar detecções na foto 2D</h3>
      <p className="se-hint">Confirme somente caixas de componentes físicos. Itens sem confirmação não entram no 3D.</p>
      <button type="button" disabled={!model.parts.some(p=>p.origin==='auto')} onClick={clearDetections}>Apagar todas as detecções</button>
      {model.parts.length===0?<p>Nenhum componente identificado. Carregue a foto e analise com Groq.</p>:
        <div className="pcb3d-identifications-scroll"><table><thead><tr><th>Peça</th><th>Tipo</th><th>Valor lido</th><th>Dimensões (mm)</th><th>Confiança</th><th>Estado</th><th>Ações</th></tr></thead><tbody>
          {model.parts.map((p,i)=><tr key={p.id}>
            <td><input aria-label={`Identificação ${i+1}`} value={p.label} maxLength={80} onChange={e=>change({...model,parts:model.parts.map(q=>q.id===p.id?{...q,label:e.target.value}:q)})}/></td>
            <td><select aria-label={`Tipo da peça ${i+1}`} value={p.kind??''} onChange={e=>assignKind(p.id,e.target.value as ComponentKind)}><option value="">Definir tipo</option>{componentKinds.map(k=><option key={k} value={k}>{kindLabels[k]}</option>)}</select></td>
            <td>{p.value||'—'}</td><td>{p.w.toFixed(1)} × {p.d.toFixed(1)} × {p.h.toFixed(1)}</td><td>{p.confidence===undefined?'—':`${Math.round(p.confidence*100)}%`}</td>
            <td>{p.review?'A revisar':'No 3D'}</td><td><button type="button" onClick={()=>{setSelected(p.id);plan.current?.scrollIntoView?.({block:'center'});}}>Editar na planta</button> <button type="button" onClick={()=>{change({...model,parts:model.parts.filter(q=>q.id!==p.id)});if(selected===p.id)setSelected(null);}}>Excluir</button></td>
          </tr>)}
        </tbody></table></div>}
      <button type="button" disabled={busy||!model.parts.some(p=>p.review===false&&p.kind&&p.kind!=='other')} onClick={generateIdentified}>2. Gerar 3D dos confirmados</button>
    </section>
    <Pcb3DView model={renderModel} image={image} onPick={id=>{setSelected(id);window.setTimeout(()=>plan.current?.scrollIntoView?.({block:'center',behavior:'smooth'}),0);}}/>
    <div className="pcb3d-plan">
      <h3>Editar componentes na planta</h3>
      <label><input type="checkbox" checked={debug} onChange={e=>setDebug(e.target.checked)}/> Depuração na foto com tipos e medidas</label>
      <div className="se-tools">
        <button type="button" aria-pressed={mode==='select'} onClick={()=>setMode('select')}>Selecionar</button>
        <label className="text-field"><span>Tipo para adicionar</span><select value={drawKind} onChange={e=>setDrawKind(e.target.value as ComponentKind)}>{componentKinds.filter(k=>k!=='other').map(k=><option key={k} value={k}>{kindLabels[k]}</option>)}</select></label>
        <button type="button" aria-pressed={mode==='draw'} onClick={()=>setMode('draw')}>Adicionar na foto</button>
        <button type="button" disabled={!chosen} onClick={remove}>Excluir componente</button>
        <button type="button" disabled={!chosen} onClick={rotateChosen}>Girar 90°</button>
        <button type="button" disabled={!model.parts.some(p=>p.origin==='auto')||!model.parts.some(p=>p.origin==='manual')} onClick={()=>{const parts=withoutCoveredAuto(model.parts);if(parts.length!==model.parts.length){change({...model,parts});setSelected(null);setMessage(`${model.parts.length-parts.length} duplicata(s) automática(s) removida(s).`);}else setMessage('Nenhuma duplicata sobreposta encontrada.');}}>Remover duplicatas sobrepostas</button>
      </div>
        <p className="se-hint">{mode==='select'?'Clique em um volume para selecionar. Contornos tracejados são sugestões que precisam de confirmação.':'Clique e arraste sobre a foto para delimitar o componente.'}</p>
      {model.parts.some(p=>p.review)&&<label className="text-field"><span>Revisar sugestões</span><select value={chosen?.review?chosen.id:''} onChange={e=>setSelected(e.target.value||null)}><option value="">Escolher sugestão</option>{model.parts.filter(p=>p.review).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>}
      <svg ref={plan} className="pcb3d-plan-svg" viewBox={`0 0 ${model.width} ${model.depth}`} style={{aspectRatio:`${model.width}/${model.depth}`}} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{if(drag.current){publish(drag.current.before);drag.current=null;setPreview(null);}}} aria-label="Planta da placa para editar os volumes">
        <rect width={model.width} height={model.depth} fill="#276c4d"/>
        {model.photo&&<image href={model.photo} width={model.width} height={model.depth} preserveAspectRatio="none"/>}
        {model.parts.map((p,i)=><g key={p.id} data-body={p.id} strokeDasharray={p.review?'1.4 1':undefined}>
          {p.shape==='cylinder'||p.shape==='toroid'?<ellipse cx={p.x+p.w/2} cy={p.y+p.d/2} rx={p.w/2} ry={p.d/2} className={selected===p.id?'pcb3d-selected':'pcb3d-outline'}/>:
            <rect x={p.x} y={p.y} width={p.w} height={p.d} className={selected===p.id?'pcb3d-selected':'pcb3d-outline'}/>}
          {p.shape==='toroid'&&<ellipse cx={p.x+p.w/2} cy={p.y+p.d/2} rx={p.w*.18} ry={p.d*.18} className="pcb3d-outline"/>}
          <text x={p.x+p.w/2} y={p.y+p.d/2} fontSize={Math.max(model.width,model.depth)/85} textAnchor="middle" className="pcb3d-index">{i+1}{p.review?'?':''}</text>
          {debug&&<g pointerEvents="none">
            <rect x={p.x} y={p.y} width={p.w} height={p.d} fill="none" stroke="#00f5ff" strokeWidth={Math.max(model.width,model.depth)/450}/>
            <text x={p.x} y={p.y} fontSize={Math.max(model.width,model.depth)/90} fill="#fff" stroke="#15202a" strokeWidth=".65" paintOrder="stroke">
              <tspan x={p.x} dy={p.y<model.depth/35?'1em':'-1.2em'}>{p.label} · {p.kind?kindLabels[p.kind]:'Sem tipo'}</tspan>
              <tspan x={p.x} dy="1.1em">{p.w.toFixed(1)} × {p.d.toFixed(1)} × {p.h.toFixed(1)} mm</tspan>
            </text>
          </g>}
          {selected===p.id&&<circle data-resize="true" cx={p.x+p.w} cy={p.y+p.d} r={Math.max(model.width,model.depth)/150} className="pcb3d-handle"/>}
        </g>)}
        {preview&&<rect x={preview.x} y={preview.y} width={preview.w} height={preview.d} className="pcb3d-selected"/>}
      </svg>
      {chosen&&<div className="se-properties">
        <label className="text-field"><span>Tipo de componente</span><select value={chosen.kind??''} onChange={e=>assignKind(chosen.id,e.target.value as ComponentKind)}><option value="" disabled>Sem tipo definido</option>{componentKinds.map(k=><option key={k} value={k}>{kindLabels[k]}</option>)}</select></label>
        {chosen.review&&<button type="button" disabled={!chosen.kind||chosen.kind==='other'} onClick={()=>{if(chosen.kind&&chosen.kind!=='other'){updatePart({review:false,shape:shapeForKind(chosen.kind),texture:false});setMessage('Componente confirmado no modelo 3D.');}}}>Confirmar componente no 3D</button>}
        <label className="text-field"><span>Identificação</span><input value={chosen.label} maxLength={80} onChange={e=>updatePart({label:e.target.value})}/></label>
        <NumberInput label="X (mm)" value={chosen.x} min={0} max={model.width-chosen.w} onChange={n=>updatePart({x:n})}/>
        <NumberInput label="Y (mm)" value={chosen.y} min={0} max={model.depth-chosen.d} onChange={n=>updatePart({y:n})}/>
        <NumberInput label="Largura (mm)" value={chosen.w} min={.3} max={model.width-chosen.x} onChange={n=>updatePart({w:n})}/>
        <NumberInput label="Profundidade (mm)" value={chosen.d} min={.3} max={model.depth-chosen.y} onChange={n=>updatePart({d:n})}/>
        <NumberInput label="Altura do componente (mm)" value={chosen.h} min={.2} max={200} onChange={n=>updatePart({h:n})}/>
        <label className="text-field"><span>Cor lateral</span><input type="color" value={chosen.color} onChange={e=>updatePart({color:e.target.value})}/></label>
        {chosen.shape==='cylinder'&&<label className="text-field"><span>Acabamento do topo</span><select value={chosen.finish??'plain'} onChange={e=>updatePart({finish:e.target.value as 'plain'|'metal-cap'})}><option value="plain">Liso</option><option value="metal-cap">Tampa metálica</option></select></label>}
        <label><input type="checkbox" checked={chosen.texture} disabled={!model.photo} onChange={e=>updatePart({texture:e.target.checked})}/> Projetar foto no topo (pode distorcer)</label>
      </div>}
      <p className="se-hint">{model.parts.filter(p=>!p.review).length} volume(s) no 3D · {model.parts.filter(p=>p.review).length} sugestão(ões) para revisar.</p>
    </div>
    <p className="electronics-note">Reconstrução visual aproximada. Uma foto única não mede alturas, identifica todos os componentes ou revela a face inferior e camadas internas. Ajuste as dimensões e os volumes antes de usar o GLB como referência.</p>
  </section>;
}
