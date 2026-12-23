import { useState } from 'react';
import { FileImage, ShieldCheck, X } from 'lucide-react';
import './metadata-tool.css';

const MAX_IMAGE_SIZE = 25 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/webp', 'image/avif', 'image/bmp', 'image/gif'];
type MetadataFields = { description: string; cameraMake: string; cameraModel: string; author: string; copyright: string; date: string; orientation?: number };
type IfdTag = { tag: number; type: 2 | 3 | 4; count: number; value: string | number };
const emptyFields: MetadataFields = { description: '', cameraMake: '', cameraModel: '', author: '', copyright: '', date: '' };

function findJpegSegments(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('O arquivo não é um JPEG válido.');
  const segments: Array<{ marker: number; start: number; end: number; payloadStart: number }> = [];
  let position = 2;
  while (position < bytes.length) {
    const start = position;
    if (bytes[position] !== 0xff) throw new Error('Estrutura JPEG inválida antes dos dados da imagem.');
    while (bytes[position] === 0xff) position++;
    const marker = bytes[position++];
    if (marker === undefined) break;
    if (marker === 0xda) { segments.push({ marker, start, end: bytes.length, payloadStart: position + 2 }); break; }
    if (marker === 0xd9) { segments.push({ marker, start, end: position, payloadStart: position }); break; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      segments.push({ marker, start, end: position, payloadStart: position });
      continue;
    }
    if (position + 2 > bytes.length) throw new Error('Segmento JPEG incompleto.');
    const length = (bytes[position]! << 8) | bytes[position + 1]!;
    const end = position + length;
    if (length < 2 || end > bytes.length) throw new Error('Segmento JPEG inválido.');
    segments.push({ marker, start, end, payloadStart: position + 2 });
    position = end;
    if (marker === 0xda) break;
  }
  return segments;
}

function isMetadataSegment(marker: number) { return marker === 0xe1 || marker === 0xed || marker === 0xfe; }

export function stripJpegMetadata(bytes: Uint8Array) {
  const segments = findJpegSegments(bytes);
  const parts: Uint8Array[] = [bytes.slice(0, 2)];
  for (const segment of segments) {
    if (isMetadataSegment(segment.marker)) continue;
    parts.push(bytes.slice(segment.start, segment.end));
    if (segment.marker === 0xda || segment.marker === 0xd9) break;
  }
  return joinBytes(parts);
}

function joinBytes(parts: Uint8Array[]) {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}

function readExifStrings(bytes: Uint8Array): MetadataFields {
  const result = { ...emptyFields };
  try {
    const segment = findJpegSegments(bytes).find((item) => {
      if (item.marker !== 0xe1 || item.payloadStart + 6 > item.end) return false;
      return new TextDecoder().decode(bytes.subarray(item.payloadStart, item.payloadStart + 6)) === 'Exif\0\0';
    });
    if (!segment) return result;
    const tiffStart = segment.payloadStart + 6;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const little = bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
    if (!little && !(bytes[tiffStart] === 0x4d && bytes[tiffStart + 1] === 0x4d)) return result;
    const u16 = (at: number) => view.getUint16(at, little);
    const u32 = (at: number) => view.getUint32(at, little);
    if (u16(tiffStart + 2) !== 42) return result;
    const readIfd = (relativeOffset: number, wanted: number[]) => {
      const values: Record<number, string> = {};
      const start = tiffStart + relativeOffset;
      if (start < tiffStart || start + 2 > segment.end) return values;
      const count = Math.min(u16(start), 256);
      for (let index = 0; index < count; index++) {
        const entry = start + 2 + index * 12;
        if (entry + 12 > segment.end) break;
        const tag = u16(entry);
        const type = u16(entry + 2);
        const length = u32(entry + 4);
        if (!wanted.includes(tag) || type !== 2 || length < 1 || length > 2048) continue;
        const dataOffset = length <= 4 ? entry + 8 : tiffStart + u32(entry + 8);
        if (dataOffset < tiffStart || dataOffset + length > segment.end) continue;
        const raw = bytes.subarray(dataOffset, dataOffset + length);
        values[tag] = new TextDecoder().decode(raw.subarray(0, raw.indexOf(0) < 0 ? raw.length : raw.indexOf(0)));
      }
      return values;
    };
    const firstIfdOffset = u32(tiffStart + 4);
    const first = readIfd(firstIfdOffset, [0x010e, 0x013b, 0x8298, 0x0132]);
    result.description = first[0x010e] ?? '';
    result.cameraMake = readIfd(firstIfdOffset, [0x010f])[0x010f] ?? '';
    result.cameraModel = readIfd(firstIfdOffset, [0x0110])[0x0110] ?? '';
    result.author = first[0x013b] ?? '';
    result.copyright = first[0x8298] ?? '';
    const ifdStart = tiffStart + firstIfdOffset;
    let exifOffset = 0;
    if (ifdStart + 2 <= segment.end) {
      const count = Math.min(u16(ifdStart), 256);
      for (let index = 0; index < count; index++) {
        const entry = ifdStart + 2 + index * 12;
        if (entry + 12 > segment.end) continue;
        const tag = u16(entry);
        if (tag === 0x8769) exifOffset = u32(entry + 8);
        if (tag === 0x0112 && u16(entry + 2) === 3) result.orientation = u16(entry + 8);
      }
    }
    const exif = exifOffset ? readIfd(exifOffset, [0x9003]) : {};
    const rawDate = exif[0x9003] ?? first[0x0132] ?? '';
    const date = rawDate.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/);
    if (date) result.date = `${date[1]}-${date[2]}-${date[3]}T${date[4]}:${date[5]}`;
  } catch { /* Unrecognized EXIF layouts remain blank and can still be replaced. */ }
  return result;
}

function asciiTag(tag: number, value: string): IfdTag | null {
  const clean = value.trim();
  return clean ? { tag, type: 2, count: new TextEncoder().encode(clean).length + 1, value: clean } : null;
}

function writeIfd(view: DataView, bytes: Uint8Array, offset: number, tags: IfdTag[]) {
  view.setUint16(offset, tags.length, true);
  let dataOffset = offset + 2 + tags.length * 12 + 4;
  for (const [index, tag] of tags.entries()) {
    const entry = offset + 2 + index * 12;
    view.setUint16(entry, tag.tag, true);
    view.setUint16(entry + 2, tag.type, true);
    view.setUint32(entry + 4, tag.count, true);
    if (typeof tag.value === 'number') tag.type === 3 ? view.setUint16(entry + 8, tag.value, true) : view.setUint32(entry + 8, tag.value, true);
    else {
      const encoded = new TextEncoder().encode(`${tag.value}\0`);
      if (encoded.length <= 4) bytes.set(encoded, entry + 8);
      else { view.setUint32(entry + 8, dataOffset, true); bytes.set(encoded, dataOffset); dataOffset += encoded.length; }
    }
  }
  view.setUint32(offset + 2 + tags.length * 12, 0, true);
  return dataOffset;
}

export function buildExifSegment(fields: MetadataFields) {
  if (fields.date && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fields.date)) throw new Error('Confira a data e hora da captura.');
  const date = fields.date ? `${fields.date.slice(0, 10).replace(/-/g, ':')} ${fields.date.slice(11, 16)}:00` : '';
  const firstTags = [asciiTag(0x010e, fields.description), asciiTag(0x010f, fields.cameraMake), asciiTag(0x0110, fields.cameraModel), fields.orientation && fields.orientation >= 1 && fields.orientation <= 8 ? { tag: 0x0112, type: 3 as const, count: 1, value: fields.orientation } : null, asciiTag(0x0132, date), asciiTag(0x013b, fields.author), asciiTag(0x8298, fields.copyright)].filter((tag): tag is IfdTag => Boolean(tag));
  if (!firstTags.length) throw new Error('Preencha ao menos um campo antes de aplicar os metadados.');
  const hasOriginalDate = Boolean(date);
  const firstIfdLength = 2 + (firstTags.length + Number(hasOriginalDate)) * 12 + 4;
  const firstDataLength = firstTags.reduce((sum, tag) => sum + (new TextEncoder().encode(`${tag.value}\0`).length > 4 ? new TextEncoder().encode(`${tag.value}\0`).length : 0), 0);
  const exifIfdOffset = 8 + firstIfdLength + firstDataLength;
  const allFirstTags = [...firstTags, ...(hasOriginalDate ? [{ tag: 0x8769, type: 4 as const, count: 1, value: exifIfdOffset }] : [])].sort((a, b) => a.tag - b.tag);
  const exifTags = hasOriginalDate ? [asciiTag(0x9003, date)!] : [];
  const exifIfdLength = exifTags.length ? 2 + exifTags.length * 12 + 4 : 0;
  const exifDataLength = exifTags.reduce((sum, tag) => sum + new TextEncoder().encode(`${tag.value}\0`).length, 0);
  const tiffLength = exifIfdOffset + exifIfdLength + exifDataLength;
  const tiff = new Uint8Array(tiffLength);
  const view = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49], 0); view.setUint16(2, 42, true); view.setUint32(4, 8, true);
  const nextOffset = writeIfd(view, tiff, 8, allFirstTags);
  if (hasOriginalDate) writeIfd(view, tiff, exifIfdOffset, exifTags);
  const identifier = new TextEncoder().encode('Exif\0\0');
  const payload = joinBytes([identifier, tiff]);
  const segmentLength = payload.length + 2;
  if (segmentLength > 0xffff || nextOffset > tiffLength) throw new Error('Os metadados informados são grandes demais.');
  const segment = new Uint8Array(payload.length + 4);
  segment.set([0xff, 0xe1], 0); segment[2] = (segmentLength >> 8) & 0xff; segment[3] = segmentLength & 0xff; segment.set(payload, 4);
  return segment;
}

export function addExifSegment(bytes: Uint8Array, exifSegment: Uint8Array) {
  const segments = findJpegSegments(bytes);
  let insertAt = 2;
  for (const segment of segments) {
    if (segment.marker !== 0xe0) break;
    insertAt = segment.end;
  }
  return joinBytes([bytes.slice(0, insertAt), exifSegment, bytes.slice(insertAt)]);
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MetadataTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'remove' | 'write'>('remove');
  const [fields, setFields] = useState<MetadataFields>({ ...emptyFields });
  const [outputFormat, setOutputFormat] = useState('image/png');
  const [quality, setQuality] = useState(90);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isJpeg = file?.type === 'image/jpeg' || /\.jpe?g$/i.test(file?.name ?? '');
  const setField = (key: keyof MetadataFields) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFields((current) => ({ ...current, [key]: event.target.value }));
  const chooseFile = async (selected?: File) => {
    setError(''); setNotice(''); setFile(null); setFields({ ...emptyFields });
    if (!selected) return;
    if (selected.size > MAX_IMAGE_SIZE) { setError('A imagem precisa ter até 25 MB.'); return; }
    const jpeg = selected.type === 'image/jpeg' || /\.jpe?g$/i.test(selected.name);
    if (!jpeg && !SUPPORTED_IMAGE_TYPES.includes(selected.type)) { setError('Formato não compatível. Escolha JPEG, PNG, WebP, AVIF, BMP ou GIF.'); return; }
    setFile(selected);
    if (selected.type === 'image/jpeg' || /\.jpe?g$/i.test(selected.name)) {
      try { setFields(readExifStrings(new Uint8Array(await selected.arrayBuffer()))); }
      catch { setNotice('JPEG selecionado. Não foi possível ler os campos EXIF existentes; você ainda pode definir novos.'); }
    } else {
      setMode('remove');
      setNotice('Este formato permite remover metadados por regravação. Adicionar ou editar EXIF está disponível para JPEG.');
    }
  };
  const process = async () => {
    if (!file) return;
    if (mode === 'write' && !isJpeg) { setError('Adicionar e editar campos EXIF está disponível apenas para JPEG.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      let blob: Blob;
      let extension: string;
      if (isJpeg) {
        const original = new Uint8Array(await file.arrayBuffer());
        const clean = stripJpegMetadata(original);
        const output = mode === 'remove' ? clean : addExifSegment(clean, buildExifSegment(fields));
        blob = new Blob([output], { type: 'image/jpeg' });
        extension = 'jpg';
      } else {
        const bitmap = await createImageBitmap(file);
        if (bitmap.width * bitmap.height > MAX_PIXELS) { bitmap.close(); throw new Error('A imagem excede o limite de 40 megapixels.'); }
        const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if (!context) { bitmap.close(); throw new Error('Este navegador não disponibilizou o Canvas 2D.'); }
        context.drawImage(bitmap, 0, 0); bitmap.close();
        blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Não foi possível regravar esta imagem.')), outputFormat, quality / 100));
        if (blob.type !== outputFormat) throw new Error(`O navegador não oferece suporte à exportação em ${outputFormat}.`);
        extension = outputFormat === 'image/jpeg' ? 'jpg' : outputFormat.split('/')[1]!;
      }
      const suffix = mode === 'remove' ? '-sem-metadados' : '-metadados-editados';
      download(blob, `${file.name.replace(/\.[^.]+$/, '')}${suffix}.${extension}`);
      setNotice(`Imagem processada. Arquivo gerado: ${(blob.size / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB.`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Não foi possível processar a imagem.'); }
    finally { setBusy(false); }
  };
  return <section className="web-tool-panel metadata-tool-panel">
    <header className="web-panel-heading"><h2>Editor de metadados de imagem</h2><p>Remova EXIF, XMP e comentários de imagens, ou adicione e altere campos EXIF comuns em JPEG. O processamento acontece localmente.</p></header>
    <div className="metadata-privacy-note"><ShieldCheck size={17}/><span>A imagem não é enviada a um servidor. Para formatos diferentes de JPEG, a remoção regrava os pixels no formato escolhido.</span></div>
    <label className="file-drop metadata-file-drop"><FileImage size={22}/><strong>{file?.name ?? 'Selecionar imagem'}</strong><span>JPEG, PNG, WebP, AVIF, BMP e GIF · limite de 25 MB</span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/bmp,image/gif" onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ''; }}/></label>
    {file && <div className="selected-file"><span>{file.name} · {(file.size / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB</span><button type="button" className="icon-button" aria-label="Remover imagem" onClick={() => { setFile(null); setFields({ ...emptyFields }); setError(''); setNotice(''); }}><X size={15}/></button></div>}
    <div className="file-tabs metadata-mode-tabs"><button type="button" className={mode === 'remove' ? 'selected' : ''} onClick={() => setMode('remove')}>Remover metadados</button><button type="button" className={mode === 'write' ? 'selected' : ''} disabled={!isJpeg} onClick={() => setMode('write')}>Adicionar / editar EXIF</button></div>
    {mode === 'write' && <div className="metadata-fields"><label className="text-field"><span>Descrição / título</span><input value={fields.description} onChange={setField('description')} maxLength={500} placeholder="Descrição da imagem"/></label><label className="text-field"><span>Fabricante da câmera</span><input value={fields.cameraMake} onChange={setField('cameraMake')} maxLength={120} placeholder="Fabricante"/></label><label className="text-field"><span>Modelo da câmera</span><input value={fields.cameraModel} onChange={setField('cameraModel')} maxLength={120} placeholder="Modelo"/></label><label className="text-field"><span>Autor</span><input value={fields.author} onChange={setField('author')} maxLength={200} placeholder="Nome do autor"/></label><label className="text-field"><span>Direitos autorais</span><input value={fields.copyright} onChange={setField('copyright')} maxLength={200} placeholder="© ano e titular"/></label><label className="text-field"><span>Data e hora da captura</span><input type="datetime-local" value={fields.date} onChange={setField('date')}/></label><p className="electronics-note">Os campos EXIF comuns e a orientação serão preservados quando lidos. Campos EXIF avançados não reconhecidos são removidos ao salvar esta versão.</p></div>}
    {file && !isJpeg && mode === 'remove' && <label className="text-field metadata-format"><span>Formato regravado</span><select className="select-control" value={outputFormat} onChange={(event) => setOutputFormat(event.target.value)}><option value="image/png">PNG · sem perda</option><option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option></select></label>}
    {file && !isJpeg && mode === 'remove' && ['image/jpeg', 'image/webp'].includes(outputFormat) && <label className="range-control image-quality"><span>Qualidade<strong>{quality}%</strong></span><input type="range" min="10" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))}/></label>}
    <div className="file-actions"><button type="button" className="primary-button" disabled={!file || busy || (mode === 'write' && !isJpeg)} onClick={() => void process()}>{busy ? 'Processando…' : mode === 'remove' ? 'Remover e baixar' : 'Aplicar campos e baixar'}</button></div>
    {error && <p role="alert" className="validation-message">{error}</p>}{notice && <p role="status" className="file-message">{notice}</p>}
    <p className="electronics-note">Em JPEG, a remoção preserva os dados da imagem e elimina segmentos EXIF, XMP, IPTC e comentários; o perfil ICC de cor é mantido. Outros formatos são regravados pelo Canvas, o que pode alterar a compressão; GIF animado é convertido apenas pelo quadro exibido. Datas e textos EXIF são limitados ao conjunto comum; leitores podem interpretar caracteres acentuados de formas diferentes.</p>
  </section>;
}
