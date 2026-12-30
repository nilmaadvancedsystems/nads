// O PDF que se entrega ao cliente (30/12/2026), no estilo do relatório do PGDAS-D: na primeira página, o ano da empresa (o que
// entrou, para onde foi e o lucro dos sócios); na segunda, o lucro mês a mês. Os números são os da planilha da DEFIS
// (defis.numerosDoCliente), e nada se calcula aqui. Tudo é medido do alto da folha, em pontos.
import { formatos, type defis } from '@nads/core';
import type { PDFFont, PDFPage, RGB } from 'pdf-lib';
import { quebrarTexto } from '../fiscal/partes/relatorioPgdasPdf';
import { LOGO_NILMA_JPG_BASE64, LOGO_NILMA_PROPORCAO } from '../fiscal/partes/relatorioPgdasLogo';

const A4 = { largura: 595.28, altura: 841.89 };
const MARGEM = 40;
const L = A4.largura - 2 * MARGEM;
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const dinheiro = (v: number) => (v < 0 ? '-' : '') + 'R$ ' + formatos.brl(Math.abs(v));
const porcento = (v: number) => (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
/** 51.194 → "51 mil": o rótulo do alto da barra */
const curto = (v: number) => (Math.abs(v) >= 999_500 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : Math.abs(v) >= 1e3 ? Math.round(v / 1e3) + ' mil' : String(Math.round(v)));
/** a fonte do PDF só tem as letras do português: o que passar disso (um emoji no nome digitado) derrubaria o arquivo */
const limpo = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();

/** Os nomes na coluna estreita: o primeiro e o último; se dois ficarem iguais, as iniciais do meio separam ("MARIA A. SANTOS"). */
export function nomesCurtos(nomes: readonly string[]): string[] {
  const partes = nomes.map(n => limpo(n).split(/\s+/));
  const curtos = partes.map(p => (p.length > 2 ? p[0] + ' ' + p[p.length - 1] : p.join(' ')));
  return curtos.map((n, i) => (curtos.filter(x => x === n).length < 2 || partes[i].length < 3 ? n
    : [partes[i][0], ...partes[i].slice(1, -1).filter(x => !/^(DA|DE|DO|DAS|DOS|E)$/i.test(x)).map(x => x[0] + '.'), partes[i][partes[i].length - 1]].join(' ')));
}

export async function desenharResumoDoAno(r: defis.NumerosDoCliente): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Resumo do ano de ' + r.ano + ' - ' + limpo(r.empresa));
  doc.setAuthor('Nilma Contabilidade');
  doc.setCreator('nads');
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedJpg(Uint8Array.from(atob(LOGO_NILMA_JPG_BASE64), c => c.charCodeAt(0)));
  const vermelho = rgb(0.706, 0.149, 0.176), rosa = rgb(0.9, 0.62, 0.64), grafite = rgb(0.13, 0.13, 0.15), cinza = rgb(0.42, 0.42, 0.45);
  const fundo = rgb(0.955, 0.955, 0.96), linha = rgb(0.85, 0.85, 0.87), branco = rgb(1, 1, 1), cinzaClaro = rgb(0.78, 0.78, 0.81);

  let pagina: PDFPage;
  const yPdf = (y: number) => A4.altura - y;
  const texto = (s: string, x: number, y: number, tam: number, f: PDFFont = fonte, cor: RGB = grafite) => { pagina.drawText(s, { x, y: yPdf(y), size: tam, font: f, color: cor }); };
  const aDireita = (s: string, x: number, y: number, tam: number, f: PDFFont = fonte, cor: RGB = grafite) => texto(s, x - f.widthOfTextAtSize(s, tam), y, tam, f, cor);
  const noCentro = (s: string, x: number, y: number, tam: number, f: PDFFont = fonte, cor: RGB = grafite) => texto(s, x - f.widthOfTextAtSize(s, tam) / 2, y, tam, f, cor);
  const caixa = (x: number, y: number, w: number, h: number, cor: RGB) => { pagina.drawRectangle({ x, y: yPdf(y + h), width: w, height: h, color: cor }); };
  const traco = (y: number, cor: RGB = linha, x = MARGEM, w = L) => { pagina.drawLine({ start: { x, y: yPdf(y) }, end: { x: x + w, y: yPdf(y) }, thickness: 0.7, color: cor }); };
  /** o texto encolhe até caber e, no menor tamanho, é cortado */
  const cabendo = (s: string, largura: number, tam: number, f: PDFFont, menor = 7): [string, number] => {
    let t = tam, x = limpo(s);
    while (t > menor && f.widthOfTextAtSize(x, t) > largura) t -= 0.5;
    if (f.widthOfTextAtSize(x, t) > largura) { while (x && f.widthOfTextAtSize(x + '...', t) > largura) x = x.slice(0, -1); x = x.trim() + '...'; }
    return [x, t];
  };
  const folha = (titulo: string, numero: number) => {
    pagina = doc.addPage([A4.largura, A4.altura]);
    caixa(0, 0, A4.largura, 7, vermelho);
    pagina.drawImage(logo, { x: MARGEM, y: yPdf(72), width: 50 / LOGO_NILMA_PROPORCAO, height: 50 });
    aDireita(titulo, MARGEM + L, 46, 20, negrito);
    aDireita('Ano de ' + r.ano, MARGEM + L, 64, 11, negrito, vermelho);
    traco(812);
    texto('Nilma Contabilidade', MARGEM, 825, 8, fonte, cinza);
    aDireita('Página ' + numero + ' de 2', MARGEM + L, 825, 8, fonte, cinza);
    caixa(0, A4.altura - 6, A4.largura, 6, grafite);
  };
  const secao = (titulo: string, y: number, nota = '') => {
    texto(titulo, MARGEM, y, 13, negrito);
    if (nota) aDireita(nota, MARGEM + L, y, 8.5, fonte, cinza);
  };

  // ---------- página 1: o ano ----------
  folha('Resumo do ano', 1);
  let y = 90;
  // o nome comprido vai em duas linhas
  const nome = quebrarTexto(limpo(r.empresa), negrito, 14, L - 36).slice(0, 3);
  const hNome = 40 + (nome.length - 1) * 17 + (r.cnpj ? 16 : 0);
  caixa(MARGEM, y, L, hNome, grafite);
  caixa(MARGEM, y, 4.5, hNome, vermelho);
  nome.forEach((l, i) => texto(l, MARGEM + 18, y + 25 + i * 17, 14, negrito, branco));
  if (r.cnpj) texto('CNPJ ' + limpo(r.cnpj), MARGEM + 18, y + hNome - 14, 9.5, fonte, cinzaClaro);
  y += hNome + 26;

  // os três números do ano, em conta de menos: entrou, saiu, ficou
  const w3 = L / 3;
  const tresNumeros: [string, number][] = [['Receitas', r.receitas], ['Despesas e compras', r.despesas], ['Receitas menos despesas', r.receitas - r.despesas]];
  tresNumeros.forEach(([rotulo, valor], i) => {
    const x = MARGEM + i * w3 + (i ? 16 : 0);
    if (i) caixa(MARGEM + i * w3, y - 9, 0.7, 40, linha);
    texto(rotulo, x, y, 10, fonte, cinza);
    texto(dinheiro(valor), x, y + 23, ...tamanhoDe(dinheiro(valor), w3 - 20));
  });
  function tamanhoDe(s: string, largura: number): [number, PDFFont] { let t = 18; while (t > 9 && negrito.widthOfTextAtSize(s, t) > largura) t -= 0.5; return [t, negrito]; }
  y += 62;

  // para onde foi o dinheiro: do maior para o menor
  secao('Para onde foi o dinheiro', y);
  y += 12;
  const grupos = r.grupos.filter(g => g.total).sort((a, b) => b.total - a.total);
  const maior = Math.max(...grupos.map(g => g.total), 1);
  const xBarra = MARGEM + 138, wBarra = L - 138 - 142;
  grupos.forEach((g, i) => {
    texto(g.nome, MARGEM, y + 15, 10.5);
    caixa(xBarra, y + 5, wBarra, 13, fundo);
    if (g.total > 0) caixa(xBarra, y + 5, Math.max(1.5, (g.total / maior) * wBarra), 13, i ? rosa : vermelho);
    aDireita(dinheiro(g.total), MARGEM + L - 44, y + 15, 10.5, negrito);
    aDireita(r.despesas ? porcento(g.total / r.despesas) : '', MARGEM + L, y + 15, 10, fonte, cinza);
    y += 24;
  });
  if (!grupos.length) { texto('Sem despesas lançadas no ano.', MARGEM, y + 15, 10.5, fonte, cinza); y += 24; }
  y += 32;

  // as despesas mês a mês; o gráfico cresce até onde a lista dos sócios deixa
  if (r.despesasPorMes.some(v => v > 0)) {
    secao('Despesas e compras por mês', y);
    const depois = 46 + 10 + r.socios.length * 21 + 26 + 24;
    const alto = Math.max(50, Math.min(170, 812 - depois - y - 34)), base = y + 34 + alto, vao = 8, wMes = (L - 11 * vao) / 12;
    const teto = Math.max(...r.despesasPorMes);
    r.despesasPorMes.forEach((v, i) => {
      const x = MARGEM + i * (wMes + vao), h = v > 0 ? Math.max(1.5, (v / teto) * alto) : 0;
      if (h) caixa(x, base - h, wMes, h, v === teto ? vermelho : rosa);
      if (v) noCentro(curto(v), x + wMes / 2, base - h - 4, 8, negrito);
      noCentro(MESES[i], x + wMes / 2, base + 13, 9, fonte, cinza);
    });
    traco(base);
    y = base + 46;
  }

  // o lucro de cada sócio
  secao('Lucro dos sócios', y, 'calculado sobre o faturamento: veja a página 2');
  y += 10;
  r.socios.forEach(s => {
    const [n, t] = cabendo(s.nome, L - 210, 10.5, fonte);
    texto(n, MARGEM, y + 14, t);
    aDireita(porcento(s.parte), MARGEM + L - 130, y + 14, 10, fonte, cinza);
    aDireita(dinheiro(s.total), MARGEM + L, y + 14, 10.5, negrito);
    y += 21;
    traco(y);
  });
  caixa(MARGEM, y, L, 26, grafite);
  texto('Total do ano', MARGEM + 10, y + 17, 11, negrito, branco);
  aDireita(dinheiro(r.lucro), MARGEM + L - 10, y + 17, 13, negrito, branco);

  // ---------- página 2: o lucro mês a mês ----------
  folha('Lucro dos sócios', 2);
  y = 108;
  secao('Como o lucro foi calculado', y);
  y += 12;
  const cabecalho = (h: number) => caixa(MARGEM, y, L, h, grafite);
  const direitas = [230, 320, 415, L - 10].map(x => MARGEM + x);
  cabecalho(22);
  texto('Atividade', MARGEM + 10, y + 14.5, 9.5, negrito, branco);
  ['Faturamento', 'Percentual', 'IRPJ no DAS', 'Lucro'].forEach((t, i) => aDireita(t, direitas[i], y + 14.5, 9.5, negrito, branco));
  y += 22;
  const quadros = r.atividades.filter(a => a.faturamento || a.irpj || a.lucro);
  quadros.forEach(a => {
    texto(a.nome, MARGEM + 10, y + 15.5, 10);
    [dinheiro(a.faturamento), porcento(a.percentual).replace(',0', ''), dinheiro(a.irpj)].forEach((t, i) => aDireita(t, direitas[i], y + 15.5, 10));
    aDireita(dinheiro(a.lucro), direitas[3], y + 15.5, 10, negrito);
    y += 24;
    traco(y);
  });
  texto('Lucro = faturamento x percentual - IRPJ no DAS. Faturamento de dezembro de ' + (r.ano - 1) + ' a novembro de ' + r.ano + ', pago de janeiro a dezembro.', MARGEM, y + 14, 8, fonte, cinza);
  y += 50;

  secao('Lucro mês a mês', y, r.socios.length ? 'a parte de cada sócio, em reais' : 'em reais');
  y += 12;
  const wPrimeira = 62, wColuna = (L - wPrimeira - 10) / (r.socios.length + 1);
  const xDe = (k: number) => MARGEM + wPrimeira + (k + 1) * wColuna;
  const numero = (v: number, x: number, yy: number, f: PDFFont, cor: RGB) => { const [t, tam] = cabendo(formatos.brl(v), wColuna - 6, 10, f, 6); aDireita(v ? t : '-', x, yy, tam, f, cor); };
  cabecalho(24);
  texto('Mês', MARGEM + 10, y + 15.5, 9.5, negrito, branco);
  const curtos = nomesCurtos(r.socios.map(s => s.nome));
  r.socios.forEach((s, k) => {
    // o nome que não cabe fica com o primeiro e o último
    const [n, t] = cabendo(negrito.widthOfTextAtSize(limpo(s.nome), 9.5) > wColuna - 8 ? curtos[k] : s.nome, wColuna - 8, 9.5, negrito);
    aDireita(n, xDe(k), y + 15.5, t, negrito, branco);
  });
  aDireita('Total', xDe(r.socios.length), y + 15.5, 9.5, negrito, branco);
  y += 24;
  MESES.forEach((mes, i) => {
    if (i % 2) caixa(MARGEM, y, L, 24, fundo);
    texto(mes, MARGEM + 10, y + 15.5, 10);
    r.socios.forEach((s, k) => numero(s.meses[i], xDe(k), y + 15.5, fonte, grafite));
    numero(r.lucroPorMes[i], xDe(r.socios.length), y + 15.5, negrito, grafite);
    y += 24;
  });
  caixa(MARGEM, y, L, 28, vermelho);
  texto('Total', MARGEM + 10, y + 18, 10.5, negrito, branco);
  r.socios.forEach((s, k) => numero(s.total, xDe(k), y + 18, negrito, branco));
  numero(r.lucro, xDe(r.socios.length), y + 18, negrito, branco);
  return doc.save();
}
