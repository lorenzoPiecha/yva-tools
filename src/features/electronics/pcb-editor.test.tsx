import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blankBoard, boardFromSchematic, footprints, isBoard, makePlaced, padPosition } from './pcbModel';
import { templateSchematic } from './schematicModel';
import { PcbEditor } from './PcbEditor';
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('Editor PCB',()=>{
  it('importa redes do esquema e preserva a numeração dos pads',()=>{
    const board=boardFromSchematic(templateSchematic('divider'));
    expect(isBoard(board)).toBe(true);
    expect(board.parts.find(p=>p.id==='R1')?.nets['2']).toBeTruthy();
    expect(board.parts.find(p=>p.id==='V1')?.nets['2']).toBe('GND');
    expect(isBoard({...blankBoard(),parts:[{footprint:'inexistente'}]})).toBe(false);
  });
  it('espelha pads SMD na face inferior',()=>{
    const p=makePlaced('smd0805',10,10,'bottom',[]);
    expect(padPosition(p,footprints.smd0805!.pads[0]!).x).toBeCloseTo(10.95);
  });
  it('importa o rascunho do editor de esquemas',()=>{
    localStorage.setItem('yva-schematic-draft-v1',JSON.stringify(templateSchematic('led')));
    render(<PcbEditor/>);
    fireEvent.click(screen.getByRole('button',{name:'Importar esquema local'}));
    expect(screen.getByRole('status').textContent).toContain('redes do esquema importados');
    const board=JSON.parse(localStorage.getItem('yva-pcb-draft-v1')!);
    expect(board.parts.length).toBe(3);
  });
  it('roteia uma trilha entre pads e atribui a rede',()=>{
    vi.stubGlobal('PointerEvent',MouseEvent);
    const {container}=render(<PcbEditor/>);
    const canvas=container.querySelector('svg.pcb-canvas') as SVGSVGElement;
    vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:1080,bottom:780,width:1080,height:780,toJSON:()=>({})});
    fireEvent.click(screen.getByRole('button',{name:'Adicionar footprint'}));
    fireEvent.pointerDown(canvas,{button:0,clientX:200,clientY:200});
    fireEvent.pointerDown(canvas,{button:0,clientX:500,clientY:300});
    fireEvent.click(screen.getByRole('button',{name:'Desenhar trilha'}));
    fireEvent.pointerDown(container.querySelector('[data-part="P1"][data-pad="1"]')!,{button:0});
    fireEvent.pointerDown(container.querySelector('[data-part="P2"][data-pad="1"]')!,{button:0});
    const board=JSON.parse(localStorage.getItem('yva-pcb-draft-v1')!);
    expect(board.traces).toHaveLength(1);
    expect(board.parts[0].nets['1']).toBe('N1');
    expect(board.parts[1].nets['1']).toBe('N1');
  });
});
