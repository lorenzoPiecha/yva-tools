import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Pcb3DEditor } from './Pcb3DEditor';
import { empty3D, newBody, upgrade3D, valid3D } from './pcb3dModel';
import { generateTypedParts, makeTypedBody } from './pcb3dComponents';

const mocks=vi.hoisted(()=>({analyze:vi.fn()}));
vi.mock('./Pcb3DView',()=>({Pcb3DView:()=> <div data-testid="view-3d"/>}));
vi.mock('./pcb3dGroq',async(importOriginal)=>({...await importOriginal<typeof import('./pcb3dGroq')>(),
  groqStatus:async()=>({configured:true,model:'test'}),analyzeGroq:mocks.analyze}));
afterEach(()=>{cleanup();localStorage.clear();});
describe('Identificação antes da geração',()=>{
  it('converte projetos antigos e mantém peças sem tipo fora do 3D',()=>{
    const m=empty3D();delete m.renderVersion;
    const old={...newBody('box',10,10,12,4),shape:'axial'};
    const legacy={...m,parts:[old]};if(!valid3D(legacy))throw new Error('Projeto legado inválido.');
    const migrated=upgrade3D(legacy);expect(migrated.parts[0]).toMatchObject({shape:'box',review:true});
    expect(generateTypedParts(migrated.parts)[0]!.review).toBe(true);
  });
  it('mostra o tipo e gera somente após a ação do usuário',()=>{
    const m=empty3D();m.parts=[{...makeTypedBody('diode',10,10,12,4),review:true}];
    localStorage.setItem('yva-pcb-3d-draft-v1',JSON.stringify(m));render(<Pcb3DEditor/>);
    expect((screen.getByLabelText('Tipo da peça 1') as HTMLSelectElement).value).toBe('diode');
    expect(screen.getByText('A revisar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'2. Gerar 3D dos identificados'}));
    expect(screen.getByText('No 3D')).toBeTruthy();
  });
  it('recebe a identificação da IA antes de gerar a malha',async()=>{
    const m=empty3D();m.photo='data:image/jpeg;base64,YWJj';
    localStorage.setItem('yva-pcb-3d-draft-v1',JSON.stringify(m));
    mocks.analyze.mockResolvedValue([{...makeTypedBody('resistor',10,10,8,3),origin:'auto',review:true}]);
    render(<Pcb3DEditor/>);
    const button=screen.getByRole('button',{name:'Analisar com Groq'}) as HTMLButtonElement;
    await waitFor(()=>expect(button.disabled).toBe(false));fireEvent.click(button);
    await screen.findByText('A revisar');
    expect((screen.getByLabelText('Tipo da peça 1') as HTMLSelectElement).value).toBe('resistor');
    fireEvent.click(screen.getByRole('button',{name:'2. Gerar 3D dos identificados'}));
    expect(screen.getByText('No 3D')).toBeTruthy();
  });
});
