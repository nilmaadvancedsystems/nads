// Os comprovantes no Lançatudo (18/11/2026: "quero a opção de adicionar comprovantes, não só extratos"; "com os comprovantes
// tem como saber o cliente e afins, de maneira mais fácil; ele também precisa puxar os comprovantes do drive"). O comprovante
// (o Pix, a TED, o boleto pago, a guia) é lido: a data, o valor, quem recebeu (ou quem pagou, no recebido) e o CPF/CNPJ. Ele
// casa com a linha do extrato pelo valor e pela data (até 3 dias), e o CPF/CNPJ e o nome dele ajudam a achar a conta: as
// regras de favorecido e as contas aprendidas olham também o comprovante. Do PDF só ficam esses dados; o arquivo fica no Drive
// (ou no computador de quem enviou).
import { normalizarTexto } from '../../formatos';
import type { ItemDeTexto } from '../../extratudo/extrator/regras/extrato';

export type TipoDeComprovante = 'pix' | 'transferencia' | 'boleto' | 'guia' | 'outro';

export interface ComprovanteDoLancatudo {
  id: string;
  /** o nome do arquivo */
  nome: string;
  /** o arquivo no Drive (sem = veio do computador) */
  driveId?: string;
  /** a página do arquivo, quando um PDF traz vários comprovantes, um por página (16/12/2026); sem = o arquivo inteiro */
  pagina?: number;
  /** 'aaaa-mm-dd' ('' = não achou) */
  data: string;
  /** centavos, sempre positivo (0 = não achou) */
  valor: number;
  /** quem recebeu (no pago) ou quem pagou (no recebido) */
  favorecido: string;
  /** o CPF/CNPJ do favorecido, só dígitos ('' = não achou) */
  documento: string;
  tipo: TipoDeComprovante;
  /** o comprovante é de dinheiro que entrou (o Pix recebido, o crédito) */
  recebido?: boolean;
  /** os acréscimos e o abatimento do pagamento, em centavos, quando o comprovante traz (16/12/2026, as colunas do Mister) */
  juros?: number;
  multa?: number;
  desconto?: number;
  /** a linha do extrato escolhida pela pessoa (vale mais que o casamento automático) */
  linha?: string;
  /** ISO e quem pôs */
  em: string;
  por: string;
}

/** 17/12/2026: com os juros, a multa e o desconto que o comprovante traz (só quando há, > 0) */
export type ComprovanteLido = Pick<ComprovanteDoLancatudo, 'data' | 'valor' | 'favorecido' | 'documento' | 'tipo' | 'recebido' | 'juros' | 'multa' | 'desconto'>;

/** O texto do PDF (ou do OCR) em linhas: os pedaços da mesma altura, da esquerda para a direita. */
export function textoEmLinhas(paginas: readonly (readonly ItemDeTexto[])[]): string {
  const out: string[] = [];
  for (const p of paginas) {
    const linhas: { y: number; itens: ItemDeTexto[] }[] = [];
    for (const i of p) {
      if (!i.texto.trim()) continue;
      const l = linhas.find(x => Math.abs(x.y - i.y) <= 3);
      if (l) l.itens.push(i); else linhas.push({ y: i.y, itens: [i] });
    }
    linhas.sort((a, b) => b.y - a.y);
    for (const l of linhas) out.push(l.itens.sort((a, b) => a.x - b.x).map(i => i.texto.trim()).join(' ').replace(/\s+/g, ' '));
  }
  return out.join('\n');
}

const VALOR = /R\$\s*(-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{2})/;
/** o valor sem R$ (17/12/2026): inteiro, sem começar no meio do número ("Valor 2468,13" do Pix Sicoob virava 468,13) */
const VALOR_SEM_RS = /(?<![\d.,])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/;
const DATA = /(?<!\d)(\d{2})\/(\d{2})\/(\d{4})(?!\d)/;
const DATA_G = new RegExp(DATA.source, 'g');
/** a data ISO do Pix Sicoob, "2026-09-03 09:08:07.123" (17/12/2026) */
const DATA_ISO = /(?<![\dA-Za-z])(\d{4})-(\d{2})-(\d{2})(?!\d)/;
const DATA_ISO_G = new RegExp(DATA_ISO.source, 'g');
/**
 * O CPF/CNPJ. 17/12/2026: aceita o CNPJ do BB sem o zero da esquerda ("2.345.678/0001-90", com os pontos); não começa
 * depois de ponto ("00.123456789-01" é o número da guia) nem acaba antes de hífen ("85800000001-2" é o código de barras).
 */
const DOC = /(?<![\d*.])(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?![\d*-])/g;
/** só os dígitos; o CNPJ sem o zero da esquerda volta a ter 14 */
const soDigitos = (s: string) => { const d = s.replace(/\D/g, ''); return d.length === 13 ? '0' + d : d; };
/** minúsculas e sem acento, do mesmo tamanho do original (para recortar o nome pela posição) */
const baixa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/**
 * O rótulo de quem recebe (no pago); "para" e "destino" só no começo da linha. 17/12/2026: "pago para" (Pix do BB),
 * "transferido para" (transferência do BB) e "Crédito :" sozinho na linha (transferência do Sicoob); o "Banco Recebedor"
 * da CAIXA é o banco, não quem recebeu. "Reneficiario" é o OCR do BB escaneado (o B vira R).
 */
const RECEBEDOR = /\b(favorecido|destinatario|[br]eneficiario|(?<!banco )recebedor|quem recebeu|conta destino|conta creditada|cedente|pago para|transferido para)\b|^(para|destino)\b|^credito\s*:?$/;
/** o rótulo de quem paga; "de" e "origem" só no começo da linha; "Débito :" sozinho na linha (Sicoob, 17/12/2026) */
const PAGADOR = /\b(pagador|quem pagou|remetente|conta origem|conta debitada|sacado)\b|^(de|origem)\b|^debito\s*:?$/;
/** o que não é nome (os rótulos que vêm na linha do nome ou logo depois; 17/12/2026: os títulos de seção do Sicoob) */
const ROTULO = /^(nome|razao social|cpf|cnpj|documento|instituicao|banco|agencia|conta|chave|tipo|valor|data|id|autenticacao|codigo|situacao|detalhes|dados (do|da|de))\b/;
/**
 * A linha onde o número não é o CPF/CNPJ de ninguém (17/12/2026): o código de barras e a linha digitável (e a continuação,
 * só números), o código da operação e o número do documento.
 */
function semDocumento(norm: string): boolean {
  if (/\b(codigo de barras|linha digitavel|codigo da operacao|nsu)\b/.test(norm)) return true;
  if (/^(numero|nr|n) (do )?documento\b/.test(norm)) return true;
  return /^[\d ]+$/.test(norm) && norm.replace(/\D/g, '').length >= 20;
}

/**
 * O telefone na linha (17/12/2026): o da Ouvidoria e do SAC (o 0800 sem espaços tem 11 dígitos e passava por CPF). Sai
 * só o telefone, não a linha: o CNPJ pode vir na mesma linha ("CNPJ ... Fone (31) ...").
 */
const TELEFONE = /\b(ouvidoria|sac|alo caixa|telefone|fone|tel)\b[^a-z]*|(?<!\d)0800[\d .-]*/g;

/** O primeiro CPF/CNPJ inteiro (sem *) da linha, sem o telefone e fora das linhas de código (17/12/2026). */
function documentoDaLinha(linha: string, norm: string, b: string): string {
  if (semDocumento(norm)) return '';
  let l = linha;
  for (const m of b.matchAll(TELEFONE)) l = l.slice(0, m.index) + ' '.repeat(m[0].length) + l.slice((m.index ?? 0) + m[0].length);
  const chave = /\bchave\b/.test(norm);
  for (const m of l.matchAll(DOC)) {
    // na chave Pix, 11 dígitos soltos tanto são CPF quanto celular (DDD + 9 dígitos): não servem. O CNPJ e o CPF com os
    // pontos servem: a chave é de quem recebe
    if (chave && /^\d{11}$/.test(m[0])) continue;
    return soDigitos(m[0]);
  }
  return '';
}

const centavos = (s: string) => Math.round(Number(s.replace(/\./g, '').replace(',', '.')) * 100);

/**
 * O "DAS" da guia, linha a linha (17/12/2026): "das" é palavra comum ("Informações das partes") e fazia do Pix uma guia.
 * Vale no começo da linha, no fim de "pagamento de DAS" ou antes de simples, mei, documento ou número (o "das" solto no
 * fim da linha também é palavra comum: "Informações das" quebrado, o sobrenome).
 */
const DAS_DA_GUIA = /^das\b|\b(pagamento|guia|recolhimento) (de |do )?das$|\bdas (do |de )?(simples|mei|documento|\d)/;

/**
 * 17/12/2026: o convênio da Secretaria da Fazenda ("Convenio SECRET. FAZENDA MG", no BB) é guia; o "PAGAMENTO DE TITULOS"
 * do BB (plural) é boleto.
 */
function tipoDoTexto(norm: readonly string[]): TipoDeComprovante {
  const t = norm.join(' ');
  if (/\b(darf|gps|gare|dae|fgts|grrf|guia|documento de arrecadacao|sefaz)\b|\bsecret(aria)?( de estado)?( de| da)? fazenda\b/.test(t) || norm.some(l => DAS_DA_GUIA.test(l))) return 'guia';
  if (/\bpix\b/.test(t)) return 'pix';
  if (/\b(boleto|codigo de barras|linha digitavel|titulos?)\b/.test(t)) return 'boleto';
  if (/\b(ted|doc|transferencia|tef)\b/.test(t)) return 'transferencia';
  return 'outro';
}

/**
 * O que não é comprovante de pagamento (17/12/2026): o extrato (dava um "comprovante" com valor, data e CPF tirados de
 * lançamentos quaisquer) e a aplicação ou o resgate (dinheiro da própria empresa, não tem favorecido). Sai null, como o
 * arquivo sem valor: a tela diz que não leu, em vez de gravar um comprovante errado.
 */
function naoEPagamento(norm: readonly string[], bx: readonly string[]): boolean {
  // o extrato pelo título (o rodapé do comprovante pode falar do "extrato de conta corrente") ou pelo saldo anterior com
  // as linhas de lançamento, cada uma começando pela data
  if (norm.slice(0, 8).some(l => /^extrato\b/.test(l))) return true;
  if (norm.some(l => /\bsaldo anterior\b/.test(l)) && bx.filter(l => /^\d{2}\/\d{2}\b/.test(l)).length >= 3) return true;
  // a aplicação e o resgate só sem sinal de pagamento ("Resgate automático para cobrir o pagamento" no boleto não conta)
  if (/\b(pix|boleto|beneficiario|favorecido|destinatario|recebedor|cedente|pago para|transferido para|codigo de barras|linha digitavel)\b/.test(norm.join(' '))) return false;
  return norm.slice(0, 12).some(l => /^(comprovante (de )?)?(aplicacao|resgate)\b|\bcomprovante de (aplicacao|resgate)\b|\b(aplicacao|resgate) (em |de |no |na )?(fundos?|cdb|rdb|lci|lca|poupanca|renda fixa|bb rf|rf )|\bempresa agil\b/.test(l));
}

/** a linha só com o rótulo, sem o valor (o BB escaneado, 17/12/2026: "DATA DO PAGAMENTO" numa linha, a data em outra) */
const SO_ROTULO = /^(data (de|do|da) [a-z ]+|valor( (de|do|da))? [a-z ]+|valor|nr documento|nr autenticacao|nosso numero|convenio)$/;
/** a linha só com números (o valor, a data, o número do documento) */
const soNumeros = (l: string | undefined) => !!l && /\d/.test(l) && /^[\s\d.,/:-]+$/.test(l);

/**
 * O valor do rótulo está na linha de cima (17/12/2026)? No BB escaneado o rótulo fica à esquerda e o valor à direita; com a
 * folha torta o valor cai numa linha à parte, acima ou abaixo do rótulo, e a página inteira entorta para o mesmo lado. Acima
 * quando mais rótulos sozinhos têm só números na linha de cima que na de baixo (o último rótulo não tem valor embaixo).
 */
function valorAcima(linhas: readonly string[], norm: readonly string[]): boolean {
  let acima = 0, abaixo = 0;
  for (let i = 0; i < linhas.length; i++) {
    if (!SO_ROTULO.test(norm[i])) continue;
    if (soNumeros(linhas[i - 1])) acima++;
    if (soNumeros(linhas[i + 1])) abaixo++;
  }
  return acima > abaixo;
}

/** o primeiro valor do texto (R$ antes do número sem R$) */
function valorEm(s: string | undefined): number {
  if (!s) return 0;
  const m = VALOR.exec(s) || VALOR_SEM_RS.exec(s);
  return m ? Math.abs(centavos(m[1])) : 0;
}

/**
 * O valor do rótulo da linha i (17/12/2026): o que vem depois do rótulo na mesma linha ("VALOR DO DOCUMENTO 32.700,00 VALOR
 * COBRADO 32.760,00": o do cobrado, não o primeiro), senão o R$ da linha, o R$ da linha de baixo, o número da linha (antes do
 * rótulo: "17.070,00 VALOR DO DOCUMENTO") e, com o rótulo sozinho, a linha só de números de cima (valorAcima) ou de baixo.
 */
function valorDoRotulo(linhas: readonly string[], bx: readonly string[], i: number, r: RegExp, acima: boolean): number {
  const m = r.exec(bx[i]);
  const depois = m ? valorEm(linhas[i].slice(m.index + m[0].length)) : 0;
  if (depois) return depois;
  const rs = VALOR.exec(linhas[i]) || (linhas[i + 1] ? VALOR.exec(linhas[i + 1]) : null) || VALOR_SEM_RS.exec(linhas[i]);
  if (rs) return Math.abs(centavos(rs[1]));
  for (const j of acima ? [i - 1, i + 1] : [i + 1]) if (soNumeros(linhas[j])) { const v = valorEm(linhas[j]); if (v) return v; }
  return 0;
}

/**
 * O valor: o da linha com o rótulo mais forte (valor pago, valor total…), senão o primeiro R$ do comprovante. 17/12/2026:
 * "Pago : R$ ..." do boleto Sicoob e o "VALOR COBRADO" do BB: o que saiu da conta (com juros e multa) é o que casa com o
 * extrato; o do documento fica para os acréscimos (acrescimosDoTexto).
 */
function valorDoTexto(linhas: string[], norm: string[], bx: string[], acima: boolean): number {
  const rotulos = [/valor (pago|total|do pagamento|cobrado|da transferencia|do pix|transferido|debitado)|^pago\s*:/, /\bvalor\b/];
  for (const r of rotulos) {
    for (let i = 0; i < linhas.length; i++) {
      if (!(r.test(norm[i]) || r.test(bx[i])) || /\b(desconto|juros|multa|tarifa)\b/.test(norm[i])) continue;
      const v = valorDoRotulo(linhas, bx, i, r, acima);
      if (v) return v;
    }
  }
  const m = VALOR.exec(linhas.join('\n'));
  return m ? Math.abs(centavos(m[1])) : 0;
}

type Acrescimos = Pick<ComprovanteLido, 'juros' | 'multa' | 'desconto'>;

/**
 * Os juros, a multa e o desconto do comprovante (17/12/2026), em centavos, só os maiores que zero: o valor de cada rótulo na
 * mesma linha ("Juros/Multa : R$ 10,00" do Sicoob vai para os juros). Sem nenhum desses rótulos, a diferença entre o pago e
 * o valor do documento ("VALOR DO DOCUMENTO 32.700,00 / VALOR COBRADO 32.760,00" do BB): a mais são juros, a menos é desconto
 * (até a metade do pago: mais que isso é o OCR que errou um dos dois).
 */
function acrescimosDoTexto(linhas: string[], bx: string[], acima: boolean, pago: number): Acrescimos {
  const soma = (r: RegExp, fora?: RegExp) => {
    let t = 0, achou = false;
    for (let i = 0; i < linhas.length; i++) {
      const m = r.exec(bx[i]);
      if (!m || fora?.test(bx[i])) continue;
      achou = true;
      t += valorEm(linhas[i].slice(m.index + m[0].length));
    }
    return { t, achou };
  };
  const juros = soma(/\b(juros|outros encargos)\b/);
  const multa = soma(/\bmulta\b/, /\bjuros\b/);
  const desconto = soma(/\b(desconto|abatimento|outras deducoes)\b/);
  const out: Acrescimos = {};
  if (juros.achou || multa.achou || desconto.achou) {
    if (juros.t) out.juros = juros.t;
    if (multa.t) out.multa = multa.t;
    if (desconto.t) out.desconto = desconto.t;
    return out;
  }
  const r = /valor do documento|valor nominal|^documento\s*:/;
  const i = bx.findIndex(l => r.test(l));
  const doDocumento = i >= 0 ? valorDoRotulo(linhas, bx, i, r, acima) : 0;
  const dif = pago - doDocumento;
  if (doDocumento && dif && Math.abs(dif) <= pago / 2) {
    if (dif > 0) out.juros = dif; else out.desconto = -dif;
  }
  return out;
}

/**
 * A data dd/mm/aaaa que existe (17/12/2026: o OCR lê "08/09/2026" como "88/09/2026", e o 2026-09-88 passava): o dia de 1 ao
 * último do mês e o mês de 1 a 12.
 */
function dataQueExiste(dia: string, mes: string, ano: string): string {
  const d = Number(dia), m = Number(mes), a = Number(ano);
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(a, m, 0)).getUTCDate()) return '';
  return ano + '-' + mes + '-' + dia;
}

/** a primeira data que existe na linha, dd/mm/aaaa ou aaaa-mm-dd, em 'aaaa-mm-dd' (a que não existe é pulada) */
function dataDaLinha(l: string | undefined): string {
  if (!l) return '';
  for (const m of l.matchAll(DATA_G)) { const d = dataQueExiste(m[1], m[2], m[3]); if (d) return d; }
  for (const m of l.matchAll(DATA_ISO_G)) { const d = dataQueExiste(m[3], m[2], m[1]); if (d) return d; }
  return '';
}
/** a linha tem alguma coisa com cara de data, mesmo que não exista */
const temData = (l: string | undefined) => !!l && (DATA.test(l) || DATA_ISO.test(l));

/**
 * A data do pagamento (não o vencimento nem a emissão), senão a primeira do comprovante. 17/12/2026: "Pagamento : dd/mm"
 * no começo da linha (boleto Sicoob), "Data do lançamento" e a data ISO; sem rótulo, a data com hora das primeiras linhas
 * (a emissão do PDF, "01/10/2026 08:00:02") só vale se não houver outra. No BB escaneado a data pode estar na linha de cima
 * do rótulo (valorAcima). A data do pagamento que não existe ("88/09/2026", o OCR) deixa o comprovante sem data: a emissão
 * ou o vencimento no lugar dela seriam um chute (o sem data casa pelo valor, depois dos que têm data).
 */
function dataDoTexto(linhas: string[], norm: string[], bx: string[], acima: boolean): string {
  const rotulos = [/data (do|de|da) (pagamento|debito|transferencia|transacao|efetivacao|credito|lancamento|arrecadacao)|pago em|realizad[oa] em|efetivad[oa] em|^pagamento\s*:/, /\bdata\b/];
  let ilegivel = false;
  for (const [k, r] of rotulos.entries()) {
    for (let i = 0; i < linhas.length; i++) {
      if (!(r.test(norm[i]) || r.test(bx[i])) || /vencimento|emissao|documento|nascimento/.test(norm[i])) continue;
      const vizinhas = acima && soNumeros(linhas[i - 1]) ? [i - 1, i + 1] : [i + 1];
      for (const j of [i, ...vizinhas]) {
        const d = dataDaLinha(linhas[j]);
        if (d) return d;
        if (k === 0 && temData(linhas[j])) { ilegivel = true; break; }
      }
    }
    if (ilegivel) return '';
  }
  const cabecalho = (i: number) => i < 5 && /\d{2}[:.]\d{2}[:.]\d{2}/.test(linhas[i]);
  for (const pulaCabecalho of [true, false]) {
    for (let i = 0; i < linhas.length; i++) {
      if (/vencimento/.test(norm[i]) || (pulaCabecalho && cabecalho(i))) continue;
      const d = dataDaLinha(linhas[i]);
      if (d) return d;
    }
  }
  return '';
}

/** O nome que vem depois do rótulo na mesma linha, ou nas linhas de baixo (pulando os rótulos e os números). */
function nomeDepois(linhas: string[], bx: string[], i: number, rotulo: RegExp): string {
  const limpa = (s: string) => s.replace(DOC, ' ').replace(/\b(cpf|cnpj)\b.*$/i, '').replace(/^[\s:.\-–]+|[\s:.\-–]+$/g, '').replace(/\s+/g, ' ').trim();
  const ehNome = (s: string) => {
    const n = normalizarTexto(s);
    return /[a-z]{3}/.test(n) && !ROTULO.test(n) && !RECEBEDOR.test(n) && !PAGADOR.test(n) && !/\d{3}/.test(s);
  };
  // 17/12/2026: "Nome/Razão Social :" e "Nome Fantasia :" (Sicoob, CAIXA), "CLIENTE:" (transferência do BB), "Conta : n / NOME"
  // (transferência do Sicoob) e o começo do CNPJ antes do nome do MEI ("Nome 12 345 678 FULANO", Pix Sicoob)
  const tiraRotulo = (s: string) => s
    .replace(/^\s*(nome\s*\/\s*raz[aã]o\s+social|nome\s+fantasia|raz[aã]o\s+social|nome)\s*[:\-–]?\s*/i, '')
    // o "cliente" só com dois-pontos: sem eles é o começo do nome ("CLIENTE EXEMPLO LTDA")
    .replace(/^\s*cliente\s*:\s*/i, '')
    .replace(/^\s*conta\s*:\s*[\d.-]+\s*\/\s*/i, '')
    // só a raiz do CNPJ (8 dígitos, "12 345 678"): o nome pode começar por número ("4 RODAS PECAS")
    .replace(/^\d{2}[\s.]?\d{3}[\s.]?\d{3}\s+(?=\p{L})/u, '');
  // na mesma linha: o que vem depois do rótulo ("Favorecido: JOÃO DA SILVA")
  const m = rotulo.exec(bx[i]);
  if (m) {
    // o "FINAL" do "BENEFICIÁRIO FINAL:" e do "Pagador Final / Efetivo" não é o nome (17/12/2026: virava o favorecido "FINAL")
    const resto = linhas[i].slice(m.index + m[0].length).replace(/^\s*final\b(\s*[/\-–]\s*(efetivo|correntista))?/i, '');
    const r = limpa(tiraRotulo(resto.replace(/^\s*[:\-–]?\s*/, '')));
    if (r && ehNome(r)) return r;
  }
  for (let j = i + 1; j < Math.min(linhas.length, i + 5); j++) {
    if (RECEBEDOR.test(bx[j]) || PAGADOR.test(bx[j])) break;
    const r = limpa(tiraRotulo(linhas[j]));
    if (r && ehNome(r)) return r;
  }
  return '';
}

/** O primeiro CPF/CNPJ entre as linhas de..até (documentoDaLinha). */
function documentoEntre(linhas: string[], norm: string[], bx: string[], de: number, ate: number): string {
  for (let j = de; j < ate; j++) {
    const d = documentoDaLinha(linhas[j], norm[j], bx[j]);
    if (d) return d;
  }
  return '';
}

/** o rótulo do beneficiário final ("Reneficiario" é o OCR do BB escaneado) */
const FINAL = /\b[br]eneficiario final\b/;
/** o fim de um pedaço do comprovante: o rótulo de outra parte, ou os títulos "Datas :" e "Valores :" do Sicoob */
const FIM_DO_PEDACO = (n: string, b: string) => RECEBEDOR.test(b) || PAGADOR.test(b) || /^(datas|valores)$/.test(n);
/** o nome igual, ou um o começo do outro com 12+ letras (o banco corta o nome) */
function mesmoNome(a: string, b: string): boolean {
  const x = normalizarTexto(a), y = normalizarTexto(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 12 && (x.startsWith(y) || y.startsWith(x)));
}

/**
 * O beneficiário final (17/12/2026, o teste com a FITO): no boleto pago a um intermediário (o Mercado Pago, a factoring ou o
 * fomento), o "Beneficiário final" é o fornecedor de verdade, e é ele o favorecido para a contabilidade. Vale só quando é
 * outra pessoa: há banco que repete ali o próprio pagador (o boleto de honorários pago pelo cliente), e aí fica o beneficiário.
 * null = não tem, ou é o pagador.
 */
function beneficiarioFinal(linhas: string[], norm: string[], bx: string[]): { nome: string; documento: string } | null {
  const i = bx.findIndex(l => FINAL.test(l));
  if (i < 0) return null;
  let fim = Math.min(linhas.length, i + 6);
  for (let j = i + 1; j < fim; j++) if (FIM_DO_PEDACO(norm[j], bx[j])) { fim = j; break; }
  const nome = nomeDepois(linhas, bx, i, FINAL);
  const documento = documentoEntre(linhas, norm, bx, i, fim);
  if (!nome && !documento) return null;
  // quem pagou: cada pedaço do pagador ("Pagador Final / Efetivo", "Pagador Sacado"…) e o "CLIENTE:" da conta
  for (let k = 0; k < linhas.length; k++) {
    if (k === i) continue;
    if (/^cliente\s*:/.test(bx[k]) && nome && mesmoNome(nome, linhas[k].replace(/^\s*cliente\s*:\s*/i, ''))) return null;
    if (!PAGADOR.test(bx[k]) || RECEBEDOR.test(bx[k])) continue;
    let ate = Math.min(linhas.length, k + 6);
    for (let j = k + 1; j < ate; j++) if (FIM_DO_PEDACO(norm[j], bx[j])) { ate = j; break; }
    const doPagador = documentoEntre(linhas, norm, bx, k, ate);
    if (documento && doPagador === documento) return null;
    const nomeDoPagador = nomeDepois(linhas, bx, k, PAGADOR);
    if (nome && nomeDoPagador && mesmoNome(nome, nomeDoPagador) && (!documento || !doPagador)) return null;
  }
  return { nome, documento };
}

/**
 * O "LTDA" que o OCR lê "LIDA" ou "LTOA" no fim do nome da empresa (17/12/2026, o BB escaneado: "SADA COMBUSTIVEIS LIDA").
 * Só a palavra solta no fim: no meio do nome pode ser palavra de verdade.
 */
const ltdaDoOcr = (nome: string) => nome.replace(/\s(LIDA|LTOA)\.?$/i, ' LTDA');

/**
 * Lê o comprovante pelo texto em linhas (textoEmLinhas). O favorecido é quem está do lado de quem recebe (favorecido,
 * destinatário, beneficiário, recebedor, "para"); no Pix recebido, quem pagou. Sem achar o valor, null (não é comprovante);
 * o extrato, a aplicação e o resgate também (17/12/2026).
 */
export function lerComprovante(texto: string): ComprovanteLido | null {
  const linhas = texto.split('\n').map(l => l.trim()).filter(Boolean);
  const norm = linhas.map(l => normalizarTexto(l));
  const bx = linhas.map(baixa);
  const tudo = norm.join(' ');
  if (naoEPagamento(norm, bx)) return null;
  const acima = valorAcima(linhas, norm);
  const valor = valorDoTexto(linhas, norm, bx, acima);
  if (!valor) return null;
  const recebido = /\b(pix recebido|transferencia recebida|ted recebida|voce recebeu|recebimento de pix|credito recebido)\b/.test(tudo);
  const tipo = tipoDoTexto(norm);
  const lado = recebido ? PAGADOR : RECEBEDOR;
  const outro = recebido ? RECEBEDOR : PAGADOR;
  let favorecido = '';
  let documento = '';
  for (let i = 0; i < linhas.length; i++) {
    if (!lado.test(bx[i])) continue;
    // o pedaço deste lado: até o rótulo do outro lado
    let fim = linhas.length;
    for (let j = i + 1; j < linhas.length; j++) if (outro.test(bx[j]) && !lado.test(bx[j])) { fim = j; break; }
    const nome = nomeDepois(linhas, bx, i, lado);
    const doc = documentoEntre(linhas, norm, bx, i, fim);
    if (nome || doc) { favorecido = nome; documento = doc; break; }
  }
  // com o beneficiário final (o fornecedor por trás do intermediário), o favorecido e o CPF/CNPJ são dele (17/12/2026)
  const final = recebido ? null : beneficiarioFinal(linhas, norm, bx);
  if (final) { favorecido = final.nome; documento = final.documento; }
  // sem os rótulos: o CPF/CNPJ que não está do lado de quem paga. Na guia, não (17/12/2026): sem rótulo, o número que
  // aparece é o da própria guia, o código de barras ou o CNPJ de quem pagou, nunca o do órgão.
  if (!documento && tipo !== 'guia' && !final) {
    let doOutro = false;
    for (let i = 0; i < linhas.length; i++) {
      if (outro.test(bx[i])) doOutro = true;
      else if (lado.test(bx[i])) doOutro = false;
      if (doOutro) continue;
      documento = documentoDaLinha(linhas[i], norm[i], bx[i]);
      if (documento) break;
    }
  }
  return {
    data: dataDoTexto(linhas, norm, bx, acima), valor, favorecido: ltdaDoOcr(favorecido.toUpperCase()).slice(0, 80), documento, tipo,
    ...(recebido ? { recebido: true } : {}), ...acrescimosDoTexto(linhas, bx, acima, valor),
  };
}

const dias = (a: string, b: string) => Math.abs((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);

/**
 * O sentido (17/12/2026), o custo a mais da linha do lado errado (Infinity = não casa): o recebido só casa com a entrada
 * (o texto diz "recebido"). O boleto e a guia preferem a saída (o boleto pago casava com a entrada de mesmo valor do dia
 * anterior), mas ainda casam com a entrada quando ela é a única: o tipo vem de palavras do texto e erra (a liquidação de
 * título recebido vira "boleto", e há comprovantes gravados com o tipo errado). O Pix e a TED casam com os dois lados.
 */
function custoDoSentido(c: ComprovanteDoLancatudo, valor: number): number {
  if (c.recebido !== undefined) return (valor > 0) === c.recebido ? 0 : Infinity;
  if ((c.tipo === 'boleto' || c.tipo === 'guia') && valor > 0) return LADO_ERRADO;
  return 0;
}
/** mais que a janela inteira de datas mais o nome: o lado certo ganha de qualquer data */
const LADO_ERRADO = 10000;

/** o que não diz quem é no nome */
const NOME_VAZIO = new Set(['ltda', 'eireli', 'epp', 'me', 'sa', 'de', 'da', 'do', 'das', 'dos', 'e', 'cia']);

/**
 * O quanto a linha não tem o comprovante (17/12/2026), de 0 a 100: 0 = o CPF/CNPJ dele está no histórico do banco; senão,
 * a parte do nome do favorecido que não aparece (o banco corta o nome no fim, então vale a palavra cortada de 4+ letras).
 * Desempata os comprovantes de mesmo valor e dia, que antes iam pela ordem e trocavam as contas.
 */
function distanciaDoNome(c: ComprovanteDoLancatudo, historico: string | undefined): number {
  if (!historico) return 100;
  if (c.documento.length >= 11 && historico.replace(/\D/g, '').includes(c.documento)) return 0;
  const doBanco = normalizarTexto(historico).split(' ');
  const nome = normalizarTexto(c.favorecido).split(' ').filter(p => p.length >= 2 && !NOME_VAZIO.has(p));
  if (!nome.length) return 100;
  const tem = nome.filter(p => doBanco.some(b => b === p || (b.length >= 4 && p.startsWith(b)))).length;
  return Math.round(100 * (1 - tem / nome.length));
}

/**
 * O casamento de custo menor que casa o máximo (17/12/2026: o guloso, o par mais perto primeiro, deixava comprovante sem
 * linha quando dava para casar todos). Algoritmo húngaro (O(n²·m)): o par que não pode casar custa SEM_PAR, mais que todos
 * os pares de verdade juntos, então ele casa o máximo e, entre esses, o mais barato; os SEM_PAR saem no fim. Antes era o
 * caminho mais barato por Bellman-Ford, que levava ~1 s com 300 Pix de mesmo valor no mês. Devolve o comprovante (índice)
 * → a linha (índice).
 */
function casarMaisBarato(nC: number, nL: number, arestas: readonly { c: number; l: number; custo: number }[]): Map<number, number> {
  const SEM_PAR = 1e9;
  // as linhas da conta são o lado menor (o húngaro pede n ≤ m)
  const virado = nC > nL;
  const n = virado ? nL : nC, m = virado ? nC : nL;
  const a = new Float64Array(n * m).fill(SEM_PAR);
  for (const x of arestas) {
    const i = virado ? x.l : x.c, j = virado ? x.c : x.l;
    if (x.custo < a[i * m + j]) a[i * m + j] = x.custo;
  }
  // 1-indexado: p[j] = a linha da conta (1..n) na coluna j; 0 = livre
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1);
  const p = new Int32Array(m + 1), caminho = new Int32Array(m + 1);
  const minv = new Float64Array(m + 1), usado = new Uint8Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    minv.fill(Infinity); usado.fill(0);
    do {
      usado[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (usado[j]) continue;
        const cur = a[(i0 - 1) * m + (j - 1)] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; caminho[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) {
        if (usado[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = caminho[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Map<number, number>();
  for (let j = 1; j <= m; j++) {
    const i = p[j];
    if (!i || a[(i - 1) * m + (j - 1)] >= SEM_PAR) continue;
    if (virado) out.set(j - 1, i - 1); else out.set(i - 1, j - 1);
  }
  return out;
}

/**
 * Cada comprovante na sua linha do extrato: a escolhida pela pessoa; senão a de mesmo valor com a data mais perto (até 3
 * dias; o boleto pago na sexta cai na segunda), no sentido do comprovante (noSentido). Uma linha, um comprovante.
 * 17/12/2026: casa o máximo possível (casarMaisBarato); no empate de data, a linha com o nome/CPF/CNPJ do comprovante no
 * histórico; e os sem data só ficam com o que sobrar depois dos que têm data (antes valiam distância 0 e roubavam a linha).
 * Devolve a chave da linha → o comprovante.
 */
export function casarComprovantes(linhas: readonly { chave: string; data: string; valor: number; historico?: string }[], comprovantes: readonly ComprovanteDoLancatudo[]): Map<string, ComprovanteDoLancatudo> {
  const out = new Map<string, ComprovanteDoLancatudo>();
  const chaves = new Set(linhas.map(l => l.chave));
  for (const c of comprovantes) if (c.linha && chaves.has(c.linha) && !out.has(c.linha)) out.set(c.linha, c);
  const usados = new Set([...out.values()].map(c => c.id));
  // por valor (só casa o mesmo valor): primeiro os com data, depois os sem data no que sobrou
  const porValor = new Map<number, ComprovanteDoLancatudo[]>();
  for (const c of comprovantes) {
    if (usados.has(c.id) || !c.valor) continue;
    usados.add(c.id);
    const g = porValor.get(c.valor);
    if (g) g.push(c); else porValor.set(c.valor, [c]);
  }
  for (const [valor, todos] of porValor) {
    for (const comData of [true, false]) {
      const cs = todos.filter(c => !!c.data === comData);
      const ls = linhas.filter(l => Math.abs(l.valor) === valor && !out.has(l.chave));
      if (!cs.length || !ls.length) continue;
      const arestas: { c: number; l: number; custo: number }[] = [];
      cs.forEach((c, i) => ls.forEach((l, j) => {
        const sentido = custoDoSentido(c, l.valor);
        const d = c.data ? dias(c.data, l.data) : 0;
        // o sentido manda, depois a data (1 dia vale mais que o nome inteiro); o nome só desempata
        if (sentido !== Infinity && d <= 3) arestas.push({ c: i, l: j, custo: sentido + d * 1000 + distanciaDoNome(c, l.historico) });
      }));
      for (const [i, j] of casarMaisBarato(cs.length, ls.length, arestas)) out.set(ls[j].chave, cs[i]);
    }
  }
  return out;
}

/** O texto que as regras de favorecido olham: o histórico do banco, o nome e o CPF/CNPJ do comprovante. */
export function textoParaAsRegras(historicoDoBanco: string, c: Pick<ComprovanteDoLancatudo, 'favorecido' | 'documento'> | undefined): string {
  return c ? [historicoDoBanco, c.favorecido, c.documento].filter(Boolean).join(' ') : historicoDoBanco;
}

/**
 * O texto de onde sai a chave do que o nads aprende: o CPF/CNPJ do comprovante na frente (vale mais que o nome); sem ele, só
 * o histórico do banco (a chave não muda só porque chegou um comprovante sem documento).
 */
export function textoParaAprender(historicoDoBanco: string, c: Pick<ComprovanteDoLancatudo, 'documento'> | undefined): string {
  return c?.documento ? c.documento + ' ' + historicoDoBanco : historicoDoBanco;
}
