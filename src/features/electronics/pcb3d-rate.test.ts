import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeGroq, createGroqCheckpoint } from './pcb3dGroq';
import { empty3D } from './pcb3dModel';
vi.mock('./pcb3dModel',async(importOriginal)=>({...await importOriginal<typeof import('./pcb3dModel')>(),
  loadImage3D:async()=>({naturalWidth:100,naturalHeight:100})}));
vi.mock('./pcb3dColor',()=>({colorBodiesFromPhoto:async(parts:unknown)=>parts}));
const response=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const ok=()=>response(200,{components:[{kind:'diode',label:'D1',x:100,y:100,w:100,h:30,confidence:.9}]});
function canvas(){
  const ctx={drawImage:vi.fn(),fillRect:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),stroke:vi.fn(),fillText:vi.fn(),save:vi.fn(),translate:vi.fn(),rotate:vi.fn(),restore:vi.fn()};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue('data:image/jpeg;base64,YQ==');
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();localStorage.clear();});
describe('Recortes e retomada',()=>{
  it('continua os recortes seguintes após uma falha e recupera os concluídos',async()=>{
    canvas();const fetchMock=vi.fn().mockResolvedValueOnce(response(502,{error:'Falha temporária.'})).mockImplementation(async()=>ok());
    vi.stubGlobal('fetch',fetchMock);
    const model=empty3D(),checkpoint=createGroqCheckpoint(model,true),partial=vi.fn();
    await analyzeGroq(model,true,new AbortController().signal,()=>{},undefined,checkpoint,undefined,{minIntervalMs:0,onPartial:partial});
    expect(checkpoint.completed).toBe(3);
    expect(checkpoint.failures[0]).toBe('Falha temporária.');
    expect(partial).toHaveBeenCalled();
    await analyzeGroq(model,true,new AbortController().signal,()=>{},undefined,checkpoint,undefined,{minIntervalMs:0});
    expect(checkpoint.completed).toBe(4);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it('publica parciais e retoma apenas pendentes após 429',async()=>{
    canvas();const fetchMock=vi.fn().mockResolvedValueOnce(ok()).mockResolvedValueOnce(response(429,{retryAfter:3600})).mockImplementation(async()=>ok());
    vi.stubGlobal('fetch',fetchMock);
    const model=empty3D(),checkpoint=createGroqCheckpoint(model,true),signal=new AbortController().signal,onPartial=vi.fn(),onPending=vi.fn();
    const options={minIntervalMs:0,onPartial,onPending};
    await analyzeGroq(model,true,signal,()=>{},undefined,checkpoint,undefined,options);
    expect(checkpoint.completed).toBe(1);expect(onPartial).toHaveBeenCalled();expect(onPending).toHaveBeenLastCalledWith([1,2,3],expect.any(Object));
    checkpoint.notBefore=0;
    await analyzeGroq(model,true,signal,()=>{},undefined,checkpoint,undefined,options);
    expect(checkpoint.completed).toBe(4);expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it('faz no máximo uma recuperação remota após falha de reparo local',async()=>{
    canvas();const fetchMock=vi.fn().mockResolvedValueOnce(response(422,{code:'invalid_output'})).mockResolvedValueOnce(ok());
    vi.stubGlobal('fetch',fetchMock);
    await analyzeGroq(empty3D(),false,new AbortController().signal,()=>{},undefined,undefined,undefined,{minIntervalMs:0});
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).repair).toBe(true);
  });
  it('respeita retry-after e limita tentativas',async()=>{
    vi.useFakeTimers();vi.stubGlobal('crypto',{});canvas();const fetchMock=vi.fn().mockImplementation(async()=>response(429,{retryAfter:1}));
    vi.stubGlobal('fetch',fetchMock);
    const checkpoint=createGroqCheckpoint(empty3D(),false),wait=vi.fn();
    const run=analyzeGroq(empty3D(),false,new AbortController().signal,()=>{},undefined,checkpoint,undefined,{minIntervalMs:0,onWait:wait});
    await vi.advanceTimersByTimeAsync(5000);await run;
    expect(fetchMock).toHaveBeenCalledTimes(3);expect(wait).toHaveBeenCalled();expect(checkpoint.completed).toBe(0);
  });
});
