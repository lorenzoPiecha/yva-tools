import { describe, expect, it } from 'vitest';
import { cleanBoardPixels } from './pcb3dClean';
import { empty3D, estimatedHeight, newBody, upgrade3D, valid3D } from './pcb3dModel';
import { buildScene } from './pcb3dGeometry';

describe('Visualização limpa de PCB',()=>{
  it('atualiza projetos antigos sem alterar dimensões manuais',()=>{
    const m=empty3D();delete m.renderVersion;
    m.parts=[{...newBody('cylinder',5,5,20,20),origin:'auto',h:25},{...newBody('box',40,10,10,5),h:17}];
    const next=upgrade3D(m);expect(valid3D(next)).toBe(true);expect(next.parts[0]!.texture).toBe(false);
    expect(next.parts[0]!.h).toBe(estimatedHeight('cylinder',20,20));expect(next.parts[1]!.h).toBe(17);
    expect(upgrade3D(next)).toBe(next);
  });
  it('limpa a foto sob um componente sem alterar o restante',()=>{
    const w=100,h=100,data=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const v=Math.hypot(x-50,y-50)<12?25:210;data.set([v,v,v,255],(y*w+x)*4);
    }
    const m=empty3D();m.width=100;m.depth=100;m.parts=[{...newBody('cylinder',38,38,24,24),origin:'auto'}];
    const clean=cleanBoardPixels(data,w,h,m);expect(clean[(50*w+50)*4]).toBeGreaterThan(190);
    expect(clean[0]).toBe(210);expect(data[(50*w+50)*4]).toBe(25);
  });
  it('gera tampa metálica sem depender da textura da foto',()=>{
    const m=empty3D();m.parts=[{...newBody('cylinder',10,10,10,10),texture:false,finish:'metal-cap'}];
    const scene=buildScene(m);expect(scene.photo.positions).toHaveLength(0);expect(scene.solid.positions.length).toBeGreaterThan(100);
  });
  it('mantém sugestões fora da malha até a confirmação',()=>{
    const m=empty3D();m.parts=[{...newBody('cylinder',10,10,15,15),texture:false,review:true}];
    const empty=buildScene(m);m.parts[0]!.review=false;const confirmed=buildScene(m);
    expect(confirmed.solid.positions.length).toBeGreaterThan(empty.solid.positions.length);
    expect(confirmed.photo.positions.length).toBe(0);
  });
});
