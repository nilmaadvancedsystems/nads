// O PDF do relatório do PGDAS-D, uma página A4 (15/12/2026: "um relatório bem bonito visualmente" para mandar ao cliente).
// Desenha os dados de tarefas.sieg.relatorioDoExtrato com o pdf-lib, sem navegador (como a DANFE e a DANFSe), para o
// mesmo desenho sair na tela (pré-visualização) e no robô (o envio). Tudo é medido do alto da folha, em pontos.
// Cabe em uma página sempre: mede primeiro (ensaio), tira o gráfico dos meses se faltar espaço e, se ainda assim não
// couber, falha (nunca quebra em duas páginas nem corta): quem chama avisa.
import type { tarefas } from '@nads/core';
import type { PDFFont, PDFPage, RGB } from 'pdf-lib';
import { LOGO_NILMA_JPG_BASE64, LOGO_NILMA_PROPORCAO } from './relatorioPgdasLogo';

type Relatorio = tarefas.sieg.RelatorioPgdas;

const A4 = { largura: 595.28, altura: 841.89 };
const MARGEM = 36;

const dinheiro = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const porcento = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
/** 45.000 → "45 mil"; 1.250.000 → "1,25 mi": o rótulo curto do alto de cada barra */
const abreviado = (v: number) => (v >= 1000000 ? (v / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi' : v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil' : String(Math.round(v)));

/** Quebra o texto em linhas que cabem na largura (por palavras; uma palavra maior que a largura fica inteira). */
export function quebrarTexto(texto: string, fonte: Pick<PDFFont, 'widthOfTextAtSize'>, tamanho: number, largura: number): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? atual + ' ' + palavra : palavra;
    if (atual && fonte.widthOfTextAtSize(tentativa, tamanho) > largura) { linhas.push(atual); atual = palavra; } else atual = tentativa;
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [''];
}

export async function desenharRelatorioPgdas(r: Relatorio): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Resumo do Simples Nacional ' + r.periodo + ' - ' + r.empresa.nome);
  doc.setAuthor('Nilma Contabilidade');
  doc.setCreator('nads');
  const pagina: PDFPage = doc.addPage([A4.largura, A4.altura]);
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedJpg(Uint8Array.from(atob(LOGO_NILMA_JPG_BASE64), c => c.charCodeAt(0)));

  const vermelho: RGB = rgb(0.706, 0.149, 0.176);
  const vermelhoClaro: RGB = rgb(0.98, 0.9, 0.9);
  const grafite: RGB = rgb(0.13, 0.13, 0.15);
  const cinza: RGB = rgb(0.42, 0.42, 0.45);
  const fundo: RGB = rgb(0.955, 0.955, 0.96);
  const linha: RGB = rgb(0.85, 0.85, 0.87);
  const branco: RGB = rgb(1, 1, 1);
  const cinzaClaro: RGB = rgb(0.78, 0.78, 0.81);
  const cinzaMedio: RGB = rgb(0.38, 0.38, 0.42);
  const rosa: RGB = rgb(0.9, 0.62, 0.64);
  const L = A4.largura - 2 * MARGEM;

  const linhasRodape = r.rodape.flatMap(t => quebrarTexto(t, fonte, 6.8, L));
  const yRodape = A4.altura - MARGEM + 6 - (16 + linhasRodape.length * 9);

  /**
   * Percorre o desenho inteiro. seco = só mede (nada é desenhado) e devolve até onde a tabela chegou; o ensaio decide se
   * o gráfico dos meses cabe antes do desenho de verdade.
   */
  function percorrer(seco: boolean, comGrafico: boolean, compacto: boolean, tributosNumaLinha = compacto): number {
    // y em pontos a partir do ALTO da folha
    const yPdf = (y: number) => A4.altura - y;
    const texto = (s: string, x: number, y: number, tam: number, f: PDFFont = fonte, cor: RGB = grafite) => { if (!seco) pagina.drawText(s, { x, y: yPdf(y), size: tam, font: f, color: cor }); };
    const textoADireita = (s: string, xDireita: number, y: number, tam: number, f: PDFFont = fonte, cor: RGB = grafite) => texto(s, xDireita - f.widthOfTextAtSize(s, tam), y, tam, f, cor);
    const textoCentro = (s: string, xCentro: number, y: number, tam: number, f: PDFFont = fonte, cor: RGB = grafite) => texto(s, xCentro - f.widthOfTextAtSize(s, tam) / 2, y, tam, f, cor);
    const caixa = (x: number, y: number, w: number, h: number, cor: RGB) => { if (!seco) pagina.drawRectangle({ x, y: yPdf(y + h), width: w, height: h, color: cor }); };
    const moldura = (x: number, y: number, w: number, h: number, cor: RGB, borda: RGB) => { if (!seco) pagina.drawRectangle({ x, y: yPdf(y + h), width: w, height: h, color: cor, borderColor: borda, borderWidth: 0.7 }); };
    const traco = (x1: number, y1: number, x2: number, y2: number, espessura: number, cor: RGB, tracejado?: number[]) => { if (!seco) pagina.drawLine({ start: { x: x1, y: yPdf(y1) }, end: { x: x2, y: yPdf(y2) }, thickness: espessura, color: cor, dashArray: tracejado }); };

    // ---------- cabeçalho: faixa no alto, logo, título e o período ----------
    caixa(0, 0, A4.largura, 7, vermelho);
    const alturaLogo = 50;
    const larguraLogo = alturaLogo / LOGO_NILMA_PROPORCAO;
    if (!seco) pagina.drawImage(logo, { x: MARGEM, y: yPdf(20 + alturaLogo), width: larguraLogo, height: alturaLogo });
    textoADireita('Resumo do Simples Nacional', MARGEM + L, 42, 20, negrito, grafite);
    textoADireita('Período de apuração ' + r.periodo, MARGEM + L, 60, 10.5, negrito, vermelho);
    traco(MARGEM, 82, MARGEM + L, 82, 0.8, linha);

    let y = 94;
    if (r.rascunho) {
      caixa(MARGEM, y, L, 18, vermelhoClaro);
      textoCentro('RASCUNHO: a regra do IBS/CBS ainda não foi validada pelo Fiscal. Não enviar ao cliente.', MARGEM + L / 2, y + 12.5, 8.5, negrito, vermelho);
      y += 26;
    }

    // ---------- a empresa, num painel escuro, com o DAS em destaque ----------
    const wDas = r.das ? 158 : 0;
    const wTexto = L - 34 - (r.das ? wDas + 12 : 0);
    const nomeL = quebrarTexto(r.empresa.nome, negrito, 14, wTexto).slice(0, 2);
    const local = [r.empresa.municipio && r.empresa.uf ? r.empresa.municipio + '/' + r.empresa.uf : r.empresa.municipio, r.empresa.regime].filter(Boolean).join(' · ');
    const ativL = quebrarTexto('Atividades: ' + r.atividades.join('; '), fonte, 8.6, wTexto);
    const hHero = Math.max(compacto ? 68 : 80, 20 + nomeL.length * 17 + 15 + ativL.length * 11.5 + 12);
    caixa(MARGEM, y, L, hHero, grafite);
    caixa(MARGEM, y, 4.5, hHero, vermelho);
    let yy = y + 24;
    nomeL.forEach((l, k) => texto(l, MARGEM + 18, yy + k * 17, 14, negrito, branco));
    yy += (nomeL.length - 1) * 17 + 15;
    texto('CNPJ ' + r.empresa.cnpj + (local ? ' · ' + local : ''), MARGEM + 18, yy, 9, fonte, cinzaClaro);
    yy += 14;
    ativL.forEach((l, k) => texto(l, MARGEM + 18, yy + k * 11.5, 8.6, fonte, branco));
    if (r.das) {
      const xD = MARGEM + L - wDas;
      traco(xD - 8, y + 14, xD - 8, y + hHero - 14, 0.6, cinzaMedio);
      texto('DAS DO PERÍODO', xD + 4, y + 24, 6.8, negrito, cinzaClaro);
      texto(dinheiro(r.das.valor), xD + 4, y + 45, 17, negrito, branco);
      texto('vencimento ' + r.das.vencimento, xD + 4, y + 59, 8.5, fonte, cinzaClaro);
    }
    y += hHero + 14;

    // ---------- os três destaques do faturamento ----------
    const gap = 10;
    const wCartao = (L - 2 * gap) / 3;
    const hCartao = compacto ? 64 : 72;
    const cartoes = [
      { rotulo: 'FATURAMENTO DOS ÚLTIMOS 12 MESES (RBT12)', valor: dinheiro(r.faturamento.rbt12), nota: 'soma dos 12 meses antes de ' + r.periodo, faixa: false },
      { rotulo: 'MÉDIA MENSAL', valor: dinheiro(r.faturamento.media), nota: 'RBT12 ÷ ' + r.faturamento.mesesNaMedia + ' meses', faixa: false },
      { rotulo: 'FAIXA DO SIMPLES NACIONAL', valor: r.faturamento.faixa + 'ª faixa', nota: r.faturamento.faixaTexto.replace(/^\d+ª faixa: /, ''), faixa: true },
    ];
    cartoes.forEach((c, i) => {
      const x = MARGEM + i * (wCartao + gap);
      moldura(x, y, wCartao, hCartao, branco, linha);
      caixa(x, y, wCartao, 3.5, vermelho);
      quebrarTexto(c.rotulo, negrito, 6.8, wCartao - 22).forEach((l, k) => texto(l, x + 12, y + 16 + k * 8, 6.8, negrito, cinza));
      texto(c.valor, x + 12, y + 44, 16.5, negrito, grafite);
      if (c.faixa) {
        // as 6 faixas do Simples: preenchidas até a atual
        const wSeg = (wCartao - 24 - 5 * 2.5) / 6;
        for (let f = 0; f < 6; f++) caixa(x + 12 + f * (wSeg + 2.5), y + 50, wSeg, 3.5, f < r.faturamento.faixa ? vermelho : linha);
        texto(c.nota, x + 12, y + 64, 7.2, fonte, cinza);
      } else texto(c.nota, x + 12, y + 60, 7.2, fonte, cinza);
    });
    y += hCartao + 16;

    // ---------- o uso do limite anual ----------
    texto('Uso do limite anual de ' + dinheiro(r.faturamento.limite).replace(',00', '') + ': ' + porcento(r.faturamento.percentualDoLimite), MARGEM, y + 8, 9, negrito, grafite);
    const yBarra = y + 15;
    caixa(MARGEM, yBarra, L, 8, linha);
    caixa(MARGEM, yBarra, Math.max(2, (L * r.faturamento.percentualDoLimite) / 100), 8, vermelho);
    const xSub = MARGEM + (L * r.faturamento.sublimite) / r.faturamento.limite;
    caixa(xSub - 0.5, yBarra - 3, 1, 14, grafite);
    textoADireita('sublimite estadual ' + dinheiro(r.faturamento.sublimite).replace(',00', ''), xSub - 4, yBarra + 21, 7, fonte, cinza);
    y = yBarra + 32;

    // ---------- o gráfico do mês do PA e dos 11 antes ----------
    if (comGrafico && r.meses.length) {
      const hGrafico = 104;
      texto('Faturamento mês a mês', MARGEM, y + 8, 9, negrito, grafite);
      textoADireita('linha tracejada: média mensal de ' + dinheiro(r.faturamento.media), MARGEM + L, y + 8, 7.5, fonte, cinza);
      const topo = y + 22;
      const hBarraMax = 58;
      const base = topo + hBarraMax + 2;
      const maximo = Math.max(...r.meses.map(m => m.valor), 1);
      const n = r.meses.length;
      const gapB = 7;
      const wBarra = (L - (n - 1) * gapB) / n;
      r.meses.forEach((m, i) => {
        const x = MARGEM + i * (wBarra + gapB);
        const h = Math.max(1.5, (m.valor / maximo) * hBarraMax);
        caixa(x, base - h, wBarra, h, m.valor === maximo ? vermelho : rosa);
        textoCentro(abreviado(m.valor), x + wBarra / 2, base - h - 3, 6.4, negrito, grafite);
        textoCentro(m.rotulo.slice(0, 3) + m.rotulo.slice(5), x + wBarra / 2, base + 9, 6.6, fonte, cinza);
      });
      traco(MARGEM, base, MARGEM + L, base, 0.7, linha);
      const yMedia = base - (r.faturamento.media / maximo) * hBarraMax;
      if (r.faturamento.media <= maximo) {
        traco(MARGEM, yMedia, MARGEM + L, yMedia, 0.7, cinza, [2.5, 2]);
      }
      y += hGrafico + 6;
    }

    // ---------- o mês do PA e os 11 antes, em duas colunas ----------
    const wCol = (L - 14) / 2;
    const hLinha = compacto ? 13 : 15.5;
    const metade = Math.ceil(r.meses.length / 2);
    [0, 1].forEach(c => {
      const x = MARGEM + c * (wCol + 14);
      caixa(x, y, wCol, 17, grafite);
      texto('Mês', x + 8, y + 12, 8.5, negrito, branco);
      textoADireita('Faturamento', x + wCol - 8, y + 12, 8.5, negrito, branco);
      r.meses.slice(c * metade, (c + 1) * metade).forEach((m, i) => {
        const yl = y + 17 + i * hLinha;
        if (i % 2 === 1) caixa(x, yl, wCol, hLinha, fundo);
        texto(m.rotulo, x + 8, yl + 11, 9, fonte, grafite);
        textoADireita(dinheiro(m.valor), x + wCol - 8, yl + 11, 9, fonte, grafite);
      });
    });
    y += 17 + metade * hLinha;
    caixa(MARGEM, y, L, 20, vermelhoClaro);
    texto('Total de ' + r.meses[0].rotulo + ' a ' + r.periodo, MARGEM + 8, y + 13.5, 9.5, negrito, vermelho);
    textoADireita(dinheiro(r.totalDosMeses), MARGEM + L - 8, y + 13.5, 10.5, negrito, vermelho);
    y += 20 + (compacto ? 10 : 18);

    // ---------- as alíquotas de cada atividade (sem título: a tabela fala por si) ----------
    const colunas = [
      { titulo: 'Atividade (Anexo)', w: 0, alinha: 'e' as const },
      { titulo: 'Receita no mês', w: 86, alinha: 'd' as const },
      { titulo: 'Alíquota efetiva total no DAS', w: 86, alinha: 'd' as const },
      { titulo: 'Destaque de IBS/CBS na NF', w: 120, alinha: 'c' as const },
    ];
    // (18/12/2026) as parcelas equivalentes à CBS e ao IBS saíram da tabela: o ISS, o ICMS, o PIS e a COFINS têm a parte deles
    colunas[0].w = L - colunas.slice(1).reduce((s, c) => s + c.w, 0);
    const xCol: number[] = [];
    colunas.reduce((x, c) => { xCol.push(x); return x + c.w; }, MARGEM);
    const titulos = colunas.map(c => quebrarTexto(c.titulo, negrito, 6.8, c.w - 10));
    const hCab = 8 * Math.max(...titulos.map(t => t.length)) + 11;
    caixa(MARGEM, y, L, hCab, grafite);
    colunas.forEach((c, i) => titulos[i].forEach((l, k) => {
      const yy = y + 13 + k * 8;
      if (c.alinha === 'e') texto(l, xCol[i] + 6, yy, 6.8, negrito, branco);
      else if (c.alinha === 'c') textoCentro(l, xCol[i] + c.w / 2, yy, 6.8, negrito, branco);
      else textoADireita(l, xCol[i] + c.w - 6, yy, 6.8, negrito, branco);
    }));
    y += hCab;
    r.aliquotas.forEach((a, i) => {
      const nome = quebrarTexto(a.atividade, fonte, compacto ? 7.8 : 8.5, colunas[0].w - 12);
      const dest = quebrarTexto(a.destaque, fonte, 7.5, colunas[3].w - 10);
      const n = Math.max(nome.length, dest.length);
      const h = compacto ? Math.max(18, 9.5 * n + 6) : Math.max(26, 11 * n + 10);
      const meio = y + h / 2 + 3;
      if (i % 2 === 1) caixa(MARGEM, y, L, h, fundo);
      nome.forEach((l, k) => texto(l, xCol[0] + 6, meio - ((nome.length - 1) * (compacto ? 9.5 : 11)) / 2 + k * (compacto ? 9.5 : 11), compacto ? 7.8 : 8.5, fonte, grafite));
      textoADireita(dinheiro(a.receita), xCol[1] + colunas[1].w - 6, meio, 8.5, fonte, grafite);
      caixa(xCol[2] + 8, meio - 9, colunas[2].w - 12, 14, vermelhoClaro);
      textoADireita(porcento(a.aliquotaEfetiva), xCol[2] + colunas[2].w - 6, meio, 9.5, negrito, vermelho);
      dest.forEach((l, k) => textoCentro(l, xCol[3] + colunas[3].w / 2, meio - ((dest.length - 1) * 11) / 2 + k * 11, 7.5, fonte, grafite));
      y += h;
    });
    traco(MARGEM, y, MARGEM + L, y, 0.6, linha);
    y += compacto ? 10 : 16;

    // ---------- ISS, ICMS, PIS e COFINS, cada um à parte (18/12/2026: "separe o ISS e ICMS e PIS e COFINS") ----------
    texto('ISS, ICMS, PIS e COFINS no DAS de ' + r.periodo + ', e o IBS e a CBS', MARGEM, y + 8, 9, negrito, grafite);
    textoADireita('valor no mês e o quanto pesa sobre a receita do mês', MARGEM + L, y + 8, 7.5, fonte, cinza);
    y += 16;
    const gapT = tributosNumaLinha ? 6 : 10;
    const ibsCbs = [
      { nome: 'CBS', de: 'PIS + COFINS', v: r.ibsCbs.cbs },
      { nome: 'IBS', de: 'ICMS + ISS', v: r.ibsCbs.ibs },
    ];
    if (tributosNumaLinha) {
      // sem espaço (muitas atividades, ou para o gráfico caber): os quatro tributos e a CBS e o IBS numa linha só, de seis quadros
      const quadros = [
        ...r.tributosSeparados.map(t => ({ rotulo: t.tributo, valor: dinheiro(t.valor), nota: porcento(t.percentualDaReceita) + ' da receita', escuro: false })),
        ...ibsCbs.map(b => ({ rotulo: b.nome + ' (' + b.de + ')', valor: porcento(b.v.aliquota), nota: dinheiro(b.v.valor), escuro: true })),
      ];
      const w6 = (L - (quadros.length - 1) * gapT) / quadros.length;
      const h6 = 36;
      quadros.forEach((q, i) => {
        const x = MARGEM + i * (w6 + gapT);
        if (q.escuro) caixa(x, y, w6, h6, grafite); else moldura(x, y, w6, h6, branco, linha);
        caixa(x, y, 3, h6, vermelho);
        texto(q.rotulo, x + 9, y + 11, 6.2, negrito, q.escuro ? cinzaClaro : cinza);
        texto(q.valor, x + 9, y + 24, 9.5, negrito, q.escuro ? branco : grafite);
        texto(q.nota, x + 9, y + 32, 6.2, fonte, q.escuro ? cinzaClaro : cinza);
      });
      y += h6;
    } else {
      const nT = r.tributosSeparados.length;
      const wT = (L - (nT - 1) * gapT) / Math.max(1, nT);
      const hT = 46;
      r.tributosSeparados.forEach((t, i) => {
        const x = MARGEM + i * (wT + gapT);
        moldura(x, y, wT, hT, branco, linha);
        caixa(x, y, 3.5, hT, vermelho);
        texto(t.tributo, x + 12, y + 13, 7.5, negrito, cinza);
        texto(dinheiro(t.valor), x + 12, y + 30, 13, negrito, grafite);
        texto(porcento(t.percentualDaReceita) + ' da receita', x + 12, y + 41, 7.2, fonte, cinza);
      });
      y += hT + 10;

      // ---------- a CBS e o IBS com a alíquota (18/12/2026, o Fiscal: "onde aparece o IBS e CBS com as alíquotas?") ----------
      const hIbs = 42;
      const wIbs = (L - gapT) / 2;
      ibsCbs.forEach((b, i) => {
        const x = MARGEM + i * (wIbs + gapT);
        caixa(x, y, wIbs, hIbs, grafite);
        caixa(x, y, 3.5, hIbs, vermelho);
        texto(b.nome + ' · alíquota equivalente no DAS', x + 14, y + 14, 7.5, negrito, cinzaClaro);
        texto('= ' + b.de + ': ' + dinheiro(b.v.valor), x + 14, y + hIbs - 9, 7.5, fonte, cinzaClaro);
        textoADireita(porcento(b.v.aliquota), x + wIbs - 14, y + hIbs / 2 + 7, 20, negrito, branco);
      });
      y += hIbs;
    }

    // ---------- rodapé: fontes e base legal ----------
    traco(MARGEM, yRodape, MARGEM + L, yRodape, 0.6, linha);
    linhasRodape.forEach((l, i) => texto(l, MARGEM, yRodape + 12 + i * 9, 6.8, fonte, cinza));
    caixa(0, A4.altura - 6, A4.largura, 6, grafite);
    if (r.rascunho && !seco) pagina.drawText('RASCUNHO', { x: 110, y: yPdf(560), size: 96, font: negrito, color: vermelho, opacity: 0.07, rotate: degrees(35) });
    return y;
  }

  // do mais bonito ao mais apertado: com o gráfico; com o gráfico e os tributos numa linha; sem o gráfico; sem o gráfico e compacto
  // (18/12/2026) antes de tirar o gráfico, os tributos e a CBS e o IBS vão numa linha só
  const comGrafico = r.meses.length > 0;
  const niveis = [
    { grafico: comGrafico, compacto: false, numaLinha: false }, { grafico: comGrafico, compacto: false, numaLinha: true },
    { grafico: false, compacto: false, numaLinha: false }, { grafico: false, compacto: true, numaLinha: true },
  ];
  const nivel = niveis.find(n => percorrer(true, n.grafico, n.compacto, n.numaLinha) + 10 <= yRodape);
  if (!nivel) throw new Error('O relatório não coube em uma página (há atividades demais para o espaço).');
  percorrer(false, nivel.grafico, nivel.compacto, nivel.numaLinha);
  return doc.save();
}
