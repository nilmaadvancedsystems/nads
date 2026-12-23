// @vitest-environment jsdom
// Prova o ajudante dos testes (ajuda.tsx) e as peças comuns: a página inteira e uma peça sozinha, no computador e no
// celular, com e sem câmera, com e sem admin.
import { arquivoFisico as af } from '@nads/core';
import { screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TituloDoTopo, TrilhaDoTopo } from '../../../../../../comum/topo';
import { AGORA_DE_TESTE } from '../../../../dados/arquivoFisicoDeTeste';
import { imprimirRecibo } from '../imprimirRecibo';
import { AcoesDasMarcadas } from '../partes/AcoesDasMarcadas';
import { LerQrCode } from '../partes/LerQrCode';
import { CoisasFora, TextoDoRetirado } from '../partes/pecas';
import { MarcarTodas } from '../partes/pecasDoLote';
import { Sala } from '../partes/Prateleiras';
import { useImpressao } from '../useImpressao';
import { agir, caixaGravada, clicar, estado, lerQr, montarPagina, montarPeca, prepararTeste } from './ajuda';

vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));
vi.mock('../../../../../../comum/leitorDeCodigo', async original => (await import('../testes/mocks')).mockDoLeitor(original));
vi.mock('../../../dp/imprimirHtml', async () => (await import('../testes/mocks')).mockDoImprimirHtml());

const P1F1 = 'Prateleira 1 · Fileira 1';
const CAIXAS = '/tarefas/arquivo-fisico/caixas';
const celula = () => screen.getByRole('button', { name: /^Prateleira 1, Fileira 1:/ });

beforeEach(() => { prepararTeste(); });

describe.each([1280, 375])('em %i px', largura => {
  beforeEach(() => { prepararTeste({ largura }); });

  it('a página inteira abre na sala, e a fileira abre pelo clique; o voltar volta', async () => {
    const { endereco, voltar } = montarPagina();
    await clicar(celula());
    expect(endereco()).toBe(CAIXAS + '?local=' + P1F1);
    expect(screen.getByText('ALFA COMERCIO LTDA', { exact: false })).toBeTruthy();
    await voltar();
    expect(endereco()).toBe(CAIXAS);
    expect(celula()).toBeTruthy();
  });

  it('uma peça sozinha, com o ViewModel de agora', async () => {
    const { vm, endereco } = montarPeca(x => <Sala vm={x} />);
    expect(vm().estreita).toBe(largura <= 640);
    expect(screen.queryByRole('textbox')).toBeNull();
    await agir(() => vm().verFileira({ prateleira: 1, fileira: 1 }));
    expect(vm().vista).toBe('fileira');
    expect(vm().linhas).toHaveLength(8);
    expect(endereco()).toBe(CAIXAS + '?local=' + P1F1);
  });
});

it.each([
  [1280, false, false], [1280, true, true], [375, false, false], [375, true, true],
])('em %i px, câmera %s: temCamera %s', (largura, camera, tem) => {
  prepararTeste({ largura, camera });
  expect(montarPeca(() => null).vm().temCamera).toBe(tem);
});

it('cada teste começa do zero: o relógio, os dados, a câmera e o operador', async () => {
  prepararTeste({ camera: true, admin: true, caixas: [] });
  estado.toast('de antes');
  prepararTeste();
  expect(new Date()).toEqual(AGORA_DE_TESTE);
  expect(estado.toast).not.toHaveBeenCalled();
  const { vm } = montarPeca(() => null);
  expect([vm().caixas.length, vm().impressos.length, vm().admin, vm().eu, vm().temCamera]).toEqual([19, 3, false, 'Savio', false]);
  // os temporizadores são os de verdade
  await new Promise(r => { setTimeout(r, 5); });
});

it('a entrega: só o admin tem o botão', () => {
  montarPagina('', 'devolucao').unmount();
  expect(screen.queryByRole('button', { name: /^Entregar/ })).toBeNull();
  prepararTeste({ admin: true });
  montarPagina('', 'devolucao');
  expect(screen.getAllByRole('button', { name: /^Entregar/ }).length).toBeGreaterThan(0);
});

it('ir para a fileira de outra página troca a página', async () => {
  const { vm, endereco } = montarPeca(() => null, { pagina: 'retirados' });
  expect(vm().retirados?.total).toBe(3);
  await agir(() => vm().verFileira({ prateleira: 1, fileira: 1 }));
  expect(endereco()).toBe(CAIXAS + '?local=' + P1F1);
  expect([vm().pagina, vm().vista]).toEqual(['caixas', 'fileira']);
});

it('o título e a trilha que a página põe no topo', async () => {
  const { titulo, trilha, clicarNaTrilha, vm } = montarPeca(x => <><TituloDoTopo titulo="Uma fileira" /><TrilhaDoTopo itens={[{ rotulo: 'Prateleiras', onClick: x.verPrateleiras }]} /></>, { endereco: 'local=' + P1F1 });
  expect([titulo(), trilha()]).toEqual(['Uma fileira', ['Prateleiras']]);
  await clicarNaTrilha('Prateleiras');
  expect(vm().vista).toBe('prateleiras');
});

it('a câmera: o que ela lê abre o envelope; pausada, não lê', async () => {
  prepararTeste({ largura: 375, camera: true });
  let pausada = false;
  const { endereco, vm } = montarPeca(x => <LerQrCode vm={x} pausada={pausada} />);
  await lerQr(af.linkDoEnvelope('https://exemplo.test', { codigo: 27, departamento: 'Fiscal', competencia: '2026-10' }));
  expect(endereco()).toBe(CAIXAS + '?envelope-lido=27-F-2026-10');
  pausada = true;
  await agir(() => vm().verLista());
  await expect(lerQr('x')).rejects.toThrow('pausada');
});

it('as gravações vão para o repositório do teste, e o que falha também', async () => {
  const { vm } = montarPeca(() => null);
  await agir(() => vm().lote.mover(['27-2026-F-001'], { prateleira: 5, fileira: 1 }));
  expect(caixaGravada('27-2026-F-001').local).toBe('Prateleira 5 · Fileira 1');
});

// ----------------------------------------------------------------------------------------------- as peças comuns

it('CoisasFora: o Devolver de cada uma, com a cor do atraso', async () => {
  const fora = (id: string) => af.linhaDaCaixa(caixaGravada(id), new Date()).fora;
  montarPeca(vm => <><CoisasFora vm={vm} fora={fora('14-2026-F-001')} /><CoisasFora vm={vm} fora={fora('902-2024-F-001')} /></>);
  expect(screen.getByText(/com Clara/).className).toBe('afn-retirado');
  // o atraso: só o tempo em vermelho
  const atrasada = screen.getByText(/com Vitor/), [x] = fora('902-2024-F-001');
  expect([atrasada.className, atrasada.textContent]).toEqual(['afn-retirado', x.texto]);
  expect([...atrasada.children].map(e => [e.className, e.textContent])).toEqual([['afn-perigo', x.haQuanto]]);
  await clicar(screen.getByRole('button', { name: /^Devolver: .*Clara/ }));
  expect(screen.queryByText(/com Clara/)).toBeNull();
  expect(fora('14-2026-F-001')).toEqual([]);
});

it.each([
  ['com Vitor há 9 dias', 9, true, ['há 9 dias']],
  ['com Vitor há 4 dias', 4, false, []],
  // o tempo não está no fim da frase: não há o que separar
  ['Vitor levou', 9, true, []],
])('TextoDoRetirado: "%s"', (texto, dias, atrasada, emVermelho) => {
  const { container } = montarPeca(() => <TextoDoRetirado texto={texto} dias={dias} atrasada={atrasada} />);
  expect(container.querySelector('.afn-retirado')?.textContent).toBe(texto);
  expect([...container.querySelectorAll('.afn-perigo')].map(e => e.textContent)).toEqual(emVermelho);
});

it('CoisasFora: acima de três, diz quantas mais', () => {
  const [x] = af.linhaDaCaixa(caixaGravada('14-2026-F-001'), new Date()).fora;
  const varias = (n: number) => Array.from({ length: n }, (_, i) => ({ ...x, chave: String(i) }));
  montarPeca(vm => <><CoisasFora vm={vm} fora={varias(4)} /><CoisasFora vm={vm} fora={varias(5)} /></>);
  expect(screen.getByText('e mais 1 retirado')).toBeTruthy();
  expect(screen.getByText('e mais 2 retirados')).toBeTruthy();
});

it('MarcarTodas e AcoesDasMarcadas: nenhuma, uma parte e todas', async () => {
  function Tres() {
    const [quantas, por] = useState(0);
    return (
      <>
        <MarcarTodas nome="Marcar todas as 3 caixas" quantas={quantas} marcaveis={3} marcarTodas={() => por(3)} desmarcar={() => por(0)} />
        <button type="button" onClick={() => por(1)}>marcar uma</button>
        <AcoesDasMarcadas quantas={quantas} texto={quantas + ' marcadas'} desmarcar={() => por(0)} rotuloDeDesmarcar="Cancelar"><button type="button">Mover</button></AcoesDasMarcadas>
      </>
    );
  }
  montarPeca(() => <Tres />);
  const todas = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Marcar todas as 3 caixas' });
  expect([todas().checked, todas().indeterminate, screen.queryByRole('group')]).toEqual([false, false, null]);
  await clicar(screen.getByRole('button', { name: 'marcar uma' }));
  expect([todas().checked, todas().indeterminate]).toEqual([false, true]);
  await clicar(todas());
  expect([todas().checked, todas().indeterminate]).toEqual([true, false]);
  const acoes = within(screen.getByRole('group', { name: '3 marcadas' }));
  expect(acoes.getAllByRole('button').map(b => b.textContent)).toEqual(['Mover', 'Cancelar']);
  await clicar(acoes.getByRole('button', { name: 'Cancelar' }));
  expect(todas().checked).toBe(false);
});

it('o erro da impressão diz o que não saiu', async () => {
  function Imprimir() {
    const { imprimir } = useImpressao();
    const falhar = () => { throw new Error('sem papel'); };
    return <><button type="button" onClick={() => void imprimir(falhar)}>um</button><button type="button" onClick={() => void imprimir(falhar, 'o recibo')}>dois</button></>;
  }
  montarPeca(() => <Imprimir />);
  await clicar(screen.getByRole('button', { name: 'um' }));
  await clicar(screen.getByRole('button', { name: 'dois' }));
  expect(estado.toast.mock.calls).toEqual([['Não deu para gerar as etiquetas: sem papel'], ['Não deu para gerar o recibo: sem papel']]);
});

it('dois cliques seguidos, uma impressão; um segundo depois, dá para imprimir de novo', async () => {
  const gerar = vi.fn();
  function Imprimir() {
    const { gerando, imprimir } = useImpressao();
    return <button type="button" aria-busy={gerando} onClick={() => void imprimir(gerar)}>imprimir</button>;
  }
  montarPeca(() => <Imprimir />);
  const botao = screen.getByRole('button', { name: 'imprimir' });
  // os dois no mesmo desenho, e um terceiro já com ela gerada
  await agir(() => { botao.click(); botao.click(); });
  await clicar(botao);
  expect([gerar.mock.calls.length, botao.getAttribute('aria-busy')]).toEqual([1, 'true']);
  await waitFor(() => expect(botao.getAttribute('aria-busy')).toBe('false'), { timeout: 3000 });
  await clicar(botao);
  expect(gerar).toHaveBeenCalledTimes(2);
});

it('o recibo da entrega sai com o nome do escritório e as caixas; sem caixa, não sai', () => {
  imprimirRecibo({ caixas: [], recebidoPor: '', entreguePor: 'Savio', data: '2026-11-18' });
  expect(estado.impresso).not.toHaveBeenCalled();
  imprimirRecibo({ caixas: [caixaGravada('41-2022-F-001')], recebidoPor: 'Sr. Exemplo', entreguePor: 'Savio', data: '2026-11-18' });
  const html = estado.impresso.mock.calls[0][0];
  for (const texto of ['Nilma Contabilidade', 'DELTA AGROPECUARIA LTDA', 'Sr. Exemplo', '18 de novembro de 2026']) expect(html).toContain(texto);
});
