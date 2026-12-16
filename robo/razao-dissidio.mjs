// Razão de dissídio pronto a partir da "Folha de Pagamento Analítica" (PDF do DP do Alterdata).
//
// Uso:  node robo/razao-dissidio.mjs "<folha.pdf>" [--saida <arquivo.xls>] [--pagamento DD/MM/AAAA]
//
// O Vitor ensinou (03/12/2026, empresa 237, folha de dissídio 06/2026): o razão é da Salários a pagar
// (21301) e as contrapartidas são a Folha de Pagamento (as verbas, a crédito), o INSS a recolher (o
// desconto, a débito) e o Caixa (o líquido pago, a débito). Por funcionário: verbas − INSS − líquido = 0.
// A provisão cai no último dia do mês da folha; o pagamento, no dia 5 do mês seguinte (muda com --pagamento).
// Verba que não estiver em VERBAS não entra: sai na lista de pendências para o Vitor dizer a conta.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const CONTA = { folha: { codigo: '30012', nome: 'Folha de Pagamento' }, inss: { codigo: '91003', nome: 'INSS a Recolher' }, caixa: { codigo: '10101', nome: 'Caixa' } };

// Código do evento na folha → histórico padrão do Alterdata e o texto (sem a competência e o nome).
const VERBAS = {
  '001': { historico: '93256', texto: 'Pelo valor de dissídio salário base' },
  '005': { historico: '93257', texto: 'Pelo valor de dissídio 2a parcela décimo terceiro' },
  '014': { historico: '96311', texto: 'Pelo valor de quebra de caixa a pagar' },
  '020': { historico: '10127', texto: 'Pelo valor de periculosidade a pagar' },
  '054': { historico: '91360', texto: 'Pelo valor de Salário DSR Horista' },
  '069': { historico: '91360', texto: 'Pelo valor de Salário Base Horista' },
  '999': { historico: '91927', texto: 'Pelo valor de arredondamento de salários ref.' },
};
const DESCONTOS_INSS = ['925', '926'];
const HIST_INSS = { historico: '00120', texto: 'Pelo valor de INSS/Dissídio descontado em folha a recolher' };
const HIST_PAGAMENTO = { historico: '00033', texto: 'Pagamento de salários e ordenados ref.' };

const num = s => Number(String(s).replace(/\./g, '').replace(',', '.'));
const centavos = v => Math.round(v * 100);
const br = v => v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export async function lerFolha(arquivo) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(arquivo)), verbosity: 0 }).promise;
  const folha = { empresa: '', codigo: '', inicio: '', fim: '', funcionarios: [] };
  const porCodigo = {};
  let atual = null;
  for (let p = 1; p <= doc.numPages; p++) {
    const itens = (await (await doc.getPage(p)).getTextContent()).items.filter(i => i.str.trim());
    const linhas = {};
    for (const it of itens) (linhas[Math.round(it.transform[5])] ||= []).push({ x: it.transform[4], s: it.str.trim() });
    for (const y of Object.keys(linhas).map(Number).sort((a, b) => b - a)) {
      const l = linhas[y].sort((a, b) => a.x - b.x);
      const t = l.map(i => i.s);
      if (t[0] === 'Empresa :') { folha.empresa = t[1]; folha.codigo = (t.find(s => /^\d{5}$/.test(s)) || ''); continue; }
      if (t[0] === 'Ref.:') { folha.inicio = t[1]; folha.fim = t[3]; continue; }
      // Funcionário: "000002 | NOME | salário | Função : ..." (repete no alto da página seguinte).
      if (/^\d{6}$/.test(t[0]) && l[0].x < 30 && t[1] && /Função/.test(t.join(' '))) {
        atual = porCodigo[t[0]] ||= { codigo: t[0], nome: t[1].replace(/\s+/g, ' ').trim(), verbas: [], descontos: [], liquido: null };
        if (!folha.funcionarios.includes(atual)) folha.funcionarios.push(atual);
        continue;
      }
      if (!atual) continue;
      // Evento: "001 | Dissídio 11/25 (1/1): Salario Base | 116,86" — provento até x≈400, desconto depois.
      if (/^\d{3}$/.test(t[0]) && l[0].x < 30 && l.length >= 3) {
        const v = l[l.length - 1];
        const ev = { codigo: t[0], descricao: t[1], valor: num(v.s) };
        (v.x < 400 ? atual.verbas : atual.descontos).push(ev);
        continue;
      }
      // Totais do funcionário: três números (adicionais, descontos, líquido) sem código.
      if (l.length === 3 && l.every(i => /^[\d.]+,\d{2}$/.test(i.s)) && l[0].x > 300) { atual.liquido = num(l[2].s); atual.totais = l.map(i => num(i.s)); }
    }
  }
  return folha;
}

function ultimoDia(ddmmaaaa) { const [, m, a] = ddmmaaaa.split('/').map(Number); return new Date(a, m, 0, 12); }

export function montarRazao(folha, { pagamento } = {}) {
  const fim = ultimoDia(folha.fim);
  const comp = String(fim.getMonth() + 1).padStart(2, '0') + '/' + fim.getFullYear();
  const dataPag = pagamento ? (([d, m, a]) => new Date(a, m - 1, d, 12))(pagamento.split('/').map(Number)) : new Date(fim.getFullYear(), fim.getMonth() + 1, 5, 12);
  const linhas = []; const pendencias = []; const conferencia = [];
  for (const f of folha.funcionarios) {
    const grupos = new Map();
    for (const v of f.verbas) {
      const regra = VERBAS[v.codigo];
      if (!regra) { pendencias.push(`${f.nome}: verba ${v.codigo} "${v.descricao}" ${br(v.valor)} — não sei a conta/histórico`); continue; }
      const g = grupos.get(regra.texto) || { ...regra, valor: 0 }; g.valor += v.valor; grupos.set(regra.texto, g);
    }
    let inss = 0;
    for (const d of f.descontos) {
      if (DESCONTOS_INSS.includes(d.codigo)) inss += d.valor;
      else pendencias.push(`${f.nome}: desconto ${d.codigo} "${d.descricao}" ${br(d.valor)} — não sei a conta/histórico`);
    }
    const ref = `<${comp}> ${f.nome}`;
    if (centavos(inss)) linhas.push({ data: fim, conta: CONTA.inss, valor: -inss, ...HIST_INSS, texto: `${HIST_INSS.texto} ${ref}` });
    for (const g of grupos.values()) linhas.push({ data: fim, conta: CONTA.folha, valor: g.valor, historico: g.historico, texto: `${g.texto} ${ref}` });
    if (f.liquido) linhas.push({ data: dataPag, conta: CONTA.caixa, valor: -f.liquido, ...HIST_PAGAMENTO, texto: `${HIST_PAGAMENTO.texto} ${ref}` });
    const proventos = [...grupos.values()].reduce((s, g) => s + g.valor, 0);
    const saldo = centavos(proventos) - centavos(inss) - centavos(f.liquido || 0);
    conferencia.push({ nome: f.nome, verbas: br(proventos), inss: br(inss), liquido: br(f.liquido || 0), zera: saldo === 0, sobra: br(saldo / 100),
      batePdf: !f.totais || (centavos(f.totais[1]) === centavos(inss) && centavos(f.totais[2]) === centavos(f.liquido)) });
  }
  // Como o razão do Alterdata: por data e, dentro dela, por valor.
  linhas.sort((a, b) => a.data - b.data || a.valor - b.valor);
  return { competencia: comp, linhas, pendencias, conferencia };
}

export function gravarXls(razao, saida) {
  const cab = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo', 'Observação'];
  let saldo = 0;
  const corpo = razao.linhas.map(l => { saldo = Math.round((saldo + l.valor) * 100) / 100; return [true, 'Não conciliado', l.data, '', l.conta.codigo, l.conta.nome, Math.round(l.valor * 100) / 100, l.historico, l.texto, saldo, '']; });
  const ws = XLSX.utils.aoa_to_sheet([cab, ...corpo], { cellDates: true, dateNF: 'dd/mm/yyyy' });
  for (const c of Object.keys(ws)) if (ws[c] && ws[c].t === 'n' && /^[GJ]\d+$/.test(c)) ws[c].z = '#,##0.00';
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RAZAO DISSIDIO');
  XLSX.writeFile(wb, saida, { bookType: saida.endsWith('.xlsx') ? 'xlsx' : 'biff8' });
}

// O padrão de importação do Alterdata (Importação Personalizada - Excel), o mesmo do Creditor e do INSS
// (packages/core/src/extratudo/creditor/arquivos/gerar.ts): .xls sem cabeçalho, 4 linhas em branco e 10 colunas:
// (vazia) · Débito · Crédito · Data (coluna D) · Valor · Cód. histórico · Complemento · (vazia) · (vazia) · Nota.
// Do lado da Salários a pagar: valor positivo (verba) é D contrapartida / C 21301; negativo (INSS, pagamento) é D 21301 / C contrapartida.
export function gravarImportacao(razao, saida, salarios = '21301') {
  const aoa = [];
  for (let b = 0; b < 4; b++) aoa.push(['', '', '', '', '', '', '', '', '', '']);
  const serial = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 + 25569;
  for (const l of razao.linhas) {
    const [debito, credito] = l.valor > 0 ? [l.conta.codigo, salarios] : [salarios, l.conta.codigo];
    // o histórico vai escrito por inteiro e SEM o código (03/12/2026: com o código, o Alterdata juntou o texto padrão dele com o
    // nosso e ficou "Pelo valor de Salário Base Horista ? Pelo valor de Salário DSR Horista <07/2026> ..." no dissídio da 237)
    aoa.push(['', Number(debito), Number(credito), serial(l.data), Math.round(Math.abs(l.valor) * 100) / 100, '', l.texto, '', '', '']);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let r = 4; r < aoa.length; r++) { ws[XLSX.utils.encode_cell({ r, c: 3 })].z = 'dd/mm/yyyy'; ws[XLSX.utils.encode_cell({ r, c: 4 })].z = '#,##0.00'; }
  ws['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 60 }, { wch: 6 }, { wch: 6 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Importacao');
  XLSX.writeFile(wb, saida, { bookType: 'biff8' });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Vários PDFs (um por mês) saem juntos numa planilha só, em ordem de data.
  const args = process.argv.slice(2);
  const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const pdfs = args.filter(a => !a.startsWith('--') && /\.pdf$/i.test(a));
  if (!pdfs.length) { console.error('Uso: node robo/razao-dissidio.mjs "<folha.pdf>" ["<outra folha.pdf>" ...] [--saida <arquivo.xls>] [--pagamento DD/MM/AAAA]'); process.exit(1); }
  const meses = [];
  for (const pdf of pdfs) { const folha = await lerFolha(pdf); meses.push({ folha, razao: montarRazao(folha, { pagamento: pdfs.length === 1 ? opt('--pagamento') : undefined }) }); }
  const codigos = [...new Set(meses.map(m => m.folha.codigo))];
  if (codigos.length > 1) { console.error('As folhas são de empresas diferentes: ' + codigos.join(', ')); process.exit(1); }
  const linhas = meses.flatMap(m => m.razao.linhas).sort((a, b) => a.data - b.data || a.valor - b.valor);
  const comps = meses.map(m => m.razao.competencia).sort((a, b) => a.slice(3).localeCompare(b.slice(3)) || a.localeCompare(b));
  const nome = comps.length > 1 ? `${comps[0].replace('/', '-')} a ${comps[comps.length - 1].replace('/', '-')}` : comps[0].replace('/', '-');
  const saida = opt('--saida') || path.join(path.dirname(pdfs[0]), `RAZAO DISSIDIO ${codigos[0]} ${nome}.xls`);
  gravarXls({ linhas }, saida);
  // Junto do razão, a planilha de importação do Alterdata (o padrão de 10 colunas, a data na coluna D).
  const importacao = saida.replace(/RAZAO DISSIDIO/, 'IMPORTACAO DISSIDIO').replace(/(\.xlsx?)?$/, m => (saida.includes('RAZAO DISSIDIO') ? m : ' importacao' + m) || '.xls');
  gravarImportacao({ linhas }, importacao);
  const soma = linhas.reduce((t, l) => t + centavos(l.valor), 0) / 100;
  console.log(JSON.stringify({ empresa: `${codigos[0]} ${meses[0].folha.empresa}`, competencias: comps, linhas: linhas.length, soma: br(soma),
    conferencia: meses.flatMap(m => m.razao.conferencia.map(c => ({ competencia: m.razao.competencia, ...c }))), pendencias: meses.flatMap(m => m.razao.pendencias), saida, importacao }, null, 1));
}
