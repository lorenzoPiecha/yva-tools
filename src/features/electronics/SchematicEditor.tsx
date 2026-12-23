import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { componentKinds, definitions, GRID, WIDTH, HEIGHT, resolveEndpoint, wirePath, makePart, makeId, blankSchematic, templateSchematic, removePart, isSchematic, unconnectedPins, type Schematic, type Kind, type Endpoint, type Point, type TemplateKind } from './schematicModel';
import { PlacedSymbol, SymbolIcon } from './SchematicSymbols';
import { PartLookup } from './CircuitVisuals';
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
const margin = (kind: Kind) => kind === 'ic20' ? 7 : ['ic8','ic14','ic16'].includes(kind) ? 6 : 3;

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
  const [zoom, setZoom] = useState(100);
  const [template, setTemplate] = useState<TemplateKind>('divider');
  const [message, setMessage] = useState('');
  const [draftSaved, setDraftSaved] = useState(true);
  const svg = useRef<SVGSVGElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: string; origin: Point; before: Schematic; pointer: number } | null>(null);
  const publish = (next: Schematic) => { current.current = next; setDoc(next); };
  // History snapshots must be captured before React evaluates its updater.
  const record = (before: Schematic) => { setPast(p => [...p.slice(-79), before]); setFuture([]); };
  const change = (next: Schematic) => { record(current.current); publish(next); };
  useEffect(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify(doc)); setDraftSaved(true); }
    catch { setDraftSaved(false); }
  }, [doc]);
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
      if (d.parts.find(p => p.id === editing.id)?.value !== editing.value) change({...d,parts:d.parts.map(p => p.id === editing.id ? {...p,value:editing.value} : p)});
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
  const duplicate = () => {
    if (!selectedPart) return;
    if (doc.parts.length >= 500) { setMessage('Limite de 500 componentes atingido.'); return; }
    const m = margin(selectedPart.kind);
    const p = makePart(selectedPart.kind, clamp(selectedPart.x + 3,m,WIDTH-m), clamp(selectedPart.y + 3,m,HEIGHT-m), doc.parts);
    p.rotation = selectedPart.rotation; p.value = selectedPart.value;
    change({ ...current.current, parts: [...current.current.parts, p] }); setSelection({type:'part', id:p.id});
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && (['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName) || e.target.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.key === 'Escape') { setTool('select'); resetInteraction(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { if (selection) { e.preventDefault(); remove(); } }
      else if (e.key.toLowerCase() === 'r' && selectedPart) { e.preventDefault(); rotate(); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const pointAt = (e: ReactPointerEvent<SVGSVGElement>): Point => {
    const el = svg.current!;
    const matrix = el.getScreenCTM?.();
    if (matrix && el.createSVGPoint) {
      const p = el.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(matrix.inverse());
      return { x: clamp(Math.round(q.x / GRID),0,WIDTH), y: clamp(Math.round(q.y / GRID),0,HEIGHT) };
    }
    const b = el.getBoundingClientRect();
    return { x: clamp(Math.round((e.clientX-b.left) / (b.width || 1) * WIDTH),0,WIDTH), y: clamp(Math.round((e.clientY-b.top) / (b.height || 1) * HEIGHT),0,HEIGHT) };
  };
  const pointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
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
              else { change({ ...d, wires: [...d.wires.filter(item => item.id !== id), {id:makeId(),from:w.from,to:at}, {id:makeId(),from:at,to:w.to}] }); }
            }
          }
        }
      }
      if (!start) { setStart(end); setCursor(at); return; }
      const d = current.current; const a = resolveEndpoint(start,d.parts), b = resolveEndpoint(end,d.parts);
      if (d.wires.length >= 1500) { setMessage('Limite de 1.500 fios atingido.'); return; }
      if (a && b && !samePoint(a,b)) change({ ...d, wires: [...d.wires, {id:makeId(),from:start,to:end}] });
      setStart(end); setCursor(at); return;
    }
    if (tool !== 'select') {
      if (current.current.parts.length >= 500) { setMessage('Limite de 500 componentes atingido.'); return; }
      const m = margin(tool);
      const p = makePart(tool, clamp(at.x,m,WIDTH-m), clamp(at.y,m,HEIGHT-m), current.current.parts);
      change({ ...current.current, parts: [...current.current.parts,p] }); setSelection({type:'part',id:p.id}); return;
    }
    if (part) {
      const id = part.getAttribute('data-part')!; const p = current.current.parts.find(item => item.id === id);
      if (!p) return;
      setSelection({type:'part',id}); drag.current = { id, origin: at, before: current.current, pointer: e.pointerId };
      e.currentTarget.setPointerCapture?.(e.pointerId); return;
    }
    setSelection(wire ? {type:'wire',id:wire.getAttribute('data-wire')!} : null);
  };
  const pointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const at = pointAt(e); setCursor(at);
    const d = drag.current; if (!d || d.pointer !== e.pointerId) return;
    const original = d.before.parts.find(p => p.id === d.id); if (!original) return;
    const m = margin(original.kind);
    const x = clamp(original.x + at.x - d.origin.x,m,WIDTH-m), y = clamp(original.y + at.y - d.origin.y,m,HEIGHT-m);
    publish({ ...d.before, parts: d.before.parts.map(p => p.id === d.id ? {...p,x,y} : p) });
  };
  const endDrag = () => {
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
  const exportSvg = () => {
    if (!svg.current) return;
    const clone = svg.current.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('[data-editor-only]').forEach(n => n.remove());
    clone.removeAttribute('class'); clone.removeAttribute('style');
    clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
    clone.setAttribute('width',String(WIDTH*GRID)); clone.setAttribute('height',String(HEIGHT*GRID));
    const style = document.createElementNS('http://www.w3.org/2000/svg','style');
    style.textContent = '.se-symbol{stroke:#17212b;stroke-width:2.5;fill:none;stroke-linecap:round;stroke-linejoin:round}.se-symbol rect,.se-symbol circle{fill:white}.se-value-text{fill:#17212b;stroke:none;font:9px sans-serif}.se-pin-number{fill:#17212b;stroke:none;font:8px sans-serif}.se-wire{stroke:#17634b;stroke-width:2.5;fill:none}.se-junction,.se-connection{fill:#17634b}';
    clone.prepend(style);
    const bg = document.createElementNS('http://www.w3.org/2000/svg','rect');
    bg.setAttribute('width','100%'); bg.setAttribute('height','100%'); bg.setAttribute('fill','white'); clone.prepend(bg);
    download(filename(doc.name)+'.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml');
  };
  const counts = new Map<string,number>();
  for (const w of doc.wires) for (const e of [w.from,w.to]) {
    const p = resolveEndpoint(e,doc.parts); if (p) { const key = `${p.x},${p.y}`; counts.set(key,(counts.get(key) ?? 0)+1); }
  }
  const loose = unconnectedPins(doc);
  const bom = new Map<string,number>();
  doc.parts.filter(p => !['ground','junction'].includes(p.kind)).forEach(p => {
    const key = `${definitions[p.kind].name}${p.value ? ' · '+p.value : ''}`; bom.set(key,(bom.get(key) ?? 0)+1);
  });
  const chooseTool = (next: Tool) => { setTool(next); resetInteraction(); };
  const startAt = start ? resolveEndpoint(start,doc.parts) : null;
  return <section className="web-tool-panel se-editor">
    <header className="web-panel-heading"><h2>Editor de esquemas elétricos</h2><p>Monte o esquema de uma placa com símbolos, fios e valores. Salve o projeto para continuar depois.</p></header>
    <p><a className="text-button" href="/ferramentas/editor-pcb">Abrir editor de PCB</a></p>
    <div className="se-project">
      <label className="text-field"><span>Nome do esquema</span><input maxLength={120} value={doc.name} onChange={e => change({...doc,name:e.target.value})}/></label>
      <button type="button" onClick={save}>Salvar projeto</button>
      <button type="button" onClick={() => { change(blankSchematic()); chooseTool('select'); setMessage('Novo esquema criado.'); }}>Novo</button>
      <label className="text-field"><span>Modelo inicial</span><select value={template} onChange={e => setTemplate(e.target.value as TemplateKind)}><option value="divider">Divisor de tensão</option><option value="led">LED com resistor</option><option value="rc">Filtro RC</option><option value="zener">Regulador Zener</option><option value="555">Timer 555 astável</option></select></label>
      <button type="button" onClick={() => { change(templateSchematic(template)); chooseTool('select'); }}>Carregar modelo</button>
    </div>
    <div className="se-project">
      <label className="text-field"><span>Projetos salvos</span><select value={libraryIndex} onChange={e => setLibraryIndex(e.target.value)}><option value="">Selecione</option>{library.map((item,i) => <option key={i} value={i}>{item.name}</option>)}</select></label>
      <button type="button" disabled={!libraryIndex} onClick={load}>Abrir projeto</button>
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
      <button type="button" disabled={!selection} onClick={remove}>Excluir</button>
      <label>Zoom <select value={zoom} onChange={e => setZoom(Number(e.target.value))}>{[75,100,125,150,200].map(n => <option key={n} value={n}>{n}%</option>)}</select></label>
    </div>
    <div className="se-palette" aria-label="Componentes">{componentKinds.map(kind => <button type="button" key={kind} aria-pressed={tool === kind} onClick={() => chooseTool(kind)}><SymbolIcon kind={kind}/>{definitions[kind].name}</button>)}</div>
    <p className="se-hint">{tool === 'wire' ? 'Clique em um pino e depois em outro pino, fio ou ponto da grade. Esc encerra a ligação.' : tool === 'select' ? 'Clique no valor dentro do componente para editar. Arraste para mover. R gira, Delete exclui e Ctrl+Z desfaz.' : `Clique na grade para colocar: ${definitions[tool].name}.`}</p>
    <div className="se-scroll"><svg ref={svg} className="se-canvas" viewBox={`0 0 ${WIDTH*GRID} ${HEIGHT*GRID}`} style={{width:`${zoom}%`}} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerLeave={() => { if (!drag.current) setCursor(null); }} aria-label="Área de edição do esquema">
      <defs data-editor-only="true"><pattern id="se-grid-pattern" width={GRID} height={GRID} patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" className="se-grid-dot"/></pattern></defs>
      <rect data-editor-only="true" width="100%" height="100%" fill="url(#se-grid-pattern)"/>
      {doc.wires.map(w => { const a = resolveEndpoint(w.from,doc.parts), b = resolveEndpoint(w.to,doc.parts); if (!a || !b) return null;
        const d = wirePath(a,b); return <g key={w.id}><path className={`se-wire ${selection?.type === 'wire' && selection.id === w.id ? 'se-wire-selected' : ''}`} d={d}/><path data-wire={w.id} data-editor-only="true" className="se-wire-hit" d={d}/></g>;
      })}
      {Array.from(counts.entries()).filter(([,n]) => n >= 3).map(([key]) => { const [x,y] = key.split(',').map(Number); return <circle key={key} className="se-connection" cx={x!*GRID} cy={y!*GRID} r="4"/>; })}
      {doc.parts.map(p => <g key={p.id} data-part={p.id} transform={`translate(${p.x*GRID} ${p.y*GRID})`} className="se-part">
        <PlacedSymbol kind={p.kind} id={p.id} value={p.value} rotation={p.rotation} selected={selection?.type === 'part' && selection.id === p.id} showPins={tool === 'wire' || selection?.id === p.id}/>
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
    {selectedPart && ['ic','ic8','ic14','ic16','ic20','diode','zener','led','source','transistor','mosfet','opamp'].includes(selectedPart.kind) && <PartLookup key={selectedPart.id + ':' + selectedPart.value} initialQuery={selectedPart.value || definitions[selectedPart.kind].name}/>}
    <div className="se-summary"><section><h3>Lista de componentes</h3>{bom.size ? <ul>{Array.from(bom.entries()).map(([key,n]) => <li key={key}>{n} × {key}</li>)}</ul> : <p>Adicione componentes ao desenho.</p>}</section>
      <section><h3>Conexões</h3>{loose.length ? <><p>{loose.length} pino(s) sem ligação direta.</p><ul>{loose.slice(0,12).map(item => <li key={item}>{item}</li>)}</ul></> : <p>{doc.parts.length ? 'Todos os pinos verificados têm ligação direta.' : 'Nenhum componente no esquema.'}</p>}</section></div>
    <p className="electronics-note">Editor de esquemas lógicos. Cruzamentos só se conectam quando um fio termina no outro. A verificação indica pinos sem ligação direta e não valida o funcionamento elétrico. O desenho não gera uma placa de circuito impresso.</p>
  </section>;
}
