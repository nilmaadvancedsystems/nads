// @vitest-environment jsdom
// A nota aberta (31/12/2026: "por editar o campo, nao queria isso, editar apenas as quantidades"): a pessoa só mexe na quantidade, e o valor
// aparece calculado; a nota sem os itens vai inteira, e o valor parcial salvo antes continua dando para tirar ou fechar.
import { areaCliente as ac } from '@nads/core';
import { RetornoProvider } from '@nads/ui';
import { cleanup, fireEvent, render as desenhar, screen, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { DestinacaoDasNotas } from './DestinacaoDasNotas';

afterEach(cleanup);
const render = (x: ReactElement) => desenhar(x, { wrapper: RetornoProvider });
const pdf = vi.fn(async () => ({ erro: 'O XML desta nota ainda não chegou.' }));
const nota: ac.NotaDeEntrada = { chave: 'a', data: '10/11/2026', numero: '1', fornecedor: 'FORNECEDOR', valor: 110, itens: [{ nome: 'ARROZ', valor: 60, quantidade: 10, unidade: 'UN' }, { nome: 'QUEIJO', valor: 40, quantidade: 2.5, unidade: 'KG' }] };

let salvos: ac.DestinosDoMes;
function Tela({ notas, antes = {} }: { notas: ac.NotaDeEntrada[]; antes?: ac.DestinosDoMes }) {
  const [destinos, setDestinos] = useState(antes);
  salvos = destinos;
  const mudar = (n: ac.NotaDeEntrada, p: ac.Destinacao[]) => setDestinos(d => ({ ...d, [n.chave]: p }));
  return <DestinacaoDasNotas trava={false} vm={{
    carregando: false, notas, destinos, estado: '', comDestino: 0, prontas: 0, resumo: ac.resumoDoMes({ notas, destinos }),
    adicionar: (n, d) => mudar(n, ac.porDestino(n, [...(destinos[n.chave] ?? []), d])), fecharComOResto: (n, d) => mudar(n, ac.fecharComOResto(n, destinos[n.chave] ?? [], d)),
    todas: () => {}, limpar: () => {}, tirar: (n, d) => mudar(n, (destinos[n.chave] ?? []).filter(p => p.destino !== d)), tentarDeNovo: () => {}, pdf,
  }} />;
}
const clicar = (nome: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nome }));
const resumo = () => screen.getAllByRole('status').map(x => x.textContent!.replace(/\s/g, ' ')).find(x => /Vai para|Não recebi/.test(x));

it('só a quantidade se edita, e o valor acompanha: o que vai e o que sobra', () => {
  render(<Tela notas={[nota]} />);
  clicar('Dividir a nota 1');
  expect(screen.getAllByRole('textbox').map(x => x.getAttribute('aria-label'))).toEqual(['Quantidade de Arroz', 'Quantidade de Queijo']);
  expect(resumo()).toBe('Vai para este destinoCom R$ 10,00 de frete e outros valores da nota10 un, 2,5 kgR$ 110,00Não sobra nada, a nota fecha');
  fireEvent.click(screen.getByRole('radio', { name: 'Consumo' }));
  fireEvent.change(screen.getByLabelText('Quantidade de Queijo'), { target: { value: '1,25' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /Arroz/ }));
  expect(resumo()).toBe('Vai para Consumo1,25 kgR$ 20,00Sobra10 un, 1,25 kgR$ 90,00');
  clicar('Adicionar');
  expect(salvos.a).toEqual([{ destino: 'consumo', valor: 20, itens: [1], quantidades: { 1: 1.25 } }]);
  clicar('Revenda');
  expect(ac.saldoDaNota(nota, salvos.a).fechada).toBe(true);
  expect(salvos.a[1]).toEqual({ destino: 'revenda', valor: 90, itens: [0, 1], quantidades: { 1: 1.25 } });
});
it('avisa a quantidade que passa e o destino que faltou, sem salvar', () => {
  render(<Tela notas={[nota]} />);
  clicar('Dividir a nota 1');
  clicar('Adicionar');
  expect(screen.getByRole('alert').textContent).toBe('Escolha o destino.');
  fireEvent.change(screen.getByLabelText('Quantidade de Arroz'), { target: { value: '12' } });
  expect(screen.getByText('Só restam 10 un')).toBeTruthy();
  expect(salvos).toEqual({});
});
it('a nota sem os itens vai inteira, sem o Dividir; o valor parcial salvo antes se fecha ou se tira', () => {
  const semItens = { ...nota, itens: [] };
  const { unmount } = render(<Tela notas={[semItens]} />);
  expect(screen.queryByRole('button', { name: /Dividir/ })).toBeNull();
  clicar('Revenda');
  expect(salvos.a).toEqual([{ destino: 'revenda', valor: 110, itens: [] }]);
  unmount();
  render(<Tela notas={[semItens]} antes={{ a: [{ destino: 'consumo', valor: 60, itens: [] }] }} />);
  const resto = within(screen.getByRole('group', { name: 'Mandar o resto da nota 1' }));
  expect(resto.getAllByRole('button').map(b => b.textContent)).toEqual(['Consumo']);
  fireEvent.click(resto.getByRole('button'));
  expect(salvos.a).toEqual([{ destino: 'consumo', valor: 110, itens: [] }]);
  clicar('Remover Consumo da nota 1');
  expect(salvos.a).toEqual([]);
});
it('item sem quantidade vai inteiro, e a nota comprida mostra dez itens até pedir o resto', () => {
  render(<Tela notas={[{ ...nota, valor: 120, itens: Array.from({ length: 12 }, (_, i) => ({ nome: 'ITEM ' + (i + 1), valor: 10 })) }]} />);
  clicar('Dividir a nota 1');
  expect(screen.queryAllByRole('textbox')).toEqual([]);
  expect(screen.getAllByRole('checkbox')).toHaveLength(11);
  clicar('Mostrar todos os 12 itens');
  expect(screen.getAllByRole('checkbox')).toHaveLength(13);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Item 12' }));
  expect(resumo()).toBe('Vai para este destino11 itensR$ 110,00Sobra1 itemR$ 10,00');
});
it('o PDF da nota se pede no ícone; sem os itens (o XML ainda não chegou), não tem ícone', async () => {
  render(<Tela notas={[nota, { ...nota, chave: 'b', numero: '2', itens: [] }]} />);
  expect(screen.getAllByRole('button', { name: /Ver o PDF da nota/ })).toHaveLength(1);
  clicar('Ver o PDF da nota 1');
  expect(pdf).toHaveBeenCalledWith(nota);
  expect(screen.getByText(/Buscando o PDF/)).toBeTruthy();
  expect(await screen.findByText('O XML desta nota ainda não chegou.')).toBeTruthy();
  expect(screen.queryByText(/Buscando o PDF/)).toBeNull();
});
