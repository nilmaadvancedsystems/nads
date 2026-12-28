import { describe, expect, it } from 'vitest';
import { errosDaFrase, FAMILIAS, MENSAGENS_SEM_REPETIR, semAcento, ultimasDitas, vozDaSona } from './whatsappJeitoDaSona';
import { FRASES_DA_CONSULTORIA, passoDaConsultoria, SEM_CONSULTORIA, type OfertaDeConsultoria } from './whatsappConsultoria';
import {
  comecarADuvida, comecarAReforma, duvidaEscolhida, emMensagens, falaDaReforma, FRASES_DA_DUVIDA as F, mudaADuvida, pareceDuvida, passoDaDuvida, repetirADuvida, respondeDaDuvida, respostaPronta, resumoDaDuvida,
  temasDaReforma, tituloDoItem, voltarNaDuvida, type DaDuvida,
} from './whatsappDuvida';
import type { PassoDoDetalhe } from './whatsappDocumento';
import type { ItemDoSaber } from './whatsappSaber';

// A base DESTE teste: textos de mentira, só para exercitar a busca e a conversa (a base de verdade é a que o escritório aprova)
const I = (id: string, pergunta: string, resposta: string, setor: ItemDoSaber['setor'] = 'fiscal', aprovado = true): ItemDoSaber => ({ id, pergunta, resposta, setor, aprovado, por: 'teste', em: '2026-12-23' });
const BASE: ItemDoSaber[] = [
  I('mei-limite', 'limite do MEI, quanto o MEI pode faturar, faturamento do MEI', 'Texto de teste sobre o limite do MEI, de R$ 12.345,67 por ano. Passou disso, a empresa muda de porte. O escritório acompanha isso com você.'),
  I('mei-abrir', 'como abrir MEI, abrir um MEI, virar MEI', 'Texto de teste sobre abrir o MEI. Veja em site.com.br como começar.'),
  I('taxas', 'taxa de abertura, taxas da junta, quanto custa abrir empresa', 'Texto de teste sobre as taxas de abertura.'),
  I('ferias', 'férias', 'Texto de teste sobre as férias.', 'dp'),
  I('extrato-do-simples', 'extrato do Simples, o que é o extrato do Simples', 'Texto de teste sobre o extrato do Simples.'),
  I('reforma-o-que-muda', 'o que muda com a reforma, o que muda na reforma tributária, reforma tributária', 'Texto de teste sobre o que muda. Segunda frase do que muda. Terceira frase do que muda.'),
  I('reforma-simples', 'Simples na reforma, o Simples vai acabar, reforma e Simples Nacional', 'Texto de teste sobre o Simples na reforma.'),
  I('reforma-split-payment', 'split payment, o que é split payment, pagamento dividido', 'Texto de teste sobre o split payment.'),
  I('reforma-quando', 'quando começa a reforma, calendário da reforma', 'Texto de teste sobre o calendário.'),
  I('rascunho', 'pró-labore, quanto de pró-labore', 'Rascunho que ninguém aprovou.', 'contabil', false),
  I('com-nota', 'décimo terceiro, 13º salário', 'Paga em duas parcelas. Confirmar com o DP antes de responder.', 'dp'),
  I('com-menu', 'guia do mês, cadê a guia', 'Digite *menu* e escolha Guias do mês.'),
  I('reforma-rascunho', 'imposto seletivo, imposto do pecado', 'Rascunho da reforma que ninguém aprovou.', 'fiscal', false),
];
const OFERTA: OfertaDeConsultoria = { ativa: true, valor: 'R$ 350,00', duracao: '1 hora', formato: 'por vídeo ou aqui no escritório', pagamento: 'por Pix, na hora de confirmar o horário' };
const K: DaDuvida = { oferta: OFERTA, quem: 'a Rita', itens: BASE };
const SEM_OFERTA: DaDuvida = { oferta: SEM_CONSULTORIA, quem: 'a Rita', itens: BASE };
const item = (id: string) => BASE.find(i => i.id === id)!;
const acha = (t: string, itens: readonly ItemDoSaber[] = BASE) => respostaPronta(t, itens)?.id ?? null;
const falasDe = (p: PassoDoDetalhe | null): string[] => (p ? [p.responder, ...(p.mais || []), p.depois, p.enquete?.pergunta].filter((x): x is string => !!x) : []);
const opcoes = (p: PassoDoDetalhe | null) => p?.enquete?.opcoes.map(o => o.rotulo);
/**
 * A conversa a partir de um passo. "@x" = tocou na opção x da enquete; o resto ele escreveu. Quando a conversa passa para a consultoria
 * (o detalhe deixa de ter a dúvida), quem responde é ela, como em whatsappSemCadastro.ts. O passo null não muda nada.
 */
function conversa(inicio: PassoDoDetalhe, respostas: string[], { k = K, sorteio = 0 }: { k?: DaDuvida; sorteio?: number } = {}) {
  let p = inicio, ditas = ultimasDitas([], falasDe(p));
  const passos: (PassoDoDetalhe | null)[] = [], falas = [...falasDe(p)];
  for (const r of respostas) {
    const voz = vozDaSona(sorteio, ditas), toque = r.startsWith('@'), texto = r.replace(/^@/, '');
    const q = p.detalhe.duvida ? passoDaDuvida(p.detalhe, texto, voz, k, toque ? 'reforma' : undefined) : passoDaConsultoria(p.detalhe, texto, voz, k, toque ? 'tema' : undefined);
    passos.push(q);
    if (!q) continue;
    p = q;
    ditas = ultimasDitas(ditas, falasDe(q));
    falas.push(...falasDe(q));
  }
  return { passos, fim: passos[passos.length - 1] ?? null, d: p.detalhe, u: p.detalhe.duvida, falas };
}
const duvida = (texto: string, respostas: string[] = [], o: { k?: DaDuvida; sorteio?: number } = {}) => conversa(comecarADuvida('', texto, vozDaSona(o.sorteio ?? 0), o.k ?? K)!, respostas, o);
const reforma = (respostas: string[] = [], o: { k?: DaDuvida; sorteio?: number } = {}) => conversa(comecarAReforma('', vozDaSona(o.sorteio ?? 0), o.k ?? K, true)!, respostas, o);
const TEMAS = ['O que muda com a reforma', 'Simples na reforma', 'Split payment', 'Quando começa a reforma'];

describe('respostaPronta: só responde quando a pergunta é mesmo a do item aprovado', () => {
  it('acerta a pergunta feita de vários jeitos', () => {
    const casos: [string, string][] = [
      ['qual o limite do MEI?', 'mei-limite'],
      ['o limite do MEI é quanto?', 'mei-limite'],
      ['e como abrir um MEI?', 'mei-abrir'],
      ['Qual é o limite de faturamento do MEI hoje?', 'mei-limite'],
      ['quanto o MEI pode faturar por ano?', 'mei-limite'],
      ['como abrir um MEI?', 'mei-abrir'],
      ['queria saber como faço para abrir MEI', 'mei-abrir'],
      ['não sei como abrir um MEI, me explica?', 'mei-abrir'],
      ['o limite do MEI mudou, né?', 'mei-limite'],
      ['quanto custa abrir empresa?', 'taxas'],
      ['o que é o extrato do Simples?', 'extrato-do-simples'],
      ['como funcionam as férias?', 'ferias'],
      ['me tira uma dúvida sobre férias', 'ferias'],
      ['o que é split payment?', 'reforma-split-payment'],
      ['o Simples vai acabar?', 'reforma-simples'],
      ['o que muda com a reforma?', 'reforma-o-que-muda'],
      ['quando começa a reforma tributária?', 'reforma-quando'],
    ];
    for (const [t, id] of casos) expect(acha(t), t).toBe(id);
  });
  it('erro de digitação leve casa (uma palavra só, de 6 letras ou mais)', () => {
    const casos: [string, string][] = [
      ['o que é split paiment?', 'reforma-split-payment'],
      ['o que é o split paymnet', 'reforma-split-payment'],
      ['o que muda com a refroma?', 'reforma-o-que-muda'],
      ['o que muda com a reforna', 'reforma-o-que-muda'],
      ['qual o limtie do MEI?', 'mei-limite'],
      ['qual o limite do mei', 'mei-limite'],
      ['quando comeca a reforma tributaria', 'reforma-quando'],
      ['o que e o extarto do simples?', 'extrato-do-simples'],
    ];
    for (const [t, id] of casos) expect(acha(t), t).toBe(id);
    // duas palavras erradas, a palavra curta errada, o erro logo no começo da palavra e o jeito de uma palavra só com erro: não casa
    for (const t of ['qual o limtie do MEY?', 'o que é splet paiment?', 'como funcionam as feiras?', 'o que é o estrato do simples?', 'qual o limite do MEU?']) expect(acha(t), t).toBeNull();
    // o plural e a flexão não são erro
    expect(acha('como funciona a féria?')).toBe('ferias');
  });
  it('uma palavra solta em comum não responde (falso positivo)', () => {
    for (const t of [
      'qual a taxa de juros do cartão?',
      'qual o limite do cartão de crédito?',
      'qual o limite do cheque especial?',
      'quanto custa a mensalidade?',
      'como abrir um chamado?',
      'o extrato do banco serve?',
      'meu funcionário saiu de férias e sumiu, o que eu faço?',
      'quando vence a guia das férias do funcionário?',
      'o que muda no meu contrato?',
      'vai acabar o prazo do DAS?',
      'tem pagamento para fazer hoje?',
      'simples assim?',
      'quando começa o expediente?',
    ]) expect(acha(t), t).toBeNull();
  });
  it('negação, dois assuntos na mesma mensagem e pedido vão para a pessoa', () => {
    for (const t of [
      'não quero abrir MEI, quero fechar, como faço?',
      'nunca abri MEI, posso ter funcionário?',
      'o limite do MEI não vale para mim, certo?',
      'sem abrir MEI dá para emitir nota?',
      'qual o limite do MEI e quanto vocês cobram de mensalidade?',
      'qual o limite do MEI? e como abrir um?',
      'qual o limite do MEI e também como abrir empresa?',
      'como abrir MEI e quanto custa abrir empresa?',
      'o que muda com a reforma para quem é do Simples Nacional?',
      'pode me mandar o extrato do Simples',
      'me manda o extrato do simples?',
      'preciso do extrato do Simples',
      'quero abrir um MEI',
      'segunda via do extrato do Simples',
    ]) expect(acha(t), t).toBeNull();
    // a mesma coisa como dúvida responde
    expect(acha('preciso saber o limite do MEI')).toBe('mei-limite');
    expect(acha('como eu abro... quer dizer, como abrir um MEI?')).toBe('mei-abrir');
  });
  it('empate entre dois itens vai para a pessoa', () => {
    const dois = [...BASE, I('mei-teto', 'limite do MEI, teto do MEI', 'Outro texto de teste.')];
    expect(acha('qual o limite do MEI?', dois)).toBeNull();
    expect(acha('qual o teto do MEI?', dois)).toBe('mei-teto');
    expect(acha('quanto o MEI pode faturar?', dois)).toBe('mei-limite');
  });
  it('só o aprovado, e sem recado de bastidor: rascunho, "confirmar com o DP" e "digite menu" nunca chegam ao cliente', () => {
    for (const t of ['quanto de pró-labore eu tiro?', 'como funciona o décimo terceiro?', 'cadê a guia do mês?', 'o que é o imposto seletivo?']) expect(acha(t), t).toBeNull();
    expect(acha('quanto de pró-labore eu tiro?', BASE.map(i => ({ ...i, aprovado: true })))).toBe('rascunho');
    for (const nota of ['Confirmar com a equipe antes.', 'confirmar com o fiscal', 'Confirmar com o contábil', 'Responda MENU para voltar']) expect(acha('como funcionam as férias?', [I('ferias', 'férias', 'Texto. ' + nota)]), nota).toBeNull();
    expect(acha('como funcionam as férias?', [I('ferias', 'férias', '   ')])).toBeNull();
    expect(temasDaReforma(BASE).map(i => i.id)).toEqual(['reforma-o-que-muda', 'reforma-simples', 'reforma-split-payment', 'reforma-quando']);
  });
  it('"reforma tributária" sozinha não escolhe um tema (quem responde é a enquete); texto vazio ou enorme, ninguém', () => {
    for (const t of ['reforma tributária', 'reforma tributaria', 'me fala da reforma tributária', 'dúvida sobre a reforma tributária', '', 'oi', '???']) expect(acha(t), t).toBeNull();
    // a história comprida, com a pergunta no meio, é para uma pessoa ler
    expect(acha('Boa tarde, meu marido tem uma oficina pequena e a irmã dele quer entrar de sócia, só que ela já tem uma loja de roupa no nome dela, e a gente ficou sem saber qual o limite do MEI nesse caso, porque o contador antigo falava uma coisa e o banco fala outra')).toBeNull();
  });
});

describe('emMensagens: a resposta da base em até 3 mensagens, no jeito dela, sem perder nada', () => {
  it('nada se perde: o ponto do valor e do endereço não corta a frase', () => {
    const m = emMensagens('O limite é de R$ 81.000,00 por ano. Depois disso muda. Veja em site.com.br agora.');
    expect(m.join(' ')).toBe('O limite é de R$ 81.000,00 por ano. Depois disso muda. Veja em site.com.br agora');
    expect(emMensagens('Vale a versão 2.0 do sistema. E o item 3.1 do contrato.').join(' ')).toBe('Vale a versão 2.0 do sistema. E o item 3.1 do contrato');
  });
  it('até 3 mensagens, cada uma sem ponto no final, e a ordem fica', () => {
    const frases = Array.from({ length: 12 }, (_, i) => 'Esta é a frase número ' + (i + 1) + ' de uma resposta bem comprida da base do escritório, para ver onde ela corta.');
    const m = emMensagens(frases.join(' '));
    expect(m).toHaveLength(3);
    // (o ponto só some no fim de cada mensagem)
    expect(m.join(' ').replace(/\./g, '')).toBe(frases.join(' ').replace(/\./g, ''));
    for (const x of m) expect(x).not.toMatch(/\.$/);
    expect(emMensagens('Uma frase só.')).toEqual(['Uma frase só']);
    expect(emMensagens('Primeiro parágrafo.\n\nSegundo parágrafo.\nTerceiro.\nQuarto.')).toEqual(['Primeiro parágrafo. Segundo parágrafo. Terceiro. Quarto']);
    expect(emMensagens('')).toEqual([]);
  });
  it('sem dois-pontos, sem aspas, sem exclamação, e a hora como 10h30', () => {
    const m = emMensagens('Atenção: o prazo é "dia 20"! Atendemos das 8:00 às 17:30. Mande: notas, extratos e recibos.');
    expect(m.join(' ')).toBe('Atenção, o prazo é dia 20. Atendemos das 8h00 às 17h30. Mande, notas, extratos e recibos');
    for (const x of m) expect(errosDaFrase(x), x).toBe('');
    for (const i of BASE.filter(x => x.aprovado)) for (const x of emMensagens(i.resposta)) expect(x, x).not.toMatch(/[:"!]|\.$/);
  });
});

describe('o que é dúvida e o que fala da reforma', () => {
  it('pareceDuvida', () => {
    for (const t of ['qual o limite do MEI?', 'como abrir empresa', 'queria saber se posso ter funcionário', 'tenho uma dúvida', 'o que muda com a reforma', 'vale a pena sair do Simples', 'é verdade que o MEI vai acabar', 'MEI paga imposto?']) expect(pareceDuvida(t), t).toBe(true);
    for (const t of ['bom dia', 'obrigado', 'sim', 'Maria da Silva', 'sexta de manhã', 'limite do MEI']) expect(pareceDuvida(t), t).toBe(false);
  });
  it('falaDaReforma, com e sem acento e com erro de digitação', () => {
    for (const t of ['reforma tributária', 'Reforma Tributaria', 'refroma tributaria', 'reforma tributra', 'como fica a reforma dos impostos?', 'o que é CBS?', 'e o IBS', 'split payment', 'split paiment', 'imposto seletivo', 'vai ter IVA?']) expect(falaDaReforma(t), t).toBe(true);
    for (const t of ['vou reformar a loja', 'reforma da casa', 'isso reforça o pedido', 'imposto do mês', 'pagamento da guia', 'quero dividir o pagamento', 'oi']) expect(falaDaReforma(t), t).toBe(false);
  });
});

describe('a dúvida que a base responde', () => {
  it('responde com o item, em mensagens curtas, e pergunta por escrito se ajudou', () => {
    const p = comecarADuvida('', 'qual o limite do MEI?', vozDaSona(), K)!;
    expect(falasDe(p)).toEqual([...emMensagens(item('mei-limite').resposta), 'Consegui te ajudar?']);
    expect(emMensagens(item('mei-limite').resposta).length).toBeLessThanOrEqual(3);
    expect(p.detalhe).toMatchObject({ etapa: 'ajudou', duvida: { id: 'mei-limite', titulo: 'Limite do MEI', setor: 'fiscal' } });
    expect([p.enquete, p.encaminhar, p.encerrar]).toEqual([undefined, undefined, undefined]);
    // com a saudação na frente
    expect(falasDe(comecarADuvida('Tudo ótimo 😊', 'qual o limite do MEI?', vozDaSona(), K))[0]).toBe('Tudo ótimo 😊');
  });
  it('não é com ela: o que não é pergunta, o que a base não tem e o que não foi aprovado', () => {
    for (const t of ['limite do MEI', 'qual a taxa de juros do cartão?', 'quanto de pró-labore eu tiro?', 'preciso do extrato do Simples', 'bom dia', 'qual o limite do MEI e quanto vocês cobram?']) expect(comecarADuvida('', t, vozDaSona(), K), t).toBeNull();
    expect(comecarADuvida('', 'qual o limite do MEI?', vozDaSona(), { ...K, itens: [] })).toBeNull();
  });
  it.each(['sim', 'Sim, obrigado', 'ajudou sim', 'conseguiu', 'agora entendi', 'ok', 'obrigada', '👍', 'era só isso', 'perfeito, valeu'])('"%s": ajudou; a dúvida que não vende termina com a despedida, sem convite e sem chamar ninguém', t => {
    const { fim, u } = duvida('como funcionam as férias?', [t]);
    expect(falasDe(fim)).toEqual(['Que bom 😊', 'Quando precisar é só me chamar 😊']);
    expect(fim).toMatchObject({ encerrar: true, detalhe: { etapa: 'feito' } });
    expect([fim!.encaminhar, fim!.enquete, u!.ajudou]).toEqual([undefined, undefined, true]);
  });
  it.each(['não', 'não entendi', 'não ajudou', 'mais ou menos', 'ainda tenho dúvida', 'não era isso', 'quero falar com alguém', 'nao ficou claro'])('"%s": não ajudou; ela passa a uma pessoa, com o resumo, sem insistir', t => {
    const { fim, u } = duvida('qual o limite do MEI?', [t]);
    expect(falasDe(fim)).toEqual(['Sem problema, vou pedir para alguém ver isso com você']);
    expect(fim!.detalhe.etapa).toBe('feito');
    // a pessoa é de quem cuida da conversa (o setor do item): aqui não se encerra nem se convida
    expect([fim!.encerrar, fim!.enquete, fim!.depois]).toEqual([undefined, undefined, undefined]);
    expect(u).toMatchObject({ ajudou: false, setor: 'fiscal' });
    expect(resumoDaDuvida(u!)).toBe('Leu a resposta pronta sobre limite do MEI e ainda ficou com dúvida');
  });
  it('vago: pergunta de novo uma vez; na segunda, a pessoa', () => {
    const um = duvida('qual o limite do MEI?', ['hum, sei lá']);
    expect(falasDe(um.fim)).toEqual(['Me diz, consegui tirar a sua dúvida?']);
    expect(um.d.etapa).toBe('ajudou');
    const dois = duvida('qual o limite do MEI?', ['hum, sei lá', 'talvez']);
    expect(falasDe(dois.fim)).toEqual(['Sem problema, vou pedir para alguém ver isso com você']);
    expect(dois.d.etapa).toBe('feito');
    expect(resumoDaDuvida(dois.u!)).toBe('Perguntou e a Sona não tinha a resposta pronta: talvez (antes, leu a resposta sobre limite do MEI)');
    expect(duvida('qual o limite do MEI?', ['hum, sei lá', 'sim']).fim!.responder).toBe('Que bom 😊');
    for (const t of ['oi', 'bom dia', '...']) expect(duvida('qual o limite do MEI?', [t]).fim, t).toBeNull();
  });
  it('outra pergunta no lugar do sim: a que a base tem, ela responde; a que não tem, uma pessoa responde (ela não inventa)', () => {
    const outra = duvida('qual o limite do MEI?', ['e como abrir um MEI?']);
    expect(falasDe(outra.fim)).toEqual([...emMensagens(item('mei-abrir').resposta), 'Deu para tirar a sua dúvida?']);
    expect(outra.u).toMatchObject({ id: 'mei-abrir', titulo: 'Como abrir MEI' });
    const semResposta = duvida('qual o limite do MEI?', ['e posso ter dois funcionários?']);
    expect(falasDe(semResposta.fim)).toEqual(['Essa eu prefiro que uma pessoa te responda, para não te passar nada errado']);
    expect(semResposta.d.etapa).toBe('feito');
    expect(resumoDaDuvida(semResposta.u!)).toBe('Perguntou e a Sona não tinha a resposta pronta: e posso ter dois funcionários? (antes, leu a resposta sobre limite do MEI)');
    // a mesma pergunta de novo não repete a mesma resposta: vai para a pessoa
    expect(duvida('qual o limite do MEI?', ['qual o limite do MEI?']).fim!.responder).toBe(F.naoSei[0]);
    // "sim, mas tenho outra dúvida": ela pede a dúvida
    const tem = duvida('como funcionam as férias?', ['sim, mas tenho outra dúvida']);
    expect(falasDe(tem.fim)).toEqual(['Me conta, qual é a sua dúvida?']);
    expect(tem.d.etapa).toBe('outraDuvida');
    expect(duvida('como funcionam as férias?', ['tenho outra dúvida', 'limite do MEI']).u!.id).toBe('mei-limite');
    expect(duvida('como funcionam as férias?', ['tenho outra dúvida', 'não, era só isso']).fim).toMatchObject({ encerrar: true });
    expect(duvida('como funcionam as férias?', ['tenho outra dúvida', 'nada não']).fim).toMatchObject({ encerrar: true });
    expect(duvida('como funcionam as férias?', ['tenho outra dúvida', 'ok']).fim).toBeNull();
    // "sim" no lugar da dúvida: pede uma vez; depois, uma pessoa
    expect(falasDe(duvida('como funcionam as férias?', ['tenho outra dúvida', 'sim']).fim)).toEqual(['Pode me escrever a sua dúvida?']);
    expect(duvida('como funcionam as férias?', ['tenho outra dúvida', 'sim', 'sim']).d.etapa).toBe('feito');
    const naoSabe = duvida('como funcionam as férias?', ['tenho outra dúvida', 'meu sócio pode sair da empresa?']);
    expect(falasDe(naoSabe.fim)).toEqual([F.naoSei[0]]);
    expect(resumoDaDuvida(naoSabe.u!)).toBe('Perguntou e a Sona não tinha a resposta pronta: meu sócio pode sair da empresa? (antes, leu a resposta sobre férias)');
  });
});

describe('o convite da consultoria depois da dúvida: uma vez, gentil, e o "não" encerra', () => {
  it('a dúvida que vende (MEI, regime, imposto) termina no convite, por escrito, quando a oferta está ligada', () => {
    const { fim, u, d } = duvida('qual o limite do MEI?', ['sim']);
    expect(falasDe(fim)).toEqual(['Que bom 😊', 'Se quiser olhar o seu caso com calma, dá para marcar uma consultoria', 'Quer que eu te conte como funciona?']);
    expect([fim!.enquete, fim!.encaminhar, fim!.encerrar]).toEqual([undefined, undefined, undefined]);
    expect(d).toMatchObject({ etapa: 'convite', duvida: { id: 'mei-limite', ajudou: true, convidou: true } });
    expect(d.consultoria).toBeUndefined();
    expect(u!.convidou).toBe(true);
    // a de abrir empresa já convida com o tema
    expect(duvida('como abrir um MEI?', ['sim']).fim!.mais).toEqual(['Se quiser olhar a abertura da sua empresa com calma, dá para marcar uma consultoria']);
  });
  it('com a oferta desligada, nada é oferecido: só a despedida', () => {
    const { fim, falas } = duvida('qual o limite do MEI?', ['sim'], { k: SEM_OFERTA });
    expect(falasDe(fim)).toEqual(['Que bom 😊', 'Quando precisar é só me chamar 😊']);
    expect(fim).toMatchObject({ encerrar: true });
    expect(falas.join(' ')).not.toMatch(/consultoria/i);
  });
  it.each(['não', 'não, obrigado', 'agora não', 'deixa pra lá', 'vou pensar', 'não precisa', 'depois eu vejo'])('"%s" ao convite: despede-se, sem protocolo e sem insistir', t => {
    const { fim } = duvida('qual o limite do MEI?', ['sim', t]);
    expect(F.tchau).toContain(fim!.responder);
    expect(falasDe(fim)).toHaveLength(1);
    expect(fim).toMatchObject({ encerrar: true, detalhe: { etapa: 'feito' } });
    expect([fim!.encaminhar, fim!.enquete]).toEqual([undefined, undefined]);
  });
  it('"sim" ao convite: a consultoria começa (a enquete do tema, ou já a explicação quando a dúvida tem tema)', () => {
    const semTema = duvida('qual o limite do MEI?', ['sim', 'quero sim']);
    expect(semTema.fim!.enquete).toMatchObject({ tipo: 'tema' });
    expect(semTema.d).toMatchObject({ etapa: 'tema', consultoria: { de: 'duvida' } });
    expect(semTema.d.duvida).toBeUndefined();
    const comTema = duvida('como abrir um MEI?', ['sim', 'sim']);
    expect(comTema.d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Abrir minha empresa', de: 'duvida' } });
    expect(falasDe(comTema.fim).join(' / ')).toMatch(/R\$ 350,00 \/ .*reserv.* um horário para você\?$/);
    // e a venda segue até a confirmação por escrito
    const fechou = duvida('como abrir um MEI?', ['sim', 'sim', 'sim', 'sexta de manhã', 'Maria da Silva', 'pode confirmar']);
    expect(fechou.fim).toMatchObject({ encaminhar: 'dona', comoDizer: FRASES_DA_CONSULTORIA.fechou, detalhe: { consultoria: { assinou: true, nome: 'Maria da Silva' } } });
  });
  it('perguntou da consultoria no convite ("quanto custa?", "é online?"): ouve a resposta e a conversa da consultoria começa', () => {
    const p = duvida('qual o limite do MEI?', ['sim', 'quanto custa?']);
    expect(p.fim).toMatchObject({ responder: 'O investimento é de R$ 350,00', enquete: { tipo: 'tema' } });
    const caro = duvida('como abrir um MEI?', ['sim', 'é online?']);
    expect(caro.d.etapa).toBe('oferta');
    expect(falasDe(caro.fim).join(' ')).toMatch(/por vídeo ou aqui no escritório/);
  });
  it('respondeu o convite com outra dúvida: a base responde, e o convite não volta uma segunda vez', () => {
    const outra = duvida('qual o limite do MEI?', ['sim', 'e como abrir um MEI?']);
    expect(outra.u).toMatchObject({ id: 'mei-abrir', convidou: true });
    expect(outra.d.etapa).toBe('ajudou');
    const fim = duvida('qual o limite do MEI?', ['sim', 'e como abrir um MEI?', 'sim']);
    expect(F.queBom).toContain(fim.fim!.responder);
    expect(F.tchau).toContain(fim.fim!.depois);
    expect(fim.fim).toMatchObject({ encerrar: true });
    expect(fim.falas.filter(f => /marcar uma consultoria/.test(f))).toHaveLength(1);
    // a dúvida que ela não sabe vai para a pessoa
    const naoSabe = duvida('qual o limite do MEI?', ['sim', 'posso ter dois funcionários?']);
    expect(falasDe(naoSabe.fim)).toEqual([F.naoSei[0]]);
    expect(naoSabe.d.etapa).toBe('feito');
  });
  it('no convite, "ok" e "obrigado" não respondem nada; o texto estranho ganha uma segunda chance e depois vai para a pessoa', () => {
    for (const t of ['obrigado', 'valeu', 'oi']) expect(duvida('qual o limite do MEI?', ['sim', t]).fim, t).toBeNull();
    // "ok" e o 👍 ao "quer que eu te conte como funciona?" são um sim: ela conta (e só conta, nada fica marcado)
    for (const t of ['ok', '👍', 'pode ser']) expect(duvida('qual o limite do MEI?', ['sim', t]).d, t).toMatchObject({ etapa: 'tema', consultoria: { de: 'duvida' } });
    const um = duvida('qual o limite do MEI?', ['sim', 'hmm sei lá']);
    expect(falasDe(um.fim)).toEqual(['Desculpa, não entendi direitinho', 'Quer saber como funciona?']);
    expect(um.d.etapa).toBe('convite');
    const dois = duvida('qual o limite do MEI?', ['sim', 'hmm sei lá', 'hmm']);
    expect(dois.d.etapa).toBe('feito');
    expect(F.pessoa).toContain(dois.fim!.responder);
    expect(duvida('qual o limite do MEI?', ['sim', 'hmm sei lá', 'não']).fim).toMatchObject({ encerrar: true });
  });
  it('pediu a consultoria em qualquer ponto da dúvida: ela começa; "não quero consultoria" não pede', () => {
    const p = duvida('qual o limite do MEI?', ['vocês fazem consultoria?']);
    expect(p.d.consultoria).toMatchObject({ de: 'duvida' });
    expect(p.fim!.enquete?.tipo).toBe('tema');
    expect(duvida('como abrir um MEI?', ['quero uma consultoria']).d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Abrir minha empresa' } });
    const k = duvida('qual o limite do MEI?', ['quanto custa a consultoria?']);
    expect(k.fim!.responder).toBe('O investimento é de R$ 350,00');
    // com a oferta desligada, o pedido vai para a Dona
    expect(duvida('qual o limite do MEI?', ['quero uma consultoria'], { k: SEM_OFERTA }).fim).toMatchObject({ encaminhar: 'dona', comoDizer: FRASES_DA_CONSULTORIA.pediu });
    expect(duvida('qual o limite do MEI?', ['sim', 'não quero consultoria']).fim).toMatchObject({ encerrar: true });
  });
});

describe('a reforma tributária: a enquete dos temas aprovados', () => {
  it('abre com os temas aprovados, a consultoria e a outra dúvida; a pergunta pede o tema (nunca sim ou não)', () => {
    const p = comecarAReforma('', vozDaSona(), K, true)!;
    expect(p.enquete).toMatchObject({ tipo: 'reforma', pergunta: 'Qual é a sua dúvida sobre a reforma?' });
    expect(opcoes(p)).toEqual([...TEMAS, 'Quero uma consultoria', 'Outra dúvida', 'Selecionei errado 😢']);
    expect(p.detalhe).toMatchObject({ etapa: 'reforma', doMenu: true, duvida: { reforma: true } });
    // escreveu (não veio do menu): sem o "Selecionei errado"; com a oferta desligada, sem a consultoria
    expect(opcoes(comecarAReforma('', vozDaSona(), K))).toEqual([...TEMAS, 'Quero uma consultoria', 'Outra dúvida']);
    expect(opcoes(comecarAReforma('', vozDaSona(), SEM_OFERTA))).toEqual([...TEMAS, 'Outra dúvida']);
    expect(TEMAS).toEqual(temasDaReforma(BASE).map(tituloDoItem));
  });
  it('sem tema aprovado: o convite da consultoria (com a oferta ligada) ou nada (segue como antes)', () => {
    const semTemas = { ...K, itens: BASE.filter(i => !/^reforma-/.test(i.id)) };
    const p = comecarAReforma('', vozDaSona(), semTemas)!;
    expect(falasDe(p)).toEqual(['Se quiser olhar a reforma tributária com calma, dá para marcar uma consultoria', 'Quer que eu te conte como funciona?']);
    expect(p.detalhe).toMatchObject({ etapa: 'convite', consultoria: { tema: 'Reforma tributária', de: 'duvida' } });
    expect(comecarAReforma('', vozDaSona(), { ...semTemas, oferta: SEM_CONSULTORIA })).toBeNull();
    // o rascunho da reforma não vira tema
    expect(comecarAReforma('', vozDaSona(), { ...SEM_OFERTA, itens: [item('reforma-rascunho')] })).toBeNull();
  });
  it('tocou num tema: a resposta e o "consegui te ajudar?"; ajudou, os temas que faltam, sem repetir o que ele já leu', () => {
    const um = reforma(['@O que muda com a reforma']);
    expect(falasDe(um.fim)).toEqual([...emMensagens(item('reforma-o-que-muda').resposta), 'Consegui te ajudar?']);
    expect(um.u).toMatchObject({ id: 'reforma-o-que-muda', reforma: true, vistas: ['reforma-o-que-muda'] });
    expect(um.fim!.enquete).toBeUndefined();
    const dois = reforma(['@O que muda com a reforma', 'sim']);
    expect(dois.fim).toMatchObject({ responder: 'Que bom 😊', enquete: { tipo: 'reforma', pergunta: 'Qual outro ponto da reforma você quer ver?' } });
    // depois da primeira leitura, a saída é "Era só isso" (a fala é do cliente: sem "obrigado")
    expect(opcoes(dois.fim)).toEqual(['Simples na reforma', 'Split payment', 'Quando começa a reforma', 'Quero uma consultoria', 'Outra dúvida', 'Era só isso']);
    // o toque no tema já lido não repete a resposta
    expect(reforma(['@O que muda com a reforma', 'sim', '@O que muda com a reforma']).fim).toBeNull();
    expect(reforma(['@O que muda com a reforma', '@O que muda com a reforma']).fim).toBeNull();
    expect(reforma(['@Tema que não existe']).fim).toBeNull();
    // pode ler outro tema sem responder o "ajudou"
    expect(reforma(['@O que muda com a reforma', '@Split payment']).u!.vistas).toEqual(['reforma-o-que-muda', 'reforma-split-payment']);
  });
  it('leu todos os temas: o convite da consultoria sobre a reforma, uma vez', () => {
    const tudo = reforma(TEMAS.flatMap(t => ['@' + t, 'sim']));
    expect(falasDe(tudo.fim).slice(1)).toEqual(['Se quiser olhar a reforma tributária com calma, dá para marcar uma consultoria', 'Quer que eu te conte como funciona?']);
    expect(tudo.d).toMatchObject({ etapa: 'convite', duvida: { convidou: true, vistas: temasDaReforma(BASE).map(i => i.id) } });
    expect(tudo.fim!.enquete).toBeUndefined();
    const quis = reforma([...TEMAS.flatMap(t => ['@' + t, 'sim']), 'sim']);
    expect(quis.d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Reforma tributária', de: 'duvida' } });
    expect(reforma([...TEMAS.flatMap(t => ['@' + t, 'sim']), 'não']).fim).toMatchObject({ encerrar: true });
    // com a oferta desligada, o fim é a despedida
    expect(reforma(TEMAS.flatMap(t => ['@' + t, 'sim']), { k: SEM_OFERTA }).fim).toMatchObject({ encerrar: true });
  });
  it('"Era só isso": despede sem convidar (a enquete já tinha a consultoria); "Quero uma consultoria" começa a venda; "Outra dúvida" pede a dúvida', () => {
    const fim = reforma(['@O que muda com a reforma', 'sim', '@Era só isso']);
    expect(falasDe(fim.fim)).toHaveLength(1);
    expect(F.tchau).toContain(fim.fim!.responder);
    expect(fim.fim).toMatchObject({ encerrar: true, detalhe: { etapa: 'feito' } });
    expect(reforma(['@O que muda com a reforma', 'sim', '@Era só isso', '@Era só isso']).fim).toBeNull();
    const quer = reforma(['@Quero uma consultoria']);
    expect(quer.d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Reforma tributária', de: 'duvida' } });
    expect(quer.fim!.enquete).toBeUndefined();
    expect(reforma(['@Quero uma consultoria'], { k: SEM_OFERTA }).fim).toMatchObject({ encaminhar: 'dona' });
    const outra = reforma(['@Outra dúvida']);
    expect(falasDe(outra.fim)).toEqual(['Me conta, qual é a sua dúvida?']);
    expect(outra.d).toMatchObject({ etapa: 'outraDuvida', duvida: { reforma: true } });
    expect(reforma(['@Outra dúvida', '@Outra dúvida']).fim).toBeNull();
    expect(reforma(['@Outra dúvida', 'o Simples vai acabar?']).u!.id).toBe('reforma-simples');
    expect(reforma(['@Outra dúvida', 'qual o limite do MEI?']).u!.id).toBe('mei-limite');
  });
  it('escreveu em vez de tocar: na reforma, o assunto já é ela ("e o Simples?"); o que ela não sabe vai para a pessoa', () => {
    expect(reforma(['e o Simples?']).u!.id).toBe('reforma-simples');
    expect(reforma(['split paiment']).u!.id).toBe('reforma-split-payment');
    expect(reforma(['quando começa?']).u!.id).toBe('reforma-quando');
    expect(reforma(['@O que muda com a reforma', 'e o Simples, vai acabar?']).u).toMatchObject({ id: 'reforma-simples', vistas: ['reforma-o-que-muda', 'reforma-simples'] });
    const naoSabe = reforma(['e a alíquota do meu produto, quanto fica?']);
    expect(falasDe(naoSabe.fim)).toEqual([F.naoSei[0]]);
    expect(naoSabe.d.etapa).toBe('feito');
    expect(resumoDaDuvida(naoSabe.u!)).toBe('Perguntou e a Sona não tinha a resposta pronta: e a alíquota do meu produto, quanto fica? (estava vendo a reforma tributária)');
    // "não" e "era só isso" escritos: despede, sem chamar ninguém
    for (const t of ['não', 'era só isso', 'nada', 'não tenho dúvida']) expect(reforma([t]).fim, t).toMatchObject({ encerrar: true });
    for (const t of ['ok', 'obrigado', 'oi']) expect(reforma([t]).fim, t).toBeNull();
    expect(reforma(['quero uma consultoria']).d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Reforma tributária' } });
  });
  it('não ajudou na reforma: uma pessoa, com o tema no resumo', () => {
    const { fim, u } = reforma(['@Split payment', 'não entendi']);
    expect(F.pessoa).toContain(fim!.responder);
    expect(resumoDaDuvida(u!)).toBe('Leu a resposta pronta sobre split payment e ainda ficou com dúvida');
    expect(resumoDaDuvida({ reforma: true })).toBe('Tem uma dúvida sobre a reforma tributária');
    expect(resumoDaDuvida({})).toBe('Tem uma dúvida');
    expect([duvidaEscolhida({ reforma: true }), duvidaEscolhida({})]).toEqual(['reforma tributária', 'a sua dúvida']);
  });
  it('voltar, repetir e o que é resposta para ela', () => {
    const lendo = reforma(['@Split payment']).d, naEnquete = reforma().d, convite = duvida('qual o limite do MEI?', ['sim']).d, ajudou = duvida('qual o limite do MEI?').d;
    // "Selecionei errado": volta aos temas, do zero; já na enquete, é com o menu; fora da reforma não há para onde voltar
    expect(voltarNaDuvida(lendo, 'Sem problema', vozDaSona(), K)).toMatchObject({ responder: 'Sem problema', enquete: { tipo: 'reforma' }, detalhe: { duvida: { reforma: true } } });
    expect(opcoes(voltarNaDuvida(lendo, '', vozDaSona(), K))).toContain('O que muda com a reforma');
    expect([voltarNaDuvida(naEnquete, '', vozDaSona(), K), voltarNaDuvida(ajudou, '', vozDaSona(), K)]).toEqual([null, null]);
    // a pergunta do ar, outra vez
    expect(repetirADuvida(naEnquete, 'Tudo ótimo 😊', vozDaSona(), K)).toMatchObject({ responder: 'Tudo ótimo 😊', enquete: { tipo: 'reforma' } });
    expect(falasDe(repetirADuvida(ajudou, '', vozDaSona(), K))).toEqual(['Me diz, consegui tirar a sua dúvida?']);
    expect(falasDe(repetirADuvida(convite, '', vozDaSona(), K))).toEqual(['Quer que eu te conte como funciona?']);
    expect(falasDe(repetirADuvida(reforma(['@Outra dúvida']).d, '', vozDaSona(), K))).toEqual(['Me conta, qual é a sua dúvida?']);
    expect([respondeDaDuvida(ajudou, 'qualquer coisa'), respondeDaDuvida(convite, 'sim'), respondeDaDuvida(convite, 'vou pensar'), respondeDaDuvida(convite, 'quanto custa?'), respondeDaDuvida(convite, 'e o Simples?')]).toEqual([true, true, true, true, true]);
    expect([respondeDaDuvida(convite, 'boleto do honorário'), respondeDaDuvida(naEnquete, 'meu funcionário faltou')]).toEqual([false, false]);
    expect(mudaADuvida()).toBe(false);
    // depois de ir para a pessoa ou de se despedir, ela não fala mais por aqui (salvo outra dúvida que a base responde)
    for (const t of ['sim', 'não', 'obrigado', 'hmm']) expect(duvida('qual o limite do MEI?', ['não', t]).fim, t).toBeNull();
    expect(duvida('como funcionam as férias?', ['sim', 'qual o limite do MEI?']).u!.id).toBe('mei-limite');
  });
});

describe('o jeito da Sona nas frases das dúvidas', () => {
  it('todas as frases do arquivo passam no verificador', () => {
    const erradas = Object.entries(F).flatMap(([chave, frases]) => frases.map(f => [chave, f, errosDaFrase(f)])).filter(([, , e]) => e);
    expect(erradas).toEqual([]);
    for (const f of Object.values(F).flat()) {
      expect(f, f).not.toMatch(/[.;,]\s*(\p{Extended_Pictographic}\s*)*$/u);
      expect(f, f).not.toMatch(/\bSona\b|ele\(a\)|\(a\)|\bobrigado\b|\bsetor\b|\bcadastro\b|\bequipe\b/i);
      expect((f.match(/\?/g) || []).length, f).toBeLessThanOrEqual(1);
    }
  });
  it('as opções das enquetes: sem "obrigado" (quem fala é o cliente, ele ou ela), e nenhuma pergunta de sim ou não vira enquete', () => {
    const vistas = new Set<string>();
    for (const respostas of [[], ['@O que muda com a reforma', 'sim'], TEMAS.flatMap(t => ['@' + t, 'sim'])]) {
      const { passos } = reforma(respostas);
      for (const p of [comecarAReforma('', vozDaSona(), K, true), ...passos]) {
        if (!p?.enquete) continue;
        expect(p.enquete.tipo).toBe('reforma');
        // a pergunta da enquete pede um tema: começa com "qual" e nunca com "quer", "posso", "consegui"
        expect(semAcento(p.enquete.pergunta), p.enquete.pergunta).toMatch(/\bqual\b/);
        expect(semAcento(p.enquete.pergunta), p.enquete.pergunta).not.toMatch(/^(quer|posso|consegui|deu|ficou|gostaria)\b/);
        for (const o of opcoes(p)!) { vistas.add(o); expect(errosDaFrase(o), o).toBe(''); expect(o, o).not.toMatch(/^(sim|n[aã]o)$/i); }
      }
    }
    expect([...vistas]).toEqual(expect.arrayContaining(['Era só isso', 'Outra dúvida', 'Quero uma consultoria']));
    // "consegui te ajudar?" e o convite são sempre escritos
    for (const respostas of [['sim'], ['não'], ['hmm'], ['sim', 'hmm sei lá']]) expect(duvida('qual o limite do MEI?', respostas).passos.filter(p => p?.enquete)).toEqual([]);
  });
  it('em conversas inteiras, com o sorteio variando: tudo o que ela diz passa no verificador e nenhuma palavra de confirmação volta em menos de 4 mensagens', () => {
    const ROTEIROS: [string, string[]][] = [
      ['', TEMAS.flatMap(t => ['@' + t, 'sim']).concat(['sim', 'sim', 'sexta', 'Ana Lima', 'sim'])],
      ['', ['@O que muda com a reforma', 'sim', '@Split payment', 'obrigado', '@Outra dúvida', 'qual o limite do MEI?', 'sim', '@Era só isso']],
      ['', ['e o Simples?', 'sim', 'split paiment', 'não entendi']],
      ['qual o limite do MEI?', ['hum, sei lá', 'sim', 'hmm sei lá', 'como abrir um MEI?', 'sim']],
      ['qual o limite do MEI?', ['sim', 'quanto custa?', '@Pagar menos imposto', 'tá caro', 'não']],
      ['como funcionam as férias?', ['tenho outra dúvida', 'sim', 'como abrir um MEI?', 'ajudou', 'vou pensar']],
      ['como abrir um MEI?', ['e o limite do MEI?', 'e posso ter dois funcionários?']],
    ];
    const repetiu: string[] = [];
    for (const [n, [primeira, respostas]] of ROTEIROS.entries()) {
      for (let s = 0; s < 40; s++) {
        const o = { sorteio: (s * 0.6180339) % 1 };
        const { falas } = primeira ? duvida(primeira, respostas, o) : reforma(respostas, o);
        expect(falas.length).toBeGreaterThan(3);
        falas.forEach((f, i) => {
          expect(errosDaFrase(f), f).toBe('');
          expect(f, f).not.toMatch(/\.\s*$|\bSona\b/);
          const antes = falas.slice(Math.max(0, i - MENSAGENS_SEM_REPETIR), i).map(semAcento);
          for (const [r, peso] of FAMILIAS) if (peso === 3 && r.test(semAcento(f)) && antes.some(a => r.test(a))) repetiu.push(n + ' | ' + r.source + ' | ' + falas.slice(Math.max(0, i - MENSAGENS_SEM_REPETIR), i + 1).join(' / '));
        });
      }
    }
    expect([repetiu.length, repetiu.slice(0, 3)]).toEqual([0, []]);
  });
});
