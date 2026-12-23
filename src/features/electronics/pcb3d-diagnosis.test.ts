import { describe, expect, it } from 'vitest';
import { heightFor, makeTypedBody } from './pcb3dComponents';
import { sampleBodyColor } from './pcb3dColor';
import { groqComponentsToBodies, intersectionOverUnion, type AnalysisReport } from './pcb3dGroq';
import { buildScene } from './pcb3dGeometry';
import { empty3D } from './pcb3dModel';

describe('Dimensões e geometria por encapsulamento',()=>{
  it('estima altura por tipo com limites independentes',()=>{
    expect(heightFor('capacitor-vertical',24,25)).toBeCloseTo(40.8);
    expect(heightFor('capacitor-vertical',100,100)).toBe(60);
    expect(heightFor('ic-sop',.5,.6)).toBe(.5);
    expect(heightFor('relay',20,25)).toBe(17);
  });
  it('usa largura e profundidade reais separadamente',()=>{
    const m={width:100,depth:96};
    const p=groqComponentsToBodies([{kind:'capacitor-vertical',x:100,y:200,w:200,h:250,confidence:.9}],m)[0]!;
    expect(p).toMatchObject({x:10,y:19.2,w:20,d:24,h:34});
  });
  it('conta duplicatas por IoU e rejeita tipos inválidos',()=>{
    const report:AnalysisReport={received:0,invalid:0,duplicates:0,retried:0,accepted:0};
    const c={kind:'relay',x:100,y:100,w:100,h:100,confidence:.9};
    const parts=groqComponentsToBodies([c,{...c,x:105},{...c,kind:'invalid'}],{width:100,depth:96},report);
    expect(parts).toHaveLength(1);expect(report).toMatchObject({received:3,invalid:1,duplicates:1,accepted:1});
    expect(intersectionOverUnion(parts[0]!,parts[0]!)).toBe(1);
  });
  it('amostra o corpo na foto e não a cor do fundo',()=>{
    const data=new Uint8ClampedArray(100*100*4);
    for(let y=0;y<100;y++)for(let x=0;x<100;x++)data.set(x>=30&&x<70&&y>=30&&y<70?[45,105,170,255]:[210,210,210,255],(y*100+x)*4);
    const p=makeTypedBody('capacitor-film',30,30,40,40);
    expect(sampleBodyColor(data,100,100,p,{width:100,depth:100})).toBe('#2d69aa');
  });
  it('gera malhas diferentes para componentes axiais, discos e conectores',()=>{
    const m=empty3D();
    m.parts=[makeTypedBody('diode',10,10,12,3),makeTypedBody('capacitor-ceramic',30,10,8,3),makeTypedBody('connector',50,10,20,5)];
    const scene=buildScene(m);expect(scene.solid.positions.length).toBeGreaterThan(1000);
    expect(scene.solid.normals.length).toBe(scene.solid.positions.length);
  });
});
