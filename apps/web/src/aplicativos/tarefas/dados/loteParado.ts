// O lote que parou no meio, no Enviar guias do Fiscal e no lote do DP (03/12/2026, chamado UHRKH7: um lote ficou mais de um
// dia em "Subindo" com "O robô está lendo as guias (0 de 3)", e as guias nunca tinham saído do computador): quanto tempo sem
// nenhuma mudança antes de a tela dizer que parou, o que ela diz e o aviso do navegador enquanto os arquivos ainda sobem.
import type { LoteDp } from './loteDp';

const MIN = 60 * 1000;
export const PRAZO_DO_LOTE = {
  /** o envio do computador sem andar */
  envio: 3 * MIN,
  /** lote nunca lido e criado há mais que isto: parado já ao abrir a tela */
  envioAntigo: 10 * MIN,
  fila: 5 * MIN,
  leitura: 5 * MIN,
  disparo: 15 * MIN,
};
export type FaseParada = 'envio' | 'fila' | 'leitura' | 'disparo';
/** os status em que o envio ou o robô ainda devem mexer no lote */
export const emAndamento = (status: string) => ['enviando', 'pendente', 'lendo', 'disparar', 'disparando'].includes(status);

/**
 * Em que ponto o lote parou, ou null se ainda está andando. semMudancaMs: há quanto tempo a tela não vê o lote nem os arquivos
 * mudarem; enviandoAqui: esta página ainda está mandando os arquivos dele (aí nunca é "parado": o aviso é outro).
 */
export function faseParada(
  l: Pick<LoteDp, 'status' | 'criadoEm' | 'lidos' | 'pedidoEm' | 'agendadoPara'>,
  o: { agora: number; semMudancaMs: number; enviandoAqui: boolean },
): FaseParada | null {
  const desde = (iso: string | undefined) => { const t0 = Date.parse(iso || ''); return Number.isFinite(t0) ? o.agora - t0 : 0; };
  // o lote que o robô nunca leu pode ser julgado pela idade; o que recebeu mais arquivos é antigo e só vale o que a tela vê
  const idadeSemLeitura = l.lidos ? 0 : desde(l.criadoEm);
  if (l.status === 'enviando') return !o.enviandoAqui && (o.semMudancaMs >= PRAZO_DO_LOTE.envio || idadeSemLeitura >= PRAZO_DO_LOTE.envioAntigo) ? 'envio' : null;
  if (l.status === 'pendente') return Math.max(o.semMudancaMs, idadeSemLeitura - PRAZO_DO_LOTE.envioAntigo) >= PRAZO_DO_LOTE.fila ? 'fila' : null;
  if (l.status === 'lendo') return Math.max(o.semMudancaMs, idadeSemLeitura - PRAZO_DO_LOTE.envioAntigo) >= PRAZO_DO_LOTE.leitura ? 'leitura' : null;
  if (l.status === 'disparar' || l.status === 'disparando') {
    // o agendado conta a partir da hora marcada
    const marcado = Date.parse(l.agendadoPara || '');
    if (Number.isFinite(marcado) && marcado > o.agora) return null;
    const pedido = Number.isFinite(marcado) ? o.agora - marcado : desde(l.pedidoEm);
    return Math.max(o.semMudancaMs, pedido) >= PRAZO_DO_LOTE.disparo ? 'disparo' : null;
  }
  return null;
}

const NOMES = {
  guias: { nenhum: 'nenhuma guia chegou', so: 'guias', as: 'as', onde: 'em "Enviados"' },
  arquivos: { nenhum: 'nenhum arquivo chegou', so: 'arquivos', as: 'os', onde: 'no histórico de envios do DP' },
};

/** O que a tela diz do lote parado. chegaram: os que estão inteiros no banco, de total. */
export function fraseDoLoteParado(fase: FaseParada, chegaram: number, total: number, de: keyof typeof NOMES = 'guias'): string {
  const n = NOMES[de];
  if (fase === 'envio') {
    return 'O envio parou no meio: ' + (chegaram ? 'só ' + chegaram + ' de ' + total + ' ' + n.so + ' chegaram ao banco' : n.nenhum + ' ao banco') +
      ', e o robô não começou a ler. Isso acontece quando a conexão falha ou a página é fechada ou recarregada durante o envio. ' +
      (chegaram ? 'Siga com ' + n.as + ' que chegaram e suba depois ' + n.as + ' que faltam, ou exclua o lote e suba tudo de novo.' : 'Exclua este lote e suba ' + n.as + ' ' + n.so + ' de novo.');
  }
  if (fase === 'fila') return (de === 'guias' ? 'As guias' : 'Os arquivos') + ' chegaram, mas o robô ainda não pegou o lote. Ele lê sozinho quando voltar; se não quiser esperar, avise o suporte.';
  if (fase === 'leitura') return 'A leitura parou: o robô começou e não deu mais notícia. Exclua o lote e suba ' + n.as + ' ' + n.so + ' de novo, ou avise o suporte.';
  return 'O disparo está demorando demais. Confira ' + n.onde + ' quem já recebeu e avise o suporte antes de mandar de novo.';
}

// os lotes que esta página ainda está mandando: os PDFs só existem na memória dela, então fechar ou recarregar no meio perde
// o envio; o navegador pede confirmação
const mandando = new Set<string>();
const segurarPagina = (ev: BeforeUnloadEvent) => { ev.preventDefault(); ev.returnValue = ''; };
export const estaMandando = (lote: string) => mandando.has(lote);
export async function mandandoOLote<T>(id: string, enviar: () => Promise<T>): Promise<T> {
  if (!mandando.size) window.addEventListener('beforeunload', segurarPagina);
  mandando.add(id);
  try { return await enviar(); } finally {
    mandando.delete(id);
    if (!mandando.size) window.removeEventListener('beforeunload', segurarPagina);
  }
}
