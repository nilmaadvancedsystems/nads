// Duas notas de pessoa física com o mesmo número e valor (28/12/2026): cada uma com a sua decisão. Tudo fictício.
import { describe, expect, it } from 'vitest';
import { idDaNota, montarMes, paraImportar, type BaseDoAlterdata, type DecisaoDaNota, type NotaDoAlterdata } from '.';

const nota = (x: Partial<NotaDoAlterdata>): NotaDoAlterdata => ({ e: 413, t: 'SERV', f: 'PF', n: '1', s: '', em: '2026-10-01', en: '2026-10-03', v: 1500, cf: '', d: '', c: '', k: 'sem lancamento', ...x });
const primeira = nota({}), segunda = nota({ em: '2026-10-18', en: '2026-10-20' });
const base: BaseDoAlterdata = { planos: { 413: '413' }, contas: [], historico: [], fornecedores: [], nomes: [] };
const mes = (notas: NotaDoAlterdata[], decisoes: Record<string, DecisaoDaNota>) => montarMes({ notas, anteriores: [], base, planilha: [], decisoes }).compras;
const id = idDaNota(primeira);

describe('o mesmo id em duas notas', () => {
  it('conferir uma não confere a outra, e a primeira guarda o id que já estava gravado', () => {
    // a ordem em que o robô manda não muda quem é quem
    const cs = mes([segunda, primeira], { [id]: { d: '100', c: '200', ok: true } });
    const [b, a] = cs;
    expect([a.id, a.situacao, a.debito]).toEqual([id, 'conferida', '100']);
    expect(b.id).not.toBe(id);
    expect([b.situacao, b.debito, b.credito]).toEqual(['revisar', '', '']);
    expect(paraImportar(cs, 413)).toHaveLength(1);
  });
  it('as que já saíram juntas na planilha não saem de novo', () => {
    const cs = mes([primeira, segunda], { [id]: { d: '100', c: '200', ok: true, saiu: '2026-10-25T12:00:00Z' } });
    expect(cs.map(c => c.situacao)).toEqual(['saiu', 'saiu']);
    expect(paraImportar(cs, 413)).toEqual([]);
  });
  it('a que entrou depois da planilha não é dada como enviada', () => {
    const cs = mes([primeira, segunda], { [id]: { d: '100', c: '200', ok: true, saiu: '2026-10-10T12:00:00Z' } });
    expect(cs.map(c => c.situacao)).toEqual(['saiu', 'revisar']);
  });
  it('até com a mesma data os ids ficam diferentes; sem colisão, o id é o de sempre', () => {
    expect(new Set(mes([primeira, { ...primeira }, { ...primeira }], {}).map(c => c.id)).size).toBe(3);
    expect(mes([segunda], {})[0].id).toBe(id);
  });
});
