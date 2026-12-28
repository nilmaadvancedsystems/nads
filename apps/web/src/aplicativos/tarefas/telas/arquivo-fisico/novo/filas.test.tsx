// @vitest-environment jsdom
// As três filas da tela nova do arquivo físico: A arquivar, Retirados e Entrega ao cliente, sobre os dados fixos de teste.
import { arquivoFisico as af } from '@nads/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { caixasDeTeste, EMPRESAS_DE_TESTE } from '../../../dados/arquivoFisicoDeTeste';
import { AArquivar } from './partes/AArquivar';
import { Devolucao } from './partes/Devolucao';
import { Retirados } from './partes/Retirados';
import { agir, caixaGravada, clicar, estado, montarPeca, prepararTeste } from './testes/ajuda';

vi.mock('../../../dados/repo', async () => (await import('./testes/mocks')).mockDoRepo());
vi.mock('../../../dados/fonte', async () => (await import('./testes/mocks')).mockDaFonte());
vi.mock('../../../casca/operador', async () => (await import('./testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('./testes/mocks')).mockDaUi(original));
vi.mock('../../dp/imprimirHtml', async () => (await import('./testes/mocks')).mockDoImprimirHtml());

beforeEach(() => { prepararTeste(); });

const abrirFila = () => montarPeca(vm => vm.fila && <AArquivar vm={vm} fila={vm.fila} />, { pagina: 'arquivar' });
const abrirRetirados = () => montarPeca(vm => vm.retirados && <Retirados vm={vm} retirados={vm.retirados} />, { pagina: 'retirados' });
const abrirEntrega = () => montarPeca(vm => vm.devolucao && <Devolucao vm={vm} devolucao={vm.devolucao} />, { pagina: 'devolucao' });

const botao = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const semBotao = (name: string | RegExp) => expect(screen.queryByRole('button', { name })).toBeNull();
const caixinha = (name: string | RegExp) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const escrever = (rotulo: string, value: string) => agir(() => { fireEvent.change(screen.getByRole('textbox', { name: rotulo }), { target: { value } }); });
/** os grupos à vista (um por tbody), com o nome que se lê na primeira linha */
const grupos = () => [...document.querySelectorAll('tbody')].map(t => t.querySelector('.afn-fila-nome')?.textContent?.replace('\u00a0', ' '));

function caixa(codigo: number, ano: number, numero = 1, local = 'Prateleira 6 · Fileira 1'): af.Caixa {
  const nome = EMPRESAS_DE_TESTE.find(e => e.codigo === codigo)!.nome;
  const agora = ano + '-12-20T15:00:00.000Z';
  const vazia = af.montarCaixa({ codigo, nome, tipo: 'PJ-F', departamento: 'Fiscal', ano, numero, arquivadaEm: ano + '-12-20', local, observacoes: '' }, 'Ana (teste)', agora);
  return af.adicionarEnvelopes(vazia, [ano + '-01', ano + '-02'], 'Fiscal', '', 'Ana (teste)', agora).caixa;
}
const impressos = (codigo: number, competencias: string[], caixas: af.Caixa[]) => af.novosImpressos(
  competencias.map(competencia => ({ ref: { codigo, departamento: 'Fiscal' as const, competencia }, nome: EMPRESAS_DE_TESTE.find(e => e.codigo === codigo)!.nome })), caixas, 'Clara (teste)', '2026-11-17T15:00:00.000Z');

// ----------------------------------------------------------------------------------------------- A arquivar
describe('A arquivar', () => {
  it('o grupo é o lugar, escrito uma vez; a linha diz o departamento e quem imprimiu', () => {
    abrirFila();
    expect(screen.getByRole('heading', { name: '3 envelopes' })).toBeTruthy();
    expect(grupos()).toEqual(['Prateleira 1 · Fileira 1', 'Prateleira 4 · Fileira 3', 'Sem caixa ainda']);
    expect(document.querySelector('.dp-grupo')).toBeNull();
    const linha = screen.getByRole('row', { name: /BETA SERVICOS/ });
    expect(within(linha).getByText('Fiscal')).toBeTruthy();
    expect(within(linha).getByText('impresso por Clara (teste) há 1 dia')).toBeTruthy();
    expect(screen.getAllByRole('columnheader').slice(1).map(c => c.textContent)).toEqual(['Guardar em', 'Envelope', 'Empresa', 'Ações']);
    // lista curta: sem o filtro
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('uma caixa possível guarda com um clique', async () => {
    abrirFila();
    const b = botao('Guardar na caixa 001: o envelope 10/2026 de 27, Fiscal');
    expect(b.textContent).toBe('Guardar na caixa 001');
    await clicar(b);
    expect(caixaGravada('27-2026-F-001').envelopes.some(e => e.competencia === '2026-10')).toBe(true);
    expect(grupos()).toEqual(['Prateleira 4 · Fileira 3', 'Sem caixa ainda']);
  });

  it('com duas caixas, o menu Guardar escolhe e já guarda; não dá para marcar', async () => {
    abrirFila();
    expect(caixinha(/^Marcar o envelope 10\/2025 de 14 .*, Fiscal\. Escolha a caixa no botão Guardar$/).disabled).toBe(true);
    await clicar(botao('Guardar o envelope 10/2025 de 14, Fiscal'));
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    await clicar(screen.getByRole('menuitem', { name: /^Caixa 001/ }));
    expect(caixaGravada('14-2025-F-001').envelopes.some(e => e.competencia === '2025-10')).toBe(true);
    expect(caixaGravada('14-2025-F-002').envelopes.some(e => e.competencia === '2025-10')).toBe(false);
  });

  it('sem caixa, "Criar a caixa" abre o envelope; o clique na linha também', async () => {
    const { endereco } = abrirFila();
    await clicar(botao(/^Criar a caixa/));
    expect(endereco()).toContain('envelope-lido=903-P-2026-10');
    cleanup();
    const outra = abrirFila();
    await clicar(screen.getByRole('row', { name: /BETA SERVICOS/ }));
    expect(outra.endereco()).toContain('envelope-lido=27-F-2026-10');
  });

  it('remover da fila pergunta antes', async () => {
    abrirFila();
    estado.modal.mockResolvedValueOnce(false);
    await clicar(botao(/^Mais opções: o envelope 10\/2026 de 903, /));
    await clicar(screen.getByRole('menuitem', { name: 'Remover da fila' }));
    expect(estado.modal.mock.calls[0][0].titulo).toBe('Remover o envelope 10/2026 da fila?');
    expect(grupos()).toHaveLength(3);
    await clicar(botao(/^Mais opções: o envelope 10\/2026 de 903, /));
    await clicar(screen.getByRole('menuitem', { name: 'Remover da fila' }));
    expect(grupos()).toEqual(['Prateleira 1 · Fileira 1', 'Prateleira 4 · Fileira 3']);
  });

  it('marca o grupo e todos, e guarda os marcados de uma vez', async () => {
    const caixas = [caixa(27, 2026, 1, 'Prateleira 1 · Fileira 1'), caixa(33, 2026, 1, 'Prateleira 2 · Fileira 1')];
    prepararTeste({ caixas, impressos: [...impressos(27, ['2026-08', '2026-09', '2026-10'], caixas), ...impressos(33, ['2026-10'], caixas)] });
    abrirFila();
    // o grupo de um só não tem o marcar todos
    expect(screen.getAllByRole('button', { name: /^Marcar os/ })).toHaveLength(1);
    await clicar(botao('Marcar os 3: Prateleira 1 · Fileira 1'));
    expect(screen.getByText('3 marcados')).toBeTruthy();
    expect(botao('Desmarcar os 3: Prateleira 1 · Fileira 1')).toBeTruthy();
    const todos = caixinha('Marcar todos os 4 envelopes');
    expect(todos.indeterminate).toBe(true);
    await clicar(todos);
    expect(screen.getByText('4 marcados')).toBeTruthy();
    await clicar(caixinha(/^Marcar o envelope 10\/2026 de 33/));
    await clicar(botao('Guardar os 3'));
    expect(caixaGravada('27-2026-F-001').envelopes).toHaveLength(5);
    expect(estado.toast).toHaveBeenCalledWith('3 envelopes guardados.');
    expect(grupos()).toEqual(['Prateleira 2 · Fileira 1']);
  });

  it('o que não gravou continua marcado, com o motivo', async () => {
    estado.repo = { ...estado.repo, mudar: async () => 'Sem internet.' };
    abrirFila();
    await clicar(caixinha(/^Marcar o envelope 10\/2026 de 27/));
    await clicar(botao('Guardar o marcado'));
    expect(screen.getByText('27 · Caixa 001 · 2026 · PJ-F: Sem internet.')).toBeTruthy();
    expect(screen.getByText('1 marcado')).toBeTruthy();
  });

  it('o filtro aparece com mais de 10 linhas, continua com texto e se limpa', async () => {
    const meses = Array.from({ length: 11 }, (_, i) => '2026-' + String(i + 1).padStart(2, '0'));
    prepararTeste({ caixas: [], impressos: impressos(27, meses, []) });
    abrirFila();
    await escrever('Filtrar os envelopes', 'zzz');
    await waitFor(() => expect(screen.getByText('Nenhum envelope com esse filtro.')).toBeTruthy());
    await clicar(botao('Limpar o filtro'));
    await waitFor(() => expect(screen.getAllByText('Fiscal')).toHaveLength(11));
  });

  it('o Fiscal e o Contábil do mesmo mês: cada linha, a pergunta e o que não gravou dizem qual é', async () => {
    const contabil = { ...caixa(27, 2026), id: '27-2026-C-001', tipo: 'PJ-C', departamento: 'Contábil' as const };
    const caixas = [caixa(27, 2026), contabil];
    const doFiscal = impressos(27, ['2026-10'], caixas);
    const doContabil = af.novosImpressos([{ ref: { codigo: 27, departamento: 'Contábil', competencia: '2026-10' }, nome: contabil.nome }], caixas, 'Clara (teste)', '2026-11-17T15:00:00.000Z');
    prepararTeste({ caixas, impressos: [...doFiscal, ...doContabil] });
    estado.repo = { ...estado.repo, mudar: async () => 'Sem internet.' };
    abrirFila();
    for (const dep of ['Fiscal', 'Contábil']) {
      expect(botao('Guardar na caixa 001: o envelope 10/2026 de 27, ' + dep)).toBeTruthy();
      expect(caixinha('Marcar o envelope 10/2026 de 27 BETA SERVICOS LTDA, ' + dep)).toBeTruthy();
      estado.modal.mockResolvedValueOnce(false);
      await clicar(botao('Mais opções: o envelope 10/2026 de 27, ' + dep));
      await clicar(screen.getByRole('menuitem', { name: 'Remover da fila' }));
      expect(estado.modal.mock.lastCall?.[0].texto).toContain('27 BETA SERVICOS LTDA · ' + dep + '.');
    }
    await clicar(caixinha('Marcar todos os 2 envelopes'));
    await clicar(botao('Guardar os 2'));
    expect(screen.getByText('27 · Caixa 001 · 2026 · PJ-F: Sem internet.')).toBeTruthy();
    expect(screen.getByText('27 · Caixa 001 · 2026 · PJ-C: Sem internet.')).toBeTruthy();
  });

  it('a leitura dos impressos que falhou: com a lista, o aviso em cima dela; sem lista, só o erro', async () => {
    const reler = vi.fn();
    const montar = () => montarPeca(vm => vm.fila && <AArquivar vm={{ ...vm, erroDosImpressos: 'Sem internet.', reler }} fila={vm.fila} />, { pagina: 'arquivar' });
    montar();
    expect(screen.getByText('Não deu para atualizar os envelopes')).toBeTruthy();
    expect(screen.getByText('Sem internet.')).toBeTruthy();
    expect(grupos()).toHaveLength(3);
    await clicar(botao('Tentar de novo'));
    expect(reler).toHaveBeenCalledTimes(1);
    cleanup();
    prepararTeste({ impressos: [] });
    montar();
    expect(screen.getByText('Não deu para ler os envelopes impressos')).toBeTruthy();
    expect(screen.queryByText('Nenhum envelope esperando.')).toBeNull();
    await clicar(botao('Tentar de novo'));
    expect(reler).toHaveBeenCalledTimes(2);
  });

  it('gravar não desmarca o que o filtro esconde; o que não gravou some do aviso quando se resolve na linha, e não por filtrar', async () => {
    const caixas = [caixa(27, 2026), caixa(33, 2026)];
    const meses = Array.from({ length: 6 }, (_, i) => '2026-' + String(i + 3).padStart(2, '0'));
    prepararTeste({ caixas, impressos: [...impressos(27, meses, caixas), ...impressos(33, meses, caixas)] });
    const { mudar } = estado.repo;
    let falha = true;
    estado.repo = { ...estado.repo, mudar: async (id, f) => (falha && id === '33-2026-F-001' ? 'Sem internet.' : mudar(id, f)) };
    abrirFila();
    await clicar(caixinha(/^Marcar o envelope 03\/2026 de 27/));
    await clicar(caixinha(/^Marcar o envelope 03\/2026 de 33/));
    // o 33 falha com o 27 escondido, que continua marcado
    await escrever('Filtrar os envelopes', '33');
    await waitFor(() => expect(screen.getByText('1 marcado')).toBeTruthy());
    await clicar(botao('Guardar o marcado'));
    const aviso = '33 · Caixa 001 · 2026 · PJ-F: Sem internet.';
    expect(screen.getByText(aviso)).toBeTruthy();
    await escrever('Filtrar os envelopes', '27');
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /de 33/ })).toBeNull());
    expect(screen.getByText(aviso)).toBeTruthy();
    expect(caixinha(/^Marcar o envelope 03\/2026 de 27/).checked).toBe(true);
    // o 27 grava com o 33 escondido, que também continua
    await clicar(botao('Guardar o marcado'));
    await escrever('Filtrar os envelopes', '33');
    await waitFor(() => expect(caixinha(/^Marcar o envelope 03\/2026 de 33/).checked).toBe(true));
    await clicar(caixinha(/^Marcar o envelope 04\/2026 de 33/));
    await clicar(botao('Guardar os 2'));
    expect(screen.getByText(aviso)).toBeTruthy();
    // enquanto um dos dois espera, o aviso fica
    falha = false;
    await clicar(botao('Guardar na caixa 001: o envelope 03/2026 de 33, Fiscal'));
    expect(screen.getByText(aviso)).toBeTruthy();
    await clicar(botao('Guardar na caixa 001: o envelope 04/2026 de 33, Fiscal'));
    expect(screen.queryByText(aviso)).toBeNull();
  });

  it('sem prateleira, a caixa com o lugar escrito à mão diz qual é', () => {
    const caixas = [caixa(27, 2026, 1, 'Sala dos fundos'), caixa(33, 2026, 1, '')];
    const dados = { caixas, impressos: [...impressos(27, ['2026-10'], caixas), ...impressos(33, ['2026-10'], caixas)] };
    prepararTeste(dados);
    abrirFila();
    expect(grupos()).toEqual(['Sem prateleira']);
    expect(within(screen.getByRole('row', { name: /BETA/ })).getByText('Sala dos fundos').className).toBe('hint');
    expect(screen.getAllByText('Sem prateleira')).toHaveLength(2); // o nome do grupo e, na outra linha, o do leitor de tela
    cleanup();
    prepararTeste({ ...dados, largura: 375 });
    abrirFila();
    expect(screen.getAllByText(/^Guardar em: /).map(e => e.textContent)).toEqual(['Guardar em: Sala dos fundos']);
  });

  it('vazia', () => {
    prepararTeste({ impressos: [] });
    abrirFila();
    expect(screen.getByText('Nenhum envelope esperando.')).toBeTruthy();
  });
});

// ----------------------------------------------------------------------------------------------- Retirados
describe('Retirados', () => {
  /** as linhas das coisas, sem a do nome de quem levou */
  const coisas = () => screen.getAllByRole('row').filter(r => r.classList.contains('dp-linha-abre'));

  it('por pessoa, o mais antigo primeiro, com o que é, o motivo e para onde volta', () => {
    abrirRetirados();
    expect(screen.getByRole('heading', { name: '3 retirados' })).toBeTruthy();
    expect(grupos()).toEqual(['Vitor (teste)', 'Marina (teste)', 'Clara (teste)']);
    // com quem está, numa linha só dele, sem título de coluna à vista
    expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['Vitor (teste)', 'Marina (teste)', 'Clara (teste)']);
    expect(screen.getAllByRole('columnheader').every(c => c.firstElementChild?.className === 'sr-only')).toBe(true);
    const [vitor, , clara] = coisas();
    expect(within(vitor).getByText('Caixa 001 · 2024 · PJ-F')).toBeTruthy();
    expect(within(vitor).getByText('Conferência')).toBeTruthy();
    expect(within(vitor).getByText('Prateleira 3 · Fileira 2')).toBeTruthy();
    expect(within(vitor).getByText('há 12 dias').className).toBe('afn-perigo');
    expect(within(clara).getByText('Envelope 03/2026 · Caixa 001 · 2026 · PJ-F')).toBeTruthy();
    expect(within(clara).getByText('há 2 dias').className).toBe('');
  });

  it('devolve com um clique e, os marcados, de uma vez', async () => {
    abrirRetirados();
    await clicar(botao(/^Devolver: 14, .*Clara/));
    expect(af.linhaDaCaixa(caixaGravada('14-2026-F-001'), new Date()).fora).toEqual([]);
    await clicar(caixinha('Marcar todos os 2 retirados'));
    await clicar(botao('Devolver os 2'));
    expect(screen.getByText('Nada retirado.')).toBeTruthy();
    expect(estado.toast).toHaveBeenCalledWith('2 devoluções registradas.');
  });

  it('o clique na linha abre a caixa', async () => {
    const { vm } = abrirRetirados();
    await clicar(coisas()[0]);
    expect(vm().hoje.aberta?.id).toBe('902-2024-F-001');
  });

  it('a pessoa com mais de um: o nome uma vez à vista, no alto, e em todas as linhas para o leitor de tela', async () => {
    const caixas = caixasDeTeste().map(c => (c.id === '33-2026-F-001' ? af.retirar(c, { envelope: null }, 'Clara (teste)', '', '2026-11-17T15:00:00.000Z', 'Savio').caixa : c));
    prepararTeste({ caixas });
    abrirRetirados();
    const daClara = coisas().filter(r => r.textContent?.includes('Clara (teste)'));
    expect(daClara).toHaveLength(2);
    for (const linha of daClara) expect(within(linha).getByText('Clara (teste)').className).toBe('sr-only');
    await clicar(botao('Marcar os 2: Clara (teste)'));
    expect(botao('Devolver os 2')).toBeTruthy();
  });

  it('duas caixas da mesma empresa com a mesma pessoa: cada linha e cada falha dizem qual é', async () => {
    const levar = (c: af.Caixa) => af.retirar(c, { envelope: null }, 'Clara (teste)', '', '2026-11-17T15:00:00.000Z', 'Savio').caixa;
    prepararTeste({ caixas: [levar(caixa(27, 2026)), levar({ ...caixa(27, 2026), id: '27-2026-C-001', tipo: 'PJ-C', departamento: 'Contábil' })] });
    estado.repo = { ...estado.repo, mudar: async () => 'Sem internet.' };
    abrirRetirados();
    for (const tipo of ['PJ-F', 'PJ-C']) {
      const linha = '27, Caixa inteira com Clara (teste) há 1 dia, Caixa 001 · 2026 · ' + tipo;
      expect(botao('Devolver: ' + linha)).toBeTruthy();
      await clicar(caixinha('Marcar: ' + linha));
    }
    await clicar(botao('Devolver os 2'));
    expect(screen.getByText('27 · Caixa 001 · 2026 · PJ-F: Sem internet.')).toBeTruthy();
    expect(screen.getByText('27 · Caixa 001 · 2026 · PJ-C: Sem internet.')).toBeTruthy();
    expect(screen.getByText('2 marcados')).toBeTruthy();
  });

  it('o aviso do que não gravou some quando aquela coisa é devolvida na linha', async () => {
    const { mudar } = estado.repo;
    let falha = true;
    estado.repo = { ...estado.repo, mudar: async (id, f) => (falha ? 'Sem internet.' : mudar(id, f)) };
    abrirRetirados();
    await clicar(caixinha(/^Marcar: 14, /));
    await clicar(caixinha(/^Marcar: 902, /));
    await clicar(botao('Devolver os 2'));
    expect(screen.getByText('2 não foram gravadas')).toBeTruthy();
    falha = false;
    await clicar(botao(/^Devolver: 14, /));
    expect(screen.getByText('Uma não foi gravada')).toBeTruthy();
    expect(screen.getByText('902 · Caixa 001 · 2024 · PJ-F: Sem internet.')).toBeTruthy();
    await clicar(botao(/^Devolver: 902, /));
    expect(screen.queryByText(/gravada/)).toBeNull();
  });

  it('devolver com o filtro não desmarca o que ele esconde', async () => {
    const levar = (c: af.Caixa) => af.retirar(c, { envelope: null }, 'Clara (teste)', '', '2026-11-17T15:00:00.000Z', 'Savio').caixa;
    prepararTeste({ caixas: [27, 33].flatMap(codigo => Array.from({ length: 6 }, (_, i) => levar(caixa(codigo, 2026, i + 1)))) });
    abrirRetirados();
    await clicar(caixinha(/^Marcar: 27, .*Caixa 001/));
    await clicar(caixinha(/^Marcar: 33, .*Caixa 001/));
    await escrever('Filtrar por pessoa ou empresa', '33');
    await waitFor(() => expect(coisas()).toHaveLength(6));
    await clicar(botao('Devolver o marcado'));
    await escrever('Filtrar por pessoa ou empresa', '');
    await waitFor(() => expect(coisas()).toHaveLength(11));
    expect(caixinha(/^Marcar: 27, .*Caixa 001/).checked).toBe(true);
  });

  it('o que foi devolvido na linha e retirado de novo volta desmarcado', async () => {
    abrirRetirados();
    await clicar(caixinha(/^Marcar: 14, /));
    await clicar(botao(/^Devolver: 14, /));
    const { alvo } = af.coisasFora(caixasDeTeste().find(c => c.id === '14-2026-F-001')!, new Date())[0];
    await agir(() => estado.repo.mudar('14-2026-F-001', c => af.retirar(c, alvo, 'Clara (teste)', '', '2026-11-18T15:00:00.000Z', 'Savio')));
    expect(caixinha(/^Marcar: 14, /).checked).toBe(false);
    semBotao('Devolver o marcado');
  });
});

// ----------------------------------------------------------------------------------------------- Entrega ao cliente
describe('Entrega ao cliente', () => {
  const F = '41-2022-F-001';
  const comecar = async () => { prepararTeste({ admin: true }); const r = abrirEntrega(); await clicar(botao('Entregar ao cliente: 41 DELTA AGROPECUARIA LTDA')); return r; };

  it('quem não é admin só vê', () => {
    abrirEntrega();
    expect(screen.getByRole('heading', { name: '2 caixas para entregar ao cliente, 1 ainda não pode sair' })).toBeTruthy();
    expect(screen.getByText(/Só o admin registra a entrega\.$/).className).toContain('hint');
    expect(screen.queryByRole('checkbox')).toBeNull();
    semBotao(/Entregar/);
    expect(screen.getByText('Falta voltar o envelope 08/2022, com Marina (teste).')).toBeTruthy();
  });

  it('a fileira de onde a caixa está não se parte, na tabela nem no cartão', () => {
    const inteiras = () => screen.getAllByText(/Fileira/).map(e => e.textContent);
    abrirEntrega();
    expect(inteiras().length).toBeGreaterThan(0);
    expect(inteiras().every(t => t?.includes('Fileira\u00a0'))).toBe(true);
    cleanup();
    prepararTeste({ largura: 375 });
    abrirEntrega();
    expect(inteiras().length).toBeGreaterThan(0);
    expect(inteiras().every(t => t?.includes('Fileira\u00a0'))).toBe(true);
  });

  it('o Entregar da empresa marca só as que podem sair e já traz a data de hoje', async () => {
    await comecar();
    expect(caixinha(/^Marcar a caixa 001 de 2022, PJ-F/).checked).toBe(true);
    const presa = caixinha(/^Marcar a caixa 001 de 2022, PJ-C/);
    expect([presa.checked, presa.disabled]).toEqual([false, true]);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Data da entrega' }).value).toBe('18/11/2026');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Quem recebeu' }));
    expect(botao('Entregar 1 caixa').disabled).toBe(true);
  });

  it('pergunta antes, com as caixas escritas e o botão vermelho; sem o sim, nada grava', async () => {
    await comecar();
    await escrever('Quem recebeu', '  Dona Maria ');
    estado.modal.mockResolvedValueOnce(false);
    await clicar(botao('Entregar 1 caixa'));
    expect(caixaGravada(F).devolvidaEm).toBeFalsy();
    const pergunta = estado.modal.mock.calls[0][0] as unknown as { titulo: string; texto: string; botoes: { rotulo: string; variante: string }[] };
    expect(pergunta.titulo).toBe('Entregar 1 caixa ao cliente?');
    expect(pergunta.texto).toBe('41 DELTA AGROPECUARIA LTDA: Caixa 001 de 2022 (PJ-F). Quem recebeu: Dona Maria, em 18/11/2026. Depois de registrar, não dá mais para mexer nesta caixa.');
    expect(pergunta.botoes.find(b => b.rotulo === 'Entregar')?.variante).toBe('btn-danger');

    await clicar(botao('Entregar 1 caixa'));
    expect(caixaGravada(F)).toMatchObject({ devolvidaPara: 'Dona Maria', devolvidaEm: '2026-11-18' });
    expect(estado.toast).toHaveBeenCalledWith('1 caixa entregue ao cliente.');
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByRole('heading', { name: '1 caixa para entregar ao cliente, 1 ainda não pode sair' })).toBeTruthy();
  });

  it('na pergunta de verdade, o foco nasce no fechar, e não no Entregar', async () => {
    await comecar();
    await escrever('Quem recebeu', 'Dona Maria');
    estado.modal.mockResolvedValueOnce(false);
    await clicar(botao('Entregar 1 caixa'));
    const pergunta = estado.modal.mock.calls[0][0];
    cleanup();
    const ui = await vi.importActual<typeof import('@nads/ui')>('@nads/ui');
    const Pergunta = () => { const { modal } = ui.useRetorno(); useEffect(() => { void modal(pergunta as Parameters<typeof modal>[0]); }, [modal]); return null; };
    await agir(() => { render(<ui.RetornoProvider><Pergunta /></ui.RetornoProvider>); });
    const janela = screen.getByRole('dialog');
    expect(within(janela).getByRole('button', { name: 'Entregar' }).className).toContain('btn-danger');
    expect(janela.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.textContent).not.toBe('Entregar');
  });

  it('a data: outro dia vale; depois de hoje, incompleta e inexistente não passam; vazia é hoje', async () => {
    await comecar();
    await escrever('Quem recebeu', 'Dona Maria');
    for (const [data, frase] of [['19112026', 'A data da entrega não pode ser depois de hoje.'], ['1811', 'Data incompleta.'], ['31022026', 'Data inválida.'], ['18110226', 'Data inválida.']]) {
      await escrever('Data da entrega', data);
      expect(screen.getByText(frase).className).toBe('afn-perigo afn-entrega-dica');
      expect(botao('Entregar 1 caixa').disabled).toBe(true);
      expect(botao(/^Imprimir o recibo/).disabled).toBe(true);
    }
    await escrever('Data da entrega', '');
    expect(screen.getByText('Sem data, vale a de hoje.').className).toBe('hint afn-entrega-dica');
    expect(botao('Entregar 1 caixa').disabled).toBe(false);
    await escrever('Data da entrega', '16112026');
    await clicar(botao('Entregar 1 caixa'));
    expect(caixaGravada(F).devolvidaEm).toBe('2026-11-16');
  });

  it('o recibo sai antes de registrar, sem o nome e sem gravar nada', async () => {
    await comecar();
    await clicar(botao('Imprimir o recibo (1 folha)'));
    expect(estado.impresso).toHaveBeenCalledTimes(1);
    const papel = estado.impresso.mock.calls[0][0];
    expect(papel).toContain('DELTA AGROPECUARIA LTDA');
    expect(papel).toContain('18 de novembro de 2026');
    expect(papel).not.toContain('PJ-C');
    expect(caixaGravada(F).devolvidaEm).toBeFalsy();
    expect(screen.getByRole('form', { name: 'Entrega ao cliente' })).toBeTruthy();
  });

  it('o Esc e o Cancelar fecham, desmarcam e devolvem o foco ao Entregar', async () => {
    await comecar();
    await agir(() => { fireEvent.keyDown(screen.getByRole('textbox', { name: 'Quem recebeu' }), { key: 'Escape' }); });
    expect(screen.queryByRole('form')).toBeNull();
    expect(caixinha(/^Marcar a caixa 001 de 2022, PJ-F/).checked).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(botao('Entregar ao cliente: 41 DELTA AGROPECUARIA LTDA')));
  });

  it('marcadas de duas empresas: o formulário no alto, um recibo para cada e a pergunta com as duas', async () => {
    prepararTeste({ admin: true, caixas: [caixa(27, 2020), caixa(27, 2021), caixa(33, 2021)] });
    abrirEntrega();
    await clicar(botao('Marcar as 2: 27 BETA SERVICOS LTDA'));
    expect(screen.getByText('2 marcadas')).toBeTruthy();
    await clicar(caixinha('Marcar todas as 3 caixas que podem sair'));
    await clicar(botao('Entregar 3 caixas'));
    expect(screen.getByText('São caixas de 2 empresas: sai um recibo para cada uma.')).toBeTruthy();
    expect(botao('Imprimir o recibo (2 folhas)')).toBeTruthy();
    await escrever('Quem recebeu', 'Seu João');
    await clicar(botao('Entregar 3 caixas'));
    expect(estado.modal.mock.calls[0][0].texto).toContain('27 BETA SERVICOS LTDA: Caixas 001 de 2020 (PJ-F) e 001 de 2021 (PJ-F). 33 GAMA TRANSPORTES LTDA: Caixa 001 de 2021 (PJ-F).');
    expect(screen.getByText('Nenhuma caixa completou os 3 anos no escritório.')).toBeTruthy();
  });

  it('o filtro que esconde e devolve o formulário, ou o leva para o alto, não perde o cursor', async () => {
    prepararTeste({ admin: true, caixas: [27, 33].flatMap(codigo => Array.from({ length: 6 }, (_, i) => caixa(codigo, 2021, i + 1))) });
    abrirEntrega();
    const filtro = screen.getByRole('textbox', { name: 'Filtrar por empresa' });
    const filtrar = async (texto: string, empresas: string[]) => { await escrever('Filtrar por empresa', texto); await waitFor(() => expect(grupos()).toEqual(empresas)); };
    const beta = '27 BETA SERVICOS LTDA', gama = '33 GAMA TRANSPORTES LTDA';
    await clicar(botao('Entregar ao cliente: ' + beta));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Quem recebeu' }));
    filtro.focus();
    await filtrar('33', [gama]);
    expect(screen.queryByRole('form')).toBeNull();
    await filtrar('', [beta, gama]);
    expect(screen.getByRole('form')).toBeTruthy();
    expect(document.activeElement).toBe(filtro);
    // com marcadas das duas, o formulário vai para o alto
    await clicar(caixinha(/^Marcar a caixa 001 de 2021, PJ-F, 33/));
    filtro.focus();
    await filtrar('33', [gama]);
    expect(screen.getByRole('form')).toBeTruthy();
    expect(document.activeElement).toBe(filtro);
  });

  it('a que falha continua marcada, com o motivo e o formulário aberto', async () => {
    prepararTeste({ admin: true, caixas: [caixa(27, 2020), caixa(27, 2021)] });
    const { mudar } = estado.repo;
    estado.repo = { ...estado.repo, mudar: async (id, f) => (id === '27-2021-F-001' ? 'Sem internet.' : mudar(id, f)) };
    abrirEntrega();
    await clicar(botao('Entregar ao cliente: 27 BETA SERVICOS LTDA'));
    await escrever('Quem recebeu', 'Seu João');
    await clicar(botao('Entregar 2 caixas'));
    expect(screen.getByText('27 · Caixa 001 · 2021 · PJ-F: Sem internet.')).toBeTruthy();
    expect(botao('Entregar 1 caixa').disabled).toBe(false);
    expect(caixaGravada('27-2021-F-001').devolvidaEm).toBeFalsy();
    // entregue por outro caminho (a janela da caixa): o aviso não tem mais o que dizer
    await agir(() => mudar('27-2021-F-001', c => af.devolverAoCliente(c, 'Savio', 'Seu João', '2026-11-18', '2026-11-18T15:00:00.000Z')));
    expect(screen.queryByText('27 · Caixa 001 · 2021 · PJ-F: Sem internet.')).toBeNull();
  });

  it('entregar com o filtro não desmarca o que ele esconde', async () => {
    prepararTeste({ admin: true, caixas: [27, 33].flatMap(codigo => Array.from({ length: 6 }, (_, i) => caixa(codigo, 2021, i + 1))) });
    abrirEntrega();
    await clicar(caixinha(/^Marcar a caixa 001 de 2021, PJ-F, 27/));
    await clicar(caixinha(/^Marcar a caixa 001 de 2021, PJ-F, 33/));
    await escrever('Filtrar por empresa', '33');
    await waitFor(() => expect(grupos()).toEqual(['33 GAMA TRANSPORTES LTDA']));
    await clicar(botao('Entregar 1 caixa'));
    await escrever('Quem recebeu', 'Seu João');
    await clicar(botao('Entregar 1 caixa'));
    expect(caixaGravada('27-2021-F-001').devolvidaEm).toBeFalsy();
    await escrever('Filtrar por empresa', '');
    await waitFor(() => expect(caixinha(/^Marcar a caixa 001 de 2021, PJ-F, 27/).checked).toBe(true));
  });

  it('o filtro, e o mostrar mais que conta só o que passou nele', async () => {
    const caixas = [27, 33].flatMap(codigo => Array.from({ length: 40 }, (_, i) => caixa(codigo, 2021, i + 1)));
    prepararTeste({ caixas: [...caixas, caixa(41, 2021)] });
    abrirEntrega();
    expect(botao('Mostrar a que falta')).toBeTruthy();
    await escrever('Filtrar por empresa', '27');
    await waitFor(() => expect(grupos()).toEqual(['27 BETA SERVICOS LTDA']));
    semBotao(/^Mostrar/);
    await escrever('Filtrar por empresa', 'zzz');
    await waitFor(() => expect(screen.getByText('Nenhuma caixa com esse filtro.')).toBeTruthy());
  });
});

// ----------------------------------------------------------------------------------------------- as três
it('fora dos exemplos, o Atualizar lê de novo, e fica desligado enquanto lê', async () => {
  const recarregar = vi.fn();
  for (const abrir of [abrirFila, abrirRetirados, abrirEntrega]) {
    prepararTeste();
    abrir();
    semBotao('Atualizar');
    cleanup();
  }
  montarPeca(vm => vm.retirados && <Retirados vm={{ ...vm, exemplos: false, reler: recarregar }} retirados={vm.retirados} />, { pagina: 'retirados' });
  await clicar(botao('Atualizar'));
  expect(recarregar).toHaveBeenCalledTimes(1);
  cleanup();
  montarPeca(vm => vm.retirados && <Retirados vm={{ ...vm, exemplos: false, lendo: true }} retirados={vm.retirados} />, { pagina: 'retirados' });
  expect(botao('Atualizar').disabled).toBe(true);
});

it('no celular, cartões por grupo, com as mesmas ações', async () => {
  prepararTeste({ largura: 375, admin: true });
  abrirFila();
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Prateleira 1 · Fileira\u00a01' })).toBeTruthy();
  expect(screen.getAllByRole('listitem')).toHaveLength(3);
  expect(botao('Guardar na caixa 001: o envelope 10/2026 de 27, Fiscal')).toBeTruthy();
  cleanup();
  abrirRetirados();
  expect(caixinha('Marcar todos os 3 retirados')).toBeTruthy();
  expect(within(screen.getAllByRole('listitem')[0]).getByText('há 12 dias').className).toBe('afn-perigo');
  cleanup();
  abrirEntrega();
  await clicar(botao('Entregar ao cliente: 41 DELTA AGROPECUARIA LTDA'));
  await escrever('Quem recebeu', 'Dona Maria');
  await clicar(botao('Entregar 1 caixa'));
  expect(caixaGravada('41-2022-F-001').devolvidaPara).toBe('Dona Maria');
});
