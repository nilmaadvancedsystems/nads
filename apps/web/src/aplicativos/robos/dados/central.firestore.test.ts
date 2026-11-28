// A Central dos robôs no banco, com um Firestore de mentira (vi.mock): no modo desenvolvedor (13/11/2026, a Central aberta
// dentro da Tarefas), nenhum comando chega ao robosComandos; só o 'assistir', que não muda nada (liga o espelho do log).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const falso = vi.hoisted(() => ({ gravados: [] as { caminho: string; dados: Record<string, unknown> }[] }));

vi.mock('firebase/firestore', () => {
  const ref = (base: { path: string }, ...seg: string[]) => ({ path: [base.path, ...seg].filter(Boolean).join('/') });
  return {
    doc: ref, collection: ref, query: (r: unknown) => r, where: () => null, orderBy: () => null, limit: () => null,
    onSnapshot: () => () => undefined,
    getDocs: async () => ({ docs: [] }),
    addDoc: async (r: { path: string }, dados: Record<string, unknown>) => {
      falso.gravados.push({ caminho: r.path, dados });
      return { id: 'cmd' + falso.gravados.length };
    },
    updateDoc: async (r: { path: string }, dados: Record<string, unknown>) => { falso.gravados.push({ caminho: r.path, dados }); },
  };
});
vi.mock('../../tarefas/dados/entregas.firestore', () => ({
  bancoDoEntregas: () => ({ path: '' }),
  contaDoEntregas: () => ({ uid: 'uid-vitor', email: 'vitor@exemplo.com' }),
}));

const { criarCentralFirestore } = await import('./central.firestore');

function comModoDev(ligado: boolean) {
  vi.stubGlobal('localStorage', { getItem: (k: string) => (ligado && k === 'nads-modo-desenvolvedor' ? '1' : null) });
  vi.stubGlobal('window', { dispatchEvent: () => true });
}

beforeEach(() => { falso.gravados.length = 0; });
afterEach(() => { vi.unstubAllGlobals(); });

describe('os comandos da Central', () => {
  it('desligado: o comando vai para o robosComandos', async () => {
    comModoDev(false);
    await expect(criarCentralFirestore().pedir({ robo: 'sieg', acao: 'reiniciar', porNome: 'Vitor' })).resolves.toBe('cmd1');
    expect(falso.gravados.map(g => [g.caminho, g.dados.acao])).toEqual([['robosComandos', 'reiniciar']]);
  });

  it('no modo desenvolvedor: o comando é recusado e nada é gravado', async () => {
    comModoDev(true);
    const central = criarCentralFirestore();
    await expect(central.pedir({ robo: 'sieg', acao: 'reiniciar', porNome: 'Vitor' })).rejects.toThrow('Modo desenvolvedor: nada foi enviado.');
    await expect(central.pedir({ robo: 'vigia', acao: 'rodar-agora', tarefa: 'ler-gmail', porNome: 'Vitor' })).rejects.toThrow('Modo desenvolvedor');
    expect(falso.gravados).toEqual([]);
  });

  it('no modo desenvolvedor, o assistir (só ver o log ao vivo) continua saindo', async () => {
    comModoDev(true);
    await criarCentralFirestore().pedir({ robo: 'sieg', acao: 'assistir', porNome: 'Vitor' });
    expect(falso.gravados.map(g => g.dados.acao)).toEqual(['assistir']);
  });
});

describe('a resposta do captcha das certidões (27/11/2026)', () => {
  it('grava só os três campos no próprio pedido', async () => {
    comModoDev(false);
    await criarCentralFirestore().responderCaptcha('certidoes', 'abc123', '  xY7k9 ');
    expect(falso.gravados).toHaveLength(1);
    expect(falso.gravados[0].caminho).toBe('pedidosCertidao/abc123');
    expect(Object.keys(falso.gravados[0].dados).sort()).toEqual(['captchaRespondidoEm', 'captchaRespondidoPor', 'captchaResposta']);
    expect([falso.gravados[0].dados.captchaResposta, falso.gravados[0].dados.captchaRespondidoPor]).toEqual(['xY7k9', 'vitor@exemplo.com']);
  });
  it('no modo desenvolvedor não grava; robô ou pedido estranho é recusado', async () => {
    comModoDev(true);
    await expect(criarCentralFirestore().responderCaptcha('certidoes', 'abc123', 'x')).rejects.toThrow();
    comModoDev(false);
    await expect(criarCentralFirestore().responderCaptcha('nfse', 'abc123', 'x')).rejects.toThrow(/desconhecido/);
    await expect(criarCentralFirestore().responderCaptcha('certidoes', '../x', 'x')).rejects.toThrow(/desconhecido/);
    expect(falso.gravados).toHaveLength(0);
  });
});

describe('a tela ao vivo do e-CAC (28/11/2026)', () => {
  it('o clique vai para os cliques do próprio pedido, nas medidas da tela do robô', async () => {
    comModoDev(false);
    await criarCentralFirestore().clicarAoVivo('pgdas', 'abc123', 640.4, 2000);
    expect(falso.gravados.map(g => g.caminho)).toEqual(['pedidosPgdas/abc123/cliques']);
    expect([falso.gravados[0].dados.x, falso.gravados[0].dados.y, falso.gravados[0].dados.por]).toEqual([640, 900, 'vitor@exemplo.com']);
    await expect(criarCentralFirestore().clicarAoVivo('pgdas', '../x', 1, 1)).rejects.toThrow(/desconhecido/);
  });
});
