import { componentKinds, loadImage3D, type Body3D, type ComponentKind, type Model3D } from './pcb3dModel';
import { makeTypedBody } from './pcb3dComponents';
import { colorBodiesFromPhoto } from './pcb3dColor';

export type AnalysisReport={received:number;invalid:number;duplicates:number;retried:number;accepted:number};
export const intersectionOverUnion=(a:Pick<Body3D,'x'|'y'|'w'|'d'>,b:Pick<Body3D,'x'|'y'|'w'|'d'>)=>{
  const intersection=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.d,b.y+b.d)-Math.max(a.y,b.y));
  return intersection/(a.w*a.d+b.w*b.d-intersection||1);
};
export function groqComponentsToBodies(input:unknown,model:Pick<Model3D,'width'|'depth'>,report?:AnalysisReport):Body3D[] {
  if(!Array.isArray(input))throw new Error('A Groq retornou uma lista inválida.');
  const stats=report??{received:0,invalid:0,duplicates:0,retried:0,accepted:0};
  stats.received+=input.length;
  const entries=input.flatMap((item:unknown)=>{
    const reject=()=>{stats.invalid++;return [];};
    if(!item||typeof item!=='object')return reject();
    const c=item as Record<string,unknown>,kind=c.kind as ComponentKind;
    if(!componentKinds.includes(kind)||![c.x,c.y,c.w,c.h,c.confidence].every(n=>typeof n==='number'&&Number.isFinite(n)))return reject();
    const x=c.x as number,y=c.y as number,w=c.w as number,h=c.h as number,confidence=c.confidence as number;
    if(x<0||y<0||x>=1000||y>=1000||w<=0||h<=0||x+w>1000||y+h>1000||confidence<.65||confidence>1)return reject();
    const bw=w*model.width/1000,bd=h*model.depth/1000;
    if(bw<.2||bd<.2)return reject();
    const maxFootprint:Record<ComponentKind,number>={'capacitor-vertical':25,'capacitor-axial':55,'capacitor-film':50,'capacitor-ceramic':18,'inductor-vertical':35,'inductor-ring':45,'inductor-box':45,transformer:65,diode:70,resistor:90,ic:70,'ic-dip':70,'ic-sop':45,connector:120,relay:55,varistor:30,transistor:22,led:20,other:80};
    if(Math.max(bw,bd)>maxFootprint[kind])return reject();
    const p=makeTypedBody(kind,x*model.width/1000,y*model.depth/1000,bw,bd);
    p.label=typeof c.label==='string'&&c.label.trim()?c.label.trim().slice(0,80):p.label;
    p.value=typeof c.value==='string'?c.value.slice(0,80):'';
    p.orientation=['vertical','horizontal'].includes(String(c.orientation))?c.orientation as 'vertical'|'horizontal':p.orientation;
    p.confidence=confidence;p.origin='auto';p.review=true;
    return [p];
  }).sort((a,b)=>(b.confidence??0)-(a.confidence??0));
  const kept:Body3D[]=[];
  for(const p of entries){
    if(kept.some(q=>intersectionOverUnion(p,q)>.48)){stats.duplicates++;continue;}
    kept.push(p);
  }
  stats.accepted=kept.length;
  return kept;
}
type Crop={x:number;y:number;w:number;h:number};
const whole:Crop={x:0,y:0,w:1,h:1};
const tiles:Crop[]=[{x:0,y:0,w:.55,h:.55},{x:.45,y:0,w:.55,h:.55},{x:0,y:.45,w:.55,h:.55},{x:.45,y:.45,w:.55,h:.55}];
export async function groqImages(src:string,crop:Crop=whole):Promise<{photo:string;grid:string}> {
  const img=await loadImage3D(src),sw=img.naturalWidth*crop.w,sh=img.naturalHeight*crop.h,scale=Math.min(1,1400/Math.max(sw,sh));
  const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
  const photo=document.createElement('canvas');photo.width=w;photo.height=h;
  const pc=photo.getContext('2d');if(!pc)throw new Error('Não foi possível preparar a foto.');pc.drawImage(img,img.naturalWidth*crop.x,img.naturalHeight*crop.y,sw,sh,0,0,w,h);
  const grid=document.createElement('canvas'),margin=Math.max(32,Math.round(Math.max(w,h)*.04));grid.width=w+margin;grid.height=h+margin;
  const ctx=grid.getContext('2d');if(!ctx)throw new Error('Não foi possível preparar a grade.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,grid.width,grid.height);ctx.drawImage(photo,margin,margin);
  ctx.strokeStyle='rgba(255,40,65,.48)';ctx.lineWidth=Math.max(1,Math.max(w,h)/1000);
  ctx.font=`${Math.max(10,margin*.29)}px sans-serif`;ctx.fillStyle='#222';ctx.textAlign='center';
  for(let i=0;i<=10;i++){
    const x=margin+w*i/10,y=margin+h*i/10;
    ctx.beginPath();ctx.moveTo(x,margin);ctx.lineTo(x,margin+h);ctx.moveTo(margin,y);ctx.lineTo(margin+w,y);ctx.stroke();
    ctx.fillText((i/10).toFixed(1),x,margin*.7);ctx.save();ctx.translate(margin*.48,y);ctx.rotate(-Math.PI/2);ctx.fillText((i/10).toFixed(1),0,0);ctx.restore();
  }
  return {photo:photo.toDataURL('image/jpeg',.88),grid:grid.toDataURL('image/jpeg',.88)};
}

export type GroqMetric={crop?:number;status:number;elapsedMs:number;inputTokens:number|null;outputTokens:number|null;
  headers:Record<string,string>;limit:string|null;truncated?:boolean;repaired?:boolean};
export type GroqCheckpoint={photo:string;width:number;depth:number;detailed:boolean;modelId:string;completed:number;
  notBefore:number;lastFinished:number;startedAt:number;results:Record<number,unknown[]>;failures:Record<number,string>;metrics:GroqMetric[];truncated:number[];reprocessed:number;invalid:number};
export function createGroqCheckpoint(model:Model3D,detailed:boolean,modelId='qwen/qwen3.8-27b'):GroqCheckpoint {
  return {photo:model.photo,width:model.width,depth:model.depth,detailed,modelId,completed:0,notBefore:0,lastFinished:0,startedAt:Date.now(),
    results:{},failures:{},metrics:[],truncated:[],reprocessed:0,invalid:0};
}
export function matchesGroqCheckpoint(c:GroqCheckpoint,model:Model3D,detailed:boolean,modelId=c.modelId) {
  return c.photo===model.photo&&c.width===model.width&&c.depth===model.depth&&c.detailed===detailed&&c.modelId===modelId;
}
export async function groqStatus():Promise<{configured:boolean;model:string;minIntervalMs:number}> {
  const res=await fetch('/api/pcb/groq/status');
  if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))return {configured:false,model:'',minIntervalMs:8000};
  const data=await res.json();return {configured:data.configured===true,model:typeof data.model==='string'?data.model:'',
    minIntervalMs:typeof data.minIntervalMs==='number'?data.minIntervalMs:8000};
}
async function cachePrefix(photo:string,modelId:string) {
  try{
    const bytes=new TextEncoder().encode(JSON.stringify(['pcb-compact-v1',modelId,2500,40,photo]));
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return 'yva-pcb-groq-v1:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')+':';
  }catch{return null;}
}
function readCache(key:string|null,index:number):{items:unknown[];truncated:boolean}|null {
  if(!key)return null;
  try{const entry=JSON.parse(localStorage.getItem(key+index)??'null');
    return entry&&Date.now()-entry.at<7*86400000&&Array.isArray(entry.items)?{items:entry.items,truncated:entry.truncated===true}:null;
  }catch{return null;}
}
function writeCache(key:string|null,index:number,items:unknown[],truncated:boolean) {
  if(!key)return;
  try{
    const keys=Object.keys(localStorage).filter(k=>k.startsWith('yva-pcb-groq-v1:'));
    if(keys.length>=48&&!keys.includes(key+index)){
      const oldest=keys.map(k=>{try{return {k,at:JSON.parse(localStorage.getItem(k)??'{}').at??0};}catch{return {k,at:0};}}).sort((a,b)=>a.at-b.at)[0];
      if(oldest)localStorage.removeItem(oldest.k);
    }
    localStorage.setItem(key+index,JSON.stringify({at:Date.now(),items,truncated}));
  }catch{/* Storage can be unavailable or full. */}
}
async function waitForGroq(until:number,signal:AbortSignal,onTick?:(seconds:number)=>void) {
  while(Date.now()<until){
    if(signal.aborted)throw new Error('Análise cancelada.');
    onTick?.(Math.ceil((until-Date.now())/1000));
    await new Promise<void>((resolve,reject)=>{
      const cancel=()=>{window.clearTimeout(timer);reject(new Error('Análise cancelada.'));};
      const timer=window.setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},Math.min(1000,until-Date.now()));
      signal.addEventListener('abort',cancel,{once:true});if(signal.aborted)cancel();
    });
  }
}
type FlowOptions={modelId?:string;minIntervalMs?:number;onPartial?:(parts:Body3D[])=>void;
  onPending?:(indices:number[],failures:Record<number,string>)=>void;
  onWait?:(seconds:number,reason:'rate'|'interval',index:number,total:number)=>void};
export async function analyzeGroq(model:Model3D,detailed:boolean,signal:AbortSignal,onProgress:(n:number,total:number)=>void,
  onReport?:(report:AnalysisReport)=>void,checkpoint?:GroqCheckpoint,onWait?:(seconds:number)=>void,options:FlowOptions={}):Promise<Body3D[]> {
  const crops=detailed?tiles:[whole],modelId=options.modelId??checkpoint?.modelId??'qwen/qwen3.8-27b';
  const state=checkpoint&&matchesGroqCheckpoint(checkpoint,model,detailed,modelId)?checkpoint:createGroqCheckpoint(model,detailed,modelId);
  const interval=Math.max(0,options.minIntervalMs??8000),prefix=await cachePrefix(model.photo,modelId);
  const pending=()=>crops.map((_,i)=>i).filter(i=>!(i in state.results));
  const notify=()=>options.onPending?.(pending(),{...state.failures});
  const publish=async()=>{
    const all=Object.keys(state.results).map(Number).sort((a,b)=>a-b).flatMap(index=>{
      const crop=crops[index]!;
      return (state.results[index]??[]).flatMap(item=>{
        if(!item||typeof item!=='object')return [];
        const c=item as Record<string,unknown>,x=c.x as number,y=c.y as number,w=c.w as number,h=c.h as number;
        if(![x,y,w,h].every(n=>typeof n==='number'&&Number.isFinite(n))||x<0||y<0||w<=0||h<=0||x+w>1000.001||y+h>1000.001)return [];
        return [{...c,x:(crop.x+x/1000*crop.w)*1000,y:(crop.y+y/1000*crop.h)*1000,w:w*crop.w,h:h*crop.h}];
      });
    });
    const report:AnalysisReport={received:state.invalid,invalid:state.invalid,duplicates:0,retried:state.reprocessed,accepted:0};
    const parts=groqComponentsToBodies(all,model,report);
    let colored=parts;
    try{colored=await colorBodiesFromPhoto(parts,model);}catch{/* Keep identified parts if the photo cannot be sampled. */}
    onReport?.(report);options.onPartial?.(colored);return colored;
  };
  // Restore every completed crop before waiting on any pending request.
  for(let index=0;index<crops.length;index++){
    if(index in state.results)continue;
    const cached=readCache(prefix,index);
    if(cached){state.results[index]=cached.items;if(cached.truncated)state.truncated.push(index);delete state.failures[index];}
  }
  state.completed=Object.keys(state.results).length;
  notify();let parts:Body3D[]=state.completed?await publish():[];
  for(let index=0;index<crops.length;index++){
    if(signal.aborted)throw new Error('Análise cancelada.');
    if(index in state.results)continue;
    onProgress(index+1,crops.length);
    const cached=readCache(prefix,index);
    if(cached){state.results[index]=cached.items;if(cached.truncated)state.truncated.push(index);
      state.completed=Object.keys(state.results).length;delete state.failures[index];
      parts=await publish();notify();continue;}
    if(state.notBefore-Date.now()>120000){state.failures[index]='Aguarde o prazo informado pela Groq.';notify();break;}
    const tick=(reason:'rate'|'interval')=>(seconds:number)=>{onWait?.(seconds);options.onWait?.(seconds,reason,index+1,crops.length);};
    await waitForGroq(Math.max(state.notBefore,state.lastFinished+interval),signal,tick(state.notBefore>Date.now()?'rate':'interval'));
    const images=await groqImages(model.photo,crops[index]!);
    let repairedRetry=false,success=false,stop=false;
    for(let attempt=0;attempt<3;attempt++){
      if(signal.aborted)throw new Error('Análise cancelada.');
      const request=new AbortController(),timer=window.setTimeout(()=>request.abort(),300000),cancel=()=>request.abort();
      signal.addEventListener('abort',cancel,{once:true});if(signal.aborted)request.abort();
      try{
        const res=await fetch('/api/pcb/groq/analyze',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...images,crop:index+1,repair:repairedRetry}),signal:request.signal});
        state.lastFinished=Date.now();
        if(!res.headers.get('content-type')?.includes('application/json'))throw new Error('Integração Groq indisponível neste servidor.');
        const data=await res.json();if(data.metrics)state.metrics.push({...data.metrics,
          truncated:data.diagnostics?.truncated===true,repaired:data.diagnostics?.repaired===true} as GroqMetric);
        if(Number(data.nextWaitMs)>0)state.notBefore=Date.now()+Number(data.nextWaitMs);
        if(res.status===429){
          const supplied=Number(data.retryAfter),backoff=5*2**attempt+Math.random();
          const seconds=Number.isFinite(supplied)&&supplied>0?Math.ceil(supplied):Math.ceil(backoff);
          state.notBefore=Date.now()+seconds*1000;
          state.failures[index]=`Groq HTTP 429 · aguarde ${seconds} s.`;
          if(attempt===2||seconds>120){stop=true;break;}
          await waitForGroq(Math.max(state.notBefore,state.lastFinished+interval),signal,tick('rate'));continue;
        }
        if(res.status===422&&data.code==='invalid_output'){
          if(!repairedRetry&&attempt<2){repairedRetry=true;state.reprocessed++;await waitForGroq(Math.max(state.notBefore,state.lastFinished+interval),signal,tick(state.notBefore>Date.now()?'rate':'interval'));continue;}
          state.failures[index]='JSON inválido após a tentativa de recuperação.';break;
        }
        if(!res.ok)throw new Error(typeof data.error==='string'?data.error:'Falha na análise Groq.');
        if(!Array.isArray(data.components))throw new Error('Resposta inválida da Groq.');
        state.results[index]=data.components;state.completed=Object.keys(state.results).length;
        state.invalid+=Number(data.diagnostics?.invalid)||0;
        state.notBefore=Date.now()+Math.max(0,Number(data.nextWaitMs)||0);
        const truncated=data.diagnostics?.truncated===true;if(truncated)state.truncated.push(index);
        delete state.failures[index];writeCache(prefix,index,data.components,truncated);success=true;break;
      }catch(error){
        if(signal.aborted)throw new Error('Análise cancelada.');
        state.failures[index]=error instanceof Error?error.message:'Falha na análise.';break;
      }finally{window.clearTimeout(timer);signal.removeEventListener('abort',cancel);}
    }
    if(success){parts=await publish();notify();}
    else{notify();if(stop)break;}
  }
  if(!parts.length&&state.completed>0)parts=await publish();
  notify();return parts;
}
