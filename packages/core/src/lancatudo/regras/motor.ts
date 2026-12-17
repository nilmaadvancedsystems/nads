// O motor do Lançatudo: a regra que vale para uma linha do extrato e a chave do favorecido (para o que o nads aprende).
// Regra 'historico': a expressão no histórico do banco, sem acento e sem caixa; o * é "qualquer coisa no meio"
// ("PIX*RECEB" acha "PIX RECEBIDO JOAO"). Regra 'favorecido': todas as palavras do nome no histórico, em qualquer ordem,
// ou os dígitos do CPF/CNPJ (com ou sem pontuação). Entre várias que casam, vale a da conta bancária antes da de todas,
// depois a do favorecido (CPF/CNPJ antes do nome) antes da de texto, e depois a de expressão mais longa (a mais específica).
// As duas da aplicação automática ficam abaixo de todas (17/12/2026).
import { cnpjValido, cpfValido } from '../../empresas/cadastro/receita';
import { normalizarTexto } from '../../formatos';
import type { RegraDoLancatudo, SentidoDaRegra } from '../tipos';

/** O histórico do extrato como vai no lançamento: sem o "0" solto do documento e sem espaço repetido (até 250 letras). */
export function historicoLimpo(h: string): string {
  return (h.split(/\s+/).filter(t => t && t !== '0').join(' ').trim() || h.trim()).slice(0, 250);
}

/** Os dígitos do histórico, com a pontuação de CPF/CNPJ tirada ("12.345.678/0001-90" → "12345678000190"). */
function digitosDoTexto(h: string): string {
  return h.replace(/(\d)[./-](?=\d)/g, '$1');
}

/**
 * O CPF ou o CNPJ que aparece no histórico (11 ou 14 dígitos seguidos), ou null. Só vale com o dígito verificador certo:
 * o número da transação ("Pix - Recebido 10.609.431.211.242", "Cielo 47.206.312.001") virava documento falso; e o CNPJ da
 * própria empresa (que o leitor junta da linha de cima) nunca é o favorecido: passa para o próximo (17/12/2026).
 */
export function documentoNoHistorico(h: string, cnpjDaEmpresa?: string): string | null {
  const propria = semZerosDoCpf((cnpjDaEmpresa || '').replace(/\D/g, ''));
  for (const m of digitosDoTexto(h).matchAll(/(?<!\d)(\d{14}|\d{11})(?!\d)/g)) {
    const d = m[1];
    if (propria && semZerosDoCpf(d) === propria) continue;
    // o BB imprime o CPF com 14 dígitos ("00052998224725"): vale como está, para não mudar a chave já gravada (17/12/2026)
    if (d.length === 14 ? cnpjValido(d) || (d.startsWith('000') && cpfValido(d.slice(3))) : cpfValido(d)) return d;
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
  const palavras = normalizarTexto(historico).split(' ').filter(p => p && !/\d/.test(p));
  const nome = palavras.filter(p => !DA_TRANSACAO.has(p) && p.length > 1);
  if (!nome.some(p => !GENERICAS.has(p))) return null;
  return 'nome:' + nome.join(' ');
}

/** A chave com o sentido (o mesmo favorecido pode ser cliente na entrada e fornecedor na saída). */
export function chaveLembrada(historico: string, valor: number, cnpjDaEmpresa?: string): string | null {
  const k = chaveDoFavorecido(historico, cnpjDaEmpresa);
  return k ? (valor > 0 ? 'e:' : 's:') + k : null;
}

const valeNoSentido = (s: SentidoDaRegra, valor: number) => s === 'ambos' || (s === 'entrada' ? valor > 0 : valor < 0);

/** A regra casa com o histórico (sem olhar sentido nem banco)? */
export function expressaoCasa(r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>, historico: string): boolean {
  const exp = r.expressao.trim();
  if (!exp) return false;
  if (r.tipo === 'favorecido') {
    // só dígitos (o CPF/CNPJ, com ou sem pontuação): o mesmo número inteiro no histórico
    if (/^[\d\s./-]+$/.test(exp)) return (digitosDoTexto(historico).match(/\d+/g) ?? ([] as string[])).includes(exp.replace(/\D/g, ''));
    const doHist = new Set(normalizarTexto(historico).split(' '));
    const doNome = normalizarTexto(exp).split(' ').filter(Boolean);
    return doNome.length > 0 && doNome.every(p => doHist.has(p));
  }
  const texto = ' ' + normalizarTexto(historico) + ' ';
  const partes = exp.split('*').map(p => normalizarTexto(p)).filter(Boolean);
  if (!partes.length) return false;
  if (casaEmOrdem(partes, texto)) return true;
  // 54-S1 (17/12/2026): o número do documento entra no meio do histórico ("RESGATE FUNDOS 52647 AUTOMATICO", "PIX
  // RECEBIDO 650339 REM") e a regra do Mister, sem *, não casava; a regra sem número tenta sem os números soltos (4 ou
  // mais dígitos). A ordem continua valendo; a regra com número continua exigindo o número (os históricos já gravados).
  if (/\d/.test(partes.join(''))) return false;
  const semNumeros = texto.replace(/ \d{4,}(?= )/g, '');
  return semNumeros !== texto && casaEmOrdem(partes, semNumeros);
}

/** As partes aparecem no texto, nesta ordem. */
function casaEmOrdem(partes: readonly string[], texto: string): boolean {
  let de = 0;
  for (const p of partes) {
    const i = texto.indexOf(p, de);
    if (i < 0) return false;
    de = i + p.length;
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
function aplicacaoCasa(exp: string, historico: string): boolean {
  const op = normalizarTexto(exp).replace(/ /g, '');
  const palavras = normalizarTexto(historico).split(' ');
  if (!op || palavras.some(p => FORA_DA_APLICACAO.test(p))) return false;
  return palavras.some(p => p.startsWith(op) && SUFIXO_DA_OPERACAO.test(p.slice(op.length)));
}

/** A regra vale para a linha (expressão, sentido e conta bancária)? */
export function regraCasa(r: RegraDoLancatudo, linha: { historico: string; valor: number }, banco: string): boolean {
  if (r.banco && r.banco !== banco) return false;
  if (!r.conta || !valeNoSentido(r.sentido, linha.valor)) return false;
  if (ehDaAplicacaoAutomatica(r)) return aplicacaoCasa(r.expressao, linha.historico);
  return expressaoCasa(r, linha.historico);
}

/** Quem é a própria empresa (o CNPJ e, quando vem, a razão social), para o motor não confundir com o favorecido. */
export interface EmpresaDasRegras {
  cnpj?: string;
  razaoSocial?: string;
}

/**
 * A regra que vale para a linha: a da conta bancária antes da de todas; depois a do favorecido; depois a mais longa. A de
 * favorecido com o nome ou o CNPJ da própria empresa (o Mister importou) perde de qualquer outra: no Pix pago do Sicoob o
 * extrato traz o bloco do pagador, e ela vencia a regra certa (292-S2, 17/12/2026). Sozinha, ainda vale (a transferência
 * para a própria empresa).
 */
export function regraDaLinha(regras: readonly RegraDoLancatudo[], linha: { historico: string; valor: number }, banco: string, propria?: EmpresaDasRegras): RegraDoLancatudo | null {
  let melhor: RegraDoLancatudo | null = null;
  for (const r of regras) {
    if (!regraCasa(r, linha, banco)) continue;
    if (!melhor || mais(r, melhor, propria)) melhor = r;
  }
  return melhor;
}

// 17/12/2026: a do favorecido (o CPF/CNPJ +500, o nome +250) ganha da de texto mais longa ("PIX EMITIDO OUTRA IF" ganhava
// do CNPJ do fornecedor); o documento mede só os dígitos (a pontuação digitada mudava o peso); a aplicação automática
// fica abaixo de toda regra da pessoa; a da própria empresa, acima só da aplicação automática
const ehDocumento = (r: RegraDoLancatudo) => r.tipo === 'favorecido' && /^[\d\s./-]+$/.test(r.expressao.trim());
const peso = (r: RegraDoLancatudo, propria?: EmpresaDasRegras) => {
  if (ehDaAplicacaoAutomatica(r)) return -1;
  if (propria && ehDaPropriaEmpresa(r, propria)) return 0;
  if (ehDocumento(r)) return (r.banco ? 1000 : 0) + 500 + r.expressao.replace(/\D/g, '').length;
  return (r.banco ? 1000 : 0) + (r.tipo === 'favorecido' ? 250 : 0) + normalizarTexto(r.expressao).length;
};
const mais = (a: RegraDoLancatudo, b: RegraDoLancatudo, propria?: EmpresaDasRegras) => {
  const pa = peso(a, propria), pb = peso(b, propria);
  return pa > pb || (pa === pb && a.criadaEm > b.criadaEm);
};

/**
 * A regra de favorecido é a da própria empresa? Pelo CNPJ (os dígitos iguais) ou pelo nome: a primeira palavra é a da razão
 * social e as outras estão nela ("FITO ALIMENTOS LTDA" na "FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA"); a última pode vir
 * cortada pelo banco ("... ALIMENTOS L"). O número na frente ("21.824-3 / FITO ...", a conta do Mister) não conta (17/12/2026).
 */
export function ehDaPropriaEmpresa(r: Pick<RegraDoLancatudo, 'tipo' | 'expressao'>, propria: EmpresaDasRegras): boolean {
  if (r.tipo !== 'favorecido') return false;
  const cnpj = semZerosDoCpf((propria.cnpj || '').replace(/\D/g, ''));
  if (/^[\d\s./-]+$/.test(r.expressao.trim())) return !!cnpj && semZerosDoCpf(r.expressao.replace(/\D/g, '')) === cnpj;
  const razao = normalizarTexto(propria.razaoSocial || '').split(' ').filter(Boolean);
  const nome = normalizarTexto(r.expressao).split(' ').filter(p => p && !/\d/.test(p));
  if (!razao.length || !nome.length || nome[0] !== razao[0]) return false;
  return nome.every((p, i) => razao.includes(p) || (i === nome.length - 1 && razao.some(x => x.startsWith(p))));
}

/**
 * O histórico para as regras sem o bloco do pagador: no Pix pago do Sicoob o extrato junta "Transferência Pix <nome da
 * própria empresa> <CNPJ dela>" ao favorecido, e a regra com o nome da empresa casava (292-S2, 17/12/2026). A âncora é o
 * CNPJ da empresa (com ou sem pontuação); sem ele no cadastro (a 292 não tem), um CNPJ logo depois do começo da razão
 * social (o banco corta o nome: "... ALIMENTOS L"). O nome antes do CNPJ sai até o "Transferência Pix" ou até onde for o
 * começo da razão social; com o CNPJ e sem a razão nem a marca, sai só o CNPJ. O histórico do lançamento não muda.
 */
export function semOPagador(h: string, cnpjDaEmpresa?: string, razaoSocial?: string): string {
  const d = (cnpjDaEmpresa || '').replace(/\D/g, '');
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
  if (d.length === 14 || d.length === 11) m = new RegExp('(?<!\\d)' + d.split('').join('[\\s./-]?') + '(?!\\d)').exec(h);
  else if (razao) {
    // sem o CNPJ: o número com cara de CNPJ logo depois de pelo menos duas palavras da razão social
    for (const x of h.matchAll(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}[\s/]?\d{4}-?\d{2}(?!\d)/g)) if (nomeNoFim(h.slice(0, x.index), 2)) { m = x; break; }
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
export function regraSugerida(linha: { historico: string; valor: number }, cnpjDaEmpresa?: string): Pick<RegraDoLancatudo, 'tipo' | 'expressao' | 'sentido'> {
  const sentido: SentidoDaRegra = linha.valor > 0 ? 'entrada' : 'saida';
  const doc = documentoNoHistorico(linha.historico, cnpjDaEmpresa);
  if (doc) return { tipo: 'favorecido', expressao: doc, sentido };
  const trechos: string[][] = [[]];
  for (const p of linha.historico.toUpperCase().split(/\s+/).filter(Boolean)) {
    if (/\d/.test(p)) { if (trechos[trechos.length - 1].length) trechos.push([]); } else trechos[trechos.length - 1].push(p);
  }
  // o trecho só de pontuação ("-") some na normalização: não pode virar parte do *
  const expressao = trechos.map(t => t.join(' ')).filter(t => normalizarTexto(t)).join('*');
  return { tipo: 'historico', expressao: expressao || linha.historico.trim(), sentido };
}
