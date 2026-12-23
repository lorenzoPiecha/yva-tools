import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calculateResistor, SchematicEditor } from './SchematicEditor';
import { blankSchematic, isSchematic, makePart, pinNumber, pinPosition, removePart, templateSchematic, unconnectedPins } from './schematicModel';
import { SymbolShape } from './SchematicSymbols';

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
    expect(screen.getByRole('button',{name:'Selecionar'}).getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.se-ghost')).toBeNull();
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
  it('organiza a paleta ao lado do canvas e oferece tela cheia', () => {
    const { container } = render(<SchematicEditor/>);
    expect(container.querySelector('.se-workspace')).toBeTruthy();
    expect(container.querySelector('.se-palette-panel .se-palette')).toBeTruthy();
    expect(container.querySelector('.se-workarea .se-canvas')).toBeTruthy();
    expect(screen.getByRole('button',{name:'Abrir em tela cheia'})).toBeTruthy();
  });
  it('adiciona variantes de transistores mantendo projetos versão 1 válidos', () => {
    for (const kind of ['transistorNpn','transistorPnp','mosfetN','mosfetP','pot','relay','transformer','fuse'] as const) {
      const part = makePart(kind,10,10,[]);
      expect(isSchematic({...blankSchematic(),parts:[part]})).toBe(true);
      const { container, unmount } = render(<svg><SymbolShape kind={kind}/></svg>);
      expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
      unmount();
    }
  });
  it('agrupa componentes e filtra a paleta pela busca', () => {
    render(<SchematicEditor/>);
    expect(screen.getByRole('heading',{name:'Passivos'})).toBeTruthy();
    expect(screen.getByRole('heading',{name:'Semicondutores'})).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar componente'),{target:{value:'PNP'}});
    expect(screen.getByRole('button',{name:'BJT PNP'})).toBeTruthy();
    expect(screen.queryByRole('button',{name:'Resistor'})).toBeNull();
  });
  it('mantém os comandos de arquivo juntos numa barra horizontal', () => {
    const { container } = render(<SchematicEditor/>);
    const bar = container.querySelector('.se-project-bar');
    expect(bar).toBeTruthy();
    for (const name of ['Novo','Salvar projeto','Abrir projeto','Importar JSON','Exportar JSON','Exportar SVG']) {
      expect(Array.from(bar!.querySelectorAll('button')).some(button => button.textContent?.includes(name))).toBe(true);
    }
  });
  it('mostra uma orientação no canvas vazio e a remove ao carregar um modelo', () => {
    render(<SchematicEditor/>);
    expect(screen.getByText('Escolha um componente ou carregue um modelo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Carregar modelo'}));
    expect(screen.queryByText('Escolha um componente ou carregue um modelo')).toBeNull();
  });
  it('calcula E24, corrente real e potência comercial', () => {
    const result = calculateResistor(12,2,15);
    expect(result).toMatchObject({ok:true,commercial:680,rating:{value:.5,label:'1/2 W'}});
    if (result.ok) { expect(result.calculated).toBeCloseTo(666.7,1); expect(result.currentMa).toBeCloseTo(14.7,1); expect(result.power).toBeCloseTo(.147,3); }
    expect(calculateResistor(2,2,15)).toMatchObject({ok:false});
    expect(calculateResistor(12,2,0)).toMatchObject({ok:false});
  });
  it('permite repetir com Shift e cancelar com botão direito ou reclicar na paleta', () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    const { container } = render(<SchematicEditor/>);
    const canvas = container.querySelector('svg.se-canvas') as SVGSVGElement;
    vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:960,bottom:600,width:960,height:600,toJSON:()=>({})});
    const resistor = screen.getByRole('button',{name:'Resistor'});
    fireEvent.click(resistor); fireEvent.pointerDown(canvas,{button:0,shiftKey:true,clientX:200,clientY:180});
    expect(resistor.getAttribute('aria-pressed')).toBe('true');
    fireEvent.pointerDown(canvas,{button:0,clientX:300,clientY:200});
    expect(resistor.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(resistor); fireEvent.click(resistor);
    expect(resistor.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(resistor); fireEvent.keyDown(window,{key:'Escape'});
    expect(resistor.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(resistor); fireEvent.pointerDown(canvas,{button:2,clientX:300,clientY:200});
    expect(resistor.getAttribute('aria-pressed')).toBe('false');
  });
  it('aplica o cálculo ao resistor selecionado e desfaz sem perder o histórico', () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    const { container } = render(<SchematicEditor/>);
    const canvas = container.querySelector('svg.se-canvas') as SVGSVGElement;
    vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,right:960,bottom:600,width:960,height:600,toJSON:()=>({})});
    fireEvent.click(screen.getByRole('button',{name:'Resistor'})); fireEvent.pointerDown(canvas,{button:0,clientX:300,clientY:200});
    fireEvent.pointerDown(container.querySelector('[data-part="R1"]')!,{button:0,clientX:300,clientY:200});
    fireEvent.click(screen.getByRole('button',{name:'Calcular resistor'}));
    fireEvent.change(screen.getByLabelText('Vfonte (V)'),{target:{value:'12'}});
    fireEvent.change(screen.getByLabelText('Vled (V)'),{target:{value:'2'}});
    fireEvent.change(screen.getByLabelText('I (mA)'),{target:{value:'15'}});
    expect(container.querySelector('.se-calculator-result')?.textContent).toContain('680 Ω');
    fireEvent.click(screen.getByRole('button',{name:'Aplicar'}));
    expect(container.querySelector('[data-part="R1"] .se-value-text')?.textContent).toContain('680 Ω');
    fireEvent.click(screen.getByRole('button',{name:'Desfazer'}));
    expect(container.querySelector('[data-part="R1"] .se-value-text')?.textContent).toContain('1 kΩ');
  });
  it('aplica cálculo de LED criando resistor sem alterar os fios existentes', () => {
    vi.stubGlobal('PointerEvent', MouseEvent);
    const { container } = render(<SchematicEditor/>);
    fireEvent.change(screen.getByLabelText('Modelo inicial'),{target:{value:'led'}});
    fireEvent.click(screen.getByRole('button',{name:'Carregar modelo'}));
    fireEvent.pointerDown(container.querySelector('[data-part="LED1"]')!,{button:0,clientX:680,clientY:320});
    fireEvent.click(screen.getByRole('button',{name:'Calcular resistor'}));
    fireEvent.change(screen.getByLabelText('I (mA)'),{target:{value:'15'}});
    const wireCount = container.querySelectorAll('[data-wire]').length;
    fireEvent.click(screen.getByRole('button',{name:'Aplicar'}));
    expect(container.querySelector('[data-part="R2"] .se-value-text')?.textContent).toContain('680 Ω');
    expect(container.querySelectorAll('[data-wire]')).toHaveLength(wireCount);
  });
});
