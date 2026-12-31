// O que sobra em NÃO IDENTIFICADOS e estava na pasta de trabalho do escritório ("<CLIENTE>\2024\05-2024\Saídas\CFOP 5405.xls"): 31/12/2026.
//
// O conteúdo decide primeiro (arquivador-regras.js); depois o mapa da migração. Só quando os dois não decidem, a pasta de trabalho diz: o cliente
// (o nome exato ou o código conferido), o ano e o mês, e a gaveta (Entradas, Saídas, Financeiro, Impostos). O destino é sempre uma pasta que já
// existe na árvore, com uma nova, aprovada pelo dono em 31/12/2026: FISCAL\<regime>\PAPÉIS DE TRABALHO\AAAA\MM, da conferência fiscal.
//
// Na dúvida, null: o arquivo continua onde está. Ficam de fora o extrato e o comprovante que depende do banco, a multa e o parcelamento ambiental
// (ficaNi), o documento que traz o CNPJ/CPF só de outro cliente, a foto, e o que não tem o ano.
'use strict';
const R = require('./arquivador-regras');

const PASTA = 'PAPÉIS DE TRABALHO';
// os motivos em que o cliente está em dúvida (ambíguo, divergente, conta em dois clientes) não entram: aqui só falta saber o tipo ou um campo dele
const MOTIVOS = new Set(['TIPO_NAO_RECONHECIDO', 'VOCABULARIO_AUSENTE', 'CONTEUDO_SEM_TEXTO', 'CONTEUDO_ILEGIVEL', 'COMPETENCIA_AUSENTE', 'ANO_INDETERMINADO', 'FORMATO_SEM_REGRA', 'EMITENTE_INDETERMINADO',
  'CONFIANCA_ABAIXO_DO_LIMIAR', 'VENCIMENTO_AUSENTE', 'VALOR_AUSENTE', 'BANCO_AUSENTE', 'BANCO_NAO_CADASTRADO_NO_CLIENTE']);
const MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const dois = n => String(n).padStart(2, '0');
const limpo = s => R.norm(String(s || '')).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

/** O ano e o mês das pastas ("2024\05-2024", "2025\06", "2014\Agosto"), ou só o ano ("DOCUMENTOS\…\2019"), ou null. */
function quando(rel) {
  const c = R.anoDaPasta(rel);
  if (!c || c.mes) return c;
  const partes = R.partesDoCaminho(rel).slice(0, -1).map(limpo);
  const i = partes.lastIndexOf(String(c.ano)), m = i >= 0 && partes[i + 1] ? MESES.indexOf(partes[i + 1]) : -1;
  return m >= 0 ? { ano: c.ano, mes: m + 1 } : c;
}

/** A chave de acesso (44 dígitos, com o dígito verificador certo) do nome do arquivo ou, sendo uma só, do texto. */
function chaveDe(nome, texto) {
  const vale = ch => {
    if (!/^(1[1-7]|2[1-9]|3[1-35]|4[1-3]|5[0-3])\d{42}$/.test(ch) || !/^(55|65)$/.test(ch.slice(20, 22)) || +ch.slice(4, 6) < 1 || +ch.slice(4, 6) > 12) return false;
    let s = 0, p = 2;
    for (let i = 42; i >= 0; i--) { s += +ch[i] * p; p = p === 9 ? 2 : p + 1; }
    const dv = 11 - (s % 11);
    return +ch[43] === (dv > 9 ? 0 : dv);
  };
  const n = /(?:^|\D)(\d{44})(?!\d)/.exec(nome);
  if (n && vale(n[1])) return n[1];
  const achadas = new Set((String(texto || '').match(/(?:\d[ .]?){44}(?!\d)/g) || []).map(x => x.replace(/\D/g, '')).filter(vale));
  return achadas.size === 1 ? [...achadas][0] : null;
}

/** A conferência fiscal do escritório, pelo nome do arquivo ou pela pasta. */
const CONFERENCIA_NO_NOME = /^CF[OP]P?S? ?\d{4}|\bCORRECOES\b|\bCORRIGIR\b|\bSINTEGRA\b|^ARROZ\b|MONOFASIC|RELATORIO GERENCIAL|E-?RECUPERADOR|\bCONFERENCIA\b|RELATORIO (DE )?VENDAS|^RELATORIO NFC?-?E\b|^WFISCAL|RELATORIO GERENCIA\b|^RELATORIO DE CUPOM|^NOTAS FALTANTES|^EXCEL-NFE|^ALTERAR CFOP/;
const CONFERENCIA_NA_PASTA = /^CONSULTORIA|- CONSULTORIA$|^CONFEREN?CIA|^CONF\.? (DE )?PRODUTOS|MONOFASIC|RELATORIOS DA AUDITORIA|^NOTAS SOLICITADAS/;
// quem cobra, pelo nome do arquivo do escritório: a pasta do fornecedor
const CONTAS = [[/\bCOPASA\b/, 'COPASA'], [/\bCEMIG\b/, 'CEMIG'], [/\bTIM\b/, 'TIM'], [/\bOI( FIXO)?\b/, 'OI'], [/\bMICROTELL?\b/, 'MICROTEL'], [/^(FATURA )?INTERNET\b/, 'INTERNET'], [/\bACE TAIOBEIRAS\b|^ASSOCIACAO COMERCIAL\b/, 'ACE TAIOBEIRAS']];

/**
 * entrada: a das regras ({ nome, rel, texto, … }); d: a decisão que ficou em NAO_IDENTIFICADO. → a decisão pronta (ARQUIVAR) ou null (continua como está).
 */
function decidir(entrada, ctx, d) {
  if (!d || d.acao !== 'NAO_IDENTIFICADO' || d.ficaNi || d.contaAmbigua || !MOTIVOS.has(d.motivo)) return null;
  const nome = String(entrada.nome || ''), rel = entrada.rel || nome, cad = ctx.cadastro;
  const ext = ((/\.([a-z0-9]+)$/i.exec(nome) || [])[1] || '').toLowerCase();
  if (!/^(pdf|docx?|xlsx?|csv|txt|rtf|elf)$/.test(ext)) return null;
  const n = limpo(nome.replace(/\.[a-z0-9]{2,5}$/i, ''));
  const pastas = R.partesDoCaminho(rel).slice(0, -1).map(limpo);
  if (/\bEXTRATOS?\b(?! (DE )?COMPENSACAO)|\bSENHAS?\b|\bMULTAS?\b|\bCNH\b/.test(n) || pastas.some(p => /\bEXTRATOS?\b|^BANCO\b|^GRAVACOES DO ROBO|\bIEF\b|\bSEMAD\b|\bFEAM\b/.test(p))) return null;

  const bruto = Array.isArray(entrada.texto) ? entrada.texto.join('\n') : String(entrada.texto || entrada.txt || '');
  const ev = (d.evidencias || []).filter(e => !/pelo nome do arquivo/.test(e));
  const x = R.clienteCertoDaOrigem(entrada, cad, bruto, ev);
  if (!x || !cad.porCod.has(x.cliente)) return null;
  const c = cad.porCod.get(x.cliente), raiz = String(c.doc || '').length === 14 ? c.doc.slice(0, 8) : null;
  const meu = cod => cod === x.cliente || (raiz && String((cad.porCod.get(cod) || {}).doc || '').slice(0, 8) === raiz);
  // o conteúdo achou outro cliente, ou só traz o CNPJ/CPF de outros: não é deste
  if (d.cliente != null && !meu(+d.cliente)) return null;
  const doTexto = R.documentosDoTexto(bruto).flatMap(y => R.clientesDoDoc(y.doc, cad));
  if (doTexto.length && !doTexto.some(meu)) return null;

  const q0 = quando(rel);
  const entradas = pastas.some(p => /^ENTRADAS?$/.test(p)), saidas = pastas.some(p => /^(NFS )?SAIDAS?$/.test(p));
  const ultima = pastas.filter(p => !/^(PDF|IMPORTADOS|\d+)$/.test(p)).pop() || '';
  const financeiro = pastas.some(p => /^(FINANCEIRO|DESPESAS)$/.test(p)), impostos = pastas.some(p => /^IMPOSTOS$|^DAE SEM PAGAMENTO/.test(p));
  const planilha = /^(xlsx?|csv)$/.test(ext), pdf = ext === 'pdf';
  const comp = q0 && q0.mes ? { mes: q0.mes, ano: q0.ano } : null;
  // nas pastas por ano, o papel que tem o mesmo nome todo mês ganha o mês na frente
  const comMes = c0 => (c0 && c0.mes && !R.competenciaDoNome(nome) && !MESES.some(m => n.includes(m)) ? dois(c0.mes) + '-' + c0.ano + ' - ' + nome : nome);
  const fim = (o, porque) => {
    const r = R.finalizar(Object.assign({ acao: 'ARQUIVAR', cliente: x.cliente, comoCliente: 'pastaConferida', confianca: Math.min(x.conf, 0.9), ocrFracoOk: true, nomeOriginal: nome, nomeFinal: nome,
      ocr: entrada.ocr || null, evidencias: ev.concat(porque + ' (pasta de trabalho do escritório, 31/12/2026)'), fonte: 'pasta de trabalho do escritório (31/12/2026)' }, o), ctx);
    return r && r.acao === 'ARQUIVAR' ? r : null;
  };
  const fornecedor = quem => comp && fim({ tipo: 'CONTA DE CONSUMO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'PAGAMENTOS DE FORNECEDORES', String(comp.ano), dois(comp.mes), quem], competencia: comp }, 'conta de ' + quem);
  const notas = (sub, tipo, porque, c0) => fim({ tipo, setor: 'FISCAL', fiscal: ['DOCS'].concat(sub), competencia: c0 || comp }, porque);
  const papel = porque => {
    // sem o mês na pasta, o do nome ("e-Recuperador_06-2018"); sem o ano nela, o que o nome termina dizendo ("Relatorio - 2019")
    const doNome = R.competenciaDoNome(nome), anoNoFim = /(?:^|\D)(20\d{2})$/.exec(n);
    const q = q0 && q0.mes ? q0 : doNome && (!q0 || doNome.ano === q0.ano) ? doNome : q0 || (anoNoFim ? { ano: +anoNoFim[1] } : null);
    if (!q || !c.regime) return null;
    // a mesma lista tirada para a NF-e e para a NFC-e do mês: o nome diz qual
    const modelo = pastas.some(p => /^NFC-?E$/.test(p)) ? 'NFC-e' : pastas.some(p => /^NF-?E$/.test(p)) ? 'NF-e' : null;
    const nomeFinal = modelo && !/NFC?-?E/.test(n) ? nome.replace(/(\.[a-z0-9]+)$/i, ' - ' + modelo + '$1') : nome;
    return fim({ tipo: 'PAPEL DE TRABALHO', setor: 'FISCAL', caminho: ['FISCAL', c.regime, PASTA, String(q.ano)].concat(q.mes ? [dois(q.mes)] : []), competencia: q.mes ? { mes: q.mes, ano: q.ano } : { ano: q.ano }, nomeFinal }, porque);
  };

  // 1. a nota com a chave de acesso: a chave diz o modelo, o mês e quem emitiu; a pasta não pode dizer o contrário
  const ch = pdf ? chaveDe(nome, bruto) : null;
  if (ch) {
    const minha = raiz && ch.slice(6, 14) === raiz, m = { mes: +ch.slice(4, 6), ano: 2000 + +ch.slice(2, 4) }, nfce = ch.slice(20, 22) === '65';
    if (/\bCCE\b|CARTA (DE )?CORRECAO/.test(n)) return notas([minha ? 'EMITIDOS' : 'RECEBIDOS', 'CANCELADAS'], 'CC-e PDF', 'carta de correção: o emitente pela chave de acesso', m);
    if (minha) return nfce ? notas(['EMITIDOS', 'NFC-e', String(m.ano), dois(m.mes)], 'NFC-e PDF', 'NFC-e emitida, pela chave de acesso', m) : notas(['EMITIDOS'], 'NF-e PDF', 'NF-e emitida, pela chave de acesso', m);
    if (nfce || (saidas && !entradas)) return null;
    return notas(['RECEBIDOS', 'NF-e'], 'NF-e PDF', 'NF-e recebida, pela chave de acesso', m);
  }

  // 2. o inventário e o balanço de estoque: a pasta que eles já têm
  if (q0 && !/COMPROVANTE/.test(n) && (/\bINVENTARIO(\b|\d)|^BALANCO (DE )?ESTOQUE/.test(n) || (planilha && pastas.includes('INVENTARIO')))) return fim({ tipo: 'PAPEL DE TRABALHO', setor: 'CONTABIL', caminho: ['CONTÁBIL', PASTA, String(q0.ano)], competencia: { ano: q0.ano } }, 'inventário');

  // 3. a carta de correção e a numeração inutilizada, sem a chave: o lado pela pasta
  const lado = saidas && !entradas ? 'EMITIDOS' : entradas && !saidas ? 'RECEBIDOS' : null;
  const conversa = /^GMAIL\b|SOLICIT|EMBASAMENTO|ESPELHO/.test(n);
  if (pdf && lado && comp && !conversa) {
    if (/\bCCE\b|^CARTA (DE )?COR?RECAO|^CARTA CRRECAO/.test(n)) return notas([lado, 'CANCELADAS'], 'CC-e PDF', 'carta de correção: ' + lado + ' pela pasta');
    if (lado === 'EMITIDOS' && /INUTILIZAD/.test(n)) return notas(['EMITIDOS', 'CANCELADAS'], 'INUTILIZACAO', 'numeração inutilizada');
  }

  // 4. a conferência fiscal, e a planilha, o Word e a conversa de dentro de Entradas e Saídas
  if (CONFERENCIA_NO_NOME.test(n) || pastas.some(p => CONFERENCIA_NA_PASTA.test(p))) return papel('conferência fiscal');
  if ((entradas || saidas) && !/COMPROVANTE|BOLETO/.test(n) && (planilha || /^RELATORIOS?\b/.test(n) || /^docx?$/.test(ext) || conversa)) return papel('planilha, relatório ou anotação de Entradas e Saídas');
  if (pdf && comp && /^GMAIL\b/.test(n)) return papel('conversa por e-mail do mês');

  // 5. as notas sem a chave: a gaveta do mês diz o que são
  if (pdf && lado && comp && !/COMPROVANTE|BOLETO|RELAT|DEVOL/.test(n) && !pastas.some(p => /DEVOL/.test(p))) {
    const quem = CONTAS.find(([re]) => re.test(n));
    if (lado === 'RECEBIDOS' && quem) return fornecedor(quem[1]);
    // a gaveta só vale para o que tem cara de nota: o número ou "NF" no começo do nome ("182.pdf", "NFE 349 - CANCELADA.pdf")
    if (!/^(\d|NF)/.test(n)) return null;
    if (/CANCELAD/.test(n) && /^NF(S|C)?-?E$/.test(ultima)) return notas([lado, 'CANCELADAS'], 'NOTA CANCELADA', 'nota cancelada da pasta ' + ultima);
    if (/^NFS-?E$/.test(ultima)) return notas(lado === 'RECEBIDOS' ? ['RECEBIDOS', 'NFS-e TOMADAS'] : ['EMITIDOS'], 'NFS-e PDF', 'nota de serviço da pasta ' + ultima);
    if (/^NF-?E$/.test(ultima)) return notas(lado === 'RECEBIDOS' ? ['RECEBIDOS', 'NF-e'] : ['EMITIDOS'], 'NF-e PDF', 'nota da pasta ' + ultima);
    if (/^NFC-?E$/.test(ultima) && lado === 'EMITIDOS') return notas(['EMITIDOS', 'NFC-e', String(comp.ano), dois(comp.mes)], 'NFC-e PDF', 'nota da pasta ' + ultima);
    // a nota de telefone e internet (modelos 21, 22 e 62): com as contas a pagar, como as que as regras já leem
    if (/^NF(COM|ST|SC)$/.test(ultima) && lado === 'RECEBIDOS') return fornecedor('COMUNICAÇÃO');
  }

  // 6. as guias e o parcelamento
  const daGuia = R.competenciaDoNome(nome);
  const mesDaGuia = daGuia && daGuia.mes ? daGuia : comp;
  if (pdf && mesDaGuia && (impostos || financeiro)) {
    if (/\bGNRE\b/.test(n) || (/\bDAE\b/.test(n) && /\bICMS\b/.test(n))) return fim({ tipo: 'DAE', setor: 'FISCAL', fiscal: ['DAE'], competencia: mesDaGuia }, 'guia do Estado (DAE ou GNRE) e o comprovante dela');
    if (c.regime === 'SIMPLES NACIONAL' && /COMPENSA(CAO|DO)|SALDO DISPONIVEL/.test(n) && comp) return fim({ tipo: 'COMPENSACAO', setor: 'FISCAL', caminho: ['FISCAL', c.regime, '11. COMPENSAÇÃO', String(comp.ano)], competencia: comp, nomeFinal: comMes(comp) }, 'compensação do Simples Nacional');
  }

  // o parcelamento do Simples e o da dívida ativa: o ano da pasta ou o da data dela ("SIMPLES NACIONAL 26.01.2026")
  if (pdf && pastas.some(p => /^PARCELAMENTOS?$/.test(p)) && !/COMPROVANTE/.test(n)) {
    const daData = pastas.map(p => /(?:^|\D)\d{2}\.\d{2}\.(20\d{2})$/.exec(p)).filter(Boolean).pop();
    const a = q0 ? q0.ano : daData ? +daData[1] : null;
    if (a) return fim({ tipo: 'PARCELAMENTO', setor: 'FISCAL', fiscal: pastas.includes('DIVIDA ATIVA') ? ['PARC', 'DÍVIDA ATIVA', String(a)] : ['PARC'], competencia: { ano: a } }, 'papel do parcelamento');
  }

  // 7. o Financeiro: as contas de consumo, os empréstimos e a relação do que foi pago
  if (comp) {
    const quem = financeiro && pdf && CONTAS.find(([re]) => re.test(n));
    if (quem) return fornecedor(quem[1]);
    if (financeiro && pdf && /\bPRONAMPE\b|\bBDMG\b/.test(n)) return fim({ tipo: 'OPERACAO DE CREDITO', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OPERAÇÕES DE CRÉDITO', String(comp.ano), 'EMPRÉSTIMO'], competencia: comp, nomeFinal: comMes(comp) }, 'parcela de empréstimo');
    if (/^CONTAS PAGAS\b|^RELACAO DE TITULOS\b/.test(n)) return fim({ tipo: 'OUTROS DOCUMENTOS', setor: 'CONTABIL', caminho: ['CONTÁBIL', 'OUTROS DOCUMENTOS', String(comp.ano)], competencia: comp, nomeFinal: comMes(comp) }, 'relação do que foi pago no mês');
  }
  return null;
}

module.exports = { decidir, quando, chaveDe, PASTA };
