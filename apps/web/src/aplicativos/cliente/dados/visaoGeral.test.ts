import { formatos, type areaCliente as ac } from '@nads/core';
import { describe, expect, it } from 'vitest';
import { areaComoNoBanco, areaDeExemplo } from './areaCliente.memoria';
import { atividadeRecente, guiasDoMomento, linhaDoResumo, pendenciasDoCliente, proximasGuias, proximosDoCliente, quandoFoi, rotuloDoTotal, vereditoDoMes } from './visaoGeral';

const hoje = new Date(2026, 9, 17, 10, 0);
const guia = (id: string, tipo: ac.TipoDeGuia, vencimento: string, temPdf = true): ac.GuiaDoCliente =>
  ({ id, tipo, competencia: '2026-09', vencimento, valor: 100, situacao: 'a vencer', temPdf });
const vazio = { guias: [], chamados: [], certificado: null, avisos: [] };

describe('guiasDoMomento', () => {
  it('só as que vencem neste mês ou depois: as dos meses passados (o espelho traz 12 meses de FGTS) ficam de fora', () => {
    const gs = [guia('ago', 'FGTS', '20/08/2026'), guia('set', 'FGTS', '18/09/2026'), guia('out', 'FGTS', '20/10/2026'), guia('das', 'DAS', '12/10/2026'), guia('nov', 'FGTS', '20/11/2026')];
    expect(guiasDoMomento(gs, hoje).map(g => [g.id, g.situacao])).toEqual([['das', 'vencida'], ['out', 'a vencer'], ['nov', 'a vencer']]);
  });
});

describe('pendenciasDoCliente e vereditoDoMes', () => {
  it('sem nada: tudo em dia, com a próxima guia', () => {
    const p = pendenciasDoCliente({ ...vazio, guias: [guia('out', 'FGTS', '20/10/2026')] }, hoje);
    expect(p).toEqual([]);
    expect(vereditoDoMes(p, guiasDoMomento([guia('out', 'FGTS', '20/10/2026')], hoje))).toEqual({ tom: 'ok', titulo: 'Tudo em dia', texto: 'Nada pendente com você. A próxima guia, do FGTS, vence em 20/10.' });
    expect(vereditoDoMes([], []).texto).toBe('Nada pendente com você.');
  });
  it('a guia vencida pede uma nova; a de hoje baixa; a resposta do escritório abre o chamado', () => {
    const p = pendenciasDoCliente({
      ...vazio,
      guias: [guia('das', 'DAS', '12/10/2026'), guia('fgts', 'FGTS', '17/10/2026'), guia('velha', 'FGTS', '18/09/2026')],
      chamados: [
        { id: 'c1', tipo: 'documento', titulo: 'Certidão', situacao: 'respondido', mensagens: [] },
        { id: 'c2', tipo: 'duvida', titulo: 'Outra', situacao: 'em andamento', mensagens: [] },
      ],
    }, hoje);
    expect(p.map(x => [x.id, x.tom, x.rotulo])).toEqual([['g-das', 'bad', 'Pedir guia nova'], ['g-fgts', 'warn', 'Baixar guia'], ['c-c1', 'warn', 'Ver resposta']]);
    expect(p[0].titulo).toBe('O DAS venceu em 12/10');
    // (16/11/2026, "muita informação") a linha curta da Visão geral: o título e o detalhe
    expect(p.map(x => x.detalhe)).toEqual([formatos.reais(100), formatos.reais(100), 'Certidão']);
    expect(p[0].acao).toEqual({ tipo: 'pedir-guia', titulo: 'Guia nova do DAS (competência 09/2026)' });
    expect(p[1].acao).toEqual({ tipo: 'baixar-guia', guia: 'fgts' });
    expect(vereditoDoMes(p, [])).toEqual({ tom: 'bad', titulo: 'Você tem 3 pendências', texto: '1 guia vencida, 1 guia vence hoje e 1 resposta do escritório.' });
  });
  it('os tickets do Mandei (11/11/2026): o pedido com o que falta e o prazo; vence hoje, em vermelho', () => {
    const p = pendenciasDoCliente({
      ...vazio,
      tickets: [
        { codigo: 'ABC', numero: '#0003', assunto: 'Extratos de 09/2026', validoAte: new Date(2026, 9, 17, 23, 59).toISOString(), total: 3, faltam: 3, refazer: 0 },
        { codigo: 'DEF', numero: '#0004', assunto: 'Saldos em aberto — 09/2026', validoAte: new Date(2026, 9, 21, 23, 59).toISOString(), total: 4, faltam: 1, refazer: 1 },
      ],
    }, hoje);
    expect(p.map(x => [x.origem, x.tom, x.rotulo, x.texto])).toEqual([
      ['ticket', 'bad', 'Responder', '3 perguntas. Responda até hoje.'],
      ['ticket', 'warn', 'Continuar', 'O escritório pediu para rever 1 resposta. Responda até 21/10.'],
    ]);
    expect(p[0].titulo).toBe('O escritório pediu: Extratos de 09/2026');
    expect(p.map(x => x.detalhe)).toEqual(['até hoje', 'até 21/10']);
    expect(p[0].acao).toEqual({ tipo: 'abrir-ticket', codigo: 'ABC' });
    expect(vereditoDoMes(p, []).texto).toBe('2 pedidos do escritório para responder.');
  });
  it('uma só: o veredito é ela', () => {
    const p = pendenciasDoCliente({ ...vazio, chamados: [{ id: 'c1', tipo: 'documento', titulo: 'Certidão negativa', situacao: 'respondido', mensagens: [] }] }, hoje);
    expect(vereditoDoMes(p, [])).toEqual({ tom: 'warn', titulo: 'O escritório respondeu', texto: 'Sua solicitação "Certidão negativa" tem resposta.' });
  });
  it('sem PDF, a guia de hoje leva para Guias; o recado sem destino não entra', () => {
    const p = pendenciasDoCliente({ ...vazio, guias: [guia('fgts', 'FGTS', '17/10/2026', false)], avisos: [{ id: 'a', titulo: 'Oi', texto: 'só um recado' }, { id: 'b', titulo: 'Extratos', texto: 'mande', ir: 'documentos' }] }, hoje);
    expect(p.map(x => x.acao)).toEqual([{ tipo: 'ir', aba: 'guias' }, { tipo: 'enviar' }]);
  });
  it('o certificado com a data no título, numa linha só (16/11/2026, "muita informação")', () => {
    const perto = pendenciasDoCliente({ ...vazio, certificado: { tipo: 'A1', titular: 'X', validoAte: '2026-11-01' } }, hoje);
    expect(perto.map(x => [x.titulo, x.detalhe, x.tom])).toEqual([['Certificado digital vence em 01/11', '', 'warn']]);
    const vencido = pendenciasDoCliente({ ...vazio, certificado: { tipo: 'A1', titular: 'X', validoAte: '2026-10-01' } }, hoje);
    expect(vencido[0].titulo).toBe('Certificado digital venceu em 01/10');
  });
  it('o exemplo como no banco: a guia vencida e a resposta; o vazio: tudo em dia', () => {
    const real = areaComoNoBanco(hoje);
    expect(pendenciasDoCliente(real, hoje).map(x => x.origem)).toEqual(['guia', 'chamado']);
    const vazia = areaComoNoBanco(hoje, true);
    expect(vereditoDoMes(pendenciasDoCliente(vazia, hoje), guiasDoMomento(vazia.guias, hoje)).titulo).toBe('Tudo em dia');
    // o exemplo completo: a vencida, a de hoje, a resposta, o certificado e os recados do extrato e da aplicação (22/11/2026; o mais urgente primeiro)
    expect(pendenciasDoCliente(areaDeExemplo(hoje), hoje).map(x => x.origem)).toEqual(['guia', 'guia', 'chamado', 'certificado', 'aviso', 'aviso']);
  });
});

describe('atividadeRecente', () => {
  it('o mais novo primeiro, sem o que ainda não aconteceu, no limite', () => {
    const a = atividadeRecente({
      envios: [{ id: 'e1', nome: 'extrato.pdf', tipo: 'extrato', tamanho: 1, recebidoEm: '2026-10-11T12:12:00.000Z' }],
      chamados: [{ id: 'c1', tipo: 'documento', titulo: 'Certidão', situacao: 'respondido', mensagens: [
        { de: 'cliente', autor: 'Você', texto: 'a', em: '2026-10-14T13:05:00.000Z' },
        { de: 'escritorio', autor: 'Escritório', texto: 'b', em: '2026-10-15T12:40:00.000Z' },
        { de: 'cliente', autor: 'Você', texto: 'c', em: '2026-10-16T12:40:00.000Z' },
      ] }],
      agenda: [{ mes: '2026-10', itens: [
        { id: 'dctf', nome: 'DCTFWeb', vence: '2026-10-15', situacao: 'feito', feitoEm: '2026-10-12T18:30:00.000Z' },
        { id: 'fgts', nome: 'FGTS', vence: '2026-10-20', situacao: 'feito', feitoEm: '2026-10-20T18:30:00.000Z' },
        { id: 'das', nome: 'DAS', vence: '2026-10-20', situacao: 'a fazer' },
      ] }],
      documentos: [],
    }, hoje);
    expect(a.map(x => x.titulo)).toEqual(['Você respondeu', 'O escritório respondeu', 'Você abriu um chamado', 'DCTFWeb', 'Recebemos seu arquivo']);
    expect(a[1]).toMatchObject({ origem: 'resposta', chamado: 'c1' });
    expect(atividadeRecente({ envios: [], chamados: [], agenda: [], documentos: [] }, hoje)).toEqual([]);
  });
});

describe('quandoFoi', () => {
  it('hoje e ontem com a hora; antes, o dia', () => {
    expect(quandoFoi(new Date(2026, 9, 17, 9, 12).toISOString(), hoje)).toBe('hoje, 09:12');
    expect(quandoFoi(new Date(2026, 9, 16, 16, 40).toISOString(), hoje)).toBe('ontem, 16:40');
    expect(quandoFoi(new Date(2026, 9, 11, 9, 0).toISOString(), hoje)).toBe('11/10');
    expect(quandoFoi('', hoje)).toBe('');
  });
});

describe('linhaDoResumo e proximasGuias (a Visão geral de 13/11/2026)', () => {
  it('a linha: no máximo dois fatos, quantas pendências e quando atualizou (16/11/2026: saiu o mês)', () => {
    expect(linhaDoResumo(4, 'hoje, 07:30')).toBe('4 pendências · atualizado hoje, 07:30');
    expect(linhaDoResumo(1, '11/11')).toBe('1 pendência · atualizado em 11/11');
    expect(linhaDoResumo(0, '')).toBe('');
    expect(linhaDoResumo(0, 'hoje, 07:30')).toBe('Atualizado hoje, 07:30');
  });
  it('o rótulo do total diz quantas ficaram fora da lista', () => {
    expect(rotuloDoTotal(1, 1)).toBe('Total a pagar');
    expect(rotuloDoTotal(3, 3)).toBe('Total das 3 guias');
    expect(rotuloDoTotal(7, 4)).toBe('Total das 7 guias (mais 3 em Ver todas)');
  });
  it('só as a vencer, da mais próxima; até o limite, com quantas e o total de todas', () => {
    const HOJE = new Date(2026, 10, 13, 20, 0);
    const g = (id: string, vencimento: string, valor: number, situacao: ac.GuiaDoCliente['situacao']): ac.GuiaDoCliente =>
      ({ id, tipo: 'FGTS', competencia: '2026-10', vencimento, valor, situacao, temPdf: true });
    const gs = [g('d', '21/11/2026', 400, 'a vencer'), g('v', '08/11/2026', 50, 'vencida'), g('h', '13/11/2026', 60, 'vence hoje'), g('a', '14/11/2026', 100, 'a vencer'), g('c', '16/11/2026', 300, 'a vencer')];
    const p = proximasGuias(gs, HOJE, 2);
    // (16/11/2026, "muita informação") só "Vence dd/mm": sem o dia da semana e sem o "em 3 dias"
    expect(p.itens.map(x => [x.guia.id, x.quando])).toEqual([['a', 'Vence 14/11'], ['c', 'Vence 16/11']]);
    expect([p.quantas, p.total]).toEqual([3, 800]);
    expect(proximasGuias([], HOJE)).toEqual({ itens: [], quantas: 0, total: 0 });
  });
});

describe('proximosDoCliente (os próximos vencimentos da Visão geral)', () => {
  const HOJE = new Date(2026, 10, 12);
  const g = (id: string, vencimento: string, situacao: ac.GuiaDoCliente['situacao']): ac.GuiaDoCliente =>
    ({ id, tipo: 'DAS', competencia: '2026-10', vencimento, valor: 100, situacao, temPdf: true });
  const agenda: ac.AgendaDoMes[] = [{ mes: '2026-11', itens: [
    { id: 'a', nome: 'DCTFWeb', vence: '2026-11-13', situacao: 'a fazer' },
    { id: 'b', nome: 'EFD', vence: '2026-11-10', situacao: 'a fazer' },
    { id: 'c', nome: 'eSocial', vence: '2026-11-20', situacao: 'feito' },
  ] }, { mes: '2026-12', itens: [{ id: 'd', nome: 'DIRF', vence: '2027-01-30', situacao: 'a fazer' }] }];

  it('a vencida no dia dela (atrasada), depois por data; a entrega a fazer dos próximos 30 dias; a guia antes da entrega', () => {
    const p = proximosDoCliente([g('x', '15/11/2026', 'a vencer'), g('y', '07/11/2026', 'vencida'), g('z', '13/11/2026', 'a vencer')], agenda, HOJE, x => x.tipo + ' ' + x.id);
    expect(p.map(d => [d.data, d.semana, d.atrasado, d.itens.map(i => i.chave)])).toEqual([
      ['2026-11-07', 'SÁB', true, ['g-y']],
      ['2026-11-13', 'SEX', false, ['g-z', 'e-2026-11-a']],
      ['2026-11-15', 'DOM', false, ['g-x']],
    ]);
    expect(p[0].itens[0]).toMatchObject({ tom: 'vencida', situacao: 'Vencida', valor: 100, guia: 'y' });
  });

  it('no máximo `limite` datas', () => {
    const muitas = Array.from({ length: 8 }, (_, i) => g('n' + i, String(13 + i).padStart(2, '0') + '/11/2026', 'a vencer'));
    expect(proximosDoCliente(muitas, [], HOJE, x => x.id, 30, 5).length).toBe(5);
  });
});
