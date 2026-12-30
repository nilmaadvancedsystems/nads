// @vitest-environment jsdom
// Subir de novo os mesmos PDFs não põe o boleto em dobro, e a falha no meio diz quantos entraram.
import { act, cleanup, renderHook } from '@testing-library/react';
import { financeiro } from '@nads/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLoteDeBoletos } from './useLoteDeBoletos';

const LINHA = '00190000090123456789701234567897512340000015075';
const { toast, modal, cena, repo, textos } = vi.hoisted(() => ({
  toast: vi.fn(), modal: vi.fn(async (_j: unknown): Promise<boolean> => true), cena: { contratos: [] as unknown[], diretor: false }, textos: { ler: (_b: Uint8Array): string => '' },
  repo: {
    exemplos: false, pdfInteiro: async (id: string) => id !== 'semPdf', lista: [] as unknown[], adicionar: vi.fn(), excluirVarios: vi.fn(), emailsDoContrato: async () => [],
    boletos: () => ({ carregada: true, erro: '', lista: repo.lista }), whatsappLigado: () => ({ carregado: true, ligado: false, liberado: false }),
  } as Record<string, unknown> & { lista: unknown[]; adicionar: ReturnType<typeof vi.fn>; excluirVarios: ReturnType<typeof vi.fn> },
}));
const VAZIA = { carregada: true, erro: '', lista: [] };
vi.mock('@nads/ui', () => ({ useRetorno: () => ({ toast, modal }) }));
vi.mock('../../casca/operador', () => ({ useOperador: () => ({ operador: { nome: 'Ana' } }) }));
vi.mock('../../casca/navegacao', () => ({ temNivelDiretor: () => cena.diretor }));
vi.mock('../../dados/repo', () => ({ useBoletos: () => repo, useHonorarios: () => ({ contratos: () => ({ ...VAZIA, lista: cena.contratos }), recebimentos: () => VAZIA }) }));
vi.mock('../../dados/fonte', () => ({ dadosDaEmpresaNoEntregas: async () => new Map(), empresasNovas: () => [], repoDoCadastro: () => ({ todos: () => ({ porId: new Map() }) }) }));
vi.mock('./EscolhaDaViaDoBoleto', () => ({ EscolhaDaViaDoBoleto: () => null }));
vi.mock('./useJanelaDaContaAPagar', () => ({ textoDoPdf: async (b: Uint8Array) => textos.ler(b) }));

const arquivo = (nome: string, conteudo: string) => ({ name: nome, arrayBuffer: async () => new TextEncoder().encode(conteudo).buffer }) as unknown as File;
const guardado = (mais: Partial<financeiro.BoletoDoLote> = {}): financeiro.BoletoDoLote => ({
  id: 'b1', competencia: '2026-11', arquivo: 'antigo.pdf', contratoId: '', achadoPor: '', linha: LINHA, valor: 150.75, vencimento: null, destinatarios: [], ...mais,
});
const subir = async (arquivos: File[]) => {
  const { result } = renderHook(() => useLoteDeBoletos());
  await act(() => result.current.subir(arquivos));
};
const subidos = () => (repo.adicionar.mock.calls[0]?.[0] as { arquivo: string }[] | undefined)?.map(b => b.arquivo) ?? [];

beforeEach(() => { toast.mockClear(); repo.lista = []; repo.adicionar.mockReset(); repo.excluirVarios.mockReset(); textos.ler = b => new TextDecoder().decode(b); });
afterEach(() => { cleanup(); });

it('o boleto que já está no lote é pulado e avisado; o sem linha digitável sobe', async () => {
  repo.lista = [guardado()];
  await subir([arquivo('mesmo.pdf', LINHA), arquivo('foto.pdf', '')]);
  expect(subidos()).toEqual(['foto.pdf']);
  expect(toast).toHaveBeenLastCalledWith(expect.stringContaining('; 1 já estava no lote.'));
});

it('só repetidos: nada é gravado', async () => {
  repo.lista = [guardado()];
  await subir([arquivo('mesmo.pdf', LINHA)]);
  expect(repo.adicionar).not.toHaveBeenCalled();
  expect(toast).toHaveBeenLastCalledWith('Nenhum boleto novo: 1 já estava no lote.');
});

it('o já enviado e o que saiu do lote podem subir de novo; o mesmo arquivo duas vezes, não', async () => {
  repo.lista = [guardado({ envio: { status: 'enviado', para: [], em: '', por: '' } }), guardado({ id: 'b2', fora: true })];
  await subir([arquivo('um.pdf', LINHA), arquivo('um (1).pdf', LINHA)]);
  expect(subidos()).toEqual(['um.pdf']);
});

it('a falha no meio diz quantos entraram e até qual', async () => {
  repo.adicionar.mockImplementation(async (_n: unknown, andamento: (f: number, t: number) => void) => { andamento(1, 3); andamento(2, 3); throw new Error('Gravação pausada.'); });
  await subir(['a.pdf', 'b.pdf', 'c.pdf'].map(n => arquivo(n, '')));
  expect(toast).toHaveBeenLastCalledWith('Entraram 2 de 3 boletos, até b.pdf. Gravação pausada.');
});

it('excluir os marcados vai de uma vez e diz o que ficou, com o motivo', async () => {
  repo.lista = [guardado(), guardado({ id: 'b2' })];
  repo.excluirVarios.mockResolvedValue({ feitos: 1, erro: 'Gravação pausada.' });
  const { result } = renderHook(() => useLoteDeBoletos());
  act(() => result.current.marcarTodas(true));
  await act(() => result.current.excluirMarcados());
  expect(repo.excluirVarios).toHaveBeenCalledTimes(1);
  expect(toast).toHaveBeenLastCalledWith('1 boleto excluído; 1 não saiu. Gravação pausada.');
});

it('o que deu erro ou ficou sem o PDF inteiro pode subir de novo, para consertar', async () => {
  for (const antigo of [guardado({ envio: { status: 'erro', para: [], em: '', por: '' } }), guardado({ id: 'semPdf' })]) {
    repo.adicionar.mockReset();
    repo.lista = [antigo];
    await subir([arquivo('mesmo.pdf', LINHA)]);
    expect(subidos()).toEqual(['mesmo.pdf']);
  }
});

// 30/12/2026: só pelo WhatsApp, o cliente sem o telefone ia para a fila e voltava com erro; agora a janela diz antes
describe('o disparo pelo WhatsApp', () => {
  const contrato = (id: string, codigo: string, nome: string) => ({ id, clienteId: '', codigo, nome, cnpj: '', valor: 0, ativo: true, criadoEm: '', criadoPor: '' });
  const doCliente = (id: string, contratoId: string) => guardado({ id, contratoId, vencimento: '2099-01-10', destinatarios: ['a@exemplo.com.br'] });
  const disparar = vi.fn(async (_b: { id: string }[], _v: string) => undefined);
  let semWhatsapp: string[] = [];
  /** a pessoa escolhe a via e confirma */
  const escolher = (via: string) => modal.mockImplementation(async j => {
    const { props } = (j as { corpo: { props: { semWhatsapp: string[]; aoMudar: (v: string) => void } } }).corpo;
    semWhatsapp = props.semWhatsapp;
    props.aoMudar(via);
    return true;
  });
  const pedir = async () => { const { result } = renderHook(() => useLoteDeBoletos()); await act(() => result.current.disparar()); };
  const mandados = () => disparar.mock.calls.map(([bs, via]) => [bs.map(b => b.id), via]);
  const whatsapps: Record<string, string | null> = { h1: '5538999990001', h2: '', h3: null };
  beforeEach(() => {
    disparar.mockClear();
    cena.diretor = true;
    cena.contratos = [contrato('h1', '901', 'Alfa'), contrato('h2', '902', 'Beta'), contrato('h3', '903', 'Gama')];
    Object.assign(repo, { disparar, whatsappLigado: () => ({ carregado: true, ligado: true, liberado: false }), whatsappDoContrato: async (c: { id: string }) => whatsapps[c.id] });
  });

  it('diz quem está sem WhatsApp; esse fica de fora, e o que não deu para conferir vai', async () => {
    repo.lista = [doCliente('b1', 'h1'), doCliente('b2', 'h2'), doCliente('b3', 'h3')];
    escolher('whatsapp');
    await pedir();
    expect(semWhatsapp).toEqual(['Beta']);
    expect(mandados()).toEqual([[['b1', 'b3'], 'whatsapp']]);
    expect(toast).toHaveBeenLastCalledWith('1 boleto não foi: sem WhatsApp no cadastro (Empresas › Contato).');
  });

  it('nos dois, o sem WhatsApp vai pelo e-mail', async () => {
    repo.lista = [doCliente('b1', 'h1'), doCliente('b2', 'h2')];
    escolher('ambos');
    await pedir();
    expect(semWhatsapp).toEqual(['Beta']);
    expect(mandados()).toEqual([[['b1', 'b2'], 'ambos']]);
  });

  it('só com quem está sem WhatsApp, nada vai para a fila', async () => {
    repo.lista = [doCliente('b2', 'h2')];
    escolher('whatsapp');
    await pedir();
    expect(disparar).not.toHaveBeenCalled();
    expect(toast).toHaveBeenLastCalledWith('Beta está sem WhatsApp no cadastro (Empresas › Contato): nada foi enviado.');
  });
});
