import { definitions, pinNumber, type Kind } from './schematicModel';

const boxed = (kind: Kind) => ['ic','ic8','ic14','ic16','ic20','pot','transistor','mosfet','opamp','relay','transformer','connector','connector4'].includes(kind);
const tall = (kind: Kind) => ['ic8','ic14','ic16','ic20'].includes(kind);
export function SymbolShape({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'resistor': return <><path d="M-40 0H-23 M23 0H40"/><rect x="-23" y="-9" width="46" height="18" rx="2"/></>;
    case 'capacitor': case 'polarCap': return <><path d="M-40 0H-7 M7 0H40 M-7 -20V20 M7 -20V20"/>{kind === 'polarCap' && <path d="M-21 -13h10 m-5 -5v10"/>}</>;
    case 'inductor': return <path d="M-40 0H-24 C-24 -18 -12 -18 -12 0 C-12 -18 0 -18 0 0 C0 -18 12 -18 12 0 C12 -18 24 -18 24 0 H40"/>;
    case 'diode': case 'zener': return <><path d={kind === 'zener' ? 'M-40 0H-15 M15 0H40 M10 -18L15 -13V13L20 18' : 'M-40 0H-15 M15 0H40 M15 -18V18'}/><path d="M-15 -16 L15 0 L-15 16Z"/></>;
    case 'led': return <><path d="M-40 0H-15 M15 0H40 M15 -18V18 M-2 -19l12 -12 m-8 0h8v8 M12 -14l12 -12 m-8 0h8v8"/><path d="M-15 -16 L15 0 L-15 16Z"/></>;
    case 'source': return <><path d="M-40 0H-21 M21 0H40"/><circle r="21"/><path d="M-13 0h10 m-5 -5v10 M5 0h9"/></>;
    case 'battery': return <path d="M-40 0H-12 M12 0H40 M-12 -21V21 M-5 -12V12 M5 -21V21 M12 -12V12"/>;
    case 'switch': return <><path d="M-40 0H-23 M23 0H40 M-21 -2L16 -20"/><circle cx="-23" r="3"/><circle cx="23" r="3"/></>;
    case 'fuse': return <><path d="M-40 0H-22 M22 0H40 M-22 0H22"/><rect x="-22" y="-9" width="44" height="18"/></>;
    case 'crystal': return <><path d="M-40 0H-15 M15 0H40 M-15 -20V20 M15 -20V20"/><rect x="-8" y="-15" width="16" height="30"/></>;
    case 'ground': return <path d="M0 -20V0 M-16 0H16 M-11 7H11 M-5 14H5"/>;
    case 'junction': case 'testpoint': return <circle r={kind === 'junction' ? 5 : 8} className={kind === 'junction' ? 'se-junction' : undefined}/>;
    default: {
      const pins = definitions[kind].pins;
      const h = tall(kind) ? Math.max(...pins.map(p => Math.abs(p.y))) * 20 + 13 : 33;
      return <>{pins.map((p,i) => <path key={i} d={p.x === 0 ? `M0 ${p.y*20}V${p.y < 0 ? -h : h}` : `M${p.x*20} ${p.y*20}H${p.x < 0 ? -23 : 23}`}/>)}
        {kind === 'opamp' ? <path d="M-23 -33L23 0L-23 33Z"/> : <rect x="-23" y={-h} width="46" height={h*2} rx="3"/>}
        {pins.map((p,i) => <text key={i} className="se-pin-number" x={p.x < 0 ? -17 : p.x > 0 ? 17 : 5} y={p.x === 0 ? (p.y < 0 ? -h+9 : h-3) : p.y*20+3} textAnchor={p.x > 0 ? 'end' : 'start'}>{pinNumber(kind,i)}</text>)}
      </>;
    }
  }
}
export function SymbolIcon({ kind }: { kind: Kind }) {
  return <svg className="se-icon" viewBox="-48 -38 96 76" aria-hidden="true"><g className="se-symbol" transform={tall(kind) ? 'scale(.34)' : undefined}><SymbolShape kind={kind}/></g></svg>;
}
export function PlacedSymbol({ kind, value, id, rotation, selected, showPins }: { kind: Kind; value: string; id: string; rotation: number; selected: boolean; showPins: boolean }) {
  const pins = definitions[kind].pins;
  const halfHeight = tall(kind) ? Math.max(...pins.map(p => Math.abs(p.y))) * 20 + 16 : 39;
  const simple = !boxed(kind) && !['ground','junction','testpoint'].includes(kind);
  const caption = value ? `${id} · ${value}` : id;
  return <g transform={`rotate(${rotation * 90})`}>
    <rect data-editor-only="true" x="-46" y={-halfHeight} width="92" height={halfHeight*2} fill="transparent"/>
    {selected && <rect data-editor-only="true" className="se-selection" x="-46" y={-halfHeight} width="92" height={halfHeight*2} rx="5"/>}
    {simple ? <g className="se-symbol">
      <path d="M-40 0H-33 M33 0H40"/><rect className="se-component-card" x="-33" y="-23" width="66" height="46" rx="5"/>
      <g transform="translate(0 -8) scale(.43)"><SymbolShape kind={kind}/></g>
    </g> : <g className="se-symbol"><SymbolShape kind={kind}/></g>}
    {kind !== 'junction' && <g data-edit-value="true" className="se-value-hit">
      <title>{caption} · clique para editar</title>
      {boxed(kind) ? <><text className="se-value-text" x="0" y="-3" textAnchor="middle">{id}</text>
        <text className="se-value-text" x="0" y="9" textAnchor="middle" textLength={value.length>6?32:undefined} lengthAdjust="spacingAndGlyphs">{value}</text></> :
      <text className="se-value-text" x={0} y={simple ? 16 : 30}
        textAnchor="middle" textLength={caption.length > 10 ? 58 : undefined} lengthAdjust="spacingAndGlyphs">{caption}</text>}
    </g>}
    {pins.map((p,i) => <g key={i} data-pin={i} data-part={id}>
      <circle cx={p.x * 20} cy={p.y * 20} r="8" fill="transparent" data-editor-only="true"/>
      {showPins && <circle className="se-pin" data-editor-only="true" cx={p.x * 20} cy={p.y * 20} r="4"/>}
    </g>)}
  </g>;
}
