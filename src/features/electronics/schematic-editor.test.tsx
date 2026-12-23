import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SchematicEditor } from './SchematicEditor';
import { blankSchematic, isSchematic, makePart, pinNumber, pinPosition, removePart, templateSchematic, unconnectedPins } from './schematicModel';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
describe('Editor de esquemas', () => {
  it('valida modelos e mantém ligações nos pinos ao girar', () => {
    const doc = templateSchematic('rc');
    expect(isSchematic(doc)).toBe(true);
    expect(unconnectedPins(doc)).toEqual([]);
    const resistor = makePart('resistor', 10, 10, []);
    expect(pinPosition({...resistor, rotation:1}, 0)).toEqual({x:10,y:8});
    expect(removePart(doc,'R1').wires.length).toBe(2);
    expect(pinNumber('ic8',4)).toBe(8);
    expect(isSchematic({...blankSchematic(), wires:[{id:'w',from:42,to:{x:1,y:1}}]})).toBe(false);
  });
  it('coloca componentes, desfaz e refaz', () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    const { container } = render(<SchematicEditor/>);
    const canvas = container.querySelector('svg.se-canvas') as SVGSVGElement;
    vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:960,bottom:600,width:960,height:600,toJSON:()=>({})});
    fireEvent.click(screen.getByRole('button',{name:'Resistor'}));
    fireEvent.pointerDown(canvas,{button:0,clientX:300,clientY:200});
    expect(container.querySelector('[data-part="R1"]')).toBeTruthy();
    fireEvent.pointerDown(container.querySelector('[data-part="R1"] [data-edit-value]')!,{button:0});
    const input=screen.getByLabelText('Valor de R1');
    fireEvent.change(input,{target:{value:'4,7 kΩ'}});
    fireEvent.keyDown(input,{key:'Enter'});
    expect(screen.getByText('R1 · 4,7 kΩ')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Desfazer'}));
    fireEvent.click(screen.getByRole('button',{name:'Desfazer'}));
    expect(container.querySelector('[data-part="R1"]')).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Refazer'}));
    expect(container.querySelector('[data-part="R1"]')).toBeTruthy();
  });
  it('carrega modelos e salva projetos locais', () => {
    render(<SchematicEditor/>);
    fireEvent.change(screen.getByLabelText('Modelo inicial'),{target:{value:'led'}});
    fireEvent.click(screen.getByRole('button',{name:'Carregar modelo'}));
    fireEvent.click(screen.getByRole('button',{name:'Salvar projeto'}));
    expect(screen.getByRole('status').textContent).toContain('salvo');
    expect(JSON.parse(localStorage.getItem('yva-schematic-library-v1')!)[0].name).toBe('LED com resistor');
  });
});
