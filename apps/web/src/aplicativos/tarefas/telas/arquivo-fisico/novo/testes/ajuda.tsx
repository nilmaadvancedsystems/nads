// O ajudante dos testes da tela nova do arquivo físico: os dados fixos (arquivoFisicoDeTeste.ts), o relógio parado e a tela
// montada, inteira ou uma peça só. Cada teste começa do zero com o prepararTeste(); o fim de cada um já desmonta e devolve o
// relógio e a janela.
//
// O CABEÇALHO DE MOCKS que cada arquivo de teste copia. Os caminhos são os de um teste em novo/partes/ ou novo/testes/; num
// teste solto em novo/, tirar um '../' dos caminhos e trocar '../testes/' por './testes/':
//
//   // @vitest-environment jsdom
//   import { screen } from '@testing-library/react';
//   import { beforeEach, expect, it, vi } from 'vitest';
//   import { clicar, montarPeca, prepararTeste } from '../testes/ajuda';
//   import { Sala } from './Prateleiras';
//
//   vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
//   vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
//   vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
//   vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));
//   // só quem testa a câmera (e usa o lerQr):
//   vi.mock('../../../../../../comum/leitorDeCodigo', async original => (await import('../testes/mocks')).mockDoLeitor(original));
//   // só quem imprime (e olha o estado.impresso):
//   vi.mock('../../../dp/imprimirHtml', async () => (await import('../testes/mocks')).mockDoImprimirHtml());
//
//   beforeEach(() => { prepararTeste(); });
//
//   it('…', async () => {
//     const { vm, endereco } = montarPeca(vm => <Sala vm={vm} />);
//     await clicar(screen.getByRole('button', { name: /^Prateleira 1, Fileira 1/ }));
//     expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas?local=Prateleira 1 · Fileira 1');
//   });
//
// Outra largura, admin, câmera ou outros dados: chamar prepararTeste({ … }) de novo no começo do teste, antes de montar.
import type { arquivoFisico as af } from '@nads/core';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { afterEach, vi } from 'vitest';
import { TopoProvider, useTituloDoTopo, useTrilhaDoTopo, type PedacoDaTrilha } from '../../../../../../comum/topo';
import { criarArquivoFisicoMemoria } from '../../../../dados/arquivoFisico';
import { AGORA_DE_TESTE, caixasDeTeste, EMPRESAS_DE_TESTE, impressosDeTeste } from '../../../../dados/arquivoFisicoDeTeste';
import { ArquivoFisicoNovo } from '../ArquivoFisicoNovo';
import '../comum.css';
import { useArquivoNovo, type ArquivoNovo, type PaginaNova } from '../useArquivoNovo';
import { estado } from './mocks';

export { estado };

// ----------------------------------------------------------------------------------------------- preparar

export interface OpcoesDoTeste {
  /** quem usa é o admin? (senão, só vê a entrega) */
  admin?: boolean;
  /** a largura da janela; 1280 se não vier */
  largura?: number;
  /** aparelho com câmera que lê QR (e, por isso, de toque) */
  camera?: boolean;
  /** aparelho de toque sem câmera; se não vier, é de toque quem tem câmera ou até 640 px */
  toque?: boolean;
  /** no lugar dos dados fixos */
  caixas?: readonly af.Caixa[];
  impressos?: readonly af.EnvelopeImpresso[];
  empresas?: readonly af.EmpresaDoArquivo[];
}

type Guardado = [alvo: object, chave: string, antes: PropertyDescriptor | undefined];
let guardados: Guardado[] = [];

function trocar(alvo: object, chave: string, valor: unknown) {
  guardados.push([alvo, chave, Object.getOwnPropertyDescriptor(alvo, chave)]);
  Object.defineProperty(alvo, chave, { configurable: true, writable: true, value: valor });
}
function devolverAJanela() {
  for (const [alvo, chave, antes] of guardados.reverse()) {
    if (antes) Object.defineProperty(alvo, chave, antes); else Reflect.deleteProperty(alvo, chave);
  }
  guardados = [];
}

/** '(max-width: 640px)', '(min-width: 1024px)', '(pointer: coarse)', juntas por "and"; outra pergunta é sempre não. */
function respondeAMidia(pergunta: string, largura: number, toque: boolean): boolean {
  return pergunta.split(/\band\b/).every(p => {
    const m = /\((max|min)-width:\s*([\d.]+)px\)/.exec(p);
    if (m) return m[1] === 'max' ? largura <= Number(m[2]) : largura >= Number(m[2]);
    return toque && /\((any-)?pointer:\s*coarse\)/.test(p);
  });
}

/** Tudo do zero: o relógio em AGORA_DE_TESTE (só o Date; os temporizadores são os de verdade), o repositório, a janela e os mocks. */
export function prepararTeste({ admin = false, largura = 1280, camera = false, toque = camera || largura <= 640, caixas, impressos, empresas }: OpcoesDoTeste = {}): void {
  devolverAJanela();
  vi.useFakeTimers({ toFake: ['Date'], now: AGORA_DE_TESTE });

  trocar(window, 'matchMedia', (q: string) => ({ media: q, matches: respondeAMidia(q, largura, toque), addEventListener: () => undefined, removeEventListener: () => undefined }));
  trocar(window, 'innerWidth', largura);
  if (camera) {
    // o que o leCodigoPelaCamera procura; sem o mock do leitor, a câmera fica "Abrindo…" para sempre
    trocar(window, 'BarcodeDetector', class { detect() { return Promise.resolve([]); } });
    trocar(navigator, 'mediaDevices', { getUserMedia: () => new Promise(() => undefined) });
  }

  estado.repo = criarArquivoFisicoMemoria(() => 'Savio', { caixas: caixas ?? caixasDeTeste(), impressos: impressos ?? impressosDeTeste(), empresas: empresas ?? EMPRESAS_DE_TESTE });
  // já lidos: a tela abre sem o "carregando"
  estado.repo.caixas();
  estado.repo.impressos();
  estado.admin = admin;
  estado.toast = vi.fn();
  estado.modal = vi.fn(async () => true);
  estado.aviso = vi.fn();
  estado.impresso = vi.fn();
  estado.leitor = null;
}

afterEach(() => { cleanup(); vi.useRealTimers(); devolverAJanela(); });

// ----------------------------------------------------------------------------------------------- montar

interface Visto { endereco: string; titulo: string; trilha: PedacoDaTrilha[]; navegar: (passos: number) => void; vm: ArquivoNovo | null }

const nadaVisto = (): Visto => ({ endereco: '', titulo: '', trilha: [], navegar: () => undefined, vm: null });

/** Anota o que a página pôs no endereço e no topo. */
function Espiao({ visto }: { visto: Visto }) {
  const { pathname, search } = useLocation();
  const titulo = useTituloDoTopo().texto;
  const trilha = useTrilhaDoTopo();
  const navegar = useNavigate();
  useLayoutEffect(() => {
    const pedidos = [...new URLSearchParams(search)].map(([k, v]) => k + '=' + v).join('&');
    Object.assign(visto, { endereco: pathname + (pedidos && '?' + pedidos), titulo, trilha, navegar: (passos: number) => void navegar(passos) });
  });
  return null;
}

/** A página é a do endereço, como no site: ir de Retirados para uma fileira troca a página. */
const usePagina = () => useLocation().pathname.split('/').pop() || 'caixas';

function PaginaInteira() { return <ArquivoFisicoNovo pagina={usePagina()} />; }

function SoAPeca({ peca, visto }: { peca: (vm: ArquivoNovo) => ReactNode; visto: Visto }) {
  const pagina = usePagina();
  const vm = useArquivoNovo(pagina === 'arquivar' || pagina === 'retirados' || pagina === 'devolucao' ? pagina : 'caixas');
  useLayoutEffect(() => { Object.assign(visto, { vm }); });
  return <section className="dp-painel af afn">{peca(vm)}</section>;
}

function montar(visto: Visto, endereco: string, pagina: string, conteudo: ReactNode) {
  if (!estado.repo) throw new Error('Chame prepararTeste() antes de montar (no beforeEach).');
  const tela = render(
    <MemoryRouter initialEntries={['/tarefas/arquivo-fisico/' + pagina + (endereco && !endereco.startsWith('?') ? '?' : '') + endereco]}>
      <TopoProvider>{conteudo}<Espiao visto={visto} /></TopoProvider>
    </MemoryRouter>,
  );
  return {
    ...tela,
    /** o caminho e os parâmetros já legíveis: '/tarefas/arquivo-fisico/caixas?local=Prateleira 1 · Fileira 1' */
    endereco: () => visto.endereco,
    /** o título que a página pôs no topo da casca ('' = o do menu) */
    titulo: () => visto.titulo,
    /** os rótulos da trilha que a página pôs no topo */
    trilha: () => visto.trilha.map(p => p.rotulo),
    /** o clique num pedaço da trilha */
    async clicarNaTrilha(rotulo: string) {
      const pedaco = visto.trilha.find(p => p.rotulo === rotulo);
      if (!pedaco?.onClick) throw new Error('A trilha não tem o link "' + rotulo + '".');
      await agir(pedaco.onClick);
    },
    /** o voltar do navegador */
    voltar: () => agir(() => visto.navegar(-1)),
  };
}

/** A página inteira. `endereco`: os parâmetros ('?local=Prateleira 1 · Fileira 1'); `pagina`: a do menu ('retirados'). */
export function montarPagina(endereco = '', pagina = 'caixas') {
  return montar(nadaVisto(), endereco, pagina, <PaginaInteira />);
}

/** Só a peça, com o ViewModel de verdade sobre os dados fixos: montarPeca(vm => <Fileira vm={vm} lugar={LUGAR} />, { endereco: '?local=…' }). */
export function montarPeca(peca: (vm: ArquivoNovo) => ReactNode, { endereco = '', pagina = 'caixas' }: { endereco?: string; pagina?: PaginaNova } = {}) {
  const visto = nadaVisto();
  return {
    ...montar(visto, endereco, pagina, <SoAPeca peca={peca} visto={visto} />),
    /** o ViewModel do último desenho: chamar de novo depois de cada ação */
    vm(): ArquivoNovo {
      if (!visto.vm) throw new Error('A peça não chegou a ser desenhada.');
      return visto.vm;
    },
  };
}

// ----------------------------------------------------------------------------------------------- agir

/** Faz e espera a tela assentar (o que grava é assíncrono): await agir(() => vm().verLista()). */
export async function agir(f: () => unknown): Promise<void> { await act(async () => { await f(); }); }

export const clicar = (el: Element): Promise<void> => agir(() => { fireEvent.click(el); });

/** A câmera leu estes códigos (com o mock do leitorDeCodigo); pausada ou fechada, é erro do teste. */
export async function lerQr(...codigos: string[]): Promise<void> {
  const { leitor } = estado;
  if (!leitor?.ativo) throw new Error(leitor ? 'A câmera está pausada.' : 'Não há câmera aberta (ou falta o mock do leitorDeCodigo).');
  await agir(() => leitor.achou(codigos));
}

/** A caixa como está gravada agora. */
export function caixaGravada(id: string): af.Caixa {
  const c = estado.repo.caixas().lista.find(x => x.id === id);
  if (!c) throw new Error('Não há a caixa ' + id + '.');
  return c;
}
