// @vitest-environment jsdom
// As estantes desenhadas: a sala no computador e no celular, a busca acesa e a estante ao lado da fileira aberta. Sem
// ResizeObserver no jsdom, cabem 10 caixas em cada tábua.
import fs from 'node:fs';
import path from 'node:path';
import { arquivoFisico as af } from '@nads/core';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AGORA_DE_TESTE } from '../../../../dados/arquivoFisicoDeTeste';
import { agir, clicar, montarPagina, montarPeca, prepararTeste } from '../testes/ajuda';
import { Estantes } from './Estantes';
import { Sala } from './Prateleiras';

vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));

const CAIXAS = '/tarefas/arquivo-fisico/caixas';
const HOJE = AGORA_DE_TESTE.toISOString();
const caixa = (codigo: number, ano = 2024, local = 'Prateleira 1 · Fileira 1') => af.montarCaixa({
  codigo, nome: 'EMPRESA INVENTADA ' + codigo, tipo: 'PJ-F', departamento: 'Fiscal', ano, numero: 1, arquivadaEm: ano + '-12-20', local, observacoes: '',
}, 'Ana (teste)', HOJE);
const levada = (c: af.Caixa, quem: string) => af.retirar(c, { envelope: null }, quem, '', HOJE, 'Ana (teste)').caixa;

const sala = (endereco = '') => montarPeca(vm => <Sala vm={vm} />, { endereco });
const tabua = (prateleira: number, fileira: number) => screen.getByRole('button', { name: new RegExp('^Prateleira ' + prateleira + ', Fileira ' + fileira + ':') });
const desenhada = (el: HTMLElement, codigo: number | string) => within(el).getByText(String(codigo), { selector: '.afn-caixa' });
/** cada item é uma linha de caixas da tábua: tem de haver uma só */
const linhas = (el: HTMLElement) => [...el.querySelectorAll('.afn-caixas')].map(l => [...l.children].map(x => x.textContent).join(' '));
const muitas = (quantas: number) => Array.from({ length: quantas }, (_, i) => caixa(101 + i));
/** as prateleiras de cada tabela, na ordem */
const tabelas = () => screen.getAllByRole('table').map(t => within(t).getAllByRole('columnheader').slice(1).map(x => Number(/Prateleira (\d+)/.exec(x.textContent || '')?.[1])));
const excecao = (el: HTMLElement) => [...el.querySelectorAll('.afn-excecao > span')].map(x => x.textContent?.replace(/\u00a0/g, ' '));
/** o jsdom não desenha: o que é só do CSS se confere no texto dele */
const css = fs.readFileSync(path.join(import.meta.dirname, '../estantes.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const regra = (seletor: string, texto = css) => texto.split('\n').find(l => l.trim().startsWith(seletor + '{')) ?? '';
/** as tábuas com uma largura, em px; as folhas de estilo não chegam ao jsdom, e o respiro delas vai à mão */
function comLargura(px: number) {
  const observadores = new Set<() => void>();
  vi.stubGlobal('ResizeObserver', class {
    private medir: () => void;
    constructor(medir: () => void) { this.medir = medir; }
    observe() { observadores.add(this.medir); }
    disconnect() { observadores.delete(this.medir); }
  });
  const largura = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(px);
  return { observadores, mudar: (n: number) => agir(() => { largura.mockReturnValue(n); observadores.forEach(medir => medir()); }) };
}
const aoLado = () => montarPeca(x => (x.lugar ? <Estantes vm={x} quais={[x.lugar.prateleira]} /> : <Sala vm={x} />));
const salaMedida = () => montarPeca(vm => <><style>{'.afn-tabua{padding:3px 6px 0}'}</style><Sala vm={vm} /></>);

beforeEach(() => { prepararTeste(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('a fileira vazia não tem texto, só o nome para o leitor de tela', () => {
  sala();
  expect(screen.getByRole('button', { name: 'Prateleira 4, Fileira 1: vazia' }).textContent).toBe('');
});

it('a placa: com o ano de mais da metade das caixas, ou sem ano', () => {
  sala();
  expect(screen.getAllByRole('columnheader').map(x => x.textContent)).toEqual([
    'Fileira', 'Prateleira 1 2026', 'Prateleira 2 2026', 'Prateleira 3', 'Fileira', 'Prateleira 4 2025', 'Prateleira 5', 'Prateleira 6 2022',
  ]);
  for (const t of screen.getAllByRole('table')) expect(within(t).getAllByRole('rowheader').map(x => x.textContent)).toEqual(['1', '2', '3', '4', '5', '6']);
});

it('o que foge do normal: o outro ano e quem levou', () => {
  prepararTeste({ caixas: [caixa(14), caixa(27), caixa(33, 2022), levada(caixa(565), 'Clara (teste)'), caixa(41, 2024, 'Prateleira 1 · Fileira 2')] });
  sala();
  expect(excecao(tabua(1, 1))).toEqual(['também de 2022', '565 com Clara']);
  expect(within(tabua(1, 1)).getByText('565 com Clara').className).toBe('afn-retirado');
  expect(excecao(tabua(1, 2))).toEqual([]);
});

it('as três formas da caixa, o código comprido e o nome na dica', () => {
  sala();
  expect(desenhada(tabua(1, 1), 27).className).toBe('afn-caixa');
  expect(desenhada(tabua(1, 1), 14).className).toBe('afn-caixa falta-envelope');
  expect(desenhada(tabua(3, 2), 902).className).toBe('afn-caixa retirada');
  expect(desenhada(tabua(1, 1), 9101).className).toBe('afn-caixa comprido');
  expect(desenhada(tabua(1, 1), 14).title).toMatch(/^14 ALFA COMERCIO LTDA · Caixa 001 · 2026 · PJ-F, envelope 03\/2026 com Clara/);
  expect(tabua(1, 1).title).toMatch(/^8 caixas de 2026\nRetirado: /);
  expect(tabua(1, 1).querySelector('button')).toBeNull();
});

it('uma linha de caixas por fileira, na ordem em que estão; nenhuma em cima da outra', () => {
  sala();
  expect(linhas(tabua(1, 1))).toEqual(['14 27 33 41 901 902 903 9101']);
  expect(linhas(tabua(2, 1))).toEqual(['33']);
  // direto na linha, sem nível no meio; e a linha não quebra
  for (const el of document.querySelectorAll('.afn-caixas > *')) expect(el.matches('.afn-caixa,.afn-e-mais')).toBe(true);
  expect(document.querySelectorAll('.afn-tabua .afn-caixa')).toHaveLength(document.querySelectorAll('.afn-caixas > .afn-caixa').length);
  expect(regra('.afn-caixas')).toContain('display:flex');
  expect(regra('.afn-caixas')).not.toContain('wrap');
});

it('quantas cabem vem da largura da tábua, e muda com ela; nunca uma segunda linha', async () => {
  // seis caixas de 26 com 2 entre elas dão 166; mais os 6 de respiro de cada lado
  const { observadores, mudar } = comLargura(178);
  prepararTeste({ caixas: [14, 27, 33, 339, 565, 577].map(c => caixa(c)) });
  const { unmount } = salaMedida();
  expect(linhas(tabua(1, 1))).toEqual(['14 27 33 339 565 577']);
  // faltam 2 px: elas encolhem
  await mudar(176);
  expect(linhas(tabua(1, 1))).toEqual(['14 27 33 339 565 577']);
  await mudar(175);
  expect(linhas(tabua(1, 1))).toEqual(['14 27 33 339 +2']);
  await mudar(100);
  expect(linhas(tabua(1, 1))).toEqual(['14 27 +4']);
  // um por tabela, e soltos com a tela
  expect(observadores.size).toBe(2);
  unmount();
  expect(observadores.size).toBe(0);
});

it('no celular e na janela grande a caixa é maior, e cabem menos', () => {
  // 285 px para as caixas: 9 lugares de 30
  comLargura(297);
  prepararTeste({ caixas: muitas(19), largura: 375 });
  const { unmount } = salaMedida();
  expect(linhas(tabua(1, 1))).toEqual(['101 102 103 104 105 106 107 108 +11']);
  unmount();
  prepararTeste({ caixas: muitas(19), largura: 1920 });
  const media = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation(q => (q === '(min-width: 1600px) and (min-height: 1000px)' ? { ...media(q), matches: true } : media(q)));
  salaMedida();
  expect(linhas(tabua(1, 1))).toEqual(['101 102 103 104 105 106 107 108 +11']);
});

it('os números da conta são os do CSS', () => {
  const [normal, maior] = css.split(/@media \(max-width:640px\),\(min-width:1600px\) and \(min-height:1000px\)/);
  expect(regra('.afn-caixas > *', normal)).toContain(';width:26px;');
  expect(regra('.afn-caixas', normal)).toContain('gap:2px;');
  expect(regra('.afn-tabua', normal)).toContain('padding:3px 6px 0;');
  expect(regra('.afn-caixas > *', maior)).toContain('{width:30px;');
});

it('a fileira que enche a tábua não tem "+N"; a de 19 tem, no último lugar, e a retirada continua à vista', () => {
  prepararTeste({ caixas: muitas(10) });
  const { unmount } = sala();
  expect(linhas(tabua(1, 1))).toEqual(['101 102 103 104 105 106 107 108 109 110']);
  unmount();
  prepararTeste({ caixas: [...muitas(18), levada(caixa(119), 'Clara (teste)')] });
  sala();
  expect(linhas(tabua(1, 1))).toEqual(['101 102 103 104 105 106 107 108 119 +10']);
  expect(desenhada(tabua(1, 1), 119).className).toContain('retirada');
  expect(within(tabua(1, 1)).getByText('+10').className).toBe('afn-e-mais');
  expect(within(tabua(1, 1)).getByText('+10').title).toBe('109, 110, 111, 112, 113, 114, 115, 116, 117, 118');
});

it('o clique na tábua abre a fileira; na caixa, abre com ela apontada', async () => {
  const { vm, endereco } = sala();
  await clicar(tabua(1, 1));
  expect([endereco(), vm().caixaApontada]).toEqual([CAIXAS + '?local=Prateleira 1 · Fileira 1', null]);
  await agir(() => vm().verPrateleiras());
  await clicar(desenhada(tabua(3, 2), 27));
  expect([endereco(), vm().caixaApontada]).toEqual([CAIXAS + '?local=Prateleira 3 · Fileira 2', '27-2025-C-001']);
});

it('as setas andam nas tábuas, e com Alt ficam para o navegador; ao voltar da fileira, o foco cai nela', async () => {
  const { voltar } = montarPagina();
  apertar(tabua(1, 1), { key: 'ArrowRight' });
  expect(document.activeElement).toBe(tabua(2, 1));
  apertar(tabua(2, 1), { key: 'ArrowDown' });
  expect(document.activeElement).toBe(tabua(2, 2));
  expect(fireEvent.keyDown(tabua(2, 2), { key: 'ArrowLeft', altKey: true })).toBe(true);
  expect(document.activeElement).toBe(tabua(2, 2));
  await clicar(tabua(2, 2));
  await voltar();
  expect(document.activeElement).toBe(tabua(2, 2));
});
function apertar(el: HTMLElement, tecla: { key: string }) { el.focus(); fireEvent.keyDown(el, tecla); }

it('a busca acende a fileira e a caixa; as outras recuam', () => {
  sala('?q=14');
  // a 14 está na Prateleira 1 e na 4
  expect(document.querySelectorAll('.afn-estantes.buscando')).toHaveLength(2);
  const acesa = tabua(1, 1);
  expect(acesa.className).toBe('afn-tabua achada');
  expect(acesa.getAttribute('aria-label')).toMatch(/1 retirado, está aqui$/);
  expect(desenhada(acesa, 14).className).toBe('afn-caixa falta-envelope achada');
  expect(desenhada(acesa, 27).className).toBe('afn-caixa');
  expect(tabua(3, 2).className).toBe('afn-tabua');
  expect(tabua(3, 2).getAttribute('aria-label')).not.toContain('está aqui');
});

it('a caixa achada que estaria no "+N" aparece', () => {
  prepararTeste({ caixas: muitas(19) });
  sala('?q=118');
  expect(linhas(tabua(1, 1))).toEqual(['101 102 103 104 105 106 107 108 118 +10']);
  expect(desenhada(tabua(1, 1), 118).className).toContain('achada');
});

it('três estantes por linha; as setas passam de uma tabela para a outra', () => {
  sala();
  expect(tabelas()).toEqual([[1, 2, 3], [4, 5, 6]]);
  apertar(tabua(3, 2), { key: 'ArrowRight' });
  expect(document.activeElement).toBe(tabua(4, 2));
  apertar(tabua(4, 2), { key: 'ArrowLeft' });
  expect(document.activeElement).toBe(tabua(3, 2));
});

it('a busca só desenha as linhas de estantes que têm caixa acesa', () => {
  prepararTeste({ caixas: [caixa(565), caixa(14, 2024, 'Prateleira 5 · Fileira 2'), caixa(27), caixa(27, 2023, 'Prateleira 6 · Fileira 1')] });
  const { unmount } = sala('?q=565');
  expect(tabelas()).toEqual([[1, 2, 3]]);
  unmount();
  const outra = sala('?q=14');
  expect(tabelas()).toEqual([[4, 5, 6]]);
  outra.unmount();
  sala('?q=27');
  expect(tabelas()).toEqual([[1, 2, 3], [4, 5, 6]]);
});

it.each([[1280, 4], [1279, 3]])('em %i px, da última fileira a seta para baixo passa para a Prateleira %i, e a para cima volta', (largura, embaixo) => {
  prepararTeste({ largura });
  sala();
  apertar(tabua(1, 6), { key: 'ArrowDown' });
  expect(document.activeElement).toBe(tabua(embaixo, 1));
  apertar(tabua(embaixo, 1), { key: 'ArrowUp' });
  expect(document.activeElement).toBe(tabua(1, 6));
  // nas pontas da sala, fica onde está
  apertar(tabua(1, 1), { key: 'ArrowUp' });
  expect(document.activeElement).toBe(tabua(1, 1));
  apertar(tabua(6, 6), { key: 'ArrowDown' });
  expect(document.activeElement).toBe(tabua(6, 6));
});

it.each([1279, 768])('em %i px, duas por linha', largura => {
  prepararTeste({ largura });
  sala();
  expect(tabelas()).toEqual([[1, 2], [3, 4], [5, 6]]);
});

it('no celular, os seis botões e uma estante só; a última prateleira continua escolhida ao voltar', async () => {
  prepararTeste({ largura: 375 });
  const { vm } = sala();
  const quais = within(screen.getByRole('group', { name: 'Prateleira' }));
  expect(quais.getAllByRole('button').map(b => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
    ['12026', 'true'], ['22026', 'false'], ['3', 'false'], ['42025', 'false'], ['5', 'false'], ['62022', 'false'],
  ]);
  expect(tabelas()).toEqual([[1]]);
  await clicar(quais.getByRole('button', { name: 'Prateleira 3' }));
  expect(tabelas()).toEqual([[3]]);
  await clicar(tabua(3, 2));
  await agir(() => vm().verPrateleiras());
  expect(screen.getByRole('button', { name: 'Prateleira 3' }).getAttribute('aria-pressed')).toBe('true');
  expect(tabua(3, 2)).toBeTruthy();
});

it('embaixo: primeiro as sem prateleira, depois todas, sem o filtro que estava na lista', async () => {
  const { vm, endereco } = sala();
  const [soltas, todas] = [...document.querySelectorAll('.afn-embaixo button')];
  expect([soltas.textContent, todas.textContent]).toEqual(['2 caixas sem prateleira', 'Ver todas as 17 caixas']);
  await clicar(soltas);
  expect(endereco()).toBe(CAIXAS + '?ver=soltas');
  await agir(() => vm().mudarFiltro({ texto: 'alfa' }));
  await agir(() => vm().verPrateleiras());
  await clicar(screen.getByRole('button', { name: 'Ver todas as 17 caixas' }));
  expect([endereco(), vm().filtrando, vm().linhas.length >= 17]).toEqual([CAIXAS + '?ver=lista', false, true]);
});

it('sem caixa nenhuma: a frase, e nenhum link', () => {
  prepararTeste({ caixas: [], impressos: [] });
  sala();
  expect(screen.getByText('Nenhuma caixa ainda. Escolha uma fileira para cadastrar a primeira.')).toBeTruthy();
  expect(document.querySelector('.afn-embaixo')).toBeNull();
  expect(tabua(1, 1).textContent).toBe('');
});

it('ao lado da fileira aberta: a tábua dela marcada, e a outra troca sem empilhar no histórico', async () => {
  const { vm, endereco, voltar } = aoLado();
  await clicar(tabua(1, 1));
  expect(screen.getAllByRole('columnheader').map(x => x.textContent)).toEqual(['Fileira', 'Prateleira 1 2026']);
  expect(tabua(1, 1).getAttribute('aria-current')).toBe('true');
  expect(screen.getByRole('rowheader', { name: '1' }).className).toContain('aberta');
  apertar(tabua(1, 1), { key: 'ArrowDown' });
  expect(document.activeElement).toBe(tabua(1, 2));
  apertar(tabua(1, 2), { key: 'ArrowUp' });
  expect(document.activeElement).toBe(tabua(1, 1));
  await clicar(desenhada(tabua(1, 1), 33));
  expect(vm().caixaApontada).toBe('33-2026-F-001');
  expect(document.querySelectorAll('.afn-caixa.apontada')).toHaveLength(1);
  expect(desenhada(tabua(1, 1), 33).className).toContain('apontada');
  await clicar(tabua(1, 2));
  expect([endereco(), vm().caixaApontada]).toEqual([CAIXAS + '?local=Prateleira 1 · Fileira 2', null]);
  expect([tabua(1, 1).getAttribute('aria-current'), tabua(1, 2).getAttribute('aria-current')]).toEqual([null, 'true']);
  await voltar();
  expect(endereco()).toBe(CAIXAS);
});

it('a caixa apontada que estaria no "+N" aparece marcada na estante ao lado', async () => {
  prepararTeste({ caixas: muitas(19) });
  const { vm } = aoLado();
  await agir(() => vm().verFileira({ prateleira: 1, fileira: 1 }, false, caixa(118).id));
  expect(linhas(tabua(1, 1))).toEqual(['101 102 103 104 105 106 107 108 118 +10']);
  expect(desenhada(tabua(1, 1), 118).className).toBe('afn-caixa apontada');
});

it('ao abrir a fileira pela sala, o foco segue na tábua dela, e as setas continuam; pelo endereço, não', async () => {
  const { unmount } = montarPagina();
  tabua(1, 1).focus();
  await clicar(tabua(1, 1));
  expect(tabua(1, 1).getAttribute('aria-current')).toBe('true');
  expect(document.activeElement).toBe(tabua(1, 1));
  fireEvent.keyDown(tabua(1, 1), { key: 'ArrowDown' });
  expect(document.activeElement).toBe(tabua(1, 2));
  unmount();
  const pelaBarra = montarPagina('?local=Prateleira 1 · Fileira 1').container;
  expect(document.activeElement).toBe(pelaBarra.querySelector('.afn-barra'));
});
