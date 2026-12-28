// Os funcionários do DP para o RH da Área do Cliente, tirados do backup do Alterdata (28/12/2026: "puxa do backup do alterdata do DP
// os funcionarios"). O robô da Área roda no NILMA-SERVER, onde o backup cai toda madrugada: lê o .bcir mais novo (nunca o banco
// vivo) com o pg_restore, só as tabelas wdp.f<empresa> dos links e a das funções, direto para a memória.
//
// Da folha (wdp.r<empresa>, dp-folha.js) só saem os totais do mês, que não trazem de quem é cada valor.
//
// LGPD: da ficha só saem o nome, o CPF, o código, a função, a admissão e a demissão (nada de salário, endereço, banco, saúde ou
// família). Nada vai para o disco; para o banco vai só o que o cliente vê, com o CPF mascarado (core, registroComODp). O log
// leva só quantidades e nomes de colunas.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { PASTA_PADRAO, acharBackup, extrair } = require('./lcdpr-backup');

const F = require('./dp-folha');

const PG_RESTORE = [process.env.DP_PG_RESTORE, 'D:\\nads-dados\\alterdata-noturno\\bin\\pg_restore.exe', path.join(__dirname, 'bin', 'pg_restore.exe')];
const PRAZO_DO_INDICE_MS = 5 * 60 * 1000;
const COLUNAS = ['nmfuncionario', 'nrcpf', 'cdchamada', 'dtadmissao', 'dtdemissao', 'idfuncao'];
const MESES_DA_FOLHA = 13;
const TABELAS_DA_FUNCAO = ['wdp.funcoesb'];
const NOMES_DA_FUNCAO = ['nmfuncao', 'dsfuncao', 'nmcargo', 'descricao', 'nome'];

const tabelaDe = codigo => 'wdp.f' + String(codigo).padStart(5, '0');
const folhaDe = codigo => 'wdp.r' + String(codigo).padStart(5, '0');
const dia = v => { const d = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };
const texto = v => String(v == null ? '' : v).trim();

/** Os itens do índice do backup (pg_restore -l) com os dados das tabelas pedidas. */
function indiceDoBackup(pgRestore, arquivo, querem) {
  return new Promise((ok, falha) => {
    const filho = spawn(pgRestore, ['-l', arquivo], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const prazo = setTimeout(() => { filho.kill(); falha(new Error('o índice do backup demorou demais')); }, PRAZO_DO_INDICE_MS);
    let resto = '', erro = '';
    const itens = [];
    const olhar = l => { const m = /^\d+; \d+ \d+ TABLE DATA (\S+) (\S+) /.exec(l); if (m && querem.has(m[1] + '.' + m[2])) itens.push(l); };
    filho.stdout.setEncoding('utf8');
    filho.stdout.on('data', p => { const linhas = (resto + p).split(/\r?\n/); resto = linhas.pop(); linhas.forEach(olhar); });
    filho.stderr.on('data', b => { erro = (erro + b).slice(-500); });
    filho.on('error', e => { clearTimeout(prazo); falha(e); });
    filho.on('close', c => { clearTimeout(prazo); olhar(resto); if (c === 0) ok(itens); else falha(new Error('o pg_restore saiu com ' + c + ': ' + erro.trim().slice(-200))); });
  });
}

/** Lê cada empresa: { pessoas: Map(código → [{ cpf, nome, matricula, cargo, admissao, demissao }]), folha: Map(código → os meses) }. */
async function lerPessoas({ pgRestore, arquivo, codigos, log, indice = indiceDoBackup, tirar = extrair, hoje = new Date() }) {
  const querem = new Set([...codigos.map(tabelaDe), ...codigos.map(folhaDe), ...TABELAS_DA_FUNCAO, 'wdp.evento']);
  const desde = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth() - MESES_DA_FOLHA + 1, 1)).toISOString().slice(0, 7);
  const somadores = new Map(codigos.map(c => [c, F.somadorDaFolha(desde)]));
  const eventos = new Map();
  const itens = await indice(pgRestore, arquivo, querem);
  const linhas = new Map(codigos.map(c => [c, []]));
  const funcoes = new Map();
  if (!itens.length) throw new Error('o backup não tem as tabelas do DP');
  const daFuncao = Object.fromEntries(TABELAS_DA_FUNCAO.map(t => {
    let coluna = '';
    return [t, {
      colunas: cols => {
        coluna = cols.includes('idfuncao') ? NOMES_DA_FUNCAO.find(n => cols.includes(n)) || '' : '';
        if (!coluna) log('DP do backup: não achei o nome da função em ' + t + ' (colunas: ' + cols.slice(0, 40).join(', ') + ')');
        return coluna ? ['idfuncao', coluna] : [];
      },
      linha: o => { if (coluna && texto(o.idfuncao) && texto(o[coluna]) && !funcoes.has(texto(o.idfuncao))) funcoes.set(texto(o.idfuncao), texto(o[coluna])); },
    }];
  }));
  await tirar({ pgRestore, arquivo, itens, querem: { ...daFuncao, ...Object.fromEntries(codigos.map(c => [tabelaDe(c), { colunas: COLUNAS, linha: o => linhas.get(c).push(o) }])),
    'wdp.evento': { colunas: cols => ['idevento', 'nmevento'].filter(x => cols.includes(x)), linha: o => { if (o.idevento && o.nmevento) eventos.set(String(o.idevento), o.nmevento); } },
    ...Object.fromEntries(codigos.map(c => [folhaDe(c), { colunas: cols => F.COLUNAS.every(x => cols.includes(x)) ? F.COLUNAS : [], linha: o => somadores.get(c).linha(o) }])) } });
  const pessoas = new Map([...linhas].map(([c, l]) => [c, l.map(o => ({
    cpf: texto(o.nrcpf).replace(/\D/g, ''), nome: texto(o.nmfuncionario), matricula: texto(o.cdchamada), cargo: (funcoes.get(texto(o.idfuncao)) || '').slice(0, 80), admissao: dia(o.dtadmissao), demissao: dia(o.dtdemissao),
  }))]));
  // sem o nome dos eventos não dá para separar o FGTS e os descontos: melhor sem a folha que com ela errada; as pessoas seguem
  return { pessoas, folha: new Map([...somadores].map(([c, s]) => [c, eventos.size ? F.mesesDaFolha(s.somas(), eventos) : []])) };
}

/**
 * O DP na memória do robô da Área.
 *   pessoas(codigos)    { lista, folha } com as pessoas e os meses da folha; { lendo: true } antes da primeira leitura; {} sem o backup à mão
 *   atualizar(codigos)  lê se há backup novo ou empresa nova; true = as listas mudaram (ou a primeira leitura não deu)
 */
function criarDpDoBackup({ log, pasta = process.env.DP_BACKUP || PASTA_PADRAO, pgRestore = PG_RESTORE.find(p => p && fs.existsSync(p)), achar = acharBackup, ler = lerPessoas, existe = fs.existsSync }) {
  const temFonte = !!pgRestore && existe(pasta);
  let porCodigo = null, folhaPorCodigo = new Map(), lido = '', lendo = temFonte;
  return {
    pessoas(codigos) {
      if (lendo) return { lendo: true };
      const meus = [...new Set((codigos || []).map(Number))].filter(c => porCodigo && porCodigo.has(c));
      return meus.length ? { lista: meus.flatMap(c => porCodigo.get(c)), folha: F.juntarFolhas(meus.map(c => folhaPorCodigo.get(c) || [])) } : {};
    },
    async atualizar(codigos) {
      if (!temFonte) return false;
      const lista = [...new Set((codigos || []).map(Number))].filter(c => c > 0 && c < 100000).sort((a, b) => a - b);
      const primeira = lendo;
      try {
        const b = achar(pasta, Date.now());
        if (b.nome === lido && lista.every(c => porCodigo.has(c))) return false;
        const { pessoas: novo, folha } = await ler({ pgRestore, arquivo: b.caminho, codigos: lista, log });
        const todos = [...novo.values()].flat();
        porCodigo = novo; folhaPorCodigo = folha; lido = b.nome;
        log('DP do backup de ' + b.dia + ': folha de ' + [...folha.values()].filter(l => l.length).length + ' empresa(s); ' + todos.length + ' pessoa(s) de ' + [...novo.values()].filter(l => l.length).length + ' empresa(s); sem demissão ' + todos.filter(p => !p.demissao).length + '; com função ' + todos.filter(p => p.cargo).length);
        return true;
      } catch (err) {
        log('DP do backup: não consegui ler -', err.message);
        return primeira;
      } finally { lendo = false; }
    },
  };
}

module.exports = { criarDpDoBackup, lerPessoas, tabelaDe };
