import { describe, expect, it } from 'vitest';
import { arquivosJaEnviados } from './enviosDoDp';

// 28/12/2026: o registro do lote gravava arquivos: [], que valia como "levou todos"
describe('DP › Envios: o envio do lote conta só o que foi no lote', () => {
  const doMes = ['id-fgts', 'id-folha'];
  const lote = (x: object) => ({ status: 'enviado', origem: 'lote', arquivos: [] as string[], enviados: ['guia fgts.pdf'], ...x });

  it('com os ids do Drive: só eles', () => {
    expect(arquivosJaEnviados(doMes, [lote({ arquivos: ['id-fgts'] })])).toEqual({ enviados: 1, total: 2, completo: false });
  });
  it('o registro antigo (sem os ids): conta a quantidade que foi, não todos', () => {
    expect(arquivosJaEnviados(doMes, [lote({})])).toEqual({ enviados: 1, total: 2, completo: false });
  });
  it('o registro antigo que levou tanto quanto há na pasta continua enviado', () => {
    expect(arquivosJaEnviados(['id-fgts'], [lote({})]).completo).toBe(true);
    expect(arquivosJaEnviados(doMes, [lote({ enviados: ['a.pdf', 'b.pdf'] })]).completo).toBe(true);
  });
  it('dois lotes antigos com o mesmo arquivo não somam', () => {
    expect(arquivosJaEnviados(doMes, [lote({}), lote({})]).enviados).toBe(1);
  });
  it('nada salvo no Drive: nenhum da pasta conta', () => {
    expect(arquivosJaEnviados(['id-folha'], [lote({ salvosNoDrive: 0 })])).toEqual({ enviados: 0, total: 1, completo: false });
  });
  it('o pedido da tela sem arquivos continua levando todos', () => {
    expect(arquivosJaEnviados(doMes, [{ status: 'enviado', arquivos: [] }]).completo).toBe(true);
  });
});
