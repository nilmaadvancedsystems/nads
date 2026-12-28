// O PDF do CT-e (DACTE) a partir do XML, no robô e sem navegador, como a DANFE (danfePdf.ts). O dono, 28/12/2026: "Cte nao vai
// pdf" (o .zip do SIEG só levava o PDF da NF-e, da NFC-e e da NFS-e). Os quadros e a ordem são os do DACTE em retrato que as
// transportadoras imprimem: canhoto, emitente, chave, as partes, a carga, os componentes do frete, o imposto, os documentos
// levados e as observações. O que não cabe nos documentos e nas observações continua em outra folha. O CT-e OS (modelo 67) sai no mesmo desenho.
import { ehChave } from '@nads/core/formatos';
import { blocos, cepFormatado, CODE128, dataEHora, decimais, documento, foneFormatado, numero, rs, tag, texto, valoresDoCodigo } from './danfePdf';

const MODAL: Record<string, string> = { '01': 'Rodoviário', '02': 'Aéreo', '03': 'Aquaviário', '04': 'Ferroviário', '05': 'Dutoviário', '06': 'Multimodal' };
const TIPO: Record<string, string> = { 0: 'Normal', 1: 'Complemento de valores', 2: 'Anulação', 3: 'Substituição', 5: 'Simplificado', 6: 'Substituição simplificado' };
const SERVICO: Record<string, string> = { 0: 'Normal', 1: 'Subcontratação', 2: 'Redespacho', 3: 'Redespacho intermediário', 4: 'Serviço vinc. multimodal', 6: 'Transporte de pessoas', 7: 'Transporte de valores', 8: 'Excesso de bagagem' };
const PAPEL: Record<string, [string, string]> = { 0: ['Remetente', 'rem'], 1: ['Expedidor', 'exped'], 2: ['Recebedor', 'receb'], 3: ['Destinatário', 'dest'] };
const CST: Record<string, string> = {
  '00': '00 - Tributação normal ICMS', 20: '20 - Tributação com BC reduzida do ICMS', 40: '40 - ICMS isenção', 41: '41 - ICMS não tributada', 45: '45 - ICMS isento, não tributado ou diferido',
  51: '51 - ICMS diferido', 60: '60 - ICMS cobrado por substituição tributária', 90: '90 - ICMS outros',
};
const UNIDADE: Record<string, string> = { '00': 'M3', '01': 'KG', '02': 'TON', '03': 'UN', '04': 'L', '05': 'MMBTU' };

/** a primeira das tags que tem conteúdo */
const primeira = (x: string, ...nomes: string[]) => nomes.map(n => tag(x, n)).find(Boolean) || '';
const cidadeUf = (cidade: string, uf: string) => [cidade, uf].filter(Boolean).join(' - ');

function parte(x: string) {
  const e = primeira(x, 'enderEmit', 'enderReme', 'enderExped', 'enderReceb', 'enderDest', 'enderToma');
  const compl = texto(e, 'xCpl');
  return {
    nome: texto(x, 'xNome'), doc: documento(texto(x, 'CNPJ') || texto(x, 'CPF')), ie: texto(x, 'IE'),
    // o complemento que a transportadora encheu de asteriscos não diz nada
    rua: [texto(e, 'xLgr'), texto(e, 'nro')].filter(Boolean).join(', ') + (/[^\s*.-]/.test(compl) ? ' - ' + compl : ''),
    bairro: texto(e, 'xBairro'), cidade: cidadeUf(texto(e, 'xMun'), texto(e, 'UF')), cep: cepFormatado(texto(e, 'CEP')), pais: texto(e, 'xPais') || (e ? 'BRASIL' : ''),
    fone: foneFormatado(texto(x, 'fone')),
  };
}

/** o que o DACTE mostra, já com as máscaras (null = o XML não é CT-e) */
export function modeloDoDacte(xml: string) {
  const inf = /<(?:\w+:)?infCte\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?infCte>/.exec(xml);
  if (!inf) return null;
  const x = inf[2];
  const ide = tag(x, 'ide');
  const compl = tag(x, 'compl');
  const norm = tag(x, 'infCTeNorm');
  const carga = tag(norm, 'infCarga');
  const prest = tag(x, 'vPrest');
  const imp = tag(x, 'imp');
  const icms = tag(imp, 'ICMS');
  const ibsCbs = tag(imp, 'IBSCBS');
  const prot = tag(xml, 'infProt');
  const recebido = dataEHora(texto(prot, 'dhRecbto'));
  const emissao = dataEHora(texto(ide, 'dhEmi'));
  const papel = PAPEL[texto(tag(ide, 'toma3') || tag(ide, 'toma03'), 'toma')];
  const outro = tag(ide, 'toma4') || tag(x, 'toma');
  const xObs = texto(compl, 'xObs');
  // as observações do contribuinte e do fisco que o texto livre já não repetiu
  const obs = [xObs, ...[...compl.matchAll(/<(?:\w+:)?Obs(?:Cont|Fisco)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Obs(?:Cont|Fisco)>/g)].map(m => texto(m[1], 'xTexto')).filter(t => t && !xObs.includes(t))].filter(Boolean);
  const cst = texto(icms, 'CST');
  const docs: [string, string, string][] = [
    ...blocos(norm, 'infNFe').map((d): [string, string, string] => { const c = texto(d, 'chave'); return ['NF-e', c, ehChave(c) ? c.slice(22, 25) + '/' + c.slice(25, 34) : '']; }),
    ...blocos(norm, 'infNF').map((d): [string, string, string] => ['NF', parte(tag(x, 'rem')).doc, texto(d, 'serie') + '/' + texto(d, 'nDoc')]),
    ...blocos(norm, 'infOutros').map((d): [string, string, string] => [texto(d, 'descOutros') ? 'Outros' : 'Doc.', texto(d, 'descOutros'), texto(d, 'nDoc')]),
    ...['idDocAntEle', 'infCteComp', 'infCteSub'].flatMap(g => blocos(x, g)).map((d): [string, string, string] => { const c = texto(d, 'chCTe') || texto(d, 'chCte'); return ['CT-e', c, ehChave(c) ? c.slice(22, 25) + '/' + c.slice(25, 34) : '']; }),
  ];
  const seguros = blocos(x, 'seg');
  return {
    chave: ((/Id="CTe(\d{6}[A-Z\d]{12}\d{26})"/.exec(inf[1])) || [])[1] || '',
    qr: texto(xml, 'qrCodCTe'),
    modelo: texto(ide, 'mod'), serie: texto(ide, 'serie'), numero: texto(ide, 'nCT'), emissao: (emissao.data + ' ' + emissao.hora).trim(),
    modal: MODAL[texto(ide, 'modal')] || '', tipo: TIPO[texto(ide, 'tpCTe')] || '', servico: SERVICO[texto(ide, 'tpServ')] || '',
    papel: papel ? papel[0] : outro ? 'Outro' : '',
    cfop: [texto(ide, 'CFOP'), texto(ide, 'natOp')].filter(Boolean).join(' - '),
    protocolo: prot ? texto(prot, 'nProt') + ' - ' + recebido.data + ' ' + recebido.hora : '',
    inicio: cidadeUf(texto(ide, 'xMunIni'), texto(ide, 'UFIni')), fim: cidadeUf(texto(ide, 'xMunFim'), texto(ide, 'UFFim')),
    suframa: texto(tag(x, 'dest'), 'ISUF'), emitente: parte(tag(x, 'emit')),
    remetente: parte(tag(x, 'rem')), destinatario: parte(tag(x, 'dest')), expedidor: parte(tag(x, 'exped')), recebedor: parte(tag(x, 'receb')),
    tomador: parte(papel ? tag(x, papel[1]) : outro),
    produto: texto(carga, 'proPred') || texto(tag(norm, 'infServico'), 'xDescServ'), outrasDaCarga: texto(carga, 'xOutCat'), valorDaCarga: rs(numero(carga, 'vCarga')),
    medidas: blocos(carga, 'infQ').map(q => ({ nome: texto(q, 'tpMed'), quanto: decimais(numero(q, 'qCarga'), 0, 4) + ' ' + (UNIDADE[texto(q, 'cUnid')] || '') })),
    seguro: seguros.map(s => [texto(s, 'xSeg'), texto(s, 'nApol') && 'apólice ' + texto(s, 'nApol')].filter(Boolean).join(', ')).filter(Boolean).join('; '),
    componentes: blocos(prest, 'Comp').map(c => ({ nome: texto(c, 'xNome'), valor: rs(numero(c, 'vComp')) })),
    total: rs(numero(prest, 'vTPrest')), receber: rs(numero(prest, 'vRec')),
    icms: {
      situacao: CST[cst] || cst || (texto(icms, 'indSN') === '1' ? 'Simples Nacional' : ''),
      base: rs(numero(icms, 'vBC') ?? numero(icms, 'vBCOutraUF')), aliquota: rs(numero(icms, 'pICMS') ?? numero(icms, 'pICMSOutraUF')), valor: rs(numero(icms, 'vICMS') ?? numero(icms, 'vICMSOutraUF')),
      reducao: rs(numero(icms, 'pRedBC') ?? numero(icms, 'pRedBCOutraUF')), st: rs(numero(icms, 'vICMSSTRet')),
    },
    ibs: rs(numero(ibsCbs, 'vIBS')), cbs: rs(numero(ibsCbs, 'vCBS')),
    docs, obs: obs.join(' | '), rntrc: texto(norm, 'RNTRC'), entrega: dataEHora(texto(tag(compl, 'Entrega'), 'dProg')).data,
    homologacao: texto(ide, 'tpAmb') === '2',
  };
}

const [LARG, ALT] = [595.28, 841.89];
const M = 14;
const W = LARG - 2 * M;
const FIM = ALT - M;

export async function desenharDacte(xml: string): Promise<Uint8Array> {
  const d = modeloDoDacte(xml);
  if (!d) throw new Error('não é CT-e');
  const [{ PDFDocument, StandardFonts, rgb }, qrcode] = await Promise.all([import('pdf-lib'), import('qrcode')]);
  const doc = await PDFDocument.create();
  doc.setTitle('DACTE ' + d.numero);
  doc.setProducer('nads');
  const fonte = await doc.embedFont(StandardFonts.TimesRoman);
  const negrito = await doc.embedFont(StandardFonts.TimesRomanBold);
  const preto = rgb(0, 0, 0);
  const aceitos = new Set(fonte.getCharacterSet());
  const limpo = (t: string) => Array.from(t.replace(/\s+/g, ' ')).map(c => (aceitos.has(c.codePointAt(0) as number) ? c : '?')).join('');
  const largura = (t: string, tam: number, f = fonte) => f.widthOfTextAtSize(t, tam);
  let pag = doc.addPage([LARG, ALT]);

  const caixa = (x: number, y: number, w: number, h: number) => pag.drawRectangle({ x, y: ALT - y - h, width: w, height: h, borderColor: preto, borderWidth: 0.4 });
  /** o texto encolhe para caber em w (até a metade; daí corta) */
  function escrever(bruto: string, x: number, base: number, tam: number, w = Infinity, f = fonte, al: 'e' | 'c' | 'd' = 'e') {
    let t = limpo(bruto);
    if (!t.trim()) return;
    const l = largura(t, tam, f);
    if (l > w) tam = Math.max(tam / 2, (tam * w) / l);
    while (t.length > 1 && largura(t, tam, f) > w + 0.1) t = t.slice(0, -1);
    const lt = largura(t, tam, f);
    pag.drawText(t, { x: al === 'e' ? x : al === 'c' ? x + (w - lt) / 2 : x + w - lt, y: ALT - base, size: tam, font: f, color: preto });
  }
  const quebrar = (bruto: string, tam: number, w: number) => {
    const linhas: string[] = [];
    let atual = '';
    for (let p of limpo(bruto).split(' ')) {
      while (largura(p, tam) > w) {
        let n = p.length - 1;
        while (n > 1 && largura(p.slice(0, n), tam) > w) n--;
        if (atual) linhas.push(atual);
        atual = '';
        linhas.push(p.slice(0, n));
        p = p.slice(n);
      }
      const junto = atual ? atual + ' ' + p : p;
      if (largura(junto, tam) <= w) atual = junto;
      else { linhas.push(atual); atual = p; }
    }
    return atual ? [...linhas, atual] : linhas;
  };
  /** um quadro com o título em cima e o valor em negrito */
  function campo(x: number, y: number, w: number, h: number, rotulo: string, valor: string, al: 'e' | 'c' | 'd' = 'e') {
    caixa(x, y, w, h);
    escrever(rotulo, x + 2.5, y + 6.5, 5.8, w - 5);
    escrever(valor, x + 2.5, y + h - 4, 8, w - 5, negrito, al);
  }
  const faixa = (y: number, t: string) => { caixa(M, y, W, 10); escrever(t, M, y + 7.4, 6.6, W, fonte, 'c'); return y + 10; };
  /** uma linha de campos: [título, valor, fração da largura] */
  const linha = (y: number, h: number, campos: [string, string, number][], al: 'e' | 'c' | 'd' = 'e') => {
    let x = M;
    for (const [r, v, f] of campos) { campo(x, y, W * f, h, r, v, al); x += W * f; }
    return y + h;
  };

  const folhas: { pag: typeof pag; x: number; w: number; base: number }[] = [];
  /** o quadro de cima (o emitente, o DACTE, a chave e o QR Code), igual em todas as folhas */
  function topo(y: number): number {
    const e = d!.emitente;
    const we = W * 0.4, xd = M + we, wq = 92, wd = W - we - wq;
    caixa(M, y, we, 98);
    escrever(e.nome, M + 6, y + 30, 11, we - 12, negrito, 'c');
    [e.rua, [e.bairro, e.cep, e.cidade].filter(Boolean).join(' - '), e.fone && 'Fone/Fax: ' + e.fone, 'CNPJ/CPF: ' + e.doc + (e.ie ? '   Insc. Estadual: ' + e.ie : '')].filter(Boolean)
      .forEach((t, i) => escrever(t, M + 6, y + 45 + i * 10, 7.5, we - 12, fonte, 'c'));
    caixa(xd, y, wd * 0.7, 32);
    escrever('DACTE', xd, y + 12, 12, wd * 0.7, negrito, 'c');
    escrever(d!.modelo === '67' ? 'Documento Auxiliar do Conhecimento de Transporte' : 'Documento Auxiliar do Conhecimento', xd + 3, y + 20, 7, wd * 0.7 - 6, fonte, 'c');
    escrever(d!.modelo === '67' ? 'Eletrônico para Outros Serviços' : 'de Transporte Eletrônico', xd + 3, y + 28, 7, wd * 0.7 - 6, fonte, 'c');
    campo(xd + wd * 0.7, y, wd * 0.3, 32, 'MODAL', d!.modal, 'c');
    let x = xd;
    for (const [r, v, f] of [['MODELO', d!.modelo, 0.13], ['SÉRIE', d!.serie, 0.11], ['NÚMERO', d!.numero, 0.26], ['FL', '', 0.12], ['DATA E HORA DE EMISSÃO', d!.emissao, 0.38]] as [string, string, number][]) {
      campo(x, y + 32, wd * f, 22, r, v, 'c');
      if (r === 'FL') folhas.push({ pag, x, w: wd * f, base: y + 50 });
      x += wd * f;
    }
    caixa(xd, y + 54, wd, 44);
    if (ehChave(d!.chave)) {
      const barras = Array.from(valoresDoCodigo(d!.chave).map(v => CODE128[v]).join(''), Number);
      const passo = (wd - 20) / barras.reduce((s, n) => s + n, 0);
      let bx = xd + 10;
      barras.forEach((n, i) => { if (i % 2 === 0) pag.drawRectangle({ x: bx, y: ALT - (y + 92), width: n * passo, height: 32, color: preto }); bx += n * passo; });
    }
    caixa(M + W - wq, y, wq, 98);
    if (d!.qr) {
      // as casas pretas seguidas viram um traço só (o arquivo fica menor)
      const { size, data } = qrcode.create(d!.qr, { errorCorrectionLevel: 'M' }).modules;
      const lado = (wq - 12) / size;
      let tracos = '';
      for (let l = 0; l < size; l++) for (let c = 0; c < size; c++) {
        if (!data[l * size + c]) continue;
        const ini = c;
        while (c + 1 < size && data[l * size + c + 1]) c++;
        tracos += 'M' + ini + ' ' + l + 'h' + (c - ini + 1) + 'v1h-' + (c - ini + 1) + 'z';
      }
      pag.drawSvgPath(tracos, { x: M + W - wq + 6, y: ALT - (y + 9), scale: lado, color: preto, borderWidth: 0 });
    }
    y += 98;
    campo(M, y, we / 2, 22, 'TIPO DO CT-E', d!.tipo, 'c');
    campo(M + we / 2, y, we / 2, 22, 'TIPO DO SERVIÇO', d!.servico, 'c');
    campo(xd, y, W - we, 22, 'CHAVE DE ACESSO', d!.chave.replace(/(.{4})(?=.)/g, '$1 '), 'c');
    y += 22;
    campo(M, y, we / 2, 22, 'TOMADOR DO SERVIÇO', d!.papel, 'c');
    campo(M + we / 2, y, we / 2, 22, 'INSC. SUFRAMA DO DESTINATÁRIO', d!.suframa, 'c');
    campo(xd, y, W - we, 22, 'PROTOCOLO DE AUTORIZAÇÃO DE USO', d!.protocolo, 'c');
    y += 22;
    campo(M, y, we, 22, 'CFOP - NATUREZA DA PRESTAÇÃO', d!.cfop);
    caixa(xd, y, W - we, 22);
    escrever('Consulta de autenticidade no portal nacional do CT-e, no site da Sefaz Autorizadora,', xd, y + 9, 7, W - we, fonte, 'c');
    escrever('ou em http://www.cte.fazenda.gov.br', xd, y + 17.5, 7, W - we, fonte, 'c');
    return y + 22;
  }

  // o canhoto
  let y = M;
  caixa(M, y, W, 10);
  escrever('DECLARO QUE RECEBI OS VOLUMES DESTE CONHECIMENTO EM PERFEITO ESTADO PELO QUE DOU POR CUMPRIDO O PRESENTE CONTRATO DE TRANSPORTE', M + 2, y + 7.4, 6.6, W - 4, fonte, 'c');
  y += 10;
  campo(M, y, W * 0.25, 17, 'NOME', '');
  campo(M, y + 17, W * 0.25, 17, 'RG', '');
  campo(M + W * 0.25, y, W * 0.3, 34, 'ASSINATURA / CARIMBO', '');
  campo(M + W * 0.55, y, W * 0.28, 17, 'TÉRMINO DA PRESTAÇÃO - DATA/HORA', '');
  campo(M + W * 0.55, y + 17, W * 0.28, 17, 'INÍCIO DA PRESTAÇÃO - DATA/HORA', '');
  caixa(M + W * 0.83, y, W * 0.17, 34);
  escrever('CT-e', M + W * 0.83, y + 11, 10, W * 0.17, negrito, 'c');
  escrever('Nº ' + d.numero, M + W * 0.83 + 3, y + 21, 8, W * 0.17 - 6, fonte, 'c');
  escrever('Série ' + d.serie, M + W * 0.83, y + 30, 8, W * 0.17, fonte, 'c');
  y += 38;
  pag.drawLine({ start: { x: M, y: ALT - y }, end: { x: M + W, y: ALT - y }, thickness: 0.4, color: preto, dashArray: [3, 2] });
  y = topo(y + 4);

  y = linha(y, 21, [['INÍCIO DA PRESTAÇÃO', d.inicio, 0.5], ['TÉRMINO DA PRESTAÇÃO', d.fim, 0.5]]);
  type Parte = typeof d.remetente;
  function quadroDaParte(x: number, topoDele: number, w: number, titulo: string, p: Parte) {
    caixa(x, topoDele, w, 50);
    const dado = (rotulo: string, valor: string, ax: number, i: number, aw: number, recuo: number) => {
      const base = topoDele + 8 + i * 9.4;
      escrever(rotulo, ax, base, 6, recuo - 2);
      escrever(valor, ax + recuo, base, 7.4, aw - recuo, negrito);
    };
    const xe = x + 2.5, we = w - 5, xm = xe + we * 0.62, wm = we * 0.38;
    dado(titulo, p.nome, xe, 0, we, 46);
    dado('ENDEREÇO', [p.rua, p.bairro].filter(Boolean).join(' - '), xe, 1, we, 46);
    dado('MUNICÍPIO', p.cidade, xe, 2, we * 0.6, 46); dado('CEP', p.cep, xm, 2, wm, 26);
    dado('CNPJ/CPF', p.doc, xe, 3, we * 0.6, 46); dado('IE', p.ie, xm, 3, wm, 26);
    dado('PAÍS', p.pais, xe, 4, we * 0.6, 46); dado('FONE', p.fone, xm, 4, wm, 26);
  }
  quadroDaParte(M, y, W / 2, 'REMETENTE', d.remetente);
  quadroDaParte(M + W / 2, y, W / 2, 'DESTINATÁRIO', d.destinatario);
  y += 50;
  quadroDaParte(M, y, W / 2, 'EXPEDIDOR', d.expedidor);
  quadroDaParte(M + W / 2, y, W / 2, 'RECEBEDOR', d.recebedor);
  y += 50;
  quadroDaParte(M, y, W, 'TOMADOR', d.tomador);
  y += 50;

  y = linha(y, 21, [['PRODUTO PREDOMINANTE', d.produto, 0.5], ['OUTRAS CARACTERÍSTICAS DA CARGA', d.outrasDaCarga, 0.28], ['VALOR TOTAL DA MERCADORIA', d.valorDaCarga, 0.22]]);
  // as medidas da carga, seis por linha
  for (let i = 0; i < Math.max(d.medidas.length, 1) && i < 12; i += 6) {
    const seis = Array.from({ length: 6 }, (_, k) => d.medidas[i + k]);
    y = linha(y, 21, seis.map((q): [string, string, number] => [q ? q.nome : i || d.medidas.length ? '' : 'QUANTIDADE', q ? q.quanto : '', 1 / 6]));
  }
  if (d.seguro) y = linha(y, 21, [['SEGURO', d.seguro, 1]]);

  y = faixa(y, 'COMPONENTES DO VALOR DA PRESTAÇÃO DO SERVIÇO');
  const linhasDeComp = Math.max(4, Math.ceil(d.componentes.length / 3));
  const altComp = 6 + linhasDeComp * 9.5;
  const wc = (W * 0.8) / 3;
  for (let c = 0; c < 3; c++) {
    caixa(M + c * wc, y, wc, altComp);
    d.componentes.filter((_, i) => i % 3 === c).forEach((k, i) => {
      escrever(k.nome, M + c * wc + 3, y + 10 + i * 9.5, 7, wc * 0.65);
      escrever(k.valor, M + c * wc + wc * 0.68, y + 10 + i * 9.5, 7, wc * 0.32 - 4, fonte, 'd');
    });
  }
  campo(M + W * 0.8, y, W * 0.2, altComp / 2, 'VALOR TOTAL DO SERVIÇO', d.total, 'd');
  campo(M + W * 0.8, y + altComp / 2, W * 0.2, altComp / 2, 'VALOR A RECEBER', d.receber, 'd');
  y += altComp;

  y = faixa(y, 'INFORMAÇÕES RELATIVAS AO IMPOSTO');
  const comIbs = !!(d.ibs || d.cbs);
  y = linha(y, 21, [['SITUAÇÃO TRIBUTÁRIA', d.icms.situacao, comIbs ? 0.28 : 0.36], ['BASE DE CÁLCULO', d.icms.base, 0.14], ['ALÍQ. ICMS', d.icms.aliquota, 0.1], ['VALOR ICMS', d.icms.valor, 0.14],
    ['% RED. BC ICMS', d.icms.reducao, comIbs ? 0.1 : 0.12], ['ICMS ST', d.icms.st, comIbs ? 0.08 : 0.14], ...(comIbs ? [['IBS', d.ibs, 0.08], ['CBS', d.cbs, 0.08]] as [string, string, number][] : [])]);

  // o pé da primeira folha: as observações (até 8 linhas) e o modal; os documentos ficam com o que sobrar
  const TAM_OBS = 7;
  const linhasObs = quebrar(d.obs, TAM_OBS, W - 14);
  const naPrimeira = Math.min(Math.max(linhasObs.length, 3), 8);
  const altObs = 6 + naPrimeira * 8;
  const pe = 10 + altObs + 10 + 21 + 34;
  const colunas = (y0: number, fim: number, lista: typeof d.docs) => {
    const cabem = Math.max(0, Math.floor((fim - y0 - 12) / 9)) * 2;
    for (let c = 0; c < 2; c++) {
      const x = M + (c * W) / 2, w = W / 2;
      caixa(x, y0, w, fim - y0);
      escrever('TIPO DOC', x + 3, y0 + 7, 5.8); escrever('CNPJ/CHAVE', x + 38, y0 + 7, 5.8); escrever('SÉRIE/NRO. DOCUMENTO', x, y0 + 7, 5.8, w - 3, fonte, 'd');
      lista.slice(0, cabem).filter((_, i) => i % 2 === c).forEach(([tipo, chave, num], i) => {
        const base = y0 + 17 + i * 9;
        escrever(tipo, x + 3, base, 7, 33); escrever(chave, x + 38, base, 7, w - 105); escrever(num, x + w - 64, base, 7, 61, fonte, 'd');
      });
    }
    return lista.slice(cabem);
  };
  y = faixa(y, 'DOCUMENTOS ORIGINÁRIOS');
  let restoDocs = colunas(y, Math.max(y + 12, FIM - pe), d.docs);
  y = faixa(Math.max(y + 12, FIM - pe), 'OBSERVAÇÕES');
  caixa(M, y, W, altObs);
  linhasObs.slice(0, naPrimeira).forEach((l, i) => escrever(l, M + 3, y + 9 + i * 8, TAM_OBS));
  let restoObs = linhasObs.slice(naPrimeira);
  y = faixa(y + altObs, 'DADOS ESPECÍFICOS DO MODAL ' + d.modal.toUpperCase());
  y = linha(y, 21, [['RNTRC DA EMPRESA', d.rntrc, 0.3], ['DATA PREVISTA DE ENTREGA', d.entrega, 0.3], ['', '', 0.4]]);
  campo(M, y, W * 0.7, 34, 'USO EXCLUSIVO DO EMISSOR DO CT-E', '');
  campo(M + W * 0.7, y, W * 0.3, 34, 'RESERVADO AO FISCO', '');

  // o que não coube
  while (restoDocs.length || restoObs.length) {
    pag = doc.addPage([LARG, ALT]);
    y = topo(M);
    if (restoDocs.length) {
      y = faixa(y, 'DOCUMENTOS ORIGINÁRIOS (CONTINUAÇÃO)');
      restoDocs = colunas(y, FIM, restoDocs);
    } else {
      y = faixa(y, 'OBSERVAÇÕES (CONTINUAÇÃO)');
      caixa(M, y, W, FIM - y);
      const cabem = Math.floor((FIM - y - 10) / 8);
      restoObs.slice(0, cabem).forEach((l, i) => escrever(l, M + 3, y + 9 + i * 8, TAM_OBS));
      restoObs = restoObs.slice(cabem);
    }
  }
  const total = doc.getPageCount();
  folhas.forEach((f, i) => { pag = f.pag; escrever((i + 1) + '/' + total, f.x, f.base, 8, f.w, negrito, 'c'); });
  if (d.homologacao) for (const p of doc.getPages()) p.drawText('SEM VALOR FISCAL', { x: 120, y: 300, size: 40, font: negrito, color: rgb(0.8, 0.8, 0.8) });
  return doc.save();
}
