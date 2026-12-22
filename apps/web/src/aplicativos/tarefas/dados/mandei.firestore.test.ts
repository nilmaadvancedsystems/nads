// O pedido do link ao robô: com e-mail; só com WhatsApp (para vazio); sem os dois, nenhum pedido.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const gravados: { caminho: string; dados: Record<string, unknown> }[] = [];
let ids = 0;
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nome: string) => ({ nome }),
  doc: (a: { nome?: string }, col?: string, id?: string) => {
    const nome = a.nome || col || '', meu = id || nome + '-' + ++ids;
    return { id: meu, caminho: nome + '/' + meu };
  },
  setDoc: async (ref: { caminho: string }, dados: Record<string, unknown>) => { gravados.push({ caminho: ref.caminho, dados }); },
  runTransaction: async (_db: unknown, f: (tx: unknown) => unknown) => f({ get: async () => ({ data: () => ({ proximo: 3 }) }), set: () => undefined }),
  updateDoc: vi.fn(), onSnapshot: vi.fn(), limit: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn(),
  Timestamp: class { static fromDate(d: Date) { return d; } },
}));
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({}) }));
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarPedido: (f: unknown) => f, modoDesenvolvedor: () => false, EVENTO_BLOQUEADO: '', MENSAGEM_BLOQUEADO: '' }));
vi.mock('../../../comum/disjuntorDeGravacao', () => ({ travarPedido: (f: unknown) => f }));

const { criarMandeiFirestore } = await import('./mandei.firestore');

const criar = (email: string, whatsapp: string) => criarMandeiFirestore(() => 'CodigoDoLink123', () => null).criar({
  empresa: { nome: 'PADARIA', codigo: 1 }, para: { nome: '', email, whatsapp }, assunto: 'Extratos', mensagem: 'Manda', criadoPor: { nome: 'Ana' },
  origem: { titulo: 'Teste', rota: '' }, itens: [{ id: 'a', titulo: 'Extrato', opcoes: ['Outro (explico abaixo)'] }],
});
const pedido = () => gravados.find(g => g.caminho.startsWith('solicitacoesEmail/'));

describe('o pedido do link ao robô', () => {
  beforeEach(() => { gravados.length = 0; });

  it('só com WhatsApp: vai sem para, e o link fica com o emailId do pedido', async () => {
    const t = await criar('', '38999990000');
    expect(pedido()?.dados).toMatchObject({ tipo: 'mandei', status: 'pendente', para: '', link: 'CodigoDoLink123', ticket: t.id });
    expect('solicitacoesEmail/' + t.links[0].emailId).toBe(pedido()?.caminho);
  });

  it('com e-mail: para preenchido', async () => {
    await criar(' A@B.com ', '');
    expect(pedido()?.dados.para).toBe('a@b.com');
  });

  it('sem e-mail e sem WhatsApp: nenhum pedido', async () => {
    const t = await criar('', ' ');
    expect(pedido()).toBeUndefined();
    expect(t.links[0].emailId).toBeUndefined();
  });
});
