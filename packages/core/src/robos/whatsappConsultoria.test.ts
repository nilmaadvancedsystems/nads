import { describe, expect, it } from 'vitest';
import { errosDaFrase, FAMILIAS, MENSAGENS_SEM_REPETIR, semAcento, ultimasDitas, vozDaSona } from './whatsappJeitoDaSona';
import {
  comecarAConsultoria, consultoriaEscolhida, convidarParaAConsultoria, FRASES_DA_CONSULTORIA as F, lerConsultoria, mudaAConsultoria, naoQuerAConsultoria, passoDaConsultoria, pediuConsultoria,
  perguntouDaConsultoria, repetirAConsultoria, respondeDaConsultoria, resumoDaConsultoria, SEM_CONSULTORIA, temaDaConsultoria, voltarNaConsultoria, type Consultoria, type DaConsultoria, type OfertaDeConsultoria,
} from './whatsappConsultoria';
import type { Detalhe, PassoDoDetalhe } from './whatsappDocumento';

const AGORA = Date.parse('2026-12-23T17:20:00Z');   // 14h20 de quarta, 23/12/2026
const OFERTA: OfertaDeConsultoria = { ativa: true, valor: 'R$ 350,00', duracao: '1 hora', formato: 'por vídeo ou aqui no escritório', pagamento: 'por Pix, na hora de confirmar o horário' };
const K: DaConsultoria = { oferta: OFERTA, quem: 'a Rita' };
const SEM_VALOR: DaConsultoria = { oferta: { ativa: true, valor: '', duracao: '', formato: '', pagamento: '' }, quem: 'a Rita' };
const TEMAS = ['Abrir minha empresa', 'Reforma tributária', 'Pagar menos imposto', 'Organizar minha empresa', 'Outro tema'];
const REFORMA = '@Reforma tributária';
/** as mensagens de um passo, na ordem em que o cliente lê */
const falasDe = (p: PassoDoDetalhe | null): string[] => (p ? [p.responder, ...(p.mais || []), p.depois, p.enquete?.pergunta].filter((x): x is string => !!x) : []);
/**
 * A conversa desde o toque em "Marcar uma consultoria" (ou desde o que ele escreveu, em `escreveu`). "@x" = tocou na opção x da enquete
 * do tema; o resto ele escreveu. A voz guarda o que ela disse, como o robô guarda (ultimasDitas). O passo null não muda nada.
 */
function conversa(respostas: string[], { k = K, sorteio = 0, escreveu = '', agora = AGORA }: { k?: DaConsultoria; sorteio?: number; escreveu?: string; agora?: number } = {}) {
  let ditas: string[] = [];
  const inicio = comecarAConsultoria('', escreveu, vozDaSona(sorteio, ditas), k, !escreveu);
  let p = inicio;
  ditas = ultimasDitas(ditas, falasDe(p));
  const passos: (PassoDoDetalhe | null)[] = [], falas = [...falasDe(p)];
  for (const r of respostas) {
    const q = passoDaConsultoria(p.detalhe, r.replace(/^@/, ''), vozDaSona(sorteio, ditas), k, r.startsWith('@') ? 'tema' : undefined, agora);
    passos.push(q);
    if (!q) continue;
    p = q;
    ditas = ultimasDitas(ditas, falasDe(q));
    falas.push(...falasDe(q));
  }
  const c = p.detalhe.consultoria!;
  return { inicio, passos, fim: passos[passos.length - 1] ?? null, d: p.detalhe, c, falas, resumo: resumoDaConsultoria(c) };
}
const ATE_A_OFERTA = [REFORMA], ATE_O_DIA = [REFORMA, 'sim'], ATE_O_NOME = [REFORMA, 'sim', 'sexta de manhã'], ATE_ASSINAR = [REFORMA, 'sim', 'sexta de manhã', 'Maria da Silva'];
const opcoes = (p: PassoDoDetalhe | null) => p?.enquete?.opcoes.map(o => o.rotulo);
/** não é venda fechada */
const semAssinar = (c: Consultoria) => expect(c.assinou).toBeUndefined();

describe('a consultoria vendida pelo chat (23/12/2026): o caminho inteiro', () => {
  it('do menu à confirmação por escrito: tema, o que é, o que leva, o preço, o dia, o nome, o resumo e a assinatura', () => {
    const { inicio, passos, c, resumo } = conversa([...ATE_ASSINAR, 'sim']);
    expect(inicio.enquete).toMatchObject({ tipo: 'tema', pergunta: 'Sobre o que você quer conversar na consultoria?' });
    expect(opcoes(inicio)).toEqual([...TEMAS, 'Selecionei errado 😢']);
    // o tema: o que é, o que ele leva e o preço, e só então a pergunta de sim ou não, escrita
    expect(falasDe(passos[0]!)).toEqual([
      'Ótima escolha 😊',
      'A consultoria é uma conversa de 1 hora com a Rita, por vídeo ou aqui no escritório',
      'Você sai sabendo o que muda na sua empresa, no preço e no caixa, e o que precisa arrumar antes',
      'O investimento é de R$ 350,00',
      'Quer que eu reserve um horário para você?',
    ]);
    expect(falasDe(passos[1]!)).toEqual(['Qual dia e período ficam melhores para você?']);
    expect(falasDe(passos[2]!)).toEqual(['E qual é o seu nome completo, para eu deixar reservado?']);
    expect(falasDe(passos[3]!)).toEqual([
      'Vou deixar anotado assim, consultoria sobre a reforma tributária, sexta de manhã, com a Rita, em nome de Maria da Silva',
      'O investimento é de R$ 350,00, por Pix, na hora de confirmar o horário',
      'Posso confirmar a sua consultoria?',
    ]);
    expect(passos.slice(0, 4).map(p => [p!.enquete, p!.encaminhar, p!.encerrar])).toEqual(Array(4).fill([undefined, undefined, undefined]));
    // confirmou: vai para a Dona, com as frases da confirmação e tudo anotado
    expect(passos[4]).toMatchObject({ responder: '', encaminhar: 'dona', comoDizer: F.fechou, detalhe: { etapa: 'feito' } });
    expect(c).toMatchObject({ tema: 'Reforma tributária', quer: true, quando: 'sexta de manhã', nome: 'Maria da Silva', assinou: true, assinouEm: AGORA, valor: 'R$ 350,00', de: 'menu' });
    expect(resumo).toBe('Confirmou por escrito às 14h20 a consultoria sobre reforma tributária, em nome de Maria da Silva, prefere sexta de manhã, aceitou R$ 350,00');
  });
  it.each([
    ['Abrir minha empresa', 'Você sai sabendo o melhor tipo de empresa para o seu caso, quanto vai pagar de imposto e o passo a passo para abrir', 'a abertura da sua empresa', 'abertura de empresa'],
    ['Reforma tributária', 'Você sai sabendo o que muda na sua empresa, no preço e no caixa, e o que precisa arrumar antes', 'a reforma tributária', 'reforma tributária'],
    ['Pagar menos imposto', 'Você sai com a comparação dos regimes para a sua empresa e o caminho para pagar só o que é devido, dentro da lei', 'como pagar menos imposto', 'pagar menos imposto'],
    ['Organizar minha empresa', 'Você sai com um retrato das finanças da empresa, do pró-labore e dos lucros, e o que ajustar primeiro', 'a organização da sua empresa', 'organização da empresa'],
  ])('o tema %s: o que ele leva, como ela diz e como a Dona lê', (tema, leva, sobre, curto) => {
    const { passos, falas, resumo } = conversa(['@' + tema, 'quero', 'amanhã cedo', 'João Souza', 'pode confirmar']);
    expect(passos[0]!.mais).toContain(leva);
    expect(falas).toContain('Vou deixar anotado assim, consultoria sobre ' + sobre + ', amanhã cedo, com a Rita, em nome de João Souza');
    expect(resumo).toBe('Confirmou por escrito às 14h20 a consultoria sobre ' + curto + ', em nome de João Souza, prefere amanhã cedo, aceitou R$ 350,00');
  });
  it('"Outro tema": ele escreve o tema, que entra no resumo dela e no da Dona; a pergunta comprida fica só para a Dona', () => {
    const curto = conversa(['@Outro tema', 'MEI e Simples', 'sim', 'sexta', 'Ana Lima', 'sim']);
    expect(falasDe(curto.passos[0]!)).toEqual(['Me conta em poucas palavras, qual seria o tema?']);
    // sem o "você sai sabendo" inventado para um tema que ela não conhece
    expect(falasDe(curto.passos[1]!)).toEqual(['A consultoria é uma conversa de 1 hora com a Rita, por vídeo ou aqui no escritório', 'O investimento é de R$ 350,00', 'Quer que eu reserve um horário para você?']);
    expect(curto.falas).toContain('Vou deixar anotado assim, consultoria sobre MEI e Simples, sexta, com a Rita, em nome de Ana Lima');
    expect(curto.resumo).toBe('Confirmou por escrito às 14h20 a consultoria sobre MEI e Simples, em nome de Ana Lima, prefere sexta, aceitou R$ 350,00');
    const comprido = conversa(['@Outro tema', 'Posso ser MEI sendo sócio de outra empresa que está parada?', 'sim', 'sexta', 'Ana Lima']);
    expect(comprido.fim!.responder).toBe('Vou deixar anotado assim, consultoria sobre o que você me contou, sexta, com a Rita, em nome de Ana Lima');
    expect(comprido.resumo).toBe('Quer marcar uma consultoria sobre posso ser MEI sendo sócio de outra empresa que está parada, prefere sexta, nome Ana Lima, ainda não confirmou');
    // o tema da lista escrito em "Outro tema" vira o da lista
    expect(conversa(['@Outro tema', 'é sobre a reforma']).c.tema).toBe('Reforma tributária');
    for (const t of ['ok', 'obrigado', '👍']) expect(conversa(['@Outro tema', t]).fim, t).toBeNull();
  });
  it('escreveu que quer a consultoria, já com o tema: pula a enquete; com uma pergunta, ouve a resposta antes do tema', () => {
    const p = conversa([], { escreveu: 'quero uma consultoria para abrir minha empresa' }).inicio;
    expect(p.detalhe).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Abrir minha empresa', de: 'menu' } });
    expect(p.enquete).toBeUndefined();
    expect(p.detalhe.doMenu).toBeUndefined();
    const semTema = conversa([], { escreveu: 'quero marcar uma consultoria' }).inicio;
    expect(opcoes(semTema)).toEqual(TEMAS);   // o "Selecionei errado" só depois do menu
    const perguntou = conversa([], { escreveu: 'quanto custa uma consultoria? é online?' }).inicio;
    expect(falasDe(perguntou)).toEqual(['O investimento é de R$ 350,00', 'A conversa é por vídeo ou aqui no escritório', 'Sobre o que você quer conversar na consultoria?']);
    // com a saudação na frente, a resposta vem depois dela
    expect(falasDe(comecarAConsultoria('Pode sim', 'quanto custa a consultoria?', vozDaSona(), K))).toEqual(['Pode sim', 'O investimento é de R$ 350,00', 'Sobre o que você quer conversar na consultoria?']);
    // dois temas no mesmo texto: ela pergunta
    expect(opcoes(conversa([], { escreveu: 'consultoria para abrir empresa e pagar menos imposto' }).inicio)).toEqual(TEMAS);
  });
});

describe('a oferta é do escritório: sem `ativa` nada se oferece, e o preço nunca é inventado', () => {
  it('oferta desligada: quem pede vai direto para a Dona, sem enquete, sem preço e sem pergunta', () => {
    for (const k of [{ oferta: SEM_CONSULTORIA, quem: 'a Rita' }, { oferta: { ...OFERTA, ativa: false }, quem: 'a Rita' }]) {
      for (const p of [comecarAConsultoria('', '', vozDaSona(), k, true), comecarAConsultoria('', 'quanto custa uma consultoria sobre a reforma?', vozDaSona(), k)]) {
        expect(p).toMatchObject({ responder: '', encaminhar: 'dona', comoDizer: F.pediu, detalhe: { etapa: 'feito' } });
        expect([p.enquete, p.mais, p.depois, p.encerrar]).toEqual([undefined, undefined, undefined, undefined]);
      }
    }
    // desligaram no meio da conversa: o que ele escrever leva à Dona, e nada mais é oferecido
    const d = conversa(ATE_O_DIA).d;
    expect(passoDaConsultoria(d, 'sexta', vozDaSona(), { oferta: SEM_CONSULTORIA, quem: 'a Rita' })).toMatchObject({ encaminhar: 'dona', comoDizer: F.pediu });
    expect(lerConsultoria(null)).toEqual(SEM_CONSULTORIA);
    expect(lerConsultoria({ ativa: 'sim', valor: 350 })).toEqual(SEM_CONSULTORIA);
    expect(lerConsultoria({ ativa: true, valor: '  R$  350,00 ', duracao: '1 hora', formato: 'por vídeo', pagamento: 'por Pix' })).toEqual({ ativa: true, valor: 'R$ 350,00', duracao: '1 hora', formato: 'por vídeo', pagamento: 'por Pix' });
  });
  it('oferta sem valor: ela diz que a Dona passa, não confirma preço nenhum e a Dona lê que falta passar o valor', () => {
    const { passos, falas, c, resumo, fim } = conversa([...ATE_ASSINAR, 'sim'], { k: SEM_VALOR });
    expect(falasDe(passos[0]!)).toEqual([
      'Ótima escolha 😊',
      'A consultoria é uma conversa com a Rita, só sobre o seu caso',
      'Você sai sabendo o que muda na sua empresa, no preço e no caixa, e o que precisa arrumar antes',
      'O valor quem te passa é a Rita, antes de marcar, sem compromisso',
      'Quer que eu reserve um horário para você?',
    ]);
    expect(falasDe(passos[3]!)).toEqual([
      'Vou deixar anotado assim, consultoria sobre a reforma tributária, sexta de manhã, com a Rita, em nome de Maria da Silva',
      'O valor quem te passa é a Rita, antes de fechar o horário',
      'Posso confirmar o seu pedido de consultoria?',
    ]);
    // sem valor, o que fica confirmado é o pedido: a frase não diz "consultoria confirmada"
    expect(fim).toMatchObject({ encaminhar: 'dona', comoDizer: F.fechouSemValor });
    expect(c.valor).toBeUndefined();
    expect(resumo).toBe('Confirmou por escrito às 14h20 a consultoria sobre reforma tributária, em nome de Maria da Silva, prefere sexta de manhã, falta passar o valor');
    expect(falas.join(' ')).not.toMatch(/R\$|\d/);
    // as perguntas dele, sem o dado do escritório: quem combina é a Dona, e fica anotado para ela
    const perguntas: [string, string, string][] = [
      ['quanto custa?', 'O valor quem te passa é a Rita, antes de marcar', ''],
      ['como eu pago?', 'A forma de pagamento a Rita combina com você', 'forma de pagamento'],
      ['é online?', 'Se é online ou presencial, a Rita combina com você', 'online ou presencial'],
      ['quanto tempo dura?', 'O tempo da conversa a Rita combina com você', 'duração'],
    ];
    for (const [t, fala, nota] of perguntas) {
      const p = conversa([...ATE_A_OFERTA, t], { k: SEM_VALOR });
      expect(falasDe(p.fim), t).toEqual([fala, 'Posso reservar um horário para você?']);
      expect(p.c.combinar ?? [], t).toEqual(nota ? [nota] : []);
    }
  });
  it('só com a duração ou só com o formato, ela diz o que tem', () => {
    const k = (mais: Partial<OfertaDeConsultoria>): DaConsultoria => ({ oferta: { ...SEM_VALOR.oferta, ...mais }, quem: 'a Rita' });
    expect(conversa([REFORMA], { k: k({ duracao: '40 minutos' }) }).passos[0]!.mais![0]).toBe('A consultoria é uma conversa de 40 minutos com a Rita, só sobre o seu caso');
    expect(conversa([REFORMA], { k: k({ formato: 'por vídeo' }) }).passos[0]!.mais![0]).toBe('A consultoria é uma conversa com a Rita, por vídeo');
    // com valor e sem a forma de pagamento: só o valor no resumo
    expect(conversa(ATE_ASSINAR, { k: k({ valor: 'R$ 200,00' }) }).fim!.mais).toEqual(['O investimento é de R$ 200,00']);
    // sem o nome de quem atende
    expect(conversa([REFORMA], { k: { oferta: OFERTA, quem: '' } }).passos[0]!.mais![0]).toBe('A consultoria é uma conversa de 1 hora com a nossa equipe, por vídeo ou aqui no escritório');
  });
  it('nenhuma frase do arquivo traz valor, prazo ou forma de pagamento escritos no código', () => {
    for (const f of Object.values(F).flat()) expect(f, f).not.toMatch(/R\$|\d|reais|minutos|\bhoras?\b|\bpix\b|cart[aã]o|boleto|gr[aá]tis|desconto de/i);
  });
});

describe('o "não" encerra a oferta, com a porta aberta, e ninguém é chamado', () => {
  it.each(['não', 'Não, obrigado', 'não quero', 'agora não', 'nao tenho interesse', 'deixa pra lá', 'vou pensar', 'depois eu vejo', 'tá caro, não quero', '👎'])('"%s" ao "posso reservar?": despede-se sem protocolo e sem insistir', t => {
    for (let k = 0; k < 6; k++) {
      const { fim, c, resumo } = conversa([...ATE_A_OFERTA, t], { sorteio: k / 6 });
      expect(fim).toMatchObject({ encerrar: true, detalhe: { etapa: 'feito' } });
      expect([fim!.encaminhar, fim!.enquete, fim!.depois, fim!.mais]).toEqual([undefined, undefined, undefined, undefined]);
      expect(F.tchau).toContain(fim!.responder);
      expect(fim!.responder).not.toMatch(/\?/);
      expect(c.quer).toBe(false);
      expect(resumo).toBe('Ouviu da consultoria sobre reforma tributária e não quis marcar');
    }
  });
  it('em qualquer ponto ele pode desistir: na enquete do tema, no tema escrito, no dia, no nome e na confirmação', () => {
    for (const antes of [[], ['@Outro tema'], ATE_A_OFERTA, ATE_O_DIA, ATE_O_NOME, ATE_ASSINAR]) {
      for (const t of ['não quero mais', 'deixa pra lá', 'desisti', 'vou pensar melhor', 'depois eu te falo']) {
        const { fim, c } = conversa([...antes, t]);
        expect(fim, antes.length + ' ' + t).toMatchObject({ encerrar: true, detalhe: { etapa: 'feito' } });
        expect(fim!.encaminhar).toBeUndefined();
        expect(falasDe(fim).join(' ')).not.toMatch(/\?/);
        expect([c.quer, c.assinou]).toEqual([false, undefined]);
      }
    }
    // o "não" seco onde ela pediu o tema, o dia ou o nome também encerra (antes virava o tema, o dia e o nome)
    for (const antes of [[], ['@Outro tema'], ATE_O_DIA, ATE_O_NOME]) expect(conversa([...antes, 'não']).fim, String(antes.length)).toMatchObject({ encerrar: true });
    expect(conversa(['@Outro tema', 'não quero']).c.tema).toBe('Outro tema');
  });
  it('disse "não" à confirmação: nada fica confirmado, ela não pergunta mais nada e deixa a porta aberta', () => {
    for (const t of ['não', 'não quero', 'vou pensar', 'depois eu vejo', 'mudei de ideia', 'hoje não', 'agora não']) {
      const { fim, c } = conversa([...ATE_ASSINAR, t]);
      expect(falasDe(fim), t).toEqual(['Tudo bem, não confirmei nada', 'Se quiser mudar o dia ou marcar depois, é só me chamar 😊']);
      expect(fim, t).toMatchObject({ encerrar: true });
      expect([fim!.encaminhar, c.assinou, c.quer]).toEqual([undefined, undefined, false]);
    }
  });
  it('quem veio da abertura de empresa e não quis a consultoria segue para a Dona, como antes', () => {
    const d: Detalhe = { etapa: 'porte', empresa: { acao: 'abrir', porte: 'Ainda não sei' } };
    const convite = convidarParaAConsultoria(d, 'Abrir minha empresa', 'empresa', '', vozDaSona());
    expect(falasDe(convite)).toEqual(['Se quiser olhar a abertura da sua empresa com calma, dá para marcar uma consultoria', 'Quer que eu te conte como funciona?']);
    expect(convite.detalhe).toMatchObject({ etapa: 'convite', empresa: d.empresa, consultoria: { tema: 'Abrir minha empresa', de: 'empresa' } });
    const nao = passoDaConsultoria(convite.detalhe, 'não', vozDaSona(), K)!;
    expect(nao).toMatchObject({ responder: '', encaminhar: 'dona', detalhe: { etapa: 'feito', empresa: d.empresa, consultoria: { quer: false } } });
    expect([nao.comoDizer, nao.encerrar]).toEqual([undefined, undefined]);
    // quis saber: a explicação inteira; depois, o "não" ao horário também leva à Dona
    const sim = passoDaConsultoria(convite.detalhe, 'quero sim', vozDaSona(), K)!;
    expect(sim.detalhe.etapa).toBe('oferta');
    expect(falasDe(sim)).toContain('O investimento é de R$ 350,00');
    expect(passoDaConsultoria(sim.detalhe, 'não', vozDaSona(), K)).toMatchObject({ encaminhar: 'dona' });
    // no convite, quem pergunta o preço já quer saber como funciona
    expect(falasDe(passoDaConsultoria(convite.detalhe, 'quanto custa?', vozDaSona(), K)).join(' / ')).toMatch(/R\$ 350,00 \/ .*reserv/);
    // sem a empresa no detalhe (o convite depois de uma dúvida), o "não" é a despedida
    const solto = convidarParaAConsultoria({ etapa: 'ajudou' }, '', 'duvida', 'Que bom 😊', vozDaSona());
    expect(falasDe(solto)).toEqual(['Que bom 😊', 'Se quiser olhar o seu caso com calma, dá para marcar uma consultoria', 'Quer que eu te conte como funciona?']);
    expect(passoDaConsultoria(solto.detalhe, 'não precisa', vozDaSona(), K)).toMatchObject({ encerrar: true });
    expect(opcoes(passoDaConsultoria(solto.detalhe, 'sim', vozDaSona(), K))).toEqual(TEMAS);
  });
  it('mudou de ideia depois de recusar: o toque em outro tema recomeça a oferta, do zero', () => {
    const recusou = conversa([...ATE_ASSINAR, 'não']);
    const p = passoDaConsultoria(recusou.d, 'Pagar menos imposto', vozDaSona(), K, 'tema')!;
    expect(p.detalhe).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Pagar menos imposto', de: 'menu' } });
    expect([p.detalhe.consultoria!.quer, p.detalhe.consultoria!.quando, p.detalhe.consultoria!.nome]).toEqual([undefined, undefined, undefined]);
    expect(p.depois).toBe('Quer que eu reserve um horário para você?');
    // o mesmo tema outra vez não faz nada, e o texto depois da despedida é de quem cuida da conversa (whatsappSemCadastro.ts)
    expect(passoDaConsultoria(recusou.d, 'Reforma tributária', vozDaSona(), K, 'tema')).toBeNull();
    expect(passoDaConsultoria(recusou.d, 'quero sim', vozDaSona(), K)).toBeNull();
    // e ele recomeça com o tema de antes (é assim que o "mudei de ideia" volta)
    expect(comecarAConsultoria('', recusou.c.tema!, vozDaSona(), K, false, recusou.c.de).detalhe).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Reforma tributária' } });
  });
});

describe('sim, não e o que não deu para entender', () => {
  it('o "sim" do jeito que se fala reserva; e nunca assina fora da pergunta de confirmar', () => {
    for (const t of ['sim', 'Sim!', 'quero', 'pode', 'pode ser', 'claro', 'por favor', 'ok', '👍', 'gostaria sim', 'bora', 'tudo bem', 'tá bom']) {
      const { fim, c } = conversa([...ATE_A_OFERTA, t]);
      expect(fim!.detalhe.etapa, t).toBe('quando');
      expect(falasDe(fim), t).toEqual(['Qual dia e período ficam melhores para você?']);
      semAssinar(c);
    }
  });
  it('vago ("talvez", "depende"): ela pede desculpa e repete só a pergunta, uma vez; na segunda, uma pessoa resolve', () => {
    for (const t of ['talvez', 'depende', 'não sei', 'hmm sei lá', 'xyz abc']) {
      const um = conversa([...ATE_A_OFERTA, t]);
      // só a pergunta, sem repetir a explicação e o preço
      expect(falasDe(um.fim), t).toEqual(['Desculpa, não entendi direitinho', 'Posso reservar um horário para você?']);
      expect(um.d.etapa).toBe('oferta');
      const dois = conversa([...ATE_A_OFERTA, t, 'talvez']);
      expect(dois.fim, t).toMatchObject({ responder: '', encaminhar: 'dona', detalhe: { etapa: 'feito' } });
      expect(dois.fim!.comoDizer).toBeUndefined();
      expect(dois.resumo).toBe('Quer saber da consultoria sobre reforma tributária');
      // entendeu na segunda: segue normal, e a próxima dúvida ganha outra chance
      expect(conversa([...ATE_A_OFERTA, t, 'sim', 'sei lá quando']).fim!.responder).toBe('Acho que não peguei direito o que você escreveu');
    }
  });
  it('o "obrigado", o "valeu" e o cumprimento soltos não respondem nada: ela fica quieta e a pergunta continua valendo', () => {
    for (const antes of [ATE_A_OFERTA, ATE_O_DIA, ATE_O_NOME]) {
      for (const t of ['obrigado', 'valeu', 'tá', 'oi', 'bom dia', '...', '🙂']) expect(conversa([...antes, t]).fim, antes.length + ' ' + t).toBeNull();
    }
    expect(conversa([...ATE_A_OFERTA, 'obrigado', 'sim']).d.etapa).toBe('quando');
  });
  it('"não entendi" e "como funciona?": a explicação outra vez (ou o resumo), sem contar como recusa', () => {
    expect(falasDe(conversa([...ATE_A_OFERTA, 'não entendi']).fim)).toHaveLength(4);
    expect(conversa([...ATE_A_OFERTA, 'como funciona?']).d.etapa).toBe('oferta');
    expect(conversa([...ATE_ASSINAR, 'não entendi']).fim!.responder).toMatch(/^Ficou assim, consultoria sobre a reforma tributária, sexta de manhã/);
    expect(falasDe(conversa([...ATE_O_DIA, 'como assim?']).fim)).toEqual(['Me conta, qual dia e período ficam bons para você?']);
  });
});

describe('as perguntas dele no meio da venda: ela responde e devolve a pergunta que estava no ar', () => {
  const PERGUNTAS: [string, string][] = [
    ['quanto custa?', 'O investimento é de R$ 350,00'],
    ['qual o valor mesmo', 'O investimento é de R$ 350,00'],
    ['qto fica', 'O investimento é de R$ 350,00'],
    ['é caro?', 'O investimento é de R$ 350,00'],
    ['é online?', 'A conversa é por vídeo ou aqui no escritório'],
    ['tem que ir aí?', 'A conversa é por vídeo ou aqui no escritório'],
    ['quanto tempo dura?', 'A conversa dura 1 hora'],
    ['demora muito?', 'A conversa dura 1 hora'],
    ['como eu pago?', 'O pagamento é por Pix, na hora de confirmar o horário'],
    ['aceita cartão?', 'O pagamento é por Pix, na hora de confirmar o horário'],
  ];
  const NO_AR: [string, string[], string][] = [
    ['oferta', ATE_A_OFERTA, 'Posso reservar um horário para você?'],
    ['quando', ATE_O_DIA, 'Me conta, qual dia e período ficam bons para você?'],
    ['nome', ATE_O_NOME, 'Me diz o seu nome completo, para eu anotar na reserva?'],
    ['assina', ATE_ASSINAR, 'Posso deixar a sua consultoria confirmada?'],
  ];
  it.each(NO_AR)('na etapa %s', (etapa, antes, pergunta) => {
    const parado = conversa(antes).c;
    for (const [t, resposta] of PERGUNTAS) {
      const { fim, d, c } = conversa([...antes, t]);
      expect(falasDe(fim), t).toEqual([resposta, pergunta]);
      // nada muda no que ele já respondeu, e a pergunta não vira o dia nem o nome
      expect(d.etapa, t).toBe(etapa);
      expect({ ...c, tentou: undefined, perguntei: undefined }, t).toEqual({ ...parado, tentou: undefined, perguntei: undefined });
      semAssinar(c);
    }
  });
  it('antes do tema, na enquete e em "Outro tema": a resposta, e o tema continua sendo perguntado', () => {
    const naEnquete = conversa(['quanto custa?']);
    expect(naEnquete.fim).toMatchObject({ responder: 'O investimento é de R$ 350,00', enquete: { tipo: 'tema' } });
    expect(naEnquete.c.tema).toBeUndefined();
    const emOutro = conversa(['@Outro tema', 'é online?']);
    expect(falasDe(emOutro.fim)).toEqual(['A conversa é por vídeo ou aqui no escritório', 'Me conta em poucas palavras, qual seria o tema?']);
    expect(emOutro.c.tema).toBe('Outro tema');
  });
  it('duas perguntas na mesma mensagem: uma resposta para cada, uma ideia por mensagem', () => {
    expect(falasDe(conversa([...ATE_A_OFERTA, 'quanto custa e é online?']).fim)).toEqual(['O investimento é de R$ 350,00', 'A conversa é por vídeo ou aqui no escritório', 'Posso reservar um horário para você?']);
  });
  it('"parcela?": só diz que parcela se o escritório escreveu; senão, a Dona combina e fica anotado', () => {
    for (const t of ['parcela?', 'dá pra parcelar', 'divide em 3x?', 'posso pagar em 2 vezes?']) {
      const { fim, c, d } = conversa([...ATE_A_OFERTA, t]);
      expect(falasDe(fim), t).toEqual(['Parcelamento quem combina é a Rita, vou deixar a sua pergunta anotada', 'Posso reservar um horário para você?']);
      expect([d.etapa, c.combinar]).toEqual(['oferta', ['parcelamento']]);
    }
    const parcela: DaConsultoria = { oferta: { ...OFERTA, pagamento: 'por Pix ou em até 3 vezes no cartão' }, quem: 'a Rita' };
    expect(conversa([...ATE_A_OFERTA, 'parcela?'], { k: parcela }).fim!.responder).toBe('O pagamento é por Pix ou em até 3 vezes no cartão');
  });
  it('respondeu e perguntou junto: o "sim" anda, o dia fica anotado, e a confirmação espera um sim limpo', () => {
    const sim = conversa([...ATE_A_OFERTA, 'quero sim, é online?']);
    expect(falasDe(sim.fim)).toEqual(['A conversa é por vídeo ou aqui no escritório', 'Qual dia e período ficam melhores para você?']);
    const dia = conversa([...ATE_O_DIA, 'sexta de manhã, é online?']);
    expect(dia.c.quando).toBe('sexta de manhã, é online');
    expect(falasDe(dia.fim)).toEqual(['A conversa é por vídeo ou aqui no escritório', 'E qual é o seu nome completo, para eu deixar reservado?']);
    // a preferência dele no dia não é pergunta
    expect(falasDe(conversa([...ATE_O_DIA, 'sexta de manhã, presencial']).fim)).toEqual(['E qual é o seu nome completo, para eu deixar reservado?']);
    const assina = conversa([...ATE_ASSINAR, 'sim, mas como eu pago?']);
    expect(falasDe(assina.fim)).toEqual(['O pagamento é por Pix, na hora de confirmar o horário', 'Posso deixar a sua consultoria confirmada?']);
    semAssinar(assina.c);
    // "não, quanto custa?" é um não
    expect(conversa([...ATE_A_OFERTA, 'não, quanto custa?']).fim).toMatchObject({ encerrar: true });
  });
});

describe('as objeções: o que só o escritório sabe, a Dona combina, e ela não promete', () => {
  const OBJECOES: [string, string[], string, string][] = [
    ['desconto', ['tem desconto?', 'faz por menos?', 'consegue melhorar o valor?', 'vocês negociam?'], 'Desconto quem combina é a Rita, vou deixar a sua pergunta anotada', 'desconto'],
    ['com quem é', ['é com quem?', 'quem atende?', 'quem vai fazer a consultoria?', 'com quem eu falo?'], 'A consultoria é com a Rita', ''],
    ['nota fiscal', ['vocês emitem nota?', 'tem nota fiscal?', 'sai com nota?'], 'Sobre a nota fiscal quem confirma é a Rita, vou deixar a sua pergunta anotada', 'nota fiscal'],
    ['remarcar', ['posso remarcar?', 'e se eu não puder ir?', 'dá pra cancelar depois?'], 'Remarcar ou cancelar quem combina é a Rita, vou deixar a sua pergunta anotada', 'remarcação'],
    ['não gostar', ['e se eu não gostar?', 'tem garantia?', 'devolvem o dinheiro?'], 'Isso quem combina com você é a Rita, vou deixar a sua pergunta anotada', 'garantia'],
    ['o que levar', ['preciso levar o quê?', 'o que eu preciso mandar antes?', 'quais documentos preciso?'], 'O que você precisa levar quem te passa é a Rita, vou deixar a sua pergunta anotada', 'o que levar'],
  ];
  it.each(OBJECOES)('%s', (_, jeitos, resposta, nota) => {
    for (const t of jeitos) {
      for (const [antes, pergunta] of [[ATE_A_OFERTA, 'Posso reservar um horário para você?'], [ATE_ASSINAR, 'Posso deixar a sua consultoria confirmada?']] as [string[], string][]) {
        const { fim, c } = conversa([...antes, t]);
        expect(falasDe(fim), t).toEqual([resposta, pergunta]);
        expect(c.combinar ?? [], t).toEqual(nota ? [nota] : []);
        semAssinar(c);
        // sem número, prazo nem promessa: só quem combina
        expect(resposta).not.toMatch(/\d|R\$|garant(o|imos)|pode sim|claro|sem problema/i);
      }
    }
  });
  it('o que ele perguntou vai no resumo da Dona, para ela combinar', () => {
    const { resumo } = conversa([...ATE_A_OFERTA, 'tem desconto?', 'sim', 'sexta', 'Ana Lima', 'vocês emitem nota?', 'e se eu não puder ir?', 'sim']);
    expect(resumo).toBe('Confirmou por escrito às 14h20 a consultoria sobre reforma tributária, em nome de Ana Lima, prefere sexta, aceitou R$ 350,00, perguntou de desconto, nota fiscal e remarcação');
  });
  it('"tá caro": ela acolhe, não repete o preço nem a pergunta de antes, e oferece a pessoa; o sim não confirma nada', () => {
    for (const t of ['tá caro', 'achei caro', 'muito caro', 'nossa, que caro', 'tá meio salgado', 'ficou pesado pra mim', 'está fora do meu orçamento', 'o valor é alto demais']) {
      for (const antes of [ATE_A_OFERTA, ATE_ASSINAR]) {
        const caro = conversa([...antes, t]);
        expect(falasDe(caro.fim), t).toEqual(['Eu entendo você', 'Quer que eu chame a Rita para ver valor e condições com você?']);
        expect(falasDe(caro.fim).join(' ')).not.toMatch(/R\$|\d|reservar|confirmar/);
        const sim = conversa([...antes, t, 'sim']);
        expect(sim.fim, t).toMatchObject({ responder: '', encaminhar: 'dona', detalhe: { etapa: 'feito' } });
        expect(sim.fim!.comoDizer).toBeUndefined();
        semAssinar(sim.c);
        expect(sim.resumo).toMatch(/perguntou de condições \(achou o valor alto\)$/);
        expect(sim.resumo).not.toMatch(/^Confirmou/);
        const nao = conversa([...antes, t, 'não']);
        expect(nao.fim, t).toMatchObject({ encerrar: true });
        expect(nao.fim!.encaminhar).toBeUndefined();
      }
    }
    expect(conversa([...ATE_ASSINAR, 'tá caro', 'sim']).resumo).toBe('Quer marcar uma consultoria sobre reforma tributária, prefere sexta de manhã, nome Maria da Silva, ainda não confirmou, perguntou de condições (achou o valor alto)');
    // respondeu outra coisa: a conversa segue de onde estava
    expect(falasDe(conversa([...ATE_A_OFERTA, 'tá caro', 'é online?']).fim)).toEqual(['A conversa é por vídeo ou aqui no escritório', 'Posso reservar um horário para você?']);
    expect(conversa([...ATE_A_OFERTA, 'tá caro', 'é online?', 'sim']).d.etapa).toBe('quando');
  });
});

describe('o dia e o período', () => {
  it.each([
    ['amanhã cedo', 'amanhã cedo'],
    ['Amanhã cedo.', 'amanhã cedo'],
    ['semana que vem à tarde', 'semana que vem à tarde'],
    ['Sexta de manhã', 'sexta de manhã'],
    ['pode ser sexta à tarde?', 'sexta à tarde'],
    ['prefiro terça, depois do almoço', 'terça, depois do almoço'],
    ['Quinta às 14:30', 'quinta às 14h30'],
    ['dia 5', 'dia 5'],
    ['10/01', '10/01'],
    ['20/12/2027', '20/12/2027'],
    ['15 de janeiro de manhã', '15 de janeiro de manhã'],
    ['hoje à tarde', 'hoje à tarde'],
    ['não posso segunda, pode ser terça', 'não posso segunda, pode ser terça'],
    ['qualquer dia', 'em qualquer dia'],
    ['Qualquer dia de manhã', 'em qualquer dia, de manhã'],
    ['tanto faz', 'em qualquer dia'],
    ['vocês que sabem, à tarde', 'em qualquer dia, à tarde'],
    ['o quanto antes', 'em qualquer dia'],
    ['não sei ainda', 'em um dia a combinar'],
    ['preciso ver minha agenda', 'em um dia a combinar'],
  ])('"%s" fica anotado como "%s", e ela segue para o nome', (t, quando) => {
    const { c, fim, d } = conversa([...ATE_O_DIA, t]);
    expect(c.quando).toBe(quando);
    expect(d.etapa).toBe('nome');
    expect(falasDe(fim)).toEqual(['E qual é o seu nome completo, para eu deixar reservado?']);
    // e entra no resumo dela sem dois-pontos nem aspas
    expect(errosDaFrase(conversa([...ATE_O_DIA, t, 'Ana Lima']).fim!.responder)).toBe('');
  });
  it.each(['ontem', 'ontem à tarde', 'semana passada', '20/12', '22/12/2026', 'dia 20 de dezembro', '15 de novembro', '05/01/2026'])('"%s" já passou (hoje é 23/12/2026): ela pede outro dia, uma vez; na segunda, fica a combinar', t => {
    const um = conversa([...ATE_O_DIA, t]);
    expect(falasDe(um.fim)).toEqual(['Esse dia já passou, qual outro dia fica bom para você?']);
    expect([um.d.etapa, um.c.quando]).toEqual(['quando', undefined]);
    expect(conversa([...ATE_O_DIA, t, 'sexta']).c.quando).toBe('sexta');
    expect(conversa([...ATE_O_DIA, t, t]).c.quando).toBe('em um dia a combinar');
  });
  it('a data sem ano que já ficou longe para trás é a do ano que vem; sem saber que dia é hoje, só "ontem" passa', () => {
    expect(conversa([...ATE_O_DIA, '10/02']).c.quando).toBe('10/02');
    expect(conversa([...ATE_O_DIA, '23/12']).c.quando).toBe('23/12');   // hoje
    expect(conversa([...ATE_O_DIA, '20/12'], { agora: 0 }).c.quando).toBe('20/12');
    expect(conversa([...ATE_O_DIA, 'ontem'], { agora: 0 }).d.etapa).toBe('quando');
    // 23h de terça em Brasília já é quarta em Londres: o dia de hoje é o daqui
    expect(conversa([...ATE_O_DIA, '22/12'], { agora: Date.parse('2026-12-23T02:00:00Z') }).c.quando).toBe('22/12');
  });
  it('o que não é dia: "sim" pede de novo; a pergunta da agenda é da Dona; na segunda vez fica como ele escreveu', () => {
    expect(falasDe(conversa([...ATE_O_DIA, 'sim']).fim)).toEqual(['Desculpa, não entendi direitinho', 'Me conta, qual dia e período ficam bons para você?']);
    expect(conversa([...ATE_O_DIA, 'sim', 'pode']).fim).toMatchObject({ encaminhar: 'dona' });
    const agenda = conversa([...ATE_O_DIA, 'quais horários vocês têm?']);
    expect(falasDe(agenda.fim)).toEqual(['Os horários quem acerta com você é a Rita', 'Me conta, qual dia e período ficam bons para você?']);
    expect(agenda.c.quando).toBeUndefined();
    const livre = conversa([...ATE_O_DIA, 'depois do carnaval', 'depois do carnaval']);
    expect(livre.passos[2]!.responder).toBe('Desculpa, não entendi direitinho');
    expect([livre.c.quando, livre.d.etapa]).toEqual(['depois do carnaval', 'nome']);
  });
});

describe('o nome completo', () => {
  it.each([['Maria da Silva', 'Maria da Silva'], ['maria silva', 'maria silva'], ['Meu nome é João Pedro Souza.', 'João Pedro Souza'], ['me chamo Ana Lima', 'Ana Lima'], ['sou a Rita de Cássia', 'Rita de Cássia'], ["José D'Ávila", "José D'Ávila"], ['Maria Claro', 'Maria Claro'], ['Pedro Valor', 'Pedro Valor']])('"%s" → %s, sem pedir de novo', (t, nome) => {
    const { c, d, fim } = conversa([...ATE_O_NOME, t]);
    expect([c.nome, d.etapa]).toEqual([nome, 'assina']);
    expect(errosDaFrase(fim!.responder)).toBe('');
  });
  it('uma palavra só: ela pede o completo uma vez e segue com o que ele der', () => {
    const um = conversa([...ATE_O_NOME, 'Maria']);
    expect(falasDe(um.fim)).toEqual(['Pode me dizer o seu nome completo?']);
    expect([um.d.etapa, um.c.nome, um.c.primeiroNome]).toEqual(['nome', undefined, 'Maria']);
    expect(conversa([...ATE_O_NOME, 'Maria', 'Silva']).c.nome).toBe('Maria Silva');
    expect(conversa([...ATE_O_NOME, 'Maria', 'Maria da Silva']).c.nome).toBe('Maria da Silva');
    for (const t of ['Maria', 'só Maria mesmo', 'é só isso', 'não tenho sobrenome', 'prefiro não dizer']) {
      const { c, d } = conversa([...ATE_O_NOME, 'Maria', t]);
      expect([t, c.nome, d.etapa, c.primeiroNome]).toEqual([t, 'Maria', 'assina', undefined]);
    }
    // a pergunta no meio não gasta a vez
    expect(falasDe(conversa([...ATE_O_NOME, 'Maria', 'é online?']).fim)).toEqual(['A conversa é por vídeo ou aqui no escritório', 'E o seu sobrenome, qual é?']);
    expect(conversa([...ATE_O_NOME, 'Maria', 'é online?', 'Silva']).c.nome).toBe('Maria Silva');
  });
  it('o que não é nome não vira nome: pergunta, dia, "sim", número', () => {
    for (const t of ['é online', 'quanto custa', 'amanhã à tarde', 'sim', 'quero sim', '11 99999-0000', 'como assim?']) expect(conversa([...ATE_O_NOME, t]).c.nome, t).toBeUndefined();
    expect(falasDe(conversa([...ATE_O_NOME, '11 99999-0000']).fim)).toEqual(['Desculpa, não entendi direitinho', 'Me diz o seu nome completo, para eu anotar na reserva?']);
    expect(conversa([...ATE_O_NOME, '11 99999-0000', '123']).fim).toMatchObject({ encaminhar: 'dona' });
    expect(conversa([...ATE_O_NOME, '11 99999-0000', '123']).resumo).toBe('Quer marcar uma consultoria sobre reforma tributária, prefere sexta de manhã, ainda não confirmou');
  });
});

describe('a confirmação por escrito é a assinatura', () => {
  it.each(['sim', 'Sim!', 'siiim', 'pode', 'pode sim', 'pode confirmar', 'confirmo', 'confirmado', 'Confirma, por favor', 'quero', 'claro', 'com certeza', 'fechado', 'ok', 'Ok, obrigado', 'isso', 'tá bom', 'combinado', 'sim, pode confirmar'])('"%s" confirma', t => {
    const { fim, c, resumo } = conversa([...ATE_ASSINAR, t]);
    expect(fim).toMatchObject({ responder: '', encaminhar: 'dona', comoDizer: F.fechou });
    expect(c).toMatchObject({ assinou: true, assinouEm: AGORA, valor: 'R$ 350,00' });
    expect(resumo).toMatch(/^Confirmou por escrito às 14h20 /);
  });
  it.each(['acho que sim', 'pode ser', 'talvez', 'acho que quero', 'não sei', 'sim, mas depois eu confirmo', 'tudo bem', 'obrigado', 'valeu', 'hum', 'se der eu vou'])('"%s" não confirma: ela pede o sim com calma, uma vez', t => {
    const { fim, c, d } = conversa([...ATE_ASSINAR, t]);
    expect(falasDe(fim)).toEqual(['Sem pressa, eu só confirmo com a sua certeza', 'Posso deixar a sua consultoria confirmada?']);
    expect(d.etapa).toBe('assina');
    semAssinar(c);
    expect(fim!.encaminhar).toBeUndefined();
    // depois, o sim firme confirma e o não encerra
    expect(conversa([...ATE_ASSINAR, t, 'sim']).c.assinou).toBe(true);
    expect(conversa([...ATE_ASSINAR, t, 'não']).fim).toMatchObject({ encerrar: true });
  });
  it('o 👍 não é escrito: ela pede a resposta por escrito', () => {
    for (const t of ['👍', '👌', '✅', '🙏']) {
      const { fim, c } = conversa([...ATE_ASSINAR, t]);
      expect(falasDe(fim), t).toEqual(['Preciso da sua resposta por escrito, para ficar registrado', 'Posso deixar a sua consultoria confirmada?']);
      semAssinar(c);
      expect(conversa([...ATE_ASSINAR, t, t]).fim).toBeNull();
    }
    expect(conversa([...ATE_ASSINAR, '👎']).fim).toMatchObject({ encerrar: true });
  });
  it('ficou na dúvida duas vezes: quem só agradece fica sem resposta, e quem escreveu vai para a pessoa SEM a confirmação', () => {
    expect(conversa([...ATE_ASSINAR, 'obrigado', 'obrigado']).fim).toBeNull();
    const { fim, c, resumo } = conversa([...ATE_ASSINAR, 'acho que sim', 'pode ser']);
    expect(fim).toMatchObject({ responder: '', encaminhar: 'dona' });
    expect(fim!.comoDizer).toBeUndefined();   // nada de "consultoria confirmada"
    semAssinar(c);
    expect(resumo).toBe('Quer marcar uma consultoria sobre reforma tributária, prefere sexta de manhã, nome Maria da Silva, ainda não confirmou');
  });
  it('o "sim" seco só assina na pergunta de confirmar: em nenhuma outra etapa a venda fecha', () => {
    for (const antes of [[], ['@Outro tema'], ATE_A_OFERTA, ATE_O_DIA, ATE_O_NOME]) {
      for (const t of ['sim', 'confirmo', 'pode confirmar', 'ok']) {
        const { c, fim } = conversa([...antes, t]);
        semAssinar(c);
        expect(fim?.comoDizer, antes.length + ' ' + t).toBeUndefined();
      }
    }
  });
  it('quer corrigir o que ela anotou: o dia ou o nome de novo, e o resumo volta antes da pergunta', () => {
    const dia = conversa([...ATE_ASSINAR, 'quero mudar o dia']);
    expect(falasDe(dia.fim)).toHaveLength(1);
    expect(F.quando).toContain(dia.fim!.depois);
    expect([dia.c.quando, dia.c.nome]).toEqual([undefined, 'Maria da Silva']);
    // o resumo de novo, com outras palavras (o "anotado" não volta em seguida)
    expect(conversa([...ATE_ASSINAR, 'quero mudar o dia', 'quinta à tarde']).fim!.responder).toBe('Ficou assim, consultoria sobre a reforma tributária, quinta à tarde, com a Rita, em nome de Maria da Silva');
    for (const [t, quando] of [['prefiro quinta à tarde', 'quinta à tarde'], ['não, quero na sexta à tarde', 'na sexta à tarde'], ['muda o dia para terça de manhã', 'terça de manhã'], ['sim, mas pode ser na quinta?', 'na quinta']] as [string, string][]) {
      const { fim, c } = conversa([...ATE_ASSINAR, t]);
      expect([t, c.quando, fim!.depois]).toEqual([t, quando, 'Posso deixar a sua consultoria confirmada?']);
      expect(fim!.responder).toBe('Ficou assim, consultoria sobre a reforma tributária, ' + quando + ', com a Rita, em nome de Maria da Silva');
      semAssinar(c);
    }
    const nome = conversa([...ATE_ASSINAR, 'o nome está errado']);
    expect(falasDe(nome.fim)).toEqual(['Me diz o seu nome completo, para eu anotar na reserva?']);
    expect(conversa([...ATE_ASSINAR, 'o nome está errado', 'Mariana da Silva', 'sim']).resumo).toMatch(/em nome de Mariana da Silva, prefere sexta de manhã/);
  });
  it('a hora da assinatura é a de Brasília', () => {
    expect(conversa([...ATE_ASSINAR, 'sim'], { agora: Date.parse('2026-12-24T02:05:00Z') }).resumo).toMatch(/^Confirmou por escrito às 23h05 /);
    expect(resumoDaConsultoria({ tema: 'Outro tema', assinou: true, nome: 'Ana' })).toBe('Confirmou por escrito a consultoria, em nome de Ana, falta passar o valor');
  });
});

describe('mudar de tema, texto no lugar do toque, e o cliente que some e volta', () => {
  it('trocou o tema na enquete: antes do "sim", a explicação do tema novo; depois, o que ele já respondeu continua valendo', () => {
    const cedo = conversa([REFORMA, '@Pagar menos imposto']);
    expect(cedo.fim!.mais).toContain('Você sai com a comparação dos regimes para a sua empresa e o caminho para pagar só o que é devido, dentro da lei');
    expect(cedo.d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Pagar menos imposto' } });
    const tarde = conversa([...ATE_O_NOME, '@Abrir minha empresa']);
    expect(tarde.d).toMatchObject({ etapa: 'nome', consultoria: { tema: 'Abrir minha empresa', quer: true, quando: 'sexta de manhã', valor: 'R$ 350,00' } });
    expect(falasDe(tarde.fim)).toHaveLength(2);
    // na confirmação: o resumo volta com o tema novo, e nada fica assinado
    const fim = conversa([...ATE_ASSINAR, '@Organizar minha empresa']);
    expect(fim.fim!.mais![0]).toBe('Ficou assim, consultoria sobre a organização da sua empresa, sexta de manhã, com a Rita, em nome de Maria da Silva');
    semAssinar(fim.c);
    // "Outro tema" no meio: ela pede o tema e o resto fica
    expect(conversa([...ATE_O_NOME, '@Outro tema', 'contratar funcionário']).d).toMatchObject({ etapa: 'nome', consultoria: { tema: 'contratar funcionário', quando: 'sexta de manhã' } });
    // o mesmo tema de novo e o toque de outra enquete não fazem nada
    expect(conversa([REFORMA, REFORMA]).fim).toBeNull();
    expect(passoDaConsultoria(cedo.d, 'DAS', vozDaSona(), K, 'imposto')).toBeNull();
    expect(passoDaConsultoria(cedo.d, 'Qualquer coisa', vozDaSona(), K, 'tema')).toBeNull();
  });
  it('trocou o tema escrevendo ("na verdade quero falar da reforma")', () => {
    const p = conversa(['@Abrir minha empresa', 'sim', 'na verdade quero falar da reforma tributária']);
    expect(p.d).toMatchObject({ etapa: 'quando', consultoria: { tema: 'Reforma tributária', quer: true } });
    expect(conversa(['@Abrir minha empresa', 'prefiro falar sobre pagar menos imposto']).d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Pagar menos imposto' } });
    // citar outro tema junto com o dia não troca nada
    expect(conversa([...ATE_O_DIA, 'sexta, sobre abrir empresa também']).c).toMatchObject({ tema: 'Reforma tributária', quando: 'sexta, sobre abrir empresa também' });
  });
  it('texto livre onde ela esperava o toque no tema', () => {
    expect(conversa(['reforma tributária']).d).toMatchObject({ etapa: 'oferta', consultoria: { tema: 'Reforma tributária' } });
    expect(conversa(['quero abrir uma empresa']).c.tema).toBe('Abrir minha empresa');
    expect(conversa(['planejamento tributário']).c.tema).toBe('Pagar menos imposto');
    for (const [t, tema] of [['sobre contratar funcionário', 'contratar funcionário'], ['Quero falar sobre a folha de pagamento', 'a folha de pagamento'], ['é sobre MEI', 'MEI'], ['MEI', 'MEI'], ['queria entender como exportar', 'como exportar'], ['uma consultoria sobre holding familiar', 'holding familiar']]) {
      const { c, d, fim } = conversa([t!]);
      expect([t, c.tema, d.etapa]).toEqual([t, tema, 'oferta']);
      expect(fim!.enquete).toBeUndefined();
    }
    expect(conversa(['Quero falar sobre a folha de pagamento', 'sim', 'sexta', 'Ana Lima']).fim!.responder).toBe('Vou deixar anotado assim, consultoria sobre a folha de pagamento, sexta, com a Rita, em nome de Ana Lima');
    // o que não é tema: ela repete a enquete uma vez e, na segunda, uma pessoa vê
    for (const t of ['não sei', 'tanto faz', 'sim', 'quero uma consultoria', 'qualquer um']) {
      const { fim, c } = conversa([t]);
      expect(fim, t).toMatchObject({ responder: 'Desculpa, não entendi direitinho', enquete: { tipo: 'tema', pergunta: 'Sobre o que você quer conversar na consultoria?' } });
      expect(c.tema).toBeUndefined();
      expect(conversa([t, 'não sei']).fim, t).toMatchObject({ encaminhar: 'dona' });
    }
    for (const t of ['ok obrigado', 'valeu', 'oi', '👍']) expect(conversa([t]).fim, t).toBeNull();
    expect(conversa(['tudo bem']).c.tema).toBeUndefined();
  });
  it('some e volta: o cumprimento não anda a conversa (quem decide é whatsappSemCadastro.ts) e a resposta continua de onde parou', () => {
    for (const [antes, resposta, etapa] of [[ATE_A_OFERTA, 'sim', 'quando'], [ATE_O_DIA, 'sexta de manhã', 'nome'], [ATE_O_NOME, 'Maria da Silva', 'assina'], [ATE_ASSINAR, 'sim', 'feito']] as [string[], string, string][]) {
      for (const volta of ['oi', 'Olá, boa tarde', 'bom dia, tudo bem?']) expect(conversa([...antes, volta]).fim).toBeNull();
      // dias depois, do mesmo ponto (a conversa não guarda relógio)
      expect(conversa([...antes, 'oi', resposta], { agora: AGORA + 3 * 86400000 }).d.etapa).toBe(etapa);
    }
    // voltou e ela repete a pergunta do ar, sem a explicação inteira de novo
    const d = conversa(ATE_A_OFERTA).d;
    expect(falasDe(repetirAConsultoria(d, 'Tudo ótimo 😊', vozDaSona(), K))).toEqual(['Tudo ótimo 😊', 'Quer que eu reserve um horário para você?']);
    expect(repetirAConsultoria(conversa([]).d, '', vozDaSona(), K).enquete?.tipo).toBe('tema');
    expect(falasDe(repetirAConsultoria(conversa(ATE_ASSINAR).d, '', vozDaSona(), K))).toEqual(['Posso confirmar a sua consultoria?']);
    expect(falasDe(repetirAConsultoria(conversa([...ATE_O_NOME, 'Maria']).d, '', vozDaSona(), K))).toEqual(['Pode me dizer o seu nome completo?']);
    // depois de ir para a Dona ou de se despedir, este módulo não fala mais
    for (const fim of [[...ATE_ASSINAR, 'sim'], [...ATE_A_OFERTA, 'não']]) for (const t of ['sim', 'obrigado', 'quanto custa?', 'sexta']) expect(conversa([...fim, t]).fim, t).toBeNull();
  });
  it('"Selecionei errado": volta à enquete do tema com outras palavras; já nela, é com o menu', () => {
    const d = conversa(ATE_O_NOME).d;
    const p = voltarNaConsultoria(d, 'Sem problema', vozDaSona(), K)!;
    expect(p).toMatchObject({ responder: 'Sem problema', detalhe: { etapa: 'tema', doMenu: true, consultoria: { de: 'menu' } }, enquete: { pergunta: 'Me conta de novo, sobre o que seria a consultoria?' } });
    expect(p.detalhe.consultoria!.tema).toBeUndefined();
    expect(voltarNaConsultoria(conversa([]).d, '', vozDaSona(), K)).toBeNull();
    expect(mudaAConsultoria(d, 'tema', 'Pagar menos imposto')).toBe(true);
    expect([mudaAConsultoria(d, 'tema', 'Reforma tributária'), mudaAConsultoria(conversa([]).d, 'tema', 'Reforma tributária'), mudaAConsultoria(d, 'porte', 'MEI'), mudaAConsultoria(conversa(['@Outro tema']).d, 'tema', 'Outro tema')]).toEqual([false, false, false, false]);
  });
  it('não há beco sem saída: de qualquer etapa, qualquer texto leva a uma fala, à pessoa, ao fim ou ao silêncio, e o "não quero mais" sempre encerra', () => {
    const TEXTOS = ['sim', 'não', 'talvez', 'quanto custa?', 'tá caro', 'sexta', 'Maria', 'Maria Silva', 'obrigado', '👍', 'reforma', 'tem desconto?', 'ontem', 'kkk', 'não entendi', 'quero mudar o dia', '?', 'a'.repeat(300), '12345', 'e aí'];
    const vistos = new Set<string>();
    const anda = (antes: string[], fundo: number) => {
      for (const t of TEXTOS) {
        const { fim, d, passos } = conversa([...antes, t]);
        if (!fim) continue;
        expect(falasDe(fim).length > 0 || !!fim.encaminhar, [...antes, t].join(' / ')).toBe(true);
        for (const f of falasDe(fim)) expect(errosDaFrase(f), f).toBe('');
        if (fim.encaminhar || fim.encerrar) expect(d.etapa).toBe('feito');
        else expect(conversa([...antes, t, 'não quero mais']).fim, [...antes, t].join(' / ')).toMatchObject({ encerrar: true });
        vistos.add(d.etapa);
        if (fundo > 1 && passos.length < 8) anda([...antes, t], fundo - 1);
      }
    };
    anda([], 2);
    for (const antes of [['@Outro tema'], ATE_A_OFERTA, ATE_O_DIA, ATE_O_NOME, ATE_ASSINAR]) anda(antes, 2);
    expect([...vistos].sort()).toEqual(['assina', 'feito', 'nome', 'oferta', 'outroTema', 'quando', 'tema'].sort());
  });
});

describe('o que conta como pedido de consultoria, resposta ou recusa', () => {
  it('pediu a consultoria', () => {
    for (const t of ['quero uma consultoria', 'Vocês fazem consultoria?', 'quanto custa a consultoria', 'vocês fazem planejamento tributário?', 'dá para marcar uma consulta com a contadora?', 'queria um horário com o contador', 'quero marcar uma reunião']) expect(pediuConsultoria(t), t).toBe(true);
    for (const t of ['não quero consultoria', 'nao preciso de consultoria, só da guia', 'preciso da guia do DAS', 'consulta do CNPJ', 'quero falar com o contador', 'oi']) expect(pediuConsultoria(t), t).toBe(false);
    expect(['abrir empresa', 'mei abrir', 'regime tributario', 'pro labore', 'reforma', 'mei limite', 'abrir empresa e reduzir imposto'].map(temaDaConsultoria)).toEqual(['Abrir minha empresa', 'Abrir minha empresa', 'Pagar menos imposto', 'Organizar minha empresa', 'Reforma tributária', undefined, undefined]);
  });
  it('o texto é para ela (senão, pode ser outro assunto)', () => {
    const oferta = conversa(ATE_A_OFERTA).d, tema = conversa([]).d;
    for (const t of ['sim', 'não', 'quanto custa?', 'tem desconto?', 'tá caro', 'vou pensar', 'quero uma consultoria', 'pode ser']) expect(respondeDaConsultoria(oferta, t), t).toBe(true);
    for (const t of ['preciso da guia do DAS', 'meu funcionário faltou', 'boleto do honorário', 'qual o valor da guia do DAS', 'preciso emitir uma nota fiscal']) expect(respondeDaConsultoria(oferta, t), t).toBe(false);
    for (const d of [conversa(ATE_O_DIA).d, conversa(ATE_O_NOME).d, conversa(['@Outro tema']).d]) expect(respondeDaConsultoria(d, 'qualquer coisa escrita')).toBe(true);
    expect([respondeDaConsultoria(tema, 'reforma tributária'), respondeDaConsultoria(tema, 'sobre a folha de pagamento'), respondeDaConsultoria(tema, 'preciso de uma nota fiscal')]).toEqual([true, true, false]);
    expect(['não', 'deixa pra lá', 'vou pensar', 'agora não'].map(naoQuerAConsultoria)).toEqual([true, true, true, true]);
    expect(['sim', 'quanto custa?', 'posso cancelar depois?', 'talvez'].map(naoQuerAConsultoria)).toEqual([false, false, false, false]);
    expect(['quanto custa?', 'é online?', 'tá caro', 'tem desconto?'].map(perguntouDaConsultoria)).toEqual([true, true, true, true]);
    expect(['sim', 'obrigado', 'sexta'].map(perguntouDaConsultoria)).toEqual([false, false, false]);
  });
  it('o resumo para quem atende, em cada ponto', () => {
    expect(resumoDaConsultoria({})).toBe('Quer saber da consultoria');
    expect(conversa(ATE_A_OFERTA).resumo).toBe('Quer saber da consultoria sobre reforma tributária');
    expect(conversa(ATE_O_DIA).resumo).toBe('Quer marcar uma consultoria sobre reforma tributária, ainda não confirmou');
    expect(conversa(ATE_ASSINAR).resumo).toBe('Quer marcar uma consultoria sobre reforma tributária, prefere sexta de manhã, nome Maria da Silva, ainda não confirmou');
    expect([consultoriaEscolhida({ tema: 'Reforma tributária' }), consultoriaEscolhida({ tema: 'MEI e Simples' }), consultoriaEscolhida({})]).toEqual(['consultoria sobre a reforma tributária', 'consultoria', 'consultoria']);
  });
});

describe('o jeito da Sona nas frases da consultoria', () => {
  const CAMPOS: Record<string, string> = { duracao: OFERTA.duracao, formato: OFERTA.formato, valor: OFERTA.valor, pagamento: OFERTA.pagamento, quem: 'a Rita', nome: 'a *Rita*', tema: 'a reforma tributária', quando: 'sexta de manhã', sobre: 'a reforma tributária' };
  const preenchida = (f: string) => f.replace(/\{(\w+)\}/g, (_, c: string) => CAMPOS[c] ?? '{' + c + '}');
  it('todas as frases do arquivo passam no verificador, com os campos preenchidos', () => {
    const erradas = Object.entries(F).flatMap(([chave, frases]) => frases.map(f => [chave, preenchida(f), errosDaFrase(preenchida(f))])).filter(([, , e]) => e);
    expect(erradas).toEqual([]);
    // o resumo leva o nome do cliente, e não o de quem atende
    expect(errosDaFrase(F.resumo[0].replace('{tema}', 'MEI').replace('{quando}', 'sexta').replace('{quem}', 'a Rita').replace('{nome}', 'Maria da Silva'))).toBe('');
  });
  it('sem ponto no final, sem o nome dela, sem "ele(a)", e só uma pergunta por mensagem, no fim dela', () => {
    for (const f of Object.values(F).flat().map(preenchida)) {
      expect(f, f).not.toMatch(/[.;,]\s*(\p{Extended_Pictographic}\s*)*$/u);
      expect(f, f).not.toMatch(/\bSona\b|ele\(a\)|\(a\)|\bobrigado\b|\bsetor\b|\bcadastro\b/i);
      expect((f.match(/\?/g) || []).length, f).toBeLessThanOrEqual(1);
      if (/\?/.test(f)) expect(f, f).toMatch(/\?$/);
      expect(f.length, f).toBeLessThanOrEqual(130);
    }
  });
  it('as perguntas de sim ou não saem escritas: a única enquete é a do tema', () => {
    for (const respostas of [[...ATE_ASSINAR, 'sim'], [...ATE_A_OFERTA, 'tá caro', 'sim'], [...ATE_ASSINAR, 'acho que sim'], [...ATE_A_OFERTA, 'talvez']]) {
      const { passos } = conversa(respostas);
      expect(passos.filter(p => p?.enquete)).toEqual([]);
    }
  });
  it('em conversas inteiras, com o sorteio variando: tudo o que ela diz passa no verificador e nenhuma palavra de confirmação volta em menos de 4 mensagens', () => {
    const ROTEIROS: string[][] = [
      [...ATE_ASSINAR, 'sim'],
      [REFORMA, 'quanto custa?', 'tem desconto?', 'sim', 'ontem', 'semana que vem à tarde', 'Maria', 'Silva', 'acho que sim', 'sim'],
      ['@Outro tema', 'Sobre "preço": quanto cobrar!', 'tá caro', 'é online?', 'quero', 'qualquer dia', "José D'Ávila", 'prefiro quinta às 14:30', 'como eu pago?', 'pode confirmar'],
      ['não sei', '@Pagar menos imposto', 'talvez', 'sim', 'sim', 'tanto faz', '123', 'Ana Lima', 'vou pensar'],
      [REFORMA, 'não entendi', 'vocês emitem nota?', 'e se eu não gostar?', 'posso remarcar?', 'preciso levar o quê?', 'é com quem?', 'parcela?', 'não'],
      [...ATE_ASSINAR, 'o nome está errado', 'Mariana Souza', 'quero mudar o dia', 'terça', '👍', 'obrigado', 'não'],
    ];
    const repetiu: string[] = [];
    let variadas = 0;
    for (const [n, roteiro] of ROTEIROS.entries()) {
      const jeitos = new Set<string>();
      for (let s = 0; s < 40; s++) {
        for (const k of [K, SEM_VALOR]) {
          const { falas } = conversa(roteiro, { sorteio: (s * 0.6180339) % 1, k });
          jeitos.add(falas.join('|'));
          falas.forEach((f, i) => {
            expect(errosDaFrase(f), f).toBe('');
            expect(f, f).not.toMatch(/\.\s*$|\bSona\b/);
            const antes = falas.slice(Math.max(0, i - MENSAGENS_SEM_REPETIR), i).map(semAcento);
            for (const [r, peso] of FAMILIAS) if (peso === 3 && r.test(semAcento(f)) && antes.some(a => r.test(a))) repetiu.push(n + ' | ' + r.source + ' | ' + falas.slice(Math.max(0, i - MENSAGENS_SEM_REPETIR), i + 1).join(' / '));
          });
        }
      }
      if (jeitos.size > 3) variadas++;
    }
    expect([repetiu.length, repetiu.slice(0, 3)]).toEqual([0, []]);
    expect(variadas).toBeGreaterThanOrEqual(4);
  });
});
