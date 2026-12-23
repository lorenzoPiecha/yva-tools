import { describe, expect, it } from 'vitest';
import { detectPixels3D } from './pcb3dDetect';
import { empty3D, newBody, valid3D } from './pcb3dModel';
import { buildScene } from './pcb3dGeometry';

function image(w:number,h:number) {
  const data=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<w*h;i++)data.set([220,220,210,255],i*4);
  return data;
}
function paint(data:Uint8ClampedArray,w:number,x:number,y:number,r:number,g:number,b:number){data.set([r,g,b,255],(y*w+x)*4);}
describe('Detecção de PCB por foto',()=>{
  it('não cria componentes em uma placa uniforme',()=>{
    expect(detectPixels3D(image(160,120),160,120,80,60)).toHaveLength(0);
  });
  it('propõe corpos separados em uma foto com componentes distintos',()=>{
    const w=200,h=160,data=image(w,h);
    for(let y=20;y<60;y++)for(let x=20;x<60;x++){
      const d=Math.hypot(x-40,y-40);if(d<19)paint(data,w,x,y,...(d>15?[30,35,38]:[155,163,165]) as [number,number,number]);
    }
    for(let y=85;y<96;y++)for(let x=90;x<132;x++)paint(data,w,x,y,35,40,45);
    const parts=detectPixels3D(data,w,h,100,80);
    expect(parts.some(p=>p.x<30&&p.y<30&&p.shape==='cylinder')).toBe(true);
    expect(parts.some(p=>p.x>40&&p.y>35&&p.shape==='box')).toBe(true);
  });
  it('valida e gera malhas para caixas e toros',()=>{
    const m=empty3D();m.parts=[newBody('box',5,5,15,4),newBody('toroid',30,20,12,12)];
    expect(valid3D(m)).toBe(true);const scene=buildScene(m);
    for(const mesh of Object.values(scene)){expect(mesh.positions.length).toBe(mesh.normals.length);expect(mesh.uv.length/2).toBe(mesh.positions.length/3);}
    expect(scene.photo.positions.length).toBeGreaterThan(100);
  });
});
