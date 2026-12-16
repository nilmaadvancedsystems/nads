// A folha do DP para o LCDPR, tirada do backup do Alterdata (07/12/2026: "tem que lancar folha de pagamento, inss, e darf e
// ferias"; o Vitor: "o lcdpr precisa ter recisoes tambem"). Rodado À MÃO, quando se quer trazer a folha (não é agendado, e
// nada do robô de produção chama este arquivo). Só lê o backup (.bcir), nunca o banco vivo, como o lcdpr-backup.js.
//
// Lê wdp.r<empresa> (uma linha por funcionário e evento, sem a coluna do funcionário) e wdp.evento (o nome do evento) das
// quatro fazendas do produtor e soma, do jeito conferido ao centavo com o LCDPR de 2025 pela sessão do servidor:
//   líquido  tpevento A menos D, com stpagamento = A, por processo e dtpagamento: M folha, F férias, R rescisão, 1 e 2 13º
//   FGTS     os eventos de FGTS da folha, das férias e do 13º das quatro fazendas, por competência (a guia é uma só)
//   multa    a "Multa FGTS" da rescisão, à parte, por fazenda
// O FGTS do mês da rescisão fica fora da soma, e a guia desse mês vai marcada para conferir: o DP não diz em que guia foi.
// O INSS não sai daqui (o cálculo não fica exato): a pessoa digita o da DARF. Evento de FGTS com nome novo para tudo.
//
// Grava só totais, em lcdprEmpresas/62/folha/{AAAA}: são o que falta marcar na tela; o lançamento nasce quando a pessoa diz
// o dia e o banco. LGPD: nenhum nome nem CPF é lido (wdp.f<empresa> nem é aberta). Quando só uma pessoa tirou férias ou
// saiu naquela data, o total é o dela. O log não leva valor.
//
//   node lcdpr-folha.js [--seco] [--ano 2026] [--fgts-da-guia 2026-10=1234.56] [--saida <pasta fora do repositório>]
//     --backup <pasta ou arquivo>   --pg-restore <pg_restore.exe>   --robo <pasta robo, para o banco>
//   --fgts-da-guia: o FGTS de uma guia oficial (sem o consignado); se a soma não bater, não grava nada.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { PASTA_PADRAO, PROJETO, acharBackup, extrair } = require('./lcdpr-backup');

const LIVRO = 62;
/** o código do DP → o imóvel do LCDPR: Tabatinga, São José, Gameleira e União */
const FAZENDAS = { 62: '001', 228: '002', 226: '003', 555: '007' };
const TIPO = { M: 'folha', F: 'ferias', R: 'rescisao', 1: 'decimo', 2: 'decimo' };

const semAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/º/g, 'o').replace(/\s+/g, ' ').trim().toLowerCase();
/** os eventos de FGTS conhecidos: 'guia' soma na do mês, 'multa' vai à parte, 'rescisao' e 'conferir' só marcam a guia para conferir */
const EVENTOS_DO_FGTS = {
  'fgts em folha': 'guia', 'fgts em ferias': 'guia', 'fgts 13o salario (adiantamento)': 'guia',
  // o da 2ª parcela (processo 2) vai na guia de dezembro, paga em janeiro
  'fgts 13o salario': 'guia',
  'fgts mes da rescisao': 'rescisao', 'fgts 13o salario rescisorio': 'rescisao', 'fgts aviso previo indenizado': 'rescisao', 'multa fgts': 'multa',
  // pequeno e sem base de cálculo (12/2025): não se sabe se entrou na guia
  'ajuste fgts 13o (adiantamento)': 'conferir',
};

const cinco = c => String(c).padStart(5, '0');
const tabela = c => 'wdp.r' + cinco(c);
const centavos = n => Math.round(n * 100) / 100 || 0;
const dia = v => String(v || '').slice(0, 10);
const mesSeguinte = c => { const [a, m] = c.split('-').map(Number); return m === 12 ? a + 1 + '-01' : a + '-' + String(m + 1).padStart(2, '0'); };

/**
 * Os itens da folha (puro, para testar sem backup).
 *   linhas   Map código → [{ tpprocesso, dtinicial, dtpagamento, tpevento, stpagamento, vlevento, idevento }]
 *   eventos  Map idevento → nome
 *   lidoEm   o dia do backup: o pagamento marcado para depois dele fica de fora
 */
function itensDaFolha({ linhas, eventos, ano, lidoEm }) {
  const soma = new Map();
  const somar = (id, base, valor) => { const i = soma.get(id) || { id, ...base, valor: 0 }; i.valor += valor; if (base.competencia < i.competencia) i.competencia = base.competencia; soma.set(id, i); };
  const guias = new Map(), comFolha = new Map(), paraConferir = new Set();
  for (const [codigo, lista] of linhas) {
    const imovel = FAZENDAS[codigo];
    for (const l of lista) {
      const competencia = dia(l.dtinicial).slice(0, 7), data = dia(l.dtpagamento), valor = Number(l.vlevento) || 0;
      const tipo = TIPO[l.tpprocesso];
      if (!tipo) continue;
      if (l.tpprocesso === 'M') comFolha.set(competencia, (comFolha.get(competencia) || new Set()).add(codigo));
      // ---------- o líquido ----------
      if (l.stpagamento === 'A' && data.slice(0, 4) === ano && data <= lidoEm) {
        if (l.tpevento !== 'A' && l.tpevento !== 'D') throw new Error('tipo de evento desconhecido no líquido: ' + l.tpevento);
        // as férias e a rescisão que atravessam o mês são divididas por competência: valem pela data em que pagou
        const porData = tipo === 'ferias' || tipo === 'rescisao';
        somar([tipo, codigo, ...(porData ? [] : [competencia]), data].join('-'), { tipo, imovel, competencia, data }, l.tpevento === 'D' ? -valor : valor);
      }
      // ---------- o FGTS ----------
      const nome = semAcento(eventos.get(String(l.idevento)));
      if (!nome.includes('fgts')) continue;
      const vence = mesSeguinte(competencia) + '-20';
      if (vence.slice(0, 4) !== ano || vence.slice(0, 7) > lidoEm.slice(0, 7)) continue;
      const papel = EVENTOS_DO_FGTS[nome];
      if (!papel) throw new Error('evento de FGTS que o robô não conhece: "' + nome + '" (processo ' + l.tpprocesso + ')');
      if (papel === 'guia') guias.set(competencia, (guias.get(competencia) || 0) + valor);
      else paraConferir.add(competencia);
      if (papel === 'multa') somar('multa-' + codigo + '-' + competencia, { tipo: 'multa', imovel, competencia, data: vence }, valor);
    }
  }
  const incompletas = [];
  for (const [competencia, valor] of guias) {
    // a guia junta as quatro fazendas: sem a folha de todas, a soma sairia menor
    if ((comFolha.get(competencia)?.size || 0) < linhas.size) { incompletas.push(competencia); continue; }
    soma.set('fgts-' + competencia, { id: 'fgts-' + competencia, tipo: 'fgts', imovel: '001', competencia, data: mesSeguinte(competencia) + '-20', valor, ...(paraConferir.has(competencia) ? { conferir: true } : {}) });
  }
  const todos = [...soma.values()].map(i => ({ ...i, valor: centavos(i.valor) }));
  const itens = todos.filter(i => i.valor > 0).sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
  return { itens, semValor: todos.length - itens.length, incompletas };
}

function montarDoc(ano, itens, { geradoEm, origem }) {
  const json = JSON.stringify(itens);
  return { formato: 'nads-lcdpr-folha', empresa: LIVRO, ano, origem, geradoEm, quantos: itens.length, versao: crypto.createHash('sha256').update(json).digest('hex').slice(0, 16), json };
}

/** A soma do FGTS bate com a guia oficial? guia: 'AAAA-MM=valor' ('' = não conferir). */
function conferirGuia(itens, guia) {
  if (!guia) return;
  const m = /^(\d{4}-\d{2})=(\d+(?:\.\d{1,2})?)$/.exec(guia);
  if (!m) throw new Error('--fgts-da-guia é AAAA-MM=1234.56');
  const i = itens.find(x => x.id === 'fgts-' + m[1]);
  if (!i || Math.abs(i.valor - Number(m[2])) >= 0.005) throw new Error('o FGTS de ' + m[1] + ' não bate com a guia; não gravei');
}

async function ler({ pgRestore, arquivo }) {
  const codigos = Object.keys(FAZENDAS).map(Number);
  const querem = new Set(['wdp.evento', ...codigos.map(tabela)]);
  const indice = execFileSync(pgRestore, ['-l', arquivo], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const achadas = new Set();
  const itens = indice.split(/\r?\n/).filter(l => { const m = /^\d+; \d+ \d+ TABLE DATA (\S+) (\S+) /.exec(l); const t = m && m[1] + '.' + m[2]; if (t && querem.has(t)) achadas.add(t); return !!t && querem.has(t); });
  const faltam = [...querem].filter(t => !achadas.has(t));
  if (faltam.length) throw new Error('o backup não tem ' + faltam.join(', '));
  const linhas = new Map(codigos.map(c => [c, []])), eventos = new Map();
  await extrair({ pgRestore, arquivo, itens, querem: {
    'wdp.evento': { colunas: ['idevento', 'nmevento'], linha: o => eventos.set(String(o.idevento), o.nmevento) },
    ...Object.fromEntries(codigos.map(c => [tabela(c), { colunas: ['tpprocesso', 'dtinicial', 'dtpagamento', 'tpevento', 'stpagamento', 'vlevento', 'idevento'], linha: o => linhas.get(c).push(o) }])),
  } });
  return { linhas, eventos };
}

async function principal(argv) {
  const log = (...m) => console.log(new Date().toLocaleString('pt-BR'), '[lcdpr-folha]', ...m);
  const arg = (nome, padrao = '') => { const i = argv.indexOf('--' + nome); return i >= 0 ? argv[i + 1] || '' : padrao; };
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* segue na normal */ }
  try {
    const robo = path.resolve(arg('robo', __dirname)), saida = arg('saida'), seco = argv.includes('--seco');
    const ano = arg('ano', String(new Date().getFullYear()));
    if (!/^20\d{2}$/.test(ano)) throw new Error('ano inválido');
    const dentro = saida ? path.relative(path.join(robo, '..'), path.resolve(saida)) : '..';
    if (!dentro.startsWith('..') && !path.isAbsolute(dentro)) throw new Error('a saída tem dado de cliente: escolha uma pasta fora do repositório');
    const backup = acharBackup(arg('backup', PASTA_PADRAO), Date.now());
    log('backup ' + backup.nome);
    const r = itensDaFolha({ ...await ler({ pgRestore: arg('pg-restore', path.join(__dirname, 'bin', 'pg_restore.exe')), arquivo: backup.caminho }), ano, lidoEm: backup.dia });
    const porTipo = {};
    for (const i of r.itens) porTipo[i.tipo] = (porTipo[i.tipo] || 0) + 1;
    log('itens de ' + ano + ': ' + JSON.stringify(porTipo) + '; sem valor ou negativos: ' + r.semValor + '; guias sem a folha das quatro: ' + (r.incompletas.join(', ') || 'nenhuma'));
    if (!r.itens.length) throw new Error('nenhum item; não gravei');
    conferirGuia(r.itens, arg('fgts-da-guia'));
    const doc = montarDoc(ano, r.itens, { geradoEm: new Date().toISOString(), origem: backup.nome });
    if (saida) { fs.mkdirSync(saida, { recursive: true }); fs.writeFileSync(path.join(saida, 'lcdpr-folha-' + ano + '.json'), JSON.stringify(r.itens, null, 1)); }
    if (!seco) await require(path.join(robo, 'firestore-client')).getDb(PROJETO).collection('lcdprEmpresas').doc(String(LIVRO)).collection('folha').doc(ano).set(doc);
    log(seco ? 'terminou (seco: nada gravado no banco)' : 'gravado');
    return 0;
  } catch (e) { log('FALHOU: ' + e.message); return 1; }
}

if (require.main === module) principal(process.argv.slice(2)).then(c => { process.exitCode = c; setTimeout(() => process.exit(c), 5000).unref(); });

module.exports = { FAZENDAS, itensDaFolha, montarDoc, conferirGuia };
