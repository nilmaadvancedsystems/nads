import { describe, expect, it } from 'vitest';
import { ENQUETE_DA_NOTA, ENQUETE_VALE_MS, conteudoDaEnquete, enqueteDoTexto, enqueteDoVoto, enquetesQueValem, especialDaEnquete, opcaoVotada, textoDoVoto } from './whatsappEnquete';
import { CHAVES_DESLIGADAS, TEXTO_NAO_ENTENDI, chavesParaGravar, lerChaves, lerVotoRecebido, textoDasEmpresas, textoDoMenu } from './whatsappAtendimento';
import { mesmoNumero } from './whatsapp';

const EMPRESA = { codigo: '123', nome: 'PADARIA BOA LTDA', clienteId: 'c1' };
const hash = (r: string) => 'h:' + r;

describe('o menu e a nota como enquete (21/12/2026)', () => {
  it('o menu: a frase troca e as opções vão na enquete, com os mesmos rótulos', () => {
    const e = enqueteDoTexto(textoDoMenu(EMPRESA, Date.UTC(2026, 11, 21, 13)));
    expect(e?.texto).toContain('*Toque numa opção* na enquete abaixo 👇');
    expect(e?.texto).not.toContain('1️⃣ Guias do mês');
    expect(e?.texto).not.toContain('atendimento de');
    expect(e?.texto).not.toContain('responda só com o número');
    expect(e?.enquete.pergunta).toContain('atendimento de Padaria Boa LTDA.');
    expect(e?.enquete.pergunta.endsWith('O que você precisa?')).toBe(true);
    expect(e?.enquete.opcoes).toEqual([
      { rotulo: '1️⃣ Guias do mês', digita: '1' }, { rotulo: '2️⃣ Boleto de honorários', digita: '2' }, { rotulo: '3️⃣ Documentos dos funcionários (folha, holerites, férias)', digita: '3' },
      { rotulo: '4️⃣ Falar sobre notas fiscais (impostos, guias, certidões)', digita: '4' }, { rotulo: '5️⃣ Falar sobre balancete (balanço, extratos, contabilidade)', digita: '5' }, { rotulo: '6️⃣ Falar sobre funcionários (admissão, férias, rescisão)', digita: '6' }, { rotulo: '0️⃣ Encerrar', digita: '0' },
    ]);
    // o "não entendi" com o menu embaixo
    const n = enqueteDoTexto(TEXTO_NAO_ENTENDI + '\n\n' + textoDoMenu(EMPRESA, 0));
    expect(n?.texto.startsWith('Desculpe, não entendi. 🙂 Toque numa opção da enquete abaixo 👇')).toBe(true);
    expect(n?.enquete.opcoes).toHaveLength(7);
  });

  it('a pergunta da empresa; repetida ou com mais de 12, sem enquete; texto que não pede número, sem enquete', () => {
    const duas = enqueteDoTexto(textoDasEmpresas([EMPRESA, { codigo: '456', nome: 'Mercado Bom', clienteId: 'c2' }], 0));
    expect([duas?.enquete.pergunta, duas?.enquete.opcoes]).toEqual(['Qual empresa?', [{ rotulo: '1️⃣ Padaria Boa LTDA', digita: '1' }, { rotulo: '2️⃣ Mercado Bom', digita: '2' }]]);
    expect(duas?.texto).toContain('Toque na enquete abaixo 👇');
    // 21/12/2026: com o número em emoji, duas empresas de mesmo nome se distinguem (1️⃣ e 2️⃣)
    expect(enqueteDoTexto(textoDasEmpresas([EMPRESA, { ...EMPRESA, codigo: '9' }], 0))?.enquete.opcoes).toHaveLength(2);
    const muitas = Array.from({ length: 13 }, (_, i) => ({ codigo: String(i), nome: 'Empresa ' + i, clienteId: '' }));
    expect(enqueteDoTexto(textoDasEmpresas(muitas, 0))).toBeNull();
    expect(enqueteDoTexto(textoDasEmpresas(muitas.slice(0, 11), 0))?.enquete.opcoes.slice(-1)).toEqual([{ rotulo: 'Empresa 10', digita: '11' }]);
    expect(enqueteDoTexto('Certo! Avisamos a equipe.')).toBeNull();
  });

  it('a nota, o conteúdo da Baileys e o que a tela mostra', () => {
    expect(ENQUETE_DA_NOTA.opcoes.map(o => [o.rotulo, o.digita])).toEqual([['5 - Ótimo', '5'], ['4 - Bom', '4'], ['3 - Regular', '3'], ['2 - Ruim', '2'], ['1 - Péssimo', '1']]);
    const segredo = new Uint8Array(32);
    expect(conteudoDaEnquete(ENQUETE_DA_NOTA, segredo)).toEqual({ poll: { name: 'Que nota você dá para o atendimento?', values: ENQUETE_DA_NOTA.opcoes.map(o => o.rotulo), selectableCount: 1, messageSecret: segredo } });
    expect(especialDaEnquete(ENQUETE_DA_NOTA)).toMatchObject({ tipo: 'enquete', varias: false, opcoes: ['5 - Ótimo', '4 - Bom', '3 - Regular', '2 - Ruim', '1 - Péssimo'] });
    expect(textoDoVoto('Guias do mês')).toBe('📊 Votou: Guias do mês');
  });

  it('o voto: a opção pelo hash, o último vale; tirou o voto ou opção estranha, nada', () => {
    const op = ENQUETE_DA_NOTA.opcoes;
    expect(opcaoVotada(op, ['h:4 - Bom'], hash)).toEqual({ rotulo: '4 - Bom', digita: '4' });
    expect(opcaoVotada(op, [], hash)).toBeNull();
    expect(opcaoVotada(op, ['h:outra'], hash)).toBeNull();
  });

  it('só a enquete mais nova do mesmo tipo, do mesmo número e no prazo', () => {
    const agora = 10 * ENQUETE_VALE_MS;
    const g = {
      velho: { numero: '5538999990000', tipo: 'menu' as const, opcoes: [], segredo: '', em: agora - 1000 },
      novo: { numero: '553899990000', tipo: 'menu' as const, opcoes: [], segredo: '', em: agora - 500 },
      nota: { numero: '5538999990000', tipo: 'nota' as const, opcoes: [], segredo: '', em: agora - 100 },
      vencida: { numero: '5538988880000', tipo: 'menu' as const, opcoes: [], segredo: '', em: agora - ENQUETE_VALE_MS },
    };
    expect(enqueteDoVoto(g, 'novo', '5538999990000', agora, mesmoNumero)).toBe(g.novo);
    expect(enqueteDoVoto(g, 'velho', '5538999990000', agora, mesmoNumero)).toBeNull();
    // a nota mais nova não tira o menu
    expect(enqueteDoVoto(g, 'nota', '5538999990000', agora, mesmoNumero)).toBe(g.nota);
    expect(enqueteDoVoto(g, 'novo', '5538977770000', agora, mesmoNumero)).toBeNull();
    expect(enqueteDoVoto(g, 'vencida', '5538988880000', agora, mesmoNumero)).toBeNull();
    expect(enqueteDoVoto(g, 'nenhuma', '5538999990000', agora, mesmoNumero)).toBeNull();
    expect(Object.keys(enquetesQueValem(g, agora))).toEqual(['velho', 'novo', 'nota']);
  });

  it('o voto que chega (pollUpdateMessage) e o resto não', () => {
    const encPayload = new Uint8Array([1, 2]), encIv = new Uint8Array([3]);
    const voto = lerVotoRecebido({ key: { remoteJid: '123@lid', remoteJidAlt: '5538999990000@s.whatsapp.net', fromMe: false, id: 'V1' }, messageTimestamp: 1766300000, message: { pollUpdateMessage: { pollCreationMessageKey: { id: 'P1', fromMe: true }, vote: { encPayload, encIv } } } });
    expect(voto).toEqual({ id: 'V1', numero: '5538999990000', em: new Date(1766300000 * 1000).toISOString(), enquete: 'P1', encPayload, encIv, votantes: ['5538999990000@s.whatsapp.net', '123@lid'] });
    expect(lerVotoRecebido({ key: { remoteJid: '5538999990000@s.whatsapp.net', id: 'X' }, message: { conversation: 'oi' } })).toBeNull();
    expect(lerVotoRecebido({ key: { remoteJid: '1-2@g.us', id: 'X' }, message: { pollUpdateMessage: { pollCreationMessageKey: { id: 'P1' }, vote: { encPayload, encIv } } } })).toBeNull();
    expect(lerVotoRecebido({ key: { remoteJid: '5538999990000@s.whatsapp.net', fromMe: true, id: 'X' }, message: { pollUpdateMessage: { pollCreationMessageKey: { id: 'P1' }, vote: { encPayload, encIv } } } })).toBeNull();
  });

  it('a chave enquetes: desligada por padrão, lida e gravada', () => {
    expect([CHAVES_DESLIGADAS.enquetes, lerChaves({}).enquetes, lerChaves({ enquetes: true }).enquetes, lerChaves({ enquetes: 'sim' }).enquetes]).toEqual([false, false, true, false]);
    expect(chavesParaGravar({ ...CHAVES_DESLIGADAS, enquetes: true }, 'x', '2026-12-21').enquetes).toBe(true);
  });
});
