// A barra suspensa do robô no PC (07/12/2026, Vitor: "um botao suspenso de pausa ou de parar ele, com os segundos que ele ta
// rodando ... onde eu vejo a fila la no pc"). Abre o painel_do_robo.py e conversa com ele por linhas de JSON: manda o estado
// (o que roda, há quanto tempo, a fila, se está pausado) e faz o que o Vitor clicou (alterdata.js: controle).
//
// A pausa fica num arquivo: a atualização do GitHub reinicia o robô, e um robô pausado não pode voltar a clicar sozinho.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const NOMES = {
  balancete: 'Balancete', mensal: 'Balancete e razão', importar: 'Importar lançamentos', fiscal: 'Notas do Fiscal', razaoConta: 'Razão', balanceteDinamico: 'Balancete dinâmico',
  balancetePeriodo: 'Balancete', sciLancamentos: 'SCI: lançamentos', sciBalancete: 'SCI: balancete', sciExcluir: 'SCI: excluir lote', sciImportar: 'SCI: importar', olhar: 'Olhar a tela',
  abrirPrograma: 'Abrir programa', rescisaoDp: 'TRCT do DP', inssFuncionarioDp: 'INSS por funcionário (DP)', feriasDp: 'Férias (DP)', folhaDp: 'Folha (DP)', conferirRescisao: 'Conferir rescisões', substituirContas: 'Substituir contas', lucrosReinf: 'Lucros no REINF',
  pagamentosReceita: 'Pagamentos da Receita',
};

/** "Razão 21403 · 175": o que o pedido faz, em poucas palavras. */
function nomeDoPedido(p) {
  let n = NOMES[p.tipo || 'balancete'] || String(p.tipo);
  if (p.tipo === 'razaoConta') n = (p.contrapartida || p.lancamento ? 'Lançamento na ' : 'Razão ') + (p.conta || '');
  if (p.tipo === 'olhar' && p.programa === 'teste') n = 'Teste do robô';
  if (p.tipo === 'abrirPrograma') n = p.programa === 'fechar' ? 'Fechar o Alterdata' : 'Abrir ' + ({ dp: 'o DP', contabil: 'o Contábil', fiscal: 'o Fiscal', wphd: 'o WPHD' }[p.programa] || 'programa');
  if (p.tipo === 'fiscal' && p.relatorio) n = 'Fiscal: ' + p.relatorio;
  if (p.tipo === 'integracaoContabil') n = (p.acao === 'desmarcar' ? 'Desmarcar ' : 'Importar ') + (p.relatorio || 'notas');
  return n + (Number(p.codigo) > 0 ? ' · ' + p.codigo : '');
}

/** A pausa guardada em disco. */
function pausaEmDisco(arquivo) {
  return {
    ler: () => fs.existsSync(arquivo),
    gravar: sim => {
      try { if (sim) { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); fs.writeFileSync(arquivo, new Date().toISOString()); } else fs.rmSync(arquivo, { force: true }); } catch (e) { /* vale só até reiniciar */ }
    },
  };
}

/** Abre a barra e a mantém aberta. controle: {estado, pausar, continuar, parar, limpar} (alterdata.js). */
function ligarPainel({ python, controle, log, abrir = spawn, cadaMs = 500 }) {
  let quedas = 0;
  function iniciar() {
    const filho = abrir(python, ['-I', path.join(__dirname, 'painel_do_robo.py')], { cwd: __dirname, stdio: ['pipe', 'pipe', 'pipe'] });
    const desde = Date.now();
    let resto = '', erros = '', antes = '', mandadoEm = 0, saiu = false;
    const relogio = setInterval(() => {
      const e = controle.estado();
      // o relógio anda sozinho na barra: só manda quando muda, e a cada 10 s para acertar
      const chave = JSON.stringify({ ...e, rodando: e.rodando && { ...e.rodando, seg: 0 } });
      if (chave === antes && Date.now() - mandadoEm < 10000) return;
      antes = chave; mandadoEm = Date.now();
      filho.stdin.write(JSON.stringify(e) + '\n');
    }, cadaMs);
    if (relogio.unref) relogio.unref();
    filho.stdin.on('error', () => {});
    filho.stdout.on('data', b => {
      resto += b.toString('utf8');
      const linhas = resto.split(/\r?\n/);
      resto = linhas.pop();
      for (const l of linhas) {
        let c = '';
        try { c = JSON.parse(l).comando; } catch (e) { continue; }
        if (!['pausar', 'continuar', 'parar', 'limpar'].includes(c)) continue;
        log('barra do robô: ' + c);
        Promise.resolve().then(() => controle[c]()).catch(err => log('barra do robô: ' + c + ' não deu:', err.message));
      }
    });
    filho.stderr.on('data', b => { erros = (erros + b.toString('utf8')).slice(-600); });
    const fim = motivo => {
      if (saiu) return;
      saiu = true;
      clearInterval(relogio);
      quedas = Date.now() - desde > 60000 ? 1 : quedas + 1;
      log('a barra do robô fechou (' + motivo + ')' + (erros ? ': ' + erros.trim().split('\n').pop() : ''));
      // sem insistir: se não abre três vezes seguidas, o robô segue sem ela. Pausado sem barra ninguém tira a pausa: solta
      if (quedas < 3) setTimeout(iniciar, 5000).unref();
      else if (controle.estado().pausado) { log('sem a barra, tirei a pausa do robô'); controle.continuar(); }
    };
    filho.on('error', err => fim(err.message));
    filho.on('exit', c => fim('saída ' + c));
  }
  iniciar();
}

/** A moldura azul piscando em volta da tela (09/12/2026, Vitor: "podia colocar nesse robo ao redor da tela piscando, em azul, para
 *  saber que ele ta mexendo"): só com um pedido andando; parado, pausado ou sem pedido, some. */
const molduraLigada = e => !!(e && e.rodando && !e.rodando.parado && !e.pausado);
function ligarMoldura({ python, controle, log, abrir = spawn, cadaMs = 500 }) {
  let quedas = 0;
  function iniciar() {
    const filho = abrir(python, ['-I', path.join(__dirname, 'moldura_do_robo.py')], { cwd: __dirname, stdio: ['pipe', 'ignore', 'pipe'] });
    const desde = Date.now();
    let antes = null, mandadoEm = 0, erros = '', saiu = false;
    const relogio = setInterval(() => {
      let sim = false;
      try { sim = molduraLigada(controle.estado()); } catch (e) { /* esconde */ }
      if (sim === antes && Date.now() - mandadoEm < 5000) return;
      antes = sim; mandadoEm = Date.now();
      filho.stdin.write((sim ? '1' : '0') + '\n');
    }, cadaMs);
    if (relogio.unref) relogio.unref();
    filho.stdin.on('error', () => {});
    filho.stderr.on('data', b => { erros = (erros + b.toString('utf8')).slice(-600); });
    const fim = motivo => {
      if (saiu) return;
      saiu = true;
      clearInterval(relogio);
      quedas = Date.now() - desde > 60000 ? 1 : quedas + 1;
      log('a moldura do robô fechou (' + motivo + ')' + (erros ? ': ' + erros.trim().split('\n').pop() : ''));
      if (quedas < 3) setTimeout(iniciar, 5000).unref();     // três quedas seguidas: o robô segue sem ela
    };
    filho.on('error', err => fim(err.message));
    filho.on('exit', c => fim('saída ' + c));
  }
  iniciar();
}

module.exports = { ligarPainel, ligarMoldura, molduraLigada, nomeDoPedido, pausaEmDisco };
