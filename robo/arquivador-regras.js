// Arquivador novo: as REGRAS, sem o Claude (Vitor, 20/10/2026: "sem o Claude, um robô de verdade").
//
// Este arquivo só DECIDE: recebe o que foi lido de um arquivo da pasta "Claudio Secretario" (texto do PDF por página,
// o XML, o OFX, o TXT do SPED/Sintegra, as linhas da planilha) e a lista de empresas, e devolve para onde ele vai, com
// que nome, com que confiança e por quê. Não lê disco, não move nada: quem lê e move é o arquivador-novo.js. Por isso
// tudo aqui é testável (teste-arquivador-regras.js).
//
// As regras são as da rotina antiga (repositório GUSTAVO\claudio, só leitura), escritas como código:
//   Dicionário   = 00-DICIONARIO-CANONICO.md          03  = 03-LOCALIZADOR-ROTEADOR.md
//   04  = 04-ESPECIALISTA-CONTABIL.md                 04b = 04b-ESPECIALISTA-FOLHA-SOCIETARIO.md
//   05/05a..05f = especialistas fiscais               05d = 05d-FISCAL-MODULO-COMUM.md
//   xml_lote = ferramentas/xml_lote.py (o arquivamento de XML em lote, que já era determinístico)
// Cada regra cita de onde veio. O que a rotina decidia "lendo como um humano" (PDF escaneado, PDF com vários documentos,
// documento sem título conhecido) aqui não é adivinhado: vai para NÃO IDENTIFICADOS com o motivo, ou fica na origem.
'use strict';

// o CNPJ e a chave com letras (desde 2026): a base é packages/core/src/formatos/documento.ts
const { limparDocumento, limparChave, ehCnpj, ehChave, cnpjValido: cnpjConfere, cnpjsComLetrasNoTexto } = require('./gerado/documento');

const LIMIAR = 0.85;                       // Dicionário §3: confiança mínima do Roteador
const OCR_TETO = 0.9;                      // texto lido por OCR nunca passa disso (pedido de 21/10/2026)
const ESCRITORIO = new Set(['27872981000113', '03231837600']);   // 03: CNPJ da Nilma e CPF da contadora nunca são o cliente
const RAIZ_CLIENTES = 'G:\\Meu Drive\\2026';                    // Dicionário §1(c)
// a raiz pelo ano da COMPETÊNCIA (Vitor, 23/10/2026, a migração de ~320 mil arquivos: "opção (b)"): G:\Meu Drive\<AAAA>\
// <cód> - <nome>\…, de ANO_MINIMO até o ano atual; sem ano dedutível nunca vai para 2026 por padrão
const ANO_MINIMO = 2015;
const ANO_DAS_PASTAS = 2026;   // o ano das pastas que o cadastro recebe em "pastas" (as de RAIZ_CLIENTES)
const VIDEO_AUDIO = /\.(mp4|mov|avi|mkv|wmv|webm|mp3|wav|m4a)$/i; // Dicionário §1: ignorados, ficam na origem
// (10/11/2026: "o arquivador vai IGNORAR fotos"; "todas, sem exceção") a foto não é lida (sem OCR), nem arquivada, nem vai para a
// quarentena ou para NÃO IDENTIFICADOS: fica onde chegou. Inclui a foto de comprovante e de boleto (o Posto Berizal). Quem ignora é o
// robô, na entrada (arquivador-novo: a varredura, o reprocesso, o de dentro do compactado; arquivador-continuo: a chegada e a lista
// "Para resolver"); as regras de imagem daqui (decidirImagem, descarteDaImagem) ficam, sem uso, para o caso de voltar.
const FOTO = /\.(jpe?g|jfif|png|heic|heif|webp|gif|bmp|tiff?)$/i;
/** A foto (pelo nome): o arquivador a ignora (10/11/2026). */
const ehFoto = nome => FOTO.test(String(nome || ''));
const CONTEINER = /\.(zip|rar|7z)$/i;                            // Dicionário §1: extraídos, cada arquivo vira item

// ---------------------------------------------------------------------------------------------------------------------
// texto
// ---------------------------------------------------------------------------------------------------------------------
const semAcento = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const so = s => String(s == null ? '' : s).replace(/\D/g, '');
const dois = n => String(n).padStart(2, '0');
/** A chave de 44 com letras no CNPJ do emitente escrita no texto (corrida, em blocos ou pontuada); só a que confere. */
function chaveComLetrasNoTexto(u) {
  for (const m of String(u || '').matchAll(/(?<![\d.\/-])\d(?:[ .\/-]?\d){5}(?:[ .\/-]?[A-Z\d]){12}(?:[ .\/-]?\d){26}(?![ .\/-]?\d)/g)) {
    const d = limparChave(m[0]);
    if (/[A-Z]/.test(d) && ehChave(d) && require('./arquivador-chaves').chaveValida(d)) return d;
  }
  return null;
}
/** Maiúsculas, sem acento, espaços colapsados: é nisso que as regras procuram. */
const norm = s => semAcento(s).toUpperCase().replace(/[ \t\u00a0]+/g, ' ').replace(/(\d) ?\/ ?(?=\d)/g, '$1/');   // "01 / 01 / 2026" (BB) = "01/01/2026"
/** Só letras e números (para comparar nomes de empresa: "A7 COMÉRCIO DE VEÍCULOS LTDA." = "A7COMERCIODEVEICULOSLTDA"). */
// o robô do Gmail grava "&" e "'" no nome da pasta como 0026 e 0027 ("MORONI 0026 XAVIER", "ANTONIA0027S LTDA")
const chaveNome = s => semAcento(String(s == null ? '' : s).replace(/0026/g, '&').replace(/0027/g, "'")).toUpperCase().replace(/[^A-Z0-9]/g, '');

const SUFIXOS = /(\s*[-–]?\s*\b(LTDA\.?|ME|EPP|EIRELI|S\.?\s?\/?\s?A\.?|CIA\.?|& CIA\.?)\s*)+$/;
/** Dicionário §5.2: nome de fornecedor/emissor para pasta e nome de arquivo. */
function nomeNormalizado(razao) {
  let t = String(razao || '').toUpperCase();                         // 2: maiúsculas, preservando acentos
  t = t.replace(/\b(FILIAL\s*\d+|\d{4}-\d{2})\s*$/, '');           // 4b: identificação de filial sai do nome
  t = t.replace(/[.,;/\\|"']/g, ' ').replace(/\s+/g, ' ').trim();   // 4a: pontuação interna vira espaço
  for (let i = 0; i < 3; i++) t = t.replace(SUFIXOS, '').trim();    // 3: sufixos societários no fim
  return t.replace(/[\s-]+$/, '').trim();
}
/** Nome que pode ir para o disco (Windows). */
const nomeSeguro = s => String(s || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');

// ---------------------------------------------------------------------------------------------------------------------
// datas e valores (Dicionário §2)
// ---------------------------------------------------------------------------------------------------------------------
const MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const MES_CURTO = MESES.map(m => m.slice(0, 3));
const anoOk = a => a >= 2000 && a <= 2099;
function mesDoNome(t) {
  const u = norm(t);
  let i = MESES.indexOf(u);
  if (i < 0) i = MES_CURTO.indexOf(u.slice(0, 3));
  return i < 0 ? null : i + 1;
}
/** { mes, ano } → "MM-AAAA" ([MÊS E ANO]). */
const mesAno = c => (c ? dois(c.mes) + '-' + c.ano : null);
/** "dd/mm/aaaa" → "DD-MM-AAAA" ([DATA]); null se não for data. */
function dataBr(t) {
  // "07.16.26283" não é data: segue procurando; "2026-01-30" (ISO, comprovante PIX do Sicoob) também vale
  const re = /(?<!\d)(\d{2})[/.-](\d{2})[/.-](\d{4})(?!\d)|(\d{2})\/(\d{2})\/(\d{4})|(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g;
  let m;
  while ((m = re.exec(String(t || '')))) {
    const d = +(m[1] || m[4] || m[9]), me = +(m[2] || m[5] || m[8]), a = +(m[3] || m[6] || m[7]);
    if (d >= 1 && d <= 31 && me >= 1 && me <= 12 && anoOk(a)) return dois(d) + '-' + dois(me) + '-' + a;
  }
  return null;
}
/** "1.917,42" → "R$1917,42" ([VALOR]); null se não for valor. */
function valorBr(t) {
  // o PDF cola números ("15.869,950,000,0015.869,95"): o 1º valor bem formado, sem exigir separação depois
  const m = /(?<![\d.])(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})/.exec(String(t || ''));
  return m ? 'R$' + m[1].replace(/\./g, '') + ',' + m[2] : null;
}

/** A competência escrita num texto: "09/2026", "setembro/2026", "SET/2026", "09.2026". */
function competenciaSolta(t) {
  const u = norm(t);
  // sem \b no fim: o PDF cola campos ("setembro/202620/10/2026"); "20/10/2026" não vira "10/2026" (precedido de "/")
  let m = /(?<![\d/])(0[1-9]|1[0-2])\s*[/.-]\s*(20\d{2})/.exec(u);
  if (m) return { mes: +m[1], ano: +m[2] };
  m = /\b(JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO|JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\s*(?:DE\s*)?[/.,-]?\s*(20\d{2})/.exec(u);
  if (m) return { mes: mesDoNome(m[1]), ano: +m[2] };
  // o nome do mês por extenso grudado no rótulo (o fundo do BB, 28/10/2026: "MES/ANO REFERENCIAJANEIRO/2025")
  m = /(JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)\s*(?:DE\s*)?[/.,-]?\s*(20\d{2})/.exec(u);
  if (m) return { mes: mesDoNome(m[1]), ano: +m[2] };
  return null;
}

/** Período "dd/mm/aaaa a dd/mm/aaaa" escrito no documento (o mesmo critério do periodo-extrato.js). */
function periodoEscrito(t) {
  const u = norm(t);
  const D = '(\\d{2})[/.-](\\d{2})[/.-](\\d{4})';
  const res = [
    // "Movimentações desde o dia 01/01/2026 até o dia 31/07/2026" (Caixa)
    new RegExp('(?:PERIODO|EXTRATO\\s+(?:DE|DO\\s+PERIODO)|MOVIMENTACAO\\s+DE|MOVIMENTACOES\\s+DESDE|REFERENCIA)[^0-9\\n]{0,40}' + D + '[^0-9\\n]{1,25}?' + D),
    // "Extrato de: Ag: 2557 | CC: 0001234-5 | Entre 01/11/2026 e 30/11/2026" (o consolidado do Bradesco, 29/12/2026)
    new RegExp('\\|\\s*ENTRE\\s+' + D + '\\s+E\\s+' + D),
    new RegExp('DATA\\s+INICIAL[^0-9\\n]{0,10}' + D + '[\\s\\S]{0,60}?DATA\\s+FINAL[^0-9\\n]{0,10}' + D),
    // "Emitidos em: 01/02/2026 a 28/02/2026 - Não Canceladas" (o relatório "Notas Fiscais" do sistema do cliente; Vitor, 29/10/2026)
    new RegExp('EMITIDOS\\s+EM:?\\s*' + D + '\\s*(?:A|ATE)\\s*' + D),
  ];
  for (const re of res) {
    const m = re.exec(u);
    if (!m) continue;
    const de = { dia: +m[1], mes: +m[2], ano: +m[3] }, ate = { dia: +m[4], mes: +m[5], ano: +m[6] };
    if (de.mes < 1 || de.mes > 12 || ate.mes < 1 || ate.mes > 12 || !anoOk(de.ano) || !anoOk(ate.ano)) continue;
    return { de, ate };
  }
  // "PERIODO: 01 A 31/07/2026" (o extrato novo do BB, 28/10/2026: o dia inicial sem o mês, grudado na conta "40282-6PERIODO")
  const m = /PERIODO\s*:?\s*(\d{1,2})\s*(?:A|ATE|-)\s*(\d{1,2})[/.-](\d{2})[/.-](\d{4})(?![\d/])/.exec(u);
  if (m && +m[3] >= 1 && +m[3] <= 12 && anoOk(+m[4]) && +m[1] >= 1 && +m[1] <= +m[2]) return { de: { dia: +m[1], mes: +m[3], ano: +m[4] }, ate: { dia: +m[2], mes: +m[3], ano: +m[4] } };
  return null;
}

/** O período do "Livro Fiscal de Saída/Entrada" do posto ("… POSTO CURRAL DE DENTRO 28/02/2026 a 01/02/2026"): as duas datas depois do título, na ordem que vier (a menor é o começo). */
function periodoLivroInvertido(t) {
  const m = /LIVRO FISCAL DE (?:SAIDA|ENTRADA)[\s\S]{0,160}?(\d{2})\/(\d{2})\/(20\d{2})\s*(?:A|ATE)\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(norm(t));
  if (!m) return null;
  const a = { dia: +m[1], mes: +m[2], ano: +m[3] }, b = { dia: +m[4], mes: +m[5], ano: +m[6] };
  if (a.mes < 1 || a.mes > 12 || b.mes < 1 || b.mes > 12 || !anoOk(a.ano) || !anoOk(b.ano)) return null;
  const chave = x => x.ano * 10000 + x.mes * 100 + x.dia;
  return chave(a) <= chave(b) ? { de: a, ate: b } : { de: b, ate: a };
}

/** Competência pelo nome do arquivo: "07-2026", "07.2026", "072026", "202607", "SETEMBRO 2026", "AGO2026". */
function competenciaDoNome(nome) {
  const u = norm(String(nome || '').replace(/\.[a-z0-9]{2,4}$/i, ''));
  let m = /(?:^|[^0-9])(0[1-9]|1[0-2])[-._ ](20\d{2})(?![0-9])/.exec(u);
  if (m) return { mes: +m[1], ano: +m[2] };
  m = /(JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO|JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[ ._-]*(?:DE[ ._-]*)?(20\d{2})(?![0-9])/.exec(u);
  if (m) return { mes: mesDoNome(m[1]), ano: +m[2] };
  m = /(?:^|[^0-9])(0[1-9]|1[0-2])(20\d{2})(?![0-9])/.exec(u);
  if (m) return { mes: +m[1], ano: +m[2] };
  m = /(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?![0-9])/.exec(u);
  if (m) return { mes: +m[2], ano: +m[1] };
  return null;
}
/** O nome sem as datas completas ("Comprovante_09-11-2026_174648" → "Comprovante__174648"): DD-MM-AAAA, DD.MM.AAAA, DD_MM_AAAA, AAAA-MM-DD. */
function semDataCompleta(nome) {
  return String(nome || '')
    .replace(/(?<![0-9])(0[1-9]|[12]\d|3[01])[-._ ](0[1-9]|1[0-2])[-._ ](20\d{2})(?![0-9])/g, '')
    .replace(/(?<![0-9])(20\d{2})[-._ ](0[1-9]|1[0-2])[-._ ](0[1-9]|[12]\d|3[01])(?![0-9])/g, '');
}
/** Competência pela pasta de mês que o robô do Gmail e o nads criam ("Claudio Secretario\2026-09\<cliente>"). */
function competenciaDaPasta(rel) {
  for (const p of partesDoCaminho(rel).slice(0, -1).reverse()) {
    const m = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(p);
    if (m) return { mes: +m[2], ano: +m[1] };
  }
  return null;
}
const partesDoCaminho = rel => String(rel || '').split(/[\\/]+/).filter(Boolean);
/**
 * O ano (e o mês, quando há) pelas pastas de origem (23/10/2026, a migração): "2024", "03.2025", "2026-03", "2026\03".
 * A pasta mais funda vale. Fora as do cliente ("0010 - …") e as que só têm o ano no meio de outro nome.
 */
function anoDaPasta(rel) {
  const partes = partesDoCaminho(rel).slice(0, -1);
  for (let i = partes.length - 1; i >= 0; i--) {
    const p = partes[i].trim();
    let m = /^(20\d{2}|19\d{2})$/.exec(p);
    if (m) { const prox = partes[i + 1] && /^(0[1-9]|1[0-2])$/.exec(partes[i + 1].trim()); return prox ? { ano: +m[1], mes: +prox[1] } : { ano: +m[1] }; }
    m = /^(0[1-9]|1[0-2])[.\-_ ](20\d{2})$/.exec(p);
    if (m) return { ano: +m[2], mes: +m[1] };
    m = /^(20\d{2})[.\-_ ](0[1-9]|1[0-2])$/.exec(p);
    if (m) return { ano: +m[1], mes: +m[2] };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// CNPJ / CPF
// ---------------------------------------------------------------------------------------------------------------------
function cnpjValido(d) {
  return ehCnpj(String(d)) && cnpjConfere(d);
}
function cpfValido(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const calc = n => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return calc(9) === +d[9] && calc(10) === +d[10];
}
/**
 * Todos os CNPJ/CPF de um texto, na ordem em que aparecem (só os de dígito verificador certo). CNPJ formatado ou com 14
 * dígitos soltos; CPF só formatado (11 dígitos soltos é qualquer coisa: telefone, conta). 03: nunca montar um CNPJ
 * juntando dígitos do nome. `grudados`: também o CNPJ formatado colado no número de antes (abaixo).
 */
function documentosDoTexto(t, grudados) {
  // B9b (Vitor, 29/10/2026): o OCR lê o ponto do CNPJ como vírgula ("51.159,571/0001-04", "17,713.597/0001-14"): a máscara com vírgula vale (o tamanho do texto não muda;
  // o dígito verificador continua conferindo)
  const s = String(t || '').replace(/(?<!\d)([A-Z\d]{2})[.,]([A-Z\d]{3})[.,]([A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/g, '$1.$2.$3');
  const achados = [];
  const re = /(?<![\d./-])(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}|\d{14})(?![\d])/g;
  let m;
  while ((m = re.exec(s))) {
    const d = limparDocumento(m[1]);
    if ((d.length === 14 && cnpjValido(d)) || (d.length === 11 && cpfValido(d))) achados.push({ doc: d, pos: m.index });
  }
  // "053.997.059/0001-62": o Bradesco imprime o CNPJ com um zero à frente (15 dígitos)
  const re15 = /(?<![\d])0([A-Z\d]{2})\.([A-Z\d]{3})\.([A-Z\d]{3})\/([A-Z\d]{4})-(\d{2})(?![\d])/g;
  while ((m = re15.exec(s))) {
    const d = limparDocumento(m.slice(1, 6).join(''));
    if (cnpjValido(d)) achados.push({ doc: d, pos: m.index });
  }
  // (29/12/2026) o DAE do parcelamento da Fazenda de Minas pontua o CNPJ de outro jeito: "33.444555.0001/81" (o verificador continua conferindo)
  for (const x of s.matchAll(/(?<![\d./-])(\d{2})\.(\d{6})\.(\d{4})\/(\d{2})(?!\d)/g)) { const d = x.slice(1, 5).join(''); if (cnpjValido(d)) achados.push({ doc: d, pos: x.index }); }
  // o CNPJ formatado grudado no número de antes (27/10/2026: o recibo do SEDIF da DeSTDA imprime a inscrição estadual e o
  // CNPJ colados, "680737193000101.884.649/0001-85"): a máscara já diz onde ele começa. Só com `grudados` (o documento sem
  // título conhecido e a pasta de origem da migração): o DANFE da HELLO também cola, e lá vale a decisão do 2º lote do Vitor
  const reGrudado = grudados ? /(?<=\d)([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})(?![\d])/g : null;
  while (reGrudado && (m = reGrudado.exec(s))) {
    const d = limparDocumento(m[1]);
    if (cnpjValido(d) && !achados.some(a => a.doc === d && Math.abs(a.pos - m.index) <= 1)) achados.push({ doc: d, pos: m.index });
  }
  // os CNPJs com letras (desde 2026), já com os verificadores conferidos
  for (const x of cnpjsComLetrasNoTexto(s)) if (!achados.some(a => a.doc === x.cnpj && Math.abs(a.pos - x.inicio) <= 1)) achados.push({ doc: x.cnpj, pos: x.inicio });
  // e o formatado colado numa palavra ("CNPJ 12.ABC.345/01DE-35CENTRO", o extrato do Sicredi), como o de número já era lido
  for (const x of s.matchAll(/(?<![\d./-])([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})(?!\d)/g)) {
    const d = limparDocumento(x[1]);
    if (/[A-Z]/.test(d) && !achados.some(a => a.doc === d && Math.abs(a.pos - x.index) <= 1)) achados.push({ doc: d, pos: x.index });
  }
  return achados.sort((a, b) => a.pos - b.pos);
}
/** Raiz de CNPJ impressa sozinha ("CPF/CNPJ do Empregador 11.536.337", guia do FGTS Digital). */
function raizesDoTexto(t) {
  const out = [];
  const re = /(?<![\d./-])(\d{2}\.\d{3}\.\d{3})(?![\d./-])/g;
  let m;
  while ((m = re.exec(String(t || '')))) out.push(so(m[1]));
  // a raiz com letras (não tem verificador: quem usa só aceita a que é de cliente)
  for (const x of String(t || '').matchAll(/(?<![A-Z\d./-])([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3})(?![A-Z\d./-])/g)) if (/[A-Z]/.test(x[1])) out.push(x[1].replace(/\./g, ''));
  return out;
}
/** CNPJ mascarado "22.***.579/****-**" (guia estadual da internet): dígitos visíveis por posição. */
function mascarasDoTexto(t) {
  const out = [];
  const re = /([A-Z\d]{2}|\*\*)\.([A-Z\d]{3}|\*{3})\.([A-Z\d]{3}|\*{3})\/([A-Z\d]{4}|\*{4})-(\d{2}|\*\*)/g;
  let m;
  while ((m = re.exec(String(t || '')))) { if (m[0].includes('*')) out.push(m.slice(1, 6).join('')); }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// cadastro de empresas (03 regra 1 e regra 3; Dicionário §2.1)
// ---------------------------------------------------------------------------------------------------------------------
const REGIMES = { SIMPLES: 'SIMPLES NACIONAL', PRESUMIDO: 'LUCRO PRESUMIDO', REAL: 'LUCRO REAL', MEI: 'MEI', FISICA: 'PESSOA FISICA', ISENTAS: 'ISENTA', DOMESTICAS: 'DOMESTICA' };
/** Dicionário §2.1: texto da planilha → regime canônico. Aceita também o canônico e os nomes do core do nads. */
function regimeCanonico(t) {
  const k = chaveNome(t);
  if (!k) return null;
  for (const [de, para] of Object.entries(REGIMES)) if (k === de || k === chaveNome(para)) return para;
  if (k === 'SIMPLESNACIONAL') return 'SIMPLES NACIONAL';
  if (k === 'ISENTA' || k === 'IMUNE') return 'ISENTA';
  if (k === 'PESSOAFISICA') return 'PESSOA FISICA';
  if (k === 'DOMESTICA') return 'DOMESTICA';
  return undefined;   // fora da tabela: VOCABULARIO_AUSENTE
}

// 03: decisões do responsável que valem sem perguntar de novo.
// Os códigos vêm da planilha antiga. Com o cadastro do nads como fonte, o código pode ter mudado de dono (a ZELO era a 591
// na planilha; no Entregas a 591 é a AAP INTERMEDIAÇÕES e a ZELO é a 602): por isso cada linha leva o nome, e quem decide
// é confirmado(), que confere o nome e, se o código mudou, acha o código atual pelo nome (único) — senão não usa.
const DOC_CONFIRMADO = { '42460727615': [62, 'CARLOS LUCAS MENDES'], '36857858691': [424, 'JOELFLOR PEREIRA'],   // (03)
  // 23/10/2026 (Vitor, pelo coordenador: "Joelflor 422 × 424: siga a regra confirmada (424)"): o CNPJ da JOELFLOR PEREIRA
  // DA ROCHA LTDA (422, inativa no Entregas, sem pasta no Drive) também vai para a 424
  '17683269000112': [424, 'JOELFLOR PEREIRA'] };
// a ZELO (matriz e filiais na mesma pasta) saiu daqui em 23/10/2026 (Vitor: "o código da ZELO mudou para 591"): vale o cadastro
const RAIZ_MESMA_PASTA = {};
const APELIDOS = [                                                          // 03: "Apelidos confirmados pelo responsável"
  { re: /\bFITO A\b(?!\s*LIMENTOS)/, codigo: 309, nome: 'FITO ALIMENTOS' },
  // 23/10/2026 (Vitor): "FITO IND…" / "FITO IND. E COM." = 292 (a 294 tem o mesmo nome, inativa); "FITO A…" = 309
  { re: /\bFITO IND(USTRIA)?\b/, codigo: 292, nome: 'FITO INDUSTRIA', venceHomonimo: true },
  { re: /\bFACIL VISTORIAS\b/, codigo: 358, nome: 'MITRA TRANSPORTE' },
  { re: /\bGMM ATIVOS FLORESTAIS\b/, codigo: 356, nome: 'A7 COMERCIO' },
];
const CONTAS_CONFIRMADAS = [                                                // 03: "Contas bancárias confirmadas"
  // as contas da ZELO (BB 402427, Bradesco 33229) saíram em 23/10/2026: vale o cadastro (a conta já arquivada só dela)
  { banco: 'ITAU', conta: '996992', codigo: 356, nome: 'A7 COMERCIO' },
  { banco: 'BNB', conta: '626840', codigo: 356, nome: 'A7 COMERCIO' },
  { banco: 'SANTANDER', conta: '130098175', codigo: 356, nome: 'A7 COMERCIO' },
  { banco: 'SANTANDER', conta: '130099585', codigo: 515, nome: 'A7 MOBILE' },
];
const HASH_CONFIRMADO = {                                                   // 03: "Arquivos confirmados pelo responsável"
  dccd3c24ffca7f0a184c2f90ca210e3c9c75824a6efb66d4747a705040571a8e: 584, da752bfbd3b83177484ce280ff7f3e262d8f79075d81ef5e8529c52dc2ae4f32: 584,
  b5131c8dc30d5bb5f3b9f72bada2216c1c1afb1a4e1b43a0c910d69abafd0926: 584, dd56e069fa619f1f5a39c574d7f50bab50a50c635a7251b43aa163337e006e05: 584,
  '8bf8a1df2177acadf84e66aeff6314e6990bb801bf3da3313864e7852bc03dbe': 584, '88b8241f82eb6330052e19c71f48a76971f737126e43b6bd66d5267258b05985': 356,
  '50d18b3ac3eb39c03318a74c19f01436b0c842cf005875f469837731edb106d8': 358, '20e9669e6912372a6244a0a3a598a1a267c25a7611c4eb39845333e80d789b6c': 358,
  '7e7d073c73b34ac734566803ab78110f1ee97695c281a36fae5698a74538833e': 358, d822931f9674c02f5bc61d3801a24ce3af0f24fabab3cf68dc23c4fa03455909: 358,
};
HASH_CONFIRMADO.d378ba6934daa35ef03df5c440a8d3319356924ff51f81318f2cb4e9109b6a1e = 413;   // Relatório_Set_26.xlsx (Vitor, 23/10/2026)
const NOME_DO_HASH = { 584: 'IMOBILIARIOS M', 356: 'A7 COMERCIO', 358: 'MITRA TRANSPORTE', 413: 'BRAZILIAN FORESTRY' };
// Descartes confirmados pelo responsável (Vitor, 23/10/2026): vão para a QUARENTENA (nunca apagados), com linha no manifesto.
// Os registros de envio do emissor da MADEIREIRA ("env-lot=…", "Erro-…") e os 2 editais da Prefeitura de Rio Pardo de Minas.
const HASH_DESCARTE = Object.fromEntries([
  ['028a68a74d8caa4c0f467fc6acf818019496a492326c26c055b4e2be648f48bc', 'registro de envio do emissor'], ['73ae80fe26e4bbae825387d5c9e92b36a7b623c895e9f2b10a63a7cb2a6396a3', 'registro de envio do emissor'],
  ['9f9a21b15a3b45c63fee50c9ddb3871fb2c5d2d2e4eefd72615469dff1f790c0', 'registro de envio do emissor'], ['03134a61a35de451e31e6488eb4e29a55e5ac76ba7e69fc24de666de53137953', 'registro de envio do emissor'],
  ['193ff17418636c51577ed1566fad65c71d18487568645d620cae8c07b52ed393', 'registro de envio do emissor'], ['7d36ede5f1db040da0dbd14f1170d2d3010f07d41be4586e70b2e1c934a582dd', 'registro de envio do emissor'],
  ['ac3267c3dbb2b49d1a2235d734ec05f9fb84bfe90758c61f4d3c87d240623bbe', 'registro de envio do emissor'], ['45682ab4f3720981da8aee1eccc93d1df09c7585af416d62d7f655d0cefe73b8', 'registro de erro do emissor'],
  ['561a74ee0b27cdbd39e09df63fab6157f83830cb3b9ae767d2fcf7bbc3a91e83', 'edital de licitação da prefeitura'], ['02d945e9300c0e1d35e277682291fe755ed179688ca21f0a42cdd2458351ce5b', 'edital de licitação da prefeitura'],
]);

/** O código confirmado no 03, conferido contra o cadastro atual (null se o código não é mais daquela empresa e o nome não acha um só). */
function confirmado(codigo, nome, cad) {
  if (!cad || !nome) return codigo;
  const k = chaveNome(nome);
  const casa = c => c && [c.razao].concat(c.outrosNomes || []).some(n => chaveNome(n).includes(k));
  if (casa(cad.porCod.get(codigo))) return codigo;
  const outros = [...cad.porCod.values()].filter(casa).map(c => c.codigo);
  // matriz e filiais com o mesmo nome: fica a de menor código (a matriz, como "ZELO … - MATRIZ" 602)
  const matriz = outros.filter(c => /MATRIZ/.test(norm(cad.porCod.get(c).razao)));
  return outros.length === 1 ? outros[0] : matriz.length === 1 ? matriz[0] : null;
}

/**
 * A lista de empresas: linhas { codigo, razao, fantasia, doc, ie, regime } (a planilha da rotina e/ou o cadastro do
 * nads) e as pastas que já existem em G:\Meu Drive\2026 (nomes "<código> - <nome>").
 */
function montarCadastro(linhas, pastas) {
  const porCod = new Map(), porDoc = new Map(), porRaiz = new Map(), porNome = new Map(), porNomeEntregas = new Map();
  const add = (m, k, c) => { if (!k) return; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(c); };
  for (const l of linhas || []) {
    const codigo = Number(l.codigo);
    if (!Number.isInteger(codigo) || codigo <= 1) continue;   // a linha 1 da planilha é a "Empresa EXEMPLO"
    const doc = limparDocumento(l.doc);
    const reg = regimeCanonico(l.regime);
    const outrosNomes = (l.outrosNomes || []).map(n => String(n).trim()).filter(Boolean);
    // nomesAnteriores: as razões de antes da troca no nads (13/11/2026); também estão em outrosNomes
    const nomesAnteriores = (l.nomesAnteriores || []).map(n => String(n).trim()).filter(Boolean);
    porCod.set(codigo, { codigo, razao: String(l.razao || '').trim(), outrosNomes, nomesAnteriores, fantasia: String(l.fantasia || '').trim(), doc, ie: so(l.ie), regime: reg === undefined ? undefined : reg, regimeTexto: l.regime || null, ativo: l.ativo !== false });
    for (const d of [doc].concat((l.outrosDocs || []).map(limparDocumento))) {   // CPF e CNPJ do mesmo cliente (fontes diferentes)
      if (d.length === 14 || d.length === 11) add(porDoc, d, codigo);
      if (d.length === 14) add(porRaiz, d.slice(0, 8), codigo);
    }
    add(porNome, chaveNome(l.razao), codigo);
    if (l.nomeEntregas) add(porNomeEntregas, chaveNome(l.nomeEntregas), codigo);
    outrosNomes.forEach(n => add(porNome, chaveNome(n), codigo));
    if (l.fantasia && chaveNome(l.fantasia).length >= 6) add(porNome, chaveNome(l.fantasia), codigo);
  }
  // as contas bancárias do cadastro (Vitor, 28/10/2026), uma linha por conta: { codigo, banco, agencia, conta } normalizadas
  const contas = [];
  for (const l of linhas || []) {
    const codigo = Number(l.codigo);
    if (!porCod.has(codigo)) continue;
    const vistas = new Map();
    for (const c of l.contas || []) {
      const conta = numeroDeConta(c.conta);
      if (!conta || conta.base.length < 3) continue;
      // a conta que o robô aprendeu sozinho dos extratos (origem drive/gmail) é menos certa que a posta por uma pessoa (o Vitor no
      // Entregas, o Cadastro do nads): numa conta em dois clientes, a posta por uma pessoa desempata
      const x = { codigo, banco: bancoDoCadastro(c.banco), agencia: numeroDeConta(c.agencia), conta, aprendida: c.fonte === 'entregas' && /^(drive|gmail)$/i.test(String(c.origem || '')) };
      const k = [x.banco, x.agencia && x.agencia.base, conta.base, conta.dv].join('|');
      // (25/11/2026) a mesma conta aprendida no Entregas E posta no Cadastro do nads ("bb" e "banco-do-brasil"): fica uma
      // linha só, posta por uma pessoa; antes ficava a primeira, a aprendida, e a conta perdia o desempate contra o outro cliente que a aprendeu
      if (!vistas.has(k)) { vistas.set(k, x); contas.push(x); } else if (!x.aprendida) vistas.get(k).aprendida = false;
    }
    porCod.get(codigo).contas = contas.filter(x => x.codigo === codigo);
    // os bancos do cliente no cadastro, com ou sem o número da conta (a trava do banco, Vitor, 28/10/2026)
    porCod.get(codigo).bancos = new Set([].concat(l.bancos || []).map(bancoDoCadastro).filter(Boolean).concat(porCod.get(codigo).contas.map(x => x.banco).filter(Boolean)));
    if (l.socios && l.socios.length) porCod.get(codigo).socios = l.socios;
  }
  const cad = { porCod, porDoc, porRaiz, porNome, porNomeEntregas, contas };
  for (const [d, [c, nome]] of Object.entries(DOC_CONFIRMADO)) { const atual = confirmado(c, nome, cad); if (atual != null && porCod.has(atual)) porDoc.set(d, new Set([atual])); }
  // pastas no Drive: duas pastas com o mesmo código (ex.: "591 - AAP INTERMEDIACOES" e "591 - ZELO …") não servem a ninguém
  const pastasPorCod = new Map(), pastasDuplicadas = new Map();
  for (const p of pastas || []) {
    const m = /^(\d+)\s*-\s*/.exec(p);
    if (!m) continue;
    if (pastasPorCod.has(+m[1])) pastasDuplicadas.set(+m[1], (pastasDuplicadas.get(+m[1]) || [pastasPorCod.get(+m[1])]).concat(p));
    else pastasPorCod.set(+m[1], p);
  }
  return Object.assign(cad, { pastas: pastasPorCod, pastasDuplicadas, todasAsPastas: (pastas || []).slice() });
}
/** As pastas de cliente das outras raízes de ano (G:\Meu Drive\<AAAA>) e o mapa da migração no cadastro (23/10/2026). */
function comAnosEMapa(cad, pastasPorAno, mapaMigracao) {
  cad.pastasPorAno = pastasPorAno instanceof Map ? pastasPorAno : new Map(Object.entries(pastasPorAno || {}).map(([a, l]) => [+a, l]));
  cad._porAno = null;
  if (mapaMigracao) cad.mapaMigracao = mapaMigracao;
  return cad;
}

/** Os clientes de um CNPJ/CPF (03: 14 dígitos completos decidem sozinhos; raiz da tabela da ZELO vai para a matriz). */
function clientesDoDoc(doc, cad) {
  if (!doc || ESCRITORIO.has(doc)) return [];
  if (cad.porDoc.has(doc)) return [...cad.porDoc.get(doc)];
  if (doc.length === 14 && RAIZ_MESMA_PASTA[doc.slice(0, 8)]) { const [c, nome] = RAIZ_MESMA_PASTA[doc.slice(0, 8)]; const atual = confirmado(c, nome, cad); return atual != null ? [atual] : []; }
  return [];
}

/** Cliente pela pasta (ou contêiner) onde o arquivo estava: "356 A7 …", "2026-09\GRANMIX …", "SIEG 2026-09 - <nome>.zip". */
/**
 * A pasta de origem que dá o cliente. (29/10/2026) A subpasta mais funda que só tem o nome do cliente ("SU SEDUÇÃO MODA INTIMA LTDA.rar") não tira a força da
 * pasta de cima que traz o código e o nome conferidos ("0443 - SU SEDUÇÃO MODA INTIMA LTDA - ME"), quando as duas dizem o MESMO cliente.
 */
function clienteDaPasta(rel, cad) {
  const r = clienteDaPasta1(rel, cad);
  if (!r || r.forte) return r;
  const partes = partesDoCaminho(rel);
  for (let k = partes.length - 1; k >= 2; k--) {
    const acima = clienteDaPasta1(partes.slice(0, k).concat('x').join(String.fromCharCode(92)), cad);
    if (acima && acima.forte && acima.codigo === r.codigo) return Object.assign({}, acima, { como: r.como + '; confere com ' + acima.como });
  }
  return r;
}
function clienteDaPasta1(rel, cad) {
  const partes = partesDoCaminho(rel).slice(0, -1);
  const nomeArq = partesDoCaminho(rel).slice(-1)[0] || '';
  const mapa = cad.mapaMigracao || null;
  const vistas = [];
  for (const parte of partes.reverse()) {
    const maisFundas = vistas.slice(); vistas.push(parte);
    if (/^\d{4}-\d{2}$/.test(parte) || /^\d{6}/.test(parte)) continue;
    // 23/10/2026 (a migração): pasta de data ("03", "04.2025", "2026") não é código de cliente; a decisão do admin para a
    // pasta (o mapa da migração) vale primeiro; pasta de pessoa da equipe ou de área (FERNANDO, ADIVANIA, IMPORTAÇÃO,
    // OUTROS…) e pasta que junta matriz e filiais não dão o cliente
    if (/^\d{1,2}$/.test(parte) || /^\d{1,2}[.\-_ ]\d{4}$/.test(parte) || /^(19|20)\d{2}\b/.test(parte)) continue;
    // o dia inteiro (22/12/2026): "10-01-2025" dava o cliente 10 e "23.06.2026" o 23, no lugar do produtor da pasta de cima
    if (/^(0?[1-9]|[12]\d|3[01])[.\-_ ](0?[1-9]|1[0-2])[.\-_ ]((19|20)\d{2}|\d{2})$/.test(parte)) continue;
    // "06-26", "03.26", "04_26": mês-ano com o ano de dois dígitos (a pasta do Berizal "06-26" dava o cliente 6; 29/10/2026)
    const mmaa = /^(0[1-9]|1[0-2])[.\-_ \/](\d{2})$/.exec(parte);
    if (mmaa && +mmaa[2] >= 15 && +mmaa[2] <= 40) continue;
    const pm = mapa ? mapa.clienteDaPasta(parte) : undefined;
    if (pm === null) {
      // 27/10/2026 (Vitor): na pasta que junta matriz e filiais, o nome do arquivo pode dizer qual (o mapa: "OV1" = 409)
      const g = typeof mapa.grupoDaPasta === 'function' ? mapa.grupoDaPasta(parte) : null;
      const c = g ? codigoDoGrupoPeloNome(nomeArq, g) : null;
      if (c != null && cad.porCod.has(c)) return { codigo: c, como: 'pasta "' + parte + '" com "' + nomeArq + '": o nome do arquivo diz o cliente ' + c + ' (Vitor, 27/10/2026)', forte: true };
      continue;
    }
    if (pm !== undefined) { if (cad.porCod.has(pm.cliente)) return { codigo: pm.cliente, como: 'pasta "' + parte + '" = cliente ' + pm.cliente + ' (' + pm.porque + ')', forte: true }; continue; }
    if (mapa && mapa.semPista(parte)) continue;
    const m = /^(\d{1,4})\b/.exec(parte);
    if (m && cad.porCod.has(+m[1])) {
      // o código com o nome junto ("0010 - DORNAS HAVANA LTDA - ME") confere com o cadastro: pista forte (a migração)
      const resto = parte.slice(m[0].length).replace(/^\s*-?\s*/, '');
      const c = cad.porCod.get(+m[1]);
      const k = s => chaveNome(s).slice(0, 10);
      const confere = resto.length >= 4 && [c.razao].concat(c.outrosNomes || [], c.fantasia ? [c.fantasia] : []).some(n => k(n) && k(resto) && (k(n).startsWith(k(resto).slice(0, 8)) || k(resto).startsWith(k(n).slice(0, 8))));
      // uma subpasta mais funda com o nome de OUTRO cliente ("0434 - CONSTRUNOVO…\EXTRATOS - ANDRIELE.rar\…" = a 429): a pasta
      // do código não decide (27/10/2026)
      const outros = maisFundas.filter(p => /\.(zip|rar|7z)$/i.test(p)).flatMap(p => palavrasDistintivas(p).map(w => clientesPeloNomeCurto(w, cad))).filter(l => l.length && l.length <= 3 && !l.includes(+m[1]));
      if (outros.length) return null;
      return { codigo: +m[1], como: 'código no nome da pasta "' + parte + '"' + (confere ? ' (o nome confere com o cadastro)' : ''), forte: confere };
    }
    const limpo = parte.replace(/\.(zip|rar|7z)$/i, '').replace(/^SIEG \d{4}-\d{2} - /i, '');
    const n = chaveNome(limpo);
    // uma palavra só ("FERNANDO", "FISCAL") não é nome de cliente (23/10/2026: a pasta FERNANDO da migração dava a 161)
    if (n.length >= 6 && norm(limpo).split(/[^A-Z0-9]+/).filter(w => w.length >= 2).length >= 2) {
      if (cad.porNome.has(n) && cad.porNome.get(n).size === 1) return { codigo: [...cad.porNome.get(n)][0], como: 'nome da pasta "' + parte + '"' };
      const cands = new Set();
      for (const [k, cs] of cad.porNome) if (k.length >= 6 && (k.startsWith(n) || n.startsWith(k))) cs.forEach(c => cands.add(c));
      if (cands.size === 1) return { codigo: [...cands][0], como: 'nome da pasta "' + parte + '"' };
      // 23/10/2026: o robô do SIEG nomeia a pasta e o lote ("SIEG AAAA-MM - <nome>.zip") com o nome do cliente no Entregas;
      // as filiais costumam ter a mesma razão no nads, mas no Entregas o nome é de um código só (TEOBALDO … LTDA = 299)
      const pe = cad.porNomeEntregas && cad.porNomeEntregas.get(n);
      if (pe && pe.size === 1) return { codigo: [...pe][0], como: 'nome do cliente no Entregas na pasta "' + parte + '" (lote do SIEG)' };
    }
  }
  return null;
}

/** As palavras de uma subpasta que podem ser nome de cliente (as de 6+ letras que não são de pasta nem de mês). */
const PALAVRAS_DE_PASTA = new Set(['EXTRATOS', 'EXTRATO', 'BANCARIOS', 'DOCUMENTOS', 'DOCUMENTO', 'CONSTITUTIVOS', 'FISCAL', 'FISCAIS', 'DEPARTAMENTO', 'OUTROS', 'COMPROVANTES', 'COMPROVANTE', 'PAGTOS', 'PAGAMENTOS', 'BOLETOS', 'IMPORTACAO', 'CERTIDOES', 'CONTRATO', 'CONTRATOS', 'SOCIAL', 'LICITACAO', 'DESCOMPACTADO', 'SUCESSO', 'MATRIZ', 'FILIAL', 'SINTEGRA', 'ADICIONADOS', 'RELATORIOS', 'RELATORIO', 'PARCELAMENTO', 'SIMPLES', 'NACIONAL', 'ESTADUAL', 'FEDERAL', 'MUNICIPAL', 'CONTRIBUICAO', 'CONTRIBUICOES', 'BALANCETES', 'BALANCETE', 'PESSOAL', 'FOLHA', 'CADASTRO', 'BANCARIO', 'BANCARIA', 'NOTAS', 'ENTRADA', 'ENTRADAS', 'SAIDAS', 'EMITIDAS', 'RECEBIDAS', 'ARQUIVOS', 'DOWNLOADS', 'IMAGENS', 'PLANILHAS', 'DIVERSOS', 'ESCRITA', 'CONTABIL', 'CONTABILIDADE', 'ALTERACAO', 'CONTRATUAL', 'APLICACAO', 'APLICACOES', 'INVESTIMENTO', 'CARTAO', 'CREDITO', 'DEBITO', 'MAQUININHA', 'MAQUININHAS', 'IMPOSTOS', 'GUIAS', 'RESTITUICAO', 'SOLICITACAO', 'CERTIFICADO', 'DIGITAL', 'ESCRITURA', 'FAZENDA', 'FAZENDAS', 'VEICULOS', 'ATIVO', 'IMOBILIZADO', 'DEPRECIACAO', 'TRIMESTRE', 'JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO']);
function palavrasDistintivas(parte) {
  return norm(String(parte || '').replace(/\.(zip|rar|7z)$/i, '')).split(/[^A-Z0-9]+/).filter(w => w.length >= 6 && /^[A-Z]+$/.test(w) && !PALAVRAS_DE_PASTA.has(w));
}
/**
 * A pasta da migração que junta matriz e filiais (o mapa: { matriz, filiais, peloNome }), a mais funda do caminho:
 * { parte, matriz, filiais, peloNome, porque } ou null (27/10/2026).
 */
function grupoDaPasta(rel, cad) {
  const mapa = cad && cad.mapaMigracao;
  if (!mapa || typeof mapa.grupoDaPasta !== 'function') return null;
  for (const parte of partesDoCaminho(rel).slice(0, -1).reverse()) { const g = mapa.grupoDaPasta(parte); if (g) return Object.assign({ parte }, g); }
  return null;
}
/**
 * O código do grupo pelo nome do arquivo (Vitor, 27/10/2026, a 408 OURO VERDE e as filiais 409 e 410): a palavra do mapa
 * (peloNome: "OV" = 408, "OV1" = 409, "OV3" = 410, sem diferenciar maiúsculas) ou o código do grupo no começo do nome
 * ("408Balancete2025.pdf"). Só no grupo que tem peloNome; mais de um código no nome não decide.
 */
function codigoDoGrupoPeloNome(nome, g) {
  if (!g || !g.peloNome) return null;
  const base = norm(String(nome || '').replace(/\.[a-z0-9]{2,4}$/i, ''));
  const codigos = [g.matriz].concat(g.filiais || []).filter(c => c != null);
  const achados = new Set();
  const ini = /^(\d{1,4})(?!\d)/.exec(base);
  if (ini && codigos.includes(+ini[1])) achados.add(+ini[1]);
  // (28/10/2026, a 410) "OV 03", "ov 3" e "OV03" = OV3: a sigla com o número separado ou com o zero à esquerda
  const tem = k => Object.prototype.hasOwnProperty.call(g.peloNome, k);
  const ts = base.split(/[^A-Z0-9]+/).filter(Boolean);
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i].replace(/^([A-Z]+)0+(\d+)$/, '$1$2');
    const junto = /^\d{1,2}$/.test(ts[i + 1] || '') && /^[A-Z]+$/.test(t) ? t + String(+ts[i + 1]) : null;
    if (junto && tem(junto)) { achados.add(+g.peloNome[junto]); i++; continue; }
    if (tem(t)) achados.add(+g.peloNome[t]);
  }
  return achados.size === 1 ? [...achados][0] : null;
}

/** Razão social do cadastro escrita no texto, inteira e única (03: "nome exato e único", só sem CNPJ no documento). */
// para comparar nomes: "&" = "E", número colado em letra separado ("3273-5DORNAS HAVANA" → "3273 5 DORNAS HAVANA")
const textoDeNome = s => ' ' + norm(s).replace(/&/g, ' E ').replace(/(\d)(?=[A-Z])/g, '$1 ').replace(/([A-Z])(?=\d)/g, '$1 ').replace(/[^A-Z0-9]+/g, ' ').trim() + ' ';
function clientesPeloNomeNoTexto(texto, cad) {
  const t = textoDeNome(texto);
  const achados = new Map();   // código → trecho que casou
  for (const [codigo, c] of cad.porCod) {
    if (ESCRITORIO.has(c.doc)) continue;   // 03: o escritório (Nilma) aparece em honorários, assinatura etc.: nunca é o cliente pelo nome
    for (const nome of [c.razao].concat(c.outrosNomes || [])) {   // o nome do nads, o do Entregas e o da planilha
      const r = textoDeNome(nome);
      if (r.trim().length >= 8 && t.includes(r)) { if (!achados.has(codigo) || r.length > achados.get(codigo).length) achados.set(codigo, r); continue; }
      const sem = textoDeNome(nomeNormalizado(nome));
      if (sem.trim().length >= 10 && sem.trim().split(' ').length >= 2 && t.includes(sem) && !achados.has(codigo)) achados.set(codigo, sem);
    }
  }
  // "ADERLEI DOS SANTOS" (pessoa física) dentro de "ADERLEI DOS SANTOS E CIA LTDA": vale o nome mais longo
  for (const [c1, r1] of [...achados]) for (const [c2, r2] of achados) if (c1 !== c2 && r2.length > r1.length && r2.includes(r1)) { achados.delete(c1); break; }
  for (const a of APELIDOS) if (a.re.test(t)) {
    const c = confirmado(a.codigo, a.nome, cad);
    if (c == null) continue;
    achados.set(c, String(c));
    // o apelido decide entre códigos com a MESMA razão social (ex.: FITO 292 × 294)
    // (13/11/2026) com a razão trocada no nads, o homônimo é o do nome de antes da troca também
    if (a.venceHomonimo) { const cc = cad.porCod.get(c), ks = new Set([cc.razao].concat(cc.nomesAnteriores || []).map(chaveNome)); for (const o of [...achados.keys()]) if (o !== c && cad.porCod.get(o) && ks.has(chaveNome(cad.porCod.get(o).razao))) achados.delete(o); }
  }
  return [...achados.keys()];
}

// ---------------------------------------------------------------------------------------------------------------------
// bancos e operadoras (Dicionário §5.1 — lista fechada; a pasta é exatamente o canônico)
// ---------------------------------------------------------------------------------------------------------------------
const BANCOS = [
  ['SICOOB', /\bSICOOB\b|\bBANCOOB\b|\bSISBR\b/], ['BNB', /BANCO DO NORDESTE|\bBNB\b/], ['BRADESCO', /BRADESCO/],
  ['BANCO DO BRASIL', /BANCO DO BRASIL|\bSISBB\b|BB\.COM\.BR|EXTRATO (MENSAL|CONSOLIDADO) \/ POR PERIODO|OUROCAP|BRASILCAP|\bBB SEGUROS\b/],
  ['CAIXA', /CAIXA ECONOMICA|\bCAIXA\.GOV\b/], ['SANTANDER', /SANTANDER/], ['SICREDI', /\bSICREDI\b/], ['BTG PACTUAL', /\bBTG\b/],
  ['UNICRED', /\bUNICRED\b/], ['BANESE', /\bBANESE\b/], ['BANRISUL', /\bBANRISUL\b/], ['SAFRA', /BANCO SAFRA/],
  ['INTER', /BANCO INTER\b|BANCOINTER|INTER&CO/], ['NUBANK', /NU PAGAMENTOS|NUBANK/], ['C6', /\bC6 BANK\b|\bBANCO C6\b/],
  ['CORA', /CORA SCD|CORA SOCIEDADE|BANCO CORA/], ['MERCADO PAGO', /MERCADO ?PAGO/], ['PAGBANK', /PAGSEGURO|PAGBANK/],
  ['STONE', /STONE PAGAMENTOS|STONE INSTITUI/], ['CIELO', /\bCIELO\b/], ['REDE', /REDECARD|\bREDE ITAU\b|\bITAU REDE\b/],
  ['GETNET', /\bGETNET\b/], ['INFINITEPAY', /INFINITE ?PAY/], ['SUMUP', /\bSUMUP\b/], ['BIGCARD', /\bBIG ?CARD\b/],
  ['ITAU', /ITAU UNIBANCO|\bBANCO ITAU\b|\bITAU\b/],
];
// Linha de lançamento cita banco dos outros ("PIX RECEBIDO REM: …", "TED … PAGSEGURO"): não vale para dizer de quem é o
// documento (a mesma lição do bancos.js do robô).
const LINHA_DE_LANCAMENTO = /\b(REM|DES|REMET|DEST|FAVORECIDO|PIX|TED|DOC|TRANSF|TRANSFERENCIA|PAGTO|BENEFICIARIO|INSTITUICAO EMISSORA|INSTITUICAO RECEBEDORA|BANCO DESTINO|BANCO DESTINATARIO|BANCO ORIGEM|BANCO CEDENTE|CEDENTE|SACADO|BCO|RECEBID[AO]|ENVIAD[AO])\b/;
// Assinaturas de layout (o texto do banco não traz o nome): aprendidas com os extratos já arquivados e com a pasta
// EXEMPLOS DE ARQUIVOS da rotina (Dicionário §1, "Regra de identificação por exemplos").
/**
 * (22/12/2026, os "CRED LIQUIDACAO 112026.pdf" em NÃO IDENTIFICADOS) o relatório da cobrança do Sicoob: "Relatório - Títulos por Período", "Cedente: <número> - <nome>",
 * "Cod. Contrato:" e "Nosso Número". A ordem dos campos no texto do PDF varia: valem os quatro, em qualquer ordem.
 */
const TITULOS_POR_PERIODO_SICOOB = /^(?=[\s\S]{0,3000}RELATORIO - TITULOS POR PERIODO)(?=[\s\S]{0,3000}CEDENTE:\s*\d+\s*-)(?=[\s\S]{0,3000}COD\. CONTRATO:)(?=[\s\S]{0,3000}NOSSO NUMERO)/;
const LAYOUTS = [   // cabeçalho/título próprio do layout: vale no texto todo
  // ---- os layouts dos NÃO IDENTIFICADOS (28/10/2026, Vitor: "algo definitivo"), antes dos outros: o fundo do BB traz "PARA SIMPLES
  // CONFERENCIA", que é da Rede ----
  // o fundo do BB ("EXTRATOS - INVESTIMENTOS FUNDOS - MENSAL", "EXTRATO UNIFICADO DE FUNDOS") e o Rende Fácil ("BB RENDE FACIL /
  // DADOS DO CLIENTE" no fim da página); a conta corrente do BB "CLIENTE - CONTA ATUAL"
  // (25/11/2026) e o comprovante do aplicativo do BB ("TED" / "Entre contas correntes BB", a autenticação G… e o "Debitado"): o banco é o BB, não o do
  // favorecido ("Banco341 ITAU UNIBANCO S.A." no "Creditado")
  ['BANCO DO BRASIL', /^\s*EXTRATOS? - INVESTIMENTOS FUNDOS|EXTRATO UNIFICADO DE FUNDOS|BB RENDE FACIL\s*\n\s*DADOS DO CLIENTE|^\s*CLIENTE - CONTA ATUAL\s*$|^\s*[A-Z][A-Z .\/-]{1,40}\n\s*G\d{10,}\s*\n\s*\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}\s*\n\s*DEBITADO\s*$/m],
  // a Caixa: "EXTRATO POR PERIODO … DATA MOV. / NR. DOC." (o internet banking) e "AGENCIA: 03411 PRODUTO: 1292 CONTA: 000578855376-4"
  // (01/11/2026) e o extrato da Caixa lido por OCR ("CAIXA / Extrato por período / Cliente VISUAL KIDS LTDA / Conta 3411 / 1292.000579516138-8"): o rótulo
  // sem os dois-pontos e o ponto entre a operação e a conta
  ['CAIXA', /^\s*EXTRATO POR PERIODO\s*\n[\s\S]{0,400}?DATA MOV\.\s*\n?\s*NR\.\s*\n?\s*DOC\.|AGENCIA:\s*\d{4,5}\s+PRODUTO:\s*\d{3,4}\s+CONTA:\s*\d|CONTA:?\s*\n?\s*\d{4,5}\s*[/|]\s*\d{3,4}\s*[/|.]\s*\d{8,12}-\d/m],
  // o Itaú: o extrato mensal ("EXTRATOMENSAL / AG 5237 CC 99884-3"; o "[B0033]" do nome não é o banco) e o do aplicativo
  // ("NOME / <titular> / AGENCIA/CONTA / 5237 - 99801-7")
  ['ITAU', /^\s*EXTRATOMENSAL\s*\n\s*AG \d{4} CC \d+-\d|^\s*NOME\s*\n[^\n]+\n\s*AGENCIA\/CONTA\s*\n\s*\d{4} - \d{4,7}-\d/m],
  // (26/11/2026) o extrato do Itaú pelo aplicativo tem o mesmo cabeçalho do Sicredi (a agência de 4 dígitos e a conta de 7 com zeros à frente, "SALDO TOTAL / LIMITE
  // DA CONTA / UTILIZADO / DISPONÍVEL"): o que é só do Itaú é a aplicação automática ("RENDIMENTOS REND PAGO APLIC AUT MAIS", "SALDO EM APLICAÇÃO AUTOMÁTICA")
  ['ITAU', /\bAPLIC\s+AUT\s+MAIS|SALDO DISPONIVEL SEM INVESTIMENTOS AUTOMATICOS/],
  // o Sicredi ("AGENCIA 3155CONTA0099034-8 CNPJ … / SALDO TOTALLIMITE DA CONTA"), o BTG ("CONTA CORRENTE - PJ / PDF GERADO EM") e o
  // Santander ("INTERNET BANKING EMPRESARIAL / <titular>AGENCIA: 3504 CONTA: 130098175")
  ['SICREDI', /^\s*AGENCIA \d{4}\s*CONTA\s*\d{5,}-\d\s*CNPJ (?:[\d./-]+|[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})[\s\S]{0,300}SALDO TOTAL\s*LIMITE DA CONTA/m],
  // o extrato do Sicredi com "SALDO TOTAL / LIMITE (DA CONTA) / UTILIZADO / DISPONÍVEL" no topo (Vitor, 28/10/2026), com ou sem a linha
  // da agência e da conta (o "SALDO TOTAL DISPONÍVEL DIA" do Itaú e do Inter não tem o LIMITE logo depois)
  ['SICREDI', /^[\s\S]{0,600}\bSALDO TOTAL\s*LIMITE( DA CONTA)?\s*UTILIZADO\s*DISPONIVEL/],
  ['BTG PACTUAL', /^\s*CONTA CORRENTE - PJ\s*\n\s*PDF GERADO EM:/m],
  // o Bradesco "EXTRATO MENSAL / POR PERIODO … EXTRATO DE: AG: 5666 | CC: 0013657-3 | ENTRE 01/01/2026 E 31/01/2026" (não é o BB)
  ['BRADESCO', /^\s*EXTRATO DE: AG: \d{3,5} \| CC: [\d-]+ \| ENTRE /m],
  ['SANTANDER', /^\s*INTERNET BANKING EMPRESARIAL\s*\n[^\n]*AGENCIA: \d{4} CONTA: \d{6,}/m],
  ['BRADESCO', /^EXTRATO DE: AG: \| CC:/m], ['BRADESCO', /ALO BRADESCO|BRADESCO NET EMPRESA|TITULOS PAGOS POR CONTA CREDITO/],
  // (22/12/2026) o "Relatório - Títulos por Período" da cobrança do Sicoob (os "CRED LIQUIDACAO"): o nome do banco não está no texto
  ['SICOOB', TITULOS_POR_PERIODO_SICOOB],
  ['MERCADO PAGO', /LIBERACAO DE DINHEIRO|DETALHE DOS MOVIMENTOS/], ['GETNET', /EXTRATO DE VENDAS POR CARTOES/],
  // os recebíveis de maquininha em PDF (Vitor, 29/10/2026, 3ª rodada, decisão 13): a Getnet "O que vendi - Detalhamento das Vendas" e os dois relatórios do portal da Cielo,
  // "Recebíveis Resumo / Data de pagamento …" e "Lista de Lançamentos / Totalizador / Filtros: / Data de pagamento: …" (o nome da operadora não está no texto)
  ['GETNET', /^\s*O QUE VENDI - DETALHAMENTO DAS VENDAS/m],
  ['CIELO', /^\s*RECEBIVEIS RESUMO\s*DATA DE PAGAMENTO|^\s*LISTA DE LANCAMENTOS\s*\n\s*TOTALIZADOR\s*\n\s*FILTROS:\s*\n\s*DATA DE PAGAMENTO:/m],
  // o extrato da conta PJ do Nubank (29/12/2026: o nome do banco não está no texto; saía o banco do primeiro Pix)
  ['NUBANK', /VALORES EM R\$\s*\n\s*SALDO FINAL DO PERIODO[\s\S]{0,200}RENDIMENTO LIQUIDO\s*\n\s*TOTAL DE ENTRADAS/],
  ['INFINITEPAY', /^INFINITE ID\b/m], ['REDE', /EXTRATO PARA SIMPLES CONFERENCIA|TOTAL BRUTO REDE|TAXAS REDE|^REDE CONSOLIDADO/m],
  ['BANCO DO BRASIL', /^[\s\S]{0,150}RENDE FACIL/],
  // a aplicação do BB (o fundo; 28/10/2026, a 174 ARMARINHO): "RESUMO DO MES - JULHO/2024 / SALDO BRUTO EM … / APLICACOES NO MES"
  ['BANCO DO BRASIL', /^[\s\S]{0,300}RESUMO DO MES - [A-Z]+\/\d{4}\s*\n\s*SALDO BRUTO EM[\s\S]{0,200}APLICACOES NO MES/],
  // o extrato do internet banking do BB (o nome do banco só no logo; 27/10/2026, a 407 DUDA HOME): "EXTRATO DE CONTA
  // CORRENTE / CLIENTE: … / AGENCIA: 2705-7 CONTA: 28265-0", a agência e a conta com o dígito
  // (o nome do cliente às vezes vem na linha de baixo do rótulo: "Cliente:\nLARISSA E SOUZA MENDES\nAgência: 2705-7 Conta: …")
  ['BANCO DO BRASIL', /^\s*EXTRATO DE CONTA CORRENTE\s*\n\s*CLIENTE:?.*\n(?:[^\n]{0,80}\n)?\s*AGENCIA:\s*\d{4}-[\dX]\s+CONTA:\s*[\d.]+-[\dX](?![\d])/m], ['CAIXA', /CONTA CORRENTE PESSOA (JURIDICA|FISICA) CAIXA/],
  // o extrato do internet banking do BNB (28/10/2026, a 579 MORONI): "EXTRATO DE CONTA CORRENTE / TITULAR: … / AGENCIA:60 / CONTA:68653-2"
  ['BNB', /^\s*EXTRATO DE CONTA CORRENTE\s*\n\s*TITULAR:.*\n\s*AGENCIA:\s*\d{1,4}\s*\/\s*CONTA:\s*[\d.]+-[\dX](?![\d])/m],
  ['CAIXA', /CONTA:\s*\d{4}\s*[/|]\s*\d{3,4}\s*[/|]\s*\d{12}-\d/],   // agência/operação/conta da Caixa ("3411/1292/000578855317-9")
  ['BANCO DO BRASIL', /^CONSULTAS - (EXTRATO|EMISSAO DE COMPROVANTES)|^G\d{16}$|DT\. BALANCETE/m], ['BNB', /\bFNE\b|INTERNET BANKING BNB|BNB\.GOV\.BR/],
];
const ASSINATURAS = [   // razão social da instituição: só fora das linhas de lançamento (um PIX "de" alguém do Nubank não é extrato do Nubank)
  ['INFINITEPAY', /\bCLOUDWALK\b/], ['NUBANK', /NU PAGAMENTOS S\.?A/], ['PAGBANK', /PAGSEGURO INTERNET INSTITUICAO DE PAGAMENTO/],
  ['STONE', /STONE INSTITUICAO DE PAGAMENTO/], ['BNB', /BANCO DO NORDESTE DO BRASIL S\.?A/],
];

/** O banco/operadora do documento: o primeiro que aparece no cabeçalho fora das linhas de lançamento. */
const SO_MAQUININHA = new Set(['CIELO', 'REDE', 'GETNET', 'SUMUP', 'BIGCARD']);
/** soConta: extrato/comprovante/aplicação — operadora que só faz maquininha (Cielo, Rede, Getnet…) não é a conta. */
function bancoDoTexto(texto, soConta) {
  const tudo = norm(texto);
  const u = tudo.slice(0, 2500);
  // o comprovante de pagamento do DAE da Fazenda de Minas (28/10/2026, os "ARRECADACAO_*.pdf" e os "Comprovante ICMS - NF …"): o banco
  // é o código no começo da autenticação ("1 2705 03092018 786560 15980" = banco 001, agência 2705, data, NSU e valor)
  // (o de 2025: "AGENCIA: 3144 BANCO: 756 NSU: 259339")
  const dae = /FAZENDA DE MINAS GERAIS\s*\n\s*COMPROVANTE DE PAGAMENTO D[AE]S? RECEITAS ESTADUAIS[\s\S]*?(?:\n\s*(\d{1,3}) \d{4} \d{8} \d{3,} \d+\s*(?:\n|$)|AGENCIA:\s*\d{3,5}\s+BANCO:\s*(\d{1,3})\s+NSU)/.exec(tudo);
  if (dae && !dae[1]) dae[1] = dae[2];
  if (dae && BANCO_POR_CODIGO[dae[1].padStart(3, '0')]) return BANCO_POR_CODIGO[dae[1].padStart(3, '0')];
  for (const [b, re] of LAYOUTS) if (re.test(tudo)) return b;
  // o campo "INSTITUIÇÃO" do cabeçalho vale antes de tudo; sem ele, a instituição que aparece PRIMEIRO (27/10/2026: o
  // extrato da Stone da 407 foi para NUBANK pelo "NU PAGAMENTOS S.A." das contrapartes dos Pix)
  const inst = /\bINSTITUICAO\s*:?\s*\n?\s*([^\n]+)/.exec(u);
  if (inst) { for (const [b, re] of ASSINATURAS.concat(BANCOS)) if (re.test(inst[1])) return b; }
  const semLancamentos = tudo.split('\n').filter(l => !LINHA_DE_LANCAMENTO.test(l)).join('\n');
  let primeira = null;
  for (const [b, re] of ASSINATURAS) { const m = re.exec(semLancamentos); if (m && (!primeira || m.index < primeira.pos)) primeira = { banco: b, pos: m.index }; }
  if (primeira) return primeira.banco;
  let melhor = null;
  const linhas = u.split('\n');
  let pos = 0;
  for (const l of linhas) {
    if (!LINHA_DE_LANCAMENTO.test(l)) {
      for (const [b, re] of BANCOS) {
        if (soConta && SO_MAQUININHA.has(b)) continue;
        const m = re.exec(l);
        if (m && (!melhor || pos + m.index < melhor.pos)) melhor = { banco: b, pos: pos + m.index };
      }
    }
    pos += l.length + 1;
  }
  return melhor ? melhor.banco : null;
}
/**
 * (29/12/2026) O cabeçalho do extrato: até a linha das colunas ("Data | Histórico | Valor") ou o primeiro lançamento (a linha que começa com a data e segue com texto).
 * É ali que o banco se identifica; dos lançamentos para baixo, o nome de banco é o de quem recebeu ou pagou.
 */
function cabecalhoDoExtrato(texto) {
  const linhas = norm(texto).slice(0, 2500).split('\n');
  const fim = linhas.findIndex(l => (/\bDATA\b/.test(l) && /\b(HISTORICO|LANCAMENTOS?|DESCRICAO)\b/.test(l)) || /^\s*\d{2}\/\d{2}(\/\d{2,4})?\s+(?!\d{2}\/|A\b|ATE\b)[A-Z]{3,}/.test(l));
  return (fim < 0 ? [] : linhas.slice(0, fim)).filter(l => !LINHA_DE_LANCAMENTO.test(l)).join('\n');
}
/**
 * (29/12/2026: o "Extrato CAIXA 09-2026.pdf" que era do Bradesco) quem salvou errou o banco no nome: o cabeçalho do extrato diz o banco do conteúdo e não cita o do nome.
 * Sem um cabeçalho que se reconheça, não decide.
 */
function cabecalhoDesmenteONome(texto, banco, doNome) {
  const cab = cabecalhoDoExtrato(texto), reNome = (BANCOS.find(b => b[0] === doNome) || [])[1];
  return !!cab && !!reNome && !reNome.test(cab) && bancoDoTexto(cab, true) === banco;
}
/**
 * (29/12/2026: o "Extrato_10.2026 itau.pdf" sem o nome do Itaú no papel, com um SICREDI num lançamento) o cabeçalho não diz banco nenhum: o banco lido veio dos lançamentos,
 * que é o de quem recebeu ou pagou. Vale o do nome do arquivo.
 */
function bancoSoDosLancamentos(texto) {
  const cab = cabecalhoDoExtrato(texto);
  return cab.trim().length > 20 && !bancoDoTexto(cab, true);
}
/** O nome do arquivo sem o nome do cliente (29/12/2026: em "Extrato CAIXA ESCOLAR EXEMPLO 09-2026.pdf", CAIXA é a empresa, não o banco): duas ou mais palavras seguidas dele. */
function semONomeDoCliente(nome, cliente) {
  let u = ' ' + norm(nome).replace(/[^A-Z0-9[\]]+/g, ' ') + ' ';
  for (const n of cliente ? [cliente.razao, cliente.fantasia].concat(cliente.nomesAnteriores || []) : []) {
    const p = norm(n || '').split(/[^A-Z0-9]+/).filter(Boolean);
    for (let q = p.length; q >= 2; q--) for (let i = 0; i + q <= p.length; i++) u = u.replace(' ' + p.slice(i, i + q).join(' ') + ' ', ' ');
  }
  return u;
}
function bancoDoNome(nome) {
  // CAIXA que não é o banco (29/12/2026): a caixa escolar, o livro, o fluxo e o fechamento de caixa
  const u = (' ' + norm(nome).replace(/[^A-Z0-9]+/g, ' ') + ' ').replace(/ CAIXA ESCOLAR | (LIVRO|FLUXO|FECHAMENTO) (D[EO] )?CAIXA /g, ' ');
  // (25/11/2026) a transferência "X PARA Y" ("05-10 TRANSF. BB PARA ITAU R$32.000.pdf", "TRANSF. BB FILIAL PARA BNB"): o banco é o de onde saiu,
  // o de antes do "PARA" (o de depois é o do favorecido); sem banco antes do "PARA", o nome todo, como antes
  const i = u.indexOf(' PARA ');
  if (i > 0) { const b = bancoDoNome(u.slice(0, i)); if (b) return b; }
  const atalhos = [['BANCO DO BRASIL', / (BB|BRASIL) /], ['ITAU', / ITAU /], ['CAIXA', / CAIXA | CEF /]];
  for (const [b, re] of BANCOS) if (re.test(u)) return b;
  for (const [b, re] of atalhos) if (re.test(u)) return b;
  // o código do banco que o internet banking põe no nome ("Extrato Mensal [B0033]_Janeiro2022.pdf" = 033, Santander; 27/10/2026)
  const cod = /\[B0?(\d{3})\]/i.exec(String(nome || ''));
  return cod && BANCO_POR_CODIGO[cod[1]] ? BANCO_POR_CODIGO[cod[1]] : null;
}
const BANCO_POR_CODIGO = { '001': 'BANCO DO BRASIL', '004': 'BNB', '033': 'SANTANDER', '041': 'BANRISUL', '047': 'BANESE', '077': 'INTER', '104': 'CAIXA', '208': 'BTG PACTUAL', '237': 'BRADESCO', '260': 'NUBANK', '290': 'PAGBANK', '323': 'MERCADO PAGO', '336': 'C6', '341': 'ITAU', '403': 'CORA', '422': 'SAFRA', '748': 'SICREDI', '756': 'SICOOB', '136': 'UNICRED', '197': 'STONE', '542': 'INFINITEPAY' };

// ---------------------------------------------------------------------------------------------------------------------
// XML (porte do ferramentas/xml_lote.py; 05d §1b)
// ---------------------------------------------------------------------------------------------------------------------
/** Leitor de XML mínimo: árvore { tag, filhos, texto }, sem namespace no nome da tag. Não precisa de dependência. */
function lerXml(s) {
  const raiz = { tag: '#', filhos: [], texto: '' };
  const pilha = [raiz];
  const ent = t => t.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()] || (e[1] === 'x' || e[1] === 'X' ? String.fromCharCode(parseInt(e.slice(2), 16)) : String.fromCharCode(+e.slice(1)))));
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  const texto = String(s || '').replace(/^\uFEFF/, '');
  if (!/^\s*</.test(texto)) return null;
  while ((m = re.exec(texto))) {
    const topo = pilha[pilha.length - 1];
    if (m[1] !== undefined) { topo.texto += m[1]; continue; }
    if (m[3]) {
      const tag = m[3].replace(/^.*:/, '');
      if (m[2]) { if (pilha.length > 1 && pilha[pilha.length - 1].tag === tag) pilha.pop(); else return null; continue; }
      const no = { tag, filhos: [], texto: '' };
      topo.filhos.push(no);
      if (!m[5]) pilha.push(no);
      continue;
    }
    if (m[6] !== undefined) topo.texto += ent(m[6]);
  }
  if (pilha.length !== 1) return null;
  return raiz.filhos[0] || null;
}
function* todos(no, tag) { for (const f of no.filhos) { if (f.tag === tag) yield f; yield* todos(f, tag); } }
const primeiro = (no, tag) => { if (!no) return null; for (const x of todos(no, tag)) return x; return null; };
/** Caminho de filhos diretos ("ide/nNF"); "//x" procura em qualquer profundidade. */
function achar(no, caminho) {
  if (!no) return null;
  if (caminho.startsWith('//')) return primeiro(no, caminho.slice(2));
  let atual = no;
  for (const p of caminho.split('/')) { atual = atual.filhos.find(f => f.tag === p); if (!atual) return null; }
  return atual;
}
function txt(no, ...caminhos) {
  for (const c of caminhos) { const x = achar(no, c); if (x && x.texto.trim()) return x.texto.trim(); }
  return null;
}
function docsDe(no) {
  if (!no) return [];
  const out = [];
  // ABRASF (NFS-e municipal) usa <Cnpj>/<Cpf>
  for (const t of ['CNPJ', 'CPF', 'Cnpj', 'Cpf']) for (const x of todos(no, t)) { const d = limparDocumento(x.texto); if (d) out.push(d); }
  if (/^(CNPJ|CPF)$/i.test(no.tag)) out.unshift(limparDocumento(no.texto));
  return out;
}
function nomesDe(raiz) {
  const out = {};
  for (const t of ['emit', 'dest', 'rem', 'exped', 'receb', 'toma', 'toma4', 'prest', 'Prestador', 'PrestadorServico', 'Tomador', 'TomadorServico']) {
    for (const el of todos(raiz, t)) {
      const ds = docsDe(el);
      let nm = null;
      for (const k of ['xNome', 'RazaoSocial', 'xFant']) { const x = primeiro(el, k); if (x && x.texto.trim()) { nm = x.texto.trim(); break; } }
      if (ds.length && nm && !(ds[0] in out)) out[ds[0]] = nm;
    }
  }
  return out;
}
const mesAnoIso = d => { const m = /^(\d{4})-(\d{2})/.exec(d || ''); return m ? m[2] + '-' + m[1] : null; };
const diaIso = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '-' + m[2] + '-' + m[1] : null; };
const nomeEvento = d => semAcento(d || '').toUpperCase().replace(/\s+/g, ' ').trim();
const numChave = ch => (ch && ehChave(ch) ? String(+ch.slice(25, 34)) : null);
/** A "chave" da NFS-e no índice de chaves (23/10/2026): prestador + número — o SIEG grava "nfse-<prestador>-<número>.xml". */
const chaveDaNfse = (prestador, n) => (prestador && n != null && String(n) !== '' ? 'NFSE:' + prestador + ':' + (/^\d+$/.test(String(n)) ? String(+n) : String(n)) : null);

/** O que o XML é: { tipo, sub, nome, emit, partes, evento, nomes, competencia } ou { erro }. */
function classificarXml(textoXml) {
  const raiz = lerXml(textoXml);
  if (!raiz) return classificarRetEventoQuebrado(textoXml) || { erro: 'CONTEUDO_ILEGIVEL' };
  // a distribuição de DF-e (retDistDFeInt, a consulta ao Ambiente Nacional; 29/10/2026): o documento vem dentro, em <docZip> (gzip em base64).
  // Com UM documento só (a nota completa, procNFe/procCTe ou o evento), vale o que ele diz: o mesmo emitente, destinatário, data, número e chave.
  // Resumo (resNFe) ou mais de um documento não tem como ser tratado aqui
  if (raiz.tag === 'retDistDFeInt') {
    const docs = [...todos(raiz, 'docZip')];
    if (docs.length === 1) {
      let dentro = null;
      try { dentro = require('zlib').gunzipSync(Buffer.from(docs[0].texto.replace(/\s+/g, ''), 'base64')).toString('utf8'); } catch (e) { dentro = null; }
      const r = dentro && /^\s*(<\?xml[^>]*\?>\s*)?<(nfeProc|procNFe|cteProc|procEvento|procCTe)/.test(dentro) ? classificarXml(dentro) : null;
      if (r && !r.erro) { r.distribuicao = true; return r; }
    }
    return { erro: 'TIPO_XML_NAO_TRATADO', tag: raiz.tag };
  }
  // o envelope de NF-e do SCI/Alterdata (B3, 29/10/2026): <NFeDFe><procNFe>…</procNFe>[<procEventoNFe>]</NFeDFe> e <ListaGeralSCI><nfeProc>…</nfeProc></ListaGeralSCI>
  // com UMA nota só dentro: desembrulha e trata como nfeProc (a chave e os documentos saem da própria nota). Mais de uma nota: não é o caso.
  let r = null, envelope = false;
  if (ENVELOPES_NFE.includes(raiz.tag)) {
    const notas = [...todos(raiz, 'infNFe')];
    const dentro = primeiro(raiz, 'procNFe') || primeiro(raiz, 'nfeProc') || primeiro(raiz, 'NFe');
    if (notas.length === 1 && dentro) {
      r = _classificarXml({ tag: 'nfeProc', filhos: dentro.tag === 'NFe' ? [dentro] : dentro.filhos, texto: '' });
      envelope = !!r;
      const ev110 = [...todos(raiz, 'infEvento')].find(x => txt(x, 'tpEvento') === '110111');
      if (r && ev110) { r.canceladaNoEnvelope = true; r.dataEvento = txt(ev110, 'dhEvento'); }
    }
  }
  if (!envelope) r = _classificarXml(raiz);
  if (!r) return { erro: 'TIPO_XML_NAO_TRATADO', tag: raiz.tag };
  r.nomes = nomesDe(raiz);
  // a chave de acesso (índice de chaves, 23/10/2026): do evento, a do documento a que ele se refere; da nota, a dela
  if (!r.chave) r.chave = ((/Id="(?:NFe|CTe|MDFe)(\d{6}[A-Z\d]{12}\d{26})"/.exec(String(textoXml))) || [])[1] || txt(raiz, 'protNFe/infProt/chNFe', 'protCTe/infProt/chCTe', 'protMDFe/infProt/chMDFe') || null;
  return r;
}
const ENVELOPES_NFE = ['NFeDFe', 'ListaGeralSCI'];
/**
 * O retorno de evento da SEFAZ que o emissor gravou quebrado ("<retEvento>…</nfeProc>", sem a tag de abertura do envelope; 29/10/2026: os
 * "…Proc.xml" de 457 bytes do Posto Berizal): não é XML bem formado, mas a chave, o tipo do evento e a data estão escritos. Só o evento com a chave
 * de 44 dígitos, o código do evento e a data do registro; o emitente da chave é o cliente.
 */
function classificarRetEventoQuebrado(texto) {
  const t = String(texto || '');
  if (!/^\s*(<\?xml[^>]*\?>\s*)?<retEvento\b/.test(t)) return null;
  const g = n => { const m = new RegExp('<' + n + '>([^<]+)</' + n + '>').exec(t); return m ? m[1].trim() : null; };
  const ch = g('chNFe') || g('chCTe'), desc = g('xEvento'), d = g('dhRegEvento'), cStat = g('cStat');
  if (!(ch && ehChave(ch) && desc && diaIso(d) && /^13[5-6]$/.test(String(cStat)))) return null;
  const modelo = ch.slice(20, 22);
  const tipo = modelo === '57' || modelo === '67' ? 'CT-e' : modelo === '58' ? 'MDF-e' : 'NF-e';
  const emitChave = [ch.slice(6, 20)];
  return { tipo, sub: 'EVENTOS', nome: diaIso(d) + ' - ' + nomeEvento(desc) + ' ' + tipo + ' ' + numChave(ch) + '.xml', emit: emitChave, partes: emitChave, evento: true, data: d, chave: ch, nomes: {}, quebrado: true, cancelamento: g('tpEvento') === '110111' };
}
/** NFS-e do layout <notas><nfse> (SINTESE, Divisa Alegre e outros; B3b, 29/10/2026): o arquivo é a exportação do mês, com uma ou mais notas do mesmo prestador. */
// (31/12/2026) e o <tcListaNFse><Nfse> do sistema da prefeitura de Taiobeiras (el.com.br): a mesma coisa, com outros nomes de campo
function classificarNotasNfse(raiz) {
  const el = raiz.tag === 'tcListaNFse';
  const lista = raiz.filhos.filter(f => f.tag === (el ? 'Nfse' : 'nfse'));
  if (!lista.length || lista.length !== raiz.filhos.length) return null;
  const itens = [];
  for (const n of lista) {
    const num = el ? txt(n, 'IdentificacaoNfse/Numero') : txt(n, 'numero'), d = el ? txt(n, 'DataEmissao') : txt(n, 'dataEmissao');
    const prest = limparDocumento((el ? txt(n, 'DadosPrestador/IdentificacaoPrestador/CpfCnpj') : txt(n, 'prestadorServico/cnpj', 'prestadorServico/cpfCnpj')) || '');
    if (!num || !/^\d+$/.test(num) || !mesAnoIso(d) || !(prest.length === 14 || prest.length === 11)) return null;
    itens.push({ num: +num, data: d, prest, toma: limparDocumento((el ? txt(n, 'DadosTomador/IdentificacaoTomador/CpfCnpj') : txt(n, 'tomadorServico/cpfCnpj', 'tomadorServico/cnpj', 'tomadorServico/cpf')) || '') });
  }
  // um prestador só e um mês só; senão não é a exportação de um cliente num mês, e fica para olhar
  if (new Set(itens.map(i => i.prest)).size !== 1 || new Set(itens.map(i => mesAnoIso(i.data))).size !== 1) return null;
  const emit = [itens[0].prest];
  if (itens.length === 1) return { tipo: 'NFS-e', sub: '', nome: mesAnoIso(itens[0].data) + '_NFS-e_' + itens[0].num + '.xml', emit, partes: emit.concat(itens[0].toma.length === 14 || itens[0].toma.length === 11 ? [itens[0].toma] : []), data: itens[0].data, chave: chaveDaNfse(emit[0], itens[0].num) };
  const nums = itens.map(i => i.num);
  return { tipo: 'NFS-e', sub: '', nome: mesAnoIso(itens[0].data) + '_NFS-e_' + (Math.min(...nums) === Math.max(...nums) ? Math.min(...nums) : Math.min(...nums) + ' A ' + Math.max(...nums)) + '.xml', emit, partes: emit, data: itens[0].data, lote: itens.length };
}
function _classificarXml(raiz) {
  const tag = raiz.tag;
  if (tag === 'notas' || tag === 'tcListaNFse') return classificarNotasNfse(raiz);
  // a inutilização de numeração (Vitor, 23/10/2026): o XML do cliente (o emitente), em <XML>\<modelo>\INUTILIZAÇÕES
  if (/^(procInut|inut|retInut)(NFe|CTe)$/.test(tag)) {
    const pedido = primeiro(raiz, 'inutNFe') || primeiro(raiz, 'inutCTe') || (/^inut/.test(tag) ? raiz : null);
    const inf = (pedido && primeiro(pedido, 'infInut')) || primeiro(raiz, 'infInut');
    const ret = primeiro(raiz, 'retInutNFe') || primeiro(raiz, 'retInutCTe') || (/^retInut/.test(tag) ? raiz : null);
    const infRet = ret ? primeiro(ret, 'infInut') : null;
    if (!inf && !infRet) return null;
    const de = inf || infRet;
    const mod = txt(de, 'mod') || (/CTe$/.test(tag) ? '57' : '55');
    const tipo = { 55: 'NF-e', 65: 'NFC-e', 57: 'CT-e' }[mod];
    const ini = txt(de, 'nNFIni', 'nCTIni'), fim = txt(de, 'nNFFin', 'nCTFin'), ano = txt(de, 'ano');
    const quando = (infRet && txt(infRet, 'dhRecbto')) || null;
    const cnpj = limparDocumento(txt(de, 'CNPJ') || txt(infRet, 'CNPJ') || '');
    if (!tipo || !ini || !cnpj) return null;
    const faixa = ini === fim || !fim ? String(+ini) : (+ini) + ' A ' + (+fim);
    const data = quando && mesAnoIso(quando) ? quando : ano ? '20' + String(ano).slice(-2) + '-01-01' : null;
    if (!data) return null;
    return { tipo, sub: 'INUTILIZAÇÕES', nome: (quando && diaIso(quando) ? diaIso(quando) : '20' + String(ano).slice(-2)) + ' - INUTILIZACAO ' + tipo + ' ' + faixa + (txt(de, 'serie') ? ' SERIE ' + txt(de, 'serie') : '') + '.xml', emit: [cnpj], partes: [cnpj], data, inutilizacao: true };
  }
  if (tag === 'nfeProc' || tag === 'NFe') {
    const inf = primeiro(raiz, 'infNFe') || (raiz.tag === 'infNFe' ? raiz : null);
    if (!inf) return null;
    const tipo = { 55: 'NF-e', 65: 'NFC-e' }[txt(inf, 'ide/mod')];
    const n = txt(inf, 'ide/nNF'), d = txt(inf, 'ide/dhEmi', 'ide/dEmi');
    if (!tipo || !n || !mesAnoIso(d)) return null;
    const emit = docsDe(achar(inf, 'emit')).slice(0, 1);
    // a transportadora (transp/transporta) não entra em `partes` (não é parte da nota); fica à parte, para o caso em que ela é o único cliente presente (os 30 XML da Raízen na pasta da 49; 29/10/2026)
    return { tipo, sub: '', nome: mesAnoIso(d) + '_' + tipo + '_' + (+n) + '.xml', emit, partes: emit.concat(docsDe(achar(inf, 'dest'))), transporta: docsDe(achar(inf, 'transp/transporta')).slice(0, 1), data: d };
  }
  if (tag === 'cteProc' || tag === 'CTe') {
    const inf = primeiro(raiz, 'infCte');
    if (!inf) return null;
    const n = txt(inf, 'ide/nCT'), d = txt(inf, 'ide/dhEmi');
    if (!n || !mesAnoIso(d)) return null;
    const emit = docsDe(achar(inf, 'emit')).slice(0, 1);
    let partes = emit.slice();
    for (const p of ['rem', 'dest', 'exped', 'receb', 'ide/toma4']) partes = partes.concat(docsDe(achar(inf, p)));
    // o tomador do serviço: <toma3><toma> 0 remetente, 1 expedidor, 2 recebedor, 3 destinatário; ou <toma4> com o CNPJ
    const papel = { 0: 'rem', 1: 'exped', 2: 'receb', 3: 'dest' }[txt(inf, 'ide/toma3/toma', 'ide/toma03/toma')];
    const tomador = (papel ? docsDe(achar(inf, papel)) : docsDe(achar(inf, 'ide/toma4'))).slice(0, 1);
    return { tipo: 'CT-e', sub: '', nome: mesAnoIso(d) + '_CT-e_' + (+n) + '.xml', emit, partes, tomador, data: d };
  }
  if (tag === 'cteOSProc' || tag === 'CTeOS') {
    // CT-e OS (modelo 67, transporte de pessoas/valores): na pasta do CT-e, com "CT-e OS" no nome; o tomador é <toma>
    const inf = primeiro(raiz, 'infCte');
    if (!inf) return null;
    const n = txt(inf, 'ide/nCT'), d = txt(inf, 'ide/dhEmi');
    if (!n || !mesAnoIso(d)) return null;
    const emit = docsDe(achar(inf, 'emit')).slice(0, 1);
    return { tipo: 'CT-e', sub: '', nome: mesAnoIso(d) + '_CT-e OS_' + (+n) + '.xml', emit, partes: emit.concat(docsDe(achar(inf, 'toma'))), data: d };
  }
  // evento da NFS-e nacional (cancelamento etc.): <evento><infEvento><pedRegEvento><infPedReg> com a chave de 50 dígitos
  const ped = tag === 'evento' ? primeiro(raiz, 'infPedReg') : null;
  if (ped && txt(ped, 'chNFSe')) {
    const ch = txt(ped, 'chNFSe');
    const d = txt(ped, 'dhEvento') || txt(raiz, '//dhProc');
    const desc = txt(ped, '//xDesc');
    const n = /^\d{9}[A-Z\d]{12}\d{29}$/.test(ch) ? String(+ch.slice(23, 36)) : null;   // cLocEmi(7) ambGer(1) tpInsc(1) inscrição(14) nNFSe(13)…
    if (!(n && desc && diaIso(d))) return null;
    const emit = [ch.slice(9, 23)];
    const autor = [txt(ped, 'CNPJAutor'), txt(ped, 'CPFAutor')].filter(Boolean).map(limparDocumento);
    // (11/11/2026) o cancelamento (o grupo e101101, ou "Cancelamento de NFS-e…" que não seja o indeferido) vai para CANCELADAS
    const cancelamento = !!primeiro(ped, 'e101101') || (/^CANCELAMENTO DE NFS-?E\b/.test(nomeEvento(desc)) && !/INDEFERID/.test(nomeEvento(desc)));
    return { tipo: 'NFS-e', sub: 'EVENTOS', nome: diaIso(d) + ' - ' + nomeEvento(desc) + ' NFS-e ' + n + '.xml', emit, partes: autor.concat(emit), evento: true, data: d, chave: ch, cancelamento };
  }
  if (['procEventoNFe', 'procEventoCTe', 'procEventoMDFe', 'evento', 'eventoCTe', 'eventoMDFe'].includes(tag)) {
    const inf = primeiro(raiz, 'infEvento');
    if (!inf) return null;
    const ch = txt(inf, 'chNFe', 'chCTe', 'chMDFe');
    // o tipo do documento a que o evento se refere: pelo modelo da chave (58 = MDF-e, 57/67 = CT-e); NFC-e fica com NF-e (xml_lote)
    const modelo = ch && ehChave(ch) ? ch.slice(20, 22) : '';
    const tipo = modelo === '58' || tag.endsWith('MDFe') ? 'MDF-e' : (modelo === '57' || modelo === '67' || tag.endsWith('CTe') || achar(inf, 'chCTe')) ? 'CT-e' : 'NF-e';
    const desc = txt(inf, 'detEvento/descEvento', '//descEvento');
    const d = txt(inf, 'dhEvento');
    const n = numChave(ch);
    if (!(n && desc && diaIso(d))) return null;
    const emitChave = [ch.slice(6, 20)];
    const autor = [txt(inf, 'CNPJ'), txt(inf, 'CPF')].filter(Boolean).map(limparDocumento);
    // (11/11/2026) o cancelamento (110111; sem o código, a descrição "Cancelamento") vai para CANCELADAS (cancelamentoParaCanceladas)
    const cancelamento = txt(inf, 'tpEvento') ? txt(inf, 'tpEvento') === '110111' : nomeEvento(desc) === 'CANCELAMENTO';
    return { tipo, sub: 'EVENTOS', nome: diaIso(d) + ' - ' + nomeEvento(desc) + ' ' + tipo + ' ' + n + '.xml', emit: emitChave, partes: autor.concat(emitChave, docsDe(achar(inf, 'detEvento'))), evento: true, data: d, chave: ch, cancelamento };
  }
  if (['procinutnfe', 'inutnfe', 'retinutnfe'].includes(tag.toLowerCase())) {   // há emissor que grava "ProcInutNFe"
    const inf = primeiro(raiz, 'infInut');
    if (!inf) return null;
    const a = txt(inf, 'nNFIni'), z = txt(inf, 'nNFFin');
    const d = txt(raiz, '//dhRecbto');
    const doc = docsDe(inf).slice(0, 1);
    if (!(a && z && diaIso(d) && doc.length)) return null;
    return { tipo: 'NF-e', sub: 'EVENTOS', nome: diaIso(d) + ' - INUTILIZACAO NF-e ' + (+a) + ' A ' + (+z) + '.xml', emit: doc, partes: doc, data: d };
  }
  // NFS-e: padrão nacional (infNFSe) e ABRASF (InfNfse)
  let inf = primeiro(raiz, 'infNFSe') || (tag === 'infNFSe' ? raiz : null);
  if (inf) {
    const n = txt(inf, 'nNFSe');
    const d = txt(inf, 'DPS/infDPS/dhEmi', '//dhEmi', 'dhProc');
    const emit = (docsDe(achar(inf, 'emit')).length ? docsDe(achar(inf, 'emit')) : docsDe(primeiro(inf, 'prest'))).slice(0, 1);
    if (!n || !mesAnoIso(d)) return null;
    return { tipo: 'NFS-e', sub: '', nome: mesAnoIso(d) + '_NFS-e_' + (/^\d+$/.test(n) ? +n : n) + '.xml', emit, partes: emit.concat(docsDe(primeiro(inf, 'toma'))), data: d, chave: chaveDaNfse(emit[0], n) };
  }
  inf = primeiro(raiz, 'InfNfse');
  if (inf || /nfse/i.test(tag)) {
    if (!inf) return null;
    const n = txt(inf, 'Numero');
    const d = txt(inf, 'DataEmissao', '//DataEmissao');
    const emit = (docsDe(primeiro(inf, 'PrestadorServico')).length ? docsDe(primeiro(inf, 'PrestadorServico')) : docsDe(primeiro(inf, 'Prestador'))).slice(0, 1);
    if (!n || !mesAnoIso(d)) return null;
    return { tipo: 'NFS-e', sub: '', nome: mesAnoIso(d) + '_NFS-e_' + (/^\d+$/.test(n) ? +n : n) + '.xml', emit, partes: emit.concat(docsDe(primeiro(inf, 'TomadorServico')), docsDe(primeiro(inf, 'Tomador'))), data: d, chave: chaveDaNfse(emit[0], n) };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// pastas por regime (05a, 05b, 05c, 05e, 05f)
// ---------------------------------------------------------------------------------------------------------------------
// (10/11/2026: "separe o PDF da nota fiscal tomadora e recebidos, apenas os pdf como outra pasta") dentro de
// 03. DOCUMENTOS FISCAIS\RECEBIDOS, o PDF da NF-e recebida (DANFE) e o da NFS-e tomada têm cada um a sua subpasta; CANCELADAS,
// RELATÓRIO MENSAL e ESPECÍFICOS continuam como eram, e o XML continua na pasta XML
const SUB_RECEBIDOS = { 'NF-e': 'NF-e', 'NFS-e': 'NFS-e TOMADAS' };
/**
 * A subpasta de RECEBIDOS de um PDF já arquivado, pelo nome que as regras dão ("DD-MM-AAAA - NF-e 123 - EMITENTE.pdf",
 * "DD-MM-AAAA - NFS-e 45 - PRESTADOR.pdf"), ou null: o cancelamento, o agro ("NF-e CARVAO 12"), o CT-e e o nome fora do padrão
 * ficam onde estão. É o que a auditoria e a separação dos antigos (arquivador-separar-recebidos.js) usam.
 */
function subDoRecebidoPeloNome(nome) {
  const m = /^\d{2}-\d{2}-\d{4} - (NF-e|NFS-e) \d[\w./-]* - .+\.pdf$/i.exec(String(nome || ''));
  if (!m || /CANCELAD/i.test(nome)) return null;
  return SUB_RECEBIDOS[/^NFS/i.test(m[1]) ? 'NFS-e' : 'NF-e'];
}
const ARVORE = {
  'SIMPLES NACIONAL': { DAS: '01. DAS', DAE: '02. DAE', DOCS: '03. DOCUMENTOS FISCAIS', DESTDA: '04. DeSTDA', SINTEGRA: '05. SINTEGRA', PARC: '06. PARCELAMENTOS', REST: '07. RESTITUIÇÃO', DAM: '08. DAM', XML: '12. XML', LIVROS: '13. LIVROS FISCAIS', DEFIS: '14. DEFIS', DIRF: '15. DIRF', DARF: '16. DARF' },
  'LUCRO PRESUMIDO': { SPEDF: '01. SPED FISCAL', SPEDC: '02. SPED CONTRIBUIÇÕES', DOCS: '03. DOCUMENTOS FISCAIS', MIT: '04. MIT', DARF: '05. DARF', DAE: '06. DAE', DAPI: '07. DAPI', PARC: '08. PARCELAMENTOS', REST: '09. RESTITUIÇÃO', DAM: '10. DAM', XML: '14. XML', LIVROS: '15. LIVROS FISCAIS', ECF: '16. ECF', DIRF: '17. DIRF' },
  'LUCRO REAL': { SPEDF: '01. SPED FISCAL', SPEDC: '02. SPED CONTRIBUIÇÕES', DOCS: '03. DOCUMENTOS FISCAIS', DARF: '04. DARF', DAE: '05. DAE', DAPI: '06. DAPI', PARC: '07. PARCELAMENTOS', REST: '08. RESTITUIÇÃO', DAM: '10. DAM', XML: '14. XML', LIVROS: '15. LIVROS FISCAIS', ECF: '16. ECF', DIRF: '17. DIRF' },
  ISENTA: { DOCS: '01. DOCUMENTOS FISCAIS', DARF: '02. DARF', DAE: '03. DAE', DAM: '04. DAM', PARC: '05. PARCELAMENTOS', REST: '06. RESTITUIÇÃO', XML: '10. XML', DIRF: '11. DIRF' },
  'PESSOA FISICA': { DOCS: '01. DOCUMENTOS FISCAIS', DARF: '02. DARF', DAE: '03. DAE', DAM: '04. DAM', PARC: '05. PARCELAMENTOS', XML: '06. XML' },
  DOMESTICA: { DOCS: '01. DOCUMENTOS FISCAIS', DARF: '02. DARF', DAE: '03. DAE', DAM: '04. DAM', PARC: '05. PARCELAMENTOS', XML: '06. XML' },
};

// ---------------------------------------------------------------------------------------------------------------------
// tipos de PDF (título/cabeçalho decide — Dicionário §6; 04; 04b; 05a-05d)
// ---------------------------------------------------------------------------------------------------------------------
const TRIBUTO_POR_CODIGO = {   // DARF: código da receita → [TRIBUTO] (05d §4)
  '2089': 'IRPJ', '2362': 'IRPJ', '0220': 'IRPJ', '3373': 'IRPJ', '2372': 'CSLL', '2484': 'CSLL', '6012': 'CSLL',
  '8109': 'PIS', '6912': 'PIS', '2172': 'COFINS', '5856': 'COFINS', '0561': 'IRRF', '1708': 'IRRF', '3208': 'IRRF', '0588': 'IRRF', '5952': 'CSRF',
  '1099': 'INSS', '1138': 'INSS', '1082': 'INSS', '1646': 'INSS', '1657': 'INSS', '1213': 'INSS', '1141': 'INSS', '1170': 'INSS', '1176': 'INSS', '1191': 'INSS', '1196': 'INSS', '1200': 'INSS', '1162': 'INSS', '1769': 'INSS', '2141': 'INSS', '2158': 'INSS', '2985': 'INSS', '2991': 'INSS',
  '0190': 'CARNE-LEAO', '4600': 'GCAP', '6015': 'IRPF',
  '0289': 'INSS',   // auto de infração de INSS (Vitor, 23/10/2026: os 13 DARFs da OURO VERDE 409)
};

/**
 * A cédula de crédito longa (23/12/2026: a do Banco do Brasil, 48 páginas): a data e o CNPJ de quem emitiu só estão no fim, depois das
 * cláusulas, e o robô lê as 3 primeiras páginas. paginasDoFimDaCedula diz quais mais ler (as 8 últimas), só quando a página 1 abre como
 * cédula; fimDaCedula tira de lá SÓ a data da assinatura e o CNPJ/CPF do emitente, com o rótulo que a regra já lê: os avalistas do fim
 * podem ser clientes ou sócios de outra empresa. Duas datas ou dois emitentes diferentes: não escolhe.
 */
const FIM_DA_CEDULA = 8;
function paginasDoFimDaCedula(paginas, total) {
  if (!(total > (paginas || []).length) || !/^[\s\S]{0,200}CEDULA DE CREDITO (BANCARIO|INDUSTRIAL|COMERCIAL|RURAL)/.test(norm((paginas || [])[0] || ''))) return [];
  const de = Math.max(paginas.length + 1, total - FIM_DA_CEDULA + 1);
  return Array.from({ length: total - de + 1 }, (_, i) => de + i);
}
/**
 * A cédula registrada em cartório (23/12/2026: a da motoniveladora, 47 páginas): a página 1 é a certidão do Registro de Títulos e Documentos, com
 * "Natureza Cédula de Crédito", e a cédula vem atrás como imagem, só com o carimbo do registro em texto. Os números das páginas a ler por OCR:
 * o começo da cédula (2 e 3) e as 12 últimas (a data e o emitente; depois deles ainda há a planilha das parcelas). [] = não é o caso.
 */
function paginasDaCedulaDoCartorio(paginas, total) {
  const [capa, ...resto] = (paginas || []).map(p => norm(p));
  if (!(total > 3) || !/REGISTRO DE TITULOS E DOCUMENTOS/.test(capa) || !/NATUREZA\s*:?\s*CEDULA DE CREDITO/.test(capa) || resto.some(p => /CEDULA DE CREDITO/.test(p))) return [];
  const de = Math.max(4, total - 11);
  return [2, 3].concat(Array.from({ length: total - de + 1 }, (_, i) => de + i));
}
/** O texto da cédula do cartório, das páginas lidas por OCR (na ordem de paginasDaCedulaDoCartorio): as 2 do começo e, na última, o resumo do fim. null = não abriu como cédula. */
function textoDaCedulaDoCartorio(lidas) {
  if (!/^[\s\S]{0,400}CEDULA DE CREDITO (BANCARIO|INDUSTRIAL|COMERCIAL|RURAL)/.test(norm((lidas || [])[0] || ''))) return null;
  const fim = fimDaCedula(lidas.slice(2));
  return [lidas[0], (lidas[1] || '') + (fim ? '\n' + fim : '')];
}
function fimDaCedula(paginas) {
  const u = norm((paginas || []).join('\n')), datas = new Set(), docs = new Set();
  for (const m of u.matchAll(/-\s*[A-Z]{2}\s*,\s*(\d{1,2})\s+DE\s+(JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)\s+DE\s+(20\d{2})/g))
    if (+m[1] >= 1 && +m[1] <= 31) datas.add(dois(+m[1]) + '/' + dois(mesDoNome(m[2])) + '/' + m[3]);
  for (const m of u.matchAll(/(?<!\bAO\s)EMITENTE\s*(?:\(S\))?\s*:([\s\S]{3,500}?)([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})/g)) docs.add(m[2]);
  return [docs.size === 1 && 'EMITENTE: ' + [...docs][0], datas.size === 1 && 'DATA EMISSAO: ' + [...datas][0]].filter(Boolean).join('\n');
}
function linhaApos(u, rotulo, distancia) {
  const i = u.search(rotulo);
  return i < 0 ? '' : u.slice(i, i + (distancia || 160));
}

/**
 * O DARF com mais de um tributo (05/11/2026: o de PIS e COFINS juntos da 444, "2172COFINS … 90,0090,00 … 8109PIS … 19,5019,50"):
 * cada código da composição com o total da linha dele, [{ tributo, valor: 'R$90,00' }]; null quando é um tributo só (ou o
 * código não é conhecido), e aí vale o valor total do documento.
 */
function partesDoDarf(u) {
  const i = u.search(/COMPOSICAO DO DOCUMENTO/);
  if (i < 0) return null;
  const fim = u.slice(i).search(/\bTOTAIS\b/);
  const trecho = u.slice(i, fim > 0 ? i + fim : i + 3000);
  const partes = [];
  for (const m of trecho.matchAll(/(?:^|\n)\s*(\d{4})\s*[A-Z][^\n]*\n\s*([\d.,]+)/g)) {
    const tributo = TRIBUTO_POR_CODIGO[m[1]];
    const valores = [...m[2].matchAll(/(\d{1,3}(?:\.\d{3})*),(\d{2})/g)];
    if (!tributo || !valores.length) return null;
    const t = valores[valores.length - 1];
    partes.push({ tributo, valor: 'R$' + t[1].replace(/\./g, '') + ',' + t[2] });
  }
  return partes.length > 1 && new Set(partes.map(p => p.tributo)).size > 1 ? partes : null;
}

/**
 * O DARF que junta períodos diferentes (29/12/2026: duas CSLL atrasadas): o "Período de Apuração" vem "Diversos" e cada
 * linha da composição traz o seu ("PA 01/01/2026", "PA:08/2026", "PA 2025" no 13º). Nenhum deles é o mês da guia.
 */
function darfDePeriodosDiversos(u) {
  return /DIVERSOS/.test(u) && new Set([...u.matchAll(/\bPA\s*:?\s*((?:\d{2}\/){0,2}20\d{2})(?!\d)/g)].map(m => m[1])).size > 1;
}

/** Os campos de uma guia (DAS/DARF/DAE/DAM/FGTS): período, vencimento, valor. */
function camposDaGuia(u) {
  let venc = dataBr(linhaApos(u, /PAGAR (ESTE DOCUMENTO )?ATE|VENCIMENTO:|DATA DE VENCIMENTO|VENCIMENTO|VALIDADE/, 120));
  // comprovante de arrecadação: "Período Apuração" e "Data de Vencimento" impressos colados ("30/04/202523/05/2025")
  const colados = /COMPROVANTE DE ARRECADACAO/.test(u) ? /(\d{2})\/(\d{2})\/(20\d{2})(\d{2}\/\d{2}\/20\d{2})/.exec(u) : null;
  if (colados) venc = dataBr(colados[4]);
  let valor = valorBr(linhaApos(u, /VALOR\s*TOTAL\s*DO\s*DOCUMENTO|VALOR A RECOLHER|TOTAL DA GUIA|VALOR\s*TOTAL|VALOR:|\bTOTAIS\b/, 200));
  if (colados) {
    // "Totais 7.186,7523,710,007.210,46": principal, juros, multa, total — o total é o último
    const linha = (/\bTOTAIS\n([^\n]+)/.exec(u) || [])[1] || '';
    const todos = [...linha.matchAll(/(\d{1,3}(?:\.\d{3})+|\d{1,3}),(\d{2})/g)];
    if (todos.length) { const t = todos[todos.length - 1]; valor = 'R$' + t[1].replace(/\./g, '') + ',' + t[2]; }
  }
  if (!valor) valor = valorBr(linhaApos(u, /\bTOTAL\b/, 200));
  let per = null;
  const pa = /PA:\s*(\d{2})\/(\d{4})/.exec(u) || /PERIODO\s*DE\s*APURACAO[^0-9A-Z]{0,40}(?:\d{2}\/)?(\d{2})\/(\d{4})/.exec(u);
  if (pa) per = { mes: +pa[1], ano: +pa[2] };
  if (!per && colados) per = { mes: +colados[2], ano: +colados[3] };
  if (!per) {
    const t = linhaApos(u, /PERIODO DE APURACAO|COMPETENCIA|MES ANO DE REFERENCIA|REFERENCIA/, 260);
    per = competenciaSolta(t.replace(/\d{2}\/\d{2}\/\d{4}/g, ' '));
  }
  return { vencimento: venc, valor, competencia: per };
}

/**
 * Regras de PDF, na ordem: a primeira cujo título bate decide o TIPO. Cada uma devolve o que precisa para montar o
 * destino; campo obrigatório ausente vira motivo (Dicionário §4.3, "Dados ausentes").
 */
const REGRAS_PDF = [
  // a declaração e o recibo do IRPF do sócio solto na pasta do cliente (Vitor, 29/10/2026): SOCIETÁRIO\SÓCIOS\IRPF\ANO-CALENDÁRIO, nome original, na pasta do cliente onde estava
  { tipo: 'IRPF', setor: 'CONTABIL', re: /^[\s\S]{0,700}(IMPOSTO SOBRE A RENDA\s*-?\s*PESSOA FISICA|MODULO DE IMPRESSAO DE DECLARACOES ASSINADAS)/, fonte: 'IRPF do sócio (Vitor, 29/10/2026)',
    campos: u => { const a = /ANO[- ]?CALENDARIO\s*:?\s*(20\d{2})/.exec(u), e = /EXERCICIO\s*:?\s*(20\d{2})/.exec(u); return { ano: a ? +a[1] : e ? +e[1] - 1 : null }; } },
  // o "Relatório do Super Simples" (conferência do Simples do Alterdata; Vitor, 27/10/2026): FISCAL\<regime>\RELATÓRIOS ALTERDATA\
  // ANO\, nome original; o ano é o da competência do relatório ("Período:01/01/2021a31/01/2021")
  { tipo: 'RELATORIO ALTERDATA', setor: 'FISCAL', re: /^[\s\S]{0,800}RELATORIO DE CONFERENCIA DO SIMPLES NACIONAL/, fonte: 'relatório de conferência do Simples do Alterdata (Vitor, 27/10/2026)',
    campos: u => { const p = periodoEscrito(u) || periodoLivre(u.slice(0, 1500)); return { competencia: p ? { mes: p.ate.mes, ano: p.ate.ano } : null }; } },
  // a Certidão Simplificada da Junta Comercial (Vitor, 27/10/2026): SOCIETÁRIO\DOCUMENTOS CONSTITUTIVOS\, nome original, na raiz do ano da emissão
  { tipo: 'DOC CONSTITUTIVO', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,400}CERTIDAO SIMPLIFICADA\b[\s\S]{0,400}JUNTA COMERCIAL/, fonte: 'certidão simplificada da Junta (Vitor, 27/10/2026)',
    campos: u => { const d = dataDaCertidao(u); return { ano: d ? +d.slice(6) : null }; } },
  // a escritura pública (Vitor, 27/10/2026; 04, Venda de Ativos): CONTÁBIL\VENDA DE ATIVOS\[ANO da lavratura]\, nome original
  // o contrato de câmbio (Vitor, 27/10/2026; 04, Op. Câmbio / Op. Crédito): o câmbio em OPERAÇÕES DE CÂMBIO\ANO\[BANCO]\[Nº], o do
  // mútuo (empréstimo do exterior) em OPERAÇÕES DE CRÉDITO\ANO\EMPRÉSTIMO\[BANCO]\[Nº]; nome original; o ano da contratação
  { tipo: 'OPERACAO DE CAMBIO', setor: 'CONTABIL', re: /^[\s\S]{0,600}CONTRATO DE CAMBIO/, fonte: '04 (Op. Câmbio; o mútuo em Op. Crédito)',
    campos: u => {
      const m = /NUMERO DO CONTRATO DE CAMBIO[\s\S]{0,160}?\|\s*(\d{6,})\s*\|\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u);
      const inst = /INSTITUICAO AUTORIZADA A OPERAR NO MERCADO DE CAMBIO[\s\S]{0,300}/.exec(u);
      return { numero: m ? m[1] : null, ano: m ? +m[4] : null, banco: inst ? bancoDoTexto(inst[0], true) : null, mutuo: /\bMUTUO\b/.test(u) };
    } },
  // a CDT/CND estadual cita "lavratura de escritura pública" no texto: quem abre pela certidão não é escritura (29/10/2026)
  { tipo: 'VENDA DE ATIVOS', setor: 'CONTABIL', re: /^(?![\s\S]{0,500}CERTIDAO (DE DEBITOS|NEGATIVA|POSITIVA|CONJUNTA|DE REGULARIDADE|DE SITUACAO|DE QUITACAO))[\s\S]{0,1500}ESCRITURA PUBLICA/, fonte: '04 (Venda de Ativos: escritura de imóvel)',
    campos: u => { const m = /SAIBAM[\s\S]{0,500}?\((\d{2})\/(\d{2})\/(20\d{2})\)/.exec(u) || /LAVRAD[AO][\s\S]{0,200}?(\d{2})\/(\d{2})\/(20\d{2})/.exec(u); return { ano: m ? +m[3] : null }; } },
  // ---- 27/10/2026 (Vitor): o relatório da DEFIS do Alterdata e o PGDAS-D, antes do DAS (o título do PGDAS-D contém o dele) ----
  // o relatório da DEFIS que o Alterdata gera (um PDF por cliente, "Declaração Anual do Simples Nacional - DASN"): em 14. DEFIS
  // como a DEFIS do portal, com nome próprio; o ano-calendário vem colado depois do nome do Alterdata ("… Ltda. 2025Emissão:")
  { tipo: 'DEFIS ALTERDATA', setor: 'FISCAL', re: /DECLARACAO ANUAL DO SIMPLES NACIONAL\s*-\s*DASN\b(?!\s*-?\s*SIMEI)[\s\S]{0,400}ALTERDATA/, fonte: 'relatório da DEFIS do Alterdata (Vitor, 27/10/2026)',
    campos: u => {
      const a = /ANO[- ]CALENDARIO[^0-9]{0,80}?(20\d{2})/.exec(u), em = /EMISSAO:?\s*\d{2}\/\d{2}\/(20\d{2})/.exec(u);
      const m = /CNPJ MATRIZ:?\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|[A-Z\d]{12}\d{2})/.exec(u);
      return { ano: a ? +a[1] : null, anoEmissao: em ? +em[1] : null, cnpjMatriz: m ? limparDocumento(m[1]) : null };
    } },
  // o PGDAS-D (declaração, recibo e extrato): 01. DAS com o período de apuração. A guia do DAS traz "Pagar este documento
  // até" e o PGDAS-D não: com ele, é DAS; a DEFIS (que pode citar o PGDAS-D) também fica de fora
  { tipo: 'PGDAS-D', setor: 'FISCAL', re: /^(?![\s\S]*PAGAR (ESTE DOCUMENTO )?ATE)(?![\s\S]{0,600}(\bDEFIS\b|SOCIOECONOMICAS))[\s\S]{0,1500}?(PROGRAMA\s+GERADOR\s+DO\s+DOCUMENTO\s+DE\s+ARRECADACAO\s+DO\s+SIMPLES\s+NACIONAL|\bPGDAS-?D\b|RECIBO DE ENTREGA DA APURACAO|EXTRATO DO SIMPLES NACIONAL)/, fonte: 'PGDAS-D (Vitor, 27/10/2026); 05a (01. DAS)',
    campos: u => {
      // o recibo de 2021 traz o PA numa tabela, grudado no número da apuração: "06/2021" + CNPJ básico + "2021" "06" + seq
      const pa = /PERIODO DE APURACAO\s*(?:\(PA\))?\s*:?\s*(?:\d{2}\/)?(0[1-9]|1[0-2])\/(20\d{2})/.exec(u) || /\bPA\)?\s*:\s*(0[1-9]|1[0-2])\/(20\d{2})/.exec(u)
        || /(0[1-9]|1[0-2])\/(20\d{2})[A-Z\d]{8}\2\1\d{3}/.exec(u);
      // o documento pelo conteúdo: o recibo e o extrato têm título próprio; sem nenhum dos dois, é a declaração
      const docs = [/RECIBO DE ENTREGA DA APURACAO/.test(u) && 'RECIBO', /EXTRATO DO SIMPLES NACIONAL/.test(u) && 'EXTRATO'].filter(Boolean);
      return { competencia: pa ? { mes: +pa[1], ano: +pa[2] } : null, docs: docs.length ? docs : ['DECLARACAO'] };
    } },
  // a apuração do Simples tirada do SCI (memória de cálculo: RBT12, fator "r", alíquota efetiva, repartição dos tributos):
  // 01. DAS\MM-AAAA - APURACAO SN SCI.pdf, a competência é a "Referência" (Vitor, 06/11/2026, a 606 EMILLY)
  { tipo: 'APURACAO SN SCI', setor: 'FISCAL', re: /^(?![\s\S]*PAGAR (ESTE DOCUMENTO )?ATE)[\s\S]{0,3000}?FORMULA PARA RECEITA BRUTA TOTAL DOS 12 MESES ANTERIORES[\s\S]*ALIQUOTA EFETIVA/, fonte: 'apuração do Simples do SCI (Vitor, 06/11/2026)',
    // o texto do pdf.js cola os valores na ordem Período, Referência, Vencimento, Pagamento: "31/08/202608/202621/09/2026…"
    campos: u => { const r = /REFERENCIA\s*:?\s*(0[1-9]|1[0-2])\/(20\d{2})/.exec(u) || /\d{2}\/\d{2}\/20\d{2}(0[1-9]|1[0-2])\/(20\d{2})\d{2}\/\d{2}\/20\d{2}/.exec(u); return { competencia: r ? { mes: +r[1], ano: +r[2] } : null }; } },
  // ---- guias fiscais (05a, 05d §4) ----
  { tipo: 'DAS', setor: 'FISCAL', re: /DOCUMENTO DE ARRECADACAO DO SIMPLES NACIONAL|\bDAS\s+DE\s+PARCELAMENTO\b/, fonte: '05a',
    campos: u => Object.assign(camposDaGuia(u), { parcelamento: /PARCELAMENTO/.test(u) }) },
  { tipo: 'DARF', setor: 'FISCAL', re: /DOCUMENTO\s*DE\s*ARRECADACAO\s*(DE\s*)?RECEITAS\s*FEDERAIS|\bDARF\b.*CODIGO DA RECEITA|REGISTRO DE ARRECADACAO DE DARF/, fonte: '05d §4',
    campos: u => {
      const c = camposDaGuia(u);
      const cod = /COMPOSICAO DO DOCUMENTO[\s\S]{0,200}?\n\s*(\d{4})/.exec(u) || /CODIGO\s*DA\s*RECEITA[^0-9]{0,40}(\d{4})/.exec(u) || /\n(\d{4})[A-Z]/.exec(u);
      let trib = cod ? TRIBUTO_POR_CODIGO[cod[1]] : null;
      if (!trib && /DCTFWEB|CP SEGURADOS|PREVIDENCI|CONTRIB(UICAO)? (PATRONAL|INDIVIDUAL)|GILRAT|SENAR/.test(u)) trib = 'INSS';
      if (!trib && /ESOCIAL|DOMESTIC/.test(u)) trib = 'ESOCIAL DOMESTICO';
      return Object.assign(c, { tributo: trib, parcelamento: /PARCELAMENTO|PGFN/.test(u) && !/DCTFWEB/.test(u), partes: partesDoDarf(u) });
    } },
  // (30/10/2026, 4ª rodada) o DAE da SEFAZ da Bahia (as fazendas da 453, 568 e 572 em Cândido Sales): sem o título, abre por "CÓDIGO DA RECEITA / DATA DE VENCIMENTO" e a
  // especificação da receita é ICMS (a taxa do INEMA, no mesmo modelo, fica de fora: não é ICMS)
  // (02/12/2026, feedback DKEWGG do Heverton: "Valor de ICMS não esta aparecendo!") o DUA da SEFAZ do Espírito Santo (a guia da Antecipação ICMS-ES das
  // filiais do ES, "Documento Único de Arrecadação"): é o DAE de lá. Sem isso a guia ficava "PDF", sem valor, e o Relatório não recebia o ICMS
  { tipo: 'DAE', setor: 'FISCAL', re: /DOCUMENTO DE ARRECADACAO ESTADUAL|^[\s\S]{0,300}CODIGO DA RECEITA\s*\n?\s*\d{4}\s*\n?\s*DATA DE VENCIMENTO[\s\S]{0,400}ESPECIFICACAO DA RECEITA\s*\n?\s*ICMS\b|^[\s\S]{0,300}DOCUMENTO UNICO DE ARRECADACAO\s*\n?\s*DUA\b/, fonte: '05d §4',
    campos: u => {
      const c = camposDaGuia(u);
      const trib = /TFAMG/.test(u) ? 'TFAMG' : /IPVA/.test(u) ? 'IPVA' : /TAXA/.test(u) && !/ICMS/.test(u) ? 'TAXA' : 'ICMS';
      if (!c.competencia) { const m = /(\d{2})\/(\d{4})/.exec(linhaApos(u, /MES ANO DE REFERENCIA/, 400)); if (m) c.competencia = { mes: +m[1], ano: +m[2] }; }
      // o DAE do SIARE (B2, 29/10/2026): o PDF traz os rótulos primeiro e os valores bem depois, então "Mês Ano de Referência" fica longe de "08 / 2022".
      // (1) o mês/ano é a única linha "MM / AAAA"; (2) senão, o "Período Ref." ("01 a 30/09/2024") se for o mesmo em
      // todas as linhas (o DAE consolidado); valores diferentes: não chuta.
      if (!c.competencia) {
        const unico = lista => (lista.length && new Set(lista.map(x => x.mes + '/' + x.ano)).size === 1 ? lista[0] : null);
        const linhas = [...u.matchAll(/(?:^|\n)\s*(0[1-9]|1[0-2]) ?\/ ?(20\d{2})[ \t]*(?=\n|$)/g)].map(m => ({ mes: +m[1], ano: +m[2] }));
        const refs = [...u.matchAll(/(?<![\d/])\d{2} A \d{2}\/(0[1-9]|1[0-2])\/(20\d{2})(?![\d/])/g)].map(m => ({ mes: +m[1], ano: +m[2] }));
        const ref = unico(linhas) || unico(refs);
        if (ref) c.competencia = { mes: ref.mes, ano: ref.ano };
      }
      // o vencimento do SIARE: o rótulo "Validade" vem antes e não deixa a data por perto; a linha do "Histórico" traz "01 a 31/08/2022  105706  04/10/2022",
      // e a data aparece repetida logo antes de "Pague nos bancos" (no consolidado, junto do "Pague com PIX")
      // o "Doc. Origem" pode vir vazio (05/11/2026: o DAE do ICMS normal do Presumido, "01 a 31/10/2026  09/11/2026  905.21 …"); a linha do Histórico
      // vale sobre o rótulo solto (sem o "Validade" antes, o "VENCIMENTO" do cabeçalho do Histórico pegava o fim do período)
      const hist = /(?<![\d/])\d{2} A \d{2}\/\d{2}\/20\d{2}\s+(?:(?!\d{2}\/\d{2}\/20\d{2})\S+\s+)?(\d{2}\/\d{2}\/20\d{2})/.exec(u);
      if (hist) c.vencimento = dataBr(hist[1]);
      if (!c.vencimento) {
        const m = /(\d{2}\/\d{2}\/20\d{2})\n\1\nPAGUE NOS BANCOS/.exec(u) || /PAGUE COM PIX\n(\d{2}\/\d{2}\/20\d{2})\n/.exec(u);
        if (m) c.vencimento = dataBr(m[1]);
      }
      // o valor do SIARE: o "TOTAL" do rótulo fica longe do número; o "Histórico" repete o total com ponto decimal ("… 04/10/2022   1023.77  0.00  0.00  1023.77")
      if (!c.valor) {
        const m = /\bTOTAL:\s+\d+\.\d{2}\s+\d+\.\d{2}\s+\d+\.\d{2}\s+(\d+)\.(\d{2})(?![\d.])/.exec(u)
          || /(?<![\d/])\d{2} A \d{2}\/\d{2}\/20\d{2}\s+(?:(?!\d{2}\/\d{2}\/20\d{2})\S+\s+)?\d{2}\/\d{2}\/20\d{2}\s+\d+\.\d{2}\s+\d+\.\d{2}\s+\d+\.\d{2}\s+(\d+)\.(\d{2})(?![\d.])/.exec(u);
        if (m) c.valor = 'R$' + m[1] + ',' + m[2];
      }
      // (10/11/2026) a taxa do SIARE (a taxa de expediente e a da CND do IEF): o "Mês Ano de Referência" é a validade da guia ("30 a 30/12/2026"),
      // não o mês dela; 9 guias emitidas em 06/2026 e ao longo de 2025 foram para 12-2026 e 12-2025. Vale o mês do "Emitido em".
      if (trib === 'TAXA') { const em = /EMITIDO EM:?\s*\d{2}\/(0[1-9]|1[0-2])\/(20\d{2})/.exec(u); if (em) c.competencia = { mes: +em[1], ano: +em[2] }; }
      // (29/12/2026) o DAE do parcelamento: o rótulo do alto fica longe da data, e a linha da parcela a repete ("PARCELA: 029/059 VENCIMENTO ORIGINAL: 30.11.2026")
      if (!c.vencimento) { const m = /VENCIMENTO ORIGINAL:?\s*(\d{2}[./]\d{2}[./]20\d{2})/.exec(u); if (m) c.vencimento = dataBr(m[1]); }
      if (!c.competencia && trib === 'TFAMG') { const m = /TRIMESTRE\s+(20\d{2})/.exec(u); if (m) c.ano = +m[1]; }
      // (Vitor, 30/10/2026, 5ª rodada, decisão 1) a guia da parcela da multa ambiental (SEMAD/FEAM/IEF: "Auto de Infração Nº 297718", "Receita: MULTAS ADMINISTRATIVAS POR DANOS
      // AMBIENTAIS", "DAE : 10/60"), que não escreve "PARCELAMENTO": é parcelamento, como a D3 (a da 413 já ia para PARCELAMENTOS; a da Kopek, 412, ia para 06. DAE)
      const parcelaAmbiental = ORGAO_AMBIENTAL.test(u) && /\bMULTAS?\b|AUTO DE INFRACAO/.test(u) && /\bDAE\s*:?\s*\d{1,3}\s*\/\s*\d{1,3}\b/.test(u);   // "DAE : 10/60" (Kopek) e "DAE 14/60" (Lavica)
      // a receita do DAE (04/11/2026: "preciso que coloque a opção econtador do alterdata como envio e tambem preciso que preencha dae e icms na planilha la, enviei 2 dae via impresso e não preencheu"): no Simples ela diz a coluna do ICMS do Relatório ("Receita: 0327-7 ICMS
      // REC.ANTECIPADO-INDUSTRIA" do SIARE; "Especificação da Receita" no DAE antigo)
      // (02/12/2026) no DUA do ES a receita é o "Serviço" ("ICMS - Antecipação Parcial"): a coluna Antec. do Simples
      // e no DAE consolidado (várias notas) a receita fica em cada linha da tabela ("00337956766-65 0326-9 ICMS REC.ANTECIPADO-COMERCIO  01 a 30/11/2026 …"):
      // vale quando todas as linhas têm a mesma (receitas diferentes podem ser colunas diferentes: a pessoa escolhe)
      const linhasDoConsolidado = [...new Set([...u.matchAll(/\b\d{11}-\d{2}\s+(\d{4}-\d\s+\S[^\n]*?)\s+\d{2} A \d{2}\/\d{2}\/20\d{2}/g)].map(m => m[1].trim()))];
      const rec = /RECEITA:\s*(\d{3,4}-\d[^\n]*?)(?=\s+PERIODO\b|\n|$)/.exec(u) || /ESPECIFICACAO DA RECEITA\s*\n?\s*([^\n]{3,80})/.exec(u)
        || (/DOCUMENTO UNICO DE ARRECADACAO/.test(u) ? /(?:^|\n)SERVICO\s*\n\s*([^\n]{3,80})/.exec(u) : null)
        || (linhasDoConsolidado.length === 1 ? [null, linhasDoConsolidado[0]] : null);
      return Object.assign(c, { receita: rec ? rec[1].trim() : '', tributo: trib, parcelaAmbiental, parcelamento: parcelaAmbiental || /PARCELAMENTO/.test(u.replace(/AUTUACAO,? DIVIDA ATIVA E PARCELAMENTO/g, " ")) })   /* "Nº Documento (autuação, dívida ativa e parcelamento)" é o rótulo do campo, em todo DAE do SIARE */;
    } },
  { tipo: 'DAM', setor: 'FISCAL', re: /DOCUMENTO DE ARRECADACAO MUNICIPAL|\bDAM\b.*PREFEITURA|PREFEITURA[\s\S]{0,300}\bDAM\b/, fonte: '05d §4',
    campos: u => {
      const c = camposDaGuia(u);
      // o DAM de Taiobeiras (05/11/2026): o mês em "Lançamento: Mês/Ano: 10/2026" e o vencimento longe do rótulo
      // ("…VENCIMENTO ORIGINAL:DATA VENCIMENTO:" no cabeçalho; "03/11/26 09:5320/11/2026" depois do endereço)
      if (!c.competencia) { const m = /MES\/ANO:\s*(0[1-9]|1[0-2])\/(20\d{2})(?![\d/])/.exec(u); if (m) c.competencia = { mes: +m[1], ano: +m[2] }; }
      if (!c.vencimento) { const m = /DATA VENCIMENTO:[\s\S]{0,300}?(\d{2}\/\d{2}\/20\d{2})/.exec(u); if (m) c.vencimento = dataBr(m[1]); }
      return Object.assign(c, { tributo: /ITBI/.test(u) ? 'ITBI' : /\bISS/.test(u) ? 'ISS' : /IPTU/.test(u) ? 'IPTU' : /TAXA/.test(u) ? 'TAXA' : null });
    } },
  // (Vitor, 29/10/2026, 3ª rodada, decisão 10) os débitos e as intimações (não são guia): a consulta de negociações da PGFN, o termo de intimação e a comunicação de inconformidades
  // da Receita, o termo de exclusão do Simples, o relatório de situação fiscal, o extrato de débitos e o PTA da SEFAZ-MG (termo de autodenúncia, auto de infração):
  // FISCAL\<regime>\OUTROS DOCUMENTOS\ANO, nome original; o cliente pelo CNPJ do contribuinte; o ano pela data do documento
  { tipo: 'DEBITO FISCAL', setor: 'FISCAL', re: /^[\s\S]{0,300}CONSULTA\s+DE NEGOCIACOES\s*\n\s*INFORMACOES GERAIS|^[\s\S]{0,200}INFORMACAO DA NEGOCIACAO\s*\n\s*NUMERO DA CONTA DE NEGOCIACAO[\s\S]{0,1500}PGFN|^[\s\S]{0,300}SIARE - SISTEMA INTEGRADO DE ADMINISTRACAO DA RECEITA ESTADUAL[\s\S]{0,300}AUTORREG[\s\S]{0,1500}NUMERO DO PTA|TERMO DE INTIMACAO N\S{0,2}\s*\d{9,}|TERMO DE EXCLUSAO DO SIMPLES NACIONAL N|IDENTIFICOU ALGUMAS INCONFORMIDADES EM SUA SITUACAO FISCAL|^[\s\S]{0,600}INFORMACOES DE APOIO PARA EMISSAO DE CERTIDAO|EXTRATO DE DEBITOS DA COMUNICACAO|^[\s\S]{0,400}SECRETARIA DE ESTADO DE\s*\n?\s*FAZENDA DE MINAS GERAIS[\s\S]{0,600}(TERMO DE AUTODENUNCIA|AUTO DE INFRACAO)/, fonte: 'débitos e intimações (Vitor, 29/10/2026)',
    campos: u => {
      const t = u.slice(0, 3000);
      // a negociação da PGFN: a data da consolidação (a consulta impressa depois traz a data do login, que não é a do documento)
      const m = /\bEM\s+(\d{2})\/(\d{2})\/(20\d{2})/.exec(t) || /DATA (?:DE EMISSAO|PTA):?\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(t) || /DATA DA\s*\n?\s*CONSOLIDACAO:?\s*\n?\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(t) || /(\d{2})\/(\d{2})\/(20\d{2})\s+\d{2}:\d{2}/.exec(t)
        || /DE (\d{1,2}) DE (?:JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO) ()DE (20\d{2})/.exec(t)
        // o termo de autodenúncia da SEFAZ-MG: a data do termo vem colada no município, no fim ("17/05/2022TAIOBEIRAS"); as do começo são as do período do débito
        || /(\d{2})\/(\d{2})\/(20\d{2})(?=[A-Z]{4,})/.exec(u.slice(0, 6000)) || /(\d{2})\/(\d{2})\/(20\d{2})/.exec(t);
      // (Vitor, 30/10/2026, 4ª rodada, decisão 2) a negociação da PGFN (a "Consulta de Negociações" e o recibo "Informação da Negociação" do SISPAR) é parcelamento:
      // 08. PARCELAMENTOS\DÍVIDA ATIVA\ANO, onde a rotina antiga guardava; a modalidade de dívida PREVIDENCIÁRIA (não a "NÃO PREVIDENCIÁRIA") em PREVIDENCIÁRIA\ANO
      const negociacaoPgfn = /^[\s\S]{0,300}CONSULTA\s+DE NEGOCIACOES\s*\n\s*INFORMACOES GERAIS|^[\s\S]{0,200}INFORMACAO DA NEGOCIACAO\s*\n\s*NUMERO DA CONTA DE NEGOCIACAO[\s\S]{0,1500}PGFN/.test(u);
      const modalidade = (/MODALIDADE:?\s*([\s\S]{0,160})/.exec(t) || [])[1] || '';
      return { ano: m && anoOk(+m[3]) ? +m[3] : null, negociacaoPgfn, previdenciaria: negociacaoPgfn && /(?<!NAO\s)PREVIDENCIARI/.test(modalidade) };
    } },
  // (Vitor, 30/10/2026, 4ª rodada, decisão 2) o recibo de adesão ao parcelamento do Simples Nacional (e o "Recibo de Alteração de Dívida" do mesmo parcelamento): FISCAL\<regime>\
  // PARCELAMENTOS, como as parcelas do DAS de parcelamento (o Simples não tem subpasta na árvore), nome original; o ano pela confirmação do SERPRO (a data da adesão)
  { tipo: 'PARCELAMENTO SIMPLES', setor: 'FISCAL', re: /^[\s\S]{0,600}RECIBO DE ADESAO AO PARCELAMENTO DO SIMPLES NACIONAL|^[\s\S]{0,400}PARCELAMENTO DO SIMPLES NACIONAL[\s\S]{0,600}RECIBO DE ALTERACAO DE DIVIDA/, fonte: 'parcelamento do Simples (Vitor, 30/10/2026)',
    campos: u => { const m = /AGENTE RECEPTOR SERPRO\s*\n?\s*EM (\d{2})\/(\d{2})\/(20\d{2})/.exec(u); return { ano: m && anoOk(+m[3]) ? +m[3] : null }; } },
  { tipo: 'FGTS', setor: 'FOLHA_SOCIETARIO', re: /GUIA DO FGTS DIGITAL|\bGFD\b - GUIA DO FGTS/, fonte: '04b',
    campos: u => { const c = camposDaGuia(u); const m = /(\d{2})\/(\d{4})\s*MENSAL/.exec(u) || /COMPETENCIA[\s\S]{0,300}?(\d{2})\/(20\d{2})/.exec(u); if (m) c.competencia = { mes: +m[1], ano: +m[2] }; return c; } },
  // ---- declarações (05a, 05b, 05c) ----
  // (07/11/2026, os NÃO IDENTIFICADOS) a DMED em PDF (o recibo de entrega e a "Declaração completa" impressa do programa da Receita): o mesmo destino do .DEC e do .REC
  // (FISCAL\<regime>\DMED\<ano-calendário>, nome original; Vitor, 29/10/2026). O CNPJ do declarante tem de ser o do cliente, e o exercício, o ano-calendário + 1
  { tipo: 'DMED', setor: 'FISCAL', re: /^[\s\S]{0,700}(DECLARACAO DE SERVICOS MEDICOS E DE SAUDE|RECEITA FEDERAL\s*\n?\s*DMED\s+20\d{2})[\s\S]{0,400}ANO-?CALENDARIO|^[\s\S]{0,300}ANO-?CALENDARIO[\s\S]{0,300}DECLARACAO DE SERVICOS MEDICOS E DE SAUDE/, fonte: 'DMED em PDF: o recibo e a declaração impressa (07/11/2026; o destino do .DEC, Vitor, 29/10/2026)',
    campos: u => {
      const a = /ANO-?CALENDARIO\s*:?\s*(20\d{2})/.exec(u), ex = /EXERCICIO\s*:?\s*(20\d{2})/.exec(u.slice(0, 600)) || /\bDMED\s+(20\d{2})\b/.exec(u.slice(0, 600));
      const d = /CNPJ DO DECLARANTE\s*:?\s*([A-Z\d]{2}\.?[A-Z\d]{3}\.?[A-Z\d]{3}\/?[A-Z\d]{4}-?\d{2})/.exec(u) || /\bDECLARANTE\s*:\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/.exec(u)
        || /\bDECLARANTE\b[\s\S]{0,120}?\bCNPJ\b[\s\S]{0,40}?([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/.exec(u.slice(0, 900));
      return { ano: a ? +a[1] : null, exercicio: ex ? +ex[1] : null, cnpj: d ? limparDocumento(d[1]) : null };
    } },
  { tipo: 'DEFIS', setor: 'FISCAL', re: /DECLARACAO DE INFORMACOES SOCIOECONOMICAS E FISCAIS|\bDEFIS\b/, fonte: '05a + 05 (DEFIS)',
    campos: u => ({ ano: anoCalendario(u), recibo: /RECIBO/.test(u.slice(0, 600)) }) },
  { tipo: 'DIRF', setor: 'FISCAL', re: /SISTEMA DIRF|\bDIRF\b|IMPOSTO SOBRE A RENDA RETIDO NA FONTE|FONTES PAGADORAS/, fonte: '05a/05b/05c/05e (DIRF)',
    campos: u => ({ ano: anoCalendario(u) || (m => m ? +m[1] : null)(/ANO-?CALENDARIO[\s\S]{0,80}?(20\d{2})/.exec(u)) }) },
  // (Vitor, 01/11/2026, decisão 14) o recibo da ECF do SPED com o "- ECF" na linha de baixo do título ("RECIBO DE ENTREGA DE ESCRITURAÇÃO FISCAL DIGITAL / Original /
  // Imposto de Renda de Pessoa Jurídica - ECF"): 16. ECF pelo ano-calendário, que é o FIM do período da escrituração ("21/02/2024 a 31/12/2024"), nunca a data da transmissão
  { tipo: 'ECF', setor: 'FISCAL', re: /RECIBO DE ENTREGA DE ESCRITURACAO FISCAL DIGITAL\s*\n[\s\S]{0,80}PESSOA JURIDICA - ECF\b/, fonte: 'recibo da ECF (Vitor, 01/11/2026); 05b/05c',
    campos: u => { const p = /\b\d{2}\/\d{2}\/(20\d{2})\s*A\s*\d{2}\/\d{2}\/(20\d{2})\b/.exec(u); return { ano: p && +p[1] === +p[2] && anoOk(+p[2]) ? +p[2] : null, recibo: true }; } },
  // (Vitor, 01/11/2026) o recibo da DCTF Mensal ("RECIBO DE ENTREGA DA DECLARAÇÃO DE DÉBITOS E CRÉDITOS TRIBUTÁRIOS FEDERAIS / DCTF MENSAL", "Mês/Ano: MAI 2022"): FISCAL\<regime>\DCTF\ANO
  { tipo: 'DCTF', setor: 'FISCAL', re: /^[\s\S]{0,600}DECLARACAO DE DEBITOS E CREDITOS TRIBUTARIOS FEDERAIS\s*\n\s*D ?C ?T ?F\s+MENSAL/, fonte: 'DCTF Mensal (Vitor, 01/11/2026)',
    campos: u => { const m = /MES\/ANO\s*:\s*([A-Z]{3})\s*(20\d{2})/.exec(u); const mes = m && mesDoNome(m[1]); return { competencia: mes ? { mes, ano: +m[2] } : null, recibo: /^[\s\S]{0,400}RECIBO DE ENTREGA/.test(u) }; } },
  { tipo: 'ECF', setor: 'FISCAL', re: /ESCRITURACAO CONTABIL FISCAL|\bECF\b.*RECIBO|RECIBO DE ENTREGA.*\bECF\b/, fonte: '05b/05c',
    campos: u => ({ ano: anoCalendario(u), recibo: /RECIBO/.test(u.slice(0, 600)) }) },
  // ---- livros fiscais (05d §1c) ----
  // (29/10/2026) o "Livro Fiscal de Saída/Entrada" do sistema do posto ("Exibindo: NFC-e | NF-e | Série-D | Reduções Z / Livro Fiscal de Saída <FANTASIA> 28/02/2026 a 01/02/2026", o período às vezes
  // com as datas invertidas): é o registro de saídas/entradas, na mesma pasta LIVROS FISCAIS\ANO
  { tipo: 'LIVRO_FISCAL', setor: 'FISCAL', re: /REGISTRO DE ENTRADAS|REGISTRO DE SAIDAS|REGISTRO DE APURACAO DO ICMS|APURACAO DO ICMS|RELATORIO DE APURACAO DE ICMS|^[\s\S]{0,200}\bLIVRO FISCAL DE (SAIDA|ENTRADA)\b/, fonte: '05d §1c',
    campos: u => ({ livro: /REGISTRO DE ENTRADAS|^[\s\S]{0,200}\bLIVRO FISCAL DE ENTRADA\b/.test(u) ? 'REGISTRO DE ENTRADAS' : /REGISTRO DE SAIDAS|^[\s\S]{0,200}\bLIVRO FISCAL DE SAIDA\b/.test(u) ? 'REGISTRO DE SAIDAS' : 'APURACAO ICMS', periodo: periodoEscrito(u) || periodoLivre(u) || periodoLivroInvertido(u) }) },
  // (Vitor, 29/10/2026, 3ª rodada, decisão 5) o livro do ISS da prefeitura ("Relatorio - NFSe.pdf": "Termo de Abertura … serviu para o REGISTRO DE NOTAS FISCAIS DE SERVIÇOS PRESTADOS,
  // NO PERÍODO DE 01/02/2026 À 28/02/2026, da empresa <razão> CNPJ/CPF: …"): o livro de saídas do ISS, na mesma pasta LIVROS FISCAIS\ANO, "MM-AAAA - REGISTRO DE SERVICOS PRESTADOS.pdf";
  // o cliente é o do CNPJ do termo (o 1º CNPJ do documento; os tomadores vêm depois)
  { tipo: 'LIVRO_FISCAL', setor: 'FISCAL', re: /^[\s\S]{0,800}SERVIU\s+PARA\s+O\s+REGISTRO\s+DE\s+NOTAS\s+FISCAIS\s+DE\s*SERVICOS\s+PRESTADOS/, fonte: 'livro do ISS da prefeitura (Vitor, 29/10/2026); 05d §1c',
    campos: u => ({ livro: 'REGISTRO DE SERVICOS PRESTADOS', periodo: periodoEscrito(u.slice(0, 1500)) }) },
  // (Vitor, 29/10/2026, 3ª rodada, decisão 8) o comprovante da opção pelo regime de apuração de receitas (Receita), a ficha cadastral das firmas e o termo de credenciamento para emitir
  // nota da prefeitura: SOCIETÁRIO\INSCRIÇÕES, nome original, como a inscrição estadual. A raiz do ano: o ano-calendário da opção; na prefeitura, a data do documento
  { tipo: 'OPCAO PELO REGIME', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,300}OPCAO PELO REGIME DE APURACAO DE RECEITAS[\s\S]{0,600}ANO-?CALENDARIO/, fonte: 'opção pelo regime de apuração (Vitor, 29/10/2026)',
    campos: u => { const a = /ANO-?CALENDARIO\s*:?\s*(20\d{2})/.exec(u); return { ano: a ? +a[1] : null }; } },
  { tipo: 'INSCRICAO MUNICIPAL', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,600}TERMO DE CREDENCIAMENTO (PARA EMISSAO DE NOTA FISCAL|PRESTADOR)|^[\s\S]{0,3000}FICHA CADASTRAL DAS FIRMAS DO MUNICIPIO/, fonte: 'ficha cadastral e credenciamento da prefeitura (Vitor, 29/10/2026)',
    campos: u => {
      const m = /(\d{2})\/(\d{2})\/(20\d{2})\s+\d{2}:\d{2}/.exec(u.slice(0, 600)) || /,\s*\d{1,2}\s+DE\s+(?:JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)\s+DE\s+()()(20\d{2})/.exec(u) || /INICIO ATIVIDADE:?\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u);
      return { ano: m && anoOk(+m[3]) ? +m[3] : null };
    } },
  // ---- documentos fiscais em PDF (05d §1) ----
  { tipo: 'NFC-e PDF', setor: 'FISCAL', re: /DANFE NFC-E|DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR|PORTALNFCE|\/NFCE\b|CONSUMIDOR NAO IDENTIFICADO/, fonte: '05d §1 (NFC-e em PDF)', campos: u => camposDeNota(u) },
  // o evento de cancelamento da NF-e em PDF (B10, 29/10/2026; "CANCELAMENTO DE NF-e / Não possui valor fiscal, simples representação do evento"): vai como as
  // notas canceladas, em <EMITIDOS|RECEBIDOS>\CANCELADAS, "DD-MM-AAAA - CANCELAMENTO NF-e <nº> - <emitente>.pdf", a data do evento e a chave do próprio PDF
  // (29/10/2026, 3ª rodada, decisão 7) o mesmo evento no outro modelo de impressão ("CANCELAMENTO DE NF-e / Não possui valor fiscal. Simples representação…", o código "110111Cancelamento"
  // na linha do evento; os "cancelamento.pdf" do Berizal): também
  { tipo: 'NF-e PDF', setor: 'FISCAL', re: /^[\s\S]{0,200}CANCELAMENTO DE NF-E\s*\n\s*NAO POSSUI VALOR FISCAL(?:[\s\S]{0,300}EVENTO DE CANCELAMENTO DE NF-E|[\s\S]{0,1500}\n\s*110111\s*CANCELAMENTO)/, fonte: 'evento de cancelamento de NF-e em PDF (29/10/2026; destino das canceladas, 05d §1)', campos: u => Object.assign(camposDeNota(u), { cancelada: true }) },
  // (01/11/2026) e o mesmo evento impresso pela consulta do Portal da NF-e ("Cancelamento / Orgão Recepção do Evento / … / Id do Evento ID110111…", os
  // "Evento cancelamento NF 241.pdf" da 443): também, pela chave e pela data do evento
  { tipo: 'NF-e PDF', setor: 'FISCAL', re: /^\s*CANCELAMENTO\s*\n\s*ORGAO RECEPCAO DO EVENTO\b[\s\S]{0,600}\bID110111\d{6}[A-Z\d]{12}\d{26}/, fonte: 'evento de cancelamento de NF-e em PDF, consulta do Portal da NF-e (01/11/2026; destino das canceladas, 05d §1)', campos: u => Object.assign(camposDeNota(u), { cancelada: true }) },
  // (Vitor, 29/10/2026, 3ª rodada, decisão 7) a carta de correção da NF-e em PDF ("CARTA DE CORREÇÃO ELETRÔNICA / Não possui valor fiscal…", o evento 110110): junto das canceladas, em
  // <EMITIDOS|RECEBIDOS>\CANCELADAS (o lado pelo emitente da chave), com o nome original
  { tipo: 'NF-e PDF', setor: 'FISCAL', re: /^[\s\S]{0,200}CARTA DE CORRECAO ELETRONICA\s*\n\s*NAO POSSUI VALOR FISCAL[\s\S]{0,1500}\n\s*110110\s*CARTA DE CORRECAO/, fonte: 'carta de correção de NF-e em PDF (Vitor, 29/10/2026); destino das canceladas, 05d §1', campos: u => Object.assign(camposDeNota(u), { cancelada: false, cartaCorrecao: true }) },
  // (Vitor, 29/10/2026, 3ª rodada, decisão 6) o cancelamento de NF-e no modelo "Chave de Acesso - NF-e / Cancelamento de NF-e" (os 34 da Fito, "00009736001-<destinatário>.pdf" na pasta
  // NF-e SAIDA): EMITIDOS\CANCELADAS, nome original; o cliente pelo emitente da chave (decidirCancelamentoModeloChave)
  { tipo: 'NF-e PDF', setor: 'FISCAL', re: /^\s*CHAVE DE ACESSO - NF-E\s*\n\s*CANCELAMENTO DE NF-E\s*\n\s*CHAVE DE ACESSO\s+CANCELAMENTO - NF-E/, fonte: 'cancelamento de NF-e, modelo "Chave de Acesso - NF-e" (Vitor, 29/10/2026)', campos: u => Object.assign(camposDeNota(u), { cancelada: true, modeloChaveDeAcesso: true }) },
  { tipo: 'NF-e PDF', setor: 'FISCAL', re: /^(?![\s\S]{0,800}DENUNCIA ESPONTANEA)[\s\S]*?(\bDANFE\b|DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRONICA)/, fonte: '05d §1 (a denúncia espontânea à SEFAZ cita a DANFE, mas não é nota; 29/10/2026)', campos: u => camposDeNota(u) },
  { tipo: 'CT-e PDF', setor: 'FISCAL', re: /\bDACTE\b|DOCUMENTO AUXILIAR DO CONHECIMENTO DE TRANSPORTE/, fonte: '05d §1', campos: u => camposDeNota(u) },
  { tipo: 'NFS-e PDF', setor: 'FISCAL', re: /^[\s\S]{0,100}NUMERO DA NOTA\s*\n\s*\d{1,9}\s*\n\s*\d{2}\/\d{2}\/20\d{2}\s*\n\s*DATA DA EMISSAO[\s\S]{0,600}PRESTADOR DE SERVICOS[\s\S]{0,1500}TOMADOR DE SERVICOS|\bDANFSE\b|^\s*DANFSE\s*V\d|DOCUMENTO\s*AUXILIAR\s*DA\s*NFS-E|^\s*IDENTIFICACAO DA NFS-E|^(?![\s\S]{0,1200}(TERMO DE CANCELAMENTO|INSTRUCAO NORMATIVA|\bNFTS\b))(?=[\s\S]*\bTOMADOR)[\s\S]*?(NOTA FISCAL DE SERVICOS? ELETRONICA|\bNFS-E\b)/, fonte: '05d §1 (NFS-e; o título solto só vale com TOMADOR no texto: o termo de credenciamento, a senha, o e-mail e a fatura que citam "NFS-e" não são nota, 29/10/2026)', campos: u => camposDeNfse(u) },
  // relatório mensal de notas (05d §1: emitidas em EMITIDOS\RELATÓRIO MENSAL\[ANO]; recebidas em RECEBIDOS\RELATÓRIO MENSAL)
  // 27/10/2026 (os relatórios dos sistemas dos clientes na migração): o GDOOR ("NF-e, NFC-e e SAT (Resumo)", "Relatório de
  // Compras"), o "Notas fiscais emitidas/sintético" e o "Mapa Resumo" (Intervalo colado), o "NFCe / Mês: 2 Ano: 2026"
  { tipo: 'RELATORIO DE NOTAS', setor: 'FISCAL', re: /^[\s\S]{0,300}(NOTAS DE (ENTRADA|SAIDA) POR PERIODO|NOTAS FISCAIS (DE )?(SAIDA|ENTRADA|CONSUMIDOR ELETRONICA)|NOTAS FISCAIS (EMITIDAS|SINTETICO)|NOTAS FISCAIS\s*\n[^\n]{3,100}\n\s*EMITIDOS EM:?\s*\d{2}\/\d{2}\/20\d{2}\s*(A|ATE)\s*\d{2}\/|RELATORIO NFC?E \((?:55|65)\)|RELACAO DE NFC?-?E\s*-\s*\d{2}\/\d{2}\/20\d{2}\s*A\s*\d{2}\/|RELATORIO DE CUPOM|RELATORIO (MENSAL )?DE NOTAS (FISCAIS )?(EMITIDAS|RECEBIDAS)|NF-E, NFC-E E SAT \(RESUMO\)|RELATORIO DE COMPRAS|RELATORIO DE NOTAS DE COMPRA|^\s*MAPA RESUMO\s*\n\s*INTERVALO|\n\s*NFC?E\s*\n\s*MES:\s*\d{1,2}\s*ANO:\s*20\d{2}|RELATORIO DE VENDAS ?- ?NFC-?E|RELATORIO DE VENDAS POR PERIODO \[DADOS DA PISTA\]\s*\n?\s*\[PONTO DE VENDA: NFCE\])/, fonte: '05d §1 (Relatório Mensal de Notas Emitidas/Recebidas; o relatório de vendas das NFC-e, 28/10/2026)',
    // modelo: o relatório do emissor é um por modelo no mesmo mês ("Relatório NFe (55)" e "Relatório NFCe (65)", 01/11/2026): o modelo vai no nome, para um não virar "(1)" do outro
    campos: u => ({ modelo: /^[\s\S]{0,300}RELATORIO NFE \(55\)/.test(u) ? 'NF-e' : /^[\s\S]{0,300}(RELATORIO NFCE \(65\)|RELACAO DE NFC-?E\s*-)/.test(u) ? 'NFC-e' : null,
      recebidas: /^[\s\S]{0,300}(NOTAS DE ENTRADA POR PERIODO|NOTAS FISCAIS (DE )?ENTRADA|NOTAS (FISCAIS )?RECEBIDAS|RELATORIO DE COMPRAS|RELATORIO DE NOTAS DE COMPRA)/.test(u), periodo: periodoEscrito(u) || periodoDoRelatorio(u) || periodoLivre(u.slice(0, 1500)) || periodoPelasDatas(u) || periodoPelasDatas(u, true) }) },
  // o relatório de vendas do posto (Vitor, 28/10/2026, decisão 4; o Sagaline "Relatório de Vendas por Período / Período: 01/06/2026-30/06/2026"
  // e o WebPosto "Vendas por Período / Data Inicial: … / Data Final: …"): FISCAL\<regime>\03. DOCUMENTOS FISCAIS\EMITIDOS\RELATÓRIO MENSAL\ANO.
  // O "RELATORIO DE VENDAS POR PERIODO [DADOS DA PISTA]" das NFC-e continua sendo o relatório de notas (acima)
  { tipo: 'RELATORIO DE VENDAS', setor: 'FISCAL', re: /^[\s\S]{0,40}(RELATORIO DE VENDAS POR PERIODO\s*\n\s*PERIODO:|VENDAS POR PERIODO\s*\n[^\n]{3,80}\n\s*DATA INICIAL:)/, fonte: 'relatório de vendas do posto (Vitor, 28/10/2026)',
    campos: u => ({ periodo: periodoEscrito(u) || periodoLivre(u.slice(0, 1500)) }) },
  // ---- folha e societário (04b) ----
  { tipo: 'CARTAO CNPJ', setor: 'FOLHA_SOCIETARIO', re: /^(?![\s\S]*JUNTA COMERCIAL[\s\S]{0,600}CERTIFICO (O )?(REGISTRO|ARQUIVAMENTO))(?![\s\S]{0,800}TERMO DE CREDENCIAMENTO)[\s\S]{0,800}COMPROVANTE DE INSCRICAO E DE SITUACAO\s+CADASTRAL/, fonte: '04b (Documentos Constitutivos)', campos: () => ({}) },
  // a inscrição estadual (Vitor, 27/10/2026): SOCIETÁRIO\INSCRIÇÕES\, sem pasta de ano, nome original; o comprovante da SEFAZ/MG e a
  // consulta do Cadastro Centralizado de Contribuintes (SVRS); a raiz do ano é a da emissão (a data com a hora)
  { tipo: 'INSCRICAO ESTADUAL', setor: 'FOLHA_SOCIETARIO', re: /COMPROVANTE DE INSCRICAO ESTADUAL|INFORMACAO DA IE COMO DESTINATARIO|CADASTRO CENTRALIZADO DE CONTRIBUINTE/, fonte: 'inscrição estadual (Vitor, 27/10/2026)',
    campos: u => { const m = /(\d{2})\/(\d{2})\/(20\d{2})\s*\d{2}:\d{2}/.exec(u); return { ano: m ? +m[3] : null }; } },
  // (Vitor, 27/10/2026) com o requerimento da Junta na 1ª página, o título só vem depois: vale o carimbo de registro/arquivamento;
  // a raiz do ano é a do registro (o carimbo), senão a data do nome do arquivo, senão a pasta de origem
  { tipo: 'DOC CONSTITUTIVO', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,600}(CONTRATO SOCIAL|ALTERACAO CONTRATUAL|ATO CONSTITUTIVO|ESTATUTO SOCIAL|ATA DA? (ASSEMBLEIA|REUNIAO))|JUNTA COMERCIAL[\s\S]{0,300}CERTIFICO (O )?(REGISTRO|ARQUIVAMENTO)\b/, fonte: '04b (Documentos Constitutivos)',
    campos: u => { const m = /CERTIFICO (?:O )?(?:REGISTRO|ARQUIVAMENTO)[^\n]{0,40}?\bEM:?\s*\d{2}\/\d{2}\/(20\d{2})/.exec(u); return { ano: m ? +m[1] : null }; } },
  // (22/12/2026, os NÃO IDENTIFICADOS) a TELA "CDT emitida" do site da Fazenda de Minas, que o robô das certidões salvou no lugar da certidão (110 de 27/11 a 05/12):
  // não é a certidão, e o que fica direto em CERTIDÕES\ESTADUAL aparece para o cliente na Área; vai para a subpasta TELAS DA CDT, com o nome original
  { tipo: 'CERTIDAO', setor: 'FOLHA_SOCIETARIO', re: /^(?=[\s\S]*\bCDT EMITIDA\b)(?=[\s\S]*\bBAIXAR CERTIDAO\b)(?=[\s\S]*DATA DE VALIDADE)/, fonte: 'a tela da CDT de Minas (22/12/2026)',
    campos: u => ({ orgao: 'ESTADUAL', data: dataDaCertidao(u), telaDaCdt: true }) },
  // a certidão de falência e concordata do TJ (Vitor, 27/10/2026): CERTIDÕES\JUDICIAL
  // (01/11/2026) e a "CERTIDÃO DE QUITAÇÃO PLENA" da Prefeitura de Belo Horizonte (a CND municipal de lá)
  { tipo: 'CERTIDAO', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,800}(CERTIDAO (NEGATIVA|POSITIVA|CONJUNTA|DE REGULARIDADE|DE DEBITOS|DE QUITACAO PLENA)|CERTIFICADO\s+DE\s+REGULARIDADE\s+DO\s+FGTS|CERTIDAO CIVEL DE FALENCIA|FALENCIA E CONCORDATA)/, fonte: '04b (Certidões)',
    campos: u => ({ orgao: /FALENCIA|CONCORDATA/.test(u.slice(0, 800)) ? 'JUDICIAL' : /FGTS|CAIXA ECONOMICA/.test(u) ? 'FGTS' : /TRABALHISTA|\bCNDT\b|JUSTICA DO TRABALHO/.test(u) ? 'TRABALHISTA' : /RECEITA FEDERAL|PROCURADORIA-GERAL DA FAZENDA|DIVIDA ATIVA DA UNIAO|TRIBUTOS FEDERAIS/.test(u) ? 'FEDERAL' : /PREFEITURA|MUNICIPIO DE|MUNICIPAL/.test(u) ? 'MUNICIPAL' : /ESTADO D[EO]|SECRETARIA DE ESTADO|FAZENDA ESTADUAL|SEFAZ/.test(u) ? 'ESTADUAL' : null,
      data: dataDaCertidao(u) }) },
  // documentos POR FUNCIONÁRIO (Vitor, 23/10/2026): <cliente>\DEPARTAMENTO PESSOAL\FUNCIONÁRIOS\<NOME>\<tipo> <data>.pdf
  { tipo: 'DP FUNCIONARIO', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,800}(ATESTADO DE SAUDE OCUPACIONAL|TERMO DE RESCISAO DO CONTRATO DE TRABALHO|AVISO DE FERIAS|RECIBO DE FERIAS|AVISO PREVIO|CONTRATO (INDIVIDUAL )?DE TRABALHO|CONTRATO DE EXPERIENCIA|FICHA DE REGISTRO DE EMPREGADO)/, fonte: 'DP por funcionário (Vitor, 23/10/2026)',
    campos: u => camposDoFuncionario(u) },
  // 27/10/2026 (Vitor, os exemplos do DP): o holerite "Demonstrativo de Pagamento de Salário" (o "Ref.:10/2026" é a competência)
  { tipo: 'FOLHA', setor: 'FOLHA_SOCIETARIO', re: /^[\s\S]{0,800}(FOLHA DE PAGAMENTO|RECIBO DE PAGAMENTO DE SALARIO|DEMONSTRATIVO DE PAGAMENTO DE SALARIO|HOLERITE|RECIBO DE FERIAS|RECIBO DE 13|RESUMO DA FOLHA)/, fonte: '04b (Folha)',
    campos: u => ({ competencia: competenciaSolta(linhaApos(u, /COMPETENCIA|REFERENCIA|MES\/ANO|PERIODO|\bREF\.?:/, 120)) || competenciaSolta(u.slice(0, 800)) }) },
  // ---- contábil (04; Dicionário §6.1) ----
  { tipo: 'BALANCETE', setor: 'CONTABIL', re: /^[\s\S]{0,800}((?<!DT\.\s?)BALANCETE|ESCRITURACAO CONTABIL DIGITAL|\bECD\b|BALANCO PATRIMONIAL)/, fonte: '04 (Balancete e ECD)',
    campos: u => { const p = periodoEscrito(u) || periodoLivre(u); const a = /(?:EXERCICIO|ANO)[^0-9]{0,15}(20\d{2})/.exec(u.slice(0, 1500)); return { ano: p ? p.ate.ano : a ? +a[1] : null }; } },
  { tipo: 'RELATORIO LJ', setor: 'CONTABIL', re: /RELATORIO PERIODICO \(SALDO\/EXTRATO\)|RELACAO DE TITULOS (PAGOS|RECEBIDOS)/, fonte: '04 (Relatório LJ Sistemas)',
    campos: u => { const p = periodoEscrito(u) || periodoLivre(u); return { competencia: p ? { mes: p.ate.mes, ano: p.ate.ano } : null, sufixo: /TITULOS PAGOS/.test(u) ? ' - TITULOS PAGOS' : /TITULOS RECEBIDOS/.test(u) ? ' - TITULOS RECEBIDOS' : '' }; } },
  { tipo: 'INFORME DE RENDIMENTOS', setor: 'CONTABIL', re: /INFORME DE RENDIMENTOS|COMPROVANTE DE RENDIMENTOS|FONTE PAGADORA[\s\S]{0,400}BENEFICIARI[AO] DOS RENDIMENTOS/, fonte: 'Dicionário §6.2; 04 (Informe de Rendimentos)',
    campos: u => {
      const a = /ANO[- ]?CALENDARIO[^0-9]{0,20}(20\d{2})/.exec(u) || /EXERCICIO[^0-9]{0,20}(20\d{2})/.exec(u);
      let ano = a ? (/EXERCICIO/.test(a[0]) ? +a[1] - 1 : +a[1]) : null;
      // informe trimestral (Vitor, 23/10/2026: o Nubank da LC FLORESTAL, "Terceiro trimestre 2026"): o período vai no nome
      let trimestre = null;
      if (!ano) { const t = /\b(PRIMEIRO|SEGUNDO|TERCEIRO|QUARTO|[1-4]\s*[O°º]?)\s*TRIMESTRE\s*(?:DE\s*)?(20\d{2})/.exec(u.slice(0, 1500)); if (t) { trimestre = { PRIMEIRO: 1, SEGUNDO: 2, TERCEIRO: 3, QUARTO: 4 }[t[1]] || +t[1][0]; ano = +t[2]; } }
      // o demonstrativo trimestral do BB (29/12/2026: "EXTRATO IRPJ BB 1º TRIMESTRE 2026 …"): os três meses escritos e o "Saldo em 31.03.2026"; sem o saldo, o último trimestre
      // desses meses já fechado na data da emissão ("G335… 14/04/2026 13:08:15")
      if (!ano && /DADOS TRIMESTRAIS/.test(u)) {
        const q = [/JANEIRO\b/, /ABRIL\b/, /JULHO\b/, /OUTUBRO\b/].map((r, i) => (r.test(u) ? i + 1 : 0)).filter(Boolean);
        const s = /SALDO EM \d{2}\.(\d{2})\.(20\d{2})/.exec(u), e = /\bG\d{15,20}\s+\d{2}\/(\d{2})\/(20\d{2})/.exec(u);
        if (q.length === 1 && s && +s[1] === q[0] * 3) { trimestre = q[0]; ano = +s[2]; }
        else if (q.length === 1 && !s && e) { trimestre = q[0]; ano = +e[1] > q[0] * 3 ? +e[2] : +e[2] - 1; }
      }
      const fonte = (/FONTE PAGADORA[\s\S]{0,160}?NOME(?: EMPRESARIAL)?\s*:?\s*[—-]?\s*\|?\s*\[?([A-Z0-9&. /-]{4,})/.exec(u) || [])[1];
      return { ano, trimestre, fonte: fonte ? fonte.trim() : null };
    } },
  { tipo: 'OPERACAO DE CREDITO', setor: 'CONTABIL', re: /^(?![\s\S]{0,200}EXTRATO DE CONTA CORRENTE)[\s\S]{0,1500}(EXTRATO DE (EMPRESTIMOS?|OPERACAO DE CREDITO)|EVOLUCAO CONTRATUAL|CONTRATO DE (EMPRESTIMO|FINANCIAMENTO)|CEDULA DE CREDITO BANCARIO|DADOS DA CONTRATACAO|GIRO PRONAMPE)/, fonte: '04 (Op. Crédito)', campos: () => ({}) },
  // (Vitor, 02/11/2026, 6ª rodada, decisão 4) os relatórios da Rede em PDF ("rede Consolidado por modalidade", o de vendas; "rede Consolidado por banco, bandeira e modalidade",
  // o "Relatório de recebimentos"): maquininha, como a planilha da Rede (EXTRATOS\ANO\MÊS\MAQUININHAS\REDE); antes o de recebimentos ia para RECEBIMENTO DE CLIENTES e o de
  // vendas com o título mal lido pelo OCR ficava em NÃO IDENTIFICADOS
  { tipo: 'MAQUININHAS', setor: 'CONTABIL', re: /^\s*REDE\s*\n?\s*CONSOLIDADO POR (MODALIDADE|BANCO)/, fonte: 'Dicionário §6.1; 04 (Maquininhas; a Rede em PDF, Vitor, 02/11/2026)', campos: u => camposDeExtrato(u) },
  { tipo: 'RECEBIMENTO DE CLIENTES', setor: 'CONTABIL', re: TITULOS_POR_PERIODO_SICOOB, fonte: 'Dicionário §6.1 (Títulos por Período do Sicoob, 22/12/2026)', campos: u => camposDosTitulosPorPeriodo(u) },
  // (29/12/2026, o dono: "tem muita coisa que era para estar salva como extrato de maquininha") o "Relatório de pagamentos" da InfinitePay ("report_AAAAMMDD_….pdf"): os
  // depósitos das vendas do cartão, com o "Infinite ID" e o NuLiquid
  { tipo: 'MAQUININHAS', setor: 'CONTABIL', re: /^(?=[\s\S]{0,300}RELATORIO DE PAGAMENTOS)(?=[\s\S]{0,3000}(?:INFINITE ID|INFINITEPAY))(?=[\s\S]{0,3000}(?:NULIQUID|MAQUININHA))/, fonte: 'Dicionário §6.1; 04 (Maquininhas; a InfinitePay em PDF, 29/12/2026)', campos: u => camposDeExtrato(u) },
  { tipo: 'RECEBIMENTO DE CLIENTES', setor: 'CONTABIL', re: /RELATORIO DE RECEBIMENTOS|TITULOS LIQUIDADOS|TITULOS BAIXADOS|TITULOS PAGOS POR CONTA CREDITO|RELATORIO DE COBRANCA|CREDITOS? DE LIQUIDACAO|CRED\.? LIQUIDACAO/, fonte: 'Dicionário §6.1', campos: u => camposDeExtrato(u) },
  // os recebíveis de maquininha em PDF (Vitor, 29/10/2026, 3ª rodada, decisão 13; o layout no LAYOUTS diz a operadora): CONTÁBIL\EXTRATOS\ANO\MÊS\MAQUININHAS\<OPERADORA>, como os outros;
  // o mês pelo "Período:" (Getnet) ou pela "Data de pagamento: dd/mm/aaaa à dd/mm/aaaa" (Cielo)
  { tipo: 'MAQUININHAS', setor: 'CONTABIL', re: /^\s*O QUE VENDI - DETALHAMENTO DAS VENDAS|^\s*RECEBIVEIS RESUMO\s*DATA DE PAGAMENTO|^\s*LISTA DE LANCAMENTOS\s*\n\s*TOTALIZADOR\s*\n\s*FILTROS:\s*\n\s*DATA DE PAGAMENTO:/m, fonte: 'Dicionário §6.1; 04 (Maquininhas; os recebíveis em PDF, Vitor, 29/10/2026)',
    campos: u => {
      const m = /DATA DE PAGAMENTO:?\s*(\d{2})\/(\d{2})\/(20\d{2})\s*(?:A|ATE)\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u.slice(0, 1500));
      if (!m) return camposDeExtrato(u);
      const p = { de: { dia: +m[1], mes: +m[2], ano: +m[3] }, ate: { dia: +m[4], mes: +m[5], ano: +m[6] } };
      if (p.de.mes < 1 || p.de.mes > 12 || p.ate.mes < 1 || p.ate.mes > 12 || !anoOk(p.ate.ano)) return camposDeExtrato(u);
      return { periodo: p, competencia: { mes: p.ate.mes, ano: p.ate.ano }, variosMeses: p.de.mes !== p.ate.mes || p.de.ano !== p.ate.ano };
    } },
  { tipo: 'MAQUININHAS', setor: 'CONTABIL', re: /^[\s\S]{0,300}FILTROS SELECIONADOS[\s\S]{0,200}QUANTIDADE DE VENDAS|RELATORIO DE VENDAS(?! ?- ?NFC-?E| POR PERIODO| ?- ?PRODUTO)|LISTA DE VENDAS|EXTRATO DE VENDAS|EXTRATO DE LIQUIDACAO|EXTRATO DE RECEBIVEIS|RESUMO DE VENDAS|VENDAS POR BANDEIRA|CONCILIACAO DE (VENDAS|RECEBIVEIS)|RELATORIO DE CONCILIACAO/, fonte: 'Dicionário §6.1', campos: u => camposDeExtrato(u) },
  // (28/12/2026) o extrato da conta no SISBB ("Data Movim. Dep. Origem Histórico … Saldo Anterior") com um OUROCAP entre os lançamentos ia para APLICAÇÕES
  { tipo: 'EXTRATO', setor: 'CONTABIL', re: /^\s*SISBB\b[\s\S]{0,250}\bAGENCIA\b[\s\S]{0,60}\bCONTA\b[\s\S]{0,250}\bHISTORICO\b[\s\S]{0,120}\bSALDO ANTERIOR\b/, fonte: 'Dicionário §6.1; 04 (Bancários; o SISBB, 28/12/2026)', campos: camposDoSisbb },
  { tipo: 'APLICACOES', setor: 'CONTABIL', re: /^[\s\S]{0,300}RESUMO DO MES - [A-Z]+\/\d{4}\s*\n\s*SALDO BRUTO EM[\s\S]{0,200}APLICACOES NO MES|EXTRATO DE APLICAC|EXTRATO DE INVESTIMENTO|EXTRATO INVESTIMENTOS FINANCEIROS|EXTRATO DE FUNDOS|POSICAO DE INVESTIMENTO|^[\s\S]{0,300}RENDIMENTOS DE APLICAC|INVESTIMENTOS BRADESCO|TOTAL APLICADO|^[\s\S]{0,150}RENDE FACIL|^[\s\S]{0,600}(OUROCAP|BRASILCAP|TITULO DE CAPITALIZACAO)/, fonte: 'Dicionário §6.1; 04 (capitalização)', campos: u => camposDeExtrato(u) },
  // os layouts de aplicação dos NÃO IDENTIFICADOS (28/10/2026): o fundo do BB ("EXTRATOS - INVESTIMENTOS FUNDOS", "EXTRATO UNIFICADO
  // DE FUNDOS"), o Rende Fácil ("EXTRATO DETALHADO POR APLICACAO", "RESUMO DO DIA* / SALDO BRUTO EM") e o RDC do Sicoob ("EXTRATO DE
  // APROPRIACAO DIARIA")
  { tipo: 'APLICACOES', setor: 'CONTABIL', re: /^[\s\S]{0,200}EXTRATOS? - INVESTIMENTOS FUNDOS|EXTRATO UNIFICADO DE FUNDOS|^[\s\S]{0,100}EXTRATO DETALHADO POR APLICACAO|^[\s\S]{0,100}RESUMO DO DIA\*?\s*\n\s*SALDO BRUTO EM|EXTRATO DE APROPRIACAO DIARIA/, fonte: 'Dicionário §6.1; 04 (Aplicações; os layouts de 28/10/2026)', campos: u => camposDeExtrato(u) },
  // (25/11/2026) e o comprovante do aplicativo do BB: "Entre contas correntes BB" / "TED", a autenticação G…, a data e hora e "Debitado" (o mesmo de COMPROVANTE_APP_BB)
  { tipo: 'COMPROVANTE', setor: 'CONTABIL', re: /COMPROVANTE\s+(DE\s+)?(PAGAMENTO|TRANSFERENCIA|PIX|AGENDAMENTO|TITULOS|OPERACAO|TRANSACAO)|PIX (ENVIADO|REALIZADO)\s*\n.*COMPROVANTE|^\s*[A-Z][A-Z .\/-]{1,40}\n\s*G\d{10,}\s*\n\s*\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}\s*\n\s*DEBITADO\s*\n|AVISO DE LANCAMENTO NAO E VALIDO COMO COMPROVANTE/, fonte: 'Dicionário §6.1 e §6.1.1', campos: u => camposDeComprovante(u) },
  { tipo: 'FATURA CARTAO', setor: 'CONTABIL', re: /FATURA DO CARTAO|EXTRATO DE CARTAO DE CREDITO|FATURA MASTERCARD|FATURA VISA|RESUMO DA FATURA/, fonte: '04 (fatura de cartão → fallback extrato avulso)',
    campos: u => ({ competencia: competenciaSolta(linhaApos(u, /VENCIMENTO/, 60)) || (dataBr(linhaApos(u, /VENCIMENTO/, 60)) ? (d => ({ mes: +d.slice(3, 5), ano: +d.slice(6) }))(dataBr(linhaApos(u, /VENCIMENTO/, 60))) : null) }) },
  // o boleto (ficha de compensação) que o cliente paga (27/10/2026): 04, Pag. Fornecedores — Fatura (decidirBoleto)
  { tipo: 'BOLETO FORNECEDOR', setor: 'CONTABIL', re: /^(?=[\s\S]*(BENEFICIARIO|CEDENTE))(?=[\s\S]*(PAGADOR|SACADO))(?![\s\S]*SALDO ANTERIOR)[\s\S]*\d{5}\.\d{5}\s+\d{5}\.\d{6}\s+\d{5}\.\d{6}\s+\d\s+\d{14}(?!\d)/, fonte: '04 (Pag. Fornecedores — Fatura)', campos: u => camposDoBoleto(u) },
  { tipo: 'EXTRATO', setor: 'CONTABIL', re: /^[\s\S]{0,400}INSTITUICAO: [^\n,]{2,40}, AGENCIA: [\d-]+, CONTA: [\d.-]+|EXTRATO EXPORTADO NO DIA|^[\s\S]{0,200}APLICATIVO SANTANDER EMPRESAS[\s\S]{0,300}PERIODOS?:|EXTRATO (DE |DA )?(CONTA|C\/C|MENSAL|CONSOLIDADO|FINANCEIRO|POR PERIODO|BANCARIO)|EXTRATOMENSAL|EXTRATO HISTORICO|EXTRATO DE: AG|EXTRATO CONTA CORRENTE|RELATORIO DE MOVIMENTACOES|SALDO FINAL DO PERIODO|SALDO ANTERIOR[\s\S]{0,4000}SALDO/, fonte: 'Dicionário §6.1; 04 (Bancários)', campos: u => camposDeExtrato(u) },
  // os layouts de extrato dos NÃO IDENTIFICADOS (28/10/2026): o BB "CLIENTE - CONTA ATUAL / … / PERIODO DO EXTRATO", a Caixa "EXTRATO /
  // LANCAMENTOS DE 01/01/2025 A 31/01/2025", o BTG "CONTA CORRENTE - PJ / PDF GERADO EM", o Santander "INTERNET BANKING EMPRESARIAL /
  // <titular>AGENCIA: … CONTA: …", o Itaú do aplicativo "NOME / … / AGENCIA/CONTA / 5237 - 99801-7" e o Sicredi "SALDO TOTALLIMITE DA CONTA"
  { tipo: 'EXTRATO', setor: 'CONTABIL', re: /^[\s\S]{0,300}\n\s*CLIENTE - CONTA ATUAL\s*\n|(?:^|\n)\s*EXTRATO\s*\n\s*LANCAMENTOS DE \d{2}\/\d{2}\/\d{4} A \d{2}\/|^\s*CONTA CORRENTE - PJ\s*\n\s*PDF GERADO EM:|^\s*INTERNET BANKING EMPRESARIAL\s*\n[^\n]*AGENCIA: \d{4} CONTA: \d{6,}|^\s*NOME\s*\n[^\n]+\n\s*AGENCIA\/CONTA\s*\n\s*\d{4} - \d{4,7}-\d|SALDO TOTAL\s*LIMITE DA CONTA[\s\S]{0,300}LANCAMENTOS DO PERIODO/, fonte: 'Dicionário §6.1; 04 (Bancários; os layouts de 28/10/2026)', campos: u => camposDeExtrato(u) },
];

/**
 * O documento por funcionário: o tipo (ASO, Rescisão, Férias, Aviso prévio, Contrato, Admissão), o nome do funcionário
 * (o nome que vem antes do CPF, depois do rótulo Funcionário/Empregado/Trabalhador/Colaborador) e a data do documento.
 */
function camposDoFuncionario(u) {
  const doc = /ATESTADO DE SAUDE OCUPACIONAL/.test(u) ? 'ASO' : /TERMO DE RESCISAO/.test(u) ? 'Rescisão' : /AVISO DE FERIAS|RECIBO DE FERIAS/.test(u) ? 'Férias'
    : /AVISO PREVIO/.test(u) ? 'Aviso prévio' : /CONTRATO (INDIVIDUAL )?DE TRABALHO|CONTRATO DE EXPERIENCIA/.test(u) ? 'Contrato' : 'Admissão';
  // o aviso de férias do sistema do DP (27/10/2026): "Funcionário:CTPS/Série/UF:\nELIECIO SOARES DA COSTA//MG", sem o CPF
  const m = /\b(?:FUNCIONARIO|EMPREGADO|TRABALHADOR|COLABORADOR)\b[^\n]{0,60}\n?\s*([A-Z][A-Z ]{4,80}?)\s+(?:CPF:?\s*)?\d{3}\.\d{3}\.\d{3}-\d{2}/.exec(u)
    || /\bFUNCIONARIO:\s*CTPS\/SERIE\/UF:?\s*\n\s*([A-Z][A-Z ]{4,80}?)\s*\/\//.exec(u);
  let nome = m ? m[1].replace(/\s+/g, ' ').trim() : null;
  if (nome && (nome.split(' ').length < 2 || /\b(CPF|DATA|NASC|NOME|FUNCAO|SETOR)\b/.test(nome))) nome = null;
  const dataApos = re => { const i = u.search(re); if (i < 0) return null; const d = /(\d{2})\/(\d{2})\/(20\d{2})/.exec(u.slice(i, i + 400)); return d ? d[1] + '/' + d[2] + '/' + d[3] : null; };
  const data = doc === 'ASO' ? dataApos(/EXAMES? COMPLEMENTARES|NOME DO EXAME/) || dataApos(/\bDATA:/)
    : doc === 'Rescisão' ? dataApos(/DATA DE AFASTAMENTO/)
    : doc === 'Férias' ? dataApos(/PERIODO DE (GOZO|FERIAS)|PERIODO A SER GOZADO|INICIO D[AE]S? FERIAS/)
    : doc === 'Aviso prévio' ? dataApos(/DATA DO AVISO|AVISO EM|EM\s+\d{2}\/\d{2}\/20\d{2}/)
    : dataApos(/DATA DE ADMISSAO|ADMITIDO EM|ADMISSAO:/);
  return { doc, nome, data };
}

/**
 * A data de emissão da certidão (04b: [DATA] = a emissão, nunca a validade). 27/10/2026, as certidões da migração que caíam
 * em COMPETENCIA_AUSENTE: a trabalhista diz "Expedição:", a estadual de MG "Data de emissão" (na linha de baixo), a municipal
 * de Taiobeiras só por extenso no fim ("Prefeitura Municipal de Taiobeiras, Segunda-feira, 2 de Março de 2026") e o CRF do
 * FGTS só a validade ("Validade:22/09/2022 a 21/10/2022": o certificado é emitido no 1º dia dela).
 */
/** O órgão e o vencimento no nome da certidão ("CND - MUNICIPAL - Venc. 28.02.2027.pdf") → { orgao, data: 'dd-mm-aaaa' } ou null. */
function vencimentoNoNomeDaCnd(nome) {
  const m = /^(?:\d+\s*-?\s*)?CND\s*-\s*(MUNICIPAL|ESTADUAL|FEDERAL|UNIAO|TRABALHISTA|FGTS)\s*-\s*VENC(?:IMENTO|\.)?\s*(\d{2})[.\-\/](\d{2})[.\-\/](20\d{2})$/.exec(norm(String(nome || '').replace(/\.pdf$/i, '')).trim());
  if (!m || +m[2] < 1 || +m[2] > 31 || +m[3] < 1 || +m[3] > 12) return null;
  return { orgao: m[1] === 'UNIAO' ? 'FEDERAL' : m[1], data: m[2] + '-' + m[3] + '-' + m[4] };
}
function dataDaCertidao(u) {
  // (01/11/2026) e o "Emissão em: 04/07/2023" da certidão de quitação de Belo Horizonte
  const d = dataBr(linhaApos(u, /EMITIDA (AS|EM)|DATA DA EMISSAO|DATA DE EMISSAO|EMISSAO:|EMISSAO EM:?|EXPEDICAO:|EXPEDIDA EM|EMITIDA/, 160));
  if (d) return d;
  const v = /VALIDADE:?\s*(\d{2}\/\d{2}\/20\d{2})\s*A\s*\d{2}\/\d{2}\/20\d{2}/.exec(u);
  if (v) return dataBr(v[1]);
  const x = /PREFEITURA MUNICIPAL DE [A-Z ]+,\s*(?:[A-Z-]+,\s*)?(\d{1,2}) DE (JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO) DE (20\d{2})/.exec(u);
  if (x) return dois(+x[1]) + '-' + dois(mesDoNome(x[2])) + '-' + x[3];
  const y = /(?:,|SOLICITADA EM)\s*(\d{1,2}) DE (JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO) DE (20\d{2})/.exec(u);
  return y ? dois(+y[1]) + '-' + dois(mesDoNome(y[2])) + '-' + y[3] : null;
}
function anoCalendario(u) {
  const m = /ANO[- ]CALENDARIO[^0-9]{0,20}(20\d{2})/.exec(u) || /PERIODO[^0-9]{0,30}\d{2}\/\d{2}\/(20\d{2})/.exec(u) || /EXERCICIO[^0-9]{0,20}(20\d{2})/.exec(u);
  if (!m) return null;
  return /EXERCICIO/.test(m[0]) ? +m[1] - 1 : +m[1];
}
/** O período dos relatórios de notas: "Intervalo:à01/02/202628/02/2026" (colado) e "Mês: 2 Ano: 2026". */
function periodoDoRelatorio(u) {
  const c = u.slice(0, 600);
  let m = /INTERVALO:?\s*A?\s*(\d{2})\/(\d{2})\/(20\d{2})\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(c);
  if (m) return { de: { dia: +m[1], mes: +m[2], ano: +m[3] }, ate: { dia: +m[4], mes: +m[5], ano: +m[6] } };
  m = /\bMES:\s*(\d{1,2})\s*ANO:\s*(20\d{2})/.exec(c);
  if (m && +m[1] >= 1 && +m[1] <= 12) return { de: { dia: 1, mes: +m[1], ano: +m[2] }, ate: { dia: 28, mes: +m[1], ano: +m[2] } };
  // (01/11/2026) o "Relatório NFe (55)/NFCe (65)" do emissor: "Mês de referência: Setembro/2026"
  m = /\bMES DE REFERENCIA\s*:?\s*([A-Z]{3,9})\s*\/\s*(20\d{2})/.exec(c);
  const mr = m && mesDoNome(m[1]);
  if (mr) return { de: { dia: 1, mes: mr, ano: +m[2] }, ate: { dia: 28, mes: mr, ano: +m[2] } };
  return null;
}
/** Sem período impresso: o mês de 90% ou mais das datas listadas (no mínimo 5), como um período de um mês. */
// grudadas: a data colada no número da nota ("74030/05/2026", o relatório de vendas das NFC-e, 28/10/2026)
function periodoPelasDatas(u, grudadas) {
  const c = {};
  let n = 0;
  for (const m of u.matchAll(grudadas ? /(\d{2})\/(\d{2})\/(20\d{2})/g : /(?<!\d)(\d{2})\/(\d{2})\/(20\d{2})/g)) { if (+m[2] < 1 || +m[2] > 12) continue; const k = m[3] + '-' + m[2]; c[k] = (c[k] || 0) + 1; n++; }
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  if (!top || n < 5 || top[1] < n * 0.9) return null;
  const ano = +top[0].slice(0, 4), mes = +top[0].slice(5);
  return { de: { dia: 1, mes, ano }, ate: { dia: 28, mes, ano } };
}
/** "01/09/2026 a 30/09/2026" sem rótulo (livros, relatórios). */
function periodoLivre(u) {
  const m = /(\d{2})[/-](\d{2})[/-](20\d{2})\s*(?:A|AL|ATE|-|À)\s*(\d{2})[/-](\d{2})[/-](20\d{2})/.exec(u);
  return m ? { de: { dia: +m[1], mes: +m[2], ano: +m[3] }, ate: { dia: +m[4], mes: +m[5], ano: +m[6] } } : null;
}
/** O período do "Títulos por Período" do Sicoob: as duas datas depois do tipo da consulta ou dos rótulos; nunca as dos títulos nem a de "Gerado em". */
function camposDosTitulosPorPeriodo(u) {
  const m = /(?:LIQUIDACAO E BAIXA|DATA FINAL:)\s*(\d{2}\/\d{2}\/20\d{2})\s*(?:A\s*)?(\d{2}\/\d{2}\/20\d{2})/.exec(u.slice(0, 3000)) || /DATA INICIAL:\s*(\d{2}\/\d{2}\/20\d{2})\s*DATA FINAL:\s*(\d{2}\/\d{2}\/20\d{2})/.exec(u.slice(0, 3000));
  const d = s => ({ dia: +s.slice(0, 2), mes: +s.slice(3, 5), ano: +s.slice(6) });
  const p = m && { de: d(m[1]), ate: d(m[2]) };
  if (!p || p.de.mes < 1 || p.de.mes > 12 || p.ate.mes < 1 || p.ate.mes > 12) return { competencia: null, variosMeses: false };
  return { periodo: p, competencia: { mes: p.ate.mes, ano: p.ate.ano }, variosMeses: p.de.ano * 12 + p.de.mes !== p.ate.ano * 12 + p.ate.mes };
}
function camposDeExtrato(u) {
  // as duas datas grudadas antes do rótulo (a aplicação do Bradesco, 28/10/2026: "01/06/202530/06/2025ATE / PERIODO DE:")
  const g = /(\d{2})\/(\d{2})\/(20\d{2})\s*(\d{2})\/(\d{2})\/(20\d{2})\s*ATE\s*\n\s*PERIODO DE/.exec(u.slice(0, 3000));
  const pg = g && +g[2] >= 1 && +g[2] <= 12 && +g[5] >= 1 && +g[5] <= 12 ? { de: { dia: +g[1], mes: +g[2], ano: +g[3] }, ate: { dia: +g[4], mes: +g[5], ano: +g[6] } } : null;
  const p = periodoEscrito(u) || pg || periodoLivre(u.slice(0, 1500));
  if (p) return { periodo: p, competencia: { mes: p.ate.mes, ano: p.ate.ano }, variosMeses: (p.de.ano * 12 + p.de.mes) !== (p.ate.ano * 12 + p.ate.mes) && !(p.de.dia >= 25 && (p.ate.ano * 12 + p.ate.mes) - (p.de.ano * 12 + p.de.mes) === 1) };
  let c = competenciaSolta(linhaApos(u, /MES\/ANO|MES DE REFERENCIA|\bMES:|COMPETENCIA|REFERENCIA|PERIODO/, 120));
  if (!c) {
    // o mês mais recente do cabeçalho ("-Julho/2026 -Agosto/2026": o primeiro é o do saldo anterior)
    const cab = u.slice(0, 600).split('\n').map(competenciaSolta).filter(Boolean);
    if (cab.length) c = cab.sort((a, b) => (b.ano * 12 + b.mes) - (a.ano * 12 + a.mes))[0];
  }
  return { competencia: c, variosMeses: false };
}
/** (29/12/2026) O extrato do SISBB não escreve o período: vale o mês dos lançamentos depois do saldo anterior. Sem isso, o "Clube de beneficios 02/2025" cobrado em abril virava fevereiro. */
function camposDoSisbb(u) {
  const i = u.indexOf('SALDO ANTERIOR');
  const p = i >= 0 && !periodoEscrito(u) ? periodoPelasDatas(u.slice(i)) : null;
  return p ? { periodo: p, competencia: { mes: p.ate.mes, ano: p.ate.ano }, variosMeses: false } : camposDeExtrato(u);
}
/** Comprovante: a data do pagamento decide o mês; titular da conta pelo cabeçalho (03). */
/** O comprovante do aplicativo do BB (25/11/2026): o título ("Entre contas correntes BB", "TED"), a autenticação G…, a data e hora e "Debitado". */
const COMPROVANTE_APP_BB = /^\s*[A-Z][A-Z .\/-]{1,40}\n\s*G\d{10,}\s*\n\s*(\d{2}\/\d{2}\/\d{4}) \d{2}:\d{2}:\d{2}\s*\n\s*DEBITADO\s*\n/;
function camposDeComprovante(u) {
  // rótulos em ordem de preferência; nunca "a primeira data do papel" (costuma ser a da impressão do comprovante)
  const ROTULOS = [/DATA DO PAGAMENTO/, /\bPAGAMENTO:\s*\d/, /DATA DE DEBITO/, /DATA DA TRANSFERENCIA/, /\bDATA TRANSFERENCIA/, /\bDATA AGENDAMENTO\s*:/, /DATA DO PIX/, /DATA DE EFETIVACAO/, /DATA\/HORA DA OPERACAO/, /DATA DA OPERACAO/, /REALIZADO:/, /DEBITADO EM/, /\bDATA:/, /\bPIX ENVIADO(?= \d{2}\/)/];
  let d = null;
  for (const r of ROTULOS) { d = dataBr(linhaApos(u, r, 60)); if (d) break; }
  if (!d) { const m = /(\d{2}\/\d{2}\/\d{4})\s*\n?DATA DE DEBITO/.exec(u); if (m) d = dataBr(m[1]); }   // Bradesco: valor antes do rótulo
  // (25/11/2026) o aplicativo do BB com "Data: Nesta data" (a transferência entre contas BB): a data e hora da transação, na linha depois da autenticação G…
  if (!d && /\bDATA\s*NESTA DATA\b/.test(u)) { const m = COMPROVANTE_APP_BB.exec(u); if (m) d = dataBr(m[1]); }
  // o aplicativo do BB com a data agendada ("Data15/10/2026") e o aviso de lançamento do BB ("Data23/10/2026Valor R$68,00 C"): o rótulo grudado na data
  if (!d && (COMPROVANTE_APP_BB.test(u) || /AVISO DE LANCAMENTO NAO E VALIDO COMO COMPROVANTE/.test(u))) { const m = /^\s*DATA\s*(\d{2}\/\d{2}\/\d{4})/m.exec(u); if (m) d = dataBr(m[1]); }
  const saldos = (u.match(/\bSALDO\b/g) || []).length;
  return { competencia: d ? { mes: +d.slice(3, 5), ano: +d.slice(6) } : null, data: d, pareceExtrato: saldos >= 3 };
}
function camposDeNota(u) {
  // chave de acesso: 44 dígitos, em blocos de 4 separados por espaço (nunca começa no meio de outro número)
  const chave = (/(?<!\d)(\d{4}(?: ?\d{4}){10})(?!\d)/.exec(u) || [])[1];
  let ch = chave ? so(chave) : null;
  // B7 (29/10/2026): a chave pontuada do DACTE ("35.2304.19.209.905/0002-85-57-001-000.001.096-100.001.255-0") e a em blocos de 4 com ponto
  // ("3125.0223.8872.…"): 44 dígitos com . / - entre eles, e só vale com o dígito verificador da chave certo
  if (!ch || ch.length !== 44) {
    const K = require('./arquivador-chaves');
    for (const m of u.matchAll(/(?<![\d.\/-])\d(?:[ .\/-]?\d){43}(?![ .\/-]?\d)/g)) { const d = so(m[0]); if (d.length === 44 && K.chaveValida(d)) { ch = d; break; } }
    if (!ch || ch.length !== 44) ch = chaveComLetrasNoTexto(u) || ch;
  }
  const emissao = dataBr(linhaApos(u, /DATA (DA |DE )?EMISSAO|\bEMISSAO\b/, 80)) || dataBr(u.slice(0, 1500));
  return { chave: ch && ch.length === 44 ? ch : null, emissao, cancelada: /CANCELAD[AO]/.test(u.slice(0, 1500)) };
}
/** A chave de acesso (50 dígitos) da NFS-e nacional escrita no texto: "Chave de Acesso da NFS-e Nacional: …", "Chave de acesso Ambiente de Dados Nacional: …". */
function chaveNfseDoTexto(u) {
  const m = /CHAVE DE ACESSO(?: DA NFS-E(?: NACIONAL)?| AMBIENTE DE DADOS NACIONAL)?\s*:?\s*(\d{9}[A-Z\d]{12}\d{29})(?!\d)/.exec(u);
  return m ? m[1] : null;
}
/** Taiobeiras ("Razão Social:" … "Número RPS\n132"): o número da nota é o do RPS, desde que feche com o fim do nNFSe da chave (… "2600000000132" = 26 + 132). */
function numeroPeloRps(u) {
  const m = /(?:^|\n)\s*NUMERO RPS\s*\n\s*(\d{1,11})\s*(?:\n|$)/.exec(u);
  if (!m) return null;
  const ch = chaveNfseDoTexto(u);
  if (ch && +ch.slice(25, 36) !== +m[1]) return null;
  return [null, m[1]];
}
/** O DANFSe de prefeitura que só traz a chave (Extrema): o número é o nNFSe da chave (13 dígitos depois dos 23 do local, ambiente, tipo e CNPJ do emitente). */
function numeroPelaChave(u) {
  if (!/CHAVE DE ACESSO DA NFS-E NACIONAL\s*:?\s*\d{9}[A-Z\d]{12}\d{29}/.test(u)) return null;
  const ch = chaveNfseDoTexto(u);
  return ch && +ch.slice(23, 36) > 0 ? [null, String(+ch.slice(23, 36))] : null;
}
function camposDeNfse(u) {
  // a NFS-e da Prefeitura de Taiobeiras (a de honorários da Nilma, 27/10/2026): "Nº da Nota Fiscal\n849" e, no canhoto,
  // "A NOTA FISCAL Nº 849, EMITIDA EM 17/02/2022"
  // 27/10/2026 (os ~700 da migração com "nº ou data da NFS-e não lidos"): o número depois do rótulo nunca é uma data (Montes
  // Claros imprime o número ANTES do rótulo e a data do serviço depois: "202200000000002\nNúmero da NFS-e\n07/12/2022"); o
  // layout da Síntese (Divisa Alegre) só traz o número no canhoto ("Nº da NFS-e/Ano do exercício\n1/2020")
  // o DANFSe v2.0 da NFS-e nacional sai do pdf.js sem os espaços ("NÚMERODANFS-e\n74", "DATAE HORADAEMISSÃODANFS-e")
  // a Prefeitura de São Paulo (28/10/2026, as da Loggi na HELLO): os rótulos em bloco e depois o código, o RPS, o número e a data
  const sp = /NUMERO DA NOTA\s*\n\s*DATA E HORA DE EMISSAO\s*\n\s*CODIGO DE VERIFICACAO\s*\n[^\n]*\n(?:\s*RPS[^\n]*\n)?\s*(\d{4,9})\s*\n\s*(\d{2}\/\d{2}\/20\d{2})/.exec(u);
  const numero = (sp || /NUMERO\s*DA\s*NFS-E[^0-9]{0,30}(\d{1,15})(?![\d/])/.exec(u) || /(?:^|\n)\s*(\d{1,15})\s*\n\s*NUMERO DA NFS-E/.exec(u) || /NFS-E\s*N[O°º.]*\s*:?\s*(\d{1,15})/.exec(u) || /NUMERO DA NOTA[^0-9]{0,20}(\d{1,15})/.exec(u)
    || /N[º°O]\.?\s*DA NOTA FISCAL\s*:?\s*(\d{1,15})/.exec(u) || /NOTA FISCAL N[º°O]\.?\s*(\d{1,15}),?\s*EMITIDA EM/.exec(u) || /N[º°O]\.?\s*DA NFS-E\s*\/\s*ANO DO EXERCICIO\s*(\d{1,10})\s*\/\s*20\d{2}/.exec(u)
    // B6 (29/10/2026): Janaúba ("Nº NOTA: 301/2025"); Taiobeiras no layout "Razão Social:" ("Número RPS" é o número da nota, e tem de fechar com o fim da chave
    // de acesso); Extrema e os outros DANFSe de prefeitura sem o rótulo do número: o nNFSe da chave de acesso da NFS-e nacional
    || /N[º°O]\.? NOTA:\s*(\d{1,15})\s*\/\s*20\d{2}/.exec(u) || numeroPeloRps(u) || numeroPelaChave(u) || [])[1] || null;
  // o recibo de SP sem o título (28/10/2026, a HELLO): "NUMERO DA NOTA / 1826 / 28/02/2026 / DATA DA EMISSAO"
  const rec = /NUMERO DA NOTA\s*\n\s*\d{1,9}\s*\n\s*(\d{2}\/\d{2}\/20\d{2})\s*\n\s*DATA DA EMISSAO/.exec(u);
  // B6 (29/10/2026): o PDF das prefeituras que cola as palavras ("DATADEEMISSÃO", Brasília/Campinas/Taiobeiras), o de Janaúba ("Data e Hora de Emissão:" +
  // "Competência da NFS-e:" na frente do valor) e o de Extrema ("Emissão (Horário de Brasília)"); a data de baixo só entra se as de cima não leram
  const emissao = (sp ? sp[2].replace(/\//g, '-') : null) || (rec ? rec[1].replace(/\//g, '-') : null) || dataBr(linhaApos(u, /DATA\s*E\s*HORA\s*DA\s*EMISSAO|DATA DA EMISSAO|EMISSAO DA NFS-E|DATA DE EMISSAO|DT\.? DE EMISSAO|EMITIDA EM/, 120)) || dataBr(linhaApos(u, /DATA FATO GERADOR/, 80))
    || dataBr(linhaApos(u, /DATA\s*D[EA]\s*EMISSAO|EMISSAO \(HORARIO DE BRASILIA\)/, 60)) || dataBr(linhaApos(u, /DATA\s*E\s*HORA\s*DE\s*EMISSAO:/, 120))
    || dataBr(linhaApos(u, /DATA DE EMISSAO/, 400));
  const comp = competenciaSolta(linhaApos(u, /COMPETENCIA\s*DA\s*NFS-E|COMPETENCIA/, 80));
  // (Vitor, 30/10/2026, 5ª rodada, decisão 4) a NFS-e escaneada de Taiobeiras: os rótulos numa linha só, comprida ("Data Fato Gerador Exigibilidade de ISS Regime Tributário
  // Número RPS Nº da Nota Fiscal"), e os valores na linha de baixo ("03/02/2025 Exigivel Microempresa…"): a data é a 1ª da linha de baixo. O OCR às vezes come a 1ª barra
  // ("1710/2025"): vale, marcada como quebrada (montarNfsePdf exige o mês da pasta de origem)
  // (07/11/2026, os NÃO IDENTIFICADOS) e as duas barras comidas ("01082025", a NFSE 906 da PROGEO na 412): também quebrada, com a mesma exigência do mês da pasta
  let fatoGerador = null;
  if (!emissao) {
    const fg = /DATA FATO GERADOR[^\n]*\n\s*(\d{2})(\/?)(\d{2})(\/?)(20\d{2})(?![\d])/.exec(u);
    if (fg && +fg[1] >= 1 && +fg[1] <= 31 && +fg[3] >= 1 && +fg[3] <= 12) fatoGerador = { data: fg[1] + '-' + fg[3] + '-' + fg[5], quebrada: !fg[2] || !fg[4] };
    // (09/11/2026, os NÃO IDENTIFICADOS) a data do fato gerador ilegível no OCR ('c2105/2025' na NFSE 818 da PROGEO, que é 02/05/2025; 'ounT2O2S'): vale a do carimbo
    // 'Emitido em 02/05/2025 09:34:38' do canto de cima (com a hora, que o OCR lê inteira), só no modelo de Taiobeiras e com a mesma exigência do mês da pasta
    // (a data com sujeira na frente NÃO é lida: em 'c2105/2025' o '21' é '2/' e o dia sairia errado)
    if (!fatoGerador && /DATA FATO GERADOR/.test(u)) {
      const em = /EMITIDO EM\s*(\d{2})\/(\d{2})\/(20\d{2})\s+\d{2}:\d{2}/.exec(u);
      if (em && +em[1] >= 1 && +em[1] <= 31 && +em[2] >= 1 && +em[2] <= 12) fatoGerador = { data: em[1] + '-' + em[2] + '-' + em[3], quebrada: true, peloCarimbo: true };
    }
  }
  // o que a leitura de antes (até 27/10/2026) já lia: o que ela não lia e tem o XML da chave arquivado continua indo ao lado do
  // XML (o 2º lote do Vitor, que o reprocesso em produção está aplicando); as leituras novas só valem para o resto
  const antes = !!((/NUMERO DA NFS-E[^0-9]{0,30}(d{1,15})/.exec(u) || /NFS-Es*N[O°º.]*s*:?s*(d{1,15})/.exec(u) || /NUMERO DA NOTA[^0-9]{0,20}(d{1,15})/.exec(u) || /N[º°O].?s*DA NOTA FISCALs*:?s*(d{1,15})/.exec(u) || /NOTA FISCAL N[º°O].?s*(d{1,15}),?s*EMITIDA EM/.exec(u))
    && (dataBr(linhaApos(u, /DATA E HORA DA EMISSAO|DATA DA EMISSAO|EMISSAO DA NFS-E|DATA DE EMISSAO|EMITIDA EM/, 120)) || dataBr(linhaApos(u, /DATA FATO GERADOR/, 80))));
  return { numero: numero ? String(+numero) : null, emissao: emissao || (fatoGerador ? fatoGerador.data : null), fatoGerador, competencia: comp, cancelada: /CANCELAD[AO]/.test(u.slice(0, 1500)), lidoAntes: antes };
}

/** Prestador e tomador de uma NFS-e em PDF: o 1º CNPJ é o do prestador (emitente), o seguinte o do tomador. */
function papeisDaNfse(u, docs) {
  const iTom = u.search(/TOMADOR/);
  const prest = docs.find(d => iTom < 0 || d.pos < iTom);
  const tom = iTom >= 0 ? docs.find(d => d.pos > iTom) : docs[1];
  return { prestador: prest ? prest.doc : null, tomador: tom ? tom.doc : null };
}

// ---------------------------------------------------------------------------------------------------------------------
// a decisão
// ---------------------------------------------------------------------------------------------------------------------
/**
 * entrada: { nome, rel, hash, texto (PDF: [página, …]), xml, ofx, txt, planilha ([[célula…]…]) }
 * ctx: { cadastro (montarCadastro), hoje: Date }
 * Devolve { acao, motivo, confianca, cliente, setor, tipo, competencia, pastaCliente, criarPastaCliente, caminho, nomeFinal,
 *           destinoRelativo, evidencias, fonte }.
 *   acao: ARQUIVAR | NAO_IDENTIFICADO | FICA (fora do escopo: fica na origem) | IGNORAR (vídeo/áudio) | CONTEINER
 */
function decidir0(entrada, ctx) {
  const ev = [];
  const nome = String(entrada.nome || '');
  const rel = entrada.rel || nome;
  const ext = (/\.([a-z0-9]+)$/i.exec(nome) || [])[1];
  const e = (ext || '').toLowerCase();
  const fim = o => finalizar(Object.assign({ evidencias: ev, nomeOriginal: nome, ocr: entrada.ocr || null, anoPista: anoDaPasta(rel) || competenciaDaPasta(rel), anoEntrega: anoDaEntrega(entrada) }, o), ctx);
  if (VIDEO_AUDIO.test(nome)) return { acao: 'IGNORAR', motivo: 'VIDEO_OU_AUDIO', confianca: 1, evidencias: ['Dicionário §1: vídeo/áudio fica na origem'] };
  if (entrada.hash && HASH_DESCARTE[entrada.hash]) return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', evidencias: ['descarte confirmado pelo responsável (' + HASH_DESCARTE[entrada.hash] + '): vai para a quarentena, nunca é apagado direto'] };
  // o pacote de transmissão do Sintegra para a SEFAZ (o TED: extensão .zip, mas sem ser zip; Vitor, 27/10/2026)
  if (entrada.tedSintegra) return fim(decidirTedSintegra(entrada, ctx, ev));
  if (CONTEINER.test(nome)) return { acao: 'CONTEINER', motivo: null, confianca: 1, evidencias: ['Dicionário §1: compactado é extraído, cada arquivo vira item'] };
  const cad = ctx.cadastro;

  // 03: arquivo confirmado pelo responsável (vale pelo hash exato)
  // (23/10/2026) e o arquivo que o admin decidiu no nads (arquivador-manual.js: ctx.confirmados, hash → código)
  const porHash = entrada.hash && HASH_CONFIRMADO[entrada.hash] ? confirmado(HASH_CONFIRMADO[entrada.hash], NOME_DO_HASH[HASH_CONFIRMADO[entrada.hash]], ctx.cadastro)
    : (entrada.hash && ctx.confirmados && ctx.confirmados.get(entrada.hash)) || null;

  // o Excel 2003 em XML (SpreadsheetML; 29/10/2026): lido como planilha, não como documento fiscal
  if ((e === 'xml' || e === 'xmls') && entrada.planilhaXml) return fim(decidirPlanilha(entrada, ctx, ev, porHash));
  if (e === 'xml') return fim(decidirXml(entrada, ctx, ev));
  // (Vitor, 30/10/2026, 5ª rodada, decisão 12) o .ofc (o extrato OFC da Caixa/Inter, "<OFC> … <BANKID>00104 … <ACCTID>…") é lido como o OFX: BANCÁRIOS, com a mesma trava de conta e de banco
  if (e === 'ofx' || (e === 'ofc' && /<(OFC|OFX)>/i.test(String(entrada.ofx || '').slice(0, 400)))) return fim(decidirOfx(entrada, ctx, ev));
  if (e === 'pfx' || e === 'p12') {
    // (Vitor, 29/10/2026) o certificado digital e a senha (que vem escrita no nome do arquivo) vão para a QUARENTENA, nunca para a pasta do cliente: o .pfx sobe
    // ao nads antes (o robô do nads guarda os certificados) e nada fica solto no Drive dos clientes. CERTIFICADO_ARQUIVA = true devolve a regra de antes (04b)
    if (!CERTIFICADO_ARQUIVA) return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', setor: 'FOLHA_SOCIETARIO', evidencias: ev.concat('certificado digital (' + nome + '): quarentena, nunca apagado; o certificado e a senha do nome sobem ao nads (Vitor, 29/10/2026)') };
    // 04b: certificado digital — cliente pelo CNPJ no nome do arquivo; nunca abrir a chave
    const docs = documentosDoTexto(nome.replace(/_/g, ' ')).map(d => d.doc).concat((nome.match(/\d{14}|\d{11}/g) || []).filter(d => cnpjValido(d) || cpfValido(d)), cnpjsComLetrasNoTexto(nome).map(x => x.cnpj));
    let cli = unico(docs.flatMap(d => clientesDoDoc(d, cad)));
    if (cli) ev.push('CNPJ no nome do certificado');
    // (Vitor, 28/10/2026, lote 8, item 12) sem o CNPJ: o nome no arquivo ("PJ - ASSOCIACAO COMERCIAL E EMPRESARIAL DE TAIOBEIRAS 2026 -
    // Senha …", "OURO VERDE MATRIZ - Senha …" = 408): a razão, a fantasia ou o nome curto do cadastro (a matriz, com "MATRIZ"); o do PF,
    // o sócio do cadastro; em mais de um, a pasta de origem desempata; sem cliente, NAO_IDENTIFICADO
    if (!cli) {
      const resto = norm(nome.replace(/\.(pfx|p12)$/i, '')).replace(/\bSENHA\b.*$/, ' ').replace(/^\s*P[FJ]\s*-\s*/, ' ').replace(/\b\d{6,}\b|\b20\d{2}\b/g, ' ').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
      const matriz = /\bMATRIZ\b/.test(resto), semMF = resto.replace(/\b(MATRIZ|FILIAL)\b/g, ' ').replace(/\s+/g, ' ').trim();
      let cands = semMF.length >= 4 ? [...new Set(clientesPeloNomeNoTexto(semMF, cad).concat(clientesPeloNomeCurto(semMF, cad)))] : [];
      // o nome que começa pelas palavras do arquivo (OURO VERDE MINERACAO, não CONSTRUTORA E INCORPORADORA OURO VERDE)
      const comeca = cands.filter(c => { const x = cad.porCod.get(c) || {}; return [x.razao, x.fantasia].concat(x.outrosNomes || []).some(nm => nm && textoDeNome(nm).trim().startsWith(semMF)); });
      if (cands.length > 1 && comeca.length) cands = comeca;
      if (cands.length > 1 && matriz) { const m = cands.filter(c => ((cad.porCod.get(c) || {}).doc || '').slice(8, 12) === '0001'); if (m.length) cands = m; }
      if (!cands.length && semMF.split(' ').length >= 2) cands = [...cad.porCod.values()].filter(c => (c.socios || []).some(s => textoDeNome(s.nome).trim() === semMF)).map(c => c.codigo);
      const sub = clienteDaPasta(rel, cad);
      if (cands.length > 1 && sub && cands.includes(sub.codigo)) cands = [sub.codigo];
      if (cands.length === 1) { cli = cands[0]; ev.push('o nome no certificado ("' + semMF + '") é do cliente ' + cli + ' (Vitor, 28/10/2026)'); }
    }
    if (!cli) return fim({ acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.5, tipo: 'CERTIFICADO DIGITAL', setor: 'FOLHA_SOCIETARIO' });
    return fim({ acao: 'ARQUIVAR', cliente: cli, comoCliente: ev.some(x => /CNPJ no nome/.test(x)) ? 'doc' : 'nome', confianca: ev.some(x => /CNPJ no nome/.test(x)) ? 0.97 : 0.9, tipo: 'CERTIFICADO DIGITAL', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'CERTIFICADO DIGITAL'], nomeFinal: nome, fonte: '04b (Certificado Digital)' });
  }
  if (e === 'txt') {
    // o extrato do internet banking do BB exportado em texto (27/10/2026: ~260 nas pastas do FERNANDO, "EXTRATO BB C.C.
    // JANEIRO-2025 SPIROU.txt"): 04, Bancários/Aplicações "[MÊS E ANO].[ext]" — o mesmo caminho do PDF, a extensão .txt fica
    // a exportação e o log de erros do emissor (Vitor, 28/10/2026: os "NFe_Export_229.txt" e "erros.txt" da Olaria TK): descarte
    if (/^(NFe_Export_\d+|erros)\.txt$/i.test(nome)) return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', evidencias: ['exportação/log de erros do emissor ("' + nome + '"): vai para a quarentena, nunca apagado (Vitor, 28/10/2026)'] };
    const dt = decidirTxt(entrada, ctx, ev);
    const t0 = norm(String(entrada.txt || '').slice(0, 3000));
    if (dt.motivo === 'FORMATO_SEM_REGRA') {
      const sa = decidirSpedAnual(entrada, ctx, ev, porHash);
      if (sa) return fim(sa);
      // o extrato do Bradesco exportado em texto ("Extrato de: Agência: 5666 Conta: 13657-3" e as colunas Data | Lançamento | Crédito | Débito | Saldo): lido como a planilha
      if (/EXTRATO DE\s*:?\s*AGENCIA\s*:?\s*\d+\s+CONTA\s*:?\s*[\d.]+-?[\dX]?/.test(t0) && /\bDATA\b[\s\S]{0,40}LANCAMENTO[\s\S]{0,120}SALDO/.test(t0)) {
        const pl = String(entrada.txt || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 15).map(l => [l]);
        if (entrada.txtMeses) pl.meses = entrada.txtMeses;
        return fim(decidirPlanilha(Object.assign({}, entrada, { planilha: pl }), ctx, ev, porHash));
      }
    }
    if (dt.motivo === 'FORMATO_SEM_REGRA' && /^\s*=*\s*EXTRATO CONTA CORRENTE\b|BANCO DO BRASIL S\.?A\.?\s*\n\s*AUTO-ATENDIMENTO/m.test(t0)) {
      ev.push('extrato do BB exportado em texto (.txt): lido como o PDF');
      return fim(decidirPdf(Object.assign({}, entrada, { texto: [String(entrada.txt || '').slice(0, 20000)] }), ctx, ev, porHash));
    }
    return fim(dt);
  }
  // 27/10/2026 (Vitor): o que o conteúdo do PDF não decide pode ir pelo XML da mesma chave ou pelo nome do comprovante do banco
  if (e === 'pdf') {
    let d0 = decidirPdf(entrada, ctx, ev, porHash);
    // o emissor lido só pelo canhoto (28/10/2026): o XML da mesma chave já arquivado vale antes (o PDF vai ao lado dele, como era)
    if (d0 && d0.acao === 'ARQUIVAR' && (d0.evidencias || []).includes('o emissor pelo canhoto da DANFE')) { const alt = pdfSemDecisao(Object.assign({}, d0, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE' }), entrada, ctx, ev.slice(), porHash); if (alt && alt.acao === 'ARQUIVAR') d0 = alt; }
    const dp = pdfSemDecisao(d0, entrada, ctx, ev, porHash);
    // o recibo do SPED/DAPI em PDF que o conteúdo não decidiu, pelo nome (28/10/2026: "Recibo Sped Contribuições 012025.pdf", "DAPI 022025.pdf")
    if (dp && dp.acao === 'NAO_IDENTIFICADO' && /^(RECIBO\s+(DE\s+)?|RECIBO_)?(SPED|DAPI|EFD)\b/i.test(nome)) {
      const rs = decidirReciboSped(entrada, ctx, ev, porHash);
      // o CNPJ de outro cliente no conteúdo vence a pasta (Vitor, 26/10/2026): aí fica para a migração
      const doTexto = [...new Set(documentosDoTexto((entrada.texto || []).slice(0, 3).join('\n')).flatMap(x => clientesDoDoc(x.doc, cad)))];
      if (rs && rs.acao === 'ARQUIVAR' && !doTexto.some(x => x !== rs.cliente)) return fim(rs);
    }
    return fim(dp);
  }
  // o RTF do livro/demonstrativo contábil (29/10/2026: "292TermoDRE11.2025.rtf"): lido como o PDF, só quando o cabeçalho é de livro (NIRE e título); o resto continua sem regra
  if (e === 'rtf' && Array.isArray(entrada.texto) && ehLivroContabil(norm(entrada.texto.join('\n')))) return fim(decidirPdf(entrada, ctx, ev, porHash));
  if (['xlsx', 'xls', 'csv'].includes(e)) return fim(decidirPlanilha(entrada, ctx, ev, porHash));
  // a imagem lida por OCR (27/10/2026): o comprovante de pagamento escaneado
  if (/^(jpe?g|png)$/.test(e) && entrada.texto) return fim(decidirImagem(entrada, ctx, ev, porHash));
  // o registro de envio do emissor, sem extensão ("env-lot=2026-02-12-…-env-sinc-lot.xml"; Vitor, 27/10/2026): descarte, como os da
  // MADEIREIRA (a quarentena, nunca apagado)
  if (!e && /^\s*env-lot=\S+\.xml\s*$/i.test(String(entrada.semExtensao || ''))) return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', evidencias: ['registro de envio do emissor ("env-lot=…", sem extensão): vai para a quarentena, nunca é apagado (Vitor, 27/10/2026)'] };
  // a DMED gerada (Vitor, 29/10/2026: o arquivo .DEC e o recibo .REC): FISCAL\<regime>\DMED\ANO-CALENDÁRIO, nome original
  if (e === 'dec' || e === 'rec') { const dm = decidirDmed(entrada, ctx, ev, porHash); if (dm) return fim(dm); }
  if (e === 'rec' || e === 'qrp') { const sa = decidirSpedAnual(entrada, ctx, ev, porHash); if (sa) return fim(sa); const r = decidirReciboSped(entrada, ctx, ev, porHash); if (r) return fim(r); }
  if (porHash) return fim({ acao: 'NAO_IDENTIFICADO', motivo: 'HASH_CONFIRMADO_SEM_REGRA_DE_DESTINO', confianca: 0.5, cliente: porHash });
  return fim({ acao: 'NAO_IDENTIFICADO', motivo: 'FORMATO_SEM_REGRA', confianca: 0, evidencias: ev.concat('extensão .' + (e || '?') + ' sem regra determinística (imagem, Word, etc.)') });
}

/**
 * A DMED gerada (Vitor, 29/10/2026): o arquivo da declaração (.DEC, "DMED|2023|2022|N|…" e "DECPJ|<CNPJ>|<razão>|") e o recibo (.REC) vão para
 * FISCAL\<regime>\DMED\<ano-calendário>, nome original. O CNPJ e os anos vêm do nome "<CNPJ>-Dmed-<exercício>-<ano-calendário>-ORIGI-NORMAL" (o .REC só
 * tem isso) ou, no .DEC, do conteúdo; o exercício é o ano-calendário + 1. O cliente é o do CNPJ, e a pasta de origem, quando é de cliente, tem de confirmar.
 */
function decidirDmed(entrada, ctx, ev, porHash) {
  const nome = String(entrada.nome || '');
  const dec = String(entrada.dec || '');
  const mNome = /^([A-Z\d]{12}\d{2})-DMED-(20\d{2})-(20\d{2})(?:-|\.)/i.exec(nome);
  const mDec = /^DMED\|(20\d{2})\|(20\d{2})\|/.exec(dec);
  if (!mNome && !mDec) return null;
  const base = { tipo: 'DMED', setor: 'FISCAL', fonte: 'DMED gerada: .DEC e recibo .REC (Vitor, 29/10/2026)' };
  const cnpj = mNome ? limparDocumento(mNome[1]) : ((d => d ? limparDocumento(d) : null)((/\bDECPJ\|([A-Z\d]{12}\d{2})\|/.exec(dec) || [])[1]));
  const exercicio = +(mNome ? mNome[2] : mDec[1]), anoCal = +(mNome ? mNome[3] : mDec[2]);
  if (mNome && mDec && (+mDec[1] !== exercicio || +mDec[2] !== anoCal)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, evidencias: ev.concat('os anos do nome (' + exercicio + '/' + anoCal + ') não são os do conteúdo (' + mDec[1] + '/' + mDec[2] + ')') });
  if (exercicio !== anoCal + 1 || !anoOk(anoCal)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, evidencias: ev.concat('DMED com exercício ' + exercicio + ' e ano-calendário ' + anoCal + ' (o exercício é o ano-calendário + 1)') });
  const cad = ctx.cadastro;
  if (!cnpj || !cnpjValido(cnpj)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('a DMED não traz o CNPJ do declarante no nome nem no conteúdo') });
  const cli = unico(clientesDoDoc(cnpj, cad));
  if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('o CNPJ da DMED (' + cnpj + ') não é de um cliente só do cadastro') });
  const sub = clienteDaPasta(entrada.rel || nome, cad);
  if (sub && sub.codigo !== cli) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, cliente: cli, evidencias: ev.concat('o CNPJ da DMED é do cliente ' + cli + ', e a pasta de origem é do ' + sub.codigo) });
  const regime = (cad.porCod.get(cli) || {}).regime;
  if (!regime || !ARVORE[regime]) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o cliente ' + cli + ' não tem regime com pasta no cadastro') });
  ev.push('CNPJ ' + cnpj + ' no ' + (mNome ? 'nome do arquivo' : 'conteúdo') + (sub ? ' e ' + sub.como : '') + '; exercício ' + exercicio + ', ano-calendário ' + anoCal);
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'doc', confianca: sub ? 0.97 : 0.95, competencia: { ano: anoCal }, caminho: ['FISCAL', regime, 'DMED', String(anoCal)], nomeFinal: nome });
}

const CERTIFICADO_ARQUIVA = false;  // 04b (SOCIETÁRIO\CERTIFICADO DIGITAL) desligada em 29/10/2026: o certificado vai para a quarentena
const unico = arr => { const s = [...new Set(arr)]; return s.length === 1 ? s[0] : null; };

/**
 * O recibo de transmissão do SPED/DAPI (Vitor, 27/10/2026: "SPED00524_01_2025.REC", "SpedPisCofins_2026.02.REC", "Recibo DAPI
 * 012025.QRP"): a pasta do SPED do regime (01. SPED FISCAL, 02. SPED CONTRIBUIÇÕES ou DAPI) pela competência do nome, nome
 * original; o cliente pela pasta de origem (o código do nome confere).
 */
/**
 * A ECD e a ECF geradas (29/10/2026, Vitor: o recibo e o arquivo vão para a pasta da obrigação, pelo ano da competência): "SpedContabil-<CNPJ>_…_20250101_20251231_….txt/.rec" é a
 * ECD (CONTÁBIL\REGISTRO DE LIVROS\(001) ANO, como o balancete), "SpedECF-<CNPJ>-Original-dez.2025.txt" e o txt com o registro |0000|LECF| é a ECF (FISCAL\<regime>\16. ECF).
 * O cliente é o do CNPJ (no nome ou no registro 0000); o ano é o do fim do período (ou o do mês do nome). Nome original.
 */
function decidirSpedAnual(entrada, ctx, ev, porHash) {
  const nome = String(entrada.nome || ''), n = norm(nome), cad = ctx.cadastro;
  const t = String(entrada.txt || '');
  const l0 = /^\|0000\|(LECD|LECF)\|([^\r\n]*)/m.exec(t);
  const ecd = /SPED ?CONTABIL/.test(n) || (l0 && l0[1] === 'LECD');
  const ecf = !ecd && (/SPED ?ECF/.test(n) || (l0 && l0[1] === 'LECF'));
  if (!ecd && !ecf) return null;
  const campos = l0 ? l0[2].split('|') : [];
  const cnpjConteudo = l0 ? limparDocumento(l0[1] === 'LECD' ? campos[3] : campos[1]) : null;
  const cnpjNome = (nome.match(/\d{14}/g) || []).find(cnpjValido) || (cnpjsComLetrasNoTexto(nome)[0] || {}).cnpj || null;
  if (cnpjConteudo && cnpjNome && cnpjConteudo !== cnpjNome) return null;
  const cnpj = cnpjConteudo || cnpjNome;
  const tipo = ecd ? 'BALANCETE' : 'ECF';
  const base = { tipo, setor: ecd ? 'CONTABIL' : 'FISCAL', fonte: (ecd ? 'ECD' : 'ECF') + ' gerada (Vitor, 29/10/2026)' };
  const cli = cnpj ? unico(clientesDoDoc(cnpj, cad)) : null;
  if (!cli) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('o CNPJ da ' + (ecd ? 'ECD' : 'ECF') + ' não é de um cliente só do cadastro') });
  const sub = clienteDaPasta(entrada.rel || nome, cad);
  if (sub && sub.forte && sub.codigo !== cli) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, cliente: cli, evidencias: ev.concat('o CNPJ é do cliente ' + cli + ' e a pasta de origem, conferida, é a do ' + sub.codigo) });
  const fim = (l0 && (l0[1] === 'LECD' ? campos[1] : campos[8])) || '';
  const mNome = ecd ? /_(20\d{2})\d{4}_(20\d{2})(\d{4})_/.exec(nome) : null;
  const mMes = /(?:^|[^A-Z])(?:JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*[.\- ]?(20\d{2})/.exec(n);
  const ano = /^\d{8}$/.test(fim) ? +fim.slice(4) : mNome ? +mNome[2] : mMes ? +mMes[1] : null;
  if (!ano || !anoOk(ano)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o ano da ' + (ecd ? 'ECD' : 'ECF') + ' não foi lido (fim do período no registro 0000 ou no nome)') });
  ev.push((ecd ? 'ECD' : 'ECF') + ' do CNPJ ' + cnpj + ' (cliente ' + cli + '), ano ' + ano + (ecd ? ': REGISTRO DE LIVROS\\(001) ' + ano : ': pasta ECF do regime'));
  const comum = { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'doc', confianca: 0.97, competencia: { ano }, nomeFinal: nome };
  return ecd ? Object.assign(base, comum, { caminho: ['CONTÁBIL', 'REGISTRO DE LIVROS', '(001) ' + ano] }) : Object.assign(base, comum, { fiscal: ['ECF'] });
}
function decidirReciboSped(entrada, ctx, ev, porHash) {
  const nome = String(entrada.nome || ''), n = norm(nome.replace(/\.[a-z0-9]+$/i, ''));
  const tipo = /DAPI/.test(n) || /\.qrp$/i.test(nome) ? 'DAPI' : /PIS|COFINS|CONTRIB|\bCONT\b/.test(n) ? 'SPEDC' : /SPED|EFD/.test(n) ? 'SPEDF' : null;
  if (!tipo) return null;
  const rotulo = { DAPI: 'DAPI', SPEDC: 'SPED CONTRIBUIÇÕES', SPEDF: 'SPED FISCAL' }[tipo];
  const base = { tipo: rotulo, setor: 'FISCAL', fonte: 'recibo do ' + rotulo + ' (Vitor, 27/10/2026)' };
  const cad = ctx.cadastro;
  const m = /(20\d{2})[._-](0[1-9]|1[0-2])(?![0-9])/.exec(n);
  const mp = /(20\d{2})(0[1-9]|1[0-2])\d{2}_(20\d{2})(0[1-9]|1[0-2])\d{2}/.exec(n);   // "PISCOFINS_20260401_20260430_…": o período no nome; vale o mês do fim se é um mês só
  const comp = competenciaDoNome(nome) || (mp && mp[1] === mp[3] && mp[2] === mp[4] ? { mes: +mp[4], ano: +mp[3] } : null) || (m ? { mes: +m[2], ano: +m[1] } : null) || (r => (r && r.mes ? r : null))(anoDaPasta(entrada.rel || ''));
  const cod = /^(?:SPED(?:_?PIS_?COFINS)?|EFD)\D*?0*(\d{2,4})_/.exec(n);
  let cli = porHash, como = 'hash';
  const sub = clienteDaPasta(entrada.rel || nome, cad);
  if (cli == null && sub) { if (cod && +cod[1] !== sub.codigo && cad.porCod.has(+cod[1])) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('o código no nome (' + +cod[1] + ') não é o da pasta de origem (' + sub.codigo + ')') }); cli = sub.codigo; como = sub.forte ? 'pastaConferida' : 'pasta'; ev.push(sub.como); }
  if (cli == null && cod && cad.porCod.has(+cod[1])) { cli = +cod[1]; como = 'pasta'; ev.push('o código do cliente no nome do recibo'); }
  if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3 });
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli });
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: como, confianca: como === 'pasta' ? 0.85 : 0.9, competencia: { mes: comp.mes, ano: comp.ano }, fiscal: [tipo], nomeFinal: nome });
}

/**
 * O que o conteúdo não decidiu, pelo nome do arquivo e pela pasta de origem (Vitor, 28/10/2026). Só depois das regras (decidir0),
 * só nos NÃO IDENTIFICADOS por tipo/leitura (nunca no CLIENTE_AMBIGUO nem na conta em dois clientes), e o cliente é o que a decisão
 * já tinha ou o da pasta de origem (a matriz, na pasta que junta matriz e filiais). Nome original em todos.
 */
const NI_PELO_NOME = new Set(['TIPO_NAO_RECONHECIDO', 'VOCABULARIO_AUSENTE', 'BANCO_AUSENTE', 'CLIENTE_NAO_LOCALIZADO', 'COMPETENCIA_AUSENTE', 'ANO_INDETERMINADO', 'CONTRATO_SEM_NUMERO', 'FORMATO_SEM_REGRA', 'CONTEUDO_SEM_TEXTO', 'CONTEUDO_ILEGIVEL', 'CONFIANCA_ABAIXO_DO_LIMIAR']);
/**
 * A imagem que nenhuma regra decide (Vitor, 28/10/2026): a .jpg/.jpeg/.png que, DEPOIS do OCR, continua sem tipo (não é comprovante,
 * boleto, nota, documento de funcionário de uma pasta "Docs <Nome>" nem certificado; nem o conteúdo nem o nome decidem) vai para
 * DESCARTAR (IMAGEM_NAO_IDENTIFICADA: a quarentena, nada é apagado). Só a imagem; sem OCR (desligado ou com erro), continua NI.
 * Chamada depois das regras E do mapa da migração (arquivador-novo.decidirUm).
 */
function descarteDaImagem(entrada, d) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.tipo || d.cliente != null && d.motivo === 'HASH_CONFIRMADO_SEM_REGRA_DE_DESTINO') return d;
  if (!/\.(jpe?g|png)$/i.test(String(entrada.nome || '')) || !entrada.ocr || entrada.ocr.erro || entrada.precisaOcr) return d;
  if (!['TIPO_NAO_RECONHECIDO', 'FORMATO_SEM_REGRA'].includes(d.motivo)) return d;
  return { acao: 'DESCARTAR', motivo: 'IMAGEM_NAO_IDENTIFICADA', confianca: 1, tipo: 'DESCARTE', cliente: d.cliente || null, evidencias: (d.evidencias || []).concat('imagem que nenhuma regra decide depois do OCR (' + d.motivo + '): vai para a quarentena, nada é apagado (Vitor, 28/10/2026)') };
}
// os documentos pessoais de quem não é cliente nem sócio, na pasta de downloads do Fernando (Vitor, 28/10/2026, lote 8, item 6:
// "FERNANDO\downloads\Nando\…": a certidão de casamento, o documento do comprador e do vendedor, o IRPF e os informes de pessoas de
// fora): DESCARTAR (a quarentena, nunca apagado). O que traz o CNPJ/CPF de um cliente ou o CPF de um sócio do cadastro continua
const PASTA_DO_NANDO = /(?:^|\\)DOWNLOADS\\NANDO(?:\\|$)/i;
// (Vitor, 30/10/2026, 4ª rodada, decisão 5) ficam em NÃO IDENTIFICADOS, nunca arquivados pela regra de outro documento: o parcelamento e a multa ambiental
// (SEMAD, FEAM, IEF, IGAM: o termo de parcelamento/confissão, a simulação, o auto; a guia da parcela, não: abaixo), o crédito não tributário do Estado e a multa do DETRAN
// (auto de infração, notificação). A TFAMG (taxa de fiscalização ambiental) é tributo e segue a regra dela. Os documentos de lançamentos (extrato,
// comprovante do banco, maquininha, balancete) e as notas fiscais não entram: citam o órgão numa linha, não são o documento da multa
const ORGAO_AMBIENTAL = /\b(SEMAD|FEAM|IEF|IGAM)\b|SECRETARIA (DE ESTADO|ESTADUAL) DE MEIO AMBIENTE|FUNDACAO ESTADUAL DO MEIO AMBIENTE|INSTITUTO ESTADUAL DE FLORESTAS/;
const MULTA_OU_PARCELAMENTO = /\bMULTAS?\b|DANOS AMBIENTAIS|AUTO DE INFRACAO|PARCELAMENTO|CONFISSAO/;
const MULTA_DO_DETRAN = /DETRAN[\s\S]{0,400}(AUTO DE INFRACAO|INFRACAO DE TRANSITO|NOTIFICACAO DE (AUTUACAO|PENALIDADE)|\bMULTAS?\b)|(AUTO DE INFRACAO|INFRACAO DE TRANSITO|NOTIFICACAO DE (AUTUACAO|PENALIDADE))[\s\S]{0,400}DETRAN/;
const FICA_NI_FORA = /^(EXTRATO|APLICACOES|MAQUININHAS|BALANCETE|COMPROVANTE|RECEBIMENTO DE CLIENTES|FATURA CARTAO|NF-?E|NFC-?E|NFS-?E|CT-?E|MDF-?E|XML|DESCARTE)\b/;
function ficaNiPorDecisao(entrada, d) {
  // (25/11/2026) a guia ambiental avulsa que o dono mandou para os pagamentos (guiaAmbientalPaga) não fica presa aqui
  if (!d || FICA_NI_FORA.test(String(d.tipo || '')) || d.decisaoDoDono) return null;
  const t = norm((Array.isArray(entrada.texto) ? entrada.texto.slice(0, 2).join('\n') : String(entrada.texto || entrada.txt || '')).slice(0, 3000));
  const n = norm(String(entrada.nome || ''));
  if (/\bTFAMG\b|TAXA DE CONTROLE E FISCALIZACAO AMBIENTAL/.test(t + ' ' + n)) return null;
  const tudo = t + '\n' + n;
  // a GUIA (DAE/DARF/DAM/DAS) da parcela de multa ambiental segue a decisão D3 de 29/10/2026 (o DAE do auto de infração parcelado da 413 em PARCELAMENTOS): aqui só o
  // termo, a simulação, a confissão e o auto (Vitor, 30/10/2026, 5ª rodada, decisão 1: a guia continua em PARCELAMENTOS, a da 412 também)
  const guia = /^(DAE|DARF|DAM|DAS)$/.test(String(d.tipo || ''));
  const porque = /CREDITO NAO TRIBUTARIO/.test(tudo) ? 'crédito não tributário do Estado'
    : !guia && ORGAO_AMBIENTAL.test(tudo) && MULTA_OU_PARCELAMENTO.test(tudo) ? 'parcelamento ou multa ambiental (SEMAD/FEAM/IEF)'
      : MULTA_DO_DETRAN.test(tudo) || /\bMULTA\b[\s\S]{0,40}\bDETRAN\b|\bDETRAN\b[\s\S]{0,40}\bMULTA\b/.test(n) ? 'multa do DETRAN' : null;
  if (!porque) return null;
  // já NÃO IDENTIFICADO: fica, e o mapa da migração (a pasta "PARCELAMENTO" de origem) não o arquiva depois
  if (d.acao === 'NAO_IDENTIFICADO') return Object.assign(d, { ficaNi: true, evidencias: (d.evidencias || []).concat(porque + ': fica em NÃO IDENTIFICADOS (Vitor, 30/10/2026)') });
  return { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', ficaNi: true, confianca: 0.3, tipo: d.tipo, setor: d.setor, cliente: d.cliente != null ? d.cliente : null,
    evidencias: (d.evidencias || []).concat(porque + ': fica em NÃO IDENTIFICADOS, não vai pela regra de ' + (d.tipo || 'outro documento') + ' (Vitor, 30/10/2026)') };
}
/**
 * (Vitor, 09/11/2026, decisão 8) o contrato social (DOC CONSTITUTIVO) que ficou em PASTA_DO_ANO_SEM_CNPJ (a pasta do cliente no ano do registro ainda não existe e o
 * documento não traz o CNPJ): a pasta do ano nasce e o contrato é arquivado. Só quando a pasta de origem não diz OUTRO cliente (o "Transcrição Ata CDL 2023" da 560 achado
 * na pasta da 536 continua); o FGTS e os outros tipos continuam como estavam.
 */
function contratoSemPastaDoAno(entrada, ctx, d) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.motivo !== 'PASTA_DO_ANO_SEM_CNPJ' || d.tipo !== 'DOC CONSTITUTIVO' || d.cliente == null || !ctx.cadastro.porCod.has(+d.cliente)) return null;
  if (!pastaNaoContradiz(entrada.rel || '', +d.cliente, ctx.cadastro)) return null;
  const ev = (d.evidencias || []).filter(e => !/^a pasta do cliente em \d{4} ainda não existe/.test(e) && !/^raiz do ano /.test(e));
  const r = Object.assign({}, d, { acao: 'ARQUIVAR', criarPastaDoAno: true, evidencias: ev.concat('contrato social sem a pasta do cliente no ano: a pasta do ano nasce (Vitor, 09/11/2026, decisão 8)') });
  delete r.motivo; delete r.codigo; delete r.anoRaiz;
  const f = finalizar(r, ctx);
  return f && f.acao === 'ARQUIVAR' ? f : null;
}
/**
 * (28/12/2026) O comprovante da taxa estadual do produtor (DAE da GTA e da nota avulsa) pago pela conta do escritório ou de outra pessoa: o banco é o de quem pagou, não o do
 * produtor, e a trava do banco o segurava para sempre. Vai para junto da taxa (FISCAL, a pasta do DAE), nome original. Só o "MG DAE ONLINE", só em PRODUTOR RURAL, com o produtor
 * certo pela pasta e o pagador escrito com outro nome; o pago pela conta do próprio produtor continua dependendo do banco dele.
 */
function comprovanteDaTaxaRural(entrada, ctx, d) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.ficaNi || d.tipo !== 'COMPROVANTE' || !['BANCO_NAO_CADASTRADO_NO_CLIENTE', 'BANCO_AUSENTE', 'CLIENTE_NAO_LOCALIZADO', 'CLIENTE_AMBIGUO'].includes(d.motivo)) return null;
  const rel = entrada.rel || '', bruto = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || entrada.txt || '');
  const u = norm(bruto).slice(0, 4000);
  if (!/(?:^|\\)PRODUTOR RURAL\\/i.test(rel) || !/\bMG DAE ONLINE\b/.test(u)) return null;
  const dono = produtorDaPasta(rel, bruto, ctx.cadastro);
  if (!dono || dono.cliente == null) return null;
  const pagador = (/\bPAGADOR\b[\s\S]{0,20}?(?:NOME\s*\/\s*)?RAZAO SOCIAL\s*:?\s*\n?\s*([A-Z][A-Z .&-]{4,60})/.exec(u) || /\bCONTA DEBITADA\s*:?\s*\n?\s*[\d.-]+\s*\/\s*([A-Z][A-Z .&-]{4,60})/.exec(u) || [])[1];
  const nomes = x => norm(String(x || '')).replace(/\s+-\s+.*$/, '').split(/[^A-Z]+/).filter(w => w.length > 2);
  const c = ctx.cadastro.porCod.get(dono.cliente), meu = nomes(c && c.razao), dele = nomes(pagador);
  if (!meu.length || dele.length < 2 || (dele[0] === meu[0] && dele[1] === meu[1])) return null;
  const dt = /DATA DO PAGAMENTO\s*:?\s*\n?\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u) || /PAGAMENTO EFETUADO\s*(?:EM)?\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u);
  if (!dt || +dt[2] < 1 || +dt[2] > 12 || !anoOk(+dt[3])) return null;
  const r = finalizar({ acao: 'ARQUIVAR', cliente: dono.cliente, comoCliente: 'pastaConferida', confianca: 0.88, tipo: 'DAE', setor: 'FISCAL', fiscal: ['DAE'], competencia: { mes: +dt[2], ano: +dt[3] },
    nomeOriginal: entrada.nome, nomeFinal: entrada.nome, ocr: entrada.ocr || null, fonte: 'comprovante da taxa do produtor rural (28/12/2026)',
    evidencias: ['comprovante da taxa estadual (MG DAE ONLINE) pago pela conta de outra pessoa: o banco não é do produtor; vai junto da taxa', 'o produtor ' + dono.cliente + ' pela pasta de origem'] }, ctx);
  return r && r.acao === 'ARQUIVAR' ? r : null;
}
function decidir(entrada, ctx) {
  const d0 = decidir2(entrada, ctx);
  const d1 = ficaNiPorDecisao(entrada, d0) || d0;
  if (d1 && d1.acao === 'NAO_IDENTIFICADO') { let q = null; try { q = pelasDecisoesDe0911(entrada, ctx, d1); } catch (e) { q = null; } if (q && q.acao === 'ARQUIVAR') return q; }
  if (d1 && d1.motivo === 'PASTA_DO_ANO_SEM_CNPJ') { let k = null; try { k = contratoSemPastaDoAno(entrada, ctx, d1); } catch (e) { k = null; } if (k) return k; }
  // (28/12/2026) o extrato na pasta do produtor rural, com o cliente só pelo nome impresso: a pessoa física e a empresa de mesmo nome não se distinguem; a pasta diz uma e o nome achou a outra, fica
  if (d1 && d1.acao === 'ARQUIVAR' && d1.comoCliente === 'nome' && (d1.tipo === 'EXTRATO' || d1.tipo === 'APLICACOES')) {
    let dono = null; try { dono = produtorDaPasta(entrada.rel || '', Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || ''), ctx.cadastro); } catch (e) { dono = null; }
    if (dono && dono.cliente != null && +dono.cliente !== +d1.cliente) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, tipo: d1.tipo, setor: d1.setor,
      evidencias: (d1.evidencias || []).concat('candidatos ' + dono.cliente + ', ' + d1.cliente + ': o mesmo nome na pasta do produtor rural e no extrato') };
  }
  let taxa = null; try { taxa = comprovanteDaTaxaRural(entrada, ctx, d1); } catch (e) { taxa = null; }
  if (taxa) return taxa;
  let m = null;
  try { m = pagamentoDoMovimento(entrada, ctx, d1); } catch (e) { m = null; }
  return m || d1;
}
/**
 * (Vitor, 05/11/2026) o que sobra do zip de MOVIMENTO do cliente ("MOVIMENTO_ZELO_OUTUBRO-2026…zip"): a nota/boleto/guia que não foi lida, o vale da Solides, a
 * planilha do Aegro, o orçamento, o pedido e o contrato do fornecedor vão para CONTÁBIL\PAGAMENTOS DE FORNECEDORES\ANO\MÊS\<FORNECEDOR do nome do arquivo>, nome
 * original. O cliente: o que a decisão já tinha, senão o nome do cliente no nome do zip (e a fazenda: CEDRO = 582); o mês: a data do começo do nome, senão o do
 * nome do zip. Nunca o extrato, o banco divergente, a conta em dois clientes nem o que fica em NÃO IDENTIFICADOS por decisão (multa, parcelamento).
 */
/**
 * O fornecedor pelo nome do arquivo do escritório ("FB GESTÃO NF70 FAST PT NZO R$11.000,00", "27º (36°) DAE LAVICA - 24549-2016", "SOLIDES (ALIM.418619) ZELO 9 FIOS"):
 * as palavras do começo (sem a data, o "BOLETO" e o número da parcela) até a primeira que já não é do nome: um número, um parêntese, NF/REF/Nº, o mês,
 * a fazenda/filial ou uma palavra do próprio cliente. No máximo 3 palavras; null se não sobra nome.
 */
function fornecedorDoNomeDoArquivo(n, c0) {
  const doCli = new Set([c0.razao, c0.fantasia].concat(c0.outrosNomes || []).filter(Boolean).flatMap(x => norm(x).split(/[^A-Z0-9]+/).filter(w => w.length >= 3 && !/^(LTDA|EIRELI|COMERCIO|INDUSTRIA|SERVICOS|EMPREENDIMENTOS|FLORESTAIS|CONSULTORIA|INVESTIMENTOS|SUPERMERCADO|AGROINDUSTRIAS)$/.test(w))));
  const s = String(n).replace(/^\d{1,2}-(\d{1,2}-)?20\d{2}\s+/, '').replace(/^(\d+\s*[º°O]?\s*(\(\s*\d+\s*[º°O]?\s*\)\s*)?[-\s]*)/, '').replace(/^(BOLETO|FATURA|GUIA|COMPROVANTE)\s+/, '').replace(/-(20\d{2})\b/g, ' ').replace(/\(/g, ' ( ');
  const out = [];
  for (const w0 of s.split(/\s+/)) {
    const w = w0.replace(/[.,;:]+$/, '');
    if (!w) continue;
    if (!/[A-Z0-9(]/.test(w)) continue;
    const marca = out.length === 0 && w.length <= 12 && /[A-Z].*[A-Z].*[A-Z]/.test(w) && !/^(NF|CTE|REF|ITR|DAM)/.test(w);   // "A3MPX" é o nome; "NF4111" não; o nome de arquivo colado ("185PROPOSTAGRUPOBRAZILIAN…2ASSINADO1", 09/11/2026) também não
    if ((/\d/.test(w) && !marca) || /[(]|^R\$|^N[º°O]$/.test(w) || doCli.has(w) || /^(NFS?-?E?|NFSE|CTE|CT-E|REF|PARC|BOLETO|FATURA|ORCAM|ORCAMENTO|PEDIDO|CONTRATO|FILIAL|MATRIZ|F|FZ|FAZ|FAZENDA|PG|PAGO|PT|PR|CS|JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ|JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)$/.test(w) || /^(F|REF|NF)\./.test(w)) break;
    out.push(w.replace(/\./g, ''));
    if (out.length === 3) break;
  }
  const r = nomeSeguro(semAcento(out.join(' '))).toUpperCase();
  return /[A-Z]{3}/.test(r) ? r : null;
}
const raizDoCliente = (cad, codigo) => { const doc = String((cad.porCod.get(codigo) || {}).doc || ''); return doc.length === 14 ? doc.slice(0, 8) : doc || ('#' + codigo); };
// (Vitor, 09/11/2026, decisão 1) as fazendas da BRAZILIAN FORESTRY no zip "MOVIMENTO_BRAZILIAN_FORESTRY_…": RENASCER (MG e BA, "BF RN"), NOVE FIOS ("9F") e BOA VISTA II
// são todas da filial 414; o que não fala de fazenda vai para a matriz 413. O filtro só vale entre os estabelecimentos do nome do zip (a 414 tem de estar entre eles)
const FAZENDA_DO_ESTABELECIMENTO = [{ nome: 'CEDRO', re: /\bCEDRO\b/, codigo: 582 }, { nome: 'LIBERDADE', re: /\bLIBERDADE\b/, codigo: 572 },
  { nome: 'RENASCER', re: /\bRENASCER\b|\bBF RN\b/, codigo: 414 }, { nome: 'NOVE FIOS', re: /\bNOVE FIOS\b|\b9 ?F\b|\b9 FIOS\b/, codigo: 414 }, { nome: 'BOA VISTA II', re: /\bBOA VISTA ?II\b/, codigo: 414 }];
/** (29/12/2026) a nota da NILMA com o nome todo colado ("NILMANF14BFRENASCERBA NF14 …", "NILMACONTNF5BOAVISTAIIMG …"): o mesmo nome com os espaços ("NILMA NF14 BF RENASCER BA"). */
function descolarNotaDaNilma(n) {
  return String(n).replace(/^NILMA(CONT)?(NF\d+)(BF)?(RENASCER|NOVE ?FIOS|BOA ?VISTA)(II)?(BA|MG)?(?= |$)/, (_, _c, nf, bf, faz, ii, uf) => ['NILMA', nf, bf, faz.replace(/^NOVE ?/, 'NOVE ').replace(/^BOA ?/, 'BOA '), ii, uf].filter(Boolean).join(' '));
}
/** (29/12/2026) O comprovante do banco de uma multa que ninguém arquivou, com o cliente já conhecido: os comprovantes do mês. → a decisão ou null. */
function comprovanteDaMulta(entrada, d) {
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || entrada.txt || ''), u = norm(bruto);
  if (d.cliente == null || !/COMPROVANTE DE (PAGAMENTO|AGENDAMENTO)/.test(u.slice(0, 600))) return null;
  return comprovanteSemFornecedor(entrada, Object.assign({}, d), u, bruto, Math.max(d.confianca || 0, 0.88), d.evidencias || [], 'comprovante de multa');
}
function pagamentoDoMovimento(entrada, ctx, d) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.ficaNi || d.contaAmbigua) return null;
  // (Vitor, 09/11/2026) a multa e o parcelamento de multa ("PARC MULTA ADM AMB", "PARCE DE MULTA AMB") não viram "fornecedor" pelo nome: ficam para uma pessoa
  // (29/12/2026, o dono: "era para estar arquivada") menos o comprovante do banco, que vai para os comprovantes do mês
  if (/\bMULTAS?\b/.test(norm(String(entrada.nome || '')))) return comprovanteDaMulta(entrada, d);
  const rel = entrada.rel || entrada.nome || '';
  const partes = partesDoCaminho(rel).slice(0, -1);
  if (!partes.some(p => /^MOVIMENTO[\s_-]/i.test(p))) return null;
  const nome = String(entrada.nome || '');
  if (!/\.(pdf|xlsx?|jpe?g|png)$/i.test(nome)) return null;
  const n = descolarNotaDaNilma(norm(nome.replace(/\.[a-z0-9]+$/i, '')).replace(/_/g, ' ').replace(/\s+/g, ' ').trim());
  if (/^(EXTRATO|MOVIMENTO BANCARIO|MOVIMENTO CONTABIL)/.test(n) || /^(EXTRATO|APLICACOES|MAQUININHAS|RECEBIMENTO DE CLIENTES)\b/.test(String(d.tipo || '')) || /^BANCO_/.test(d.motivo || '')) return null;
  const cad = ctx.cadastro;
  let cli = null, como = null;
  const pz = clienteDoNomeDoConteiner(rel, cad);
  if (pz && FAZENDA_DO_ESTABELECIMENTO.some(f => f.codigo === pz.codigo && f.re.test(n))) { cli = pz.codigo; como = pz.como; }
  // o CNPJ que a regra achou pode ser o do emitente (a NF da NILMA 284 no zip da FAST): só vale se é da mesma raiz do cliente do nome do zip
  else if (d.cliente != null && cad.porCod.has(+d.cliente) && d.motivo !== 'CLIENTE_AMBIGUO' && (!pz || raizDoCliente(cad, +d.cliente) === raizDoCliente(cad, pz.codigo))) { cli = +d.cliente; como = 'o cliente que a regra já tinha achado (' + d.motivo + ')'; }
  else if (pz) { cli = pz.codigo; como = pz.como; }
  if (cli == null) return null;
  const dm = /^(\d{2})-(\d{2})-(20\d{2})\s/.exec(n);
  const doZip = mesDoNomeDaPasta(rel) || mesNumericoDaPasta(rel);
  const hoje = ctx.hoje || new Date();
  let comp = dm && +dm[2] >= 1 && +dm[2] <= 12 ? { mes: +dm[2], ano: +dm[3] } : null;
  if (comp && comp.ano * 12 + comp.mes > hoje.getFullYear() * 12 + hoje.getMonth() + 1) comp = null;
  comp = comp || doZip;
  if (!comp) return null;
  const fornecedor = fornecedorDoNomeDoArquivo(n, cad.porCod.get(cli) || {});
  if (!fornecedor) return null;
  const ev = (d.evidencias || []).concat('zip de movimento do cliente: o que não foi lido/reconhecido (' + d.motivo + ') vai para os pagamentos do fornecedor pelo nome do arquivo; o cliente: ' + como + '; o mês: ' + (dm && comp !== doZip ? 'a data do nome' : 'o nome do zip') + ' (Vitor, 05/11/2026)');
  return finalizar({ acao: 'ARQUIVAR', peloMovimento: true, cliente: cli, comoCliente: 'pastaConferida', confianca: 0.88, tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), fornecedor], competencia: { mes: comp.mes, ano: comp.ano }, nomeOriginal: nome, nomeFinal: nome, evidencias: ev, ocr: entrada.ocr || null, fonte: 'zip de movimento (Vitor, 05/11/2026)' }, ctx);
}
/**
 * As decisões do Vitor de 09/11/2026 sobre o que restou dos NÃO IDENTIFICADOS, pelo nome e pela pasta de origem (depois de pelaPastaENome, só no que continua NI):
 *  (3) o Word (.docx/.doc), o .txt e o .html sem regra, com o cliente certo: a pasta equivalente à de origem no cliente;
 *  (9) a certidão na pasta CERTIDÕES com o tipo e o vencimento só no nome ("481 CND - MUNICIPAL - Venc. 07.06.2026"): o nome junto com a pasta bastam;
 *  (10) a consulta do QSA, do MEI e da REDESIM e o documento pessoal (RG, CNH, CPF) na pasta do cliente certo: SOCIETÁRIO\DOCUMENTOS (o arquivador-novo troca pela
 *       subpasta de documentos que o cliente já tiver no SOCIETÁRIO, d.documentoPessoal).
 * O cliente certo: o CNPJ/CPF de UM cliente escrito no documento, senão a pasta de origem conferida (código e nome, ou o grupo matriz+filiais); o CNPJ/CPF de outro
 * cliente, a pasta de outro cliente e o nome de outro cliente no nome do arquivo ou nas pastas barram (fica em NÃO IDENTIFICADOS).
 */
const NI_DE_0911 = new Set(['TIPO_NAO_RECONHECIDO', 'FORMATO_SEM_REGRA', 'CONTEUDO_SEM_TEXTO', 'CONTEUDO_ILEGIVEL', 'COMPETENCIA_AUSENTE', 'ANO_INDETERMINADO', 'EMITENTE_INDETERMINADO', 'CONFIANCA_ABAIXO_DO_LIMIAR']);
// a primeira palavra da razão que não diz o cliente sozinha (é de muitos)
const PRIMEIRA_PALAVRA_COMUM = /^(POSTO|CENTRO|COMERCIO|COMERCIAL|AUTO|SUPERMERCADO|CASA|LOJA|DISTRIBUIDORA|EMPRESA|ASSOCIACAO|SINDICATO|INDUSTRIA|FAZENDA|BANCO|TRANSPORTE|TRANSPORTES|CONSTRUTORA|CONSTRUCOES|AGRO|AGROPECUARIA|FARMACIA|DROGARIA|MERCADO|MERCEARIA|PADARIA|PANIFICADORA|RESTAURANTE|HOTEL|POUSADA|CLINICA|LABORATORIO|ESCRITORIO|MADEIREIRA|SERVICOS|CONSULTORIA|EMPREENDIMENTOS|COOPERATIVA|IGREJA|ESCOLA|INSTITUTO|NOVA|NOVO|SAO|SANTA|SANTO|MINAS|GRUPO|BAR|LANCHONETE|ACOUGUE|MATERIAL|MATERIAIS|DEPOSITO|ARMAZEM|ATACADO|ATACADAO|MINI|SUPER|ELETRO|MOVEIS|CALCADOS|CONFECCOES|OTICA|STUDIO|ACADEMIA|PRODUTOS|DEPARTAMENTO|CAMARA|MUNICIPIO|PREFEITURA|SECRETARIA|FUNDO|FUNDACAO|CONDOMINIO|EDIFICIO|ESPOLIO|ME|EPP|LTDA)$/;
/** O nome (ou o código no começo de uma palavra) de OUTRO cliente — de outra raiz de CNPJ — no texto (o nome do arquivo e as pastas abaixo da do cliente). */
function outroClienteNoNome(texto, cod, cad) {
  const raiz = c => { const d = String((cad.porCod.get(c) || {}).doc || ''); return d.length === 14 ? d.slice(0, 8) : '#' + c; };
  const minha = raiz(cod);
  const ws = norm(String(texto || '')).split(/[^A-Z0-9]+/).filter(Boolean);
  const tem = new Set(ws);
  const juntas = ' ' + ws.join(' ') + ' ';
  // o código de outro cliente sozinho como palavra ("Empresa 452.docx"), até o de uma filial do mesmo CNPJ (na pasta da OURO VERDE 408, "Empresa 452.docx" é a da filial 452)
  for (const w of ws) if (/^\d{2,4}$/.test(w) && +w !== cod && cad.porCod.has(+w) && !/^(19|20)\d{2}$/.test(w)) return 'o código ' + (+w) + ' de ' + (raiz(+w) === minha ? 'outro estabelecimento' : 'outro cliente');
  const doMeu = new Set();
  for (const c of cad.porCod.values()) {
    if (raiz(c.codigo) !== minha) continue;
    for (const n of [c.razao, c.fantasia].concat(c.outrosNomes || []).filter(Boolean)) { const p = norm(n).split(/[^A-Z0-9]+/).filter(Boolean)[0]; if (p) doMeu.add(p); }
  }
  for (const c of cad.porCod.values()) {
    if (raiz(c.codigo) === minha || c.ativo === false) continue;
    for (const n of [c.razao, c.fantasia].filter(Boolean)) {
      const p = norm(n).split(/[^A-Z0-9]+/).filter(Boolean);
      if (!p.length) continue;
      if (p.length >= 2 && !PRIMEIRA_PALAVRA_COMUM.test(p[0]) && juntas.includes(' ' + p[0] + ' ' + p[1] + ' ')) return 'o nome de outro cliente (' + c.codigo + ': ' + p[0] + ' ' + p[1] + ')';
      if (p[0].length >= 4 && /^[A-Z]+$/.test(p[0]) && !PRIMEIRA_PALAVRA_COMUM.test(p[0]) && !PALAVRAS_DE_PASTA.has(p[0]) && !doMeu.has(p[0]) && tem.has(p[0])) return 'o nome de outro cliente (' + c.codigo + ': ' + p[0] + ')';
    }
  }
  return null;
}
/** As pastas entre a do cliente (a do código: "0055 - TORRA…", "413 BRAZILIAN filiais…") e o arquivo; null quando a pasta do cliente não é achada pelo código. */
function pastasAbaixoDoCliente(rel, cod, cad) {
  const partes = partesDoCaminho(rel).slice(0, -1);
  const raiz = c => { const d = String((cad.porCod.get(c) || {}).doc || ''); return d.length === 14 ? d.slice(0, 8) : '#' + c; };
  for (let i = partes.length - 1; i >= 0; i--) {
    const m = /^0*(\d{1,4})(?!\d)/.exec(partes[i].trim());
    if (m && cad.porCod.has(+m[1]) && (+m[1] === cod || raiz(+m[1]) === raiz(cod))) return partes.slice(i + 1);
  }
  return null;
}
function pelasDecisoesDe0911(entrada, ctx, d) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.contaAmbigua || d.ficaNi || !NI_DE_0911.has(d.motivo)) return null;
  const cad = ctx.cadastro;
  const nome = String(entrada.nome || ''), rel = entrada.rel || nome;
  const ext = ((/\.([a-z0-9]+)$/i.exec(nome) || [])[1] || '').toLowerCase();
  const n = norm(nome.replace(/\.[a-z0-9]{2,4}$/i, '')).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const pastas = partesDoCaminho(rel).slice(0, -1).map(p => norm(p).replace(/\s+/g, ' ').trim());
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.slice(0, 3).join('\n') : String(entrada.texto || entrada.txt || '');
  const ev = (d.evidencias || []).slice();
  const pastaAno = anoDaPasta(rel);
  const anoAtual = (ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear();
  const anosNome = (n.match(/(?:^|[^0-9])(20\d{2})(?![0-9])/g) || []).map(x => +x.replace(/\D/g, '')).filter(anoOk);
  const anoNome = anosNome.length ? anosNome[anosNome.length - 1] : null;
  const anoArq = entrada.dataArquivo && anoOk(+String(entrada.dataArquivo).slice(0, 4)) ? +String(entrada.dataArquivo).slice(0, 4) : null;
  // o cliente certo (como o clienteCerto de pelaPastaENome, com o grupo matriz+filiais pela pasta)
  const doTexto = [...new Set(documentosDoTexto(bruto).filter(y => !ESCRITORIO.has(y.doc)).flatMap(y => clientesDoDoc(y.doc, cad)))];
  if (doTexto.length > 1) return null;
  let x = null;
  if (doTexto.length === 1) x = { cliente: doTexto[0], como: 'doc', conf: 0.95 };
  else {
    const pv = [];
    const p = clientePelaPastaOuGrupo(rel, nome, cad, pv);
    if (p && p.como === 'pastaConferida' && (d.cliente == null || +d.cliente === p.cliente)) { x = p; ev.push(...pv); }
  }
  if (!x || !cad.porCod.has(x.cliente) || !pastaNaoContradiz(rel, x.cliente, cad)) return null;
  const fim = (o, porque) => {
    ev.push(porque + ' (Vitor, 09/11/2026)');
    return finalizar(Object.assign({ acao: 'ARQUIVAR', cliente: x.cliente, comoCliente: x.como, confianca: Math.min(x.conf || 0.9, 0.9), evidencias: ev, nomeOriginal: nome, nomeFinal: nome, ocr: entrada.ocr || null, anoPista: pastaAno, fonte: 'NÃO IDENTIFICADOS (Vitor, 09/11/2026)' }, o), ctx);
  };
  const abaixo = pastasAbaixoDoCliente(rel, x.cliente, cad);
  const outro = outroClienteNoNome(nome.replace(/\.[a-z0-9]{2,4}$/i, '') + ' ' + (abaixo || []).join(' '), x.cliente, cad);

  // (9) a certidão na pasta CERTIDÕES, com o tipo e o vencimento no nome ("CND - MUNICIPAL - Venc. 07.06.2026", "CND - UNIÃO - Vencimento 18.05.2024")
  const cnd = /^(?:\d+\s*-?\s*)?CND\s*-\s*(MUNICIPAL|ESTADUAL|FEDERAL|UNIAO|TRABALHISTA|FGTS)\s*-\s*VENC(?:IMENTO|\.)?\s*(\d{2})[.\-\/](\d{2})[.\-\/](20\d{2})$/.exec(n);
  if (cnd && ext === 'pdf' && pastas.length && /^CERTIDOES$/.test(pastas[pastas.length - 1]) && !outro) {
    const dia = +cnd[2], mes = +cnd[3], a = +cnd[4];
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && anoOk(a)) {
      const orgao = cnd[1] === 'UNIAO' ? 'FEDERAL' : cnd[1];
      return fim({ tipo: 'CERTIDAO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'CERTIDÕES', orgao], competencia: { mes, ano: a }, nomeFinal: 'VENC ' + dois(dia) + '-' + dois(mes) + '-' + a + '.pdf' },
        'certidão na pasta CERTIDÕES com o tipo (' + orgao + ') e o vencimento só no nome: SOCIETÁRIO\\CERTIDÕES\\' + orgao + ', "VENC dd-mm-aaaa" (decisão 9)');
    }
  }

  // (10) a consulta do QSA, do MEI e da REDESIM e o documento pessoal (RG, CNH, CPF): SOCIETÁRIO\DOCUMENTOS (ou a subpasta de documentos que o cliente já tem)
  const docPessoal = /(?:^|[^A-Z])(RG|CPF|CNH(?:-E)?|IDENTIDADE)(?![A-Z])|DOCUMENTOS? PESSOA(?:IS|L)/.test(n);
  const consulta = /(?:^|[^A-Z])QSA(?![A-Z])|QUADRO DE SOCIOS|CONSULTA MEI|(?:^|[^A-Z])REDESIM(?![A-Z])/.test(n);
  // a pasta de documentos constitutivos/contrato social de origem continua com a decisão de 29/10/2026 (o mapa da migração: SOCIETÁRIO\DOCUMENTOS CONSTITUTIVOS)
  const pastaConstitutiva = pastas.some(p => /DOCUMENTOS? CONSTITUTIVOS?|CONTRATO SOCIAL/.test(p));
  if ((docPessoal || consulta) && !pastaConstitutiva && /^(pdf|jpe?g|png)$/.test(ext) && !outro && !/\b(IRPF|DIRPF|DECLARACAO|RECIBO|COMPROVANTE|BOLETO|DARF|DAE|GUIA|NOTA|NF|NFE|EXTRATO)\b/.test(n)) {
    const a = anoNome || (pastaAno && pastaAno.ano) || anoAtual;
    // o documento pessoal com OCR fraco, na pasta conferida do cliente: a leitura ruim não derruba (como o documento de sócio, Vitor 29/10/2026)
    return fim({ tipo: consulta ? 'CONSULTA CADASTRAL' : 'DOCUMENTO DE SOCIO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'DOCUMENTOS'], competencia: { ano: a }, documentoPessoal: true, ocrFracoOk: x.como === 'pastaConferida' },
      (consulta ? 'consulta do QSA/MEI/REDESIM' : 'documento pessoal (RG/CNH/CPF)') + ' do cliente: SOCIETÁRIO\\DOCUMENTOS ou a subpasta de documentos que ele já tem (decisão 10)');
  }

  // (3) o Word, o .txt e o .html sem regra, com o cliente certo: a pasta equivalente à de origem no cliente
  if (/^(docx?|txt|html?)$/.test(ext) && d.motivo === 'FORMATO_SEM_REGRA' && abaixo && !outro) {
    if (/EXTRAT|COMPROVANTE|\bSICOOB\b|BRADESCO|\bITAU\b|CAIXA ECONOMICA|\bBB\b|\bBANCO\b|SANTANDER|\bBNB\b|SICREDI|PAGBANK|PAGSEGURO|MERCADO ?PAGO|\bSENHAS?\b|\bACESSO\b/.test(n)) return null;
    if (/^(txt|html?)$/.test(ext) && documentosDoTexto(bruto).some(y => clientesDoDoc(y.doc, cad).some(c => c !== x.cliente))) return null;
    const ab = abaixo.map(p => norm(p).replace(/\s+/g, ' ').trim());
    const generica = p => /^(OUTROS|NOVA PASTA( \(\d+\))?|(19|20)\d{2}|\d{1,2}|\d{1,2}[.\-_ ](19|20)\d{2}|(19|20)\d{2}[.\-_ ]\d{1,2})$/.test(p);
    const a = anoNome || (pastaAno && pastaAno.ano) || anoArq || anoAtual;
    let caminho = null, porque = null;
    if (ab.every(generica)) { caminho = ['CONTÁBIL', 'OUTROS DOCUMENTOS', String(a)]; porque = 'CONTÁBIL\\OUTROS DOCUMENTOS\\' + a; }
    else {
      const resto = ab.filter(p => !generica(p));
      if (resto.length === 1 && /^RELATORIOS?( \d{4})?$/.test(resto[0])) { caminho = ['CONTÁBIL', 'RELATÓRIOS ALTERDATA']; porque = 'CONTÁBIL\\RELATÓRIOS ALTERDATA'; }
      else if (resto.length === 1 && /^ESTOQUE( \d{4})?$/.test(resto[0])) { caminho = ['CONTÁBIL', 'PAPÉIS DE TRABALHO', String(a)]; porque = 'CONTÁBIL\\PAPÉIS DE TRABALHO\\' + a; }
      else if (resto.length === 1 && /^(DOCUMENTOS? CONSTITUTIVOS?|CONTRATO SOCIAL)$/.test(resto[0])) { caminho = ['SOCIETÁRIO', 'DOCUMENTOS CONSTITUTIVOS']; porque = 'SOCIETÁRIO\\DOCUMENTOS CONSTITUTIVOS'; }
    }
    if (!caminho) return null;
    return fim({ tipo: 'OUTROS DOCUMENTOS', setor: caminho[0] === 'SOCIETÁRIO' ? 'FOLHA_SOCIETARIO' : 'CONTABIL', caminho, competencia: { ano: a } },
      'arquivo .' + ext + ' sem regra, com o cliente certo: a pasta equivalente à de origem ("' + (abaixo.join('\\') || '(a pasta do cliente)') + '" → ' + porque + '), nome original (decisão 3)');
  }
  return null;
}
/**
 * (22/12/2026, "resolva também os arquivos em NÃO IDENTIFICADOS") O cliente certo pela pasta de origem, para a leva dos que ficaram sem tipo:
 *   1. o código e o nome conferidos, ou a pasta que junta matriz e filiais (clientePelaPastaOuGrupo, "pastaConferida");
 *   2. a pasta com o nome EXATO do cliente ("PRODUTOR RURAL\\FULANO DE TAL"), sem código: o único com esse nome, sem a doméstica e sem o
 *      inativo (se houver ativo); no PRODUTOR RURAL, a pessoa física antes da empresa. Várias fazendas com o mesmo nome: só a que o
 *      CPF e a fazenda escritos no documento dizem. O código que não confere com o nome da pasta ("591 - ZELO" = AAP) não vale.
 * → { cliente, como, conf } ou null.
 */
function clienteCertoDaOrigem(entrada, cad, bruto, ev) {
  const rel = entrada.rel || entrada.nome || '';
  const pv = [];
  const p = clientePelaPastaOuGrupo(rel, entrada.nome || '', cad, pv);
  if (p && p.como === 'pastaConferida') { ev.push(...pv); return p; }
  const nu = s => norm(String(s || '')).replace(/\s+-\s+.*$/, '').replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+(LTDA|ME|EPP|EIRELI|S A|SA|\d{11,14}|[A-Z\d]{12}\d{2})(?=\s|$)/g, '').replace(/\s+/g, ' ').trim();
  const rural = /(?:^|\\)PRODUTOR RURAL\\/i.test(rel);
  for (const parte of partesDoCaminho(rel).slice(0, -1).reverse()) {
    if (/^\d{1,4}\s*-?\s*[A-Z]/i.test(parte) && cad.porCod.has(+/^\d+/.exec(parte)[0])) return null;
    const n = nu(parte);
    if (n.length < 8 || n.split(' ').filter(w => w.length >= 2).length < 2) continue;
    let cs = [...cad.porCod.values()].filter(c => c.regime !== 'DOMESTICA' && nu(c.razao) === n);
    if (!cs.length) continue;
    if (cs.some(c => c.ativo !== false)) cs = cs.filter(c => c.ativo !== false);
    // a pessoa física: o regime, ou o CPF
    const pf = cs.filter(c => c.regime === 'PESSOA FISICA' || String(c.doc || '').length === 11);
    if (rural && pf.length) cs = pf;
    if (cs.length > 1) {
      const d = produtorDoDocumento(bruto, cad);
      if (d) cs = d.cliente != null ? cs.filter(c => c.codigo === d.cliente) : [];
      else {
        // (28/12/2026) o papel não traz documento de cliente nenhum: a fazenda escrita na pasta ou nele; sem ela, o código com o CPF (decisão do dono, 22/12/2026)
        const q = rural ? produtorDaPasta(rel, bruto, cad) : null;
        cs = q && q.cliente != null ? cs.filter(c => c.codigo === q.cliente) : [];
      }
    }
    if (cs.length !== 1) return null;
    ev.push('a pasta "' + parte + '" tem o nome exato do cliente ' + cs[0].codigo);
    return { cliente: cs[0].codigo, como: 'pastaConferida', conf: 0.88 };
  }
  return null;
}
/**
 * (28/12/2026) O CNPJ/CPF de UM cliente só no documento, e a pasta de origem cita esse mesmo cliente, pelo código ("408 OURO VERDE MINERAÇÃO filiais 409 e 410") ou pelo nome
 * ("536 CDL DE TAIOBEIRAS" guarda papéis da associação, a 536, e da CDL, a 560; "591 - ZELO" é da ZELO, não da 591): duas fontes dizendo o mesmo cliente valem mais do que
 * o código que abre a pasta. → { cliente, conf } ou null.
 */
function clienteDoTextoENaPasta(rel, doTexto, cad, ev) {
  if (doTexto.length !== 1 || !cad.porCod.has(doTexto[0])) return null;
  const c = cad.porCod.get(doTexto[0]);
  const comum = /^(LTDA|EIRELI|COMERCIO|COMERCIAL|INDUSTRIA|SERVICOS|EMPREENDIMENTOS|CENTRO|CAMARA|ASSOCIACAO|CONSTRUTORA|POSTO|AUTO|CASA|SUPERMERCADO|MERCADO|PRODUTOR|TAIOBEIRAS|DISTRIBUIDORA|TRANSPORTES?|FAZENDA|NOVA|NOVO|GRUPO)$/;
  const chaves = [norm(c.razao || '').split(/[^A-Z0-9]+/)[0], norm(c.fantasia || '').replace(/\./g, '').split(/[^A-Z0-9]+/)[0]].filter(w => w && w.length >= 3 && /^[A-Z]/.test(w) && !comum.test(w) && !PRIMEIRA_PALAVRA_COMUM.test(w));
  for (const parte of partesDoCaminho(rel).slice(0, -1)) {
    // a pasta-dia, a data e o mês não são código
    const p = norm(parte).replace(/\b\d{1,2}[.\-\/ ]\d{1,2}[.\-\/ ](?:20)?\d{2}\b|\b\d{1,2}[.\-\/ ]20\d{2}\b|\b20\d{2}\b/g, ' ');
    const ws = p.split(/[^A-Z0-9]+/).filter(Boolean);
    if (!/[A-Z]{3}/.test(p) || /^\d{8} ?-? ?NOVO$/.test(p.trim())) continue;
    if (!ws.some(w => /^\d{3,4}$/.test(w) && +w === c.codigo) && !chaves.some(k => ws.includes(k))) continue;
    ev.push('o documento traz o CNPJ/CPF só do cliente ' + c.codigo + ', que a pasta de origem "' + parte + '" também cita (28/12/2026)');
    return { cliente: c.codigo, conf: 0.9 };
  }
  return null;
}
/**
 * O último recurso (22/12/2026), só na leva única dos NÃO IDENTIFICADOS (ctx.ultimoRecurso; o que chega novo não passa por aqui): o
 * documento sem tipo, com o cliente certo pela pasta de origem, vai para CONTÁBIL\OUTROS DOCUMENTOS\ANO, com o nome original (o destino que
 * o Dicionário já dá ao documento sem sub-regra, 04). Continuam onde estão: o extrato e o que depende do banco do cliente, o XML, a multa e
 * o parcelamento (ficaNi), a conta em dois clientes, o que traz o CNPJ/CPF só de outro cliente ou o nome de outro no nome, e o sem ano.
 */
const ULTIMO_RECURSO = new Set(['TIPO_NAO_RECONHECIDO', 'VOCABULARIO_AUSENTE', 'CONTEUDO_SEM_TEXTO', 'CONTEUDO_ILEGIVEL', 'COMPETENCIA_AUSENTE', 'ANO_INDETERMINADO', 'FORMATO_SEM_REGRA', 'EMITENTE_INDETERMINADO', 'CLIENTE_NAO_LOCALIZADO', 'CLIENTE_AMBIGUO', 'CONFIANCA_ABAIXO_DO_LIMIAR']);
function ultimoRecurso(entrada, ctx, d) {
  if (!ctx.ultimoRecurso || !d || d.acao !== 'NAO_IDENTIFICADO' || d.ficaNi || d.contaAmbigua) return null;
  const nome = String(entrada.nome || ''), rel = entrada.rel || nome, cad = ctx.cadastro;
  const n = norm(nome.replace(/\.[a-z0-9]{2,5}$/i, '')).replace(/_/g, ' ');
  // (28/12/2026) a apuração, o balancete e o pedido que caíram na trava do banco não são papel de banco
  const semBanco = d.motivo === 'BANCO_AUSENTE' && /\bBI ?-? ?TRIBUTOS\b|\bPIS ?-? ?COFINS|\bAPURACAO\b|\bBALANCETE\b|\bPEDIDO\b/.test(n) && !/\b(COMPROVANTE|EXTRATO)/.test(n);
  if (!ULTIMO_RECURSO.has(d.motivo) && !semBanco) return null;
  if (!/\.(pdf|docx?|xlsx?|csv|txt|rtf|html?|odt|ods|shp|shx|dbf|prj|cpg|kml|kmz)$/i.test(nome)) return null;
  if ((!semBanco && /^(EXTRATO|APLICACOES|MAQUININHAS|RECEBIMENTO DE CLIENTES|XML)\b/.test(String(d.tipo || ''))) || /\bEXTRATOS?\b|\bSENHAS?\b|\bMULTAS?\b/.test(n)) return null;
  if (partesDoCaminho(rel).slice(0, -1).some(p => /\bEXTRATOS?\b/.test(norm(p)))) return null;
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || entrada.txt || '');
  const ev = (d.evidencias || []).filter(e => !/pelo nome do arquivo/.test(e));
  // o papel da GTA segue a regra do dono para o produtor com vários códigos (a fazenda escrita; sem ela, o código do CPF)
  const papel = papelDaGtaPeloNome(nome), dono = papel && produtorDaPasta(rel, bruto, cad);
  const doTexto = [...new Set(documentosDoTexto(bruto).filter(y => !ESCRITORIO.has(y.doc)).flatMap(y => clientesDoDoc(y.doc, cad)))];
  const x = clienteDoTextoENaPasta(rel, doTexto, cad, ev) || clienteCertoDaOrigem(entrada, cad, bruto, ev) || (dono && dono.cliente != null ? { cliente: dono.cliente, conf: 0.88 } : null);
  if (!x || !cad.porCod.has(x.cliente)) return null;
  const c = cad.porCod.get(x.cliente), base = String(c.doc || '').length === 14 ? c.doc.slice(0, 8) : null;
  const mesmo = k => { const o = cad.porCod.get(k) || {}; return k === x.cliente || (base && String(o.doc || '').slice(0, 8) === base) || (c.doc && String(o.doc || '').slice(0, 9) === String(c.doc).slice(0, 9)); };
  // o documento traz clientes e nenhum é este: é de outro
  if (doTexto.length && !doTexto.some(mesmo)) return null;
  // o outro cliente no nome: pelas palavras (os números são da nota, do valor e do dia: "NF 43.754" não é o cliente 43) ou pelo código que
  // abre o nome ("Empresa 452", "409 Balancete"), que vale mais do que a pasta
  const abre = /^(?:EMPRESA|CLIENTE|COD(?:IGO)?)?\s*0*(\d{2,4})(?=\s*-?\s*[A-Z]|$)/.exec(n.trim());
  if (abre && +abre[1] !== x.cliente && cad.porCod.has(+abre[1])) return null;
  // o nome do próprio cliente (a empresa e a fazenda do mesmo produtor) e o da Nilma (os honorários) não são "outro cliente"
  const doDono = new Set(norm(c.razao || '').split(/[^A-Z]+/).filter(w => w.length >= 4).concat('NILMA'));
  if (outroClienteNoNome(n.split(/[^A-Z]+/).filter(w => !doDono.has(w)).join(' '), x.cliente, cad) && !doTexto.some(mesmo)) return null;
  const anoMax = (ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear();
  const vale = a => a >= ANO_MINIMO && a <= anoMax;
  const daPasta = anoDaPasta(rel), doZip = mesDoNomeDaPasta(rel) || mesNumericoDaPasta(rel);
  const noNome = (n.match(/(?:^|[^0-9])(20\d{2})(?![0-9])/g) || []).map(v => +v.replace(/\D/g, '')).filter(vale);
  const doArquivo = +String(entrada.dataArquivo || '').slice(0, 4);
  let a = daPasta && vale(daPasta.ano) ? daPasta.ano : doZip && vale(doZip.ano) ? doZip.ano : noNome.length ? noNome[noNome.length - 1] : vale(doArquivo) ? doArquivo : null;
  // (22/12/2026) o papel da GTA que a leitura não reconheceu tem lugar próprio: a guia e o requerimento em SOCIETÁRIO\RURAL\GTA, a taxa em 03. DAE (com o mês; sem ele, fica)
  let destino = null;
  if (papel === 'DAE') {
    const comp = mesDoDaeDaGta(norm(bruto)) || (daPasta && daPasta.mes ? daPasta : null);
    if (!comp || !vale(comp.ano)) return null;
    a = comp.ano; destino = { tipo: 'DAE', setor: 'FISCAL', fiscal: ['DAE'], competencia: { mes: comp.mes, ano: comp.ano } };
  } else if (papel && a) destino = { tipo: 'GTA', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'RURAL', 'GTA', String(a)], competencia: { ano: a } };
  if (!a) return null;
  if (destino) ev.push('papel da GTA pelo nome do documento, com o cliente certo pela pasta de origem (22/12/2026)');
  else ev.push('sem tipo conhecido (' + d.motivo + ') e com o cliente certo pela pasta de origem: CONTÁBIL\\OUTROS DOCUMENTOS\\' + a + ', nome original (22/12/2026)');
  const r = finalizar({ acao: 'ARQUIVAR', cliente: x.cliente, comoCliente: 'pastaConferida', confianca: x.conf, ocrFracoOk: true,
    ...(destino || { tipo: 'OUTROS DOCUMENTOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OUTROS DOCUMENTOS', String(a)], competencia: { ano: a } }), nomeOriginal: nome, nomeFinal: nome, evidencias: ev, ocr: entrada.ocr || null, fonte: 'NÃO IDENTIFICADOS, leva única (22/12/2026)' }, ctx);
  return r.acao === 'ARQUIVAR' ? r : null;
}
function decidir2(entrada, ctx) {
  const d = decidir1(entrada, ctx);
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.cliente != null || !PASTA_DO_NANDO.test(entrada.rel || '')) return d;
  const cad = ctx.cadastro;
  const t = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || entrada.txt || '');
  const cpfsSocios = new Set([...cad.porCod.values()].flatMap(c => (c.socios || []).map(s => s.cpf)));
  const docs = documentosDoTexto(t + '\n' + String(entrada.nome || '').replace(/[-_]/g, ' ')).map(x => x.doc).concat((String(entrada.nome || '').match(/\d{11}|\d{14}/g) || []), cnpjsComLetrasNoTexto(entrada.nome).map(x => x.cnpj));
  const deCliente = docs.some(x => clientesDoDoc(x, cad).length || cpfsSocios.has(x)) || clientesPeloNomeNoTexto(t.slice(0, 1500), cad).length;
  if (deCliente) return d;
  return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', evidencias: (d.evidencias || []).concat('documento pessoal de quem não é cliente nem sócio, na pasta de downloads do Fernando: vai para a quarentena, nunca é apagado (Vitor, 28/10/2026)') };
}
function decidir1(entrada, ctx) {
  const d = decidir0(entrada, ctx);
  if (d && d.acao === 'NAO_IDENTIFICADO' && d.motivo === 'CLIENTE_AMBIGUO' && !d.contaAmbigua) {
    let e = null;
    try { e = contaDeEnergiaPelaInscricao(entrada, ctx, d); } catch (x) { e = null; }
    if (e && e.acao === 'ARQUIVAR') return e;
  }
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.contaAmbigua || !NI_PELO_NOME.has(d.motivo)) return d;
  let p = null;
  try { p = pelaPastaENome(entrada, ctx, d); } catch (e) { return d; }
  return p && (p.acao === 'ARQUIVAR' || p.acao === 'DESCARTAR') ? p : d;
}
/**
 * (Vitor, 30/10/2026, 5ª rodada, decisão 5) a conta de energia (a DANFE da NF3e da Coelba/Neoenergia) da Brazilian, que traz o CNPJ mascarado ("33.117." e asteriscos) e por
 * isso fica entre a matriz e as filiais: a inscrição estadual mascarada ("18642****") que confere com a de UM cliente só do cadastro decide (a 453). Também têm de concordar:
 * as primeiras palavras da razão desse cliente escritas na conta, a máscara do CNPJ quando legível e a pasta de origem (a dele, a do grupo matriz+filiais ou nenhuma).
 * Destino: o das outras contas de energia dele, CONTÁBIL\PAGAMENTOS DE FORNECEDORES\ANO\MÊS\<CONCESSIONÁRIA do nome do arquivo> (COELBA, NEOENERGIA, NEOENERGIACOELBA),
 * o mês pelo nome, pela pasta de origem ou pelo vencimento; nome original.
 */
function contaDeEnergiaPelaInscricao(entrada, ctx, d) {
  const cad = ctx.cadastro;
  const nome = String(entrada.nome || ''), rel = entrada.rel || nome;
  if (!/\.pdf$/i.test(nome)) return null;
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.slice(0, 3).join('\n') : String(entrada.texto || '');
  const u = norm(bruto);
  if (!/NOTA FISCAL DE ENERGIA ELETRICA/.test(u) || !/COELBA|NEOENERGIA|COMPANHIA DE ELETRICIDADE DO ESTADO DA BAHIA/.test(u)) return null;
  // (Vitor, 02/11/2026, 6ª rodada, decisão 2) a conta escaneada: o OCR lê os asteriscos da máscara como aspas ("18642\" 20257924", "18642\"***"); a aspa colada nos dígitos conta
  const mi = /INSCRICAO ESTADUAL\s*:?\s*(\d{5,})[^\d\n]{0,4}\*/.exec(u) || /INSCRICAO ESTADUAL\s*:?\s*(\d{5,}) ?"/.exec(u);
  if (!mi) return null;
  const porIe = [...cad.porCod.values()].filter(x => x.ie && so(x.ie).replace(/^0+/, '').startsWith(mi[1].replace(/^0+/, ''))).map(x => x.codigo);
  if (porIe.length !== 1) return null;
  const cli = cad.porCod.get(porIe[0]);
  const palavras = textoDeNome(cli.razao).trim().split(' ').filter(w => w.length >= 3 && !/^(LTDA|EIRELI|FILIAL|MATRIZ)$/.test(w)).slice(0, 2);
  if (palavras.length < 2 || !textoDeNome(u).includes(' ' + palavras.join(' ') + ' ')) return null;
  for (const mk of mascarasDoTexto(bruto)) if (!(cli.doc.length === 14 && [...mk].every((ch, i) => ch === '*' || ch === cli.doc[i]))) return null;
  if (!pastaNaoContradiz(rel, cli.codigo, cad)) return null;
  const n = norm(nome);
  const conc = /NEOENERGIA ?COELBA/.test(n) ? 'NEOENERGIACOELBA' : /NEOENERGIA/.test(n) ? 'NEOENERGIA' : /COELBA?\b/.test(n) ? 'COELBA' : /COELBA/.test(u) ? 'COELBA' : 'NEOENERGIA';
  const pa = anoDaPasta(rel);
  const venc = dataBr(linhaApos(u, /VENCIMENTO/, 60));
  const comp = competenciaDoNome(nome) || (pa && pa.mes ? { mes: pa.mes, ano: pa.ano } : null) || (venc ? { mes: +venc.slice(3, 5), ano: +venc.slice(6) } : null);
  if (!comp || !anoOk(comp.ano)) return null;
  const ev = (d.evidencias || []).concat('conta de energia (' + conc + '): a inscrição estadual ' + mi[1] + '**** só confere com o cliente ' + cli.codigo + ' no cadastro (' + cli.ie + '), a razão e o CNPJ mascarado concordam: PAGAMENTOS DE FORNECEDORES\\' + comp.ano + '\\' + dois(comp.mes) + '\\' + conc + ' (Vitor, 30/10/2026)');
  return finalizar({ acao: 'ARQUIVAR', cliente: cli.codigo, comoCliente: 'doc', confianca: 0.9, tipo: 'CONTA DE CONSUMO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), conc], competencia: comp, evidencias: ev, nomeOriginal: nome, nomeFinal: nome, ocr: entrada.ocr || null, anoPista: pa, fonte: 'conta de energia pela inscrição estadual (Vitor, 30/10/2026)' }, ctx);
}
/**
 * (Vitor, 02/11/2026, 6ª rodada, decisão 3) o DAM do ISS nos modelos que a regra do DAM não lê. → null (não é um deles) ou { modelo, cliente (ou null), vencimento, porque }.
 *  - Cândido Sales ("DAM DE RECEITAS DIVERSAS", o código da receita "…ISS"/"ISS TOMADOR" e a observação "ISS REFERENTE A NOTA…"): o contribuinte é o nome logo depois do valor em
 *    "DADOS PARA PAGAMENTO" e o CNPJ logo depois de "PREÇO PÚBLICO 0,00" (o CNPJ do prestador da nota, na observação, não conta); o vencimento é a data depois da linha digitável
 *    ("VIA BANCO / VENCIMENTO"), e a do código da receita, quando lida, tem de ser a mesma.
 *  - Taiobeiras (o DAM de englobamento do ISS MENSAL): o contribuinte do "Identificação do Contribuinte: … | Nome/Razão Social : … | CPF/CNPJ : …"; o vencimento é a data
 *    depois do valor, antes de "Pagável em", e a do "Controle Parcela", quando lida, tem de ser a mesma.
 * O CNPJ tem de ser de UM cliente e as duas primeiras palavras da razão (ou de outro nome dele) têm de estar no nome escrito do contribuinte.
 */
function damDoIssSemRegra(u, cad) {
  const data = m => m && +m[2] >= 1 && +m[2] <= 12 && anoOk(+m[3]) ? { dia: +m[1], mes: +m[2], ano: +m[3] } : null;
  const igual = (a, b) => !b || (a.dia === b.dia && a.mes === b.mes && a.ano === b.ano);
  let modelo = null, nomeContrib = null, doc = null, venc = null, conf = null;
  if (/PREFEITURA MUNICIPAL DE\s*\n?\s*CANDIDO SA/.test(u) && /DAM DE RECEITAS DIVERSAS/.test(u) && (/\d*ISS(?: TOMADOR)?\s*\n\s*\d{2}\/\d{2}\/20\d{2}/.test(u) || /\bISS(QN)? (REF|RETIDO|HOMOLOGADO|SUBSTITUCAO|TOMADOR)/.test(u))) {
    modelo = 'Cândido Sales';
    nomeContrib = (/DADOS PARA PAGAMENTO\s*\n(?:\s*[\d.]+,\d{2}\s*\n){1,4}\s*([^\n]+?)\d*\s*\n/.exec(u) || [])[1] || null;   // o valor (e, vencido, os juros e a multa) antes do nome
    doc = (/PRECO PUBLICO\s*\n\s*[\d.]+,\d{2}\s*\n\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})\s*\n/.exec(u) || [])[1] || null;
    venc = data(/VIA BANCO\s*\n\s*VENCIMENTO\s*\n\s*[\d.]+\s*\n\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u));
    conf = data(/\d*ISS(?: TOMADOR)?\s*\n\s*(\d{2})\/(\d{2})\/(20\d{2})\s*\n/.exec(u));
  } else if (/DOCUMENTO DE\s*\n?\s*ARRECADACAO\s*\n?\s*MUNICIPAL/.test(u) && /PREFEITURA MUNICIPAL DE TAIOBEIRAS/.test(u) && /ISSQN MENSAL|AGRUPAMENTO\s*:\s*\d+\s*-\s*ISS MENSAL/.test(u)) {
    modelo = 'Taiobeiras, englobamento do ISS mensal';
    const m = /IDENTIFICACAO DO CONTRIBUINTE:\s*INSCRICAO MUNICIPAL\s*:[^|\n]*\|\s*NOME\/RAZAO SOCIAL\s*:\s*([^|\n]+?)\s*\|\s*CPF\/CNPJ\s*:\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|(?=\d{0,11}[A-Z])[A-Z\d]{12}\d{2}|[\d./-]{14,18})/.exec(u);
    if (m) { nomeContrib = m[1]; doc = m[2]; }
    venc = data(/R\$\s*[\d.]+,\d{2}\s*\n\s*(\d{2})\/(\d{2})\/(20\d{2})\s*\n\s*PAGAVEL EM/.exec(u));
    conf = data(/CONTROLE PARCELA:\s*\n?\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u));
  } else return null;
  const r = { modelo, cliente: null, vencimento: venc };
  if (!venc) return Object.assign(r, { porque: 'o vencimento não foi lido' });
  if (!igual(venc, conf)) return Object.assign(r, { porque: 'duas datas de vencimento diferentes' });
  if (!doc || !nomeContrib) return Object.assign(r, { porque: 'o CNPJ ou o nome do contribuinte não foram lidos' });
  const cli = unico(clientesDoDoc(limparDocumento(doc), cad));
  if (cli == null) return Object.assign(r, { porque: 'o CNPJ/CPF ' + doc + ' do contribuinte não é de um cliente só do cadastro' });
  const c = cad.porCod.get(cli);
  const duas = s => textoDeNome(s).trim().split(' ').filter(w => w.length >= 3 && !/^(LTDA|EIRELI|FILIAL|MATRIZ|ME|EPP)$/.test(w)).slice(0, 2).join(' ');
  const escrito = textoDeNome(nomeContrib);
  if (![c.razao, c.fantasia].concat(c.outrosNomes || []).filter(Boolean).map(duas).some(p => p.split(' ').length === 2 && escrito.includes(' ' + p + ' '))) return Object.assign(r, { porque: 'o nome do contribuinte ("' + nomeContrib.trim() + '") não é o do cliente ' + cli });
  return Object.assign(r, { cliente: cli });
}
// (Vitor, 02/11/2026, 6ª rodada, decisão 2) os grupos (a matriz do mapa da migração) em que a conta de consumo escaneada só vai para um cliente com prova no documento
const CONSUMO_SO_COM_PROVA_NO_GRUPO = new Set([413]);
/**
 * A conta de consumo (pelo nome: CEMIG, COELBA, NEOENERGIA…) na pasta que junta a matriz 413 e as filiais (Vitor, 02/11/2026, 6ª rodada, decisão 2): o cliente só com prova,
 * o código do grupo no começo do nome, o CNPJ inteiro de UM cliente escrito, ou a inscrição estadual legível (inteira, ou o começo antes da máscara "18642****") que confere
 * com a de UM cliente só do cadastro; todas as provas que aparecem têm de dizer o mesmo cliente, e ele tem de ser do grupo. → null (a pasta não é desse grupo: segue a regra
 * de antes), { cliente, como, porque } ou { cliente: null, porque } (NÃO IDENTIFICADO). O número da instalação não está no cadastro: não decide.
 */
function quemDaContaDeConsumoNoGrupo(rel, nome, bruto, u, cad) {
  if (clienteDaPasta(rel, cad)) return null;
  const g = grupoDaPasta(rel, cad);
  if (!g || g.matriz == null || !CONSUMO_SO_COM_PROVA_NO_GRUPO.has(g.matriz)) return null;
  const G = [g.matriz].concat(g.filiais || []);
  const provas = [];
  const ini = /^0*(\d{2,4})(?!\d)/.exec(norm(String(nome || '')));
  if (ini && G.includes(+ini[1]) && cad.porCod.has(+ini[1])) provas.push([+ini[1], 'o código ' + ini[1] + ' no começo do nome', 'pastaConferida']);
  const doDoc = [...new Set(documentosDoTexto(bruto).flatMap(y => clientesDoDoc(y.doc, cad)))];
  for (const k of doDoc) provas.push([k, 'o CNPJ do cliente ' + k + ' escrito na conta', 'doc']);
  for (const m of u.matchAll(/INSC(?:RICAO|\.)?\s*ESTADUAL\s*:?\s*(\d{5,14})(?!\d)/g)) {
    const lida = m[1].replace(/^0+/, ''), mascarada = /^\s*[*"'´`]/.test(u.slice(m.index + m[0].length, m.index + m[0].length + 2));
    if (lida.length < 5) continue;
    const donos = [...cad.porCod.values()].filter(x => x.ie && (mascarada ? so(x.ie).replace(/^0+/, '').startsWith(lida) : so(x.ie).replace(/^0+/, '') === lida)).map(x => x.codigo);
    if (donos.length === 1) provas.push([donos[0], 'a inscrição estadual ' + m[1] + (mascarada ? '****' : '') + ' só confere com o cliente ' + donos[0] + ' no cadastro', 'doc']);
  }
  const quem = [...new Set(provas.map(p => p[0]))];
  if (!quem.length) return { cliente: null, porque: 'conta de consumo na pasta "' + g.parte + '" sem o CNPJ, o código no nome nem a inscrição estadual legíveis (a matriz ' + g.matriz + ' não é mais o padrão)' };
  if (quem.length > 1) return { cliente: null, porque: 'conta de consumo na pasta "' + g.parte + '" com provas de clientes diferentes (' + quem.join(', ') + ')' };
  if (!G.includes(quem[0])) return { cliente: null, porque: 'conta de consumo na pasta "' + g.parte + '": a prova diz o cliente ' + quem[0] + ', que não é do grupo' };
  const p = provas.find(x => x[0] === quem[0]);
  return { cliente: quem[0], como: p[2], porque: 'conta de consumo na pasta "' + g.parte + '": ' + provas.map(x => x[1]).join('; ') + ' (Vitor, 02/11/2026)' };
}
/**
 * A pasta de origem não diz OUTRO cliente (30/10/2026): sem pista de cliente na pasta, a do próprio cliente (ou de outro código da mesma raiz de CNPJ: matriz e filial), ou a
 * pasta que junta matriz e filiais (o mapa) e o contém. Para as regras novas que tiram o cliente do conteúdo e não devem brigar com a pasta.
 */
function pastaNaoContradiz(rel, cod, cad) {
  const sub = clienteDaPasta(rel || '', cad);
  const raiz = c => ((cad.porCod.get(c) || {}).doc || '').length === 14 ? cad.porCod.get(c).doc.slice(0, 8) : null;
  if (sub) return sub.codigo === cod || (raiz(sub.codigo) != null && raiz(sub.codigo) === raiz(cod));
  const g = grupoDaPasta(rel || '', cad);
  if (g && g.matriz != null) return [g.matriz].concat(g.filiais || []).includes(cod);
  return true;
}
/**
 * (Vitor, 30/10/2026, 5ª rodada, decisão 6) o contrato, o documento constitutivo e a operação de crédito que citam a matriz e as filiais (os candidatos todos com a MESMA raiz de
 * CNPJ): vai para a matriz (/0001), a única da raiz no cadastro. A pasta de origem de outra raiz barra. → código da matriz ou null.
 */
const MATRIZ_NO_AMBIGUO = new Set(['DOC CONSTITUTIVO', 'OPERACAO DE CREDITO']);
function matrizDaRaiz(cands, cad, rel) {
  const docs = cands.map(c => (cad.porCod.get(c) || {}).doc || '');
  if (cands.length < 2 || docs.some(x => x.length !== 14) || new Set(docs.map(x => x.slice(0, 8))).size !== 1) return null;
  const m = [...(cad.porRaiz.get(docs[0].slice(0, 8)) || [])].filter(c => ((cad.porCod.get(c) || {}).doc || '').slice(8, 12) === '0001');
  if (m.length !== 1 || !pastaNaoContradiz(rel, m[0], cad)) return null;
  return m[0];
}
// (a) as planilhas de controle sem ano no caminho: CONTÁBIL\RELATÓRIOS ALTERDATA\ ("aqui não vem o ano, então não precisa caminho")
const PLANILHA_DE_CONTROLE = /^(MOVIMENTO (CONTABIL|BANCARIO)|PLANILHA DE FORNECEDOR|CALCULO (ICMS|SERVICOS?)|ST$|DISTRIBUICAO DE LUCROS|PORCENTAGEM|MODELO DFC|FA[RT]+URAMENTO\b|CONTROLE MENSAL)/;
// os clientes cujas planilhas soltas vão para CONTÁBIL\RELATÓRIOS ALTERDATA (Vitor, 28/10/2026: a 536, CDL de Taiobeiras)
const PLANILHA_SOLTA_CLIENTES = new Set([536]);
// os clientes cujos PDFs escaneados "CCF<data>.pdf" são escrituras de terrenos (Vitor, 29/10/2026: a 584, Empreendimentos Imobiliários)
const CLIENTES_DE_ESCRITURA_ESCANEADA = new Set([584]);
// o ano da compra da fazenda quando nem o nome, nem a pasta, nem o contrato dizem (Vitor, 28/10/2026: a Renascer, 2021)
const ANO_DA_FAZENDA = { RENASCER: 2021 };
const CONCESSIONARIA = /\b(CEMIG|COELBA|NEOENERGIA|COPASA|EMBASA|SAAE|ENERGISA|2W TELECOM|VIVO|CLARO)\b/;
// a aeronave: o cliente cujas despesas de aeronave (mensalidade, inspeção, tarifa, abastecimento, viagem do piloto) vão para OUTROS DOCUMENTOS
// (Vitor, 29/10/2026: "as despesas da FAST vão para OUTROS DOCUMENTOS"; a 506)
const CLIENTES_DE_AERONAVE = new Set([506]);
// a fatura de locação emitida pelo cliente que vai para EMITIDOS\RELATÓRIO MENSAL\ANO (Vitor, 29/10/2026, 3ª rodada, decisão 11: "as faturas de locação da 417, da 572 e da 568"): o
// EMITENTE da fatura (o CNPJ do cabeçalho) tem de ser um destes clientes; a fatura de outro emitente que está na pasta deles continua NÃO IDENTIFICADO
// as operadoras de maquininha que o nome ou a pasta da planilha dizem (Vitor, 30/10/2026, 4ª rodada, decisão 3); o texto vem com espaço nas pontas e sem pontuação
const OPERADORAS_MAQUININHA = [['STONE', / STONE( ?CODE)? /], ['CIELO', / CIELO /], ['REDE', / REDE /], ['PAGBANK', / PAGBANK | PAGSEGURO /], ['INFINITEPAY', / INFINITE ?PAY /],
  ['GETNET', / GETNET /], ['SUMUP', / SUMUP /], ['MERCADO PAGO', / MERCADO ?PAGO /]];
// (Vitor, 30/10/2026, 4ª rodada, decisão 1) e a da Ouro Preto (441): as faturas dela achadas nas pastas da Freedom (572) vão para a 441
const FATURA_LOCACAO_EMITIDA_CLIENTES = new Set([417, 572, 568, 441]);
// o relatório gerado pelo sistema do cliente ou do escritório (estoque, inventário, conferência de ST, notas lançadas do ISS, plano de contas, relatório do Alterdata,
// registros fiscais de NF-e/NFC-e, faturamento): vai para CONTÁBIL\RELATÓRIOS ALTERDATA (Vitor, 29/10/2026: regra geral para planilha e relatório)
// (29/10/2026, Vitor) os relatórios do sistema FISCAL (registro e apuração de ICMS, ISS do Alterdata, recuperação de créditos, conferência de ST, Econet, NF-e/NFC-e do mês) vão para
// FISCAL\<regime>\RELATÓRIOS ALTERDATA\ANO, como a DEFIS; "planilha e relatório → CONTÁBIL\RELATÓRIOS ALTERDATA" fica só para os relatórios contábeis
// (01/11/2026) e a "Conferência de Antecipação MG" e o "Relatório de Monofásicos" (os mesmos relatórios do sistema fiscal, achados em NÃO IDENTIFICADOS)
const RELATORIO_FISCAL_DO_SISTEMA = /RELATORIO DE CONFERENCIA DE SUBSTITUICAO TRIBUTARIA|CONFERENCIA DE (ST|SUBSTITUICAO TRIBUTARIA|ANTECIPACAO)\b|RELATORIO DE MONOFASICOS|RELATORIO DE NOTAS FISCAIS LANCADAS|REGISTROS? FISCAIS? (DE )?NF|REGISTRO DE APURACAO D[OE] ICMS|APURACAO D[OE] ICMS|RELATORIO DE (APURACAO|ISS|ISSQN)|RELATORIO DE RECUPERACAO|\bECONET\b|RELATORIO DE (NF-?E|NFC-?E)\b/;
// (30/10/2026, 4ª rodada) e os "Valores do Plano de Contas [Relatório Analítico]" do sistema da CDL (536): relatório contábil, como as planilhas soltas dela
const RELATORIO_DO_SISTEMA = /RELATORIO DE ESTOQUE|ESTOQUE POR GRUPO|INVENTARIO DE (PRODUTOS|ESTOQUE)|ALTERDATA[\s\S]{0,300}RELATORIO|RELATORIO POR NIVEL|RELATORIO DE FATURAMENTO|VALORES DO PLANO DE CONTAS\s*\[?RELATORIO ANALITICO/;
/** O caminho do relatório fiscal no regime do cliente (o mesmo do relatório de conferência do Simples do Alterdata). */
const caminhoRelatorioFiscal = (cad, cod, ano) => { const r = (cad.porCod.get(cod) || {}).regime; return r ? ['FISCAL', r, 'RELATÓRIOS ALTERDATA', String(ano)] : null; };
/**
 * A planilha que tem destino próprio ou trava e NÃO vai para RELATÓRIOS ALTERDATA pela regra geral (29/10/2026): o extrato, a conciliação, o recebível de
 * maquininha e a fatura de cartão (o banco manda), a DEFIS e o balancete (têm a regra deles).
 */
function planilhaComDestinoProprio(entrada, n, pastas) {
  const tudo = (n + ' ' + pastas.join(' ')).replace(/CADASTRO BANCARIO/g, ' ');
  if (/\bEXTRAT|CONCILIACAO|\bSICOOB\b|BRADESCO|\bITAU\b|CAIXA ECONOMICA|\bBB\b|\bBANCO\b|SANTANDER|\bBNB\b|PAGBANK|PAGSEGURO|MERCADO ?PAGO|CIELO|\bREDE\b|GETNET|\bSTONE\b|INFINITE ?PAY|RECEBIVEIS|RECEBIMENTOS?|\bREC\b|MAQUININHA|\bFATURA (DO )?CARTAO\b/.test(tudo)) return true;
  const uc = norm((entrada.planilha || []).slice(0, 15).map(l => (l || []).join(' | ')).join('\n'));
  if (ehMaquininha(uc) || (/\bSALDO\b/.test(uc) && /\b(DEBITO|CREDITO|D\/C)\b/.test(uc)) || (/\bDATA( DO)? LANCAMENTO\b|\bHISTORICO\b/.test(uc) && /\bVALOR\b/.test(uc))) return true;
  return /^DEFIS\b/.test(n) || /BALANCETE/.test(n + ' ' + uc);
}
function pelaPastaENome(entrada, ctx, d) {
  const cad = ctx.cadastro;
  const nome = String(entrada.nome || ''), rel = entrada.rel || nome;
  const n = norm(nome.replace(/\.[a-z0-9]{2,4}$/i, '')).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const pastas = partesDoCaminho(rel).slice(0, -1).map(p => norm(p).replace(/\s+/g, ' ').trim());
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.slice(0, 3).join('\n') : String(entrada.texto || '');
  const u = norm(bruto);
  const ev = (d.evidencias || []).slice();
  let c = d.cliente != null && cad.porCod.has(+d.cliente) ? { cliente: +d.cliente, conf: 0.9, como: d.comoCliente || 'doc' } : null;
  const cliente = () => c || (c = clientePelaPastaOuGrupo(rel, nome, cad, ev));
  const pastaAno = anoDaPasta(rel);
  const anosNome = (n.match(/(?:^|[^0-9])(20\d{2})(?![0-9])/g) || []).map(x => +x.replace(/\D/g, '')).filter(anoOk);
  const anoNome = anosNome.length ? anosNome[anosNome.length - 1] : null;
  const anoArq = entrada.dataArquivo && anoOk(+String(entrada.dataArquivo).slice(0, 4)) ? +String(entrada.dataArquivo).slice(0, 4) : null;
  const ano = (...xs) => xs.find(x => x && anoOk(+x)) || null;
  const dataDe = re => { const m = re.exec(u); return m ? { dia: +m[1], mes: +m[2], ano: +m[3] } : null; };
  const fim = (o, porque) => {
    // o cliente dado pela regra (o código no nome do arquivo) vale, a não ser que o conteúdo diga outro cliente pelo CNPJ
    const x = o.cliente != null && !(d.cliente != null && d.comoCliente === 'doc' && d.cliente !== o.cliente) ? { cliente: o.cliente, como: o.comoCliente || 'nome', conf: 0.9 } : cliente();
    if (!x) return null;
    if (o.cliente == null || x.cliente !== o.cliente) { delete o.cliente; delete o.comoCliente; }
    ev.push(porque.endsWith('§01') ? porque.slice(0, -3) + ' (Vitor, 01/11/2026)' : porque.endsWith('§30') ? porque.slice(0, -3) + ' (Vitor, 30/10/2026)' : porque.endsWith('§29') ? porque.slice(0, -3) + ' (Vitor, 29/10/2026)' : porque + ' (Vitor, 28/10/2026)');
    return finalizar(Object.assign({ acao: 'ARQUIVAR', cliente: x.cliente, comoCliente: x.como, confianca: Math.min(x.conf, 0.9), evidencias: ev, nomeOriginal: nome, nomeFinal: nome, ocr: entrada.ocr || null, anoPista: pastaAno, fonte: 'pelo nome e pela pasta de origem (Vitor, 28/10/2026)' }, o), ctx);
  };
  const mesDe = () => competenciaDoNome(nome) || (pastaAno && pastaAno.mes ? { mes: pastaAno.mes, ano: pastaAno.ano } : null) || (v => v ? { mes: +v.slice(3, 5), ano: +v.slice(6) } : null)(dataBr(linhaApos(u, /VENCIMENTO/, 60)));
  // ---- as respostas do Vitor de 29/10/2026 sobre o que restou dos NÃO IDENTIFICADOS (primeiro o que vai para a quarentena) ----
  const extNome = ((/\.([a-z0-9]+)$/i.exec(nome) || [])[1] || '').toLowerCase();
  const descarte = porque => ({ acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', cliente: d.cliente != null ? d.cliente : null, evidencias: ev.concat(porque + ': quarentena, nunca apagado (Vitor, 29/10/2026)') });
  // (4) o áudio do WhatsApp (mensagem de voz .ogg/.opus), o instalador e o arquivo de sistema (.exe, .msi, .gdb, .bkp, .cdr)
  if (/^(ogg|opus|amr|waptt)$/.test(extNome)) return descarte('áudio (mensagem de voz do WhatsApp)');
  if (/^(exe|msi|gdb|bkp|cdr)$/.test(extNome)) return descarte('instalador ou arquivo de sistema (.' + extNome + ')');
  // o modelo em Word (papel timbrado, etiqueta, envelope de endereçamento, "modelo de …", o "TEMPLATE" em inglês)
  const ehWord = /^(docx?|dotx?|odt|rtf|xlt)$/.test(extNome);
  if (ehWord && /(^|[^A-Z])(TIMBRADO|TEMPLATE|ETIQUETAS?)([^A-Z]|$)|^ENVELOPE$|^MODELO\b/.test(n)) return descarte('modelo em Word (' + nome + ')');
  // (1) a senha de portal, de sistema ou de AnyDesk (txt, pdf, Word ou foto "Senha Siare"): o nome COMEÇA por "Senha"/"Acesso", ou o texto curto traz "Senha:" com o login
  // (o "Requerimento Senha SIARE", o protocolo "SIPET - Senha PFE" e o e-mail "Definição de Senha" são pedidos e avisos, não a senha: seguem as outras regras)
  const corpoCredencial = norm(u || String(entrada.txt || '')).slice(0, 1500);
  if (/^(txt|pdf|docx?|odt|rtf|jpe?g|png)$/.test(extNome) && (/^(\d+\s*[-.]?\s*)?SENHAS?(?![A-Z])/.test(n) || /^ACESSO\b/.test(n)
    || (/^(txt|pdf)$/.test(extNome) && corpoCredencial.length > 10 && corpoCredencial.length < 1500 && /\b(SENHA|PASSWORD)\s*:/.test(corpoCredencial) && /\b(LOGIN|USUARIO|CPF|E-?MAIL)\b/.test(corpoCredencial)))) return descarte('senha ou acesso a portal/sistema (' + nome + ')');

  // ---- as decisões do Vitor de 01/11/2026 sobre o que restou dos NÃO IDENTIFICADOS ----
  // os clientes do CNPJ/CPF escritos (o escritório fora; a máscara grudada no número de antes também vale)
  const clientesEscritos = t => [...new Set(documentosDoTexto(t, true).filter(x => !ESCRITORIO.has(x.doc)).flatMap(x => clientesDoDoc(x.doc, cad)))];
  const umEscrito = t => { const l = clientesEscritos(t); return l.length === 1 ? l[0] : null; };
  const primeiraData = () => dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/);
  if (extNome === 'pdf') {
    // (4) a consulta de inutilização de numeração da NF-e/NFC-e: <regime>\03. DOCUMENTOS FISCAIS\EMITIDOS\CANCELADAS; o evento de recusa da nota (desconhecimento da
    // operação, operação não realizada): RECEBIDOS\CANCELADAS; nome original. O cliente é o emitente (o CNPJ da consulta) ou o autor do evento (o destinatário que recusou)
    const inut = /^[\s\S]{0,300}(CONSULTAR? INUTILIZACAO|INUTILIZACAO DE NUMERACAO)/.test(u);
    const recusa = /^\s*(DESCONHECIMENTO DA OPERACAO|OPERACAO NAO REALIZADA)\s*\n\s*ORGAO RECEPCAO DO EVENTO/.test(u) && /\bID2102(20|40)\d{6}[A-Z\d]{12}\d{26}/.test(u);
    if (inut || recusa) {
      const autor = recusa ? (/AUTOR EVENTO \(CNPJ \/ CPF\)\s*\n?\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|(?=\d{0,11}[A-Z])[A-Z\d]{12}\d{2}|[\d./-]{14,18})/.exec(u) || [])[1] : null;
      const cli = autor ? unico(clientesDoDoc(limparDocumento(autor), cad)) : umEscrito(bruto);
      const a = ano((primeiraData() || {}).ano, anoNome, pastaAno && pastaAno.ano);
      if (cli != null && a) return fim({ cliente: cli, comoCliente: 'doc', tipo: inut ? 'INUTILIZACAO' : 'EVENTO DE RECUSA', setor: 'FISCAL', fiscal: ['DOCS', inut ? 'EMITIDOS' : 'RECEBIDOS', 'CANCELADAS'], competencia: { ano: a } },
        (inut ? 'inutilização de numeração (EMITIDOS\\CANCELADAS)' : 'evento de recusa da nota (RECEBIDOS\\CANCELADAS)') + ', nome original§01');
    }
    // (8) o extrato de cota do consórcio do BB ("BB Consórcios - Extrato de Cota", o consorciado com o CNPJ): CONTÁBIL\OPERAÇÕES DE CRÉDITO\ANO\CONSÓRCIO, nome original
    if (/CONSORCIO/.test(u.slice(0, 800)) && /EXTRATO DE COTA/.test(u.slice(0, 800))) {
      const cli = umEscrito(bruto);
      const a = ano(anoNome, pastaAno && pastaAno.ano, (primeiraData() || {}).ano, anoArq);
      if (cli != null && a) return fim({ cliente: cli, comoCliente: 'doc', tipo: 'OPERACAO DE CREDITO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', String(a), 'CONSÓRCIO'], competencia: { ano: a } }, 'extrato de cota de consórcio (OPERAÇÕES DE CRÉDITO\\ANO\\CONSÓRCIO)§01');
    }
    // (9) a DIRBI (a declaração e o comunicado da Receita na pasta DIRBI): FISCAL\<regime>\OUTROS DOCUMENTOS\ANO (o do período de apuração), nome original
    if (/\bDIRBI\b|DECLARACAO DE INCENTIVOS, RENUNCIAS, BENEFICIOS E IMUNIDADES/.test(u.slice(0, 3000)) || (pastas.some(p => /\bDIRBI\b/.test(p)) && /RECEITA FEDERAL/.test(u.slice(0, 1500)))) {
      const cli = umEscrito(bruto);
      const reg = cli != null ? (cad.porCod.get(cli) || {}).regime : null;
      const per = /PERIODO DE APURACAO\s*:?\s*\n?\s*(\d{2})\/(20\d{2})/.exec(u);
      const a = ano(per && +per[2], anoNome, pastaAno && pastaAno.ano, (primeiraData() || {}).ano);
      if (cli != null && reg && a) return fim({ cliente: cli, comoCliente: 'doc', tipo: 'DIRBI', setor: 'FISCAL', caminho: ['FISCAL', reg, 'OUTROS DOCUMENTOS', String(a)], competencia: { ano: a } }, 'DIRBI (FISCAL\\<regime>\\OUTROS DOCUMENTOS\\ANO)§01');
    }
    // (10) o relatório de vendas e o de compras do sistema do cliente ("Venda FERVEREIRO 2026.pdf", "RELAT. COMPRA 09-04-26.pdf", "relat vendas 07-10-2026.pdf"):
    // EMITIDOS\RELATÓRIO MENSAL\ANO (vendas) e RECEBIDOS\RELATÓRIO MENSAL\ANO (compras), nome original; o CNPJ do cliente no cabeçalho tem de conferir com a pasta
    const vendas = /^(RELAT\.?|REALT\.?|RELATORIO)\s*-?\s*(DE\s+)?VENDAS?\b|^VENDAS?\b/.test(n);
    const compras = !vendas && (/^(RELAT\.?|REALT\.?|RELATORIO)\s*-?\s*(DE\s+)?COMP(RAS?)?\b|^COMPRAS?\b/.test(n) || /^[\s\S]{0,600}\bCOMPRA NO PERIODO\b/.test(u));
    // só o PDF que nenhuma regra tipou (o relatório de vendas do posto tem a regra dele: um mês só)
    // e com o período no cabeçalho (o relatório do sistema); o formulário do banco ("QUADRO IV - RELAÇÃO DE COMPRAS / FORNECEDORES", na pasta CADASTRO BANCARIO) não é
    if ((vendas || compras) && (!d.tipo || d.tipo === 'PDF') && /PERIODO/.test(u.slice(0, 800)) && !/\bQUADRO\b/.test(u.slice(0, 400)) && !pastas.some(p => /CADASTRO BANCARIO/.test(p))) {
      const x = cliente();
      const cli = umEscrito(bruto.slice(0, 1500));
      const confere = x && cli != null && x.cliente === cli;
      const p = periodoEscrito(u) || periodoLivre(u.slice(0, 1500));
      const curto = /(?:^|[^0-9])\d{1,2}-\d{2}-(\d{2})(?![0-9])/.exec(n);
      const a = ano(p && p.ate.ano, anoNome, curto && 2000 + +curto[1], pastaAno && pastaAno.ano);
      if (confere && a) return fim({ cliente: cli, comoCliente: 'doc', tipo: 'RELATORIO DE NOTAS', setor: 'FISCAL', fiscal: ['DOCS', vendas ? 'EMITIDOS' : 'RECEBIDOS', 'RELATÓRIO MENSAL', String(a)], competencia: { ano: a } },
        'relatório de ' + (vendas ? 'vendas (EMITIDOS' : 'compras (RECEBIDOS') + '\\RELATÓRIO MENSAL\\ANO) do sistema do cliente§01');
    }
    // (13) a restituição de ICMS (o pacote da solicitação: a consulta de pagamento do DAE, o protocolo e a confirmação do SIARE, os documentos que foram junto), na
    // pasta de restituição do fiscal do cliente, ou o próprio protocolo do SIARE de restituição: FISCAL\<regime>\07. RESTITUIÇÃO\ANO, tudo junto, nome original. O ano: a data
    // da pasta ("30.05.2023"), senão a 1ª data do documento, senão o nome e a pasta de origem
    const pastaRest = pastas.some(p => /\bRESTITUICAO\b/.test(p)) && pastas.some(p => /DEPARTAMENTO FISCAL|\bDAE\b|\bICMS\b/.test(p));
    if (pastaRest || (/\bSIARE\b/.test(u.slice(0, 800)) && /RESTITUICAO/.test(u.slice(0, 3000)))) {
      const x = cliente();
      // o CNPJ de outro cliente barra; o CPF (o sócio que assina, o documento pessoal que foi junto) não
      const outro = [...new Set(documentosDoTexto(bruto, true).filter(y => y.doc.length === 14 && !ESCRITORIO.has(y.doc)).flatMap(y => clientesDoDoc(y.doc, cad)))].filter(c => !x || c !== x.cliente);
      const dp = pastas.map(p => /(?:^|\s)(\d{2})\.(\d{2})\.(20\d{2})(?:\s|$)/.exec(p)).find(Boolean);
      const a = ano(dp && +dp[3], (primeiraData() || {}).ano, anoNome, pastaAno && pastaAno.ano);
      if (x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como) && !outro.length && a) return fim({ tipo: 'RESTITUICAO', setor: 'FISCAL', fiscal: ['REST', String(a)], competencia: { ano: a } }, 'restituição de ICMS (FISCAL\\<regime>\\RESTITUIÇÃO\\ANO, tudo junto)§01');
    }
  }
  // (7) a planilha de recebimentos "Rec. MM.AAAA <cliente>.xls" (a da 408, "Rec. 01.2025 Ouro Verde M.xls"): CONTÁBIL\RELATÓRIOS ALTERDATA, nome original (a regra das planilhas)
  if (/^(xlsx?|xlsm|csv|ods)$/.test(extNome) && /^REC\.? ?\d{2}[. -]\d{4}\b/.test(n)) {
    const x = cliente();
    if (x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como)) return fim({ tipo: 'PLANILHA DE CONTROLE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'RELATÓRIOS ALTERDATA'], competencia: { ano: ano(anoNome, pastaAno && pastaAno.ano, anoArq) || (ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear() } },
      'planilha de recebimentos "Rec. MM.AAAA" (CONTÁBIL\\RELATÓRIOS ALTERDATA)§01');
  }

  // ---- o lote 8 do Vitor (28/10/2026) ----
  // sem o ano no documento, no nome e na pasta: a raiz do ano atual (item 3 do lote 8)
  const anoAtual = (ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear();
  const anoOuAtual = (...xs) => ano(...xs) || anoAtual;
  const doNomeCod = re => { const m = re.exec(n); const cod = m ? +m[1] : null; return cod && cad.porCod.has(cod) ? cod : null; };
  const doConteudo = periodoEscrito(u) || periodoLivre(u.slice(0, 1500));
  // (1) o razão contábil ("417Razão 2113 Kopek.pdf", "356 Razão - 12503.pdf", "RazaoExcel_00568.xls"; o conteúdo "RAZAO POR CONTA DE …"):
  // CONTÁBIL\RELATÓRIOS ALTERDATA do cliente do código no nome (ou da pasta), nome original; (7) a análise fiscal também
  if (/(?:^|[^A-Z])RAZAO(?:[^A-Z]|EXCEL|$)/.test(n) || /^[\s\S]{0,300}RAZAO POR CONTA DE/.test(u) || /^ANALISE FISCAL\b/.test(n)) {
    const cod = doNomeCod(/^0*(\d{2,4})\s*-?\s*RAZAO/) || doNomeCod(/RAZAOEXCEL 0*(\d{2,4})\b/);
    const a = anoOuAtual(doConteudo && doConteudo.ate.ano, anoNome, pastaAno && pastaAno.ano, anoArq);
    return fim({ cliente: cod, comoCliente: 'nome', tipo: /^ANALISE FISCAL/.test(n) ? 'ANALISE FISCAL' : 'RAZAO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'RELATÓRIOS ALTERDATA'], competencia: { ano: a } }, /^ANALISE FISCAL/.test(n) ? 'análise fiscal' : 'razão contábil' + (cod ? ' (o código ' + cod + ' no nome)' : ''));
  }
  // (2) as taxas do IBAMA, do CCIR (GRU) e a TFAMG: PAGAMENTOS DE FORNECEDORES\ANO\MÊS\<ÓRGÃO>
  const taxa = (/\b(IBAMA|CCIR|TFAMG)\b/.exec(n) || [])[1];
  if (taxa) {
    // a TFAMG é trimestral ("TFAMG 32022.pdf", "TFAMG - 1º TRIMESTRE 2025.pdf"): o último mês do trimestre
    const tri = taxa === 'TFAMG' ? /TFAMG\s*-?\s*([1-4])\s*(20\d{2})(?!\d)/.exec(n) || /([1-4])\s*[O°º]?\s*TRIMESTRE\s*(?:DE\s*)?(20\d{2})/.exec(n) : null;
    const m = mesDe() || (tri ? { mes: +tri[1] * 3, ano: +tri[2] } : null);
    if (!m) return null;
    return fim({ tipo: 'TAXA ' + taxa, setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(m.ano), dois(m.mes), taxa], competencia: { mes: m.mes, ano: m.ano } }, 'taxa ' + taxa);
  }
  // (2) o IPVA e o licenciamento ("DAE_IPVA 2025 + LICENCIAMENTO OROCH R$…", "daeonlineIPVA 2024.pdf"): SOCIETÁRIO\VEÍCULOS\<placa ou modelo>
  if (/IPVA|LICENCIAMENTO/.test(n)) {
    const pl = /(?:^|[^A-Z0-9])([A-Z]{3})[ -]?(\d[A-Z0-9]\d{2})(?![A-Z0-9])/.exec(n) || /PLACA\s*:?\s*\n?\s*([A-Z]{3})-?(\d[A-Z0-9]\d{2})\b/.exec(u);
    const modelo = (/LICENCIAMENTO\s+([A-Z][A-Z0-9]{2,}(?: [A-Z][A-Z0-9]{2,})?)/.exec(n.replace(/\bR\$.*$/, '')) || [])[1];
    const veiculo = pl ? pl[1] + pl[2] : modelo ? modelo.trim() : null;
    if (!veiculo) return null;
    const ex = +((/EXERCICIO\s*:?\s*\n?\s*(20\d{2})/.exec(u) || [])[1]);
    return fim({ tipo: 'VEICULO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'VEÍCULOS', veiculo], competencia: { ano: anoOuAtual(anoNome, ex, pastaAno && pastaAno.ano, anoArq) } }, 'IPVA/licenciamento do veículo (' + veiculo + ')');
  }
  // (3) os documentos da empresa sem a pasta do ano: o alvará em SOCIETÁRIO\ALVARÁS; a opção e a consulta do Simples, o CSC e a taxa de
  // licença em SOCIETÁRIO\DOCUMENTOS CONSTITUTIVOS; a raiz pelo ano do documento, do nome ou da pasta, senão o ano atual
  if (/\bALVARA\b/.test(n) || /CONSULTA ?OPTANTES|OPCAO PELO SIMPLES|^CSC\b|TAXA DE LICENCA/.test(n)) {
    const dt = dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/);
    const alvara = /\bALVARA\b/.test(n);
    return fim({ tipo: alvara ? 'ALVARA' : 'DOC CONSTITUTIVO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', alvara ? 'ALVARÁS' : 'DOCUMENTOS CONSTITUTIVOS'], competencia: { ano: anoOuAtual(anoNome, dt && dt.ano, pastaAno && pastaAno.ano) } }, alvara ? 'alvará' : 'documento da empresa (Simples, CSC, taxa de licença)');
  }
  // (4) os ofícios e pedidos fiscais (restituição, cancelamento extemporâneo, questionamento e parecer de NF, consulta de NCM):
  // FISCAL\<regime>\OUTROS DOCUMENTOS\ANO; os outros (ofício, requerimento, reajuste e reequilíbrio de preço, vigilância):
  // SOCIETÁRIO\CORRESPONDÊNCIAS\ANO; sem ano, o atual
  const fiscalOf = /RESTITUICAO|CANCELAMENTO EXTEMPORANEO|QUESTIONAMENTO\b.*\bNF|CONSULTA (DE )?NCM|PARECER\b.*\bNF\b/.test(n);
  if (fiscalOf || /^(OFICIO|REQUERIMENTO|VIGILANCIA|COMUNICADO)\b|PEDIDO (DE )?REAJUSTE|REEQUILIBRIO|COMPARTILHAMENTO DE DADOS/.test(n)) {
    const dt = dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = anoOuAtual(anoNome, pastaAno && pastaAno.ano, dt && dt.ano, anoArq);
    if (!fiscalOf) return fim({ tipo: 'CORRESPONDENCIA', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'CORRESPONDÊNCIAS', String(a)], competencia: { ano: a } }, 'ofício/pedido (correspondência)');
    const x = cliente();
    const reg = x && (cad.porCod.get(x.cliente) || {}).regime;
    if (!reg || !ARVORE[reg]) return null;
    return fim({ tipo: 'OFICIO FISCAL', setor: 'FISCAL', caminho: ['FISCAL', reg, 'OUTROS DOCUMENTOS', String(a)], competencia: { ano: a } }, 'ofício/pedido fiscal');
  }
  // (7) o relatório mensal de notas pelo nome ("NFe Entrada Janeiro 2026.pdf", "SAIDAS 01.2025.xls", "Rel NFCe jm.xls", "MOD. 55 CFOP
  // 5403.xls"): 03. DOCUMENTOS FISCAIS\EMITIDOS|RECEBIDOS\RELATÓRIO MENSAL\ANO, nome original (a entrada e o CFOP 1/2 são recebidos)
  const relNotas = /^(?:NF-?E|NFC-?E|REL(?:ATORIO)?)?\s*(?:DE\s+)?(ENTRADAS?|SAIDAS?)\b/.exec(n) || /^(REL) NFC-?E\b/.exec(n) || /^MOD\.? ?(?:55|65)\b(?: CFOP ([1-7])\d{3})?/.exec(n);
  if (relNotas) {
    const recebidos = /^ENTRADA/.test(relNotas[1] || '') || /^[12]$/.test(relNotas[1] || '');
    const m = competenciaDoNome(nome);
    const a = anoOuAtual(m && m.ano, anoNome, pastaAno && pastaAno.ano, anoArq);
    return fim({ tipo: 'RELATORIO DE NOTAS', setor: 'FISCAL', fiscal: ['DOCS', recebidos ? 'RECEBIDOS' : 'EMITIDOS', 'RELATÓRIO MENSAL', String(a)], competencia: m || { ano: a } }, 'relatório mensal de notas ' + (recebidos ? 'recebidas' : 'emitidas') + ' (pelo nome)');
  }
  // (8) a ficha da empresa em Word ("Empresa 452.docx"): a empresa do código no nome, SOCIETÁRIO\DOCUMENTOS CONSTITUTIVOS
  const ficha = doNomeCod(/^EMPRESA (\d{2,4})$/);
  if (ficha) return fim({ cliente: ficha, comoCliente: 'nome', tipo: 'DOC CONSTITUTIVO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'DOCUMENTOS CONSTITUTIVOS'], competencia: { ano: anoOuAtual(anoNome, pastaAno && pastaAno.ano) } }, 'ficha da empresa ' + ficha + ' (o código no nome)');
  // (11) o crédito ou a transferência entre contas ("10-02-2025 CREDITO DO BNB MINAS R$300.000,00.png"): EXTRATOS\ANO\MÊS\COMPROVANTES\
  // <BANCO>, nome original; a trava do banco vale: só com o banco também lido no conteúdo (o OCR)
  const cred = /^(\d{2})-(\d{2})-(20\d{2}) (?:CREDITO|TRANSFERENCIA|TED)\b(?: D[OAE])? (BNB|BB|SICOOB|BRADESCO|CAIXA|CEF|ITAU|SANTANDER|INTER|STONE|NUBANK)\b/.exec(n);
  if (cred) {
    const banco = bancoDoNome(cred[4]) || ({ BNB: 'BNB', CEF: 'CAIXA' })[cred[4]];
    if (!banco) return null;
    return fim({ tipo: 'COMPROVANTE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'EXTRATOS', cred[3], cred[2], 'COMPROVANTES', banco], competencia: { mes: +cred[2], ano: +cred[3] }, bancoPeloConteudo: !!u.trim() && bancoDoTexto(bruto, true) === banco, bancoPeloNomeOk: !(u.trim() && bancoDoTexto(bruto, true) && bancoDoTexto(bruto, true) !== banco) }, 'crédito/transferência entre contas (o banco ' + banco + ' pelo nome)');
  }

  // (c) os documentos de funcionário numa pasta "Docs <Nome>" ("Docs Veronica": a ficha, o diploma, a foto): a pasta decide
  if (pastas.some(p => /^DOCS? (?!(ECF|SPED|FISCA|CONTAB|EMPRESA|SOCIO|CADASTRO|BANCO)\b)[A-Z]{3,}( [A-Z]{2,})?$/.test(p)))
    return fim({ tipo: 'DOCUMENTO DE FUNCIONARIO', setor: 'FOLHA_SOCIETARIO', caminho: ['DEPARTAMENTO PESSOAL', 'FUNCIONÁRIOS', 'DOCUMENTOS FUNCIONARIOS'], competencia: (a => a ? { ano: a } : null)(ano(anoNome, pastaAno && pastaAno.ano, anoArq)) }, 'documento de funcionário na pasta "Docs <nome>"');
  // a escritura, a matrícula e a certidão de matrícula/inteiro teor do imóvel (Vitor, 29/10/2026: "joga as escrituras no societário"): SOCIETÁRIO\ESCRITURAS\[ANO],
  // nome original, o cliente da pasta de origem conferida; o ano quando a data é legível (no nome ou no texto), senão sem a subpasta do ano. NÃO é venda de ativos.
  // Os boletos, as taxas e os recibos de cartório (pedido de matrículas, averbação) continuam sendo pagamento a fornecedor
  {
    const pagamento = /BOLETO|TAXA|PEDIDO|AVERBA|RECIBO|COMPROVANTE|PAGAMENTO|GUIA|ITBI|CARTORIO|EMOLUMENTO|HONORARIO|NOTA FISCAL|\bNF\b/;
    const topoEsc = u.slice(0, 2500), semTexto = u.replace(/\s/g, '').length < 40;
    const reciboCartorio = /(RECIBO|COMPROVANTE)[\s\S]{0,500}(EMOL|TFJ|PIX|PAGAMENTO|PRENOTACAO)/.test(u.slice(0, 1800));
    // (01/11/2026) e a certidão do Registro de Imóveis lida por OCR ("CARTÓRIO DE REGISTRO DE IMÓVEIS … Inteiro teor da matrícula nº 13.218")
    const peloConteudo = !semTexto && !reciboCartorio && (/ESCRITURA (PUBLICA|DE (COMPRA E VENDA|VENDA E COMPRA|DOACAO|CESSAO|PERMUTA))|\bTRASLADO\b[\s\S]{0,400}ESCRITURA|CERTIDAO DE INTEIRO TEOR|CERTIDAO DE MATRICULA|REGISTRO GERAL DE IMOVEIS|INTEIRO TEOR DA MATRICULA/.test(topoEsc));
    const peloNome = !pagamento.test(n.replace(/\bESCRITURA E CERTIDAO\b/, 'ESCRITURA')) && /^(\d+\s*[-.]?\s*)?(TRASLADO\b[\s\S]*\bESCRITURA\b|ESCRITURA\b)/.test(n);
    // (01/11/2026) o "CCF<data>.pdf" escaneado da 584 continua sendo escritura depois do OCR (o robô lê a imagem: o texto do OCR não pode tirar o caso da regra);
    // fica de fora o recibo/comprovante de cartório que o OCR mostrar
    const ccf = /^CCF\d{8}/.test(n) && extNome === 'pdf' && (semTexto || (entrada.ocr && !reciboCartorio && !pagamento.test(n))) && CLIENTES_DE_ESCRITURA_ESCANEADA.has((cliente() || {}).cliente);
    if ((/^(pdf|docx?|odt)$/.test(extNome)) && (peloConteudo || peloNome || ccf)) {
      const x = cliente();
      if (x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como)) {
        const noTexto = (/NO ANO DE\s+(20\d{2})/.exec(u) || [])[1] || ((dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/) || {}).ano);
        const aEsc = ano(anoNome, noTexto);
        const aRaiz = aEsc || ano(pastaAno && pastaAno.ano, anoArq) || anoAtual;
        return fim({ cliente: x.cliente, comoCliente: x.como, confianca: x.conf, tipo: 'ESCRITURA', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'ESCRITURAS'].concat(aEsc ? [String(aEsc)] : []), competencia: { ano: aRaiz } },
          'escritura/matrícula do imóvel (SOCIETÁRIO\\ESCRITURAS' + (aEsc ? '\\' + aEsc : ', sem ano legível') + '; Vitor, 29/10/2026)' + (ccf ? '; o terreno escaneado da pasta da ' + x.cliente : ''));
      }
    }
  }
  // a compra do imóvel rural: tudo de "Documentos da Faz. <Nome>" (as matrículas, o contrato, os juros) em VENDA DE ATIVOS\ANO\FAZENDA <NOME>
  const faz = pastas.map(p => /^DOCUMENTOS DA FAZ(?:ENDA)?\.? ([A-Z][A-Z ]+?)(?:\.(?:RAR|ZIP|7Z))?$/.exec(p)).find(Boolean);
  if (faz) {
    const contrato = dataDe(/CONTRATO[\s\S]{0,400}?(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = ano(anoNome, pastaAno && pastaAno.ano, contrato && contrato.ano, ANO_DA_FAZENDA[faz[1].trim()]);
    if (!a) return null;
    return fim({ tipo: 'VENDA DE ATIVOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'VENDA DE ATIVOS', String(a), 'FAZENDA ' + faz[1].trim()], competencia: { ano: a } }, 'documento da compra da fazenda ("Documentos da Faz. ' + faz[1].trim() + '")');
  }
  // (b) o CRLV e o documento do veículo pelo nome (o CRLV digital lido vai pela regra do conteúdo, crlvDigital): CONTÁBIL\ATIVOS\VEÍCULOS, nome original, no ano do
  // exercício (Vitor, 14/12/2026; antes SOCIETÁRIO\VEÍCULOS\<PLACA>); a venda do veículo: CONTÁBIL\VENDA DE ATIVOS\ANO
  if (/\bCRLV/.test(n) || /CERTIFICADO DE REGISTRO E LICENCIAMENTO/.test(u)) {
    const pl = /(?:^|[^A-Z0-9])([A-Z]{3})[ -]?(\d[A-Z0-9]\d{2})(?![A-Z0-9])/.exec(n.replace(/CRLV ?(DIGITAL)?/g, ' ')) || /PLACA\s*:?\s*\n?\s*([A-Z]{3})-?(\d[A-Z0-9]\d{2})\b/.exec(u);
    if (!pl) return null;
    return fim({ tipo: 'VEICULO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'ATIVOS', 'VEÍCULOS'], competencia: (a => a ? { ano: a } : null)(ano(anoNome, +((/EXERCICIO\s*:?\s*\n?\s*(20\d{2})/.exec(u) || [])[1]), pastaAno && pastaAno.ano, (dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/) || {}).ano, anoArq)) }, 'documento do veículo (placa ' + pl[1] + pl[2] + ')');
  }
  if (/^VEICULO VENDIDO\b/.test(n)) {
    const m = /(\d{2})[./-](\d{2})[./-](20\d{2})/.exec(n);
    const a = ano(m && +m[3], anoNome, pastaAno && pastaAno.ano);
    if (!a) return null;
    return fim({ tipo: 'VENDA DE ATIVOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'VENDA DE ATIVOS', String(a)], competencia: { ano: a } }, 'venda de veículo');
  }
  // (lote 6, a) a apólice e a proposta de seguro: CONTÁBIL\SEGUROS\ANO (o da vigência, senão o da emissão)
  if (!/^BOLETO/.test(n) && (/\bAPOLICE\b|PROPOSTA DE SEGURO/.test(n) || /^[\s\S]{0,800}(APOLICE|PROPOSTA DE SEGURO)/.test(u))) {
    const vig = dataDe(/VIGENCIA[\s\S]{0,120}?(\d{2})\/(\d{2})\/(20\d{2})/), emi = dataDe(/EMISSAO[\s\S]{0,60}?(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = ano(vig && vig.ano, emi && emi.ano, anoNome, pastaAno && pastaAno.ano);
    if (!a) return null;
    return fim({ tipo: 'SEGURO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'SEGUROS', String(a)], competencia: { ano: a } }, 'apólice/proposta de seguro (o ano da ' + (vig ? 'vigência' : 'emissão') + ')');
  }
  // (d) o contrato e a proposta de prestação de serviço: SOCIETÁRIO\CONTRATOS\ANO; o ofício continua NAO_IDENTIFICADO
  if (!/OFICIO/.test(n) && (/^(\d+ )?(CONTRATO DE PRESTACAO|PROPOSTA|ADITIVO A PROPOSTA)\b/.test(n) || /^[\s\S]{0,300}CONTRATO DE PRESTACAO DE SERVICOS/.test(u))) {
    const dt = dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = ano(anoNome, dt && dt.ano, pastaAno && pastaAno.ano, anoArq);
    if (!a) return null;
    return fim({ tipo: 'CONTRATO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'CONTRATOS', String(a)], competencia: { ano: a } }, 'contrato/proposta de prestação de serviço');
  }
  // ---- as decisões do Vitor de 28/10/2026 (3ª leva: o que resta dos NÃO IDENTIFICADOS) ----
  const ehPlanilhaNome = /\.(xlsx?|xlsm|csv|ods)$/i.test(nome);
  // a data "27.12.24" / "14-01-25" do nome (dois dígitos no ano), quando o nome não tem o ano inteiro
  const anoCurtoDoNome = (m => m && anoOk(2000 + +m[3]) ? 2000 + +m[3] : null)(/(?:^|[^0-9])(\d{2})[.\-](\d{2})[.\-](\d{2})(?![0-9])/.exec(n));
  // (10) o mútuo sem banco (o contrato particular entre sócio e empresa, "Contrato de Mútuo - 10.08.2026.pdf"; o mútuo com banco e o contrato
  // de câmbio já têm a regra deles pelo conteúdo): CONTÁBIL\OPERAÇÕES DE CRÉDITO\ANO\EMPRÉSTIMO, sem a pasta do banco, nome original
  if (!ehPlanilhaNome && /\.(pdf|docx?|odt)$/i.test(nome) && (/^(\d+\s*[-.]?\s*)?(CONTRATO (PARTICULAR )?DE )?MUTUO\b/.test(n) || /^[\s\S]{0,300}CONTRATO (PARTICULAR )?DE MUTUO/.test(u))) {
    const dt = dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = ano(anoNome, anoCurtoDoNome, dt && dt.ano, pastaAno && pastaAno.ano, anoArq);
    if (!a) return null;
    return fim({ tipo: 'OPERACAO DE CREDITO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', String(a), 'EMPRÉSTIMO'], competencia: { ano: a } }, 'contrato de mútuo sem banco (OPERAÇÕES DE CRÉDITO\\ANO\\EMPRÉSTIMO, sem a pasta do banco)');
  }
  // (6) os outros contratos (locação, comodato, fornecimento, o contrato da empresa com terceiros): SOCIETÁRIO\CONTRATOS\ANO, nome original.
  // Ficam de fora (NÃO IDENTIFICADOS) os que têm destino próprio ou dúvida: o contrato social e as alterações, o câmbio, o empréstimo, o
  // financiamento e a cédula (OPERAÇÕES DE CRÉDITO), os lotes e quadras (a compra de veículo, fazenda e trator VAI para CONTRATOS, decisão do Vitor), o arrendamento
  // mercantil, o trabalhista (DP) e o contrato de banco só com número
  if (!ehPlanilhaNome && !/\.(txt|pfx|xml|ofx)$/i.test(nome) && (/^(\d+\s*[-.]?\s*)?CONTRATO\b/.test(n) || /^[\s\S]{0,200}\bCONTRATO (PARTICULAR )?DE (LOCACAO|COMODATO|PARCERIA|FRANQUIA|REPRESENTACAO|FORNECIMENTO)\b/.test(u))
    && !/SOCIAL|ALTERACAO|CONSTITUICAO|CONSOLIDAD|TRANSF\w* (DE )?EIRELI|CAMBIO|MUTUO|EMPRESTIMO|FINANC|CEDULA|CREDITO|PRONAMPE|\bBNB\b|SICOOB|\bCAIXA\b|BRADESCO|\bITAU\b|SANTANDER|\d+ MIL\b|LOTE|QUADRA|ARRENDAMENTO|CONSORCIO|TRABALHO|EXPERIENCIA|ESTAGIO|PARCELA|RECIBO|QUITACAO|TRATAMENTO|DISTRATO|\bROF\b|CONTRATO N[º°RO]{0,2}\.? ?\d|CONTRATO \d{5,}/.test(n)) {
    const dt = dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = ano(anoNome, anoCurtoDoNome, dt && dt.ano, pastaAno && pastaAno.ano, anoArq);
    if (!a) return null;
    return fim({ tipo: 'CONTRATO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'CONTRATOS', String(a)], competencia: { ano: a } }, 'contrato (SOCIETÁRIO\\CONTRATOS\\ANO)');
  }
  // (8) as planilhas soltas da 536 (CDL de Taiobeiras: "Pasta1.xlsx", "Receitas Associação.xlsx", a prestação de contas): CONTÁBIL\RELATÓRIOS ALTERDATA,
  // sem a pasta do ano, nome original; NÃO é PAPÉIS DE TRABALHO. O extrato do banco em planilha fica de fora (é extrato, não planilha solta)
  if (ehPlanilhaNome && !/EXTRATO|SICOOB|\bBANCO\b|\bBB\b/.test(n)) {
    const x = cliente();
    if (x && PLANILHA_SOLTA_CLIENTES.has(x.cliente)) {
      const a = ano(anoNome, anoCurtoDoNome, pastaAno && pastaAno.ano, anoArq);
      if (!a) return null;
      // a pasta "536 CDL DE TAIOBEIRAS" não confere com a razão do cadastro (0,8 < limiar): a decisão do Vitor é por cliente, o código da pasta vale
      return fim({ cliente: x.cliente, comoCliente: 'pastaConferida', tipo: 'PLANILHA DE CONTROLE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'RELATÓRIOS ALTERDATA'], competencia: { ano: a } }, 'planilha solta do cliente ' + x.cliente + ' (CONTÁBIL\\RELATÓRIOS ALTERDATA, sem a pasta do ano; não é papel de trabalho)');
    }
  }
  // (5) o que o cliente tomou e vai para FISCAL\RECEBIDOS, nome original (a filial só quando o cliente achado é a filial: a pasta do cliente
  // sem a filial dentro de uma pasta "FILIAL" é dúvida):
  //   a) a NFS-e tomada da HELLO cujo número ou data o PDF não traz (UUID.pdf, ByteDance, WebISS): a competência pelo nome ou pelas pastas
  //   b) o aviso de NFS-e do Mercado Livre/Osasco ("CLIQUE NO LINK ABAIXO PARA VISUALIZAR SUA NOTA FISCAL", "MÊS REF:03/2026")
  //   c) a invoice em dólar (Shopify: "$ 256,09 USD", "Fatura #534990765", "Pago em 25 de mai. de 2026")
  {
    const MESES3 = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
    const recebidoDe = (tipo, comp, porque) => {
      const x = cliente();
      if (!x || !comp) return null;
      const rz = norm((cad.porCod.get(x.cliente) || {}).razao || '');
      if (pastas.some(p => /\bFILIAL\b/.test(p)) && !/\bFILIAL\b/.test(rz)) return null;
      // a NFS-e tomada em RECEBIDOS\NFS-e TOMADAS (10/11/2026); o aviso e a invoice continuam soltos em RECEBIDOS
      return fim({ tipo, setor: 'FISCAL', fiscal: ['DOCS', 'RECEBIDOS'].concat(tipo === 'NFS-e PDF' ? [SUB_RECEBIDOS['NFS-e']] : []), competencia: comp }, porque);
    };
    const cliNfse = d.cliente != null ? cad.porCod.get(+d.cliente) : null;
    if (d.tipo === 'NFS-e PDF' && d.motivo === 'VOCABULARIO_AUSENTE' && cliNfse && /^HELLO NUTRITION\b/.test(norm(cliNfse.razao || ''))) {
      const docs = documentosDoTexto(bruto), { prestador, tomador } = papeisDaNfse(u, docs);
      const doTomador = tomador ? clientesDoDoc(tomador, cad) : [];
      const m = mesDe();
      if (prestador && !clientesDoDoc(prestador, cad).includes(cliNfse.codigo) && doTomador.length === 1 && doTomador[0] === cliNfse.codigo) {
        const comp = m || (a => a ? { ano: a } : null)(ano(anoNome, pastaAno && pastaAno.ano, anoArq));
        const r = comp && recebidoDe('NFS-e PDF', comp, 'NFS-e tomada pela HELLO, sem nº ou data legíveis no PDF (FISCAL\\RECEBIDOS, nome original)');
        if (r) return r;
      }
    }
    if (/CLIQUE NO LINK ABAIXO PARA VISUALIZAR SUA NOTA FISCAL/.test(u)) {
      const m = /MES REF:?\s*(\d{2})\/(20\d{2})/.exec(u) || /PERIODO:?\s*\d{2}\.(\d{2})\.(20\d{2})/.exec(u);
      const r = recebidoDe('AVISO DE NFS-E', m ? { mes: +m[1], ano: +m[2] } : mesDe(), 'aviso de NFS-e (o link da nota) tomado pelo cliente (FISCAL\\RECEBIDOS, nome original)');
      if (r) return r;
    }
    if (/\$\s*[\d.]+,\d{2}\s*USD/.test(u) && /(FATURA|INVOICE)\s*#?\s*\d{6,}/.test(u)) {
      const m = /PAGO EM (\d{1,2}) DE ([A-Z]{3})\.? DE (20\d{2})/.exec(u);
      const r = recebidoDe('INVOICE', m && MESES3[m[2]] ? { mes: MESES3[m[2]], ano: +m[3] } : mesDe(), 'invoice em dólar (USD) tomada pelo cliente (FISCAL\\RECEBIDOS, nome original)');
      if (r) return r;
    }
  }
  // (lote 6, b) a conta de consumo (CEMIG, COELBA, água, telefone): PAGAMENTOS DE FORNECEDORES\ANO\MÊS\<CONCESSIONÁRIA>
  const conc = CONCESSIONARIA.exec(n);
  if (conc) {
    // (25/11/2026, decisão do dono: "CEMIG e COPASA também vão para pagamentos de fornecedores") sem o mês no nome, na pasta ou no vencimento legível: o do nome do
    // zip/pasta de movimento ("OUT-2026", "10.2026"), como no pagamento de fornecedor
    const m = mesDe() || mesDoNomeDaPasta(rel) || mesNumericoDaPasta(rel);
    if (!m) return null;
    // (Vitor, 02/11/2026, 6ª rodada, decisão 2; substitui a de 27/10/2026, que mandava para a matriz) na pasta que junta a matriz 413 e as filiais, a conta de consumo
    // escaneada não vai mais para a matriz por falta de outro cliente: vale o CNPJ inteiro de um cliente do grupo, o código no começo do nome ou a inscrição estadual legível
    // que confere com UM cliente só do cadastro (a 453); sem nenhum deles, ou com dois dizendo clientes diferentes, fica em NÃO IDENTIFICADOS
    const qc = quemDaContaDeConsumoNoGrupo(rel, nome, bruto, u, cad);
    if (qc && qc.cliente == null) { d.evidencias = (d.evidencias || []).concat(qc.porque + ': fica em NÃO IDENTIFICADOS (Vitor, 02/11/2026)'); return null; }
    if (qc) { c = { cliente: qc.cliente, conf: 0.9, como: qc.como }; ev.push(qc.porque); }
    // (25/11/2026, decisão do dono: "CEMIG vai para a matriz") FORA da pasta do grupo, sem o CNPJ inteiro nem outra pista do cliente: a conta que traz só o nome da
    // empresa (e o CNPJ mascarado, "12.3**.***/****-**") que bate com a matriz e as filiais de UMA raiz de CNPJ vai para a matriz dessa raiz
    if (!qc && !cliente()) {
      const nomes = clientesPeloNomeNoTexto(bruto.slice(0, 3000), cad);
      const mz = nomes.length > 1 ? matrizDaRaiz(nomes, cad, rel) : null;
      if (mz != null) { c = { cliente: mz, conf: 0.85, como: 'nome' }; ev.push('conta de consumo com o nome da matriz e das filiais (' + nomes.join(', ') + ', a mesma raiz de CNPJ) e sem o CNPJ inteiro: a matriz ' + mz + ' (decisão do dono, 25/11/2026)'); }
    }
    return fim({ tipo: 'CONTA DE CONSUMO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(m.ano), dois(m.mes), conc[1]], competencia: { mes: m.mes, ano: m.ano } }, 'conta de consumo (' + conc[1] + ', o mês pelo nome, pela pasta ou pelo vencimento)');
  }
  // (lote 6, e) o DAJE (custas do cartório): PAGAMENTOS DE FORNECEDORES\ANO\MÊS\DAJE; a DCF: FISCAL\<regime>\03. DOCUMENTOS FISCAIS
  if (/^DAJE\b/.test(n) || /^[\s\S]{0,1500}\bDAJE\b/.test(u) && /CARTORIO/.test(u)) {
    // (29/10/2026, Vitor: "DAJE → pagamento a fornecedor") sem o mês no nome nem na pasta ("MAT_4610_-_daje_…" na pasta "NOTAS E BOLETOS FREEDOM JUN-2025"): o mês do "PAGÁVEL ATÉ" da guia;
    // "DATA DE EMISSÃO / PAGÁVEL ATÉ" trazem as duas datas seguidas, e a segunda é o vencimento
    const dd = /(\d{2})\/(\d{2})\/(20\d{2})\s+(\d{2})\/(\d{2})\/(20\d{2})/.exec(u.slice(0, 3000));
    const m = mesDe() || (dd && /DOCUMENTO DE ARRECADACAO JUDICIAL E EXTRAJUDICIAL/.test(u) && +dd[5] >= 1 && +dd[5] <= 12 && anoOk(+dd[6]) ? { mes: +dd[5], ano: +dd[6] } : null);
    if (!m) return null;
    return fim({ tipo: 'DAJE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(m.ano), dois(m.mes), 'DAJE'], competencia: { mes: m.mes, ano: m.ano } }, 'DAJE (custas do cartório)');
  }
  if (/^DCF\b/.test(n) || /^[\s\S]{0,600}DEMONSTRACAO DO FLUXO DE CAIXA/.test(u)) {
    const p = periodoEscrito(u) || periodoLivre(u.slice(0, 1500));
    const a = ano(p && p.ate.ano, anoNome, pastaAno && pastaAno.ano);
    if (!a) return null;
    return fim({ tipo: 'DCF', setor: 'FISCAL', fiscal: ['DOCS'], competencia: { ano: a } }, 'DCF (demonstração do fluxo de caixa)');
  }
  // (a) a planilha de controle
  // (só a planilha; o PDF só no cálculo do ICMS ST: o "Faturamento PJ 01.09.2022.pdf" é outra coisa)
  if (PLANILHA_DE_CONTROLE.test(n) && (/\.(xlsx?|xlsm|csv|ods)$/i.test(nome) || /^(CALCULO ICMS|FA[RT]+URAMENTO\b)/.test(n))) {
    const a = ano(anoNome, pastaAno && pastaAno.ano, anoArq);
    if (!a) return null;
    return fim({ tipo: 'PLANILHA DE CONTROLE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'RELATÓRIOS ALTERDATA'], competencia: { ano: a } }, 'planilha de controle (o ano ' + (a === anoNome ? 'do nome' : pastaAno && a === pastaAno.ano ? 'da pasta' : 'da data do arquivo') + ', sem a pasta do ano)');
  }
  // ---- as respostas do Vitor de 29/10/2026 (o que restou dos NÃO IDENTIFICADOS): o que vai para uma pasta ----
  const ehDocTexto = /^(pdf|docx?|odt)$/.test(extNome);
  const dataDoDoc = (dataDe(/(\d{2})\/(\d{2})\/(20\d{2})/) || {}).ano;
  const emLicitacao = pastas.some(p => /\bLICITACAO\b/.test(p));
  // o dono do documento: o CNPJ/CPF de OUTRO cliente no conteúdo vence a pasta (o titular vence a pasta), então a regra não decide
  const doOutroCliente = (txt, cod) => documentosDoTexto(txt).some(x => clientesDoDoc(x.doc, cad).some(c => c !== cod));
  // (5) as despesas da FAST (a aeronave: mensalidade, inspeção, tarifa, abastecimento, despesa de viagem do piloto, relatório periódico):
  // CONTÁBIL\OUTROS DOCUMENTOS\ANO, nome original
  if (ehDocTexto && /(^|[^A-Z])(PT[ -]?[A-Z]{3}|FOX ?BRAVOS?|BRAVO FOX|N2F|PILOT[OA]?S?|DESP(ESAS?)?\.? (DE )?VIAGEM|TARIFAS? AEROPORTUARIAS?|RELATORIO PERIODICO|INSPECAO DE \d+|SEVEN?[FT]LY|ABASTECIMENTO|AEROPORTO|SARAIVA COMBUSTIVEL)([^A-Z]|$)/.test(n + ' ' + u.slice(0, 1200))) {
    const x = cliente();
    if (x && CLIENTES_DE_AERONAVE.has(x.cliente) && ((pastaAno && pastaAno.mes) || pastas.some(p => /COMPROVANTES|PAGTOS|PAGAMENTOS|NOTAS E RECIBOS|BOLETOS/.test(p)))) {
      const a = ano(pastaAno && pastaAno.ano, anoNome, dataDoDoc, anoArq);
      if (a) return fim({ tipo: 'OUTROS DOCUMENTOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OUTROS DOCUMENTOS', String(a)], competencia: { ano: a } }, 'despesa da FAST (aeronave) em OUTROS DOCUMENTOS§29');
    }
  }
  // (5) licitação (edital, ata de registro de preços, credenciamento, inexigibilidade, declarações e envelope da habilitação, atestado) e proposta
  // (a do fornecedor também): SOCIETÁRIO\CONTRATOS\ANO, nome original. A pasta "LICITAÇÃO", ou as palavras da licitação no nome ou no texto
  // (o "credenciamento" do município para emitir nota não é licitação)
  const verboLicitacao = /(^|[^A-Z])(EDITAL|PREGAO|REGISTRO DE PRECOS?|INEXIGIBILIDADE|CONCORRENCIA|LICITACAO)([^A-Z]|$)/;
  const peca = /(^|[^A-Z])(EDITAL|ATA|PREGAO|CREDENCIAMENTO|INEXIGIBILIDADE|DECLARACAO|DECLARACOES|ENVELOPE|ATESTADO|PROPOSTA|HABILITACAO)([^A-Z]|$)/.test(n);
  const semSeguro = !/SEGURO|PRESTAMISTA|APOLICE/.test(n + ' ' + u.slice(0, 1500));
  const ehProposta = /(^|[^A-Z])PROPOSTA([^A-Z]|$)/.test(n) && semSeguro;
  if (ehDocTexto && (ehProposta || (peca && (emLicitacao || verboLicitacao.test(n) || verboLicitacao.test(u.slice(0, 2000)))))) {
    const a = ano(anoNome, pastaAno && pastaAno.ano, dataDoDoc, anoArq);
    if (a) return fim({ tipo: 'CONTRATO', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'CONTRATOS', String(a)], competencia: { ano: a } }, ehProposta ? 'proposta (SOCIETÁRIO\\CONTRATOS\\ANO)§29' : 'licitação (SOCIETÁRIO\\CONTRATOS\\ANO)§29');
  }
  // (4) a declaração e a procuração (Word ou PDF): CONTÁBIL\OUTROS DOCUMENTOS\ANO; a declaração de inventário segue o que já era (PAPÉIS DE TRABALHO);
  // a declaração da Receita (DMED, IRPF, DIRF, DEFIS, DCTF, ECF) não é esta
  // (01/11/2026) a "DECLARAÇÃO DE INVENTARIO 2023.docx" na pasta "INVENTÁRIO - DEFIS - REINF": o DEFIS do nome da PASTA não a faz declaração da Receita (o nome do
  // arquivo diz inventário); para as outras declarações a pasta continua valendo
  const declInventario = /^(\d+\s*-?\s*)?DECLARACAO DE INVENTARIO\b/.test(n);
  if ((ehDocTexto || ehWord) && /^(\d+\s*-?\s*)?(SISCOMEX\s*-?\s*)?(DECLARACAO|DECLARACOES|PROCURACAO|PROCURACOES)\b/.test(n) && !/\bR\$|\bNFS?E?\b|BOLETO/.test(n)
    && !/DMED|IRPF|IMPOSTO SOBRE A RENDA|DIRF|DEFIS|DCTF|\bECF\b|SECRETARIA (ESPECIAL )?DA RECEITA/.test(u.slice(0, 2500) + (declInventario ? '' : ' ' + pastas.join(' ')))) {
    const a = ano(anoNome, pastaAno && pastaAno.ano, dataDoDoc, anoArq);
    if (a) {
      const inv = /INVENTARIO/.test(n);
      return fim({ tipo: inv ? 'PAPEL DE TRABALHO' : 'OUTROS DOCUMENTOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', inv ? 'PAPÉIS DE TRABALHO' : 'OUTROS DOCUMENTOS', String(a)], competencia: { ano: a } }, inv ? 'declaração de inventário (PAPÉIS DE TRABALHO)§29' : 'declaração/procuração (OUTROS DOCUMENTOS)§29');
    }
  }
  // (Vitor, 30/10/2026, 4ª rodada, decisão 3) a maquininha em planilha (o InfinitePay .csv, a Rede .xlsx, o PagBank e a Cielo .xls, a Stone .csv), na pasta conferida do
  // cliente: CONTÁBIL\EXTRATOS\ANO\MÊS\MAQUININHAS\<OPERADORA>, "MM-AAAA.ext" (como os recebíveis em PDF; " - PRONTO" quando o nome diz que é a planilha pronta para importar,
  // para não se confundir com a original do mesmo mês). A operadora pelo nome ou pela pasta (o conteúdo só com a assinatura própria da exportação, o "STONECODE"); o
  // conteúdo não pode dizer outra operadora nem outro cliente. O mês pelo nome, senão pelo período escrito, senão pela pasta de origem
  if (/^(xlsx?|xlsm|csv|ods)$/.test(extNome) && d.tipo !== 'EXTRATO' && !/\bEXTRATO\b/.test(n)) {
    const linhasPl = (entrada.planilha || []).slice(0, 40).map(l => (l || []).join(' | '));
    const topoPl = norm(linhasPl.slice(0, 5).join('\n'));
    const ops = s => OPERADORAS_MAQUININHA.filter(([, re]) => re.test(' ' + s.replace(/[^A-Z0-9]+/g, ' ') + ' ')).map(([b]) => b);
    const doNomeOuPasta = [...new Set(ops(n).concat(...pastas.slice(-2).map(ops)))];
    const doTopo = ops(topoPl);
    const op = doNomeOuPasta.length === 1 ? doNomeOuPasta[0] : !doNomeOuPasta.length && /\bSTONE ?CODE\b/.test(topoPl) ? 'STONE' : null;
    if (op && doTopo.every(b => b === op)) {
      const x = cliente();
      if (x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como) && !doOutroCliente(linhasPl.join('\n'), x.cliente)) {
        const pe = periodoEscrito(norm(linhasPl.join('\n')));
        const doNome = competenciaDoNome(nome);
        const comp = doNome || (pe ? { mes: pe.ate.mes, ano: pe.ate.ano } : null) || (pastaAno && pastaAno.mes ? { mes: pastaAno.mes, ano: pastaAno.ano } : null);
        const diverge = doNome && pe && (pe.ate.mes !== doNome.mes || pe.ate.ano !== doNome.ano);
        if (comp && !diverge) {
          const pronto = /\bPRONTO\b/.test(n) ? ' - PRONTO' : '';
          return fim({ tipo: 'MAQUININHAS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'EXTRATOS', String(comp.ano), dois(comp.mes), 'MAQUININHAS', op], competencia: comp, nomeFinal: mesAno(comp) + pronto + '.' + extNome },
            'maquininha em planilha (' + op + ' pelo ' + (doNomeOuPasta.length ? 'nome ou pela pasta' : 'conteúdo') + ', o mês ' + mesAno(comp) + ')§30');
        }
      }
    }
  }
  // (Vitor, 30/10/2026, 4ª rodada, decisão 4) o "Relatório de Notas Fiscais Lançadas" da prefeitura (o ISS de Divisa Alegre): o relatório é do PRESTADOR, o CNPJ que abre cada
  // linha (seguido do CNPJ/CPF do tomador); o tomador que também é cliente (a 277) não o faz ambíguo. Um prestador só, cliente do cadastro, com a razão escrita: FISCAL\<regime>\
  // RELATÓRIOS ALTERDATA\ANO dele (a regra do relatório fiscal do sistema), esteja na pasta de quem estiver; mais de um prestador ou nenhum: NÃO IDENTIFICADO
  if (extNome === 'pdf' && /^[\s\S]{0,300}RELATORIO DE NOTAS FISCAIS LANCADAS[\s\S]{0,300}MUNICIPIO DE/.test(u)) {
    const prest = new Set([...bruto.matchAll(/([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})[ \t]*\n[ \t]*(?:[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})[ \t]*\n/g)].map(m => limparDocumento(m[1])));
    const cods = prest.size === 1 ? clientesDoDoc([...prest][0], cad) : [];
    const cli = cods.length === 1 ? cad.porCod.get(cods[0]) : null;
    const semPont = s => ' ' + s.replace(/[^A-Z0-9]+/g, ' ').trim() + ' ';   // "G.A.S SAUDE" = "G A S SAUDE"
    if (cli && semPont(u).includes(semPont(norm(nomeNormalizado(cli.razao)).split(/\s+/).slice(0, 3).join(' ')))) {
      // o ano e o mês pelas datas de emissão das linhas (um só), senão pela pasta de origem; com o mês, o nome leva o mês ("relatorio.pdf" de cada mês
      // na mesma pasta do ano viraria "relatorio (2).pdf", "(3)"…); sem o mês, o nome original
      const datas = [...u.matchAll(/\b\d{2}\/(\d{2})\/(20\d{2})\b/g)].filter(m => anoOk(+m[2]));
      const anos = new Set(datas.map(m => +m[2])), meses = new Set(datas.map(m => m[2] + '-' + m[1]));
      const a = anos.size === 1 ? [...anos][0] : pastaAno && pastaAno.ano;
      const mes = meses.size === 1 ? +[...meses][0].slice(5) : pastaAno && pastaAno.mes && pastaAno.ano === a ? pastaAno.mes : null;
      const cf = a ? caminhoRelatorioFiscal(cad, cli.codigo, a) : null;
      if (cf && ARVORE[cf[1]]) {
        const nomeF = mes ? mesAno({ mes, ano: a }) + ' - RELATORIO DE NOTAS FISCAIS LANCADAS.pdf' : nome;
        ev.push('relatório de notas fiscais lançadas da prefeitura: o prestador de todas as linhas é o cliente ' + cli.codigo + ' (o CNPJ ' + [...prest][0] + '); FISCAL\\' + cf[1] + '\\RELATÓRIOS ALTERDATA\\' + a + ' (Vitor, 30/10/2026)');
        return finalizar({ acao: 'ARQUIVAR', cliente: cli.codigo, comoCliente: 'doc', confianca: 0.9, tipo: 'RELATORIO FISCAL', setor: 'FISCAL', caminho: cf, competencia: mes ? { mes, ano: a } : { ano: a }, evidencias: ev, nomeOriginal: nome, nomeFinal: nomeF, ocr: entrada.ocr || null, anoPista: pastaAno, fonte: 'relatório de notas lançadas da prefeitura (Vitor, 30/10/2026)' }, ctx);
      }
    }
  }
  // (5) a fatura de locação emitida pelo cliente (a "Receita de Locação" da 441: o CNPJ e o nome dele no cabeçalho): é receita,
  // FISCAL\<regime>\03. DOCUMENTOS FISCAIS\EMITIDOS\RELATÓRIO MENSAL\ANO, nome original (Vitor, 30/10/2026, 4ª rodada, decisão 1: como as faturas da 417, 572 e 568;
  // era EMITIDOS, sem o RELATÓRIO MENSAL\ANO)
  if (extNome === 'pdf' && /^[\s\S]{0,2500}FATURA DE LOCACAO/.test(u)) {
    const x = cliente(), cli = x && cad.porCod.get(x.cliente);
    if (cli && cli.doc && documentosDoTexto(bruto).some(y => y.doc === cli.doc) &&
       u.includes(norm(nomeNormalizado(cli.razao)).split(/\s+/).slice(0, 2).join(' ')) && pastas.some(p => /RECEITA|LOCACAO|FATURAMENTO/.test(p))) {
      const a = ano(anoNome, pastaAno && pastaAno.ano, dataDoDoc, anoArq);
      if (a) return fim({ tipo: 'FATURA DE LOCACAO', setor: 'FISCAL', fiscal: ['DOCS', 'EMITIDOS', 'RELATÓRIO MENSAL', String(a)], competencia: { ano: a } }, 'fatura de locação emitida pelo cliente (receita: EMITIDOS\\RELATÓRIO MENSAL\\' + a + ')§30');
    }
  }
  // (5b) (Vitor, 29/10/2026, 3ª rodada, decisão 11) a fatura de locação emitida pela 417, pela 572 ou pela 568 (o modelo "FATURA DE LOCAÇÃO … CNPJ: <emitente> INS. EST.: … CONFORME LEI
  // COMPLEMENTAR Nº 116/2003"), esteja na pasta do emitente ou na do tomador: FISCAL\<regime>\03. DOCUMENTOS FISCAIS\EMITIDOS\RELATÓRIO MENSAL\ANO do EMITENTE, nome original. O
  // emitente é o CNPJ do cabeçalho; o ano pelo número da fatura ("006/2026"), senão pelo nome ou pela pasta de origem
  if (extNome === 'pdf' && /^[\s\S]{0,3000}FATURA DE LOCACAO/.test(u) && /CONFORME LEI COMPLEMENTAR|ATIVIDADE (SEM INCIDENCIA|NAO SUJEITA)/.test(u)) {
    const mEmit = /\bCNPJ:\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})\s*INS\.?\s*EST/.exec(u);
    const emit = mEmit ? unico(clientesDoDoc(limparDocumento(mEmit[1]), cad)) : null;
    if (emit != null && FATURA_LOCACAO_EMITIDA_CLIENTES.has(emit)) {
      const reg = (cad.porCod.get(emit) || {}).regime;
      const nf = /\b\d{1,4}\/(20\d{2})\s*EMITIDA EM/.exec(u);
      const a = ano(nf && +nf[1], anoNome, pastaAno && pastaAno.ano);
      if (a && reg && ARVORE[reg]) {
        ev.push('fatura de locação emitida pelo cliente ' + emit + ' (o CNPJ ' + mEmit[1] + ' no cabeçalho): EMITIDOS\\RELATÓRIO MENSAL\\' + a + ', nome original (Vitor, 29/10/2026)');
        return finalizar({ acao: 'ARQUIVAR', cliente: emit, comoCliente: 'doc', confianca: 0.9, tipo: 'FATURA DE LOCACAO', setor: 'FISCAL', fiscal: ['DOCS', 'EMITIDOS', 'RELATÓRIO MENSAL', String(a)], competencia: { ano: a }, evidencias: ev, nomeOriginal: nome, nomeFinal: nome, ocr: entrada.ocr || null, anoPista: pastaAno, fonte: 'fatura de locação emitida (Vitor, 29/10/2026)' }, ctx);
      }
    }
  }
  // ---- as decisões do Vitor de 30/10/2026 (5ª rodada dos NÃO IDENTIFICADOS) ----
  // o cliente CERTO (o CNPJ, a conta, o arquivo confirmado ou a pasta conferida, código e nome), sem o CNPJ de OUTRO cliente no conteúdo e sem a pasta de origem dizer outro;
  // o arquivo vai direto pelo finalizar (o cliente é o decidido aqui, nunca trocado depois)
  const certo = x => !!x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como) && !doOutroCliente(bruto, x.cliente) && pastaNaoContradiz(rel, x.cliente, cad);
  // o cliente (d.cliente vem sem o "como" quando a regra não reconheceu o tipo, e a pasta fraca não serve): o CNPJ/CPF de UM cliente escrito no documento; sem nenhum, a pasta de
  // origem conferida (código e nome); o CNPJ de dois clientes, a pasta fraca ou só a matriz do grupo do mapa: nenhum
  const clienteCerto = () => {
    const doTexto = [...new Set(documentosDoTexto(bruto).flatMap(y => clientesDoDoc(y.doc, cad)))];
    if (doTexto.length > 1) return null;
    if (doTexto.length === 1) return { cliente: doTexto[0], como: 'doc', conf: 0.95 };
    const sub = clienteDaPasta(rel, cad);
    return sub && sub.forte && (d.cliente == null || +d.cliente === sub.codigo) ? { cliente: sub.codigo, como: 'pastaConferida', conf: 0.9 } : null;
  };
  const fim30 = (x, o, porque) => {
    ev.push(porque + ' (Vitor, 30/10/2026)');
    return finalizar(Object.assign({ acao: 'ARQUIVAR', cliente: x.cliente, comoCliente: x.como, confianca: Math.min(x.conf || 0.9, 0.9), evidencias: ev, nomeOriginal: nome, nomeFinal: nome, ocr: entrada.ocr || null, anoPista: pastaAno, fonte: 'NÃO IDENTIFICADOS, 5ª rodada (Vitor, 30/10/2026)' }, o), ctx);
  };
  // só o que as regras não reconheceram (o PDF sem tipo): a nota, o CT-e, a guia e o extrato que falharam por outro motivo não mudam de destino por estas regras
  const semTipo = !d.tipo || d.tipo === 'PDF';
  const dataDeRotulo = re => { const m = re.exec(u); return m && +m[2] >= 1 && +m[2] <= 12 && anoOk(+m[3]) ? { dia: +m[1], mes: +m[2], ano: +m[3] } : null; };
  // (decisão 7) a transferência entre contas do SISBB ("TRANSFERÊNCIA ENTRE CONTAS CORRENTES", o cliente de origem e o favorecido com agência e conta): EXTRATOS\ANO\MÊS\
  // COMPROVANTES\BANCO DO BRASIL do cliente dono de uma das contas no cadastro (as contas de dois clientes diferentes: NÃO IDENTIFICADO), nome original
  if (extNome === 'pdf' && semTipo && /SISBB|SISTEMA DE INFORMACOES BANCO DO BRASIL/.test(u.slice(0, 600)) && /TRANSFERENCIA ENTRE CONTAS/.test(u.slice(0, 1500))) {
    const pares = [...u.matchAll(/AGENCIA\s*:?\s*(\d{1,5}-[\dX])\s+CONTA\s*:?\s*([\d.]{3,15}-[\dX])/g)].map(m => ({ agencia: numeroDeConta(m[1]), conta: numeroDeConta(m[2]) })).filter(p => p.agencia && p.conta);
    const donos = new Set(pares.flatMap(p => clientesPelasContas([p], 'BANCO DO BRASIL', cad).clientes));
    const dt = dataDeRotulo(/\bDATA\s*:\s*(\d{2})\/(\d{2})\/(20\d{2})/) || dataDeRotulo(/(\d{2})\/(\d{2})\/(20\d{2})\s*-?\s*AUTO-?\s?ATENDIMENTO/);
    if (donos.size === 1 && dt) {
      const x = { cliente: [...donos][0], como: 'conta', conf: 0.95 };
      if (certo(x) && (d.cliente == null || d.cliente === x.cliente || d.comoCliente !== 'doc'))
        return fim30(x, { tipo: 'COMPROVANTE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'EXTRATOS', String(dt.ano), dois(dt.mes), 'COMPROVANTES', 'BANCO DO BRASIL'], competencia: { mes: dt.mes, ano: dt.ano }, bancoPeloConteudo: true },
          'transferência entre contas do BB (SISBB): a conta ' + pares.map(p => p.agencia.base + '/' + p.conta.base).join(' × ') + ' é do cliente ' + x.cliente + ' no cadastro; EXTRATOS\\' + dt.ano + '\\' + dois(dt.mes) + '\\COMPROVANTES\\BANCO DO BRASIL');
    }
  }
  // (decisão 8) a operação de crédito sem o número do contrato: a proposta de utilização de crédito (BB Giro), o CET (custo efetivo total) e a cédula: OPERAÇÕES DE CRÉDITO\ANO\
  // <TIPO>\<BANCO> (a árvore de sempre; o tipo EMPRÉSTIMO quando o documento não diz financiamento ou consórcio), nome original; a data e o banco escritos no documento, o
  // número opcional. O extrato e a evolução da operação continuam de fora
  if (extNome === 'pdf' && (semTipo || d.tipo === 'OPERACAO DE CREDITO') && /PROPOSTA DE UTILIZACAO DE CREDITO|\bBB GIRO\b|CUSTO EFETIVO TOTAL|\bCEDULA DE CREDITO\b/.test(u.slice(0, 5000)) && !/EXTRATO DE (EMPRESTIMOS?|OPERACAO)|EVOLUCAO (CONTRATUAL|DA DIVIDA)/.test(u.slice(0, 600))) {
    const x = clienteCerto();
    const bancoOp = bancoDoTexto(bruto, true);
    const dt = dataDeRotulo(/CONTRATO N[RO]?[º°.]*\s*[\d.\/-]+,?\s*DE\s*(\d{2})\/(\d{2})\/(20\d{2})/) || dataDeRotulo(/DATA (?:DO DESEMBOLSO|DA CONTRATACAO|DE CONTRATACAO|DA OPERACAO|DE EMISSAO|DA EMISSAO|DA PROPOSTA)\s*:?\s*(\d{2})\/(\d{2})\/(20\d{2})/);
    if (certo(x) && bancoOp && dt) {
      const tipoOp = /CONSORCIO/.test(u) ? 'CONSÓRCIO' : /\bFINANCIAMENTO DE |FINAME/.test(u.slice(0, 1500)) ? 'FINANCIAMENTO' : 'EMPRÉSTIMO';
      return fim30(x, { tipo: 'OPERACAO DE CREDITO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', String(dt.ano), tipoOp, bancoOp], competencia: { ano: dt.ano } },
        'operação de crédito (proposta, CET ou cédula) sem o número do contrato: o banco (' + bancoOp + ') e a data (' + dois(dt.dia) + '/' + dois(dt.mes) + '/' + dt.ano + ') escritos; OPERAÇÕES DE CRÉDITO\\' + dt.ano + '\\' + tipoOp + '\\' + bancoOp);
    }
  }
  // (decisão 9) o compromisso de compra e venda de lote (o "QUADRO RESUMO DO INSTRUMENTO PARTICULAR DE COMPROMISSO DE VENDA E COMPRA", LOTE e QUADRA; a 468 e a 575 compram):
  // CONTÁBIL\VENDA DE ATIVOS\ANO, nome original; o cliente é o comprador ou o vendedor com o CNPJ escrito; o ano pelo nome ou pela pasta de origem (a data do registro do
  // loteamento no CRI não é a do contrato)
  if (extNome === 'pdf' && semTipo && /COMPROMISSO DE (COMPRA E VENDA|VENDA E COMPRA)/.test(u.slice(0, 800)) && /\bLOTE\b/.test(u) && /\bQUADRA\b/.test(u)) {
    const x = clienteCerto(), cli = x && cad.porCod.get(x.cliente);
    const a = ano(anoNome, pastaAno && pastaAno.ano, anoArq);
    if (certo(x) && cli && cli.doc && documentosDoTexto(bruto).some(y => y.doc === cli.doc) && a)
      return fim30(x, { tipo: 'VENDA DE ATIVOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'VENDA DE ATIVOS', String(a)], competencia: { ano: a } }, 'compromisso de compra e venda de lote (o CNPJ do cliente no contrato): VENDA DE ATIVOS\\' + a);
  }
  // (decisão 10) o estoque e o inventário em PDF (relatório de estoque, inventário de produtos, movimentação de estoque, estoque consolidado, declaração e carta de inventário):
  // CONTÁBIL\PAPÉIS DE TRABALHO\ANO, nome original (antes ia para RELATÓRIOS ALTERDATA, como relatório do sistema); o ano pelo nome, pelo período ou data-base escritos, pela pasta
  if (extNome === 'pdf' && semTipo && (/RELATORIO DE ESTOQUE|ESTOQUE POR GRUPO|INVENTARIO D[OE] (PRODUTOS|ESTOQUE)|MOVIMENTACAO (DE )?ESTOQUE|ESTOQUE CONSOLIDADO|DECLARACAO DE INVENTARIO|CARTA DE BALANCO/.test(u.slice(0, 1500))
    || /(^|[^A-Z])(REL ?)?(ESTOQUES?|I[N]?VENTARIOS?|RELINVENTARIO|RELAT DE ESTOQUE)([^A-Z]|$)/.test(n))) {
    const x = clienteCerto(), cli = x && cad.porCod.get(x.cliente);
    const temCliente = cli && (x.como === 'pastaConferida' || documentosDoTexto(bruto).some(y => clientesDoDoc(y.doc, cad).includes(cli.codigo)) || clientesPeloNomeNoTexto(bruto.slice(0, 2000), cad).includes(cli.codigo));
    const p = periodoEscrito(u) || periodoLivre(u.slice(0, 1500));
    const base = dataDeRotulo(/(\d{2})\/(\d{2})\/(20\d{2})\s*\n?\s*DATA BASE/) || dataDeRotulo(/DATA(?: BASE)?\s*:\s*(\d{2})\/(\d{2})\/(20\d{2})/);
    const a = ano(anoNome, (competenciaDoNome(nome) || {}).ano, anoCurtoDoNome, p && p.ate.ano, base && base.ano, pastaAno && pastaAno.ano, anoArq);
    if (certo(x) && temCliente && a)
      return fim30(x, { tipo: 'PAPEL DE TRABALHO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAPÉIS DE TRABALHO', String(a)], competencia: { ano: a } }, 'estoque/inventário em PDF: PAPÉIS DE TRABALHO\\' + a);
  }
  // (decisão 10) o "BALANÇO AAAA - <nome>" (a conta do CMV do ano, que as regras liam como DEFIS sem ano): PAPÉIS DE TRABALHO\AAAA, o ano do nome; o <nome> tem de ser o do
  // cliente (uma palavra distintiva da razão, da fantasia ou de outro nome dele: "FLAVIA - TORRA TORRA" na Torra Torra; o balanço de outra empresa na pasta dele fica de fora)
  {
    const bal = (semTipo || d.tipo === 'DEFIS') && /^BALANCO (20\d{2}) - (.+)$/.exec(n);
    const x = bal && clienteCerto(), cli = x && cad.porCod.get(x.cliente);
    const doNome = s => textoDeNome(s).trim().split(' ').filter(w => w.length >= 4 && !/^(LTDA|EIRELI|COMERCIO|INDUSTRIA|SERVICOS|EMPRESA|FILIAL|MATRIZ)$/.test(w));
    if (bal && anoOk(+bal[1]) && cli && certo(x) && [cli.razao, cli.fantasia].concat(cli.outrosNomes || []).filter(Boolean).flatMap(doNome).some(w => doNome(bal[2]).includes(w)))
      return fim30(x, { tipo: 'PAPEL DE TRABALHO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAPÉIS DE TRABALHO', bal[1]], competencia: { ano: +bal[1] } }, '"BALANÇO ' + bal[1] + ' - ' + bal[2] + '": PAPÉIS DE TRABALHO\\' + bal[1] + ', o ano do nome');
  }
  // (decisão 11) as guias e taxas sem regra (a taxa do INEMA no DAE da Bahia, a TFLF/TLLF e o IPTU da prefeitura, o DAM de Cândido Sales, a GRF do FGTS) e as notas de comunicação
  // e de serviço (a NFCom e a nota de comunicação modelo 21 da Fibraxx e de outras, a NFS-e de Barueri, a conta da Light): CONTÁBIL\PAGAMENTOS DE FORNECEDORES\ANO\MÊS\<ÓRGÃO
  // ou FORNECEDOR>, como a TFAMG e o IBAMA; nome original; o mês pelo vencimento (a guia) ou pelo nome, pela pasta de origem e pela emissão (a nota)
  if (extNome === 'pdf' && semTipo) {
    const topo = u.slice(0, 3000);
    const orgao = /ESPECIFICACAO DA RECEITA[\s\S]{0,160}\bINEMA\b/.test(topo) ? 'INEMA'
      : /PREFEITURA|MUNICIPIO|MUNICIPAL/.test(topo) && (/\b(TFLF|TLLF)\b/.exec(topo) || [])[1] || (/PREFEITURA|MUNICIPIO|MUNICIPAL|DARM/.test(topo) && /\bIPTU\b/.test(topo + ' ' + n) ? 'IPTU' : null)
      || (/PREFEITURA MUNICIPAL DE\s*\n?\s*CANDIDO SA/.test(u) && /\bDAM\b|DAM DE RECEITAS/.test(u) && !/\bISS(QN)?\b|IMPOSTO SOBRE SERVICOS/.test(u + ' ' + n) ? 'PREFEITURA DE CANDIDO SALES' : null)
      || (/GRF - GUIA DE RECOLHIMENTO DO FGTS/.test(topo) ? 'GRF' : null);
    const comunicacao = /DOC\.? AUXILIAR DA NOTA FISCAL FATURA DE SERVICOS DE COMUNICACAO ELETRONICA|NOTA FISCAL DE SERVICO DE COMUNICACAO|NOTA FISCAL DE PRESTACAO\s*\n?\s*SERVICO DE COMUNICACAO/.test(topo);
    const barueri = /PREFEITURA MUNICIPAL DE BARUERI[\s\S]{0,300}NOTA FISCAL ELETRONICA DE SERVICOS/.test(topo);
    const light = /\bLIGHT\b/.test(u.slice(0, 400)) && /60\.?\s?444\.?\s?437/.test(topo);
    if (orgao || comunicacao || barueri || light) {
      const limpa = t => { const s = nomeSeguro(semAcento(nomeNormalizado(String(t || '').replace(/\(?[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}\)?/g, ' ').trim()))).toUpperCase(); return /[A-Z]{3}/.test(s) ? s : null; };
      const fornecedor = orgao || (light ? 'LIGHT' : null)
        || (barueri ? limpa((/PRESTADOR DE SERVICOS\s*\n\s*([^\n]{3,80})\n/.exec(topo) || [])[1]) : null)
        || limpa((/RAZAO SOCIAL:\s*([^\n]{3,80})/.exec(topo) || [])[1]) || limpa((/(?:^|\n)\s*([A-Z0-9][A-Z0-9 .&-]{2,60}?)\s*NOTA FISCAL DE SERVICO DE COMUNICACAO/.exec(topo) || [])[1])
        || limpa((/NUMERO:\s*\d+\s*\n\s*([^\n]{3,60})\n\s*CNPJ/.exec(topo) || [])[1]);
      const venc = dataDeRotulo(/(?:DATA DE VENCIMENTO|DATA VENCIMENTO|VENCIMENTO|PAGAR ATE|RECOLHER ATE O DIA)\s*:?\s*\n?\s*(\d{2})\/(\d{2})\/(20\d{2})/) || (orgao === 'GRF' ? dataDeRotulo(/\d{2}\/20\d{2}(\d{2})\/(\d{2})\/(20\d{2})/) : null);
      const emis = dataDeRotulo(/(?:DATA DE EMISSAO|DATA EMISSAO|EMISSAO)\s*:?\s*\n?\s*(\d{2})\/(\d{2})\/(20\d{2})/);
      const mN = competenciaDoNome(nome) || (pastaAno && pastaAno.mes ? { mes: pastaAno.mes, ano: pastaAno.ano } : null);
      const comp = orgao ? (venc ? { mes: venc.mes, ano: venc.ano } : mN) : (mN || (emis ? { mes: emis.mes, ano: emis.ano } : null));
      const x = clienteCerto(), cli = x && cad.porCod.get(x.cliente);
      const naoEmitente = cli && !(fornecedor && chaveNome(nomeNormalizado(cli.razao)) === chaveNome(fornecedor));
      const temCliente = cli && (documentosDoTexto(bruto).some(y => clientesDoDoc(y.doc, cad).includes(cli.codigo)) || (orgao && (x.como === 'pastaConferida' || clientesPeloNomeNoTexto(bruto.slice(0, 3000), cad).includes(cli.codigo))));
      if (fornecedor && comp && anoOk(comp.ano) && certo(x) && naoEmitente && temCliente)
        return fim30(x, { tipo: orgao ? 'TAXA ' + orgao : 'NOTA DE SERVICO TOMADO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), fornecedor], competencia: comp },
          (orgao ? 'guia/taxa sem regra (' + orgao + ')' : 'nota de comunicação/serviço tomada (' + fornecedor + ')') + ': PAGAMENTOS DE FORNECEDORES\\' + comp.ano + '\\' + dois(comp.mes) + '\\' + fornecedor);
    }
  }
  // ---- as decisões do Vitor de 02/11/2026 (6ª rodada dos NÃO IDENTIFICADOS) ----
  // (decisão 3) o DAM do ISS nos modelos que a regra do DAM não lê (o "DAM DE RECEITAS DIVERSAS" de Cândido Sales, com o ISS retido/homologado de uma nota, e o DAM de
  // englobamento do ISS mensal de Taiobeiras): FISCAL\<regime>\NN. DAM do contribuinte, "MM-AAAA - DAM - <nome original>" (como o DAM decidido no nads), o mês e o ano pelo
  // vencimento. O cliente é o contribuinte (o CNPJ do bloco do contribuinte, de UM cliente, com o nome dele escrito ao lado); a pasta de origem não pode dizer outro
  if (extNome === 'pdf' && (semTipo || d.tipo === 'DAM')) {
    const dam = damDoIssSemRegra(u, cad);
    if (dam && dam.cliente != null && pastaNaoContradiz(rel, dam.cliente, cad) && (cad.porCod.get(dam.cliente) || {}).regime) {
      const v = dam.vencimento;
      ev.push('DAM do ISS (' + dam.modelo + '): o contribuinte ' + dam.cliente + ' pelo CNPJ e pelo nome, o vencimento ' + dois(v.dia) + '/' + dois(v.mes) + '/' + v.ano + '; FISCAL\\<regime>\\DAM, "' + dois(v.mes) + '-' + v.ano + ' - DAM - <nome original>" (Vitor, 02/11/2026)');
      return finalizar({ acao: 'ARQUIVAR', cliente: dam.cliente, comoCliente: 'doc', confianca: 0.9, tipo: 'DAM', setor: 'FISCAL', fiscal: ['DAM'], competencia: { mes: v.mes, ano: v.ano }, evidencias: ev, nomeOriginal: nome,
        nomeFinal: dois(v.mes) + '-' + v.ano + ' - DAM - ' + nome.replace(/\.[a-z0-9]+$/i, '') + '.pdf', ocr: entrada.ocr || null, anoPista: pastaAno, fonte: 'NÃO IDENTIFICADOS, 6ª rodada (Vitor, 02/11/2026)' }, ctx);
    }
    if (dam) ev.push('DAM do ISS (' + dam.modelo + ') sem o contribuinte certo: ' + (dam.porque || (dam.cliente != null ? 'a pasta de origem diz outro cliente ou ele não tem regime no cadastro' : '?')));
  }
  // (6) a planilha e o relatório do sistema (planilha de apoio, inventário, estoque, projeção, cotação, ficha, relatório do Alterdata/ISS/estoque/ST):
  // SEMPRE CONTÁBIL\RELATÓRIOS ALTERDATA do cliente, sem a pasta do ano, nome original; o ano do nome, da pasta ou do arquivo, senão o atual.
  // Fica de fora o que tem destino próprio ou trava: o extrato, a conciliação e a maquininha (o banco manda), a DEFIS e o balancete
  if (/^(xlsx?|xlsm|xlsb|xlt|csv|ods)$/.test(extNome) && !planilhaComDestinoProprio(entrada, n, pastas) && d.motivo !== 'BANCO_AUSENTE') {
    const x = cliente();
    if (x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como) && !doOutroCliente((entrada.planilha || []).slice(0, 25).map(l => (l || []).join(' | ')).join('\n'), x.cliente)) {
      const a = anoOuAtual(anoNome, anoCurtoDoNome, pastaAno && pastaAno.ano, anoArq);
      const topoPl = norm((entrada.planilha || []).slice(0, 8).map(l => (l || []).join(' ')).join(' '));
      if (RELATORIO_FISCAL_DO_SISTEMA.test(n + ' ' + topoPl)) {
        const cf = caminhoRelatorioFiscal(cad, x.cliente, a);
        if (!cf) return null;
        return fim({ tipo: 'RELATORIO FISCAL', setor: 'FISCAL', caminho: cf, competencia: { ano: a } }, 'relatório fiscal do sistema em planilha (FISCAL\\<regime>\\RELATÓRIOS ALTERDATA\\' + a + '; Vitor, 29/10/2026)');
      }
      return fim({ tipo: 'PLANILHA DE CONTROLE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'RELATÓRIOS ALTERDATA'], competencia: { ano: a } }, 'planilha (RELATÓRIOS ALTERDATA, regra geral para planilha e relatório)§29');
    }
  }
  if (extNome === 'pdf' && (RELATORIO_DO_SISTEMA.test(u.slice(0, 1500)) || RELATORIO_FISCAL_DO_SISTEMA.test(u.slice(0, 1500)))) {
    const x = cliente();
    if (x && ['pastaConferida', 'doc', 'conta', 'hash'].includes(x.como) && !doOutroCliente(bruto, x.cliente)
      // (01/11/2026) o CNPJ grudado na inscrição estadual ("003047844029428.704.876/0003-08", o Registro de Apuração do ICMS da LJ Sistemas) também confere
      && (documentosDoTexto(bruto, true).some(y => clientesDoDoc(y.doc, cad).includes(x.cliente)) || clientesPeloNomeNoTexto(bruto.slice(0, 1500), cad).includes(x.cliente))) {
      const p = periodoEscrito(u) || periodoLivre(u.slice(0, 1500));
      // (01/11/2026) sem período: o ano da emissão impressa no cabeçalho ("Emissão: 09:41 13/05/2022"), antes da data do arquivo (a do G: é a da cópia)
      const emissao = /EMISSAO\s*:?[^\n\d]{0,5}(?:\d{2}:\d{2}\s*)?(\d{2})\/(\d{2})\/(20\d{2})/.exec(u.slice(0, 400));
      const a = anoOuAtual(p && p.ate.ano, anoNome, pastaAno && pastaAno.ano, emissao && +emissao[3], anoArq);
      if (RELATORIO_FISCAL_DO_SISTEMA.test(u.slice(0, 1500)) && !RELATORIO_DO_SISTEMA.test(u.slice(0, 1500))) {
        const cf = caminhoRelatorioFiscal(cad, x.cliente, a);
        if (!cf) return null;
        return fim({ tipo: 'RELATORIO FISCAL', setor: 'FISCAL', caminho: cf, competencia: { ano: a } }, 'relatório fiscal do sistema (FISCAL\\<regime>\\RELATÓRIOS ALTERDATA\\' + a + '; Vitor, 29/10/2026)');
      }
      // (30/10/2026) os "Valores do Plano de Contas" da CDL, um por mês, com o mesmo nome ("VALORES POR PLANO DE CONTA.pdf") na mesma pasta sem o ano: o mês
      // do período escrito vai na frente do nome (sem ele, "(2)", "(3)"… escondiam o mês); sem o mês, o nome original
      const mensal = /VALORES DO PLANO DE CONTAS/.test(u.slice(0, 1500)) && p && p.de.mes === p.ate.mes && p.de.ano === p.ate.ano && !competenciaDoNome(nome);
      return fim(Object.assign({ tipo: 'RELATORIO DO SISTEMA', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'RELATÓRIOS ALTERDATA'], competencia: { ano: a } }, mensal ? { nomeFinal: mesAno(p.ate) + ' - ' + nome } : {}), 'relatório do sistema (RELATÓRIOS ALTERDATA, regra geral para planilha e relatório)§29');
    }
  }
  // (Vitor, 30/10/2026, 5ª rodada, decisão 9) os demais contratos sem regra (o arrendamento, a confissão de dívida, o acordo, o termo aditivo, o instrumento particular): CONTÁBIL\
  // OUTROS DOCUMENTOS\ANO, nome original. Só o PDF com texto (o Word só pelo nome, nas regras de antes; decisão 12) e só o que nenhuma regra decidiu antes (o contrato social,
  // o de trabalho, o de crédito, o de câmbio, o de lote e os de prestação/locação já têm destino); o cliente certo e sem o CNPJ de OUTRO cliente (o contrato entre dois clientes
  // fica de fora: de qual dos dois é a via?)
  // (a proposta comercial, mesmo com "ACORDO" no nome, é a regra da proposta de serviço: SOCIETÁRIO\CONTRATOS; aqui fica de fora)
  if (extNome === 'pdf' && semTipo && d.motivo === 'TIPO_NAO_RECONHECIDO' && !/^[\s\S]{0,300}\bPROPOSTA\b/.test(u) && u.replace(/\s/g, '').length >= 300 && (/^[\s\S]{0,300}(CONTRATO (PARTICULAR )?DE |INSTRUMENTO PARTICULAR|TERMO ADITIVO|TERMO DE ACORDO|ACORDO DE |CONFISSAO DE DIVIDA)/.test(u)
    || /^(\d+\s*[-.]?\s*)?(CONTRATO|ACORDO|INSTRUMENTO|TERMO ADITIVO|ADITIVO)\b/.test(n))
    && !/CONTRATO SOCIAL|ALTERACAO CONTRATUAL|ATO CONSTITUTIVO|CONTRATO (INDIVIDUAL )?DE TRABALHO|CONTRATO DE TRANSPORTE|EXPERIENCIA|ESTAGIO|CEDULA|PARCELA|\bBNB\b|SICOOB|SICREDI|\bCAIXA\b|BRADESCO|\bITAU\b|SANTANDER|BANCO DO BRASIL|\bBB\b|EMPRESTIMO|FINANCIAMENTO|CAMBIO|MUTUO|CONSORCIO|\bLOTE\b|\bQUADRA\b|PROPOSTA DE UTILIZACAO/.test(u.slice(0, 1500) + ' ' + n)) {
    const x = clienteCerto();
    const a = ano(anoNome, anoCurtoDoNome, dataDoDoc, pastaAno && pastaAno.ano, anoArq);
    if (certo(x) && a) return fim30(x, { tipo: 'OUTROS DOCUMENTOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OUTROS DOCUMENTOS', String(a)], competencia: { ano: a } }, 'contrato sem regra própria: CONTÁBIL\\OUTROS DOCUMENTOS\\' + a);
  }
  return null;
}

/** XML: o porte do xml_lote.decidir (cliente) + pasta do regime (05d §1b). */
// as mensagens trocadas com a SEFAZ (23/10/2026, Vitor: "quarentena automática"): não são documento do cliente. A
// distribuição de DF-e (distDFeInt / retDistDFeInt) traz os documentos dentro: essa não entra aqui (fica para resolver).
const MENSAGEM_SEFAZ = /^(Envelope|Body|nfeDadosMsg|nfeResultMsg|cteDadosMsg|cteResultMsg|mdfeDadosMsg|mdfeResultMsg|(cons|retCons)(Sit|StatServ|Reci|Cad)(NFe|CTe|Cte|MDFe)?|(envi|retEnvi)(NFe|CTe|Cte|MDFe)|consMDFeNaoEnc|retConsMDFeNaoEnc|(env|retEnv)Evento|retInut(NFe|CTe)Pendente|resEvento|RetornoConsulta)$/;   // resEvento/RetornoConsulta: Vitor, 27/10/2026
const NOME_MENSAGEM_SEFAZ = /-(ped-sta|sta|env-lot|pro-lot|rec|pro-rec|ped-rec|ped-sit|sit|ped-can|ped-cce|soap|ped-sta-soap|ped-inu|env-cce|env-canc)\.xml$/i;
function decidirXml(entrada, ctx, ev) {
  // B12 (29/10/2026): o XML vazio ("-procNfe.xml" com só CRLF, 2 bytes; ou sem conteúdo nenhum) não tem documento: vai para a quarentena (nunca é apagado)
  // (ou zerado: o arquivo todo de bytes 0, que o disco devolve quando a cópia não terminou)
  if (!String(entrada.xml == null ? '' : entrada.xml).replace(/[\u0000﻿\s]+/g, '')) {
    return { acao: 'DESCARTAR', motivo: 'CONTEUDO_ILEGIVEL', confianca: 1, tipo: 'DESCARTE', setor: 'FISCAL', evidencias: ['XML vazio (' + (entrada.tamanho != null ? entrada.tamanho + ' bytes, ' : '') + 'só quebra de linha, espaço ou bytes zero): não há documento; vai para a quarentena, nunca apagado'] };
  }
  let info = classificarXml(entrada.xml);
  if (info.erro === 'TIPO_XML_NAO_TRATADO' && (MENSAGEM_SEFAZ.test(info.tag || '') || NOME_MENSAGEM_SEFAZ.test(entrada.nome || ''))) {
    return { acao: 'DESCARTAR', motivo: 'MENSAGEM_DA_SEFAZ', confianca: 1, tipo: 'DESCARTE', setor: 'FISCAL', evidencias: ['mensagem trocada com a SEFAZ (' + (info.tag || '?') + ', ' + entrada.nome + '): não é documento do cliente; vai para a quarentena, nunca apagada (Vitor, 23/10/2026)'] };
  }
  // (Vitor, 29/10/2026) dois XML do próprio sistema emissor, sem documento fiscal dentro: o cadastro do emitente ("EMITENTE-AAAAMMDD-HHMM-<CNPJ>.xml", raiz <sistema>) e o evento de
  // cancelamento que nunca foi transmitido (raiz <evento>, chave de acesso vazia e protocolo 0): quarentena, nunca apagados
  if (info.erro === 'TIPO_XML_NAO_TRATADO' && info.tag === 'sistema' && /^EMITENTE-/i.test(entrada.nome || '')) {
    return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', setor: 'FISCAL', evidencias: ['XML do sistema emissor com o cadastro do emitente (raiz <sistema>, "' + entrada.nome + '"): não é documento fiscal; vai para a quarentena, nunca apagado (Vitor, 29/10/2026)'] };
  }
  if (info.erro === 'TIPO_XML_NAO_TRATADO' && info.tag === 'evento' && /<chNFe>\s*<\/chNFe>|<chNFe\s*\/>/.test(entrada.xml) && /<nProt>\s*0+\s*<\/nProt>/.test(entrada.xml)) {
    return { acao: 'DESCARTAR', motivo: 'DESCARTE_CONFIRMADO', confianca: 1, tipo: 'DESCARTE', setor: 'FISCAL', evidencias: ['evento de cancelamento sem chave de acesso e com protocolo 0 ("' + entrada.nome + '"): não houve cancelamento de nota nenhuma; vai para a quarentena, nunca apagado (Vitor, 29/10/2026)'] };
  }
  if (info.erro) return { acao: 'NAO_IDENTIFICADO', motivo: info.erro, confianca: 0, tipo: 'XML ' + (info.tag || '?'), setor: 'FISCAL' };
  if (info.canceladaNoEnvelope) ev.push('envelope do SCI (NFeDFe) com o evento de cancelamento (110111) junto da nota: vai para CANCELADAS, não como nota normal (Vitor, 29/10/2026)');
  if (info.lote) ev.push('exportação do mês com ' + info.lote + ' NFS-e do mesmo prestador, arquivada inteira');
  const cad = ctx.cadastro;
  // o CPF de um sócio não vence o CNPJ (29/10/2026): se o emitente ou o destinatário com CNPJ é cliente, o CPF de um sócio dele que aparece na
  // nota (o destinatário pessoa física, o produtor) não puxa a nota para a pasta do sócio nem a leva para uma segunda pasta
  const cpfsDosSocios = new Set();
  for (const d of info.partes) if (d.length === 14) for (const c of clientesDoDoc(d, cad)) for (const so of ((cad.porCod.get(c) || {}).socios || [])) if (so && so.cpf) cpfsDosSocios.add(String(so.cpf).replace(/\D/g, ''));
  if (cpfsDosSocios.size && info.partes.some(d => d.length === 14 && clientesDoDoc(d, cad).length)) info = Object.assign({}, info, { partes: info.partes.filter(d => d.length === 14 || !cpfsDosSocios.has(d)) });
  let cand = [];
  for (const d of info.partes) for (const c of clientesDoDoc(d, cad)) if (!cand.includes(c)) cand.push(c);
  if (info.partes.includes('27872981000113') && !info.emit.includes('27872981000113')) cand = cand.filter(c => !clientesDoDoc('27872981000113', cad).includes(c));
  const sub = clienteDaPasta(entrada.rel, cad);
  let cliente = null, conf = 0, como = null;
  const copias = [];
  // o escritório como emitente decide antes da pasta de origem (a nota de honorários pode estar na pasta do cliente)
  if (info.emit.length && ESCRITORIO.has(info.emit[0])) cand = cand.filter(c => !(cad.porCod.get(c) && ESCRITORIO.has(cad.porCod.get(c).doc)));
  // 23/10/2026 (Vitor, "é a regra contábil"): a nota entre DUAS empresas clientes vai para as duas — saída na pasta do
  // emitente, entrada na do destinatário/tomador —, cada uma com a sua linha no manifesto (como a NFS-e de honorários).
  // Só quando cada CNPJ/CPF da nota é de um código só; cliente inativo e sem pasta no Drive não recebe a nota.
  const duas = !info.evento && !info.canceladaNoEnvelope ? clientesDaNota(info, cad) : null;   // a nota cancelada não vai para as duas empresas: uma pasta só
  if (duas && duas.inativos.length) ev.push('inativo(s) sem pasta no Drive, fora da nota: ' + duas.inativos.join(', '));
  if (duas && duas.codigos.length >= 2) {
    const [principal, ...outros] = duas.codigos;
    ev.push('nota entre clientes: ' + duas.papeis.join(', ') + ' — na pasta de cada um (regra das duas clientes, 23/10/2026)');
    return { acao: 'ARQUIVAR', cliente: principal, comoCliente: 'doc', confianca: 0.97, copias: outros.map(c => ({ cliente: c, comoCliente: 'doc' })), tipo: 'XML ' + info.tipo + (info.sub ? ' ' + info.sub : ''), setor: 'FISCAL', fiscal: ['XML', info.tipo].concat(info.sub ? [info.sub] : []), nomeFinal: info.nome, chave: info.chave || null, fonte: '05d §1b; regra das duas clientes (Vitor, 23/10/2026)', competencia: info.data ? { mes: +info.data.slice(5, 7), ano: +info.data.slice(0, 4) } : null };
  }
  if (duas && duas.codigos.length === 1 && duas.inativos.length && cand.length > 1) cand = duas.codigos.slice();
  if (sub && cand.includes(sub.codigo) && !(info.emit.length && ESCRITORIO.has(info.emit[0]))) { cliente = sub.codigo; conf = 0.99; como = 'doc'; ev.push('CNPJ/CPF do XML e ' + sub.como); }
  else if (info.emit.length && ESCRITORIO.has(info.emit[0]) && cad.porDoc.has(info.emit[0])) {
    // emitida pelo escritório (honorários): na pasta da Nilma (xml_lote) E, desde 21/10/2026 (Vitor), também na do tomador
    cliente = [...cad.porDoc.get(info.emit[0])][0]; conf = 0.97; como = 'doc';
    const tomadores = cand.filter(c => c !== cliente);
    if (tomadores.length === 1) copias.push({ cliente: tomadores[0], comoCliente: 'doc' });
    ev.push('emitida pelo escritório: na pasta dele' + (tomadores.length === 1 ? ' e uma cópia na do tomador (' + tomadores[0] + ')' : ''));
  }
  else if (cand.length === 1) { cliente = cand[0]; conf = 0.98; como = 'doc'; ev.push('CNPJ/CPF do XML'); }
  else if (info.evento && info.chave && ctx.chaves && ctx.chaves.achar(info.chave).length) {
    // índice de chaves (23/10/2026, Vitor: "não tem como ele verificar com a chave de acesso?"): o evento vai para a
    // MESMA pasta do documento original, na subpasta EVENTOS. Original em mais de um cliente: o evento em todos.
    // só um evento anterior da mesma nota (o original não foi arquivado) não desempata dois clientes possíveis
    let orig = ctx.chaves.achar(info.chave).filter(o => o.de !== 'evento' || !cand.length);
    const entre = orig.filter(o => cand.includes(o.cliente));
    if (entre.length) orig = entre;
    const vale = orig.filter(o => cad.porCod.has(o.cliente));
    if (vale.length) {
      // (11/11/2026, o fiscal por mês) a pasta do original já pode ter o mês no fim (12. XML\NF-e\10): o evento vai para
      // <tipo>\EVENTOS\<mês do evento>, não para <tipo>\10\EVENTOS
      const mesDoEvento = info.data && /^\d{4}-\d{2}/.test(info.data) ? info.data.slice(5, 7) : null;
      const caminhoDe = o => (o.sub && o.sub.length ? semPastaDoMes(o.sub).concat('EVENTOS', mesDoEvento ? [mesDoEvento] : []) : null);
      const fiscal = ['XML', info.tipo, 'EVENTOS'];
      ev.push('chave ' + info.chave + ': o documento original está arquivado em ' + vale.map(o => o.cliente).join(', ') + (vale[0].sub ? ' (' + vale[0].sub.join('\\') + ')' : ''));
      for (const o of vale.slice(1)) copias.push({ cliente: o.cliente, comoCliente: 'chave', caminho: caminhoDe(o), fiscal: caminhoDe(o) ? null : fiscal });
      const c0 = caminhoDe(vale[0]);
      return cancelamentoParaCanceladas({ acao: 'ARQUIVAR', cliente: vale[0].cliente, comoCliente: 'chave', confianca: 0.95, copias, tipo: 'XML ' + info.tipo + ' EVENTOS', setor: 'FISCAL', caminho: c0, fiscal: c0 ? null : fiscal, nomeFinal: info.nome, chave: info.chave, fonte: 'índice de chaves (manifestos e decisões)', competencia: info.data ? { mes: +info.data.slice(5, 7), ano: +info.data.slice(0, 4) } : null }, info, cad, ev);
    }
  }
  // 29/10/2026 (Vitor): a NF-e de outros (a Raízen vende para outros postos) cuja TRANSPORTADORA é o cliente da pasta de origem: o único cliente presente é a
  // transportadora E a pasta é dele. Só este caso (nada de cliente no emitente nem no destinatário, não é evento, a pasta confere): a nota vai para o XML dele.
  const transportadoraDaPasta = !cand.length && !info.evento && !info.canceladaNoEnvelope && sub && (info.transporta || []).some(d => clientesDoDoc(d, cad).includes(sub.codigo));
  if (cliente != null) { /* já decidido acima */ }
  else if (transportadoraDaPasta) { cliente = sub.codigo; conf = 0.95; como = 'doc'; ev.push('o único cliente da nota é a transportadora (CNPJ ' + info.transporta[0] + ') e a pasta de origem é dele (' + sub.como + '): a nota de terceiros em que o cliente transportou vai para o XML dele (Vitor, 29/10/2026)'); }
  else if (!cand.length && !info.evento && !info.emit.some(d => ESCRITORIO.has(d)) && info.partes.some(d => ESCRITORIO.has(d) && cad.porDoc.has(d)) && !info.partes.some(d => !ESCRITORIO.has(d) && d.length === 14 && cad.porRaiz.has(d.slice(0, 8)))) {
    // (Vitor, 05/11/2026: "xml não deveria ter problema") a nota em que o escritório é o destinatário/tomador (o software, a compra da Nilma) e nenhum outro
    // cliente aparece: é a nota recebida da própria Nilma (284), não "duas empresas possíveis". O CNPJ do escritório só não vale como cliente no documento de outro
    const d0 = info.partes.find(d => ESCRITORIO.has(d) && cad.porDoc.has(d));
    cliente = [...cad.porDoc.get(d0)][0]; conf = 0.97; como = 'doc'; ev.push('o escritório (CNPJ ' + d0 + ') é o destinatário/tomador e nenhum outro cliente está na nota: a nota recebida dele (Vitor, 05/11/2026)');
  }
  else if (!cand.length && info.evento && sub) { cliente = sub.codigo; conf = 0.88; como = 'pasta'; ev.push('evento órfão: cliente da subpasta (03), ' + sub.como); }
  else if (!cand.length) {
    // 03: raiz do CNPJ igual à de cliente(s), sufixo diferente (matriz/filial não cadastrada) → CLIENTE_AMBIGUO, não "não localizado"
    const raiz = [...new Set(info.partes.filter(d => d.length === 14 && cad.porRaiz.has(d.slice(0, 8))).flatMap(d => [...cad.porRaiz.get(d.slice(0, 8))]))];
    if (info.evento && info.chave) return semOriginal(info, ev, raiz.length ? 'raiz do CNPJ de ' + raiz.join(', ') + ' com outro estabelecimento' : 'nenhum CNPJ/CPF do evento é de cliente');
    if (raiz.length) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, tipo: 'XML ' + info.tipo, setor: 'FISCAL', chave: info.chave || null, evidencias: ev.concat('raiz do CNPJ de ' + raiz.join(', ') + ' com outro estabelecimento (matriz/filial sem cadastro próprio)') };
    return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: 'XML ' + info.tipo, setor: 'FISCAL', chave: info.chave || null, evidencias: ev.concat('nenhum CNPJ/CPF do XML é de cliente') };
  }
  else if (info.evento && info.chave) return semOriginal(info, ev, 'candidatos ' + cand.join(', '));
  else return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.5, tipo: 'XML ' + info.tipo, setor: 'FISCAL', chave: info.chave || null, evidencias: ev.concat('candidatos ' + cand.join(', ')) };
  // a NF-e do envelope <NFeDFe> que traz o evento de cancelamento (110111) junto (Vitor, 29/10/2026): o mesmo destino do PDF do cancelamento (B10),
  // FISCAL\<regime>\03. DOCUMENTOS FISCAIS\EMITIDOS|RECEBIDOS\CANCELADAS, "DD-MM-AAAA - CANCELAMENTO NF-e <nº> - <emitente>.xml" (a data do evento)
  if (info.canceladaNoEnvelope) {
    const emitente = info.emit[0], lado = clientesDoDoc(emitente, cad).includes(cliente) || (cad.porCod.get(cliente) || {}).doc === emitente ? 'EMITIDOS' : 'RECEBIDOS';
    const dia = diaIso(info.dataEvento) || diaIso(info.data), num = (/_(\d+)\.xml$/.exec(info.nome) || [])[1], quem = nomeNormalizado((info.nomes || {})[emitente] || '');
    if (!dia || !num || !quem) return { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, tipo: 'XML ' + info.tipo, setor: 'FISCAL', cliente, chave: info.chave || null, evidencias: ev.concat('NF-e cancelada no envelope: a data do evento, o número ou o nome do emitente não foram lidos') };
    const dt = info.dataEvento && /^\d{4}-\d{2}/.test(info.dataEvento) ? info.dataEvento : info.data;
    return { acao: 'ARQUIVAR', cliente, comoCliente: como, confianca: conf, copias: [], tipo: 'XML ' + info.tipo + ' CANCELADA', setor: 'FISCAL', fiscal: ['DOCS', lado, 'CANCELADAS'], nomeFinal: dia + ' - CANCELAMENTO ' + info.tipo + ' ' + num + ' - ' + quem + '.xml', chave: info.chave || null, fonte: 'envelope NFeDFe com o evento de cancelamento (29/10/2026; destino das canceladas, 05d §1)', competencia: { mes: +dt.slice(5, 7), ano: +dt.slice(0, 4) } };
  }
  const caminho = ['XML', info.tipo].concat(info.sub ? [info.sub] : []);
  return cancelamentoParaCanceladas({ acao: 'ARQUIVAR', cliente, comoCliente: como, confianca: conf, copias, tipo: 'XML ' + info.tipo + (info.sub ? ' ' + info.sub : ''), setor: 'FISCAL', fiscal: caminho, nomeFinal: info.nome, chave: info.chave || null, fonte: '05d §1b; xml_lote.py', competencia: info.data ? { mes: +info.data.slice(5, 7), ano: +info.data.slice(0, 4) } : null }, info, cad, ev);
}

/**
 * O XML do evento de cancelamento (11/11/2026, o usuário: "Na pasta CANCELADAS"): em vez de XML\<tipo>\EVENTOS, vai para
 * FISCAL\<regime>\03. DOCUMENTOS FISCAIS\EMITIDOS|RECEBIDOS\CANCELADAS, o lugar das canceladas (o PDF do cancelamento, B10, e a
 * NF-e do envelope com o cancelamento junto). EMITIDOS quando o cliente é o emitente da nota (o CNPJ da chave; na NFS-e, o
 * prestador), RECEBIDOS nos outros casos; cada cópia (o original em dois clientes) com o lado dela. O nome continua o do
 * evento ("DD-MM-AAAA - CANCELAMENTO NF-e <nº>.xml", a data do evento). Os outros eventos (carta de correção, ciência…) não mudam.
 */
function cancelamentoParaCanceladas(dec, info, cad, ev) {
  if (!info.cancelamento || !dec || dec.acao !== 'ARQUIVAR') return dec;
  const emitente = info.emit[0];
  const lado = c => (emitente && (clientesDoDoc(emitente, cad).includes(c) || (cad.porCod.get(c) || {}).doc === emitente) ? 'EMITIDOS' : 'RECEBIDOS');
  const destino = c => ['DOCS', lado(c), 'CANCELADAS'];
  if (ev) ev.push('evento de cancelamento: vai para ' + lado(dec.cliente) + '\\CANCELADAS, não para EVENTOS (11/11/2026)');
  return Object.assign({}, dec, {
    tipo: 'XML ' + info.tipo + ' CANCELADA', caminho: null, fiscal: destino(dec.cliente),
    copias: (dec.copias || []).map(c => Object.assign({}, c, { caminho: null, fiscal: destino(c.cliente) })),
    fonte: dec.fonte + '; o cancelamento vai para CANCELADAS (11/11/2026)',
  });
}

/**
 * Os clientes de uma nota (regra das duas clientes, 23/10/2026): { codigos (o emitente, ou no CT-e o tomador, primeiro),
 * papeis, inativos } — ou null quando algum CNPJ/CPF da nota é de mais de um código (ambíguo de verdade).
 */
function clientesDaNota(info, cad) {
  const codigos = [], papeis = [], inativos = [];
  for (const d of [...new Set(info.partes)]) {
    const cs = clientesDoDoc(d, cad);
    if (cs.length > 1) return null;
    if (!cs.length || codigos.includes(cs[0]) || inativos.includes(cs[0])) continue;
    const c = cad.porCod.get(cs[0]);
    if (c && c.ativo === false && !(cad.pastas && cad.pastas.has(cs[0]))) { inativos.push(cs[0]); continue; }
    codigos.push(cs[0]);
    papeis.push(cs[0] + (info.emit.includes(d) ? ' (emitente)' : (info.tomador || []).includes(d) ? ' (tomador)' : ''));
  }
  // o primeiro: o emitente cliente; no CT-e de transportadora que não é cliente, o tomador
  const primeiro = [info.emit[0], (info.tomador || [])[0]].map(d => d && clientesDoDoc(d, cad)[0]).find(c => c != null && codigos.includes(c));
  if (primeiro != null) codigos.sort((a, b) => (b === primeiro) - (a === primeiro));
  return { codigos, papeis, inativos };
}

/**
 * Evento cujo documento original não está no índice de chaves (23/10/2026): AGUARDANDO_ORIGINAL — fica na origem e o
 * modo contínuo tenta de novo a cada ciclo (o evento costuma chegar antes do original no lote do SIEG). Passada a
 * espera, o executor pergunta ao SIEG pela chave e, sem resposta, manda para NÃO IDENTIFICADOS com EVENTO_SEM_ORIGINAL.
 */
function semOriginal(info, ev, porque) {
  return { acao: 'AGUARDANDO_ORIGINAL', motivo: 'EVENTO_SEM_ORIGINAL', confianca: 0.3, tipo: 'XML ' + info.tipo + ' EVENTOS', setor: 'FISCAL', chave: info.chave,
    evidencias: ev.concat(porque, 'chave ' + info.chave + ': o documento original ainda não foi arquivado (índice de chaves)') };
}

/** O cliente de uma conta já arquivada (contas.json: banco:conta → cliente → hashes), sem contar o próprio arquivo. */
function donoDaConta(ctx, banco, conta, hash) {
  const porCli = ctx.contas && conta ? ctx.contas.get(banco + ':' + conta) : null;
  if (!porCli || typeof porCli.entries !== 'function') return null;
  const donos = [...porCli.entries()].filter(([, hs]) => [...hs].some(h => h !== hash)).map(([c]) => +c);
  return donos.length === 1 ? donos[0] : null;
}
/** OFX: sempre Bancários (Dicionário §6.1.4); banco pelas tags; conta pela tabela do 03. */
function decidirOfx(entrada, ctx, ev) {
  const t = String(entrada.ofx || '');
  const tag = n => { const m = new RegExp('<' + n + '>\\s*([^<\\r\\n]+)', 'i').exec(t); return m ? m[1].trim() : null; };
  const bankid = so(tag('BANKID') || tag('FID') || '').padStart(3, '0').slice(-3);
  const banco = BANCO_POR_CODIGO[bankid] || bancoDoTexto(tag('ORG') || '') || null;
  const fimP = tag('DTEND'), iniP = tag('DTSTART');
  // a competência (23/10/2026: o Bradesco exporta DTSTART = DTEND = o dia da exportação; os extratos de fevereiro, março e
  // abril de 2022 da 183 foram todos para 05-2022): o mês com mais lançamentos (DTPOSTED); o período DTSTART–DTEND só quando
  // ele de fato cobre os lançamentos; sem lançamentos, o DTEND; e, de reserva, o mês das pastas de origem e o do nome
  const p = ofxCompetencia(t, iniP, fimP);
  let comp = p.comp;
  const pista = (r => (r && r.mes ? r : null))(anoDaPasta(entrada.rel || '')) || competenciaDoNome(entrada.nome);
  if (!comp && pista) { comp = { mes: pista.mes, ano: pista.ano }; ev.push('competência pela pasta de origem ou pelo nome (o OFX não traz o período)'); }
  if (comp && pista && (pista.mes !== comp.mes || pista.ano !== comp.ano)) ev.push('o período do conteúdo (' + mesAno(comp) + ') difere do da pasta de origem ou do nome (' + mesAno(pista) + '): vale o do conteúdo');
  if (p.porque) ev.push(p.porque);
  if (!banco) return { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_AUSENTE', confianca: 0.3, tipo: 'EXTRATO OFX', setor: 'CONTABIL' };
  if (!comp) return { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.3, tipo: 'EXTRATO OFX', setor: 'CONTABIL' };
  const conta = so(tag('ACCTID') || '');
  const cad = ctx.cadastro;
  let cliente = null, conf = 0, como = null;
  // a conta do cadastro (Vitor, 28/10/2026): <BRANCHID>/<ACCTID> de um cliente só decide (matriz ou filial); de dois, CLIENTE_AMBIGUO.
  // As contas aprendidas (contas.json) e as do 03 continuam de reforço, quando o cadastro não tem a conta
  // (25/11/2026) o OFX do Itaú sem <BRANCHID>: o <ACCTID> traz a agência (4), a conta (5) e o dígito grudados ("8656998963" = ag. 8656 c/c 99896-3)
  const acct = so(tag('ACCTID') || '');
  const contasOfx = numeroDeConta(tag('ACCTID')) ? [{ agencia: numeroDeConta(tag('BRANCHID')), conta: numeroDeConta(tag('ACCTID')) }] : [];
  if (banco === 'ITAU' && !so(tag('BRANCHID') || '') && /^\d{10}$/.test(acct)) contasOfx.push({ agencia: numeroDeConta(acct.slice(0, 4)), conta: numeroDeConta(acct.slice(4, 9) + '-' + acct.slice(9)) });
  const pcad = clientesPelasContas(contasOfx, banco, cad);
  const pcadP = pcad.clientes.length > 1 ? daPastaEntre(pcad.clientes, entrada.rel, cad) : null;
  if (pcadP != null) { pcad.clientes = [pcadP]; ev.push('a conta está em mais de um cliente do cadastro (' + pcad.contas.join('; ') + '); a pasta de origem é de um só deles: a ' + pcadP); }
  if (pcad.clientes.length > 1) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, tipo: 'EXTRATO OFX', setor: 'CONTABIL', contaAmbigua: true, candidatos: pcad.clientes, evidencias: ev.concat('a mesma conta está em ' + pcad.clientes.length + ' clientes do cadastro: ' + pcad.contas.join('; ') + ' (corrigir no Cadastro › Empresas › Bancos)') };
  if (pcad.clientes.length === 1) { cliente = pcad.clientes[0]; conf = 0.96; como = 'conta'; ev.push('a conta do cadastro: ' + pcad.contas.join('; ') + ' (Vitor, 28/10/2026)'); if (pcad.desempate) ev.push(pcad.desempate); }
  const confirmada = !cliente && CONTAS_CONFIRMADAS.find(c => c.banco === banco && conta && (conta.endsWith(c.conta) || c.conta.endsWith(conta)));
  if (cliente) { /* pela conta do cadastro */ }
  else if (confirmada && confirmado(confirmada.codigo, confirmada.nome, cad) != null) { cliente = confirmado(confirmada.codigo, confirmada.nome, cad); conf = 0.97; como = 'conta'; ev.push('conta ' + conta + ' confirmada no 03'); }
  else if (donoDaConta(ctx, banco, conta, entrada.hash) != null) { cliente = donoDaConta(ctx, banco, conta, entrada.hash); conf = 0.92; como = 'conta'; ev.push('conta ' + conta + ' já arquivada só deste cliente (03)'); }
  else { const sub = clienteDaPasta(entrada.rel, cad); if (sub) { cliente = sub.codigo; conf = sub.forte ? 0.9 : 0.8; como = sub.forte ? 'pastaConferida' : 'pasta'; ev.push(sub.como + ' (OFX não traz CNPJ)'); } }
  if (!cliente) {
    // a pasta que junta matriz e filiais (Vitor, 27/10/2026): a conta já arquivada numa delas, senão a matriz
    const g = grupoDaPasta(entrada.rel, cad);
    if (g && g.matriz != null && cad.porCod.has(g.matriz)) { const dono = donoDaConta(ctx, banco, conta, entrada.hash); const G = [g.matriz].concat(g.filiais || []); cliente = dono != null && G.includes(dono) ? dono : g.matriz; conf = 0.9; como = 'pastaConferida'; ev.push('pasta "' + g.parte + '": ' + (cliente === dono ? 'a conta ' + conta + ' já arquivada na ' + dono : 'sem a conta numa filial, a matriz ' + g.matriz) + ' (Vitor, 27/10/2026)'); }
  }
  if (!cliente) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: 'EXTRATO OFX', setor: 'CONTABIL' };
  const extOfx = /.ofc$/i.test(String(entrada.nome || '')) ? '.ofc' : '.ofx';
  let nomeFinal = mesAno(comp) + extOfx;
  if (p.de) nomeFinal = mesAno(p.de) + ' A ' + mesAno(comp) + extOfx;   // 04: extrato consolidado (vários meses de verdade)
  // o banco do OFX é sempre o do conteúdo (BANKID/ORG): a trava do banco olha só se o cliente tem esse banco
  return { acao: 'ARQUIVAR', cliente, comoCliente: como, confianca: conf, tipo: 'EXTRATO', setor: 'CONTABIL', competencia: comp, caminho: ['CONTÁBIL', 'EXTRATOS', String(comp.ano), dois(comp.mes), 'BANCÁRIOS', banco], nomeFinal, bancoPeloConteudo: true, fonte: 'Dicionário §6.1.4; 04 (Bancários)' };
}

/**
 * A competência de um OFX pelos lançamentos: { comp, de (o primeiro mês do consolidado, quando há), porque }.
 * Um mês com metade ou mais dos lançamentos: é dele (o resto são lançamentos do dia da exportação etc.). Sem um mês assim:
 * o extrato de vários meses (o do ano inteiro que o cliente baixou de uma vez) — de o primeiro ao último mês com
 * lançamentos relevantes, a competência é o último. Sem lançamentos: o DTEND (se não for zero).
 */
function ofxCompetencia(t, iniP, fimP) {
  const porMes = new Map();
  for (const m of String(t).matchAll(/<DTPOSTED>\s*((?:19|20)\d{2})(\d{2})/gi)) { const k = m[1] + '-' + m[2]; porMes.set(k, (porMes.get(k) || 0) + 1); }
  const valida = d => d && /^(19|20)\d{6}/.test(d) && +d.slice(4, 6) >= 1 && +d.slice(4, 6) <= 12;
  const total = [...porMes.values()].reduce((s, n) => s + n, 0);
  const deK = k => ({ ano: +k.slice(0, 4), mes: +k.slice(5, 7) });
  if (total) {
    const ordem = [...porMes.entries()].sort((a, b) => b[1] - a[1]);
    const [maior, nMaior] = ordem[0];
    if (nMaior >= total * 0.5 || porMes.size === 1) return { comp: deK(maior), porque: 'competência pelos lançamentos (' + nMaior + ' de ' + total + ' em ' + maior.slice(5) + '/' + maior.slice(0, 4) + ')' };
    // vários meses: os que têm ao menos 1% dos lançamentos (tira o lançamento solto do dia da exportação)
    const meses = [...porMes.entries()].filter(([, n]) => n >= Math.max(2, total * 0.01)).map(([k]) => k).sort();
    return { comp: deK(meses[meses.length - 1]), de: meses.length > 1 ? deK(meses[0]) : null, porque: 'extrato de ' + meses.length + ' meses pelos lançamentos (' + meses[0].slice(5) + '/' + meses[0].slice(0, 4) + ' a ' + meses[meses.length - 1].slice(5) + '/' + meses[meses.length - 1].slice(0, 4) + ')' };
  }
  if (valida(fimP)) return { comp: { mes: +fimP.slice(4, 6), ano: +fimP.slice(0, 4) }, porque: 'sem lançamentos: o fim do período (DTEND)' };
  return { comp: null };
}

/** TXT: SPED Fiscal, SPED Contribuições e Sintegra pelo conteúdo (registro 0000 / registro 10). */
function decidirTxt(entrada, ctx, ev) {
  const t = String(entrada.txt || '');
  const cad = ctx.cadastro;
  // livro fiscal em texto (05d §1c, 23/10/2026: "RELATORIO 04 SET.txt" = RAICMS modelo P9): mesma pasta e nome do PDF, .txt
  const ut = norm(t.slice(0, 4000));
  const livro = /REGISTRO DE APURACAO DO ICMS/.test(ut) ? 'APURACAO ICMS' : /REGISTRO DE ENTRADAS/.test(ut) ? 'REGISTRO DE ENTRADAS' : /REGISTRO DE SAIDAS/.test(ut) ? 'REGISTRO DE SAIDAS' : null;
  if (livro) {
    const cli = unico(documentosDoTexto(t.slice(0, 4000)).map(d => d.doc).flatMap(d => clientesDoDoc(d, cad)));
    const p = periodoEscrito(ut) || periodoLivre(ut);
    if (!cli) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: 'LIVRO_FISCAL', setor: 'FISCAL' };
    if (!p) return { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, tipo: 'LIVRO_FISCAL', setor: 'FISCAL' };
    const ini = { mes: p.de.mes, ano: p.de.ano }, f = { mes: p.ate.mes, ano: p.ate.ano };
    ev.push('livro fiscal em texto: ' + livro + ' (CNPJ e período do cabeçalho)');
    return { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'doc', confianca: 0.96, tipo: 'LIVRO_FISCAL', setor: 'FISCAL', fiscal: ['LIVROS', String(f.ano)], competencia: f, nomeFinal: (mesAno(ini) === mesAno(f) ? mesAno(f) : mesAno(ini) + ' A ' + mesAno(f)) + ' - ' + livro + '.txt', fonte: '05d §1c (livro fiscal; extensão original preservada)' };
  }
  const l0 = /^\|0000\|([^\r\n]*)/m.exec(t);
  if (l0) {
    const c = l0[1].split('|');
    // EFD ICMS/IPI: COD_VER|COD_FIN|DT_INI|DT_FIN|NOME|CNPJ ; EFD Contribuições: COD_VER|TIPO_ESCRIT|IND_SIT_ESP|NUM_REC|DT_INI|DT_FIN|NOME|CNPJ
    let tipo, ini, cnpj;
    if (/^\d{8}$/.test(c[2]) && /^\d{8}$/.test(c[3])) { tipo = 'SPEDF'; ini = c[2]; cnpj = limparDocumento(c[5]) || limparDocumento(c[6]); }
    else if (/^\d{8}$/.test(c[4]) && /^\d{8}$/.test(c[5])) { tipo = 'SPEDC'; ini = c[4]; cnpj = limparDocumento(c[7]); }
    if (tipo) {
      const cli = unico(clientesDoDoc(cnpj, cad));
      const comp = { mes: +ini.slice(2, 4), ano: +ini.slice(4, 8) };
      if (!cli) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: tipo === 'SPEDF' ? 'SPED FISCAL' : 'SPED CONTRIBUIÇÕES', setor: 'FISCAL' };
      ev.push('registro 0000 do SPED (CNPJ e período)');
      return { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'doc', confianca: 0.98, tipo: tipo === 'SPEDF' ? 'SPED FISCAL' : 'SPED CONTRIBUIÇÕES', setor: 'FISCAL', fiscal: [tipo], nomeFinal: mesAno(comp) + '.txt', competencia: comp, fonte: '05b/05c (SPED)' };
    }
  }
  const r10 = /^10([A-Z\d]{12}\d{2})(.{14})(.{35}).{30}.{2}.{10}(\d{8})(\d{8})/m.exec(t);
  if (r10) {
    const cli = unico(clientesDoDoc(r10[1], cad));
    const comp = { mes: +r10[5].slice(4, 6), ano: +r10[5].slice(0, 4) };
    if (!cli) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: 'SINTEGRA', setor: 'FISCAL' };
    ev.push('registro 10 do Sintegra (CNPJ e período)');
    return { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'doc', confianca: 0.98, tipo: 'SINTEGRA', setor: 'FISCAL', fiscal: ['SINTEGRA'], nomeFinal: mesAno(comp) + '.txt', competencia: comp, fonte: '05a (Sintegra)' };
  }
  return { acao: 'NAO_IDENTIFICADO', motivo: 'FORMATO_SEM_REGRA', confianca: 0, tipo: 'TXT', evidencias: ev.concat('TXT que não é SPED nem Sintegra') };
}

/** §6.1.3: colunas de liquidação de cartão (taxa/tarifa/bandeira/NSU) junto de débito/crédito ou bruto/líquido. */
const ehMaquininha = u => /TARIFA|TAXA|BANDEIRA|\bNSU\b|\bMDR\b/.test(u) && /(DEBITO|CREDITO|VALOR BRUTO|LIQUIDO)/.test(u);

/** Planilha: só o balancete do Alterdata (Balancetes\Balancete <cód> <AAAA-MM>.xlsx) e a conciliação de maquininha (§6.1.3). */
/**
 * O cliente pelo nome curto escrito no nome do arquivo ("DEFIS - 2025 A7 MOBILE.xlsx" = A7 MOBILE LTDA): todas as palavras dele
 * começam palavras da razão, do nome fantasia ou de outro nome do cadastro, e de um cliente só.
 */
function clientePeloNomeCurto(resto, cad) {
  const achados = clientesPeloNomeCurto(resto, cad);
  if (achados.length === 1) return achados[0];
  // (29/10/2026) o nome curto que casa com um cliente ativo e com outros já inativos ("LISA" = a 505 ativa e a pessoa física 386 inativa) é o ativo
  const ativos = achados.filter(c => (cad.porCod.get(c) || {}).ativo !== false);
  return achados.length > 1 && ativos.length === 1 ? ativos[0] : null;
}
/** O nome curto que casa com a matriz e as filiais do mesmo CNPJ-raiz: o cliente é a matriz (ordem 0001). Qualquer outra dúvida: null. */
function matrizPeloNomeCurto(resto, cad) {
  const achados = clientesPeloNomeCurto(resto, cad).map(c => cad.porCod.get(c)).filter(c => c && c.ativo !== false);
  if (achados.length < 2 || achados.some(c => !c.doc || String(c.doc).length !== 14)) return null;
  const raizes = new Set(achados.map(c => String(c.doc).slice(0, 8)));
  const matrizes = achados.filter(c => String(c.doc).slice(8, 12) === '0001');
  return raizes.size === 1 && matrizes.length === 1 ? matrizes[0].codigo : null;
}
function clientesPeloNomeCurto(resto, cad) {
  const ws = textoDeNome(resto).trim().split(' ').filter(w => w.length >= 2 && !/^(LTDA|ME|EPP|EIRELI|DE|DA|DO|E)$/.test(w));
  if (!ws.length || ws.join('').length < 4) return [];
  const achados = [];
  for (const c of cad.porCod.values()) {
    const nomes = [c.razao, c.fantasia].concat(c.outrosNomes || []).filter(Boolean).map(n => textoDeNome(n).trim().split(' '));
    if (nomes.some(pal => ws.every(w => pal.some(p => p.startsWith(w))))) achados.push(c.codigo);
  }
  return achados;
}
/** O cliente pela pasta de origem; na pasta que junta matriz e filiais, o código do grupo no começo do nome ("414 Depreciação…"), senão a matriz. */
function clientePelaPastaOuGrupo(rel, nome, cad, ev) {
  const sub = clienteDaPasta(rel, cad);
  if (sub) { ev.push(sub.como); return { cliente: sub.codigo, conf: sub.forte ? 0.9 : 0.8, como: sub.forte ? 'pastaConferida' : 'pasta' }; }
  const g = grupoDaPasta(rel, cad);
  if (!g || g.matriz == null || !cad.porCod.has(g.matriz)) return null;
  const ini = /^(\d{2,4})(?!\d)/.exec(norm(nome));
  const codigos = [g.matriz].concat(g.filiais || []);
  if (ini && codigos.includes(+ini[1]) && cad.porCod.has(+ini[1])) { ev.push('pasta "' + g.parte + '": o código ' + ini[1] + ' no começo do nome'); return { cliente: +ini[1], conf: 0.9, como: 'pastaConferida' }; }
  ev.push('pasta "' + g.parte + '": sem o código no nome, a matriz ' + g.matriz);
  return { cliente: g.matriz, conf: 0.9, como: 'pastaConferida' };
}
/**
 * O banco do extrato que não diz o banco (Vitor, 29/10/2026, 3ª rodada, decisão 1: os .xls da CDL sem "SICOOB" no nome): o único banco do cliente no cadastro. Só com o cliente
 * certo (a conta, o CNPJ, o arquivo confirmado ou a pasta de origem conferida), um banco só no cadastro (as contas e a lista de bancos), e a trava de conta e de CNPJ quando
 * o documento os traz: a conta lida tem de ser dele nesse banco e o CNPJ lido não pode ser de outro cliente. → { banco } ou { porque }.
 */
function bancoUnicoDoCadastro(cad, c, texto, contasLidas) {
  if (!c || !['pastaConferida', 'doc', 'conta', 'hash'].includes(c.como)) return { porque: 'o cliente só pela pasta de origem, sem conferir o nome' };
  const cli = cad.porCod.get(c.cliente) || {};
  const contas = (cad.contas || []).filter(x => x.codigo === c.cliente && x.banco);
  const bancos = new Set([...(cli.bancos || [])].concat(contas.map(x => x.banco)));
  if (bancos.size !== 1) return { porque: bancos.size ? 'o cliente ' + c.cliente + ' tem ' + bancos.size + ' bancos no cadastro (' + [...bancos].join(', ') + ')' : 'o cliente ' + c.cliente + ' não tem banco no cadastro' };
  const banco = [...bancos][0];
  if ((contasLidas || []).length && !contasLidas.some(d => contas.some(x => mesmaConta(d.conta, x.conta) && (!d.agencia || !x.agencia || d.agencia.base === x.agencia.base)))) return { porque: 'a conta lida no documento não é a do cliente no ' + banco + ' (cadastro)' };
  const outros = documentosDoTexto(texto || '').flatMap(x => clientesDoDoc(x.doc, cad)).filter(x => x !== c.cliente);
  if (outros.length) return { porque: 'o documento traz o CNPJ/CPF de outro cliente (' + [...new Set(outros)].join(', ') + ')' };
  return { banco };
}
/**
 * (Vitor, 09/11/2026, decisão 7) as pessoas de fora do cadastro cujos documentos são de um cliente: o ALDINEI (a DEFIS "DEFIS - 2025 ALDINEI.xlsx", o título
 * "DRE - ALDINEI MIRANDA ARAUJO ME") é da BIG LANCHES (96) e o DELZITO, da AUTO GIRO PECAS E ACESSORIOS (231). O DUVALLE e o NORIVAL continuam em NÃO IDENTIFICADOS.
 * Só o nome inteiro como palavra; o código tem de existir no cadastro. → código ou null.
 */
const FORA_DO_CADASTRO = [{ re: /(?:^|[^A-Z])ALDINEI(?![A-Z])/, codigo: 96 }, { re: /(?:^|[^A-Z])DELZITO(?![A-Z])/, codigo: 231 }];
function foraDoCadastro(texto, cad) {
  const t = norm(String(texto || ''));
  const achados = [...new Set(FORA_DO_CADASTRO.filter(f => f.re.test(t) && cad.porCod.has(f.codigo)).map(f => f.codigo))];
  return achados.length === 1 ? achados[0] : null;
}
/** O ano de uma planilha de apoio da DEFIS pelos dados: a coluna do período (a 4ª) traz a data em série do Excel de janeiro (01/01/AAAA) na primeira linha de dados. */
function anoDaPlanilhaDefis(planilha) {
  for (const l of (planilha || []).slice(1, 6)) {
    const v = l && l[3];
    if (typeof v === 'number' && v > 36500 && v < 60000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return d.getUTCMonth() === 0 && d.getUTCDate() === 1 ? d.getUTCFullYear() : null; }
  }
  return null;
}
function decidirPlanilha(entrada, ctx, ev, porHash) {
  const cad = ctx.cadastro;
  const linhas = (entrada.planilha || []).slice(0, 12).map(l => (l || []).join(' | '));
  const u = norm(linhas.join('\n'));
  const nome = norm(entrada.nome);
  const ext0 = (/\.[a-z0-9]+$/i.exec(entrada.nome) || ['.xlsx'])[0].toLowerCase();
  // (25/11/2026, decisão do dono) o extrato do Aegro em planilha ("Categoria_03-11-26_09_11_59_Aegro.xlsx"): EXTRATOS do mês, pela conta
  { const ag = relatorioAegro(u, entrada.nome); if (ag) return decidirAegro(ag, entrada, ctx, ev); }
  // a planilha de apoio da DEFIS (Vitor, 27/10/2026: "DEFIS - 2025 A7 MOBILE.xlsx", do "DEFIS 2025.zip"): 14. DEFIS do cliente,
  // "AAAA - DEFIS PLANILHA" (AAAA = o ano-calendário do nome), na raiz do ano da entrega (ano + 1); o cliente pelo CNPJ da
  // planilha, pelo nome no arquivo contra o cadastro ou pela pasta de origem
  // 29/10/2026 (B5): o nome pode vir sem o ano ("DEFIS.xlsx", "DEFIS - NADIA FERREIRA.xlsx"): o ano-calendário é o do título ("JANEIRO A DEZEMBRO 2024")
  const mDefis0 = /^DEFIS\b\s*-?\s*(.*)$/.exec(nome.replace(/\.[A-Z0-9]{2,4}$/, '').trim());
  let mDefis = null;
  if (mDefis0) {
    const resto0 = mDefis0[1], ma = /(?<![\d.])(20\d{2})(?!\d)/.exec(resto0);
    const anoTit = (/JANEIRO A DEZEMBRO\s+(20\d{2})\b/.exec(u) || [])[1];
    // (29/10/2026) o ano-calendário também está nos dados: a primeira linha de dados é janeiro ("PERIODO" = 01/01/AAAA, a data em série do Excel). Vale mais que o título
    // (o modelo copiado de um ano para outro: "JANEIRO A DEZEMBRO 2020" na planilha de 2021) e dispensa a segunda fonte do cliente
    const anoDados = anoDaPlanilhaDefis(entrada.planilha);
    const resto = (ma ? resto0.replace(ma[0], ' ') : resto0).replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '').trim();
    if (ma && anoDados && +ma[1] !== anoDados) return { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, tipo: 'DEFIS PLANILHA', setor: 'FISCAL', evidencias: ev.concat('o ano no nome do arquivo (' + ma[1] + ') não é o dos dados da planilha (' + anoDados + ')') };
    if (ma || anoTit || anoDados) { mDefis = [mDefis0[0], ma ? ma[1] : anoDados ? String(anoDados) : anoTit, resto]; mDefis.semAnoNoNome = !ma && !anoDados; mDefis.anoDosDados = !!anoDados; }
  }
  if (mDefis0 && !mDefis) return { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, tipo: 'DEFIS PLANILHA', setor: 'FISCAL', evidencias: ev.concat('planilha da DEFIS sem o ano no nome nem em "JANEIRO A DEZEMBRO AAAA" do título') };
  if (mDefis) {
    const base = { tipo: 'DEFIS PLANILHA', setor: 'FISCAL', fonte: 'planilha de apoio da DEFIS (Vitor, 27/10/2026)' };
    let cli = unico(documentosDoTexto((entrada.planilha || []).map(l => (l || []).join(' | ')).join('\n')).flatMap(d => clientesDoDoc(d.doc, cad))), como = 'doc', conf = 0.95;
    // a razão social no título da planilha ("DRE - ALDINEI MIRANDA ARAUJO ME - JANEIRO A DEZEMBRO 2025")
    const tit = /\bDRE\s*-\s*(.+?)\s*-\s*JANEIRO A DEZEMBRO/.exec(u);
    const doTitulo = tit ? (unico(clientesPeloNomeNoTexto(tit[1], cad)) || clientePeloNomeCurto(tit[1], cad) || foraDoCadastro(tit[1], cad)) : null;
    // (29/10/2026, Vitor) o nome curto de matriz e filial ("ROSILENE" = a 51 e a filial 149) é o cliente da MATRIZ: a DEFIS é uma só, da empresa
    const doNomeArq = mDefis[2].trim() ? (clientePeloNomeCurto(mDefis[2], cad) || matrizPeloNomeCurto(mDefis[2], cad) || foraDoCadastro(mDefis[2], cad)) : null;
    const sub = clienteDaPasta(entrada.rel || entrada.nome, cad), daPasta = sub && sub.forte ? sub.codigo : null;
    if (cli == null) {
      // o título que nomeia OUTRO cliente é o modelo copiado de uma pasta para outra (o mesmo "DRE - DORNAS HAVANA" em 14 pastas): só vale
      // quando o nome do arquivo ou o CNPJ o confirmam; com a pasta conferida (código e nome) e o nome do arquivo sem outro cliente, vale a pasta
      let tituloVale = doTitulo;
      if (doTitulo != null && daPasta != null && doTitulo !== daPasta && (doNomeArq == null || doNomeArq === daPasta)) { tituloVale = null; ev.push('o título da planilha ("DRE - ' + tit[1].trim() + '") é de outro cliente (' + doTitulo + '): modelo copiado; vale a pasta de origem (' + daPasta + ')'); }
      // (29/10/2026, Vitor) sem pasta de cliente (a DEFIS solta num compactado), o nome do arquivo com o nome inteiro de um cliente (2 palavras ou mais, "EMPORIO VERDE") vence o título da
      // planilha de OUTRO cliente: o título é o modelo copiado ("DRE - PEREIRA RUAS…" na planilha do Empório Verde)
      if (daPasta == null && doNomeArq != null && tituloVale != null && tituloVale !== doNomeArq && textoDeNome(mDefis[2]).trim().split(' ').filter(w => w.length >= 2).length >= 2) { ev.push('o título da planilha ("DRE - ' + tit[1].trim() + '", cliente ' + tituloVale + ') é o modelo copiado de outro cliente: vale o nome inteiro no arquivo (' + doNomeArq + '; Vitor, 29/10/2026)'); tituloVale = null; }
      const votos = [tituloVale, doNomeArq, daPasta].filter(x => x != null);
      // sem o ano no nome, o ano vem do título, que pode ser o do modelo copiado: aí o cliente precisa de duas fontes que concordem
      if (mDefis.semAnoNoNome && new Set(votos).size === 1 && votos.length < 2) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('sem o ano no nome do arquivo, o ano é o do título da planilha e só uma fonte diz o cliente (' + votos[0] + '): o título pode ser de um modelo copiado') });
      if (new Set(votos).size > 1) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('o título da planilha, o nome do arquivo e a pasta de origem dizem clientes diferentes: ' + [...new Set(votos)].join(', ')) });
      if (votos.length) { cli = votos[0]; como = daPasta != null && cli === daPasta ? 'pastaConferida' : 'nome'; conf = votos.length >= 2 ? 0.92 : 0.88; ev.push('cliente pelo ' + (tituloVale != null ? 'título da planilha' : doNomeArq != null ? 'nome no arquivo' : 'pasta de origem') + (votos.length >= 2 ? ' (confere com ' + (votos.length - 1) + ' outra fonte)' : '')); }
    }
    if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('o nome no arquivo não é de um cliente só do cadastro') });
    // (29/10/2026, Vitor) a planilha da DEFIS é relatório do FISCAL: FISCAL\<regime>\RELATÓRIOS ALTERDATA\<ano-calendário> (não a 14. DEFIS, que é da declaração, nem o RELATÓRIOS ALTERDATA do contábil)
    const regimeDefis = (cad.porCod.get(cli) || {}).regime || 'SIMPLES NACIONAL';
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: como, confianca: conf, competencia: { ano: +mDefis[1] }, caminho: ['FISCAL', regimeDefis, 'RELATÓRIOS ALTERDATA', String(mDefis[1])], nomeFinal: mDefis[1] + ' - DEFIS PLANILHA' + ext0 });
  }
  // o papel de trabalho (Vitor, 27/10/2026; 04): a depreciação e as planilhas de controle do Simples ("PLANILHA SIMPLES NACIONAL
  // 2018…", "TRIBUTADO.xls") → CONTÁBIL\PAPÉIS DE TRABALHO\ANO\, nome original; o cliente pela pasta de origem (03); o ano pelo
  // nome, senão pela pasta; o nome com o código de OUTRO cliente ("lançamentos 509") fica
  // (27/10/2026, Vitor) a declaração de inventário e o balanço em planilha ("BALANÇO 2021 - DORNAS HAVANA.xlsx") também
  // (Vitor, 29/10/2026, 3ª rodada, decisão 12) o inventário e o estoque em planilha ("BALANÇOS2020.xml", o SpreadsheetML com o título "Inventário" e "ANO: 2020" da Torra Torra) também,
  // pelo nome (inventário, estoque, balanços) ou pelo título no topo da planilha; só com o cliente certo (a pasta de origem conferida, o CNPJ, a conta ou o arquivo confirmado)
  const topoPl = norm((entrada.planilha || []).slice(0, 8).map(l => (l || []).filter(v => v != null && String(v).trim()).join(' ')).join('\n'));
  const inventarioPl = !/^DEFIS\b/.test(nome) && (/^BALANCOS\d*\b|\bINVENTARIO\b|\bESTOQUE\b/.test(nome.replace(/\.[A-Z0-9]{2,4}$/, '').replace(/[_.]/g, ' ')) || /(?:^|\n)\s*(INVENTARIO|ESTOQUE|RELATORIO DE ESTOQUE|INVENTARIO DE (PRODUTOS|ESTOQUE|MERCADORIAS))\s*(?:\n|$)/.test(topoPl));
  if (/DEPRECIA[CÇ][AÃ]O/.test(norm(entrada.nome)) || /^PLANILHA SIMPLES NACIONAL|^TRIBUTADO\.|DECLARACAO DE INVENTARIO|^INVENTARIO\b|^BALANCO\b/.test(nome) || inventarioPl) {
    const base = { tipo: 'PAPEL DE TRABALHO', setor: 'CONTABIL', fonte: 'papéis de trabalho (Vitor, 27/10/2026; 04)' };
    const c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : clientePelaPastaOuGrupo(entrada.rel || entrada.nome, entrada.nome, cad, ev);
    if (!c) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('a pasta de origem não diz o cliente') });
    if (inventarioPl && !/^INVENTARIO\b|^BALANCO\b|DECLARACAO DE INVENTARIO/.test(nome) && !['pastaConferida', 'doc', 'conta', 'hash'].includes(c.como)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.4, cliente: c.cliente, evidencias: ev.concat('inventário/estoque em planilha: o cliente só pela pasta de origem, sem conferir o nome (Vitor, 29/10/2026: só com o cliente certo)') });
    const outros = (nome.replace(/(19|20)\d{2}/g, ' ').match(/(?<![\d.])\d{2,3}(?![\d.])/g) || []).map(Number).filter(x => x !== c.cliente && cad.porCod.has(x) && x > 12);
    if (outros.length) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, cliente: c.cliente, evidencias: ev.concat('o nome traz o código de outro cliente (' + outros.join(', ') + ')') });
    // o CNPJ/CPF de OUTRO cliente no topo da planilha (o inventário copiado de outra empresa): não decide
    if (inventarioPl && documentosDoTexto(topoPl).some(x => clientesDoDoc(x.doc, cad).some(k => k !== c.cliente))) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, cliente: c.cliente, evidencias: ev.concat('o topo da planilha traz o CNPJ/CPF de outro cliente') });
    const a = /(?:^|[^0-9])(20\d{2})(?![0-9])/.exec(nome.replace(/\.[A-Z0-9]{2,4}$/, '')), p = anoDaPasta(entrada.rel || '') || competenciaDaPasta(entrada.rel || '');
    const anoTopo = inventarioPl ? +((/\bANO:?\s*\|?\s*(?:\|\s*)*(20\d{2})\b/.exec(norm((entrada.planilha || []).slice(0, 8).map(l => (l || []).join(' | ')).join('\n'))) || [])[1] || 0) : 0;
    const ano = a ? +a[1] : anoTopo && anoOk(anoTopo) ? anoTopo : p ? p.ano : null;
    if (!ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, cliente: c.cliente, evidencias: ev.concat('sem o ano no nome nem na pasta de origem') });
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: c.cliente, comoCliente: c.como, confianca: c.conf, competencia: { ano }, caminho: ['CONTÁBIL', 'PAPÉIS DE TRABALHO', String(ano)], nomeFinal: entrada.nome });
  }
  const mBal = /BALANCETE\s+(\d{1,4})\s+(20\d{2})-(\d{2})/.exec(nome);
  if (mBal || /BALANCETE/.test(u)) {
    let cli = mBal && cad.porCod.has(+mBal[1]) ? +mBal[1] : null;
    let conf = cli ? 0.9 : 0;
    const docs = documentosDoTexto(linhas.join('\n')).map(d => d.doc);
    const porDoc = unico(docs.flatMap(d => clientesDoDoc(d, cad)));
    if (porDoc) { if (cli && cli !== porDoc) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, tipo: 'BALANCETE', setor: 'CONTABIL' }; cli = porDoc; conf = 0.97; }
    if (!cli) { const n = unico(clientesPeloNomeNoTexto(linhas.join('\n'), cad)); if (n) { cli = n; conf = 0.88; } }
    // (09/11/2026, os NÃO IDENTIFICADOS) a matriz e a filial com o mesmo nome (572 e 582 FREEDOM REFORESTING): o nome no texto não decide entre as duas; decide a pasta de
    // origem com o código e o nome conferidos ('FERNANDO\572 FREEDOM REFORESTING LTDA\2025\09.2025\Balancete 09.2025.xls'), só quando o nome do arquivo também diz
    // balancete, o topo não é de extrato (o do BB tem a coluna 'Data balancete') e o nome no texto inclui o cliente da pasta (nenhum CNPJ de outro)
    let pelaPasta = false;
    if (!cli && /BALANCETE/.test(nome) && !/EXTRATO/.test(u.slice(0, 600))) {
      const pz = clienteDaPasta(entrada.rel || entrada.nome, cad);
      const outroDoc = docs.some(d => { const cs = clientesDoDoc(d, cad); return cs.length && pz && !cs.includes(pz.codigo); });
      if (pz && pz.forte && !outroDoc && clientesPeloNomeNoTexto(linhas.join('\n'), cad).includes(pz.codigo)) { cli = pz.codigo; conf = 0.9; pelaPasta = true; ev.push(pz.como + ' (o nome no texto é o da matriz e o da filial)'); }
    }
    if (!cli) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: 'BALANCETE', setor: 'CONTABIL' };
    // (09/11/2026) o ano: o nome do arquivo, a pasta de origem e só por último o texto, número inteiro (o "(20\d{2})" solto tirou 2054 de um número da planilha do "Balancete 12.2025.xls" da 572)
    const relBal = entrada.rel || entrada.nome;
    const anoValido = a => anoOk(a) && a <= (ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear();
    const ano = [mBal ? +mBal[2] : 0, (competenciaDoNome(entrada.nome) || {}).ano, +((/(?<![0-9])(20\d{2})(?![0-9])/.exec(nome) || [])[1] || 0), (anoDaPasta(relBal) || {}).ano, (competenciaDaPasta(relBal) || {}).ano]
      .concat([...u.matchAll(/(?<![\d,])(20\d{2})(?![.,]?\d)/g)].map(m => +m[1])).find(anoValido) || null;
    if (!ano) return { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, tipo: 'BALANCETE', setor: 'CONTABIL' };
    ev.push(mBal ? 'nome do arquivo do Alterdata (código e mês)' : 'título "Balancete"');
    return { acao: 'ARQUIVAR', cliente: cli, comoCliente: porDoc ? 'doc' : pelaPasta ? 'pastaConferida' : 'nome', confianca: conf, tipo: 'BALANCETE', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'REGISTRO DE LIVROS', '(001) ' + ano], nomeFinal: entrada.nome, fonte: '04 (Balancete e ECD)' };
  }
  // o extrato do banco exportado em planilha (28/10/2026: "Banco Sicoob 09-2025.xls" da 443, as colunas "DATA LANCAMENTO | VALOR
  // LANCAMENTO | DESCRICAO HISTORICO"): 04, Bancários, como o PDF — "MM-AAAA.xls" em EXTRATOS\ANO\MÊS\BANCÁRIOS\<BANCO>; o banco pelo
  // nome do arquivo ou da pasta; o cliente pela pasta de origem (a planilha não traz o titular); o mês pelo nome, senão pelas datas
  // o extrato do banco em planilha que traz o banco, a agência e a conta no cabeçalho (29/10/2026, Vitor: "elas têm o banco, a agência, a conta e o período"): "Bradesco Net
  // Empresa / Extrato de: Agência: 2557 Conta: 7393-8" e as colunas Data | Lançamento | Crédito | Débito | Saldo. O cliente é o dono da conta no cadastro (matriz e filiais
  // separadas); a conta que bate com o cadastro confirma o banco; o banco ou a conta que o cliente não tem continuam barrados (BANCO_NAO_CADASTRADO_NO_CLIENTE)
  {
    const cabLongo = norm(linhas.join('\n'));
    const temColunas = /\bDATA\b/.test(cabLongo) && /\b(HISTORICO|LANCAMENTO|DESCRICAO)\b/.test(cabLongo) && /\b(VALOR|CREDITO|DEBITO|SALDO)\b/.test(cabLongo);
    const textoPl = linhas.join('\n');
    const bancoConteudo = bancoDoTexto(textoPl, true);
    const bancoNome = bancoDoNome(entrada.nome) || bancoDoNome(partesDoCaminho(entrada.rel).slice(-2, -1)[0] || '');
    const contasPl = contasDoDocumento(textoPl, true);
    const banco = bancoConteudo || bancoNome;
    // a maquininha só pelo cabeçalho (até a linha das colunas): os lançamentos do extrato falam de tarifa, taxa e cobrança
    const iCol = linhas.findIndex(l => /\bDATA\b/.test(norm(l)) && /\b(HISTORICO|LANCAMENTO|DESCRICAO)\b/.test(norm(l)));
    const soCabecalho = norm((iCol >= 0 ? linhas.slice(0, iCol + 1) : linhas.slice(0, 4)).join('\n'));
    if (temColunas && !ehMaquininha(soCabecalho) && banco && !SO_MAQUININHA.has(banco) && (contasPl.length || bancoConteudo)) {
      const base = { tipo: 'EXTRATO', setor: 'CONTABIL', fonte: 'extrato do banco em planilha com o banco e a conta no cabeçalho (29/10/2026; 04, Bancários)' };
      if (bancoConteudo && bancoNome && bancoConteudo !== bancoNome && !cabecalhoDesmenteONome(textoPl, bancoConteudo, bancoNome)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_DIVERGENTE', confianca: 0.6, evidencias: ev.concat('conteúdo: ' + bancoConteudo + ' × nome do arquivo ou pasta: ' + bancoNome) });
      const pc = clientesPelasContas(contasPl, banco, cad);
      let cli = pc.clientes.length === 1 ? pc.clientes[0] : null, como = cli != null ? 'conta' : null, conf = cli != null ? 0.97 : 0;
      if (pc.clientes.length > 1) { const p = daPastaEntre(pc.clientes, entrada.rel, cad); if (p != null) { cli = p; como = 'conta'; conf = 0.95; } else return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, contaAmbigua: true, evidencias: ev.concat('a conta está em ' + pc.clientes.length + ' clientes do cadastro: ' + pc.contas.join('; ')) }); }
      if (cli != null) ev.push('a conta do extrato bate com o cadastro: ' + pc.contas.join('; '));
      const sub = clienteDaPasta(entrada.rel || entrada.nome, cad);
      if (cli != null && sub && sub.forte && sub.codigo !== cli) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, cliente: cli, evidencias: ev.concat('a conta é do cliente ' + cli + ' e a pasta de origem, conferida, é a do ' + sub.codigo) });
      if (cli == null) { const c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : clientePelaPastaOuGrupo(entrada.rel || entrada.nome, entrada.nome, cad, ev); if (!c) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('extrato em planilha: nem a conta nem a pasta de origem dizem o cliente') }); cli = c.cliente; como = c.como; conf = Math.min(c.conf, 0.9); }
      // o mês dos lançamentos (lidos na planilha toda) vale mais que o nome e que a pasta de origem; um mês só, senão o arquivo junta vários meses e fica para olhar
      const mesesPl = (entrada.planilha && entrada.planilha.meses) || null;
      let comp = null, consolidadoDe = null;
      if (mesesPl && Object.keys(mesesPl).length) {
        const maior = Math.max(...Object.values(mesesPl));
        // o mês com 1 ou 2 lançamentos ao lado de um com 20 ou mais é a virada do extrato (o estorno, o lançamento do dia 1º), não outro mês
        const ks = Object.keys(mesesPl).filter(k => !(mesesPl[k] <= 2 && maior >= 20));
        ks.sort();
        // vários meses seguidos: o extrato consolidado, como o do PDF ("MM-AAAA A MM-AAAA", na pasta do último mês); mês faltando no meio não é consolidado
        const seq = ks.map(k => +k.slice(0, 4) * 12 + +k.slice(5) - 1);
        if (ks.length > 1 && (ks.length > 12 || seq.some((v, i) => i && v !== seq[i - 1] + 1))) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o extrato junta lançamentos de ' + ks.length + ' meses não seguidos ou mais de 12 (' + ks.join(', ') + '): não é de um mês nem consolidado') });
        comp = { ano: +ks[ks.length - 1].slice(0, 4), mes: +ks[ks.length - 1].slice(5) };
        if (ks.length > 1) { consolidadoDe = { ano: +ks[0].slice(0, 4), mes: +ks[0].slice(5) }; ev.push('extrato consolidado de ' + ks.length + ' meses (' + mesAno(consolidadoDe) + ' a ' + mesAno(comp) + '), na pasta do último mês'); }
        else ev.push('competência pelas datas de todos os lançamentos (' + mesAno(comp) + ')');
        const doNome = competenciaDoNome(entrada.nome);
        if (doNome && (doNome.mes !== comp.mes || doNome.ano !== comp.ano)) ev.push('o nome do arquivo diz ' + mesAno(doNome) + ', mas os lançamentos são de ' + mesAno(comp) + ': vale o conteúdo');
      }
      if (!comp) { const p = periodoEscrito(textoPl) || periodoLivre(textoPl); if (p && p.de.mes === p.ate.mes && p.de.ano === p.ate.ano) comp = { mes: p.ate.mes, ano: p.ate.ano }; }
      if (!comp) comp = competenciaDoNome(entrada.nome);
      if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli });
      // o banco vale pelo conteúdo quando está escrito, ou quando a conta lida bate com a conta desse banco no cadastro do cliente
      const contaBate = pc.clientes.length >= 1 && ((cad.contas || []).some(x => x.codigo === cli && (!x.banco || x.banco === banco) && contasPl.some(d => mesmaConta(d.conta, x.conta) && (!d.agencia || !x.agencia || d.agencia.base === x.agencia.base))));
      ev.push('extrato do ' + banco + ' em planilha (' + (bancoConteudo ? 'o banco escrito no conteúdo' : 'o banco pelo nome; a conta lida bate com o cadastro') + ')');
      return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: como, confianca: conf, competencia: comp, caminho: ['CONTÁBIL', 'EXTRATOS', String(comp.ano), dois(comp.mes), 'BANCÁRIOS', banco], nomeFinal: (consolidadoDe ? mesAno(consolidadoDe) + ' A ' : '') + mesAno(comp) + ext0, bancoPeloConteudo: !!bancoConteudo || contaBate, bancoPeloNomeOk: !bancoConteudo && !contaBate });
    }
  }
  const cab = linhas.slice(0, 3).map(norm).join('\n');
  let bancoPl = bancoDoNome(entrada.nome) || bancoDoNome(partesDoCaminho(entrada.rel).slice(-2, -1)[0] || '');
  // (29/10/2026, Vitor) o extrato da CDL (536) "EXTRATO CONTA CORRENTE / DATA | HISTÓRICO | VALOR", sem o banco nem a conta no conteúdo: o banco pelo nome do arquivo ou da pasta (SICOOB), como nos
  // PDFs; a trava do banco no cadastro (o cliente tem esse banco) continua valendo
  // (29/10/2026, Vitor, 3ª rodada, decisão 1) sem o banco no nome nem na pasta ("EXTRATO BANCARIO JANEIRO 2025.xls" da CDL): o banco único do cadastro do cliente (bancoUnicoDoCadastro)
  const extratoPl = (/\bDATA( DO)? LANCAMENTO\b/.test(cab) || /^EXTRATO CONTA CORRENTE\b[\s\S]{0,60}\bDATA\b/.test(cab)) && /\bHISTORICO\b/.test(cab) && /\bVALOR\b/.test(cab);
  if (extratoPl && (bancoPl ? !SO_MAQUININHA.has(bancoPl) : !porHash && !bancoDoTexto((entrada.planilha || []).slice(0, 40).map(l => (l || []).join(' | ')).join('\n')))) {
    const base = { tipo: 'EXTRATO', setor: 'CONTABIL', fonte: 'extrato do banco em planilha (28/10/2026; 04, Bancários)' };
    let c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : clientePelaPastaOuGrupo(entrada.rel || entrada.nome, entrada.nome, cad, ev);
    if (!c) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('extrato em planilha: a pasta de origem não diz o cliente') });
    // a pasta da 536 ("536 CDL DE TAIOBEIRAS") não confere com a razão do cadastro: a decisão do Vitor é por cliente, o código da pasta vale (como nas planilhas soltas dela)
    if (c.como === 'pasta' && PLANILHA_SOLTA_CLIENTES.has(c.cliente)) { c = { cliente: c.cliente, conf: 0.9, como: 'pastaConferida' }; ev.push('o código ' + c.cliente + ' da pasta de origem vale (a pasta não repete a razão do cadastro; decisão por cliente, Vitor, 29/10/2026)'); }
    let bancoUnico = false;
    if (!bancoPl) {
      const textoTodo = (entrada.planilha || []).slice(0, 40).map(l => (l || []).join(' | ')).join('\n');
      const u1 = bancoUnicoDoCadastro(cad, c, textoTodo, contasDoDocumento(textoTodo, true));
      if (!u1.banco) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_AUSENTE', confianca: 0.5, cliente: c.cliente, evidencias: ev.concat('extrato em planilha sem o banco no conteúdo, no nome e na pasta: ' + u1.porque) });
      bancoPl = u1.banco; bancoUnico = true;
      ev.push('o banco pelo cadastro: o cliente ' + c.cliente + ' só tem conta no ' + bancoPl + ' (o extrato não diz o banco; Vitor, 29/10/2026)');
    }
    let comp = competenciaDoNome(entrada.nome);
    if (!comp) { const pd = periodoPelasDatas((entrada.planilha || []).map(l => (l || []).join(' | ')).join('\n')); if (pd) comp = { mes: pd.ate.mes, ano: pd.ate.ano }; }
    // sem o mês no nome: o mês de todos os lançamentos da planilha, quando é um só (a virada do extrato, com 1 ou 2 lançamentos ao lado de um mês cheio, não conta)
    if (!comp) { const ms = (entrada.planilha && entrada.planilha.meses) || {}, maior = Math.max(0, ...Object.values(ms)), ks = Object.keys(ms).filter(k => !(ms[k] <= 2 && maior >= 20)); if (ks.length === 1) { comp = { ano: +ks[0].slice(0, 4), mes: +ks[0].slice(5) }; ev.push('competência pelas datas de todos os lançamentos (' + mesAno(comp) + ')'); } }
    if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: c.cliente });
    ev.push('extrato do ' + bancoPl + ' em planilha (colunas de lançamento; o banco ' + (bancoUnico ? 'único do cadastro' : 'pelo nome') + ')');
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: c.cliente, comoCliente: c.como, confianca: Math.min(c.conf, 0.9), competencia: comp, caminho: ['CONTÁBIL', 'EXTRATOS', String(comp.ano), dois(comp.mes), 'BANCÁRIOS', bancoPl], nomeFinal: mesAno(comp) + ext0, bancoPeloConteudo: bancoDoTexto(u) === bancoPl, bancoPeloNomeOk: !bancoDoTexto(u) || bancoDoTexto(u) === bancoPl }, bancoUnico ? { bancoUnico: true } : {});
  }
  if (ehMaquininha(u)) {
    // Dicionário §6.1.3: planilha sem título, colunas de conciliação de cartão = maquininha
    ev.push('§6.1.3: colunas de conciliação de maquininha');
    // (28/10/2026) a operadora também pela pasta ("…\Cielo\Recebiveis 01.2025.xlsx")
    const operadora = bancoDoTexto(u) || bancoDoNome(entrada.nome) || bancoDoNome(partesDoCaminho(entrada.rel).slice(-2, -1)[0] || '');
    const linhasTxt = (entrada.planilha || []).map(l => (l || []).join(' | '));
    const texto = linhasTxt.join('\n');
    // o cliente: CNPJ da planilha; senão a razão social que aparece na maioria das linhas (nome do comprador também
    // pode casar com um cliente pessoa física, por isso a maioria e não "qualquer linha")
    let cli = unico(documentosDoTexto(texto).flatMap(d => clientesDoDoc(d.doc, cad)));
    if (!cli) {
      const votos = new Map();
      linhasTxt.forEach(l => clientesPeloNomeNoTexto(l, cad).forEach(c => votos.set(c, (votos.get(c) || 0) + 1)));
      const ord = [...votos.entries()].sort((a, b) => b[1] - a[1]);
      if (ord.length && ord[0][1] >= Math.max(2, linhasTxt.length / 2) && (!ord[1] || ord[0][1] >= 3 * ord[1][1])) cli = ord[0][0];
    }
    const p = periodoEscrito(u) || periodoLivre(u);
    const meses = {};
    for (const m of texto.matchAll(/\b\d{2}[/-](\d{2})[/-](20\d{2})\b/g)) { const k = m[2] + '-' + m[1]; meses[k] = (meses[k] || 0) + 1; }
    const top = Object.entries(meses).sort((a, b) => b[1] - a[1])[0];
    const comp = p ? { mes: p.ate.mes, ano: p.ate.ano } : top ? { ano: +top[0].slice(0, 4), mes: +top[0].slice(5) } : competenciaDoNome(entrada.nome);
    if (!operadora || !cli || !comp) return { acao: 'NAO_IDENTIFICADO', motivo: !operadora ? 'BANCO_AUSENTE' : !cli ? 'CLIENTE_NAO_LOCALIZADO' : 'COMPETENCIA_AUSENTE', confianca: 0.5, tipo: 'MAQUININHAS', setor: 'CONTABIL', cliente: cli };
    const ext = (/\.[a-z0-9]+$/i.exec(entrada.nome) || ['.xlsx'])[0].toLowerCase();
    return { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'nome', confianca: 0.88, tipo: 'MAQUININHAS', setor: 'CONTABIL', competencia: comp, caminho: ['CONTÁBIL', 'EXTRATOS', String(comp.ano), dois(comp.mes), 'MAQUININHAS', operadora], nomeFinal: mesAno(comp) + ext, fonte: 'Dicionário §6.1.3; 04 (Maquininhas)' };
  }
  // (Vitor, 05/11/2026) o cartão de ponto em planilha ("Planilha - Cálculo Cartão de Ponto", uma por funcionário: "VANIR.xlsx" da MINIMERCADO SANTO EXPEDITO):
  // DEPARTAMENTO PESSOAL\MM\CARTÃO DE PONTO, nome original; o cliente pelo CNPJ da planilha ou pela pasta de origem, o mês pelo nome ou pela pasta de origem
  if (/CARTAO DE PONTO|CARTAO PONTO|FOLHA DE PONTO/.test(u.slice(0, 4000)) || /^(CARTAO|FOLHA) (DE )?PONTO\b/.test(norm(entrada.nome))) {
    const base = { tipo: 'CARTAO DE PONTO', setor: 'FOLHA_SOCIETARIO', fonte: 'cartão de ponto (Vitor, 05/11/2026)' };
    const doc = unico(documentosDoTexto(u).filter(x => !ESCRITORIO.has(x.doc)).flatMap(x => clientesDoDoc(x.doc, cad)));
    const c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : doc != null ? { cliente: doc, conf: 0.95, como: 'doc' } : clientePelaPastaOuGrupo(entrada.rel || entrada.nome, entrada.nome, cad, ev);
    if (!c) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('cartão de ponto: nem a planilha nem a pasta de origem dizem o cliente') });
    // a pasta com a razão inteira do cadastro ("2026-10\MINIMERCADO SANTO EXPEDITO LTDA ME", a pasta do mês do cliente) basta para o cartão de ponto (o conteúdo é só horário)
    if (c.como === 'pasta') { const cli = cad.porCod.get(c.cliente); const pastaDe = partesDoCaminho(entrada.rel || '').slice(-2, -1)[0] || ''; const pe = cad.porNomeEntregas && cad.porNomeEntregas.get(chaveNome(pastaDe));
      if (cli && chaveNome(pastaDe) && ([cli.razao, cli.fantasia].concat(cli.outrosNomes || []).filter(Boolean).some(n => chaveNome(n) === chaveNome(pastaDe)) || (pe && pe.size === 1 && pe.has(cli.codigo)))) { c.conf = 0.9; c.como = 'pastaConferida'; ev.push('a pasta "' + pastaDe + '" é a razão inteira do cliente ' + c.cliente + ' no cadastro'); } }
    const pasta = anoDaPasta(entrada.rel || '') || competenciaDaPasta(entrada.rel || '');
    const comp = competenciaDoNome(entrada.nome) || (pasta && pasta.mes ? { mes: pasta.mes, ano: pasta.ano } : null);
    if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: c.cliente, evidencias: ev.concat('cartão de ponto: o mês não está no nome nem na pasta de origem') });
    ev.push('cartão de ponto em planilha: DEPARTAMENTO PESSOAL\\' + dois(comp.mes) + '\\CARTÃO DE PONTO (Vitor, 05/11/2026)');
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: c.cliente, comoCliente: c.como, confianca: Math.min(c.conf, 0.9), competencia: { mes: comp.mes, ano: comp.ano }, caminho: ['DEPARTAMENTO PESSOAL', dois(comp.mes), 'CARTÃO DE PONTO'], nomeFinal: entrada.nome, evidencias: ev });
  }
  if (porHash) {
    // 04: documento contábil sem sub-regra, com cliente identificado → CONTÁBIL\OUTROS DOCUMENTOS\[ANO]\, nome original;
    // o ano do conteúdo, senão o da subpasta de origem ("2026-10\"), senão o ano corrente
    const ano = ((/(?:^|\\)(20\d{2})-\d{2}(?:\\|$)/.exec(entrada.rel || '')) || [])[1] || String((ctx.hoje || new Date()).getFullYear());
    ev.push('cliente confirmado pelo responsável (arquivo) e sem sub-regra: OUTROS DOCUMENTOS (04)');
    return { acao: 'ARQUIVAR', cliente: porHash, comoCliente: 'hash', confianca: 0.97, tipo: 'OUTROS DOCUMENTOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OUTROS DOCUMENTOS', ano], nomeFinal: entrada.nome, fonte: '04 (Outros documentos)' };
  }
  return { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', confianca: 0, tipo: 'PLANILHA', evidencias: ev.concat('planilha sem regra determinística') };
}

/**
 * Números de conta escritos no documento ("Conta:15.062-2", "AG 3110 CC 99699-2", "02557 | 0006310-0",
 * "Agência/Conta Corrente: 060 - SALINAS/000011887-9"): só dígitos, sem zeros à esquerda.
 */
function contasDoTexto(texto) {
  const u = norm(texto).slice(0, 4000);
  const out = new Set();
  const res = [
    /(?:\bCONTA(?: CORRENTE)?|\bC\/C|\bCC)\b[^0-9\n]{0,30}?(?:\d{3,5}\s*[|/ -]\s*)?(?:[A-Z ]{0,20}\/)?([\d.]{3,15}-[\dX])(?![\d])/g,
    /\b\d{4,5} \| (\d{5,13}-[\dX])/g,
  ];
  for (const re of res) for (const m of u.matchAll(re)) { const c = so(m[1]).replace(/^0+/, ''); if (c.length >= 4) out.add(c); }
  return [...out];
}
/**
 * 03: "conta que aparece em extrato já arquivado de um cliente: achou em um único cliente → é dele". ctx.contas é o
 * índice banco:conta → Map(cliente → Set(hash dos arquivos)) montado com o que já está arquivado (arquivador-novo.js,
 * --aprender-contas). `excluir`: o hash do próprio arquivo (na medição, para ele não se reconhecer).
 */
function clientePelaConta(bruto, banco, ctx, excluir) {
  if (!ctx.contas || !banco) return null;
  const achados = new Set();
  for (const c of contasDoTexto(bruto)) {
    const porCli = ctx.contas.get(banco + ':' + c);
    if (!porCli) continue;
    for (const [cli, hashes] of porCli) if ([...hashes].some(h => h !== excluir)) achados.add(cli);
  }
  for (const k of CONTAS_CONFIRMADAS) if (k.banco === banco && contasDoTexto(bruto).some(c => c.endsWith(k.conta) || k.conta.endsWith(c))) { const c = confirmado(k.codigo, k.nome, ctx.cadastro); if (c != null) achados.add(c); }
  return achados.size === 1 ? [...achados][0] : null;
}

/**
 * A conta bancária do CADASTRO (Vitor, 28/10/2026: "o cliente do extrato, do comprovante e da aplicação deve sair da CONTA
 * BANCÁRIA, conta por conta, para separar matriz e filiais"): clientes.contasBancarias do Entregas e os bancos do Cadastro do
 * nads, guardados no cache do cadastro com o código (arquivador-cadastro.js). Agência e conta só com os dígitos, sem pontos,
 * traços e zeros à esquerda; o dígito verificador separado e opcional ("2705-7" → 2705 e 7; "0001" → 1; "9558283" sem dígito).
 */
function numeroDeConta(s) {
  const t = String(s == null ? '' : s).toUpperCase().replace(/\s+/g, '');
  const m = /^([\d.]+)-([\dX])$/.exec(t) || /^([\d.]+)$/.exec(t);
  if (!m) return null;
  const base = so(m[1]).replace(/^0+/, '');
  return base ? { base, dv: m[2] || null } : null;
}
/**
 * A mesma conta? Com os dois dígitos, base e dígito iguais; sem um deles, a base do outro, ou a base + o dígito ("95582839" do
 * extrato da Stone = "9558283" do cadastro). O número com a operação da Caixa na frente ("1292.000577985298-3") também casa
 * com o sem ela (o mais curto com 8 dígitos ou mais no fim do mais comprido).
 */
function mesmaConta(a, b) {
  if (!a || !b) return false;
  const fim = (x, y) => { const [c, l] = x.length <= y.length ? [x, y] : [y, x]; return c === l || (c.length >= 8 && l.endsWith(c)); };
  if (a.dv && b.dv) return a.dv === b.dv && fim(a.base, b.base);
  if (a.dv || b.dv) { const [x, y] = a.dv ? [a, b] : [b, a]; return fim(y.base, x.base) || fim(y.base, x.base + x.dv); }
  if (fim(a.base, b.base)) return true;
  const [c, l] = a.base.length <= b.base.length ? [a.base, b.base] : [b.base, a.base];
  return c.length >= 5 && l.length === c.length + 1 && l.startsWith(c);
}
const BANCO_DO_CADASTRO = { BB: 'BANCO DO BRASIL', 'BANCO DO BRASIL': 'BANCO DO BRASIL', BNB: 'BNB', 'BANCO DO NORDESTE': 'BNB', MERCADOPAGO: 'MERCADO PAGO', 'MERCADO PAGO': 'MERCADO PAGO', ITAU: 'ITAU', C6: 'C6', 'C6 BANK': 'C6', CEF: 'CAIXA', CAIXA: 'CAIXA', INFINITEPAY: 'INFINITEPAY', BTG: 'BTG PACTUAL' };
/** O banco do cadastro ("bb", "banco-do-brasil", "mercadopago", "Itaú") no nome que as regras usam ("BANCO DO BRASIL"…). */
function bancoDoCadastro(b) {
  const k = norm(String(b || '')).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!k) return null;
  if (BANCO_DO_CADASTRO[k]) return BANCO_DO_CADASTRO[k];
  const peloNome = BANCOS.find(([, re]) => re.test(k));
  return peloNome ? peloNome[0] : k;
}
/**
 * A agência e a conta do titular escritas no documento: [{ agencia, conta, pos }] (cada uma { base, dv }; a agência pode faltar).
 * Layouts: "Agência: 2705-7 Conta: 28265-0" e "Ag. 2705-7 C/C 26345-1" (BB), "AGENCIA 0001 CONTA 95582839" (Stone),
 * "3411 | 1292 | 000577985345-9" e "3411/1292/000578855317-9" (Caixa: agência, operação, conta), "EXTRATO DE: AG: 02557 | CC:
 * 0030590-1" e "02557 | 0006310-0" (Bradesco), "Agência/Conta Corrente: 060 - SALINAS/000011887-9" (BNB), "Cooperativa: 3144-5
 * Conta: 80.368-5" (Sicoob), "Conta: 15.062-2" (só a conta). Fica de fora a conta de quem recebeu (o rótulo mais perto antes
 * dela é o do destino, favorecido, beneficiário, recebedor) e, no extrato, a da linha de lançamento ("TED … AG 1234 CC 5678-9").
 */
function contasDoDocumento(texto, extrato) {
  const u = norm(texto).slice(0, 4000);
  const out = [], usados = [];
  const livre = (i, j) => !usados.some(([a, b]) => i < b && j > a);
  const linhaDe = pos => { const i = u.lastIndexOf('\n', pos); const j = u.indexOf('\n', pos); return u.slice(i + 1, j < 0 ? undefined : j); };
  const doTitular = pos => {
    const antes = u.slice(Math.max(0, pos - 160), pos);
    const ultimo = re => { let k = -1; for (const m of antes.matchAll(re)) k = m.index; return k; };
    return ultimo(/\b(DESTIN\w*|FAVORECID\w*|BENEFICIARI\w*|RECEBEDOR\w*|CREDITAD\w*)\b/g) <= ultimo(/\b(ORIGEM|PAGADOR\w*|DEBITAD\w*|REMETENTE|CLIENTE|TITULAR|CORRENTISTA|ASSOCIADO|COOPERADO)\b/g);
  };
  const add = (m, ag, ct) => {
    const i = m.index, j = m.index + m[0].length;
    if (!livre(i, j)) return;
    usados.push([i, j]);
    const conta = numeroDeConta(ct);
    if (!conta || conta.base.length < 3 || !doTitular(i) || (extrato && LINHA_DE_LANCAMENTO.test(linhaDe(i)))) return;
    out.push({ agencia: ag ? numeroDeConta(ag) : null, conta, pos: i });
  };
  const CT = '(\\d[\\d.]{2,17}(?:-[\\dX])?)(?![\\d])';
  // (28/10/2026) a agência da Caixa com 5 dígitos e a conta com 8 ("01830 | 3701 | 000581389273-3", "3411 | 003 | 00001641-9")
  // (01/11/2026) o OCR do extrato da Caixa põe ponto entre a operação e a conta ("3411 / 1292.000579516138-8")
  for (const m of u.matchAll(/(?<![\d.])(\d{4,5})\s*[|/]\s*(\d{3,4})\s*[|/.]\s*(\d{8,13}-\d)(?![\d])/g)) add(m, m[1], m[3]);
  for (const m of u.matchAll(new RegExp('\\bAGENCIA\\s*[/|]\\s*CONTA(?: CORRENTE)?[^\\d\\n]{0,40}\\n?\\s*(\\d{1,5}(?:-[\\dX])?)(?:\\s*-\\s*[A-Z][A-Z ]{1,30})?\\s*[/|]\\s*' + CT, 'g'))) add(m, m[1], m[2]);
  // o Itaú do aplicativo (28/10/2026): "AGENCIA/CONTA / 5237 - 99801-7"
  for (const m of u.matchAll(/\bAGENCIA\s*\/\s*CONTA\s*\n?\s*(\d{4})\s+-\s+(\d{4,9}-[\dX])(?![\d])/g)) add(m, m[1], m[2]);
  // (28/10/2026) o número grudado no rótulo ("AGENCIA2705-7 / CONTA CORRENTE22294-1", "AGENCIA 3155CONTA0099034-8") e o produto da
  // Caixa entre a agência e a conta ("AGENCIA: 03411 PRODUTO: 1292 CONTA: 000578855376-4")
  for (const m of u.matchAll(new RegExp('(?:\\b(?:AGENCIA|AG|COOPERATIVA|COOP)|(?<=[A-Z])AGENCIA)(?:\\b|(?=\\d))\\.?(?:\\s*N[O°º]\\.?)?\\s*:?\\s*(\\d{1,5}(?:-[\\dX])?)(?![\\d.])\\s*[,;|/-]?\\s*(?:(?:PRODUTO|OPERACAO|OP)\\.?:?\\s*\\d{3,4}\\s+)?(?:[A-Z][A-Z ]{0,25}\\s)?(?:CONTA(?: CORRENTE)?|C/C|CC)(?:\\b|(?=\\d))\\.?(?:\\s*N[O°º]\\.?)?\\s*:?\\s*' + CT, 'g'))) add(m, m[1], m[2]);
  for (const m of u.matchAll(/(?<![\d.|/])(\d{4,5})\s*\|\s*(\d{5,13}-[\dX])(?![\d])/g)) add(m, m[1], m[2]);
  for (const m of u.matchAll(new RegExp('\\b(?:CONTA(?: CORRENTE)?|C/C)\\s*:\\s*(\\d[\\d.]{2,17}-[\\dX])(?![\\d])', 'g'))) add(m, null, m[1]);
  // (22/12/2026) o "Títulos por Período" do Sicoob escreve a conta do cedente sem o traço ("Conta Corrente: 218243" = 21.824-3)
  if (TITULOS_POR_PERIODO_SICOOB.test(u)) for (const m of u.matchAll(/\bCONTA CORRENTE:\s*(\d{4,12})(?![\d.-])/g)) add(m, null, m[1]);
  return out.sort((a, b) => a.pos - b.pos);
}
/**
 * A agência e a conta no nome do arquivo (28/10/2026: "Entradas_Saidas_ag3155cc990348_01-09-26.pdf", o relatório do Sicredi),
 * e o que o documento traz (contasDoDocumento).
 */
function contasDoNome(nome) {
  const m = /(?:^|[^A-Z0-9])AG\.?\s*(\d{3,5})[\s_.-]*C\.?\/?C\.?\s*(\d{4,13}(?:-[\dX])?)(?![\d])/.exec(norm(String(nome || '')));
  const conta = m && numeroDeConta(m[2]);
  return conta ? [{ agencia: numeroDeConta(m[1]), conta, pos: -1, doNome: true }] : [];
}
function contasDoArquivo(bruto, entrada, extrato) { return contasDoDocumento(bruto, extrato).concat(contasDoNome(entrada && entrada.nome)); }
/**
 * O titular da conta que o banco imprime no comprovante e no extrato (o texto normalizado): "CLIENTE: FLORESTA E LTDA" (o comprovante do
 * SISBB), "Conta corrente99887-1FLORESTA E LTDA" (o extrato do BB, grudado), "Conta corrente77777-7 FULANO E S F EIRELI" e "Debitado /
 * NomeFLORESTA E LTDA" (o comprovante do aplicativo do BB; exemplos fictícios). Os mesmos rótulos que o titular do cabeçalho já lia, mais o do aplicativo.
 */
function titularImpresso(u) {
  const t = /^\s*DEBITADO\s*\n\s*NOME\s*([A-Z0-9][A-Z0-9&. -]{3,})/m.exec(u) || /\b(?:CLIENTE|TITULAR|CORRENTISTA|NOME DO PAGADOR|NOME)[ \t]*:[ \t]*([A-Z0-9&. -]{6,})/.exec(u)
    || /\bCONTA(?: CORRENTE)?[ \t]*:?[ \t]*[\d.]+-[\dX][ \t]*\/?[ \t]*([A-Z][A-Z0-9&. -]{5,})/.exec(u) || /^\s*NOME\s*\n\s*([A-Z0-9][A-Z0-9&. -]{5,})\s*\n\s*AGENCIA\/CONTA/m.exec(u);
  return t ? t[1].replace(/\s+/g, ' ').trim() : null;
}
/**
 * (25/11/2026) A conta em dois clientes do cadastro (uma delas aprendida de um extrato posto na pasta errada) e o titular que o banco imprime,
 * abreviado ("FLORESTA E LTDA" = FLORESTA EXEMPLO, "CONSTRUTORA I M V LTDA" = CONSTRUTORA E INCORPORADORA MODELO VERDE; exemplos fictícios),
 * entre a empresa do titular e a que só aprendeu a conta. Só escolhe ENTRE os clientes da conta:
 * primeiro, as palavras do titular, na ordem, são o começo das palavras do nome (razão, fantasia ou outros nomes; com ou sem os conectivos);
 * senão, a primeira palavra (4 letras ou mais) igual à primeira do nome. Vale se um só dos clientes da conta bate; senão null.
 */
function titularEntre(u, candidatos, cad) {
  const t = titularImpresso(u);
  if (!t) return null;
  const FORA = new Set(['LTDA', 'ME', 'EPP', 'EIRELI', 'SA', 'S', 'A', 'CIA', 'FILIAL', 'MATRIZ']), CONECTIVO = /^(E|DE|DA|DO|DOS|DAS)$/;
  const tok = s => textoDeNome(s).trim().split(/\s+/).filter(w => w && !FORA.has(w));
  const tt = tok(t);
  if (!tt.length || tt[0].length < 3) return null;
  const nomes = c => { const x = cad.porCod.get(+c) || {}; return [x.razao, x.fantasia].concat(x.outrosNomes || []).filter(Boolean).map(tok); };
  const abrev = n => n.length >= tt.length && tt.every((w, i) => i === 0 ? n[0] === w : n[i].startsWith(w));
  const porAbrev = candidatos.filter(c => nomes(c).some(n => abrev(n) || abrev(n.filter(w => !CONECTIVO.test(w)))));
  if (porAbrev.length === 1) return porAbrev[0];
  if (porAbrev.length > 1 || tt[0].length < 4) return null;
  const porPrimeira = candidatos.filter(c => nomes(c).some(n => n[0] === tt[0]));
  return porPrimeira.length === 1 ? porPrimeira[0] : null;
}
/**
 * (25/11/2026) O CNPJ/CPF do titular no bloco "Dados do Cliente" que o PDF desenha DEPOIS do resumo e dos lançamentos: no BB Rende
 * Fácil o texto sai com a tabela primeiro e o cabeçalho ("BB RENDE FÁCIL / Dados do Cliente / Agência / Conta / Cliente / CNPJ") no
 * fim da página, longe dos primeiros 800 caracteres que valem como cabeçalho do extrato; sem ele, a conta em dois clientes do
 * cadastro ficava "Duas empresas possíveis". Vale fora desse limite só com o rótulo sozinho ("CNPJ", "CPF", "CPF/CNPJ") logo
 * antes do número (na mesma linha ou na de cima) e o rótulo do titular ("Dados do Cliente", "Cliente", "Titular", "Correntista")
 * até cinco linhas acima: o CNPJ de quem pagou ou recebeu, no meio dos lançamentos, não tem esse bloco.
 */
function docNoBlocoDoTitular(bruto, pos) {
  const antes = norm(String(bruto || '').slice(Math.max(0, pos - 400), pos)).split('\n');
  const atual = antes.pop().trim();
  const linhas = antes.map(x => x.trim()).filter(Boolean);
  const ROTULO = /^(CNPJ|CPF|CPF ?\/ ?CNPJ|CNPJ ?\/ ?CPF)\s*:?$/;
  let i;
  if (ROTULO.test(atual)) i = linhas.length;
  else if (!atual && linhas.length && ROTULO.test(linhas[linhas.length - 1])) i = linhas.length - 1;
  else return false;
  return linhas.slice(Math.max(0, i - 5), i).some(l => /^(DADOS DO (CLIENTE|TITULAR)|CLIENTE|TITULAR|CORRENTISTA)\b/.test(l) && !LINHA_DE_LANCAMENTO.test(l));
}
/**
 * Os clientes do cadastro donos das contas do documento (cad.contas): o banco e a agência, quando os dois lados têm, precisam
 * bater. → { clientes, contas (o texto das que bateram, para a evidência) }.
 */
function clientesPelasContas(contas, banco, cad) {
  const clientes = new Set(), achadas = [], postas = new Set();
  for (const d of contas) {
    for (const c of (cad && cad.contas) || []) {
      if (banco && c.banco && c.banco !== banco) continue;
      if (c.aprendida && !banco) continue;   // a conta que o robô aprendeu só vale com o banco do documento lido (há contas erradas aprendidas)
      if (d.agencia && c.agencia && d.agencia.base !== c.agencia.base) continue;
      if (!mesmaConta(d.conta, c.conta)) continue;
      clientes.add(c.codigo);
      if (!c.aprendida) postas.add(c.codigo);
      achadas.push((c.banco || '?') + ' ag. ' + (c.agencia ? c.agencia.base : '?') + ' c/c ' + c.conta.base + (c.conta.dv ? '-' + c.conta.dv : '') + ' → ' + c.codigo);
    }
  }
  // em dois clientes, só um com a conta posta por uma pessoa (a outra o robô aprendeu de um extrato arquivado na pasta errada)
  if (clientes.size > 1 && postas.size === 1) return { clientes: [...postas], contas: [...new Set(achadas)], desempate: 'a conta está em ' + clientes.size + ' clientes, mas só na ' + [...postas][0] + ' foi posta por uma pessoa (nas outras o robô aprendeu de um extrato)' };
  return { clientes: [...clientes], contas: [...new Set(achadas)] };
}
/**
 * A conta em mais de um cliente do cadastro (quase sempre a que o robô aprendeu de um extrato posto na pasta errada): se a pasta de
 * origem (o cliente dela, ou a matriz e as filiais do grupo do mapa) é de UM só desses clientes, é ele; senão null (CLIENTE_AMBIGUO).
 */
function daPastaEntre(clientes, rel, cad) {
  const sub = clienteDaPasta(rel || '', cad);
  const g = grupoDaPasta(rel || '', cad);
  const daPasta = sub ? [sub.codigo] : g && g.matriz != null ? [g.matriz].concat(g.filiais || []) : [];
  const x = clientes.filter(c => daPasta.includes(c));
  return x.length === 1 ? x[0] : null;
}
/**
 * O titular abreviado pelo banco ("OURO VERDE MIN E FLORESTAS LTDA" = OURO VERDE MINERACAO E FLORESTAS, 28/10/2026): as mesmas
 * palavras, na ordem, cada uma o começo da palavra do nome do cadastro (razão, fantasia ou outros nomes); 3 palavras ou mais.
 */
function clientesPeloNomeAbreviado(titular, cad) {
  const fora = new Set(['LTDA', 'ME', 'EPP', 'EIRELI', 'SA', 'S', 'A', 'CIA', 'FILIAL', 'MATRIZ']);
  const tok = s => textoDeNome(s).trim().split(/\s+/).filter(w => w && !fora.has(w));
  const t = tok(titular);
  if (t.length < 3) return [];
  // (28/10/2026) as iniciais do BB ("CONSTRUTORA I O V LTDA" = CONSTRUTORA E INCORPORADORA OURO VERDE, "MINAS F E F EIRELI" = MINAS
  // FORESTRY EMPREENDIMENTOS FLORESTAIS): a letra sozinha é o começo da palavra, a primeira palavra vem inteira (3 letras ou mais) e o
  // nome do cadastro vale com ou sem os conectivos (E, DE, DA, DO, DOS, DAS)
  const CONECTIVO = /^(E|DE|DA|DO|DOS|DAS)$/;
  const igual = (n) => n.length === t.length && t[0].length >= 3 && t.every((w, i) => n[i] === w || ((w.length >= 3 || (w.length === 1 && i > 0)) && n[i].startsWith(w)));
  const bate = nome => { const n = tok(nome); return igual(n) || igual(n.filter(w => !CONECTIVO.test(w))); };
  return [...cad.porCod.values()].filter(c => c.ativo !== false && [c.razao, c.fantasia].concat(c.outrosNomes || []).some(x => x && bate(x))).map(c => c.codigo);
}
const PELA_CONTA_DO_CADASTRO = ['EXTRATO', 'APLICACOES', 'COMPROVANTE', 'RECEBIMENTO DE CLIENTES', 'MAQUININHAS'];

/** O cliente de um PDF: CNPJ/CPF do texto > raiz/máscara > razão social escrita > pasta de origem. */
/**
 * O extrato, a aplicação e o DAE na pasta que junta matriz e filiais (Vitor, 27/10/2026: 413, 415, 408) sem o CNPJ de uma filial:
 * a matriz; a conta já arquivada numa delas vale essa. O CNPJ de uma filial só (fora dos lançamentos) vale a filial; o de mais
 * de uma, ou o de outro cliente, continua como as regras dizem.
 */
function clienteDoPdf(u, bruto, entrada, ctx, ev, regra, campos) {
  const r = clienteDoPdf0(u, bruto, entrada, ctx, ev, regra, campos);
  if (r.cliente != null || r.contaAmbigua || !['EXTRATO', 'APLICACOES', 'DAE'].includes(regra.tipo)) return r;
  const cad = ctx.cadastro;
  const g = grupoDaPasta(entrada.rel || entrada.nome, cad);
  if (!g || g.matriz == null || !cad.porCod.has(g.matriz) || clienteDaPasta(entrada.rel || entrada.nome, cad)) return r;
  const G = [g.matriz].concat(g.filiais || []);
  const conta = regra.tipo !== 'DAE';
  const linhaDe = pos => { const i = bruto.lastIndexOf('\n', pos); const j = bruto.indexOf('\n', pos); return norm(bruto.slice(i + 1, j < 0 ? undefined : j)); };
  const doDoc = [...new Set(documentosDoTexto(bruto).filter(d => !ESCRITORIO.has(d.doc) && (!conta || ((d.pos <= 800 || docNoBlocoDoTitular(bruto, d.pos)) && !LINHA_DE_LANCAMENTO.test(linhaDe(d.pos))))).flatMap(d => clientesDoDoc(d.doc, cad)))];
  if (doDoc.some(c => !G.includes(c))) return r;
  const filiais = doDoc.filter(c => c !== g.matriz);
  if (filiais.length > 1) return r;
  if (filiais.length === 1) { ev.push('pasta "' + g.parte + '": a filial ' + filiais[0] + ' pelo CNPJ no conteúdo'); return { cliente: filiais[0], conf: 0.93, como: 'doc' }; }
  const pc = conta ? clientePelaConta(bruto, bancoDoTexto(bruto) || bancoDoNome(entrada.nome), ctx, entrada.hash) : null;
  if (pc != null && G.includes(pc)) { ev.push('pasta "' + g.parte + '": a conta já arquivada na ' + pc + ' (Vitor, 27/10/2026)'); return { cliente: pc, conf: 0.92, como: 'conta' }; }
  ev.push('pasta "' + g.parte + '": sem o CNPJ de uma filial, a matriz ' + g.matriz + ' (Vitor, 27/10/2026)');
  return { cliente: g.matriz, conf: 0.9, como: 'pastaConferida' };
}
function clienteDoPdf0(u, bruto, entrada, ctx, ev, regra, campos) {
  const cad = ctx.cadastro;
  const CONTA = ['EXTRATO', 'APLICACOES', 'RECEBIMENTO DE CLIENTES', 'MAQUININHAS', 'FATURA CARTAO'].includes(regra.tipo);
  const linhaDe = pos => { const i = bruto.lastIndexOf('\n', pos); const j = bruto.indexOf('\n', pos); return norm(bruto.slice(i + 1, j < 0 ? undefined : j)); };
  // num extrato, o CNPJ de quem pagou/recebeu aparece no lançamento: só vale o do cabeçalho / fora dos lançamentos
  // relatório de maquininha traz o CNPJ do estabelecimento depois dos filtros (Cielo): limite maior
  const limite = regra.tipo === 'MAQUININHAS' ? 2500 : CONTA ? 800 : regra.tipo === 'BALANCETE' ? 1500 : Infinity;
  // (25/11/2026) e o do bloco "Dados do Cliente" que o PDF desenha depois da tabela (o BB Rende Fácil): fora do limite, com o rótulo do titular logo acima
  const docs = documentosDoTexto(bruto, regra.tipo === '?').filter(d => !ESCRITORIO.has(d.doc) && (d.pos <= limite || (CONTA && docNoBlocoDoTitular(bruto, d.pos))) && !(CONTA && LINHA_DE_LANCAMENTO.test(linhaDe(d.pos))));
  const sub = clienteDaPasta(entrada.rel, cad);
  // Guia de DCTFWeb/FGTS: o CNPJ/CPF do contribuinte vem no nome do arquivo ("GuiaPagamento_<CNPJ>_<MMAAAA>_…").
  const docNome = (/(?:^|_)(\d{14}|\d{11})_/.exec(entrada.nome) || [])[1] || [...String(entrada.nome || '').matchAll(/(?<=^|_)([A-Z\d]{12}\d{2})(?=_)/g)].map(m => m[1]).find(cnpjValido);
  let candidatos = [];
  const porDoc = new Map();
  for (const d of docs) for (const c of clientesDoDoc(d.doc, cad)) { if (!porDoc.has(c)) { porDoc.set(c, d.pos); candidatos.push(c); } }

  // a conta do cadastro (Vitor, 28/10/2026): a que bate com UM cliente decide, matriz ou filial; vence a pasta de origem, o grupo
  // matriz+filiais do mapa e o nome do titular (o mesmo na matriz e na filial), mas não o CNPJ de cliente escrito no documento.
  // A que bate com dois clientes do cadastro fica CLIENTE_AMBIGUO (a não ser que o CNPJ do documento diga qual)
  if (PELA_CONTA_DO_CADASTRO.includes(regra.tipo) && cad.contas && cad.contas.length) {
    const banco = bancoDoTexto(bruto, true) || bancoDoNome(entrada.nome);
    const pc = clientesPelasContas(contasDoArquivo(bruto, entrada, regra.tipo !== 'COMPROVANTE'), banco, cad);
    const comDoc = pc.clientes.filter(c => candidatos.includes(c));
    if (pc.clientes.length === 1 && (!candidatos.length || comDoc.length === 1)) { ev.push('a conta do cadastro: ' + pc.contas.join('; ') + ' (Vitor, 28/10/2026)'); if (pc.desempate) ev.push(pc.desempate); return { cliente: pc.clientes[0], conf: 0.95, como: 'conta' }; }
    if (pc.clientes.length === 1) ev.push('a conta ' + pc.contas.join('; ') + ' é da ' + pc.clientes[0] + ' no cadastro, mas o documento traz o CNPJ de outro cliente: vale o CNPJ');
    else if (pc.clientes.length > 1 && comDoc.length === 1) { ev.push('a conta é de dois clientes no cadastro (' + pc.contas.join('; ') + '); o CNPJ do documento diz qual'); return { cliente: comDoc[0], conf: 0.93, como: 'doc' }; }
    else if (pc.clientes.length > 1 && !candidatos.length && daPastaEntre(pc.clientes, entrada.rel, cad) != null) { const x = daPastaEntre(pc.clientes, entrada.rel, cad); ev.push('a conta está em ' + pc.clientes.length + ' clientes do cadastro (' + pc.contas.join('; ') + '); a pasta de origem é de um só deles: a ' + x + ' (corrigir a conta errada no Cadastro)'); return { cliente: x, conf: 0.9, como: 'conta' }; }
    else if (pc.clientes.length > 1 && !candidatos.length && titularEntre(u, pc.clientes, cad) != null) { const x = titularEntre(u, pc.clientes, cad); ev.push('a conta está em ' + pc.clientes.length + ' clientes do cadastro (' + pc.contas.join('; ') + '); o titular impresso pelo banco ("' + titularImpresso(u) + '") é só da ' + x + ' (25/11/2026; corrigir a conta errada no Cadastro)'); return { cliente: x, conf: 0.92, como: 'conta' }; }
    else if (pc.clientes.length > 1 && !candidatos.length) { ev.push('a mesma conta está em ' + pc.clientes.length + ' clientes do cadastro: ' + pc.contas.join('; ') + ' (corrigir no Cadastro › Empresas › Bancos)'); return { motivo: 'CLIENTE_AMBIGUO', candidatos: pc.clientes, contaAmbigua: true }; }
  }

  // papéis: comprovante = titular da conta ("Cliente:" no cabeçalho); nota = emitente × destinatário (03)
  let titularLido = null;
  if (regra.tipo === 'COMPROVANTE' || regra.tipo === 'EXTRATO' || regra.tipo === 'APLICACOES' || regra.tipo === 'RECEBIMENTO DE CLIENTES' || regra.tipo === 'MAQUININHAS') {
    // (28/10/2026) e os titulares grudados: o Santander "INTERNET BANKING EMPRESARIAL / A7 COMERCIO DE VEICULOS LTDAAGENCIA: 3504", o
    // Sicredi "CONTA0099034-8 CNPJ 45.430.981/0001-45CENTRO DE …", o Itaú do aplicativo "NOME / G.A.S SERVICOS … / AGENCIA/CONTA"
    const tit = /\b(?:CLIENTE|TITULAR|CORRENTISTA|NOME DO PAGADOR|NOME)\s*:\s*([A-Z0-9&. -]{6,})/.exec(u) || /\bCONTA(?: CORRENTE)?\s*:?\s*[\d.]+-[\dX]\s*\/?\s*([A-Z][A-Z0-9&. -]{5,})/.exec(u)
      || /^\s*INTERNET BANKING EMPRESARIAL\s*\n\s*([A-Z0-9][A-Z0-9&. -]{4,}?)AGENCIA:/m.exec(u) || /CONTA\s*\d{5,}-\d\s*CNPJ (?:[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|[\d./-]{14,18})([A-Z][A-Z0-9&. -]{5,})/.exec(u)
      || /^\s*NOME\s*\n\s*([A-Z0-9][A-Z0-9&. -]{5,})\s*\n\s*AGENCIA\/CONTA/m.exec(u)
      || (TITULOS_POR_PERIODO_SICOOB.test(u) ? /\bCEDENTE:\s*\d+\s*-\s*([A-Z0-9][A-Z0-9&. -]{5,})/.exec(u) : null);   // 22/12/2026
    if (tit) titularLido = tit[1].trim();
    if (tit) {
      // o nome do titular que bate com a matriz e as filiais (mesma raiz de CNPJ; 28/10/2026, "OURO VERDE MIN E FLORESTAS" = 408/409):
      // vale a matriz (a conta já desempatou acima); o nome de OUTRO cliente vence a pasta de origem (os "Caixa Economica OV" na pasta da Vera)
      let peloNome = [...new Set(clientesPeloNomeNoTexto(tit[1], cad))];
      const abreviado = !peloNome.length;
      if (abreviado) peloNome = clientesPeloNomeAbreviado(tit[1], cad);
      const raizes = new Set(peloNome.map(x => ((cad.porCod.get(x) || {}).doc || '').slice(0, 8)));
      const matrizes = peloNome.filter(x => ((cad.porCod.get(x) || {}).doc || '').slice(8, 12) === '0001');
      // a conta já arquivada (contas.json) numa das empresas do mesmo nome desempata; sem ela, a matriz
      const daRaiz = r => (r && cad.porRaiz.has(r) ? [...cad.porRaiz.get(r)] : []);
      const aprendida = peloNome.length ? clientePelaConta(bruto, bancoDoTexto(bruto) || bancoDoNome(entrada.nome), ctx, entrada.hash) : null;
      const r0 = peloNome.length ? ((cad.porCod.get(peloNome[0]) || {}).doc || '').slice(0, 8) : '';
      let n = aprendida != null && raizes.size === 1 && daRaiz(r0).includes(aprendida) ? aprendida
        : peloNome.length === 1 ? peloNome[0] : abreviado && peloNome.length > 1 && raizes.size === 1 && !raizes.has('') && matrizes.length === 1 ? matrizes[0] : null;
      // o nome de uma filial, sem "FILIAL" no titular, vale o grupo: sem a conta, a matriz da mesma raiz (Vitor, 28/10/2026)
      const dN = n != null ? ((cad.porCod.get(n) || {}).doc || '') : '';
      if (abreviado && n !== aprendida && !/FILIAL/.test(tit[1]) && dN.length === 14 && dN.slice(8, 12) !== '0001' && cad.porRaiz.has(dN.slice(0, 8))) { const m = [...cad.porRaiz.get(dN.slice(0, 8))].filter(x => ((cad.porCod.get(x) || {}).doc || '').slice(8, 12) === '0001'); if (m.length === 1) n = m[0]; }
      if (n) { ev.push('titular da conta no cabeçalho: ' + tit[1].trim()); return { cliente: n, conf: candidatos.length <= 1 || candidatos.includes(n) ? 0.95 : 0.88, como: 'nome' }; }
    }
  }
  // (25/11/2026, decisão do dono: a NF de venda entre duas clientes "nas duas empresas") a DANFE/DACTE com o emitente (o CNPJ da chave) e o destinatário clientes: na
  // emitente, com a cópia no destinatário (montarNotaPdf: EMITIDOS numa, RECEBIDOS na outra), como o XML entre duas clientes (23/10/2026)
  if (candidatos.length === 2 && /^(NF-e|CT-e) PDF$/.test(regra.tipo) && campos && campos.chave && String(campos.chave).length === 44) {
    const emit = clientesDoDoc(String(campos.chave).slice(6, 20), cad).concat(emitenteDaAvulsa(campos.chave, entrada.nome, bruto, cad)).filter(x => candidatos.includes(x));
    if (emit.length === 1) { const outra = candidatos.find(x => x !== emit[0]); ev.push('nota entre clientes: o emitente ' + emit[0] + ' e o destinatário ' + outra + ', na pasta das duas (decisão do dono, 25/11/2026)'); return { cliente: emit[0], conf: 0.95, como: 'doc', outraDaNota: outra }; }
  }
  if (candidatos.length > 1 && sub && candidatos.includes(sub.codigo)) { ev.push('CNPJ do documento e ' + sub.como); return { cliente: sub.codigo, conf: 0.93, como: 'doc' }; }
  if (candidatos.length > 1 && docNome) { const c = unico(clientesDoDoc(docNome, cad)); if (c && candidatos.includes(c)) { ev.push('CNPJ do nome da guia'); return { cliente: c, conf: 0.97, como: 'doc' }; } }
  if (candidatos.length > 1 && /^(DAS|PGDAS-D|DARF|DAE|DAM|FGTS|DEFIS|DEFIS ALTERDATA|ECF|DCTF|DIRF|BALANCETE|CARTAO CNPJ|CERTIDAO|LIVRO_FISCAL|RELATORIO LJ)$/.test(regra.tipo)) {
    // guia/declaração: o contribuinte é o primeiro CNPJ/CPF do documento (é o campo do cabeçalho)
    candidatos.sort((a, b) => porDoc.get(a) - porDoc.get(b));
    ev.push('contribuinte = 1º CNPJ/CPF do documento'); return { cliente: candidatos[0], conf: 0.9, como: 'doc' };
  }
  // o contrato social que só traz o CPF dos sócios (clientes pessoa física) na pasta da empresa: é da empresa (Vitor, 26/10/2026)
  if (candidatos.length && regra.tipo === 'DOC CONSTITUTIVO' && sub && sub.forte && (cad.porCod.get(sub.codigo) || {}).doc && cad.porCod.get(sub.codigo).doc.length === 14
    && !candidatos.includes(sub.codigo) && candidatos.every(x => ((cad.porCod.get(x) || {}).doc || '').length === 11)) { ev.push('só o CPF de sócio(s) no documento: a empresa da pasta de origem (' + sub.como + ')'); return { cliente: sub.codigo, conf: 0.9, como: 'pastaConferida' }; }
  if (candidatos.length === 1) { ev.push('CNPJ/CPF do documento'); return { cliente: candidatos[0], conf: sub && sub.codigo !== candidatos[0] ? 0.9 : 0.96, como: 'doc' }; }
  // (01/11/2026) o contrato social e as alterações da empresa que tem matriz e filiais (todos os candidatos com a mesma raiz de CNPJ; no Entregas, o mesmo nome): o
  // contrato é um só, da empresa; sem a pasta de origem dizer um deles, vai para a matriz (a regra da matriz para o que não traz o CNPJ de uma filial, Vitor, 27/10/2026, 5º lote)
  const matrizDoContrato = lista => {
    if (lista.length < 2 || regra.tipo !== 'DOC CONSTITUTIVO' || (sub && lista.includes(sub.codigo))) return null;
    const docs = lista.map(x => String((cad.porCod.get(x) || {}).doc || ''));
    const matrizes = lista.filter((x, i) => docs[i].slice(8, 12) === '0001');
    if (!docs.every(d => d.length === 14) || new Set(docs.map(d => d.slice(0, 8))).size !== 1 || matrizes.length !== 1) return null;
    if (sub && docs[0].slice(0, 8) !== String((cad.porCod.get(sub.codigo) || {}).doc || '').slice(0, 8)) return null;
    ev.push('contrato social da empresa com matriz e filiais (' + lista.join(', ') + ', a mesma raiz de CNPJ): a matriz ' + matrizes[0]);
    return matrizes[0];
  };
  { const m = matrizDoContrato(candidatos); if (m != null) return { cliente: m, conf: 0.9, como: 'doc' }; }
  if (!candidatos.length && regra.tipo === 'INSCRICAO ESTADUAL') {
    // a inscrição estadual impressa (ou no nome do arquivo) de um cliente só do cadastro (27/10/2026)
    const nums = new Set((bruto + ' ' + entrada.nome).match(/\d[\d./-]{7,18}\d/g) || []);
    const ies = [...nums].map(so).filter(x => x.length >= 9);
    const porIe = [...new Set([...cad.porCod.values()].filter(x => x.ie && x.ie.length >= 9 && ies.some(i => i === x.ie || i.replace(/^0+/, '') === x.ie.replace(/^0+/, ''))).map(x => x.codigo))];
    if (porIe.length === 1) { ev.push('inscrição estadual do cadastro no documento'); return { cliente: porIe[0], conf: 0.95, como: 'doc' }; }
  }
  const contabil = ['COMPROVANTE', 'EXTRATO', 'APLICACOES', 'RECEBIMENTO DE CLIENTES', 'MAQUININHAS', 'FATURA CARTAO', 'OPERACAO DE CREDITO'].includes(regra.tipo);
  if (contabil) {
    const pc = clientePelaConta(bruto, bancoDoTexto(bruto) || bancoDoNome(entrada.nome), ctx, entrada.hash);
    if (pc && (!candidatos.length || candidatos.includes(pc))) { ev.push('conta bancária já arquivada só deste cliente (03)'); return { cliente: pc, conf: 0.92, como: 'conta' }; }
  }
  if (candidatos.length > 1) {
    const mz = MATRIZ_NO_AMBIGUO.has(regra.tipo) ? matrizDaRaiz(candidatos, cad, entrada.rel) : null;
    if (mz != null) { ev.push('os CNPJs do documento são da matriz e das filiais (' + candidatos.join(', ') + ', a mesma raiz): a matriz ' + mz + ' (Vitor, 30/10/2026)'); return { cliente: mz, conf: 0.9, como: 'doc' }; }
    // (22/12/2026, decisão do dono) o mesmo produtor com um código por fazenda, na pasta dele: a fazenda escrita, senão o código do CPF
    { const p = candidatoDaPastaDoProdutor(candidatos, entrada.rel, bruto, cad, true); if (p != null) { ev.push('o mesmo CPF em ' + candidatos.length + ' códigos (' + candidatos.join(', ') + '), na pasta do produtor: o ' + p + ' (decisão do dono, 22/12/2026)'); return { cliente: p, conf: 0.9, como: 'doc' }; } }
    return { motivo: 'CLIENTE_AMBIGUO', candidatos };
  }
  if (docNome) { const c = unico(clientesDoDoc(docNome, cad)); if (c) { ev.push('CNPJ/CPF no nome da guia'); return { cliente: c, conf: 0.95, como: 'doc' }; } }
  // raiz impressa sozinha (FGTS Digital) ou CNPJ mascarado (guia estadual): só vale se apontar um cliente só (03)
  const raizes = raizesDoTexto(bruto).filter(r => cad.porRaiz.has(r));
  const porRaiz = [...new Set(raizes.flatMap(r => [...cad.porRaiz.get(r)]))];
  if (porRaiz.length === 1) { ev.push('raiz do CNPJ impressa'); return { cliente: porRaiz[0], conf: 0.92, como: 'doc' }; }
  // (25/11/2026, decisão do dono: "FGTS vai para a matriz") a guia do FGTS Digital só com a raiz do CNPJ (o recolhimento é da empresa, de todos os estabelecimentos):
  // a matriz dessa raiz, quando há uma só; a guia com o CNPJ inteiro de um estabelecimento continua com a regra do 1º CNPJ, acima
  if (porRaiz.length > 1 && regra.tipo === 'FGTS' && new Set(raizes).size === 1) {
    const mz = matrizDaRaiz(porRaiz, cad, entrada.rel);
    if (mz != null) { ev.push('FGTS Digital só com a raiz do CNPJ (' + raizes[0] + ', da matriz e das filiais ' + porRaiz.join(', ') + '): a matriz ' + mz + ' (decisão do dono, 25/11/2026)'); return { cliente: mz, conf: 0.9, como: 'doc' }; }
  }
  // a razão social do cabeçalho primeiro (no corpo de um extrato aparecem os nomes de quem pagou/recebeu)
  // (28/10/2026) no extrato/aplicação com o titular lido (que não é cliente): os outros nomes do texto são de quem pagou ou recebeu
  // ("PIX - ENVIADO / VERA REFLORESTAMENTOS" no extrato da Minas): não decidem; fica a pasta de origem
  const soTitular = titularLido && CONTA;
  const noCabecalho = soTitular ? [] : clientesPeloNomeNoTexto(bruto.slice(0, 700), cad);
  const nomes = soTitular ? [] : noCabecalho.length === 1 ? noCabecalho : clientesPeloNomeNoTexto(bruto.slice(0, 4000), cad);
  for (const mk of mascarasDoTexto(bruto)) {
    const bate = [...cad.porCod.values()].filter(c => c.doc.length === 14 && [...mk].every((ch, i) => ch === '*' || ch === c.doc[i])).map(c => c.codigo);
    const ambos = bate.filter(c => nomes.includes(c));
    if (ambos.length === 1) { ev.push('CNPJ mascarado + razão social'); return { cliente: ambos[0], conf: 0.9, como: 'doc' }; }
  }
  if (nomes.length === 1) { ev.push('razão social escrita no documento'); return { cliente: nomes[0], conf: sub && sub.codigo !== nomes[0] ? 0.8 : 0.88, como: 'nome' }; }
  if (nomes.length > 1 && sub && nomes.includes(sub.codigo)) { ev.push('razão social escrita e ' + sub.como); return { cliente: sub.codigo, conf: 0.88, como: 'nome' }; }
  // (09/11/2026, os NÃO IDENTIFICADOS) a pasta da matriz com as filiais ('413 BRAZILIAN filiais 414. 418. 453') e o nome do arquivo que começa pelo código de uma delas
  // ('413-Balancete06.2026.pdf'), como em clientePelaPastaOuGrupo: vale esse código, quando a razão escrita no documento também é a dele (o balancete cita outros clientes)
  if (nomes.length > 1 && !sub) {
    const g = grupoDaPasta(entrada.rel || entrada.nome, cad);
    const ini = /^(\d{2,4})(?!\d)/.exec(norm(entrada.nome || ''));
    if (g && ini && [g.matriz].concat(g.filiais || []).includes(+ini[1]) && nomes.includes(+ini[1])) { ev.push('razão social escrita e o código ' + ini[1] + ' no começo do nome, na pasta  + g.parte + '); return { cliente: +ini[1], conf: 0.88, como: 'nome' }; }
  }
  { const m = matrizDoContrato(nomes); if (m != null) return { cliente: m, conf: 0.88, como: 'nome' }; }
  if (nomes.length > 1) {
    const mz = MATRIZ_NO_AMBIGUO.has(regra.tipo) ? matrizDaRaiz(nomes, cad, entrada.rel) : null;
    if (mz != null) { ev.push('a razão escrita é a da matriz e das filiais (' + nomes.join(', ') + ', a mesma raiz de CNPJ): a matriz ' + mz + ' (Vitor, 30/10/2026)'); return { cliente: mz, conf: 0.88, como: 'nome' }; }
    { const p = candidatoDaPastaDoProdutor(nomes, entrada.rel, bruto, cad, false); if (p != null) { ev.push('o nome escrito é de ' + nomes.length + ' códigos (' + nomes.join(', ') + '), na pasta do produtor: o ' + p + ' (decisão do dono, 22/12/2026)'); return { cliente: p, conf: 0.88, como: 'nome' }; } }
    return { motivo: 'CLIENTE_AMBIGUO', candidatos: nomes };
  }
  // 23/10/2026 (a migração): a pasta com o código E o nome do cadastro ("0010 - DORNAS HAVANA LTDA - ME") é pista forte
  if (sub) { ev.push('só a pasta de origem (' + sub.como + ')'); return { cliente: sub.codigo, conf: sub.forte ? 0.9 : 0.8, como: sub.forte ? 'pastaConferida' : 'pasta' }; }
  return { motivo: 'CLIENTE_NAO_LOCALIZADO' };
}

/**
 * O cliente do relatório de notas (23/10/2026): é quem emitiu o relatório (o cabeçalho), nunca os favorecidos da lista —
 * o CNPJ no nome do arquivo ("RelatSaidasCupom55887431000103_202609") ou no cabeçalho; senão a pasta de origem, quando o
 * nome do cabeçalho é o do cliente dela (abreviado: "ALMEIDA E SOUZA PROD ALIMENTICIOS" = ALMEIDA & SOUZA PRODUTOS …).
 */
function clienteDoRelatorio(u, entrada, ctx, ev) {
  const cad = ctx.cadastro;
  const doNome = unico((String(entrada.nome || '').match(/\d{14}/g) || []).filter(cnpjValido).concat(cnpjsComLetrasNoTexto(entrada.nome).map(x => x.cnpj)).flatMap(d => clientesDoDoc(d, cad)));
  if (doNome) { ev.push('CNPJ do emitente no nome do arquivo do relatório'); return { cliente: doNome, conf: 0.95, como: 'doc' }; }
  const cab = u.slice(0, 600);
  const doCab = unico(documentosDoTexto(cab).map(d => d.doc).flatMap(d => clientesDoDoc(d, cad)));
  if (doCab) { ev.push('CNPJ do cabeçalho do relatório'); return { cliente: doCab, conf: 0.95, como: 'doc' }; }
  // o emitente das chaves listadas (27/10/2026: o GDOOR não imprime o CNPJ no cabeçalho): todas do mesmo CNPJ, de um cliente
  const emits = [...new Set([...u.matchAll(/(?<!\d)\d{6}([A-Z\d]{12}\d{2})(?:55|65|57)\d{23}(?!\d)/g)].map(m => m[1]).filter(cnpjValido))];
  if (emits.length === 1 && !/^[\s\S]{0,300}(ENTRADA|RECEBIDAS|COMPRAS)/.test(u)) { const c = unico(clientesDoDoc(emits[0], cad)); if (c) { ev.push('o emitente das chaves listadas no relatório'); return { cliente: c, conf: 0.93, como: 'doc' }; } }
  const sub = clienteDaPasta(entrada.rel, cad);
  const cli = sub && cad.porCod.get(sub.codigo);
  if (cli) {
    const fora = new Set(['LTDA', 'EPP', 'EIRELI', 'ME', 'SA', 'CIA', 'E', 'DE', 'DA', 'DO', 'DOS', 'DAS']);
    const tok = s => textoDeNome(s).trim().split(' ').filter(w => w.length >= 2 && !fora.has(w));
    const doCli = tok(cli.razao), noCab = tok(cab.slice(0, 400));
    const bate = w => noCab.some(x => x.length >= 4 && w.length >= 4 ? (w.startsWith(x) || x.startsWith(w)) : x === w);
    if (doCli.length >= 2 && doCli.every(bate)) { ev.push('a razão do cabeçalho é a do cliente da pasta (' + sub.como + ')'); return { cliente: sub.codigo, conf: 0.9, como: 'pasta' }; }
  }
  return null;
}

/**
 * Pagamento de FORNECEDOR (Vitor, 27/10/2026): comprovante, NF, boleto ou fatura que o cliente guarda nas pastas de
 * pagamentos ("Comprovantes e Pagtos\NFs e Boletos", "Comprovantes e NFs"), com o nome no padrão do escritório: a data
 * DD-MM-AAAA e/ou "NF nnn"/"NFSE nn"/"FATURAS Nº nnn", o fornecedor e o valor ("28-04-2025 POSTO 116 NF18203 R$4.107,85.pdf").
 * Fora da árvore de EXTRATOS (o comprovante bancário continua em EXTRATOS\…\COMPROVANTES\[BANCO]). → { fornecedor, data } ou null.
 */
// (Vitor, 01/11/2026, decisões 5 e 6) e as pastas "Pendencias a Resolver de Fornecedores" da 413 e "Pagamento e NFS" da 446
const PASTA_DE_PAGAMENTOS = /\b(COMPROVANTES|PAGTOS|NFS E BOLETOS|PENDENCIAS A RESOLVER DE FORNECEDORES|PAGAMENTOS? E NFS)\b/;
// (09/11/2026, os NÃO IDENTIFICADOS) só para o fornecedor do BOLETO lido sem o beneficiário (decidirBoleto): também as variações do nome das mesmas pastas mensais
// ('Comprovante e NFs' no singular, 'NFs e Coprovantes' sem o M, 'Pagamento e NF SPIROU MAIO-2025', 'NFSE e Boletos', 'Notas e Boletos FREEDOM JUN-2025'); para o resto
// do pagamento elas continuam fora (o comprovante do banco nelas vai para EXTRATOS\…\COMPROVANTES, testes 40.4 e 40.7)
const PASTA_DE_PAGAMENTOS_DO_BOLETO = /\b(COMPROVANTES|PAGTOS|NFS E BOLETOS|PENDENCIAS A RESOLVER DE FORNECEDORES|PAGAMENTOS? E NFS?|COMPROVANTE E NFS?|NFS? E CO?M?PROVANTES?|(?:NFSE|NOTAS) E BOLETOS)\b/;
const DOC_DO_FORNECEDOR = '(?:NFS-?E|NF-?E|NF|FATURAS?|BOLETOS?)\\s*(?:N[O°º.]*\\s*)?\\d';
function pagamentoDeFornecedor(entrada, pastasDePagamento) {
  const nome = String(entrada.nome || '');
  if (!/\.pdf$/i.test(nome)) return null;
  // o IPVA/licenciamento e as taxas do IBAMA, do CCIR e a TFAMG têm destino próprio (Vitor, 28/10/2026, lote 8, item 2)
  if (/IPVA|LICENC|\b(IBAMA|CCIR|TFAMG)\b/.test(norm(nome))) return null;
  const pastas = partesDoCaminho(entrada.rel || nome).slice(0, -1).map(p => norm(p).replace(/[^A-Z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim());
  if (!pastas.some(p => (pastasDePagamento || PASTA_DE_PAGAMENTOS).test(p)) || pastas.includes('EXTRATOS')) return null;
  const base = norm(nome.replace(/\.[a-z0-9]{2,4}$/i, '')).replace(/\s+/g, ' ').trim();
  // 27/10/2026 (Vitor, 2ª leva): o boleto/NF/apólice SEM data nem "NF nnn" no nome, só o valor ("BOLETO SEGURO FROTA PARC.07
  // DE 10 R$2.893,77", "NFSE 19 IFEM R42.750,00", "Apolice_1009715020959 ESSOR R$215,45"): o mês da pasta de origem, o
  // fornecedor pelo nome (fornecedorDoNomeSemData) ou, no boleto, pelo beneficiário do conteúdo (decidirFornecedor)
  // (25/11/2026) e o valor sem o "R" no fim do nome do boleto/nota ("BOLETO SIND. INTERMUNICIPAL 350,00", "BOLETO ODONTOPREV 258,30")
  const comValor = /R\$\s*\d/.test(base), semCifrao = !comValor && (/(?:^|\s)R\$?\s*\d[\d.]*,\d{2}(?!\d)/.test(base)
    || (/^(BOLETOS?|NFS-?E|NFFS|NF-?E|FATURAS?)\b/.test(base) && /\s\d{1,3}(?:\.\d{3})*,\d{2}$/.test(base)));
  if (!comValor && !semCifrao) return null;
  const dm = /^(\d{2})-(\d{2})-(\d{4})\s/.exec(base);
  const data = dm && +dm[1] >= 1 && +dm[1] <= 31 && +dm[2] >= 1 && +dm[2] <= 12 && anoOk(+dm[3]) ? { mes: +dm[2], ano: +dm[3] } : null;
  if (!data && !new RegExp('^' + DOC_DO_FORNECEDOR + '|\\s(?:NFS-?E|NF-?E|NF)\\s*\\d').test(base)) {
    // só o documento de fornecedor (boleto, nota, fatura, apólice, o relatório de cobrança): a guia de imposto, o pró-labore etc. ficam
    if (!/^(BOLETOS?|NFS-?E|NFFS|NF-?E|NFC|NF|FT|FATURAS?|APOLICE|SEGURO|RELATORIO PERIODICO AO CLIENTE|RECIBO|REEMBOLSO|RELATORIO CUSTO|RELATORIO)\b|\bCOND\.? AP\b|\bCONDOMINIO\b/.test(base.replace(/_/g, ' '))
      || /\b(DAE|DARF|DAM|DAJE|DAJI|GRU|CCIR|IPVA|ISSQN|IRPJ|CSLL|PRO-?\s?LABORE|PROLABORE|FERIAS)\b/.test(base)) return null;
    return { fornecedor: fornecedorDoNomeSemData(base), data, semData: true, base };
  }
  // o fornecedor: o trecho entre a data / o "NF nnn" do começo e o próximo "NF nnn" ou o "R$"
  // "BOLETO LUSO BRASIL NF60236 R$454,00" (27/10/2026, a 415 LAVICA): a palavra BOLETO do começo é o tipo, não o fornecedor
  let s = base.replace(/^\d{2}-\d{2}-\d{4}\s+/, '').replace(new RegExp('^' + DOC_DO_FORNECEDOR + '+(?:\\s*(?:E|,|/|-)\\s*\\d+)*\\s+'), '').replace(/^BOLETOS?\s+(?=[A-Z])/, '');
  const corte = s.search(new RegExp('\\s' + DOC_DO_FORNECEDOR + '|\\s*R\\$|\\s+R\\d[\\d.]*,\\d{2}'));
  if (corte >= 0) s = s.slice(0, corte);
  return { fornecedor: nomeSeguro(semAcento(nomeNormalizado(s))).toUpperCase(), data };
}
/**
 * O recibo de cartório (Vitor, 29/10/2026: "recibos de cartório → pagamento a fornecedor"): CONTÁBIL\PAGAMENTOS DE FORNECEDORES\ANO\MM\CARTORIO\, nome original; o cliente e o mês pelo
 * caminho de sempre do pagamento (decidirFornecedor). Vale o conteúdo (o recibo do Registro de Imóveis ou do Ofício de Notas, com "Recebemos de"/emolumentos) ou o nome
 * ("CARTORIO … R$…", "Taxa cartório"). O protocolo eletrônico e a escritura NÃO são recibo; a guia DAJE tem a regra dela (pasta DAJE, em pelaPastaENome).
 */
function pagamentoDeCartorio(entrada, u) {
  const nome = String(entrada.nome || '');
  if (!/\.pdf$/i.test(nome)) return null;
  const n = norm(nome.replace(/\.pdf$/i, '')).replace(/_/g, ' ');
  const topo = String(u || '').slice(0, 3000);
  // (Vitor, 29/10/2026, 3ª rodada, decisão 4) o protocolo eletrônico do cartório ("PROTOCOLO CRI.pdf": "Protocolo Eletrônico de Título (e-Protocolo)", com o cartório receptor e o valor
  // depositado dos emolumentos) vai junto dos recibos, na pasta CARTORIO; sem o valor escrito, não é pagamento e continua de fora
  const eProtocolo = /^[\s\S]{0,300}(PROTOCOLO ELETRONICO DE TITULO|E-PROTOCOLO)/.test(topo) && /CARTORIO|REGISTRO DE IMOVEIS|TABELIAO/.test(topo) && /(VALOR DO DEPOSITO|VALOR TOTAL):?\s*R\$\s*\d[\d.]*,\d{2}/.test(topo);
  if (/ESCRITURA PUBLICA|CERTIDAO DE (INTEIRO TEOR|MATRICULA|ONUS)/.test(topo.slice(0, 600)) || (!eProtocolo && /PROTOCOLO ELETRONICO DE TITULO|E-PROTOCOLO/.test(topo.slice(0, 600)))) return null;
  if (/\bDAJE\b/.test(n) || /DOCUMENTO DE ARRECADACAO JUDICIAL E EXTRAJUDICIAL/.test(topo)) return null;
  const reciboNoConteudo = /^[\s\S]{0,500}(REGISTRO DE IMOVEIS|OFICIO DE (NOTAS|REGISTRO)|CARTORIO|TABELIAO|SERVENTIA)[\s\S]{0,1500}\bRECIBO\b/.test(topo) && /RECEBEMOS DE|VALOR RECEBIDO|EMOLUMENTOS/.test(topo);
  const pelaNome = /^(TAXA )?CARTORIO\b/.test(n) && (/R\$?\s*\d[\d.]*,\d{2}/.test(n) || /\b(RECIBO|TAXA)\b/.test(n));
  if (!reciboNoConteudo && !pelaNome && !eProtocolo) return null;
  const dm = /^(\d{2})-(\d{2})-(\d{4})\s/.exec(norm(nome));
  const data = dm && +dm[1] >= 1 && +dm[1] <= 31 && +dm[2] >= 1 && +dm[2] <= 12 && anoOk(+dm[3]) ? { mes: +dm[2], ano: +dm[3] } : null;
  return { fornecedor: 'CARTORIO', data, base: n };
}
/** O fornecedor pelo nome do boleto/NF sem data: tira o tipo do começo, o valor, a parcela, o trimestre e o número solto do fim. */
function fornecedorDoNomeSemData(base) {
  let s = String(base || '').replace(/_/g, ' ');
  // (25/11/2026) e o valor sem o "R" no fim ("BOLETO SIND. INTERMUNICIPAL 350,00")
  s = s.replace(/\s*-?\s*R\$?\s*\d[\d.]*,\d{2}.*$/, '').replace(/\s+\d{1,3}(?:\.\d{3})*,\d{2}$/, '').replace(/\b\d+\s*[O°º]?\s*TRIM(?:ESTRE)?\b\.?/g, ' ');
  s = s.replace(/\b(JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO|JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[-/ ]?(20\d{2})\b/g, ' ').replace(/^RELATORIO\s+(?!PERIODICO)(CUSTO\s+)?/, '').replace(/^REEMBOLSO\s+/, '');
  s = s.replace(/^(?:(?:BOLETOS?|FATURAS?|NFS-?E|NFFS|NF-?E|NFSC|NFC|NF|NC|FT|APOLICE|RECIBO|TAXA|GUIA)\b[\s.:-]*(?:N[O°º.]+\s*)?(?:\d[\d.\/-]*)?\s*)+/, '');
  s = s.replace(/\bRELATORIO PERIODICO AO CLIENTE\b/g, ' ').replace(/\bPARC(?:ELA)?\.?\s*\d+\s*(?:DE|\/)\s*\d+\b/g, ' ')
    .replace(/\b(MATRIZ|FILIAL\s*\d*)\b/g, ' ').replace(/(?:\s+-?\s*\d+)+\s*$/, '').replace(/\s+R\$\s*$/, '').replace(/^[\s•\-–.]+|[\s•\-–.]+$/g, '').replace(/\s+/g, ' ').trim();
  // só um nome de fornecedor: sem número e sem começar por uma palavra do que se paga (mensalidade, multa, matrícula…)
  if (!/[A-Z]{3}/.test(s) || /\d/.test(s) || /^(MENSALIDADE|MULTA|SEFAZ|PEDIDO|MAT|MATRICULAS?|CERTIDAO|CARTIDAO|AVERBACAO|REPOSICAO|PARCELA|PARC|DOACAO|LOCACAO|DE|DA|DO|DOS|DAS|E|EM|A|O)\b/.test(s)) return null;
  return nomeSeguro(semAcento(nomeNormalizado(s))).toUpperCase() || null;
}
function decidirFornecedor(pg, entrada, u, bruto, ctx, ev, porHash) {
  const cad = ctx.cadastro;
  const rel = entrada.rel || entrada.nome;
  const base = { tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', fonte: 'pagamentos de fornecedores (Vitor, 27/10/2026); 04 (Pag. Fornecedores)' };
  ev.push('pagamento de fornecedor pelo padrão do nome (data/NF/R$) e pela pasta de pagamentos da origem');
  const r = clienteDoPagamento(rel, bruto, cad, ev, porHash, false);
  if (r.erro) return Object.assign(base, r.erro);
  const c = r.c;
  Object.assign(base, { cliente: c.cliente, comoCliente: c.como });
  // (Vitor, 09/11/2026) no zip de movimento solto (o cliente pelo nome do zip), a multa e o parcelamento de multa ("PARC MULTA ADM AMB") não viram fornecedor: ficam para uma pessoa
  // (29/12/2026, o dono) o comprovante do banco dessa multa vai para os comprovantes do mês; o resto continua com uma pessoa
  if (c.semPasta && /\bMULTAS?\b/.test(norm(String(entrada.nome || '')))) return (/COMPROVANTE DE (PAGAMENTO|AGENDAMENTO)/.test(u) && comprovanteSemFornecedor(entrada, base, u, bruto, c.conf, ev, 'comprovante de multa')) || Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', confianca: 0.3, evidencias: ev.concat('multa no zip de movimento: fica em NÃO IDENTIFICADOS (Vitor, 09/11/2026)') });
  if (pg.semData) {
    // sem data no nome (27/10/2026): no boleto, o beneficiário lido no conteúdo vale antes do nome; no nome, as palavras do
    // nome do próprio cliente saem ("BOLETO TAXA 1° TRIM. IBAMA BRAZILIAN MATRIZ" = IBAMA)
    const cli = cad.porCod.get(c.cliente) || {};
    const ehDoCliente = n => [cli.razao].concat(cli.outrosNomes || []).filter(Boolean).some(r => chaveNome(nomeNormalizado(r)) === chaveNome(n) || chaveNome(r).startsWith(chaveNome(n)));
    const regraBoleto = REGRAS_PDF.find(x => x.tipo === 'BOLETO FORNECEDOR');
    const doBoleto = u && regraBoleto.re.test(u) ? beneficiariosDoBoleto(u).find(b => b.rotulo !== 'pagador' && !ehDoCliente(b.nome) && !(b.doc && clientesDoDoc(b.doc, cad).includes(c.cliente))) : null;
    const palavrasDoCliente = new Set([cli.razao || ''].concat(cli.nomesAnteriores || []).flatMap(n => textoDeNome(n).trim().split(' ')).filter(w => w.length >= 4 && !/^(LTDA|EIRELI|COMERCIO|INDUSTRIA|SERVICOS|EMPREENDIMENTOS|FLORESTAIS)$/.test(w)));
    const doNome = fornecedorDoNomeSemData(String(pg.base || '').split(' ').filter(w => !palavrasDoCliente.has(semAcento(w))).join(' '));
    pg = Object.assign({}, pg, { fornecedor: doBoleto ? doBoleto.nome : (doNome && /[A-Z]{3}/.test(doNome) ? doNome : null) });
    ev.push('sem data no nome: o mês pela pasta de origem; o fornecedor ' + (doBoleto ? 'pelo beneficiário do boleto' : 'pelo nome do arquivo') + ' (Vitor, 27/10/2026)');
  }
  // B11 (29/10/2026): o nome do arquivo não traz o fornecedor: o do conteúdo — o beneficiário do boleto (nunca o pagador nem o próprio cliente) ou, na DANFE,
  // o emitente do canhoto ("Recebemos de X os produtos…"). Só o nome que passa na validação de nome de fornecedor; senão fica para olhar.
  if (!pg.fornecedor && u) {
    const cli = cad.porCod.get(c.cliente) || {};
    const ehDoCliente = n => [cli.razao].concat(cli.outrosNomes || []).filter(Boolean).some(r => chaveNome(nomeNormalizado(r)) === chaveNome(n) || chaveNome(r).startsWith(chaveNome(n)));
    const regraBoleto = REGRAS_PDF.find(x => x.tipo === 'BOLETO FORNECEDOR');
    const doBoleto = regraBoleto.re.test(u) ? beneficiariosDoBoleto(u).find(b => b.rotulo !== 'pagador' && !ehDoCliente(b.nome) && !(b.doc && clientesDoDoc(b.doc, cad).includes(c.cliente))) : null;
    const mCan = !doBoleto ? /RECEBEMOS DE\s+(.{4,90}?)\s+OS PRODUTOS/.exec(u) : null;
    const doCanhoto = mCan ? nomeDeBeneficiarioValido(mCan[1]) : null;
    const lido = doBoleto ? doBoleto.nome : doCanhoto && !ehDoCliente(doCanhoto) ? doCanhoto : null;
    if (lido) { pg = Object.assign({}, pg, { fornecedor: lido }); ev.push('o fornecedor lido no conteúdo (' + (doBoleto ? 'beneficiário do boleto' : 'emitente do canhoto da DANFE') + '): o nome do arquivo não o traz'); }
  }
  // (05/11/2026) no zip de movimento que chega solto (o cliente não veio da pasta), o nome do arquivo traz o nome do próprio cliente e o número do CT-e
  // ("OURO VERDE FRETE CTE86 FREEDOM"): a pasta do fornecedor fica sem eles ("OURO VERDE FRETE"), uma só para todos os fretes
  if (pg.fornecedor && c.semPasta) {
    const cli = cad.porCod.get(c.cliente) || {};
    const doCli = new Set([cli.razao, cli.fantasia].concat(cli.nomesAnteriores || []).filter(Boolean).flatMap(n => { const ws = norm(n).split(/[^A-Z0-9]+/).filter(Boolean); return ws.slice(0, 1).concat(ws.filter(w => w.length >= 4 && !/^(LTDA|EIRELI|COMERCIO|INDUSTRIA|SERVICOS|EMPREENDIMENTOS|FLORESTAIS|CONSULTORIA|INVESTIMENTOS)$/.test(w))); }));
    const limpo = String(pg.fornecedor).split(/\s+/).filter(w => !doCli.has(norm(w)) && !/^CT-?E\d+$/i.test(w)).join(' ').trim();
    if (limpo && /[A-Z]{3}/.test(limpo) && limpo !== pg.fornecedor) { ev.push('o fornecedor sem o nome do cliente e sem o número do CT-e: ' + limpo); pg = Object.assign({}, pg, { fornecedor: limpo }); }
  }
  if (!pg.fornecedor) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o nome do fornecedor não foi lido no nome do arquivo (04: Fornecedores)') });
  // o mês: a data do começo do nome; sem ela, o mês da pasta de origem; sem ele, o vencimento no conteúdo
  let comp = pg.data;
  if (comp) ev.push('mês pela data no começo do nome');
  const pasta = anoDaPasta(rel) || competenciaDaPasta(rel);
  if (!comp && pasta && pasta.mes) { comp = { mes: pasta.mes, ano: pasta.ano }; ev.push('mês pela pasta de origem (' + mesAno(comp) + ')'); }
  // (05/11/2026) no zip de movimento solto, o mês do nome do zip ("MOVIMENTO_BRAZILIAN_COFFEE_OUT-2026…zip", "…OUTUBRO-2026…"), o mesmo em todas as pastas que o trazem
  // (25/11/2026) e o mês em número ("Exemplo 10.2026.zip")
  const doZip = mesDoNomeDaPasta(rel) || mesNumericoDaPasta(rel);
  // (25/11/2026) e quando o cliente veio de outro lugar (o hash, o "Arquivar em…" do admin) mas a pasta de origem não diz o cliente: o zip de movimento solto do mesmo jeito
  if (!comp && (c.semPasta || !clienteDaPasta(rel, cad)) && doZip) { comp = doZip; ev.push('mês pelo nome do zip/pasta de origem (' + mesAno(comp) + ')'); }
  // (Vitor, 05/11/2026) a data do nome no futuro ("02-10-2027 OURO VERDE FRETE…" num zip de OUTUBRO-2026: erro de digitação): vale o mês do nome do zip/pasta
  const hoje = ctx.hoje || new Date();
  if (comp && comp.ano * 12 + comp.mes > hoje.getFullYear() * 12 + hoje.getMonth() + 1 && doZip) { ev.push('a data do nome (' + mesAno(comp) + ') está no futuro: o mês do nome do zip/pasta de origem (' + mesAno(doZip) + ')'); comp = doZip; }
  if (!comp) { const v = dataBr(linhaApos(u, /VENCIMENTO/, 60)); if (v) { comp = { mes: +v.slice(3, 5), ano: +v.slice(6) }; ev.push('mês pelo vencimento no conteúdo (' + v + ')'); } }
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('sem a data no começo do nome, o mês na pasta de origem ou o vencimento no conteúdo') });
  // (Vitor, 09/11/2026, decisão 4) o cliente confirmado pelo conteúdo: o CNPJ/CPF dele ou a razão social dele escritos no documento (vale no limite do OCR, em finalizar)
  const clienteNoConteudo = !!bruto && (documentosDoTexto(bruto, true).some(y => clientesDoDoc(y.doc, cad).includes(c.cliente)) || unico(clientesPeloNomeNoTexto(bruto.slice(0, 3000), cad)) === c.cliente);
  // o nome original fica (já traz a data, o fornecedor, a NF e o valor)
  return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), pg.fornecedor], nomeFinal: entrada.nome }, clienteNoConteudo ? { clienteNoConteudo } : {});
}

/**
 * O cliente de um pagamento (27/10/2026): com `pagador`, o do CNPJ do pagador no conteúdo primeiro (o comprovante do Berizal);
 * depois o da pasta de origem; na pasta que junta matriz e filiais (o mapa: 413, 415…), a filial cujo CNPJ está no conteúdo,
 * senão a matriz. → { c: { cliente, conf, como } } ou { erro: { acao, motivo, confianca, evidencias } }.
 */
function clienteDoPagamento(rel, bruto, cad, ev, porHash, pagador) {
  if (porHash) return { c: { cliente: porHash, conf: 0.97, como: 'hash' } };
  if (pagador) { const p = pagadorDoComprovante(bruto, cad); if (p != null) { ev.push('cliente pelo CNPJ do pagador'); return { c: { cliente: p, conf: 0.95, como: 'doc' } }; } }
  const sub = clienteDaPasta(rel, cad);
  if (sub) { ev.push(sub.como); return { c: { cliente: sub.codigo, conf: sub.forte ? 0.9 : 0.8, como: sub.forte ? 'pastaConferida' : 'pasta' } }; }
  const g = grupoDaPasta(rel, cad);
  if (g && g.matriz != null && cad.porCod.has(g.matriz)) {
    const fil = [...new Set(documentosDoTexto(bruto).flatMap(d => clientesDoDoc(d.doc, cad)))].filter(x => (g.filiais || []).includes(x));
    if (fil.length > 1) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('o conteúdo traz o CNPJ de mais de uma filial da pasta "' + g.parte + '": ' + fil.join(', ')) } };
    if (fil.length === 1) { ev.push('pasta "' + g.parte + '": a filial ' + fil[0] + ' pelo CNPJ no conteúdo'); return { c: { cliente: fil[0], conf: 0.93, como: 'doc' } }; }
    ev.push('pasta "' + g.parte + '": sem o CNPJ de uma filial no conteúdo, a matriz ' + g.matriz);
    return { c: { cliente: g.matriz, conf: 0.9, como: 'pastaConferida' } };
  }
  // (05/11/2026) o zip de movimento que o cliente manda solto ("MOVIMENTO_FREEDOM_OUTUBRO-2026…zip\NOTAS E COMPROVANTES DE PAGTOS…zip"): a pasta não diz o
  // cliente, mas o comprovante traz a conta do cadastro (a do BB da FREEDOM) ou o CNPJ do pagador; sem eles, o nome do cliente no nome do zip/pasta, de UM cliente só
  const nomeArq = partesDoCaminho(rel).slice(-1)[0] || '';
  const pc = clientesPelasContas(contasDoArquivo(bruto, { nome: nomeArq }, false), bancoDoTexto(bruto, true) || bancoDoNome(nomeArq), cad);
  if (pc.clientes.length === 1) { ev.push('a conta do cadastro no comprovante: ' + pc.contas.join('; ') + ' (a pasta de origem não diz o cliente; 05/11/2026)'); return { c: { cliente: pc.clientes[0], conf: 0.95, como: 'conta', semPasta: true } }; }
  if (!pagador) { const p = pagadorDoComprovante(bruto, cad); if (p != null) { ev.push('cliente pelo CNPJ do pagador (a pasta de origem não diz o cliente; 05/11/2026)'); return { c: { cliente: p, conf: 0.95, como: 'doc', semPasta: true } }; } }
  const pz = clienteDoNomeDoConteiner(rel, cad);
  if (pz) { ev.push(pz.como + ' (05/11/2026)'); return { c: { cliente: pz.codigo, conf: 0.85, como: 'pasta', semPasta: true } }; }
  // (25/11/2026, os NÃO IDENTIFICADOS do zip de movimento solto) a NFS-e do fornecedor, a guia e o boleto trazem o CNPJ inteiro do tomador/pagador: o de UM cliente só
  // no documento decide (o do fornecedor não é cliente); sem ele, o CNPJ mascarado ("**.***.210/0002-**", o DAE) que bate com UM cliente só
  const doDoc = [...new Set(documentosDoTexto(bruto, true).filter(x => !ESCRITORIO.has(x.doc)).flatMap(x => clientesDoDoc(x.doc, cad)))];
  if (doDoc.length === 1) { ev.push('cliente pelo CNPJ/CPF do documento, o único de cliente (a pasta de origem não diz o cliente; 25/11/2026)'); return { c: { cliente: doDoc[0], conf: 0.93, como: 'doc', semPasta: true } }; }
  if (!doDoc.length) {
    const porMascara = [...new Set([...mascarasDoTexto(bruto)].flatMap(mk => [...cad.porCod.values()].filter(x => x.doc && x.doc.length === 14 && x.doc.length === mk.length && [...mk].every((ch, i) => ch === '*' || ch === x.doc[i])).map(x => x.codigo)))];
    if (porMascara.length === 1) { ev.push('cliente pelo CNPJ mascarado do documento, que bate com um cliente só (a pasta de origem não diz o cliente; 25/11/2026)'); return { c: { cliente: porMascara[0], conf: 0.9, como: 'doc', semPasta: true } }; }
  }
  if (doDoc.length > 1) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, candidatos: doDoc, evidencias: ev.concat('o CNPJ do documento é de ' + doDoc.length + ' clientes do cadastro (' + doDoc.join(', ') + ')') } };
  return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat(pagador ? 'nem o CNPJ do pagador nem a pasta de origem dizem o cliente' : 'a pasta de origem não diz o cliente') } };
}
/**
 * O cliente pelo nome do zip/pasta de origem quando ele traz o nome do cliente no meio de outras palavras ("MOVIMENTO_SPIROU_OUTUBRO-2026-EXTRATOS_BB…zip",
 * "NOTAS E COMPROVANTES PAGTOS 3M OUT-2026.zip"; 05/11/2026): cada palavra (fora as de pasta, de mês e de banco) que é a PRIMEIRA palavra da razão ou do fantasia de
 * clientes; vale só se todas as palavras de todas as pastas apontam para UM cliente só (duas empresas citadas, nada decide).
 */
/**
 * (22/12/2026, os NÃO IDENTIFICADOS) o ano que ainda não chegou no nome do zip/pasta é erro de digitação de quem mandou: 194 arquivos da BRAZILIAN FORESTRY pararam em
 * ANO_FORA_DA_FAIXA porque o zip se chama "…NOVEMBRO-2028…", com "NOTAS BFRF 11-2026.zip" dentro. Ele não vale como mês: decide a outra pasta que o traz, ou nenhuma.
 */
const anoJaChegou = a => a <= new Date().getFullYear();
/** O mês escrito no nome do zip/pasta de origem ("MOVIMENTO_BRAZILIAN_COFFEE_OUT-2026…zip", "…OUTUBRO-2026…"): { mes, ano } se todas as pastas que o trazem dizem o mesmo; senão null. */
function mesDoNomeDaPasta(rel) {
  const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const achados = new Set();
  for (const p of partesDoCaminho(rel).slice(0, -1)) for (const m of norm(p).matchAll(/(?:^|[^A-Z])(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*[\s_.\-\/]*(20\d{2})(?![0-9])/g)) if (anoJaChegou(+m[2])) achados.add(m[2] + '-' + (MESES.indexOf(m[1]) + 1));
  if (achados.size !== 1) return null;
  const [a, mm] = [...achados][0].split('-');
  return { mes: +mm, ano: +a };
}
/** (25/11/2026) O mês em número no nome do zip/pasta de origem ("Exemplo 10.2026.zip", "10-2026"): { mes, ano } se todas as pastas que o trazem dizem o mesmo; senão null. */
function mesNumericoDaPasta(rel) {
  const a = new Set();
  for (const p of partesDoCaminho(rel).slice(0, -1)) for (const m of norm(p).matchAll(/(?:^|[^0-9])(0[1-9]|1[0-2])[.\-_](20\d{2})(?![0-9])/g)) if (anoJaChegou(+m[2])) a.add(m[2] + '-' + m[1]);
  if (a.size !== 1) return null;
  const [y, mm] = [...a][0].split('-');
  return anoOk(+y) ? { mes: +mm, ano: +y } : null;
}
const PRO_LABORE_DO_GRUPO = 413;   // a BRAZILIAN FORESTRY (Vitor, 05/11/2026: "Denise e Dilma pode colocar na brazilian")
const PALAVRAS_DE_MOVIMENTO = new Set(['MOVIMENTO', 'MOVIMENTOS', 'PLANILHA', 'PLANILH', 'PLANIL', 'COMPROVANTE', 'COMPROVANTES', 'PAGTO', 'PAGTOS', 'NOTA', 'NOTAS', 'BB', 'CEF', 'OUT', 'NOV', 'DEZ', 'JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'NF', 'NFS', 'REF', 'MES']);
function clienteDoNomeDoConteiner(rel, cad) {
  const partes = partesDoCaminho(rel).slice(0, -1);
  const achados = new Set(), porque = [];
  // o nome de duas palavras seguidas ("BRAZILIAN COFFEE" no "MOVIMENTO_BRAZILIAN_COFFEE_OUT-2026…zip") vale antes da palavra solta ("BRAZILIAN" é de cinco empresas do grupo)
  const duas = new Set(), porqueDuas = [];
  for (const parte of partes) {
    const ws = ' ' + norm(String(parte).replace(/\.(zip|rar|7z)$/i, '')).split(/[^A-Z0-9]+/).filter(Boolean).join(' ') + ' ';
    for (const c of cad.porCod.values()) {
      // a razão de antes da troca no nads (13/11/2026) também: os zips antigos têm o nome velho
      for (const n of [c.razao, c.fantasia].concat(c.nomesAnteriores || []).filter(Boolean)) {
        const p2 = norm(n).split(/[^A-Z0-9]+/).filter(Boolean).slice(0, 2);
        if (p2.length === 2 && !p2.some(w => PALAVRAS_DE_PASTA.has(w) || PALAVRAS_DE_MOVIMENTO.has(w) || /^(LTDA|ME|EPP|EIRELI|SA)$/.test(w)) && ws.includes(' ' + p2.join(' ') + ' ')) { duas.add(c.codigo); porqueDuas.push('"' + p2.join(' ') + '" em "' + parte + '"'); }
      }
    }
  }
  if (duas.size === 1) { const codigo = [...duas][0]; return { codigo, como: 'o nome do cliente ' + codigo + ' no nome da pasta de origem: ' + [...new Set(porqueDuas)].join(', ') }; }
  // (Vitor, 09/11/2026, decisão 1) o nome de duas palavras da matriz e das filiais ("BRAZILIAN FORESTRY" = 413, 414, 418 e 453, a mesma raiz): a matriz, ou a filial da
  // fazenda escrita no nome do arquivo; a palavra solta ("BRAZILIAN", também da 568, de outra raiz) não entra
  if (duas.size > 1) return matrizDoConteiner(duas, [...new Set(porqueDuas)], rel, cad);
  for (const parte of partes) {
    for (const w of norm(String(parte).replace(/\.(zip|rar|7z)$/i, '')).split(/[^A-Z0-9]+/)) {
      if (w.length < 2 || !/[A-Z]/.test(w) || PALAVRAS_DE_PASTA.has(w) || PALAVRAS_DE_MOVIMENTO.has(w)) continue;
      const cs = [];
      for (const c of cad.porCod.values()) if ([c.razao, c.fantasia].concat(c.nomesAnteriores || []).filter(Boolean).some(n => norm(n).split(/[^A-Z0-9]+/).filter(Boolean)[0] === w)) cs.push(c.codigo);
      if (!cs.length) continue;
      cs.forEach(c => achados.add(c));
      porque.push('"' + w + '" em "' + parte + '"');
    }
  }
  if (!achados.size) {
    // (29/12/2026) o zip de movimento com só a segunda palavra do nome ("MOVIMENTO_SEGUNDA_NOVEMBRO-2026…zip" = a empresa "PRIMEIRA SEGUNDA LTDA"): a palavra logo depois de
    // "MOVIMENTO", quando está no nome de UM cliente só
    const depois = [...new Set(partes.map(p => (/^MOVIMENTOS?[^A-Z0-9]+(?:D[AEO]S?[^A-Z0-9]+)?([A-Z0-9]{5,})(?![A-Z0-9])/.exec(norm(p)) || [])[1]).filter(w => w && /[A-Z]/.test(w) && !PALAVRAS_DE_PASTA.has(w) && !PALAVRAS_DE_MOVIMENTO.has(w)))];
    if (depois.length !== 1) return null;
    const donos = [...cad.porCod.values()].filter(c => [c.razao, c.fantasia].concat(c.nomesAnteriores || []).filter(Boolean).some(n => norm(n).split(/[^A-Z0-9]+/).includes(depois[0]))).map(c => c.codigo);
    return donos.length === 1 ? { codigo: donos[0], como: 'o zip de movimento "' + depois[0] + '": a palavra só está no nome do cliente ' + donos[0] + ' (29/12/2026)' } : null;
  }
  if (achados.size === 1) { const codigo = [...achados][0]; return { codigo, como: 'o nome do cliente ' + codigo + ' no nome da pasta de origem: ' + porque.join(', ') }; }
  return matrizDoConteiner(achados, porque, rel, cad);
}
function matrizDoConteiner(achados, porque, rel, cad) {
  // a matriz e as filiais com o mesmo nome (a FREEDOM 572 e a 582): a matriz (/0001), a não ser que o nome do arquivo fale de filial ou de fazenda (cada
  // estabelecimento é uma fazenda: "F. LIBERDADE", "F.CEDRO"), que fica para uma pessoa
  const cs = [...achados].map(c => cad.porCod.get(c)).filter(Boolean);
  const raizes = new Set(cs.map(c => String(c.doc || '').slice(0, 8)));
  const matriz = cs.filter(c => String(c.doc || '').length === 14 && String(c.doc).slice(8, 12) === '0001');
  if (raizes.size !== 1 || matriz.length !== 1 || ![...raizes][0] || [...raizes][0].length !== 8) return null;
  const nomeArq = descolarNotaDaNilma(norm(partesDoCaminho(rel).slice(-1)[0] || ''));
  // (Vitor, 05/11/2026) a fazenda do nome diz o estabelecimento: CEDRO = 582 (a filial na Fazenda Baixa do Cedro), LIBERDADE = 572 (a matriz)
  const faz = FAZENDA_DO_ESTABELECIMENTO.filter(f => f.re.test(nomeArq) && cs.some(c => c.codigo === f.codigo));
  if (faz.length && new Set(faz.map(f => f.codigo)).size === 1) return { codigo: faz[0].codigo, como: 'o nome do cliente no nome da pasta de origem (' + porque.join(', ') + ') e a fazenda no nome do arquivo (' + faz[0].nome + ' = ' + faz[0].codigo + '; Vitor, 05/11/2026)' };
  // (Vitor, 05/11/2026) "FILIAL" sem dizer qual (o boleto "NILMA CONT.LAVICA FILIAL"): a matriz; uma fazenda que não está no mapa continua para uma pessoa
  if (/\bFAZ(ENDA)?\b|(^|[^A-Z])F\.\s?[A-Z]/.test(nomeArq)) return null;
  return { codigo: matriz[0].codigo, como: 'o nome do cliente no nome da pasta de origem (' + porque.join(', ') + '): da matriz ' + matriz[0].codigo + ' e das filiais ' + cs.filter(c => c !== matriz[0]).map(c => c.codigo).join(', ') + ', e o nome do arquivo não fala de filial nem de fazenda: a matriz' };
}
/** O cliente pagador de um comprovante: o CNPJ/CPF cujo rótulo mais próximo antes dele é Pagador/Sacado/Correntista (um cliente só). */
function pagadorDoComprovante(bruto, cad) {
  const achados = clientesDoRotulo(bruto, cad, /^(PAGADOR|SACADO|CORRENTISTA)$/);
  return achados.size === 1 ? [...achados][0] : null;
}
/** Os clientes cujo CNPJ/CPF tem, como rótulo mais próximo antes dele, um dos rótulos de `re` (Pagador, Beneficiário…). */
function clientesDoRotulo(bruto, cad, re) {
  const achados = new Set();
  for (const d of documentosDoTexto(bruto)) {
    const antes = norm(bruto.slice(Math.max(0, d.pos - 160), d.pos));
    // (25/11/2026) o "Nome Beneficiário" da fatura do plano de saúde/odontológico é a pessoa do plano, não o beneficiário do boleto
    const rotulos = [...antes.matchAll(/(?<!NOME )\b(PAGADOR|SACADO|CORRENTISTA|BENEFICIARIO|CEDENTE|FAVORECIDO|SACADOR)\b/g)];
    const ult = rotulos.length ? rotulos[rotulos.length - 1][1] : null;
    if (re.test(ult || '')) clientesDoDoc(d.doc, cad).forEach(c => achados.add(c));
  }
  return achados;
}

/**
 * O boleto (a ficha de compensação) que o cliente recebe para pagar (27/10/2026, os exemplos do DP: o boleto de honorários
 * da Nilma para o PEDRO JORGE): 04, "Pag. Fornecedores — Fatura": CONTÁBIL\PAGAMENTOS DE FORNECEDORES\[ANO]\[MÊS]\
 * [FORNECEDOR]\Fatura_[FORNECEDOR]_R$[VALOR]_[MÊS E ANO].pdf, a competência é o mês do VENCIMENTO (04, 05/10/2026). O cliente é
 * o pagador (sacado) pelo CNPJ/CPF; sem ele, a pasta de origem — nunca quando a pasta é a do beneficiário (o boleto que o
 * próprio cliente emitiu é a receber, não pagamento dele). O fornecedor é o beneficiário (cedente); o valor, o do código de
 * barras (os 10 últimos dígitos da linha digitável), senão o impresso.
 */
const LINHA_DIGITAVEL = /(\d{5})\.(\d{5})\s+(\d{5})\.(\d{6})\s+(\d{5})\.(\d{6})\s+(\d)\s+(\d{14})(?!\d)/;
/**
 * O vencimento que ficou a mais de 80 caracteres do rótulo (B9b, Vitor, 29/10/2026: a foto do boleto lida por OCR traz o rótulo "Vencimento" numa linha e
 * a data duas linhas abaixo, depois do nome do beneficiário e da agência). A primeira data até 320 caracteres depois de CADA "Vencimento" do texto (o boleto
 * repete o rótulo no recibo e na ficha); vale a data que a maioria dos rótulos dá, e duas datas empatadas ficam para conferência.
 */
function vencimentoDistante(u) {
  const votos = new Map();
  for (const m of String(u || '').matchAll(/VENCIMENTO/g)) {
    const d = dataBr(u.slice(m.index, m.index + 320));
    if (d) votos.set(d, (votos.get(d) || 0) + 1);
  }
  const ord = [...votos.entries()].sort((a, b) => b[1] - a[1]);
  if (!ord.length || (ord.length > 1 && ord[0][1] === ord[1][1])) return null;
  return ord[0][0];
}
/** O valor que o boleto repete (o recibo e a ficha) quando a linha digitável veio com letra no lugar do número: o único "R$ 11.980,00" que aparece 2 vezes ou mais. */
function valorMaisRepetido(u) {
  const c = new Map();
  for (const m of String(u || '').matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/g)) c.set(m[1], (c.get(m[1]) || 0) + 1);
  const rep = [...c.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  return rep.length === 1 || (rep.length > 1 && rep[0][1] > rep[1][1]) ? valorBr(rep[0][0]) : null;
}
function camposDoBoleto(u) {
  const ld = LINHA_DIGITAVEL.exec(u);
  const cents = ld ? +ld[8].slice(4) : 0;
  let valor = cents > 0 ? 'R$' + Math.floor(cents / 100) + ',' + dois(cents % 100) : null;
  if (!valor) valor = valorBr(linhaApos(u, /VALOR (DO )?DOCUMENTO|VALOR COBRADO|\bVALOR\b/, 80));
  const venc = dataBr(linhaApos(u, /VENCIMENTO/, 80)) || vencimentoDistante(u);
  return { valor, vencimento: venc, competencia: venc ? { mes: +venc.slice(3, 5), ano: +venc.slice(6) } : null, beneficiarios: beneficiariosDoBoleto(u) };
}
/**
 * Os nomes que podem ser o beneficiário de um boleto, na ordem do texto. O pdf.js embaralha a ficha de compensação (cada
 * banco de um jeito), então só vale o nome que vem colado no CPF/CNPJ dele ("FUNDO AEROVIARIO-ANAC CPF/CNPJ: 08.471.457/0001-96",
 * "NILMA DIAS OLIVEIRA CPF: 032.318.376-00…") e, na linha logo abaixo do rótulo "Beneficiário", só a razão social que termina
 * num sufixo societário ("PACTUAL CONSULTORIA E FOMENTO LTDAR$2377…" = PACTUAL CONSULTORIA E FOMENTO LTDA). Nome com número,
 * endereço ou rótulo da ficha não vale (fica em NÃO IDENTIFICADOS, VOCABULARIO_AUSENTE): pasta de fornecedor errada é pior.
 */
const ROTULO_DA_FICHA = /\b(AGENCIA|CODIGO|NOSSO|NUMERO|DOCUMENTO|ESPECIE|QUANTIDADE|CARTEIRA|VENCIMENTO|VALOR|LOCAL|PAGAMENTO|PAGADOR|SACADO|SACADOR|AVALISTA|BENEFICIARIO|CEDENTE|ENDERECO|DATA|INSTRUCOES|RECIBO|AUTENTICACAO|MECANICA|COBRANCA|DESCONTO|JUROS|MULTA|ACRESCIMOS|DEDUCOES|USO|BANCO|ACEITE|PROCESSAMENTO|CPF|CNPJ)\b/;
const ENDERECO = /\b(RUA|AV|AVENIDA|ESTRADA|QUADRA|QD|LOTE|SALA|BLOCO|CONJ|CEP|BAIRRO|ROD|RODOVIA|TRAVESSA|PRACA|KM|ZONA|S\s?N)\b|[ /-](AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/;
function nomeDeBeneficiarioValido(t) {
  const n = String(t || '').replace(/[\s:—–-]+$/g, '').replace(/^[\s:—–-]+/g, '').trim();
  // "AGENCIA NACIONAL DE MINERACAO" (o boleto da CEFEM) é nome; "AGENCIA / CODIGO DO CEDENTE" é rótulo da ficha (29/10/2026)
  const semAgencia = n.replace(/^AGENCIA (?=(NACIONAL|REGULADORA|BRASILEIRA|ESTADUAL|MUNICIPAL|DE) [A-Z])/, 'AGENC. ');
  if (!/^[A-Z][A-Z &.,'\/-]{3,90}$/.test(n) || !/[A-Z]{3}/.test(n) || ROTULO_DA_FICHA.test(semAgencia) || ENDERECO.test(n) || /\bNAO (DISPONIVEL|INFORMADO)\b/.test(n)
    || /^PAGAVEL (PREFERI|EM QUALQUER|ATE|NA|NO|EM)\w*\b/.test(n)) return null;   // o texto do local de pagamento (29/12/2026)
  return nomeSeguro(semAcento(nomeNormalizado(n))).toUpperCase() || null;
}
function beneficiariosDoBoleto(u) {
  u = String(u || '').replace(/(?<!\d)(\d{2})[.,](\d{3})[.,](\d{3}\/\d{4}-\d{2})/g, '$1.$2.$3');   // o OCR lê a vírgula no lugar do ponto do CNPJ (B9b, 29/10/2026)
  const out = [];
  for (const m of u.matchAll(/(?:^|\n)([^\n]*?)\s*-?\s*\b(?:CPF\s*\/\s*CNPJ|CNPJ\s*\/\s*CPF|CNPJ|CPF)\s*:?\s*([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2})/g)) {
    let bruto1 = m[1];
    // o nome quebrado em duas linhas ("CONSELHO REGIONAL DE ENGENHARIA E\nAGRONOMIA DE MINAS GERAIS\nCNPJ: …")
    const antesDaLinha = m.index > 0 && m[0][0] === '\n' ? u.slice(0, m.index).split('\n').pop() : null;
    if (antesDaLinha && /\b(E|DE|DA|DO|DOS|DAS|&)$/.test(antesDaLinha.trim()) && nomeDeBeneficiarioValido(antesDaLinha)) bruto1 = antesDaLinha.trim() + ' ' + bruto1;
    const nome = nomeDeBeneficiarioValido(bruto1.replace(/^.*\b(?:SACADOR\s*\/\s*AVALISTA|SACADO\s*\/\s*PAGADOR|PAGADOR|SACADO|BENEFICIARIO|CEDENTE)\b\s*:?/, ''));
    // o rótulo mais próximo antes (na mesma linha ou logo acima): "PAGADOR\nJANICELME DA SILVEIRA - CPF: …" é o pagador
    const rots = [...u.slice(Math.max(0, m.index - 80), m.index + m[0].length).matchAll(/\b(SACADOR|AVALISTA|PAGADOR|SACADO|BENEFICIARIO|CEDENTE)\b/g)];
    const rotulo = rots.length && /^(SACADOR|AVALISTA|PAGADOR|SACADO)$/.test(rots[rots.length - 1][1]) ? 'pagador' : null;
    if (nome) out.push({ nome, rotulo, doc: limparDocumento(m[2]) });
  }
  for (const m of u.matchAll(/(?:^|\n)[^\n]{0,20}(?:BENEFICIARIO|CEDENTE)[^\n]{0,60}\n([^\n]+)/g)) {
    const corte = /^(.*?\b(?:LTDA|EIRELI|S\.?\/?A|EPP|ME))(?![A-Z])/.exec(m[1].replace(/\s*(?:R\$|\d).*$/, '').trim()) || /^(.*?\b(?:LTDA|EIRELI|EPP))/.exec(m[1]);
    const nome = corte && nomeDeBeneficiarioValido(corte[1]);
    if (nome) out.push({ nome, rotulo: 'beneficiario' });
  }
  // B9b (29/10/2026, a foto do boleto lida por OCR): (a) o nome na linha de baixo do rótulo, antes do "- CNPJ: …" ("Beneficiário Agência/Código Beneficiário Vencimento\nPETROSERRA
  // DISTRIBUIDORA DE PETROLEO LTDA - CNPJ: 01.557.353/0001-…"); (b) o "Beneficiário — (51.159.571/0001-04) - FACIL MULTILUB LTDA" do Sicoob, com o CNPJ entre parênteses
  for (const m of u.matchAll(/(?:^|\n)[^\n]{0,40}\b(?:BENEFICIARIO|CEDENTE)\b[^\n]{0,60}\n\s*([A-Z][A-Z &.,'\/-]{3,90}?)\s*-?\s*\b(?:CNPJ|CPF)\b/g)) {
    const nome = nomeDeBeneficiarioValido(m[1]);
    if (nome && !out.some(o => o.nome === nome)) out.push({ nome, rotulo: 'beneficiario' });
  }
  for (const m of u.matchAll(/\bBENEFICIARIO\b\s*[—–-]?\s*\(\s*(?:[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}|\d{3}\.\d{3}\.\d{3}-\d{2}|[\dS]{2}[.,]\d{3}[.,]\d{3}\/\d{4}-\d{2})\s*\)\s*-\s*([^\n]{4,90})/g)) {
    const nome = nomeDeBeneficiarioValido(m[1].replace(/\s+(?:AG\.?\/|AGENCIA|CODIGO|NOSSO)\b.*$/, '').replace(/\s*\|.*$/, ''));
    if (nome && !out.some(o => o.nome === nome)) out.push({ nome, rotulo: 'beneficiario' });
  }
  // (25/11/2026) o nome na MESMA linha do rótulo, com o CNPJ depois do hífen ("Beneficiário    SERVICOS ALFA DE RESIDUOS LTDA - 12.345.678/0003-51") e o
  // "Beneficiário final: SINDICATO EXEMPLO. 12.345.678/0001-90" (o boleto do sindicato)
  for (const m of u.matchAll(/(?:^|\n)\s*(?:BENEFICIARIO|CEDENTE)(?: FINAL:)?\s+(?!FINAL\b)([A-Z][^\n]{2,90}?)\s*(?:\s-\s|\.\s+|\s)([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/g)) {
    const nome = nomeDeBeneficiarioValido(m[1]);
    if (nome && !out.some(o => o.nome === nome)) out.push({ nome, rotulo: 'beneficiario', doc: limparDocumento(m[2]) });
  }
  // B8 (29/10/2026): o nome logo abaixo do rótulo, com o CNPJ depois do hífen ("LONAX PAY - 06.951.711/0001-28", "Operador Nacional do Registro - 37.318.313/0001-00")
  // ou na linha seguinte ("Aegro\n23.706.398/0001-81"); o CNPJ formatado é o que garante que a linha é o beneficiário e não outro campo da ficha
  for (const m of u.matchAll(/(?:^|\n)[^\n]{0,30}\b(?:BENEFICIARIO|CEDENTE)\b[^\n]{0,60}\n\s*([^\n]{3,90}?)(?:\s+-\s+|\s*\n\s*)([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/g)) {
    const nome = nomeDeBeneficiarioValido(m[1]);
    if (nome && !out.some(o => o.nome === nome)) out.push({ nome, rotulo: 'beneficiario', doc: limparDocumento(m[2]) });
  }
  return out;
}
/**
 * A foto do boleto lida por OCR (B9b, Vitor, 29/10/2026): o nome do beneficiário aparece em 2 ou 3 lugares (o cabeçalho, o recibo do pagador, a ficha) e o Tesseract erra
 * letras num deles ("ES PETROSERRA DISTRIBUIDORA…", "EL ROSERRA…"): vale o nome que o texto mais repete (o nome limpo está dentro do que veio com letra a mais), e só os
 * candidatos de um lugar só ficam de fora quando são "fracos" (o nome na linha de baixo do rótulo, seguido do código da agência, sem CNPJ colado: precisa aparecer 2 vezes).
 */
function beneficiariosDaFoto(u, fortes) {
  const fracos = [];
  for (const m of u.matchAll(/(?:^|\n)[^\n]{0,40}\b(?:BENEFICIARIO|CEDENTE)\b[^\n]{0,60}\n\s*([A-Z][A-Z &.,'\/-]{3,60}?)(?=\s+[\d!|\[]|\s*$)/gm)) {
    const nome = nomeDeBeneficiarioValido(m[1]);
    if (nome && !fortes.some(f => f.nome === nome) && !fracos.some(f => f.nome === nome)) fracos.push({ nome, rotulo: 'beneficiario', fraco: true });
  }
  // (29/12/2026) "BENEFICIARIO: FULANO" na mesma linha, sem o CNPJ colado: também fraco, precisa aparecer 2 vezes
  for (const m of u.matchAll(/\bBENEFICIARIO:[ \t]*([A-Z][A-Z &.,'\/-]{3,90}?)[ \t]*(?=\n|$)/g)) {
    const nome = nomeDeBeneficiarioValido(m[1]);
    if (nome && !fortes.some(f => f.nome === nome) && !fracos.some(f => f.nome === nome)) fracos.push({ nome, rotulo: 'beneficiario', fraco: true });
  }
  const conta = n => u.split(n).length - 1;
  return fortes.concat(fracos).map((b, i) => Object.assign({ i, n: conta(b.nome) }, b))
    .filter(b => !b.fraco || b.n >= 2)
    .sort((a, b) => (b.n - a.n) || (a.i - b.i))
    .map(b => ({ nome: b.nome, rotulo: b.rotulo, doc: b.doc }));
}
function decidirBoleto(campos, entrada, u, bruto, ctx, ev, porHash) {
  const cad = ctx.cadastro;
  const base = { tipo: 'BOLETO FORNECEDOR', setor: 'CONTABIL', fonte: '04 (Pag. Fornecedores — Fatura; competência = mês do vencimento)' };
  ev.push('boleto: ficha de compensação (linha digitável, beneficiário e pagador)');
  const doBenef = clientesDoRotulo(bruto, cad, /^(BENEFICIARIO|CEDENTE)$/);
  let c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : null;
  if (!c) { const p = pagadorDoComprovante(bruto, cad); if (p != null && !doBenef.has(p)) { c = { cliente: p, conf: 0.95, como: 'doc' }; ev.push('cliente pelo CNPJ/CPF do pagador (sacado)'); } }
  if (!c) {
    // a pasta de origem (e, na pasta que junta matriz e filiais, a filial do CNPJ no conteúdo, senão a matriz), como no
    // pagamento de fornecedor (27/10/2026); nunca quando ela é a do beneficiário
    const evp = [];
    const r = clienteDoPagamento(entrada.rel || entrada.nome, bruto, cad, evp, null, false);
    if (r.c && !doBenef.has(r.c.cliente)) { c = r.c; ev.push.apply(ev, evp.map(x => 'cliente: ' + x)); }
  }
  if (!c) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: doBenef.size ? 'TIPO_NAO_RECONHECIDO' : 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat(doBenef.size ? 'o cliente ' + [...doBenef].join(', ') + ' é o beneficiário: boleto a receber, sem regra' : 'nem o pagador nem a pasta de origem dizem o cliente') });
  Object.assign(base, { cliente: c.cliente, comoCliente: c.como });
  // o fornecedor: o primeiro beneficiário lido que não é o pagador nem o próprio cliente
  const cli = cad.porCod.get(c.cliente);
  const ehCliente = n => cli && [cli.razao].concat(cli.outrosNomes || []).some(r => chaveNome(nomeNormalizado(r)) === chaveNome(n) || chaveNome(r).startsWith(chaveNome(n)));
  // (o nome colado no CPF/CNPJ do próprio cliente é a linha do pagador: "PEDRO JORGE SANTOS\nSOUZA\nCPF: 595…")
  const benef = (campos.beneficiarios || []).find(b => b.rotulo !== 'pagador' && !ehCliente(b.nome) && !(b.doc && clientesDoDoc(b.doc, cad).includes(c.cliente)));
  campos.fornecedor = benef ? benef.nome : null;
  // (25/11/2026) o IBAMA pelo nome por extenso do beneficiário ("INST BRAS DO MEIO AMB E DOS REC NAT", a guia da taxa ambiental): a pasta IBAMA, a mesma das guias com IBAMA no nome
  if (campos.fornecedor && /\bINST\w* BRAS\w* DO MEIO AMB/.test(norm(campos.fornecedor))) campos.fornecedor = 'IBAMA';
  // (09/11/2026, os NÃO IDENTIFICADOS) o beneficiário fora do lugar no texto (o boleto do Alterdata Pack da Nilma: 'CEDENTEVENCIMENTO' colado e o nome solto no
  // fim): na pasta de pagamentos, o fornecedor pelo nome do arquivo, como no pagamento de fornecedor ('BOLETO NILMA CONTADORA NF2947 MINAS R$645,00.pdf'), nunca o próprio cliente
  if (!campos.fornecedor) {
    const pg = pagamentoDeFornecedor(entrada, PASTA_DE_PAGAMENTOS_DO_BOLETO);
    if (pg && pg.fornecedor && !ehCliente(pg.fornecedor)) { campos.fornecedor = pg.fornecedor; ev.push('o beneficiário não foi lido no boleto: o fornecedor pelo nome do arquivo, na pasta de pagamentos (como o pagamento de fornecedor, Vitor, 27/10/2026)'); }
  }
  if (!campos.fornecedor) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o beneficiário do boleto não foi lido (04: Fornecedores)') });
  if (!campos.valor) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VALOR_AUSENTE', confianca: 0.5 });
  // (25/11/2026) o vencimento longe do rótulo (a guia da taxa ambiental: "Data de Vencimento" numa linha e a data no fim da ficha): no zip de movimento solto,
  // o mês do nome do zip/pasta ("OUT-2026", "10.2026"), como no pagamento de fornecedor
  if (!campos.competencia && (c.semPasta || !clienteDaPasta(entrada.rel || '', cad))) { const z = mesDoNomeDaPasta(entrada.rel || '') || mesNumericoDaPasta(entrada.rel || ''); if (z) { campos.competencia = z; ev.push('o vencimento não foi lido: o mês do nome do zip/pasta de origem (' + mesAno(z) + ')'); } }
  if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('o vencimento do boleto não foi lido') });
  const comp = campos.competencia;
  const ext = (/\.[a-z0-9]+$/i.exec(entrada.nome) || ['.pdf'])[0].toLowerCase();
  return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), campos.fornecedor], nomeFinal: 'Fatura_' + campos.fornecedor + '_' + campos.valor + '_' + mesAno(comp) + ext });
}
/** O beneficiário de um comprovante de pagamento (o "Nome/Razão Social" depois de Beneficiário/Cedente, o Favorecido, o Convênio), como nome de pasta. */
function beneficiarioDoComprovante(u) {
  const limpa = s => {
    const t = String(s || '').replace(/\(?[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2}\)?/g, ' ').replace(/^[\s:—–-]+|[\s:—–-]+$/g, '').trim();
    return /[A-Z]{3}/.test(t) ? nomeSeguro(semAcento(nomeNormalizado(t))).toUpperCase() || null : null;
  };
  const i = u.search(/BENEFICIARIO|CEDENTE/);
  if (i >= 0) {
    // só o bloco do beneficiário: o "Nome/Razão Social" do Sacador Avalista e do Pagador logo abaixo não valem
    let bloco = u.slice(i, i + 500);
    const fim = bloco.slice(12).search(/\b(SACADOR|PAGADOR|SACADO)\b/);
    if (fim >= 0) bloco = bloco.slice(0, fim + 12);
    const m = /NOME\s*\/\s*RAZAO\s*SOCIAL\s*:?[ \t]*([^\n]+)/.exec(bloco);
    if (m && limpa(m[1])) return limpa(m[1]);
  }
  // B9b (29/10/2026): o comprovante do BB imprime "BENEFICIARIO:" e o nome na linha de baixo (cortado em 30 letras; o "NOME FANTASIA:" abaixo, com mais, quando começa igual)
  // o Gerenciador CAIXA da conta de luz, água, telefone e gás: "Empresa: CEMIG DISTRIBUICAO S" = a concessionária (a pasta da conta de consumo, como pelo nome do arquivo)
  const emp = /(?:^|\n)\s*EMPRESA\s*:[ \t]*([A-Z][^\n]{2,60})/.exec(u);
  if (emp) { const c = CONCESSIONARIA.exec(emp[1]); if (c) return c[1]; }
  const bb = /\bBENEFIC?T?IARIO\s*[:;][ \t]*\n\s*([A-Z][^\n]{3,60})\n\s*(?:NOME FANTASIA\s*[:;][ \t]*\n?\s*([A-Z][^\n]{3,60}))?/.exec(u);
  if (bb && limpa(bb[1])) { const a = limpa(bb[1]), f = bb[2] && limpa(bb[2]); return f && f.length > a.length && f.startsWith(a) ? f : a; }
  for (const re of [/\b(?:BENEFICIARIO|FAVORECIDO|CEDENTE)\s*:[ \t]*([^\n]+)/, /\bCONVENIO\s*:?[ \t]*(?:\d+[ \t]+)?([A-Z][^\n]*)/]) { const m = re.exec(u); if (m && limpa(m[1])) return limpa(m[1]); }
  return null;
}
/** A data do pagamento (efetivação, pagamento, débito, transferência) → "DD-MM-AAAA" ou null; e o valor pago como impresso ("1.400,00"). */
function dataDoPagamento(u) {
  // B9b (29/10/2026): o OCR erra a palavra ("Efetivaçcão") e o Gerenciador CAIXA traz "Data de débito" e "Data/hora da operação"
  for (const r of [/DATA DE EFETIVACAO/, /DATA DO PAGAMENTO/, /DATA DO DEBITO/, /DATA DA TRANSFERENCIA/, /DATA DE EFETIVA/, /DATA DE DEBITO/, /DATA\/HORA DA OPERACAO/]) { const d = dataBr(linhaApos(u, r, 60)); if (d) return d; }
  // (29/12/2026) o OCR estragou o ano da data ("29/06/:026"): vale a data do alto do comprovante do BB quando o dia e o mês aparecem de novo, estragados, no corpo
  const topo = /^[\s\S]{0,160}?(\d{2}\/\d{2})\/(20\d{2})[\s\S]{0,80}?COMPROVANTE DE PAGAMENTO/.exec(u);
  if (topo && new RegExp('(?<!\\d)' + topo[1] + '\\/[^\\n]{0,3}\\d{2,3}(?!\\d)').test(u.slice(topo[0].length))) return dataBr(topo[1] + '/' + topo[2]);
  return null;
}
/**
 * (29/12/2026, o dono: "tem muita coisa que era para estar arquivada") O comprovante do banco com o cliente, o banco e a data lidos, mas sem um fornecedor que dê nome à pasta
 * (a foto em que o OCR não leu o beneficiário ou o valor; o comprovante da parcela de multa): CONTÁBIL\EXTRATOS\ANO\MÊS\COMPROVANTES\<BANCO>, com o nome original.
 * → a decisão, ou null quando falta o banco ou a data.
 */
function comprovanteSemFornecedor(entrada, base, u, bruto, conf, ev, porque) {
  const data = dataDoPagamento(u), banco = bancoDoComprovante(bruto);
  if (!data || !banco) return null;
  const comp = { mes: +data.slice(3, 5), ano: +data.slice(6) };
  return Object.assign(base, { acao: 'ARQUIVAR', motivo: undefined, tipo: 'COMPROVANTE', setor: 'CONTABIL', confianca: conf, competencia: comp, bancoPeloConteudo: true, caminho: ['CONTÁBIL', 'EXTRATOS', String(comp.ano), dois(comp.mes), 'COMPROVANTES', banco],
    nomeFinal: entrada.nome, evidencias: ev.concat(porque + ': comprovante do ' + banco + ' de ' + data + ', na pasta dos comprovantes do mês (29/12/2026)'), fonte: '04 (Comprovantes); 29/12/2026' });
}
/** O banco que emitiu o comprovante: o SISBB (Banco do Brasil) ou o Gerenciador CAIXA, pelo título; o banco do boleto pago não conta. */
function bancoDoComprovante(texto) {
  const u = norm(texto).slice(0, 1200);
  if (/SISBB|SISTEMA DE INFORMACOES BANCO DO BRASIL|AUTOATENDIMENTO BB|BANCO DO BRASIL\s+\d{2}:\d{2}:\d{2}|\d{2}\/\d{2}\/20\d{2}\s+BANCO DO BRASIL/.test(u)) return 'BANCO DO BRASIL';
  return /GERENCIADOR CAIXA|INTERNET BANKING CAIXA/.test(u) ? 'CAIXA' : null;
}
function valorPago(u) {
  // B9b (29/10/2026): o comprovante lido por OCR traz letra e ruído entre o rótulo e o número ("Valor Pago (R$): 4 | 514,70"): vale o valor que os campos do comprovante confirmam
  // entre si; se eles divergem (o OCR trocou um dígito: "42.470,00" × "42.479,00") ou só um foi lido sem confirmação, fica para conferência
  const N = '(\\d{1,3}(?:\\.\\d{3})*,\\d{2})';
  const lido = rot => { const r = new RegExp(rot + '[^\\n]{0,40}?(?<![\\d.,])' + N + '(?![\\d])').exec(u); return r ? r[1] : null; };
  const pago = lido('VALOR PAGO'), calc = lido('VALOR CALCULADO'), nominal = lido('VALOR NOMINAL DO BOLETO'), cobrado = lido('VALOR COBRADO'), doc = lido('VALOR DO DOCUMENTO');
  if (/COMPROVANTE DE PAGAMENTO DE BOLETO/.test(u)) {
    // o Gerenciador CAIXA: o valor pago e o calculado se confirmam; um só lido vale se confere com o nominal
    if (pago && calc) return pago === calc ? pago : null;
    if (pago && !/VALOR CALCULADO/.test(u) && !/VALOR NOMINAL DO BOLETO/.test(u)) return pago;   // o comprovante sem os outros campos: o valor pago, como era
    const um = pago || calc;
    return um && nominal && um === nominal ? um : null;
  }
  if (cobrado && doc) return cobrado === doc ? cobrado : null;   // o BB: o valor cobrado e o do documento
  const m = /VALOR PAGO[^0-9\n]{0,15}(\d{1,3}(?:\.\d{3})*,\d{2})/.exec(u) || /VALOR (?:TOTAL|DO DEBITO)[^0-9\n]{0,15}(\d{1,3}(?:\.\d{3})*,\d{2})/.exec(u) || /(?:^|\n)\s*VALOR\s*:[\s|]*(\d{1,3}(?:\.\d{3})*,\d{2})/.exec(u);
  return m ? m[1] : cobrado || doc || null;
}

/**
 * A imagem escaneada (27/10/2026, Vitor: os "Imagem (10).jpg" do Posto Berizal, lidos por OCR no arquivador-novo.js): o
 * "Comprovante de Pagamento" (Gerenciador CAIXA) vai para CONTÁBIL\PAGAMENTOS DE FORNECEDORES\[ANO]\[MÊS]\[BENEFICIÁRIO]\ do
 * cliente pagador (o CNPJ do pagador, senão a pasta de origem), com o nome "DD-MM-AAAA BENEFICIÁRIO R$ VALOR.jpg" (a data da
 * efetivação, o valor pago). Outra imagem segue sem regra, como antes.
 */
function decidirImagem(entrada, ctx, ev, porHash) {
  const nome = String(entrada.nome || '');
  const ext = ((/\.[a-z0-9]+$/i.exec(nome) || ['.jpg'])[0]).toLowerCase();
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || '');
  const u = norm(bruto);
  const semRegra = () => (porHash ? { acao: 'NAO_IDENTIFICADO', motivo: 'HASH_CONFIRMADO_SEM_REGRA_DE_DESTINO', confianca: 0.5, cliente: porHash }
    : { acao: 'NAO_IDENTIFICADO', motivo: u.replace(/\s/g, '').length < 40 ? 'FORMATO_SEM_REGRA' : 'TIPO_NAO_RECONHECIDO', confianca: 0, evidencias: ev.concat(u.replace(/\s/g, '').length < 40 ? 'imagem sem texto lido (OCR) e sem regra determinística' : 'imagem lida por OCR, mas não é comprovante de pagamento') });
  if (!/COMPROVANTE DE PAGAMENTO/.test(u) && /BENEFICIARIO|CEDENTE/.test(u) && /VENCIMENTO/.test(u) && /PAGADOR|SACADO/.test(u)) {
    // a foto do boleto, não o comprovante (Vitor, 28/10/2026: as "Imagem (n).jpg" do Berizal, "BOLETO NF2685 SBVC R$504,36.jpg"):
    // PAGAMENTOS DE FORNECEDORES\ANO\MÊS (do vencimento)\[BENEFICIÁRIO]\"DD-MM-AAAA BENEFICIÁRIO R$ VALOR - BOLETO.jpg"; sem os três, NI
    const cb = camposDoBoleto(u);
    cb.beneficiarios = beneficiariosDaFoto(u, cb.beneficiarios || []);
    if (!cb.valor) cb.valor = valorMaisRepetido(u);
    const b = decidirBoleto(cb, entrada, u, bruto, ctx, ev, porHash);
    // (Vitor, 30/10/2026, 5ª rodada, decisão 3) a foto do boleto da 237 sem o valor ou o vencimento lidos pelo OCR: o mês da pasta de origem e o nome sem o valor (o
    // beneficiário continua obrigatório: sem ele, decidirBoleto já devolveu VOCABULARIO_AUSENTE)
    if (b.acao === 'NAO_IDENTIFICADO' && (b.motivo === 'VALOR_AUSENTE' || b.motivo === 'COMPETENCIA_AUSENTE') && cb.fornecedor) {
      const f = fotoPelaPasta(entrada, b.cliente, b.comoCliente, ctx, cb.competencia || null);
      if (f) {
        const valor = cb.valor ? String(cb.valor).replace(/^R\$\s*/, '') : null;
        ev.push('foto do boleto da ' + b.cliente + ' sem ' + [!cb.valor && 'o valor', !cb.competencia && 'o vencimento'].filter(Boolean).join(' e ') + ' lidos pelo OCR: ' + f.porque + ' (Vitor, 30/10/2026)');
        return Object.assign(b, { acao: 'ARQUIVAR', motivo: undefined, confianca: b.comoCliente === 'doc' ? 0.95 : 0.9, competencia: f.comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(f.comp.ano), dois(f.comp.mes), cb.fornecedor],
          nomeFinal: (cb.vencimento || mesAno(f.comp)) + ' ' + cb.fornecedor + (valor ? ' R$ ' + valor : '') + ' - BOLETO - ' + nome.replace(/\.[a-z0-9]+$/i, '') + ext, evidencias: ev, fonte: 'foto do boleto pelo OCR (Vitor, 28/10/2026; sem valor/vencimento: 30/10/2026); 04 (Pag. Fornecedores)' });
      }
    }
    if (b.acao !== 'ARQUIVAR') return b;
    const venc = cb.vencimento, valor = String(cb.valor || '').replace(/^R\$\s*/, '');
    return Object.assign(b, { nomeFinal: venc + ' ' + cb.fornecedor + ' R$ ' + valor + ' - BOLETO' + ext, fonte: 'foto do boleto pelo OCR (Vitor, 28/10/2026); 04 (Pag. Fornecedores)' });
  }
  if (!/COMPROVANTE DE PAGAMENTO/.test(u)) return semRegra();
  const base = { tipo: 'COMPROVANTE FORNECEDOR', setor: 'CONTABIL', fonte: 'comprovante de pagamento escaneado (Vitor, 27/10/2026); 04 (Pag. Fornecedores)' };
  ev.push('imagem: comprovante de pagamento (texto por OCR)');
  const r = clienteDoPagamento(entrada.rel || nome, bruto, ctx.cadastro, ev, porHash, true);
  if (r.erro) return Object.assign(base, r.erro);
  Object.assign(base, { cliente: r.c.cliente, comoCliente: r.c.como });
  const benef = beneficiarioDoComprovante(u), data = dataDoPagamento(u), valor = valorPago(u);
  if (!benef) return comprovanteSemFornecedor(entrada, base, u, bruto, r.c.conf, ev, 'o beneficiário do pagamento não foi lido', ext)
    || Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o beneficiário do pagamento não foi lido') });
  // (Vitor, 30/10/2026, 5ª rodada, decisão 3) o comprovante fotografado da 237 sem a data ou o valor lidos pelo OCR: o mês da pasta de origem, o nome sem o valor
  if (!data || !valor) {
    const f = fotoPelaPasta(entrada, r.c.cliente, r.c.como, ctx, data ? { mes: +data.slice(3, 5), ano: +data.slice(6) } : null);
    if (f) {
      ev.push('comprovante fotografado da ' + r.c.cliente + ' sem ' + [!data && 'a data', !valor && 'o valor'].filter(Boolean).join(' e ') + ' lidos pelo OCR: ' + f.porque + ' (Vitor, 30/10/2026)');
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: r.c.conf, competencia: f.comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(f.comp.ano), dois(f.comp.mes), benef],
        nomeFinal: (data || mesAno(f.comp)) + ' ' + benef + (valor ? ' R$ ' + valor : '') + ' - ' + nome.replace(/\.[a-z0-9]+$/i, '') + ext });
    }
  }
  if (!data) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('a data de efetivação/pagamento não foi lida') });
  if (!valor) return comprovanteSemFornecedor(entrada, base, u, bruto, r.c.conf, ev, 'o valor pago não foi lido', ext)
    || Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VALOR_AUSENTE', confianca: 0.5, evidencias: ev.concat('o valor pago não foi lido') });
  const comp = { mes: +data.slice(3, 5), ano: +data.slice(6) };
  return Object.assign(base, { acao: 'ARQUIVAR', confianca: r.c.conf, competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), benef], nomeFinal: data + ' ' + benef + ' R$ ' + valor + ext });
}
/**
 * (Vitor, 30/10/2026, 5ª rodada, decisão 3) o comprovante e o boleto FOTOGRAFADOS da 237 (as "Imagem (n).jpg" do Posto Berizal) que o OCR leu sem a data ou sem o valor:
 * vale o mês da pasta de origem ("…\2026\02\…"), e o nome vai sem o valor, com o nome original no fim (dois do mesmo mês e beneficiário não viram "(2)"). Só para os
 * clientes da lista; o cliente pelo CNPJ do pagador ou pela pasta conferida (código e nome); a data lida que não é do mês da pasta não vale. → { comp, porque } ou null.
 */
const CLIENTES_FOTO_PELA_PASTA = new Set([237]);
function fotoPelaPasta(entrada, cliente, como, ctx, compLida) {
  if (!CLIENTES_FOTO_PELA_PASTA.has(cliente) || !['doc', 'pastaConferida', 'hash'].includes(como)) return null;
  const rel = entrada.rel || entrada.nome || '';
  const pm = (r => (r && r.mes ? r : null))(anoDaPasta(rel) || competenciaDaPasta(rel));
  if (compLida) return pm && (pm.mes !== compLida.mes || pm.ano !== compLida.ano) ? null : { comp: compLida, porque: 'a data lida' + (pm ? ', que confere com a pasta' : '') };
  if (!pm || !anoOk(pm.ano)) return null;
  const sub = clienteDaPasta(rel, ctx.cadastro);
  if (sub && sub.codigo !== cliente) return null;
  return { comp: { mes: pm.mes, ano: pm.ano }, porque: 'o mês da pasta de origem (' + mesAno(pm) + ')' };
}

/**
 * O comprovante exportado do internet banking com o nome "N - DDMMAAAA - Pagamento - V.pdf" (27/10/2026, Vitor: os do Posto
 * Berizal): PAGAMENTOS DE FORNECEDORES\[ANO]\[MÊS]\[BENEFICIÁRIO]\, o nome original; o mês e o ano pela data do nome; o
 * beneficiário pelo conteúdo (o texto, ou o OCR do escaneado); o cliente pelo CNPJ do pagador, senão pela pasta de origem.
 * Só quando o conteúdo não decidiu (o PDF não vira outra coisa que já se arquivava).
 */
const NOME_PAGAMENTO_BANCO = /^\d+ - (\d{2})(\d{2})(\d{4}) - Pagamento - [\d.]+,\d{2}\.pdf$/i;
function decidirPagamentoPdf(entrada, u, bruto, ctx, ev, porHash) {
  const m = NOME_PAGAMENTO_BANCO.exec(String(entrada.nome || ''));
  if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12 || !anoOk(+m[3])) return null;
  const base = { tipo: 'COMPROVANTE FORNECEDOR', setor: 'CONTABIL', fonte: 'comprovante de pagamento do banco (Vitor, 27/10/2026); 04 (Pag. Fornecedores)' };
  ev.push('comprovante de pagamento pelo nome "N - DDMMAAAA - Pagamento - V" (o mês pela data do nome)');
  const r = clienteDoPagamento(entrada.rel || entrada.nome, bruto, ctx.cadastro, ev, porHash, true);
  if (r.erro) return Object.assign(base, r.erro);
  Object.assign(base, { cliente: r.c.cliente, comoCliente: r.c.como });
  const benef = beneficiarioDoComprovante(u);
  if (!benef) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o beneficiário (convênio, favorecido, cedente) não foi lido no conteúdo') });
  const comp = { mes: +m[2], ano: +m[3] };
  return Object.assign(base, { acao: 'ARQUIVAR', confianca: r.c.conf, competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), benef], nomeFinal: entrada.nome });
}

/**
 * O PDF da nota cuja chave está no índice com o XML já arquivado (27/10/2026, Vitor: ~3.900 da HELLO NUTRITION, Torra Torra,
 * Fito, Antonia's, 463): vai para a MESMA pasta do XML, com o MESMO nome do XML e a extensão .pdf (o XML em mais de um cliente,
 * como a nota entre clientes: o PDF em todos). A chave pelo nome do arquivo (44 dígitos; a NFS-e nacional, 50) e pelo
 * conteúdo. O nome do XML sai da chave como o classificarXml o monta ("MM-AAAA_NF-e_<nº>.xml": o mês/ano de emissão, o
 * modelo e o número estão na chave). O evento ("…-procEventoNFe.pdf") não entra: o índice não guarda o nome do XML do evento.
 */
function nfseNacionalValida(ch) {
  if (!/^\d{9}[A-Z\d]{12}\d{29}$/.test(ch) || !/^(0[1-9]|1[0-2])$/.test(ch.slice(38, 40))) return false;
  return ch[8] === '2' ? cnpjValido(ch.slice(9, 23)) : ch[8] === '1' ? cpfValido(ch.slice(12, 23)) : false;
}
function chavesDoPdf(nome, u) {
  const K = require('./arquivador-chaves');
  const out = [];
  for (const m of String(nome || '').matchAll(/(?<!\d)(\d{6}[A-Z\d]{12}\d{26})(?!\d)/g)) if (K.chaveValida(m[1])) out.push(m[1]);
  for (const m of String(nome || '').matchAll(/(?<!\d)(\d{9}[A-Z\d]{12}\d{29})(?!\d)/g)) if (nfseNacionalValida(m[1])) out.push(m[1]);
  const ch = (/(?<!\d)(\d{4}(?: ?\d{4}){10})(?!\d)/.exec(u) || [])[1];
  if (ch && K.chaveValida(so(ch))) out.push(so(ch));
  const comLetra = chaveComLetrasNoTexto(u);
  if (comLetra && K.chaveValida(comLetra)) out.push(comLetra);
  const n50 = /CHAVE\s*DE\s*ACESSO\s*DA\s*NFS-?E\s*(\d{9}[A-Z\d]{12}\d{29})/.exec(u);
  if (n50 && nfseNacionalValida(n50[1])) out.push(n50[1]);
  return [...new Set(out)];
}
function xmlDaChave(ch) {
  if (ch.length === 50) { const comp = { mes: +ch.slice(38, 40), ano: 2000 + +ch.slice(36, 38) }; return { tipo: 'NFS-e', comp, nome: mesAno(comp) + '_NFS-e_' + (+ch.slice(23, 36)) }; }
  const t = { 55: 'NF-e', 65: 'NFC-e', 57: 'CT-e', 67: 'CT-e OS' }[ch.slice(20, 22)];
  if (!t) return null;
  const comp = { mes: +ch.slice(4, 6), ano: 2000 + +ch.slice(2, 4) };
  return { tipo: t === 'CT-e OS' ? 'CT-e' : t, comp, nome: mesAno(comp) + '_' + t + '_' + (+ch.slice(25, 34)) };
}
function pdfPeloXmlDaChave(entrada, u, ctx, ev) {
  if (!ctx.chaves || typeof ctx.chaves.achar !== 'function') return null;
  const nome = String(entrada.nome || '');
  if (/EVENTO/i.test(nome) || /(?<!\d)\d{12}[A-Z\d]{12}\d{28}(?!\d)/.test(nome) || /\bEVENTO\b|CANCELAMENTO DE NF-?E|CARTA DE CORRECAO/.test(u.slice(0, 400))) return null;
  const cad = ctx.cadastro;
  for (const ch of chavesDoPdf(nome, u)) {
    const x = xmlDaChave(ch);
    if (!x) continue;
    const orig = ctx.chaves.achar(ch).filter(o => o.de === 'doc' && o.sub && o.sub.length && cad.porCod.has(o.cliente));
    if (!orig.length) continue;
    // o cliente da pasta de origem primeiro (o PDF costuma estar na pasta de um deles)
    const sub = clienteDaPasta(entrada.rel || nome, cad);
    if (sub) orig.sort((a, b) => (b.cliente === sub.codigo) - (a.cliente === sub.codigo));
    ev.push('chave ' + ch + ': o XML está arquivado em ' + orig.map(o => o.cliente + ' (' + o.sub.join('\\') + ')').join(', ') + '; o PDF vai ao lado, com o nome do XML');
    return { acao: 'ARQUIVAR', cliente: orig[0].cliente, comoCliente: 'chave', confianca: 0.95, copias: orig.slice(1).map(o => ({ cliente: o.cliente, comoCliente: 'chave', caminho: o.sub })),
      tipo: x.tipo + ' PDF', setor: 'FISCAL', caminho: orig[0].sub, nomeFinal: x.nome + '.pdf', chave: ch, competencia: x.comp, fonte: 'índice de chaves: o PDF ao lado do XML (Vitor, 27/10/2026)' };
  }
  return null;
}

/** O PDF que o conteúdo não decidiu (27/10/2026): a nota pelo XML da mesma chave; o comprovante "N - DDMMAAAA - Pagamento". */
function pdfSemDecisao(d, entrada, ctx, ev, porHash) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.motivo === 'PDF_COMPOSTO_NAO_SEPARADO') return d;
  const paginas = Array.isArray(entrada.texto) ? entrada.texto : [String(entrada.texto || '')];
  const bruto = paginas.slice(0, 3).join('\n');
  const u = norm(bruto);
  const ev2 = ev.concat('o conteúdo não decidiu (' + d.motivo + ')');
  const n = pdfPeloXmlDaChave(entrada, u, ctx, ev2) || decidirPagamentoPdf(entrada, u, bruto, ctx, ev2, porHash)
    || (d.motivo === 'TIPO_NAO_RECONHECIDO' ? decidirComprovanteSemNome(entrada, u, bruto, ctx, ev2, porHash) : null);
  return n ? Object.assign({ evidencias: ev2 }, n) : d;
}
/**
 * O comprovante ou o boleto sem o valor ou a data no nome (Vitor, 29/10/2026, 3ª rodada, decisão 9: "Comprovante_22-10-2024_124905.pdf" numa pasta "Comprovantes pagtos"): pagamento
 * a fornecedor só quando o BENEFICIÁRIO é lido no conteúdo (o boleto, o "Beneficiário:"/"Favorecido:"/"Cedente:" do comprovante; nunca o próprio cliente nem o pagador) e o MÊS
 * vem da pasta de origem ("…\2025\02.2025\Comprovantes pagtos\"): CONTÁBIL\PAGAMENTOS DE FORNECEDORES\ANO\MM\<BENEFICIÁRIO>, nome original. O cliente: o CNPJ do pagador e a pasta
 * de origem, como nos outros pagamentos (clienteDoPagamento). Só na pasta de pagamentos (Comprovantes, Pagtos, NFs e Boletos) e só o que nenhuma regra reconheceu.
 */
function decidirComprovanteSemNome(entrada, u, bruto, ctx, ev, porHash) {
  const nome = String(entrada.nome || ''), rel = entrada.rel || nome;
  if (!/\.pdf$/i.test(nome)) return null;
  const pastas = partesDoCaminho(rel).slice(0, -1).map(p => norm(p).replace(/[^A-Z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim());
  if (!pastas.some(p => PASTA_DE_PAGAMENTOS.test(p)) || pastas.includes('EXTRATOS')) return null;
  // a guia de imposto, o pró-labore, as taxas com destino próprio: não são fornecedor
  if (/\b(DAE|DARF|DAS|DAM|DAJE|GRU|CCIR|IPVA|ISSQN|IRPJ|CSLL|PRO-?\s?LABORE|PROLABORE|FERIAS|FGTS|INSS|TFAMG|IBAMA)\b/.test(norm(nome)) || /DOCUMENTO DE ARRECADACAO|GUIA DO FGTS|DARF/.test(u.slice(0, 1500))) return null;
  const pasta = anoDaPasta(rel) || competenciaDaPasta(rel);
  if (!pasta || !pasta.mes) return null;
  const cad = ctx.cadastro;
  const evCli = [];
  const r = clienteDoPagamento(rel, bruto, cad, evCli, porHash, true);
  if (r.erro) return null;
  const cli = cad.porCod.get(r.c.cliente) || {};
  const ehDoCliente = n => [cli.razao].concat(cli.outrosNomes || []).filter(Boolean).some(x => chaveNome(nomeNormalizado(x)) === chaveNome(n) || chaveNome(x).startsWith(chaveNome(n)) || chaveNome(n).startsWith(chaveNome(nomeNormalizado(x))));
  const regraBoleto = REGRAS_PDF.find(x => x.tipo === 'BOLETO FORNECEDOR');
  const doBoleto = regraBoleto.re.test(u) ? beneficiariosDoBoleto(u).find(b => b.rotulo !== 'pagador' && !ehDoCliente(b.nome) && !(b.doc && clientesDoDoc(b.doc, cad).includes(r.c.cliente))) : null;
  const doComprovante = !doBoleto ? beneficiarioDoComprovante(u) : null;
  const benef = doBoleto ? doBoleto.nome : doComprovante && nomeDeBeneficiarioValido(doComprovante) && !ehDoCliente(doComprovante) ? doComprovante : null;
  if (!benef) return null;
  const comp = { mes: pasta.mes, ano: pasta.ano };
  ev.push(...evCli, 'comprovante/boleto sem o valor ou a data no nome: o beneficiário lido no conteúdo (' + benef + ') e o mês pela pasta de origem (' + mesAno(comp) + '; Vitor, 29/10/2026)');
  return { acao: 'ARQUIVAR', cliente: r.c.cliente, comoCliente: r.c.como, confianca: r.c.conf, tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', fonte: 'pagamentos de fornecedores sem o valor ou a data no nome (Vitor, 29/10/2026); 04 (Pag. Fornecedores)', competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), benef], nomeFinal: nome };
}

/**
 * O pacote de transmissão do Sintegra (TED, "02CL_PADRAO CONV57/95 …" + o conteúdo comprimido no formato da SEFAZ; não abre
 * como zip). 27/10/2026 (Vitor): 05. SINTEGRA, "MM-AAAA - TRANSMISSAO.zip" (ao lado do "MM-AAAA.txt"), sem abrir; o cliente
 * pela pasta de origem ("0010 - DORNAS …\DEPARTAMENTO FISCAL\SINTEGRA\2026\02-2026.zip") e a competência pelo nome ou pela pasta.
 */
function decidirTedSintegra(entrada, ctx, ev) {
  const rel = entrada.rel || entrada.nome;
  const base = { tipo: 'SINTEGRA', setor: 'FISCAL', fonte: 'Sintegra, pacote de transmissão (Vitor, 27/10/2026); 05a (Sintegra)' };
  ev.push('pacote de transmissão do Sintegra (TED): o cabeçalho "02CL_PADRAO", sem abrir');
  const sub = clienteDaPasta(rel, ctx.cadastro);
  if (!sub) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('a pasta de origem não diz o cliente (o pacote não traz o CNPJ legível)') });
  ev.push(sub.como);
  const pasta = anoDaPasta(rel) || competenciaDaPasta(rel);
  const comp = competenciaDoNome(entrada.nome) || (pasta && pasta.mes ? { mes: pasta.mes, ano: pasta.ano } : null);
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: sub.codigo, evidencias: ev.concat('sem o MM-AAAA no nome nem o mês na pasta de origem') });
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: sub.codigo, comoCliente: sub.forte ? 'pastaConferida' : 'pasta', confianca: 0.9, competencia: comp, fiscal: ['SINTEGRA'], nomeFinal: mesAno(comp) + ' - TRANSMISSAO.zip' });
}

/**
 * O protocolo de entrega do Sintegra em PDF (01/11/2026; os "05-2026.pdf" das pastas da FABIANA na IMPORTAÇÃO): a mesma pasta do arquivo ("MM-AAAA.txt") e do
 * pacote de transmissão ("MM-AAAA - TRANSMISSAO.zip"), FISCAL\<regime>\05. SINTEGRA, "MM-AAAA - PROTOCOLO.pdf". O cliente é o do CNPJ do informante impresso no
 * protocolo (um cliente só; a máscara vem grudada na inscrição estadual, "26.124.295/0001-000028271490044"), nunca a pasta; o mês, o do período de referência
 * (um mês inteiro só).
 */
function decidirProtocoloSintegra(entrada, u, ctx, ev, porHash) {
  const base = { tipo: 'SINTEGRA', setor: 'FISCAL', fonte: 'protocolo de entrega do Sintegra (01/11/2026); 05a (Sintegra)' };
  ev.push('protocolo de entrega do Sintegra ("Protocolo Sintegra" e o período de referência)');
  const docs = [...new Set([...u.matchAll(/([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/g)].map(m => limparDocumento(m[1])).filter(d => cnpjValido(d) && !ESCRITORIO.has(d)))];
  const clis = [...new Set(docs.flatMap(d => clientesDoDoc(d, ctx.cadastro)))];
  const cli = porHash || (clis.length === 1 ? clis[0] : null);
  if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: clis.length > 1 ? 'CLIENTE_AMBIGUO' : 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat(clis.length > 1 ? 'candidatos ' + clis.join(', ') : 'o CNPJ do informante (' + (docs.join(', ') || 'não lido') + ') não é de um cliente do cadastro') });
  ev.push('CNPJ do informante no protocolo');
  // "Período de Referência:" numa linha e "01/05/2026 a 31/05/2026" na seguinte
  const pr = /PERIODO DE REFERENCIA\s*:?\s*\n?\s*(\d{2})\/(\d{2})\/(20\d{2})\s*(?:A|ATE)\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(u);
  const p = pr ? { de: { dia: +pr[1], mes: +pr[2], ano: +pr[3] }, ate: { dia: +pr[4], mes: +pr[5], ano: +pr[6] } } : periodoEscrito(u);
  if (!p || p.de.mes !== p.ate.mes || p.de.ano !== p.ate.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o período de referência não é um mês só') });
  const comp = { mes: p.ate.mes, ano: p.ate.ano };
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: porHash ? 'hash' : 'doc', confianca: 0.95, competencia: comp, fiscal: ['SINTEGRA'], nomeFinal: mesAno(comp) + ' - PROTOCOLO.pdf', evidencias: ev });
}

/**
 * O documento que vai inteiro para uma pasta só, com o nome original (pró-labore, declaração do ISS, declaração de inventário):
 * o cliente pelo CNPJ/CPF do documento (um cliente só), senão a pasta de origem (no grupo matriz/filiais, o código do nome ou a
 * matriz); a competência pelo nome ("JAN-2025", "04.2023"), senão a data do começo do nome, senão a pasta de origem.
 */
function decidirSimples(entrada, u, bruto, ctx, ev, porHash, o) {
  const cad = ctx.cadastro, nome = String(entrada.nome || '');
  const base = { tipo: o.tipo, setor: o.setor, fonte: o.tipo.toLowerCase() + ' (Vitor, 27/10/2026)' };
  let c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : null;
  if (!c) { const d = unico(documentosDoTexto(bruto).filter(x => !ESCRITORIO.has(x.doc)).flatMap(x => clientesDoDoc(x.doc, cad))); if (d != null) { c = { cliente: d, conf: 0.95, como: 'doc' }; ev.push('CNPJ/CPF do documento'); } }
  if (!c) c = clientePelaPastaOuGrupo(entrada.rel || nome, nome, cad, ev);
  if (!c) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3 });
  const dm = /^(\d{2})-(\d{2})-(20\d{2})\s/.exec(nome);
  const pasta = (r => (r && (o.mes ? r.mes : r.ano) ? r : null))(anoDaPasta(entrada.rel || '') || competenciaDaPasta(entrada.rel || ''));
  const a = /(?:^|[^0-9])(20\d{2})(?![0-9])/.exec(nome.replace(/\.[a-z0-9]+$/i, ''));
  // o.ano: o ano que o próprio documento diz (a data do inventário), antes da pasta e do nome
  // (25/11/2026) o.doTexto: o mês que o próprio documento escreve (o "Referência: 09/2026" do recibo de pró-labore), depois do nome e antes da pasta
  const comp = competenciaDoNome(nome) || (dm ? { mes: +dm[2], ano: +dm[3] } : null) || (!o.mes && o.ano ? { ano: o.ano } : null) || (o.doTexto ? o.doTexto(u) : null) || (pasta && (o.mes ? pasta.mes : true) ? { mes: pasta.mes, ano: pasta.ano } : null) || (!o.mes && a ? { ano: +a[1] } : null);
  if (!comp || (o.mes && !comp.mes)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: c.cliente, evidencias: ev.concat('o mês não foi lido no nome nem na pasta de origem') });
  const out = Object.assign(base, { acao: 'ARQUIVAR', cliente: c.cliente, comoCliente: c.como, confianca: c.conf, competencia: o.mes ? { mes: comp.mes, ano: comp.ano } : { ano: comp.ano }, nomeFinal: nome });
  if (o.fiscal) out.fiscal = o.fiscal; else out.caminho = o.caminho(comp);
  return out;
}
/**
 * O livro ou o demonstrativo contábil (Diário, Razão, termo de abertura/encerramento, balanço, DRE, Análise Econômica e Financeira): o cabeçalho traz a razão social, o CNPJ,
 * o NIRE e o período. Só com o NIRE e o título do livro nos primeiros 1.500 caracteres (o razão-relatório do Alterdata não tem NIRE e segue a regra dele).
 */
function ehLivroContabil(u) {
  const topo = String(u || '').slice(0, 1500);
  return (/\bNIRE\b/.test(topo) || /\bDIARIO\s*:?\s*\d+\s*FOLHA\b/.test(topo)) && /\b(DIARIO|RAZAO|LIVRO DIARIO|LIVRO RAZAO|TERMO DE (ABERTURA|ENCERRAMENTO)|IMPORTA A PRESENTE (DEMONSTRACAO|BALANCO)|BALANCO PATRIMONIAL|DEMONSTRACAO D[OE]S? RESULTADOS?|ANALISE ECONOMICA E FINANCEIRA)\b/.test(topo);
}
/** O ano do livro: o fim do período escrito ("de 01/01/2023 até 31/12/2023"), "Diário de janeiro de 2020", ou a data do termo ("TAIOBEIRAS, 30 DE NOVEMBRO DE 2025"). */
function anoDoLivro(u) {
  const topo = String(u || '').slice(0, 3000);
  let m = /\bDE\s+(\d{2})\/(\d{2})\/(20\d{2})\s+(?:ATE|A)\s+(\d{2})\/(\d{2})\/(20\d{2})/.exec(topo);
  if (m && anoOk(+m[6])) return +m[6];
  m = /\b(?:DIARIO|RAZAO)\s+DE\s+[A-Z]+\s+DE\s+(20\d{2})/.exec(topo);
  if (m && anoOk(+m[1])) return +m[1];
  m = /\b\d{1,2}\s+DE\s+(?:JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)\s+DE\s+(20\d{2})/.exec(topo);
  return m && anoOk(+m[1]) ? +m[1] : null;
}
/**
 * (25/11/2026, decisão do dono: "Aegro vai para extratos") O extrato do Aegro (o sistema de gestão do cliente), em PDF ou em planilha: o relatório sai no nome de
 * quem tem a licença do Aegro (o cabeçalho pode ser de outra empresa do grupo), então o cliente é o dono da CONTA escrita no filtro ("Conta bancária: Exemplo - BB -
 * CC: 12345-6"), pela conta do cadastro, e o mês é o do período do filtro (um mês só). → { conta, banco, mes, ano, rotulo } ou null.
 */
function relatorioAegro(u, nome) {
  const t = String(u || '');
  const pdf = /\bEXTRATO\s*\n[^\n]{2,80}\n\s*GERADO EM \d{2}\/\d{2}\/\d{4}[^\n]* POR /.test(t.slice(0, 600)) && /FILTROS APLICADOS/.test(t.slice(0, 1200));
  const planilha = /(?:^|[^A-Z])AEGRO(?![A-Z])/.test(norm(nome || '')) && /CONTA BANCARIA:/.test(t);
  // (29/12/2026) o PDF de antes, com o nome da conta na linha do título ("Extrato ZELO … / gerado em 04/10/2026 às 22:58h por …") e sem "Filtros aplicados"
  const pdfAntigo = /\bEXTRATO [^\n]{2,80}\n\s*GERADO EM \d{2}\/\d{2}\/\d{4} AS \d{2}:\d{2}H? POR /.test(t.slice(0, 600)) && /CONTA BANCARIA:/.test(t.slice(0, 1200));
  if (!pdf && !pdfAntigo && !planilha) return null;
  const per = /PERIODO:\s*(\d{2})\/(\d{2})\/(20\d{2})\s*(?:A|AS|ATE)\s*(\d{2})\/(\d{2})\/(20\d{2})/.exec(t);
  const rot = /CONTA BANCARIA:\s*([^\n|]+)/.exec(t);
  const cc = rot && /\bCC:\s*([\d.]+(?:-[\dX])?)/.exec(rot[1]);
  if (!per || !rot) return null;
  const mesmoMes = per[2] === per[5] && per[3] === per[6];
  return { conta: cc ? numeroDeConta(cc[1]) : null, banco: bancoDoNome(rot[1].replace(/\bCC:.*$/, '')), mes: mesmoMes ? +per[2] : null, ano: mesmoMes ? +per[3] : null, rotulo: rot[1].trim() };
}
/** A conta do Aegro sem o número ("CONSTRUTORA - BB"): entre os clientes com conta nesse banco no cadastro, o único cuja razão ou fantasia começa pela 1ª palavra do rótulo (4 letras ou mais). */
function clienteDoRotuloAegro(rotulo, banco, cad) {
  const p = (textoDeNome(String(rotulo).split(' - ')[0]).trim().split(' ')[0] || '');
  // a 1ª palavra (4 letras ou mais) ou a sigla de 2 ou 3 letras ("FE - CEF" = as iniciais de FLORESTA EXEMPLO …; exemplo fictício)
  const sigla = /^[A-Z]{2,3}$/.test(p);
  if (p.length < 4 && !sigla) return null;
  const iniciais = nm => textoDeNome(nm).trim().split(' ').filter(w => !/^(E|DE|DA|DO|DOS|DAS)$/.test(w)).map(w => w[0]).join('');
  const comBanco = [...new Set((cad.contas || []).filter(c => c.banco === banco).map(c => c.codigo))];
  const x = comBanco.filter(c => { const k = cad.porCod.get(c) || {}; return [k.razao, k.fantasia].filter(Boolean).some(nm => sigla ? iniciais(nm).startsWith(p) : textoDeNome(nm).trim().split(' ')[0] === p); });
  return x.length === 1 ? x[0] : null;
}
/**
 * (29/12/2026, a ZELO: "Conta bancária: ZELO AGRONEGÓCIO LTDA", sem o banco nem o número) a conta do Aegro com só o nome da empresa: entre os clientes com conta no Cadastro, o
 * único cujo nome começa pela 1ª palavra do rótulo; e o banco, se ele só tem conta em um. A filial sem conta não concorre; com conta em dois bancos, fica para uma pessoa.
 */
function donoEBancoDoAegro(rotulo, cad) {
  const p = textoDeNome(String(rotulo).split(/,\s*AGRUPADOR|\s-\s/)[0]).trim().split(' ')[0] || '';
  if (p.length < 4) return null;
  const x = [...cad.porCod.values()].filter(k => k.ativo !== false && k.bancos && k.bancos.size && [k.razao, k.fantasia].filter(Boolean).some(nm => textoDeNome(nm).trim().split(' ')[0] === p));
  return x.length === 1 && x[0].bancos.size === 1 ? { codigo: x[0].codigo, banco: [...x[0].bancos][0] } : null;
}
function decidirAegro(ag, entrada, ctx, ev) {
  const base = { tipo: 'EXTRATO', setor: 'CONTABIL', fonte: 'extrato do Aegro (decisão do dono, 25/11/2026)' };
  ev.push('extrato do Aegro (o relatório do sistema de gestão; conta "' + ag.rotulo + '")');
  const pelaEmpresa = !ag.banco && !ag.conta ? donoEBancoDoAegro(ag.rotulo, ctx.cadastro) : null;
  if (pelaEmpresa) { ag = Object.assign({}, ag, { banco: pelaEmpresa.banco }); ev.push('a conta do Aegro só tem o nome da empresa: o cliente ' + pelaEmpresa.codigo + ' só tem conta no ' + pelaEmpresa.banco + ' no Cadastro (29/12/2026)'); }
  if (!ag.banco) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_AUSENTE', confianca: 0.3, evidencias: ev.concat('o banco não foi lido no nome da conta do Aegro') });
  if (!ag.mes) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('o período do relatório não é de um mês só') });
  const porRotulo = pelaEmpresa ? pelaEmpresa.codigo : !ag.conta ? clienteDoRotuloAegro(ag.rotulo, ag.banco, ctx.cadastro) : null;
  const pc = ag.conta ? clientesPelasContas([{ conta: ag.conta }], ag.banco, ctx.cadastro)
    : porRotulo != null ? { clientes: [porRotulo], contas: ['sem o número da conta: o único cliente com conta no ' + ag.banco + ' no cadastro cujo nome começa por "' + ag.rotulo.split(' - ')[0].trim() + '"'] } : { clientes: [], contas: [] };
  if (pc.clientes.length !== 1) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: pc.clientes.length > 1 ? 'CLIENTE_AMBIGUO' : 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, candidatos: pc.clientes.length > 1 ? pc.clientes : undefined,
    evidencias: ev.concat(pc.clientes.length > 1 ? 'a conta está em ' + pc.clientes.length + ' clientes do cadastro: ' + pc.contas.join('; ') : 'a conta do Aegro não está no cadastro de nenhum cliente') });
  ev.push('a conta do cadastro: ' + pc.contas.join('; ') + '; o mês do período do relatório (' + dois(ag.mes) + '/' + ag.ano + ')');
  if (pc.desempate) ev.push(pc.desempate);
  // o nome original fica: o extrato do banco do mesmo mês já ocupa o "MM-AAAA" da pasta
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: pc.clientes[0], comoCliente: ag.conta ? 'conta' : 'nome', confianca: ag.conta ? 0.95 : 0.88, competencia: { mes: ag.mes, ano: ag.ano }, caminho: ['CONTÁBIL', 'EXTRATOS', String(ag.ano), dois(ag.mes), 'BANCÁRIOS', ag.banco], nomeFinal: entrada.nome, bancoPeloConteudo: true });
}
/**
 * (25/11/2026, decisão do dono: "Solides e seguros para pagamentos de fornecedores") A nota de débito de benefícios da Solides e o pagamento de seguro (o boleto, ou o
 * arquivo com o valor no nome: "APOLICE SEGURO ABC1D23 1.000,00.pdf", "SEGURO 76,44.pdf"): CONTÁBIL\PAGAMENTOS DE FORNECEDORES\AAAA\MM\<FORNECEDOR>, nome original.
 * A apólice sem o valor no nome continua em CONTÁBIL\SEGUROS\ANO (Vitor, lote 6). O fornecedor é a seguradora lida no conteúdo (o nome do arquivo traz a placa ou o
 * veículo: "ABC1D23", "QUADRI01"); o cliente, o CNPJ/CPF de UM cliente no documento, senão a pasta ou o zip de origem; o mês, a data de pagamento da Solides, senão a
 * pasta ou o zip de origem, senão o vencimento.
 */
const SEGURADORAS = [['APVS TRUCK', /\bAPVS TRUCK\b/], ['SUHAI SEGURADORA', /\bSUHAI SEGURADORA\b/], ['BRADESCO SEGUROS', /BRADESCO (VIDA E PREVIDENCIA|SEGUROS|AUTO\/RE)/],
  ['PORTO SEGURO', /\bPORTO SEGURO\b/], ['MAPFRE', /\bMAPFRE\b/], ['ALLIANZ', /\bALLIANZ\b/], ['TOKIO MARINE', /\bTOKIO MARINE\b/], ['HDI SEGUROS', /\bHDI SEGUROS\b/],
  ['YELUM SEGUROS', /\bYELUM\b|\bLIBERTY SEGUROS\b/], ['ZURICH', /\bZURICH\b/], ['SOMPO', /\bSOMPO\b/], ['AZUL SEGUROS', /\bAZUL (COMPANHIA DE )?SEGUROS\b/], ['ITAU SEGUROS', /\bITAU SEGUROS\b/],
  ['BRASILSEG', /\bBRASILSEG\b|\bBB SEGUROS?\b/], ['CAIXA SEGURADORA', /\bCAIXA (SEGURADORA|SEGUROS)\b/], ['ESSOR', /\bESSOR\b/], ['SICOOB SEGURADORA', /\bSICOOB SEGURADORA\b/], ['SURA', /\bSEGUROS SURA\b/]];
function pagamentoDoDono(entrada, u, bruto, ctx, ev, porHash) {
  const nome = String(entrada.nome || ''), n = norm(nome.replace(/\.[a-z0-9]{2,4}$/i, ''));
  const rel = entrada.rel || nome, cad = ctx.cadastro;
  const solides = /^[\s\S]{0,400}SOLIDES TECNOLOGIA/.test(u) && /NOTA DE DEBITO/.test(u.slice(0, 1500));
  const seguro = !solides && /\b(APOLICES?|SEGUROS?)\b/.test(n) && (/^BOLETOS?\b/.test(n) || /(?:^|\s)(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/.test(n));
  if (!solides && !seguro) return null;
  const base = { tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', fonte: 'pagamentos de fornecedores: Solides e seguros (decisão do dono, 25/11/2026)' };
  const fornecedor = solides ? 'SOLIDES' : ((SEGURADORAS.find(([, re]) => re.test(u)) || [])[0] || null);
  ev.push(solides ? 'nota de débito de benefícios da Solides' : 'pagamento de seguro (' + (/^BOLETOS?\b/.test(n) ? 'o boleto' : 'o valor no nome') + ')');
  // sem a seguradora lida no conteúdo, as regras de sempre (o fornecedor pelo nome: "BOLETO SEGURO FROTA PARC.07 DE 10 R$2.893,77" = SEGURO FROTA)
  if (!fornecedor) { ev.pop(); return null; }
  // o cliente: o CNPJ/CPF de um cliente só no documento (fora o escritório); senão o caminho de sempre do pagamento (a pasta, o grupo, o zip)
  const docs = [...new Set(documentosDoTexto(bruto, true).filter(x => !ESCRITORIO.has(x.doc)).flatMap(x => clientesDoDoc(x.doc, cad)))];
  let c = null;
  if (porHash) c = { cliente: porHash, conf: 0.97, como: 'hash' };
  else if (docs.length === 1) { c = { cliente: docs[0], conf: 0.95, como: 'doc' }; ev.push('cliente pelo CNPJ/CPF do documento'); }
  else {
    const r = clienteDoPagamento(rel, bruto, cad, ev, null, false);
    // (25/11/2026) a proposta de seguro no nome do sócio (pessoa física, não cliente): o e-mail da empresa escrito nela ("…@florestaexemplo.com.br") de UM cliente só
    const pe = r.erro ? clientePeloEmail(u, cad) : null;
    if (pe != null) { c = { cliente: pe, conf: 0.85, como: 'nome' }; ev.push('cliente pelo domínio do e-mail da empresa escrito no documento (25/11/2026)'); }
    else if (r.erro) return Object.assign(base, r.erro); else c = r.c;
  }
  // o mês: a data de pagamento da Solides; a pasta de origem; o nome do zip/pasta ("OV 10.2026.zip"); o vencimento
  let comp = null;
  const pg = solides ? dataBr(linhaApos(u, /DATA DE PAGAMENTO\s*:/, 40)) : null;
  if (pg) { comp = { mes: +pg.slice(3, 5), ano: +pg.slice(6) }; ev.push('mês pela data de pagamento (' + pg + ')'); }
  const pasta = anoDaPasta(rel) || competenciaDaPasta(rel);
  if (!comp && pasta && pasta.mes) { comp = { mes: pasta.mes, ano: pasta.ano }; ev.push('mês pela pasta de origem (' + mesAno(comp) + ')'); }
  // o mês do nome do zip/pasta: "OUT-2026" (mesDoNomeDaPasta) ou "10.2026" (mesNumericoDaPasta)
  const doZip = !comp ? (mesDoNomeDaPasta(rel) || mesNumericoDaPasta(rel)) : null;
  if (doZip) { comp = doZip; ev.push('mês pelo nome do zip/pasta de origem (' + mesAno(comp) + ')'); }
  if (!comp) { const v = dataBr(linhaApos(u, /VENCIMENTO/, 60)); if (v) { comp = { mes: +v.slice(3, 5), ano: +v.slice(6) }; ev.push('mês pelo vencimento (' + v + ')'); } }
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: c.cliente, evidencias: ev.concat('o mês não foi lido (pagamento, pasta, zip ou vencimento)') });
  ev.push('fornecedor: ' + fornecedor);
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: c.cliente, comoCliente: c.como, confianca: Math.min(c.conf, 0.93), competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), fornecedor], nomeFinal: nome });
}
/** O cliente pelo domínio do e-mail escrito no documento ("CONTROLADORIA@FLORESTAEXEMPLO.COM.BR" = FLORESTA EXEMPLO LTDA, sem LTDA/ME/EIRELI/S.A.): de UM cliente só; senão null. */
function clientePeloEmail(u, cad) {
  // (o e-mail quebrado na linha: "controladoria@florestaexemplo.\ncom.br")
  const doms = new Set([...String(u || '').matchAll(/[A-Z0-9._-]+@([A-Z0-9-]{4,})\.\s*(?:COM|NET|ORG|AGR|IND)(?:\.BR)?\b/g)].map(m => m[1].replace(/-/g, '')));
  if (!doms.size) return null;
  const semSufixo = s => chaveNome(String(s || '').replace(/\b(LTDA|ME|EPP|EIRELI|S\.?\s?A\.?|CIA)\b\.?/gi, ' '));
  const achados = [...cad.porCod.values()].filter(c => c.ativo !== false && [c.razao, c.fantasia].filter(Boolean).some(n => doms.has(semSufixo(n)))).map(c => c.codigo);
  return achados.length === 1 ? achados[0] : null;
}
/**
 * (25/11/2026, decisão do dono) O contrato de compra e venda (ou de fornecimento) entre DUAS empresas clientes ("CONTRATO DE COMPRA E VENDA DE MUDAS", a vendedora e a
 * compradora com o CNPJ no preâmbulo): SOCIETÁRIO\CONTRATOS\ANO nas duas, nome original. O ano é o da data por extenso do texto (a assinatura), senão o do zip/pasta de
 * origem. Com o CNPJ de um cliente só, continuam as regras de sempre.
 */
function contratoEntreClientes(entrada, u, bruto, ctx, ev) {
  if (!/^[\s\S]{0,300}\bCONTRATO DE (COMPRA E VENDA|VENDA|FORNECIMENTO)\b/.test(u)) return null;
  // a venda de ativo (veículo, trator, máquina, imóvel) tem a regra dela (VENDA DE ATIVOS) e continua como estava (40.6, a venda do trator entre duas clientes)
  if (/\b(VEICULOS?|TRATOR(ES)?|CAMINH(AO|OES)|MAQUINAS?|IMOVE(L|IS)|CHASSI|RENAVAM)\b/.test(u.slice(0, 600))) return null;
  const cad = ctx.cadastro, rel = entrada.rel || entrada.nome || '';
  const ordem = [];
  for (const d of documentosDoTexto(bruto.slice(0, 4000))) for (const c of clientesDoDoc(d.doc, cad)) if (!ordem.includes(c)) ordem.push(c);
  if (ordem.length !== 2) return null;
  const anos = [...u.matchAll(/\b\d{1,2}\s+DE\s+(?:JANEIRO|FEVEREIRO|MARCO|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)\s+DE\s+(20\d{2})\b/g)].map(m => +m[1]).filter(anoOk);
  const z = mesNumericoDaPasta(rel) || mesDoNomeDaPasta(rel) || anoDaPasta(rel);
  const ano = anos.length ? anos[anos.length - 1] : z && z.ano;
  if (!ano) return null;
  ev.push('contrato de compra e venda entre duas clientes (' + ordem.join(' e ') + ', o CNPJ das duas no preâmbulo): SOCIETÁRIO\\CONTRATOS\\' + ano + ' nas duas (decisão do dono, 25/11/2026)');
  return { acao: 'ARQUIVAR', tipo: 'CONTRATO', setor: 'FOLHA_SOCIETARIO', cliente: ordem[0], comoCliente: 'doc', confianca: 0.93, competencia: { ano }, caminho: ['SOCIETÁRIO', 'CONTRATOS', String(ano)], nomeFinal: entrada.nome,
    copias: [{ cliente: ordem[1], comoCliente: 'doc' }], fonte: 'contrato entre clientes (decisão do dono, 25/11/2026)' };
}
/**
 * (25/11/2026, decisão do dono) A guia DAE estadual de um órgão ambiental que NÃO é parcela (a multa avulsa da FEAM, a taxa de reposição florestal do IEF):
 * CONTÁBIL\PAGAMENTOS DE FORNECEDORES\AAAA\MM\<ÓRGÃO>, nome original; o cliente pelo caminho do pagamento (a pasta, o CNPJ inteiro ou mascarado de um cliente só); o
 * mês pelo vencimento, senão pelo zip/pasta. A parcela ("DAE : 2/30") segue a regra do DAE (08. PARCELAMENTOS, Vitor, 30/10/2026).
 */
function guiaAmbientalPaga(entrada, u, bruto, ctx, ev, porHash) {
  if (!/DOCUMENTO DE ARRECADACAO ESTADUAL/.test(u.slice(0, 600))) return null;
  const orgao = (/ORGAO EMISSOR\s*:\s*(SEMAD|FEAM|IEF|IGAM)\b/.exec(u) || [])[1] || (/\bCODIGO IEF\b|REPOSICAO FLORESTAL/.test(u) ? 'IEF' : null);
  if (!orgao) return null;
  const parc = /\bDAE\s*:?\s*(\d+)\s*\/\s*(\d+)/.exec(u) || /\bPARCELA\s*:\s*(\d+)\s*\/\s*(\d+)/.exec(u);
  if (parc && +parc[2] > 1) return null;
  const rel = entrada.rel || entrada.nome || '';
  const base = { tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', decisaoDoDono: true, fonte: 'guia ambiental avulsa em pagamentos de fornecedores (decisão do dono, 25/11/2026)' };
  ev.push('guia DAE de órgão ambiental (' + orgao + ') que não é parcela: pagamento ao órgão (decisão do dono, 25/11/2026)');
  const r = clienteDoPagamento(rel, bruto, ctx.cadastro, ev, porHash, false);
  if (r.erro) return Object.assign(base, r.erro);
  let comp = null;
  const v = dataBr(linhaApos(u, /\bVENCIMENTO\b/, 40));
  if (v) { comp = { mes: +v.slice(3, 5), ano: +v.slice(6) }; ev.push('mês pelo vencimento (' + v + ')'); }
  if (!comp) { const z = anoDaPasta(rel) && anoDaPasta(rel).mes ? anoDaPasta(rel) : (mesDoNomeDaPasta(rel) || mesNumericoDaPasta(rel)); if (z && z.mes) { comp = { mes: z.mes, ano: z.ano }; ev.push('mês pela pasta/zip de origem (' + mesAno(comp) + ')'); } }
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: r.c.cliente });
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: r.c.cliente, comoCliente: r.c.como, confianca: Math.min(r.c.conf, 0.9), competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), orgao], nomeFinal: entrada.nome });
}
/**
 * (Vitor, 14/12/2026) O CRLV digital (o "CERTIFICADO DE REGISTRO E LICENCIAMENTO DE VEÍCULO - DIGITAL" do Detran/Senatran): <EXERCÍCIO>\<empresa>\CONTÁBIL\ATIVOS\VEÍCULOS\
 * "[MARCA MODELO VERSÃO] - [PLACA].pdf". A empresa é a do campo CPF/CNPJ (o dono do veículo); a raiz é o ano do EXERCÍCIO escrito no documento: o mesmo veículo
 * tem um CRLV por exercício (a empresa que mantém o veículo recebe o documento atualizado), e cada um fica no seu ano. Palavras dele: "elas serao arquivadas no
 * diretorio do drive: 2026 (ano atual, inclusive a crlv pode ser guardada duas vezes, se a empresa manter aquele veiculo, entao seria so uma atualizacao do
 * documento ... so vc arquivar de acordo com o exercicio, que tem especificada no documento)/EMPRESA (tem o campo cpf/cnpj)/CONTABIL/ATIVOS/VEICULOS/ai, vc
 * coloca esses arquivos, renomeando ([MARCA MODELO VERSAO] - [PLACA])".
 * O pdf.js lê os rótulos primeiro e os valores depois, na ordem do formulário: RENAVAM, "PLACA EXERCÍCIO", "ANO FAB ANO MOD", CRV, "CÓD. SEGURANÇA CAT" e a
 * MARCA/MODELO/VERSÃO ("HONDA/CG 125 TITAN"); por isso a marca é a 1ª linha com "/" depois da linha da placa.
 */
function crlvDigital(entrada, u, bruto, ctx, ev, porHash) {
  if (!/CERTIFICADO DE REGISTRO E LICENCIAMENTO DE VEICULO\s*-\s*DIGITAL/.test(u)) return null;
  const base = { tipo: 'VEICULO', setor: 'CONTABIL', fonte: 'CRLV digital em CONTÁBIL\\ATIVOS\\VEÍCULOS (Vitor, 14/12/2026)' };
  const pl = /\n\s*([A-Z]{3})-?(\d[A-Z0-9]\d{2}) +(20\d{2})\s*\n/.exec(u);
  if (!pl) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('CRLV digital sem a linha da placa e do exercício') });
  const placa = pl[1] + pl[2], exercicio = +pl[3];
  const depois = u.slice(pl.index + pl[0].length).split('\n').map(l => l.trim());
  const linhaMarca = depois.slice(0, 6).find(l => /^[A-Z0-9][A-Z0-9 .-]*\/[A-Z0-9][A-Z0-9 .\/-]*$/.test(l) && !/^\*/.test(l));
  const marca = linhaMarca ? nomeSeguro(linhaMarca.replace(/\//g, ' ')) : null;
  if (!marca) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('CRLV digital da placa ' + placa + ' sem a MARCA/MODELO/VERSÃO legível') });
  const docs = [...new Set(documentosDoTexto(bruto).filter(x => !ESCRITORIO.has(x.doc)).map(x => x.doc))];
  const clientes = [...new Set(docs.flatMap(d => clientesDoDoc(d, ctx.cadastro)))];
  let cli = clientes.length === 1 ? clientes[0] : null, como = 'doc';
  if (cli == null && porHash) { cli = porHash; como = 'hash'; }
  if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: clientes.length > 1 ? 'CLIENTE_AMBIGUO' : 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('o CPF/CNPJ do CRLV (' + (docs.join(', ') || 'não lido') + ') não é de um cliente só do cadastro') });
  const ext = (/\.[a-z0-9]+$/i.exec(entrada.nome || '') || ['.pdf'])[0].toLowerCase();
  ev.push('CRLV digital da placa ' + placa + ' (' + marca + '), exercício ' + exercicio + ', do CPF/CNPJ ' + docs[0] + ' (cliente ' + cli + '): ' + exercicio + '\\CONTÁBIL\\ATIVOS\\VEÍCULOS');
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: como, confianca: 0.97, competencia: { ano: exercicio }, caminho: ['CONTÁBIL', 'ATIVOS', 'VEÍCULOS'], nomeFinal: marca + ' - ' + placa + ext });
}
/**
 * (26/11/2026, decisão do dono) A guia de multa de trânsito (o modelo 9-A do DER/DETRAN: "MULTA DE INFRAÇÃO À LEGISLAÇÃO DE TRÂNSITO / GUIA DE ARRECADAÇÃO DE MULTA"):
 * CONTÁBIL\PAGAMENTOS DE FORNECEDORES\AAAA\MM\<ÓRGÃO> (DER-MG, DETRAN-MG…), nome original; o mês é o do vencimento. Antes ficava em NÃO IDENTIFICADOS pela decisão do Vitor
 * de 30/10/2026 (multa do DETRAN). O cliente: o CNPJ/CPF dela, a pasta, o grupo; com só o nome da empresa (a guia não traz o CNPJ: "Grupo Exemplo Mineracao e Florestas") que bate
 * com a matriz e as filiais de uma raiz, a matriz.
 */
function guiaDeMultaDeTransito(entrada, u, bruto, ctx, ev, porHash) {
  if (!/^[\s\S]{0,200}MULTA DE INFRACAO A LEGISLACAO DE TRANSITO/.test(u) || !/GUIA DE ARRECADACAO DE MULTA/.test(u)) return null;
  const cad = ctx.cadastro, rel = entrada.rel || entrada.nome || '';
  const base = { tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', decisaoDoDono: true, fonte: 'guia de multa de trânsito em pagamentos de fornecedores (decisão do dono, 26/11/2026)' };
  const org = /\bORGAO(?: COMPETENTE \(AUTUADOR\))?\s*\n\s*([A-Z][A-Z .\/-]{1,30})\s*\n/.exec(u);
  const orgao = org ? org[1].replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim() : null;
  if (!orgao) return null;
  ev.push('guia de multa de trânsito do ' + orgao + ': pagamento ao órgão (decisão do dono, 26/11/2026)');
  let c = null;
  const r = clienteDoPagamento(rel, bruto, cad, ev, porHash, false);
  if (!r.erro) c = r.c;
  else {
    const nomes = clientesPeloNomeNoTexto(bruto.slice(0, 3000), cad);
    const mz = nomes.length > 1 ? matrizDaRaiz(nomes, cad, rel) : nomes.length === 1 ? nomes[0] : null;
    if (mz == null) return Object.assign(base, r.erro);
    c = { cliente: mz, conf: 0.85, como: 'nome' };
    ev.push('o cliente pelo nome da empresa na guia (' + nomes.join(', ') + (nomes.length > 1 ? ', a mesma raiz de CNPJ: a matriz ' : ': ') + mz + '); a guia não traz o CNPJ');
  }
  const v = dataBr(linhaApos(u, /DATA DE VENCIMENTO/, 40));
  const z = !v ? (mesNumericoDaPasta(rel) || mesDoNomeDaPasta(rel)) : null;
  const comp = v ? { mes: +v.slice(3, 5), ano: +v.slice(6) } : z;
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: c.cliente });
  ev.push(v ? 'mês pelo vencimento (' + v + ')' : 'mês pelo nome do zip/pasta de origem (' + mesAno(comp) + ')');
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: c.cliente, comoCliente: c.como, confianca: Math.min(c.conf, 0.88), competencia: comp, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), orgao], nomeFinal: entrada.nome });
}
/**
 * (26/11/2026, os NÃO IDENTIFICADOS do produtor rural) O produtor rural pelo CPF/CNPJ do documento: o cliente pessoa física tem uma fazenda por código (o CPF inteiro num e o
 * CPF com o sufixo da fazenda nos outros: 529.982.247-25 = "…FAZ. BOA VISTA" e "52998224700123" = "…FAZ. RIO CLARO"; CPF e fazendas de exemplo). Vale o 1º CPF/CNPJ do texto que é de cliente (o do emitente
 * ou o da procedência vem primeiro); entre os códigos do mesmo produtor sai a doméstica, depois o inativo (se houver ativo), depois a fazenda escrita no documento (o nome
 * depois do " - " da razão ou o fantasia: "BOA VISTA"), por fim o código cujo documento é o próprio CPF. → { cliente, ordem } ou { ambiguos: [códigos] } ou null.
 */
function produtorDoDocumento(bruto, cad) {
  const u = textoDeNome(bruto);   // sem pontuação, com um espaço em volta ("FAZENDA RIO CLARO, S/N" = " FAZENDA RIO CLARO S N ")
  const docs = documentosDoTexto(bruto, true).filter(d => !ESCRITORIO.has(d.doc));
  // o DAE estadual escreve o CPF/CNPJ do contribuinte sem pontuação ("Número Identificação\n 36932930668")
  for (const m of u.matchAll(/NUMERO IDENTIFICACAO\s*\n?\s*([A-Z\d]{12}\d{2}|\d{11})(?!\d)/g)) { const doc = m[1]; if (((doc.length === 11 && cpfValido(doc)) || (doc.length === 14 && cnpjValido(doc))) && !ESCRITORIO.has(doc) && !docs.some(d => d.doc === doc)) docs.unshift({ doc, pos: 0 }); }
  for (let ordem = 0; ordem < docs.length; ordem++) {
    const d = docs[ordem];
    let cand = d.doc.length === 11
      ? [...cad.porCod.values()].filter(c => c.doc && (c.doc === d.doc || (c.doc.length === 14 && c.doc.startsWith(d.doc.slice(0, 9)))))
      : clientesDoDoc(d.doc, cad).map(x => cad.porCod.get(x)).filter(Boolean);
    if (!cand.length) continue;
    let r = cand.filter(c => c.regime !== 'DOMESTICA'); if (r.length) cand = r;
    r = cand.filter(c => c.ativo !== false); if (r.length) cand = r;
    if (cand.length > 1) {
      const fazenda = c => [c.razao, c.fantasia].filter(Boolean).map(n => textoDeNome(norm(n).replace(/^.* - /, '').replace(/^(FAZENDA|FAZ\.?|SITIO|CHACARA)\s+/, '')).trim()).filter(k => k.length >= 4 && !/^(DOMESTICA|FAZENDA|CASA)\b/.test(k));
      const pela = cand.filter(c => fazenda(c).some(k => u.includes(' ' + k + ' ')));
      if (pela.length === 1) cand = pela;
      else { const exato = cand.filter(c => c.doc === d.doc); if (exato.length === 1) cand = exato; }
    }
    return cand.length === 1 ? { cliente: cand[0].codigo, ordem } : { ambiguos: cand.map(c => c.codigo) };
  }
  return null;
}
/** O mês da taxa da GTA (texto sem acento): o de referência ao lado do rótulo, o "6/2026" sozinho na linha (a imagem separa os dois), ou a primeira data. → { mes, ano } | null */
function mesDoDaeDaGta(u) {
  const m = /MES\/ANO DE REFERENCIA\s*\n?\s*(\d{1,2})\/(20\d{2})/.exec(u) || /^[ \t]*(0?[1-9]|1[0-2])\/(20\d{2})[ \t]*$/m.exec(u) || /\b(?:0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/((?:20|19)\d{2})\b/.exec(u);
  return m && +m[1] >= 1 && +m[1] <= 12 ? { mes: +m[1], ano: +m[2] } : null;
}
/**
 * (22/12/2026) O papel da GTA pelo NOME do arquivo: 'REQUERIMENTO', 'DAE' (a taxa) ou 'GTA'; null no comprovante, na nota e no resto. O nome só diz o que o papel é: quem o usa
 * já tem o cliente certo (a leva) ou confere os sinais no texto (papelDaGta).
 */
function papelDaGtaPeloNome(nome) {
  const n = norm(String(nome || '').replace(/\.[a-z0-9]{2,5}$/i, '')).replace(/[^A-Z0-9]+/g, ' ').trim();
  if (!/\bGTAS?\b/.test(n) || /\b(COMPROVANTES?|COMP|PGTO|PAGAMENTO|PAGTO|PAGO|PIX|RECIBO|E MAIL|EMAIL|NF|NFE|NFA|DANFE)\b/.test(n)) return null;
  if (/\bREQUERIMENTOS?\b/.test(n)) return 'REQUERIMENTO';
  if (/^(\d+ )*(DAE|TAXA|GUIA DAE)\b/.test(n)) return 'DAE';
  return /^GTAS?\b/.test(n) ? 'GTA' : null;
}
/**
 * (22/12/2026) O mesmo pelo TEXTO, para a digitalizada em que a leitura da imagem perdeu ou trocou letras do título: o nome do arquivo com 2 sinais do formulário, ou, sem o nome,
 * o rodapé do Sidagro com a procedência e mais 2 sinais. A digitalização não garante o texto: sem sinais, null.
 */
function papelDaGta(entrada, u) {
  const t = u.slice(0, 6000), n = papelDaGtaPeloNome(entrada.nome), conta = l => l.filter(re => re.test(t)).length;
  if (/DOCUMENTO AUXILIAR DA NOTA FISCAL|\bDANFE\b|COMPROVANTE DE (PAGAMENTO|TRANSFERENCIA)/.test(t)) return null;
  const doRequerimento = conta([/PRODUTOR DE ORIGEM/, /DADOS DO REQUERENTE/, /DEFESA SANITARIA/, /DESTINATARIO/, /LOCAL DESTINO/, /CODIGO DA PROPRIEDADE/]);
  if (doRequerimento >= 3 && (n === 'REQUERIMENTO' || /REQUERIMENTO/.test(t.slice(0, 1200)))) return 'REQUERIMENTO';
  if (n === 'REQUERIMENTO') return null;
  if (conta([/ARRECADACAO\s+ESTADUAL/, /SECRETARIA DE ESTADO D[AE]\s+FAZENDA/, /MES\s*\/?\s*ANO DE REFERENCIA/, /NUMERO IDENTIFICACAO/]) >= 2 && (n === 'DAE' || /TRANSITO ANIMAL|MINEIRO DE AGROPECUARIA/.test(t))) return 'DAE';
  if (n === 'DAE') return null;
  const daGta = conta([/\bPROCEDENCIA\b/, /ESTRATIFICACAO/, /TOTAL DE ANIMAIS/, /FAIXA ETARIA/, /COD\w*\.? ESTABELECIMENTO/, /\bFINALIDADE\b/, /MINEIRO DE AGROPECUARIA/, /SIDAGRO/, /GTA ELETRONICA/]);
  if (n === 'GTA' && daGta >= 2) return 'GTA';
  return /SIDAGRO|GTA ELETRONICA/.test(t) && /\bPROCEDENCIA\b/.test(t) && daGta >= 4 ? 'GTA' : null;
}
/**
 * (26/11/2026, decisões do dono) Os documentos do produtor rural: a NFA-e (a nota fiscal avulsa eletrônica, que não traz a chave de acesso) em FISCAL\PESSOA FISICA\01. DOCUMENTOS FISCAIS\MM\EMITIDOS
 * (a do carvão, do café e do gado em ESPECÍFICOS\AGRO, como a NF-e; "dd-mm-aaaa - NFA-e nnnnnn - PRODUTOR.pdf"); o DAE da GTA em FISCAL\PESSOA FISICA\03. DAE; a GTA (guia de trânsito animal), a GCA (guia
 * de controle ambiental do carvão, IEF) e o ITR (recibo e declaração) em SOCIETÁRIO\RURAL\<GTA|GCA|ITR>\ANO, nome original. O cliente: o produtor pelo CPF/CNPJ (e a fazenda escrita), mesmo inativo.
 */
function documentoRural(entrada, u, bruto, ctx, ev, porHash) {
  const topo = u.slice(0, 1500);
  const nfa = /DOCUMENTO AUXILIAR DA NOTA FISCAL\s*\n?\s*AVULSA ELETRONICA/.test(topo);
  const gtaPeloTitulo = !nfa && /GUIA DE TRANSITO ANIMAL \(GTA\)/.test(u.slice(0, 800));
  const gca = /GUIA DE CONTROLE AMBIENTAL \(GCA\)/.test(u.slice(0, 800));
  const itr = /IMPOSTO SOBRE A PROPRIEDADE TERRITORIAL RURAL/.test(u.slice(0, 800)) && /\bEXERCICIO\b/.test(u.slice(0, 1500));
  const daePeloTitulo = /DOCUMENTO DE ARRECADACAO ESTADUAL/.test(u.slice(0, 800)) && /GUIA DE TRANSITO ANIMAL|INSTITUTO MINEIRO DE AGROPECUARIA/.test(u);
  // (22/12/2026) a digitalizada com o título mal lido: pelos sinais do formulário
  const sinais = nfa || gtaPeloTitulo || gca || itr || daePeloTitulo ? null : papelDaGta(entrada, u);
  const gta = gtaPeloTitulo || sinais === 'GTA', daeGta = daePeloTitulo || sinais === 'DAE';
  if (!nfa && !gta && !gca && !itr && !daeGta) return null;
  const cad = ctx.cadastro, rel = entrada.rel || entrada.nome || '';
  const tipo = nfa ? 'NFA-e PDF' : daeGta ? 'DAE' : gta ? 'GTA' : gca ? 'GCA' : 'ITR';
  const base = { tipo, setor: nfa || daeGta ? 'FISCAL' : 'FOLHA_SOCIETARIO', decisaoDoDono: true, fonte: 'documento do produtor rural (decisão do dono, 26/11/2026)' };
  let cli = null, ordem = 0, pelaPasta = false;
  if (porHash) cli = porHash;
  else {
    const p = produtorDoDocumento(bruto, cad);
    if (p && p.ambiguos) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, candidatos: p.ambiguos, evidencias: ev.concat('o CPF do produtor é de ' + p.ambiguos.length + ' códigos (' + p.ambiguos.join(', ') + ') e o documento não diz qual fazenda') });
    if (p) { cli = p.cliente; ordem = p.ordem; }
    else { const nomes = clientesPeloNomeNoTexto(bruto.slice(0, 3000), cad).filter(c => (cad.porCod.get(c) || {}).regime !== 'DOMESTICA'); if (nomes.length === 1) cli = nomes[0]; }
    // (22/12/2026) a GTA e a taxa digitalizadas: a leitura pode perder o CPF da procedência e achar só o do destino. Na pasta do produtor, o cliente tem de ser ele; sem CPF lido, é ele
    if (gta || daeGta) {
      const dono = produtorDaPasta(rel, bruto, cad), meu = dono && cad.porCod.get(dono.cliente);
      if (meu && cli == null) { cli = meu.codigo; pelaPasta = true; }
      else if (meu && sinais && String((cad.porCod.get(cli) || {}).doc || '').slice(0, 9) !== String(meu.doc || '').slice(0, 9)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', ficaNi: true, confianca: 0.4, candidatos: [meu.codigo, cli], evidencias: ev.concat('a pasta é do produtor ' + meu.codigo + ' e o CPF/CNPJ lido na imagem é do ' + cli) });
    }
  }
  if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('o produtor do documento não é cliente do cadastro (o CPF/CNPJ escrito não bate com nenhum)') });
  ev.push('documento do produtor rural (' + tipo + '): o cliente ' + cli + (pelaPasta ? ' pelo nome da pasta do produtor' : ' pelo CPF/CNPJ escrito no documento') + ' (decisão do dono, 26/11/2026)');
  const datas = [...bruto.matchAll(/\b(\d{2})\/(\d{2})\/(20\d{2}|19\d{2})\b/g)].map(m => ({ dia: +m[1], mes: +m[2], ano: +m[3] })).filter(x => x.mes >= 1 && x.mes <= 12 && x.dia >= 1 && x.dia <= 31);
  const pasta = anoDaPasta(rel);
  if (nfa) {
    const d0 = datas[0];
    const num = (/NFA-E\s*\n\s*(\d{3}\.\d{3}\.\d{3})/.exec(u) || [])[1];
    if (!d0 || !num) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o número ou a data da NFA-e não foram lidos') });
    const lado = ordem === 0 ? 'EMITIDOS' : 'RECEBIDOS';
    const agro = /CARVAO VEGETAL|\bCARVAO\b/.test(u) ? 'CARVÃO' : /\bCAFE (EM GRAO|CRU|BENEFICIADO|ARABICA|CONILON)/.test(u) ? 'CAFÉ' : ehGadoVivo(u) ? 'GADO' : null;
    const nome = (cad.porCod.get(cli) || {}).razao || '';
    const data = String(d0.dia).padStart(2, '0') + '-' + String(d0.mes).padStart(2, '0') + '-' + d0.ano;
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: 'doc', confianca: 0.93, competencia: { mes: d0.mes, ano: d0.ano }, fiscal: ['DOCS', lado].concat(agro ? ['ESPECÍFICOS', 'AGRO', agro] : []),
      nomeFinal: data + ' - NFA-e ' + (+num.replace(/\./g, '')) + ' - ' + nomeNormalizado(nome.replace(/\s+-\s+.*$/, '')) + '.pdf', evidencias: ev.concat('NFA-e ' + num + ': ' + lado + (agro ? '\\ESPECÍFICOS\\AGRO\\' + agro : '')) });
  }
  if (daeGta) {
    const comp = mesDoDaeDaGta(u) || (pasta && pasta.mes ? pasta : null);
    if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o mês de referência do DAE não foi lido') });
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: pelaPasta ? 'pastaConferida' : 'doc', confianca: pelaPasta ? 0.9 : 0.92, competencia: comp, fiscal: ['DAE'], nomeFinal: entrada.nome, evidencias: ev.concat('DAE da guia de trânsito animal (IMA): FISCAL\\PESSOA FISICA\\03. DAE') });
  }
  // GTA, GCA e ITR: SOCIETÁRIO\RURAL\<tipo>\ANO, o ano da emissão (a GTA, a GCA) ou o do exercício (o ITR)
  let ano = null;
  if (itr) { const ex = /\bEXERCICIO\s*:?\s*(20\d{2})/.exec(u); ano = ex ? +ex[1] : null; }
  else { const emi = gta ? dataBr(linhaApos(u, /\bEMISSAO\s*:?/, 40)) : null; ano = emi ? +emi.slice(6) : datas[0] ? datas[0].ano : null; }
  if (!ano) ano = pasta && pasta.ano ? pasta.ano : null;
  if (!ano || !anoOk(ano)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('o ano do documento não foi lido') });
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: pelaPasta ? 'pastaConferida' : 'doc', confianca: pelaPasta ? 0.9 : 0.92, competencia: { ano }, caminho: ['SOCIETÁRIO', 'RURAL', tipo, String(ano)], nomeFinal: entrada.nome, evidencias: ev.concat(tipo + ': SOCIETÁRIO\\RURAL\\' + tipo + '\\' + ano + ' (decisão do dono, 26/11/2026)') });
}
/** O produtor pelo nome da pasta dele ("…\PRODUTOR RURAL\<NOME>\…"), igual ao nome do cadastro antes do " - ": → { cliente } | { ambiguos } | null. */
function produtorDaPasta(rel, texto, cad) {
  const partes = partesDoCaminho(rel).slice(0, -1);
  const i = partes.findIndex(p => norm(p).trim() === 'PRODUTOR RURAL');
  if (i < 0 || !partes[i + 1]) return null;
  const alvo = textoDeNome(partes[i + 1]).trim();
  if (alvo.split(' ').length < 2) return null;
  let cand = [...cad.porCod.values()].filter(c => c.regime !== 'DOMESTICA' && !/DOMESTICA/.test(norm(c.razao || '')) && [c.razao].concat(c.outrosNomes || []).filter(Boolean).some(n => textoDeNome(String(n).replace(/\s+-\s+.*$/, '')).trim() === alvo));
  const ativos = cand.filter(c => c.ativo !== false); if (ativos.length) cand = ativos;
  if (cand.length > 1) {
    // a fazenda escrita nas pastas ou no documento; sem ela, o código cadastrado com o CPF (decisão do dono, 22/12/2026)
    const onde = textoDeNome(partes.slice(i + 2).join(' ') + ' ' + texto);
    const pela = cand.filter(c => { const f = textoDeNome(norm(String(c.razao || '').replace(/^.*\s-\s/, '')).replace(/^(FAZENDA|FAZ\.?|SITIO|CHACARA)\s+/, '')).trim(); return f.length >= 4 && f !== alvo && !/^FAZENDA$/.test(f) && onde.includes(' ' + f + ' '); });
    const comCpf = cand.filter(c => String(c.doc || '').length === 11);
    if (pela.length === 1) cand = pela;
    else if (comCpf.length === 1) cand = comCpf;
  }
  return !cand.length ? null : cand.length === 1 ? { cliente: cand[0].codigo } : { ambiguos: cand.map(c => c.codigo) };
}
/**
 * (28/12/2026, decisão do dono: "Criar uma pasta") o produtor rural que não está no Cadastro: os papéis da pasta dele saem de NÃO IDENTIFICADOS para
 * G:\\Meu Drive\\PRODUTORES SEM CADASTRO\\<NOME>\\<as mesmas subpastas de origem>, com o nome original. Quem for cadastrado depois volta sozinho à regra normal.
 * Fica para uma pessoa: o nome igual ou parecido com o de um cliente (até inativo), o papel com o CPF/CNPJ de um cliente, o que já tem cliente e o que fica por decisão.
 */
const PASTA_SEM_CADASTRO = 'PRODUTORES SEM CADASTRO';
function distancia(a, b) {
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const l = [i]; for (let j = 1; j <= b.length; j++) l[j] = Math.min(ant[j] + 1, l[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = l; }
  return ant[b.length];
}
function produtorSemCadastro(entrada, ctx, d) {
  // o protocolo de NFA, o requerimento de GTA e a ficha sanitária em que papelRural já viu que o produtor não é cliente vão, mesmo citando um (o destinatário): decisão do dono, 28/12/2026
  const visto = !!(d && d.produtorNaoECliente);
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || (d.ficaNi && !visto) || d.contaAmbigua || d.cliente != null || (entrada.ocr && entrada.ocr.erro)) return null;
  const partes = partesDoCaminho(entrada.rel || ''), i = partes.findIndex(p => norm(p).trim() === 'PRODUTOR RURAL');
  if (i < 0 || partes.length < i + 3) return null;
  const palavras = s => norm(String(s || '')).replace(/\s+-\s+.*$/, '').split(/[^A-Z]+/).filter(Boolean);
  const nome = String(partes[i + 1]).replace(/\s+-\s+.*$/, '').trim(), w = palavras(nome);
  // só nome de gente, com sobrenome: "FAZENDA COMADANTE", "AURORA" e a pasta de um mês não dizem quem é o produtor
  if (w.filter(x => x.length > 2).length < 2 || /\d/.test(nome) || /^(FAZENDA|FAZ|SITIO|CHACARA|NOTAS?|DOCUMENTOS?|GTAS?|PRODUTOR)$/.test(w[0])) return null;
  const junto = w.join(''), fortes = w.filter(x => x.length > 2);
  for (const c of ctx.cadastro.porCod.values()) for (const r of [c.razao, c.fantasia].concat(c.outrosNomes || [])) {
    const q = palavras(r), qf = q.filter(x => x.length > 2);
    if (qf.length < 2) continue;
    if ((qf[0] === fortes[0] && qf[1] === fortes[1]) || (Math.abs(q.join('').length - junto.length) <= 2 && distancia(q.join(''), junto) <= 2)) return null;
  }
  const bruto = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || entrada.txt || '');
  if (!visto && documentosDoTexto(bruto).some(y => !ESCRITORIO.has(y.doc) && clientesDoDoc(y.doc, ctx.cadastro).length)) return null;
  const limpa = p => String(p).replace(/[<>:"/|?*]/g, ' ').replace(/[. ]+$/, '').trim();
  const sub = [nome].concat(partes.slice(i + 2, -1)).map(limpa).filter(Boolean);
  return { acao: 'ARQUIVAR', foraDoCadastro: true, cliente: null, comoCliente: 'semCadastro', confianca: 0.9, tipo: 'PRODUTOR SEM CADASTRO', setor: null, pastaCliente: PASTA_SEM_CADASTRO + '\\' + sub[0], destinoRelativo: sub.join('\\'),
    nomeOriginal: entrada.nome, nomeFinal: nomeSeguro(entrada.nome), ocr: entrada.ocr || null, fonte: 'produtor rural sem cadastro (28/12/2026)',
    evidencias: ['o produtor "' + nome + '" (pasta de origem) não está no Cadastro: ' + PASTA_SEM_CADASTRO + ' (decisão do dono, 28/12/2026)'] };
}
/**
 * Entre os candidatos do documento, o da pasta do produtor (produtorDaPasta). Pelo CPF/CNPJ, só quando todos são o mesmo CPF: o CPF do produtor e o CNPJ da empresa dele no mesmo
 * documento são duas partes, e continuam para uma pessoa. Pelo nome, só quando todos os candidatos têm o nome do produtor.
 */
function candidatoDaPastaDoProdutor(candidatos, rel, texto, cad, peloDoc) {
  const p = produtorDaPasta(rel || '', texto, cad);
  if (!p || p.cliente == null || !candidatos.includes(p.cliente)) return null;
  const meu = cad.porCod.get(p.cliente), nome = textoDeNome(String(meu.razao || '').replace(/\s+-\s+.*$/, '')).trim();
  const mesmo = c => peloDoc ? !!c.doc && !!meu.doc && String(c.doc).slice(0, 9) === String(meu.doc).slice(0, 9) : (textoDeNome(c.razao || '').trim() + ' ').startsWith(nome + ' ');
  return candidatos.every(x => mesmo(cad.porCod.get(x) || {})) ? p.cliente : null;
}
/**
 * (22/12/2026, decisões do dono) os papéis do produtor rural que não tinham tipo: o protocolo do requerimento de NFA (SIARE), o requerimento de GTA (IMA) e a ficha sanitária (IMA) em
 * SOCIETÁRIO\RURAL\<PROTOCOLO NFA|GTA|FICHA SANITÁRIA>\ANO, nome original. O protocolo não traz o produtor: vale a pasta com o nome dele. No requerimento, o produtor é o de ORIGEM (quem
 * assina é o escritório; o destinatário pode ser outro cliente). O produtor com vários códigos e sem a fazenda escrita: o código do CPF; sem ele, NÃO IDENTIFICADOS.
 */
function papelRural(entrada, u, bruto, ctx, ev, porHash) {
  const topo = u.slice(0, 1200);
  const tipo = /CONFIRMACAO DE REQUERIMENTO DE NFA/.test(topo) ? 'PROTOCOLO NFA' : /REQUERIMENTO PARA EMISSAO DE GUIA DE TRANSITO ANIMAL/.test(topo) || papelDaGta(entrada, u) === 'REQUERIMENTO' ? 'GTA' : /FICHA SANITARIA ANIMAL/.test(topo) ? 'FICHA SANITÁRIA' : null;
  if (!tipo) return null;
  const cad = ctx.cadastro, rel = entrada.rel || entrada.nome || '';
  const base = { tipo: tipo === 'GTA' ? 'GTA' : tipo, setor: 'FOLHA_SOCIETARIO', decisaoDoDono: true, fonte: 'papel do produtor rural (decisão do dono, 22/12/2026)' };
  let texto = bruto;
  if (tipo === 'GTA') { const m = /PRODUTOR\s+DE\s+ORIGEM([\s\S]*?)DESTINAT[ÁA]RIO/i.exec(bruto); texto = m ? m[1] : ''; }
  // a ficha do IMA escreve o CPF sem pontuação ("CGC/CPF:\n36857858691"): entra como "Número Identificação", que produtorDoDocumento já lê
  if (tipo === 'FICHA SANITÁRIA') { const soltos = [...bruto.matchAll(/(?<!\d)(\d{11})(?!\d)/g)].map(m => m[1]).filter(cpfValido); texto += soltos.map(d => '\nNUMERO IDENTIFICACAO ' + d).join(''); }
  let p = porHash ? { cliente: porHash } : tipo === 'PROTOCOLO NFA' ? null : produtorDoDocumento(texto, cad);
  let como = porHash ? 'hash' : 'doc';
  if (!p) { p = produtorDaPasta(rel, tipo === 'PROTOCOLO NFA' ? '' : texto, cad); como = 'pastaConferida'; }
  if (!p) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', ficaNi: true, produtorNaoECliente: true, confianca: 0.3, evidencias: ev.concat('o produtor não é cliente do cadastro (nem o CPF do documento nem o nome da pasta batem com um)') });
  if (p.ambiguos) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', ficaNi: true, confianca: 0.4, candidatos: p.ambiguos, evidencias: ev.concat('o produtor tem ' + p.ambiguos.length + ' códigos (' + p.ambiguos.join(', ') + '), o papel não diz a fazenda e nenhum deles é o único com o CPF') });
  const data = [...(tipo === 'PROTOCOLO NFA' ? topo : tipo === 'GTA' ? u.slice(Math.max(0, u.search(/\bLOCAL:/))) : topo).matchAll(/(?<!\d)\d{2}\/\d{2}\/(20\d{2})(?!\d)/g)].map(m => +m[1]).find(a => anoOk(a) && anoJaChegou(a));
  const ano = data || (anoDaPasta(rel) || {}).ano;
  if (!ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', ficaNi: true, confianca: 0.5, cliente: p.cliente, evidencias: ev.concat('o ano do papel não foi lido') });
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: p.cliente, comoCliente: como, confianca: como === 'doc' ? 0.92 : 0.9, competencia: { ano }, caminho: ['SOCIETÁRIO', 'RURAL', tipo, String(ano)], nomeFinal: entrada.nome,
    evidencias: ev.concat('papel do produtor rural: o cliente ' + p.cliente + (como === 'doc' ? ' pelo CPF/CNPJ do documento' : ' pelo nome da pasta do produtor') + '; SOCIETÁRIO\\RURAL\\' + tipo + '\\' + ano + ' (decisão do dono, 22/12/2026)') });
}
/**
 * (22/12/2026, os NÃO IDENTIFICADOS do produtor rural) o boleto digitalizado junto do comprovante do BB ("Boleto-Comp NF 43.754.pdf"): o boleto escaneado raramente deixa ler o
 * beneficiário, mas o comprovante de pagamento de títulos o imprime. PAGAMENTOS DE FORNECEDORES\ANO\MÊS\<BENEFICIÁRIO>, nome original, como todo comprovante de fornecedor. O cliente:
 * o CPF/CNPJ do pagador no documento (e a fazenda escrita). Falta o cliente, o beneficiário ou o mês: null, e segue pelas regras de antes.
 */
function boletoComComprovante(entrada, u, bruto, ctx, ev, porHash) {
  if (!/^BOLETO\s*-?\s*COMP\b/.test(norm(entrada.nome))) return null;
  const i = u.search(/COMPROVANTE DE PAGAMENTO DE TITULOS?/);
  if (i < 0) return null;
  const comprovante = u.slice(i);
  const pg = porHash ? { cliente: porHash } : produtorDoDocumento(bruto, ctx.cadastro);
  if (!pg || pg.cliente == null) return null;
  const benef = beneficiarioDoComprovante(comprovante);
  const cli = ctx.cadastro.porCod.get(pg.cliente) || {};
  if (!benef || norm(cli.razao || '').startsWith(norm(benef).slice(0, 20))) return null;
  // o comprovante do BB traz os rótulos juntos e as datas depois, na mesma ordem: o vencimento e o pagamento. A data longe do mês da pasta é leitura errada: vale a pasta
  const rel = entrada.rel || '';
  const pasta = (r => (r && r.mes ? r : null))(anoDaPasta(rel) || competenciaDaPasta(rel));
  const juntas = /DATA DE VENCIMENTO\s*DATA DO PAGAMENTO[^0-9]{0,120}(?:[\d.]+\s+)?\d{2}\/\d{2}\/20\d{2}\s+(\d{2}\/\d{2}\/20\d{2})/.exec(comprovante);
  const data = juntas ? dataBr(juntas[1]) : dataDoPagamento(comprovante);
  let comp = data ? { mes: +data.slice(3, 5), ano: +data.slice(6) } : null;
  if (pasta && (!comp || Math.abs(comp.ano * 12 + comp.mes - pasta.ano * 12 - pasta.mes) > 1)) comp = { mes: pasta.mes, ano: pasta.ano };
  if (!comp) return null;
  ev.push('boleto com o comprovante de pagamento: o fornecedor ' + benef + ' pelo beneficiário do comprovante, o cliente ' + pg.cliente + ' pelo CPF/CNPJ do documento, o mês ' + mesAno(comp) + (data && comp.mes === +data.slice(3, 5) ? ' do pagamento' : ' da pasta de origem') + ' (22/12/2026)');
  return { acao: 'ARQUIVAR', tipo: 'FATURA FORNECEDOR', setor: 'CONTABIL', fonte: '04 (Pagamentos de Fornecedores)', cliente: pg.cliente, comoCliente: porHash ? 'hash' : 'doc', clienteNoConteudo: true, confianca: 0.93, competencia: comp,
    caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), benef], nomeFinal: entrada.nome, evidencias: ev };
}
function decidirPdf(entrada, ctx, ev, porHash) {
  const paginas = Array.isArray(entrada.texto) ? entrada.texto : [String(entrada.texto || '')];
  const bruto = paginas.slice(0, 3).join('\n');
  const u = norm(bruto);
  // (25/11/2026, decisões do dono) o extrato do Aegro (EXTRATOS do mês, pela conta) e os pagamentos da Solides e de seguro (PAGAMENTOS DE FORNECEDORES)
  { const ag = relatorioAegro(u, entrada.nome); if (ag) return decidirAegro(ag, entrada, ctx, ev); }
  { const pd = pagamentoDoDono(entrada, u, bruto, ctx, ev, porHash); if (pd) return pd; }
  { const ct = contratoEntreClientes(entrada, u, bruto, ctx, ev); if (ct) return ct; }
  { const ga = guiaAmbientalPaga(entrada, u, bruto, ctx, ev, porHash); if (ga) return ga; }
  { const gm = guiaDeMultaDeTransito(entrada, u, bruto, ctx, ev, porHash); if (gm) return gm; }
  { const cr = crlvDigital(entrada, u, bruto, ctx, ev, porHash); if (cr) return cr; }
  { const dr = documentoRural(entrada, u, bruto, ctx, ev, porHash); if (dr) return dr; }
  { const pr = papelRural(entrada, u, bruto, ctx, ev, porHash); if (pr) return pr; }
  { const bc = boletoComComprovante(entrada, u, bruto, ctx, ev, porHash); if (bc) return bc; }
  // 27/10/2026 (Vitor): o pagamento de fornecedor vale pelo nome e pela pasta de origem, mesmo sem texto (escaneado)
  // o pró-labore (Vitor, 27/10/2026): DEPARTAMENTO PESSOAL\MM\PRÓ-LABORE\, nome original — antes do pagamento de fornecedor
  // (26/11/2026, decisão do dono) o comprovante do banco do pagamento do pró-labore ("05-10 TRANSF. BB PARA CEF VITOR - PRÓ-LABORE.pdf", o "Comprovante Pix" do SISBB) é comprovante
  // de banco (EXTRATOS\…\COMPROVANTES\<BANCO>, como os outros do mesmo zip), não o recibo do DP: o recibo ("RECIBO DE PRÓ-LABORE / LUCRO") continua em DEPARTAMENTO PESSOAL
  const comprovanteDoBanco = REGRAS_PDF.find(x => x.tipo === 'COMPROVANTE').re.test(u) && !/\bRECIBO DE PRO-?\s?LABORE\b/.test(u);
  if (!comprovanteDoBanco && /\bPRO\s?-?\s?LABORE|PROLABORE/.test(norm(entrada.nome))) {
    // (Vitor, 05/11/2026) o pró-labore da Denise e da Dilma (sócias do grupo), que vem no movimento da 3M, da SPIROU e da FAST sem o CNPJ no conteúdo: na
    // 413 BRAZILIAN FORESTRY (a matriz do grupo), seja qual for o zip
    const socia = /\b(DENISE|DILMA)\b/.exec(norm(entrada.nome));
    const doc = socia ? unico(documentosDoTexto(bruto).filter(x => !ESCRITORIO.has(x.doc)).flatMap(x => clientesDoDoc(x.doc, ctx.cadastro))) : null;
    // (25/11/2026) o recibo de pró-labore sem o mês no nome ("RECIBO PRÓ-LABORE 1.780 transf. para a conta Cef …"): a "Referência: 09/2026" do recibo
    const pl = { tipo: 'PRO-LABORE', setor: 'FOLHA_SOCIETARIO', mes: true, caminho: comp => ['DEPARTAMENTO PESSOAL', dois(comp.mes), 'PRÓ-LABORE'],
      doTexto: t => { const m = /RECIBO DE PRO-?\s?LABORE[\s\S]{0,300}?REFERENCIA\s*:?\s*\n?\s*(0[1-9]|1[0-2])\/(20\d{2})(?!\d)/.exec(t) || /REFERENCIA\s*:?\s*\n?\s*(0[1-9]|1[0-2])\/(20\d{2})(?!\d)[\s\S]{0,300}?RECIBO DE PRO-?\s?LABORE/.exec(t); return m && anoOk(+m[2]) ? { mes: +m[1], ano: +m[2] } : null; } };
    if (socia && doc == null && !porHash && ctx.cadastro.porCod.has(PRO_LABORE_DO_GRUPO)) { ev.push('pró-labore da ' + socia[1] + ': na ' + PRO_LABORE_DO_GRUPO + ' BRAZILIAN FORESTRY, a matriz do grupo (Vitor, 05/11/2026)'); return decidirSimples(entrada, u, bruto, ctx, ev, PRO_LABORE_DO_GRUPO, pl); }
    return decidirSimples(entrada, u, bruto, ctx, ev, porHash, pl);
  }
  // a declaração municipal do ISS (DEISS de Montes Claros, DES de BH; Vitor, 27/10/2026): <regime>\DAM\DECLARAÇÕES\, nome original
  if (/\bDEISS\b|\bDES\s*-?\s*BH\b/.test(norm(entrada.rel || entrada.nome))) return decidirSimples(entrada, u, bruto, ctx, ev, porHash, { tipo: 'DECLARACAO ISS', setor: 'FISCAL', mes: true, fiscal: ['DAM', 'DECLARAÇÕES'] });
  // a declaração de inventário (Vitor, 27/10/2026): CONTÁBIL\PAPÉIS DE TRABALHO\ANO\, nome original
  // (28/10/2026) o inventário pelo nome ("Inventario 31.12.2023-1-5..pdf"; Vitor, 27/10/2026: inventário/balanço → PAPÉIS DE TRABALHO)
  // (01/11/2026) o nome com a data grudada ("INVENTÁRIO20220127.pdf": o "\b" não separava o O do 2) e a declaração escaneada (o título "DECLARAÇÃO DE
  // INVENTÁRIO" no texto do OCR): o ano é o da data do inventário escrita ("inventariado em 31/12/2021"), senão o da data grudada no nome
  if (/DECLARA[CÇ][AÃ]O DE INVENT[AÁ]RIO|^INVENT[AÁ]RIO(?![A-Z])/.test(norm(entrada.nome)) || /^[\s\S]{0,120}DECLARACAO DE INVENTARIO\b/.test(u)) {
    const inv = /INVENTARIAD[OA] EM\s*:?\s*\d{2}\/\d{2}\/(20\d{2})/.exec(u) || /^INVENT[AÁ]RIO\s*-?\s*(20\d{2})[01]\d[0-3]\d(?!\d)/.exec(norm(entrada.nome));
    return decidirSimples(entrada, u, bruto, ctx, ev, porHash, { tipo: 'PAPEL DE TRABALHO', setor: 'CONTABIL', mes: false, ano: inv && anoOk(+inv[1]) ? +inv[1] : null, caminho: comp => ['CONTÁBIL', 'PAPÉIS DE TRABALHO', String(comp.ano)] });
  }
  // (Vitor, 01/11/2026, decisão 15) a carta de inventário/balanço do escritório ("Carta de Inventário 2024.pdf", "CARTA DE BALANÇO / À empresa: …"): PAPÉIS DE TRABALHO\ANO
  if (/^CARTA DE (INVENTARIO|BALANCO)\b/.test(norm(entrada.nome)) || /^[\s\S]{0,400}\bCARTA DE BALANCO\b[\s\S]{0,40}A EMPRESA/.test(u)) {
    return decidirSimples(entrada, u, bruto, ctx, ev, porHash, { tipo: 'PAPEL DE TRABALHO', setor: 'CONTABIL', mes: false, caminho: comp => ['CONTÁBIL', 'PAPÉIS DE TRABALHO', String(comp.ano)] });
  }
  // (25/11/2026) a guia DAE da PARCELA de multa ambiental ("BOLETO - MULTA R$ 406,95.pdf", "DAE : 2/30", na pasta de pagamentos) não é pagamento de fornecedor:
  // segue a regra do DAE (08. PARCELAMENTOS, Vitor, 30/10/2026)
  const parcelaAmbiental = /DOCUMENTO DE ARRECADACAO ESTADUAL/.test(u.slice(0, 600)) && ORGAO_AMBIENTAL.test(u) && /\bDAE\s*:?\s*\d+\s*\/\s*(?:[2-9]|\d{2,})\b/.test(u);
  const pg = entrada.semPagamento || parcelaAmbiental ? null : pagamentoDeFornecedor(entrada);
  // (Vitor, 01/11/2026, decisão 6) a NFS-e de honorários da Nilma achada numa pasta de pagamentos ("NFSE 2505 NILMA CONTADOR SPIROU R$400,00.pdf"): vai como NFS-e (a 284 e a
  // cópia no tomador, como decidido em 28/10); só quando a NFS-e não se resolve pelo conteúdo, o caminho de sempre do pagamento
  if (pg && /^NFS-?E\b/.test(norm(entrada.nome)) && /\bNILMA\b/.test(norm(entrada.nome))) {
    const dn = decidirPdf(Object.assign({}, entrada, { semPagamento: true }), ctx, ev.slice(), porHash);
    // conferido até o fim (o destino, o ano, a confiança do OCR) numa cópia: se a NFS-e não chega a ARQUIVAR, fica o pagamento (o que já saía continua saindo)
    const fecha = dn && dn.acao === 'ARQUIVAR' ? finalizar(JSON.parse(JSON.stringify(Object.assign({ evidencias: [], nomeOriginal: entrada.nome, ocr: entrada.ocr || null, anoPista: anoDaPasta(entrada.rel || '') || competenciaDaPasta(entrada.rel || '') }, dn))), ctx) : null;
    if (fecha && fecha.acao === 'ARQUIVAR') return dn;
    // na pasta que só passou a valer como de pagamentos em 01/11/2026 ("Pagamento e NFS" da 446) não há o que preservar: a NFS-e de honorários não vira pagamento
    const pastasPg = partesDoCaminho(entrada.rel || entrada.nome).slice(0, -1).map(p => norm(p).replace(/[^A-Z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim());
    if (!pastasPg.some(p => /\b(COMPROVANTES|PAGTOS|NFS E BOLETOS)\b/.test(p))) return Object.assign({ acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, tipo: 'NFS-e PDF', setor: 'FISCAL' }, dn && dn.acao === 'NAO_IDENTIFICADO' ? { motivo: dn.motivo || 'VOCABULARIO_AUSENTE', cliente: dn.cliente } : {}, { evidencias: ev.concat('NFS-e de honorários da Nilma: vai como NFS-e (a 284 e o tomador; Vitor, 01/11/2026), e a nota não foi lida: fica para resolver') });
  }
  // a nota sem data no nome cujo XML da chave está arquivado continua ao lado do XML (o 2º lote do Vitor)
  if (pg && pg.semData) { const ev2 = ev.slice(); const px = pdfPeloXmlDaChave(entrada, u, ctx, ev2); if (px) return Object.assign({ evidencias: ev2 }, px); }
  if (pg) return decidirFornecedor(pg, entrada, u, bruto, ctx, ev, porHash);
  // o recibo do cartório e a guia DAJE (Vitor, 29/10/2026): pagamento a fornecedor, na pasta CARTORIO do mês
  const pgCartorio = pagamentoDeCartorio(entrada, u);
  if (pgCartorio) return decidirFornecedor(pgCartorio, entrada, u, bruto, ctx, ev, porHash);
  if (u.replace(/\s/g, '').length < 40) return { acao: 'NAO_IDENTIFICADO', motivo: 'CONTEUDO_SEM_TEXTO', confianca: 0, tipo: 'PDF', evidencias: ev.concat('PDF sem camada de texto (escaneado): sem OCR, o robô não lê; a rotina antiga lia a imagem (Dicionário §12)'), cliente: porHash || null };
  // Santander: título, competência e titular costumam estar na página 2 (Dicionário §6.1.2) — já está em `bruto`
  // a DRE pelo título do conteúdo (28/10/2026: a "572DRE.2025-01.pdf" lida como aplicação pela linha dos rendimentos)
  let regra = /^[\s\S]{0,800}DEMONSTRACAO D[OE]S? RESULTADOS? DO EXERCICIO/.test(u) && !/^[\s\S]{0,300}(EXTRATO|COMPROVANTE)/.test(u) ? REGRAS_PDF.find(r => r.tipo === 'BALANCETE') : REGRAS_PDF.find(r => r.re.test(u));
  // (07/11/2026, os NÃO IDENTIFICADOS) a DRE do livro com o título curto ("Demonstração do Resultado", com Empresa/CNPJ/Folha/NIRE no cabeçalho: "408DRE2025-assinado.pdf",
  // "413DRE2025 - Assinatura.pdf") era lida como EXTRATO pelas colunas "Saldo Atual / Saldo Anterior" (e parava em BANCO_AUSENTE): o livro contábil vale antes do extrato
  if (regra && regra.tipo === 'EXTRATO' && ehLivroContabil(u) && /^[\s\S]{0,800}DEMONSTRACAO D[OE]S? RESULTADOS?\b/.test(u) && !/^[\s\S]{0,300}(EXTRATO|COMPROVANTE)/.test(u)) regra = REGRAS_PDF.find(r => r.tipo === 'BALANCETE');
  // a inscrição estadual pelo nome do arquivo ("Inscrição Estadual Brazilian IE 35612260253.pdf"), quando o conteúdo não diz outro tipo
  if (!regra && /INSCRI[CÇ][AÃ]O ESTADUAL|\bINSC\.? ESTADUAL\b/i.test(norm(entrada.nome))) regra = REGRAS_PDF.find(r => r.tipo === 'INSCRICAO ESTADUAL');
  // a provisão anual de impostos do sistema do escritório ("358Prov2025.pdf", "524 Prov. imposto 2025.pdf"): 04, papel de trabalho
  // anual em REGISTRO DE LIVROS\(001) [ANO]\ junto do balancete, nome original (27/10/2026: 23 em NÃO IDENTIFICADOS)
  // (28/10/2026) também "413ProvisãodeImposto2025.pdf" e "506-Prov. Imposto 2025.pdf" (o traço e a palavra inteira)
  if (!regra && /^\d{0,4}\s*-?\s*PROV(?:\.|ISAO)?\s*(?:DE\s*)?(IMPOSTOS?)?\s*20\d{2}\b/.test(norm(entrada.nome).replace(/\.[A-Z]{3,4}$/, ''))) regra = REGRAS_PDF.find(r => r.tipo === 'BALANCETE');
  // a DRE ("292DRE03.2025.pdf", "DRE _2025.pdf"; Vitor, 27/10/2026): REGISTRO DE LIVROS\(001) ANO\, como o balancete, nome original
  if (!regra && (/(?:^|[^A-Z])DRE(?:[^A-Z]|$)/.test(norm(entrada.nome)) || /DEMONSTRA[CÇ]AO D[OE]S? RESULTADOS? DO EXERCICIO/.test(u.slice(0, 800)))) regra = REGRAS_PDF.find(r => r.tipo === 'BALANCETE');
  // o livro e o demonstrativo contábil (29/10/2026, Vitor: "nos livros tem literalmente o nome e CNPJ"): o cabeçalho traz a razão social, o CNPJ, o NIRE e o período
  if (!regra && ehLivroContabil(u)) regra = REGRAS_PDF.find(r => r.tipo === 'BALANCETE');
  // (01/11/2026) o protocolo de entrega do Sintegra ("SINTEGRA / Sistema Integrado de Informações…", "Protocolo Sintegra", o período de referência)
  if (!regra && /^\s*SINTEGRA\s*\n\s*SISTEMA INTEGRADO DE INFORMACOES[\s\S]{0,400}PROTOCOLO SINTEGRA/.test(u)) return decidirProtocoloSintegra(entrada, u, ctx, ev, porHash);
  if (!regra) {
    const c = clienteDoPdf(u, bruto, entrada, ctx, ev, { tipo: '?' }, {});
    return { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', confianca: 0.3, tipo: 'PDF', cliente: c.cliente || porHash || null, evidencias: ev.concat('nenhum título conhecido no cabeçalho') };
  }
  ev.push('título: ' + regra.tipo + ' (' + regra.fonte + ')');
  const campos = regra.campos(u) || {};
  if (campos.modeloChaveDeAcesso) return decidirCancelamentoModeloChave(entrada, campos, u, ctx, ev, porHash);
  // PDF com vários documentos: a rotina antiga separava (02-SEPARADOR). Aqui não se corta: se cada página traz outro
  // contribuinte ou outro período de guia, o arquivo fica na origem como PDF composto (Dicionário §4.1).
  if (paginas.length > 1 && ['DAS', 'DARF', 'DAE', 'DAM', 'FGTS', 'NF-e PDF', 'NFS-e PDF', 'CT-e PDF', 'NFC-e PDF', 'CERTIDAO'].includes(regra.tipo)) {
    // o DARF "Diversos" comprido continua na página 2 com o mesmo título e só as linhas (os vencimentos dos atrasados): não é outra guia
    const guias = regra.tipo === 'DARF' && darfDePeriodosDiversos(u) ? paginas.filter(p => /PAGAR ESTE DOCUMENTO ATE/.test(norm(p))) : paginas;
    const titulos = guias.filter(p => regra.re.test(norm(p))).length;
    const venc = new Set(guias.map(p => camposDaGuia(norm(p)).vencimento).filter(Boolean));
    // as notas juntas num PDF só (Vitor, 28/10/2026: os "00009250001-BRAZIL E AMORIM SUPERMERCADOS LTDA.pdf" da Fito): ARQUIVAR INTEIRO
    // na pasta das notas do mês (a da 1ª nota: EMITIDOS ou RECEBIDOS), nome original, sem separar as páginas
    if (titulos > 2 && /^(NF-e|NFC-e|CT-e|NFS-e) PDF$/.test(regra.tipo) && !entrada.primeiraDoComposto) {
      const d1 = decidirPdf(Object.assign({}, entrada, { texto: [paginas[0]], primeiraDoComposto: true }), ctx, ev, porHash);
      if (d1 && d1.acao === 'ARQUIVAR') return Object.assign(d1, { nomeFinal: entrada.nome, evidencias: (d1.evidencias || ev).concat(titulos + ' notas num PDF só: arquivado inteiro pela 1ª, nome original (Vitor, 28/10/2026)') });
    }
    if (titulos > 2 || (regra.tipo.startsWith('DA') && venc.size > 1)) return { acao: 'FICA', motivo: 'PDF_COMPOSTO_NAO_SEPARADO', confianca: 0.5, tipo: regra.tipo, setor: regra.setor, evidencias: ev.concat(titulos + ' páginas com o título ' + regra.tipo + ': o robô não separa PDF (02-SEPARADOR)') };
  }
  if (regra.tipo === 'COMPROVANTE' && campos.pareceExtrato) {
    // Dicionário §6.1.1: "Comprovante" com várias transações e saldo é extrato
    const r2 = REGRAS_PDF.find(r => r.tipo === 'EXTRATO');
    ev.push('§6.1.1: título "Comprovante" com saldo corrente → extrato');
    return montarContabil(r2, r2.campos(u), u, bruto, entrada, ctx, ev, porHash);
  }
  if (regra.tipo === 'BOLETO FORNECEDOR') return decidirBoleto(campos, entrada, u, bruto, ctx, ev, porHash);
  if (regra.setor === 'CONTABIL') return montarContabil(regra, campos, u, bruto, entrada, ctx, ev, porHash);
  // o relatório da DEFIS do Alterdata (27/10/2026): o cliente é o do "CNPJ Matriz" (as filiais da declaração vêm depois)
  let doMatriz = null;
  if (!porHash && regra.tipo === 'DEFIS ALTERDATA' && campos.cnpjMatriz) {
    const m = unico(clientesDoDoc(campos.cnpjMatriz, ctx.cadastro));
    if (m == null) return { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, tipo: regra.tipo, setor: regra.setor, evidencias: ev.concat('o CNPJ Matriz ' + campos.cnpjMatriz + ' não é de um cliente só do cadastro') };
    doMatriz = { cliente: m, conf: 0.96, como: 'doc' };
    ev.push('cliente pelo CNPJ Matriz do relatório');
  }
  // a NFS-e emitida pelo escritório (honorários) em PDF (27/10/2026): como o XML (21/10/2026), na pasta do escritório E uma
  // cópia na do tomador (montarNfsePdf); o CNPJ do escritório nunca é o cliente pelo caminho comum
  if (!porHash && regra.tipo === 'NFS-e PDF') {
    const { prestador } = papeisDaNfse(u, documentosDoTexto(bruto));
    if (prestador && ESCRITORIO.has(prestador) && ctx.cadastro.porDoc.has(prestador)) { doMatriz = { cliente: [...ctx.cadastro.porDoc.get(prestador)][0], conf: 0.97, como: 'doc' }; ev.push('NFS-e emitida pelo escritório: na pasta dele e uma cópia na do tomador'); }
  }
  const c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : doMatriz || (regra.tipo === 'RELATORIO DE NOTAS' && clienteDoRelatorio(u, entrada, ctx, ev)) || clienteDoPdf(u, bruto, entrada, ctx, ev, regra, campos);
  // (Vitor, 05/11/2026) o CT-e entre dois clientes (a 408 OURO VERDE emite o frete, a 572 FREEDOM toma): vai para os dois, EMITIDOS no emitente da chave
  // e uma cópia em RECEBIDOS no outro (como a NFS-e de honorários da Nilma). Só com dois candidatos e um deles o emitente da chave
  if (!c.cliente && c.motivo === 'CLIENTE_AMBIGUO' && regra.tipo === 'CT-e PDF' && !c.contaAmbigua && Array.isArray(c.candidatos) && c.candidatos.length === 2 && campos.chave) {
    const emit = campos.chave.slice(6, 20);
    const doEmit = c.candidatos.filter(x => clientesDoDoc(emit, ctx.cadastro).includes(x));
    if (doEmit.length === 1) {
      const outro = c.candidatos.find(x => x !== doEmit[0]);
      const ev2 = ev.concat('CT-e entre dois clientes: EMITIDOS na ' + doEmit[0] + ' (emitente da chave) e uma cópia em RECEBIDOS na ' + outro + ' (Vitor, 05/11/2026)');
      const d2 = montarNotaPdf(regra, campos, u, bruto, { cliente: doEmit[0], comoCliente: 'doc', setor: regra.setor, tipo: regra.tipo, fonte: regra.fonte, nomeArquivo: entrada.nome }, { cliente: doEmit[0], conf: 0.95, como: 'doc' }, ctx, ev2);
      if (d2.acao === 'ARQUIVAR') { d2.copias = [{ cliente: outro, comoCliente: 'doc', fiscal: ['DOCS', 'RECEBIDOS', 'ESPECÍFICOS', 'TRANSPORTES', 'CT-E'] }]; return d2; }
    }
  }
  if (!c.cliente) return { acao: 'NAO_IDENTIFICADO', motivo: c.motivo, confianca: 0.3, tipo: regra.tipo, setor: regra.setor, contaAmbigua: c.contaAmbigua || undefined, candidatos: c.contaAmbigua ? c.candidatos : undefined, evidencias: ev.concat(c.candidatos ? 'candidatos ' + c.candidatos.join(', ') : []) };
  const base = { cliente: c.cliente, comoCliente: c.como, setor: regra.setor, tipo: regra.tipo, fonte: regra.fonte, nomeArquivo: entrada.nome };
  const nomeOrig = entrada.nome;
  switch (regra.tipo) {
    case 'DAS': case 'DARF': case 'DAE': case 'DAM': {
      let comp = campos.competencia || (campos.ano ? { ano: campos.ano } : null);
      // o DARF de períodos "Diversos" (29/12/2026, o dono): o mês do "Pagar este documento até", não o de uma das linhas. A marca
      // periodosDiversos avisa os lotes (DP, Fiscal) e a Área do Cliente: esse mês é só o da pasta, não o da apuração
      if (regra.tipo === 'DARF' && campos.vencimento && darfDePeriodosDiversos(u)) {
        comp = { mes: +campos.vencimento.slice(3, 5), ano: +campos.vencimento.slice(6) };
        base.periodosDiversos = true;
        ev.push('DARF de períodos diversos: o mês do pagamento (29/12/2026)');
      }
      // o parcelamento de DAE e de DAS (Vitor, 29/10/2026): FISCAL\<regime>\PARCELAMENTOS do cliente, nome original, sem exigir o nº da parcela nem a modalidade;
      // o ano é o do vencimento (a raiz do ano), senão o da competência. O DARF de parcelamento (PGFN) continua para conferência
      if (campos.parcelamento && (regra.tipo === 'DAE' || regra.tipo === 'DAS')) {
        const anoP = (campos.vencimento ? +campos.vencimento.slice(6) : 0) || (comp && comp.ano) || null;
        if (!anoP) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('parcelamento sem o vencimento nem a competência: o ano da pasta não é dedutível') });
        ev.push('parcelamento de ' + regra.tipo + ': PARCELAMENTOS do regime, nome original, o ano pelo vencimento (Vitor, 29/10/2026)' + (campos.parcelaAmbiental ? '; a guia da parcela da multa ambiental (DAE n/N) também (Vitor, 30/10/2026)' : ''));
        return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano: anoP }, fiscal: ['PARC'], nomeFinal: nomeOrig });
      }
      if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      if (campos.parcelamento) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'PARCELAMENTO_SEM_REGRA_DETERMINISTICA', confianca: 0.6, evidencias: ev.concat('05d §2: parcelamento precisa de nº da parcela/modalidade; fica para conferência') });
      if (regra.tipo === 'DAS') return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: comp, fiscal: ['DAS'], nomeFinal: mesAno(comp) + '.pdf' });
      if (!campos.tributo) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('tributo da guia não reconhecido (05d §4)') });
      if (!campos.valor || !campos.vencimento) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: !campos.valor ? 'VALOR_AUSENTE' : 'VENCIMENTO_AUSENTE', confianca: 0.5 });
      // o IPVA (lote 8, item 2): SOCIETÁRIO\VEÍCULOS\<placa>, nome original; sem a placa no conteúdo, o modelo pelo nome (pelaPastaENome)
      if (regra.tipo === 'DAE' && campos.tributo === 'IPVA') {
        const pl = /PLACA\s*:?\s*\n?\s*([A-Z]{3})-?(\d[A-Z0-9]\d{2})\b/.exec(u);
        if (!pl) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('a placa do IPVA não foi lida') });
        ev.push('o IPVA em SOCIETÁRIO\\VEÍCULOS (Vitor, 28/10/2026)');
        return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, tipo: 'VEICULO', setor: 'FOLHA_SOCIETARIO', competencia: { ano: comp.ano }, caminho: ['SOCIETÁRIO', 'VEÍCULOS', pl[1] + pl[2]], nomeFinal: nomeOrig });
      }
      if (regra.tipo === 'DAE' && campos.tributo === 'TFAMG') { const mv = +campos.vencimento.slice(3, 5), av = +campos.vencimento.slice(6); ev.push('a TFAMG em PAGAMENTOS DE FORNECEDORES (Vitor, 28/10/2026)'); return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, tipo: 'TAXA TFAMG', setor: 'CONTABIL', competencia: { mes: mv, ano: av }, caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(av), dois(mv), 'TFAMG'], nomeFinal: nomeOrig }); }
      const ma = comp.mes ? mesAno(comp) : String(comp.ano);
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: comp, fiscal: [regra.tipo], nomeFinal: ma + ' - ' + regra.tipo + ' ' + campos.tributo + ' - VALOR ' + campos.valor + ' - VENCIMENTO ' + campos.vencimento + '.pdf' });
    }
    case 'PGDAS-D': {
      // 27/10/2026 (Vitor): FISCAL\SIMPLES NACIONAL\01. DAS\MM-AAAA - PGDAS-D DECLARACAO|RECIBO|EXTRATO.pdf, a competência é o
      // período de apuração (não é declaração anual); o regime é o do cadastro (fora do Simples: o que a árvore faz com o DAS)
      // sem o PA no conteúdo: o do nome do arquivo (o número da declaração "03238183202106001" = CNPJ básico + AAAA + MM +
      // seq; ou "REF. 10.2024", "02-2023")
      if (!campos.competencia) {
        const n = String(nomeOrig || '');
        const m = /(?<!\d)[A-Z\d]{8}(20\d{2})(0[1-9]|1[0-2])\d{3}(?!\d)/.exec(n), r = /(?:REF\.?\s*|\b)(0[1-9]|1[0-2])[.\-\/](20\d{2})\b/i.exec(n);
        if (m) campos.competencia = { mes: +m[2], ano: +m[1] }; else if (r) campos.competencia = { mes: +r[1], ano: +r[2] };
        if (campos.competencia) ev.push('período de apuração pelo nome do arquivo');
      }
      if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('período de apuração do PGDAS-D não lido') });
      let doc = campos.docs.length === 1 ? campos.docs[0] : null;
      if (!doc) { const n = norm(nomeOrig); const pn = campos.docs.filter(x => n.includes(x)); if (pn.length === 1) { doc = pn[0]; ev.push('o nome do arquivo desempata: ' + doc); } }
      if (!doc) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o conteúdo traz ' + campos.docs.join(' e ') + ' do PGDAS-D e o nome do arquivo não desempata') });
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, fiscal: ['DAS'], nomeFinal: mesAno(campos.competencia) + ' - PGDAS-D ' + doc + '.pdf' });
    }
    case 'APURACAO SN SCI': {
      if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('a "Referência" da apuração do SCI não foi lida') });
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, fiscal: ['DAS'], nomeFinal: mesAno(campos.competencia) + ' - APURACAO SN SCI.pdf' });
    }
    case 'DMED': {
      // (07/11/2026) a DMED em PDF: FISCAL\<regime>\DMED\<ano-calendário>, nome original (como o .DEC/.REC); o declarante tem de ser o cliente
      if (!campos.ano || !anoOk(campos.ano)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, evidencias: ev.concat('o ano-calendário da DMED não foi lido') });
      if (campos.exercicio && campos.exercicio !== campos.ano + 1) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, evidencias: ev.concat('DMED com exercício ' + campos.exercicio + ' e ano-calendário ' + campos.ano + ' (o exercício é o ano-calendário + 1)') });
      if (!campos.cnpj || !clientesDoDoc(campos.cnpj, ctx.cadastro).includes(c.cliente)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat(campos.cnpj ? 'o CNPJ do declarante (' + campos.cnpj + ') não é o do cliente ' + c.cliente : 'o CNPJ do declarante da DMED não foi lido') });
      // a pasta de origem, quando é de cliente, tem de ser a do declarante (como no .DEC)
      const subD = clienteDaPasta(entrada.rel || nomeOrig, ctx.cadastro);
      if (subD && subD.codigo !== c.cliente) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('o declarante da DMED é o cliente ' + c.cliente + ', e a pasta de origem é do ' + subD.codigo) });
      const regimeD = (ctx.cadastro.porCod.get(c.cliente) || {}).regime;
      if (!regimeD || !ARVORE[regimeD]) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o cliente ' + c.cliente + ' não tem regime com pasta no cadastro') });
      ev.push('DMED em PDF: declarante ' + campos.cnpj + ', ano-calendário ' + campos.ano + '; FISCAL\\' + regimeD + '\\DMED\\' + campos.ano + ', nome original (07/11/2026)');
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano: campos.ano }, caminho: ['FISCAL', regimeD, 'DMED', String(campos.ano)], nomeFinal: nomeOrig });
    }
    case 'DEFIS ALTERDATA': {
      // 27/10/2026 (Vitor): 14. DEFIS\AAAA - DEFIS ALTERDATA.pdf (AAAA = ano-calendário), na raiz do ano da entrega: o da emissão
      // do relatório, senão o ano-calendário + 1 (ANUAIS); a DEFIS do portal continua "AAAA - DEFIS.pdf"
      if (!campos.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('ano-calendário do relatório não lido') });
      if (campos.anoEmissao && campos.anoEmissao >= campos.ano) ev.push('o ano da entrega pela emissão do relatório (' + campos.anoEmissao + ')');
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, caminho: ['FISCAL', 'SIMPLES NACIONAL', '14. DEFIS'], nomeFinal: campos.ano + ' - DEFIS ALTERDATA.pdf', competencia: { ano: campos.ano } }, campos.anoEmissao ? { anoEntrega: campos.anoEmissao } : {});
    }
    case 'FGTS': {
      if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      // 23/10/2026 (Vitor): <ano>\<cliente>\DEPARTAMENTO PESSOAL\<MM>\FGTS\, como o robô do FGTS grava (era SOCIETÁRIO\IMPOSTOS\FGTS\AAAA)
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, caminho: ['DEPARTAMENTO PESSOAL', dois(campos.competencia.mes), 'FGTS'], nomeFinal: 'FGTS ' + mesAno(campos.competencia) + '.pdf' });
    }
    case 'DIRF': {
      if (!campos.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, fiscal: ['DIRF'], nomeFinal: campos.ano + ' - DIRF.pdf', competencia: { ano: campos.ano } });
    }
    case 'DCTF': {
      // (Vitor, 01/11/2026) FISCAL\<regime>\DCTF\ANO (como a ECF, a pasta da declaração no regime do cliente), "MM-AAAA - RECIBO DCTF.pdf" (ou "MM-AAAA - DCTF.pdf")
      const cli = ctx.cadastro.porCod.get(c.cliente) || {};
      if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('o mês/ano da DCTF não foi lido') });
      if (!cli.regime || !ARVORE[cli.regime]) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: cli.regime === undefined ? 'VOCABULARIO_AUSENTE' : 'REGIME_INDEFINIDO', confianca: 0.5 });
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, caminho: ['FISCAL', cli.regime, 'DCTF', String(campos.competencia.ano)], nomeFinal: mesAno(campos.competencia) + ' - ' + (campos.recibo ? 'RECIBO ' : '') + 'DCTF.pdf' });
    }
    case 'DEFIS': case 'ECF': {
      if (!campos.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      const nf = campos.ano + ' - ' + (campos.recibo ? 'RECIBO ' : '') + regra.tipo + '.pdf';
      if (regra.tipo === 'DEFIS') return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, caminho: ['FISCAL', 'SIMPLES NACIONAL', '14. DEFIS'], nomeFinal: nf, competencia: { ano: campos.ano } });
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, fiscal: ['ECF'], nomeFinal: nf, competencia: { ano: campos.ano } });
    }
    case 'LIVRO_FISCAL': {
      const p = campos.periodo;
      if (!p) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      const ini = { mes: p.de.mes, ano: p.de.ano }, f = { mes: p.ate.mes, ano: p.ate.ano };
      const nm = (mesAno(ini) === mesAno(f) ? mesAno(f) : mesAno(ini) + ' A ' + mesAno(f)) + ' - ' + campos.livro + '.pdf';
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: f, fiscal: ['LIVROS', String(f.ano)], nomeFinal: nm });
    }
    case 'NFC-e PDF': case 'NF-e PDF': case 'CT-e PDF': {
      // (25/11/2026) a nota entre duas clientes: a cópia no destinatário, no lado dele (RECEBIDOS), com o mesmo nome
      const base0 = Object.assign({}, base);
      const r = montarNotaPdf(regra, campos, u, bruto, base, c, ctx, ev);
      if (r.acao === 'ARQUIVAR' && c.outraDaNota != null) {
        const r2 = montarNotaPdf(regra, campos, u, bruto, Object.assign({}, base0, { cliente: c.outraDaNota }), { cliente: c.outraDaNota, conf: c.conf, como: 'doc' }, ctx, []);
        if (r2.acao === 'ARQUIVAR') r.copias = (r.copias || []).concat(r2.caminho ? { cliente: c.outraDaNota, comoCliente: 'doc', caminho: r2.caminho } : { cliente: c.outraDaNota, comoCliente: 'doc', fiscal: r2.fiscal });
      }
      return r;
    }
    case 'NFS-e PDF': {
      if (!campos.lidoAntes) { const ev2 = ev.slice(); const px = pdfPeloXmlDaChave(entrada, u, ctx, ev2); if (px) return Object.assign({ evidencias: ev2 }, px); }
      return montarNfsePdf(Object.assign(campos, { rel: entrada.rel || entrada.nome }), u, bruto, base, c, ctx, ev);
    }
    case 'RELATORIO DE NOTAS': {
      const p = campos.periodo;
      if (!p || p.de.mes !== p.ate.mes || p.de.ano !== p.ate.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('relatório de notas sem período de um mês') });
      const comp = { mes: p.ate.mes, ano: p.ate.ano };
      const cli = ctx.cadastro.porCod.get(c.cliente);
      const lado = campos.recebidas ? 'RECEBIDOS' : 'EMITIDOS';
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: Math.min(c.conf, 0.95), competencia: comp, fiscal: ['DOCS', lado, 'RELATÓRIO MENSAL', String(comp.ano)], nomeFinal: mesAno(comp) + ' - RELATORIO NOTAS ' + (campos.recebidas ? 'RECEBIDAS' : 'EMITIDAS') + (campos.modelo ? ' ' + campos.modelo : '') + ' - ' + nomeNormalizado(cli ? cli.razao : '') + '.pdf' });
    }
    case 'RELATORIO DE VENDAS': {
      // o relatório de vendas do posto (Vitor, 28/10/2026): EMITIDOS\RELATÓRIO MENSAL\ANO; o mês do fim do período (um mês só); o período que
      // não é o mês inteiro entra no nome, para dois relatórios do mesmo mês (o sistema antigo e o novo) não se confundirem
      const p = campos.periodo;
      if (!p || p.de.mes !== p.ate.mes || p.de.ano !== p.ate.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('relatório de vendas sem período de um mês') });
      const comp = { mes: p.ate.mes, ano: p.ate.ano };
      const ultimo = new Date(comp.ano, comp.mes, 0).getDate();
      const inteiro = p.de.dia === 1 && p.ate.dia === ultimo;
      const cli = ctx.cadastro.porCod.get(c.cliente);
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: Math.min(c.conf, 0.95), competencia: comp, fiscal: ['DOCS', 'EMITIDOS', 'RELATÓRIO MENSAL', String(comp.ano)], nomeFinal: mesAno(comp) + ' - RELATORIO VENDAS' + (inteiro ? '' : ' ' + dois(p.de.dia) + ' A ' + dois(p.ate.dia)) + ' - ' + nomeNormalizado(cli ? cli.razao : '') + '.pdf' });
    }
    case 'DP FUNCIONARIO': {
      // o sistema do DP nomeia o arquivo "<CPF do funcionário><NOME>.pdf" (27/10/2026, "04034148659ELIECIO SOARES DA COSTA.pdf"):
      // vale o nome quando o CPF confere (dígito) e o nome está escrito no documento
      if (!campos.nome) {
        const pn = /^(\d{11})\s*-?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{4,80})\.pdf$/i.exec(String(nomeOrig || ''));
        const nn = pn && norm(pn[2]).replace(/\s+/g, ' ').trim();
        if (pn && cpfValido(pn[1]) && nn.split(' ').length >= 2 && textoDeNome(u).includes(' ' + nn + ' ')) { campos.nome = nn; ev.push('nome do funcionário pelo nome do arquivo (CPF + nome), também escrito no documento'); }
      }
      // a rescisão sem o nome lido no documento (Vitor, 28/10/2026, decisão 9; a 408: "Rescisão Tulio Alves da Cruz Falta R$ 3.753,93.pdf"):
      // o nome do funcionário que está no nome do arquivo. Se o documento traz esse nome inteiro numa linha e a linha segue com mais
      // palavras do mesmo nome (o nome completo, depois do CPF/CTPS colado), vale o nome completo da linha
      if (!campos.nome && campos.doc === 'Rescisão') {
        const pr = /^RESCI[SCÇ][AÃ]O\s+(?:DE\s+)?([A-Za-zÀ-ÿ]+(?: [A-Za-zÀ-ÿ]+){1,6}?)(?:\s+FALTA)?(?:\s+R\$.*)?\.pdf$/i.exec(String(nomeOrig || '').trim());
        const nn = pr && norm(pr[1]).replace(/\s+/g, ' ').trim();
        if (nn && nn.split(' ').length >= 2) {
          const linha = u.split('\n').map(l => l.replace(/^\d{0,11}/, '').trim()).find(l => l.startsWith(nn + ' ') && /^[A-Z ]+$/.test(l) && l.split(' ').length <= 8);
          campos.nome = linha || nn;
          ev.push('nome do funcionário pelo nome do arquivo' + (linha ? ' (completo pela linha do documento)' : '') + ' (Vitor, 28/10/2026)');
        }
      }
      if (!campos.nome) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, tipo: 'DP FUNCIONARIO ' + campos.doc, evidencias: ev.concat('nome do funcionário não lido no documento') });
      if (!campos.data) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, tipo: 'DP FUNCIONARIO ' + campos.doc, evidencias: ev.concat('data do ' + campos.doc + ' não lida') });
      ev.push('funcionário: ' + campos.nome + ' · ' + campos.doc + ' de ' + campos.data);
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: Math.min(c.conf, 0.95), tipo: 'DP FUNCIONARIO ' + campos.doc, competencia: { mes: +campos.data.slice(3, 5), ano: +campos.data.slice(6) }, caminho: ['DEPARTAMENTO PESSOAL', 'FUNCIONÁRIOS', campos.nome], nomeFinal: campos.doc + ' ' + campos.data.replace(/\//g, '-') + '.pdf' });
    }
    case 'CARTAO CNPJ': case 'DOC CONSTITUTIVO': {
      // o ano (a raiz): o do registro na Junta; senão a data do nome ("_01112023", "10-01-2018", "2021"); senão a pasta de origem
      let ano = campos.ano || null;
      if (!ano) { const n = norm(String(nomeOrig || '').replace(/\.[a-z0-9]{2,4}$/i, '')); const m = /(?:^|[^0-9])\d{2}[-._ ]?\d{2}[-._ ]?(20\d{2})(?![0-9])/.exec(n) || /(?:^|[^0-9])(20\d{2})(?![0-9])/.exec(n); if (m) { ano = +m[1]; ev.push('ano pelo nome do arquivo'); } }
      else ev.push('ano pelo registro na Junta Comercial');
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, caminho: ['SOCIETÁRIO', 'DOCUMENTOS CONSTITUTIVOS'], nomeFinal: nomeOrig }, ano ? { competencia: { ano } } : {});
    }
    case 'DEBITO FISCAL': case 'PARCELAMENTO SIMPLES': {
      // (Vitor, 29/10/2026, 3ª rodada, decisão 10) FISCAL\<regime>\OUTROS DOCUMENTOS\ANO (o ofício fiscal já vai para lá), nome original; sem a data no documento, o ano do nome ou da pasta
      // (Vitor, 30/10/2026, 4ª rodada, decisão 2) a negociação da PGFN em PARCELAMENTOS\DÍVIDA ATIVA\ANO (PREVIDENCIÁRIA\ANO, a modalidade previdenciária); o recibo do
      // parcelamento do Simples em PARCELAMENTOS (sem subpasta: é onde estão as parcelas do DAS de parcelamento)
      const cli = ctx.cadastro.porCod.get(c.cliente) || {};
      if (!cli.regime || !ARVORE[cli.regime]) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: cli.regime === undefined ? 'VOCABULARIO_AUSENTE' : 'REGIME_INDEFINIDO', confianca: 0.5, evidencias: ev.concat('o cliente ' + c.cliente + ' não tem regime com pasta no cadastro') });
      const pa = anoDaPasta(entrada.rel || '') || competenciaDaPasta(entrada.rel || '');
      const an = (/(?:^|[^0-9])(20\d{2})(?![0-9])/.exec(String(nomeOrig || '').replace(/\.[a-z0-9]+$/i, '')) || [])[1];
      const ano = campos.ano || (an && anoOk(+an) ? +an : null) || (pa && pa.ano) || null;
      if (!ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', confianca: 0.5, evidencias: ev.concat('a data do documento não foi lida, nem o ano no nome ou na pasta') });
      if (regra.tipo === 'PARCELAMENTO SIMPLES') {
        ev.push('recibo do parcelamento do Simples Nacional: PARCELAMENTOS do regime, nome original, o ano da adesão (Vitor, 30/10/2026)');
        return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano }, fiscal: ['PARC'], nomeFinal: nomeOrig });
      }
      if (campos.negociacaoPgfn) {
        const sub = campos.previdenciaria ? 'PREVIDENCIÁRIA' : 'DÍVIDA ATIVA';
        ev.push('negociação da PGFN: PARCELAMENTOS\\' + sub + '\\' + ano + ', nome original (Vitor, 30/10/2026)');
        return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano }, fiscal: ['PARC', sub, String(ano)], nomeFinal: nomeOrig });
      }
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano }, caminho: ['FISCAL', cli.regime, 'OUTROS DOCUMENTOS', String(ano)], nomeFinal: nomeOrig });
    }
    case 'INSCRICAO ESTADUAL': case 'OPCAO PELO REGIME': case 'INSCRICAO MUNICIPAL':
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, caminho: ['SOCIETÁRIO', 'INSCRIÇÕES'], nomeFinal: nomeOrig }, campos.ano ? { competencia: { ano: campos.ano } } : {});
    case 'CERTIDAO':
      // (22/12/2026) a certidão sem a data legível (a de Taiobeiras: "VALIDADE: 90 dias") com o vencimento no nome ("CND - MUNICIPAL - Venc. 28.02.2027"): "VENC dd-mm-aaaa",
      // como na decisão 9 do Vitor (09/11/2026); o órgão do nome tem de ser o do conteúdo. A raiz do ano: o do mês em que o arquivo chegou (a pasta), nunca o do vencimento
      if (campos.orgao && !campos.data) {
        const v = vencimentoNoNomeDaCnd(entrada.nome), chegou = competenciaDaPasta(entrada.rel || '') || anoDaPasta(entrada.rel || '');
        if (v && v.orgao === campos.orgao && chegou && chegou.ano) {
          return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: chegou.mes ? { mes: chegou.mes, ano: chegou.ano } : { ano: chegou.ano }, caminho: ['SOCIETÁRIO', 'CERTIDÕES', campos.orgao], nomeFinal: 'VENC ' + v.data + '.pdf', evidencias: ev.concat('a data da emissão não foi lida: o vencimento pelo nome do arquivo (' + v.data + ')') });
        }
      }
      if (!campos.orgao || !campos.data) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: !campos.orgao ? 'EMITENTE_INDETERMINADO' : 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      // a raiz do ano (23/10/2026): o ano da data da certidão
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: /^\d{2}-\d{2}-\d{4}$/.test(campos.data) ? { mes: +campos.data.slice(3, 5), ano: +campos.data.slice(6) } : null, caminho: ['SOCIETÁRIO', 'CERTIDÕES', campos.orgao].concat(campos.telaDaCdt ? ['TELAS DA CDT'] : []), nomeFinal: campos.telaDaCdt ? nomeOrig : campos.data + '.pdf' });
    case 'RELATORIO ALTERDATA': {
      const cli = ctx.cadastro.porCod.get(c.cliente) || {};
      if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, evidencias: ev.concat('o período do relatório não foi lido') });
      if (!cli.regime) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: cli.regime === undefined ? 'VOCABULARIO_AUSENTE' : 'REGIME_INDEFINIDO', confianca: 0.5 });
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, caminho: ['FISCAL', cli.regime, 'RELATÓRIOS ALTERDATA', String(campos.competencia.ano)], nomeFinal: nomeOrig });
    }
    case 'FOLHA':
      if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
      // 27/10/2026 (Vitor): <cliente>\DEPARTAMENTO PESSOAL\MM\FOLHA\, nome original (como o FGTS; era SOCIETÁRIO\FOLHA DE PAGAMENTO)
      return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, caminho: ['DEPARTAMENTO PESSOAL', dois(campos.competencia.mes), 'FOLHA'], nomeFinal: nomeOrig });
    default:
      return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', confianca: 0.3 });
  }
}

/**
 * O cancelamento de NF-e no modelo "Chave de Acesso - NF-e / Cancelamento de NF-e" (Vitor, 29/10/2026, 3ª rodada, decisão 6: os 34 da Fito): EMITIDOS\CANCELADAS, nome original.
 * O cliente é o emitente da chave (um cliente só do cadastro; a pasta de origem conferida não pode dizer outro). O PDF da Fito sai com os campos em branco (a chave não está
 * na camada de texto, só a data do registro): aí vale o arquivo do sistema emissor na pasta de saídas do cliente — a pasta de origem conferida (código e nome), uma pasta
 * "NF-e SAIDA(S)" no caminho e o nome "<nº da nota, 9 dígitos><série, 3 dígitos>-<destinatário>.pdf". Qualquer outra dúvida: NÃO IDENTIFICADO.
 */
function decidirCancelamentoModeloChave(entrada, campos, u, ctx, ev, porHash) {
  const cad = ctx.cadastro, nome = String(entrada.nome || ''), rel = entrada.rel || nome;
  const base = { tipo: 'NF-e PDF', setor: 'FISCAL', fonte: 'cancelamento de NF-e, modelo "Chave de Acesso - NF-e" (Vitor, 29/10/2026); destino das canceladas, 05d §1', nomeArquivo: nome };
  const sub = clienteDaPasta(rel, cad);
  let cli, como, conf;
  if (porHash) { cli = porHash; como = 'hash'; conf = 0.97; }
  else if (campos.chave) {
    const emit = campos.chave.slice(6, 20);
    cli = unico(clientesDoDoc(emit, cad));
    if (cli == null) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'EMITENTE_INDETERMINADO', confianca: 0.4, evidencias: ev.concat('o emitente da chave (' + emit + ') não é de um cliente só do cadastro') });
    if (sub && sub.forte && sub.codigo !== cli) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, cliente: cli, evidencias: ev.concat('o emitente da chave é o cliente ' + cli + ' e a pasta de origem, conferida, é a do ' + sub.codigo) });
    como = 'doc'; conf = 0.95; ev.push('cliente pelo emitente da chave de acesso (' + emit + ')');
  } else {
    const pastas = partesDoCaminho(rel).slice(0, -1).map(p => norm(p).trim());
    if (!sub || !sub.forte || !pastas.some(p => /^NF-?E SAIDAS?$/.test(p)) || !/^\d{11}-\S/.test(nome)) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, cliente: sub ? sub.codigo : null, evidencias: ev.concat('o cancelamento não traz a chave de acesso no texto, e a pasta de origem não é a de saídas (NF-e SAIDA) de um cliente conferido com o nome do sistema emissor') });
    cli = sub.codigo; como = 'pastaConferida'; conf = 0.9;
    ev.push('o PDF não traz a chave (os campos saem em branco): o cliente pela pasta de origem conferida (' + sub.como + '), na pasta de saídas "NF-e SAIDA", com o nome do sistema emissor "<nº><série>-<destinatário>" (Vitor, 29/10/2026)');
  }
  // o mês: a data do registro do cancelamento (a última data do texto); sem ela, a pasta de origem
  const datas = [...u.matchAll(/(\d{2})\/(\d{2})\/(20\d{2})/g)].filter(m => +m[2] >= 1 && +m[2] <= 12 && anoOk(+m[3]));
  const dt = datas.length ? datas[datas.length - 1] : null;
  const pasta = anoDaPasta(rel) || competenciaDaPasta(rel);
  const comp = dt ? { mes: +dt[2], ano: +dt[3] } : pasta && pasta.mes ? { mes: pasta.mes, ano: pasta.ano } : null;
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: cli, evidencias: ev.concat('a data do cancelamento não foi lida, nem o mês na pasta de origem') });
  return Object.assign(base, { acao: 'ARQUIVAR', cliente: cli, comoCliente: como, confianca: conf, competencia: comp, fiscal: ['DOCS', 'EMITIDOS', 'CANCELADAS'], nomeFinal: nome, evidencias: ev.concat('cancelamento de NF-e: EMITIDOS\\CANCELADAS, nome original (Vitor, 29/10/2026)') });
}

/** Os NCM da tabela de produtos: os 8 dígitos seguidos do CST e do CFOP. */
const ncmsDaNota = u => [...u.matchAll(/(?<!\d)(\d{8})\s*\d{3,4}(?:\s*[1-7]\.\d{3}|\s+[1-7]\d{3})(?!\d)/g)].map(m => m[1]);
/**
 * A nota é de gado vivo? (23/12/2026: a nota do supermercado com "RETALHO CARNE BOVINO" foi para AGRO\\GADO.) Com a tabela dos produtos lida (NCM, CST e CFOP),
 * o NCM 0102, que é o do bovino vivo, ou o animal com a finalidade (recria, abate); sem ela, a palavra, menos a da carne, da ração e do remédio ("CARNE BOVINO", "RACAO PARA BOVINOS").
 */
function ehGadoVivo(u) {
  const palavras = [...u.matchAll(/(?<!\b(?:CARNE|COURO|SEBO|OSSO|FIGADO|RACAO|SAL|SUPLEMENTO|VACINA|COLAGENO|PARA|P\/)\s+(?:DE\s+)?)\b(BOVINOS?|GADO|NOVILH[AO]S?|BEZERR[AO]S?)\b/g)];
  // o vendedor digita o NCM errado (05040011 em "GADO BOVINO PARA RECRIA/BEZERROS"): a finalidade do animal escrita no item vale como o NCM
  if (palavras.some(m => /^[^\d\n]{0,40}\b(PARA|P\/) ?(RECRIA|CRIA|ENGORDA|ABATE|REPRODUCAO)\b/.test(u.slice(m.index, m.index + 80)))) return true;
  const ncms = ncmsDaNota(u);
  return ncms.length ? ncms.some(n => n.startsWith('0102')) : palavras.length > 0;
}
/**
 * O cliente que emitiu a nota avulsa (23/12/2026): na série 890 a 899 a chave traz o CNPJ da SEFAZ, não o do vendedor. Vale o nome do emitente que o
 * SIEG põe no arquivo ("<chave> - <EMITENTE>.pdf"); sem ele, o CPF/CNPJ escrito antes do quadro "DESTINATARIO / REMETENTE", com outro depois. → [códigos]
 */
function emitenteDaAvulsa(ch, nome, bruto, cad) {
  if (!/^89\d$/.test(String(ch || '').slice(22, 25))) return [];
  const m = /^(\d{6}[A-Z\d]{12}\d{26}) - (.+)\.pdf$/i.exec(String(nome || ''));
  if (m && m[1] === ch) { const pelo = clientesPeloNomeNoTexto(m[2], cad); if (pelo.length) return pelo; }
  const quadro = bruto.search(/DESTINAT[ÁA]RIO\s*\/\s*REMETENTE/i);
  const docs = documentosDoTexto(bruto).filter(x => x.doc !== ch.slice(6, 20));
  const antes = [...new Set(docs.filter(x => x.pos < quadro).map(x => x.doc))];
  return quadro > 0 && antes.length === 1 && docs.some(x => x.pos > quadro && x.doc !== antes[0]) ? clientesDoDoc(antes[0], cad) : [];
}
/** NF-e/NFC-e/CT-e em PDF: tudo sai da chave de acesso (emitente, número, modelo). */
function montarNotaPdf(regra, campos, u, bruto, base, c, ctx, ev) {
  const ch = campos.chave;
  if (!ch) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('chave de acesso não lida') });
  const mod = ch.slice(20, 22);
  const tipo = mod === '65' ? 'NFC-e' : mod === '57' ? 'CT-e' : 'NF-e';
  const emit = ch.slice(6, 20);
  const num = String(+ch.slice(25, 34));
  const cad = ctx.cadastro;
  const ehEmitente = clientesDoDoc(emit, cad).includes(c.cliente) || (cad.porCod.get(c.cliente) || {}).doc === emit || emitenteDaAvulsa(ch, base.nomeArquivo, bruto, cad).includes(c.cliente);
  const data = campos.emissao;
  if (!data) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
  const lado = ehEmitente ? 'EMITIDOS' : 'RECEBIDOS';
  // a carta de correção (Vitor, 29/10/2026, 3ª rodada, decisão 7): junto das canceladas do lado do cliente, com o nome original (o emissor não é preciso)
  if (campos.cartaCorrecao) return Object.assign(base, { acao: 'ARQUIVAR', confianca: Math.min(c.conf, ehEmitente ? 0.95 : 0.88), tipo: 'CC-e PDF', competencia: { mes: +data.slice(3, 5), ano: +data.slice(6) }, fiscal: ['DOCS', lado, 'CANCELADAS'], nomeFinal: base.nomeArquivo, evidencias: ev.concat('carta de correção da NF-e ' + String(+ch.slice(25, 34)) + ': ' + lado + '\\CANCELADAS (emitente da chave ' + (ehEmitente ? '=' : '≠') + ' cliente), nome original (Vitor, 29/10/2026)') });
  if (tipo === 'NFC-e') {
    if (!ehEmitente) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'EMITENTE_INDETERMINADO', confianca: 0.5 });
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, tipo: 'NFC-e PDF', competencia: { mes: +data.slice(3, 5), ano: +data.slice(6) }, fiscal: ['DOCS', 'EMITIDOS', 'NFC-e', data.slice(6), data.slice(3, 5)], nomeFinal: data + ' - NFC-e ' + num + '.pdf' });
  }
  let emissor = ehEmitente ? (cad.porCod.get(c.cliente) || {}).razao : null;
  // o download do SIEG/portal nomeia "<chave> - <RAZÃO SOCIAL DO EMITENTE>.pdf": a razão vem do nome quando a chave confere
  const peloNome = /^(\d{6}[A-Z\d]{12}\d{26}) - (.+)\.pdf$/i.exec(base.nomeArquivo || '');
  if (!emissor && peloNome && peloNome[1] === ch) emissor = peloNome[2];
  // o DACTE (B7, 29/10/2026): o nome do emitente é a linha depois de "Nº. DOCUMENTO n / SÉRIE n"; a leitura genérica pegaria a linha do endereço antes do CNPJ
  if (!emissor && tipo === 'CT-e') { const m = /N[º°]\.? DOCUMENTO\s+\d+\s*\n+\s*S[ÉE]RIE\s+\d+\s*\n+\s*([^\n]{4,})\n/i.exec(bruto); if (m) emissor = m[1].trim(); }
  if (!emissor) {
    // razão social do emitente: a linha que vem logo antes do CNPJ dele no texto
    const docs = documentosDoTexto(bruto);
    const d = docs.find(x => x.doc === emit);
    if (d) { const antes = bruto.slice(Math.max(0, d.pos - 200), d.pos).split('\n').map(s => s.trim()).filter(s => /[A-Za-z]{3}/.test(s) && !/CNPJ|INSCRI|ENDERE|RUA|AV\.|BAIRRO|CEP|FONE|PROTOCOLO|AUTORIZA|CHAVE|DANFE|NATUREZA|EMISS|ENTRADA|SA[IÍ]DA/i.test(s)); emissor = antes.pop() || null; }
  }
  if (!emissor) { const m = /RECEBEMOS DE\s+(.{4,90}?)\s+OS PRODUTOS/.exec(u); if (m) { emissor = m[1]; ev.push('o emissor pelo canhoto da DANFE'); } }
  if (!ehEmitente && emissor && emissorInvalido(emissor, cad.porCod.get(c.cliente))) emissor = null;   // endereço ou o próprio cliente lidos como emissor (29/10/2026)
  if (!emissor) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('razão social do emissor não lida') });
  const agro = tipo === 'NF-e' ? (/CARVAO VEGETAL|\bCARVAO\b/.test(u) ? 'CARVÃO' : /\bCAFE (EM GRAO|CRU|BENEFICIADO|ARABICA|CONILON)/.test(u) ? 'CAFÉ' : ehGadoVivo(u) ? 'GADO' : null) : null;
  // a NF-e recebida comum: RECEBIDOS\NF-e (10/11/2026); a cancelada, o CT-e e o agro continuam nas pastas deles
  const subNfe = !ehEmitente && tipo === 'NF-e' ? [SUB_RECEBIDOS['NF-e']] : [];
  const pasta = ['DOCS', lado].concat(campos.cancelada ? ['CANCELADAS'] : tipo === 'CT-e' ? ['ESPECÍFICOS', 'TRANSPORTES', 'CT-E'] : agro ? ['ESPECÍFICOS', 'AGRO', agro] : subNfe);
  const nm = data + ' - ' + (campos.cancelada ? 'CANCELAMENTO ' : '') + tipo + (agro && !campos.cancelada ? ' ' + semAcento(agro) : '') + ' ' + num + ' - ' + nomeNormalizado(emissor) + '.pdf';
  const pivo = !ehEmitente && /^PIVOT NF\s*\d+/i.test(base.nomeArquivo || '');
  return Object.assign(base, { acao: 'ARQUIVAR', confianca: Math.min(c.conf, ehEmitente ? 0.95 : 0.88), tipo: tipo + ' PDF', competencia: { mes: +data.slice(3, 5), ano: +data.slice(6) }, fiscal: pivo ? ['DOCS', lado].concat(subNfe) : pasta, nomeFinal: pivo ? base.nomeArquivo : nm, evidencias: ev.concat('05d §1: ' + lado + (subNfe.length && (pivo || (!campos.cancelada && !agro)) ? '\\' + subNfe[0] : '') + ' (emitente da chave ' + (ehEmitente ? '=' : '≠') + ' cliente)') });
}

/** O nome do prestador nos layouts de prefeitura em que ele fica num lugar fixo (a leitura genérica pega o do tomador ou o endereço da prefeitura). */
function emissorDoLayout(bruto, dPrestador) {
  // palavras coladas (Brasília, Campinas, Taiobeiras): "PRESTADORDOSERVIÇO\nRAZÃOSOCIAL\n<NOME>\nNOMEFANTASIA"
  let m = /PRESTADOR\s*DO\s*SERVI[ÇC]O\s*\n\s*RAZ[ÃA]O\s*SOCIAL\s*\n\s*([^\n]{3,})/i.exec(bruto);
  if (m && !/^(NOME|CNPJ|INSCRI|ENDERE)/i.test(m[1].trim())) return m[1].trim();
  // Extrema: "PRESTADOR DE SERVIÇOS\nRazão Social\nDOCALOG LTDA\nNome Fantasia…"
  m = /PRESTADOR DE SERVI[ÇC]OS\s*\n\s*Raz[ãa]o Social\s*\n\s*([^\n]{3,})/.exec(bruto);
  if (m && !/^(NOME|CNPJ|INSCRI|ENDERE)/i.test(m[1].trim())) return m[1].trim();
  // Janaúba, Coração de Jesus, Águas Vermelhas ("Secretaria Municipal da Fazenda"): o nome é a linha logo antes do CNPJ do prestador
  if (dPrestador && /^\s*Secretaria Municipal da Fazenda/i.test(bruto) && /PRESTADOR DE SERVI[ÇC]OS/i.test(bruto)) {
    const antes = bruto.slice(Math.max(0, dPrestador.pos - 160), dPrestador.pos).split('\n').map(s => s.trim()).filter(Boolean);
    const nome = antes.pop();
    if (nome && /[A-Za-z]{4}/.test(nome) && !/:|INSCRI|FONE|ENDERE|E-?MAIL|SIMPLES|CNPJ|CPF/i.test(nome) && !/\d{3,}/.test(nome)) return nome;
  }
  return null;
}
/** O "emissor" lido que na verdade é endereço ou o próprio tomador (cliente) não vale: a nota fica para olhar. */
function emissorInvalido(emissor, cli) {
  if (!emissor) return true;
  if (/\b(PRA[ÇC]A|RUA|AVENIDA|AV\.|RODOVIA|CEP|BAIRRO)\b|\d{5}-?\d{3}/i.test(emissor)) return true;
  if (/\b(INSC|INSCRI[ÇC][AÃ]O|ESTADUAL|SUBST|TRIBUT[AÁ]RI[AO]|CNPJ|CPF|PROTOCOLO|CHAVE|NATUREZA|DESTINAT[AÁ]RIO|REMETENTE)\b/i.test(emissor)) return true;   // rótulo de campo lido como nome
  const sem = s => norm(s).replace(/[^A-Z0-9]/g, '');
  return !!(cli && cli.razao && sem(emissor).length >= 10 && (sem(emissor) === sem(cli.razao) || sem(cli.razao).startsWith(sem(emissor).slice(0, 14)) && sem(emissor).startsWith(sem(cli.razao).slice(0, 14))));
}
/**
 * Os blocos da NFS-e de Taiobeiras ("PRESTADOR" e "TOMADOR" sozinhos na linha, cada um com "Razão Social:" e "CPF/CNPJ:"): { prestador, tomador, emissor } ou null.
 * O 1º CNPJ do PDF é o da prefeitura (cabeçalho), por isso a ordem simples dos CNPJs não serve aqui (Vitor, 30/10/2026, 5ª rodada, decisão 4).
 */
function papeisTaiobeiras(bruto, docs) {
  const iP = bruto.search(/(?:^|\n)[^\S\n]*PRESTADOR[^\S\n]*\n/i), iT = bruto.search(/(?:^|\n)[^\S\n]*TOMADOR[^\S\n]*\n/i);
  if (iP < 0 || iT <= iP) return null;
  const dp = docs.find(x => x.pos > iP && x.pos < iT), dt = docs.find(x => x.pos > iT);
  if (!dp || !dt) return null;
  const rs = /RAZ[AÃ]O SOCIAL\s*:\s*([^\n]{3,})/i.exec(bruto.slice(iP, iT));
  return { prestador: dp.doc, tomador: dt.doc, emissor: rs ? rs[1].trim() : null };
}
function montarNfsePdf(campos, u, bruto, base, c, ctx, ev) {
  const cad = ctx.cadastro;
  const docs = documentosDoTexto(bruto).filter(d => !ESCRITORIO.has(d.doc) || true);
  let { prestador, tomador } = papeisDaNfse(u, docs);
  // Janaúba, Coração de Jesus, Águas Vermelhas (B6, 29/10/2026): o 1º CNPJ do PDF é o da Secretaria da Fazenda no cabeçalho; o prestador é o 1º
  // depois do título "PRESTADOR DE SERVIÇOS" e o tomador o 1º depois de "TOMADOR DE SERVIÇOS"
  if (/^\s*SECRETARIA MUNICIPAL DA FAZENDA/.test(u)) {
    const iP = bruto.search(/PRESTADOR DE SERVI[ÇC]OS/i), iT = bruto.search(/TOMADOR DE SERVI[ÇC]OS/i);
    const dp = iP >= 0 && iT > iP ? docs.find(x => x.pos > iP && x.pos < iT) : null, dt = iT >= 0 ? docs.find(x => x.pos > iT) : null;
    if (dp && dt) { prestador = dp.doc; tomador = dt.doc; }
  }
  // Extrema: o CNPJ do prestador vem colado na inscrição municipal ("53.129.610/0001-560021825"), a leitura por máscara não o vê
  if (!prestador) {
    const m = /PRESTADOR DE SERVI[ÇC]OS[\s\S]{0,400}?CPF\/CNPJ[^\n]*\n([A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})/.exec(bruto);
    if (m && cnpjValido(limparDocumento(m[1]))) { prestador = limparDocumento(m[1]); docs.push({ doc: prestador, pos: bruto.indexOf(m[1]) }); }
  }
  let numeroPeloNome = false, emissorTaio = null;
  // (Vitor, 30/10/2026, 5ª rodada, decisão 4) a NFS-e escaneada de Taiobeiras (a data pela "Data Fato Gerador"): os rótulos de cima ficam numa linha só, então o "Nº da Nota
  // Fiscal" lido no texto pega a data da linha de baixo — o número é o do NOME do arquivo, e só vale se ele também está no texto (o OCR lê "Local de Recolhimento 760");
  // o prestador e o tomador são os blocos "PRESTADOR" e "TOMADOR" (o 1º CNPJ do PDF é o da prefeitura), o nome do prestador o "Razão Social:" do bloco dele
  if (campos.fatoGerador) {
    const p = papeisTaiobeiras(bruto, docs);
    if (!p) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('NFS-e de Taiobeiras sem os blocos PRESTADOR e TOMADOR legíveis') });
    prestador = p.prestador; tomador = p.tomador; emissorTaio = p.emissor;
    campos.numero = null;
  }
  if (!campos.numero) { const n = /(?:^|[^A-Z])N?F?S-?E\s*N?[º°O.]*\s*(\d{1,9})(?!\d)/i.exec(String(base.nomeArquivo || '').replace(/\.[a-z0-9]+$/i, '')); if (n) { campos.numero = String(+n[1]); numeroPeloNome = true; if (!campos.fatoGerador) ev.push('o número da NFS-e pelo nome do arquivo (o texto não traz)'); } }
  // a data lida pelo OCR tem de ser a do mês da pasta de origem (ou a do mês anterior: a nota paga no mês seguinte), quando a pasta tem o mês (o OCR troca o ano: "02/05/2026"
  // na pasta 05.2025); a data com a barra comida ("1710/2025") só vale com a pasta do mês
  if (campos.fatoGerador && campos.numero && campos.emissao) {
    const noTexto = new RegExp('(?<![\\d.,/])0*' + campos.numero + '(?![\\d.,/])').test(u);
    if (!noTexto) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('o número ' + campos.numero + ' do nome do arquivo não está no texto da NFS-e (Vitor, 30/10/2026)') });
    const pm = (r => (r && r.mes ? r : null))(anoDaPasta(campos.rel || '') || competenciaDaPasta(campos.rel || ''));
    const mE = +campos.emissao.slice(3, 5), aE = +campos.emissao.slice(6);
    const confere = pm && ((pm.mes === mE && pm.ano === aE) || (pm.mes === 1 ? mE === 12 && aE === pm.ano - 1 : mE === pm.mes - 1 && aE === pm.ano));
    if ((pm || campos.fatoGerador.quebrada) && !confere) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('a "Data Fato Gerador" lida pelo OCR (' + campos.emissao + ') não confere com o mês da pasta de origem' + (pm ? ' (' + mesAno(pm) + ')' : ' (sem o mês)')) });
    ev.push('a data da NFS-e pel' + (campos.fatoGerador.peloCarimbo ? 'o carimbo "Emitido em" (a "Data Fato Gerador" ilegível no OCR; o mês confere com a pasta de origem)' : 'a "Data Fato Gerador"') + ' e o número do nome do arquivo (' + campos.numero + '), que também está no texto (Vitor, 30/10/2026)');
  }
  if (!campos.numero || !campos.emissao) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', confianca: 0.5, evidencias: ev.concat('nº ou data da NFS-e não lidos') });
  // a de Taiobeiras pelos blocos: a emitida pelo escritório vai para a pasta dele (e a cópia no tomador), como as outras de honorários; as outras são do prestador ou do
  // tomador que é o cliente decidido (um terceiro bloco não decide)
  if (campos.fatoGerador) {
    if (ESCRITORIO.has(prestador) && cad.porDoc.has(prestador)) { c = { cliente: [...cad.porDoc.get(prestador)][0], conf: 0.97, como: 'doc' }; Object.assign(base, { cliente: c.cliente, comoCliente: 'doc' }); }
    else if (![prestador, tomador].some(x => x && clientesDoDoc(x, cad).includes(c.cliente))) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('NFS-e de Taiobeiras: o cliente ' + c.cliente + ' não é o prestador nem o tomador dos blocos') });
  }
  // emitida pelo escritório (27/10/2026): a cópia no tomador, como nota recebida (o isento, em CONTÁBIL\NOTAS DE SERVIÇO RECEBIDAS)
  const copias = [];
  if (prestador && ESCRITORIO.has(prestador) && tomador) {
    const t = unico(clientesDoDoc(tomador, cad).filter(x => x !== c.cliente));
    const ct = t != null ? cad.porCod.get(t) : null;
    const comp0 = campos.competencia || { mes: +campos.emissao.slice(3, 5), ano: +campos.emissao.slice(6) };
    if (ct) copias.push(ct.regime === 'ISENTA' ? { cliente: t, comoCliente: 'doc', caminho: ['CONTÁBIL', 'NOTAS DE SERVIÇO RECEBIDAS', String(comp0.ano), dois(comp0.mes)] } : { cliente: t, comoCliente: 'doc', fiscal: ['DOCS', 'RECEBIDOS', SUB_RECEBIDOS['NFS-e']] });
  }
  if (copias.length) base.copias = copias;
  const cli = cad.porCod.get(c.cliente) || {};
  const emitida = prestador && (prestador === cli.doc || clientesDoDoc(prestador, cad).includes(c.cliente));
  let emissor = emitida ? cli.razao : emissorTaio;
  // a Prefeitura de São Paulo (28/10/2026, a HELLO: o nome saía "CÓDIGO DE VERIFICAÇÃO"): os rótulos em bloco e o nome na linha depois
  // da do CNPJ do prestador
  // B6 (29/10/2026): o nome do prestador num lugar fixo nos layouts de Brasília/Campinas/Taiobeiras (palavras coladas), Extrema e Janaúba/Coração de Jesus/Águas Vermelhas
  if (!emissor && prestador) emissor = emissorDoLayout(bruto, docs.find(x => x.doc === prestador));
  if (!emissor && prestador) { const m = /PRESTADOR DE SERVI[ÇC]OS\s*\n(?:[^\n]*\n){1,3}?\s*ENDERE[ÇC]O:\s*\n\s*(?:[\d./-]{11,}|[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}\/[A-Z\d]{4}-\d{2})[^\n]*\n\s*([^\n]{4,})/i.exec(bruto); if (m && !/^(NOME|RAZ|ENDERE|CPF|INSCRI|C[OÓ]DIGO)/i.test(m[1].trim())) emissor = m[1].trim(); }
  if (!emissor && prestador) {
    const d = docs.find(x => x.doc === prestador);
    const depois = bruto.slice(d.pos, d.pos + 400).split('\n').map(s => s.trim());
    // "Razão Social: X" logo antes do CNPJ do prestador (o layout de Taiobeiras/Itaobim) vale primeiro
    const rsAntes = /RAZ[AÃ]O SOCIAL\s*:\s*([^\n]+)\n[^]{0,300}$/i.exec(bruto.slice(Math.max(0, d.pos - 300), d.pos));
    const ir = rsAntes ? -1 : depois.findIndex(s => /^(NOME|RAZAO|RAZÃO)/i.test(s));
    if (rsAntes) emissor = rsAntes[1].trim(); else
    // "Nome/ NomeEmpresarial" (o DANFSe nacional) é só o rótulo: o nome vem na linha de baixo
    emissor = ir < 0 ? null : /:/.test(depois[ir]) ? depois[ir].replace(/^[^:]*:\s*/, '') : (depois[ir + 1] || null);
    if (emissor && /^(NOME|RAZAO|RAZÃO|E-?MAIL|MUNIC)/i.test(emissor)) emissor = null;
    if (!emissor) { const antes = bruto.slice(Math.max(0, d.pos - 200), d.pos).split('\n').map(s => s.trim()).filter(s => /[A-Za-z]{3}/.test(s) && !/CNPJ|CPF|INSCRI|ENDERE|PRESTADOR|DADOS/i.test(s)); emissor = antes.pop() || null; }
    // a nota recebida: o emissor nunca é o próprio cliente (o tomador)
    if (emissor && cli.razao && chaveNome(nomeNormalizado(emissor)) === chaveNome(nomeNormalizado(cli.razao))) emissor = null;
  }
  if (!emitida && emissorInvalido(emissor, cli)) emissor = null;
  if (!emissor) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'EMITENTE_INDETERMINADO', confianca: 0.5 });
  const comp = campos.competencia || { mes: +campos.emissao.slice(3, 5), ano: +campos.emissao.slice(6) };
  const nm = campos.emissao + ' - NFS-e ' + campos.numero + ' - ' + nomeNormalizado(emissor) + (campos.cancelada ? ' - CANCELADA' : '') + '.pdf';
  if (!emitida && cli.regime === 'ISENTA') {
    // 05/05e: NFS-e recebida por cliente isento vai para o contábil (04, Nota de Serviço Recebida)
    return Object.assign(base, { acao: 'ARQUIVAR', setor: 'CONTABIL', confianca: Math.min(c.conf, 0.88), competencia: comp, caminho: ['CONTÁBIL', 'NOTAS DE SERVIÇO RECEBIDAS', String(comp.ano), dois(comp.mes)], nomeFinal: nm, fonte: '04 (Nota de Serviço Recebida, só ISENTA)' });
  }
  return Object.assign(base, { acao: 'ARQUIVAR', confianca: Math.min(c.conf, emitida ? 0.95 : 0.88), competencia: comp, fiscal: ['DOCS', emitida ? 'EMITIDOS' : 'RECEBIDOS'].concat(campos.cancelada ? ['CANCELADAS'] : emitida ? [] : [SUB_RECEBIDOS['NFS-e']]), nomeFinal: nm });
}

/** Contábil (04): extratos, comprovantes, aplicações, maquininhas, recebimentos, balancete, relatório LJ. */
function montarContabil(regra, campos, u, bruto, entrada, ctx, ev, porHash) {
  const c = porHash ? { cliente: porHash, conf: 0.97, como: 'hash' } : clienteDoPdf(u, bruto, entrada, ctx, ev, regra, campos);
  if (!c.cliente) return { acao: 'NAO_IDENTIFICADO', motivo: c.motivo, confianca: 0.3, tipo: regra.tipo, setor: 'CONTABIL', contaAmbigua: c.contaAmbigua || undefined, candidatos: c.contaAmbigua ? c.candidatos : undefined, evidencias: ev.concat(c.candidatos ? 'candidatos ' + c.candidatos.join(', ') : []) };
  const base = { cliente: c.cliente, comoCliente: c.como, setor: 'CONTABIL', tipo: regra.tipo, fonte: regra.fonte };
  if (regra.tipo === 'OPERACAO DE CAMBIO') {
    const mutuo = campos.mutuo || /\bMUTUO\b/.test(norm(entrada.nome));
    if (!campos.banco) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_AUSENTE', confianca: 0.5, evidencias: ev.concat('a instituição do contrato de câmbio não foi lida') });
    if (!campos.numero || !campos.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CONTRATO_SEM_NUMERO', confianca: 0.5, evidencias: ev.concat('o número ou a data do contrato de câmbio não foram lidos') });
    ev.push(mutuo ? 'contrato de câmbio de mútuo (empréstimo): Op. Crédito (Vitor, 27/10/2026)' : 'contrato de câmbio: Op. Câmbio (04)');
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, tipo: mutuo ? 'OPERACAO DE CREDITO' : 'OPERACAO DE CAMBIO', competencia: { ano: campos.ano }, caminho: mutuo ? ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', String(campos.ano), 'EMPRÉSTIMO', campos.banco, campos.numero] : ['CONTÁBIL', 'OPERAÇÕES DE CÂMBIO', String(campos.ano), campos.banco, campos.numero], nomeFinal: entrada.nome });
  }
  if (regra.tipo === 'IRPF') {
    // o cliente é o da pasta de origem conferida (código e nome): o CPF no documento é o do sócio, não o do cliente; se o CPF é de OUTRO cliente cadastrado, não decide
    const pasta = clienteDaPasta(entrada.rel || '', ctx.cadastro);
    if (!pasta || !pasta.forte) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO', confianca: 0.3, evidencias: ev.concat('IRPF: a pasta de origem não dá o cliente com código e nome conferidos') });
    if (c.cliente != null && c.cliente !== pasta.codigo) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', confianca: 0.4, evidencias: ev.concat('IRPF: o documento aponta o cliente ' + c.cliente + ' e a pasta de origem o ' + pasta.codigo) });
    const ano = campos.ano || ((m => m ? +m[2] : null)(/IRPF-(?:A-)?(20\d{2})-(20\d{2})/i.exec(entrada.nome)));
    if (!ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5, cliente: pasta.codigo, evidencias: ev.concat('IRPF: o ano-calendário não foi lido') });
    ev.push('IRPF do sócio na pasta do cliente ' + pasta.codigo + ': SOCIETÁRIO\\SÓCIOS\\IRPF\\' + ano + ' (ano-calendário; Vitor, 29/10/2026)');
    return Object.assign(base, { acao: 'ARQUIVAR', cliente: pasta.codigo, comoCliente: 'pastaConferida', confianca: 0.9, setor: 'FOLHA_SOCIETARIO', competencia: { ano }, caminho: ['SOCIETÁRIO', 'SÓCIOS', 'IRPF', String(ano)], nomeFinal: entrada.nome });
  }
  if (regra.tipo === 'VENDA DE ATIVOS') {
    // (Vitor, 29/10/2026: "joga as escrituras no societário") a escritura pública vai para SOCIETÁRIO\ESCRITURAS\[ANO da lavratura]; sem a data legível, sem a subpasta do ano (o ano da raiz é o das pastas de origem)
    ev.push('escritura pública: SOCIETÁRIO\\ESCRITURAS' + (campos.ano ? '\\' + campos.ano : ', sem ano legível') + ' (não é venda de ativos; Vitor, 29/10/2026)');
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, tipo: 'ESCRITURA', setor: 'FOLHA_SOCIETARIO', competencia: campos.ano ? { ano: campos.ano } : null, caminho: ['SOCIETÁRIO', 'ESCRITURAS'].concat(campos.ano ? [String(campos.ano)] : []), nomeFinal: entrada.nome });
  }
  if (regra.tipo === 'OPERACAO DE CREDITO') {
    // 04: OPERAÇÕES DE CRÉDITO\[ANO]\[TIPO]\[BANCO]\[Nº CONTRATO]\CONTRATO.pdf. Só o CONTRATO/comprovante da contratação, com
    // o nº do contrato escrito (ex. "Comprovante de Transação Bancária · Giro Pronampe · Número contrato: 17896320"); o
    // extrato/evolução da operação (nome com o período) ainda vai para conferência
    // e a cédula do Banco do Brasil, que abre com "CEDULA DE CREDITO BANCARIO / Nr.270.512.429" (23/12/2026)
    const num = (/N(?:UMERO|º|O\.?)?\s*(?:DO\s+)?CONTRATO\s*:?\s*([0-9][0-9./-]{4,})/.exec(u) || /^[\s\S]{0,200}CEDULA DE CREDITO BANCARIO\s+NR\.?\s*(\d{3}\.\d{3}\.\d{3})(?!\d)/.exec(u) || [])[1];
    const tipoOp = /CONSORCIO/.test(u) ? 'CONSÓRCIO' : /FINANCIAMENTO|FINAME|\bFNE\b/.test(u) ? 'FINANCIAMENTO' : /EMPRESTIMO|GIRO|PRONAMPE/.test(u) ? 'EMPRÉSTIMO' : null;
    // o livro Diário que cita a cédula num lançamento não é contrato (01/11/2026: "174Diario2023.pdf")
    const livro = /^\s*DIARIO DE \d{2}\/\d{2}\/20\d{2}/.test(u) || ehLivroContabil(u);
    // (29/12/2026) e tem o lugar dele: o Registro de Livros do ano, como o Diário que não cita empréstimo
    const anoLivro = livro ? anoDoLivro(u) : null;
    if (anoLivro) return Object.assign(base, { acao: 'ARQUIVAR', tipo: 'BALANCETE', confianca: c.conf, competencia: { ano: anoLivro }, caminho: ['CONTÁBIL', 'REGISTRO DE LIVROS', '(001) ' + anoLivro], nomeFinal: entrada.nome, fonte: '04 (Balancete e ECD)', evidencias: ev.concat('livro contábil que cita um empréstimo num lançamento: Registro de Livros de ' + anoLivro) });
    const ehContrato = !livro && /DADOS DA CONTRATACAO|DATA DE CONTRATACAO|CONTRATO DE (EMPRESTIMO|FINANCIAMENTO)|CEDULA DE CREDITO BANCARIO/.test(u) && !/EXTRATO|EVOLUCAO CONTRATUAL/.test(u.slice(0, 400));
    // (Vitor, 01/11/2026, decisão 11) e o extrato da operação de crédito (o extrato de empréstimos do BB, o do Sicoob, o demonstrativo de evolução contratual da Caixa):
    // a mesma pasta do contrato sem nº (OPERAÇÕES DE CRÉDITO\ANO\EMPRÉSTIMO), nunca "CONTRATO.pdf"
    const ehExtratoOp = !livro && /^[\s\S]{0,400}(EXTRATO DE (OPERACAO DE CREDITO|EMPRESTIMOS)|DEMO(N)?STRATIVO DE EVOLUCAO CONTRATUAL|EVOLUCAO DA DIVIDA)/.test(u);
    const bancoOp = bancoDoTexto(bruto, true);
    // a data da contratação: o rótulo da contratação, a emissão da cédula ("DATA EMISSÃO: 29/06/2020", no Sicoob) ou a simulação do CET ("CONTRATAÇÃO DE CRÉDITO28/04/2023")
    const dataOp = dataBr(linhaApos(u, /DATA DE CONTRATACAO|DATA DA CONTRATACAO|DATA CONTRATACAO|DATA DA OPERACAO|CONTRATACAO DE CREDITO/, 120))
      || (/^[\s\S]{0,400}CEDULA DE CREDITO BANCARIO/.test(u) ? dataBr(linhaApos(u, /DATA (DE )?EMISSAO\s*:/, 40)) : null);
    // o ano no nº da cédula do BNB ("CÉDULA DE CRÉDITO BANCÁRIO Nº 60.2023.128.56951", "Ced. de Cred. bancário 60.2018.6090.53172"): o 2º grupo é o ano
    const anoCedula = (c => (c && anoOk(+c[1]) ? +c[1] : null))(/CEDULA DE CREDITO BANCARIO,?\s*(?:-\s*CCB\s*)?N[º°O]?\.?\s*:?\s*\d{2,3}\.(20\d{2})\.\d{3,4}\.\d{4,6}\b/.exec(u)
      // (23/12/2026) e com o "Nº" estragado pela leitura da imagem ("N* 217.2020.426.19449"), só no começo da cédula do BNB
      || (bancoOp === 'BNB' && /^[\s\S]{0,200}CEDULA DE CREDITO BANCARIO[^0-9]{1,12}\d{2,3}\.(20\d{2})\.\d{3,4}\.\d{4,6}\b/.exec(u)) || /\b\d{2,3}\.(20\d{2})\.\d{3,4}\.\d{5}\b/.exec(norm(String(entrada.nome || ''))));
    // o contrato de crédito sem o nº, o tipo, o banco ou a data escritos (Vitor, 29/10/2026), com o cliente certo (o CNPJ, a conta, o arquivo confirmado ou a pasta de
    // origem conferida, código e nome): CONTÁBIL\OPERAÇÕES DE CRÉDITO\ANO\EMPRÉSTIMO (o tipo, se o contrato o diz: financiamento, consórcio), nome original, sem pasta
    // do número; a pasta do banco só se o banco está escrito. O extrato e a evolução da operação (ehContrato falso) continuam para conferência
    // "cliente certo": o conteúdo e a pasta de origem conferida concordam (o CPF de um sócio no contrato da empresa não faz do sócio o cliente: a pasta que diz outro cliente barra)
    const pistaCr = clienteDaPasta(entrada.rel || '', ctx.cadastro);
    // (01/11/2026) e a razão social escrita que confere com a pasta de origem (duas fontes dizendo o mesmo cliente)
    const nomeEPasta = c.como === 'nome' && c.conf >= 0.88 && pistaCr && pistaCr.codigo === c.cliente;
    if (((ehContrato && (!num || !tipoOp || !bancoOp || !dataOp)) || ehExtratoOp) && ((['doc', 'conta', 'hash', 'pastaConferida'].includes(c.como) && c.conf >= 0.9) || nomeEPasta) && !(pistaCr && pistaCr.forte && pistaCr.codigo !== c.cliente)) {
      const anoNomeOp = (/(?:^|[^0-9])(20\d{2})(?![0-9])/.exec(String(entrada.nome || '').replace(/\.[a-z0-9]+$/i, '')) || [])[1];
      const pistaOp = anoDaPasta(entrada.rel || '');
      // (Vitor, 01/11/2026, decisão 11) o ano: o da data de contratação, senão o do nº da cédula, senão o nome e a pasta de origem
      const anoOp = (dataOp ? +dataOp.slice(6) : 0) || anoCedula || (anoNomeOp && anoOk(+anoNomeOp) ? +anoNomeOp : 0) || (pistaOp && pistaOp.ano) || null;
      // o que só a decisão de 01/11 passou a arquivar (o extrato da operação, o ano só pelo nº da cédula) pede o cliente pelo conteúdo (CNPJ, conta, arquivo, ou a razão social
      // conferindo com a pasta): a pasta de origem sozinha não basta (a cédula "…- Andriele.pdf" na pasta da 434 não diz de quem é)
      const soPelaDecisaoNova = (ehExtratoOp && !ehContrato) || (!dataOp && anoCedula && !(anoNomeOp && anoOk(+anoNomeOp)) && !(pistaOp && pistaOp.ano));
      const fonteForte = ['doc', 'conta', 'hash'].includes(c.como) || nomeEPasta;
      if (anoOp && (!soPelaDecisaoNova || fonteForte)) {
        if (ehExtratoOp && !ehContrato) ev.push('extrato da operação de crédito: a pasta do contrato (Vitor, 01/11/2026)');
        else if (!dataOp && anoCedula) ev.push('o ano pelo nº da cédula (' + anoCedula + '; Vitor, 01/11/2026)');
        ev.push('contrato de crédito sem ' + [!num && 'o nº', !tipoOp && 'o tipo', !bancoOp && 'o banco', !dataOp && 'a data'].filter(Boolean).join(', ') + ' escritos: OPERAÇÕES DE CRÉDITO\\ANO\\' + (tipoOp || 'EMPRÉSTIMO') + (bancoOp ? '\\' + bancoOp : '') + ', nome original (Vitor, 29/10/2026)');
        return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano: anoOp }, caminho: ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', String(anoOp), tipoOp || 'EMPRÉSTIMO'].concat(bancoOp ? [bancoOp] : []), nomeFinal: entrada.nome, fonte: '04 (Op. Crédito; Vitor, 29/10/2026)' });
      }
    }
    if (!ehContrato || !num || !tipoOp || !bancoOp || !dataOp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: !num ? 'CONTRATO_SEM_NUMERO' : !tipoOp ? 'TIPO_AUSENTE' : !bancoOp ? 'BANCO_AUSENTE' : 'CONTRATO_SEM_NUMERO', confianca: 0.6, evidencias: ev.concat('operação de crédito: só o contrato com nº, tipo, banco e data escritos é arquivado sozinho (extrato da operação vai para conferência)') });
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano: +dataOp.slice(6) }, caminho: ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', dataOp.slice(6), tipoOp, bancoOp, num.replace(/[./]/g, '-')], nomeFinal: 'CONTRATO.pdf', fonte: '04 (Op. Crédito)' });
  }
  if (regra.tipo === 'INFORME DE RENDIMENTOS') {
    if (!campos.ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
    const fonte = bancoDoTexto(bruto, true) || (campos.fonte ? nomeNormalizado(campos.fonte) : null);
    if (!fonte) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'EMITENTE_INDETERMINADO', confianca: 0.5 });
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano: campos.ano }, caminho: ['CONTÁBIL', 'INFORME DE RENDIMENTOS', String(campos.ano)], nomeFinal: (campos.trimestre ? campos.trimestre + 'º TRIMESTRE ' : '') + campos.ano + ' - INFORME DE RENDIMENTOS ' + fonte + '.pdf' });
  }
  if (regra.tipo === 'BALANCETE') {
    let ano = campos.ano;
    if (!ano && ehLivroContabil(u)) { ano = anoDoLivro(u); if (ano) ev.push('livro/demonstrativo contábil (cabeçalho com CNPJ e NIRE): o ano do período escrito (' + ano + ')'); }
    if (!ano) { const n = /(20\d{2})/.exec(entrada.nome); if (n) { ano = +n[1]; ev.push('ano pelo nome do arquivo'); } }
    if (!ano) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: { ano }, caminho: ['CONTÁBIL', 'REGISTRO DE LIVROS', '(001) ' + ano], nomeFinal: entrada.nome });
  }
  if (regra.tipo === 'RELATORIO LJ') {
    if (!campos.competencia) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: c.conf, competencia: campos.competencia, caminho: ['Relatorios LJ'], nomeFinal: mesAno(campos.competencia) + campos.sufixo + '.pdf' });
  }
  // banco: cabeçalho fora dos lançamentos; senão o nome do arquivo (confiança menor)
  let banco = bancoDoTexto(bruto, regra.tipo !== 'MAQUININHAS');
  const nomeSemCliente = semONomeDoCliente(entrada.nome, ctx.cadastro && ctx.cadastro.porCod && ctx.cadastro.porCod.get(c.cliente));
  let doNome = bancoDoNome(nomeSemCliente);
  // o código "[B0033]" do nome ("Extrato Mensal [B0033]_Janeiro2022.pdf") perde para o layout do conteúdo (28/10/2026: é o extrato
  // mensal do Itaú, "EXTRATOMENSAL / AG 5237 CC …")
  if (banco && doNome && banco !== doNome && !bancoDoNome(String(entrada.nome || '').replace(/\[B0?\d{3}\]/gi, ' '))) { ev.push('o banco pelo layout do conteúdo (' + banco + '), não pelo código do nome do arquivo'); doNome = banco; }
  // (29/12/2026: o "Extrato CAIXA 09-2026.pdf" que era do Bradesco) quem salvou errou o nome: vale o conteúdo quando ele não deixa dúvida, que é o cabeçalho próprio do
  // Bradesco ("Extrato de: Ag: 2557 | CC: … | Entre …") ou a conta escrita, que no cadastro é deste cliente no banco do conteúdo e não no do nome
  // (29/12/2026) o layout "SALDO TOTAL / LIMITE DA CONTA / UTILIZADO / DISPONIVEL", que a regra de 28/10 chama de Sicredi, é também o do Itaú (a 429 e a 463 têm a mesma conta
  // nos dois bancos): o nome do arquivo diz ITAU e o cliente tem o Itaú, e não o Sicredi, no cadastro
  const bancosDoCliente = ((ctx.cadastro && ctx.cadastro.porCod && ctx.cadastro.porCod.get(c.cliente)) || {}).bancos || new Set();
  if (regra.tipo === 'EXTRATO' && banco === 'SICREDI' && doNome === 'ITAU' && bancosDoCliente.has('ITAU') && !bancosDoCliente.has('SICREDI')) { ev.push('o layout serve ao Sicredi e ao Itaú: o nome do arquivo diz ITAU, e o cliente só tem o Itaú no cadastro (29/12/2026)'); banco = 'ITAU'; }
  if ((regra.tipo === 'EXTRATO' || regra.tipo === 'APLICACOES') && banco && doNome && banco !== doNome) {
    const escritas = contasDoDocumento(bruto, true);
    const temConta = b => ((ctx.cadastro && ctx.cadastro.contas) || []).some(x => x.codigo === c.cliente && x.banco === b && escritas.some(d => mesmaConta(d.conta, x.conta) && (!d.agencia || !x.agencia || d.agencia.base === x.agencia.base)));
    if ((banco === 'BRADESCO' && /(^|\n)\s*EXTRATO DE: AG: \d{3,5} \| CC: [\d-]+ \| ENTRE /.test(u)) || (temConta(banco) && !temConta(doNome)) || cabecalhoDesmenteONome(bruto, banco, doNome)) { ev.push('o nome do arquivo diz ' + doNome + ', mas o extrato é do ' + banco + ' (29/12/2026)'); doNome = banco; }
    else if (!temConta(banco) && bancoSoDosLancamentos(bruto) && bancosDoCliente.has(doNome)) { ev.push('o cabeçalho não diz o banco (' + banco + ' só aparece nos lançamentos): vale o do nome do arquivo, que o cliente tem no cadastro (29/12/2026)'); banco = null; }
  }
  const reNome = doNome && (BANCOS.find(b => b[0] === doNome) || [])[1];
  if (banco && doNome && banco !== doNome && reNome && reNome.test(norm(bruto))) { ev.push('banco do nome do arquivo, também escrito no documento: ' + doNome); banco = doNome; }
  if (banco && doNome && banco !== doNome) {
    // o nome do arquivo diz um banco e o conteúdo outro (que pode ser o do lançamento): não escolhe
    return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_DIVERGENTE', confianca: 0.6, evidencias: ev.concat('conteúdo: ' + banco + ' × nome do arquivo: ' + doNome) });
  }
  let confBanco = 0.97, bancoUnico = false;
  // a trava do banco (Vitor, 28/10/2026): só o banco lido no conteúdo (ou o da conta lida no conteúdo) arquiva sozinho
  let bancoPeloConteudo = !!banco;
  if (!banco) { banco = bancoDoNome(nomeSemCliente) || bancoDoNome(semONomeDoCliente(partesDoCaminho(entrada.rel).slice(-2, -1)[0] || '', ctx.cadastro && ctx.cadastro.porCod && ctx.cadastro.porCod.get(c.cliente))); confBanco = 0.88; if (banco) ev.push('banco pelo nome do arquivo'); }
  if (!banco && PELA_CONTA_DO_CADASTRO.includes(regra.tipo)) {
    // sem o nome do banco no texto nem no arquivo (28/10/2026: o extrato do BNB "bancodonordeste3.pdf"): o banco da conta do
    // cadastro que decidiu o cliente — a agência e a conta lidas batem com uma conta só dele, de um banco só
    const bancos = [...new Set(((ctx.cadastro && ctx.cadastro.contas) || []).filter(x => x.codigo === c.cliente && x.banco && contasDoArquivo(bruto, entrada, regra.tipo !== 'COMPROVANTE').some(d => mesmaConta(d.conta, x.conta) && (!d.agencia || !x.agencia || d.agencia.base === x.agencia.base))).map(x => x.banco))];
    if (bancos.length === 1) { banco = bancos[0]; confBanco = 0.9; ev.push('banco pela conta do cadastro (' + banco + ')'); bancoPeloConteudo = ((ctx.cadastro && ctx.cadastro.contas) || []).some(x => x.codigo === c.cliente && x.banco === banco && contasDoDocumento(bruto, regra.tipo !== 'COMPROVANTE').some(d => mesmaConta(d.conta, x.conta) && (!d.agencia || !x.agencia || d.agencia.base === x.agencia.base))); }
    // sem agência e conta no texto: todas as contas do cliente no cadastro são de um banco só
    // (Vitor, 29/10/2026, 3ª rodada, decisão 1: "banco único no cadastro + extrato sem banco legível → esse banco") com o cliente certo e a trava de conta e de CNPJ
    // (bancoUnicoDoCadastro); o banco assim vale na trava do banco como o do nome do arquivo (bancoPeloNomeOk)
    if (!banco && regra.tipo === 'EXTRATO') { const u1 = bancoUnicoDoCadastro(ctx.cadastro, c, bruto, contasDoArquivo(bruto, entrada, true)); if (u1.banco) { banco = u1.banco; confBanco = 0.88; bancoUnico = true; ev.push('banco: o cliente só tem conta no ' + banco + ' no cadastro (o extrato não diz o banco; Vitor, 29/10/2026)'); } else ev.push('sem o banco no extrato: ' + u1.porque); }
  }
  if (!banco) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_AUSENTE', confianca: 0.5 });
  // o banco pelo nome do arquivo, confirmado pela agência e conta lidas no conteúdo, que são do cliente nesse banco no cadastro
  if (!bancoPeloConteudo && ((ctx.cadastro && ctx.cadastro.contas) || []).some(x => x.codigo === c.cliente && x.banco === banco && contasDoDocumento(bruto, regra.tipo !== 'COMPROVANTE').some(d => mesmaConta(d.conta, x.conta) && (!d.agencia || !x.agencia || d.agencia.base === x.agencia.base)))) { bancoPeloConteudo = true; ev.push('a conta lida no conteúdo é do cliente no ' + banco + ' (cadastro)'); }
  let comp = campos.competencia, confComp = 0.97;
  // (10/11/2026, a 444: "Comprovante_09-11-2026_174648.pdf" do BB ia para 11-2026) no extrato e na aplicação, a data completa do nome
  // (DD-MM-AAAA) é a do dia em que o arquivo foi gerado no banco, não o mês do extrato: não vale como competência; o mês e o ano sozinhos
  // ("10-2026", "OUTUBRO 2026") continuam valendo. No comprovante, a data do nome é a do pagamento e continua valendo.
  const extratoLike = regra.tipo === 'EXTRATO' || regra.tipo === 'APLICACOES';
  const nomeSemData = extratoLike ? semDataCompleta(entrada.nome) : entrada.nome;
  if (!comp) {
    comp = competenciaDoNome(nomeSemData); confComp = 0.88;
    if (comp) ev.push('competência pelo nome do arquivo');
    else if (nomeSemData !== entrada.nome && competenciaDoNome(entrada.nome)) ev.push('a data do nome do arquivo é a da geração do arquivo, não o mês do extrato: não vale como competência (10/11/2026)');
  }
  if (!comp) { comp = competenciaDaPasta(entrada.rel); confComp = 0.8; if (comp) ev.push('competência pela pasta do mês'); }
  // a migração (23/10/2026): a pasta de origem com o mês ("…\EXTRATOS\2022\02\") de reserva; quando o conteúdo discorda, vale o
  // conteúdo e fica registrado
  const pastaComp = (r => (r && r.mes ? r : null))(anoDaPasta(entrada.rel || ''));
  if (!comp && pastaComp) { comp = { mes: pastaComp.mes, ano: pastaComp.ano }; confComp = 0.88; ev.push('competência pela pasta de origem (' + mesAno(comp) + ')'); }
  if (comp && pastaComp && (pastaComp.mes !== comp.mes || pastaComp.ano !== comp.ano)) ev.push('o período do conteúdo (' + mesAno(comp) + ') difere do da pasta de origem (' + mesAno(pastaComp) + '): vale o do conteúdo');
  // (28/10/2026) sem o período escrito, no nome e na pasta: o mês de 90% ou mais das datas dos lançamentos (como no OFX)
  if (!comp && (regra.tipo === 'EXTRATO' || regra.tipo === 'APLICACOES')) { const pd = periodoPelasDatas(u); if (pd) { comp = { mes: pd.ate.mes, ano: pd.ate.ano }; confComp = 0.88; ev.push('competência pelas datas dos lançamentos (' + mesAno(comp) + ')'); } }
  if (!comp) return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'COMPETENCIA_AUSENTE', confianca: 0.5 });
  const conf = Math.min(c.conf, confBanco, confComp);
  const ano = String(comp.ano), mes = dois(comp.mes), ma = mesAno(comp);
  const ext = (/\.[a-z0-9]+$/i.exec(entrada.nome) || ['.pdf'])[0].toLowerCase();
  const pasta = { EXTRATO: 'BANCÁRIOS', COMPROVANTE: 'COMPROVANTES', APLICACOES: 'APLICAÇÕES', MAQUININHAS: 'MAQUININHAS' }[regra.tipo];
  if (pasta) {
    let nomeFinal = (regra.tipo === 'COMPROVANTE' ? 'Comprovantes ' : '') + ma + ext;
    if (regra.tipo === 'EXTRATO' && campos.variosMeses && campos.periodo) nomeFinal = mesAno(campos.periodo.de) + ' A ' + ma + ext;   // 04: extrato consolidado
    // (Vitor, 09/11/2026, decisão 6) a conta do extrato para o cadastro do cliente que ainda não tem o banco (a trava do banco decide se vale): o banco lido no conteúdo, UMA
    // conta do titular com a agência, nenhuma outra empresa cliente no texto, a conta de nenhum outro cliente no cadastro, e o arquivo não é comprovante
    let contaDoExtrato = null;
    if ((regra.tipo === 'EXTRATO' || regra.tipo === 'APLICACOES') && bancoPeloConteudo && !/COMPROVANTE/.test(norm(String(entrada.nome || '')))) {
      const lidas = contasDoDocumento(bruto, true).filter(y => y.agencia && y.conta);
      const chaves = [...new Set(lidas.map(y => y.agencia.base + '|' + y.conta.base))];
      const outros = documentosDoTexto(bruto).filter(y => !ESCRITORIO.has(y.doc)).flatMap(y => clientesDoDoc(y.doc, ctx.cadastro)).filter(k => k !== c.cliente);
      const deOutro = lidas.length && ((ctx.cadastro && ctx.cadastro.contas) || []).some(k => k.codigo !== c.cliente && mesmaConta(lidas[0].conta, k.conta));
      // o titular do extrato é o cliente: o CNPJ/CPF dele ou o nome dele no texto (só a pasta não basta: a pasta da 434 tinha os extratos do Itaú do posto 429)
      // (o banco corta o nome: "ALMEIDA SOUZA PRODUTOS A LTDA" na Caixa; vale também as 3 primeiras palavras da razão, em sequência)
      const palavras = s => norm(String(s || '')).split(/[^A-Z0-9]+/).filter(w => w.length > 2 && !/^(LTDA|EIRELI|EPP|DAS|DOS|CIA)$/.test(w));
      const daRazao = palavras((ctx.cadastro && ctx.cadastro.porCod && (ctx.cadastro.porCod.get(c.cliente) || {}).razao) || '').slice(0, 3);
      const noTexto = ' ' + palavras(bruto.slice(0, 3000)).join(' ') + ' ';
      const titular = documentosDoTexto(bruto, true).some(y => clientesDoDoc(y.doc, ctx.cadastro).includes(c.cliente)) || unico(clientesPeloNomeNoTexto(bruto.slice(0, 3000), ctx.cadastro)) === c.cliente ||
        (daRazao.length >= 2 && noTexto.includes(' ' + daRazao.join(' ') + ' '));
      if (chaves.length === 1 && !outros.length && !deOutro && titular) contaDoExtrato = { banco, agencia: lidas[0].agencia.base + (lidas[0].agencia.dv ? '-' + lidas[0].agencia.dv : ''), conta: lidas[0].conta.base + (lidas[0].conta.dv ? '-' + lidas[0].conta.dv : '') };
    }
    return Object.assign(base, { acao: 'ARQUIVAR', confianca: conf, competencia: comp, caminho: ['CONTÁBIL', 'EXTRATOS', ano, mes, pasta, banco], nomeFinal, bancoPeloConteudo }, bancoUnico ? { bancoPeloNomeOk: true, bancoUnico: true } : {}, contaDoExtrato ? { contaDoExtrato } : {});
  }
  if (regra.tipo === 'RECEBIMENTO DE CLIENTES') return Object.assign(base, { acao: 'ARQUIVAR', confianca: conf, competencia: comp, caminho: ['CONTÁBIL', 'RECEBIMENTO DE CLIENTES', ano, mes], nomeFinal: banco + ' ' + ma + ext });
  if (regra.tipo === 'FATURA CARTAO') return Object.assign(base, { acao: 'ARQUIVAR', confianca: conf, competencia: comp, caminho: ['CONTÁBIL', 'EXTRATOS', ano, mes], nomeFinal: 'EXTRATO_' + banco + '_' + ma + ext });
  return Object.assign(base, { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_NAO_RECONHECIDO', confianca: 0.3 });
}

/**
 * Só o "o que é", sem o cliente: tipo, banco/operadora e competência pelo conteúdo (e, se `usarNome`, pelo nome do
 * arquivo como as regras fazem). Serve para medir a classificação nos EXEMPLOS DE ARQUIVOS da rotina, que são modelos.
 */
function perfilDoDocumento(entrada, usarNome) {
  const nome = usarNome ? entrada.nome : 'documento' + ((/\.[a-z0-9]+$/i.exec(entrada.nome) || [''])[0]);
  if (/\.pdf$/i.test(entrada.nome)) {
    const paginas = Array.isArray(entrada.texto) ? entrada.texto : [String(entrada.texto || '')];
    const bruto = paginas.slice(0, 3).join('\n');
    const u = norm(bruto);
    if (u.replace(/\s/g, '').length < 40) return { tipo: null, motivo: 'CONTEUDO_SEM_TEXTO' };
    let regra = REGRAS_PDF.find(r => r.re.test(u));
    if (!regra) return { tipo: null, motivo: 'TIPO_NAO_RECONHECIDO' };
    let campos = regra.campos(u) || {};
    if (regra.tipo === 'COMPROVANTE' && campos.pareceExtrato) { regra = REGRAS_PDF.find(r => r.tipo === 'EXTRATO'); campos = regra.campos(u); }
    const banco = bancoDoTexto(bruto) || bancoDoNome(nome);
    const comp = campos.competencia || competenciaDoNome(nome);
    return { tipo: regra.tipo, banco, competencia: comp ? mesAno(comp) : null };
  }
  if (/\.(xlsx|xls|csv)$/i.test(entrada.nome)) {
    const u = norm((entrada.planilha || []).slice(0, 15).map(l => (l || []).join(' | ')).join('\n'));
    if (ehMaquininha(u)) return { tipo: 'MAQUININHAS', banco: bancoDoTexto(u) || bancoDoNome(nome) };
    return { tipo: null, motivo: 'TIPO_NAO_RECONHECIDO' };
  }
  return { tipo: null, motivo: 'FORMATO_SEM_REGRA' };
}

/** Uma pasta de OUTRO código com o mesmo começo de nome (as 2 primeiras palavras significativas): a empresa já tem pasta. */
function pastaParecida(cli, cad) {
  const chave = n => norm(n).replace(/^\d+\s*-\s*/, '').replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(p => p.length >= 3 && !/^(LTDA|EIRELI|COMERCIO|INDUSTRIA|SERVICOS|DE|DA|DO|DOS|DAS)$/.test(p)).slice(0, 2).join(' ');
  const k = chave(cli.razao);
  if (k.split(' ').length < 2) return null;
  for (const p of cad.todasAsPastas || []) {
    const m = /^(\d+)\s*-\s*/.exec(p);
    if (!m || +m[1] === cli.codigo || chave(p).slice(0, k.length - 1) !== k.slice(0, k.length - 1)) continue;
    // matriz e filial com códigos próprios (mesma raiz de CNPJ) têm pastas próprias (03): não é a mesma empresa repetida
    const outro = cad.porCod.get(+m[1]);
    if (outro && outro.doc.length === 14 && cli.doc.length === 14 && outro.doc.slice(0, 8) === cli.doc.slice(0, 8)) continue;
    // 27/10/2026 (Vitor): o nome parecido sozinho não segura (463 × 455 CENTRO DE ODONTOLOGIA, 429/49 × 237 POSTO, 309 × 292
    // FITO, 587 × 333 DIRCEU, 475 × 66 ADERLEI, 566 × 494 CAIXA ESCOLAR são empresas diferentes): segura com o MESMO CNPJ/CPF no
    // cadastro, ou quando a pasta não é da empresa do código dela (a pasta antiga "591 - ZELO…" com o 591 hoje da AAP)
    if (!outro) continue;
    if (outro.doc && outro.doc === cli.doc) return p;
    const k10 = s => chaveNome(s).slice(0, 10);
    const resto = p.replace(/^\d+\s*-\s*/, '');
    const palavras = s => textoDeNome(s).trim().split(' ').filter(w => w.length >= 3 && !/^(LTDA|EIRELI|DOS|DAS|CIA|EPP)$/.test(w));
    const daEmpresaDoCodigo = [outro.razao].concat(outro.outrosNomes || [], outro.fantasia ? [outro.fantasia] : []).some(n => (k10(n) && k10(resto) && (k10(n).startsWith(k10(resto).slice(0, 8)) || k10(resto).startsWith(k10(n).slice(0, 8))))
      || (palavras(resto).length >= 2 && palavras(resto).every(w => palavras(n).includes(w))));
    if (daEmpresaDoCodigo) continue;
    return p;
  }
  return null;
}

/**
 * Último passo, igual para todos: regime e pasta do regime (fiscal), pasta raiz do cliente, limiar de confiança.
 * 03 regra 5: a confiança é a do elo mais fraco; abaixo de 0.85 → NAO_IDENTIFICADO.
 */
/**
 * O destino de um documento num cliente: regime e pasta do regime (fiscal), pasta raiz (existente, ou nova só com o CNPJ
 * do documento). Devolve { erro: { acao, motivo, evidencia } } ou { pastaCliente, criarPastaCliente, caminho, regime }.
 */
/**
 * O fiscal por mês (11/11/2026, o usuário: "tem que mudar o arquivador e ensinar ele que o fiscal também é por mês"; a escolha:
 * "o mês logo no começo", nos documentos fiscais e no XML). Com o mês da competência:
 *   03. DOCUMENTOS FISCAIS\<MM>\EMITIDOS|RECEBIDOS\…  (o mês logo depois da pasta dos documentos)
 *   12. XML\<tipo>\[EVENTOS|INUTILIZAÇÕES\]<MM>         (o mês no fim, como na escolha: 12. XML\NF-e\10, 12. XML\NF-e\EVENTOS\10)
 * O ano e o mês que alguns tipos já punham no fim (a NFC-e: …\NFC-e\<AAAA>\<MM>; o relatório mensal: …\<AAAA>) saem: a raiz
 * já é a do ano e o mês passa a ser a pasta do mês. Sem o mês (só o ano), fica como antes.
 * (17/12/2026, o dono: "o fiscal na parte de sub pastas ex: pasta do DAS e jogado tudo la e nao tem separacao por mes") as
 * pastas das guias e das obrigações mensais também (PASTAS_MENSAIS): 01. DAS\<MM>\…, 16. DARF\<MM>\…, 10. DAM\<MM>\DECLARAÇÕES.
 * As anuais (DEFIS, DIRF, ECF, livros, restituição) e os parcelamentos (por modalidade) não mudam.
 */
const PASTAS_MENSAIS = ['DAS', 'DAE', 'DARF', 'DAM', 'DESTDA', 'SINTEGRA', 'MIT', 'SPEDF', 'SPEDC', 'DAPI'];
/** O nome da pasta (ex.: "01. DAS", "SINTEGRA") é de uma pasta mensal da árvore do Fiscal (de qualquer regime)? */
const NOMES_MENSAIS = new Set();
function ehPastaMensal(nomePasta) {
  if (!NOMES_MENSAIS.size) for (const arv of Object.values(ARVORE)) for (const k of PASTAS_MENSAIS) if (arv[k]) { NOMES_MENSAIS.add(norm(arv[k]).trim()); NOMES_MENSAIS.add(norm(arv[k]).replace(/^\d+\.\s*/, '').trim()); }
  return NOMES_MENSAIS.has(norm(String(nomePasta || '')).trim());
}
function comPastaDoMes(caminho, chave, competencia) {
  if (!competencia || !competencia.mes || (chave !== 'DOCS' && chave !== 'XML' && !PASTAS_MENSAIS.includes(chave))) return caminho;
  const mm = String(competencia.mes).padStart(2, '0');
  const ano = String(competencia.ano || '');
  let resto = caminho.slice(3);
  if (resto.length >= 2 && resto[resto.length - 2] === ano && String(resto[resto.length - 1]).padStart(2, '0') === mm) resto = resto.slice(0, -2);
  else if (resto.length && resto[resto.length - 1] === ano) resto = resto.slice(0, -1);
  return chave === 'XML' ? caminho.slice(0, 3).concat(resto, mm) : caminho.slice(0, 3).concat(mm, resto);
}
/** A pasta sem o mês do fim (12. XML\NF-e\10 → 12. XML\NF-e): o lugar do original no índice de chaves, para os eventos. */
const semPastaDoMes = sub => (sub.length && /^\d{2}$/.test(sub[sub.length - 1]) ? sub.slice(0, -1) : sub);

function destinoNoCliente(d, cli, comoCliente, cad, ano) {
  let caminho = d.caminho;
  if (d.fiscal) {
    // 03 regra 3 / 05: regime do cadastro (nunca do documento); MEI sem especialista fica na origem
    if (cli.regime === undefined) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'VOCABULARIO_AUSENTE', evidencia: 'enquadramento "' + cli.regimeTexto + '" fora do Dicionário §2.1' } };
    if (!cli.regime) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'REGIME_INDEFINIDO' } };
    if (cli.regime === 'MEI') return { erro: { acao: 'FICA', motivo: 'REGIME_SEM_ESPECIALISTA', evidencia: '05: MEI ainda sem regra fiscal; fica na origem' } };
    let regime = cli.regime, arv = ARVORE[cli.regime];
    const chave = d.fiscal[0];
    if (!arv[chave] && ano && ano < new Date().getFullYear()) {
      // 23/10/2026 (Vitor): o documento antigo de quando a empresa tinha outro regime vai para a pasta do regime daquela
      // época — o tipo que só existe num regime diz qual era (a DeSTDA e o Sintegra, só no Simples Nacional); sem como
      // saber, a pasta do regime de hoje com o nome do tipo; nunca recusa
      const comOTipo = Object.keys(ARVORE).filter(r => ARVORE[r][chave]);
      if (comOTipo.length === 1) { regime = comOTipo[0]; arv = ARVORE[regime]; (d.evidencias || (d.evidencias = [])).push(chave + ' só existe no ' + regime + ': o documento é de quando a empresa era do ' + regime + ' (hoje ' + cli.regime + ')'); }
      else if (comOTipo.length) { arv = Object.assign({}, arv, { [chave]: ARVORE[comOTipo[0]][chave].replace(/^\d+\.\s*/, '') }); (d.evidencias || (d.evidencias = [])).push(chave + ' não está na árvore do ' + cli.regime + ': na pasta do regime de hoje, com o nome do tipo'); }
      else return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_INCOMPATIVEL_COM_REGIME', evidencia: chave + ' não previsto em ' + cli.regime } };
    }
    // o Sintegra do Lucro Presumido (Vitor, 29/10/2026: o Berizal entrega o arquivo mesmo no Presumido): FISCAL\LUCRO PRESUMIDO\SINTEGRA, a pasta nasce
    // com o nome do tipo, sem número (a árvore do Presumido tem os 17 números tomados), como nos outros regimes: "MM-AAAA.txt"
    if (!arv[chave] && chave === 'SINTEGRA' && regime === 'LUCRO PRESUMIDO') { arv = Object.assign({}, arv, { SINTEGRA: 'SINTEGRA' }); (d.evidencias || (d.evidencias = [])).push('Sintegra no Lucro Presumido: a pasta SINTEGRA nasce em FISCAL\\LUCRO PRESUMIDO (Vitor, 29/10/2026)'); }
    // o documento do ano corrente (o regime muda na virada do ano): o tipo fora da árvore de hoje continua recusado
    if (!arv[chave]) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'TIPO_INCOMPATIVEL_COM_REGIME', evidencia: chave + ' não previsto em ' + cli.regime } };
    caminho = comPastaDoMes(['FISCAL', regime, arv[chave]].concat(d.fiscal.slice(1)), chave, d.competencia);
  }
  // 03 regra 1/2: pasta raiz pelo código; sem pasta, só cria se o cliente veio do CNPJ do documento. A raiz é a do ano
  // (23/10/2026): G:\Meu Drive\<ano>; a pasta do cliente num ano tem o mesmo nome que a de 2026 (ou "<cód> - <razão>")
  const doAno = pastasDoAno(cad, ano);
  if (doAno.duplicadas.has(cli.codigo)) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'PASTA_DO_CLIENTE_DUPLICADA', evidencia: 'o código ' + cli.codigo + ' tem mais de uma pasta em ' + (ano || ANO_DAS_PASTAS) + ' no Drive: ' + doAno.duplicadas.get(cli.codigo).join(' | ') } };
  const pasta = doAno.pastas.get(cli.codigo);
  const parecida = !pasta && pastaParecida(cli, Object.assign({}, cad, { todasAsPastas: doAno.todas }));
  if (parecida) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'PASTA_EXISTE_COM_OUTRO_CODIGO', evidencia: 'o cadastro diz ' + cli.codigo + ' - ' + cli.razao + ', mas o Drive já tem "' + parecida + '": não crio uma segunda pasta da mesma empresa' } };
  let pastaCliente, criarPastaCliente = false;
  if (pasta) pastaCliente = pasta;
  // (Vitor, 09/11/2026, decisão 8) o contrato social sem a pasta do ano (d.criarPastaDoAno, posto em contratoSemPastaDoAno): a pasta do ano nasce
  else if (['doc', 'conta', 'hash'].includes(comoCliente) || (!doAno.base && (comoCliente === 'pastaConferida' || d.criarPastaDoAno === true))) { pastaCliente = (doAno.base ? null : cad.pastas.get(cli.codigo)) || cli.codigo + ' - ' + nomeSeguro(cli.razao); criarPastaCliente = true; }
  else if (!doAno.base) return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'PASTA_DO_ANO_SEM_CNPJ', evidencia: 'a pasta do cliente em ' + ano + ' ainda não existe e o documento não traz o CNPJ dele: ela só nasce com o CNPJ conferido (Vitor, 23/10/2026)' } };
  else return { erro: { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_AMBIGUO', evidencia: 'pasta do cliente não existe e o documento não traz o CNPJ dele (03 regra 2)' } };
  caminho = caminho.map(nomeSeguro);
  return { pastaCliente, criarPastaCliente, caminho, regime: (d.fiscal && caminho[1]) || cli.regime || null, destinoRelativo: [pastaCliente].concat(caminho).join('\\') };
}

/**
 * As pastas de cliente de um ano: as de RAIZ_CLIENTES (ANO_DAS_PASTAS) ou as que o cadastro leu da raiz do ano
 * (cad.pastasPorAno: Map ano → [nomes]); as que o arquivador decidiu criar nesta execução entram na hora (cad.criadasPorAno).
 */
function pastasDoAno(cad, ano) {
  if (!ano || ano === ANO_DAS_PASTAS || !cad.pastasPorAno) return { base: true, pastas: cad.pastas, duplicadas: cad.pastasDuplicadas || new Map(), todas: cad.todasAsPastas || [] };
  cad._porAno = cad._porAno || new Map();
  if (!cad._porAno.has(ano)) {
    const pastas = new Map(), duplicadas = new Map(), todas = (cad.pastasPorAno.get(ano) || []).slice();
    for (const p of todas) { const m = /^(\d+)\s*-\s*/.exec(p); if (!m) continue; if (pastas.has(+m[1])) duplicadas.set(+m[1], (duplicadas.get(+m[1]) || [pastas.get(+m[1])]).concat(p)); else pastas.set(+m[1], p); }
    cad._porAno.set(ano, { base: false, pastas, duplicadas, todas });
  }
  return cad._porAno.get(ano);
}
/** O ano da raiz: o da competência do documento; sem ela, o das pastas de origem (a migração, as pastas de mês do robô). */
const ANUAIS = new Set(['DEFIS', 'DEFIS ALTERDATA', 'DEFIS PLANILHA', 'DIRF', 'ECF', 'BALANCETE', 'DMED', 'DIMOB', 'IRPF']);
/** A data de entrega escrita no recibo ("Data e hora da transmissão: 27/03/2026", "entregue em …"): o ano, ou null. */
function anoDaEntrega(entrada) {
  const t = norm(Array.isArray(entrada && entrada.texto) ? entrada.texto.slice(0, 3).join('\n') : String((entrada && (entrada.texto || entrada.txt)) || ''));
  const m = /(TRANSMISS[AÃ]O|TRANSMITID[OA]|ENTREGUE|DATA DA ENTREGA|RECEPCAO|RECEBID[OA] EM|DATA DE RECEBIMENTO)[^0-9]{0,40}(\d{2})\/(\d{2})\/(20\d{2})/.exec(t);
  return m ? +m[4] : null;
}
function anoDoDestino(d, ctx) {
  // a declaração ou o livro ANUAL (só o ano na competência): a raiz do ano da entrega — a do recibo, ou o ano seguinte
  if (ANUAIS.has(String(d.tipo || '')) && d.competencia && d.competencia.ano && !d.competencia.mes) {
    const ano = +d.competencia.ano;
    const entrega = d.anoEntrega && d.anoEntrega >= ano ? d.anoEntrega : ano + 1;
    return { ano: entrega, de: d.anoEntrega && d.anoEntrega >= ano ? 'ano da entrega (recibo)' : 'ano da entrega (o seguinte ao do documento)' };
  }
  if (d.competencia && d.competencia.ano) return { ano: +d.competencia.ano, de: 'competência' };
  if (d.anoPista && d.anoPista.ano) return { ano: +d.anoPista.ano, de: 'pasta de origem' };
  // os documentos da empresa sem o ano no documento, no nome e na pasta (Vitor, 28/10/2026, lote 8, item 3): a raiz do ano atual
  if (SEM_ANO_O_ATUAL.has(String(d.tipo || ''))) return { ano: (ctx && ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear(), de: 'sem o ano no documento, no nome e na pasta: o ano atual (Vitor, 28/10/2026)' };
  return null;
}
// (Vitor, 01/11/2026, decisão 12) e a escritura sem o ano legível: SOCIETÁRIO\ESCRITURAS na raiz do ano atual
const SEM_ANO_O_ATUAL = new Set(['CARTAO CNPJ', 'DOC CONSTITUTIVO', 'INSCRICAO ESTADUAL', 'ALVARA', 'CORRESPONDENCIA', 'CERTIFICADO DIGITAL', 'ESCRITURA']);

/**
 * Último passo, igual para todos: destino no cliente, cópias (NFS-e da Nilma: também no tomador), OCR e limiar.
 * 03 regra 5: a confiança é a do elo mais fraco; abaixo de 0.85 → NAO_IDENTIFICADO.
 */
/**
 * Os honorários do escritório (Vitor, 28/10/2026): só o boleto e a fatura de cobrança (o comprovante não) cujo beneficiário é a Nilma ("NILMA DIAS
 * OLIVEIRA", "NILMA CONTABILIDADE", "NILMA CONTADORA", "NILMA CONT"), que as regras de pagamento a fornecedor mandavam para
 * PAGAMENTOS DE FORNECEDORES\ANO\MÊS\NILMA…: <cliente>\CONTÁBIL\PAGAMENTOS DE FORNECEDORES\HONORÁRIOS CONTÁBEIS\ANO\, os meses
 * juntos, "MM-AAAA - HONORÁRIOS R$ VALOR.ext" (o mês do vencimento ou do pagamento, o valor do documento). A NFS-e de honorários
 * continua como é (a 284 e a cópia no tomador): ela não passa por aqui.
 */
function honorariosDoEscritorio(d) {
  const c = d.caminho;
  if (!Array.isArray(c) || c[0] !== 'CONTÁBIL' || c[1] !== 'PAGAMENTOS DE FORNECEDORES' || c.length < 5 || !/^NILMA\b/.test(norm(c[4]))) return;
  if (!d.competencia || !d.competencia.mes || !d.competencia.ano) return;
  // só o boleto e a fatura de cobrança (Vitor, 28/10/2026: "apenas os boletos vão para a pasta de honorários, pois vai ficar ruim
  // para verificar"): o comprovante de pagamento e a NFS-e seguem a regra de sempre
  const nomeU = norm(String(d.nomeOriginal || ''));
  if (/^N?FS-?E\b/.test(nomeU) || !(d.tipo === 'BOLETO FORNECEDOR' || /\b(BOLETOS?|FATURAS?)\b/.test(nomeU))) return;
  const nfse = null;
  const v = /R\$\s?([\d.]+,\d{2})/.exec(String(d.nomeFinal || '')) || /R\$\s?([\d.]+,\d{2})/.exec(String(d.nomeOriginal || ''));
  if (!v) return;
  const ext = ((/\.[a-z0-9]+$/i.exec(String(d.nomeFinal || d.nomeOriginal || '')) || ['.pdf'])[0]).toLowerCase();
  d.evidencias.push('honorários do escritório (beneficiário ' + c[4] + '): HONORÁRIOS CONTÁBEIS\\ANO do cliente (Vitor, 28/10/2026)');
  d.caminho = ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', 'HONORÁRIOS CONTÁBEIS', String(d.competencia.ano)];
  d.nomeFinal = dois(d.competencia.mes) + '-' + d.competencia.ano + (nfse ? ' - NFS-e HONORÁRIOS ' + +nfse[1] + ext : ' - HONORÁRIOS R$ ' + v[1] + ext);
  d.tipo = 'HONORARIOS CONTABEIS';
}
/**
 * A trava do banco (Vitor, 28/10/2026: "o cliente nem tem o banco e está lá uma pasta com o nome de outro banco e um extrato que não
 * condiz"): o extrato, a aplicação e o comprovante bancário (CONTÁBIL\EXTRATOS\ANO\MÊS\BANCÁRIOS|APLICAÇÕES|COMPROVANTES\<BANCO>) só
 * vão sozinhos quando tudo concorda:
 *   1. o banco veio do conteúdo (o layout, o campo INSTITUIÇÃO, o código do banco do OFX, o cabeçalho, a conta lida que é de um banco
 *      só no cadastro); só pelo nome do arquivo ou pela pasta: BANCO_AUSENTE;
 *   2. o cliente tem bancos no cadastro (Entregas contasBancarias, nads bancos) e o banco lido não está entre eles:
 *      BANCO_NAO_CADASTRADO_NO_CLIENTE (a pasta do banco não nasce);
 *   3. o cliente só pela pasta de origem (sem a conta, o CNPJ ou o titular no conteúdo): só com o banco lido entre os do cliente.
 * O arquivo confirmado pelo responsável (o hash, o admin no nads) não passa pela trava.
 */
const PASTA_DO_BANCO = new Set(['BANCÁRIOS', 'APLICAÇÕES', 'COMPROVANTES']);
function travaDoBanco(d, cli) {
  const c = d.caminho || [];
  if (d.comoCliente === 'hash' || c[0] !== 'CONTÁBIL' || c[1] !== 'EXTRATOS' || !PASTA_DO_BANCO.has(c[4]) || !c[5]) return null;
  const banco = c[5];
  const bancos = cli.bancos || new Set();
  // (Vitor, 28/10/2026, decisões 1 e 2) a planilha de extrato e o comprovante de crédito em imagem (sem texto) só têm o banco no nome do
  // arquivo: valem quando o cliente tem esse banco no cadastro (o banco que o cliente não tem continua BANCO_NAO_CADASTRADO_NO_CLIENTE)
  const bancoPeloNome = d.bancoPeloConteudo !== true && d.bancoPeloNomeOk === true && bancos.has(banco);
  if (d.bancoPeloConteudo !== true && !bancoPeloNome && d.bancoPeloNomeOk !== true) return { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_AUSENTE', bancoSugerido: banco, evidencias: (d.evidencias || []).concat('o banco (' + banco + ') só pelo nome do arquivo ou pela pasta de origem: não basta para arquivar sozinho (Vitor, 28/10/2026)') };
  if (bancoPeloNome) d.evidencias = (d.evidencias || []).concat(d.bancoUnico ? 'o banco (' + banco + ') é o único do cliente no cadastro e o extrato não diz outro (Vitor, 29/10/2026, decisão 1)' : 'o banco (' + banco + ') pelo nome do arquivo, e o cliente tem esse banco no cadastro (Vitor, 28/10/2026)');
  const peloConteudo = ['conta', 'doc', 'nome'].includes(d.comoCliente);
  if ((bancos.size || !peloConteudo || (d.bancoPeloConteudo !== true && d.bancoPeloNomeOk === true)) && !bancos.has(banco)) {
    // (Vitor, 09/11/2026, decisão 6) o banco que o cliente não tem no cadastro, lido no CONTEÚDO de um extrato (com a conta do titular: d.contaDoExtrato) do cliente certo
    // (a conta, o CNPJ, o nome ou a pasta conferida): arquiva e o banco/conta entra no cadastro do cliente (o arquivador-novo grava em PRODUÇÃO, com a auditoria)
    if (d.bancoPeloConteudo === true && d.contaDoExtrato && d.contaDoExtrato.banco === banco && ['conta', 'doc', 'nome', 'pastaConferida', 'pasta'].includes(d.comoCliente) && c[4] !== 'COMPROVANTES') {
      // (28/12/2026) a pasta só com o nome ("PRODUTOR RURAL\\FULANO") também: contaDoExtrato só existe com o titular impresso no extrato, então são duas fontes dizendo o mesmo cliente
      d.cadastrarBanco = Object.assign({ codigo: cli.codigo }, d.contaDoExtrato);
      if (d.comoCliente === 'pasta') { d.comoCliente = 'pastaConferida'; d.confianca = Math.max(d.confianca || 0, 0.88); }
      d.evidencias = (d.evidencias || []).concat('o cliente ' + cli.codigo + ' ainda não tem o banco ' + banco + ' no cadastro: a conta lida no extrato (ag. ' + d.contaDoExtrato.agencia + ' c/c ' + d.contaDoExtrato.conta + ') entra no cadastro dele, com a auditoria (Vitor, 09/11/2026, decisão 6)');
      return null;
    }
    return { acao: 'NAO_IDENTIFICADO', motivo: 'BANCO_NAO_CADASTRADO_NO_CLIENTE', bancoSugerido: banco, evidencias: (d.evidencias || []).concat('o cliente ' + cli.codigo + ' não tem conta no banco ' + banco + ' no cadastro' + (bancos.size ? ' (tem: ' + [...bancos].join(', ') + ')' : ' (nenhum banco cadastrado)') + (peloConteudo ? '' : '; o cliente só pela pasta de origem') + ': a pasta do banco não nasce sozinha (Vitor, 28/10/2026)') };
  }
  return null;
}
function finalizar(d, ctx) {
  const cad = ctx.cadastro;
  d.evidencias = d.evidencias || [];
  const cli = d.cliente != null ? cad.porCod.get(d.cliente) : null;
  if (cli) d.clienteNome = cli.razao;
  if (d.acao !== 'ARQUIVAR') return comMotivoDoCodigo(d);
  if (!cli) return comMotivoDoCodigo(Object.assign(d, { acao: 'NAO_IDENTIFICADO', motivo: 'CLIENTE_NAO_LOCALIZADO' }));
  const trava = travaDoBanco(d, cli);
  if (trava) return comMotivoDoCodigo(Object.assign(d, trava));
  honorariosDoEscritorio(d);
  // a raiz do ano (23/10/2026): a competência; sem ela, o ano das pastas de origem; sem nenhum, NÃO IDENTIFICADOS (nunca 2026 por padrão)
  const anoMax = (ctx.hoje ? new Date(ctx.hoje) : new Date()).getFullYear();
  const a = anoDoDestino(d, ctx);
  if (!a) return comMotivoDoCodigo(Object.assign(d, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_INDETERMINADO', evidencias: d.evidencias.concat('sem a competência no documento nem o ano nas pastas de origem: o ano da pasta (G:\\Meu Drive\\<AAAA>) não é dedutível e não vai para 2026 por padrão') }));
  if (a.ano > anoMax && /entrega/.test(a.de)) a.ano = anoMax;   // a entrega do ano corrente ainda por vir: o ano atual
  if (a.ano < ANO_MINIMO || a.ano > anoMax) return comMotivoDoCodigo(Object.assign(d, { acao: 'NAO_IDENTIFICADO', motivo: 'ANO_FORA_DA_FAIXA', evidencias: d.evidencias.concat('o ano ' + a.ano + ' (' + a.de + ') fora de ' + ANO_MINIMO + ' a ' + anoMax) }));
  d.anoRaiz = a.ano;
  if (a.ano !== ANO_DAS_PASTAS) d.evidencias.push('raiz do ano ' + a.ano + ' (' + a.de + ')');
  const dest = destinoNoCliente(d, cli, d.comoCliente, cad, a.ano);
  if (dest.erro) return comMotivoDoCodigo(Object.assign(d, { acao: dest.erro.acao, motivo: dest.erro.motivo, evidencias: d.evidencias.concat(dest.erro.evidencia || []) }));
  Object.assign(d, { pastaCliente: dest.pastaCliente, criarPastaCliente: dest.criarPastaCliente, caminho: dest.caminho, regime: dest.regime, destinoRelativo: dest.destinoRelativo });
  d.nomeFinal = nomeSeguro(d.nomeFinal);
  // a mesma peça em outro cliente (decisão do Vitor, 21/10/2026: NFS-e de honorários da Nilma na 284 E no tomador)
  if (d.copias && d.copias.length) {
    const feitas = [];
    for (const c of d.copias) {
      const outro = cad.porCod.get(c.cliente);
      if (!outro || outro.codigo === cli.codigo) continue;
      const base = c.caminho ? Object.assign({}, d, { caminho: c.caminho, fiscal: null }) : c.fiscal ? Object.assign({}, d, { fiscal: c.fiscal }) : d;
      const dc = destinoNoCliente(base, outro, c.comoCliente || 'doc', cad, d.anoRaiz);
      if (dc.erro) { d.evidencias.push('cópia em ' + outro.codigo + ' - ' + outro.razao + ' não feita: ' + dc.erro.motivo + (dc.erro.evidencia ? ' (' + dc.erro.evidencia + ')' : '')); continue; }
      feitas.push({ cliente: outro.codigo, clienteNome: outro.razao, pastaCliente: dc.pastaCliente, criarPastaCliente: dc.criarPastaCliente, destinoRelativo: dc.destinoRelativo, nomeFinal: d.nomeFinal, anoRaiz: d.anoRaiz });
    }
    d.copias = feitas;
  }
  if (d.ocr && !d.ocr.erro) {
    // texto que veio de OCR (PDF escaneado): no máximo 0,90; leitura ruim do Tesseract (< 60%) fica abaixo do limiar
    // com OCR, tipo/banco/competência tirados só do nome do arquivo não bastam: abaixo do limiar
    // (Vitor, 29/10/2026) o documento constitutivo ou pessoal (contrato social, CNH/RG/CPF do sócio, cartão CNPJ) com OCR fraco, quando a pasta de origem dá o
    // cliente com certeza (o código e o nome conferem no cadastro: d.ocrFracoOk, posto pela migração): a leitura ruim do Tesseract não derruba o arquivo; o CNPJ de
    // outra empresa ou o nome de outro titular lido no texto continua vencendo a pasta (isso é decidido antes, e este caso nem chega aqui)
    // (Vitor, 05/11/2026) o que sobra do zip de MOVIMENTO vai pelo nome do arquivo por decisão dele ("Sim, pelo nome"): o OCR não derruba (d.peloMovimento)
    // (Vitor, 09/11/2026, decisão 4) o pagamento pelo nome do arquivo com o OCR acima de 60% e o cliente confirmado pelo conteúdo (o CNPJ ou a razão social dele lidos no
    // documento: d.clienteNoConteudo, posto em decidirFornecedor): o nome do arquivo não derruba; abaixo de 60% continua como estava
    const pagamentoConfirmado = d.clienteNoConteudo === true && d.ocr.confianca > 60;
    if (pagamentoConfirmado) d.evidencias.push('pagamento pelo nome do arquivo com OCR acima de 60% e o cliente confirmado pelo conteúdo: o nome não limita a confiança (Vitor, 09/11/2026, decisão 4)');
    const teto = !d.peloMovimento && !pagamentoConfirmado && ((d.ocr.confianca < 60 && !d.ocrFracoOk) || d.evidencias.some(e => /pelo nome do arquivo/.test(e))) ? 0.8 : OCR_TETO;
    d.confianca = Math.min(d.confianca || 0, teto);
    d.evidencias.push('texto por OCR (Tesseract ' + d.ocr.confianca + '%): confiança limitada a ' + teto);
  }
  d.confianca = Math.round((d.confianca || 0) * 100) / 100;
  if (d.confianca < LIMIAR) return comMotivoDoCodigo(Object.assign(d, { acao: 'NAO_IDENTIFICADO', motivo: 'CONFIANCA_ABAIXO_DO_LIMIAR', destinoSugerido: (d.anoRaiz && d.anoRaiz !== ANO_DAS_PASTAS ? d.anoRaiz + '\\' : '') + d.destinoRelativo + '\\' + d.nomeFinal, copias: [] }));
  // a pasta do ano que nasce aqui vale para os próximos da mesma execução (e do mesmo cadastro em memória)
  for (const x of [d].concat(d.copias || [])) if (x.criarPastaCliente && x.anoRaiz && x.anoRaiz !== ANO_DAS_PASTAS) { const doAno = pastasDoAno(cad, x.anoRaiz); if (!doAno.base && !doAno.pastas.has(x.cliente != null ? x.cliente : d.cliente)) { doAno.pastas.set(x.cliente != null ? x.cliente : d.cliente, x.pastaCliente); doAno.todas.push(x.pastaCliente); } }
  return d;
}

// Dicionário §4.4: código curto de cada motivo (o que o relatório mostra)
const CODIGOS = {
  CLIENTE_NAO_LOCALIZADO: 'E101', CLIENTE_AMBIGUO: 'E102', EVENTO_SEM_ORIGINAL: 'E103', REGIME_INDEFINIDO: 'E104', SETOR_INDETERMINADO: 'E105', CONFIANCA_ABAIXO_DO_LIMIAR: 'E106',
  REGIME_SEM_ESPECIALISTA: 'E108', ANO_INDETERMINADO: 'E308', ANO_FORA_DA_FAIXA: 'E309', PASTA_DO_ANO_SEM_CNPJ: 'E110', PISTA_DA_PASTA_DIVERGE: 'E111', VOCABULARIO_AUSENTE: 'E201', TIPO_INCOMPATIVEL_COM_REGIME: 'E202', EMITENTE_INDETERMINADO: 'E205',
  COMPETENCIA_AUSENTE: 'E303', VALOR_AUSENTE: 'E304', BANCO_AUSENTE: 'E305', BANCO_NAO_CADASTRADO_NO_CLIENTE: 'E306', CONTEUDO_ILEGIVEL: 'E307', CONTEUDO_SEM_TEXTO: 'E307', MENSAGEM_DA_SEFAZ: 'E402',
  IDENTICO_JA_ARQUIVADO: 'E401', PDF_COMPOSTO_NAO_SEPARADO: 'E701', FERRAMENTA_EXTRACAO_AUSENTE: 'E703', ARQUIVO_COMPACTADO_CORROMPIDO: 'E704',
};
function comMotivoDoCodigo(d) { if (d.motivo) d.codigo = CODIGOS[d.motivo] || null; return d; }

// ---------------------------------------------------------------------------------------------------------------------
// para medir contra a história: o "tipo" de um destino já arquivado pela rotina antiga
// ---------------------------------------------------------------------------------------------------------------------
/** "G:\Meu Drive\2026\58 - X\CONTÁBIL\EXTRATOS\2026\06\BANCÁRIOS\SICOOB" → { codigo: 58, tipo: 'EXTRATO', resto: 'CONTÁBIL/…' } */
function tipoDoDestino(destino) {
  const partes = String(destino || '').replace(/\\/g, '/').split('/').filter(Boolean);
  const i = partes.findIndex(p => /^\d+\s*-\s*/.test(p));
  if (i < 0) return { codigo: null, tipo: 'FORA_DA_ARVORE', resto: partes.join('/') };
  const codigo = +/^(\d+)/.exec(partes[i])[1];
  const resto = partes.slice(i + 1);
  const r = norm(resto.join('/'));
  let tipo = 'OUTROS';
  const regras = [
    [/\bXML\/(NF-E|NFC-E|CT-E|NFS-E)\/EVENTOS/, m => 'XML ' + m[1].replace('NF-E', 'NF-e').replace('NFC-E', 'NFC-e').replace('CT-E', 'CT-e').replace('NFS-E', 'NFS-e') + ' EVENTOS'],
    [/\bXML\/(NF-E|NFC-E|CT-E|NFS-E)/, m => 'XML ' + m[1].replace('NF-E', 'NF-e').replace('NFC-E', 'NFC-e').replace('CT-E', 'CT-e').replace('NFS-E', 'NFS-e')],
    [/EXTRATOS\/\d{4}\/[\d-]+\/BANCARIOS/, () => 'EXTRATO'], [/EXTRATOS\/\d{4}\/[\d-]+\/COMPROVANTES/, () => 'COMPROVANTE'],
    [/EXTRATOS\/\d{4}\/[\d-]+\/APLICACOES/, () => 'APLICACOES'], [/EXTRATOS\/\d{4}\/[\d-]+\/MAQUININHAS/, () => 'MAQUININHAS'],
    [/EXTRATOS\/\d{4}\/\d{2}$/, () => 'FATURA CARTAO'], [/RECEBIMENTO DE CLIENTES/, () => 'RECEBIMENTO DE CLIENTES'],
    [/DOCUMENTOS FISCAIS\/EMITIDOS\/NFC-E/, () => 'NFC-e PDF'], [/DOCUMENTOS FISCAIS\/.*RELATORIO MENSAL/, () => 'RELATORIO DE NOTAS'],
    [/DOCUMENTOS FISCAIS/, () => 'NOTA PDF'], [/\d\d\. DAS$/, () => 'DAS'], [/\d\d\. DARF$/, () => 'DARF'], [/\d\d\. DAE$/, () => 'DAE'], [/\d\d\. DAM$/, () => 'DAM'],
    [/IMPOSTOS\/FGTS|DEPARTAMENTO PESSOAL\/\d{2}\/FGTS/, () => 'FGTS'], [/SPED FISCAL/, () => 'SPED FISCAL'], [/SPED CONTRIBUICOES/, () => 'SPED CONTRIBUIÇÕES'], [/SINTEGRA/, () => 'SINTEGRA'],
    [/LIVROS FISCAIS/, () => 'LIVRO_FISCAL'], [/DEFIS/, () => 'DEFIS'], [/\bECF\b/, () => 'ECF'], [/REGISTRO DE LIVROS/, () => 'BALANCETE'],
    [/DOCUMENTOS CONSTITUTIVOS/, () => 'DOC CONSTITUTIVO'], [/CERTIFICADO DIGITAL/, () => 'CERTIFICADO DIGITAL'], [/CERTIDOES/, () => 'CERTIDAO'],
    [/FOLHA DE PAGAMENTO|DEPARTAMENTO PESSOAL\/\d{2}\/FOLHA$/, () => 'FOLHA'], [/DEPARTAMENTO PESSOAL\/\d{2}\/PRO-LABORE$/, () => 'PRO-LABORE'], [/RELATORIOS LJ/, () => 'RELATORIO LJ'], [/PARCELAMENTOS/, () => 'PARCELAMENTO'],
    [/NOTAS DE SERVICO RECEBIDAS/, () => 'NFS-e PDF'], [/PAGAMENTOS DE FORNECEDORES/, () => 'FATURA FORNECEDOR'], [/OPERACOES DE CREDITO/, () => 'OPERACAO DE CREDITO'],
    [/VENDA DE ATIVOS/, () => 'VENDA DE ATIVOS'], [/PAPEIS DE TRABALHO/, () => 'PAPEL DE TRABALHO'], [/INFORME DE RENDIMENTOS/, () => 'INFORME DE RENDIMENTOS'], [/OUTROS DOCUMENTOS/, () => 'OUTROS DOCUMENTOS'], [/GUIAS/, () => 'GUIA (layout antigo)'],
  ];
  for (const [re, f] of regras) { const m = re.exec(r); if (m) { tipo = f(m); break; } }
  return { codigo, tipo, resto: resto.join('/') };
}

module.exports = {
  pagamentoDoMovimento, fornecedorDoNomeDoArquivo, fornecedorDoNomeSemData, LIMIAR, RAIZ_CLIENTES, ARVORE, PASTAS_MENSAIS, ehPastaMensal, SUB_RECEBIDOS, subDoRecebidoPeloNome, semDataCompleta, periodoPelasDatas, ehFoto, REGRAS_PDF, BANCOS, ANUAIS, ofxCompetencia, anoDaEntrega, ANO_MINIMO, ANO_DAS_PASTAS, anoDaPasta, pastasDoAno, partesDoCaminho, comMotivoDoCodigo,
  ehLivroContabil, anoDoLivro, decidirSpedAnual, semAcento, norm, chaveNome, nomeNormalizado, nomeSeguro, so, dataBr, valorBr, competenciaSolta, competenciaDoNome, competenciaDaPasta, periodoEscrito,
  cnpjValido, cpfValido, documentosDoTexto, docNoBlocoDoTitular, titularImpresso, titularEntre, relatorioAegro, mesNumericoDaPasta, clientePeloEmail, raizesDoTexto, mascarasDoTexto,
  regimeCanonico, montarCadastro, comAnosEMapa, clientesDoDoc, clienteDaPasta, grupoDaPasta, pagamentoDeFornecedor, clientesPeloNomeNoTexto,
  confirmado, pastaParecida, bancoDoTexto, bancoDoNome, lerXml, classificarXml, camposDaGuia,
  contasDoTexto, clientePelaConta, numeroDeConta, mesmaConta, bancoDoCadastro, contasDoDocumento, contasDoNome, clientesPelasContas, decidir, decidir0, descarteDaImagem, pelaPastaENome, perfilDoDocumento, tipoDoDestino,
  // a decisão do admin no nads (arquivador-manual.js) passa pelo mesmo último passo: a árvore do regime e a pasta do cliente
  finalizar, beneficiariosDoBoleto, beneficiariosDaFoto,
  ehGadoVivo, ncmsDaNota, emitenteDaAvulsa, paginasDoFimDaCedula, fimDaCedula, paginasDaCedulaDoCartorio, textoDaCedulaDoCartorio, comprovanteDaTaxaRural, clienteDoTextoENaPasta, produtorSemCadastro, PASTA_SEM_CADASTRO, ultimoRecurso, clienteCertoDaOrigem, mesDoNomeDaPasta, papelDaGtaPeloNome, papelDaGta, mesDoDaeDaGta,
};
