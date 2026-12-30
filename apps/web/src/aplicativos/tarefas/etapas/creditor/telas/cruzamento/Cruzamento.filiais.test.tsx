// @vitest-environment jsdom
// As NFs do mesmo cliente em filiais diferentes: a troca é título por título (30/12/2026). Dados inventados.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Cruzamento } from './Cruzamento';

const h = vi.hoisted(() => ({ s: null as unknown }));
vi.mock('../../casca/sessao', () => ({ useSessao: () => h.s }));
vi.mock('../../partes/MenuDeConta', () => ({ MenuDeConta: () => null }));
afterEach(cleanup);

it('as filiais já resolvidas na etapa Contas ainda trocam a conta de uma NF só', () => {
  const manual = { tipo: 'manual', contrapartida: '3', historico: '' };
  const titulo = (id: number) => ({ id, sacado: 'LOJA FICTICIA', nossoNumero: '', nf: String(100 + id), valor: 10, mora: 0, desconto: 0, outros: 0, liquidacao: '05/01/2026', cobrado: null });
  const cruzamento = (id: number, opcoes?: object[]) => ({ tituloId: id, situacao: 'nao-encontrada', linha: null, valorBanco: 10, valorSistema: null, nota: '', opcoes });
  const estado = { decisoes: { 1: manual, 2: manual, 3: manual } };
  let mudado = estado;
  h.s = {
    d: { titulos: [1, 2, 3].map(titulo), cruzamentos: [cruzamento(1, [{ codigo: '2', nome: 'A' }, { codigo: '3', nome: 'B' }]), cruzamento(2, [{ codigo: '2', nome: 'A' }, { codigo: '3', nome: 'B' }]), cruzamento(3)], decisoes: estado.decisoes, pendentes: [] },
    contas: { clientes: [], carregada: true, balancete: { origem: 'cadastro' } },
    mudar: (f: (e: typeof estado) => typeof estado) => { mudado = f(estado); },
  };
  render(<Cruzamento />);
  // a sem opções (cliente fora do balancete) continua só na etapa Contas
  expect(screen.getAllByRole('button', { name: 'Excluir título' })).toHaveLength(2);
  fireEvent.click(screen.getAllByRole('button', { name: '2' })[1]);
  expect(mudado.decisoes[1].contrapartida).toBe('3');
  expect(mudado.decisoes[2].contrapartida).toBe('2');
});

it('a filial que ficou sem conta (Desfazer do excluído) aparece como pendente, e não só trava o Próximo', () => {
  const titulo = { id: 1, sacado: 'LOJA FICTICIA', nossoNumero: '', nf: '101', valor: 10, mora: 0, desconto: 0, outros: 0, liquidacao: '05/01/2026', cobrado: null };
  const c = { tituloId: 1, situacao: 'nao-encontrada', linha: null, valorBanco: 10, valorSistema: null, nota: '', opcoes: [{ codigo: '2', nome: 'A' }, { codigo: '3', nome: 'B' }] };
  const sessao = (decisoes: object) => ({ d: { titulos: [titulo], cruzamentos: [c], decisoes, pendentes: [] }, contas: { clientes: [], carregada: true, balancete: { origem: 'cadastro' } }, mudar: () => {} });
  h.s = sessao({});
  const { container, rerender } = render(<Cruzamento />);
  expect(container.querySelectorAll('tr.bad')).toHaveLength(1);
  h.s = sessao({ 1: { tipo: 'manual', contrapartida: '2', historico: '' } });
  rerender(<Cruzamento />);
  expect(container.querySelectorAll('tr.bad')).toHaveLength(0);
});
