import { useState } from 'react';
import { CopyResultButton } from '../../components/CopyResultButton';

const MAX_INPUT_LENGTH = 1_000_000;
const MAX_DIFFERENCES = 200;
type Difference = { path: string; kind: 'added' | 'removed' | 'changed'; before?: unknown; after?: unknown };

export function compareJsonStructure(before: unknown, after: unknown): Difference[] {
  const differences: Difference[] = [];
  const visit = (left: unknown, right: unknown, path: string) => {
    if (differences.length >= MAX_DIFFERENCES || Object.is(left, right)) return;
    if (Array.isArray(left) && Array.isArray(right)) {
      const length = Math.max(left.length, right.length);
      for (let index = 0; index < length && differences.length < MAX_DIFFERENCES; index++) {
        const childPath = `${path}[${index}]`;
        if (index >= left.length) differences.push({ path: childPath, kind: 'added', after: right[index] });
        else if (index >= right.length) differences.push({ path: childPath, kind: 'removed', before: left[index] });
        else visit(left[index], right[index], childPath);
      }
      return;
    }
    const leftObject = left !== null && typeof left === 'object' && !Array.isArray(left);
    const rightObject = right !== null && typeof right === 'object' && !Array.isArray(right);
    if (leftObject && rightObject) {
      const leftRecord = left as Record<string, unknown>;
      const rightRecord = right as Record<string, unknown>;
      const keys = [...new Set([...Object.keys(leftRecord), ...Object.keys(rightRecord)])].sort();
      for (const key of keys) {
        if (differences.length >= MAX_DIFFERENCES) break;
        const childPath = `${path}.${key}`;
        const inLeft = Object.prototype.hasOwnProperty.call(leftRecord, key);
        const inRight = Object.prototype.hasOwnProperty.call(rightRecord, key);
        if (!inLeft) differences.push({ path: childPath, kind: 'added', after: rightRecord[key] });
        else if (!inRight) differences.push({ path: childPath, kind: 'removed', before: leftRecord[key] });
        else visit(leftRecord[key], rightRecord[key], childPath);
      }
      return;
    }
    differences.push({ path: path || '$', kind: 'changed', before: left, after: right });
  };
  visit(before, after, '$');
  return differences;
}

function displayValue(value: unknown) { return JSON.stringify(value, null, 2) ?? 'null'; }

export function JsonDiffTool() {
  const [left, setLeft] = useState('{\n  "nome": "Ana",\n  "config": { "ativo": true, "tentativas": 3 },\n  "itens": ["A", "B"]\n}');
  const [right, setRight] = useState('{\n  "nome": "Ana",\n  "config": { "ativo": false, "idioma": "pt-BR" },\n  "itens": ["A", "C"]\n}');
  const [differences, setDifferences] = useState<Difference[] | null>(null);
  const [error, setError] = useState('');
  const compare = () => {
    if (new TextEncoder().encode(left).byteLength > MAX_INPUT_LENGTH || new TextEncoder().encode(right).byteLength > MAX_INPUT_LENGTH) { setError('Cada JSON pode ter até 1 MB.'); setDifferences(null); return; }
    try {
      const oldValue: unknown = JSON.parse(left);
      const newValue: unknown = JSON.parse(right);
      setDifferences(compareJsonStructure(oldValue, newValue));
      setError('');
    } catch (caught) {
      setDifferences(null);
      setError(caught instanceof Error ? caught.message : 'Um dos conteúdos não é JSON válido.');
    }
  };
  const report = differences?.map((item) => `${item.kind.toUpperCase()} ${item.path}\n${item.kind !== 'added' ? `Antes: ${displayValue(item.before)}\n` : ''}${item.kind !== 'removed' ? `Depois: ${displayValue(item.after)}` : ''}`).join('\n\n') ?? '';
  return <section className="web-tool-panel json-diff-panel">
    <header className="web-panel-heading"><h2>Comparador estrutural de JSON</h2><p>Compare objetos, listas e valores por caminho. A comparação ignora a ordem das chaves e acontece somente neste navegador.</p></header>
    <div className="unit-controls"><label className="text-field"><span>JSON anterior</span><textarea aria-label="JSON anterior" spellCheck={false} value={left} onChange={(event) => setLeft(event.target.value)}/></label><label className="text-field"><span>JSON atual</span><textarea aria-label="JSON atual" spellCheck={false} value={right} onChange={(event) => setRight(event.target.value)}/></label></div>
    <div className="file-actions"><button type="button" className="primary-button" onClick={compare}>Comparar JSON</button><button type="button" className="text-button" onClick={() => { setLeft(''); setRight(''); setDifferences(null); setError(''); }}>Limpar</button></div>
    {error && <p className="validation-message" role="alert">{error}</p>}
    {differences && <section className="json-diff-results" aria-live="polite"><h3>{differences.length ? `${differences.length}${differences.length === MAX_DIFFERENCES ? '+' : ''} diferença(s) encontrada(s)` : 'Os dois JSON são equivalentes'}</h3>{differences.map((item, index) => <article className={`json-diff-item ${item.kind}`} key={`${item.path}-${index}`}><header><strong>{item.kind === 'added' ? 'Adicionado' : item.kind === 'removed' ? 'Removido' : 'Alterado'}</strong><code>{item.path}</code></header><div>{item.kind !== 'added' && <pre><small>Antes</small>{displayValue(item.before)}</pre>}{item.kind !== 'removed' && <pre><small>Depois</small>{displayValue(item.after)}</pre>}</div></article>)}{differences.length === MAX_DIFFERENCES && <p className="electronics-note">Exibindo as primeiras 200 diferenças.</p>}{report && <CopyResultButton value={report}/>}</section>}
    <p className="electronics-note">Use um máximo de 1 MB por entrada. Valores sensíveis permanecem no dispositivo; ainda assim, evite colar segredos em telas compartilhadas.</p>
  </section>;
}
