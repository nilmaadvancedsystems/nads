import { expect, it, vi } from 'vitest';

let ouvintes = 0;
const avisar = new Map<string, (d: Record<string, unknown>) => void>();
vi.mock('../aplicativos/tarefas/dados/importarNoAlterdata.firestore', () => ({
  gravarPedidoAlterdata: async () => 'x',
  ouvirPedidoAlterdata: (id: string, chegou: (d: Record<string, unknown>) => void) => { ouvintes++; avisar.set(id, chegou); return () => undefined; },
}));
import { acompanharImportacao } from './importarNoAlterdata';

const olhar = (id: string) => { const vistos: string[] = []; acompanharImportacao(id, i => vistos.push(i.status), () => undefined); return vistos; };

it('a importação pronta não é lida de novo; a que deu erro ou foi cancelada, sim (o mesmo pedido pode voltar à fila)', () => {
  for (const [id, status, leituras] of [['a', 'pronto', 1], ['b', 'erro', 2], ['c', 'cancelado', 2]] as const) {
    ouvintes = 0;
    const antes = olhar(id);
    avisar.get(id)!({ status: 'trabalhando' });
    avisar.get(id)!({ status });
    expect(antes).toEqual(['trabalhando', status]);
    const depois = olhar(id);
    expect(ouvintes).toBe(leituras);
    expect(depois).toEqual(status === 'pronto' ? ['pronto'] : []);
  }
});
