// "Virar regra com um clique" (18/12/2026): a conta aprendida que já se repetiu no mês vira a oferta de uma regra do favorecido.
// Só oferece: quem cria é a pessoa, no "Criar regra" da janela da regra (a prévia mostra quantas linhas ela pega). Tudo em
// memória, sobre a config e as linhas do mês já carregadas: nenhuma leitura a mais no banco.
import { normalizarTexto } from '../../formatos';
import type { ConfigDoLancatudo, ContaLembrada, LinhaDoRegistro, RegraDoLancatudo, SentidoDaRegra } from '../tipos';
import { textoParaAsRegras } from './comprovantes';
import { chaveLembrada, ehCurta, ehDaPropriaEmpresa, ehDocumento, ehRotuloDoBanco, historicoLimpo, palavrasDoNome, regraCasa, regraDaLinha, regraSugerida, type EmpresaDasRegras } from './motor';
import { problemaDaRegra, type DadosDaRegra } from './mudancas';

/** Quantas vezes a conta aprendida tem de aparecer para virar oferta (o dono, 18/12/2026: 3). */
export const VEZES_PARA_VIRAR_REGRA = 3;

export interface OfertaDeRegra {
  /** a chave da conta aprendida */
  chave: string;
  /** os lançamentos do mês que foram para a conta, mais 1 quando ela foi aprendida em outro mês ou banco */
  vezes: number;
  dados: DadosDaRegra;
}

/** O que a oferta olha de cada linha do mês. */
export type LinhaDaOferta = Pick<LinhaDoRegistro, 'origem' | 'conta' | 'historicoDoBanco' | 'valor' | 'historico' | 'codHistorico'>
  & Partial<Pick<LinhaDoRegistro, 'lembrada' | 'textoParaAprender' | 'situacao' | 'comprovante'>>;

const sentidoDaChave = (chave: string): Exclude<SentidoDaRegra, 'ambos'> => (chave.startsWith('e:') ? 'entrada' : 'saida');
const comparavel = (s: string) => s.trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * O nome da regra com os acentos do exemplo ("JOSÉ" e não "JOSE"), em maiúsculas e na ordem do exemplo; a palavra que o
 * exemplo não tem entra como está na chave.
 */
function nomeComAcentos(palavras: readonly string[], exemplo: string): string {
  const falta = new Set(palavras);
  const achadas: string[] = [];
  for (const m of exemplo.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
    const n = normalizarTexto(m[0]);
    if (falta.has(n)) { falta.delete(n); achadas.push(m[0].toUpperCase()); }
  }
  return [...achadas, ...palavras.filter(p => falta.has(p)).map(p => p.toUpperCase())].join(' ');
}

/** O mesmo texto em todas as linhas e não vazio; senão ''. */
function igualEmTodas(valores: readonly string[]): string {
  const v = (valores[0] || '').trim();
  return v && valores.every(x => x.trim() === v) ? v : '';
}

/**
 * A regra que a conta aprendida vira: a do favorecido pelo CPF/CNPJ ('doc:') ou pelo nome ('nome:', sem as palavras genéricas).
 * O nome que é só rótulo do banco ("TARIFA COBRANCA") vira regra de texto, como a do "Criar regra" da linha: de favorecido ela
 * levaria o aviso da Conferência. null = não dá para oferecer (o nome da própria empresa, curto demais ou sem expressão).
 * O histórico e o código só vêm quando todas as linhas do mês tinham o mesmo, editado pela pessoa.
 */
export function regraDaLembrada(chave: string, l: ContaLembrada, linhasDaChave: readonly Pick<LinhaDaOferta, 'historico' | 'historicoDoBanco' | 'codHistorico'>[], propria?: EmpresaDasRegras): DadosDaRegra | null {
  const sentido = sentidoDaChave(chave);
  const resto = chave.slice(2);
  let tipo: DadosDaRegra['tipo'] = 'favorecido';
  let expressao: string;
  if (resto.startsWith('doc:')) expressao = resto.slice(4);
  else if (resto.startsWith('nome:')) {
    const palavras = palavrasDoNome(resto.slice(5));
    if (!palavras.length) return null;
    expressao = nomeComAcentos(palavras, l.exemplo);
    if (ehRotuloDoBanco({ tipo: 'favorecido', expressao })) {
      const s = regraSugerida({ historico: l.exemplo, valor: sentido === 'entrada' ? 1 : -1 });
      tipo = s.tipo; expressao = s.expressao;
    }
  } else return null;
  const editados = linhasDaChave.map(x => (x.historico !== historicoLimpo(x.historicoDoBanco) ? x.historico : ''));
  const historico = linhasDaChave.length ? igualEmTodas(editados) : '';
  const codHistorico = linhasDaChave.length ? igualEmTodas(linhasDaChave.map(x => x.codHistorico || '')) : '';
  const dados: DadosDaRegra = { tipo, expressao, sentido, conta: l.conta, banco: '', descricao: '', historico, codHistorico, comHistoricoDoExtrato: !historico };
  if (!ehDocumento(dados) && ehCurta(expressao)) return null;
  if (propria && (propria.cnpj || propria.razaoSocial) && ehDaPropriaEmpresa(dados, propria)) return null;
  return problemaDaRegra(dados) ? null : dados;
}

const comoRegra = (d: DadosDaRegra, banco: string): RegraDoLancatudo => ({ ...d, banco, id: '', criadaEm: '', por: '' });

/**
 * As contas aprendidas que já se repetiram no banco aberto e podem virar regra, as mais repetidas primeiro. Conta cada
 * lançamento do mês que foi para a conta (escolhido pela pessoa ou preenchido pela conta aprendida) e mais 1 quando nenhum foi
 * escolhido aqui: a conta foi aprendida em outro mês (ou banco) e a linha saiu sozinha. Fica de fora a dispensada (semRegra),
 * a que já tem regra que pega o exemplo ou a mesma regra gravada, e a que a regra não pegaria nenhuma linha do mês.
 */
export function ofertasDeRegra(
  config: Pick<ConfigDoLancatudo, 'regras' | 'lembradas'>, linhas: readonly LinhaDaOferta[],
  p: { banco: string; cnpjDaEmpresa?: string; razaoDaEmpresa?: string; minimo?: number },
): OfertaDeRegra[] {
  const minimo = p.minimo ?? VEZES_PARA_VIRAR_REGRA;
  const propria: EmpresaDasRegras = { cnpj: p.cnpjDaEmpresa, razaoSocial: p.razaoDaEmpresa };
  // uma passada só nas linhas: a chave de cada uma (a da lembrada que deu a conta, ou a que a escolha da pessoa gravou)
  const porChave = new Map<string, LinhaDaOferta[]>();
  for (const l of linhas) {
    if (!l.conta || l.situacao === 'ignorada') continue;
    const k = l.origem === 'lembrada' ? l.lembrada || null
      : l.origem === 'pessoa' ? chaveLembrada(l.textoParaAprender || l.historicoDoBanco, l.valor, p.cnpjDaEmpresa) : null;
    if (!k) continue;
    const doK = porChave.get(k);
    if (doK) doK.push(l); else porChave.set(k, [l]);
  }
  const ofertas: OfertaDeRegra[] = [];
  for (const [chave, todas] of porChave) {
    const l = config.lembradas[chave];
    if (!l || l.semRegra) continue;
    const ls = todas.filter(x => x.conta === l.conta);
    if (!ls.length) continue;
    const vezes = ls.length + (ls.some(x => x.origem === 'pessoa') ? 0 : 1);
    if (vezes < minimo) continue;
    const dados = regraDaLembrada(chave, l, ls, propria);
    if (!dados) continue;
    const valor = dados.sentido === 'entrada' ? 1 : -1;
    if (regraDaLinha(config.regras, { historico: l.exemplo, valor }, p.banco)) continue;
    if (config.regras.some(r => (!r.banco || r.banco === p.banco) && r.tipo === dados.tipo && r.sentido === dados.sentido && comparavel(r.expressao) === comparavel(dados.expressao))) continue;
    const nova = comoRegra(dados, p.banco);
    const pega = ls.some(x => [x.historicoDoBanco, x.textoParaAprender || '', textoParaAsRegras(x.historicoDoBanco, x.comprovante)].some(h => h && regraCasa(nova, { historico: h, valor: x.valor }, p.banco)));
    if (!pega) continue;
    ofertas.push({ chave, vezes, dados });
  }
  return ofertas.sort((a, b) => b.vezes - a.vezes || a.chave.localeCompare(b.chave));
}
