import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarEnvioPgdasMemoria, EMAIL_DO_TESTE, periodoIso, type ItemParaEnviar, type LotePgdas } from './envioPgdas';

// dados INVENTADOS (o repositório é público)
const item = (codigo: number): ItemParaEnviar => ({ codigo, empresa: 'EMPRESA FICTICIA ' + codigo, cnpj: '11.222.333/0001-81', periodo: '2026-09', nome: 'Resumo do Simples 09-2026.pdf', rascunho: true, pdf: new Uint8Array([37, 80, 68, 70, 45]) });

describe('o envio do relatório do PGDAS-D (exemplos)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a apuração do relatório vira AAAA-MM', () => {
    expect(periodoIso('09/2026')).toBe('2026-09');
    expect(periodoIso('2026-09')).toBe('');
  });

  it('o disparo anda sozinho e, em modo teste, só o e-mail do escritório recebe', async () => {
    const repo = criarEnvioPgdasMemoria();
    const vistos: (LotePgdas | null)[] = [];
    const id = await repo.enviar([item(58), item(77)], () => undefined);
    repo.acompanhar(id, l => vistos.push(l));
    expect(vistos.at(-1)?.status).toBe('disparar');
    await vi.advanceTimersByTimeAsync(2000);
    const fim = vistos.at(-1)!;
    expect(fim.status).toBe('disparado');
    expect(fim.resultados.map(r => [r.codigo, r.status, r.teste, r.para])).toEqual([[58, 'enviado', true, [EMAIL_DO_TESTE]], [77, 'enviado', true, [EMAIL_DO_TESTE]]]);
  });

  it('excluir o lote tira ele da tela', async () => {
    const repo = criarEnvioPgdasMemoria();
    const id = await repo.enviar([item(58)], () => undefined);
    const vistos: (LotePgdas | null)[] = [];
    repo.acompanhar(id, l => vistos.push(l));
    await repo.excluir(id);
    expect(vistos.at(-1)).toBeNull();
  });
});
