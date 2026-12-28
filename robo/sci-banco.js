'use strict';
// O balancete e o razão do SCI lendo o banco Firebird DIRETO (02/12/2026, Vitor: "ler o SCI direto do banco", começando só
// no modo dev para testar com uma empresa de verdade). Espelha o módulo do Alterdata (alterdata.js), mas aqui NÃO se clica
// em tela nenhuma: o robô lê o Firebird do SCI com o isql, só SELECT, e monta o balancete e o razão a partir dos lançamentos.
//
// ONDE: só no NILMA-SERVER, onde o Firebird 4 e o banco existem. NUNCA toca no banco VIVO (C:\SCI\banco\VSCI.SDB), nem pede
//   acesso ao banco de produção (03/12/2026, Vitor não pode conceder isso). Lê sempre uma CÓPIA consistente, só SELECT:
//   o próprio SCI restaura toda madrugada (~04:45) a cópia C:\SCI\banco\VSCI.SDB_TESTERESTORE. O modelo recomendado é o robô
//   COPIAR essa cópia para um arquivo seu (ex.: D:\nads-dados\sci\VSCI.leitura.SDB), marcá-lo só-leitura (gfix -mode read_only)
//   e ler a cópia do robô — assim nunca disputa o arquivo do SCI nem a janela das 04:45. Aponta-se o leitor pela variável
//   SCI_BANCO. O isql embutido vem de C:\Program Files\Firebird\Firebird_4_0 (gbak/gfix/isql estão lá). Em qualquer outra
//   máquina o módulo liga do mesmo jeito mas fica desligado (falta o isql ou o banco) — como o Alterdata sem os roteiros.
//
// FLUXO: os pedidos ficam em `pedidosSci` ({tipo:'mensal', codigo, empresa, cnpj, competencia}, só no modo dev por enquanto).
//   O robô resolve a empresa do SCI pelo CNPJ (TEMPRESAS.BDCNPJEMP → BDCODEMP; o nads `codigo` não é o BDCODEMP), lê o
//   balancete e o razão do mês e sobe o resultado em pedaços (pedidosSci/{id}/partes/{balancete|razao}-{nnn}, {n, dados}) com
//   o resumo em arquivos.{balancete|razao} = {status, partes, ...}, igual ao Alterdata. Uma query por vez (o Firebird embutido
//   trava o arquivo por processo): fila serial própria, sem a fila de tela do Alterdata.
//
// LGPD: o razão NÃO traz BDCOMPL (texto livre que pode ter nome de pessoa física). O balancete é derivado dos lançamentos
//   (Σdébitos − Σcréditos); as tabelas de saldo do SCI ficam zeradas quando ninguém gera relatório.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// os caminhos do servidor (dá para trocar por variável de ambiente no teste/num PC)
const ISQL = process.env.SCI_ISQL || 'C:\\Program Files\\Firebird\\Firebird_4_0\\isql.exe';
const FIREBIRD_DIR = process.env.SCI_FIREBIRD || path.dirname(ISQL);
const GFIX = process.env.SCI_GFIX || path.join(FIREBIRD_DIR, 'gfix.exe');
// de onde copiamos: a cópia consistente que o SCI restaura toda madrugada (~04:45). NUNCA é aberta pelo Firebird, só copiada.
const COPIA_DE = process.env.SCI_COPIA_DE || 'C:\\SCI\\banco\\VSCI.SDB_TESTERESTORE';
// o que o leitor ABRE no Firebird: a NOSSA cópia (03/12/2026, decisão do Vitor — opção a). O robô copia COPIA_DE para cá
// depois das 04:45, marca read_only e lê daqui. Assim o banco vivo e o TESTERESTORE nunca são abertos pelo Firebird.
const BANCO = process.env.SCI_BANCO || 'D:\\nads-dados\\sci\\VSCI.leitura.SDB';
const ONDE = process.env.SCI_ONDE || 'servidor';
// usuário/senha do Firebird, opcionais. Vazios = embutido (sem servidor, sem senha): o jeito natural de ler uma CÓPIA que é
// do robô. Se a cópia exigir usuário/senha, eles vêm SÓ das variáveis SCI_USER e SCI_SENHA (ou SCI_PASSWORD) — a senha NUNCA
// fica no git nem no log. (O GRANT a NADS_LEITOR em D:\nads-dados\sci\permissoes-leitor.sql era para o banco vivo; não é mais
// o caminho, porque não se acessa o banco de produção.)
const USUARIO = process.env.SCI_USER || '';
const SENHA = process.env.SCI_SENHA || process.env.SCI_PASSWORD || '';
const PEDACO = 700 * 1000;            // caracteres por pedaço (o documento do Firestore vai até 1 MiB), como o Alterdata
const SENT = '~^~';                   // a sentinela entre as colunas na saída do isql (não aparece em nome de conta)
const VERIFICAR_MS = 5 * 60 * 1000;   // de quando em quando confere que o isql e o banco ainda estão lá, para o painel
const LIMITE_MS = 4 * 60 * 1000;      // o prazo de uma query (uma leitura é rápida; passou disso, algo travou)

const agora = () => new Date().toISOString();
const competenciaValida = c => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(c || ''));
const { limparDocumento } = require('./gerado/documento');

// ---------- o Firebird pelo isql (só leitura) ----------

/** O primeiro e o último dia do mês da competência, como DATE do Firebird (AAAA-MM-DD). */
function diasDoMes(competencia) {
  const [a, m] = competencia.split('-').map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return [a + '-' + mm + '-01', a + '-' + mm + '-' + String(ultimo).padStart(2, '0')];
}

/** Um número do isql ('1234.56', '-12.00', '', '<null>') como Number (0 quando vazio/nulo). */
function numero(s) {
  const t = String(s == null ? '' : s).trim();
  if (!t || /^<null>$/i.test(t)) return 0;
  const n = Number(t.replace(/\s+/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Uma linha da saída do isql em células, pela sentinela, cada uma aparada. null quando a linha não tem a sentinela. */
function celulas(linha) {
  const l = String(linha == null ? '' : linha);
  if (!l.includes(SENT)) return null;
  return l.split(SENT).map(c => c.trim());
}

const vazio = s => { const t = String(s || '').trim(); return !t || /^<null>$/i.test(t) ? '' : t; };

/** Os argumentos do isql: só leitura (-b para na primeira falha), UTF8, e -user/-password só quando há (a senha vem de fora). */
function argsDoIsql(banco = BANCO, user = USUARIO, senha = SENHA) {
  const a = ['-q', '-b', '-ch', 'UTF8', '-m', '-m2'];
  if (user) a.push('-user', user);
  if (senha) a.push('-password', senha);
  a.push(banco);
  return a;
}

/**
 * Roda um script SQL no banco do SCI e devolve as linhas da saída (cada SELECT escreve uma linha por registro, com as
 * colunas unidas pela sentinela). Só leitura. Nunca joga: o erro volta em {ok:false, erro}.
 */
function rodarSql(sql, limiteMs = LIMITE_MS) {
  return new Promise(resolve => {
    let filho;
    try {
      filho = spawn(ISQL, argsDoIsql(), {
        cwd: FIREBIRD_DIR, windowsHide: true, env: { ...process.env, FIREBIRD: FIREBIRD_DIR },
      });
    } catch (e) { return resolve({ ok: false, erro: 'não consegui rodar o isql: ' + e.message }); }
    let saida = '', erros = '', terminou = false;
    const relogio = setTimeout(() => { try { filho.kill(); } catch (_) { /* já saiu */ } fim({ ok: false, erro: 'a leitura passou de ' + Math.round(limiteMs / 1000) + ' s e foi parada' }); }, limiteMs);
    const fim = r => { if (terminou) return; terminou = true; clearTimeout(relogio); resolve(r); };
    filho.stdout.on('data', b => { saida += b.toString('utf8'); if (saida.length > 60 * 1024 * 1024) saida = saida.slice(-60 * 1024 * 1024); });
    filho.stderr.on('data', b => { erros += b.toString('utf8'); if (erros.length > 8000) erros = erros.slice(-8000); });
    filho.on('error', err => fim({ ok: false, erro: 'não consegui rodar o isql: ' + err.message }));
    filho.on('close', code => {
      // o isql com -b sai diferente de 0 quando um comando falha; "Statement failed"/"SQLSTATE" também denunciam
      const txt = saida + '\n' + erros;
      const falhou = code !== 0 || /Statement failed|SQLSTATE|SQLCODE|Dynamic SQL Error|unavailable database|I\/O error/i.test(txt);
      if (falhou) return fim({ ok: false, erro: ('o isql recusou a leitura: ' + (erros.trim() || saida.trim()).split(/\r?\n/).filter(Boolean).slice(-3).join(' · ')).slice(0, 500) });
      fim({ ok: true, linhas: saida.split(/\r?\n/) });
    });
  });
}

// ---------- a cópia do robô (copiar o TESTERESTORE, marcar só-leitura, ler da cópia) ----------

/** Um retrato do arquivo para decidir se a cópia terminou/precisa refazer: { existe, tamanho, mtime } (mtime em ms). */
function retrato(caminho) {
  try { const s = fs.statSync(caminho); return { existe: true, tamanho: s.size, mtime: s.mtimeMs }; }
  catch (_) { return { existe: false, tamanho: 0, mtime: 0 }; }
}

/** Dois retratos são "estáveis" (a cópia-fonte parou de crescer): existe e com mesmo tamanho e mtime. */
function estavel(a, b) { return !!(a && b && a.existe && b.existe && a.tamanho === b.tamanho && a.tamanho > 0 && a.mtime === b.mtime); }

/** Precisa (re)copiar? Sim se a nossa cópia não existe, ou a fonte é mais nova, ou o tamanho difere. (puro, para o teste) */
function precisaCopiar(destino, fonte) {
  if (!fonte || !fonte.existe) return false;          // sem fonte não há o que copiar
  if (!destino || !destino.existe) return true;       // primeira vez
  return fonte.mtime > destino.mtime || fonte.tamanho !== destino.tamanho;
}

/** Roda o gfix (marcar read_only etc.). Só na NOSSA cópia. Devolve {ok} | {ok:false, erro}. */
function rodarGfix(args, limiteMs = LIMITE_MS) {
  return new Promise(resolve => {
    let filho;
    try { filho = spawn(GFIX, args, { cwd: FIREBIRD_DIR, windowsHide: true, env: { ...process.env, FIREBIRD: FIREBIRD_DIR } }); }
    catch (e) { return resolve({ ok: false, erro: 'não consegui rodar o gfix: ' + e.message }); }
    let erros = '', terminou = false;
    const relogio = setTimeout(() => { try { filho.kill(); } catch (_) { /* já saiu */ } fim({ ok: false, erro: 'o gfix passou de ' + Math.round(limiteMs / 1000) + ' s' }); }, limiteMs);
    const fim = r => { if (terminou) return; terminou = true; clearTimeout(relogio); resolve(r); };
    filho.stderr.on('data', b => { erros += b.toString('utf8'); if (erros.length > 8000) erros = erros.slice(-8000); });
    filho.on('error', err => fim({ ok: false, erro: 'não consegui rodar o gfix: ' + err.message }));
    filho.on('close', code => fim(code === 0 ? { ok: true } : { ok: false, erro: ('o gfix recusou: ' + erros.trim()).slice(0, 500) }));
  });
}

/**
 * Prepara a cópia do robô: espera a cópia-fonte (COPIA_DE = TESTERESTORE) estabilizar, copia para BANCO (a NOSSA cópia) e
 * marca a nossa cópia como read_only com o gfix. NUNCA abre o banco vivo nem o TESTERESTORE no Firebird — só copia o arquivo.
 * Sem COPIA_DE no disco (ex.: máquina de dev), não faz nada. Devolve { ok, copiou, pulou, erro }.
 */
async function prepararCopia(log = () => {}) {
  const fonte0 = retrato(COPIA_DE);
  if (!fonte0.existe) return { ok: false, copiou: false, erro: 'a cópia-fonte do SCI não está no disco (' + COPIA_DE + ')' };
  if (!precisaCopiar(retrato(BANCO), fonte0)) return { ok: true, copiou: false, pulou: true };
  // espera a fonte parar de mudar (o SCI ainda pode estar restaurando): dois retratos iguais com ~5 s de intervalo
  let ant = fonte0;
  for (let i = 0; i < 24; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const ag = retrato(COPIA_DE);
    if (estavel(ant, ag)) break;
    ant = ag;
    if (i === 23) return { ok: false, copiou: false, erro: 'a cópia-fonte do SCI não estabilizou (ainda restaurando?)' };
  }
  try {
    fs.mkdirSync(path.dirname(BANCO), { recursive: true });
    const tmp = BANCO + '.parcial';
    fs.copyFileSync(COPIA_DE, tmp);                 // copia para um temporário e só então troca (nunca lê um arquivo pela metade)
    fs.rmSync(BANCO, { force: true });
    fs.renameSync(tmp, BANCO);
  } catch (e) { return { ok: false, copiou: false, erro: 'não consegui copiar a cópia do SCI: ' + e.message }; }
  // marca a NOSSA cópia como só-leitura (garante que o isql não escreve nada, nem coleta de lixo)
  const g = await rodarGfix([...(USUARIO ? ['-user', USUARIO] : []), ...(SENHA ? ['-password', SENHA] : []), '-mode', 'read_only', BANCO]);
  if (!g.ok) log('SCI banco: a cópia foi feita, mas o gfix read_only falhou (' + g.erro + ') — vou ler assim mesmo');
  log('SCI banco: cópia do SCI pronta (' + BANCO + ', só-leitura' + (g.ok ? '' : ' NÃO aplicado') + ')');
  return { ok: true, copiou: true, gfix: g.ok };
}

// ---------- os SELECT (puros, para o teste conferir o SQL) ----------

const CAB = 'SET HEADING OFF;\nSET NAMES UTF8;\n';
// o começo de cada linha de dados que vale: para separar das mensagens do isql que não têm a sentinela

/** A empresa do SCI pelo CNPJ (TEMPRESAS + o nome atual de TEMPRESAS_REF, o maior BDREFEMP). */
function sqlEmpresaPorCnpj(cnpj) {
  const d = limparDocumento(cnpj || '');
  return CAB +
    "SELECT TRIM(CAST(e.BDCODEMP AS VARCHAR(12))) || '" + SENT + "' || COALESCE(r.BDNOMEMP,'') || '" + SENT + "' || TRIM(CAST(COALESCE(r.BDCODPLAPADRAO,0) AS VARCHAR(12)))\n" +
    "FROM TEMPRESAS e\n" +
    "LEFT JOIN TEMPRESAS_REF r ON r.BDCODEMP=e.BDCODEMP AND r.BDREFEMP=(SELECT MAX(x.BDREFEMP) FROM TEMPRESAS_REF x WHERE x.BDCODEMP=e.BDCODEMP)\n" +
    "WHERE REPLACE(REPLACE(REPLACE(REPLACE(e.BDCNPJEMP,'.',''),'/',''),'-',''),' ','') = '" + d + "';\n";
}

/** A empresa do SCI pelo BDCODEMP (quando o CNPJ não achou: tenta o próprio código). */
function sqlEmpresaPorCodigo(bdcodemp) {
  const n = Number(bdcodemp) || 0;
  return CAB +
    "SELECT TRIM(CAST(e.BDCODEMP AS VARCHAR(12))) || '" + SENT + "' || COALESCE(r.BDNOMEMP,'') || '" + SENT + "' || TRIM(CAST(COALESCE(r.BDCODPLAPADRAO,0) AS VARCHAR(12)))\n" +
    "FROM TEMPRESAS e\n" +
    "LEFT JOIN TEMPRESAS_REF r ON r.BDCODEMP=e.BDCODEMP AND r.BDREFEMP=(SELECT MAX(x.BDREFEMP) FROM TEMPRESAS_REF x WHERE x.BDCODEMP=e.BDCODEMP)\n" +
    "WHERE e.BDCODEMP=" + n + ";\n";
}

/**
 * O balancete de uma empresa num mês (derivado dos lançamentos, Σdéb−Σcréd), como o SQL que o Vitor validou (empresa 66,
 * 08/2026). Cada conta analítica COM movimento vira uma linha; traz o classificador, a descrição, o tipo (0 sint/1 analít),
 * o nível e o BDINVERTESINAL para a tela decidir depois (o efeito dele é uma das incertezas a conferir).
 */
function sqlBalancete(bdcodemp, competencia) {
  const [ini, fim] = diasDoMes(competencia);
  return sqlBalancetePeriodo(bdcodemp, ini, fim);
}

/**
 * O balancete de um PERÍODO qualquer (de..ate, AAAA-MM-DD), para conferir com o balancete oficial do SCI, que é por período
 * (ex.: "01/02/2026 A 31/10/2026"). Saldo anterior = tudo antes de `de`; débito/crédito = dentro do período; saldo atual =
 * tudo até `ate`. Só contas analíticas COM movimento viram linha (as sintéticas o conferidor/tela somam pela hierarquia).
 */
function sqlBalancetePeriodo(bdcodemp, de, ate) {
  const ini = String(de), fim = String(ate);
  const n = Number(bdcodemp) || 0;
  return CAB +
    "WITH mov AS (\n" +
    "  SELECT BDCODEMP, BDCODPLAPADRAO, BDDEBITO AS CONTA, BDDATA, BDVALOR AS VDEB, 0 AS VCRED FROM VSUC_EMPRESAS_TLAN WHERE BDDEBITO IS NOT NULL\n" +
    "  UNION ALL\n" +
    "  SELECT BDCODEMP, BDCODPLAPADRAO, BDCREDITO, BDDATA, 0, BDVALOR FROM VSUC_EMPRESAS_TLAN WHERE BDCREDITO IS NOT NULL)\n" +
    "SELECT TRIM(CAST(p.BDCODTPLA AS VARCHAR(12))) || '" + SENT + "' || COALESCE(p.BDCTALON,'') || '" + SENT + "' || COALESCE(p.BDNOMCTA,'') || '" + SENT + "'\n" +
    "  || TRIM(CAST(COALESCE(p.BDTIPCTA,0) AS VARCHAR(4))) || '" + SENT + "' || TRIM(CAST(COALESCE(p.BDNIVEL,0) AS VARCHAR(4))) || '" + SENT + "' || TRIM(CAST(COALESCE(p.BDINVERTESINAL,0) AS VARCHAR(4))) || '" + SENT + "'\n" +
    "  || TRIM(CAST(CAST(SUM(CASE WHEN m.BDDATA <  DATE '" + ini + "' THEN m.VDEB-m.VCRED ELSE 0 END) AS NUMERIC(18,2)) AS VARCHAR(24))) || '" + SENT + "'\n" +
    "  || TRIM(CAST(CAST(SUM(CASE WHEN m.BDDATA BETWEEN DATE '" + ini + "' AND DATE '" + fim + "' THEN m.VDEB ELSE 0 END) AS NUMERIC(18,2)) AS VARCHAR(24))) || '" + SENT + "'\n" +
    "  || TRIM(CAST(CAST(SUM(CASE WHEN m.BDDATA BETWEEN DATE '" + ini + "' AND DATE '" + fim + "' THEN m.VCRED ELSE 0 END) AS NUMERIC(18,2)) AS VARCHAR(24))) || '" + SENT + "'\n" +
    "  || TRIM(CAST(CAST(SUM(CASE WHEN m.BDDATA <= DATE '" + fim + "' THEN m.VDEB-m.VCRED ELSE 0 END) AS NUMERIC(18,2)) AS VARCHAR(24)))\n" +
    "FROM mov m JOIN PLANOS_TPLA p ON p.BDCODPLAPADRAO=m.BDCODPLAPADRAO AND p.BDCODTPLA=m.CONTA\n" +
    "WHERE m.BDCODEMP=" + n + "\n" +
    "GROUP BY p.BDCODTPLA, p.BDCTALON, p.BDNOMCTA, p.BDTIPCTA, p.BDNIVEL, p.BDINVERTESINAL\n" +
    "ORDER BY p.BDCTALON;\n";
}

/**
 * O razão do mês: cada lançamento com os dois lados (débito e crédito) juntos ao plano para trazer o classificador e a
 * descrição. SEM BDCOMPL (texto livre, pode ter nome de pessoa física). A tela agrupa por conta a partir disto.
 */
function sqlRazao(bdcodemp, competencia) {
  const [ini, fim] = diasDoMes(competencia);
  const n = Number(bdcodemp) || 0;
  return CAB +
    "SELECT TRIM(CAST(t.BDCHAVE AS VARCHAR(20))) || '" + SENT + "' || TRIM(CAST(t.BDDATA AS VARCHAR(12))) || '" + SENT + "'\n" +
    "  || TRIM(CAST(COALESCE(t.BDDEBITO,0) AS VARCHAR(12))) || '" + SENT + "' || COALESCE(pd.BDCTALON,'') || '" + SENT + "' || COALESCE(pd.BDNOMCTA,'') || '" + SENT + "'\n" +
    "  || TRIM(CAST(COALESCE(t.BDCREDITO,0) AS VARCHAR(12))) || '" + SENT + "' || COALESCE(pc.BDCTALON,'') || '" + SENT + "' || COALESCE(pc.BDNOMCTA,'') || '" + SENT + "'\n" +
    "  || TRIM(CAST(CAST(COALESCE(t.BDVALOR,0) AS NUMERIC(18,2)) AS VARCHAR(24))) || '" + SENT + "' || COALESCE(t.BDLOTE,'') || '" + SENT + "' || COALESCE(t.BDDCTO,'') || '" + SENT + "' || TRIM(CAST(COALESCE(t.BDCODHIST,0) AS VARCHAR(12)))\n" +
    "FROM VSUC_EMPRESAS_TLAN t\n" +
    "LEFT JOIN PLANOS_TPLA pd ON pd.BDCODPLAPADRAO=t.BDCODPLAPADRAO AND pd.BDCODTPLA=t.BDDEBITO\n" +
    "LEFT JOIN PLANOS_TPLA pc ON pc.BDCODPLAPADRAO=t.BDCODPLAPADRAO AND pc.BDCODTPLA=t.BDCREDITO\n" +
    "WHERE t.BDCODEMP=" + n + " AND t.BDDATA BETWEEN DATE '" + ini + "' AND DATE '" + fim + "'\n" +
    "ORDER BY t.BDDATA, t.BDCHAVE;\n";
}

// ---------- os parsers (puros, para o teste) ----------

/** A empresa: a 1ª linha com a sentinela → {bdcodemp, nome, plano} | null. */
function parseEmpresa(linhas) {
  for (const l of linhas || []) {
    const c = celulas(l);
    if (!c || c.length < 3) continue;
    const bdcodemp = Number(c[0]) || 0;
    if (!bdcodemp) continue;
    return { bdcodemp, nome: vazio(c[1]), plano: Number(c[2]) || 0 };
  }
  return null;
}

/** O balancete: cada linha com a sentinela vira uma conta. */
function parseBalancete(linhas) {
  const contas = [];
  for (const l of linhas || []) {
    const c = celulas(l);
    if (!c || c.length < 10) continue;
    const reduzida = Number(c[0]) || 0;
    if (!reduzida && !vazio(c[1])) continue;   // descarta linha de mensagem do isql
    contas.push({
      reduzida, classificador: vazio(c[1]), descricao: vazio(c[2]),
      tipo: Number(c[3]) || 0, nivel: Number(c[4]) || 0, inverteSinal: Number(c[5]) || 0,
      saldoAnterior: numero(c[6]), debito: numero(c[7]), credito: numero(c[8]), saldoAtual: numero(c[9]),
    });
  }
  return contas;
}

/** O razão: cada linha com a sentinela vira um lançamento (sem BDCOMPL). */
function parseRazao(linhas) {
  const lancamentos = [];
  for (const l of linhas || []) {
    const c = celulas(l);
    if (!c || c.length < 12) continue;
    const chave = vazio(c[0]);
    if (!chave) continue;
    const conta = (reduzidaCell, classCell, descCell) => {
      const reduzida = Number(reduzidaCell) || 0;
      return reduzida ? { reduzida, classificador: vazio(classCell), descricao: vazio(descCell) } : null;
    };
    lancamentos.push({
      chave, data: vazio(c[1]),
      debito: conta(c[2], c[3], c[4]), credito: conta(c[5], c[6], c[7]),
      valor: numero(c[8]), lote: vazio(c[9]), documento: vazio(c[10]), historico: Number(c[11]) || 0,
    });
  }
  return lancamentos;
}

// ---------- subir para o nads (em pedaços, como o Alterdata) ----------

/** Um texto em pedaços de PEDACO caracteres. */
function emPedacos(texto) {
  const s = String(texto || '');
  const n = Math.max(1, Math.ceil(s.length / PEDACO));
  const out = [];
  for (let i = 0; i < n; i++) out.push(s.slice(i * PEDACO, (i + 1) * PEDACO));
  return out;
}

// ---------- o módulo ----------

// ligado quando há o isql E (a nossa cópia já existe OU há a cópia-fonte para copiar). A nossa cópia é criada por prepararCopia.
function disponivel() { return fs.existsSync(ISQL) && (fs.existsSync(BANCO) || fs.existsSync(COPIA_DE)); }

function iniciarSciBanco(db, log) {
  const painel = require('./painel');
  if (!disponivel()) {
    const falta = !fs.existsSync(ISQL) ? 'o isql (' + ISQL + ')' : 'a cópia do SCI (' + BANCO + ') nem a fonte (' + COPIA_DE + ')';
    log('SCI banco: desligado (falta ' + falta + ')');
    painel.modulo('sci-banco', 'SCI (balancete e razão)', false, 'falta ' + falta);
    db.collection('robo').doc('sciBanco').set({ ligado: false, maquinas: { [ONDE]: { firebird: fs.existsSync(ISQL) ? 'ok' : 'faltando', banco: fs.existsSync(BANCO) ? 'ok' : (fs.existsSync(COPIA_DE) ? 'a copiar' : 'faltando'), em: agora() } }, atualizadoEm: agora() }, { merge: true }).catch(() => {});
    return;
  }
  const pedidos = db.collection('pedidosSci');
  const estadoDoc = db.collection('robo').doc('sciBanco');
  log('SCI banco: ligado neste ' + ONDE + ' (lê o Firebird do SCI direto, só SELECT; isql ' + ISQL + ', banco ' + BANCO + ')');
  painel.modulo('sci-banco', 'SCI (balancete e razão)', true, 'lendo o banco do SCI');

  const saude = () => estadoDoc.set({ ligado: true, maquinas: { [ONDE]: { firebird: 'ok', banco: fs.existsSync(BANCO) ? 'ok' : 'faltando', em: agora() } }, atualizadoEm: agora() }, { merge: true }).catch(() => {});
  void saude();
  setInterval(() => void saude(), VERIFICAR_MS).unref();

  // fila serial (o Firebird embutido trava o arquivo por processo: uma leitura por vez)
  const naFila = new Set();
  let correndo = Promise.resolve();
  const enfileirar = id => {
    if (naFila.has(id)) return;
    naFila.add(id);
    correndo = correndo.then(() => atender(id)).catch(err => log('SCI banco: erro', id, err && err.message)).finally(() => naFila.delete(id));
  };

  // preparar a cópia do robô entra NA MESMA fila (nunca copiar por cima do arquivo enquanto o isql lê). prepararCopia não faz
  // nada quando a cópia já está em dia, então rodar de tempos em tempos só refaz depois que o SCI restaura (~04:45).
  const prepararNaFila = () => { correndo = correndo.then(() => prepararCopia(log)).then(r => { if (r && r.erro) log('SCI banco: cópia —', r.erro); }).catch(e => log('SCI banco: cópia erro —', e && e.message)); return correndo; };
  void prepararNaFila();
  setInterval(() => void prepararNaFila(), 30 * 60 * 1000).unref();

  async function pegar(id) {
    const ref = pedidos.doc(id);
    return db.runTransaction(async t => {
      const s = await t.get(ref);
      if (!s.exists || s.data().status !== 'pendente') return null;
      t.update(ref, { status: 'trabalhando', onde: ONDE, pegoEm: agora() });
      return s.data();
    });
  }
  const ler = async id => { const s = await pedidos.doc(id).get(); return s.exists ? s.data() : null; };

  async function atender(id) {
    const p = await pegar(id);
    if (!p) return;   // cancelado, já pego ou não é mais pendente
    const tipo = p.tipo || 'mensal';
    const fim = (campos) => pedidos.doc(id).update({ fimEm: agora(), ...campos }).catch(() => {});
    const erro = msg => fim({ status: 'erro', erro: String(msg).slice(0, 500), andamento: { pct: 100, etapa: 'erro', em: agora() } });
    if (tipo !== 'mensal') return erro('tipo de pedido desconhecido no SCI: ' + tipo);
    if (!competenciaValida(p.competencia)) return erro('competência inválida');
    const cnpj = limparDocumento(p.cnpj || '');
    const codigo = Number(p.codigo) || 0;
    if (!cnpj && !codigo) return erro('sem o CNPJ nem o código da empresa');

    const passos = [];
    const passo = (nome, pct) => {
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      return pedidos.doc(id).update({ passos, andamento: { pct, etapa: String(nome).slice(0, 200), em: agora() } }).catch(() => {});
    };
    await pedidos.doc(id).update({ passos: [], andamento: { pct: 5, etapa: 'começando', em: agora() } }).catch(() => {});

    // 1. a empresa no SCI (pelo CNPJ; se não achar, tenta o próprio código como BDCODEMP)
    await passo('encontrando a empresa no SCI', 15);
    let emp = null;
    if (cnpj) { const r = await rodarSql(sqlEmpresaPorCnpj(cnpj)); if (!r.ok) return erro('não consegui ler a empresa no SCI: ' + r.erro); emp = parseEmpresa(r.linhas); }
    if (!emp && codigo) { const r = await rodarSql(sqlEmpresaPorCodigo(codigo)); if (!r.ok) return erro('não consegui ler a empresa no SCI: ' + r.erro); emp = parseEmpresa(r.linhas); }
    if (!emp) return erro('a empresa não foi encontrada no SCI' + (cnpj ? ' pelo CNPJ ' + cnpj : '') + (codigo ? ' nem pelo código ' + codigo : ''));
    if (await cancelado(id)) return;

    // 2. o balancete
    await passo('lendo o balancete do SCI', 40);
    const rb = await rodarSql(sqlBalancete(emp.bdcodemp, p.competencia));
    if (!rb.ok) return erro('não consegui ler o balancete: ' + rb.erro);
    const contas = parseBalancete(rb.linhas);
    if (await cancelado(id)) return;

    // 3. o razão
    await passo('lendo o razão do SCI', 65);
    const rr = await rodarSql(sqlRazao(emp.bdcodemp, p.competencia));
    if (!rr.ok) return erro('não consegui ler o razão: ' + rr.erro);
    const lancamentos = parseRazao(rr.linhas);
    if (await cancelado(id)) return;

    // 4. sobe para o nads (em pedaços)
    await passo('subindo para o nads', 85);
    const col = pedidos.doc(id).collection('partes');
    const subir = async (rel, obj) => {
      const partes = emPedacos(JSON.stringify(obj));
      // apaga pedaços antigos (um pedido refeito) e grava os novos
      for (let i = 0; i < partes.length; i++) await col.doc(rel + '-' + String(i).padStart(3, '0')).set({ n: i, dados: partes[i] });
      return partes.length;
    };
    const pBal = await subir('balancete', { tipo: 'balancete', contas });
    const pRaz = await subir('razao', { tipo: 'razao', lancamentos });
    if (await cancelado(id)) return;

    await fim({
      status: 'pronto', erro: '', bdcodemp: emp.bdcodemp, empresaSci: emp.nome.slice(0, 200), plano: emp.plano,
      arquivos: {
        balancete: { status: 'pronto', partes: pBal, contas: contas.length, erro: '' },
        razao: { status: 'pronto', partes: pRaz, lancamentos: lancamentos.length, erro: '' },
      },
      andamento: { pct: 100, etapa: 'pronto', em: agora() },
    });
    if (painel.atividade) painel.atividade('sci-banco', 'Leu o balancete e o razão do SCI ' + emp.bdcodemp + ' ' + p.competencia + ' (' + contas.length + ' contas, ' + lancamentos.length + ' lançamentos)', p.criadoPor ? 'pedido de ' + p.criadoPor : '');
    log('SCI banco: pronto', id, 'BDCODEMP', emp.bdcodemp, p.competencia, contas.length + ' contas', lancamentos.length + ' lançamentos');
  }

  async function cancelado(id) {
    const p = await ler(id);
    if (p && p.status === 'cancelado') { log('SCI banco: cancelado no meio', id); return true; }
    return false;
  }

  // o que ficou em 'trabalhando' nesta máquina quando o robô reiniciou volta para a fila uma vez
  pedidos.where('status', '==', 'trabalhando').get().then(s => Promise.all(s.docs.filter(d => (d.data().onde || ONDE) === ONDE).map(d => {
    const t = Number(d.data().tentativas || 0);
    return t < 1 ? d.ref.update({ status: 'pendente', tentativas: t + 1, passos: [] }) : d.ref.update({ status: 'erro', erro: 'o robô reiniciou no meio duas vezes; peça de novo', fimEm: agora() });
  }))).catch(() => {});

  // os pendentes entram na fila (o mesmo id não entra duas vezes)
  require('./ouvinte').ouvir('pedidos do SCI (banco)', () => pedidos.where('status', '==', 'pendente'), snap => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') naFila.delete(ch.doc.id);
      else enfileirar(ch.doc.id);
    }
  }, log);
}

module.exports = {
  iniciarSciBanco, disponivel, prepararCopia,
  // para o script de leitura única (roda uma query no banco já preparado)
  rodarSql, BANCO, COPIA_DE,
  // puros, para o teste
  diasDoMes, numero, celulas, emPedacos, argsDoIsql, precisaCopiar, estavel,
  sqlEmpresaPorCnpj, sqlEmpresaPorCodigo, sqlBalancete, sqlBalancetePeriodo, sqlRazao,
  parseEmpresa, parseBalancete, parseRazao, SENT,
};
