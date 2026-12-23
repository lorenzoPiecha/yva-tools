import { describe, expect, it } from 'vitest';
import { groqComponentsToBodies } from './pcb3dGroq';
import { generateTypedParts, shapeForKind } from './pcb3dComponents';
import { empty3D, valid3D } from './pcb3dModel';
import { buildScene } from './pcb3dGeometry';

const cap={kind:'capacitor-vertical',label:'C1',x:100,y:200,w:80,h:80,color:'#303b49',metalCap:true,confidence:.9};
describe('Componentes identificados pela Groq',()=>{
  it('converte coordenadas e gera modelos editáveis',()=>{
    const m=empty3D(),parts=groqComponentsToBodies([cap,{...cap,kind:'diode',label:'D1',x:500,w:100,h:25,metalCap:false}],m);
    expect(parts).toHaveLength(2);expect(parts[0]).toMatchObject({x:10,y:28,w:8,d:11.2,shape:'cylinder',finish:'metal-cap',texture:false});
    expect(parts[1]!.shape).toBe('box');expect(valid3D({...m,parts})).toBe(true);
    expect(parts.every(p=>p.review)).toBe(true);
    const generated=generateTypedParts(parts);
    expect(generated.every(p=>p.review===false)).toBe(true);
    expect(buildScene({...m,parts:generated}).solid.positions.length).toBeGreaterThan(100);
  });
  it('descarta dados inválidos e duplicatas e marca incertezas',()=>{
    const parts=groqComponentsToBodies([null,{...cap,x:-1},{...cap,kind:'unknown'},cap,{...cap,confidence:.7},{...cap,x:700,confidence:.5}],empty3D());
    expect(parts).toHaveLength(1);expect(parts[0]!.review).toBe(true);
    expect(shapeForKind('inductor-ring')).toBe('toroid');
  });
  it('renders exactly the confirmed components and omits unconfirmed detections',()=>{
    const m=empty3D(),confirmed={...groqComponentsToBodies([cap],m)[0]!,review:false},pending={...groqComponentsToBodies([{...cap,x:500}],m)[0]!,review:true};
    const base=buildScene(m).solid.positions.length;
    expect(buildScene({...m,parts:[pending]}).solid.positions.length).toBe(base);
    expect(buildScene({...m,parts:[confirmed]}).solid.positions.length).toBeGreaterThan(base);
    expect(buildScene({...m,parts:[confirmed,pending]}).solid.positions.length).toBe(buildScene({...m,parts:[confirmed]}).solid.positions.length);
  });
});
