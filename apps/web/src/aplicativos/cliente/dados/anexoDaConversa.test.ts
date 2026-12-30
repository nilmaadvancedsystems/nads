// Qual documento é o do anexo da resposta: só o nome não basta (30/12/2026). Dados inventados.
import { describe, expect, it } from 'vitest';
import { documentoDoAnexo } from './anexoDaConversa';
import type { DocumentoDoCliente } from './areaCliente';

const doc = (id: string, nome: string, area: DocumentoDoCliente['area'], enviadoEm: string, mais: Partial<DocumentoDoCliente> = {}): DocumentoDoCliente =>
  ({ id, nome, area, enviadoEm, descricao: '', competencia: '', novo: false, formato: 'PDF', ...mais });
const EM = '2026-12-10T14:00:00.000Z';
const duvida = { tipo: 'duvida', titulo: 'Preciso de um relatório' } as const;

describe('o documento do anexo', () => {
  it('dois com o mesmo nome: o publicado junto da resposta, qualquer que seja a ordem', () => {
    const contabil = doc('esc-9101-contabil-relatorio-pdf-a', 'Relatorio.pdf', 'contabil', '2026-03-05T12:00:00.000Z');
    const fiscal = doc('esc-9101-fiscal-relatorio-pdf-b', 'Relatorio.pdf', 'fiscal', '2026-12-10T13:59:00.000Z');
    expect(documentoDoAnexo([contabil, fiscal], duvida, 'Relatorio.pdf', EM)).toEqual({ doc: fiscal, conferir: false });
    expect(documentoDoAnexo([fiscal, contabil], duvida, 'Relatorio.pdf', '2026-03-05T12:01:00.000Z')?.doc).toBe(contabil);
  });
  it('nenhum da hora (já estava no Drive): o da área do pedido, e não o de data mais perto', () => {
    const dp = doc('esc-9101-dp-ficha-pdf-a', 'Ficha.pdf', 'dp', '2026-01-05T12:00:00.000Z');
    const outro = doc('esc-9101-fiscal-ficha-pdf-b', 'Ficha.pdf', 'fiscal', '2026-11-05T12:00:00.000Z');
    expect(documentoDoAnexo([outro, dp], { tipo: 'ferias', titulo: 'Férias' }, 'Ficha.pdf', EM)?.doc).toBe(dp);
    expect(documentoDoAnexo([dp, outro], duvida, 'Ficha.pdf', EM)?.doc).toBe(outro);
  });
  it('o arquivo do ano novo com o mesmo nome não é o da resposta do ano passado', () => {
    const de26 = doc('esc-9101-fiscal-cnd-pdf-a', 'CND.pdf', 'fiscal', '2026-03-05T12:00:00.000Z');
    const de27 = doc('esc-9101-2027-societario-cnd-pdf-b', 'CND.pdf', 'societario', '2027-01-04T12:00:00.000Z');
    expect(documentoDoAnexo([de27, de26], duvida, 'CND.pdf', EM)?.doc).toBe(de26);
    expect(documentoDoAnexo([de26, de27], duvida, 'CND.pdf', '2027-01-04T12:01:00.000Z')?.doc).toBe(de27);
  });
  it('no mesmo ano, o arquivo que mudou depois da resposta continua sendo o da área do pedido', () => {
    const fiscal = doc('esc-9101-fiscal-relatorio-pdf-a', 'Relatorio.pdf', 'fiscal', '2026-12-20T12:00:00.000Z');
    const outro = doc('esc-9101-dp-relatorio-pdf-b', 'Relatorio.pdf', 'dp', '2026-11-05T12:00:00.000Z');
    expect(documentoDoAnexo([outro, fiscal], { tipo: 'duvida', titulo: 'Guia nova (segunda via)' }, 'Relatorio.pdf', EM)?.doc).toBe(fiscal);
  });
  it('um só, mesmo com data antiga ou sem data: baixa como sempre', () => {
    const cnd = doc('esc-9101-cnd-pdf-a', 'Relação das notas.pdf', 'societario', '2026-01-05T12:00:00.000Z');
    expect(documentoDoAnexo([cnd], duvida, cnd.nome, EM)).toEqual({ doc: cnd, conferir: false });
    expect(documentoDoAnexo([{ ...cnd, enviadoEm: '' }], duvida, cnd.nome, EM)?.conferir).toBe(false);
  });
  it('guia: o documento antigo com o mesmo nome não baixa sem perguntar', () => {
    const das = doc('esc-9101-fiscal-das-pdf-a', 'DAS.pdf', 'fiscal', '2026-02-05T12:00:00.000Z');
    expect(documentoDoAnexo([das], duvida, 'DAS.pdf', EM)?.conferir).toBe(true);
    expect(documentoDoAnexo([{ ...das, nome: 'novembro.pdf' }], { tipo: 'documento', titulo: 'Guia nova (segunda via)' }, 'novembro.pdf', EM)?.conferir).toBe(true);
    expect(documentoDoAnexo([{ ...das, enviadoEm: EM }], duvida, 'DAS.pdf', EM)?.conferir).toBe(false);
  });
  it('o que o cliente mandou não serve; sem nenhum, null', () => {
    expect(documentoDoAnexo([doc('env-1', 'DAS.pdf', 'fiscal', EM, { pasta: 'enviados' })], duvida, 'DAS.pdf', EM)).toBeNull();
    expect(documentoDoAnexo([], duvida, 'DAS.pdf', EM)).toBeNull();
  });
});
