// O atendimento mais humano e a passagem para a equipe (22/12/2026, as regras que o Vitor colou, "atendente-humano"): reconhecer o
// transtorno antes de pedir dado ou explicar; ameaça de Procon, Reclame Aqui, ação judicial ou contestação de pagamento, exceção
// financeira, falha que se repete e dado sensível vão a uma pessoa; e quem assume recebe um resumo com a urgência, o que já foi
// visto e uma sugestão de primeira frase. O resumo é só da equipe: vai no `pedido` do protocolo, nunca na mensagem ao cliente.
// Só a lógica: robo/whatsapp.js faz.

export type UrgenciaDoTransbordo = 'baixa' | 'media' | 'alta';
export interface Transbordo { urgencia: UrgenciaDoTransbordo; motivo: string; resumo: string; verificado: string; primeiraFrase: string }

const semAcento = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// só o que é claro: "meu advogado pediu o contrato social" e "processo trabalhista" são assunto do dia a dia, e ficam com a IA
const CASOS: readonly [string, RegExp][] = [
  ['falou em Procon', /\bprocon\b/],
  ['falou em Reclame Aqui', /\breclame ?aqui\b/],
  ['falou em ação judicial', /\b(vou|vamos|irei|quero|posso) ((te|lhe|os|voces) processar|acionar (a justica|(o |meu |um )*advogado))\b|\b(processar|processo contra) (voces|o escritorio|a contabilidade)\b|\b(entrar|entro|vou) (na|com( uma)? acao na) justica\b|\b(entrar|entro) com( uma)? (acao|processo)\b/],
  ['falou em contestar o pagamento', /\bcharge ?back\b|\bcontestar (o |a |esse |essa )?(pagamento|cobranca|compra)\b/],
];
/** A ameaça clara na mensagem do cliente (vai sempre a uma pessoa, com urgência alta); '' = nenhuma. */
export const casoDelicado = (texto: string): string => {
  const t = semAcento(texto);
  return CASOS.find(([, r]) => r.test(t))?.[0] ?? '';
};

const linha = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max);

/** O "transbordo" que a IA escreveu; null = não veio, ou veio sem nada que sirva. A ameaça clara é sempre urgência alta. */
export function lerTransbordo(v: unknown, doCliente = ''): Transbordo | null {
  const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const delicado = casoDelicado(doCliente);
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
  '- Nunca negue um direito do cliente, nem invente prazo, regra ou política do escritório.',
  '- Vai sempre em "equipe", sem discutir nem prometer nada: ameaça de Procon, Reclame Aqui, ação judicial ou contestação de pagamento; desconto, devolução, isenção ou negociação de valor; erro grave ou que se repete; dado sensível.',
  '- Quando houver algo em "equipe" ou em "chamado", ponha também no JSON "transbordo": {"urgencia": "baixa" | "media" | "alta", "motivo": "por que passou", "resumo": "o que ele quer, numa frase curta e direta, reformulando as respostas dele, sem contar a conversa", "verificado": "o que você já conferiu ou mandou", "primeiraFrase": "como a pessoa da equipe pode começar"}. Só a equipe lê. Use só o que está na conversa e nos dados; sem nada verificado, "". A primeira frase não promete prazo nem solução.',
].join('\n');
