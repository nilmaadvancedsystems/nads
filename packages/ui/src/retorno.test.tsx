// @vitest-environment jsdom
// Toda pergunta termina: uma janela que chega com outra na tela não deixa a primeira sem resposta (22/12/2026).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RetornoProvider, saidaDaJanela, useRetorno, type OpcoesModal, type Retorno } from './retorno';

// a saída da janela fica parada até o teste soltar (é nela que o clique já dado tem de valer)
const saidas = vi.hoisted(() => ({ soltar: [] as (() => void)[] }));
vi.mock('./animacao', async original => ({
  ...await original<typeof import('./animacao')>(),
  apagarFundo: () => Promise.resolve(),
  voltarParaOrigem: () => null,
  sairComo: () => new Promise<void>(r => { saidas.soltar.push(r); }),
}));

let retorno: Retorno;
function Pegar() { const r = useRetorno(); return <button type="button" ref={() => { retorno = r; }}>tela</button>; }

const pergunta = (titulo: string, mais: Partial<OpcoesModal<string>> = {}): OpcoesModal<string> => ({
  titulo, botoes: [{ rotulo: 'Sim', valor: titulo + ':sim', variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: titulo + ':não', variante: 'btn-outline' }], ...mais,
});
const abrir = (o: OpcoesModal<string>) => {
  const resposta = vi.fn();
  act(() => { void retorno.modal(o).then(resposta); });
  return resposta;
};
const clicar = (rotulo: string) => fireEvent.click(screen.getByRole('button', { name: rotulo }));
const terminarSaidas = () => act(async () => { saidas.soltar.splice(0).forEach(f => f()); await new Promise(r => setTimeout(r, 0)); });
const naTela = () => screen.queryAllByRole('heading').map(h => h.textContent);

afterEach(() => { cleanup(); saidas.soltar.length = 0; });

describe('uma janela que chega com outra na tela', () => {
  it('a primeira responde como desistiu e a nova aparece', async () => {
    render(<RetornoProvider><Pegar /></RetornoProvider>);
    const a = abrir(pergunta('A'));
    const b = abrir(pergunta('B'));
    await terminarSaidas();
    expect(a.mock.calls).toEqual([['A:não']]);
    expect(naTela()).toEqual(['B']);
    clicar('Sim');
    await terminarSaidas();
    expect(b.mock.calls).toEqual([['B:sim']]);
    expect(naTela()).toEqual([]);
  });

  it('a obrigatória fica e as outras esperam a vez', async () => {
    render(<RetornoProvider><Pegar /></RetornoProvider>);
    const a = abrir(pergunta('A', { obrigatoria: true }));
    const b = abrir(pergunta('B', { obrigatoria: true }));
    const c = abrir(pergunta('C'));
    expect(naTela()).toEqual(['A']);
    clicar('Sim');
    await terminarSaidas();
    expect(a.mock.calls).toEqual([['A:sim']]);
    expect(b).not.toHaveBeenCalled();
    expect(naTela()).toEqual(['B']);
    clicar('Sim');
    await terminarSaidas();
    expect(b.mock.calls).toEqual([['B:sim']]);
    expect(naTela()).toEqual(['C']);
    clicar('Fechar');
    await terminarSaidas();
    expect(c.mock.calls).toEqual([['C:não']]);
  });

  it('o clique dado antes vale, mesmo com a janela ainda saindo, e a saída dela não fecha a nova', async () => {
    render(<RetornoProvider><Pegar /></RetornoProvider>);
    const a = abrir(pergunta('A', { obrigatoria: true }));
    clicar('Sim');
    const b = abrir(pergunta('B'));
    await terminarSaidas();
    expect(a.mock.calls).toEqual([['A:sim']]);
    expect(naTela()).toEqual(['B']);
    expect(b).not.toHaveBeenCalled();
  });

  it('a janela aberta no aoClicar do botão não troca a resposta clicada', async () => {
    render(<RetornoProvider><Pegar /></RetornoProvider>);
    const a = abrir(pergunta('A', { botoes: [{ rotulo: 'Sim', valor: 'A:sim', variante: 'btn-primary', aoClicar: () => { void retorno.modal(pergunta('B')); } }, { rotulo: 'Cancelar', valor: 'A:não' }] }));
    clicar('Sim');
    await terminarSaidas();
    expect(a.mock.calls).toEqual([['A:sim']]);
    expect(naTela()).toEqual(['B']);
  });
});

describe('clicar fora da janela', () => {
  const fundo = () => screen.getByRole('dialog').parentElement!;

  it('responde o Voltar, como o ×, e não o primeiro contornado', async () => {
    render(<RetornoProvider><Pegar /></RetornoProvider>);
    const a = abrir(pergunta('A', { botoes: [{ rotulo: 'Não tive movimento', valor: 'sem', variante: 'btn-outline' }, { rotulo: 'Voltar', valor: 'voltar', variante: 'btn-outline' }] }));
    fireEvent.mouseDown(screen.getByRole('dialog'));   // dentro da janela não fecha
    expect(saidas.soltar).toHaveLength(0);
    fireEvent.mouseDown(fundo());
    await terminarSaidas();
    expect(a.mock.calls).toEqual([['voltar']]);
    expect(naTela()).toEqual([]);
  });

  it('a obrigatória não fecha', async () => {
    render(<RetornoProvider><Pegar /></RetornoProvider>);
    const a = abrir(pergunta('A', { obrigatoria: true }));
    fireEvent.mouseDown(fundo());
    await terminarSaidas();
    expect(a).not.toHaveBeenCalled();
    expect(naTela()).toEqual(['A']);
  });
});

describe('saidaDaJanela', () => {
  it('Cancelar ou Voltar primeiro; senão o contornado; a obrigatória e a sem contornado não têm saída', () => {
    expect(saidaDaJanela({ botoes: [{ rotulo: 'Sem movimento', valor: 1, variante: 'btn-outline' }, { rotulo: 'Voltar', valor: 2, variante: 'btn-outline' }] })?.valor).toBe(2);
    expect(saidaDaJanela({ botoes: [{ rotulo: 'Sim', valor: 1, variante: 'btn-primary' }, { rotulo: 'Agora não', valor: 2 }] })?.valor).toBe(2);
    expect(saidaDaJanela({ botoes: [{ rotulo: 'Entendi', valor: 1, variante: 'btn-primary' }] })?.valor).toBe(1);
    expect(saidaDaJanela({ obrigatoria: true, botoes: [{ rotulo: 'Cancelar', valor: 1 }] })).toBeUndefined();
    expect(saidaDaJanela({ botoes: [] })).toBeUndefined();
  });
});
