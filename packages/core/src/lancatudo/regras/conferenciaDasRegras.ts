// A conferência das regras (17/12/2026): a conferência das regras importadas do Mister achou regras que nunca valem, repetidas,
// em duas contas, com número que não se repete, com o nome da própria empresa... A tela das Regras avisa o Contábil; nada
// muda sozinho (as regras foram importadas uma vez só e o dado de cada empresa não é mexido aqui). A conta 10101 (Caixa) é
// prática do escritório: nenhum aviso é por ela.
import type { ContaDoPlano } from '../../empresas/cadastro/tipos';
import { cnpjValido, cpfValido } from '../../empresas/cadastro/receita';
import { normalizarTexto } from '../../formatos';
import type { ConfigDoLancatudo, RegraDoLancatudo } from '../tipos';
import { textoParaAsRegras, type ComprovanteDoLancatudo } from './comprovantes';
import {
  ABREVIADAS, contarLinhasDasRegras, documentoDaExpressao, ehCurta, ehDaAplicacaoAutomatica, ehDaPropriaEmpresa, ehDocumento, ehRotuloDoBanco, expressaoCasa, expressaoLimpa,
  regraCasa, regraDaLinha, regraGenerica, semOPagador, type EmpresaDasRegras,
} from './motor';
import { problemaDaConta } from './registro';

export type TipoDoAvisoDaRegra =
  | 'mesma-expressao' | 'repetida' | 'nunca-ganha' | 'nao-se-repete' | 'curta' | 'rotulo-do-banco' | 'propria-empresa' | 'conta-do-banco'
  | 'fora-do-plano' | 'lembrada-diferente';

export interface AvisoDaRegra {
  tipo: TipoDoAvisoDaRegra;
  /** os ids das regras envolvidas (a do aviso primeiro) */
  regras: string[];
  /** a frase para o Contábil */
  texto: string;
  /** a chave da conta aprendida, no aviso 'lembrada-diferente' */
  lembrada?: string;
}

/** O nome de cada tipo, na ordem em que a tela mostra (no plural, para a contagem). */
export const TIPOS_DO_AVISO_DA_REGRA: readonly { tipo: TipoDoAvisoDaRegra; rotulo: string }[] = [
  { tipo: 'mesma-expressao', rotulo: 'mesmo texto em contas diferentes' },
  { tipo: 'nunca-ganha', rotulo: 'casam no mês, mas outra sempre vence' },
  { tipo: 'lembrada-diferente', rotulo: 'conta aprendida diferente da regra' },
  { tipo: 'conta-do-banco', rotulo: 'na conta do próprio banco' },
  { tipo: 'fora-do-plano', rotulo: 'conta fora do plano ou sintética' },
  { tipo: 'propria-empresa', rotulo: 'com o nome ou o CNPJ da própria empresa' },
  { tipo: 'rotulo-do-banco', rotulo: 'rótulo do banco como favorecido' },
  { tipo: 'nao-se-repete', rotulo: 'com número, data ou valor (não se repetem)' },
  { tipo: 'curta', rotulo: 'curtas demais' },
  { tipo: 'repetida', rotulo: 'repetidas (outra já faz o mesmo)' },
];

export interface DadosDaConferencia {
  plano?: readonly ContaDoPlano[] | null;
  /** o código contábil de cada conta bancária (o id → o código), do Cadastro e do Lançatudo */
  contasDosBancos?: Readonly<Record<string, string>>;
  /** a conta bancária aberta e o código dela (entra no contasDosBancos; as linhas são dela) */
  banco?: string;
  contaDoBanco?: string;
  cnpjDaEmpresa?: string;
  razaoDaEmpresa?: string;
  /** as linhas do extrato do mês da conta bancária aberta (opcional): sem elas, não dá para dizer qual regra nunca vence */
  linhas?: readonly { historico: string; valor: number; comprovante?: Pick<ComprovanteDoLancatudo, 'favorecido' | 'documento'> | null }[];
}

/** O nome da regra no aviso: a descrição (ou a expressão) e a conta. */
const nomeDa = (r: RegraDoLancatudo) => '"' + (r.descricao || r.expressao).trim() + '" (' + r.conta + ')';
const SENTIDO = { entrada: 'na entrada', saida: 'na saída', ambos: 'nos dois sentidos' } as const;

/** As regras valem para a mesma linha: o sentido e a conta bancária se cruzam. */
export const cruzam = (a: RegraDoLancatudo, b: RegraDoLancatudo) =>
  (a.sentido === 'ambos' || b.sentido === 'ambos' || a.sentido === b.sentido) && (!a.banco || !b.banco || a.banco === b.banco);

/** A expressão como o motor lê, para comparar ("Tarifa" = "TARIFA"; o * separa as partes). */
const chaveDaExpressao = (r: RegraDoLancatudo) =>
  ehDocumento(r) ? documentoDaExpressao(r.expressao.trim())! : expressaoLimpa(r.expressao).split('*').map(p => normalizarTexto(p)).filter(Boolean).join('*');

/** O que a regra põe no lançamento além da conta (o histórico e o código dele): duas regras só são a mesma coisa com tudo igual. */
export const lancamentoDa = (r: RegraDoLancatudo) =>
  r.conta + '|' + normalizarTexto(r.historico || '') + '|' + (r.historico?.trim() ? (r.comHistoricoDoExtrato ? 1 : 0) : '') + '|' + (r.codHistorico || '');

/**
 * A palavra de contrato, operação, financiamento ou seguro: o número depois dela volta todo mês (18/12/2026). A palavra
 * inteira, não o começo: "SEGURANCA", "LIMITEX" e "FINANCEIRA" não são contrato (18/12/2026).
 */
const CONTRATO = new Set(['contr', 'contrato', 'contratos', 'giro', 'pronampe', 'limite', 'financ', 'financiamento',
  'financiamentos', 'consorcio', 'consorcios', 'apolice', 'apolices', 'seguro', 'seguros', 'seguradora', 'emprest',
  'emprestimo', 'emprestimos']);
/** "OPERACAO" só é de contrato com o crédito/giro junto ("IOF S/OPERACAO CREDITO"); "PIX OPERACAO 123456" não (18/12/2026). */
const OPERACAO = new Set(['operac', 'operacao', 'operacoes']);
const DE_CREDITO = /(?:^| )(credito|giro|capital|financiamento|emprestimo)(?= |$)/;

/**
 * O número que não volta no mês seguinte: a data, a hora, o valor, a nota, o NSU, ou um número de 5 dígitos ou mais que não é
 * CPF/CNPJ. Na de favorecido o motor já tira o número solto do nome: ali só a data, a hora e o valor contam.
 */
function numeroQueNaoSeRepete(r: RegraDoLancatudo): string | null {
  if (ehDocumento(r)) return null;
  const exp = expressaoLimpa(r.expressao);
  const achou = (re: RegExp) => re.exec(exp)?.[0] ?? null;
  const fixo = achou(/(?<!\d)\d{2}\/\d{2}(?:\/\d{2,4})?(?!\d)/) || achou(/(?<!\d)\d{2}[.-]\d{2}[.-]\d{4}(?!\d)/)
    || achou(/(?<!\d)\d{2}:\d{2}(?::\d{2})?(?!\d)/) || achou(/(?<!\d)\d{1,3}(?:\.\d{3})*,\d{2}(?![\d%])/);
  if (fixo || r.tipo === 'favorecido') return fixo;
  const nota = achou(/\b(?:nf-?e?|nfs-?e|nota|nsu|doc|documento|aut|autent)\b\.?\s*(?:n[º°o.]*\s*)?:?\s*\d+/i);
  if (nota) return nota;
  // CONF-1 (18/12/2026): a agência/dependência do BB na frente ("0000 13999 107 ...", "13999 765432 ...") volta todo mês
  const semAgencia = exp.replace(/^\s*\d{4}\s+\d{5}\s+\d{3}(?=\s|$)/, ' ').replace(/^\s*(?:0000\s+)?1[34]\d{3}(?=\s+\d)/, ' ');
  // o número solto, olhando o token inteiro (o pedaço de "XYZ1111.22222-3" contava); só zeros ("000000") e o CPF/CNPJ
  // válido se repetem; o colado a letra ("AG02557"), a conta "NNNNN-D" e o que vem depois de contrato/operação/seguro
  // (a parcela muda, o número volta) também (18/12/2026)
  const deCredito = DE_CREDITO.test(normalizarTexto(exp));
  let deContrato = false;
  for (const m of semAgencia.matchAll(/[^\s*]+/g)) {
    const token = m[0].replace(/^[^\p{L}\d]+|[^\p{L}\d%]+$/gu, '');
    if (/\p{L}/u.test(token) && normalizarTexto(token).split(' ').some(p => CONTRATO.has(p) || (deCredito && OPERACAO.has(p)))) deContrato = true;
    if (deContrato || !token || token.includes('%') || /\p{L}\d|\d\p{L}/u.test(token) || /^\d{3,5}-\d$/.test(token)) continue;
    // a letra separada por pontuação ("LC-202412"): o número dentro dela conta
    for (const n of token.matchAll(/(?<![\p{L}\d])\d[\d./-]*\d(?![\p{L}\d])/gu)) {
      const d = n[0].replace(/\D/g, '');
      if (d.length >= 5 && !/^0+$/.test(d) && !(d.length === 14 && cnpjValido(d)) && !(d.length === 11 && cpfValido(d))) return n[0];
    }
  }
  return null;
}

/**
 * A regra `a` já faz o que `b` faz: a mesma conta e o mesmo histórico, vale nas linhas de `b` (o sentido e o banco) e a
 * expressão de `a` está dentro da de `b` ("PAGTO NFE" cobre "PAGTO NFE 1234"; o nome "JOAO SILVA" cobre "JOAO DA SILVA").
 */
export function cobre(a: RegraDoLancatudo, b: RegraDoLancatudo): boolean {
  if (a.id === b.id || lancamentoDa(a) !== lancamentoDa(b)) return false;
  if (!(a.sentido === 'ambos' || a.sentido === b.sentido) || (a.banco && a.banco !== b.banco)) return false;
  if (ehDocumento(a) || ehDocumento(b)) return ehDocumento(a) && ehDocumento(b) && chaveDaExpressao(a) === chaveDaExpressao(b);
  const expB = expressaoLimpa(b.expressao);
  // o nome de `a` (de favorecido) cobre quando todas as palavras dele estão em `b`; o nome cortado pelo banco não conta aqui
  // ("MINAS INDUSTRIA E COMERCI" não é feita por "MINAS INDUSTRIA E COMERCIO DE ... LTDA"); com o CPF/CNPJ colado, não
  if (a.tipo === 'favorecido') {
    const pa = palavrasDoNome(a.expressao);
    if (!pa?.length) return false;
    if (b.tipo === 'favorecido') {
      const pb = palavrasDoNome(expB);
      return !!pb && pa.every(p => pb.includes(p));
    }
    return expB.split('*').some(parte => pa.every(p => normalizarTexto(parte).split(' ').includes(p)));
  }
  // o nome casa as palavras em qualquer ordem: a de texto não cobre a de favorecido
  if (b.tipo === 'favorecido') return false;
  // a de texto: a de `a` cabe num dos pedaços de `b` (entre os *)
  return expB.split('*').some(p => p.trim() && expressaoCasa(a, p));
}

/**
 * Sem a regra, a linha que ela descreve (o próprio texto dela, no sentido dela) sai igual: outra de mesma conta e mesmo histórico
 * vence. Sem isso, apagar "REDECARD ... PAGAMENTO" (coberta por "PAGAMENTO") podia deixar outra regra, de outra conta, ganhar.
 */
export function semElaDaIgual(b: RegraDoLancatudo, todas: readonly RegraDoLancatudo[], propria: EmpresaDasRegras): boolean {
  const historico = expressaoLimpa(b.expressao).replace(/\*/g, ' ');
  const valores = b.sentido === 'entrada' ? [1] : b.sentido === 'saida' ? [-1] : [1, -1];
  const outras = todas.filter(x => x.id !== b.id);
  return valores.every(valor => {
    const v = regraDaLinha(outras, { historico, valor }, b.banco || '', propria);
    return !!v && lancamentoDa(v) === lancamentoDa(b);
  });
}

/** As palavras do nome da regra de favorecido (sem o número); null quando tem número longo (o CPF/CNPJ colado ao nome). */
function palavrasDoNome(exp: string): string[] | null {
  const limpa = expressaoLimpa(exp);
  if (/\d{6,}/.test(limpa.replace(/[./-]/g, ''))) return null;
  return normalizarTexto(limpa).split(' ').filter(p => p && !/\d/.test(p));
}

/**
 * O pedaço de palavra do banco que não diz o que é ("CR", "DÉB.", "REM:", "DES:", "PGTO"): o motor já casa só a palavra inteira,
 * mas ela pega todo lançamento daquele tipo. "IOF", "PIX", "TED" são palavras inteiras e ficam de fora; "TAR", "DEP", "SAQ" e
 * "STON" são abreviação de propósito (o motor lê como o começo de TARIFA, DEPÓSITO...).
 */
const PEDACOS = new Set(['cr', 'db', 'deb', 'cred', 'rem', 'des', 'pag', 'pgto', 'pg', 'ch', 'din', 'fav', 'tr', 'ct', 'liq', 'rec', 'env', 'trf', 'mt']);
const INTEIRAS = new Set(['iof', 'pix', 'ted', 'doc', 'ir', 'irrf', 'inss', 'fgts', 'das', 'iss', 'tef']);
function curtaDemais(r: RegraDoLancatudo): boolean {
  const exp = expressaoLimpa(r.expressao);
  if (r.tipo === 'favorecido' || !ehCurta(exp)) return false;
  const k = normalizarTexto(exp).replace(/[^a-z0-9]/g, '');
  // "I.O.F." com pontos é a palavra IOF, não pedaço (17/12/2026)
  if (ABREVIADAS[k] || INTEIRAS.has(k)) return false;
  return k.length <= 2 || /[.:]\s*$/.test(exp) || PEDACOS.has(k);
}

/** As palavras do nome sem o fim de razão social, para achar a regra com quase o mesmo nome ("LJ SISTEMAS LTDA" × "LJ SISTEMAS REF"). */
const FIM_DE_RAZAO = new Set(['ltda', 'ltd', 'me', 'epp', 'sa', 'eireli', 'cia', 's', 'a']);

/** Os textos de cada linha do mês que as regras olham: o do banco sem o pagador e, com comprovante, o com o nome dele. */
export function textosDoMes(d: DadosDaConferencia) {
  return (d.linhas || []).map(l => {
    const base = semOPagador(l.historico, d.cnpjDaEmpresa, d.razaoDaEmpresa);
    return { valor: l.valor, base, comComp: l.comprovante ? textoParaAsRegras(base, l.comprovante) : null };
  });
}

/**
 * A regra que vence cada linha do mês, como o Registro escolhe: com comprovante, o texto com o nome dele (sem a da aplicação);
 * senão, o do banco (18/12/2026: a limpeza das regras confere que nenhuma linha muda). Sem o banco aberto, vazio.
 */
export function vencedorasDoMes(regras: readonly RegraDoLancatudo[], d: DadosDaConferencia): (RegraDoLancatudo | null)[] {
  if (!d.banco || !d.linhas?.length) return [];
  const propria: EmpresaDasRegras = { cnpj: d.cnpjDaEmpresa, razaoSocial: d.razaoDaEmpresa };
  const textos = textosDoMes(d);
  const vezes = contarLinhasDasRegras(regras, textos.map(t => ({ valor: t.valor, textos: t.comComp ? [t.base, t.comComp] : [t.base] })), d.banco);
  const semAplicacao = regras.filter(x => !ehDaAplicacaoAutomatica(x));
  return textos.map(t => (t.comComp ? regraDaLinha(semAplicacao, { historico: t.comComp, valor: t.valor }, d.banco!, propria, vezes) : null)
    || regraDaLinha(regras, { historico: t.base, valor: t.valor }, d.banco!, propria, vezes));
}

/** A conferência das regras de uma empresa (as avisadas e por quê). Não muda nada. */
export function conferirRegras(config: Pick<ConfigDoLancatudo, 'regras' | 'lembradas'>, d: DadosDaConferencia = {}): AvisoDaRegra[] {
  const avisos: AvisoDaRegra[] = [];
  // as duas da aplicação automática são da tela (a conta escolhida nas Contas bancárias): fora da conferência
  const regras = config.regras.filter(r => r.conta && !ehDaAplicacaoAutomatica(r));
  const propria: EmpresaDasRegras = { cnpj: d.cnpjDaEmpresa, razaoSocial: d.razaoDaEmpresa };

  // a mesma expressão (sem diferença de caixa e acento) em contas diferentes, valendo nas mesmas linhas
  const porExpressao = new Map<string, RegraDoLancatudo[]>();
  for (const r of regras) {
    const k = chaveDaExpressao(r);
    if (k) porExpressao.set(k, [...(porExpressao.get(k) || []), r]);
  }
  for (const grupo of porExpressao.values()) {
    const emConflito = grupo.filter(a => grupo.some(b => b !== a && b.conta !== a.conta && cruzam(a, b)));
    if (!emConflito.length) continue;
    const contas = [...new Set(emConflito.map(r => r.conta))];
    avisos.push({
      tipo: 'mesma-expressao', regras: emConflito.map(r => r.id),
      texto: '"' + emConflito[0].expressao.trim() + '" está em ' + contas.length + ' contas (' + contas.join(', ') + '). Só uma vale: escolha a certa e apague a outra.',
    });
  }

  // a regra que nunca vence nas linhas do mês: casa, mas outra (de outra conta) ganha sempre
  if (d.linhas?.length && d.banco) {
    const textos = textosDoMes(d);
    const vencedoras = vencedorasDoMes(config.regras, d);
    const venceu = new Set<string>();
    const perdeuPara = new Map<string, { casou: number; para: Map<string, RegraDoLancatudo> }>();
    for (const [i, t] of textos.entries()) {
      // a mesma escolha do Registro (vencedorasDoMes)
      const v = vencedoras[i];
      if (!v) continue;
      venceu.add(v.id);
      for (const r of regras) {
        if (r.id === v.id || !(regraCasa(r, { historico: t.base, valor: t.valor }, d.banco) || (!!t.comComp && regraCasa(r, { historico: t.comComp, valor: t.valor }, d.banco)))) continue;
        const p = perdeuPara.get(r.id) || { casou: 0, para: new Map() };
        p.casou++;
        p.para.set(v.id, v);
        perdeuPara.set(r.id, p);
      }
    }
    for (const r of regras) {
      const p = perdeuPara.get(r.id);
      if (!p || venceu.has(r.id)) continue;
      // CONF-2 (18/12/2026): o par de mesmo texto já saiu em 'mesma-expressao'; a genérica do banco ("COBRANCA", "Pagto")
      // perde de propósito para a de nome: só avisa quando a vencedora também é genérica
      const generica = regraGenerica(r);
      const outras = [...p.para.values()].filter(x => x.conta !== r.conta && chaveDaExpressao(x) !== chaveDaExpressao(r) && (!generica || regraGenerica(x)));
      if (!outras.length) continue;
      avisos.push({
        tipo: 'nunca-ganha', regras: [r.id, ...outras.slice(0, 3).map(x => x.id)],
        texto: nomeDa(r) + ' casa ' + (p.casou === 1 ? '1 linha' : p.casou + ' linhas') + ' do mês, mas ' + outras.slice(0, 3).map(nomeDa).join(' e ') + (outras.slice(0, 3).length > 1 ? ' sempre vencem' : ' sempre vence') + '. Confira qual conta é a certa.',
      });
    }
  }

  // a conta aprendida (o que a pessoa escolheu na linha) diferente da regra que vale para o mesmo histórico: a regra vence
  const bancos = d.banco ? [d.banco] : [...new Set(regras.map(r => r.banco || ''))];
  for (const [chave, l] of Object.entries(config.lembradas || {})) {
    if (!l.exemplo?.trim()) continue;
    const valor = chave.startsWith('e:') ? 1 : -1;
    const historico = semOPagador(l.exemplo, d.cnpjDaEmpresa, d.razaoDaEmpresa);
    const quem = l.por ? l.por + ' escolheu' : 'a pessoa escolheu';
    let achou = false;
    for (const b of bancos) {
      const r = regraDaLinha(config.regras, { historico, valor }, b, propria);
      if (!r || r.conta === l.conta) continue;
      avisos.push({
        tipo: 'lembrada-diferente', regras: [r.id], lembrada: chave,
        texto: 'Em "' + l.exemplo.trim() + '" ' + quem + ' a conta ' + l.conta + ', mas a regra ' + nomeDa(r) + ' vale antes. Acerte a regra ou esqueça a conta aprendida.',
      });
      achou = true;
      break;
    }
    if (achou) continue;
    // a regra do mesmo favorecido que não casa só pelo fim da razão social ("LJ SISTEMAS LTDA" e o banco traz "LJ SISTEMAS"):
    // as duas contas ficam valendo, cada uma num mês
    const doExemplo = new Set(normalizarTexto(historico).split(' '));
    const quase = regras.find(r => {
      if (r.tipo !== 'favorecido' || ehRotuloDoBanco(r) || r.conta === l.conta || !(r.sentido === 'ambos' || (r.sentido === 'entrada') === (valor > 0))) return false;
      const nome = palavrasDoNome(r.expressao)?.filter(p => !FIM_DE_RAZAO.has(p));
      return !!nome && nome.length >= 2 && nome.every(p => doExemplo.has(p));
    });
    if (quase) {
      avisos.push({
        tipo: 'lembrada-diferente', regras: [quase.id], lembrada: chave,
        texto: 'Em "' + l.exemplo.trim() + '" ' + quem + ' a conta ' + l.conta + ', e a regra ' + nomeDa(quase) + ' é do mesmo favorecido com outra conta. Deixe uma só.',
      });
    }
  }

  // a contrapartida na conta do próprio banco: o lançamento sairia D e C na mesma conta
  const codigos: Record<string, string> = { ...(d.contasDosBancos || {}) };
  if (d.banco && d.contaDoBanco) codigos[d.banco] = d.contaDoBanco;
  for (const r of regras) {
    const ids = r.banco ? [r.banco] : Object.keys(codigos);
    if (ids.some(id => codigos[id] && codigos[id] === r.conta)) {
      avisos.push({ tipo: 'conta-do-banco', regras: [r.id], texto: nomeDa(r) + ' lança na conta do próprio banco: o lançamento sairia a débito e a crédito na mesma conta.' });
    }
  }

  // a conta que não está no plano ou é de título (só com o plano)
  if (d.plano?.length) {
    const porCodigo = new Map(d.plano.map(c => [c.codigo, c]));
    for (const r of regras) {
      const p = problemaDaConta(r.conta, d.plano, porCodigo);
      if (p) avisos.push({ tipo: 'fora-do-plano', regras: [r.id], texto: nomeDa(r) + ': ' + p.charAt(0).toLowerCase() + p.slice(1) + '.' });
    }
  }

  for (const r of regras) {
    // o nome ou o CNPJ da própria empresa: perde das outras e só serve na transferência entre as contas dela
    if ((propria.cnpj || propria.razaoSocial) && ehDaPropriaEmpresa(r, propria)) {
      avisos.push({ tipo: 'propria-empresa', regras: [r.id], texto: nomeDa(r) + ' tem o nome ou o CNPJ da própria empresa: casa com o pagador, não com o favorecido. Só serve na transferência entre as contas dela.' });
    }
    if (ehRotuloDoBanco(r)) {
      avisos.push({ tipo: 'rotulo-do-banco', regras: [r.id], texto: nomeDa(r) + ' está como favorecido, mas é rótulo do banco: vale como texto genérico e qualquer regra com nome ganha dela.' });
    }
    const numero = numeroQueNaoSeRepete(r);
    if (numero) {
      avisos.push({ tipo: 'nao-se-repete', regras: [r.id], texto: nomeDa(r) + ' exige "' + numero + '" (documento, data, hora ou valor): só pega a linha ' + SENTIDO[r.sentido] + ' com esse número. Se ele não volta nos outros meses, a regra não serve.' });
    }
    if (curtaDemais(r)) {
      avisos.push({ tipo: 'curta', regras: [r.id], texto: nomeDa(r) + ' é um pedaço de palavra do banco: pega todo lançamento com essa palavra, de qualquer favorecido. Troque por um texto mais completo.' });
    }
  }

  // a regra que outra já faz (a mesma conta e o mesmo histórico, a expressão contida): pode sair. A igual aparece uma vez só
  // não manda apagar a específica em favor de uma regra que já tem aviso (curta, rótulo do banco...): seguir os dois conselhos perdia as duas (17/12/2026)
  const avisadas = new Set(avisos.flatMap(x => x.regras));
  for (const b of regras) {
    const a = regras.find(x => cobre(x, b) && !(cobre(b, x) && x.criadaEm + x.id > b.criadaEm + b.id));
    if (!a || avisadas.has(a.id) || !semElaDaIgual(b, config.regras, propria)) continue;
    avisos.push({ tipo: 'repetida', regras: [b.id, a.id], texto: nomeDa(b) + ' já é feita por ' + nomeDa(a) + ': mesma conta e mesmo histórico. Pode apagar depois de conferir.' });
  }

  const ordem = new Map(TIPOS_DO_AVISO_DA_REGRA.map((t, i) => [t.tipo, i]));
  return avisos.sort((x, y) => (ordem.get(x.tipo) ?? 0) - (ordem.get(y.tipo) ?? 0));
}

/** Quantos avisos de cada tipo (só os que têm), na ordem da tela. */
export function contagemDosAvisos(avisos: readonly AvisoDaRegra[]): { tipo: TipoDoAvisoDaRegra; rotulo: string; quantos: number }[] {
  return TIPOS_DO_AVISO_DA_REGRA.map(t => ({ ...t, quantos: avisos.filter(a => a.tipo === t.tipo).length })).filter(t => t.quantos > 0);
}
