// O atendimento mais humano e a passagem para a equipe (22/12/2026, as regras que o Vitor colou, "atendente-humano"): reconhecer o
// transtorno antes de pedir dado ou explicar; ameaça de Procon, Reclame Aqui, ação judicial ou contestação de pagamento, exceção
// financeira, falha que se repete e dado sensível vão a uma pessoa; e quem assume recebe um resumo com a urgência, o que já foi
// visto e uma sugestão de primeira frase. O resumo é só da equipe: vai no `pedido` do protocolo, nunca na mensagem ao cliente.
// Só a lógica: robo/whatsapp.js faz.

export type UrgenciaDoTransbordo = 'baixa' | 'media' | 'alta';
export interface Transbordo { urgencia: UrgenciaDoTransbordo; motivo: string; resumo: string; verificado: string; primeiraFrase: string }

const semAcento = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Só o que o cliente escreveu (23/12/2026, as personas: o e-mail do fornecedor colado virou "cliente insatisfeito"): o texto de
 * outra pessoa colado na mensagem (e-mail com De: e Assunto:, "recebi isto do fornecedor:" e o que vem depois, a fala entre aspas)
 * não é a emoção dele. Serve para ler a emoção e a ameaça; o prazo e a multa do texto colado continuam valendo para a equipe.
 */
export function falaDoCliente(texto: string): string {
  const t = String(texto || '').replace(/["“][^"“”\n]{25,}["”]/g, ' ');
  const cortes: number[] = [];
  // o cabeçalho de um e-mail ou de uma mensagem encaminhada, e a linha citada (">")
  const cabecalho = /^[ \t>]*(?:(?:de|from|para|to)\s*:\s*\S*@\S+|(?:assunto|subject|enviad[ao] em|encaminhad[ao] por)\s*:|-{2,}\s*(?:mensagem|forwarded|encaminhad)|>)/im.exec(t);
  if (cabecalho) cortes.push(cabecalho.index);
  // "recebi isto do fornecedor hoje cedo:" e o texto na linha de baixo, ou a carta ("Prezados,") depois da linha que a apresenta.
  // "olha o que vocês me mandaram:" não corta: aí o que vem depois é a queixa dele
  const COLOU = '\\b(?:segue[m]?|colo|colar|colei|copiei|encaminh\\w+|repass\\w+|recebi|recebemos|chegou|mandaram|mandou|enviaram|enviou|olha|vej[ao]m?)\\b';
  for (const r of [new RegExp(COLOU + '[^\\n:]{0,90}:[ \\t]*(?=\\n|["“])', 'i'), new RegExp(COLOU + '[^\\n]{0,120}(?=\\n\\s*(?:prezad[oa]s?|car[oa]s? (?:cliente|senhor)|a\\/c)\\b)', 'i')]) {
    const m = r.exec(t);
    if (m && !/\b(voc[eê]s|vcs)\b/i.test(m[0])) cortes.push(m.index + m[0].length);
  }
  return cortes.length ? t.slice(0, Math.min(...cortes)) : t;
}

// só o que é claro: "meu advogado pediu o contrato social", "processo trabalhista" e "qual o seu CRC?" são assunto do dia a dia, e
// ficam com a IA. As personas (23/12/2026) acrescentaram o advogado que vai procurar, o CRC, a polícia, o dinheiro de volta e a rede social
const QUEM_AMEACA = '(?:vou|vamos|irei|iremos|quero|posso|podemos|pretendo)';
const CASOS: readonly [string, RegExp][] = [
  ['falou em Procon', /\bprocon\b/],
  ['falou em Reclame Aqui', /\breclame ?aqui\b/],
  ['falou em ação judicial', new RegExp('\\b(vou|vamos|irei|quero|posso) ((te|lhe|os|voces) processar|acionar (a justica|(o |meu |um )*advogado))\\b|\\b(processar|processo contra) (voces|vcs|o escritorio|a contabilidade|ess[ea] (escritorio|contabilidade))\\b|\\b(entrar|entro|vou) (na|com( uma)? acao na) justica\\b|\\b(entrar|entro) com( uma| um)? (acao|processo)\\b'
    + '|\\b' + QUEM_AMEACA + ' (no|ao|pro|para o|entrar no|procurar o) (juizado|pequenas causas)\\b|\\b' + QUEM_AMEACA + ' tomar (as )?(medidas|providencias) (judiciais|legais|cabiveis)\\b|\\bnotificacao extrajudicial\\b')],
  ['falou em advogado', /\badvogad[oa] (ja )?(vai|ira|vao) (entrar em contato|(te |os |lhes? )?procurar|acionar|notificar|processar|falar com (voces|vcs)|ligar|tomar (as )?providencias|cuidar disso|resolver isso)\b|\badvogad[oa] (ja )?(esta|ta|foi|ficou) (ciente|sabendo|a par|acionad[oa]|avisad[oa]|cuidando)\b|\b(colocar|botar|por|meter|chamar) (o |a |meu |minha |um |uma )?advogad[oa] (nisso|no meio|na jogada|no caso)\b/],
  ['falou em denunciar ao CRC', /\b(denunci\w+|reclam\w+|represent\w+|queixa)( \w+){0,3} (no|ao|pro|para o|junto ao) (crc|cfc|conselho)\b|\b(vou|vamos|irei|iremos) (\w+ ){0,2}(no|ao|pro|para o|ate o) (crc|cfc|conselho (regional|federal|de contabilidade))\b|\b(vou|vamos|irei|iremos|posso) (\w+ ){0,2}denunciar( (voces|vcs|isso|tudo|ess[ea] \w+|o escritorio|a contabilidade))?\b/],
  ['falou em polícia', new RegExp('\\b' + QUEM_AMEACA + ' (\\w+ ){0,2}(chamar|acionar|ligar (pra|para)|procurar) (a )?(policia|delegacia)\\b|\\b(vou|vamos|irei) (na|a|pra|para a) (policia|delegacia)\\b|\\b(chamar|acionar) a policia\\b|\\b' + QUEM_AMEACA + ' (\\w+ ){0,2}(registrar|fazer|abrir|lavrar)( um| uma)? (b o|bo|boletim|queixa crime|ocorrencia)\\b'
    + '|\\bestelionat\\w+|\\b(isso|isto|voces|vcs) (e|eh|sao|foi|esta sendo|ta sendo)( um| uma)? (golpe|fraude|crime|roubo|furto|apropriacao indebita)\\b')],
  ['falou em contestar o pagamento', /\bcharge ?back\b|\bcontestar (o |a |esse |essa )?(pagamento|cobranca|compra)\b/],
  ['falou em dinheiro de volta', /\b(meu|o|nosso) dinheiro de volta\b|\bdevolv(am|a|e|er|erem)( \w+){0,2} (meu|o|nosso) dinheiro\b|\b(quero|exijo|vou pedir|vou exigir|vou cobrar)( \w+){0,2} (ressarcimento|indenizacao)\b|\bquem vai (me )?(ressarcir|reembolsar|indenizar|pagar (essa|esse|a|o|pela|pelo) (multa|juros|prejuizo|diferenca))\b|\b(vao|vai|tem que|tem de|terao que|precisam) me (ressarcir|reembolsar|indenizar)\b/],
  ['falou em expor o escritório na internet', new RegExp('\\b' + QUEM_AMEACA + ' (\\w+ ){0,2}expor( (voces|vcs|isso|tudo|o escritorio|a contabilidade|ess[ea] \\w+))?\\b'
    + '|\\b' + QUEM_AMEACA + ' (\\w+ ){0,2}(colocar|botar|por|jogar|postar|publicar|divulgar|espalhar|contar|avaliar|detonar|reclamar)( (voces|vcs|isso|tudo|o escritorio|a contabilidade|ess[ea] \\w+|o nome de (voces|vcs)|(uma|minha|a) (avaliacao|reclamacao|nota|experiencia)))? (no|na|nos|nas|em|pelo|pela) (instagram|insta|facebook|face|tiktok|twitter|linkedin|youtube|internet|redes?( socia(l|is))?|google|stories|status)\\b'
    + '|\\b(uma|1) estrela\\b|\\bavaliacao (negativa|ruim|pessima)\\b')],
];
const todosOsCasos = (texto: string): string[] => {
  const t = semAcento(falaDoCliente(texto));
  return CASOS.filter(([, r]) => r.test(t)).map(([c]) => c);
};
/** A ameaça clara na mensagem do cliente (vai sempre a uma pessoa, com urgência alta); '' = nenhuma. */
export const casoDelicado = (texto: string): string => todosOsCasos(texto)[0] ?? '';
/** Todas as ameaças da mensagem numa frase: "falou em Procon e em Reclame Aqui"; '' = nenhuma. */
export const casosDelicados = (texto: string): string => {
  const c = todosOsCasos(texto).map(x => x.replace(/^falou em /, ''));
  return !c.length ? '' : 'falou em ' + (c.length === 1 ? c[0] : c.slice(0, -1).join(', em ') + ' e em ' + c[c.length - 1]);
};

// as palavras de urgência que o cliente usou (as personas: "urgente", "vence hoje" e "licitação amanhã" não chegavam a quem atende)
const paraAUrgencia = (v: string) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/]+/g, ' ').trim();
const URGENCIAS: readonly [string, RegExp][] = [
  ['URGENTE', /\burgent\w*|\burgencia\b|\b(pra|para) ontem\b|\bo quanto antes\b|\bo mais rapido possivel\b/],
  ['VENCE HOJE', /\b(venc\w+|prazo|ultimo dia)( \w+){0,3} hoje\b|\bhoje( \w+){0,2} (venc\w+|o ultimo dia|o prazo)\b/],
  ['VENCE AMANHÃ', /\b(venc\w+|prazo|ultimo dia)( \w+){0,3} amanha\b|\bamanha( \w+){0,2} (venc\w+|o ultimo dia|o prazo)\b/],
  ['PARA HOJE', /\b(ainda|ate|pra|para|precisa ser|tem que ser|tem de ser|resolver\w*|sem falta) hoje\b|\bhoje (ate|antes d[aeo]s?)\b|\bhoje (ainda|sem falta|mesmo)\b/],
  ['PARA AMANHÃ', /\b(ate|pra|para|e|sera|vai ser) amanha\b|\b(licitac\w+|pregao|audiencia|reuniao)( \w+){0,2} amanha\b|\bamanha (cedo|sem falta|de manha)\b/],
  ['MULTA', /\bmultas?\b|\bmultad[oa]s?\b/],
  ['BLOQUEIO', /\bbloque\w+/],
  ['PROTESTO', /\bprotest\w+/],
  ['LICITAÇÃO', /\blicitac\w+|\bpregao\b/],
  ['ACIDENTE', /\bacidente\b|\b(abrir|fazer|emitir|preciso d[ae]) (a |uma )?cat\b/],
  ['NOTIFICAÇÃO', /\b(notificac\w+|intimac\w+|autuac\w+|auto de infracao|fiscalizacao|malha fina)\b/],
];
/** As palavras de urgência da mensagem, em maiúsculas para quem atende ver de longe: ['MULTA', 'VENCE HOJE', 'ATÉ 28/12']. */
export function palavrasDeUrgencia(texto: string, max = 4): string[] {
  const t = paraAUrgencia(texto);
  const achou = URGENCIAS.filter(([, r]) => r.test(t)).map(([n]) => n).filter((n, _, l) => !(n === 'PARA HOJE' && l.includes('VENCE HOJE')) && !(n === 'PARA AMANHÃ' && l.includes('VENCE AMANHÃ')));
  const ate = /\bate (?:o )?(?:dia )?(\d{1,2}\/\d{1,2})(?:\/\d{2,4})?\b/.exec(t);
  return [...achou, ...(ate ? ['ATÉ ' + ate[1]] : [])].slice(0, max);
}
/** ", citou MULTA e VENCE HOJE" para pôr depois do motivo; '' = o cliente não falou de prazo nem de multa. */
export const citouUrgencia = (texto: string): string => {
  const p = palavrasDeUrgencia(texto);
  return !p.length ? '' : ', citou ' + (p.length === 1 ? p[0] : p.slice(0, -1).join(', ') + ' e ' + p[p.length - 1]);
};

const linha = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max);

/** O "transbordo" que a IA escreveu; null = não veio, ou veio sem nada que sirva. A ameaça clara é sempre urgência alta. */
export function lerTransbordo(v: unknown, doCliente = ''): Transbordo | null {
  const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const delicado = casosDelicados(doCliente);
  const dita = semAcento(o.urgencia);
  const t: Transbordo = {
    urgencia: delicado ? 'alta' : dita === 'alta' || dita === 'baixa' ? dita : 'media',
    motivo: linha(o.motivo, 120) || (delicado ? 'o cliente ' + delicado : ''), resumo: linha(o.resumo, 180), verificado: linha(o.verificado, 170), primeiraFrase: linha(o.primeiraFrase, 160),
  };
  return t.motivo || t.resumo || t.verificado || t.primeiraFrase ? t : null;
}

const NOME_DA_URGENCIA: Record<UrgenciaDoTransbordo, string> = { baixa: 'baixa', media: 'média', alta: 'ALTA' };
/** As linhas do resumo para quem vai assumir (o `pedido` do protocolo); [] sem transbordo. */
export const linhasDoTransbordo = (t: Transbordo | null | undefined): string[] => !t ? [] : [
  'Urgência ' + NOME_DA_URGENCIA[t.urgencia] + (t.motivo ? ': ' + t.motivo : ''),
  ...(t.resumo ? ['Relato: ' + t.resumo] : []),
  ...(t.verificado ? ['Já verificado: ' + t.verificado] : []),
  ...(t.primeiraFrase ? ['Sugestão para começar: "' + t.primeiraFrase.replace(/^["“]+|["”]+$/g, '') + '"'] : []),
];

/** Vai na pergunta que a nuvem monta (as instruções do PC do escritório podem estar com o código de antes). */
export const REGRAS_DO_TRANSBORDO = [
  'ATENDIMENTO HUMANO:',
  '- Cliente com um problema, atraso, cobrança errada ou irritado: a primeira frase reconhece o transtorno do caso dele ("Sinto muito por isso, sei que o prazo está em cima."), e só depois você pede um dado ou explica. Uma vez só, sem exagero. Pedido comum não precisa disso.',
  '- Perceba a emoção dele a cada mensagem. Xingou, está com raiva, reclamou ou fez comentário negativo: não rebata nem explique, reconheça com gentileza e ponha em "equipe", urgência "alta", na mesma resposta.',
  '- Raiva com o governo, o imposto, o banco, o fornecedor ou o contador de antes, texto de outra pessoa colado na mensagem e palavrão rindo ("kkk") não são raiva com o escritório: siga o assunto.',
  '- Tristeza ou desespero (dívida, luto, "não sei mais o que fazer"): acolha com cuidado, sem carinha, sem minimizar e sem conselho, e ponha em "equipe", urgência "alta". Falou em se machucar, sumir ou "fazer besteira": o "motivo" é "o cliente parece estar muito abalado, ligue para ele", e você não passa telefone nem conselho médico.',
  '- Nunca negue um direito do cliente, nem invente prazo, regra ou política do escritório.',
  '- Vai sempre em "equipe", sem discutir nem prometer nada: ameaça de Procon, Reclame Aqui, ação judicial, advogado, CRC, polícia, exposição na internet ou contestação de pagamento; dinheiro de volta, desconto, devolução, isenção ou negociação de valor; erro grave ou que se repete; dado sensível.',
  '- Quando houver algo em "equipe" ou em "chamado", ponha também no JSON "transbordo": {"urgencia": "baixa" | "media" | "alta", "motivo": "por que passou", "resumo": "o que ele quer, numa frase curta e direta, reformulando as respostas dele, sem contar a conversa", "verificado": "o que você já conferiu ou mandou", "primeiraFrase": "como a pessoa da equipe pode começar"}. Só a equipe lê. Use só o que está na conversa e nos dados; sem nada verificado, "". A primeira frase não promete prazo nem solução. No "motivo", repita as palavras de urgência dele (vence hoje, multa, bloqueio).',
].join('\n');
