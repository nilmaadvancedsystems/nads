#!/usr/bin/env node
// Gera o .json do Balancete e do Razão de uma empresa do Alterdata a partir do backup restaurado num Postgres LOCAL
// (02/12/2026), para abrir na página Alterdata do nads em modo desenvolvedor. SÓ LEITURA: a sessão do psql é aberta com
// default_transaction_read_only=on. Senha nenhuma aqui (se o banco pedir, vem de PGPASSWORD ou do pgpass).
//
//   node scripts/alterdata-balancete.mjs --empresa 292 --competencia 2026-09     (um mês)
//   node scripts/alterdata-balancete.mjs --empresa 292 --competencia 2026        (o ano inteiro)
//   [--saida <pasta fora do repositório>]  [--origem "ALTERDATA_PACK[...].bcir"]
//
// O balancete é a soma do razão gravado (wcont.mv<empresa>, 5 dígitos; a matriz, as filiais à parte): débito negativo,
// crédito positivo; a sintética é a soma das analíticas de baixo (pelo prefixo da classificação). Cada lançamento tem duas
// linhas no razão (uma por conta), casadas por lote + número no lote + data: viram um lançamento só, com débito e crédito.
// O texto do histórico não sai (pode ter nome de pessoa). O resultado tem dado de cliente: nunca dentro do repositório.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (nome, padrao = '') => { const i = process.argv.indexOf('--' + nome); return i > 0 ? process.argv[i + 1] || '' : padrao; };
const parar = msg => { console.error(msg); process.exit(1); };

const empresa = arg('empresa');
const competencia = arg('competencia');
if (!/^\d{1,5}$/.test(empresa)) parar('Diga a empresa: --empresa 292');
const m = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(competencia);
if (!m) parar('Diga a competência: --competencia 2026-09 (um mês) ou 2026 (o ano)');
const ano = Number(m[1]), mes = m[2] ? Number(m[2]) : 0;
const data = (a, mm) => new Date(Date.UTC(a, mm - 1, 1)).toISOString().slice(0, 10);
const ini = data(ano, mes || 1);
const fim = mes ? data(ano, mes + 1) : data(ano + 1, 1); // o primeiro dia de depois

const repo = fileURLToPath(new URL('..', import.meta.url));
const saida = resolve(arg('saida', 'C:/nads-bancos/alterdata/nads'));
const dentro = relative(repo, saida);
if (!dentro.startsWith('..') && !isAbsolute(dentro)) parar('A saída tem dado de cliente: escolha uma pasta fora do repositório.');

const psql = process.env.PSQL || 'C:/nads-bancos/pg18/pgsql/bin/psql.exe';
const conexao = ['-h', process.env.PGHOST || '127.0.0.1', '-p', process.env.PGPORT || '5489', '-U', process.env.PGUSER || 'postgres', '-d', process.env.PGDATABASE || 'alterdata'];
function consultar(sql) {
  return execFileSync(psql, [...conexao, '-w', '-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: sql, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, PGOPTIONS: '-c default_transaction_read_only=on', PGCLIENTENCODING: 'UTF8' },
  }).trim();
}

const cod = Number(empresa);
const sufixo = String(cod).padStart(5, '0');
const plano = Number(consultar(`SELECT idplanodecontas FROM wcont.empcont WHERE idempresa = ${cod};`));
if (!plano) parar('A empresa ' + cod + ' não tem plano de contas no Contábil.');
const nome = consultar(`SELECT nmempresa FROM wphd.empresa WHERE cdempresa::text IN ('${cod}', '${sufixo}') LIMIT 1;`);

const contas = JSON.parse(consultar(`
WITH mov AS (
  SELECT idconta,
    COALESCE(SUM(vllancamento) FILTER (WHERE dtlancamento < DATE '${ini}'), 0) AS ant,
    COALESCE(SUM(vllancamento) FILTER (WHERE dtlancamento >= DATE '${ini}' AND dtlancamento < DATE '${fim}' AND vllancamento < 0), 0) AS deb,
    COALESCE(SUM(vllancamento) FILTER (WHERE dtlancamento >= DATE '${ini}' AND dtlancamento < DATE '${fim}' AND vllancamento > 0), 0) AS cred
  FROM wcont.mv${sufixo} GROUP BY idconta
), plano AS (
  SELECT idconta, cdchamada, cdclassinterna, nmconta, tpconta FROM wcont.contas WHERE idplanodecontas = ${plano}
), ana AS (
  SELECT p.cdclassinterna, COALESCE(mov.ant, 0) AS ant, COALESCE(mov.deb, 0) AS deb, COALESCE(mov.cred, 0) AS cred
  FROM plano p LEFT JOIN mov USING (idconta) WHERE p.tpconta = 'A'
), soma AS (
  SELECT p.cdchamada, p.cdclassinterna, p.nmconta, p.tpconta,
    COALESCE(SUM(a.ant), 0) AS ant, COALESCE(SUM(a.deb), 0) AS deb, COALESCE(SUM(a.cred), 0) AS cred
  FROM plano p LEFT JOIN ana a ON a.cdclassinterna = p.cdclassinterna OR (p.tpconta = 'S' AND a.cdclassinterna LIKE p.cdclassinterna || '.%')
  GROUP BY p.idconta, p.cdchamada, p.cdclassinterna, p.nmconta, p.tpconta
)
SELECT COALESCE(json_agg(json_build_object(
  'reduzida', cdchamada::bigint, 'classificador', cdclassinterna, 'descricao', btrim(nmconta),
  'tipo', CASE WHEN tpconta = 'A' THEN 1 ELSE 0 END, 'nivel', array_length(string_to_array(cdclassinterna, '.'), 1), 'inverteSinal', 0,
  'saldoAnterior', ROUND(ant::numeric, 2), 'debito', ROUND(deb::numeric, 2), 'credito', ROUND(cred::numeric, 2),
  'saldoAtual', ROUND((ant + deb + cred)::numeric, 2)
) ORDER BY cdclassinterna), '[]') FROM soma;`));

const lancamentos = JSON.parse(consultar(`
WITH periodo AS (
  SELECT * FROM wcont.mv${sufixo} WHERE dtlancamento >= DATE '${ini}' AND dtlancamento < DATE '${fim}'
), plano AS (
  SELECT idconta, json_build_object('reduzida', cdchamada::bigint, 'classificador', cdclassinterna, 'descricao', btrim(nmconta)) AS lado
  FROM wcont.contas WHERE idplanodecontas = ${plano}
), par AS (
  SELECT min(idmovimento) AS chave, dtlancamento, idlote,
    (array_agg(idconta) FILTER (WHERE vllancamento < 0))[1] AS deb,
    (array_agg(idconta) FILTER (WHERE vllancamento > 0))[1] AS cred,
    max(abs(vllancamento)) AS valor, max(dsdocumento) AS documento
  FROM periodo
  -- a perna sem contrapartida (lançamento composto) fica sozinha
  GROUP BY idlote, idlotelancamento, dtlancamento, CASE WHEN COALESCE(idcontrapartida, 0) = 0 THEN idmovimento ELSE '' END,
    abs(vllancamento), LEAST(idconta, idcontrapartida), GREATEST(idconta, idcontrapartida)
)
SELECT COALESCE(json_agg(json_build_object(
  'chave', par.chave, 'data', to_char(par.dtlancamento, 'YYYY-MM-DD'), 'debito', d.lado, 'credito', c.lado,
  'valor', ROUND(par.valor::numeric, 2), 'lote', COALESCE(l.cdchamada, ''), 'documento', COALESCE(btrim(par.documento), ''), 'historico', 0
) ORDER BY par.dtlancamento, par.chave), '[]')
FROM par
LEFT JOIN plano d ON d.idconta = par.deb
LEFT JOIN plano c ON c.idconta = par.cred
LEFT JOIN wcont.lt${sufixo} l ON l.idlote = par.idlote;`));

// confere antes de gravar: a partida dobrada fecha e o razão soma o mesmo que o balancete, conta por conta
const centavos = n => Math.round(n * 100);
const doRazao = new Map();
const somar = (lado, k, v) => { if (!lado) return; const x = doRazao.get(lado.classificador) || { debito: 0, credito: 0 }; x[k] += v; doRazao.set(lado.classificador, x); };
for (const l of lancamentos) { somar(l.debito, 'debito', -centavos(l.valor)); somar(l.credito, 'credito', centavos(l.valor)); }
const analiticas = contas.filter(c => c.tipo === 1);
const diferentes = analiticas.filter(c => { const x = doRazao.get(c.classificador) || { debito: 0, credito: 0 }; return x.debito !== centavos(c.debito) || x.credito !== centavos(c.credito); });
const total = analiticas.reduce((s, c) => s + centavos(c.debito) + centavos(c.credito), 0);

mkdirSync(saida, { recursive: true });
const arquivo = join(saida, `balancete-${cod}-${competencia}.json`);
writeFileSync(arquivo, JSON.stringify({
  formato: 'nads-balancete-alterdata', codigo: cod, empresa: nome, competencia, geradoEm: new Date().toISOString(),
  origem: arg('origem', 'backup do Alterdata'), contas, lancamentos,
}));
console.log(arquivo);
console.log(`${contas.length} contas (${analiticas.length} analíticas), ${lancamentos.length} lançamentos`);
console.log(total === 0 ? 'Débitos e créditos fecham.' : 'ATENÇÃO: débitos e créditos não fecham, diferença ' + total / 100);
console.log(diferentes.length ? 'ATENÇÃO: o razão não soma igual ao balancete em ' + diferentes.length + ' conta(s).' : 'O razão soma igual ao balancete em todas as analíticas.');
