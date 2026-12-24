// A consultoria vendida pelo chat (23/12/2026): o que a tela grava em config/whatsapp › consultoria tem de voltar igual no robô
// (robo/gerado/whatsapp.js, o mesmo código que a Sona roda), e a etiqueta "Consultoria marcada" só lê o resumo que ele escreve.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: o robô é CommonJS sem tipos (robo/ fica fora do app)
import roboImportado from '../../../../../../robo/gerado/whatsapp.js';
import { MAX_DA_CONSULTORIA, SEM_CONSULTORIA, consultoriaMarcada, consultoriaParaGravar, lerConsultoria, lerConsultoriaSalva, mudancasDaConsultoria, type OfertaDeConsultoria } from './consultoria';

const W = roboImportado as {
  SEM_CONSULTORIA: OfertaDeConsultoria;
  lerConsultoria(v: unknown): OfertaDeConsultoria;
  resumoDaConsultoria(c: Record<string, unknown>): string;
};
const OFERTA: OfertaDeConsultoria = { ativa: true, valor: 'R$ 350,00', duracao: '1 hora', formato: 'por vídeo ou aqui no escritório', pagamento: 'por Pix, na hora de confirmar o horário' };
const AGORA = '2026-12-23T20:00:00.000Z';

describe('a oferta em config/whatsapp › consultoria', () => {
  it('sem o campo (ou com lixo) vem desligada, como no robô', () => {
    expect(SEM_CONSULTORIA).toEqual(W.SEM_CONSULTORIA);
    for (const v of [null, undefined, 'x', 7, [], {}, { ativa: 'sim', valor: 350 }]) expect(lerConsultoria(v)).toEqual(W.lerConsultoria(v));
    expect(lerConsultoria(null)).toEqual({ ativa: false, valor: '', duracao: '', formato: '', pagamento: '' });
  });

  it('lê igual ao robô: os espaços a mais saem e cada texto tem o tamanho dele', () => {
    const sujo = { ativa: true, valor: '  R$   350,00 ', duracao: 'x'.repeat(60), formato: 'y'.repeat(100), pagamento: 'z'.repeat(200) };
    expect(lerConsultoria(sujo)).toEqual(W.lerConsultoria(sujo));
    expect(lerConsultoria(sujo).valor).toBe('R$ 350,00');
    expect(lerConsultoria(sujo).duracao).toHaveLength(MAX_DA_CONSULTORIA.duracao);
    expect(lerConsultoria(sujo).formato).toHaveLength(MAX_DA_CONSULTORIA.formato);
    expect(lerConsultoria(sujo).pagamento).toHaveLength(MAX_DA_CONSULTORIA.pagamento);
  });

  it('a tela grava só o campo consultoria, e o robô lê de volta o que a pessoa escreveu', () => {
    const gravado = consultoriaParaGravar(OFERTA, { nome: 'Vitor', uid: 'u1' }, AGORA);
    expect(Object.keys(gravado)).toEqual(['consultoria']);
    expect(W.lerConsultoria(gravado.consultoria)).toEqual(OFERTA);
    // quem gravou: o vínculo é o uid; o nome é só para mostrar
    expect(gravado.consultoria).toMatchObject({ atualizadoEm: AGORA, atualizadoPor: 'Vitor', atualizadoPorUid: 'u1' });
    expect(lerConsultoriaSalva(gravado.consultoria)).toEqual({ ...OFERTA, atualizadoEm: AGORA, atualizadoPor: 'Vitor' });
  });

  it('o valor vai como ele digitou: nada é formatado nem inventado', () => {
    for (const valor of ['350', 'a combinar', 'R$ 1.200 em 2x', '']) expect(W.lerConsultoria(consultoriaParaGravar({ ...OFERTA, valor }, { nome: 'Vitor', uid: 'u1' }, AGORA).consultoria).valor).toBe(valor);
  });

  it('o "de → para" traz só o que mudou', () => {
    expect(mudancasDaConsultoria(OFERTA, { ...OFERTA, valor: 'R$ 350,00 ' })).toEqual([]);
    expect(mudancasDaConsultoria(SEM_CONSULTORIA, OFERTA)).toEqual([
      'Consultoria pelo chat: desligada → ligada', 'Valor: vazio → R$ 350,00', 'Duração: vazio → 1 hora',
      'Formato: vazio → por vídeo ou aqui no escritório', 'Forma de pagamento: vazio → por Pix, na hora de confirmar o horário',
    ]);
    expect(mudancasDaConsultoria(OFERTA, { ...OFERTA, ativa: false, valor: '' })).toEqual(['Consultoria pelo chat: ligada → desligada', 'Valor: R$ 350,00 → vazio']);
  });
});

describe('a etiqueta Consultoria marcada', () => {
  const confirmada = { assinou: true, assinouEm: Date.parse('2026-12-23T18:00:00Z'), tema: 'Reforma tributária', nome: 'Ana', quando: 'sexta à tarde', valor: 'R$ 350,00' };
  it('aparece com o resumo que o robô escreve quando o cliente confirma por escrito', () => {
    expect(consultoriaMarcada([W.resumoDaConsultoria(confirmada)])).toBe(true);
    // sem o valor combinado e com outro item na frente, também
    expect(consultoriaMarcada(['Quer o balancete de 01/2026 a 11/2026', W.resumoDaConsultoria({ assinou: true, tema: 'Outro tema' })])).toBe(true);
  });

  it('quem só perguntou, quer marcar ou não quis ainda não marcou', () => {
    for (const c of [{}, { tema: 'Reforma tributária' }, { quer: true, quando: 'sexta', nome: 'Ana' }, { quer: false }]) expect(consultoriaMarcada([W.resumoDaConsultoria(c)])).toBe(false);
  });

  it('sem resumo, ou com outro assunto confirmado, não aparece', () => {
    expect(consultoriaMarcada([])).toBe(false);
    expect(consultoriaMarcada(undefined)).toBe(false);
    expect(consultoriaMarcada(['Confirmou por escrito o período do balancete'])).toBe(false);
    expect(consultoriaMarcada(['O cliente disse que confirmou por escrito a consultoria'])).toBe(false);
  });
});
