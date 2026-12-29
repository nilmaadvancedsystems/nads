// O ouvinte das conversas que esperam (volta depois do erro, sem perder a lista) e a ação que ficou na fila.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Ouvinte = { chegou: (s: unknown) => void; erro: (e: unknown) => void; parar: ReturnType<typeof vi.fn> };
const ouvintes: Ouvinte[] = [];
const limit = vi.fn((n: number) => n);
vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(async () => ({ id: 'p1' })), setDoc: vi.fn(), updateDoc: vi.fn(), deleteDoc: vi.fn(), getDoc: vi.fn(), getDocs: vi.fn(),
  collection: vi.fn(), doc: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn(), serverTimestamp: vi.fn(), limit: (n: number) => limit(n),
  onSnapshot: (_q: unknown, chegou: Ouvinte['chegou'], erro: Ouvinte['erro']) => {
    const o = { chegou, erro, parar: vi.fn() };
    ouvintes.push(o);
    return o.parar;
  },
}));
vi.mock('../../tarefas/dados/entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => ({ uid: 'u1', email: 'a@b.com' }) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardarPedido: (f: unknown) => f }));
vi.mock('../../../comum/imitacao', () => ({ imitacaoAtual: () => null }));

const { criarWhatsappFirestore } = await import('./whatsapp.firestore');
const { doc, getDoc, setDoc } = await import('firebase/firestore');

beforeEach(() => { vi.useFakeTimers(); ouvintes.length = 0; limit.mockClear(); });
afterEach(() => { vi.useRealTimers(); });

describe('as conversas que esperam a pessoa', () => {
  it('no erro fica a última lista e volta a ouvir depois de alguns segundos; parado, não volta', async () => {
    const aoMudar = vi.fn();
    const parar = criarWhatsappFirestore().ouvirMinhas(null, aoMudar);
    expect(limit).toHaveBeenCalledWith(300);
    ouvintes[0].chegou({ docs: [] });
    ouvintes[0].erro(new Error('caiu'));
    expect(aoMudar).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ouvintes).toHaveLength(2);
    ouvintes[1].erro(new Error('caiu de novo'));
    parar();
    await vi.advanceTimersByTimeAsync(60000);
    expect(ouvintes).toHaveLength(2);
  });
});

describe('a ação na conversa', () => {
  it('sem resposta do robô em 1 minuto, devolve na fila', async () => {
    const res = criarWhatsappFirestore().agir('c1', { acao: 'aceitar' }, 'Ana');
    await vi.advanceTimersByTimeAsync(60000);
    await expect(res).resolves.toBe('na-fila');
  });

  it('o robô fez: feito', async () => {
    const res = criarWhatsappFirestore().agir('c1', { acao: 'aceitar' }, 'Ana');
    await vi.advanceTimersByTimeAsync(0);
    ouvintes[0].chegou({ data: () => ({ status: 'concluido' }) });
    await expect(res).resolves.toBe('feito');
  });
});

describe('config/whatsapp: as chaves e a consultoria no mesmo documento', () => {
  const OFERTA = { ativa: true, valor: 'R$ 350,00', duracao: '1 hora', formato: 'por vídeo', pagamento: 'por Pix' };
  beforeEach(() => { vi.mocked(setDoc).mockClear(); vi.mocked(doc).mockClear(); });

  it('a consultoria grava só o campo dela, com merge: as chaves ficam como estão', async () => {
    await criarWhatsappFirestore().gravarConsultoria(OFERTA, 'Vitor');
    expect(vi.mocked(doc).mock.calls[0].slice(1)).toEqual(['config', 'whatsapp']);
    const [, dados, opcoes] = vi.mocked(setDoc).mock.calls[0] as unknown as [unknown, { consultoria: Record<string, unknown> }, unknown];
    expect(Object.keys(dados)).toEqual(['consultoria']);
    expect(dados.consultoria).toMatchObject({ ...OFERTA, atualizadoPor: 'Vitor', atualizadoPorUid: 'u1' });
    expect(opcoes).toEqual({ merge: true });
  });

  it('as chaves também gravam com merge, sem levar nem apagar a consultoria', async () => {
    const { robos } = await import('@nads/core');
    await criarWhatsappFirestore().gravarChaves({ ...robos.CHAVES_DESLIGADAS, ia: true }, 'Vitor');
    const [, dados, opcoes] = vi.mocked(setDoc).mock.calls[0] as unknown as [unknown, Record<string, unknown>, unknown];
    expect(dados.ia).toBe(true);
    expect(dados).not.toHaveProperty('consultoria');
    expect(opcoes).toEqual({ merge: true });
  });

  it('lê a oferta do campo consultoria; sem o documento ou sem o campo, desligada', async () => {
    vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => true, data: () => ({ ia: true, consultoria: { ...OFERTA, atualizadoPor: 'Vitor', atualizadoEm: '2026-12-23T20:00:00.000Z' } }) } as never);
    await expect(criarWhatsappFirestore().consultoria()).resolves.toEqual({ ...OFERTA, atualizadoPor: 'Vitor', atualizadoEm: '2026-12-23T20:00:00.000Z' });
    vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => true, data: () => ({ ia: true }) } as never);
    await expect(criarWhatsappFirestore().consultoria()).resolves.toMatchObject({ ativa: false, valor: '' });
    vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => false, data: () => undefined } as never);
    await expect(criarWhatsappFirestore().consultoria()).resolves.toMatchObject({ ativa: false, valor: '' });
  });
});

describe('o telefone confiável da pessoa da Área do Cliente', () => {
  const pedido = { numero: '38999990000', nome: 'Maria', email: 'maria@x.com', empresas: [{ codigo: '1', nome: 'Padaria' }], doCadastro: [] };
  const guardado = (d: Record<string, unknown> | null) => vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => !!d, data: () => d ?? undefined } as never);
  beforeEach(() => { vi.mocked(setDoc).mockClear(); vi.mocked(doc).mockClear(); });

  it('grava o contato que a Sona lê, no documento do número, com o e-mail da pessoa', async () => {
    guardado(null);
    await criarWhatsappFirestore().confiarNoTelefone(pedido, 'Dono');
    expect(vi.mocked(doc).mock.calls.at(-1)!.slice(1)).toEqual(['solicitacoesEmail', 'whatsapp-contato-553899990000']);
    const [, dados, opcoes] = vi.mocked(setDoc).mock.calls[0] as unknown as [unknown, Record<string, unknown>, unknown];
    expect(dados).toMatchObject({ tipo: 'whatsapp-contato', numero: '5538999990000', emailDaPessoa: 'maria@x.com', empresas: pedido.empresas });
    expect(opcoes).toEqual({ merge: true });
  });

  it('número de outra pessoa: não grava nada', async () => {
    guardado({ numero: '5538999990000', nome: 'João', empresas: [], emailDaPessoa: 'joao@x.com' });
    await expect(criarWhatsappFirestore().confiarNoTelefone(pedido, 'Dono')).rejects.toThrow('já é de João');
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('editar o contato pela conversa não apaga de quem é o número', async () => {
    await criarWhatsappFirestore().salvarContato({ numero: '38999990000', nome: 'Maria', empresas: [] }, '', 'Ana');
    const [, dados, opcoes] = vi.mocked(setDoc).mock.calls[0] as unknown as [unknown, Record<string, unknown>, unknown];
    expect(dados).not.toHaveProperty('emailDaPessoa');
    expect(opcoes).toEqual({ merge: true });
  });
});
