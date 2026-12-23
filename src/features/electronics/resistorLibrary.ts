export type ResistorSnapshot = {
  id: string;
  name?: string;
  ohms: number;
  bandCount: 4 | 5 | 6;
  colors: string[];
  tolerance: number;
  tempco?: number;
  power?: number;
};

export const MY_RESISTORS_KEY = 'yva-my-resistors-v1';
export const resistorBandHex: Record<string,string> = {
  Preto:'#171717',Marrom:'#794629',Vermelho:'#c92728',Laranja:'#ee7722',Amarelo:'#f2cc27',Verde:'#238342',Azul:'#2867c7',Violeta:'#8549a9',Cinza:'#858585',Branco:'#f4f1e8',Ouro:'#c39a37',Prata:'#aeb6bf',
};
const digits = ['Preto','Marrom','Vermelho','Laranja','Amarelo','Verde','Azul','Violeta','Cinza','Branco'];
const toleranceColors: Array<[number,string]> = [[1,'Marrom'],[2,'Vermelho'],[.5,'Verde'],[.25,'Azul'],[.1,'Violeta'],[.05,'Cinza'],[5,'Ouro'],[10,'Prata']];

export function isResistorSnapshot(value:unknown):value is ResistorSnapshot {
  if (!value || typeof value !== 'object') return false;
  const item=value as ResistorSnapshot;
  return typeof item.id==='string' && item.id.length>0 && (item.name===undefined || typeof item.name==='string') &&
    typeof item.ohms==='number' && Number.isFinite(item.ohms) && item.ohms>0 && [4,5,6].includes(item.bandCount) &&
    Array.isArray(item.colors) && item.colors.length===item.bandCount && item.colors.every(color=>typeof color==='string' && color in resistorBandHex) &&
    typeof item.tolerance==='number' && Number.isFinite(item.tolerance) && (item.tempco===undefined || typeof item.tempco==='number' && Number.isFinite(item.tempco)) &&
    (item.power===undefined || typeof item.power==='number' && Number.isFinite(item.power) && item.power>0);
}
export function readMyResistors():ResistorSnapshot[] {
  try { const value:unknown=JSON.parse(localStorage.getItem(MY_RESISTORS_KEY)??'[]'); return Array.isArray(value)?value.filter(isResistorSnapshot):[]; }
  catch { return []; }
}
export function writeMyResistors(items:ResistorSnapshot[]) { localStorage.setItem(MY_RESISTORS_KEY,JSON.stringify(items)); }
export function sameResistor(a:ResistorSnapshot,b:ResistorSnapshot) {
  return a.ohms===b.ohms && a.bandCount===b.bandCount && a.colors.join('|')===b.colors.join('|') && a.tolerance===b.tolerance && a.tempco===b.tempco && a.power===b.power;
}
export function makeResistorSnapshot(item:Omit<ResistorSnapshot,'id'>):ResistorSnapshot {
  return {id:globalThis.crypto?.randomUUID?.()??`r-${Date.now()}-${Math.random().toString(36).slice(2)}`,...item,colors:[...item.colors]};
}
export function formatResistorValue(ohms:number):string {
  if (ohms>=1_000_000) return `${Number((ohms/1_000_000).toPrecision(3)).toLocaleString('pt-BR')}M`;
  if (ohms>=1_000) {
    const value=Number((ohms/1_000).toPrecision(3));
    const text=String(value).replace(/\.0$/,'').replace('.',',');
    return `${text.replace(',','k')}`;
  }
  if (ohms>=100) return `${Number(ohms.toPrecision(3))}R`;
  return `${Number(ohms.toPrecision(3)).toLocaleString('pt-BR')} Ω`;
}
export function parseResistorValue(text:string):number|null {
  const input=text.trim().replace(/\s/g,'').replace(/Ω|ohms?/gi,'');
  const compact=input.match(/^(\d+)([kKmM])([0-9]+)$/);
  if (compact) return Number(`${compact[1]}.${compact[3]}`)*(compact[2]!.toLowerCase()==='k'?1e3:1e6);
  const compactOhms=input.match(/^(\d+)R([0-9]+)$/i);
  if (compactOhms) return Number(`${compactOhms[1]}.${compactOhms[2]}`);
  const match=input.match(/^([+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+))([kKmMrR]?)$/);
  if (!match) return null;
  const value=Number(match[1]!.replace(',','.'))*({k:1e3,m:1e6,r:1,'':1} as Record<string,number>)[match[2]!.toLowerCase()||''];
  return Number.isFinite(value)&&value>0?value:null;
}
export function recalculateResistorSnapshot(value:string,previous:ResistorSnapshot):ResistorSnapshot|undefined {
  const ohms=parseResistorValue(value); if (ohms===null) return undefined;
  const significantCount=previous.bandCount===4?2:3;
  for (let exponent=-2;exponent<=9;exponent++) {
    const significant=Math.round(ohms/10**exponent),minimum=10**(significantCount-1),maximum=10**significantCount-1;
    if (significant<minimum||significant>maximum||Math.abs(significant*10**exponent-ohms)>Math.max(ohms*1e-8,.000001)) continue;
    const digitsText=String(significant).padStart(significantCount,'0');
    const multiplier=exponent===-2?'Prata':exponent===-1?'Ouro':digits[exponent]!;
    const toleranceColor=toleranceColors.find(([t])=>t===previous.tolerance)?.[1]??'Ouro';
    const colors=[...digitsText].map(digit=>digits[Number(digit)]!).concat(multiplier,toleranceColor);
    if (previous.bandCount===6) colors.push(previous.colors[5]!);
    return {...previous,ohms,colors};
  }
  return undefined;
}
