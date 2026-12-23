import { useState } from 'react';
import { CopyResultButton } from '../../components/CopyResultButton';
import './subtitles.css';

const MAX_SUBTITLE_SIZE = 10 * 1024 * 1024;
type Cue = { start: number; end: number; text: string };

function parseTimestamp(value: string): number | null {
  const match = value.trim().match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)[,.](\d{3})$/);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const milliseconds = Number(match[4]);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + milliseconds;
}

const timingPattern = /^((?:\d+:)?[0-5]?\d:[0-5]\d[,.]\d{3})\s+-->\s+((?:\d+:)?[0-5]?\d:[0-5]\d[,.]\d{3})(?:\s+.*)?$/;

export function parseSubtitleFile(source: string): Cue[] {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const cues: Cue[] = [];
  let index = 0;
  while (index < lines.length) {
    const current = lines[index]!.trim();
    if (!current || /^WEBVTT(?:\s|$)/i.test(current)) { index++; continue; }
    if (/^(NOTE|STYLE|REGION)(?:\s|$)/i.test(current)) {
      while (index < lines.length && lines[index]!.trim()) index++;
      continue;
    }
    let timing = current.match(timingPattern);
    if (!timing && index + 1 < lines.length) {
      const nextLine = lines[index + 1]!.trim().match(timingPattern);
      if (nextLine) { index++; timing = nextLine; }
    }
    if (!timing) { index++; continue; }
    const start = parseTimestamp(timing[1]!);
    const end = parseTimestamp(timing[2]!);
    if (start === null || end === null || end <= start) throw new Error(`Intervalo de legenda inválido: ${timing[0]}`);
    index++;
    const text: string[] = [];
    while (index < lines.length && lines[index]!.trim()) text.push(lines[index++]!);
    if (text.some((line) => line.trim())) cues.push({ start, end, text: text.join('\n') });
  }
  if (!cues.length) throw new Error('Não encontrei legendas válidas. Confira os timestamps do arquivo SRT ou WebVTT.');
  return cues;
}

function formatTimestamp(milliseconds: number, separator: ',' | '.') {
  const total = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const fraction = total % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}${separator}${String(fraction).padStart(3, '0')}`;
}

export function convertSubtitleFile(source: string, target: 'srt' | 'vtt', offsetMs = 0) {
  if (!Number.isFinite(offsetMs) || Math.abs(offsetMs) > 3_600_000) throw new Error('O ajuste precisa ficar entre −3.600 e 3.600 segundos.');
  const original = parseSubtitleFile(source);
  let omitted = 0;
  const adjusted = original.flatMap((cue) => {
    const start = Math.max(0, cue.start + offsetMs);
    const end = Math.max(0, cue.end + offsetMs);
    if (end <= start) { omitted++; return []; }
    return [{ ...cue, start, end }];
  });
  if (!adjusted.length) throw new Error('O ajuste removeu todos os intervalos de legenda. Reduza o deslocamento.');
  const separator = target === 'srt' ? ',' : '.';
  const blocks = adjusted.map((cue, index) => `${target === 'srt' ? `${index + 1}\n` : ''}${formatTimestamp(cue.start, separator)} --> ${formatTimestamp(cue.end, separator)}\n${cue.text}`);
  return { text: `${target === 'vtt' ? 'WEBVTT\n\n' : ''}${blocks.join('\n\n')}\n`, count: adjusted.length, omitted };
}

export function SubtitlesTool() {
  const [source, setSource] = useState('1\n00:00:01,000 --> 00:00:03,500\nOlá! Esta legenda de exemplo pode ser editada.');
  const [target, setTarget] = useState<'srt' | 'vtt'>('vtt');
  const [offset, setOffset] = useState('0');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const convert = () => {
    try {
      if (new TextEncoder().encode(source).byteLength > MAX_SUBTITLE_SIZE) throw new Error('O conteúdo precisa ter até 10 MB.');
      const result = convertSubtitleFile(source, target, Number(offset) * 1000);
      setOutput(result.text);
      setError('');
      setNotice(`${result.count} legenda(s) convertida(s)${result.omitted ? `; ${result.omitted} intervalo(s) anterior(es) a zero foram removidos` : ''}.`);
    } catch (caught) {
      setOutput('');
      setNotice('');
      setError(caught instanceof Error ? caught.message : 'Não foi possível converter este arquivo.');
    }
  };
  const loadFile = async (file?: File) => {
    setOutput(''); setError(''); setNotice('');
    if (!file) return;
    if (file.size > MAX_SUBTITLE_SIZE) { setError('O arquivo precisa ter até 10 MB.'); return; }
    try { setSource(await file.text()); setOutput(''); setError(''); setNotice(`${file.name} carregado localmente.`); }
    catch { setError('Não foi possível ler o arquivo escolhido.'); }
  };
  return <section className="web-tool-panel subtitle-panel">
    <header className="web-panel-heading"><h2>Conversor de legendas SRT e WebVTT</h2><p>Converta entre formatos e ajuste o tempo das legendas. O arquivo é processado no navegador e não é enviado a um servidor.</p></header>
    <div className="subtitle-toolbar"><label className="text-button subtitle-file-button">Abrir arquivo SRT ou VTT<input type="file" accept=".srt,.vtt,text/plain" onChange={(event) => { void loadFile(event.target.files?.[0]); event.target.value = ''; }}/></label><label className="text-field"><span>Formato de saída</span><select className="select-control" value={target} onChange={(event) => { setTarget(event.target.value as 'srt' | 'vtt'); setOutput(''); setNotice(''); }}><option value="srt">SubRip (.srt)</option><option value="vtt">WebVTT (.vtt)</option></select></label><label className="text-field"><span>Ajustar tempo (segundos)</span><input type="number" min="-3600" max="3600" step="0.1" value={offset} onChange={(event) => setOffset(event.target.value)}/></label></div>
    <label className="text-field code-field subtitle-editor"><span>Conteúdo da legenda (até 10 MB)</span><textarea spellCheck={false} value={source} onChange={(event) => { setSource(event.target.value); setOutput(''); setError(''); setNotice(''); }}/></label>
    <div className="file-actions"><button type="button" className="primary-button" onClick={convert}>Converter legenda</button></div>
    {error && <p className="validation-message" role="alert">{error}</p>}{notice && <p className="file-message" role="status">{notice}</p>}
    {output && <div className="subtitle-output"><label className="text-field"><span>Resultado</span><textarea readOnly value={output}/></label><div className="file-actions"><CopyResultButton value={output}/><button type="button" className="text-button" onClick={() => { const blob = new Blob([output], { type: target === 'srt' ? 'application/x-subrip;charset=utf-8' : 'text/vtt;charset=utf-8' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `legendas.${target}`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }}>Baixar .{target}</button></div></div>}
    <p className="electronics-note">Os marcadores de estilo ou posicionamento específicos de WebVTT não são preservados ao converter para SRT. Timestamps inválidos são rejeitados; intervalos que terminem antes de zero após o ajuste são omitidos.</p>
  </section>;
}
