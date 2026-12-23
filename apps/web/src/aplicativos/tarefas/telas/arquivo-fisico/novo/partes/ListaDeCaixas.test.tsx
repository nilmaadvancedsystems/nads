// @vitest-environment jsdom
// A fileira aberta e as listas de caixas: o comum no alto e, em cada linha, só o que foge dele.
import { arquivoFisico as af } from '@nads/core';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { caixasDeTeste } from '../../../../dados/arquivoFisicoDeTeste';
import { agir, caixaGravada, clicar, estado, montarPeca, prepararTeste } from '../testes/ajuda';
import type { ArquivoNovo } from '../useArquivoNovo';
import { CaixasSoltas, Fileira } from './Fileira';
import { TodasAsCaixas } from './TodasAsCaixas';

vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));
vi.mock('../../../dp/imprimirHtml', async () => (await import('../testes/mocks')).mockDoImprimirHtml());
vi.mock('./Conferencia', () => ({ Conferencia: () => <p>a conferência</p> }));

beforeEach(() => { prepararTeste(); });
afterEach(() => { Reflect.deleteProperty(Element.prototype, 'scrollIntoView'); });

const peca = (vm: ArquivoNovo) => (vm.lugar ? <Fileira vm={vm} lugar={vm.lugar} /> : vm.vista === 'soltas' ? <CaixasSoltas vm={vm} /> : vm.vista === 'lista' ? <TodasAsCaixas vm={vm} /> : null);
const abrirFileira = (prateleira: number, fileira: number) => montarPeca(peca, { endereco: '?local=Prateleira ' + prateleira + ' · Fileira ' + fileira });
const alto = () => screen.getByRole('heading').textContent;
const linhaDe = (nome: RegExp) => screen.getByRole('button', { name: nome }).closest('tr')!;
const cabecalho = () => screen.queryAllByRole('columnheader').map(c => c.textContent);

/** só caixas sem nada retirado, com os mesmos meses, ano e tipo */
const emOrdem = () => caixasDeTeste().filter(c => [33, 41, 901, 902].includes(c.codigo) && c.ano === 2026 && c.departamento === 'Fiscal');

it('a fileira em ordem é o comum no alto, as empresas e mais nada', () => {
  prepararTeste({ caixas: emOrdem() });
  abrirFileira(1, 1);
  expect(alto()).toBe('4 caixas de 2026 · PJ-F · jan–out');
  expect(cabecalho()).toEqual([]);
  expect(screen.getAllByRole('row').map(r => r.textContent)).toEqual([
    '33 GAMA TRANSPORTES LTDARetirar', '41 DELTA AGROPECUARIA LTDARetirar',
    '901 EXEMPLO COMERCIO DE ALIMENTOS LTDARetirar', '902 EXEMPLO SERVICOS MEDICOS LTDARetirar',
  ]);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /Cadastrar/ })).toBeNull();
});

it('a linha escreve só o que foge do comum: o tipo, os meses diferentes e o que está retirado', () => {
  abrirFileira(1, 1);
  expect(alto()).toBe('8 caixas de 2026 · quase todas jan–out');
  expect(cabecalho()).toEqual(['Empresa', 'Tipo', 'Envelopes', 'Retirar']);
  expect(within(linhaDe(/^27 /)).getByText('jan–set')).toBeTruthy();
  expect(screen.queryByText('jan–out')).toBeNull();
  const retirado = within(linhaDe(/^14 /)).getByText('Envelope 03/2026 com Clara (teste) há 2 dias');
  expect(retirado.className).toBe('afn-retirado');
});

it('o ano só com mais de um; a caixa inteira retirada há muito tempo vai em vermelho e não tem Retirar', () => {
  abrirFileira(3, 2);
  expect(alto()).toBe('2 caixas · jan–dez');
  expect(cabecalho()).toEqual(['Empresa', 'Tipo', 'Ano', 'Retirar']);
  const levada = within(linhaDe(/^902 /));
  expect(levada.getByText('2024')).toBeTruthy();
  expect(levada.getByText(/^Caixa inteira com Vitor/).className).toBe('afn-perigo');
  expect(levada.queryByRole('button', { name: /^Retirar/ })).toBeNull();
  expect(within(linhaDe(/^27 /)).getByRole('button', { name: /^Retirar/ })).toBeTruthy();
});

it('o número da caixa só quando há mais de uma', () => {
  abrirFileira(4, 3);
  expect(alto()).toBe('2 caixas de 2025 · PJ-F');
  expect(cabecalho()).toEqual(['Empresa', 'Caixa', 'Envelopes', 'Retirar']);
  expect(screen.getAllByRole('row').slice(1).map(r => r.textContent)).toEqual(['14 ALFA COMERCIO LTDA001jan–maiRetirar', '14 ALFA COMERCIO LTDA002jun–setRetirar']);
});

it('com uma caixa só, os meses ficam no alto e não se repetem na linha', () => {
  abrirFileira(2, 1);
  expect(alto()).toBe('1 caixa de 2026 · PJ-P · jan–out');
  expect(cabecalho()).toEqual([]);
});

it('o aviso de que já pode ser entregue: uma vez no alto quando vale para todas, na linha quando não', () => {
  const { unmount } = abrirFileira(6, 1);
  expect(screen.getByText('já podem ser entregues ao cliente')).toBeTruthy();
  expect(screen.queryByText('já pode ser entregue ao cliente')).toBeNull();
  unmount();
  montarPeca(peca, { endereco: '?ver=lista' });
  expect(screen.getAllByText('já pode ser entregue ao cliente')).toHaveLength(2);
});

it('a linha abre a caixa; o Retirar abre a caixa já na retirada', async () => {
  const { endereco, vm } = abrirFileira(1, 1);
  await clicar(linhaDe(/^33 /));
  expect(endereco()).toContain('caixa=33-2026-F-001');
  expect(vm().hoje.retirando).toBeNull();
  await agir(() => vm().hoje.fechar());
  await clicar(screen.getByRole('button', { name: 'Retirar a caixa 001 de 2026, PJ-F, 41 DELTA AGROPECUARIA LTDA' }));
  expect(endereco()).toContain('caixa=41-2026-F-001');
  expect(vm().hoje.retirando).toMatchObject({ alvo: { envelope: null }, quem: 'Savio' });
});

it('o Devolver na linha grava, sem abrir a caixa', async () => {
  const { endereco } = abrirFileira(1, 1);
  await clicar(screen.getByRole('button', { name: /^Devolver: Envelope 03\/2026/ }));
  expect(screen.queryByRole('button', { name: /^Devolver/ })).toBeNull();
  expect(af.linhaDaCaixa(caixaGravada('14-2026-F-001'), new Date()).fora).toEqual([]);
  expect(endereco()).not.toContain('caixa=');
});

it('pelo teclado, o foco não se perde: do Devolver vai para o nome da linha; do Cancelar, para a lista', async () => {
  const { vm } = abrirFileira(1, 1);
  const usar = async (nome: RegExp | string) => {
    const botao = screen.getByRole('button', { name: nome });
    botao.focus();
    await clicar(botao);
    expect(botao.isConnected).toBe(false);
  };
  await usar(/^Devolver: Envelope 03\/2026/);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /^14 / }));
  await agir(() => vm().comecarSelecao());
  await usar('Cancelar');
  expect(document.activeElement).toBe(screen.getByRole('region', { name: /^Caixas da / }));
});

it('quem já saiu da lista não é puxado de volta quando o botão some', async () => {
  const { vm } = abrirFileira(1, 1);
  await agir(() => vm().comecarSelecao());
  const cancelar = screen.getByRole('button', { name: 'Cancelar' });
  cancelar.focus();
  cancelar.blur();
  await agir(() => vm().terminarSelecao());
  expect(document.activeElement).toBe(document.body);
});

it('a caixa apontada fica marcada e à vista', async () => {
  const rolou = vi.fn();
  Element.prototype.scrollIntoView = function (this: Element, o) { rolou(this.textContent, o); };
  const { vm } = montarPeca(peca);
  await agir(() => vm().verFileira({ prateleira: 1, fileira: 1 }, false, '901-2026-F-001'));
  const linha = linhaDe(/^901 /);
  expect(linha.className).toContain('afn-apontada');
  expect(linha.getAttribute('aria-current')).toBe('true');
  expect(document.querySelectorAll('.afn-apontada')).toHaveLength(1);
  expect(rolou).toHaveBeenCalledTimes(1);
  expect(rolou).toHaveBeenCalledWith(linha.textContent, { block: 'nearest' });
});

it('selecionar: marcar uma (o traço), todas, Mover, imprimir e Cancelar', async () => {
  const { vm } = abrirFileira(1, 1);
  await agir(() => vm().comecarSelecao());
  expect(screen.getByText('Marque as caixas.')).toBeTruthy();
  const todas = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Marcar todas as 8 caixas' });
  expect(todas.indeterminate).toBe(false);
  await clicar(screen.getByRole('checkbox', { name: 'Marcar a caixa 001 de 2026, PJ-F, 27 BETA SERVICOS LTDA' }));
  expect(screen.getByText('1 marcada')).toBeTruthy();
  expect(todas.indeterminate).toBe(true);
  await clicar(todas);
  expect(screen.getByText('8 marcadas')).toBeTruthy();
  expect([todas.checked, todas.indeterminate]).toEqual([true, false]);

  await clicar(screen.getByRole('button', { name: 'Imprimir 8 etiquetas (4 folhas)' }));
  await vi.waitFor(() => { expect(estado.impresso).toHaveBeenCalledTimes(1); });
  await clicar(screen.getByRole('button', { name: 'Mover' }));
  const { janela } = vm();
  expect(janela?.tipo === 'mover' && janela.caixas).toHaveLength(8);

  await clicar(screen.getByRole('button', { name: 'Cancelar' }));
  expect(vm().selecionando).toBe(false);
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('sem nenhuma marcada, o Cancelar também sai da seleção', async () => {
  const { vm } = abrirFileira(1, 1);
  await agir(() => vm().comecarSelecao());
  await clicar(screen.getByRole('button', { name: 'Cancelar' }));
  expect(vm().selecionando).toBe(false);
});

it('Todas as caixas: a que saiu diz com quem está e onde ficava, não se marca nem se retira', async () => {
  const { vm } = montarPeca(peca, { endereco: '?ver=lista' });
  await agir(() => vm().mudarFiltro({ situacao: '' }));
  await agir(() => vm().comecarSelecao());
  expect(cabecalho()).toContain('Onde está');
  const entregue = within(screen.getByText('Com o cliente').closest('tr')!);
  expect(entregue.getByText('Ficava na Prateleira 6 · Fileira 2')).toBeTruthy();
  expect(entregue.getByRole<HTMLInputElement>('checkbox').disabled).toBe(true);
  expect(entregue.queryByRole('button', { name: /^Retirar/ })).toBeNull();
  expect(screen.getByText('Descartada')).toBeTruthy();
});

it('as sem prateleira dizem o lugar escrito à mão', () => {
  montarPeca(peca, { endereco: '?ver=soltas' });
  expect(alto()).toBe('2 caixas de 2025 · jan–dez');
  expect(screen.getByText('Sem prateleira')).toBeTruthy();
  expect(screen.getByText('Sala dos fundos')).toBeTruthy();
});

it('os vazios: a fileira, o filtro e o arquivo sem caixa', async () => {
  const fileira = abrirFileira(5, 5);
  expect(screen.getByText('Nenhuma caixa aqui.')).toBeTruthy();
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  fileira.unmount();

  const { vm, unmount } = montarPeca(peca, { endereco: '?ver=lista' });
  await agir(() => vm().mudarFiltro({ texto: 'nada com este nome' }));
  await clicar(await screen.findByRole('button', { name: 'Limpar os filtros' }));
  expect(alto()).toMatch(/^17 caixas/);
  unmount();

  prepararTeste({ caixas: [] });
  montarPeca(peca, { endereco: '?ver=lista' });
  expect(screen.getByText('Nenhuma caixa cadastrada.')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('no celular: cartões com o mesmo conteúdo, e o Cadastrar aqui na fileira vazia', async () => {
  prepararTeste({ largura: 375 });
  const { vm, endereco, unmount } = abrirFileira(1, 1);
  expect(screen.queryByRole('table')).toBeNull();
  expect(alto()).toBe('8 caixas de 2026 · quase todas jan–out');
  expect(screen.getByRole('button', { name: /^27 / }).textContent).toBe('27 BETA SERVICOS LTDAPJ-F · jan–set');
  expect(screen.getByRole('button', { name: /^33 / }).textContent).toBe('33 GAMA TRANSPORTES LTDAPJ-F');
  expect(screen.getByRole('button', { name: /^Devolver: Envelope 03\/2026/ })).toBeTruthy();
  await agir(() => vm().comecarSelecao());
  expect(screen.getAllByRole('checkbox')).toHaveLength(9);
  await clicar(screen.getByRole('button', { name: /^33 / }));
  expect(endereco()).toContain('caixa=33-2026-F-001');
  unmount();

  const vazia = abrirFileira(5, 5);
  await clicar(screen.getByRole('button', { name: /Cadastrar aqui/ }));
  expect(vazia.vm().janela).toMatchObject({ tipo: 'cadastrar', lugar: { prateleira: 5, fileira: 5 } });
});

it('50 por vez; marcar todas pega também as que ainda não apareceram', async () => {
  const base = emOrdem()[0];
  prepararTeste({ caixas: Array.from({ length: 60 }, (_, i) => ({ ...base, id: (1001 + i) + '-2026-F-001', codigo: 1001 + i, nome: 'EMPRESA INVENTADA ' + (i + 1) })) });
  const { vm } = montarPeca(peca, { endereco: '?ver=lista' });
  expect(screen.getAllByRole('row')).toHaveLength(51);
  await agir(() => vm().comecarSelecao());
  await clicar(screen.getByRole('checkbox', { name: 'Marcar todas as 60 caixas' }));
  expect(screen.getByText('60 marcadas')).toBeTruthy();
  await clicar(screen.getByRole('button', { name: 'Mostrar as 10 que faltam' }));
  expect(screen.getAllByRole('row')).toHaveLength(61);
});

it('com a conferência aberta, ela fica no lugar da lista', () => {
  const lugar = { prateleira: 1, fileira: 1 };
  const conferencia = {} as NonNullable<ArquivoNovo['conferencia']>;
  montarPeca(vm => <Fileira vm={{ ...vm, conferencia }} lugar={lugar} />, { endereco: '?local=Prateleira 1 · Fileira 1' });
  expect(screen.getByText('a conferência')).toBeTruthy();
  expect(screen.queryByRole('table')).toBeNull();
});
