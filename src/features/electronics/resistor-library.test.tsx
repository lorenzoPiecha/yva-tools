import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ElectronicsTool } from './ElectronicsTools';
import { SchematicEditor } from './SchematicEditor';
import { Pcb3DEditor } from './Pcb3DEditor';
import { empty3D, valid3D } from './pcb3dModel';
import { makeResistorSnapshot, readMyResistors, writeMyResistors } from './resistorLibrary';

const mocks=vi.hoisted(()=>({analyze:vi.fn()}));
vi.mock('./Pcb3DView',()=>({Pcb3DView:()=> <div data-testid="view-3d"/>}));
vi.mock('./pcb3dGroq',async(importOriginal)=>({...await importOriginal<typeof import('./pcb3dGroq')>(),groqStatus:async()=>({configured:true,model:'test'}),analyzeGroq:mocks.analyze}));
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});

describe('Meus resistores',()=>{
  it('salva, evita duplicatas, renomeia e exclui pela calculadora de cores',()=>{
    render(<ElectronicsTool slug="codigo-cores-resistor"/>);
    fireEvent.change(screen.getByLabelText('Nome (opcional)'),{target:{value:'4k7 · placa A'}});
    fireEvent.click(screen.getByRole('button',{name:'Salvar resistor'}));
    expect(readMyResistors()).toMatchObject([{name:'4k7 · placa A',ohms:4700,bandCount:4,colors:['Amarelo','Violeta','Vermelho','Ouro'],tolerance:5}]);
    fireEvent.click(screen.getByRole('button',{name:'Salvar resistor'}));
    expect(readMyResistors()).toHaveLength(1);
    const id=readMyResistors()[0]!.id;
    fireEvent.change(screen.getByLabelText(`Nome de ${id}`),{target:{value:'Resistor do LED'}});
    fireEvent.click(screen.getByRole('button',{name:'Renomear'}));
    expect(readMyResistors()[0]!.name).toBe('Resistor do LED');
    fireEvent.click(screen.getByRole('button',{name:'Excluir'}));
    expect(readMyResistors()).toEqual([]);
  });
  it('importa para esquemas, preserva cópia após excluir da biblioteca e recalcula ao editar',()=>{
    vi.stubGlobal('PointerEvent',MouseEvent);
    const saved=makeResistorSnapshot({name:'4k7 ±5%',ohms:4700,bandCount:4,colors:['Amarelo','Violeta','Vermelho','Ouro'],tolerance:5});writeMyResistors([saved]);
    const {container}=render(<SchematicEditor/>);
    fireEvent.change(screen.getByLabelText('Resistor salvo'),{target:{value:saved.id}});
    fireEvent.click(screen.getByRole('button',{name:'Importar salvo'}));
    const canvas=container.querySelector('svg.se-canvas') as SVGSVGElement;
    vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:960,bottom:600,width:960,height:600,toJSON:()=>({})});
    fireEvent.pointerDown(canvas,{button:0,clientX:300,clientY:200});
    expect(container.querySelector('[data-part="R1"] .se-value-text')?.textContent).toContain('4k7');
    expect(JSON.parse(localStorage.getItem('yva-schematic-draft-v1')!).parts[0].resistor.colors).toEqual(saved.colors);
    writeMyResistors([]);cleanup();render(<SchematicEditor/>);
    expect(screen.getByText('R1 · 4k7')).toBeTruthy();
    fireEvent.pointerDown(document.querySelector('[data-part="R1"] [data-edit-value]')!,{button:0});
    const input=screen.getByLabelText('Valor de R1');fireEvent.change(input,{target:{value:'6k8'}});fireEvent.keyDown(input,{key:'Enter'});
    expect(JSON.parse(localStorage.getItem('yva-schematic-draft-v1')!).parts[0].resistor.colors).toEqual(['Azul','Cinza','Vermelho','Ouro']);
  });
  it('importa para 3D e o projeto continua válido após remover o item salvo',async()=>{
    const saved=makeResistorSnapshot({name:'4k7 ±5%',ohms:4700,bandCount:4,colors:['Amarelo','Violeta','Vermelho','Ouro'],tolerance:5});writeMyResistors([saved]);
    localStorage.setItem('yva-pcb-3d-draft-v1',JSON.stringify(empty3D()));render(<Pcb3DEditor/>);
    fireEvent.change(screen.getByLabelText('Resistor salvo'),{target:{value:saved.id}});
    fireEvent.click(screen.getByRole('button',{name:'Importar salvo'}));
    await waitFor(()=>{const model=JSON.parse(localStorage.getItem('yva-pcb-3d-draft-v1')??'null');expect(model?.parts).toHaveLength(1);});
    const model=JSON.parse(localStorage.getItem('yva-pcb-3d-draft-v1')!);expect(valid3D(model)).toBe(true);expect(model.parts[0].resistor.colors).toEqual(saved.colors);
    writeMyResistors([]);cleanup();render(<Pcb3DEditor/>);
    expect((screen.getByLabelText('Identificação 1') as HTMLInputElement).value).toBe('4k7 ±5%');
    expect(screen.getByText(/Meus resistores está vazio/)).toBeTruthy();
    expect(valid3D(JSON.parse(localStorage.getItem('yva-pcb-3d-draft-v1')!))).toBe(true);
  });
});
