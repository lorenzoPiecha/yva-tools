import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { buildScene } from './pcb3dGeometry';
import { textures3D, type Model3D } from './pcb3dModel';
import { createPcbRenderer, type Camera } from './pcb3dRenderer';

type Renderer=ReturnType<typeof createPcbRenderer>;
export function Pcb3DView({model,image,onPick}:{model:Model3D;image:HTMLImageElement|null;onPick?:(id:string)=>void}) {
  const canvas=useRef<HTMLCanvasElement>(null),renderer=useRef<Renderer|null>(null);
  const initial=()=>({theta:.55,phi:.85,distance:Math.hypot(model.width,model.depth)*1.35});
  const [camera,setCamera]=useState<Camera>(initial),cam=useRef(camera);
  const [error,setError]=useState('');
  const pointers=useRef(new Map<number,{x:number;y:number}>());
  const clickStart=useRef<{x:number;y:number}|null>(null);
  const scene=useMemo(()=>buildScene(model),[model]);
  const textures=useMemo(()=>textures3D(model,image),[model,image]);
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    try{renderer.current=createPcbRenderer(el);setError('');}catch(e){setError(e instanceof Error?e.message:'Falha no visualizador 3D.');return;}
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>renderer.current?.resize()):null;
    observer?.observe(el);const resize=()=>renderer.current?.resize();window.addEventListener('resize',resize);
    return()=>{observer?.disconnect();window.removeEventListener('resize',resize);renderer.current?.dispose();renderer.current=null;};
  },[]);
  useEffect(()=>{
    if(!renderer.current)return;
    try{renderer.current.upload(scene,textures.photo,textures.base);renderer.current.draw(cam.current);}
    catch(e){setError(e instanceof Error?e.message:'Falha ao carregar a malha 3D.');}
  },[scene,textures]);
  useEffect(()=>{cam.current=camera;renderer.current?.draw(camera);},[camera]);
  useEffect(()=>{setCamera(initial());},[model.width,model.depth]); // fit when board dimensions change
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{e.preventDefault();setCamera(c=>({...c,distance:Math.max(8,Math.min(Math.hypot(model.width,model.depth)*8,c.distance*Math.exp(e.deltaY*.001)))}));};
    el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
  },[model.width,model.depth]);
  const down=(e:ReactPointerEvent<HTMLCanvasElement>)=>{pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});clickStart.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture?.(e.pointerId);};
  const move=(e:ReactPointerEvent<HTMLCanvasElement>)=>{
    const old=pointers.current.get(e.pointerId);if(!old)return;
    const others=[...pointers.current.entries()].filter(([id])=>id!==e.pointerId);
    if(others.length){
      const other=others[0]![1],before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
      if(before>0&&after>0)setCamera(c=>({...c,distance:Math.max(8,Math.min(Math.hypot(model.width,model.depth)*8,c.distance*before/after))}));
    }else setCamera(c=>({...c,orthographic:false,theta:c.theta-(e.clientX-old.x)*.009,phi:Math.max(-1.55,Math.min(1.55,c.phi+(e.clientY-old.y)*.009))}));
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  const up=(e:ReactPointerEvent<HTMLCanvasElement>)=>{
    const start=clickStart.current;pointers.current.delete(e.pointerId);clickStart.current=null;
    if(!start||Math.hypot(e.clientX-start.x,e.clientY-start.y)>5||!onPick)return;
    const rect=e.currentTarget.getBoundingClientRect(),aspect=(rect.width||1)/(rect.height||1),theta=camera.theta,phi=camera.phi,distance=camera.distance;
    const eye:[number,number,number]=[Math.sin(theta)*Math.cos(phi)*distance,Math.sin(phi)*distance,Math.cos(theta)*Math.cos(phi)*distance];
    const norm=(v:[number,number,number])=>{const l=Math.hypot(...v)||1;return v.map(n=>n/l) as [number,number,number];},dot=(a:[number,number,number],b:[number,number,number])=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const z=norm(eye),x=norm([z[2],0,-z[0]]),y:[number,number,number]=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]],f=1/Math.tan(Math.PI/8),half=distance/f,px=e.clientX-rect.left,py=e.clientY-rect.top;
    let nearest:Model3D['parts'][number]|undefined,best=Infinity;
    for(const part of model.parts){if(part.review)continue;const point:[number,number,number]=[part.x+part.w/2-model.width/2,part.h/2,part.y+part.d/2-model.depth/2],v:[number,number,number]=[point[0]-eye[0],point[1]-eye[1],point[2]-eye[2]],vx=dot(x,v),vy=dot(y,v),vz=dot(z,v);if(vz>=0)continue;const nx=camera.orthographic?vx/(half*aspect):f*vx/(-vz)/aspect,ny=camera.orthographic?vy/half:f*vy/(-vz),sx=(nx+1)*rect.width/2,sy=(1-ny)*rect.height/2,score=Math.hypot(px-sx,py-sy);if(score<best){best=score;nearest=part;}}
    if(nearest&&best<Math.max(28,Math.min(rect.width,rect.height)*.08))onPick(nearest.id);
  };
  const flatView=(bottom:boolean)=>{
    const el=canvas.current,aspect=(el?.clientWidth||1)/(el?.clientHeight||1);
    const distance=Math.max(model.depth/2,model.width/(2*aspect))*1.15/Math.tan(Math.PI/8);
    setCamera({theta:0,phi:bottom?-Math.PI/2:Math.PI/2,distance,orthographic:true});
  };
  return <div className="pcb3d-view">
    <div className="se-tools">
      <button type="button" onClick={()=>setCamera(initial())}>Vista 3D</button>
      <button type="button" onClick={()=>flatView(false)}>Vista superior</button>
      <button type="button" onClick={()=>flatView(true)}>Vista inferior</button>
      <label>Zoom <input type="range" min="0.4" max="3" step=".05" value={Math.hypot(model.width,model.depth)*1.35/camera.distance}
        onChange={e=>setCamera(c=>({...c,distance:Math.hypot(model.width,model.depth)*1.35/Number(e.target.value)}))}/></label>
    </div>
    <canvas ref={canvas} className="pcb3d-canvas" tabIndex={0} aria-label="Modelo 3D da placa. Arraste para girar e use a roda para aproximar."
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();setCamera(c=>({...c,orthographic:false,theta:c.theta+(e.key==='ArrowLeft'?-.15:e.key==='ArrowRight'?.15:0),phi:Math.max(-1.55,Math.min(1.55,c.phi+(e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0)))}));}}}/>
    {error&&<p role="alert">{error} A edição em 2D e a exportação continuam disponíveis.</p>}
    <p className="se-hint">Arraste para girar. Use a roda ou o controle de zoom para aproximar.</p>
  </div>;
}
