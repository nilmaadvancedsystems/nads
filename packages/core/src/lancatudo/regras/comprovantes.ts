// Os comprovantes no Lançatudo (18/11/2026: "quero a opção de adicionar comprovantes, não só extratos"; "com os comprovantes
// tem como saber o cliente e afins, de maneira mais fácil; ele também precisa puxar os comprovantes do drive"). O comprovante
// (o Pix, a TED, o boleto pago, a guia) é lido: a data, o valor, quem recebeu (ou quem pagou, no recebido) e o CPF/CNPJ. Ele
// casa com a linha do extrato pelo valor e pela data (até 3 dias), e o CPF/CNPJ e o nome dele ajudam a achar a conta: as
// regras de favorecido e as contas aprendidas olham também o comprovante. Do PDF só ficam esses dados; o arquivo fica no Drive
// (ou no computador de quem enviou).
import { cnpjValido, cnpjsComLetrasNoTexto, ehCnpj, normalizarTexto } from '../../formatos';
import { cpfValido } from '../../empresas/cadastro/receita';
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
  /** o comprovante da página, quando a página traz mais de um (17/12/2026, repartirComprovantes: 0, 1…); sem = o único */
  parte?: number;
  /** 'aaaa-mm-dd' ('' = não achou) */
  data: string;
  /** centavos, sempre positivo (0 = não achou) */
  valor: number;
  /** quem recebeu (no pago) ou quem pagou (no recebido) */
  favorecido: string;
  /** o CPF/CNPJ do favorecido, só dígitos ('' = não achou) */
  documento: string;
  /**
   * a conta da empresa no comprovante, só os dígitos, sem o DV e sem os zeros da esquerda (18/12/2026, contaDoTexto: duas contas
   * no mesmo banco, e o comprovante de uma casava com o extrato da outra); sem = não achou
   */
  conta?: string;
  /**
   * a conta de quem recebeu, do mesmo jeito (18/12/2026: o comprovante que o cliente manda do banco dele traz a conta DELE no
   * cabeçalho e a da empresa no "PAGO PARA"); sem = não achou
   */
  contaDestino?: string;
  tipo: TipoDeComprovante;
  /** o comprovante é de dinheiro que entrou (o Pix recebido, o crédito) */
  recebido?: boolean;
  /** os acréscimos e o abatimento do pagamento, em centavos, quando o comprovante traz (16/12/2026, as colunas do Mister) */
  juros?: number;
  multa?: number;
  desconto?: number;
  /**
   * o que distingue um pagamento de outro de mesmo valor e dia (17/12/2026, o laboratório: duas guias de IPVA iguais viravam
   * "repetidas"): o código de barras, o ID do Pix, o NSU, a autenticação ou o agendamento (identificadorDoComprovante)
   */
  identificador?: string;
  /** a linha do extrato escolhida pela pessoa (vale mais que o casamento automático) */
  linha?: string;
  /**
   * as linhas que a pessoa disse que NÃO são deste comprovante (17/12/2026: tirar do lote automático errado); o casamento
   * automático não o põe mais nelas, nem um para um nem em lote. Ligar à mão de novo numa delas tira a recusa.
   */
  recusadas?: string[];
  /**
   * o mês e a conta bancária de onde a pessoa o levou (18/12/2026, comprovante de outro mês ou banco): o registro mudou de
   * lugar, o arquivo continua onde estava no Drive; o "devolver" usa isto
   */
  veioDe?: { competencia: string; banco: string; em: string; por: string };
  /** ISO e quem pôs */
  em: string;
  por: string;
}

/** 17/12/2026: com os juros, a multa e o desconto que o comprovante traz (só quando há, > 0) */
export type ComprovanteLido = Pick<ComprovanteDoLancatudo, 'data' | 'valor' | 'favorecido' | 'documento' | 'conta' | 'contaDestino' | 'tipo' | 'recebido' | 'juros' | 'multa' | 'desconto'>;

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

/**
 * O valor com R$. 17/12/2026 (o laboratório, a CAIXA escaneada): o OCR troca o ponto do milhar por vírgula ("5,894,49"); vem
 * antes das outras formas, senão "R$ 5,894,49" virava R$ 5,89 sem aviso.
 */
const VALOR = /R\$\s*(-?\d{1,3}(?:,\d{3})+,\d{2}(?!\d)|-?\d{1,3}(?:\.\d{3})*,\d{2}|-?\d+,\d{2})/;
/** o valor sem R$ (17/12/2026): inteiro, sem começar no meio do número ("Valor 2468,13" do Pix Sicoob virava 468,13) */
const VALOR_SEM_RS = /(?<![\d.,])(\d{1,3}(?:,\d{3})+,\d{2}|\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/;
/**
 * A data dd/mm/aaaa. 17/12/2026 (o laboratório): também dd.mm.aaaa, a do débito automático do BB ("DATA DO DEBITO:
 * 03.02.2026" caía na emissão); com pontos só com o ano 19xx/20xx e sem número colado, para não pegar número com pontos.
 */
const DATA = /(?<!\d)(\d{2})\/(\d{2})\/(\d{4})(?!\d)|(?<![\d.])(\d{2})\.(\d{2})\.((?:19|20)\d{2})(?!\d|\.\d)/;
const DATA_G = new RegExp(DATA.source, 'g');
/** a data ISO do Pix Sicoob, "2026-09-03 09:08:07.123" (17/12/2026) */
const DATA_ISO = /(?<![\dA-Za-z])(\d{4})-(\d{2})-(\d{2})(?!\d)/;
const DATA_ISO_G = new RegExp(DATA_ISO.source, 'g');
/**
 * O CPF/CNPJ. 17/12/2026: aceita o CNPJ do BB sem o zero da esquerda ("2.345.678/0001-90", com os pontos); não começa
 * depois de ponto ("00.123456789-01" é o número da guia) nem acaba antes de hífen ("85800000001-2" é o código de barras).
 */
// 17/12/2026 (rodada 6): também o CNPJ do BB sem DOIS zeros ou mais ("360.305/0001-04" da CAIXA, 12 dígitos), sempre com a
// pontuação do BB (a 4ª alternativa); o lookbehind impede começar no meio de "12.345.678/0001-90"
const DOC = /(?<![\d*.])(0\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{1,3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?![\d*-])/g;
/**
 * só os dígitos; o CNPJ sem o zero da esquerda volta a ter 14. 17/12/2026 (o laboratório): o Bradesco NET Empresa imprime o
 * CNPJ com um zero a mais ("011.222.333/0001-81", 15 dígitos, a 1ª alternativa do DOC, sempre com a pontuação): sai o zero,
 * e só vale com os dígitos verificadores certos ('' = não vale: o OCR do BB lia "061.557..." de um "01.557..." e o CNPJ saía
 * errado, pior que vazio). 17/12/2026 (rodada 6): o de 9 a 13 dígitos (com a barra: os zeros cortados pelo BB) ganha os zeros
 * e também só vale com os dígitos verificadores certos.
 */
const soDigitos = (s: string) => {
  const d = s.replace(/\D/g, '');
  if (d.length === 15) return d[0] === '0' && cnpjValido(d.slice(1)) ? d.slice(1) : '';
  if (s.includes('/') && d.length >= 9 && d.length <= 13) { const c = d.padStart(14, '0'); return cnpjValido(c) ? c : ''; }
  return d;
};
/**
 * O CNPJ que o OCR estragou na pontuação (17/12/2026, rodada 6, o BB escaneado): o espaço antes ou depois do ponto, da barra
 * ou do hífen ("1.234 .567/0001-95") e um dígito sobrando depois do verificador ("1.234.567/0001-955"). Só vale com os
 * dígitos verificadores certos: o que o OCR estragou mais que isso fica sem documento (melhor vazio que errado).
 */
function cnpjDoOcr(l: string): string {
  const junto = l.replace(/(\d) +(?=[./-]\d)|(?<=\d[./-]) +(?=\d)/g, '$1');
  for (const m of junto.matchAll(/(?<![\d*.])(\d{1,3}(?:\.\d{3}){1,2}\/\d{4}-\d{2})(\d?)(?![\d*-])/g)) {
    const c = m[1].replace(/\D/g, '').padStart(14, '0');
    if (c.length === 14 && cnpjValido(c)) return c;
  }
  return '';
}
/** o miolo do CPF mascarado do BB ("CPF: ***.456.789-**"): os 6 dígitos do meio */
const MIOLO_DO_CPF = /\*{3}\.?(\d{3})\.?(\d{3})-?\*{2}/;
/** minúsculas e sem acento, do mesmo tamanho do original (para recortar o nome pela posição) */
const baixa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/**
 * O rótulo de quem recebe (no pago); "para" e "destino" só no começo da linha. 17/12/2026: "pago para" (Pix do BB),
 * "transferido para" (transferência do BB) e "Crédito :" sozinho na linha (transferência do Sicoob); o "Banco Recebedor"
 * da CAIXA é o banco, não quem recebeu. "Reneficiario" é o OCR do BB escaneado (o B vira R). 17/12/2026 (o laboratório): o
 * "Banco destinatário: 237 - BCO BRADESCO" também é o banco.
 */
// 17/12/2026 (rodada 6): "Benfficiario" também é o OCR do BB escaneado (o E vira F)
const RECEBEDOR = /\b(favorecido|(?<!banco )destinatario|[br]en[ef]ficiario|(?<!banco )recebedor|quem recebeu|conta destino|conta creditada|cedente|pago para|transferido para)\b|^(para|destino)\b|^credito\s*:?$|^creditado\s*:?$/;
/**
 * o rótulo de quem paga; "de" e "origem" só no começo da linha; "Débito :" sozinho na linha (Sicoob, 17/12/2026). 17/12/2026
 * (rodada 6): "Debitado" e "Creditado" sozinhos na linha ("Entre contas correntes BB"); ancorados, para não pegar o "valor
 * debitado"
 */
const PAGADOR = /\b(pagador|quem pagou|remetente|conta origem|conta debitada|sacado)\b|^(de|origem)\b|^debito\s*:?$|^debitado\s*:?$/;
/**
 * o que não é nome (os rótulos que vêm na linha do nome ou logo depois; 17/12/2026: os títulos de seção do Sicoob). 17/12/2026
 * (o laboratório): com o "Nº" na frente ("Nº Instituição/Banco : 1-BANCO DO BRASIL" da TED do Sicoob virava o favorecido), o
 * "Nº ISPB" e o "Mome" (o "Nome" no OCR da CAIXA)
 */
const ROTULO = /^(?:(?:n|no|nr)\s+)?([nm]ome|razao social|cpf|cnpj|documento|instituicao|banco|ispb|agencia|conta|chave|tipo|valor|data|id|autenticacao|codigo|situacao|detalhes|dados (do|da|de))\b/;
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
function documentoDaLinha(linha: string, norm: string, b: string, miolo = ''): string {
  if (semDocumento(norm)) return '';
  let l = linha;
  for (const m of b.matchAll(TELEFONE)) l = l.slice(0, m.index) + ' '.repeat(m[0].length) + l.slice((m.index ?? 0) + m[0].length);
  const chave = /\bchave\b/.test(norm);
  // o CNPJ com letras da linha; vale o que aparecer primeiro
  const comLetras = cnpjsComLetrasNoTexto(l)[0];
  for (const m of l.matchAll(DOC)) {
    if (comLetras && comLetras.inicio < m.index) break;
    // na chave Pix, 11 dígitos soltos tanto são CPF quanto celular (DDD + 9 dígitos): não servem. O CNPJ e o CPF com os
    // pontos servem: a chave é de quem recebe. 17/12/2026 (rodada 6, o Pix do BB): servem quando o miolo bate com o do CPF
    // mascarado logo acima ("CPF: ***.456.789-**") e os dígitos verificadores fecham; o celular não fecha as duas coisas
    if (chave && /^\d{11}$/.test(m[0])) {
      if (miolo && m[0].slice(3, 9) === miolo && cpfValido(m[0])) return m[0];
      continue;
    }
    const d = soDigitos(m[0]);
    if (d) return d;
  }
  return comLetras?.cnpj || cnpjDoOcr(l);
}

/** os centavos do número; no milhar com vírgula do OCR ("5,894,49", 17/12/2026) só a última vírgula é a dos centavos */
const centavos = (s: string) => Math.round(Number(s.replace(/\./g, '').replace(/,(?=.*,)/g, '').replace(',', '.')) * 100);

/**
 * O "DAS" da guia, linha a linha (17/12/2026): "das" é palavra comum ("Informações das partes") e fazia do Pix uma guia.
 * Vale no começo da linha, no fim de "pagamento de DAS" ou antes de simples, mei, documento ou número (o "das" solto no
 * fim da linha também é palavra comum: "Informações das" quebrado, o sobrenome). 17/12/2026 (o laboratório): o número não é
 * a hora ("das 8h às 18h" da Ouvidoria do Bradesco fazia de todo boleto uma guia).
 */
// 17/12/2026 (rodada 6, o DAS do Sicoob): "Operação : 03/26 - Recebimento DAS" e o título "PAGAMENTO SIMPLES NACIONAL" (só
// no começo da linha: "optante pelo Simples Nacional" aparece em outros documentos)
const DAS_DA_GUIA = /^das\b|^pagamento (do |de )?simples nacional\b|\b(pagamento|guia|recolhimento|recebimento|arrecadacao) (de |do )?das$|\bdas (do |de )?(simples|mei|documento|\d(?!\d*\s*h\b))/;
/** o pagamento da conta de consumo (água, luz, telefone, gás) da CAIXA (18/12/2026), no texto normalizado */
const CONCESSIONARIA = /\bpagamento de (agua( e)? luz|concessionarias?)\b/;
/** a linha do atendimento (o rodapé com o horário), que não diz nada do tipo (17/12/2026) */
const ATENDIMENTO = /\b(ouvidoria|sac|atendimento|central de relacionamento)\b/;

/**
 * 17/12/2026: o convênio da Secretaria da Fazenda ("Convenio SECRET. FAZENDA MG", no BB) é guia; o "PAGAMENTO DE TITULOS"
 * do BB (plural) é boleto.
 */
function tipoDoTexto(norm: readonly string[]): TipoDeComprovante {
  const t = norm.join(' ');
  if (/\b(darf|gps|gare|dae|fgts|grrf|guia|documento de arrecadacao|sefaz)\b|\bsecret(aria)?( de estado)?( de| da)? fazenda\b/.test(t) || norm.some(l => !ATENDIMENTO.test(l) && DAS_DA_GUIA.test(l))) return 'guia';
  if (/\bpix\b/.test(t)) return 'pix';
  // 18/12/2026: a conta de consumo da CAIXA ("Comprovante de pagamento de água, luz, telefone e gás") é boleto de concessionária
  if (/\b(boleto|codigo de barras|linha digitavel|titulos?)\b/.test(t) || CONCESSIONARIA.test(t)) return 'boleto';
  // "Entre contas correntes BB" (17/12/2026, rodada 6). 17/12/2026 (folha em lote): o crédito de salário ("EVENTO: SALARIO
  // ORD EMPREGADOR", "folha de pagamento") é transferência para a conta do funcionário; era "outro" e não entrava no lote
  if (/\b(ted|doc|transferencia|tef|entre contas|salario|folha de pagamento)\b/.test(t)) return 'transferencia';
  return 'outro';
}

/**
 * O que não é comprovante de pagamento (17/12/2026): o extrato (dava um "comprovante" com valor, data e CPF tirados de
 * lançamentos quaisquer) e a aplicação ou o resgate (dinheiro da própria empresa, não tem favorecido). Sai null, como o
 * arquivo sem valor: a tela diz que não leu, em vez de gravar um comprovante errado.
 */
const REJEITADO = /\b(pix|ted|doc|transferencia|pagamento|transacao|operacao) (rejeitad[oa]|recusad[oa]|nao efetuad[oa]|nao efetivad[oa]|nao realizad[oa])\b|\brejeitad[oa] pelo psp\b/;
/**
 * o extrato pelo título (o rodapé do comprovante pode falar do "extrato de conta corrente") ou pelo saldo anterior com as linhas
 * de lançamento, cada uma começando pela data
 */
function ehExtratoPelasLinhas(norm: readonly string[], bx: readonly string[]): boolean {
  return norm.slice(0, 8).some(l => /^extrato\b/.test(l)) || (norm.some(l => /\bsaldo anterior\b/.test(l)) && bx.filter(l => /^\d{2}\/\d{2}\b/.test(l)).length >= 3);
}

/**
 * O texto (em linhas, do textoEmLinhas) é o extrato do banco, não um comprovante? O mesmo critério da recusa do leitor; a tela usa
 * para dizer "coloque em Extratos" em vez de "não achei o valor" (18/12/2026, o extrato do BB posto na pasta de comprovantes).
 */
export function pareceExtrato(texto: string): boolean {
  const linhas = texto.split('\n').map(l => l.trim()).filter(Boolean);
  return ehExtratoPelasLinhas(linhas.map(l => normalizarTexto(l)), linhas.map(baixa));
}

function naoEPagamento(norm: readonly string[], bx: readonly string[]): boolean {
  if (ehExtratoPelasLinhas(norm, bx)) return true;
  // 17/12/2026 (o laboratório): o Pix (a TED) rejeitado ou não efetuado não tirou dinheiro da conta ("Comprovante Pix
  // Rejeitado", "PIX NAO EFETUADO", "rejeitado pelo PSP"): casava com o estorno ou disputava a linha com o Pix refeito. A
  // TED devolvida e o cancelado só pelo título; "cancelamento de produtos" do rodapé do BB não conta
  if (REJEITADO.test(norm.join(' ')) || norm.slice(0, 12).some(l => /\b(pix|ted|doc|transferencia) (devolvid[oa]|cancelad[oa])\b/.test(l))) return true;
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

/**
 * O espaço que o OCR põe na vírgula dos centavos ("VALOR COBRADO 1234, 56", "1.234 ,56"; 18/12/2026, o BB escaneado: o
 * comprovante inteiro ficava sem valor). Só na linha com o rótulo de valor: em outra linha, "1, 23" pode ser dois números.
 */
function valorSemEspacoDoOcr(linha: string): string {
  if (!/\b(valor|pago|total|cobrado)\b/.test(baixa(linha))) return linha;
  return linha.replace(/(\d)\s*,\s+(\d{2})(?!\d)/g, '$1,$2').replace(/(\d)\s+,(\d{2})(?!\d)/g, '$1,$2');
}

/** o primeiro valor do texto (R$ antes do número sem R$) */
function valorEm(s: string | undefined): number {
  if (!s) return 0;
  const m = VALOR.exec(s) || VALOR_SEM_RS.exec(s);
  return m ? Math.abs(centavos(m[1])) : 0;
}

/**
 * O valor do rótulo da linha i (17/12/2026): o que vem depois do rótulo na mesma linha ("VALOR DO DOCUMENTO 1.000,00 VALOR
 * COBRADO 1.010,00": o do cobrado, não o primeiro), senão o R$ da linha, o R$ da linha de baixo, o número da linha (antes do
 * rótulo: "12.345,00 VALOR DO DOCUMENTO") e, com o rótulo sozinho, a linha só de números de cima (valorAcima) ou de baixo.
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

/** o número de um campo, sem R$ ("1.234,56", "10,00"); não a porcentagem ("multa 2,00%") */
const NUMERO = String.raw`-?(?:\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d+),\d{2}(?!\d|\s*%)`;
/** o valor colado no rótulo do valor: até duas palavras que não sejam de acréscimo ("do documento"), "(R$)", ":" e o número */
const JUNTO_DO_ROTULO = new RegExp(String.raw`^(?:\s+(?!juros|mora|multa|descontos?|abatimentos?|tarifas?|encargos)[a-z]+){0,2}\s*(?:\(r\$\))?\s*[:=]?\s*(?:r\$)?\s*(${NUMERO})`);

/**
 * O valor da linha que também traz os acréscimos (17/12/2026): "Valor do documento 1.000,00 Juros 10,00 Valor cobrado
 * 1.010,00" numa linha só era pulada inteira (por causa do "Juros") e o comprovante saía null. Vale só o número colado no
 * rótulo do valor; "Valor dos juros 10,00" e "Valor da tarifa 1,50" continuam de fora. `linha` em minúsculas, sem acento.
 */
function valorJuntoDoRotulo(linha: string, r: RegExp): number {
  for (const m of linha.matchAll(new RegExp(r.source, 'g'))) {
    const v = JUNTO_DO_ROTULO.exec(linha.slice(m.index + m[0].length));
    if (v) return Math.abs(centavos(v[1]));
  }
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
      if (!(r.test(norm[i]) || r.test(bx[i]))) continue;
      // a linha que fala de juros, multa, desconto ou tarifa só vale pelo valor colado no rótulo do valor (17/12/2026)
      if (/\b(desconto|juros|multa|tarifa)\b/.test(norm[i])) {
        const junto = valorJuntoDoRotulo(bx[i], r);
        if (junto) return junto;
        continue;
      }
      const v = valorDoRotulo(linhas, bx, i, r, acima);
      if (v) return v;
    }
  }
  const m = VALOR.exec(linhas.join('\n'));
  return m ? Math.abs(centavos(m[1])) : 0;
}

type Acrescimos = Pick<ComprovanteLido, 'juros' | 'multa' | 'desconto'>;

/** o rótulo de um acréscimo; "Juros/Multa" e "Desconto/Abatimento" são um campo só, do primeiro nome */
const ROTULO_DE_ACRESCIMO = /\b(juros(?: de mora)?|mora|outros (?:encargos|acrescimos)|multa|descontos?|abatimentos?|outras deducoes)\b/g;
/** depois do rótulo: o resto do nome do campo ("/Multa", "e multa"), "(R$)", ":" e o número */
const VALOR_DO_CAMPO = new RegExp(String.raw`^((?:\s*(?:/|\+|e|ou)\s*(?:juros|mora|multa|encargos|descontos?|abatimentos?))*\s*(?:\((?:r\$|[+-])\))?[\s:=]*)(?:r\$)?\s*(${NUMERO})`);
/** antes do rótulo de campo: nada, um sinal "(+)", "Valor dos", "Total de" ou o número do campo anterior da mesma linha */
const ANTES_DO_CAMPO = /^(?:[^a-z0-9]*|.*\d[^a-z0-9]*|.*\b(?:valor|total)(?: de)?(?: d[oae]s?)? )$/;

/**
 * Os juros, a multa e o desconto do comprovante (17/12/2026), em centavos, só os maiores que zero: o valor de cada rótulo na
 * mesma linha ("Juros/Multa : R$ 10,00" do Sicoob vai para os juros). Só o rótulo de campo, com o número colado: no começo da
 * linha (ou depois do campo anterior: "Valor do documento 1.000,00 Juros 10,00 Valor cobrado 1.010,00") ou com dois-pontos;
 * a frase do boleto ("cobrar juros de 1% ao mês, R$ 0,10 por dia") dava juros de 0,10. Quando os rótulos somam zero ou não
 * há rótulo ("DESCONTO 0,00" com o documento de 500,00 e o cobrado de 510,00), a diferença entre o pago e o valor do
 * documento ("VALOR DO DOCUMENTO 1.000,00 / VALOR COBRADO 1.010,00" do BB): a mais são juros, a menos é desconto (até a
 * metade do pago: mais que isso é o OCR que errou um dos dois).
 */
function acrescimosDoTexto(linhas: string[], bx: string[], acima: boolean, pago: number): Acrescimos {
  const out = acrescimosDosRotulos(bx);
  if (out.juros || out.multa || out.desconto) return out;
  const r = /valor do documento|valor nominal|^documento\s*:/;
  const i = bx.findIndex(l => r.test(l));
  const doDocumento = i >= 0 ? valorDoRotulo(linhas, bx, i, r, acima) : 0;
  const dif = pago - doDocumento;
  if (doDocumento && dif && Math.abs(dif) <= pago / 2) {
    if (dif > 0) out.juros = dif; else out.desconto = -dif;
  }
  return out;
}

/** só os juros, a multa e o desconto dos rótulos (18/12/2026: a conferência do valor com o espaço do OCR usa também) */
function acrescimosDosRotulos(bx: readonly string[]): Acrescimos {
  let juros = 0, multa = 0, desconto = 0;
  for (const l of bx) {
    const r = new RegExp(ROTULO_DE_ACRESCIMO.source, 'g');
    for (let m = r.exec(l); m; m = r.exec(l)) {
      const fim = m.index + m[0].length;
      const v = VALOR_DO_CAMPO.exec(l.slice(fim));
      if (!v || !(v[1].includes(':') || ANTES_DO_CAMPO.test(l.slice(0, m.index)))) continue;
      const c = Math.abs(centavos(v[2]));
      if (/^multa/.test(m[1])) multa += c; else if (/^(desc|abat|outras)/.test(m[1])) desconto += c; else juros += c;
      r.lastIndex = fim + v[0].length;
    }
  }
  const out: Acrescimos = {};
  if (juros) out.juros = juros;
  if (multa) out.multa = multa;
  if (desconto) out.desconto = desconto;
  return out;
}

/**
 * A data dd/mm/aaaa que existe (17/12/2026: o OCR lê "08/09/2026" como "88/09/2026", e o 2026-09-88 passava): o dia de 1 ao
 * último do mês e o mês de 1 a 12.
 */
function dataQueExiste(dia: string, mes: string, ano: string, anoDoTexto = ''): string {
  // 17/12/2026 (rodada 6, o BB escaneado): o OCR lê "2026" como "2826" ou "2626", e a data de 800 anos depois passava. O ano
  // fora da janela (2000 até o ano que vem) não vale; com um dígito só de diferença do ano das outras datas do texto
  // (anoDoTexto), é ele
  if (!anoPlausivel(ano)) {
    if (!anoDoTexto || [...ano].filter((c, i) => c !== anoDoTexto[i]).length !== 1) return '';
    ano = anoDoTexto;
  }
  const d = Number(dia), m = Number(mes), a = Number(ano);
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(a, m, 0)).getUTCDate()) return '';
  return ano + '-' + mes + '-' + dia;
}
const anoPlausivel = (ano: string) => Number(ano) >= 2000 && Number(ano) <= new Date().getUTCFullYear() + 1;

/**
 * O ano das datas do texto que estão na janela (17/12/2026, rodada 6): o que mais aparece, para consertar o ano que o OCR
 * estragou (dataQueExiste). Vale a data de dia ilegível ("88/04/2026"): só o ano importa. '' = nenhum.
 */
function anoDasDatas(linhas: readonly string[]): string {
  const conta = new Map<string, number>();
  for (const l of linhas) {
    for (const m of l.matchAll(DATA_G)) { const a = m[3] || m[6]; if (anoPlausivel(a)) conta.set(a, (conta.get(a) ?? 0) + 1); }
    for (const m of l.matchAll(DATA_ISO_G)) if (anoPlausivel(m[1])) conta.set(m[1], (conta.get(m[1]) ?? 0) + 1);
  }
  return [...conta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

/**
 * A data com o mês por extenso ("03 NOV 2026", "3 de novembro de 2026", "03/nov/2026") ou o ano com 2 dígitos ("03/11/26"),
 * que saíam vazias (28/12/2026). Só com o dia; a linha de emissão, vencimento, referência ou competência não vale.
 */
const MESES = ['jan(?:eiro)?', 'fev(?:ereiro)?', 'mar(?:co)?', 'abr(?:il)?', 'mai(?:o)?', 'jun(?:ho)?', 'jul(?:ho)?', 'ago(?:sto)?', 'set(?:embro)?', 'out(?:ubro)?', 'nov(?:embro)?', 'dez(?:embro)?'];
const SEPARA = String.raw`(?:\s+de\s+|\s*[/.-]\s*|\s+)`;
const DATA_POR_EXTENSO = new RegExp(String.raw`(?<![\d/.,])(\d{1,2})\s*[º°]?${SEPARA}(${MESES.join('|')})(?![a-z])\.?${SEPARA}(\d{4})(?!\d)`, 'g');
const DATA_DE_ANO_CURTO = /(?<![\d/.,])(\d{2})\/(\d{2})\/(\d{2})(?![\d/]|[.,]\d)/g;
function outrasDatas(l: string): string[] {
  const t = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/vencimento|emissao|emitid|gerad|referen|competencia|nascimento/.test(t)) return [];
  const extenso = [...t.matchAll(DATA_POR_EXTENSO)].map(m => dataQueExiste(m[1].padStart(2, '0'), String(MESES.findIndex(x => x.startsWith(m[2].slice(0, 3))) + 1).padStart(2, '0'), m[3]));
  const curtas = [...t.matchAll(DATA_DE_ANO_CURTO)].map(m => dataQueExiste(m[1], m[2], '20' + m[3]));
  return [...extenso, ...curtas].filter(Boolean);
}

/** a primeira data que existe na linha, dd/mm/aaaa ou aaaa-mm-dd, em 'aaaa-mm-dd' (a que não existe é pulada) */
function dataDaLinha(l: string | undefined, anoDoTexto = '', comOutras = true): string {
  if (!l) return '';
  for (const m of l.matchAll(DATA_G)) { const d = dataQueExiste(m[1] || m[4], m[2] || m[5], m[3] || m[6], anoDoTexto); if (d) return d; }
  for (const m of l.matchAll(DATA_ISO_G)) { const d = dataQueExiste(m[3], m[2], m[1], anoDoTexto); if (d) return d; }
  return comOutras ? outrasDatas(l)[0] ?? '' : '';
}
/** a linha tem alguma coisa com cara de data, mesmo que não exista */
const temData = (l: string | undefined) => !!l && (DATA.test(l) || DATA_ISO.test(l) || outrasDatas(l).length > 0);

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
  const ano = anoDasDatas(linhas);
  // 17/12/2026 (o laboratório, a CAIXA escaneada): o rótulo partido pelo OCR ("Data de" / "Efetivação / Agendamento:") vale
  // como um só na segunda linha
  const partido = (i: number) => i > 0 && /^data (de|do|da)$/.test(norm[i - 1]) ? norm[i - 1] + ' ' + norm[i] : '';
  // a linha de cima é o valor de outro rótulo ("Data do Vencimento:" / "18/09/2026" / "Data de Efetivação"): o rótulo sozinho
  // em i-2, e a linha acima dele (i-3) sem data (com a folha torta para cima, a data dele estaria lá)
  const deOutroRotulo = (i: number) => i >= 2 && (SO_ROTULO.test(norm[i - 2]) || /vencimento|emissao/.test(norm[i - 2])) && !temData(linhas[i - 2]) && !temData(linhas[i - 3]);
  for (const [k, r] of rotulos.entries()) {
    for (let i = 0; i < linhas.length; i++) {
      const p = k === 0 ? partido(i) : '';
      if (!(r.test(norm[i]) || r.test(bx[i]) || (p && r.test(p))) || /vencimento|emissao|documento|nascimento/.test(norm[i])) continue;
      const vizinhas = acima && soNumeros(linhas[i - 1]) && !deOutroRotulo(i) ? [i - 1, i + 1] : [i + 1];
      for (const j of [i, ...vizinhas]) {
        const d = dataDaLinha(linhas[j], ano);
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
      const d = dataDaLinha(linhas[i], ano, false);
      if (d) return d;
    }
  }
  // sem data numérica nenhuma, a por extenso ou de ano curto (28/12/2026)
  for (const l of linhas) { const d = outrasDatas(l)[0]; if (d) return d; }
  return '';
}

/**
 * O CPF/CNPJ do pedaço de quem recebe (17/12/2026, o laboratório): na linha do rótulo sem "CPF"/"CNPJ" ("PAGO PARA: Fulano
 * 12345678909", o MEI com o CPF colado ao nome) o número só vale sem outro documento no pedaço (o "CNPJ:" da linha de baixo).
 */
function documentoDoPedaco(linhas: string[], norm: string[], bx: string[], i: number, fim: number): string {
  const naLinha = documentoDaLinha(linhas[i], norm[i], bx[i]);
  if (naLinha && !/\b(cpf|cnpj|documento)\b/.test(norm[i])) return documentoEntre(linhas, norm, bx, i + 1, fim) || naLinha;
  return naLinha || documentoEntre(linhas, norm, bx, i + 1, fim);
}

/** o nome do convênio ("Convênio : NOME", "Convenio NOME CODIGO DE BARRAS", "CONVENIO: 001234 NOME"), sem o código */
// 18/12/2026 (a CAIXA escaneada): o OCR estraga a palavra ("Conv€nio") e põe o nome na linha de baixo ("Convênio:" sozinho e
// "ARRECADACAO SEFAZ MG" embaixo); com o rótulo sozinho, vale a linha de baixo quando não é outro rótulo
function nomeDoConvenio(linhas: readonly string[], bx: readonly string[]): string {
  const limpa = (s: string) => s.replace(/\s+c[oó]digo de barras.*$/i, '').replace(/^\d+\s+/, '').trim();
  for (let i = 0; i < linhas.length; i++) {
    const m = /^conv\S{0,2}nio\b\s*[:;]?\s*/.exec(bx[i]);
    if (!m) continue;
    const nome = limpa(linhas[i].slice(m[0].length));
    if (/\p{L}{2}/u.test(nome)) return nome;
    const baixo = linhas[i + 1] ? limpa(linhas[i + 1]) : '';
    if (!nome && /\p{L}{3}/u.test(baixo) && !/:/.test(baixo) && !ROTULO.test(normalizarTexto(baixo))) return baixo;
  }
  return '';
}

/** o rótulo do beneficiário final ("Reneficiario" é o OCR do BB escaneado) */
const FINAL = /\b[br]en[ef]ficiario final\b/;
/** o fim de um pedaço do comprovante: o rótulo de outra parte, ou os títulos "Datas :" e "Valores :" do Sicoob */
const FIM_DO_PEDACO = (n: string, b: string) => RECEBEDOR.test(b) || PAGADOR.test(b) || /^(datas|valores)$/.test(n);
/** a palavra que sozinha não é nome (o resto do rótulo ou o sufixo da empresa que o OCR separou do nome; 17/12/2026) */
const PALAVRA_SOLTA = new Set(['ltda', 'eireli', 'epp', 'original', 'federal', 'final', 'efetivo', 'correntista', 'avalista', 'sacador']);

/** O nome que vem depois do rótulo na mesma linha, ou nas linhas de baixo (pulando os rótulos e os números). */
function nomeDepois(linhas: string[], bx: string[], i: number, rotulo: RegExp): string {
  // 17/12/2026 (o laboratório): sai o número no fim do nome (o MEI "Fulano de Tal 123456789", o CPF colado) e o número da nota
  // ("FORNECEDOR NF123456"); a "/" solta nas pontas ("Beneficiário original /" partido pelo OCR)
  const semComLetras = (s: string) => cnpjsComLetrasNoTexto(s).reverse().reduce((t, c) => t.slice(0, c.inicio) + ' ' + t.slice(c.fim), s);
  const limpa = (s: string) => semComLetras(s).replace(DOC, ' ').replace(/\b(cpf|cnpj)\b.*$/i, '').replace(/\s+nf\.?\s*[\d.\-/]+\s*$/i, '')
    .replace(/(\p{L}[\s.]*)\s\d[\d.\-/]{5,}\s*$/u, '$1').replace(/^[\s:.\-–/]+|[\s:.\-–/]+$/g, '').replace(/\s+/g, ' ').trim();
  // 17/12/2026 (o laboratório): o número curto no nome vale ("POSTO E A 116 LTDA - ME" ficava sem nome); a conta, a agência, a
  // data e o valor não (4+ dígitos seguidos, número com pontuação no meio ou mais dígitos que letras/2). Também não é nome o
  // nome do banco que o OCR soltou do "Banco Recebedor" ("CAIXA ECONÓMICA", "CANA ECONÔMICA") nem a palavra solta ("LTDA",
  // "ORIGINAL", "FEDERAL") ou as letras repetidas do OCR ("AAA")
  // 17/12/2026 (rodada 6): o nome que começa com "Banco" ("PAGO PARA: Banco de Desenvolvimento...", "Nome/Razão Social : BANCO
  // COOPERATIVO ...") é o credor de verdade (o cartão, o financiamento) quando vem depois do rótulo de quem recebe na mesma
  // linha ou do "Nome/Razão Social :" (aceitaBanco). "Banco : 001 - ..." e "Banco Recebedor" continuam rótulo, e o banco solto
  // numa linha de baixo continua fora
  const ehNome = (s: string, aceitaBanco = false) => {
    const n = normalizarTexto(s);
    const banco = aceitaBanco && /^banco\b/.test(n) && !/^banco( \d|$| (recebedor|destinatario|destino|favorecido|emissor|pagador|origem)\b)/.test(n);
    if (!/[a-z]{3}/.test(n) || (ROTULO.test(n) && !banco) || RECEBEDOR.test(n) || PAGADOR.test(n)) return false;
    if (/\d{4}|\d[.,\-/]\d/.test(s) || (s.match(/\d/g)?.length ?? 0) > (s.match(/\p{L}/gu)?.length ?? 0) / 2) return false;
    if (/^(\S{3,6} )?economica( federal)?$|^\d{1,3} (banco|bco)\b|^nao informad[oa]$/.test(n)) return false;
    return n.split(' ').some(p => p.length >= 3 && new Set(p).size >= 2 && !PALAVRA_SOLTA.has(p));
  };
  // 17/12/2026: "Nome/Razão Social :" e "Nome Fantasia :" (Sicoob, CAIXA), "CLIENTE:" (transferência do BB), "Conta : n / NOME"
  // (transferência do Sicoob) e o começo do CNPJ antes do nome do MEI ("Nome 12 345 678 FULANO", Pix Sicoob). 17/12/2026 (o
  // laboratório): o "Mome" do OCR da CAIXA e o "Nome/Razão" sem o "Social" (que o OCR jogou para a linha de baixo)
  const tiraRotulo = (s: string) => s
    .replace(/^\s*([nm]ome\s*\/\s*raz[aã]o(\s+social)?|[nm]ome\s+fantasia|raz[aã]o\s+social|[nm]ome)\s*[:;\-–]?\s*/i, '')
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
    if (r && ehNome(r, true)) return r;
    // o Bradesco NET Empresa põe a "Razão Social X" na linha de cima do "Beneficiário:" (as duas colunas juntas) e, embaixo,
    // o "Nome Fantasia" ou "Não informado" (17/12/2026, o laboratório): vale a razão social
    if (!r && i > 0 && /^raz[aã]o social\b/.test(bx[i - 1])) {
      const cima = limpa(tiraRotulo(linhas[i - 1]));
      if (cima && ehNome(cima)) return cima;
    }
  }
  for (let j = i + 1; j < Math.min(linhas.length, i + 8); j++) {
    // 17/12/2026 (o laboratório): para também nos títulos "Datas :" e "Valores :" do Sicoob (o final com o nome recusado
    // dava o favorecido "DATAS")
    if (FIM_DO_PEDACO(normalizarTexto(linhas[j]), bx[j])) break;
    // da 5ª linha em diante, só o "Nome :" com o rótulo (a TED do Sicoob: banco, ISPB, agência, conta e tipo vêm antes dele)
    if (j >= i + 5 && !/^[nm]ome\b/.test(bx[j])) continue;
    const semRotulo = tiraRotulo(linhas[j]);
    const r = limpa(semRotulo);
    if (r && ehNome(r, semRotulo !== linhas[j] && /^\s*([nm]ome|raz[aã]o)/i.test(linhas[j]))) return r;
  }
  return '';
}

/** O primeiro CPF/CNPJ entre as linhas de..até (documentoDaLinha). */
function documentoEntre(linhas: string[], norm: string[], bx: string[], de: number, ate: number): string {
  // o miolo do CPF mascarado de até 2 linhas acima, para conferir a chave Pix (17/12/2026, rodada 6)
  let miolo = '', ondeMiolo = -9;
  for (let j = de; j < ate; j++) {
    const mm = MIOLO_DO_CPF.exec(linhas[j]);
    if (mm) { miolo = mm[1] + mm[2]; ondeMiolo = j; }
    const d = documentoDaLinha(linhas[j], norm[j], bx[j], j - ondeMiolo <= 2 ? miolo : '');
    if (d) return d;
  }
  return '';
}

/** a distância de edição (letras trocadas, a mais ou a menos) entre duas palavras */
export function distancia(a: string, b: string): number {
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = cur;
  }
  return ant[b.length];
}

/**
 * Quantas letras o OCR pode ter errado na palavra (17/12/2026): duas na de 12+ letras, uma na de 8+; na menor só a letra que
 * virou número ("CL1ENTE"). A palavra curta com outra letra é outro nome (JOAO e JOSE, MARIA e MARIO).
 */
function erroDoOcr(a: string, b: string): number {
  const n = Math.max(a.length, b.length);
  if (n >= 12) return 2;
  if (n >= 8) return 1;
  return n >= 4 && /\d/.test(a) !== /\d/.test(b) ? 1 : 0;
}

/** as palavras de x batem com as de y, uma a uma, com até duas letras erradas no nome inteiro (erroDoOcr) */
function mesmasPalavras(x: readonly string[], y: readonly string[]): boolean {
  let erros = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] === y[i]) continue;
    const d = distancia(x[i], y[i]);
    if (d > erroDoOcr(x[i], y[i])) return false;
    erros += d;
  }
  return erros <= 2;
}

/**
 * O nome igual, ou um o começo do outro com 12+ letras (o banco corta o nome). 17/12/2026: com tolerância ao OCR, que estraga
 * uma letra ("POSTO EXEMPLO COMAUSTIVEIS", "EMPRESA CL1ENTE LTDA") e fazia o próprio pagador passar por beneficiário final:
 * as mesmas palavras, com poucas letras erradas (mesmasPalavras), no nome de 12+ letras; o nome cortado pode ser o começo
 * ou o fim do outro (a última palavra cortada no meio).
 */
function mesmoNome(a: string, b: string): boolean {
  const x = normalizarTexto(a), y = normalizarTexto(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (Math.min(x.length, y.length) < 12) return false;
  if (x.startsWith(y) || y.startsWith(x)) return true;
  const [menor, maior] = x.length <= y.length ? [x.split(' '), y.split(' ')] : [y.split(' '), x.split(' ')];
  if (menor.length > maior.length) return false;
  if (mesmasPalavras(menor, maior.slice(maior.length - menor.length))) return true;
  // o começo: a última palavra do nome cortado pode estar pela metade ("EMPRESA CL1ENTE LT")
  const comeco = maior.slice(0, menor.length);
  const u = menor.length - 1;
  if (comeco[u].startsWith(menor[u])) comeco[u] = menor[u];
  return mesmasPalavras(menor, comeco);
}

/** o mesmo CPF/CNPJ com até dois dígitos trocados pelo OCR (só vale junto com o mesmo nome) */
function quaseMesmoDocumento(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) dif++;
  return dif <= 2;
}

/**
 * O beneficiário final (17/12/2026, o teste com a FITO): no boleto pago a um intermediário (o Mercado Pago, a factoring ou o
 * fomento), o "Beneficiário final" é o fornecedor de verdade, e é ele o favorecido para a contabilidade. Vale só quando é
 * outra pessoa: há banco que repete ali o próprio pagador (o boleto de honorários pago pelo cliente), e aí fica o beneficiário.
 * O pagador é reconhecido pelo CPF/CNPJ igual, ou pelo nome (mesmoNome, com a tolerância ao OCR) quando falta o CPF/CNPJ de
 * um dos dois ou os dois quase batem (o OCR trocou um dígito). null = não tem, ou é o pagador.
 */
function beneficiarioFinal(linhas: string[], norm: string[], bx: string[]): { nome: string; documento: string } | null {
  const i = bx.findIndex(l => FINAL.test(l));
  if (i < 0) return null;
  let fim = Math.min(linhas.length, i + 6);
  // o "CPF/CNPJ Beneficiário 020..." do Bradesco é o documento do final, não o começo de outro pedaço (17/12/2026)
  for (let j = i + 1; j < fim; j++) if (FIM_DO_PEDACO(norm[j], bx[j]) && !/^(cpf|cnpj)\b/.test(norm[j])) { fim = j; break; }
  const nome = nomeDepois(linhas, bx, i, FINAL);
  const documento = documentoEntre(linhas, norm, bx, i, fim);
  if (!nome && !documento) return null;
  // 17/12/2026 (o laboratório): o banco cobrador como final ("BANCO ITAU S/A", com a raiz do CNPJ da "Instituição emissora")
  // não é o fornecedor; tomava o lugar dele e o nome, recusado como rótulo, virava "DATAS". Fica o beneficiário
  const iEmissora = norm.findIndex(l => /^instituicao emissora\b/.test(l));
  const emissora = iEmissora < 0 ? '' : cnpjsComLetrasNoTexto(linhas[iEmissora])[0]?.cnpj ?? norm[iEmissora].replace(/\D/g, '');
  if (documento && emissora.length >= 8 && documento.slice(0, 8) === emissora.slice(0, 8)) return null;
  for (let j = i + 1; j < fim; j++) if (/^(?:(?:nome )?razao social |nome fantasia |nome )?(?:banco|bco)\b/.test(norm[j])) return null;
  // quem pagou: cada pedaço do pagador ("Pagador Final / Efetivo", "Pagador Sacado"…) e o "CLIENTE:" da conta
  for (let k = 0; k < linhas.length; k++) {
    if (k === i) continue;
    // "CL1ENTE:" é o OCR (17/12/2026)
    if (/^cl[i1l]ente\s*:/.test(bx[k]) && nome && mesmoNome(nome, linhas[k].replace(/^\s*cl[i1l]ente\s*:\s*/i, ''))) return null;
    if (!PAGADOR.test(bx[k]) || RECEBEDOR.test(bx[k])) continue;
    let ate = Math.min(linhas.length, k + 6);
    for (let j = k + 1; j < ate; j++) if (FIM_DO_PEDACO(norm[j], bx[j])) { ate = j; break; }
    const doPagador = documentoEntre(linhas, norm, bx, k, ate);
    if (documento && doPagador === documento) return null;
    const nomeDoPagador = nomeDepois(linhas, bx, k, PAGADOR);
    if (nome && nomeDoPagador && mesmoNome(nome, nomeDoPagador) && (!documento || !doPagador || quaseMesmoDocumento(documento, doPagador))) return null;
  }
  return { nome, documento };
}

/** a palavra que só nome de empresa tem (17/12/2026) */
const PALAVRA_DE_EMPRESA = /\b(comerci(o|al)|combustiveis|industria(l|s)?|servicos|distribuidora|transportes?|transportadora|logistica|posto|pecas|autopecas|materiais|construcoes|construtora|engenharia|alimentos|bebidas|supermercados?|mercearia|atacad(o|ista)|varej(o|ista)|farmacia|drogaria|agropecuaria|agricola|representacoes|empreendimentos|participacoes|tecnologia|informatica|solucoes|consultoria|contabilidade|oficina|lubrificantes|petroleo|derivados|produtos|moveis|madeiras|locacoes|locadora|equipamentos|maquinas|veiculos|restaurante|padaria|lanchonete|importacao|exportacao|clinica|laboratorio|hotel|grafica|editora|telecomunicacoes|imobiliaria|incorporadora|mineracao|metalurgica|ferragens|tintas|embalagens|confeccoes|cia|companhia|associados|e filhos?|irmaos)\b/;

/**
 * O "LTDA" que o OCR lê "LIDA" ou "LTOA" no fim do nome da empresa (17/12/2026, o BB escaneado: "POSTO EXEMPLO COMBUSTIVEIS
 * LIDA"). Só a palavra solta no fim (ou antes do ME/EPP/EIRELI): no meio do nome pode ser palavra de verdade. E só em nome
 * de empresa: "MARIA LIDA", pessoa com CPF, virava "MARIA LTDA". É empresa com o CNPJ; sem documento nenhum (o OCR comeu),
 * quando o nome tem palavra de empresa ou o ME/EPP/EIRELI/SA junto do LIDA. Com CPF, nunca.
 */
function ltdaDoOcr(nome: string, documento: string): string {
  const m = /\s(LIDA|LTOA)\.?((?:\s+(?:ME|EPP|EIRELI))?)$/i.exec(nome);
  if (!m || documento.length === 11) return nome;
  const antes = normalizarTexto(nome.slice(0, m.index));
  const empresa = ehCnpj(documento) || !!m[2] || PALAVRA_DE_EMPRESA.test(antes) || /\b(me|epp|eireli|sa|s a)$/.test(antes);
  return empresa ? nome.slice(0, m.index) + ' LTDA' + m[2].toUpperCase() : nome;
}

/** só os dígitos da conta, sem os zeros da esquerda (o DV "X" vira 0) */
const digitosDaConta = (s: string) => s.replace(/[xX]$/, '0').replace(/\D/g, '').replace(/^0+/, '');
/** o número da conta com o DV ("12.345-6") */
const CONTA_COM_DV = String.raw`(\d[\d.]{2,16}-[\dx])(?![\d.\-/])`;

/**
 * A conta da empresa no comprovante (18/12/2026, a 417: duas contas no BB, e o comprovante de uma casava com o extrato da
 * outra), só os dígitos, sem o DV e sem os zeros da esquerda; '' = não achou. A "Conta de débito" do Bradesco ("Agência: 1234 |
 * Conta: 1234567-8") e da CAIXA ("01234 | 1292 | 000012345678-9", com o valor às vezes na linha de baixo); o cabeçalho do BB
 * ("AGENCIA: 1234-5 CONTA: 12.345-6"), só antes do pedaço de quem recebe ou paga (depois vem a conta do outro: "TRANSFERIDO
 * PARA: ... CONTA: 98.765-4"). O "Conta :" do Sicoob e dos outros fica de fora: pode ser a de quem recebe.
 */
function contaDoTexto(linhas: readonly string[], bx: readonly string[]): string {
  const sem = (c: string) => digitosDaConta(c).slice(0, -1).replace(/^0+/, '');
  for (let i = 0; i < linhas.length; i++) {
    const m = /\bconta de debito\s*:?\s*/.exec(bx[i]);
    if (!m) continue;
    const resto = bx[i].slice(m.index + m[0].length) || bx[i + 1] || '';
    const r = new RegExp(String.raw`\bconta\s*:\s*${CONTA_COM_DV}|^\d{3,5}\s*[|/]?\s*\d{3,4}\s*[|/]?\s*${CONTA_COM_DV}`).exec(resto);
    const c = r ? sem(r[1] || r[2]) : '';
    if (c.length >= 4) return c;
  }
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    // o título "DE CONTA CORRENTE P/ CONTA CORRENTE" da transferência do BB não é o rótulo de quem paga
    if ((RECEBEDOR.test(bx[i]) || PAGADOR.test(bx[i])) && !/^de conta corrente\b/.test(bx[i])) break;
    // a agência pode vir estragada pelo OCR ("G234-X"): só a conta importa
    const r = new RegExp(String.raw`\bagencia\s*:\s*[\da-z]{1,5}(?:-[\da-z])?\s+conta\s*:\s*${CONTA_COM_DV}`).exec(bx[i]);
    const c = r ? sem(r[1]) : '';
    if (c.length >= 4) return c;
  }
  // o "Entre contas correntes BB": a "Conta corrente 12345-6" do pedaço "Debitado", até o "Creditado"
  const i = bx.findIndex(l => /^debitado\s*:?$/.test(l));
  for (let j = i + 1; i >= 0 && j < Math.min(linhas.length, i + 6) && !RECEBEDOR.test(bx[j]); j++) {
    const r = new RegExp(String.raw`^conta(?: corrente)?\s*:?\s*${CONTA_COM_DV}`).exec(bx[j]);
    const c = r ? sem(r[1]) : '';
    if (c.length >= 4) return c;
  }
  return '';
}

/**
 * A conta de quem recebeu (18/12/2026): a primeira "Conta" do pedaço de quem recebe ("PAGO PARA: ... CONTA:
 * 00000000000000987654", "TRANSFERIDO PARA: ... CONTA: 98.765-4", "Creditado ... Conta corrente 98765-4"), do mesmo jeito que
 * contaDoTexto (o último dígito é o DV); '' = não achou.
 */
function contaDestinoDoTexto(linhas: readonly string[], bx: readonly string[]): string {
  const i = bx.findIndex(l => RECEBEDOR.test(l) && !/^motivo\b/.test(l));
  for (let j = i; i >= 0 && j < Math.min(linhas.length, i + 10); j++) {
    if (j > i && PAGADOR.test(bx[j]) && !RECEBEDOR.test(bx[j])) break;
    const r = /\bconta(?: corrente)?\s*:?\s*(\d[\d.]{2,16}-[\dx]|\d{5,20})(?![\d.\-/])/.exec(bx[j]);
    const c = r ? digitosDaConta(r[1]).slice(0, -1).replace(/^0+/, '') : '';
    if (c.length >= 4) return c;
  }
  return '';
}

/**
 * Lê o comprovante pelo texto em linhas (textoEmLinhas). O favorecido é quem está do lado de quem recebe (favorecido,
 * destinatário, beneficiário, recebedor, "para"); no Pix recebido, quem pagou. Sem achar o valor, null (não é comprovante);
 * o extrato, a aplicação e o resgate também (17/12/2026).
 */
export function lerComprovante(texto: string): ComprovanteLido | null {
  const crus = texto.split('\n').map(l => l.trim()).filter(Boolean);
  const linhas = crus.map(valorSemEspacoDoOcr);
  const norm = linhas.map(l => normalizarTexto(l));
  const bx = linhas.map(baixa);
  const tudo = norm.join(' ');
  if (naoEPagamento(norm, bx)) return null;
  const acima = valorAcima(linhas, norm);
  const valorLido = valorDoTexto(linhas, norm, bx, acima);
  if (!valorLido) return null;
  // 18/12/2026 (o BB escaneado): com o espaço do OCR na vírgula, o valor só vale se o do documento confirma (igual, ou a
  // diferença cabe em juros ou desconto); "VALOR DO DOCUMENTO 123, 45" e "VALOR COBRADO 9123, 46" de um boleto de 123,00 é o OCR
  // errando os dígitos também: melhor sem valor que com o errado
  if (linhas.some((l, i) => l !== crus[i]) && !valorDoOcrConfirmado(linhas, bx, acima, valorLido)) return null;
  const recebido = /\b(pix recebido|transferencia recebida|ted recebida|voce recebeu|recebimento de pix|credito recebido)\b/.test(tudo);
  const tipo = tipoDoTexto(norm);
  const valor = tipo === 'boleto' ? valorConferidoPeloCodigo(linhas, bx, acima, valorLido) : valorLido;
  const lado = recebido ? PAGADOR : RECEBEDOR;
  const outro = recebido ? RECEBEDOR : PAGADOR;
  let favorecido = '';
  let documento = '';
  // 17/12/2026 (o laboratório): o pedaço só com o CPF/CNPJ, sem nome, não para a busca (o "Recebedor:" do OCR antes do
  // "Beneficiário original / Cedente" da CAIXA): o documento fica de reserva e vale o próximo pedaço com nome
  let reserva = '';
  for (let i = 0; i < linhas.length; i++) {
    // a linha do "MOTIVO ... RECEBEDOR" (o Pix do BB) é texto, não o rótulo (17/12/2026)
    if (!lado.test(bx[i]) || /^motivo\b/.test(norm[i])) continue;
    // o pedaço deste lado: até o rótulo do outro lado
    let fim = linhas.length;
    for (let j = i + 1; j < linhas.length; j++) if (outro.test(bx[j]) && !lado.test(bx[j])) { fim = j; break; }
    const nome = nomeDepois(linhas, bx, i, lado);
    const doc = documentoDoPedaco(linhas, norm, bx, i, fim);
    if (nome) { favorecido = nome; documento = doc || reserva; break; }
    reserva ||= doc;
  }
  if (!favorecido) documento = reserva;
  // com o beneficiário final (o fornecedor por trás do intermediário), o favorecido e o CPF/CNPJ são dele (17/12/2026).
  // Quando o final vem só com o CPF/CNPJ, sem nome, o documento é o dele (é pelo documento que a contabilidade acha a conta
  // e o participante, e o certo é o do fornecedor) e o nome que fica é o do beneficiário, o intermediário: é o nome que o
  // banco põe no histórico (ajuda a casar com a linha) e a pessoa vê por onde o pagamento passou, em vez de um nome vazio.
  // O nome do final sem documento continua sem documento: o do intermediário levaria à conta errada.
  const final = recebido ? null : beneficiarioFinal(linhas, norm, bx);
  // 17/12/2026 (rodada 6): o final com o MESMO nome do beneficiário e sem documento (o OCR estragou o CNPJ, "068B.xxx...", ou o
  // banco repete o nome sem ele) não apaga o CNPJ do beneficiário: é a mesma empresa. Só o CPF/CNPJ com os dígitos
  // verificadores certos: o do beneficiário também pode ter vindo estragado ("€61.557..." de um "01.557...")
  if (final) {
    const mesmo = !!final.nome && !!favorecido && mesmoNome(final.nome, favorecido) && (cnpjValido(documento) || cpfValido(documento));
    if (final.nome) favorecido = final.nome;
    if (final.documento || !mesmo) documento = final.documento;
  }
  // sem quem recebeu, o convênio (17/12/2026, o laboratório: "Convênio : CEMIG DISTRIB - MG" do Sicoob, "CONVENIO: 0123 BB
  // SEGUROS" do débito automático do BB): as regras de favorecido dos clientes usam esse nome, com ou sem a palavra
  // "Convênio", e ela fica na frente. Sem CPF/CNPJ: o número por perto é o código de barras
  if (!favorecido && !recebido) {
    const convenio = nomeDoConvenio(linhas, bx);
    if (convenio) favorecido = 'CONVENIO ' + convenio;
  }
  // o DAS do Sicoob não diz quem recebe (17/12/2026, rodada 6): o favorecido é o SIMPLES NACIONAL, o nome da regra que os
  // clientes trazem do Mister
  if (!favorecido && !recebido && tipo === 'guia' && norm.some(l => /^pagamento (do |de )?simples nacional\b|\brecebimento (de |do )?das$/.test(l))) favorecido = 'SIMPLES NACIONAL';
  // 18/12/2026: o "PAGAMENTO DARF" do Sicoob (e a GPS, o FGTS, a GARE, o DAE) também não diz quem recebe: o favorecido é o nome
  // da guia, para as regras de favorecido terem o que olhar (o código da receita não entra: o nome junta os tributos)
  if (!favorecido && !recebido && tipo === 'guia') {
    const g = norm.map(l => /^(?:comprovante (?:de )?)?pagamento (?:de |do |da )?(darf|gps|fgts|gare|dae)\b/.exec(l)).find(Boolean);
    if (g) favorecido = g[1].toUpperCase();
  }
  // 18/12/2026: na conta de consumo da CAIXA, quem recebe é a "Empresa:" (a COPASA, a CEMIG). Em outros comprovantes a "Empresa:"
  // é quem paga (a do Bradesco NET Empresa, com o "| CNPJ" na linha): só aqui, e sem CNPJ na linha. Com o rótulo sozinho, a de baixo
  if (!favorecido && !recebido && CONCESSIONARIA.test(tudo)) {
    const i = bx.findIndex(l => /^empresa\s*:/.test(l) && !/\bcnpj\b|\|/.test(l));
    const naLinha = i < 0 ? '' : linhas[i].replace(/^\s*empresa\s*:\s*/i, '').trim();
    const nome = i < 0 ? '' : naLinha || (linhas[i + 1] && !/:/.test(linhas[i + 1]) ? linhas[i + 1] : '');
    // 18/12/2026: com o CNPJ na linha de baixo do nome, a "Empresa:" também é a de quem paga
    const depois = bx[i + (naLinha ? 1 : 2)] || '';
    const cnpjEmbaixo = /^cnpj\b/.test(depois) || /^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/.test(depois) || cnpjsComLetrasNoTexto(depois)[0]?.inicio === 0;
    if (/\p{L}{3}/u.test(nome) && !cnpjEmbaixo) favorecido = nome;
  }
  // sem os rótulos: o CPF/CNPJ que não está do lado de quem paga. Na guia, não (17/12/2026): sem rótulo, o número que
  // aparece é o da própria guia, o código de barras ou o CNPJ de quem pagou, nunca o do órgão.
  if (!documento && tipo !== 'guia' && !final) {
    let doOutro = false;
    for (let i = 0; i < linhas.length; i++) {
      if (outro.test(bx[i])) doOutro = true;
      else if (lado.test(bx[i])) doOutro = false;
      // a "Empresa: ... | CNPJ:" (Bradesco) e o "CLIENTE:" do cabeçalho são de quem paga (17/12/2026)
      if (doOutro || /^(empresa|cliente)\b/.test(norm[i])) continue;
      documento = documentoDaLinha(linhas[i], norm[i], bx[i]);
      if (documento) break;
    }
  }
  const conta = contaDoTexto(linhas, bx), contaDestino = contaDestinoDoTexto(linhas, bx);
  return {
    data: dataDoTexto(linhas, norm, bx, acima), valor, favorecido: ltdaDoOcr(favorecido.toUpperCase(), documento).slice(0, 80), documento,
    ...(conta ? { conta } : {}), ...(contaDestino ? { contaDestino } : {}), tipo,
    // os acréscimos pelo valor lido: o do documento lido junto com ele tem o mesmo erro do OCR (não é desconto)
    ...(recebido ? { recebido: true } : {}), ...acrescimosDoTexto(linhas, bx, acima, valorLido),
  };
}

/** o dígito do módulo 10 (os campos da linha digitável do boleto) */
function modulo10(s: string): number {
  let soma = 0, peso = 2;
  for (let i = s.length - 1; i >= 0; i--) { const p = Number(s[i]) * peso; soma += p > 9 ? p - 9 : p; peso = 3 - peso; }
  return (10 - (soma % 10)) % 10;
}
/** o dígito geral do código de barras do boleto (módulo 11, pesos 2 a 9; 0, 10 e 11 viram 1) */
function modulo11(s: string): number {
  let soma = 0, peso = 2;
  for (let i = s.length - 1; i >= 0; i--) { soma += Number(s[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
  const r = 11 - (soma % 11);
  return r === 0 || r === 10 || r === 11 ? 1 : r;
}

/**
 * O código do boleto bancário (não o de arrecadação, que começa com 8) que não fecha (18/12/2026, a 237: a cópia escaneada leu
 * 48 dígitos de uma linha digitável de 47): o tamanho não é o do código (44) nem o da linha digitável (47), ou os dígitos
 * verificadores não batem. Um código assim não serve para dizer que o pagamento é outro (repetidos.mesmoIdentificador).
 */
export function boletoQueNaoFecha(d: string): boolean {
  if (!/^\d+$/.test(d) || d[0] === '8') return false;
  if (d.length !== 44 && d.length !== 47) return true;
  if (d.length === 47 && [[0, 9], [10, 20], [21, 31]].some(([a, b]) => modulo10(d.slice(a, b)) !== Number(d[b]))) return true;
  const barras = d.length === 47 ? d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31) : d;
  return modulo11(barras.slice(0, 4) + barras.slice(5)) !== Number(barras[4]);
}

/**
 * O valor do boleto pelo código de barras ou pela linha digitável (17/12/2026, rodada 6), em centavos; 0 = não tem, ilegível ou
 * com os dígitos verificadores errados (o código também passa pelo OCR). Conserta as letras que o OCR põe no lugar dos
 * números (O, S, I, B) e confere os verificadores: os 3 campos da linha digitável (módulo 10) e o geral (módulo 11). Só o
 * boleto bancário: o de arrecadação (começa com 8) é outro formato.
 */
function valorDoCodigoDeBarras(linhas: readonly string[], bx: readonly string[]): number {
  // o "S" do OCR tanto é 5 quanto 8 (o 412 real: "...O5S1410..." com o verificador geral 8): tenta os dois
  const ocr = (s: string) => s.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/B/g, '8');
  const soCodigo = (s: string) => /\d/.test(s) && /^[\d\s.\-Ss]+$/.test(s);
  const valorDe = (d: string): number => {
    if (d[0] === '8') return 0;
    if (d.length === 47 && [[0, 9], [10, 20], [21, 31]].some(([a, b]) => modulo10(d.slice(a, b)) !== Number(d[b]))) return 0;
    const barras = d.length === 47 ? d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31) : d;
    if (modulo11(barras.slice(0, 4) + barras.slice(5)) !== Number(barras[4])) return 0;
    return Number(barras.slice(9, 19));
  };
  for (let i = 0; i < linhas.length; i++) {
    const m = /\b(codigo de barras|linha digitavel|representacao numerica)\b[^\d]*/.exec(bx[i]);
    let s = m ? ocr(linhas[i].slice(m.index + m[0].length)) : ocr(linhas[i]);
    if (m) for (let j = i + 1; j < Math.min(linhas.length, i + 4) && soCodigo(ocr(linhas[j])); j++) s += ' ' + ocr(linhas[j]);
    if (!soCodigo(s)) continue;
    const d = s.replace(/[^\dSs]/g, '');
    const letras = (d.match(/[Ss]/g) ?? []).length;
    if (letras > 3 || (d.length !== 47 && d.length !== 44)) continue;
    // cada combinação de 5/8 no lugar dos "S"; vale só quando todas as que fecham dão o mesmo valor
    const valores = new Set<number>();
    for (let k = 0; k < 1 << letras; k++) {
      let b = 0;
      const v = valorDe(d.replace(/[Ss]/g, () => ((k >> b++) & 1 ? '8' : '5')));
      if (v) valores.add(v);
    }
    if (valores.size === 1) return [...valores][0];
  }
  return 0;
}

/**
 * O valor do boleto conferido pelo código de barras (17/12/2026, rodada 6, o BB escaneado: o OCR leu "2.479,58" de um
 * "2.429,58", nas duas linhas do valor, e o comprovante não casava com a linha). Vale o do código quando ele difere do lido em
 * UM dígito e o valor do documento lido é igual ao pago (sem acréscimo: no pago com juros ou desconto, o código traz o valor do
 * documento, não o pago). Senão, o lido.
 */
function valorConferidoPeloCodigo(linhas: string[], bx: string[], acima: boolean, lido: number): number {
  const codigo = valorDoCodigoDeBarras(linhas, bx);
  if (!codigo || codigo === lido) return lido;
  const [a, b] = [String(lido), String(codigo)];
  if (a.length !== b.length || [...a].filter((c, i) => c !== b[i]).length !== 1) return lido;
  const r = /valor do documento|valor nominal|^documento\s*:/;
  const i = bx.findIndex(l => r.test(l));
  return i >= 0 && valorDoRotulo(linhas, bx, i, r, acima) === lido ? codigo : lido;
}

/**
 * O valor lido com o espaço do OCR na vírgula, confirmado (18/12/2026): pelo valor do documento (com os juros, a multa e o
 * desconto dos rótulos, a conta tem de fechar; sem rótulo, a diferença até a metade do pago vira juros ou desconto) ou, sem a
 * linha do documento, pelo código de barras do boleto. Sem nada para conferir, não vale: os dígitos também erram.
 */
function valorDoOcrConfirmado(linhas: string[], bx: string[], acima: boolean, lido: number): boolean {
  const r = /valor do documento|valor nominal|^documento\s*:/;
  const i = bx.findIndex(l => r.test(l));
  const doDocumento = i >= 0 ? valorDoRotulo(linhas, bx, i, r, acima) : 0;
  if (!doDocumento) return valorDoCodigoDeBarras(linhas, bx) === lido;
  const { juros = 0, multa = 0, desconto = 0 } = acrescimosDosRotulos(bx);
  if (juros || multa || desconto) return doDocumento + juros + multa - desconto === lido;
  return Math.abs(lido - doDocumento) <= lido / 2;
}

const dias = (a: string, b: string) => Math.abs((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);

/**
 * O sentido (17/12/2026), o custo a mais da linha do lado errado (Infinity = não casa): o recebido só casa com a entrada
 * (o texto diz "recebido"). O boleto e a guia preferem a saída (o boleto pago casava com a entrada de mesmo valor do dia
 * anterior), mas ainda casam com a entrada quando ela é a única: o tipo vem de palavras do texto e erra (a liquidação de
 * título recebido vira "boleto", e há comprovantes gravados com o tipo errado). O Pix e a TED casam com os dois lados.
 */
function custoDoSentido(c: ComprovanteDoLancatudo, valor: number, contaDoExtrato = ''): number {
  if (c.recebido !== undefined) return (valor > 0) === c.recebido ? 0 : Infinity;
  // 18/12/2026 (a 417): o Pix ou a TED enviados (com quem recebeu) da conta deste extrato só casam com a saída: a cópia da
  // transferência de 200.000,00 entre as duas contas da empresa ficava com a "Transferência recebida" de outra pessoa
  if (valor > 0 && contaDoExtrato && c.conta && c.favorecido && (c.tipo === 'pix' || c.tipo === 'transferencia') && mesmaConta(c.conta, contaDoExtrato)) return Infinity;
  // e o pago de outra conta PARA a conta deste extrato (o Pix que o cliente manda do banco dele) só casa com a entrada
  if (valor < 0 && contaDoExtrato && c.conta && c.contaDestino && !mesmaConta(c.conta, contaDoExtrato) && mesmaConta(c.contaDestino, contaDoExtrato)) return Infinity;
  if ((c.tipo === 'boleto' || c.tipo === 'guia') && valor > 0) return LADO_ERRADO;
  return 0;
}
/** mais que a janela inteira de datas mais o nome: o lado certo ganha de qualquer data */
const LADO_ERRADO = 10000;

/**
 * O comprovante poderia casar com a linha (18/12/2026, comprovante de outro mês ou banco)? O mesmo valor, o sentido que o
 * casamento aceita e até 3 dias (sem data, passa). As recusadas ficam de fora: são chaves de linhas do lugar de onde ele veio.
 */
export function podeCasarCom(c: ComprovanteDoLancatudo, l: Pick<LinhaParaCasar, 'data' | 'valor'>, contaDoExtrato = ''): boolean {
  return c.valor > 0 && Math.abs(l.valor) === c.valor && custoDoSentido(c, l.valor, contaDoExtrato) !== Infinity && (!c.data || dias(c.data, l.data) <= 3);
}

/** o que não diz quem é no nome */
const NOME_VAZIO = new Set(['ltda', 'eireli', 'epp', 'me', 'sa', 'de', 'da', 'do', 'das', 'dos', 'e', 'cia']);

/**
 * O quanto a linha não tem o comprovante (17/12/2026), de 0 a 100: 0 = o CPF/CNPJ dele está no histórico do banco; senão,
 * a parte do nome do favorecido que não aparece (o banco corta o nome no fim, então vale a palavra cortada de 4+ letras).
 * Desempata os comprovantes de mesmo valor e dia, que antes iam pela ordem e trocavam as contas.
 */
function distanciaDoNome(c: ComprovanteDoLancatudo, historico: string | undefined): number {
  if (!historico) return 100;
  const doHistorico = /[A-Z]/.test(c.documento) ? historico.toUpperCase().replace(/[^A-Z\d]/g, '') : historico.replace(/\D/g, '');
  if (c.documento.length >= 11 && doHistorico.includes(c.documento)) return 0;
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
 * Devolve a chave da linha → o comprovante; em `lotes`, a chave da linha paga em lote → os comprovantes dela (17/12/2026).
 * 18/12/2026 (a 417, duas contas no BB): o comprovante de outra conta do mesmo banco (comprovantesDeOutraConta) não casa. A conta
 * do extrato é a do Cadastro (contaDoExtrato); sem ela, a dos comprovantes que casaram (contaDosCasados), num segundo casamento.
 */
export function casarComprovantes(linhas: readonly LinhaParaCasar[], comprovantes: readonly ComprovanteDoLancatudo[], contaDoExtrato = ''): ComprovantesCasados {
  let conta = digitosDaConta(contaDoExtrato).length >= 4 ? contaDoExtrato : '';
  if (!conta) {
    const primeiro = casarUmaVez(linhas, comprovantes, '');
    const casados = idsCasados(primeiro);
    conta = comprovantes.some(c => c.conta) ? contaDosCasados(comprovantes, id => casados.has(id)) : '';
    if (!conta) return primeiro;
  }
  const fora = comprovantesDeOutraConta(comprovantes, conta);
  return casarUmaVez(linhas, fora.size ? comprovantes.filter(c => !fora.has(c.id)) : comprovantes, conta);
}

/**
 * A mesma conta (18/12/2026)? A do comprovante (sem o DV) e a do extrato (com ou sem o DV, com a agência na frente ou os zeros):
 * igual, uma o fim da outra, ou um dígito trocado pelo OCR. Na dúvida (número curto), é a mesma.
 */
function mesmaConta(doComprovante: string, doExtrato: string): boolean {
  const c = digitosDaConta(doComprovante), e = digitosDaConta(doExtrato);
  if (c.length < 4 || e.length < 4) return true;
  return [e, e.slice(0, -1)].some(x => x.length >= 4 && (x === c || x.endsWith(c) || c.endsWith(x) || (x.length === c.length && distancia(x, c) <= 1)));
}

/**
 * A conta dos comprovantes que casaram com o extrato (18/12/2026): a que mais casou, com 3 ou mais e mais que o dobro das
 * outras contas juntas; '' = não dá para dizer (uma conta só sem 3 casados, ou duas parecidas).
 */
function contaDosCasados(comprovantes: readonly Pick<ComprovanteDoLancatudo, 'id' | 'conta'>[], casou: (id: string) => boolean): string {
  const vezes = new Map<string, number>();
  for (const c of comprovantes) if (c.conta && casou(c.id)) vezes.set(c.conta, (vezes.get(c.conta) ?? 0) + 1);
  const [melhor, n] = [...vezes].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  const outras = [...vezes].filter(([k]) => !mesmaConta(k, melhor)).reduce((s, [, v]) => s + v, 0);
  return n >= 3 && n > 2 * outras ? melhor : '';
}

/**
 * Os comprovantes de outra conta do mesmo banco (18/12/2026: uma empresa com duas contas no mesmo banco e os comprovantes das
 * duas juntos): o id → a conta impressa nele. A conta do extrato é a do Cadastro (contaDoExtrato); sem ela, a dos comprovantes
 * que casaram (casou, contaDosCasados). Fica de fora o comprovante sem conta legível e o que a pessoa ligou à mão. O pago PARA a
 * conta do extrato também fica, venha de onde vier (o Pix que o cliente manda do banco dele, ou a transferência da outra conta
 * da empresa: é o comprovante certo da entrada desta conta), e o custoDoSentido só deixa ele casar com a entrada. A tela diz
 * "é de outra conta" em vez de "sem linha".
 */
export function comprovantesDeOutraConta(comprovantes: readonly Pick<ComprovanteDoLancatudo, 'id' | 'conta' | 'contaDestino' | 'linha'>[], contaDoExtrato = '', casou?: (id: string) => boolean): Map<string, string> {
  const conta = digitosDaConta(contaDoExtrato).length >= 4 ? contaDoExtrato : casou ? contaDosCasados(comprovantes, casou) : '';
  const out = new Map<string, string>();
  if (!conta) return out;
  for (const c of comprovantes) {
    if (!c.conta || c.linha || mesmaConta(c.conta, conta)) continue;
    // 18/12/2026: sem a exceção dos 3+ comprovantes da conta de origem, que tirava a transferência entre as contas da empresa
    if (!c.contaDestino || !mesmaConta(c.contaDestino, conta)) out.set(c.id, c.conta);
  }
  return out;
}

function casarUmaVez(linhas: readonly LinhaParaCasar[], comprovantes: readonly ComprovanteDoLancatudo[], contaDoExtrato: string): ComprovantesCasados {
  const out: ComprovantesCasados = Object.assign(new Map<string, ComprovanteDoLancatudo>(), { lotes: new Map<string, ComprovanteDoLancatudo[]>() });
  const chaves = new Set(linhas.map(l => l.chave));
  // a escolha da pessoa: um comprovante na linha, ou vários (a folha em lote ligada à mão, 17/12/2026: a soma é conferida na
  // hora de ligar, ligarComprovante, e a tela mostra se confere)
  const daPessoa = new Map<string, ComprovanteDoLancatudo[]>();
  for (const c of comprovantes) if (c.linha && chaves.has(c.linha)) { const g = daPessoa.get(c.linha); if (g) g.push(c); else daPessoa.set(c.linha, [c]); }
  const porChave = new Map(linhas.map(l => [l.chave, l]));
  for (const [chave, g] of daPessoa) {
    const l = porChave.get(chave);
    // o lote em andamento (17/12/2026): um só, menor que a linha com cara de lote, é o começo do lote montado à mão ("faltam
    // R$ X"), não o um para um (só na saída: a folha é paga, não recebida); assim a linha fica sem comprovante para as regras e não aprende o CPF do funcionário
    const andamento = g.length === 1 && !!l && l.valor < 0 && !g[0].recebido && g[0].valor > 0 && g[0].valor < Math.abs(l.valor) && historicoDeLote(l.historico || '');
    if (g.length === 1 && !andamento) out.set(chave, g[0]); else out.lotes.set(chave, g);
  }
  const usados = new Set([...out.values(), ...[...out.lotes.values()].flat()].map(c => c.id));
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
      const ls = linhas.filter(l => Math.abs(l.valor) === valor && !out.has(l.chave) && !out.lotes.has(l.chave));
      if (!cs.length || !ls.length) continue;
      const arestas: { c: number; l: number; custo: number }[] = [];
      cs.forEach((c, i) => ls.forEach((l, j) => {
        const sentido = custoDoSentido(c, l.valor, contaDoExtrato);
        const d = c.data ? dias(c.data, l.data) : 0;
        // o sentido manda, depois a data (1 dia vale mais que o nome inteiro); o nome só desempata. A linha recusada pela
        // pessoa não volta (17/12/2026)
        if (sentido !== Infinity && d <= 3 && !c.recusadas?.includes(l.chave)) arestas.push({ c: i, l: j, custo: sentido + d * 1000 + distanciaDoNome(c, l.historico) });
      }));
      for (const [i, j] of casarMaisBarato(cs.length, ls.length, arestas)) out.set(ls[j].chave, cs[i]);
    }
  }
  casarLotes(linhas, comprovantes, out);
  return out;
}

/** a linha do extrato como o casamento vê */
export interface LinhaParaCasar { chave: string; data: string; valor: number; historico?: string }

/**
 * O resultado do casamento (17/12/2026, a folha em lote): o Map é o de sempre, a linha → o comprovante (um para um); `lotes` é a
 * linha paga em lote → os comprovantes dela (2 ou mais). Uma linha está num ou no outro, nunca nos dois.
 */
export type ComprovantesCasados = Map<string, ComprovanteDoLancatudo> & { lotes: Map<string, ComprovanteDoLancatudo[]> };

/** Os comprovantes da linha (17/12/2026): o do um para um ou os do lote; [] = nenhum. */
export function comprovantesDaLinha(casados: ComprovantesCasados, chave: string): ComprovanteDoLancatudo[] {
  const c = casados.get(chave);
  return c ? [c] : casados.lotes.get(chave) ?? [];
}

/**
 * Quanto falta para o lote somar o valor da linha (17/12/2026), em centavos: 0 = a soma confere; positivo = falta; negativo =
 * passou. O automático só casa o que confere; o ligado à mão pode estar pela metade (a pessoa monta o lote um a um).
 */
export function faltaNoLote(lote: readonly Pick<ComprovanteDoLancatudo, 'valor'>[], valorDaLinha: number): number {
  return Math.abs(valorDaLinha) - lote.reduce((s, c) => s + c.valor, 0);
}

/** O histórico do banco tem cara de pagamento em lote (17/12/2026: a tela oferece a linha para ligar vários comprovantes). */
export const historicoDeLote = (historico: string) => HISTORICO_DE_LOTE.test(normalizarTexto(historico));

/** Os ids de todos os comprovantes casados (17/12/2026): os do um para um e os dos lotes. */
export function idsCasados(casados: ComprovantesCasados): Set<string> {
  return new Set([...casados.values(), ...[...casados.lotes.values()].flat()].map(c => c.id));
}

/**
 * O histórico do banco com cara de pagamento em lote (17/12/2026, olhando os extratos do laboratório): "FOLHA DE PAGAMENTO",
 * "PAG SALAR CRED CONTA", "Pag Fornecedores", o SISPAG do Itaú, o MULTIPAG do Bradesco, o PAGFOR e o "LOTE".
 */
const HISTORICO_DE_LOTE = /\b(folha|salari\w*|salar|pag sal\w*|proventos|remuneracao|lote|sispag|multipag|pagfor|pag(to)? fornec\w*|pagamento (a |de )?fornec\w*|fornecedores)\b/;
/** o lote tem de 2 a 40 comprovantes: com mais candidatos que isso a conta fica cara e o risco de acaso cresce */
const MAXIMO_DO_LOTE = 40;
/**
 * O teto de trabalho de uma chamada de casarComprovantes (17/12/2026: 30 linhas de PAG FORNECEDORES contra 40 valores levavam
 * 2–4 s): a soma das somas parciais visitadas em todas as linhas. Estourou, o lote não casa (o seguro).
 */
const TETO_DE_TRABALHO = 400000;

/**
 * O único subconjunto dos comprovantes que soma exatamente o alvo (centavos); null = nenhum ou mais de um (ambíguo não casa);
 * 'teto' = o trabalho estourou. Programação dinâmica nas somas parciais (só as que ainda alcançam o alvo com o que falta),
 * contando os jeitos até 2; com um jeito só, volta pelas camadas: em cada uma, ou a soma já existia sem o comprovante (fora)
 * ou só existe com ele (dentro).
 */
function loteUnico(cs: readonly ComprovanteDoLancatudo[], alvo: number, teto: { resta: number }): ComprovanteDoLancatudo[] | null | 'teto' {
  const camadas: Map<number, number>[] = [new Map([[0, 1]])];
  let resto = cs.reduce((a, c) => a + c.valor, 0);
  const soma = (m: Map<number, number>, s: number, n: number) => m.set(s, Math.min(2, (m.get(s) ?? 0) + n));
  for (const c of cs) {
    const antes = camadas[camadas.length - 1];
    teto.resta -= antes.size;
    if (teto.resta < 0) return 'teto';
    resto -= c.valor;
    const prox = new Map<number, number>();
    for (const [s, n] of antes) {
      if (s + resto >= alvo) soma(prox, s, n);
      if (s + c.valor <= alvo && s + c.valor + resto >= alvo) soma(prox, s + c.valor, n);
    }
    camadas.push(prox);
  }
  if (camadas[cs.length].get(alvo) !== 1) return null;
  const lote: ComprovanteDoLancatudo[] = [];
  let s = alvo;
  for (let i = cs.length; i > 0; i--) if (!camadas[i - 1].get(s)) { lote.push(cs[i - 1]); s -= cs[i - 1].valor; }
  return lote.length >= 2 && s === 0 ? lote.reverse() : null;
}

/**
 * A folha (ou o pagamento a fornecedores) paga em lote (17/12/2026, a 417 de out/2026: uma linha "FOLHA DE PAGAMENTO" de
 * R$ 16.993,23 e 6 comprovantes de salário do mesmo dia que somam exatamente isso; ficavam "sem linha"). Depois do um para um:
 * os comprovantes de saída ainda livres, da data da linha até 1 dia antes ou depois, que somam EXATAMENTE o valor de uma linha
 * de saída ainda sem comprovante e com o histórico com cara de lote (HISTORICO_DE_LOTE; 17/12/2026: sem ele não casa, nem com
 * os comprovantes todos de transferência, que juntava pagamentos soltos por acaso). De 2 a 40 comprovantes; mais de um jeito de
 * somar não casa (ambíguo), e o comprovante que duas linhas quereriam também não. Nunca tira comprovante de quem já casou nem
 * põe o comprovante na linha que a pessoa recusou. Com o teto de trabalho estourado, a linha não casa e os candidatos dela
 * ficam fora dos outros lotes (o seguro). Grava em `casados.lotes`.
 */
function casarLotes(linhas: readonly LinhaParaCasar[], comprovantes: readonly ComprovanteDoLancatudo[], casados: ComprovantesCasados): void {
  const usados = idsCasados(casados);
  // a guia não vai em lote de folha nem de fornecedor; o recebido não é saída
  const livres = comprovantes.filter(c => !usados.has(c.id) && c.valor > 0 && !!c.data && c.recebido !== true && c.tipo !== 'guia');
  if (livres.length < 2) return;
  const achados: { chave: string; lote: ComprovanteDoLancatudo[] }[] = [];
  const duvidosos = new Set<string>();
  const teto = { resta: TETO_DE_TRABALHO };
  for (const l of linhas) {
    if (l.valor >= 0 || !l.data || casados.has(l.chave) || casados.lotes.has(l.chave)) continue;
    if (!HISTORICO_DE_LOTE.test(normalizarTexto(l.historico || ''))) continue;
    const alvo = -l.valor;
    // o comprovante do valor inteiro (ou maior) não entra: com os valores positivos, faria um "lote" de um só
    const cs = livres.filter(c => c.valor < alvo && dias(c.data, l.data) <= 1 && !c.recusadas?.includes(l.chave));
    if (cs.length < 2 || cs.length > MAXIMO_DO_LOTE) continue;
    const lote = loteUnico(cs, alvo, teto);
    if (lote === 'teto') for (const c of cs) duvidosos.add(c.id);
    else if (lote) achados.push({ chave: l.chave, lote });
  }
  // o comprovante que entrou no lote de duas linhas (ou que a linha do teto estourado talvez quisesse): ninguém fica com ele
  const vezes = new Map<string, number>();
  for (const a of achados) for (const c of a.lote) vezes.set(c.id, (vezes.get(c.id) ?? 0) + 1);
  for (const a of achados) if (a.lote.every(c => vezes.get(c.id) === 1 && !duvidosos.has(c.id))) casados.lotes.set(a.chave, a.lote);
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

/**
 * Os comprovantes de um texto (17/12/2026, o laboratório: o Sicoob imprime dois boletos pagos na mesma página, e só o 1º era
 * lido, com o favorecido do 2º misturado): parte nas linhas que abrem o comprovante, a primeira das 6 de cima que se repete
 * mais abaixo ("SICOOB - SISTEMA DE COOPERATIVAS..."). Só quando cada pedaço é um comprovante (tem valor) e os pedaços não são
 * a mesma via repetida; senão, o texto inteiro. O que vem antes da abertura (o cabeçalho do navegador) fica no 1º pedaço.
 */
export function repartirComprovantes(texto: string): string[] {
  const linhas = texto.split('\n');
  const norm = linhas.map(l => normalizarTexto(l));
  for (let k = 0; k < Math.min(6, linhas.length); k++) {
    if (!/[a-z]{3}/.test(norm[k])) continue;
    const inicios = norm.flatMap((l, j) => (j >= k && l === norm[k] ? [j] : []));
    if (inicios.length < 2) continue;
    const vias = inicios.map((de, t) => linhas.slice(de, inicios[t + 1] ?? linhas.length));
    // as duas vias do mesmo comprovante (o mesmo texto): é um só
    if (new Set(vias.map(v => normalizarTexto(v.join(' ')))).size < vias.length) return [texto];
    const pedacos = vias.map((v, t) => (t === 0 ? linhas.slice(0, inicios[0]).concat(v) : v).join('\n'));
    if (pedacos.every(p => lerComprovante(p))) return pedacos;
  }
  return [texto];
}

/**
 * O que distingue o pagamento (17/12/2026, o laboratório: duas guias de IPVA de mesmo valor, pagas com 1 minuto de diferença,
 * viravam "repetidas"), com o tipo na frente: o código de barras ou a linha digitável ("barras:", só os dígitos, 40+), o ID do
 * Pix ("pix:"), o NSU ("nsu:"), a autenticação ("autenticacao:", só letras e números) ou o agendamento e o código da operação
 * ("operacao:"). '' = não achou.
 */
export function identificadorDoComprovante(texto: string): string {
  const linhas = texto.split('\n').map(l => l.trim()).filter(Boolean);
  const bx = linhas.map(baixa);
  const soNumeroDeBarras = (l: string) => /\d/.test(l) && /^[\d\s.\-'",:;]+$/.test(l);
  for (let i = 0; i < linhas.length; i++) {
    const m = /\b(codigo de barras|linha digitavel|representacao numerica)\b[^\d]*/.exec(bx[i]);
    if (!m) continue;
    let d = linhas[i].slice(m.index + m[0].length).replace(/\D/g, '');
    for (let j = i + 1; j < Math.min(linhas.length, i + 5); j++) {
      // a continuação: só números, ou o resto do rótulo partido ("Representação numérica do" / "código de barras: 7569...")
      const r = /^(do )?codigo de barras\b[^\d]*/.exec(bx[j]);
      if (r) d += linhas[j].slice(r[0].length).replace(/\D/g, '');
      else if (soNumeroDeBarras(linhas[j])) d += linhas[j].replace(/\D/g, '');
      else break;
    }
    if (d.length >= 40) return 'barras:' + d;
  }
  // o código de barras sem rótulo, numa linha só de números (o título do BB: 47 dígitos)
  for (const l of linhas) if (soNumeroDeBarras(l) && /^\d{44,48}$/.test(l.replace(/\D/g, ''))) return 'barras:' + l.replace(/\D/g, '');
  const pix = /\b(E\d{20}[A-Za-z0-9]{11})\b/.exec(texto);
  if (pix) return 'pix:' + pix[1];
  const nsu = /\bnsu\b[^\d\n]*(\d{6,})/.exec(bx.join('\n'));
  if (nsu) return 'nsu:' + nsu[1];
  for (let i = 0; i < linhas.length; i++) {
    const m = /\bautenticacao\b[\s:.]*/.exec(bx[i]);
    if (!m) continue;
    const v = (linhas[i].slice(m.index + m[0].length) || linhas[i + 1] || '').split(/\s+\d{2}\/\d{2}\/\d{4}/)[0].replace(/[^A-Za-z0-9]/g, '');
    if (v.length >= 8) return 'autenticacao:' + v;
  }
  const op = /\b(agendamento|codigo da operacao)\b[^\d\n]*(\d{5,})/.exec(bx.join('\n'));
  return op ? 'operacao:' + op[2] : '';
}
