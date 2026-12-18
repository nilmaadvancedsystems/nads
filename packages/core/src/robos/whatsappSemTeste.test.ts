import { describe, expect, it } from 'vitest';
import {
  avisarDoAudio, citacaoDa, comEvento, contagemDeHoje, contatoParaGravar, eventoDaMensagem, foiEncaminhada, lerContato,
  lerMensagemMandada, mensagemDoGrupo, rodapeDasMensagens,
} from './whatsappAtendimento';
import { aberturaCom, talvezEmoji, umaDas } from './whatsappVariar';

const CLIENTE = '5538999990000@s.whatsapp.net';
const GRUPO = '120363000000000000@g.us';
const SEGUNDOS = 1765280400;

describe('a citação, a encaminhada e os eventos da conversa', () => {
  it('a citação: mostra o texto citado, sem o nome em negrito e sem quem citou', () => {
    const m = { key: { remoteJid: CLIENTE, id: 'R1' }, message: { extendedTextMessage: { text: 'Pode sim', contextInfo: { quotedMessage: { conversation: '*Maria* Qual o valor do boleto?' } } } } };
    expect(citacaoDa(m)).toEqual({ texto: 'Qual o valor do boleto?', quem: '' });
    expect(citacaoDa({ key: { remoteJid: CLIENTE, id: 'R2' }, message: { extendedTextMessage: { text: 'oi' } } })).toBeUndefined();
    expect(citacaoDa(null)).toBeUndefined();
    expect(citacaoDa('lixo')).toBeUndefined();
  });

  it('a encaminhada: só vale com o aviso de encaminhada do WhatsApp', () => {
    const com = (contextInfo: object) => ({ key: { remoteJid: CLIENTE, id: 'E' }, message: { imageMessage: { mimetype: 'image/jpeg', contextInfo } } });
    expect(foiEncaminhada(com({ isForwarded: true }))).toBe(true);
    expect(foiEncaminhada(com({ isForwarded: false }))).toBe(false);
    expect(foiEncaminhada(com({}))).toBe(false);
    expect(foiEncaminhada(null)).toBe(false);
    expect(foiEncaminhada({})).toBe(false);
  });

  it('o evento: a reação, o apagar e a edição apontam para a mensagem alvo', () => {
    const reacao = (text: string) => ({ key: { remoteJid: CLIENTE, id: 'RX', fromMe: false }, pushName: 'Maria', message: { reactionMessage: { key: { id: 'ALVO' }, text } } });
    expect(eventoDaMensagem(reacao('👍'))).toEqual({ jid: CLIENTE, alvo: 'ALVO', minha: false, quem: 'Maria', mudar: { reacao: '👍' } });
    expect(eventoDaMensagem(reacao(''))?.mudar).toEqual({ reacao: '' });

    const apagar = { key: { remoteJid: CLIENTE, id: 'P', fromMe: true }, message: { protocolMessage: { key: { id: 'ALVO' }, type: 0 } } };
    expect(eventoDaMensagem(apagar)).toEqual({ jid: CLIENTE, alvo: 'ALVO', minha: true, quem: 'cliente', mudar: { apagada: true } });

    const editar = { key: { remoteJid: CLIENTE, id: 'E' }, message: { protocolMessage: { key: { id: 'ALVO' }, type: 14, editedMessage: { conversation: '*Equipe · Ana*\nNovo texto' } } } };
    expect(eventoDaMensagem(editar)).toEqual({ jid: CLIENTE, alvo: 'ALVO', minha: false, quem: 'cliente', mudar: { texto: 'Novo texto' } });
  });

  it('o evento: no grupo vale o jid do grupo; num contato em LID, o número do remoteJidAlt; lixo dá null', () => {
    const doGrupo = { key: { remoteJid: GRUPO, id: 'R' }, pushName: 'Ana', message: { reactionMessage: { key: { id: 'ALVO' }, text: '❤️' } } };
    expect(eventoDaMensagem(doGrupo)).toMatchObject({ jid: GRUPO, alvo: 'ALVO' });
    const lid = { key: { remoteJid: '123456@lid', remoteJidAlt: CLIENTE, id: 'R' }, message: { reactionMessage: { key: { id: 'ALVO' }, text: '👍' } } };
    expect(eventoDaMensagem(lid)).toMatchObject({ jid: CLIENTE });
    expect(eventoDaMensagem(null)).toBeNull();
    expect(eventoDaMensagem({ message: { conversation: 'oi' } })).toBeNull();
    // protocolo sem a mensagem alvo, ou de outro tipo (ex.: configuração do efêmero), não é evento
    expect(eventoDaMensagem({ key: { remoteJid: CLIENTE, id: 'P' }, message: { protocolMessage: { type: 0 } } })).toBeNull();
    expect(eventoDaMensagem({ key: { remoteJid: CLIENTE, id: 'P' }, message: { protocolMessage: { key: { id: 'ALVO' }, type: 3 } } })).toBeNull();
  });

  it('a lista: a mudança cai só na mensagem alvo; alvo que não está na conversa dá null', () => {
    const lista = [
      { de: 'cliente' as const, texto: 'oi', em: '2026-12-18T10:00:00.000Z', wid: 'A' },
      { de: 'cliente' as const, texto: 'tchau', em: '2026-12-18T10:01:00.000Z', wid: 'B' },
    ];
    expect(comEvento(lista, { alvo: 'ZZZ', minha: false, quem: 'Maria', mudar: { apagada: true } })).toBeNull();
    expect(comEvento(lista, { alvo: '', minha: false, quem: 'Maria', mudar: { apagada: true } })).toBeNull();

    const apagada = comEvento(lista, { alvo: 'A', minha: false, quem: 'Maria', mudar: { apagada: true } });
    expect(apagada?.[0]).toEqual({ de: 'cliente', em: '2026-12-18T10:00:00.000Z', texto: 'Mensagem apagada', wid: 'A', apagada: true });
    expect(apagada?.[1]).toBe(lista[1]);

    const editada = comEvento(lista, { alvo: 'B', minha: false, quem: 'Maria', mudar: { texto: 'x'.repeat(2000) } });
    expect(editada?.[1]).toMatchObject({ editada: true, wid: 'B' });
    expect(editada?.[1].texto.length).toBeLessThanOrEqual(1500);

    // a reação da equipe troca a reação anterior da equipe, e reação vazia tira a reação
    const comReacao = comEvento(lista, { alvo: 'A', minha: true, quem: 'x', mudar: { reacao: '👍' } });
    expect(comReacao?.[0].reacoes).toEqual({ equipe: '👍' });
    const trocada = comEvento(comReacao!, { alvo: 'A', minha: true, quem: 'x', mudar: { reacao: '✅' } });
    expect(trocada?.[0].reacoes).toEqual({ equipe: '✅' });
    expect(comEvento(trocada!, { alvo: 'A', minha: true, quem: 'x', mudar: { reacao: '' } })?.[0].reacoes).toEqual({});
  });
});

describe('o que saiu do celular e os grupos', () => {
  it('a mensagem mandada: vira da equipe (o número é o de quem recebeu); a recebida não entra', () => {
    const mandada = { key: { remoteJid: CLIENTE, id: 'M', fromMe: true }, message: { conversation: 'Oi, tudo bem?' }, messageTimestamp: SEGUNDOS };
    const r = lerMensagemMandada(mandada);
    expect(r).toMatchObject({ numero: '5538999990000', texto: 'Oi, tudo bem?', tipo: 'texto', id: 'M' });
    expect(lerMensagemMandada({ ...mandada, key: { remoteJid: CLIENTE, id: 'M', fromMe: false } })).toBeNull();
    expect(lerMensagemMandada(null)).toBeNull();
  });

  it('o grupo: a mensagem de quem escreveu, com o jid do grupo', () => {
    const m = { key: { remoteJid: GRUPO, id: 'G1', fromMe: false, participant: CLIENTE }, pushName: 'Ana', messageTimestamp: SEGUNDOS, message: { conversation: 'Oi pessoal' } };
    const g = mensagemDoGrupo(m);
    expect(g?.jid).toBe(GRUPO);
    expect(g?.mensagem).toMatchObject({ de: 'cliente', texto: 'Oi pessoal', wid: 'G1', por: 'Ana', participante: CLIENTE, em: new Date(SEGUNDOS * 1000).toISOString() });
    // a mensagem mandada no grupo sai como da equipe (pelo celular)
    const mandada = mensagemDoGrupo({ ...m, key: { ...m.key, fromMe: true } });
    expect(mandada?.mensagem).toMatchObject({ de: 'equipe', por: 'Celular', texto: 'Oi pessoal' });
    // fora do grupo, sem data ou sem conteúdo, não é mensagem de grupo
    expect(mensagemDoGrupo({ ...m, key: { ...m.key, remoteJid: CLIENTE } })).toBeNull();
    expect(mensagemDoGrupo({ ...m, messageTimestamp: undefined })).toBeNull();
    expect(mensagemDoGrupo({ ...m, message: { reactionMessage: { key: { id: 'x' }, text: '👍' } } })).toBeNull();
    expect(mensagemDoGrupo(undefined)).toBeNull();
  });
});

describe('o contato da equipe', () => {
  it('lerContato: aceita o número com máscara, deixa só as empresas com código e aguenta lixo', () => {
    const c = lerContato({ numero: '(38) 99999-0000', nome: 'João', empresas: [{ codigo: '123', nome: 'Padaria' }, { codigo: '', nome: 'Sem código' }, 'lixo', null] });
    expect(c).toEqual({ numero: '5538999990000', nome: 'João', empresas: [{ codigo: '123', nome: 'Padaria' }] });
    expect(lerContato(null)).toEqual({ numero: '', nome: '', empresas: [] });
    expect(lerContato({ numero: '1', nome: 'x', empresas: 'não é lista' })).toEqual({ numero: '', nome: 'x', empresas: [] });
  });

  it('contatoParaGravar: monta o contato com o número e corta o que passa do limite', () => {
    const por = { nome: 'Fiscal', uid: 'u1' };
    const agora = '2026-12-18T10:00:00.000Z';
    const gravado = contatoParaGravar({ numero: '(38) 99999-0000', nome: '  Maria  ', empresas: [{ codigo: '1', nome: 'X' }] }, por, agora);
    expect(gravado).toEqual({ tipo: 'whatsapp-contato', status: 'contato', numero: '5538999990000', nome: 'Maria', empresas: [{ codigo: '1', nome: 'X' }], atualizadoEm: agora, criadoPor: 'Fiscal', criadoPorUid: 'u1' });
    const cheio = contatoParaGravar({ numero: '38999990000', nome: 'n'.repeat(100), empresas: Array.from({ length: 12 }, (_, i) => ({ codigo: String(i), nome: 'E' })) }, por, agora);
    expect(String(cheio.nome).length).toBe(80);
    expect((cheio.empresas as unknown[]).length).toBe(9);
  });

  it('contatoParaGravar: nome vazio e número sem DDD dão erro, com o que falta', () => {
    const por = { nome: 'Fiscal', uid: 'u1' };
    expect(() => contatoParaGravar({ numero: '38999990000', nome: '   ', empresas: [] }, por, '')).toThrow('Escreva o nome.');
    expect(() => contatoParaGravar({ numero: '99999-0000', nome: 'Maria', empresas: [] }, por, '')).toThrow('Escreva o número com o DDD.');
    expect(() => contatoParaGravar({ numero: '', nome: '', empresas: [] }, por, '')).toThrow('Escreva o nome.');
  });
});

describe('a contagem de áudios do dia', () => {
  it('contagemDeHoje: zera no dia novo e devolve uma cópia; no mesmo dia mantém a conta', () => {
    expect(contagemDeHoje(null, '2026-12-18')).toEqual({ dia: '2026-12-18', total: 0, porNumero: {}, avisados: [] });
    expect(contagemDeHoje({ dia: '2026-12-17', total: 9, porNumero: { x: 9 }, avisados: ['x'] }, '2026-12-18')).toEqual({ dia: '2026-12-18', total: 0, porNumero: {}, avisados: [] });

    const original = { dia: '2026-12-18', total: 3, porNumero: { n1: 2 }, avisados: ['n1'] };
    const copia = contagemDeHoje(original, '2026-12-18');
    expect(copia).toEqual(original);
    copia.porNumero.n1 = 99;
    copia.avisados.push('n2');
    expect(original.porNumero.n1).toBe(2);
    expect(original.avisados).toEqual(['n1']);
    // total que não é número vira zero
    expect(contagemDeHoje({ dia: '2026-12-18', total: 'abc' as unknown as number }, '2026-12-18').total).toBe(0);
  });

  it('avisarDoAudio: avisa uma vez no dia por número', () => {
    const c = contagemDeHoje(null, '2026-12-18');
    expect(avisarDoAudio(c, '5538999990000')).toBe(true);
    expect(avisarDoAudio(c, '5538999990000')).toBe(false);
    expect(avisarDoAudio(c, '5538888880000')).toBe(true);
    expect(c.avisados).toEqual(['5538999990000', '5538888880000']);
  });
});

describe('o rodapé das mensagens', () => {
  it('com o autoatendimento ligado, todas as versões pedem o MENU; a mesma semente dá sempre a mesma', () => {
    const versoes = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const t = rodapeDasMensagens(true, 'cliente' + i);
      expect(t).toMatch(/MENU/);
      versoes.add(t);
    }
    expect(versoes.size).toBeGreaterThan(1);
    expect(rodapeDasMensagens(true, 'mesma')).toBe(rodapeDasMensagens(true, 'mesma'));
    expect(rodapeDasMensagens(true)).toMatch(/MENU/);
  });

  it('sem o autoatendimento, nenhuma versão manda o MENU; as versões variam', () => {
    const versoes = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const t = rodapeDasMensagens(false, 'cliente' + i);
      expect(t).not.toMatch(/MENU/i);
      expect(t.length).toBeGreaterThan(0);
      versoes.add(t);
    }
    expect(versoes.size).toBeGreaterThan(1);
  });
});

describe('o sorteio das mensagens variadas (whatsappVariar)', () => {
  it('umaDas: a mesma semente escolhe a mesma opção, e uma lista vazia dá undefined', () => {
    const opcoes = ['a', 'b', 'c'];
    expect(umaDas('cliente-1', opcoes)).toBe(umaDas('cliente-1', opcoes));
    const sorteadas = new Set(Array.from({ length: 200 }, (_, i) => umaDas('s' + i, opcoes)));
    expect([...sorteadas].sort()).toEqual(['a', 'b', 'c']);
    expect(umaDas('x', ['unica'])).toBe('unica');
    expect(umaDas('x', [])).toBeUndefined();
  });

  it('aberturaCom: toda abertura leva o nome; nome vazio vira "cliente"', () => {
    for (let i = 0; i < 200; i++) expect(aberturaCom('Padaria Boa', 's' + i)).toContain('Padaria Boa');
    expect(aberturaCom('  Maria  ', 'seed')).toContain('Maria');
    expect(aberturaCom('  Maria  ', 'seed')).not.toMatch(/^\s|\s{2}/);
    expect(aberturaCom('', 'seed')).toContain('cliente');
    expect(aberturaCom('   ', 'seed')).toBe(aberturaCom('cliente', 'seed'));
  });

  it('talvezEmoji: vem vazio ou com um dos emojis (com espaço); lista vazia de emojis nunca põe nada', () => {
    const emojis = ['📄', '✅'];
    const saidas = new Set(Array.from({ length: 500 }, (_, i) => talvezEmoji('c' + i, emojis)));
    expect([...saidas].sort()).toEqual(['', ' ✅', ' 📄']);
    expect(talvezEmoji('x', [])).toBe('');
    expect(talvezEmoji('x', emojis)).toBe(talvezEmoji('x', emojis));
  });
});

// Possível bug, não corrigido aqui: lerContato não tira os espaços do nome (contatoParaGravar tira ao gravar).
// it.skip('lerContato: o nome sai sem espaços do começo e do fim', () => {
//   expect(lerContato({ numero: '38999990000', nome: '  João ', empresas: [] }).nome).toBe('João');
// });
