// Os bugs da saída do Infinitus (17/12/2026): o documento longo no .xls do Alterdata e o nome da conta da partida na
// Simples Conferência sem plano.
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { planilhaDeImportacao } from '../extratudo/creditor/arquivos/gerar';
import { planilhaDaConferencia } from './regras/exportacao';
import type { LinhaDoRegistro } from './tipos';

const linha = (x: Partial<LinhaDoRegistro> = {}): LinhaDoRegistro => ({
  chave: 'k1', data: '2026-11-05', valor: -10500, historicoDoBanco: 'PAG BOLETO', historico: 'Pago Fornecedor Beta',
  codHistorico: '', documento: '', contaDoBanco: '11102', conta: '32016', nomeDaConta: 'Fornecedor Beta', origem: null,
  situacao: 'conciliada', ...x,
});

describe('X2: documento com mais de 15 dígitos no .xls do Alterdata', () => {
  it('vai como texto, sem perder dígitos', () => {
    const bytes = planilhaDeImportacao([{
      automatico: '', data: '05/11/2026', debito: '32016', credito: '11102', codHistorico: '12', historico: 'Pago',
      valor: 105, documento: '12345678901234567891',
    }]);
    const ws = XLSX.read(bytes, { type: 'array' }).Sheets.Importacao;
    const doc = ws[XLSX.utils.encode_cell({ r: 4, c: 9 })];
    expect(String(doc.v)).toBe('12345678901234567891');
    // até 15 dígitos continua número (contas, código do histórico)
    expect(ws[XLSX.utils.encode_cell({ r: 4, c: 1 })].v).toBe(32016);
    expect(ws[XLSX.utils.encode_cell({ r: 4, c: 5 })].v).toBe(12);
  });
});

describe('X3: Simples Conferência sem plano, conta da partida', () => {
  it('a linha do juros não leva o nome da conta do principal', () => {
    const l = linha({ valor: -11000, partidas: [{ tipo: 'juros', conta: '41201', valor: 500 }] });
    const wb = XLSX.read(planilhaDaConferencia([l], null), { type: 'array' });
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets.Conferencia, { header: 1, defval: '' });
    const doJuros = rows.filter(r => r[4] === 41201);
    expect(doJuros.length).toBe(1);
    expect(doJuros[0][6]).toBe('');
    const doPrincipal = rows.filter(r => r[4] === 32016);
    expect(doPrincipal[0][6]).toBe('Fornecedor Beta');
  });
});
