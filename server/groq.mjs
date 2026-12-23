import { performance } from 'node:perf_hooks';

const types={cv:'capacitor-vertical',ca:'capacitor-axial',cf:'capacitor-film',cc:'capacitor-ceramic',
  iv:'inductor-vertical',ir:'inductor-ring',ib:'inductor-box',tr:'transformer',di:'diode',re:'resistor',
  ic:'ic',id:'ic-dip',is:'ic-sop',cn:'connector',rl:'relay',vr:'varistor',tx:'transistor',le:'led',ot:'other'};
const instruction=`Analise a PCB na foto e na cópia com grade. Liste até 40 componentes cujo corpo físico esteja claramente visível acima da placa. Nunca marque como componente serigrafia, texto, trilha, pad/ilha vazia, furo, via, sombra, cola ou marca da placa. Exija evidência visual de volume/corpo; não deduza uma peça só pelo designador ou footprint. Se não tiver certeza do tipo, use ot (desconhecido); se não tiver certeza de que existe um corpo físico, omita. Não invente peças, posições, tamanhos ou valores. Para cada peça informe caixa justa do corpo, tipo, orientação e confiança conservadora. Retorne apenas JSON compacto no formato {"components":[{"t":"cv","b":[0.125,0.210,0.080,0.090],"o":"v","c":0.9,"v":"C1 220uF"}]}. t é o tipo: cv eletrolítico radial, ca axial, cf filme, cc cerâmico, iv indutor radial, ir toroidal, ib indutor bloco, tr transformador, di diodo, re resistor, ic CI, id DIP, is SOP, cn conector, rl relé, vr varistor, tx transistor, le LED, ot desconhecido. b contém x,y,largura,altura normalizados 0–1 relativos à foto sem margens, até 3 casas decimais. o é v em pé, h deitado, u incerto. c é confiança 0–1; use valor baixo quando posição, existência ou tipo forem incertos. Inclua v somente se houver designador ou valor legível. Não inclua explicações.`;
const imageOK=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
function reply(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}

// Recover complete objects from a truncated components array without evaluating text.
export function recoverComponents(content) {
  if(typeof content!=='string')return null;
  const text=content.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  try{const parsed=JSON.parse(text);return Array.isArray(parsed.components)?{items:parsed.components,repaired:false}:null;}catch{}
  const match=/"components"\s*:\s*\[/.exec(text);if(!match)return null;
  const items=[];let start=-1,depth=0,quoted=false,escaped=false;
  for(let i=match.index+match[0].length;i<text.length;i++){
    const ch=text[i];
    if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue;}
    if(ch==='"'){quoted=true;continue;}
    if(ch==='{'){if(depth++===0)start=i;}
    else if(ch==='}'&&depth>0){if(--depth===0){try{items.push(JSON.parse(text.slice(start,i+1)));}catch{}start=-1;}}
    else if(ch===']'&&depth===0)break;
  }
  return items.length?{items,repaired:true}:null;
}
function expand(item) {
  if(!item||!Object.hasOwn(types,item.t)||!Array.isArray(item.b)||item.b.length!==4||
    !item.b.every(n=>typeof n==='number'&&Number.isFinite(n))||!['v','h','u'].includes(item.o)||
    typeof item.c!=='number'||!Number.isFinite(item.c)||item.c<0||item.c>1)return null;
  const [x,y,w,h]=item.b;
  if(x<0||y<0||w<=0||h<=0||x+w>1.000001||y+h>1.000001)return null;
  const value=typeof item.v==='string'?item.v.slice(0,80):'',designator=/^([A-Z]{1,3}\d+)\b\s*/i.exec(value);
  return {kind:types[item.t],label:designator?.[1]??types[item.t],value:designator?value.slice(designator[0].length):value,
    x:x*1000,y:y*1000,w:Math.min(w,1-x)*1000,h:Math.min(h,1-y)*1000,
    orientation:item.o==='v'?'vertical':item.o==='h'?'horizontal':'unknown',confidence:item.c};
}
function rateHeaders(headers) {
  const out={};
  for(const name of ['retry-after','x-ratelimit-limit-requests','x-ratelimit-limit-tokens',
    'x-ratelimit-remaining-requests','x-ratelimit-remaining-tokens','x-ratelimit-reset-requests','x-ratelimit-reset-tokens',
    'x-ratelimit-limit-input-tokens','x-ratelimit-limit-output-tokens','x-ratelimit-remaining-input-tokens',
    'x-ratelimit-remaining-output-tokens','x-ratelimit-reset-input-tokens','x-ratelimit-reset-output-tokens']){
    const value=headers?.get?.(name);if(value!=null)out[name]=String(value).slice(0,80);
  }
  return out;
}
function limitType(message) {
  const s=String(message).toLowerCase();
  if(/tokens? per day|\btpd\b/.test(s))return 'tokens/day';
  if(/requests? per day|\brpd\b/.test(s))return 'requests/day';
  if(/tokens? per minute|\btpm\b/.test(s))return 'tokens/minute';
  if(/requests? per minute|\brpm\b/.test(s))return 'requests/minute';
  if(/input tokens|\bitpm\b/.test(s))return 'input tokens/minute';
  if(/output tokens|\botpm\b/.test(s))return 'output tokens/minute';
  return 'unknown';
}
function retrySeconds(value) {
  if(!value)return undefined;const n=Number(value);
  if(Number.isFinite(n)&&n>=0)return Math.max(1,Math.ceil(n));
  const date=Date.parse(value);return Number.isFinite(date)?Math.max(1,Math.ceil((date-Date.now())/1000)):undefined;
}
export function durationMs(value) {
  if(typeof value!=='string')return 0;
  const units={ms:1,s:1000,m:60000,h:3600000};let total=0;
  for(const match of value.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g))total+=Number(match[1])*units[match[2]];
  return Math.ceil(total);
}
function delay(ms,signal) {
  return new Promise((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);reject(new Error('cancelled'));};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
    signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  });
}
export function createGroqMiddleware({apiKey='',model='qwen/qwen3.8-27b',fetchImpl=globalThis.fetch,
  minIntervalMs=Number(process.env.GROQ_MIN_INTERVAL_MS??8000),log=entry=>console.info(JSON.stringify(entry))}={}) {
  minIntervalMs=Number.isFinite(minIntervalMs)?Math.max(0,Math.min(60000,minIntervalMs)):8000;
  let tail=Promise.resolve(),lastFinished=0,nextAllowed=0;
  const queued=async(fn,signal)=>{
    const previous=tail;let release;tail=new Promise(resolve=>{release=resolve;});
    await previous;
    try{
      if(signal.aborted)throw new Error('cancelled');
      const wait=Math.max(0,lastFinished+minIntervalMs-Date.now(),nextAllowed-Date.now());
      if(wait>120000)return {status:429,body:{error:'Aguarde a liberação da quota Groq.',retryAfter:Math.ceil(wait/1000),localCooldown:true}};
      if(wait)await delay(wait,signal);
      if(signal.aborted)throw new Error('cancelled');
      try{return await fn();}finally{lastFinished=Date.now();}
    }finally{release();}
  };
  return async(req,res,next)=>{
    const path=(req.url??'').split('?')[0];
    if(path!=='/api/pcb/groq/status'&&path!=='/api/pcb/groq/analyze'){next();return;}
    if(path.endsWith('/status')&&req.method==='GET'){reply(res,200,{configured:!!apiKey,model,minIntervalMs});return;}
    if(path!=='/api/pcb/groq/analyze'||req.method!=='POST'){reply(res,405,{error:'Método não permitido.'});return;}
    if(!apiKey){reply(res,503,{error:'Configure GROQ_API_KEY no servidor e reinicie o site.'});return;}
    if(!String(req.headers['content-type']??'').startsWith('application/json')){reply(res,415,{error:'Envie JSON.'});return;}
    if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host){reply(res,403,{error:'Origem inválida.'});return;}}catch{reply(res,403,{error:'Origem inválida.'});return;}}
    const disconnected=new AbortController();res.once('close',()=>{if(!res.writableEnded)disconnected.abort();});
    try{
      let body='',bytes=0;
      for await(const chunk of req){bytes+=chunk.length;if(bytes>12_000_000){reply(res,413,{error:'Fotos grandes demais.'});return;}body+=chunk.toString();}
      let input;try{input=JSON.parse(body);}catch{reply(res,400,{error:'JSON inválido.'});return;}
      if(!imageOK(input?.photo)||!imageOK(input?.grid)){reply(res,400,{error:'Fotos inválidas.'});return;}
      const result=await queued(async()=>{
        const started=performance.now();
        let upstream;
        try{
          upstream=await fetchImpl('https://api.groq.com/openai/v1/chat/completions',{
            method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},
            signal:AbortSignal.any([AbortSignal.timeout(90000),disconnected.signal]),
            body:JSON.stringify({model,temperature:.1,...(model==='qwen/qwen3.8-27b'?{reasoning_effort:'none'}:{}),
              max_completion_tokens:2500,response_format:{type:'json_object'},
              messages:[{role:'system',content:instruction+(input.repair===true?' A resposta anterior não pôde ser recuperada. Retorne um JSON completo e curto.':'')},
                {role:'user',content:[{type:'text',text:'Identifique os componentes visíveis.'},
                  {type:'image_url',image_url:{url:input.photo}},{type:'image_url',image_url:{url:input.grid}}]}]})
          });
        }catch(error){log({event:'pcb_groq',crop:input.crop,status:'connection_error',elapsedMs:Math.round(performance.now()-started)});throw error;}
        let data;try{data=await upstream.json();}catch{data={};}
        const headers=rateHeaders(upstream.headers),usage=data?.usage??{};
        const metrics={crop:Number.isInteger(input.crop)?input.crop:undefined,status:upstream.status,
          elapsedMs:Math.round(performance.now()-started),inputTokens:usage.prompt_tokens??null,
          outputTokens:usage.completion_tokens??null,headers,
          limit:upstream.status===429?limitType(data?.error?.message):null};
        const tokenReset=durationMs(headers['x-ratelimit-reset-tokens']);
        const remaining=Number(headers['x-ratelimit-remaining-tokens']);
        const estimated=Math.ceil(((usage.prompt_tokens??0)+2500)*1.1);
        let waitMs=0;
        if(upstream.status===429){
          const retry=retrySeconds(headers['retry-after']);
          waitMs=retry?retry*1000:metrics.limit==='tokens/minute'&&tokenReset?tokenReset:5000;
        }else if(upstream.ok&&tokenReset&&Number.isFinite(remaining)&&remaining<estimated){
          // Wait for the token bucket to reset before requesting another full response.
          waitMs=tokenReset+1000;
        }
        if(waitMs)nextAllowed=Date.now()+waitMs;
        log({event:'pcb_groq',...metrics});
        if(!upstream.ok)return {status:upstream.status===429?429:502,body:{
          error:upstream.status===429?'Limite de uso da Groq atingido.':upstream.status===401?'A Groq recusou a chave configurada.':
            upstream.status===404?'Modelo Groq não encontrado.':'A Groq recusou a solicitação.',
          upstreamStatus:upstream.status,retryAfter:upstream.status===429?Math.ceil(waitMs/1000):undefined,metrics}};
        const recovered=recoverComponents(data?.choices?.[0]?.message?.content);
        if(!recovered)return {status:422,body:{error:'Não foi possível recuperar o JSON.',code:'invalid_output',metrics,nextWaitMs:waitMs}};
        const components=recovered.items.slice(0,40).map(expand).filter(Boolean);
        if(!components.length&&recovered.items.length)return {status:422,body:{error:'Nenhum item válido no JSON.',code:'invalid_output',metrics,nextWaitMs:waitMs}};
        return {status:200,body:{components,metrics,nextWaitMs:waitMs,diagnostics:{repaired:recovered.repaired,
          invalid:Math.min(recovered.items.length,40)-components.length,truncated:data?.choices?.[0]?.finish_reason==='length'||recovered.repaired}}};
      },disconnected.signal);
      if(!res.destroyed)reply(res,result.status,result.body);
    }catch{if(!res.headersSent&&!res.destroyed)reply(res,502,{error:'Não foi possível conectar à Groq.'});}
  };
}
