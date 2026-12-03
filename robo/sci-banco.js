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
const BANCO = process.env.SCI_BANCO || 'C:\\SCI\\banco\\VSCI.SDB_TESTERESTORE';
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
const soDigitos = s => String(s || '').replace(/\D/g, '');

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

// ---------- os SELECT (puros, para o teste conferir o SQL) ----------

const CAB = 'SET HEADING OFF;\nSET NAMES UTF8;\n';
// o começo de cada linha de dados que vale: para separar das mensagens do isql que não têm a sentinela

/** A empresa do SCI pelo CNPJ (TEMPRESAS + o nome atual de TEMPRESAS_REF, o maior BDREFEMP). */
function sqlEmpresaPorCnpj(cnpj) {
  const d = soDigitos(cnpj);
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

function disponivel() { return fs.existsSync(ISQL) && fs.existsSync(BANCO); }

function iniciarSciBanco(db, log) {
  const painel = require('./painel');
  if (!disponivel()) {
    const falta = !fs.existsSync(ISQL) ? 'o isql (' + ISQL + ')' : 'o banco do SCI (' + BANCO + ')';
    log('SCI banco: desligado (falta ' + falta + ')');
    painel.modulo('sci-banco', 'SCI (balancete e razão)', false, 'falta ' + falta);
    db.collection('robo').doc('sciBanco').set({ ligado: false, maquinas: { [ONDE]: { firebird: fs.existsSync(ISQL) ? 'ok' : 'faltando', banco: fs.existsSync(BANCO) ? 'ok' : 'faltando', em: agora() } }, atualizadoEm: agora() }, { merge: true }).catch(() => {});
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
    const cnpj = soDigitos(p.cnpj);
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
  iniciarSciBanco, disponivel,
  // puros, para o teste
  diasDoMes, numero, celulas, emPedacos, argsDoIsql,
  sqlEmpresaPorCnpj, sqlEmpresaPorCodigo, sqlBalancete, sqlBalancetePeriodo, sqlRazao,
  parseEmpresa, parseBalancete, parseRazao, SENT,
};
