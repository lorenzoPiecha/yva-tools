import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { definitions, GRID, WIDTH, HEIGHT, resolveEndpoint, wirePath, makePart, makeId, blankSchematic, templateSchematic, removePart, isSchematic, unconnectedPinPoints, normalizeWires, type Schematic, type Kind, type Endpoint, type Point, type TemplateKind } from './schematicModel';
import { PlacedSymbol, SymbolIcon } from './SchematicSymbols';
import { PartLookup } from './CircuitVisuals';
import { formatResistorValue, readMyResistors, recalculateResistorSnapshot, type ResistorSnapshot } from './resistorLibrary';
import './schematic-editor.css';

type Tool = 'select' | 'wire' | Kind;
type Selection = { type: 'part' | 'wire'; id: string } | null;
const DRAFT = 'yva-schematic-draft-v1';
const LIBRARY = 'yva-schematic-library-v1';
function readDraft(): Schematic {
  try { const data: unknown = JSON.parse(localStorage.getItem(DRAFT) ?? 'null'); return isSchematic(data) ? data : blankSchematic(); }
  catch { return blankSchematic(); }
}
function readLibrary(): Schematic[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(LIBRARY) ?? '[]'); return Array.isArray(data) ? data.filter(isSchematic) : []; }
  catch { return []; }
}
function download(name: string, body: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const filename = (name: string) => name.trim().replace(/[^a-zA-Z0-9_-]+/g, '-') || 'esquema';
const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
type CanvasView = {x:number;y:number;width:number;height:number};
const baseView = ():CanvasView => ({x:0,y:0,width:WIDTH*GRID,height:HEIGHT*GRID});
function drawingBounds(doc:Schematic):CanvasView {
  if (!doc.parts.length && !doc.wires.length) return baseView();
  const xs:number[]=[],ys:number[]=[];
  for (const part of doc.parts) {
    const x=part.x*GRID,y=part.y*GRID,vertical=['ic8','ic14','ic16','ic20'].includes(part.kind)?Math.max(...definitions[part.kind].pins.map(pin=>Math.abs(pin.y)))*20+24:76;
    xs.push(x-80,x+80);ys.push(y-vertical,y+vertical);
  }
  for (const wire of doc.wires) for (const endpoint of [wire.from,wire.to]) {
    const point=resolveEndpoint(endpoint,doc.parts);if(point){xs.push(point.x*GRID);ys.push(point.y*GRID);}
  }
  const pad=30,minX=Math.min(...xs)-pad,minY=Math.min(...ys)-pad,maxX=Math.max(...xs)+pad,maxY=Math.max(...ys)+pad;
  return {x:minX,y:minY,width:maxX-minX,height:maxY-minY};
}
const paletteGroups: Array<{name:string;kinds:Kind[]}> = [
  {name:'Passivos',kinds:['resistor','capacitor','polarCap','inductor','fuse','crystal','pot','switch','relay','transformer']},
  {name:'Semicondutores',kinds:['diode','zener','led','transistor','transistorNpn','transistorPnp','mosfet','mosfetN','mosfetP']},
  {name:'CIs',kinds:['opamp','ic','ic8','ic14','ic16','ic20']},
  {name:'Fontes',kinds:['source','battery','ground']},
  {name:'Conectores',kinds:['connector','connector4','testpoint','junction']},
];
const e24 = [10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
const standardWatts = [{value:.125,label:'1/8 W'},{value:.25,label:'1/4 W'},{value:.5,label:'1/2 W'},{value:1,label:'1 W'},{value:2,label:'2 W'},{value:3,label:'3 W'},{value:5,label:'5 W'},{value:10,label:'10 W'}];
export type ResistorCalculation = {ok:true;calculated:number;commercial:number;currentMa:number;power:number;rating:{value:number;label:string}} | {ok:false;error:string};
export function calculateResistor(vsource:number,vled:number,currentMa:number):ResistorCalculation {
  if (![vsource,vled,currentMa].every(Number.isFinite) || vsource <= vled || vled < 0 || currentMa <= 0) return {ok:false,error:'Informe valores válidos e Vfonte maior que Vled.'};
  const calculated = (vsource-vled)/(currentMa/1000), exponent = Math.floor(Math.log10(calculated))-1, scale = 10**exponent, normalized = calculated/scale;
  const commercial = (e24.find(value => value >= normalized-1e-10) ?? 100) * scale;
  const actualCurrent = (vsource-vled)/commercial*1000, power = (vsource-vled)**2/commercial;
  const rating = standardWatts.find(item => item.value >= 2*power) ?? {value:10,label:'10 W'};
  return {ok:true,calculated,commercial,currentMa:actualCurrent,power,rating};
}
const formatOhms = (value:number) => value >= 1_000_000 ? `${Number((value/1_000_000).toPrecision(3)).toLocaleString('pt-BR')} MΩ` : value >= 1_000 ? `${Number((value/1_000).toPrecision(3)).toLocaleString('pt-BR')} kΩ` : `${Number(value.toPrecision(3)).toLocaleString('pt-BR')} Ω`;
const formatNumber = (value:number,digits=1) => value.toLocaleString('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits});

export function SchematicEditor() {
  const [doc, setDoc] = useState<Schematic>(readDraft);
  const current = useRef(doc);
  const [past, setPast] = useState<Schematic[]>([]);
  const [future, setFuture] = useState<Schematic[]>([]);
  const [tool, setTool] = useState<Tool>('select');
  const [selection, setSelection] = useState<Selection>(null);
  const [editing, setEditing] = useState<{id:string; value:string} | null>(null);
  const editingRef = useRef<string | null>(null);
  const [start, setStart] = useState<Endpoint | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [library, setLibrary] = useState<Schematic[]>(readLibrary);
  const [libraryIndex, setLibraryIndex] = useState('');
  const [paletteQuery, setPaletteQuery] = useState('');
  const [savedResistors] = useState<ResistorSnapshot[]>(readMyResistors);
  const [savedResistorId,setSavedResistorId] = useState('');
  const [pendingResistor,setPendingResistor] = useState<ResistorSnapshot|null>(null);
  const [zoom, setZoom] = useState(100);
  const [view,setView]=useState<CanvasView>(baseView);
  const viewRef=useRef(view); viewRef.current=view;
  const spaceDown=useRef(false);
  const pan=useRef<{x:number;y:number;view:CanvasView;pointer:number}|null>(null);
  const [template, setTemplate] = useState<TemplateKind>('divider');
  const [message, setMessage] = useState('');
  const [draftSaved, setDraftSaved] = useState(true);
  const svg = useRef<SVGSVGElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [sourceVoltage, setSourceVoltage] = useState('12');
  const [ledVoltage, setLedVoltage] = useState('2');
  const [ledColor, setLedColor] = useState('vermelho');
  const [currentMilliamp, setCurrentMilliamp] = useState('10');
  const file = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: string; origin: Point; before: Schematic; pointer: number } | null>(null);
  const wireDrag=useRef<{id:string;origin:Point;before:Schematic;pointer:number}|null>(null);
  const publish = (next: Schematic) => { current.current = next; setDoc(next); };
  // History snapshots must be captured before React evaluates its updater.
  const record = (before: Schematic) => { setPast(p => [...p.slice(-79), before]); setFuture([]); };
  const change = (next: Schematic) => { record(current.current); publish(next); };
  useEffect(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify(doc)); setDraftSaved(true); }
    catch { setDraftSaved(false); }
  }, [doc]);
  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === workspace.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFullscreen = async () => {
    const target = workspace.current;
    if (!target) return;
    try {
      if (document.fullscreenElement === target) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch { setMessage('A tela cheia não está disponível neste navegador.'); }
  };
  const resetInteraction = () => { setSelection(null); setStart(null); setCursor(null); };
  const undo = () => {
    if (!past.length) return;
    const previous = past[past.length - 1]!;
    const before = current.current;
    setFuture(f => [...f, before]); setPast(p => p.slice(0,-1)); publish(previous); resetInteraction();
  };
  const redo = () => {
    if (!future.length) return;
    const next = future[future.length - 1]!;
    const before = current.current;
    setPast(p => [...p.slice(-79), before]); setFuture(f => f.slice(0,-1)); publish(next); resetInteraction();
  };
  const selectedPart = selection?.type === 'part' ? doc.parts.find(p => p.id === selection.id) : undefined;
  const calculation = calculateResistor(Number(sourceVoltage.replace(',','.')),Number(ledVoltage.replace(',','.')),Number(currentMilliamp.replace(',','.')));
  const openResistorCalculator = () => {
    if (selectedPart?.kind === 'led') {
      const value = selectedPart.value.toLocaleLowerCase('pt-BR');
      const color = value.includes('azul') || value.includes('branco') ? 'azul/branco' : value.includes('verde') ? 'verde' : value.includes('amarelo') ? 'amarelo' : 'vermelho';
      const voltage = ({'vermelho':'2','amarelo':'2.1','verde':'2.2','azul/branco':'3'} as Record<string,string>)[color]!;
      setLedColor(color); setLedVoltage(voltage);
    }
    setCalculatorOpen(true);
  };
  const applyResistorCalculation = () => {
    if (!selectedPart || !calculation.ok) return;
    const value = formatOhms(calculation.commercial);
    if (selectedPart.kind === 'resistor') {
      change({...current.current,parts:current.current.parts.map(part => part.id === selectedPart.id ? {...part,value} : part)});
    } else {
      if (current.current.parts.length >= 500) { setMessage('Limite de 500 componentes atingido.'); return; }
      const x = selectedPart.x+5;
      const resistor = makePart('resistor',x,selectedPart.y,current.current.parts);
      resistor.value = value;
      change({...current.current,parts:[...current.current.parts,resistor]}); setSelection({type:'part',id:resistor.id});
    }
    setCalculatorOpen(false); setMessage('Valor do resistor aplicado.');
  };
  const beginEdit = (id: string) => {
    const part = current.current.parts.find(p => p.id === id);
    if (!part) return;
    editingRef.current = id; setEditing({id,value:part.value}); setSelection({type:'part',id}); drag.current = null;
  };
  const finishEdit = (save: boolean) => {
    if (!editing || editingRef.current !== editing.id) return;
    editingRef.current = null;
    if (save) {
      const d = current.current;
      if (d.parts.find(p => p.id === editing.id)?.value !== editing.value) change({...d,parts:d.parts.map(p => {
        if (p.id !== editing.id) return p;
        const resistor=p.resistor?recalculateResistorSnapshot(editing.value,p.resistor):undefined;
        return {...p,value:editing.value,...(p.resistor?{resistor}: {})};
      })});
    }
    setEditing(null);
  };
  const remove = () => {
    if (!selection) return;
    const d = current.current;
    change(selection.type === 'part' ? removePart(d, selection.id) : { ...d, wires: d.wires.filter(w => w.id !== selection.id) });
    resetInteraction();
  };
  const rotate = () => {
    if (!selectedPart) return;
    change({ ...current.current, parts: current.current.parts.map(p => p.id === selectedPart.id ? { ...p, rotation: (p.rotation + 1) % 4 } : p) });
  };
  const centerPoint=(p:Point)=>{const v=viewRef.current,w=v.width,h=v.height;setView({x:p.x*GRID-w/2,y:p.y*GRID-h/2,width:w,height:h});};
  const duplicate = () => {
    if (!selectedPart) return;
    if (doc.parts.length >= 500) { setMessage('Limite de 500 componentes atingido.'); return; }
    const p = makePart(selectedPart.kind, selectedPart.x + 3, selectedPart.y + 3, doc.parts);
    p.rotation = selectedPart.rotation; p.value = selectedPart.value;
    change({ ...current.current, parts: [...current.current.parts, p] }); setSelection({type:'part', id:p.id});
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if(e.code==='Space' && !(e.target instanceof HTMLElement && ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))){spaceDown.current=true;e.preventDefault();}
      if (e.target instanceof HTMLElement && (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName) || e.target.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.key === 'Escape') { setTool('select'); setPendingResistor(null); resetInteraction(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { if (selection) { e.preventDefault(); remove(); } }
      else if (e.key.toLowerCase() === 'r' && selectedPart) { e.preventDefault(); rotate(); }
    };
    const up=(e:Event)=>{if(e instanceof KeyboardEvent && e.code!=='Space')return;spaceDown.current=false;}; window.addEventListener('keydown', key);window.addEventListener('keyup',up);window.addEventListener('blur',up); return () => {window.removeEventListener('keydown', key);window.removeEventListener('keyup',up);window.removeEventListener('blur',up);};
  });
  const pointAt = (e: ReactPointerEvent<SVGSVGElement>): Point => {
    const el = svg.current!;
    const matrix = el.getScreenCTM?.();
    if (matrix && el.createSVGPoint) {
      const p = el.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(matrix.inverse());
      return { x: Math.round(q.x / GRID), y: Math.round(q.y / GRID) };
    }
    const b = el.getBoundingClientRect();
    const v=viewRef.current; return { x: Math.round((v.x+(e.clientX-b.left)/(b.width||1)*v.width)/GRID), y: Math.round((v.y+(e.clientY-b.top)/(b.height||1)*v.height)/GRID) };
  };
  const pointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button === 2) { e.preventDefault(); setTool('select'); setPendingResistor(null); resetInteraction(); return; }
    if (e.button===1 || (e.button===0 && spaceDown.current) || (e.button===0 && tool==='select' && !(e.target as Element).closest('[data-part],[data-wire]'))) { e.preventDefault(); pan.current={x:e.clientX,y:e.clientY,view:viewRef.current,pointer:e.pointerId}; e.currentTarget.setPointerCapture?.(e.pointerId); return; }
    if (e.button !== 0) return;
    const at = pointAt(e); const target = e.target as Element;
    const pin = target.closest('[data-pin]'); const part = target.closest('[data-part]'); const wire = target.closest('[data-wire]');
    if (tool !== 'wire' && target.closest('[data-edit-value]') && part) { setTool('select'); beginEdit(part.getAttribute('data-part')!); return; }
    if (tool === 'wire') {
      let end: Endpoint = pin && part ? { part: part.getAttribute('data-part')!, pin: Number(pin.getAttribute('data-pin')) } : at;
      if (!pin && wire) {
        const id = wire.getAttribute('data-wire')!; const d = current.current; const w = d.wires.find(item => item.id === id);
        if (w) {
          const a = resolveEndpoint(w.from,d.parts), b = resolveEndpoint(w.to,d.parts);
          if (a && b) {
            const onHorizontal = at.y === a.y && at.x >= Math.min(a.x,b.x) && at.x <= Math.max(a.x,b.x);
            const onVertical = at.x === b.x && at.y >= Math.min(a.y,b.y) && at.y <= Math.max(a.y,b.y);
            if (onHorizontal || onVertical) {
              if (samePoint(at,a)) end = w.from;
              else if (samePoint(at,b)) end = w.to;
              else { change({ ...d, wires: normalizeWires([...d.wires.filter(item => item.id !== id), {id:makeId(),from:w.from,to:at}, {id:makeId(),from:at,to:w.to}],d.parts) }); }
            }
          }
        }
      }
      if (!start) { setStart(end); setCursor(at); return; }
      const d = current.current; const a = resolveEndpoint(start,d.parts), b = resolveEndpoint(end,d.parts);
      if (d.wires.length >= 1500) { setMessage('Limite de 1.500 fios atingido.'); return; }
      if (a && b && !samePoint(a,b)) change({ ...d, wires: normalizeWires([...d.wires, {id:makeId(),from:start,to:end}],d.parts) });
      setStart(end); setCursor(at); return;
    }
    if (tool !== 'select') {
      if (current.current.parts.length >= 500) { setMessage('Limite de 500 componentes atingido.'); return; }
      const p = makePart(tool, at.x, at.y, current.current.parts);
      if (tool==='resistor' && pendingResistor) { p.value=formatResistorValue(pendingResistor.ohms); p.resistor={...pendingResistor,colors:[...pendingResistor.colors]}; }
      change({ ...current.current, parts: [...current.current.parts,p] }); setSelection(null);
      if (e.shiftKey) setCursor(at); else { setTool('select'); setPendingResistor(null); setCursor(null); }
      return;
    }
    if (part) {
      const id = part.getAttribute('data-part')!; const p = current.current.parts.find(item => item.id === id);
      if (!p) return;
      setSelection({type:'part',id}); drag.current = { id, origin: at, before: current.current, pointer: e.pointerId };
      e.currentTarget.setPointerCapture?.(e.pointerId); return;
    }
    if(wire){const id=wire.getAttribute('data-wire')!;setSelection({type:'wire',id});wireDrag.current={id,origin:at,before:current.current,pointer:e.pointerId};e.currentTarget.setPointerCapture?.(e.pointerId);return;}
    setSelection(null);
  };
  const pointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const activePan=pan.current; if(activePan && activePan.pointer===e.pointerId){const b=e.currentTarget.getBoundingClientRect();setView({...activePan.view,x:activePan.view.x-(e.clientX-activePan.x)/(b.width||1)*activePan.view.width,y:activePan.view.y-(e.clientY-activePan.y)/(b.height||1)*activePan.view.height});return;}
    const at = pointAt(e); setCursor(at);
    const wd=wireDrag.current;if(wd&&wd.pointer===e.pointerId){const dx=at.x-wd.origin.x,dy=at.y-wd.origin.y;publish({...wd.before,wires:wd.before.wires.map(w=>w.id!==wd.id?w:{...w,from:'part'in w.from?w.from:{x:w.from.x+dx,y:w.from.y+dy},to:'part'in w.to?w.to:{x:w.to.x+dx,y:w.to.y+dy}})});return;}
    const d = drag.current; if (!d || d.pointer !== e.pointerId) return;
    const original = d.before.parts.find(p => p.id === d.id); if (!original) return;
    const x = original.x + at.x - d.origin.x, y = original.y + at.y - d.origin.y;
    publish({ ...d.before, parts: d.before.parts.map(p => p.id === d.id ? {...p,x,y} : p) });
  };
  const endDrag = () => {
    if(pan.current){pan.current=null;return;}
    const wd=wireDrag.current;if(wd){const a=wd.before.wires.find(w=>w.id===wd.id),b=current.current.wires.find(w=>w.id===wd.id);if(a&&b&&JSON.stringify(a)!==JSON.stringify(b))record(wd.before);wireDrag.current=null;return;}
    const d = drag.current; if (!d) return;
    const old = d.before.parts.find(p => p.id === d.id), now = current.current.parts.find(p => p.id === d.id);
    if (old && now && !samePoint(old,now)) record(d.before);
    drag.current = null;
  };
  const save = () => {
    const d = current.current;
    if (!d.name.trim()) { setMessage('Dê um nome ao esquema.'); return; }
    const next = [...library.filter(item => item.name !== d.name), structuredClone(d)];
    try { localStorage.setItem(LIBRARY, JSON.stringify(next)); setLibrary(next); setLibraryIndex(String(next.length-1)); setMessage('Esquema salvo neste navegador.'); }
    catch { setMessage('Não foi possível salvar neste navegador. Exporte o arquivo JSON.'); }
  };
  const load = () => {
    const item = library[Number(libraryIndex)];
    if (!libraryIndex || !item) return;
    change(structuredClone(item)); resetInteraction(); setTool('select'); setMessage('Esquema aberto.');
  };
  const importFile = async (f?: File) => {
    if (!f) return;
    try {
      if (f.size > 1_000_000) throw new Error();
      const data: unknown = JSON.parse(await f.text());
      if (!isSchematic(data)) throw new Error();
      change(data); resetInteraction(); setTool('select'); setMessage('Arquivo importado.');
    } catch { setMessage('Arquivo inválido ou incompatível. Escolha um JSON exportado pelo editor.'); }
    if (file.current) file.current.value = '';
  };
  const centerView=()=>{const bounds=drawingBounds(current.current);setView(bounds);setZoom(Math.round(96000/bounds.width));};
  const selectZoom=(next:number)=>{const v=viewRef.current,width=96000/next,height=v.height*width/v.width;setView({x:v.x+(v.width-width)/2,y:v.y+(v.height-height)/2,width,height});setZoom(next);};
  const onWheel=(e:React.WheelEvent<SVGSVGElement>)=>{if(!e.ctrlKey&&!e.shiftKey)return;e.preventDefault();const b=e.currentTarget.getBoundingClientRect(),v=viewRef.current;if(e.ctrlKey){const factor=e.deltaY<0?.88:1.14,px=(e.clientX-b.left)/(b.width||1),py=(e.clientY-b.top)/(b.height||1),width=clamp(v.width*factor,120,9600),height=v.height*width/v.width;setView({x:v.x+px*(v.width-width),y:v.y+py*(v.height-height),width,height});setZoom(Math.round(96000/width));}else setView({...v,x:v.x+e.deltaY/(b.height||1)*v.width});};
  const exportSvg = () => {
    if (!svg.current) return;
    const clone = svg.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('[data-editor-only]').forEach(n => n.remove());
    clone.removeAttribute('class'); clone.removeAttribute('style');
    clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
    const bounds=drawingBounds(doc); clone.setAttribute('viewBox',`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`); clone.setAttribute('width',String(bounds.width)); clone.setAttribute('height',String(bounds.height));
    const style = document.createElementNS('http://www.w3.org/2000/svg','style');
    style.textContent = '.se-symbol{stroke:#17212b;stroke-width:2.5;fill:none;stroke-linecap:round;stroke-linejoin:round}.se-symbol rect,.se-symbol circle{fill:white}.se-value-text{fill:#17212b;stroke:none;font:14px sans-serif}.se-pin-number{fill:#17212b;stroke:none;font:12px sans-serif}.se-wire{stroke:#17634b;stroke-width:2.5;fill:none}.se-junction,.se-connection{fill:#17634b}';
    clone.prepend(style);
    const bg = document.createElementNS('http://www.w3.org/2000/svg','rect');
    bg.setAttribute('x',String(bounds.x)); bg.setAttribute('y',String(bounds.y)); bg.setAttribute('width',String(bounds.width)); bg.setAttribute('height',String(bounds.height)); bg.setAttribute('fill','white'); clone.prepend(bg);
    download(filename(doc.name)+'.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml');
  };
  const counts = new Map<string,number>();
  for (const w of doc.wires) for (const e of [w.from,w.to]) {
    const p = resolveEndpoint(e,doc.parts); if (p) { const key = `${p.x},${p.y}`; counts.set(key,(counts.get(key) ?? 0)+1); }
  }
  const loose = unconnectedPinPoints(doc);
  const bom = new Map<string,number>();
  doc.parts.filter(p => !['ground','junction'].includes(p.kind)).forEach(p => {
    const key = `${definitions[p.kind].name}${p.value ? ' · '+p.value : ''}`; bom.set(key,(bom.get(key) ?? 0)+1);
  });
  const chooseTool = (next: Tool) => { setTool(next); setPendingResistor(null); resetInteraction(); };
  const importSavedResistor = () => {
    const resistor=savedResistors.find(item=>item.id===savedResistorId);
    if (!resistor) return;
    setPendingResistor({...resistor,colors:[...resistor.colors]}); setTool('resistor'); resetInteraction();
    setMessage(`Resistor ${formatResistorValue(resistor.ohms)} pronto. Clique na grade para colocar.`);
  };
  const visibleGroups = paletteGroups.map(group => ({...group,kinds:group.kinds.filter(kind => definitions[kind].name.toLocaleLowerCase('pt-BR').includes(paletteQuery.trim().toLocaleLowerCase('pt-BR')))})).filter(group => group.kinds.length);
  const startAt = start ? resolveEndpoint(start,doc.parts) : null;
  return <section className="web-tool-panel se-editor">
    <header className="web-panel-heading"><h2>Editor de esquemas elétricos</h2><p>Monte o esquema de uma placa com símbolos, fios e valores. Salve o projeto para continuar depois.</p></header>
    <p><a className="text-button" href="/ferramentas/editor-pcb">Abrir editor de PCB</a></p>
    <div className="se-project se-project-bar" aria-label="Arquivo do projeto">
      <label className="text-field"><span>Nome do esquema</span><input maxLength={120} value={doc.name} onChange={e => change({...doc,name:e.target.value})}/></label>
      <button type="button" onClick={() => { change(blankSchematic()); chooseTool('select'); setMessage('Novo esquema criado.'); }}>Novo</button>
      <button type="button" onClick={save}>Salvar projeto</button>
      <label className="text-field"><span>Projetos salvos</span><select value={libraryIndex} onChange={e => setLibraryIndex(e.target.value)}><option value="">Selecione</option>{library.map((item,i) => <option key={i} value={i}>{item.name}</option>)}</select></label>
      <button type="button" disabled={!libraryIndex} onClick={load}>Abrir projeto</button>
      <label className="text-field"><span>Modelo inicial</span><select value={template} onChange={e => setTemplate(e.target.value as TemplateKind)}><option value="divider">Divisor de tensão</option><option value="led">LED com resistor</option><option value="rc">Filtro RC</option><option value="zener">Regulador Zener</option><option value="555">Timer 555 astável</option></select></label>
      <button type="button" onClick={() => { change(templateSchematic(template)); chooseTool('select'); }}>Carregar modelo</button>
      <button type="button" onClick={() => download(filename(doc.name)+'.json',JSON.stringify(doc,null,2),'application/json')}>Exportar JSON</button>
      <button type="button" onClick={exportSvg}>Exportar SVG</button>
      <button type="button" onClick={() => file.current?.click()}>Importar JSON</button>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => void importFile(e.target.files?.[0])}/>
    </div>
    <p className="se-status" role="status">{message || (draftSaved ? 'Rascunho salvo neste navegador.' : 'Rascunho não salvo. Exporte o JSON para guardar.')}</p>
    <div className="se-tools">
      <button type="button" aria-pressed={tool === 'select'} onClick={() => chooseTool('select')}>Selecionar</button>
      <button type="button" aria-pressed={tool === 'wire'} onClick={() => chooseTool('wire')}>Ligar fios</button>
      <button type="button" disabled={!past.length} onClick={undo}>Desfazer</button><button type="button" disabled={!future.length} onClick={redo}>Refazer</button>
      <button type="button" disabled={!selectedPart} onClick={rotate}>Girar</button><button type="button" disabled={!selectedPart} onClick={duplicate}>Duplicar</button>
      <button type="button" disabled={!selectedPart} onClick={() => selectedPart && beginEdit(selectedPart.id)}>Editar valor</button>
      {selectedPart && ['resistor','led'].includes(selectedPart.kind) && <button type="button" onClick={openResistorCalculator}>Calcular resistor</button>}
      <button type="button" disabled={!selection} onClick={remove}>Excluir</button><button type="button" onClick={centerView}>Centralizar</button>
      <label>Zoom <select value={zoom} onChange={e => selectZoom(Number(e.target.value))}>{[25,50,75,100,125,150,200,300,400].map(n => <option key={n} value={n}>{n}%</option>)}</select></label>
    </div>
    {calculatorOpen && selectedPart && ['resistor','led'].includes(selectedPart.kind) && <section className="se-calculator" aria-label="Cálculo do resistor">
      <h3>Calcular resistor</h3>
      <label>Vfonte (V)<input inputMode="decimal" value={sourceVoltage} onChange={e => setSourceVoltage(e.target.value)} aria-label="Vfonte (V)"/></label>
      <label>Cor do LED<select value={ledColor} onChange={e => { const color=e.target.value; setLedColor(color); setLedVoltage(({'vermelho':'2','amarelo':'2.1','verde':'2.2','azul/branco':'3'} as Record<string,string>)[color]!); }} aria-label="Cor do LED"><option value="vermelho">Vermelho · 2 V</option><option value="amarelo">Amarelo · 2,1 V</option><option value="verde">Verde · 2,2 V</option><option value="azul/branco">Azul/branco · 3 V</option></select></label>
      <label>Vled (V)<input inputMode="decimal" value={ledVoltage} onChange={e => setLedVoltage(e.target.value)} aria-label="Vled (V)"/></label>
      <label>I (mA)<input inputMode="decimal" value={currentMilliamp} onChange={e => setCurrentMilliamp(e.target.value)} aria-label="I (mA)"/></label>
      {calculation.ok ? <p className="se-calculator-result" role="status">R calculado: {formatNumber(calculation.calculated)} Ω · R comercial: {formatOhms(calculation.commercial)} · I real: {formatNumber(calculation.currentMa)} mA · P: {formatNumber(calculation.power,3)} W · Potência comercial (≥ 2P): {calculation.rating.label}</p> : <p className="se-calculator-error" role="alert">{calculation.error}</p>}
      <button type="button" disabled={!calculation.ok} onClick={applyResistorCalculation}>Aplicar</button>
      <button type="button" onClick={() => setCalculatorOpen(false)}>Fechar</button>
    </section>}
    <div className="se-workspace" ref={workspace}>
      <aside className="se-palette-panel" aria-label="Paleta de componentes">
        <h3>Componentes</h3>
        <label className="se-palette-search"><span>Buscar componente</span><input type="search" value={paletteQuery} onChange={e => setPaletteQuery(e.target.value)} placeholder="Ex.: resistor"/></label>
        {savedResistors.length ? <div className="se-saved-resistor-import"><label><span>Meus resistores</span><select aria-label="Resistor salvo" value={savedResistorId} onChange={e=>setSavedResistorId(e.target.value)}><option value="">Selecione</option>{savedResistors.map(item=><option key={item.id} value={item.id}>{item.name||formatResistorValue(item.ohms)}</option>)}</select></label><button type="button" disabled={!savedResistorId} onClick={importSavedResistor}>Importar salvo</button></div> : <p className="se-library-empty">Meus resistores está vazio. <a href="/ferramentas/codigo-cores-resistor">Salvar um na calculadora</a>.</p>}
        <div className="se-palette-groups" aria-label="Componentes">
          {visibleGroups.map(group => <section className="se-palette-group" key={group.name}>
            <h4>{group.name}</h4>
            <div className="se-palette">{group.kinds.map(kind => <button type="button" key={kind} aria-pressed={tool === kind} onClick={() => chooseTool(tool === kind ? 'select' : kind)}><SymbolIcon kind={kind}/>{definitions[kind].name}</button>)}</div>
          </section>)}
          {!visibleGroups.length && <p className="se-palette-empty">Nenhum componente encontrado.</p>}
        </div>
      </aside>
      <div className="se-workarea">
        <div className="se-canvas-heading">
          <p className="se-hint">{pendingResistor ? `Clique na grade para colocar: ${pendingResistor.name||formatResistorValue(pendingResistor.ohms)}. Shift+clique repete.` : tool === 'wire' ? 'Clique em um pino e depois em outro pino, fio ou ponto da grade. Esc encerra a ligação.' : tool === 'select' ? 'Clique no valor dentro do componente para editar. Arraste para mover. R gira, Delete exclui e Ctrl+Z desfaz.' : `Clique na grade para colocar: ${definitions[tool].name}. Shift+clique repete; Esc, botão direito ou reclicar no componente cancela.`}</p>
          <button type="button" className="se-fullscreen" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? 'Sair da tela cheia' : 'Abrir em tela cheia'}>{isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}</button>
        </div>
        <div className="se-scroll"><svg ref={svg} className="se-canvas" viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} onWheel={onWheel} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerLeave={() => { if (!drag.current) setCursor(null); }} onContextMenu={e => e.preventDefault()} aria-label="Área de edição do esquema">
      <defs data-editor-only="true"><pattern id="se-grid-pattern" width={GRID} height={GRID} patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" className="se-grid-dot"/></pattern></defs>
      <rect data-editor-only="true" width="100%" height="100%" fill="url(#se-grid-pattern)"/>
      {!doc.parts.length && !doc.wires.length && <text data-editor-only="true" className="se-empty-message" x={WIDTH*GRID/2} y={HEIGHT*GRID/2} textAnchor="middle">Escolha um componente ou carregue um modelo</text>}
      {doc.wires.map(w => { const a = resolveEndpoint(w.from,doc.parts), b = resolveEndpoint(w.to,doc.parts); if (!a || !b) return null;
        const d = wirePath(a,b); return <g key={w.id}><path className={`se-wire ${selection?.type === 'wire' && selection.id === w.id ? 'se-wire-selected' : ''}`} d={d}/><path data-wire={w.id} data-editor-only="true" className="se-wire-hit" d={d}/></g>;
      })}
      {Array.from(counts.entries()).filter(([,n]) => n >= 3).map(([key]) => { const [x,y] = key.split(',').map(Number); return <circle key={key} className="se-connection" cx={x!*GRID} cy={y!*GRID} r="4"/>; })}
      {loose.map(item=><circle key={item.id} className="se-loose-pin" data-editor-only="true" cx={item.point.x*GRID} cy={item.point.y*GRID} r="5"/>)}
      {doc.parts.map(p => <g key={p.id} data-part={p.id} transform={`translate(${p.x*GRID} ${p.y*GRID})`} className="se-part">
        <PlacedSymbol kind={p.kind} id={p.id} value={p.value} rotation={p.rotation} selected={selection?.type === 'part' && selection.id === p.id} showPins={tool === 'wire'}/>
      </g>)}
      {startAt && cursor && tool === 'wire' && <path data-editor-only="true" className="se-ghost-wire" d={wirePath(startAt,cursor)}/>}
      {cursor && tool !== 'select' && tool !== 'wire' && <g data-editor-only="true" className="se-ghost" transform={`translate(${cursor.x*GRID} ${cursor.y*GRID})`}><PlacedSymbol kind={tool} id="" value="" rotation={0} selected={false} showPins={false}/></g>}
      {editing && (() => { const p = doc.parts.find(part => part.id === editing.id); if (!p) return null;
        return <foreignObject data-editor-only="true" x={clamp(p.x*GRID-75,0,WIDTH*GRID-150)} y={clamp(p.y*GRID-18,0,HEIGHT*GRID-36)} width="150" height="36" onPointerDown={e => e.stopPropagation()}>
          <input className="se-inline-value" aria-label={`Valor de ${p.id}`} autoFocus maxLength={80} value={editing.value}
            onFocus={e => e.target.select()} onChange={e => setEditing({...editing,value:e.target.value})}
            onBlur={() => finishEdit(true)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finishEdit(true); } if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); } }}/>
        </foreignObject>;
      })()}
        </svg></div>
      </div>
    </div>
    {selectedPart && ['ic','ic8','ic14','ic16','ic20','diode','zener','led','source','transistor','mosfet','opamp'].includes(selectedPart.kind) && <PartLookup key={selectedPart.id + ':' + selectedPart.value} initialQuery={selectedPart.value || definitions[selectedPart.kind].name}/>}
    <div className="se-summary"><section><h3>Lista de componentes</h3>{bom.size ? <ul>{Array.from(bom.entries()).map(([key,n]) => <li key={key}>{n} × {key}</li>)}</ul> : <p>Adicione componentes ao desenho.</p>}</section>
      <section><h3>Conexões</h3>{loose.length ? <><p>{loose.length} pino(s) sem ligação direta.</p><ul>{loose.slice(0,12).map(item => <li key={item.id}><button type="button" className="se-loose-link" onClick={()=>centerPoint(item.point)}>{item.label}</button></li>)}</ul></> : <p>{doc.parts.length ? 'Todos os pinos verificados têm ligação direta.' : 'Nenhum componente no esquema.'}</p>}</section></div>
    <p className="electronics-note">Editor de esquemas lógicos. Cruzamentos só se conectam quando um fio termina no outro. A verificação indica pinos sem ligação direta e não valida o funcionamento elétrico. O desenho não gera uma placa de circuito impresso.</p>
  </section>;
}
