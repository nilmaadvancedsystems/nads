import { describe, expect, it } from 'vitest';
import { comHistorico, lerConversa, type MensagemDaConversa } from './whatsappAtendimento';
import { atendimentoAberto, atendimentoAceito, atendimentoEncaminhado, atendimentoEncerrado, type AtendimentoComProtocolo } from './whatsappProtocolo';
import { conversaDaPessoa, conversasDaPessoa, marcaComoLida, mensagensDaPessoa, veAMensagem } from './whatsappVisao';

const FELIPE = { uid: 'u1', nome: 'Felipe' }, ANA = { uid: 'u2', nome: 'Ana' }, SAVIO = { uid: 'u3', nome: 'Sávio' };
/** minutos depois das 12:00Z de 10/12/2026 */
const em = (min: number) => new Date(Date.parse('2026-12-10T12:00:00Z') + min * 60000);
const iso = (min: number) => em(min).toISOString();
const cli = (min: number, texto: string): MensagemDaConversa => ({ de: 'cliente', texto, em: iso(min), wid: 'c' + min });
const rob = (min: number, texto: string): MensagemDaConversa => ({ de: 'robo', texto, em: iso(min), wid: 'r' + min });
const eqp = (min: number, p: { uid: string; nome: string }, texto: string): MensagemDaConversa => ({ de: 'equipe', texto, em: iso(min), wid: 'e' + min, por: p.nome, uid: p.uid });
const conversa = (mensagens: MensagemDaConversa[], mais: { atendimento?: AtendimentoComProtocolo; atendimentos?: AtendimentoComProtocolo[]; esperaDe?: string[]; naoLidas?: number } = {}) =>
  lerConversa('whatsapp-conversa-1', { numero: '5538999990000', empresa: 'Padaria Boa', codigo: '123', mensagens, ultimaEm: mensagens[mensagens.length - 1]?.em || iso(0), ...mais });
const textos = (c: ReturnType<typeof conversa>, p: typeof ANA) => mensagensDaPessoa(c, p).map(m => m.texto);

describe('cada pessoa só vê os próprios protocolos e mensagens (10/12/2026)', () => {
  it('o protocolo com a pessoa, desde o que o cliente pediu um pouco antes; os colegas não veem', () => {
    const a = atendimentoAceito(atendimentoAberto('2026-000001', 'contabil', ['u1', 'u2'], em(10)), FELIPE, em(12));
    const c = conversa([cli(-300, 'bom dia de ontem'), cli(8, 'menu'), cli(10, '5'), rob(10.1, 'Abrimos'), eqp(13, FELIPE, 'Oi!'), cli(14, 'e o balanço?')], { atendimento: a });
    expect(textos(c, FELIPE)).toEqual(['menu', '5', 'Abrimos', 'Oi!', 'e o balanço?']);
    // a Ana recebeu o pedido (o setor inteiro), mas quem aceitou foi o Felipe
    expect(conversaDaPessoa(c, ANA)).toBeNull();
    expect(conversaDaPessoa(c, { uid: '', nome: 'Felipe' })).toBeNull();
  });

  it('o pedido que ninguém aceitou: o setor inteiro vê', () => {
    const c = conversa([cli(10, '5')], { atendimento: atendimentoAberto('2026-000001', 'contabil', ['u1', 'u2'], em(10)) });
    expect(conversasDaPessoa([c], ANA)).toHaveLength(1);
    expect(conversasDaPessoa([c], FELIPE)).toHaveLength(1);
    expect(conversasDaPessoa([c], SAVIO)).toEqual([]);
    // quem responde todos
    expect(conversasDaPessoa([c], null)).toEqual([c]);
  });

  it('passado adiante: quem passou vê até ali, sem a faixa; quem recebe vê o protocolo inteiro', () => {
    const aceito = atendimentoAceito(atendimentoAberto('2026-000001', 'contabil', ['u1'], em(10)), FELIPE, em(12));
    const c = conversa([cli(10, '5'), eqp(13, FELIPE, 'É com o DP'), rob(20, 'Encaminhado'), cli(21, 'quero a folha'), eqp(22, SAVIO, 'Segue')], { atendimento: atendimentoEncaminhado(aceito, 'dp', ['u3'], em(19), 'Felipe'), naoLidas: 1 });
    expect(textos(c, FELIPE)).toEqual(['5', 'É com o DP']);
    expect(textos(c, SAVIO)).toEqual(['5', 'É com o DP', 'Encaminhado', 'quero a folha', 'Segue']);
    const doFelipe = conversaDaPessoa(c, FELIPE)!;
    expect(doFelipe.atendimento).toBeNull();
    expect([doFelipe.ultimaTexto, doFelipe.ultimaDe, doFelipe.naoLidas]).toEqual(['É com o DP', 'equipe', 0]);
    expect(conversaDaPessoa(c, SAVIO)!.atendimento?.setor).toBe('dp');
  });

  it('dois protocolos no mesmo número: cada um vê o seu; o "obrigado" depois de encerrar é de quem atendeu', () => {
    const doDp = atendimentoEncerrado(atendimentoAceito(atendimentoAberto('2026-000001', 'dp', ['u3'], em(0)), SAVIO, em(1)), em(30), 'Sávio', 'equipe');
    const doContabil = atendimentoAceito(atendimentoAberto('2026-000002', 'contabil', ['u1'], em(90)), FELIPE, em(91));
    const c = conversa([cli(0, '6'), eqp(5, SAVIO, 'Segue a folha'), rob(30.1, 'Encerrado'), cli(31, 'obrigado'), cli(85, 'menu'), cli(90, '5'), eqp(92, FELIPE, 'Oi')], { atendimento: doContabil, atendimentos: [doDp] });
    expect(textos(c, SAVIO)).toEqual(['6', 'Segue a folha', 'Encerrado', 'obrigado']);
    expect(textos(c, FELIPE)).toEqual(['menu', '5', 'Oi']);
    expect(conversaDaPessoa(c, SAVIO)).toMatchObject({ atendimento: null, atendimentos: [{ protocolo: '2026-000001' }] });
    expect(conversaDaPessoa(c, FELIPE)!.atendimentos).toEqual([]);
    expect([veAMensagem(conversaDaPessoa(c, FELIPE)!, 'e5'), veAMensagem(conversaDaPessoa(c, SAVIO)!, 'e5')]).toEqual([false, true]);
  });

  it('logo depois de um protocolo encerrar, o novo não mostra o fim do outro', () => {
    const doDp = atendimentoEncerrado(atendimentoAceito(atendimentoAberto('2026-000001', 'dp', ['u3'], em(0)), SAVIO, em(1)), em(30), 'Sávio', 'equipe');
    const c = conversa([eqp(20, SAVIO, 'O salário é este'), cli(32, 'menu'), cli(33, '5')], { atendimento: atendimentoAberto('2026-000002', 'contabil', ['u1'], em(33)), atendimentos: [doDp] });
    expect(textos(c, FELIPE)).toEqual(['menu', '5']);
  });

  it('fora de protocolo: o que escreveu e o que recebeu em volta, sem passar por outro colega nem por mais de 24 h', () => {
    const c = conversa([cli(-3000, 'antiga'), cli(0, 'oi'), eqp(1, FELIPE, 'Oi, sou o Felipe'), cli(2, 'tudo bem'), eqp(60, ANA, 'Aqui é a Ana'), cli(61, 'oi Ana'), cli(61 + 3000, 'dias depois')]);
    expect(textos(c, FELIPE)).toEqual(['oi', 'Oi, sou o Felipe', 'tudo bem']);
    expect(textos(c, ANA)).toEqual(['tudo bem', 'Aqui é a Ana', 'oi Ana']);
    expect(textos(c, SAVIO)).toEqual([]);
    // a mensagem antiga, sem o uid, vale pelo nome; a do celular não é de ninguém
    const velha = conversa([cli(0, 'oi'), { de: 'equipe', texto: 'opa', em: iso(1), por: 'Felipe' }, { de: 'equipe', texto: 'pelo celular', em: iso(2), por: 'Celular' }]);
    expect(textos(velha, FELIPE)).toEqual(['oi', 'opa', 'pelo celular']);
    expect(textos(velha, ANA)).toEqual([]);
  });

  it('a que espera a resposta da pessoa: as últimas, depois da última fala da equipe', () => {
    const c = conversa([eqp(0, ANA, 'Bom dia'), cli(10, 'recebi a guia'), cli(11, 'está certa?')], { esperaDe: ['u1'], naoLidas: 2 });
    expect(textos(c, FELIPE)).toEqual(['recebi a guia', 'está certa?']);
    expect(conversaDaPessoa(c, FELIPE)).toMatchObject({ naoLidas: 2, esperaDe: ['u1'] });
  });

  it('abrir só marca como lida a conversa de quem cuida dela (ou a de ninguém)', () => {
    const doFelipe = conversa([cli(10, '5')], { atendimento: atendimentoAceito(atendimentoAberto('2026-000001', 'contabil', ['u1'], em(10)), FELIPE, em(11)) });
    expect([marcaComoLida(doFelipe, 'u1'), marcaComoLida(doFelipe, 'gus')]).toEqual([true, false]);
    const espera = conversa([cli(10, 'oi')], { esperaDe: ['u2'] });
    expect([marcaComoLida(espera, 'u2'), marcaComoLida(espera, 'gus')]).toEqual([true, false]);
    expect(marcaComoLida(conversa([cli(10, 'oi')]), 'gus')).toBe(true);
  });

  it('o histórico que o chip traz ao reconectar não tira o protocolo da conversa', () => {
    const atendimento = atendimentoAberto('2026-000001', 'contabil', ['u1'], em(0));
    const d = comHistorico({ numero: '5538999990000', mensagens: [cli(0, '5')], atendimento, atendimentos: [], pessoas: ['u1'] }, '5538999990000', [cli(-50, 'antiga')], null, []);
    expect(lerConversa('x', d).atendimento?.protocolo).toBe('2026-000001');
  });
});
