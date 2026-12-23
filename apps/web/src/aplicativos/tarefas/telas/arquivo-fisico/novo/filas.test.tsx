// @vitest-environment jsdom
// As filas e o lote da tela nova do arquivo físico (23/12/2026), com as caixas de exemplo: cadastrar, mover, etiquetas,
// A arquivar, Retirados e Devolução.
import { arquivoFisico as af, formatos } from '@nads/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarArquivoFisicoMemoria, type RepoArquivoFisico } from '../../../dados/arquivoFisico';
import { ArquivoFisicoNovo } from './ArquivoFisicoNovo';

let repo: RepoArquivoFisico;
let admin = false;
const cadastros = {};
vi.mock('../../../dados/repo', async () => {
  const { useSyncExternalStore } = await import('react');
  return { useArquivoFisico: () => { useSyncExternalStore(repo.assinar, repo.versao, repo.versao); return repo; }, useTodosOsCadastros: () => cadastros };
});
const nova = (codigo: number, nome: string) => ({ codigo, nome, regime: 'PRESUMIDO' });
vi.mock('../../../dados/fonte', () => ({ empresasNovas: () => [nova(90001, 'ALFA TESTE LTDA'), nova(90002, 'BETA TESTE LTDA'), nova(90003, 'GAMA TESTE LTDA'), nova(565, 'COMÉRCIO EXEMPLO LTDA')] }));
vi.mock('../../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Savio', admin } }) }));
const toast = vi.fn();
const modal = vi.fn();
vi.mock('@nads/ui', async original => ({ ...(await original<Record<string, unknown>>()), useRetorno: () => ({ toast, aviso: vi.fn(), modal }) }));
const imprimirCaixas = vi.fn(async (_c: readonly af.Caixa[]) => undefined);
vi.mock('../imprimirEtiquetas', () => ({ imprimirEtiquetasDasCaixas: (c: readonly af.Caixa[]) => imprimirCaixas(c), imprimirPlacasDasPrateleiras: vi.fn(), imprimirEtiquetasDosEnvelopes: vi.fn() }));
const imprimirLugares = vi.fn(async (_l: readonly af.Lugar[]) => undefined);
vi.mock('./imprimirFileiras', () => ({ imprimirEtiquetasDosLugares: (l: readonly af.Lugar[]) => imprimirLugares(l) }));

const abrir = (busca = '', pagina = 'caixas') => render(<MemoryRouter initialEntries={['/tarefas/arquivo-fisico/' + pagina + busca]}><ArquivoFisicoNovo pagina={pagina} /></MemoryRouter>);
const naFileira = (prateleira: number, fileira: number) => abrir('?local=' + encodeURIComponent(af.rotuloDoLugar({ prateleira, fileira })));
const estreita = (sim: boolean) => { window.matchMedia = ((q: string) => ({ matches: sim && q.includes('640'), addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia; };
const botao = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const clicar = async (name: string | RegExp) => { await act(async () => { fireEvent.click(botao(name)); }); };
const caixa = (id: string) => repo.caixas().lista.find(c => c.id === id) as af.Caixa;
const campo = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Empresas' });
const digitar = (texto: string) => { fireEvent.change(campo(), { target: { value: texto } }); fireEvent.keyDown(campo(), { key: 'Enter' }); };

beforeEach(() => { admin = false; repo = criarArquivoFisicoMemoria(() => 'Savio'); repo.caixas(); estreita(false); vi.clearAllMocks(); modal.mockResolvedValue(true); });
afterEach(cleanup);

// ----------------------------------------------------------------------------------------------- cadastrar
it('cadastra várias e move a que já existia; nada grava antes do botão; imprime e passa para a próxima fileira', async () => {
  naFileira(5, 1);
  await clicar('Cadastrar aqui');
  digitar('90001');
  digitar('90002 2024');
  digitar('565');
  const lista = screen.getByRole('list', { name: 'As caixas da lista' });
  expect(within(lista).getAllByRole('listitem')).toHaveLength(3);
  expect(within(lista).getByText(/^Já está na Prateleira 1 · Fileira 1: mover para cá$/)).toBeTruthy();
  expect(caixa('565-2026-F-001').local).toBe('Prateleira 1 · Fileira 1');
  await clicar('Cadastrar 2 e mover 1');
  expect(caixa('565-2026-F-001').local).toBe('Prateleira 5 · Fileira 1');
  expect(repo.caixas().lista.filter(c => c.codigo > 90000).map(c => c.ano + ' ' + c.local).sort()).toEqual(['2024 Prateleira 5 · Fileira 1', formatos.diaEmBrasilia().slice(0, 4) + ' Prateleira 5 · Fileira 1']);
  expect(screen.getByText('2 caixas cadastradas e 1 movida.')).toBeTruthy();
  await clicar('Imprimir as 3 etiquetas (2 folhas)');
  expect(imprimirCaixas.mock.calls[0][0].map(c => c.local)).toEqual(Array(3).fill('Prateleira 5 · Fileira 1'));
  await clicar('Próxima fileira');
  expect(screen.getByTitle('Fileira').textContent).toBe('Fileira 2');
  expect(document.activeElement).toBe(campo());
  expect(screen.queryByRole('list', { name: 'As caixas da lista' })).toBeNull();
});

it('"É outra caixa" cria a 002; o código que não existe não entra e volta ao campo', async () => {
  naFileira(5, 1);
  await clicar('Cadastrar aqui');
  digitar('565');
  await clicar('É outra caixa (002)');
  expect(botao('Cadastrar 1')).toBeTruthy();
  digitar('99999');
  expect(screen.getByText('Não há empresa com o código 99999.')).toBeTruthy();
  expect(campo().value).toBe('99999');
  await clicar('Cadastrar 1');
  expect(repo.caixas().lista.some(c => c.id === '565-2026-F-002')).toBe(true);
});

it('cola a coluna da planilha; escolhe a sugestão pelas setas; o Esc fecha só as sugestões', async () => {
  naFileira(5, 1);
  await clicar('Cadastrar aqui');
  fireEvent.paste(campo(), { clipboardData: { getData: () => '90001\n90002\r\n' } });
  expect(botao('Cadastrar 2')).toBeTruthy();
  fireEvent.change(campo(), { target: { value: 'gama tes' } });
  await waitFor(() => expect(screen.getByRole('option', { name: /GAMA TESTE/ })).toBeTruthy());
  fireEvent.keyDown(campo(), { key: 'Escape' });
  expect(screen.queryByRole('option')).toBeNull();
  expect(screen.getByRole('dialog', { name: 'Cadastrar caixas' })).toBeTruthy();
  fireEvent.change(campo(), { target: { value: 'gama test' } });
  await waitFor(() => expect(screen.getByRole('option', { name: /GAMA TESTE/ })).toBeTruthy());
  fireEvent.keyDown(campo(), { key: 'ArrowDown' });
  fireEvent.keyDown(campo(), { key: 'Enter' });
  expect(botao('Cadastrar 3')).toBeTruthy();
});

it('o que falha fica com o motivo, e repetir grava só ele', async () => {
  const criar = repo.criar.bind(repo);
  let cai = true;
  repo = { ...repo, criar: async c => (cai && c.codigo === 90002 ? 'Sem internet.' : criar(c)) };
  naFileira(5, 1);
  await clicar('Cadastrar aqui');
  digitar('90001, 90002');
  await clicar('Cadastrar 2');
  expect(screen.getByText('Não gravou: Sem internet.')).toBeTruthy();
  cai = false;
  await clicar('Cadastrar 1');
  expect(repo.caixas().lista.filter(c => c.codigo > 90000)).toHaveLength(2);
  expect(screen.getByText('2 caixas cadastradas.')).toBeTruthy();
});

it('fechar com linhas pergunta; sem lugar escolhido não grava; mais campos vale para a linha', async () => {
  abrir();
  await clicar('Cadastrar');
  digitar('90001');
  expect(screen.getByText('Escolha a prateleira e a fileira.')).toBeTruthy();
  expect(botao('Cadastrar 1').disabled).toBe(true);
  modal.mockResolvedValueOnce(false);
  await clicar('Fechar');
  expect(modal.mock.calls[0][0].titulo).toBe('Descartar as mudanças?');
  await clicar(/^Mais campos de 90001/);
  fireEvent.change(screen.getByRole('textbox', { name: 'Lugar escrito à mão' }), { target: { value: 'Sala do Vitor' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Observações' }), { target: { value: 'só fiscal' } });
  await clicar('Cadastrar 1');
  expect(repo.caixas().lista.find(c => c.codigo === 90001)).toMatchObject({ local: 'Sala do Vitor', observacoes: 'só fiscal' });
  await clicar('Fechar');
  expect(modal).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
});

// ----------------------------------------------------------------------------------------------- mover e etiquetas
it('move as marcadas, imprime as etiquetas com o lugar novo e desmarca', async () => {
  abrir('?ver=lista');
  fireEvent.click(screen.getByRole('checkbox', { name: /Marcar a caixa 001 de 2026, 565/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Marcar a caixa 001 de 2026, 292/ }));
  await clicar('Mover');
  expect(botao('Mover 2 caixas').disabled).toBe(true);
  for (const [qual, opcao] of [['Prateleira', 'Prateleira 6'], ['Fileira', 'Fileira 3']]) {
    fireEvent.click(screen.getByTitle(qual));
    fireEvent.click(screen.getByRole('menuitem', { name: opcao }));
  }
  expect(screen.getByText('Imprimir as etiquetas novas (1 folha)')).toBeTruthy();
  await clicar('Mover 2 caixas');
  expect(caixa('565-2026-F-001').local).toBe('Prateleira 6 · Fileira 3');
  expect(imprimirCaixas.mock.calls[0][0].map(c => c.local)).toEqual(['Prateleira 6 · Fileira 3', 'Prateleira 6 · Fileira 3']);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByText(/marcadas/)).toBeNull();
});

it('as etiquetas confirmam as folhas antes; as das fileiras saem de uma prateleira só', async () => {
  abrir('?ver=lista');
  await clicar(/^Marcar todas as/);
  const n = repo.caixas().lista.length;
  await clicar(/^Etiquetas:/);
  expect(imprimirCaixas).not.toHaveBeenCalled();
  await clicar('Imprimir ' + n / 2 + ' folhas');
  expect(imprimirCaixas.mock.calls[0][0]).toHaveLength(n);
  fireEvent.click(botao('Mais opções do arquivo'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Placas e etiquetas das fileiras' }));
  fireEvent.click(screen.getByTitle('De qual prateleira'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Só a Prateleira 4' }));
  await clicar('Imprimir as etiquetas das fileiras');
  expect(imprimirLugares.mock.calls[0][0]).toEqual([1, 2, 3, 4, 5, 6].map(fileira => ({ prateleira: 4, fileira })));
});

// ----------------------------------------------------------------------------------------------- A arquivar
it('A arquivar: agrupa pela fileira, guarda com um clique e guarda os marcados', async () => {
  abrir('', 'arquivar');
  const grupos = () => screen.getAllByRole('row').filter(r => r.className === 'dp-grupo').map(r => r.textContent);
  expect(grupos()).toEqual(['Prateleira 1 · Fileira 1 · 1 envelope', 'Prateleira 4 · Fileira 1 · 1 envelope']);
  await clicar('Guardar o envelope 11/2026 de 565 na caixa 001');
  expect(caixa('565-2026-F-001').envelopes.some(e => e.competencia === '2026-11')).toBe(true);
  expect(grupos()).toHaveLength(1);
  fireEvent.click(screen.getByRole('checkbox', { name: /Marcar o envelope 11\/2026 de 141/ }));
  await clicar('Guardar o marcado');
  expect(caixa('141-2026-F-001').envelopes.some(e => e.competencia === '2026-11')).toBe(true);
  expect(screen.getByText(/Nenhum envelope esperando/)).toBeTruthy();
});

it('A arquivar: com duas caixas escolhe na linha; sem caixa, só cria; remover da fila confirma', async () => {
  const agora = new Date().toISOString();
  await repo.criar({ ...af.montarCaixa({ codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 2, arquivadaEm: '2026-11-19', local: 'P2-F2', observacoes: '' }, 'x', agora) });
  repo.impressos();
  await repo.registrarImpressos(af.novosImpressos([{ ref: { codigo: 90001, departamento: 'Fiscal', competencia: '2026-11' }, nome: 'ALFA TESTE LTDA' }], repo.caixas().lista, 'Clara', agora));
  abrir('', 'arquivar');
  const marcar565 = screen.getByRole<HTMLInputElement>('checkbox', { name: /Marcar o envelope 11\/2026 de 565/ });
  expect(marcar565.disabled).toBe(true);
  fireEvent.click(botao('Escolher a caixa'));
  fireEvent.click(screen.getByRole('menuitem', { name: /^Caixa 001/ }));
  expect(marcar565.disabled).toBe(false);
  await clicar('Guardar o envelope 11/2026 de 565 na caixa 001');
  expect(caixa('565-2026-F-001').envelopes.some(e => e.competencia === '2026-11')).toBe(true);
  expect(botao('Criar a caixa')).toBeTruthy();
  fireEvent.click(botao('Mais opções do envelope 11/2026 de 90001'));
  await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Remover da fila' })); });
  expect(modal).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('ALFA TESTE LTDA')).toBeNull();
});

// ----------------------------------------------------------------------------------------------- Retirados
it('Retirados: por pessoa, o mais antigo primeiro; filtra e devolve os marcados', async () => {
  abrir('', 'retirados');
  expect(screen.getAllByRole('row').filter(r => r.className === 'dp-grupo').map(r => r.textContent)).toEqual(['Vitor (exemplo) · 1', 'Clara (exemplo) · 1']);
  expect(screen.getByText('há 12 dias').className).toBe('afn-perigo');
  fireEvent.change(screen.getByRole('textbox', { name: 'Filtrar por pessoa ou empresa' }), { target: { value: 'clara' } });
  await waitFor(() => expect(screen.queryByText('Vitor (exemplo) · 1')).toBeNull());
  fireEvent.change(screen.getByRole('textbox', { name: 'Filtrar por pessoa ou empresa' }), { target: { value: '' } });
  await waitFor(() => expect(botao('Marcar todos os 2')).toBeTruthy());
  await clicar('Marcar todos os 2');
  await clicar('Devolver os 2 marcados');
  expect(screen.getByText(/^Nada fora/)).toBeTruthy();
  expect(toast).toHaveBeenCalledWith('2 devoluções registradas.');
});

// ----------------------------------------------------------------------------------------------- Devolução
it('Devolução: quem não é admin só vê; o admin entrega as caixas marcadas, com confirmação', async () => {
  abrir('', 'devolucao');
  expect(screen.getByText(/Só o admin registra a entrega/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Entregar ao cliente/ })).toBeNull();
  cleanup();
  admin = true;
  abrir('', 'devolucao');
  await clicar(/^Entregar ao cliente: 565/);
  fireEvent.change(screen.getByRole('textbox', { name: 'Quem recebeu no cliente' }), { target: { value: 'Dona Maria' } });
  modal.mockResolvedValueOnce(false);
  await clicar('Entregar 1 caixa');
  expect(caixa('565-2019-F-001').devolvidaEm).toBeFalsy();
  await clicar('Entregar 1 caixa');
  expect(caixa('565-2019-F-001')).toMatchObject({ devolvidaPara: 'Dona Maria' });
  expect(caixa('292-2019-F-001').devolvidaEm).toBeFalsy();
  expect(screen.queryByRole('button', { name: /^Entregar ao cliente: 565/ })).toBeNull();
});

it.each(['arquivar', 'retirados', 'devolucao'])('no celular, %s vem em cartões, sem tabela', pagina => {
  estreita(true);
  abrir('', pagina);
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
});
