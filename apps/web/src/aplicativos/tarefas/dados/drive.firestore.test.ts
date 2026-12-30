// O envio ao Claudio Secretário pelo banco, com um Firestore de mentira (vi.mock). 30/12/2026 (o Vitor: "para caber tbm uns
// 200mb"): o arquivo de 200 MB sobe lido aos pedaços, sem nunca ficar inteiro na memória, no ritmo que o disjuntor de gravação
// aceita. O conteúdo é o mesmo do teste do robô (robo/teste-envio-grande.js) e a conta do md5 dos pedaços gravados dá o mesmo
// número de lá: o que a tela manda é o que o robô entrega ao Drive.
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { entregas as e } from '@nads/core';

interface Gravado { caminho: string; dados: Record<string, unknown> }
const falso = vi.hoisted(() => ({
  gravar: (async () => undefined) as (g: { caminho: string; dados: Record<string, unknown> }) => Promise<void>,
  atualizados: [] as { caminho: string; dados: Record<string, unknown> }[],
}));

vi.mock('firebase/firestore', () => {
  const ref = (base: { path: string }, ...seg: string[]) => ({ path: [base.path, ...(seg.length ? seg : ['envioNovo'])].filter(Boolean).join('/') });
  return {
    doc: ref, collection: (base: { path: string }, ...seg: string[]) => ({ path: [base.path, ...seg].filter(Boolean).join('/') }),
    query: (r: unknown) => r, where: () => null,
    onSnapshot: () => () => undefined,
    getDoc: async () => ({ data: () => ({}) }), getDocs: async () => ({ docs: [] }),
    addDoc: async () => ({ id: 'x' }),
    Bytes: { fromUint8Array: (u: Uint8Array) => ({ bytes: u }) },
    setDoc: (r: { path: string }, dados: Record<string, unknown>) => falso.gravar({ caminho: r.path, dados }),
    updateDoc: async (r: { path: string }, dados: Record<string, unknown>) => { falso.atualizados.push({ caminho: r.path, dados }); },
  };
});
vi.mock('./entregas.firestore', () => ({ bancoDoEntregas: () => ({ path: '' }) }));
// sem a trava do modo desenvolvedor nem o disjuntor: aqui o que se confere é o envio
vi.mock('../../../comum/modoDesenvolvedor', () => ({ guardar: (f: unknown) => f, guardarPedido: (f: unknown) => f }));

const { criarDriveFirestore } = await import('./drive.firestore');

const PARTE = 900 * 1024;
const MB = 1024 * 1024;
/** O md5 do arquivo de 200 MB de mentira, o mesmo do robo/teste-envio-grande.js (md5Esperado(200 MB)). */
const MD5_DOS_200_MB = '3d78175d296fb22e277cd62b0f8263ac';

/** O arquivo de mentira: cada pedaço de 900 KB cheio do próprio número, que também vai nos 4 primeiros bytes. Nunca fica guardado. */
function arquivoDeMentira(tamanho: number, lidos: { maior: number }): e.ArquivoAosPedacos {
  return {
    nome: 'backup: dezembro.zip', tamanho,
    ler: async (inicio, fim) => {
      lidos.maior = Math.max(lidos.maior, fim - inicio);
      const b = new Uint8Array(fim - inicio);
      for (let de = inicio; de < fim;) {
        const n = Math.floor(de / PARTE);
        const ate = Math.min(fim, (n + 1) * PARTE);
        b.fill(n % 251, de - inicio, ate - inicio);
        // os 4 primeiros bytes do pedaço: o número dele
        for (let k = 0; k < 4; k++) { const pos = n * PARTE + k; if (pos >= de && pos < ate) b[pos - inicio] = (n >>> (8 * k)) & 255; }
        de = ate;
      }
      return b;
    },
  };
}

const quem = () => ({ nome: 'Vitor', uid: 'u1', email: 'vitor@exemplo.com' });
const destino = { competencia: '2026-12', cliente: ' 58 - TORNEARIA ', codigo: '58' };

beforeEach(() => { falso.atualizados.length = 0; });
afterEach(() => { vi.restoreAllMocks(); });

describe('o envio ao Claudio Secretário pelo banco', () => {
  it('200 MB: sobe em 228 pedaços lidos um a um, dois a caminho de cada vez, e só então vira pendente', async () => {
    // o relógio anda 200 ms a cada olhada: o ritmo (6 por segundo) nunca precisa esperar
    let agora = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (agora += 200));
    const md5 = createHash('md5');
    const espera = new Map<number, Uint8Array>();
    let proximo = 0, aCaminho = 0, maisACaminho = 0, bytes = 0;
    let envio: Gravado | null = null;
    falso.gravar = async g => {
      if (!g.caminho.includes('/partes/')) { envio = g; return; }
      maisACaminho = Math.max(maisACaminho, ++aCaminho);
      await new Promise(ok => setImmediate(ok));   // a rede
      const n = Number(g.caminho.split('/').pop());
      espera.set(n, (g.dados.dados as { bytes: Uint8Array }).bytes);
      // a conta segue a ordem dos pedaços (chegam fora de ordem por um, no máximo)
      for (let p = espera.get(proximo); p; p = espera.get(proximo)) { md5.update(p); bytes += p.length; espera.delete(proximo++); }
      aCaminho--;
    };
    const lidos = { maior: 0 };
    const andamento: e.AndamentoDoEnvio[] = [];
    const fim = new Promise<void>((ok, falha) => {
      criarDriveFirestore(quem).enviar(arquivoDeMentira(200 * MB, lidos), destino, a => {
        andamento.push(a);
        if (a.status === 'erro') falha(new Error(a.erro));
        if (a.status === 'enviando' && a.enviadas === a.partes) setTimeout(ok, 0);
      });
    });
    await fim;
    expect(envio!.caminho).toBe('enviosSecretario/envioNovo');
    expect(envio!.dados).toMatchObject({ status: 'enviando', nome: 'backup_ dezembro.zip', tamanho: 200 * MB, partes: 228, competencia: '2026-12', cliente: '58 - TORNEARIA', codigo: '58', criadoPor: 'Vitor', criadoPorUid: 'u1' });
    // inteiro, na ordem, com o mesmo conteúdo que o teste do robô espera receber
    expect([proximo, bytes, espera.size]).toEqual([228, 200 * MB, 0]);
    expect(md5.digest('hex')).toBe(MD5_DOS_200_MB);
    // nunca leu mais que um pedaço de cada vez, nem teve mais de dois a caminho
    expect(lidos.maior).toBe(PARTE);
    expect(maisACaminho).toBe(2);
    // o andamento sobe de 1 em 1 até 228 e o "subi tudo" vem depois
    expect(andamento.map(a => a.enviadas)).toEqual(Array.from({ length: 228 }, (_, i) => i + 1));
    expect(falso.atualizados).toEqual([{ caminho: 'enviosSecretario/envioNovo', dados: { status: 'pendente' } }]);
  }, 120_000);

  it('o ritmo: nunca mais de 6 pedaços no mesmo segundo (o disjuntor para a aba acima de 600 gravações por minuto)', async () => {
    const largadas: number[] = [];
    falso.gravar = async g => { if (g.caminho.includes('/partes/')) largadas.push(performance.now()); };
    await new Promise<void>((ok, falha) => {
      criarDriveFirestore(quem).enviar({ nome: 'a.bin', bytes: new Uint8Array(13 * PARTE) }, destino, a => {
        if (a.status === 'erro') falha(new Error(a.erro));
        if (a.status === 'enviando' && a.enviadas === a.partes) setTimeout(ok, 0);
      });
    });
    expect(largadas.length).toBe(13);
    // 13 pedaços com a rede instantânea: 6, espera 1 s, 6, espera 1 s, 1
    for (let i = 6; i < largadas.length; i++) expect(largadas[i] - largadas[i - 6]).toBeGreaterThanOrEqual(990);
  }, 20_000);

  it('um pedaço recusado: o envio para e a pessoa vê o erro (não vira pendente)', async () => {
    let agora = 5_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (agora += 200));
    let gravados = 0;
    falso.gravar = async g => { if (g.caminho.endsWith('/partes/3')) throw new Error('sem permissão'); if (g.caminho.includes('/partes/')) gravados++; };
    const erro = await new Promise<string>(ok => {
      criarDriveFirestore(quem).enviar({ nome: 'a.bin', bytes: new Uint8Array(10 * PARTE) }, destino, a => { if (a.status === 'erro') ok(a.erro || ''); });
    });
    expect(erro).toBe('sem permissão');
    expect(gravados).toBeLessThan(6);
    expect(falso.atualizados).toEqual([]);
  });
});
