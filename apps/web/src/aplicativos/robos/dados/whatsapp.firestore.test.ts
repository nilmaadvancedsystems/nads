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
