// Replicar do ano anterior (09/12/2026, Vitor: "queria que seja algo que não dependa de você: o robô puxaria o movimento do
// ano anterior, veria a contrapartida e copiaria, replicando os lançamentos"). Naquele dia, as sessões da 49, da 66 e da 287
// montaram à mão as planilhas dos lucros de 2025 para 2026, do ICMS e do PIS/COFINS, copiando o razão do ano anterior.
//
// Aqui, tudo puro: o razão da conta no ano anterior → os padrões (o lançamento que se repete: a contrapartida, o lado, o dia
// do mês, o histórico com a competência) → os lançamentos do ano atual que faltam no razão do ano atual, mês a mês. O valor
// vem do documento do mês (a guia do Controle de tributos do Fiscal) quando a tela tem; sem ele, a linha fica sem valor para o
// Vitor preencher. Um lançamento que já está no razão do ano atual nunca se repete.
//
// O sinal do Alterdata (razao.ts): valor negativo = débito na conta.
import type { LancamentoDoRazao, RazaoDaConta } from './razao';

export type Lado = 'D' | 'C';

/** Um lançamento que se repete no ano anterior (a mesma contrapartida, o mesmo lado e o mesmo histórico, tirando as datas). */
export interface PadraoDoRazao {
  id: string;
  contrapartida: string;
  nomeContrapartida: string;
  /** o lado na conta (D = débito na conta, C = crédito na conta) */
  lado: Lado;
  codigoHistorico: string;
  /** o histórico do último lançamento do padrão no ano anterior (o exemplo da tela) */
  exemplo: string;
  /** 'ultimo' = sempre no último dia do mês; senão o dia mais comum */
  dia: 'ultimo' | number;
  /** os meses do ano (1 a 12) em que apareceu */
  meses: number[];
  /** o lançamento de cada mês do ano anterior (o primeiro do mês, se tiver mais de um) */
  porMes: Record<number, LancamentoDoRazao>;
  /** quantos meses a competência do histórico fica atrás do lançamento (a provisão 0, o pagamento 1); null = sem competência */
  defasagem: number | null;
  /** a contrapartida é o Caixa ou um banco: o pagamento costuma entrar pelo extrato */
  banco: boolean;
  /** quantos lançamentos do ano anterior */
  vezes: number;
}

export interface LancamentoReplicado {
  /** padrão + mês: estável entre uma leitura e outra (a escolha da tela fica guardada por ela) */
  chave: string;
  padrao: string;
  /** 'aaaa-mm' */
  mes: string;
  /** dd/mm/aaaa */
  data: string;
  debito: string;
  credito: string;
  contrapartida: string;
  nomeContrapartida: string;
  lado: Lado;
  historico: string;
  /** 'aaaa-mm' da competência (a do histórico; sem ela, a do mês da data) */
  competencia: string;
  /** null = sem valor (o Vitor preenche) */
  valor: number | null;
  /** de onde veio o valor */
  origem: 'documento' | '';
  /** o número do documento (o DAE, a guia) para a coluna Documento da planilha; '' = sem (o Vitor preenche na prévia) */
  documento: string;
  /** o mesmo mês no ano anterior */
  anterior: { data: string; valor: number; historico: string };
  banco: boolean;
}

export interface Replicacao {
  padroes: PadraoDoRazao[];
  /** os lançamentos que faltam no ano atual */
  faltam: LancamentoReplicado[];
  /** quantos já estavam no razão do ano atual (não repetem) */
  jaLancados: number;
  /** os lançamentos do ano anterior que não se repetem (aparecem uma vez só): ficam de fora */
  avulsos: number;
}

const MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const centavos = (n: number) => Math.round(n * 100) / 100;
const dois = (n: number) => String(n).padStart(2, '0');
const diasDoMes = (ano: number, mes: number) => new Date(ano, mes, 0).getDate();

/** O Caixa ou um banco (pelo nome da contrapartida). */
export function ehBancoOuCaixa(nome: string): boolean {
  return /\b(caixa|banco|bco|bradesco|itau|santander|sicoob|sicredi|nubank|inter|bnb|nordeste|brasil|cef|cooperativa|cresol|unicred|mercado pago|pagbank|pagseguro|infinitepay|stone|c6|safra|original|aplica)/i.test(semAcento(nome));
}

/** O número de documento do histórico (o DAE, o DARF, a guia): muda de um ano para o outro, não se copia. */
const DOCUMENTO = /\b(DAE|DARF|GUIA|GPS|DAS|DOC(?:UMENTO)?\.?|N[º°o]\.?)\s*:?\s*[0-9][0-9.\-/]{5,}/gi;

/** O histórico sem as datas, as competências e os documentos: o que identifica o padrão. */
export function modeloDoHistorico(h: string): string {
  return semAcento(h).toUpperCase()
    .replace(DOCUMENTO, '$1')
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, '#')
    .replace(/<\s*\d{1,2}\s*\/\s*\d{2,4}\s*>/g, '#')
    .replace(/\b\d{1,2}\s*\/\s*\d{4}\b/g, '#')
    .replace(new RegExp('\\b(' + MESES.join('|') + ')\\b\\s*(\\/|DE)?\\s*\\d{4}', 'g'), '#')
    .replace(/\s+/g, ' ').trim();
}

/** Passa as datas do histórico para o ano seguinte (ou mais): "<12/2024>" → "<12/2025>"; tira o número do documento. */
export function historicoDoAno(h: string, anos: number): string {
  const ano = (a: string) => String(Number(a.length === 2 ? '20' + a : a) + anos);
  return h
    .replace(DOCUMENTO, (_m, tipo: string) => tipo)
    .replace(/\b(\d{1,2}\/\d{1,2}\/)(\d{4})\b/g, (_m, dm: string, a: string) => dm + ano(a))
    .replace(/(<\s*\d{1,2}\s*\/\s*)(\d{4})(\s*>)/g, (_m, i: string, a: string, f: string) => i + ano(a) + f)
    .replace(/(^|[^\d/<])(\d{1,2}\s*\/\s*)(\d{4})\b/g, (_m, p: string, m: string, a: string) => p + m + ano(a))
    .replace(new RegExp('(\\b(?:' + MESES.join('|') + '|MARÇO)\\b\\s*(?:\\/|DE)?\\s*)(\\d{4})', 'gi'), (_m, p: string, a: string) => p + ano(a))
    .replace(/\s+/g, ' ').trim();
}

/** A competência do histórico ('aaaa-mm'): "<07/2026>", "ref. 07/2026", "07/2026"; '' sem ela. */
export function competenciaDoHistorico(h: string): string {
  const m = /<\s*(\d{1,2})\s*\/\s*(\d{4})\s*>/.exec(h) || /\bref\.?\s*(\d{1,2})\s*\/\s*(\d{4})\b/i.exec(h) || /(?:^|[^\d/])(\d{1,2})\s*\/\s*(\d{4})\b/.exec(h);
  if (!m || +m[1] < 1 || +m[1] > 12) return '';
  return m[2] + '-' + dois(+m[1]);
}

/** 'aaaa-mm' → meses desde o ano 0 (para contar a distância entre competências) e de volta */
const mesesDe = (c: string) => +c.slice(0, 4) * 12 + +c.slice(5, 7) - 1;
const competenciaDe = (n: number) => Math.floor(n / 12) + '-' + dois((n % 12) + 1);

const ladoDe = (l: LancamentoDoRazao): Lado => (l.valor < 0 ? 'D' : 'C');
const chaveDoPadrao = (l: LancamentoDoRazao) => l.contrapartida + '|' + ladoDe(l) + '|' + modeloDoHistorico(l.historico);

/**
 * Os padrões do razão: o lançamento da mesma contrapartida, do mesmo lado e com o mesmo histórico (sem as datas) que aparece
 * em dois meses ou mais. O que aparece num mês só (um ajuste, uma correção) não é padrão.
 */
export function padroesDoRazao(razao: RazaoDaConta): { padroes: PadraoDoRazao[]; avulsos: number } {
  const grupos = new Map<string, LancamentoDoRazao[]>();
  for (const l of razao.lancamentos) {
    if (!l.contrapartida || !l.valor) continue;
    const k = chaveDoPadrao(l);
    grupos.set(k, [...(grupos.get(k) || []), l]);
  }
  const padroes: PadraoDoRazao[] = [];
  let avulsos = 0;
  for (const [id, ls] of grupos) {
    const meses = [...new Set(ls.map(l => +l.data.slice(5, 7)))].sort((a, b) => a - b);
    if (meses.length < 2) { avulsos += ls.length; continue; }
    const ultimos = ls.every(l => +l.data.slice(8, 10) === diasDoMes(+l.data.slice(0, 4), +l.data.slice(5, 7)));
    const conta = new Map<number, number>();
    for (const l of ls) conta.set(+l.data.slice(8, 10), (conta.get(+l.data.slice(8, 10)) || 0) + 1);
    const maisComum = [...conta].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    const porMes: Record<number, LancamentoDoRazao> = {};
    for (const l of ls) { const m = +l.data.slice(5, 7); if (!porMes[m]) porMes[m] = l; }
    const ultimo = ls[ls.length - 1];
    // a defasagem mais comum entre o mês do lançamento e a competência do histórico (um erro de digitação num mês não manda)
    const defs = new Map<number, number>();
    for (const l of ls) {
      const c = competenciaDoHistorico(l.historico);
      if (c) { const d = mesesDe(l.data.slice(0, 7)) - mesesDe(c); defs.set(d, (defs.get(d) || 0) + 1); }
    }
    const defasagem = defs.size ? [...defs].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : null;
    padroes.push({
      id, contrapartida: ultimo.contrapartida, nomeContrapartida: ultimo.nomeContrapartida, lado: ladoDe(ultimo), codigoHistorico: ultimo.codigoHistorico,
      exemplo: ultimo.historico, dia: ultimos ? 'ultimo' : maisComum, meses, porMes, defasagem, banco: ehBancoOuCaixa(ultimo.nomeContrapartida), vezes: ls.length,
    });
  }
  // na ordem do ano: primeiro o que aparece mais cedo, o crédito (a provisão) antes do débito (o pagamento)
  padroes.sort((a, b) => a.meses[0] - b.meses[0] || (a.lado === b.lado ? 0 : a.lado === 'C' ? -1 : 1) || a.contrapartida.localeCompare(b.contrapartida));
  return { padroes, avulsos };
}

export interface OpcoesDaReplicacao {
  /** o código da conta (a do razão) */
  conta: string;
  anterior: RazaoDaConta;
  /** o razão da conta no ano atual (null = nada lançado ainda) */
  atual: RazaoDaConta | null;
  /** os meses a replicar ('aaaa-mm', do ano atual) */
  meses: readonly string[];
  /** o valor do documento da competência ('aaaa-mm'), quando há (a guia do mês); null/undefined = sem documento */
  valorDoMes?: (competencia: string, padrao: PadraoDoRazao) => number | null | undefined;
}

/**
 * Os lançamentos do ano atual que faltam, mês a mês, pelos padrões do ano anterior. Já lançado, nesta ordem:
 * 1. em qualquer data do ano, do mesmo lado, com a mesma competência no histórico ("ref 04/2026", "<04/2026>") e a mesma
 *    contrapartida (no pagamento pelo banco ou Caixa, qualquer banco ou o Caixa): o PIS de abril pago em julho pela InfinitePay
 *    (teste da 49, 09/12/2026) já está lançado, mesmo não estando em maio como em 2025;
 * 2. em qualquer data do ano, do mesmo lado, pelo valor da guia da competência, com a mesma contrapartida (ou banco/Caixa);
 * 3. no mesmo mês e do mesmo lado, com a mesma contrapartida e o mesmo histórico (sem as datas); no pagamento pelo banco ou
 *    Caixa, qualquer banco ou o Caixa, e no padrão único do lado no mês, a mesma contrapartida com outro histórico também conta.
 * Um lançamento com outra competência escrita no histórico nunca conta como o deste mês.
 */
export function replicarDoAnoAnterior(o: OpcoesDaReplicacao): Replicacao {
  const { padroes, avulsos } = padroesDoRazao(o.anterior);
  const usados = new Set<LancamentoDoRazao>();
  const atuais = o.atual?.lancamentos || [];
  const faltam: LancamentoReplicado[] = [];
  let jaLancados = 0;
  // o padrão sozinho no lado do mês (um só crédito, um só débito): o valor da guia é dele, e outro histórico também vale
  const sozinho = (p: PadraoDoRazao, m: number) => padroes.filter(x => x.lado === p.lado && x.porMes[m]).length === 1;
  // os candidatos: cada padrão em cada mês do período, com o histórico e a competência já no ano atual
  const candidatos = [...o.meses].sort().flatMap(mes => {
    const ano = +mes.slice(0, 4);
    const m = +mes.slice(5, 7);
    return padroes.flatMap(p => {
      const ant = p.porMes[m];
      if (!ant) return [];
      const anos = ano - +ant.data.slice(0, 4);
      if (anos < 1) return [];
      // a competência pela defasagem do padrão (setembro de 2025 com "<08/2025>" por engano não faz setembro de 2026 ser agosto)
      let historico = historicoDoAno(ant.historico, anos);
      const doTexto = competenciaDoHistorico(historico);
      const escrita = p.defasagem != null && doTexto ? competenciaDe(mesesDe(mes) - p.defasagem) : doTexto;
      if (doTexto && escrita !== doTexto) {
        const [a, mm] = doTexto.split('-');
        historico = historico.replace(new RegExp('\\b0?' + +mm + '(\\s*\\/\\s*)' + a + '\\b'), escrita.slice(5) + '$1' + escrita.slice(0, 4));
      }
      const competencia = escrita || mes;
      const doc = sozinho(p, m) && o.valorDoMes ? o.valorDoMes(competencia, p) : null;
      const guia = doc != null && doc > 0 ? centavos(doc) : null;
      return [{ p, mes, ano, m, ant, anos, historico, escrita, competencia, guia, achado: false }];
    });
  });
  type Candidato = (typeof candidatos)[number];
  const livre = (c: Candidato, l: LancamentoDoRazao) => ladoDe(l) === c.p.lado && !usados.has(l);
  const mesmaConta = (c: Candidato, l: LancamentoDoRazao) => l.contrapartida === c.p.contrapartida || (c.p.banco && ehBancoOuCaixa(l.nomeContrapartida));
  // a competência escrita no lançamento, quando há, tem de ser a do candidato
  const competenciaBate = (c: Candidato, l: LancamentoDoRazao) => { const e = competenciaDoHistorico(l.historico); return !e || !c.escrita || e === c.escrita; };
  const casar = (achar: (c: Candidato) => LancamentoDoRazao | undefined) => {
    for (const c of candidatos) {
      if (c.achado) continue;
      const l = achar(c);
      if (l) { usados.add(l); c.achado = true; jaLancados++; }
    }
  };
  // 1. pela competência do histórico, em qualquer data do ano
  casar(c => c.escrita ? atuais.find(l => livre(c, l) && mesmaConta(c, l) && competenciaDoHistorico(l.historico) === c.escrita) : undefined);
  // 2. pelo valor da guia, em qualquer data do ano
  casar(c => c.guia != null ? atuais.find(l => livre(c, l) && mesmaConta(c, l) && competenciaBate(c, l) && centavos(Math.abs(l.valor)) === c.guia) : undefined);
  // 3. no mesmo mês
  casar(c => {
    const { p, mes, m } = c;
    const doMes = atuais.filter(l => l.data.slice(0, 7) === mes && livre(c, l) && competenciaBate(c, l));
    return doMes.find(l => l.contrapartida === p.contrapartida && modeloDoHistorico(l.historico) === modeloDoHistorico(p.exemplo))
      || doMes.find(l => p.banco && ehBancoOuCaixa(l.nomeContrapartida) && sozinho(p, m))
      || doMes.find(l => l.contrapartida === p.contrapartida && sozinho(p, m));
  });
  for (const c of candidatos) {
    if (c.achado) continue;
    const { p, mes, ano, m, ant, historico, competencia, guia: valor } = c;
    const dia = p.dia === 'ultimo' ? diasDoMes(ano, m) : Math.min(p.dia, diasDoMes(ano, m));
    faltam.push({
      chave: p.id + '|' + mes, padrao: p.id, mes, data: dois(dia) + '/' + dois(m) + '/' + ano,
      debito: p.lado === 'D' ? o.conta : p.contrapartida, credito: p.lado === 'C' ? o.conta : p.contrapartida,
      contrapartida: p.contrapartida, nomeContrapartida: p.nomeContrapartida, lado: p.lado, historico, competencia, valor, origem: valor != null ? 'documento' : '', documento: '',
      anterior: { data: ant.data, valor: centavos(Math.abs(ant.valor)), historico: ant.historico }, banco: p.banco,
    });
  }
  // mês a mês, na ordem das datas; no mesmo dia, o crédito (a provisão) antes do débito (o pagamento)
  faltam.sort((a, b) => a.mes.localeCompare(b.mes) || a.data.slice(0, 2).localeCompare(b.data.slice(0, 2)) || (a.lado === b.lado ? 0 : a.lado === 'C' ? -1 : 1));
  return { padroes, faltam, jaLancados, avulsos };
}

/** 1234.5 → "1.234,50" (o valor no formato do robô e da tela) */
export const valorDoLancamento = (n: number) => n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "1.234,50" / "1234,5" / "1234.50" → 1234.5; o que não for valor, null. */
export function valorDigitado(v: string): number | null {
  const s = v.trim().replace(/^R\$\s*/i, '');
  if (!s) return null;
  const n = /,/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s);
  return Number.isFinite(n) && n > 0 ? centavos(n) : null;
}

/**
 * As linhas da planilha de importação do Alterdata (a de 10 colunas, creditor.planilhaDeImportacao): só as com valor, sem o
 * código do histórico (com o código, o Alterdata junta o texto padrão com o nosso); o documento só com os números.
 */
export function linhasDaReplicacao(ls: readonly LancamentoReplicado[]): { automatico: string; data: string; debito: string; credito: string; codHistorico: string; historico: string; valor: number; documento: string }[] {
  return ls.filter(l => l.valor != null && l.valor > 0)
    .map(l => ({ automatico: '', data: l.data, debito: l.debito, credito: l.credito, codHistorico: '', historico: l.historico.slice(0, 200), valor: l.valor as number, documento: l.documento.replace(/\D/g, '').slice(0, 20) }));
}

/**
 * Bateu? Depois de importar, o razão do ano atual puxado de novo: cada lançamento mandado tem de estar lá (a mesma data, o
 * mesmo valor, a mesma contrapartida e o mesmo lado). Devolve os que não apareceram.
 */
export function naoApareceram(mandados: readonly LancamentoReplicado[], atual: RazaoDaConta): LancamentoReplicado[] {
  const livres = [...atual.lancamentos];
  return mandados.filter(x => {
    const data = x.data.slice(6, 10) + '-' + x.data.slice(3, 5) + '-' + x.data.slice(0, 2);
    const i = livres.findIndex(l => l.data === data && l.contrapartida === x.contrapartida && ladoDe(l) === x.lado && Math.abs(Math.abs(l.valor) - (x.valor || 0)) < 0.005);
    if (i < 0) return true;
    livres.splice(i, 1);
    return false;
  });
}

/** O ano anterior inteiro e o ano atual até o último mês, pelos meses da etapa ('aaaa-mm'). */
export function periodosDaReplicacao(meses: readonly string[]): { anterior: { de: string; ate: string }; atual: { de: string; ate: string } } | null {
  const ms = [...meses].filter(m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)).sort();
  if (!ms.length) return null;
  const ano = +ms[ms.length - 1].slice(0, 4);
  return { anterior: { de: ano - 1 + '-01', ate: ano - 1 + '-12' }, atual: { de: ano + '-01', ate: ms[ms.length - 1] } };
}

/**
 * A coluna do Controle de tributos do Fiscal com a guia da conta, pelo nome da conta: o PIS, a COFINS, o ICMS (o DAE), o IRPJ,
 * a CSLL, o ISS e o Simples (o DAS). '' = a conta não tem guia lá (os lucros, por exemplo): a linha fica sem valor.
 */
export function colunaDoControleDaConta(nome: string): string {
  const n = semAcento(nome).toLowerCase();
  if (/parcelament|antecip|\bst\b|substitui|diferencial|difal/.test(n)) return '';
  if (/\bpis\b/.test(n)) return 'pis';
  if (/\bcofins\b/.test(n)) return 'cofins';
  if (/\bicms\b/.test(n)) return 'icms';
  if (/\birpj\b|imposto de renda (pessoa juridica|pj)/.test(n)) return 'irpj';
  if (/\bcsll?\b|contribuicao social/.test(n)) return 'csll';
  if (/\biss(qn)?\b/.test(n)) return 'iss';
  if (/\bsimples\b|\bdas\b/.test(n)) return 'das';
  return '';
}

/**
 * A coluna do Controle de tributos pelos históricos do razão, quando o nome da conta ainda não chegou (o plano da empresa
 * carrega depois; teste da 49, 09/12/2026): a das provisões (os créditos que se repetem, fora banco e Caixa), se todas dizem
 * o mesmo tributo; '' se não dizem ou se dizem mais de um.
 */
export function colunaPeloRazao(razao: RazaoDaConta): string {
  const cols = new Set(padroesDoRazao(razao).padroes.filter(p => p.lado === 'C' && !p.banco).map(p => colunaDoControleDaConta(p.exemplo)));
  return cols.size === 1 ? [...cols][0] : '';
}

/**
 * Os razões de teste (os exemplos do nads, sem banco): o ICMS a recolher com a provisão no último dia contra o (-) ICMS sobre
 * vendas e o pagamento no dia 10 pelo banco; no ano atual, lançado até o mês 7.
 */
export function razoesDeTeste(ano: number): { anterior: RazaoDaConta; atual: RazaoDaConta } {
  const vals = [120.5, 98.1, 77.4, 130, 16.2, 96.01, 44, 31.4, 50, 61.3, 70.2, 88.8];
  const fazer = (a: number, ate: number): RazaoDaConta => {
    const ls: LancamentoDoRazao[] = [];
    let saldo = 0;
    const por = (data: string, contrapartida: string, nomeContrapartida: string, valor: number, historico: string) => {
      saldo = centavos(saldo + valor);
      ls.push({ data, contrapartida, nomeContrapartida, valor, codigoHistorico: '', historico, saldo });
    };
    por(a + '-01-10', '10502', 'Banco Bradesco S/A', -88.8, 'Pago ICMS ref. <12/' + (a - 1) + '> conforme DAE 00.311111111-11 quitado.');
    for (let m = 1; m <= ate; m++) {
      const v = a === ano ? centavos(vals[m - 1] * 1.1) : vals[m - 1];
      por(a + '-' + dois(m) + '-' + dois(diasDoMes(a, m)), '40207', '(-) ICMS sobre vendas', v, 'Pelo valor de ICMS a recolher ref. <' + dois(m) + '/' + a + '> conforme DAE 00.33' + m + '451575-64');
      if (m < ate) por(a + '-' + dois(m + 1) + '-10', '10502', 'Banco Bradesco S/A', -v, 'Pago ICMS ref. <' + dois(m) + '/' + a + '> conforme DAE 00.33' + m + '451575-64 quitado.');
    }
    ls.sort((x, y) => x.data.localeCompare(y.data));
    let s = 0;
    for (const l of ls) { s = centavos(s + l.valor); l.saldo = s; }
    return { lancamentos: ls, saldoInicial: 0, saldoFinal: s, inicio: ls[0].data, fim: ls[ls.length - 1].data };
  };
  return { anterior: fazer(ano - 1, 12), atual: fazer(ano, 7) };
}
