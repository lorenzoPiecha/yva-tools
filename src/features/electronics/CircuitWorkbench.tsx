import { useState } from 'react';
import { parseEngineeringNumber } from '../../components/NumberField';
import { CapacitorVisual, DividerVisual, LedVisual, PartLookup, PulseVisual, RcCircuitVisual, RcResponse, TimerCircuitVisual, visualHz, visualNumber, visualOhms } from './CircuitVisuals';

type Circuit = 'divider' | 'led' | 'rc' | '555' | 'capacitor';
const circuits: Array<{ id: Circuit; name: string; fields: Array<[string, string, string]>; part: string }> = [
  { id: 'divider', name: 'Divisor de tensão', fields: [['Vin','V','12'],['R1','Ω','10000'],['R2','Ω','10000']], part: '' },
  { id: 'led', name: 'LED com resistor', fields: [['Fonte','V','5'],['Queda do LED','V','2'],['Corrente desejada','mA','20']], part: 'LED' },
  { id: 'rc', name: 'Filtro RC', fields: [['Resistência','Ω','10000'],['Capacitância','µF','0.1']], part: '' },
  { id: '555', name: 'Timer 555', fields: [['R1','Ω','10000'],['R2','Ω','47000'],['Capacitância','µF','10']], part: 'NE555' },
  { id: 'capacitor', name: 'Capacitor', fields: [['Capacitância','µF','100'],['Tensão nominal','V','16']], part: '' },
];

function WorkbenchCircuit({ circuit }: { circuit: typeof circuits[number] }) {
  const [raw, setRaw] = useState(circuit.fields.map(field => field[2]));
  const values = raw.map((value, i) => parseEngineeringNumber(value, circuit.fields[i]![1]) ?? NaN);
  const valid = values.every(v => Number.isFinite(v) && v > 0);
  const [a = NaN, b = NaN, c = NaN] = values;
  let visual: React.ReactNode = null; let results: Array<[string, string]> = [];
  if (valid && circuit.id === 'divider') {
    const out = a * c / (b + c); const current = a / (b + c);
    visual = <DividerVisual input={a} r1={b} r2={c} output={out}/>;
    results = [['Saída ideal', `${visualNumber(out)} V`], ['Corrente', `${visualNumber(current * 1000)} mA`]];
  } else if (valid && circuit.id === 'led' && a > b) {
    const r = (a - b) / (c / 1000);
    visual = <LedVisual source={a} forward={b} currentMa={c} resistance={r}/>;
    results = [['Resistor ideal', visualOhms(r)], ['Potência no resistor', `${visualNumber((a - b) * c / 1000)} W`]];
  } else if (valid && circuit.id === 'rc') {
    const fc = 1 / (2 * Math.PI * a * b * 1e-6);
    visual = <><RcCircuitVisual resistance={a} capacitance={b} cutoff={fc}/><RcResponse cutoff={fc}/></>; results = [['Frequência de corte', visualHz(fc)]];
  } else if (valid && circuit.id === '555') {
    const high = 0.693 * (a + b) * c * 1e-6; const low = 0.693 * b * c * 1e-6;
    const duty = 100 * high / (high + low);
    visual = <><TimerCircuitVisual/><PulseVisual duty={duty}/></>; results = [['Frequência', visualHz(1 / (high + low))], ['Ciclo de trabalho', `${visualNumber(duty)}%`]];
  } else if (valid && circuit.id === 'capacitor') {
    visual = <CapacitorVisual capacitance={a} voltage={b}/>;
    results = [['Energia na tensão nominal', `${visualNumber(0.5 * a * 1e-6 * b ** 2)} J`]];
  }
  return <><div className="electronics-fields">{circuit.fields.map(([name, unit], i) => <label className="text-field" key={name}><span>{name} ({unit})</span><input value={raw[i]} onChange={e => setRaw(current => current.map((v, j) => j === i ? e.target.value : v))}/></label>)}</div>
    {visual ?? <p role="alert" className="validation-message">{circuit.id === 'led' && valid ? 'A fonte precisa superar a queda do LED.' : 'Informe valores positivos e válidos.'}</p>}
    {results.length > 0 && <div className="electronics-results">{results.map(([name, value]) => <div className="electronics-result" key={name}><span>{name}</span><strong>{value}</strong></div>)}</div>}
    <PartLookup initialQuery={circuit.part}/></>;
}

export function CircuitWorkbench() {
  const [selected, setSelected] = useState<Circuit>('divider');
  const circuit = circuits.find(item => item.id === selected)!;
  return <section className="web-tool-panel"><header className="web-panel-heading"><h2>Simulador de circuitos simples</h2><p>Escolha um circuito, ajuste os valores e acompanhe a representação e os resultados em tempo real.</p></header>
    <label className="text-field"><span>Circuito</span><select className="select-control" value={selected} onChange={e => setSelected(e.target.value as Circuit)}>{circuits.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <p><a className="text-button" href="/ferramentas/editor-esquemas">Abrir editor de esquemas elétricos</a></p>
    <WorkbenchCircuit key={selected} circuit={circuit}/><p className="electronics-note">Modelos ideais educativos. Confira limites, tolerâncias e datasheets antes de montar um circuito real. Ao trocar o circuito, os campos voltam aos valores iniciais.</p>
  </section>;
}
