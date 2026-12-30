import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { conta, empresa, linha, nota } from '../__legado__/fixtures';
import { conferirConta } from './verificarConta';
import { nomePlanilhaVerificacao, planilhaVerificacao } from './verificarContaPlanilha';

describe('a planilha do Verificar por conta (22/10/2026)', () => {
  const COMPRA = 'Compra para comercialização';
  const e = empresa({
    contas: [conta('66005', 'Compras de Mercadorias')],
    entradas: [nota('1102', '6', 500, '100'), nota('1102', '6', 300, '101'), nota('1102', '6', 400, '200')],
    naturezaConta: { [COMPRA]: ['66005'] },
  });
  // a 101 falta; a 200 lançada duas vezes; uma linha sem nota a mais
  const r = conferirConta({ empresa: e, contas: [e.contas[0]], razaoPorConta: { 66005: [linha('100', 500), linha('200', 400), linha('200', 400), { txt: 'AJUSTE SEM NOTA', data: '20/07/2026', valor: 75, sinal: 1, contra: '' }] }, cfopGrupo: COMPRA, servTipo: null });
  const wb = XLSX.read(planilhaVerificacao(r, { empresa: 'EMPRESA DE TESTE LTDA', periodo: '01/07/2026 a 31/07/2026' }));
  const aba = (n: string) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, defval: '' });

  it('uma aba por assunto (só as que têm o que mostrar)', () => {
    expect(wb.SheetNames).toEqual(['Resumo', 'Faltando', 'Duplicadas', 'A mais']);
  });
  it('o resumo: a conta, o período, os totais e o que explica a diferença', () => {
    const res = aba('Resumo');
    const de = (rot: string) => res.find(l => l[0] === rot);
    expect(de('Conta contábil')?.[1]).toBe('66005 — Compras de Mercadorias');
    expect(de('Período')?.[1]).toBe('01/07/2026 a 31/07/2026');
    expect([de('Relatório da conta')?.[1], de('Notas fiscais')?.[1]]).toEqual([1375, 1200]);
    expect([de('Faltando na conta')?.slice(1), de('Duplicadas na conta')?.slice(1), de('A mais na conta')?.slice(1)]).toEqual([[300, 1], [400, 1], [75, 1]]);
  });
  it('faltando com a nota inteira; duplicadas com quantas vezes e o histórico; o total de cada aba', () => {
    const f = aba('Faltando');
    expect(f[0]).toEqual(['Data', 'Nota', 'Participante', 'Operação', 'CFOP', 'Exportado', 'Valor']);
    expect(f[1]).toEqual(['05/07/2026', '101', 'FORNECEDOR X LTDA', 'Entrada', '1102', '', 300]);
    expect(f[f.length - 1]).toEqual(['Total', '', '', '', '', '', 300]);
    const d = aba('Duplicadas');
    expect(d[1].slice(0, 2)).toEqual(['200', 2]);
    expect(String(d[1][6])).toContain('200');
    expect(d[1][7]).toBe(400);
    expect(nomePlanilhaVerificacao('EMPRESA DE TESTE LTDA', '66005')).toMatch(/^verificar-conta-.*-66005\.xlsx$/);
  });

  // 30/12/2026: a quantidade saía "1,00"
  it('a quantidade e as vezes saem inteiras; o valor, com centavos', () => {
    const f = XLSX.read(planilhaVerificacao(r, { empresa: 'EMPRESA DE TESTE LTDA', periodo: '' }), { cellNF: true });
    const linhaDe = aba('Resumo').findIndex(l => l[0] === 'Faltando na conta') + 1;
    expect([f.Sheets.Resumo['B' + linhaDe].z, f.Sheets.Resumo['C' + linhaDe].z]).toEqual(['#,##0.00', '#,##0']);
    expect([f.Sheets.Duplicadas.B2.z, f.Sheets.Duplicadas.H2.z]).toEqual(['#,##0', '#,##0.00']);
  });

  // 30/12/2026: a tela e o CSV já descontavam; a planilha mostrava 180 de ICMS que não explicava diferença nenhuma
  it('o ICMS-ST que completa a nota não entra no que explica a diferença', () => {
    const st = empresa({ contas: e.contas, entradas: [nota('1102', '6', 1000, '100'), nota('1102', '6', 500, '101')], naturezaConta: { [COMPRA]: ['66005'] } });
    const rst = conferirConta({ empresa: st, contas: [st.contas[0]], razaoPorConta: { 66005: [linha('100', 820), { txt: 'ICMS ST NF 100', data: '05/07/2026', valor: 180, sinal: 1, contra: '' }] }, cfopGrupo: COMPRA, servTipo: null });
    expect(rst.icmsNaNota).toBe(180);
    const l = XLSX.utils.sheet_to_json<unknown[]>(XLSX.read(planilhaVerificacao(rst, { empresa: 'EMPRESA DE TESTE LTDA', periodo: '' })).Sheets.Resumo, { header: 1, defval: '' });
    const valor = (rot: string) => l.find(x => x[0] === rot)?.[1];
    expect([valor('Diferença'), valor('Faltando na conta'), valor('ICMS'), valor('Sem explicação')]).toEqual([500, 500, 0, undefined]);
    expect(valor('ICMS que já faz parte das notas (fora da soma acima)')).toBe(180);
  });
});
