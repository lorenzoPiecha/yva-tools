// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import { createGroqMiddleware, recoverComponents, durationMs } from './groq.mjs';
let server;
async function start(options){
  const middleware=createGroqMiddleware({minIntervalMs:0,log:()=>{},...options});
  server=createServer((req,res)=>void middleware(req,res,()=>{res.writeHead(404);res.end();}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return 'http://127.0.0.1:'+server.address().port;
}
afterEach(async()=>{if(server)await new Promise(resolve=>server.close(resolve));server=undefined;});
const image='data:image/jpeg;base64,YWJj',item={t:'cv',b:[.1,.2,.12,.12],o:'v',c:.9,v:'C1 220uF'};
const analyze=url=>fetch(url+'/api/pcb/groq/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({photo:image,grid:image,crop:2})});
describe('Fluxo compacto Groq',()=>{
  it('interpreta durações de reset da Groq',()=>{
    expect(durationMs('1m2.5s')).toBe(62500);expect(durationMs('11.475s')).toBe(11475);
  });
  it('agenda o próximo recorte quando o saldo não cobre outra resposta',async()=>{
    const url=await start({apiKey:'test',fetchImpl:async()=>({ok:true,status:200,
      headers:new Headers({'x-ratelimit-remaining-tokens':'3184','x-ratelimit-reset-tokens':'36.12s'}),
      json:async()=>({usage:{prompt_tokens:2847,completion_tokens:536},choices:[{message:{content:JSON.stringify({components:[item]})}}]})})});
    expect((await (await analyze(url)).json()).nextWaitMs).toBe(37120);
  });
  it('recupera objetos completos de JSON truncado',()=>{
    const r=recoverComponents('{"components":['+JSON.stringify(item)+',{"t":"cv"');
    expect(r).toEqual({items:[item],repaired:true});
  });
  it('limita saída, registra headers e tokens sem repetir a chamada',async()=>{
    const log=vi.fn(),upstream=vi.fn(async()=>({ok:true,status:200,headers:new Headers({'x-ratelimit-remaining-tokens':'1200'}),
      json:async()=>({usage:{prompt_tokens:4200,completion_tokens:300},choices:[{message:{content:JSON.stringify({components:[item]})}}]})}));
    const url=await start({apiKey:'test',fetchImpl:upstream,log});
    const result=await (await analyze(url)).json(),request=JSON.parse(upstream.mock.calls[0][1].body);
    expect(request.max_completion_tokens).toBe(2500);expect(request.reasoning_effort).toBe('none');
    expect(result.components[0]).toMatchObject({kind:'capacitor-vertical',label:'C1',value:'220uF'});
    expect(result.metrics).toMatchObject({inputTokens:4200,outputTokens:300,headers:{'x-ratelimit-remaining-tokens':'1200'}});
    expect(upstream).toHaveBeenCalledTimes(1);expect(log).toHaveBeenCalledTimes(1);
  });
  it('informa o limite indicado pela Groq e retry-after',async()=>{
    const url=await start({apiKey:'test',fetchImpl:async()=>({ok:false,status:429,headers:new Headers({'retry-after':'24','x-ratelimit-limit-tokens':'8000'}),
      json:async()=>({error:{message:'Rate limit on tokens per minute (TPM)'}})})});
    const res=await analyze(url),data=await res.json();
    expect(res.status).toBe(429);expect(data).toMatchObject({retryAfter:24,metrics:{limit:'tokens/minute',headers:{'x-ratelimit-limit-tokens':'8000'}}});
  });
  it('não envia outra chamada quando há recuperação local',async()=>{
    const upstream=vi.fn(async()=>({ok:true,status:200,headers:new Headers(),json:async()=>({choices:[{finish_reason:'length',message:{content:'{"components":['+JSON.stringify(item)+',{'}}]})}));
    const url=await start({apiKey:'test',fetchImpl:upstream});
    expect(await (await analyze(url)).json()).toMatchObject({diagnostics:{repaired:true,truncated:true}});
    expect(upstream).toHaveBeenCalledTimes(1);
  });
});
