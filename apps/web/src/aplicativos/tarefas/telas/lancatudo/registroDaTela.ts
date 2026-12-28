// As contas pequenas do Registro do Infinitus que a tela usa (18/12/2026): a busca, o resumo do painel, a última exportação, as
// sugeridas da seleção, o tirar e voltar em lote e as perguntas antes de apagar. Sem React, para dar para testar.
import { extrator, formatos, type lancatudo as lt } from '@nads/core';

type LinhaDaBusca = Pick<lt.LinhaDoRegistro, 'historicoDoBanco' | 'historico' | 'conta' | 'nomeDaConta' | 'valor' | 'comprovante' | 'lote'>;

/** a busca só de número (com ponto, vírgula, barra, traço ou o "R$"): compara também só os dígitos */
const soNumero = (b: string) => /^(r\$)?[\d\s.,/-]+$/.test(b);

/**
 * O valor digitado só com números (18/12/2026): casa o valor inteiro em centavos ("8.500,00" → 850000) ou em reais ("8500"),
 * não um pedaço dele ("8500" achava também R$ 85,00 e R$ 850,00). A data ("01/04") não é valor: com barra, não compara.
 */
export function valorCasaComABusca(valor: number, busca: string): boolean {
  const b = busca.trim().toLowerCase();
  if (!soNumero(b) || b.includes('/')) return false;
  const digitos = b.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digitos) return false;
  const centavos = Math.round(Math.abs(valor));
  return digitos === String(centavos) || digitos === String(Math.floor(centavos / 100));
}

/**
 * TELA-4 (18/12/2026): a busca do Registro promete "histórico, conta, valor ou CNPJ" e não achava o CNPJ nem o favorecido que só
 * vêm do comprovante (nem os do lote), nem o valor digitado sem pontuação ("8500" para R$ 8.500,00, como o Extrato já acha).
 */
export function linhaCasaComABusca(l: LinhaDaBusca, busca: string): boolean {
  const b = busca.trim().toLowerCase();
  if (!b) return true;
  const comprovantes = [...(l.comprovante ? [l.comprovante] : []), ...(l.lote || [])];
  const textos = [l.historicoDoBanco, l.historico, l.conta || '', l.nomeDaConta, extrator.valorBR(Math.abs(l.valor)),
    ...comprovantes.flatMap(c => [c.favorecido || '', c.documento ? formatos.mascaraDocumento(c.documento) : ''])];
  if (textos.some(t => t.toLowerCase().includes(b))) return true;
  // o CNPJ com letras procurado sem pontuação
  const comLetras = b.replace(/[\s./-]/g, '').toUpperCase();
  if (/[A-Z]/.test(comLetras) && /\d/.test(comLetras) && comLetras.length >= 3 && comprovantes.some(c => (c.documento || '').includes(comLetras))) return true;
  if (valorCasaComABusca(l.valor, b)) return true;
  // o CPF/CNPJ sem pontuação (o com barra já casa pela máscara, acima)
  if (!soNumero(b) || b.includes('/')) return false;
  const digitos = b.replace(/\D/g, '');
  return digitos.length >= 3 && comprovantes.some(c => (c.documento || '').includes(digitos));
}

/**
 * TELA-5 (18/12/2026): os números do mês para o painel da lista de empresas. As sugeridas pelo razão também faltam (a
 * exportação trava por elas): antes o painel dizia 97% e "Faltam —" enquanto a lateral dizia 3.
 */
export const numerosDoResumo = (t: Pick<lt.TotaisDoRegistro, 'pendentes' | 'sugeridas' | 'conciliadas' | 'ignoradas' | 'noRazao'>) =>
  ({ pendentes: t.pendentes + t.sugeridas, prontas: t.conciliadas + t.ignoradas + t.noRazao });

/** como o "Exportado em…" diz para onde foi (o .xls não diz nada: é o de sempre) */
const DESTINO_DA_SAIDA: Record<string, string> = { alterdata: ' (importado no Alterdata)', sci: ' (planilha do SCI)', lancamentos: ' (enviado aos Lançamentos do SCI)' };
const quandoFoi = (em: string) => new Date(em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/**
 * TELA-8 (18/12/2026): a nota da última saída do banco no mês. A Simples Conferência não é exportação (a mesma regra do resumo
 * do painel, PD-5): ela escondia a data da última saída para o Alterdata ou o SCI; agora vai numa frase à parte, quando é a
 * mais nova.
 */
export function textoDaUltimaExportacao(exportacoes: readonly lt.ExportacaoFeita[]): string {
  const ordem = [...exportacoes].sort((a, b) => b.em.localeCompare(a.em));
  const ultima = ordem.find(x => x.destino !== 'conferencia');
  const conferencia = ordem[0]?.destino === 'conferencia' ? ordem[0] : undefined;
  const saida = ultima ? 'Exportado em ' + quandoFoi(ultima.em) + (ultima.por ? ' por ' + ultima.por : '')
    + ' · ' + ultima.quantidade + (ultima.quantidade === 1 ? ' lançamento' : ' lançamentos') + (DESTINO_DA_SAIDA[ultima.destino] || '') : '';
  const conf = conferencia ? 'Conferência baixada em ' + quandoFoi(conferencia.em) + (conferencia.por ? ' por ' + conferencia.por : '') : '';
  return [saida, conf].filter(Boolean).join(' · ');
}

/**
 * TELA-3 (18/12/2026): as sugeridas que o "Confirmar" leva: as marcadas, ou todas quando nada está marcado (o rótulo diz qual
 * dos dois e quantas).
 */
export const sugeridasDaSelecao = <L extends Pick<lt.LinhaDoRegistro, 'chave' | 'situacao'>>(linhas: readonly L[], selecionadas: ReadonlySet<string>): L[] =>
  linhas.filter(l => l.situacao === 'sugerida' && (!selecionadas.size || selecionadas.has(l.chave)));

export function rotuloDoConfirmarSugeridas(sugeridas: number, marcadas: number, sugeridasMarcadas: number): string {
  if (!marcadas) return 'Confirmar as ' + sugeridas + ' sugeridas pelo razão';
  return sugeridasMarcadas === 1 ? 'Confirmar a sugerida marcada' : 'Confirmar as ' + sugeridasMarcadas + ' sugeridas marcadas';
}

/**
 * TELA-6 (18/12/2026): o que a barra dos selecionados faz com as marcadas. Tirar da exportação só vale para as que ainda vão
 * (a que já está no razão não sai por aqui: a situação dela continua "No razão"); voltar, só para as tiradas.
 */
export function divisaoDaSelecao(linhas: readonly Pick<lt.LinhaDoRegistro, 'chave' | 'situacao' | 'tiradaNoRazao'>[], chaves: Iterable<string>): { tirar: string[]; voltar: string[] } {
  const marcadas = new Set(chaves);
  const tirar: string[] = [], voltar: string[] = [];
  for (const l of linhas) {
    if (!marcadas.has(l.chave)) continue;
    // a "No razão" tirada pela barra antiga também volta (18/12/2026)
    if (l.situacao === 'ignorada' || l.tiradaNoRazao) voltar.push(l.chave);
    else if (l.situacao !== 'no-razao') tirar.push(l.chave);
  }
  return { tirar, voltar };
}

/** o aviso depois de tirar ou voltar em lote (quantas mudaram) */
export const textoDoIgnorar = (quantas: number, sim: boolean) =>
  (quantas === 1 ? '1 linha ' : quantas + ' linhas ') + (sim ? (quantas === 1 ? 'tirada' : 'tiradas') + ' da exportação' : (quantas === 1 ? 'voltou' : 'voltaram') + ' para a exportação');

/**
 * TELA-7 (18/12/2026): as perguntas antes de apagar (a regra some do banco em todos os meses, a conta aprendida deixa de valer, o
 * comprovante perde o casamento). O aviso não tem botão de Desfazer, então pergunta antes.
 */
export function perguntaParaExcluirRegra(r: { expressao: string; conta: string }, linhasNoMes: number): string {
  return 'A regra "' + r.expressao + '" → ' + r.conta + ' sai desta conta bancária em todos os meses.'
    + (linhasNoMes ? ' ' + (linhasNoMes === 1 ? '1 linha deste mês volta' : linhasNoMes + ' linhas deste mês voltam') + ' a ficar sem conta.' : '');
}
export const perguntaParaEsquecer = (favorecido: string, conta: string) =>
  'Nos outros meses, ' + (favorecido || 'este favorecido') + ' deixa de ir para a conta ' + conta + ' e volta a ficar sem conta.';
export const perguntaParaTirarComprovante = (nome: string, ligado: boolean) =>
  'O comprovante ' + nome + ' sai do mês (o arquivo continua no Drive).' + (ligado ? ' A linha do extrato que casou com ele perde o favorecido e o CPF/CNPJ dele.' : '');
