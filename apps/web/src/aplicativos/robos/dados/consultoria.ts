// A consultoria vendida pelo chat (23/12/2026, o Vitor: "monetizar diretamente pelo chat"): a oferta que a Sona lê em
// config/whatsapp › consultoria. O preço, a duração, o formato e o pagamento são do escritório, escritos por ele: aqui nada se
// formata nem se inventa. O formato é o mesmo do robô (packages/core/src/robos/whatsappConsultoria.ts, que o índice do core
// ainda não exporta para o site): os mesmos campos e os mesmos tamanhos, para o que a tela grava voltar igual no robô.
// Só a lógica: quem lê e grava é o repositório (whatsapp.ts e whatsapp.firestore.ts).

/** O que o escritório vende, como a Sona vai dizer. */
export interface OfertaDeConsultoria {
  ativa: boolean;
  valor: string;
  duracao: string;
  formato: string;
  pagamento: string;
}
/** a oferta e quem gravou por último (o nome é só para mostrar; o vínculo é o uid) */
export interface ConsultoriaSalva extends OfertaDeConsultoria { atualizadoEm: string; atualizadoPor: string }

export const SEM_CONSULTORIA: OfertaDeConsultoria = { ativa: false, valor: '', duracao: '', formato: '', pagamento: '' };
/** os tamanhos que o robô aceita em cada texto (o resto ele corta) */
export const MAX_DA_CONSULTORIA = { valor: 40, duracao: 40, formato: 80, pagamento: 120 } as const;
export type CampoDaConsultoria = keyof typeof MAX_DA_CONSULTORIA;
export const CAMPOS_DA_CONSULTORIA: readonly { campo: CampoDaConsultoria; rotulo: string }[] = [
  { campo: 'valor', rotulo: 'Valor' }, { campo: 'duracao', rotulo: 'Duração' }, { campo: 'formato', rotulo: 'Formato' }, { campo: 'pagamento', rotulo: 'Forma de pagamento' },
];

const curto = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

/** config/whatsapp › consultoria como veio do banco (qualquer coisa) → a oferta; sem o campo, desligada. */
export function lerConsultoria(v: unknown): OfertaDeConsultoria {
  if (!v || typeof v !== 'object') return { ...SEM_CONSULTORIA };
  const x = v as Record<string, unknown>;
  return {
    ativa: x.ativa === true, valor: curto(x.valor, MAX_DA_CONSULTORIA.valor), duracao: curto(x.duracao, MAX_DA_CONSULTORIA.duracao),
    formato: curto(x.formato, MAX_DA_CONSULTORIA.formato), pagamento: curto(x.pagamento, MAX_DA_CONSULTORIA.pagamento),
  };
}

/** O mesmo, com quem gravou por último. */
export function lerConsultoriaSalva(v: unknown): ConsultoriaSalva {
  const x = v && typeof v === 'object' ? v as Record<string, unknown> : {};
  return { ...lerConsultoria(v), atualizadoEm: texto(x.atualizadoEm), atualizadoPor: texto(x.atualizadoPor) };
}

/**
 * O que a tela grava em config/whatsapp, com merge: só o campo `consultoria` (as chaves e o resto do documento ficam como estão).
 * Quem gravou vai pelo uid; o nome é só para mostrar.
 */
export function consultoriaParaGravar(o: OfertaDeConsultoria, quem: { nome: string; uid: string }, agoraIso: string): { consultoria: Record<string, unknown> } {
  return { consultoria: { ...lerConsultoria(o), atualizadoEm: agoraIso, atualizadoPor: quem.nome.slice(0, 80), atualizadoPorUid: quem.uid } };
}

/** O "de → para" da confirmação: só o que mudou (os textos comparados como o robô vai ler). */
export function mudancasDaConsultoria(antes: OfertaDeConsultoria, depois: OfertaDeConsultoria): string[] {
  const a = lerConsultoria(antes), d = lerConsultoria(depois);
  const estado = (v: boolean) => (v ? 'ligada' : 'desligada');
  const lista = a.ativa !== d.ativa ? ['Consultoria pelo chat: ' + estado(a.ativa) + ' → ' + estado(d.ativa)] : [];
  for (const { campo, rotulo } of CAMPOS_DA_CONSULTORIA) if (a[campo] !== d[campo]) lista.push(rotulo + ': ' + (a[campo] || 'vazio') + ' → ' + (d[campo] || 'vazio'));
  return lista;
}

const semAcento = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/**
 * O atendimento é de uma consultoria já confirmada? Só leitura do que o robô grava no "O que o cliente quer" (o resumo do
 * atendimento): o item que começa com "Confirmou por escrito" e fala da consultoria. "Quer marcar" e "Quer saber" ainda não são.
 */
export function consultoriaMarcada(pedido: readonly string[] | null | undefined): boolean {
  return (pedido || []).some(p => { const t = semAcento(String(p)).trim(); return t.startsWith('confirmou por escrito') && t.includes('consultoria'); });
}
