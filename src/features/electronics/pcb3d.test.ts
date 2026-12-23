import { describe, expect, it } from 'vitest';
import { empty3D, newBody, valid3D } from './pcb3dModel';
import { buildScene, exportGlb } from './pcb3dGeometry';
describe('PCB 3D',()=>{
  it('valida dimensões e constrói volumes com textura',()=>{
    const model=empty3D(),part=newBody('cylinder',10,20,8,8);model.parts=[part];
    expect(valid3D(model)).toBe(true);
    expect(valid3D({...model,parts:[{...part,x:99}]})).toBe(false);
    const scene=buildScene(model);
    expect(scene.solid.positions.length).toBeGreaterThan(0);
    expect(scene.base.positions.length).toBe(18);
    expect(scene.photo.positions.length).toBeGreaterThan(0);
    for(const m of Object.values(scene)){expect(m.normals.length).toBe(m.positions.length);expect(m.uv.length/2).toBe(m.positions.length/3);}
  });
  it('exporta GLB 2 com texturas e medidas em metros',async()=>{
    const model=empty3D();model.parts=[newBody('box',5,5,10,5)];
    const canvas={toDataURL:()=> 'data:image/jpeg;base64,/9j/2Q=='} as unknown as HTMLCanvasElement;
    const blob=exportGlb(model,buildScene(model),canvas,canvas);
    const buffer=await new Promise<ArrayBuffer>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result as ArrayBuffer);r.onerror=reject;r.readAsArrayBuffer(blob);});
    const view=new DataView(buffer);expect(view.getUint32(0,true)).toBe(0x46546c67);expect(view.getUint32(4,true)).toBe(2);
    const len=view.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len)).trim());
    expect(json.asset.version).toBe('2.0');expect(json.images).toHaveLength(2);expect(json.meshes[0].primitives).toHaveLength(3);
    expect(json.accessors[0].max[0]).toBeCloseTo(.05);
  });
});
