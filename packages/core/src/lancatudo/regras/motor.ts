// O motor do Lançatudo: a regra que vale para uma linha do extrato e a chave do favorecido (para o que o nads aprende).
// Regra 'historico': a expressão no histórico do banco, sem acento e sem caixa; o * é "qualquer coisa no meio"
// ("PIX*RECEB" acha "PIX RECEBIDO JOAO"). Regra 'favorecido': todas as palavras do nome no histórico, em qualquer ordem,
// ou os dígitos do CPF/CNPJ (com ou sem pontuação). Entre várias que casam, vale a da conta bancária antes da de todas,
// depois a do favorecido (CPF/CNPJ antes do nome) antes da de texto, e depois a mais específica: a que casa menos linhas do
// mês, e então a de expressão mais longa. As duas da aplicação automática ficam abaixo de todas (17/12/2026).
import { cpfValido } from '../../empresas/cadastro/receita';
import { cnpjValido, cnpjsComLetrasNoTexto, ehCnpj, limparDocumento, normalizarTexto } from '../../formatos';
import type { RegraDoLancatudo, SentidoDaRegra } from '../tipos';

/** O histórico do extrato como vai no lançamento: sem o "0" solto do documento e sem espaço repetido (até 250 letras). */
export function historicoLimpo(h: string): string {
  return (h.split(/\s+/).filter(t => t && t !== '0').join(' ').trim() || h.trim()).slice(0, 250);
}

/** Os dígitos do histórico, com a pontuação de CPF/CNPJ tirada ("12.345.678/0001-90" → "12345678000190"). */
function digitosDoTexto(h: string): string {
  // o CNPJ com letras vira a forma limpa antes, senão a pontuação dele ficaria pela metade
  let t = h;
  for (const c of cnpjsComLetrasNoTexto(h).reverse()) t = t.slice(0, c.inicio) + c.cnpj + t.slice(c.fim);
  return t.replace(/(\d)[./-](?=\d)/g, '$1');
}

/** O texto sem os CNPJs com letras (os pedaços deles não são palavras do nome). */
function semCnpjComLetras(h: string): string {
  let t = h;
  for (const c of cnpjsComLetrasNoTexto(h).reverse()) t = t.slice(0, c.inicio) + ' ' + t.slice(c.fim);
  return t;
}

/** O CNPJ/CPF quando a expressão é só ele ('' = expressão de números sem número nenhum); null = não é um documento. */
export function documentoDaExpressao(exp: string): string | null {
  if (/^[\d\s./-]+$/.test(exp)) return exp.replace(/\D/g, '');
  const d = limparDocumento(exp);
  return /[A-Z]/.test(d) ? d : null;
}

/**
 * O CPF ou o CNPJ que aparece no histórico (11 ou 14 dígitos seguidos), ou null. Só vale com o dígito verificador certo:
 * o número da transação ("Pix - Recebido 10.609.431.211.242", "Cielo 47.206.312.001") virava documento falso; e o CNPJ da
 * própria empresa (que o leitor junta da linha de cima) nunca é o favorecido: passa para o próximo (17/12/2026).
 */
export function documentoNoHistorico(h: string, cnpjDaEmpresa?: string): string | null {
  const propria = semZerosDoCpf(limparDocumento(cnpjDaEmpresa));
  const t = digitosDoTexto(h);
  // os de número e os CNPJs com letras (só os que conferem: "PIX" colado ao CPF também tem 14 posições), na ordem do texto
  const achados = [...[...t.matchAll(/(?<!\d)(?:\d{14}|\d{11})(?!\d)/g)].map(m => ({ d: m[0], i: m.index })), ...cnpjsComLetrasNoTexto(t).map(c => ({ d: c.cnpj, i: c.inicio }))];
  for (const { d } of achados.sort((a, b) => a.i - b.i)) {
    if (propria && semZerosDoCpf(d) === propria) continue;
    // o BB imprime o CPF com 14 dígitos ("00052998224725"): vale como está, para não mudar a chave já gravada (17/12/2026)
    if (ehCnpj(d) ? cnpjValido(d) || (d.startsWith('000') && cpfValido(d.slice(3))) : cpfValido(d)) return d;
  }
  return null;
}

/** "000" + CPF → o CPF (para comparar com o da própria empresa nos dois formatos); o resto como está. */
const semZerosDoCpf = (d: string) => (d.length === 14 && d.startsWith('000') && !cnpjValido(d) ? d.slice(3) : d);

/** As palavras de transação que não dizem quem é o favorecido (ficam fora da chave do que é aprendido). */
const DA_TRANSACAO = new Set([
  'pix', 'ted', 'doc', 'tef', 'transf', 'transferencia', 'enviado', 'enviada', 'recebido', 'recebida', 'emit', 'emitido', 'rec', 'receb',
  'pagamento', 'pagto', 'pgto', 'pag', 'deb', 'debito', 'cred', 'credito', 'conta', 'cc', 'para', 'de', 'do', 'da', 'dos', 'das', 'mesma',
  'titularidade', 'outra', 'outro', 'instituicao', 'banco', 'agencia', 'ag', 'internet', 'app', 'sispag', 'automatico', 'aut',
]);

/**
 * As palavras que também não dizem quem é (boleto, título, compe...). Ficam fora de DA_TRANSACAO para não mudar as chaves
 * já gravadas ("nome:boleto fulano" continua): só servem para ver se sobrou um nome (17/12/2026).
 */
const GENERICAS = new Set(['boleto', 'boletos', 'titulo', 'titulos', 'tit', 'compe', 'efetivado', 'efetivada', 'if', 'qr', 'code', 'qrcode', 'codigo', 'barras', 'liq', 'liquidacao']);

/**
 * A chave do favorecido de um histórico (para a conta aprendida): o CPF/CNPJ, quando aparece; senão as palavras sem
 * número, sem as de transação ("PIX EMIT JOAO DA SILVA 123" → "joao silva"); "TARIFA COBRANCA" fica como está. null quando
 * não sobra nome: desde 17/12/2026 "Pix - Recebido 10.609..." ou "PAGTO BOLETO 34191..." não viram chave ("nome:pix
 * recebido" dava a conta do primeiro cliente a todo Pix sem nome, conciliado sem revisão).
 */
export function chaveDoFavorecido(historico: string, cnpjDaEmpresa?: string): string | null {
  const doc = documentoNoHistorico(historico, cnpjDaEmpresa);
  if (doc) return 'doc:' + doc;
  const palavras = normalizarTexto(semCnpjComLetras(historico)).split(' ').filter(p => p && !/\d/.test(p));
  const nome = palavras.filter(p => !DA_TRANSACAO.has(p) && p.length > 1);
  if (!nome.some(p => !GENERICAS.has(p))) return null;
  return 'nome:' + nome.join(' ');
}

/** As palavras do nome de uma chave 'nome:' sem as genéricas (boleto, título...): o que vira a regra do favorecido (18/12/2026). */
export function palavrasDoNome(nome: string): string[] {
  return nome.split(' ').filter(p => p && !GENERICAS.has(p));
}

/** A chave com o sentido (o mesmo favorecido pode ser cliente na entrada e fornecedor na saída). */
export function chaveLembrada(historico: string, valor: number, cnpjDaEmpresa?: string): string | null {
  const k = chaveDoFavorecido(historico, cnpjDaEmpresa);
  return k ? (valor > 0 ? 'e:' : 's:') + k : null;
}

const valeNoSentido = (s: SentidoDaRegra, valor: number) => s === 'ambos' || (s === 'entrada' ? valor > 0 : valor < 0);

const ENTIDADES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', '#39': "'" };

/**
 * A expressão da regra como o motor lê (o dado gravado não muda). As regras foram importadas do Mister uma vez só e vieram
 * com sujeira que fazia a regra nunca casar (17/12/2026): a entidade HTML ("Xamp;Y" no lugar de "X&Y", "&amp;"), o rótulo
 * da página ("do Beneficiário Xamp;Y ..."), o código do fornecedor do Mister na frente do nome ("12.345-6 / NOME", às vezes
 * com a raiz do CNPJ: "12.345-6 /99.888.777 NOME").
 */
export function expressaoLimpa(exp: string): string {
  return exp
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#39);/gi, (_, e: string) => ENTIDADES[e.toLowerCase()])
    .replace(/amp;/gi, '&')
    .replace(/^\s*(?:nome\s+)?do\s+benefici[aá]rio\s+/i, '')
    .replace(/^\s*\d{1,3}(?:\.\d{3})*-\d\s*\/\s*(?:\d{2}\.\d{3}\.\d{3}\s+)?/, '')
    .trim();
}

/** O CPF/CNPJ (válido) colado ao nome na regra de favorecido ("FULANO DE TAL" + os 11 dígitos do CPF): os dígitos e o nome sem ele. */
function documentoColado(exp: string): { doc: string; nome: string } | null {
  const c = cnpjsComLetrasNoTexto(exp)[0];
  if (c) return { doc: c.cnpj, nome: (exp.slice(0, c.inicio) + ' ' + exp.slice(c.fim)).trim() };
  const m = /(?<!\d)(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})(?!\d)/.exec(exp);
  if (!m) return null;
  const doc = m[1].replace(/\D/g, '');
  if (!(doc.length === 14 ? cnpjValido(doc) : cpfValido(doc))) return null;
  return { doc, nome: (exp.slice(0, m.index) + ' ' + exp.slice(m.index + m[0].length)).trim() };
}

/** Até 4 letras/dígitos ("CR", "TAR", "DÉB.", "DES:"): a regra curta só casa a palavra inteira (17/12/2026). */
export const ehCurta = (exp: string) => normalizarTexto(exp).replace(/[^a-z0-9]/g, '').length <= 4;

/**
 * A curta que é abreviação de propósito (17/12/2026): "TAR" com a conta de tarifa, "DEP" para o depósito, "SAQ" para o saque,
 * "STON" para a Stone. Casa a palavra inteira ou o começo só destas palavras ("TAR" pega "TARIFA", não "ESTAR" nem
 * "PITARELLI"). "CR", "DES:" e "DÉB" ficam de palavra inteira: "DÉB." mandava IOF e energia ("DÉBITO ...") para o Caixa.
 */
export const ABREVIADAS: Record<string, RegExp> = { tar: /^tarif/, dep: /^depos/, saq: /^saque/, ston: /^stone/ };

/** Guarda o resultado por texto (a mesma regra e o mesmo histórico são lidos milhares de vezes por mês, 17/12/2026). */
function guardado<T>(f: (s: string) => T): (s: string) => T {
  const m = new Map<string, T>();
  return s => {
    if (m.has(s)) return m.get(s) as T;
    if (m.size > 50000) m.clear();
    const v = f(s);
    m.set(s, v);
    return v;
  };
}
const limpaGuardada = guardado(expressaoLimpa);
const normalGuardado = guardado(normalizarTexto);
const palavrasDoHistorico = guardado(h => {
  const lista = normalGuardado(h).split(' ');
  return { lista, todas: new Set(lista) };
});
const numerosDoHistorico = guardado(h => new Set([...(digitosDoTexto(h).match(/\d+/g) ?? []), ...cnpjsComLetrasNoTexto(h).map(c => c.cnpj)]));

/** O nome da regra só vale com 2 palavras ou mais depois de tirar o número ("FULANO 987654321" não vira "FULANO", 17/12/2026). */
const nomeQueServe = (n: string) => (normalizarTexto(n).split(' ').filter(Boolean).length >= 2 ? n : null);
/** O número de 6 dígitos ou mais solto no nome (a raiz do CNPJ, o CPF cortado), trocado por espaço. */
const semNumero = (n: string) => n.replace(/(?<![\w])[\d.\-/]*\d[\d.\-/]*(?![\w])/g, x => (x.replace(/\D/g, '').length >= 6 ? ' ' : x));

type RegraLida =
  | { tipo: 'documento'; doc: string }
  | { tipo: 'nome'; doc: string | null; nomes: string[][] }
  | { tipo: 'texto'; partes: string[]; abreviada: RegExp | null; comNumero: boolean; colada: string[] | null };

/** A regra lida uma vez só (por tipo + expressão): o motor não refaz a limpeza a cada linha. */
const lerRegra = guardado((chave: string): RegraLida | null => {
  const tipo = chave.slice(0, chave.indexOf('|'));
  const exp = limpaGuardada(chave.slice(tipo.length + 1));
  if (!exp) return null;
  if (tipo === 'favorecido') {
    // só dígitos (o CPF/CNPJ, com ou sem pontuação): o mesmo número inteiro no histórico
    const so = documentoDaExpressao(exp);
    if (so !== null) return { tipo: 'documento', doc: so };
    const palavras = (n: string) => normalizarTexto(n).split(' ').filter(Boolean);
    // o nome com o CPF/CNPJ colado (o Mister): casa pelo documento ou pelo nome sem ele; o número que não é documento (a raiz
    // do CNPJ "99.888.777 NOME", o CPF cortado "NOME 987654321") fica fora do nome (17/12/2026)
    const colado = documentoColado(exp);
    if (colado) {
      const nome = nomeQueServe(semNumero(colado.nome));
      return { tipo: 'nome', doc: colado.doc, nomes: nome ? [palavras(nome)] : [] };
    }
    const nome = nomeQueServe(semNumero(exp)) || exp;
    return { tipo: 'nome', doc: null, nomes: [palavras(nome)].filter(p => p.length > 0) };
  }
  // a curta casa só a palavra inteira: "CR" não pega "CRÉDITO", "DES:" não pega "DESCRIÇÃO" (17/12/2026)
  const inteira = ehCurta(exp);
  const partes = exp.split('*').map(p => normalizarTexto(p)).filter(Boolean);
  if (!partes.length) return null;
  const abreviada = inteira && partes.length === 1 ? ABREVIADAS[partes[0]] || null : null;
  // REG-3 (18/12/2026): a regra importada com a letra colada ao número ("ABC1234.56789-0") e o banco com o espaço ("ABC 1234...");
  // a curta fica de fora: sem os espaços das pontas ela valeria em qualquer pedaço
  const colada = !inteira && partes.some(p => /[a-z]\d|\d[a-z]/.test(p)) ? partes.map(colarLetraENumero) : null;
  return { tipo: 'texto', partes: partes.map(p => (inteira ? ' ' + p + ' ' : p)), abreviada, comNumero: /\d/.test(partes.join('')), colada };
});

/** A regra casa com o histórico (sem olhar sentido nem banco)? */
export function expressaoCasa(r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>, historico: string): boolean {
  return casa(r, historico, true);
}

/**
 * A de favorecido que só casa pelo nome cortado (17/12/2026): no desempate conta como de texto, e a de texto que casa o mesmo
 * trecho por inteiro ganha dela ("LOJA ALFA INFORMATICA E SERVI", a da pessoa, continua valendo).
 */
const soPeloCorte = (r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>, historico: string) => r.tipo === 'favorecido' && !casa(r, historico, false);

function casa(r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>, historico: string, aceitaCortado: boolean): boolean {
  const lida = lerRegra((r.tipo === 'favorecido' ? 'favorecido' : 'historico') + '|' + r.expressao);
  if (!lida) return false;
  if (lida.tipo === 'documento') return numerosDoHistorico(historico).has(lida.doc);
  if (lida.tipo === 'nome') {
    if (lida.doc && numerosDoHistorico(historico).has(lida.doc)) return true;
    const h = palavrasDoHistorico(historico);
    return lida.nomes.some(n => n.every(p => h.todas.has(p)) || (aceitaCortado && nomeCortado(n, h.lista)));
  }
  const texto = ' ' + normalGuardado(historico) + ' ';
  if (casaEmOrdem(lida.partes, texto)) return true;
  if (lida.abreviada && palavrasDoHistorico(historico).lista.some(p => lida.abreviada!.test(p))) return true;
  // REG-3 (18/12/2026): último recurso da letra colada ao número: as partes e o histórico sem o espaço entre letra e número
  if (lida.colada && casaEmOrdem(lida.colada, colarLetraENumero(texto))) return true;
  // 54-S1 (17/12/2026): o número do documento entra no meio do histórico ("RESGATE FUNDOS 52647 AUTOMATICO", "PIX
  // RECEBIDO 650339 REM") e a regra do Mister, sem *, não casava; a regra sem número tenta sem os números soltos (4 ou
  // mais dígitos). A ordem continua valendo; a regra com número continua exigindo o número (os históricos já gravados).
  if (lida.comNumero) return false;
  const semNumeros = texto.replace(/ \d{4,}(?= )/g, '');
  return semNumeros !== texto && casaEmOrdem(lida.partes, semNumeros);
}

/** O fim de razão social que não é pedaço de nome ("S A", "SA", "ME"): não serve de corte (17/12/2026). */
const NAO_E_CORTE = new Set(['sa', 'me', 'epp', 'ltd', 'ltda', 'eireli', 'cia']);

/**
 * O nome cortado pelo banco: o Sicoob corta o favorecido ("FAV.: DISTRIBUIDORA ALFA DE GAS E AG Transferência Pix") e a
 * regra com o nome inteiro nunca casava (292, 17/12/2026). Vale quando o histórico traz o começo do nome em seguida (2
 * palavras ou mais, 15 letras ou mais) e a palavra seguinte é o começo da do nome, com 2 letras ou mais (1 só no fim do
 * histórico) e que não seja fim de razão social: "COMERCIAL ALFA S A" não é "COMERCIAL ALFA SANTOS LTDA".
 */
function nomeCortado(nome: readonly string[], hist: readonly string[]): boolean {
  for (let i = 0; i < hist.length; i++) {
    let k = 0;
    while (k < nome.length - 1 && hist[i + k] === nome[k]) k++;
    const corte = hist[i + k];
    // a letra solta só no fim do histórico, onde o banco corta ("... COMERCIO D", "... ML L")
    const serve = !!corte && !NAO_E_CORTE.has(corte) && (corte.length >= 2 || i + k === hist.length - 1);
    if (k >= 2 && nome.slice(0, k).join(' ').length >= 15 && serve && corte !== nome[k] && nome[k].startsWith(corte)) return true;
  }
  return false;
}


/** As partes aparecem no texto, nesta ordem (a palavra inteira vem com o espaço das pontas, que pode ser o mesmo entre duas). */
/**
 * Tira só o espaço entre letra e número ("abc 1234" vira "abc1234"); o espaço entre duas palavras fica, para o último recurso
 * da letra colada não juntar palavras que nada têm a ver (18/12/2026).
 */
const colarLetraENumero = (s: string) => s.replace(/([a-z]) (?=\d)|(\d) (?=[a-z])/g, '$1$2');

function casaEmOrdem(partes: readonly string[], texto: string): boolean {
  let de = 0;
  for (const p of partes) {
    const i = texto.indexOf(p, de);
    if (i < 0) return false;
    de = i + p.length - (p.endsWith(' ') ? 1 : 0);
  }
  return true;
}

/**
 * As duas regras da aplicação automática (a tela grava "Aplicação automática (aplicação)" com APLIC e "(resgate)" com RESG).
 * Casavam por pedaço de palavra em qualquer lugar e com o peso de regra do banco: pegavam "IOF S/ APLIC", "IRRF S/
 * APLICACAO", "APLICATIVOS DELTA", "RESGATE ... CAPITALIZACAO" e ganhavam das regras da pessoa (17/12/2026).
 */
export function ehDaAplicacaoAutomatica(r: Pick<RegraDoLancatudo, 'tipo' | 'descricao'>): boolean {
  return r.tipo === 'historico' && /^aplicacao automatica (aplicacao|resgate)$/.test(normalizarTexto(r.descricao || ''));
}
/** O que vem depois de APLIC/RESG numa palavra da operação (APLICACAO, RESGATE...); APLICATIVO não. */
const SUFIXO_DA_OPERACAO = /^(|a|acao|acoes|ado|ada|ar|at|ate|ates|atado|atada|atar)$/;
/** O que nunca é aplicação nem resgate, mesmo com a palavra: imposto, tarifa, rendimento, capitalização, consórcio, previdência. */
const FORA_DA_APLICACAO = /^(iof|ir|irrf|imposto|impostos|tarifa|tarifas|tar|rend|rendimento|rendimentos|capitaliz.*|consorcio|previd.*)$/;
const foraDaAplicacao = guardado(h => palavrasDoHistorico(h).lista.some(p => FORA_DA_APLICACAO.test(p)));
function aplicacaoCasa(exp: string, historico: string): boolean {
  const op = normalGuardado(exp).replace(/ /g, '');
  const palavras = palavrasDoHistorico(historico).lista;
  if (!op || foraDaAplicacao(historico)) return false;
  return palavras.some(p => p.startsWith(op) && SUFIXO_DA_OPERACAO.test(p.slice(op.length)));
}

/**
 * A regra comum de aplicação ("APLIC", "RESGATE INVEST FACIL", "APLICACAO FUNDO"): uma palavra de aplicação/resgate e
 * nenhuma de imposto, tarifa ou rendimento ("Rend Pago Aplic" e "RESG.TIT.CAPITALIZACAO" ficam de fora: são disso mesmo).
 */
const ehExpressaoDeAplicacao = guardado((exp: string) => {
  const palavras = normalizarTexto(limpaGuardada(exp)).split(' ').filter(Boolean);
  return palavras.some(p => /^(aplic|resg)/.test(p)) && !palavras.some(p => FORA_DA_APLICACAO.test(p));
});

/** A regra vale para a linha (expressão, sentido e conta bancária)? */
export function regraCasa(r: RegraDoLancatudo, linha: { historico: string; valor: number }, banco: string): boolean {
  if (r.banco && r.banco !== banco) return false;
  if (!r.conta || !valeNoSentido(r.sentido, linha.valor)) return false;
  if (ehDaAplicacaoAutomatica(r)) return aplicacaoCasa(r.expressao, linha.historico);
  // a regra comum de aplicação também não pega o IOF/IR da aplicação ("APLIC" da 571 ganhava do IOF, 17/12/2026)
  if (!ehDocumento(r) && ehExpressaoDeAplicacao(r.expressao) && foraDaAplicacao(linha.historico)) return false;
  return expressaoCasa(r, linha.historico);
}

/** Quem é a própria empresa (o CNPJ e, quando vem, a razão social), para o motor não confundir com o favorecido. */
export interface EmpresaDasRegras {
  cnpj?: string;
  razaoSocial?: string;
}

/**
 * A regra que vale para a linha (17/12/2026): a da conta bancária antes da de todas; depois o documento (CPF/CNPJ), depois o
 * nome do favorecido, depois a de texto; na mesma classe, a mais específica: a que casa MENOS linhas do extrato do mês
 * (`vezes`, de contarLinhasDasRegras: "Pagamento de Boleto" casa todo boleto, "LOJA ALFA" só os dele, e a genérica vencia por
 * ser mais longa); empate, a mais longa; empate, a mais nova. A de favorecido que é rótulo do banco ("COBRANCA", "PIX
 * ENVIADO", "TARIFA") conta como de texto. A com o nome ou o CNPJ da própria empresa (o Mister importou; de favorecido ou de
 * texto) perde de qualquer outra: no Pix pago do Sicoob o extrato traz o bloco do pagador, e ela vencia a regra certa
 * (292-S2). Sozinha, ainda vale (a transferência para a própria empresa). Sem `vezes` (uma linha só), fica a mais longa.
 */
export function regraDaLinha(
  regras: readonly RegraDoLancatudo[], linha: { historico: string; valor: number }, banco: string, propria?: EmpresaDasRegras, vezes?: ReadonlyMap<string, number>,
): RegraDoLancatudo | null {
  let melhor: Candidata | null = null;
  for (const r of regras) {
    if (!regraCasa(r, linha, banco)) continue;
    const c = { r, cortada: soPeloCorte(r, linha.historico) };
    if (!melhor || mais(c, melhor, propria, vezes)) melhor = c;
  }
  return melhor?.r ?? null;
}
type Candidata = { r: RegraDoLancatudo; cortada: boolean };

/**
 * Quantas linhas do mês cada regra casa (o id → o número), para a mais específica vencer em regraDaLinha. Cada linha vem com
 * os textos que as regras olham (o do banco e, com comprovante, o com o nome dele): conta uma vez se casa em qualquer um.
 */
export function contarLinhasDasRegras(regras: readonly RegraDoLancatudo[], linhas: readonly { textos: readonly string[]; valor: number }[], banco: string): Map<string, number> {
  const vezes = new Map<string, number>();
  for (const r of regras) {
    let n = 0;
    for (const l of linhas) if (l.textos.some(h => regraCasa(r, { historico: h, valor: l.valor }, banco))) n++;
    vezes.set(r.id, n);
  }
  return vezes;
}

export const ehDocumento = (r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>) => r.tipo === 'favorecido' && documentoDaExpressao(r.expressao.trim()) !== null;

/**
 * As palavras de rótulo do extrato (tipo de operação, tarifa, imposto, nome de banco). A regra de favorecido feita só delas
 * ("COBRANCA", "PIX ENVIADO", "TARIFA", "SIMPLES NACIONAL", "SANTANDER") não diz quem é: o Mister importou como favorecido e
 * ela ganhava de tudo (380: "COBRANCA" levou 242 linhas, 17/12/2026). Conta como regra de texto; o dado não muda.
 */
const ROTULOS_DO_BANCO = new Set([
  ...DA_TRANSACAO, ...GENERICAS,
  'cobranca', 'cobrancas', 'tarifa', 'tarifas', 'tar', 'agrupadas', 'pacote', 'servico', 'servicos', 'cesta', 'juros', 'iof', 'multa', 'moratoria',
  'encargos', 'estorno', 'dep', 'din', 'dinheiro', 'disp', 'deposito', 'depositos', 'depositado', 'cheque', 'ch', 'compensado', 'dev', 'devolucao',
  'devolvido', 'desconto', 'principal', 'depositan', 'depositante', 'simples', 'nacional', 'receita', 'federal', 'rfb', 'darf', 'gps', 'inss',
  'fgts', 'sispag', 'fornecedores', 'salario', 'salarios', 'folha', 'recebimento', 'transacao', 'cartao', 'outros', 'nao', 'informado', 'emprestimo',
  'parcela', 'giro', 'capital', 'pronampe', 'recebidas', 'enviadas', 'transferido', 'transferida', 'compras', 'saque', 'tributo', 'tributos', 'impostos', 'eletron', 'eletronico', 'bancaria', 'bancarias', 'bancario',
  'bb', 'brasil', 'sicoob', 'itau', 'bradesco', 'santander', 'caixa', 'cef', 'matriz', 'sicredi', 'nubank', 'bnb', 'nordeste', 'unibanco', 'safra', 'bco',
]);
/** As palavras em volta do nome numa regra de texto que não dizem quem é ("PIX REC.OUTRA IF MT ...", "REM: ..."). */
const EM_VOLTA_DO_NOME = new Set([...DA_TRANSACAO, ...GENERICAS, 'rem', 'remet', 'des', 'fav', 'recebimento', 'mt', 'contas', 'tr', 'ct', 'favorecido', 'beneficiario', 'pagador', 'nome']);

/** A expressão é só de rótulo do banco (as palavras de transação, tarifa, imposto, banco; o número e a letra solta não contam). */
const soRotulo = guardado((exp: string) => {
  const palavras = normalizarTexto(limpaGuardada(exp).replace(/\*/g, ' ')).split(' ').filter(p => p && !/\d/.test(p));
  return palavras.length > 0 && palavras.every(p => ROTULOS_DO_BANCO.has(p) || EM_VOLTA_DO_NOME.has(p) || p.length === 1 || p === 'cr' || p === 'db');
});
export const ehRotuloDoBanco = (r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>) => r.tipo === 'favorecido' && !ehDocumento(r) && soRotulo(r.expressao);
/**
 * A regra de texto (ou o rótulo como favorecido) só com palavras do banco ("Pagamento de Boleto", "PIX ENVIADO", "Débito
 * Serviço Cobrança") é genérica: a com um nome ("LOJA ALFA") ganha dela sempre, não só no mês em que casa menos linhas
 * (17/12/2026: com todo boleto do mês do mesmo fornecedor, ou o fornecedor também pago por Pix, a genérica voltava a vencer).
 */
export const regraGenerica = (r: RegraDoLancatudo) => !ehDocumento(r) && (r.tipo !== 'favorecido' || ehRotuloDoBanco(r)) && soRotulo(r.expressao);
const ehGenerica = (c: Candidata) => regraGenerica(c.r);

// 17/12/2026: a aplicação automática fica abaixo de toda regra da pessoa; a da própria empresa, acima só dela; depois a do
// banco; depois a classe (documento, nome, texto; o rótulo do banco e o nome cortado contam como texto); a com nome antes
// da genérica; depois a que casa menos linhas; a que casa por inteiro; a mais longa; a mais nova
const nivel = (r: RegraDoLancatudo, propria?: EmpresaDasRegras) => (ehDaAplicacaoAutomatica(r) ? -1 : propria && ehDaPropriaEmpresa(r, propria) ? 0 : 1);
const classe = (c: Candidata) => (ehDocumento(c.r) ? 2 : c.r.tipo === 'favorecido' && !ehRotuloDoBanco(c.r) && !c.cortada ? 1 : 0);
// o documento mede só os dígitos (a pontuação digitada mudava o peso)
const tamanho = (r: RegraDoLancatudo) => (ehDocumento(r) ? documentoDaExpressao(r.expressao.trim())!.length : normalGuardado(limpaGuardada(r.expressao)).length);
// (a casada pelo nome cortado perde da que casa por inteiro, antes do tamanho)
const mais = (ca: Candidata, cb: Candidata, propria?: EmpresaDasRegras, vezes?: ReadonlyMap<string, number>) => {
  const a = ca.r, b = cb.r;
  const passos: [number, number][] = [
    [nivel(a, propria), nivel(b, propria)],
    [a.banco ? 1 : 0, b.banco ? 1 : 0],
    [classe(ca), classe(cb)],
    [ehGenerica(ca) ? 0 : 1, ehGenerica(cb) ? 0 : 1],
    [-(vezes?.get(a.id) ?? 0), -(vezes?.get(b.id) ?? 0)],
    [ca.cortada ? 0 : 1, cb.cortada ? 0 : 1],
    [tamanho(a), tamanho(b)],
  ];
  for (const [x, y] of passos) if (x !== y) return x > y;
  return a.criadaEm > b.criadaEm;
};

/**
 * A regra é a da própria empresa? Pelo CNPJ (os dígitos iguais) ou pelo nome: a primeira palavra é a da razão social e as
 * outras estão nela ("ALFA ALIMENTOS LTDA" na "ALFA INDUSTRIA E COMERCIO DE ALIMENTOS LTDA"); a última pode vir cortada pelo
 * banco ("... ALIMENTOS L"). O número na frente ("12.345-6 / ALFA ...", a conta do Mister) não conta (17/12/2026). Desde
 * 17/12/2026 também a de texto: o nome (2 palavras ou mais) com só palavras de transação em volta ("PIX RECEBIDO REM:
 * ALFA E BETA", "ALFA FLORESTAL"); com outro nome junto ("... LOJA GAMA NF 123 ALFA E BETA") não.
 */
export function ehDaPropriaEmpresa(r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>, propria: EmpresaDasRegras): boolean {
  const cnpj = semZerosDoCpf(limparDocumento(propria.cnpj));
  const razao = normalizarTexto(propria.razaoSocial || '').split(' ').filter(Boolean);
  const exp = expressaoLimpa(r.expressao);
  const eNome = (nome: string[]) => !!razao.length && nome.length > 0 && nome[0] === razao[0]
    && nome.every((p, i) => razao.includes(p) || (i === nome.length - 1 && razao.some(x => x.startsWith(p))));
  if (r.tipo === 'favorecido') {
    const so = documentoDaExpressao(exp);
    if (so !== null) return !!cnpj && semZerosDoCpf(so) === cnpj;
    return eNome(normalizarTexto(semCnpjComLetras(exp)).split(' ').filter(p => p && !/\d/.test(p)));
  }
  if (cnpj && digitosDoTexto(exp).match(/\d+/g)?.some(d => semZerosDoCpf(d) === cnpj)) return true;
  if (cnpj && cnpjsComLetrasNoTexto(exp).some(c => c.cnpj === cnpj)) return true;
  if (!razao.length) return false;
  const palavras = normalizarTexto(semCnpjComLetras(exp).replace(/\*/g, ' ')).split(' ').filter(p => p && !/\d/.test(p));
  const i = palavras.indexOf(razao[0]);
  if (i < 0) return false;
  // o trecho do nome: a partir da primeira palavra da razão, enquanto as palavras estão nela (a última pode vir cortada)
  let fim = i + 1;
  while (fim < palavras.length && razao.includes(palavras[fim])) fim++;
  if (fim < palavras.length && razao.some(x => x.startsWith(palavras[fim]))) fim++;
  const nome = palavras.slice(i, fim);
  if (nome.length < Math.min(2, razao.length) || !eNome(nome)) return false;
  return [...palavras.slice(0, i), ...palavras.slice(fim)].every(p => EM_VOLTA_DO_NOME.has(p));
}

/**
 * O histórico para as regras sem o bloco do pagador: no Pix pago do Sicoob o extrato junta "Transferência Pix <nome da
 * própria empresa> <CNPJ dela>" ao favorecido, e a regra com o nome da empresa casava (292-S2, 17/12/2026). A âncora é o
 * CNPJ da empresa (com ou sem pontuação); sem ele no cadastro (a 292 não tem), um CNPJ logo depois do começo da razão
 * social (o banco corta o nome: "... ALIMENTOS L"). O nome antes do CNPJ sai até o "Transferência Pix" ou até onde for o
 * começo da razão social; com o CNPJ e sem a razão nem a marca, sai só o CNPJ. O histórico do lançamento não muda.
 */
export function semOPagador(h: string, cnpjDaEmpresa?: string, razaoSocial?: string): string {
  const d = limparDocumento(cnpjDaEmpresa);
  const razao = normalizarTexto(razaoSocial || '');
  // quantas palavras do fim do texto são o começo da razão social (0 = nenhuma)
  const nomeNoFim = (texto: string, minimo: number) => {
    if (!razao) return 0;
    const palavras = texto.trimEnd().split(/\s+/);
    let k = 0;
    for (let n = 1; n <= palavras.length; n++) {
      const trecho = normalizarTexto(palavras.slice(-n).join(' '));
      if (trecho && razao.startsWith(trecho) && razao.split(' ')[0] === trecho.split(' ')[0]) k = n;
    }
    return k >= minimo ? k : 0;
  };
  let m: RegExpExecArray | null = null;
  if (ehCnpj(d) || d.length === 11) m = new RegExp('(?<!\\d)' + d.split('').join('[\\s./-]?') + '(?!\\d)', 'i').exec(h);
  else if (razao) {
    // sem o CNPJ: o número com cara de CNPJ logo depois de pelo menos duas palavras da razão social
    const comLetras = cnpjsComLetrasNoTexto(h).map(c => Object.assign([h.slice(c.inicio, c.fim)], { index: c.inicio, input: h }) as RegExpExecArray);
    const candidatos = [...h.matchAll(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}[\s/]?\d{4}-?\d{2}(?!\d)/g), ...comLetras].sort((a, b) => a.index - b.index);
    for (const x of candidatos) if (nomeNoFim(h.slice(0, x.index), 2)) { m = x; break; }
  }
  if (!m) return h;
  let antes = h.slice(0, m.index);
  const depois = h.slice(m.index + m[0].length);
  const marca = [...antes.matchAll(/transfer[eê]ncia\s+pix\s+/gi)].pop();
  const nomeDepoisDaMarca = marca ? antes.slice(marca.index + marca[0].length) : '';
  if (marca && !/\d/.test(nomeDepoisDaMarca) && nomeDepoisDaMarca.length <= 80) antes = antes.slice(0, marca.index + marca[0].length);
  else {
    const k = nomeNoFim(antes, 1);
    if (k) antes = antes.trimEnd().split(/\s+/).slice(0, -k).join(' ');
  }
  return (antes.trimEnd() + ' ' + depois.trimStart()).trim();
}

/** O histórico do lançamento pela regra: o texto, e o do extrato depois quando a regra pede (sem texto, só o do extrato). */
export function historicoPelaRegra(r: Pick<RegraDoLancatudo, 'historico' | 'comHistoricoDoExtrato'>, historicoDoBanco: string): string {
  const texto = (r.historico || '').trim();
  const doBanco = historicoLimpo(historicoDoBanco);
  if (!texto) return doBanco;
  return (r.comHistoricoDoExtrato ? texto + ' ' + doBanco : texto).slice(0, 250);
}

/**
 * A regra que a tela oferece ao "Criar regra" de uma linha: o favorecido pelo CPF/CNPJ quando o histórico tem; senão o
 * texto do histórico sem números (o que muda de um mês para o outro: documento, NSU, data), no sentido da linha. O número
 * do meio vira * ("PIX EMIT 123456 JOAO" → "PIX EMIT*JOAO"): juntar com espaço dava uma regra que nem a própria linha
 * pegava (17/12/2026); o das pontas só sai.
 */
export function regraSugerida(linha: { historico: string; valor: number }, cnpjDaEmpresa?: string, razaoDaEmpresa?: string): Pick<RegraDoLancatudo, 'tipo' | 'expressao' | 'sentido'> {
  const sentido: SentidoDaRegra = linha.valor > 0 ? 'entrada' : 'saida';
  // as regras olham o histórico sem o bloco do pagador: a expressão com o nome da empresa não pegava nem a própria linha (28/12/2026);
  // tirado antes de procurar o documento: sem o CNPJ no Cadastro, o da própria empresa virava o favorecido (30/12/2026)
  const texto = semOPagador(linha.historico, cnpjDaEmpresa, razaoDaEmpresa);
  const doc = documentoNoHistorico(texto, cnpjDaEmpresa);
  if (doc) return { tipo: 'favorecido', expressao: doc, sentido };
  const trechos: string[][] = [[]];
  for (const p of texto.toUpperCase().split(/\s+/).filter(Boolean)) {
    if (/\d/.test(p)) { if (trechos[trechos.length - 1].length) trechos.push([]); } else trechos[trechos.length - 1].push(p);
  }
  // o trecho só de pontuação ("-") some na normalização: não pode virar parte do *
  const expressao = trechos.map(t => t.join(' ')).filter(t => normalizarTexto(t)).join('*');
  return { tipo: 'historico', expressao: expressao || linha.historico.trim(), sentido };
}
