// @vitest-environment jsdom
// O menu do botão direito lê os botões da tela (28/12/2026).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { botaoDaLinhaVizinha, opcoesDaLinha, opcoesDaPagina } from './opcoesDaTela';

const linha = (nome: string) => `<li><button title="Ver ${nome}"><b>${nome}</b></button><button aria-label="Baixar ${nome}"></button></li>`;
beforeEach(() => {
  document.body.innerHTML = `<main><button>Enviar documento</button><button disabled>Parado</button>
    <section class="card" id="dez"><button>Baixar o mês<span class="cli-baixar-n">8</span></button><ul>${linha('DAS 11/2026')}${linha('Extrato')}</ul></section>
    <section class="card" id="nov"><button>Baixar o mês</button><ul>${linha('Folha')}</ul></section></main>`;
});
const q = (s: string) => document.querySelector<HTMLElement>(s)!;

describe('as opções do botão direito', () => {
  it('as da linha, sem repetir o nome, e clicam no botão de verdade', () => {
    const r = opcoesDaLinha(q('#dez li b'))!;
    expect([r.titulo, ...r.opcoes.map(o => o.rotulo)]).toEqual(['DAS 11/2026', 'Ver', 'Baixar']);
    const clicou = vi.fn(); q('#dez li button:last-child').addEventListener('click', clicou);
    r.opcoes[1].fazer();
    expect(clicou).toHaveBeenCalledOnce();
    expect(opcoesDaLinha(q('#dez'))).toBeNull();
  });
  it('as da página: sem o parado; o repetido só no bloco clicado', () => {
    expect(opcoesDaPagina(q('main')).map(o => o.rotulo)).toEqual(['Enviar documento']);
    expect(opcoesDaPagina(q('#nov')).map(o => o.rotulo)).toEqual(['Enviar documento', 'Baixar o mês']);
  });
  it('as setas andam de linha em linha, no mesmo botão, e param nas pontas', () => {
    const baixar = [...document.querySelectorAll<HTMLElement>('li button:last-child')];
    expect(botaoDaLinhaVizinha(baixar[0], true)).toBe(baixar[1]);
    expect(botaoDaLinhaVizinha(baixar[1], true)).toBe(baixar[2]);
    expect(botaoDaLinhaVizinha(baixar[0], false)).toBeNull();
  });
});
