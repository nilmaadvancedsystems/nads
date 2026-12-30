// Os relatórios do Alterdata pelo robô (Vitor, 14/10/2026: "vamos começar com o balancete"; "eu não quero o Claude como
// robô"; 04/11/2026: "quero criar um robo que puxa balancete e planilha de conta e upa no nads", "isso tem que rodar no
// servidor"). Os pedidos ficam em pedidosAlterdata:
//   - {tipo:'balancete'}: a Conferência pede o balancete; o .xlsx volta em pedidosAlterdata/{id}/arquivo/xlsx (base64);
//   - {tipo:'mensal'}: a página Alterdata da empresa (Tarefas) pede o balancete e o razão de todas as contas do mês; os
//     arquivos voltam em pedaços (pedidosAlterdata/{id}/partes/{balancete|razao}-{nnn}, {dados: base64}) e o resumo em
//     arquivos.{balancete|razao} = {status, nome, tamanho, partes, erro}.
// Os roteiros (alterdata_balancete.py, alterdata_razao.py) rodam no Contábil JÁ ABERTO E LOGADO desta máquina (nunca
// digitam login, não tocam no banco do Alterdata). A fila (alterdata-fila.js) faz um por vez, com pasta própria por pedido,
// junta o repetido e tem prazo. Quem atende: a máquina com o Contábil aberto e logado. Cada pedido é pego numa transação
// (pendente → trabalhando, com o onde): duas máquinas nunca pegam o mesmo. O estado do Contábil de cada máquina vai para
// robo/alterdata.maquinas.{onde} (a página mostra quando nenhum está pronto).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { ouvir } = require('./ouvinte');
const painel = require('./painel');
const pausaLocal = require('./pausa-local');
const { nomeDoPedido, pausaEmDisco } = require('./painel-do-robo');
const { criarFilaAlterdata, periodo } = require('./alterdata-fila');
const numeros = require('./alterdata-numeros');
const { garantirTelaAtiva, minhaSessao, prepararSessao, explicarErro } = require('./sessao-no-console');

const DRIVE = process.env.ARQUIVO_DRIVE || 'G:\\Meu Drive';
// ALTERDATA_ONDE: o nome de outro PC com o robô (alterdata-no-pc.js, 16/11/2026: "pc-<computador>")
const ONDE = process.env.ARQ_SO_SERVIDOR === '1' ? 'servidor' : (process.env.ALTERDATA_ONDE || 'pc');
// a pasta de trabalho de cada pedido: no servidor, o disco local (o G: de lá está em "transmitir" e leva ~30 s por arquivo;
// os arquivos sobem direto para o banco, a pasta é só o rascunho); no PC, o Drive, como no teste de 04/11/2026
const PASTA_PEDIDOS = process.env.ALTERDATA_PEDIDOS
  || (ONDE === 'servidor' ? 'D:\\nads-dados\\alterdata\\pedidos' : path.join(DRIVE, 'Claudio Secretario', 'Alterdata', 'pedidos'));
// o Python do servidor fica em D:\Programas\Python313 (fora do PATH); no PC, o do PATH
const PYTHON = process.env.PYTHON_EXE || ['D:\\Programas\\Python313\\python.exe'].find(p => fs.existsSync(p)) || 'python';
const ROTEIROS = { balancete: path.join(__dirname, 'alterdata_balancete.py'), razao: path.join(__dirname, 'alterdata_razao.py'), dinamico: path.join(__dirname, 'alterdata_dinamico.py'), importar: path.join(__dirname, 'alterdata_importar.py'), fiscal: path.join(__dirname, 'alterdata_fiscal.py'), razaoConta: path.join(__dirname, 'alterdata_razao_conta.py'), dinamicoPeriodo: path.join(__dirname, 'alterdata_dinamico_periodo.py'), balancetePeriodo: path.join(__dirname, 'alterdata_balancete_periodo.py'),
  // os lançamentos do SCI (27/11/2026): o roteiro que o Vitor ensinou no SCI, no PC dele
  sciLancamentos: path.join(__dirname, 'sci_extrair_lancamentos.py'),
  // excluir no SCI um lançamento (pela chave) ou o lote inteiro (27/11/2026, a rotina que o Vitor ensinou)
  sciExcluir: path.join(__dirname, 'sci_excluir_lote.py') };
// os roteiros que podem ainda não existir neste PC (o balancete do SCI, 27/11/2026: a sessão do robô ainda testa o caminho que o
// Vitor ensinou): sem o arquivo, só aquele pedido dá erro; o módulo do Alterdata liga do mesmo jeito
const ROTEIROS_OPCIONAIS = { sciBalancete: path.join(__dirname, 'sci_balancete.py'),
  // importar no SCI a planilha que o nads manda (07/12/2026): o gerador 14, sempre
  sciImportar: path.join(__dirname, 'sci_importar_planilha.py'),
  // olhar a tela de longe (02/12/2026): só a foto e a árvore das janelas do Alterdata, sem clicar (alterdata_olhar.py)
  olhar: path.join(__dirname, 'alterdata_olhar.py'),
  // abrir um programa do Alterdata pelo WPHD (02/12/2026, o caminho que o Vitor gravou): já aberto, vai direto
  abrirPrograma: path.join(__dirname, 'alterdata_abrir.py'),
  // o TRCT da rescisão do DP em planilha (02/12/2026, o caminho que o Vitor gravou)
  rescisaoDp: path.join(__dirname, 'alterdata_rescisao.py'),
  // a Conferência INSS por Funcionário do DP em planilha (10/12/2026, o "PESQUISAR INSS POR FUNCIONARIO" que o Vitor gravou)
  inssFuncionarioDp: path.join(__dirname, 'alterdata_inss_funcionario.py'),
  feriasDp: path.join(__dirname, 'alterdata_ferias_dp.py'),
  folhaDp: path.join(__dirname, 'alterdata_folha_dp.py'),
  // substituir contas pela Manutenção do Contábil (03/12/2026, o caminho que o Vitor gravou): a troca em massa de uma conta
  lote: path.join(__dirname, 'alterdata_lote.py'),
  substituirContas: path.join(__dirname, 'alterdata_substituir_contas.py'),
  // as notas do Fiscal para o Contábil (07/12/2026, as gravações do Vitor): importar (exportar para o Contábil) e desmarcar
  integracaoContabil: path.join(__dirname, 'alterdata_integracao_contabil.py'),
  // a distribuição de lucros no REINF do Fiscal (07/12/2026, a gravação do Vitor): só consulta, um PDF por mês
  lucrosReinf: path.join(__dirname, 'alterdata_lucros_reinf.py'),
  // o backup de um lote (17/12/2026, a gravação do Vitor): Lançamentos › Exportar lançamentos (WCont), o ano todo, num .txt na pasta de backup
  backupLote: path.join(__dirname, 'alterdata_backup_lote.py') };
const ROTEIRO_ESTADO = path.join(__dirname, 'alterdata_estado.py');
// a sessão do Windows do robô (19/11/2026, o acesso remoto no meio dos pedidos): a de agora, para explicar um erro
const ROTEIRO_SESSAO = path.join(__dirname, 'alterdata_sessao.py');
// a tela como o robô a vê (09/11/2026: tudo dava "não abriu" e o log não dizia o que havia na tela): os roteiros põem o
// tamanho da tela e uma foto no erro de janela que não abriu (ALTERDATA_TELA) e, a pedido (o arquivo tela.pedido com
// "foto", "abas" e/ou "uia"), o robô tira o diagnóstico com a fila parada; a saída fica na pasta tela
const ROTEIRO_TELA = path.join(__dirname, 'alterdata_tela.py');
const PASTA_TELA = process.env.ALTERDATA_TELA || path.join(path.dirname(PASTA_PEDIDOS), 'tela');
// a pausa da barra do PC: o arquivo existe = pausado (o com_pausa.py olha antes de cada clique)
const ARQUIVO_PAUSA = path.join(PASTA_TELA, '..', 'pausado.txt');
const ROTEIRO_PAUSA = path.join(__dirname, 'com_pausa.py');
const PEDIDO_TELA = path.join(path.dirname(PASTA_PEDIDOS), 'tela.pedido');
// a tela de atualizações do Alterdata ao abrir: o robô clica em "Ver depois" (05/11/2026)
const ROTEIRO_AVISOS = path.join(__dirname, 'alterdata_avisos.py');
// o login do robô (04/11/2026, Vitor: "tem um login criado especificamente para o robo, onde ele tem permissão so de puxar
// relatorio"): a credencial fica só no Gerenciador de Credenciais do Windows (nads-alterdata-robo); sem ela, o robô só espera
const ROTEIRO_LOGIN = path.join(__dirname, 'alterdata_login.py');
const WCONT = process.env.ALTERDATA_WCONT || 'C:\\Program Files (x86)\\Alterdata\\Pack\\Diamond\\Contabil\\wcont.exe';
const ABRIR_DE_NOVO_MS = 15 * 60 * 1000;
const LIMITE_MS = 9 * 60 * 1000;
const PEDACO = 700 * 1000;   // caracteres de base64 por pedaço (o documento do Firestore vai até 1 MiB)
const VERIFICAR_MS = 60 * 1000;
const batidaDoEstado = require('./batimento').criarBatimento({ ignorar: ['atualizadoEm', 'maquinas.' + ONDE + '.em'], freioMs: 0 });
const ASSENTAR_MS = 60 * 1000;

const agora = () => new Date().toISOString();
// os robôs em PCs de pessoas: o deste PC atende só o dono (17/11/2026)
let ROBOS_DE_PC = [];
try { ROBOS_DE_PC = require('../packages/core/src/robos/robosDePc.json'); } catch (e) { /* sem o arquivo: nenhum */ }
const DONO_UID = (ROBOS_DE_PC.find(r => r.maquina === ONDE) || {}).uid || '';
const DONOS_DE_PC = new Set(ROBOS_DE_PC.map(r => r.uid));
// a fila só do robô de PC (17/11/2026): o servidor ainda no robô de 11/11 pegava os pedidos do Vitor (o razão de uma conta, as
// notas do Fiscal) e respondia "tipo desconhecido". O pedido com status 'pendentePc' o servidor antigo não enxerga (ele só ouve
// 'pendente'); o robô de um PC ouve os dois.
const ESPERANDO = DONO_UID ? ['pendente', 'pendentePc'] : ['pendente'];
const ESTADOS = { ok: 'aberto e logado', login: 'na tela de login', abrindo: 'entrando (tela de abertura)', fechado: 'fechado', dois: 'aberto duas vezes', erro: 'sem resposta' };

/** Se já tem um Contábil (wcont.exe) rodando nesta máquina, mesmo sem janela à mostra (05/11/2026, Vitor: "o robo tem que
 *  verificar se o contabil ja ta aberto antes de abrir outro"). Na dúvida (o tasklist falhou), diz que sim: não abre. */
function contabilRodando() {
  return new Promise(resolve => execFile('tasklist', ['/fi', 'imagename eq wcont.exe', '/fo', 'csv', '/nh'], { windowsHide: true, timeout: 30 * 1000 },
    (err, out) => resolve(err ? true : /wcont\.exe/i.test(String(out || '')))));
}

/** O Contábil desta máquina: ok | login | fechado | dois | erro (sem mexer em nada). */
function estadoDoContabil() {
  return new Promise(resolve => {
    // 90 s: o roteiro leva 0,1 s, mas no servidor ocupado o Python às vezes demora mais de 30 s só para abrir
    execFile(PYTHON, ['-I', ROTEIRO_ESTADO], { cwd: __dirname, windowsHide: true, timeout: 90 * 1000 }, (err, out, errs) => {
      const m = String(out || '').match(/ESTADO:\s*(\w+)/);
      const c = String(out || '').match(/CAMPOS:\s*(.+)/);
      const d = String(out || '').match(/DIAG:\s*(.+)/);
      const aviso = String(out || '').match(/AVISO:\s*(\d+)\s*(.*)/);
      const fiscal = String(out || '').match(/FISCAL:\s*(\w+)/);
      if (c && d) d[1] = d[1] + ' · campos: ' + c[1];
      // o porquê, para o log: o DIAG do roteiro, ou o fim do erro do Python, ou o prazo
      const porque = d ? d[1].trim() : err ? (err.killed ? 'passou de 90 s' : String(errs || err.message).trim().split('\n').pop().slice(0, 200)) : '';
      resolve({ estado: m ? m[1] : 'erro', porque, prazo: !m && !!err && !!err.killed, aviso: aviso ? { janela: aviso[1], qual: aviso[2].trim() } : null, fiscal: fiscal ? fiscal[1] : '' });
    });
  });
}

/** Mata o Python e o que ele abriu (no Windows, a árvore inteira). */
function matar(filho) {
  try {
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(filho.pid), '/T', '/F'], { windowsHide: true }, () => {});
    else filho.kill();
  } catch (_) { /* já saiu */ }
}

// o que o roteiro fez com a tela (TELA: …, de alterdata_tela.preparar_tela) vai para o log, sem repetir a mesma frase
let registrarTela = () => {};
let registrarDiag = () => {};
// o Pausar no meio do roteiro (com_pausa.py): 'parado', 'segue', ou o que a pessoa precisa fazer para continuar
let registrarPausa = () => {};

/** Roda um roteiro; PASSO: … vira passo; RESULTADO: {…} é o fim; o sinal (o prazo da fila) mata o roteiro. */
let contadorDaVez = 0;
function rodarRoteiro(relatorio, a, passo, sinal, clique = () => {}, extra = {}) {
  const roteiro = ROTEIROS[relatorio] || ROTEIROS_OPCIONAIS[relatorio];
  if (ROTEIROS_OPCIONAIS[relatorio] && !fs.existsSync(roteiro)) return Promise.resolve({ ok: false, erro: 'falta o roteiro ' + path.basename(roteiro) + ' neste PC (o robô ainda não aprendeu esse caminho)' });
  const args = relatorio === 'olhar' ? [a.pasta, ...(a.modo ? [a.modo] : [])]
    : relatorio === 'abrirPrograma' ? [a.programa]
    : relatorio === 'rescisaoDp' ? [String(a.codigo), a.inicio, a.fim, a.destino]
    : relatorio === 'inssFuncionarioDp' ? [String(a.codigo), a.mesAno, a.destino]
    : relatorio === 'feriasDp' ? [String(a.codigo), a.inicio, a.fim, a.destino]
    : relatorio === 'folhaDp' ? [String(a.codigo), a.inicio, a.destino, ...(a.ate ? [a.ate] : [])]
    : relatorio === 'lote' ? [String(a.codigo), a.acao, a.lote, ...(a.nome ? ['--nome=' + a.nome] : []), ...(a.novoNome ? ['--novo-nome=' + a.novoNome] : []), ...(a.liberar ? ['--liberar'] : [])]
    : relatorio === 'substituirContas' ? [String(a.codigo), a.de, a.para, a.inicio, a.fim, ...(a.nomeTem ? ['--nome-tem=' + a.nomeTem] : []), ...(a.simular ? ['--simular'] : [])]
    : relatorio === 'lucrosReinf' ? [String(a.codigo), a.de, a.ate, a.pasta]
    : relatorio === 'backupLote' ? [String(a.codigo), a.lote, String(a.ano), a.pasta, a.nome, ...(a.ensaio ? ['--ensaio'] : [])]
    : relatorio === 'integracaoContabil' ? [a.acao, a.relatorio, String(a.codigo), a.inicio, a.fim, a.pasta, ...(a.lote ? ['--lote=' + a.lote] : []), ...(a.simular ? ['--simular'] : [])]
    : relatorio === 'sciLancamentos' || relatorio === 'sciBalancete' ? [String(a.codigo), a.competenciaSci]
    : relatorio === 'sciExcluir' ? [...(a.chave ? [String(a.codigo), '--chave', a.chave] : [String(a.codigo), a.lote]), ...(a.ano ? ['--ano', a.ano] : [])]
    : relatorio === 'sciImportar' ? [String(a.codigo), a.destino, a.nomeDaEmpresa]
    : relatorio === 'razao' ? [String(a.codigo), a.inicio, a.fim, a.pasta, a.destino]
    : relatorio === 'importar' ? [String(a.codigo), a.lote, a.destino]
      : relatorio === 'fiscal' ? [a.relatorio, String(a.codigo), a.inicio, a.fim, a.destino]
        : relatorio === 'razaoConta' ? [String(a.codigo), a.conta, a.inicio, a.fim, a.destino, ...(a.caminho ? ['--caminho=' + a.caminho] : []), ...(a.soConsultar ? ['--so-consultar'] : []), ...(a.contrapartida ? ['--contrapartida=' + a.contrapartida] : []), ...((a.contrapartida || a.lancamento) && a.nomeTem ? ['--nome-tem=' + a.nomeTem] : []), ...(a.pesquisa ? ['--pesquisa=' + a.pesquisa] : []), ...(a.lancamento ? ['--lancamento=' + JSON.stringify(a.lancamento)] : []), ...(a.manter ? ['--manter'] : [])]
          : relatorio === 'dinamicoPeriodo' ? [String(a.codigo), a.inicio, a.fim, a.destino]
      : [String(a.codigo), a.inicio, a.fim, a.destino];
  // o revezamento (16/12/2026): o arquivo que a fila cria quando devolve a tela ao roteiro (alterdata_vez.py)
  const arquivoVez = extra.soltou ? path.join(PASTA_TELA, 'vez-' + process.pid + '-' + (++contadorDaVez) + '.txt') : '';
  if (arquivoVez) { try { fs.mkdirSync(PASTA_TELA, { recursive: true }); } catch (_) { /* segue */ } }
  return new Promise(resolve => {
    // ALTERDATA_SERVIDOR: no servidor, o roteiro não clica com alguém conectado por acesso remoto (alterdata_sessao.py)
    // no PC com a barra do robô, o roteiro roda pelo com_pausa.py: o Pausar para na hora (08/12/2026)
    const filho = spawn(PYTHON, ['-I', ...(DONO_UID && process.platform === 'win32' ? [ROTEIRO_PAUSA, ARQUIVO_PAUSA] : []), roteiro, ...args], { cwd: __dirname, windowsHide: true, env: { ...process.env, ALTERDATA_VEZ: arquivoVez, ALTERDATA_TELA: PASTA_TELA, ALTERDATA_SERVIDOR: ONDE === 'servidor' ? '1' : '' } });
    let resto = '', erros = '', resultado = null, prazoDoFim = null, terminou = false, sessao = null;
    const diags = [];
    const terminar = () => {
      if (terminou) return;
      terminou = true;
      clearTimeout(prazoDoFim);
      if (arquivoVez) { try { fs.unlinkSync(arquivoVez); } catch (_) { /* não criado */ } }
      resolve(Object.assign(resultado || { ok: false, erro: 'o roteiro parou sem resultado' + (erros ? ': ' + erros.trim().split('\n').pop().slice(0, 200) : '') }, diags.length ? { diag: diags.slice(-60) } : {}, sessao ? { sessao } : {}));
    };
    filho.stdout.on('data', b => {
      resto += b.toString('utf8');
      const linhas = resto.split(/\r?\n/);
      resto = linhas.pop();
      for (const l of linhas) {
        const ps = l.match(/^PAUSA:\s*(.+)$/);
        if (ps) { registrarPausa(ps[1].trim()); continue; }
        // o roteiro esperando o Contábil trabalhar (o razão grande, 09/12/2026): vivo, e o teto maior que ele pede
        if (/^VIVO:/.test(l)) { if (extra.vivo) extra.vivo(); continue; }
        // o revezamento: soltou a tela; quer de volta (o arquivo aparece quando ela vagar)
        const vz = l.match(/^VEZ:\s*(soltei|quero)/);
        if (vz) {
          if (vz[1] === 'soltei') { if (extra.soltou) extra.soltou(); }
          else {
            const dar = () => { try { fs.writeFileSync(arquivoVez, '1'); } catch (e) { diags.push('não devolvi a tela: ' + e.message); } };
            if (extra.querer) extra.querer(dar); else if (arquivoVez) dar();
          }
          continue;
        }
        const pz = l.match(/^PRAZO:\s*(\d+)/);
        if (pz) { if (extra.prazo) extra.prazo(Number(pz[1])); continue; }
        // o roteiro do SCI escreve em português simples (27/11/2026): cada linha é um passo; "pronto: <arquivo> (n bytes)" é o
        // fim que deu certo, "parei: …" e "o SCI … não está aberto" são o erro
        if (relatorio === 'sciLancamentos' || relatorio === 'sciBalancete' || relatorio === 'sciExcluir' || relatorio === 'sciImportar') {
          const t = l.trim();
          // a exclusão e a importação dizem uma frase no fim, não um arquivo
          const frase = relatorio === 'sciExcluir' || relatorio === 'sciImportar';
          const pronto = frase ? t.match(/^pronto:\s*(.+)$/) : t.match(/^pronto:\s*(.+?)(?:\s*\(\d+ bytes\))?$/);
          // a exclusão: "pronto: lote M583EDT excluído da empresa 583" (depois ainda fecha as janelas: o fim é quando o roteiro sai)
          if (pronto && frase) { resultado = { ok: true, mensagem: pronto[1] }; void passo(t); }
          else if (/^uso:|^não achei o arquivo/.test(t)) resultado = { ok: false, erro: 'o roteiro recusou o pedido: ' + t };
          else if (pronto) resultado = { ok: true, arquivo: pronto[1] };
          else if (/^parei:/.test(t)) resultado = { ok: false, erro: t.replace(/^parei:\s*/, '') };
          else if (/não está aberto/.test(t)) resultado = { ok: false, erro: t };
          else if (t) void passo(t);
          continue;
        }
        const m = l.match(/^PASSO:\s*(.+)$/);
        if (m) void passo(m[1]);
        const c = l.match(/^CLIQUE:\s*(.+)$/);
        if (c) void clique(c[1]);
        const t = l.match(/^TELA:\s*(.+)$/);
        if (t) registrarTela(t[1].trim());
        // a sessão do começo (alterdata_tela.preparar_tela): o robô compara com a do fim se der erro
        const se = l.match(/^SESSAO:\s*(\{.*\})\s*$/);
        if (se) { try { sessao = JSON.parse(se[1]); } catch (_) { /* mal escrita */ } }
        // o que o roteiro do Fiscal viu na tela (16/11/2026: as telas do Fiscal ainda estão sendo aprendidas)
        const dg = l.match(/^DIAG:\s*(.+)$/);
        if (dg) { registrarDiag(dg[1].trim()); diags.push(dg[1].trim().slice(0, 300)); }
        const r = l.match(/^RESULTADO:\s*(\{.*\})\s*$/);
        if (r) { try { resultado = JSON.parse(r[1]); } catch (_) { /* mal escrito */ } }
        // o resultado saiu: o roteiro tem 3 s para fechar (17/11/2026, Vitor: "encerra ele dentro de 3s, pq ta bugando, parece que
        // ele continua, quando liga outro, ja nao funciona mais"); o Python que fica preso na saída (o UI Automation) é morto
        if (r && !prazoDoFim) prazoDoFim = setTimeout(() => { matar(filho); terminar(); }, 3000);
      }
    });
    filho.stderr.on('data', b => { erros += b.toString('utf8'); if (erros.length > 2000) erros = erros.slice(-2000); });
    if (sinal) sinal.addEventListener('abort', () => matar(filho));
    filho.on('error', err => resolve({ ok: false, erro: 'não consegui rodar o Python: ' + err.message }));
    // o que o roteiro viu na tela (DIAG:) vai junto no resultado: a fila guarda no pedido (o Fiscal, 16/11/2026)
    filho.on('close', () => terminar());
  });
}

function iniciarAlterdata(db, log) {
  const faltam = Object.values(ROTEIROS).concat(ROTEIRO_ESTADO).filter(r => !fs.existsSync(r));
  if (faltam.length) { log('Alterdata: desligado (falta ' + faltam.map(f => path.basename(f)).join(', ') + ')'); painel.modulo('alterdata', 'Alterdata', false, 'falta o roteiro'); return; }
  const estadoDoc = db.collection('robo').doc('alterdata');
  const pedidos = db.collection('pedidosAlterdata');
  log('Alterdata: ligado neste ' + ONDE + ' (balancete e razão do Contábil, notas do Fiscal; Python ' + PYTHON + ')');
  let ultimaTela = '';
  registrarTela = t => { if (t !== ultimaTela) { ultimaTela = t; log('Alterdata: ' + t); } };
  registrarDiag = t => log('Alterdata Fiscal: ' + t);

  // o Contábil daqui: verificado a cada minuto e antes de cada pedido; vai para o banco e para o painel
  let estado = '';
  let semResposta = 0;
  let okDesde = 0;
  // a tela de atualizações: um clique em "Ver depois" por janela (se não fechar, não insiste; o log diz)
  const avisosClicados = new Set();
  async function verDepois(aviso) {
    // a mesma janela não leva outro clique se o primeiro deu; se não deu (sem tela ativa, por exemplo), tenta na checagem seguinte
    if (avisosClicados.has(aviso.janela)) return false;
    const r = await rodarPy(ROTEIRO_AVISOS, [aviso.janela], 60 * 1000);
    let res = { ok: false, erro: 'o roteiro parou sem resultado' };
    try { const m = r.out.match(/RESULTADO:\s*(\{.*\})/); if (m) res = JSON.parse(m[1]); } catch (_) { /* mal escrito */ }
    const ok = !!res.ok;
    if (ok) avisosClicados.add(aviso.janela);
    log('Alterdata: a tela de atualizações do Contábil (' + aviso.qual + '): ' + (ok ? 'cliquei em "Ver depois"' : 'não fechou com o "Ver depois" (' + res.erro + ')'));
    return ok;
  }

  let ultimoConsole = '';
  let estadoFiscal = '';
  /**
   * daFila: quem chama é a própria fila, antes de começar um pedido (a tela é dela). Fora disso (a checagem do minuto), com um
   * pedido andando, só olha: o "Ver depois" e o login do robô esperam (02/12/2026, a fila dos dois sistemas: o clique no
   * Contábil no meio de um roteiro do SCI tirava a janela dele da frente).
   */
  async function verificar(daFila = false) {
    // pausado (pela Central dos robôs, pela barra ou com alguém mexendo no PC): só olha. 09/12/2026, o dono: "o robo do contabil
    // fica abrindo isso infinito" (o do servidor, pausado o dia todo, abria o Contábil quando a conexão remota caía)
    const podeMexer = (daFila || !fila.ocupado()) && !pausaLocal.estaPausado('alterdata');
    // no servidor: a sessão do robô desconectada (o RDP fechado) vai para o console, senão nenhum clique funciona
    // com alguém conectado por acesso remoto (19/11/2026), o robô não clica nem digita nada: nem o "Ver depois", nem o login
    let comAlguem = false;
    if (ONDE === 'servidor') {
      const s = await minhaSessao().catch(() => null);
      comAlguem = !!(s && s.remota && /^(ativ|activ)/i.test(s.estado));
      const c = comAlguem ? 'alguém está usando o servidor por acesso remoto (sessão ' + s.id + ', ' + s.nome + '): o robô espera para clicar'
        : await garantirTelaAtiva(s).catch(e => 'não consegui ver a sessão: ' + e.message);
      if (c && c !== ultimoConsole) log('Alterdata: ' + c);
      ultimoConsole = c;
    }
    let r = await estadoDoContabil();
    if (r.aviso && !comAlguem && podeMexer && await verDepois(r.aviso)) r = await estadoDoContabil();
    // com a tela de atualizações na frente, o Contábil não está pronto para relatório
    if (r.aviso && r.estado === 'ok') r.estado = 'abrindo';
    // um prazo estourado sozinho não muda o estado (o servidor às vezes demora a abrir o Python); dois seguidos, sim
    semResposta = r.prazo ? semResposta + 1 : 0;
    const novo = r.prazo && semResposta < 2 && estado ? estado : r.estado;
    const porque = r.porque;
    if (novo !== estado) {
      log('Alterdata: o Contábil deste ' + ONDE + ' está ' + ESTADOS[novo] + (porque ? ' (' + porque + ')' : ''));
      painel.modulo('alterdata', 'Alterdata', novo === 'ok', 'o Contábil está ' + ESTADOS[novo]);
    }
    // o robô acabou de ligar e o Contábil já estava aberto e pronto: não é Contábil recém-aberto, não espera assentar (17/11/2026,
    // Vitor: "nao ta puxando... ta chato": cada atualização do robô reiniciava e o primeiro pedido esperava 1 min parado)
    const acabouDeLigar = estado === '';
    estado = novo;
    // pronto desde quando: logo depois de abrir (o login, o Guia) o Contábil ainda carrega e não responde (05/11/2026: o
    // pedido feito na hora deu "Window is not responding"); o pedido só é pego com ASSENTAR_MS de Contábil pronto
    if (estado !== 'ok') okDesde = 0; else if (!okDesde) okDesde = acabouDeLigar ? Date.now() - ASSENTAR_MS : Date.now();
    if (estado === 'ok') { loginParado = ''; if (avisoContabil) { avisoContabil = null; log('Alterdata: o Contábil está aberto e logado; tirei o aviso da barra'); } }   // alguém (ou o robô) entrou
    // só quando o estado ou o login mudam ou, sem mudança, a cada 5 min (batimento.js; 10/11/2026, consumo do banco: era a
    // cada verificação, 1 por minuto; a página Alterdata da empresa dá o sinal por velho depois de 12 min)
    if (r.fiscal && r.fiscal !== estadoFiscal) { log('Alterdata: o Fiscal deste ' + ONDE + ' está ' + (ESTADOS[r.fiscal] || r.fiscal)); estadoFiscal = r.fiscal; }
    const sinal = { ligado: true, maquinas: { [ONDE]: { contabil: estado, fiscal: estadoFiscal, login: loginParado, em: agora() } }, atualizadoEm: agora() };
    if (batidaDoEstado.vale(sinal)) await estadoDoc.set(sinal, { merge: true }).catch(() => batidaDoEstado.falhou());
    // no PC de uma pessoa (23/12/2026), não: com a credencial gravada, o robô reabriria o Contábil que ela fechou. Lá ele só abre
    // quando há pedido, pelo WPHD (abrirPeloWphd)
    if ((estado === 'login' || estado === 'fechado') && !comAlguem && podeMexer) { if (DONO_UID) void verCredencial(); else void entrarSozinho(estado); }
    return estado;
  }

  // O login do robô: só com a credencial nads-alterdata-robo no Gerenciador de Credenciais desta sessão. Contábil fechado:
  // abre o wcont.exe (no máximo a cada 15 min); tela de login: UMA tentativa. Se falhar, para (loginParado) até alguém
  // entrar na mão: nunca tenta de novo em laço, a conta pode ser bloqueada.
  let loginParado = '';
  let entrando = false;
  let abertoEm = 0;
  let avisouRodando = false;
  const rodarPy = (arquivo, args, ms) => new Promise(resolve => execFile(PYTHON, ['-I', arquivo, ...args], { cwd: __dirname, windowsHide: true, timeout: ms },
    (err, out) => resolve({ err, out: String(out || '') })));
  let credencialVistaEm = 0;
  // sem a credencial nesta máquina (o PC do Vitor): até esta hora, não olha de novo. Sem isto, com o Contábil fechado, cada verificação
  // religava o "entrando" e a fila nunca pegava pedido nenhum, nem o do Fiscal aberto (07/12/2026, Vitor: "pq ele ta cogestionado?")
  let semCredencialAte = 0;
  /** O PC de uma pessoa: só diz no banco se a credencial do robô existe (não lê a senha, não abre nem digita nada); a cada 10 min. */
  async function verCredencial() {
    if (Date.now() - credencialVistaEm < 10 * 60 * 1000) return;
    credencialVistaEm = Date.now();
    const tem = await rodarPy(ROTEIRO_LOGIN, ['--tem'], 90 * 1000);
    await estadoDoc.set({ maquinas: { [ONDE]: { credencial: /TEM:\s*sim/.test(tem.out) ? 'sim' : /TEM:\s*nao/.test(tem.out) ? 'nao' : 'erro' } } }, { merge: true }).catch(() => {});
  }
  /**
   * Abre o Contábil e deixa o usuário e a senha digitados, sem clicar em Entrar (23/12/2026, o Vitor: "não tenta, só deixa digitado
   * aberto"). Só no PC de uma pessoa, e só quando ela pede: ela confere e entra.
   */
  async function deixarDigitado() {
    if (!DONO_UID) return { ok: false, erro: 'só no PC de uma pessoa' };
    if (entrando) return { ok: false, erro: 'o robô já está na tela de login' };
    entrando = true;
    try {
      if (!(await contabilRodando())) {
        if (!fs.existsSync(WCONT)) return { ok: false, erro: 'não achei o Contábil neste PC' };
        spawn(WCONT, [], { cwd: path.dirname(WCONT), detached: true, stdio: 'ignore' }).unref();
      }
      const r = await rodarPy(ROTEIRO_LOGIN, ['--so-digitar', '--esperar', '180'], 240 * 1000);
      const m = r.out.match(/RESULTADO:\s*(\{.*\})/);
      let res = { ok: false, erro: 'o roteiro parou sem resultado' };
      try { if (m) res = JSON.parse(m[1]); } catch (_) { /* mal escrito */ }
      log('Alterdata: deixar digitado, sem entrar: ' + JSON.stringify(res));
      return res;
    } finally { entrando = false; }
  }
  async function entrarSozinho(como) {
    // no PC de uma pessoa (23/12/2026) o robô não tenta o login sozinho: com a credencial guardada, cada reinício dele gastaria uma
    // tentativa, e ele reabriria o Contábil que a pessoa fechou
    if (DONO_UID) return verCredencial();
    if (entrando || loginParado || Date.now() < semCredencialAte) return;
    entrando = true;
    try {
      // a credencial: vista uma vez a cada 10 min (o Python leva uns segundos para abrir; antes era a cada vez)
      if (Date.now() - credencialVistaEm > 10 * 60 * 1000) {
        const tem = await rodarPy(ROTEIRO_LOGIN, ['--tem'], 90 * 1000);
        const temCredencial = /TEM:\s*sim/.test(tem.out);
        // no banco (robo/alterdata.maquinas.{onde}.credencial), para quem olha saber se o robô achou a credencial
        await estadoDoc.set({ maquinas: { [ONDE]: { credencial: temCredencial ? 'sim' : /TEM:\s*nao/.test(tem.out) ? 'nao' : 'erro' } } }, { merge: true }).catch(() => {});
        // sem a credencial: espera alguém entrar (sem resposta do Python, olha de novo mais cedo)
        if (!temCredencial) { semCredencialAte = Date.now() + (/TEM:\s*nao/.test(tem.out) ? 10 : 2) * 60 * 1000; return; }
        credencialVistaEm = Date.now();
      }
      if (como === 'fechado') {
        if (Date.now() - abertoEm < ABRIR_DE_NOVO_MS || !fs.existsSync(WCONT)) return;
        // já tem um Contábil rodando (abrindo, travado ou sem janela nesta sessão): não abre outro
        if (await contabilRodando()) {
          if (!avisouRodando) log('Alterdata: o Contábil deste ' + ONDE + ' parece fechado, mas o wcont.exe está rodando; não abro outro');
          avisouRodando = true;
          return;
        }
        avisouRodando = false;
        abertoEm = Date.now();
        log('Alterdata: o Contábil deste ' + ONDE + ' estava fechado; abrindo para o robô entrar');
        spawn(WCONT, [], { cwd: path.dirname(WCONT), detached: true, stdio: 'ignore' }).unref();
        // 05/11/2026 ("o robo demora muito para coloca a senha"): não espera a checagem do minuto; o roteiro de login
        // fica olhando e entra assim que a tela de login aparece
      }
      log('Alterdata: entrando no Contábil deste ' + ONDE + ' com o usuário do robô');
      const r = await rodarPy(ROTEIRO_LOGIN, como === 'fechado' ? ['--esperar', '180'] : [], 300 * 1000);
      const m = r.out.match(/RESULTADO:\s*(\{.*\})/);
      let res = { ok: false, erro: 'o roteiro de login parou sem resultado' };
      try { if (m) res = JSON.parse(m[1]); } catch (_) { /* mal escrito */ }
      if (res.ok) { log('Alterdata: o robô entrou no Contábil'); setTimeout(() => void verificar(), 5000); return; }
      // a tela de login não apareceu (o Contábil abriu de outro jeito ou travou): não é tentativa de senha, não para
      if (res.semTela) { log('Alterdata: abri o Contábil, mas a tela de login não apareceu em 3 min'); return; }
      loginParado = res.erro || 'não deu';
      log('Alterdata: o login do robô não deu (' + loginParado + '); não tento de novo até alguém entrar no Contábil');
      painel.modulo('alterdata', 'Alterdata', false, 'o login do robô não deu: ' + loginParado);
      await estadoDoc.set({ maquinas: { [ONDE]: { login: loginParado, em: agora() } } }, { merge: true }).catch(() => {});
    } finally { entrando = false; }
  }

  // O Contábil fechado no PC de uma pessoa (09/12/2026): o mesmo caminho do "Abrir alguma aplicação" que o Vitor gravou
  // (alterdata_abrir.py: o botão Contábil do WPHD, que entra com a sessão do WPHD, sem senha; o "Ver depois" do Guia). No máximo
  // uma vez a cada 3 min. 23/12/2026: o WPHD fechado abre antes, e a tela de login leva a credencial do Windows, uma tentativa; sem
  // ela, ou recusada, a barra avisa e o pedido espera alguém entrar.
  let avisoContabil = null, abriuPeloWphdEm = 0;
  async function abrirPeloWphd(est) {
    if (Date.now() - abriuPeloWphdEm < 3 * 60 * 1000) return est;
    abriuPeloWphdEm = Date.now();
    // já tem um Contábil rodando (abrindo, ou minimizado sem janela à mostra): o abrir só traz de volta, não abre outro
    log('Alterdata: o Contábil deste ' + ONDE + (est === 'login' ? ' está na tela de login; entrando com a credencial' : ' está fechado; abrindo pelo WPHD'));
    painel.modulo('alterdata', 'Alterdata', false, 'abrindo o Contábil pelo WPHD');
    // o WPHD fechado, o login dele e o do Contábil: até 8 min
    const r = await rodarPy(ROTEIROS_OPCIONAIS.abrirPrograma, ['contabil'], 8 * 60 * 1000).finally(() => { fimDoRobo = Date.now(); });
    let res = { ok: false, erro: 'o roteiro de abrir parou sem resultado' };
    try { const m = r.out.match(/RESULTADO:\s*(\{.*\})/); if (m) res = JSON.parse(m[1]); } catch (_) { /* mal escrito */ }
    if (!res.ok) {
      log('Alterdata: não abri o Contábil pelo WPHD: ' + res.erro);
      const pedeLogin = res.login === true || /login/i.test(String(res.erro));
      avisoContabil = pedeLogin ? ['O Alterdata pede login', /recusa/i.test(String(res.erro)) ? 'A senha guardada foi recusada; entre nele' : 'Entre nele ou grave a senha do robô']
        : ['Não abri o Contábil', String(res.erro || '').slice(0, 60)];
      return pedeLogin ? 'login' : est;
    }
    log('Alterdata: abri o Contábil pelo WPHD (' + res.janela + ')');
    // recém-aberto: espera assentar (o pedido volta à vez depois do ASSENTAR_MS)
    return verificar(true);
  }

  // Três pedidos seguidos sem a janela abrir (a fila pede): fecha o Contábil (wcont.exe) e abre de novo pelo mesmo caminho do
  // login do robô (entrarSozinho: abre o wcont e entra com a credencial do Gerenciador, sem senha aqui); no PC, pelo WPHD
  // (abrirPeloWphd). Uma vez por sequência.
  async function reabrirContabil() {
    if (!fs.existsSync(WCONT)) { log('Alterdata: não reabri o Contábil (falta ' + WCONT + ')'); return false; }
    log('Alterdata: fechando o Contábil deste ' + ONDE + ' para abrir de novo');
    await new Promise(resolve => execFile('taskkill', ['/im', 'wcont.exe', '/f', '/t'], { windowsHide: true, timeout: 30 * 1000 }, () => resolve()));
    await new Promise(r => setTimeout(r, 5000));
    abertoEm = 0; loginParado = ''; semCredencialAte = 0; okDesde = 0; avisouRodando = false;
    // o estado dele agora é "fechado": o mesmo caminho do robô abre e entra (espera a tela de login até 3 min); no PC, pelo WPHD
    if (DONO_UID) { abriuPeloWphdEm = 0; await abrirPeloWphd('fechado'); } else await entrarSozinho('fechado');
    const novo = await verificar(true);
    log('Alterdata: depois de reabrir, o Contábil está ' + (ESTADOS[novo] || novo));
    return novo === 'ok';
  }

  // o diagnóstico da tela pedido pelo arquivo tela.pedido (só com a fila parada; enquanto roda, nenhum pedido é pego)
  let diagnosticando = false;
  async function diagnostico() {
    if (diagnosticando || !fs.existsSync(PEDIDO_TELA) || fila.ocupado()) return;
    diagnosticando = true;
    try {
      const palavras = String(fs.readFileSync(PEDIDO_TELA, 'utf8')).split(/\s+/);
      const quero = palavras.filter(p => ['acender', 'foto', 'uia', 'abas', 'clique'].includes(p));
      const carimbo = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
      fs.renameSync(PEDIDO_TELA, PEDIDO_TELA + '.' + carimbo + '.feito');
      // o ensaio da importação (09/11/2026): "ensaio-importar" (ou "ensaio-importar:<código>", 292 se faltar) roda o
      // alterdata_importar.py com --ensaio: abre a Importação financeira, preenche empresa, lote, planilha e layout,
      // confere, tira a foto e fecha pelo Fechar/Cancelar SEM clicar em Concluir (nada é importado). A planilha é uma de
      // mentira, feita aqui, que nunca chega a ser lida.
      const ensaio = palavras.map(p => p.match(/^ensaio-importar(?::(\d{1,6}))?$/)).find(Boolean);
      if (ensaio) {
        fs.mkdirSync(PASTA_TELA, { recursive: true });
        const arq = path.join(PASTA_TELA, 'ensaio-importar.xls');
        if (!fs.existsSync(arq)) {
          const XLSX = require('xlsx');
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['ensaio do robô: esta planilha nunca é importada']]), 'ensaio');
          XLSX.writeFile(wb, arq, { bookType: 'biff8' });
        }
        const e = await new Promise(resolve => execFile(PYTHON, ['-I', ROTEIROS.importar, ensaio[1] || '292', 'ENSAIO DO ROBO - NAO IMPORTAR', arq, '--ensaio'],
          { cwd: __dirname, windowsHide: true, timeout: 240 * 1000, env: { ...process.env, ALTERDATA_TELA: PASTA_TELA } }, (err, out) => resolve({ err, out: String(out || '') })));
        fs.writeFileSync(path.join(PASTA_TELA, carimbo + '-ensaio-importar.txt'), e.out + (e.err ? '\nERRO: ' + e.err.message : ''));
        log('Alterdata: ensaio da importação (' + (ensaio[1] || '292') + ', sem Concluir): ' + ((e.out.match(/RESULTADO:\s*(\{.*\})/) || [])[1] || 'sem resultado' + (e.err ? ' (' + e.err.message.slice(0, 200) + ')' : '')));
        if (!quero.length) return;
      }
      const r = await rodarPy(ROTEIRO_TELA, [PASTA_TELA, ...(quero.length ? quero : ['foto'])], 240 * 1000);
      fs.mkdirSync(PASTA_TELA, { recursive: true });
      fs.writeFileSync(path.join(PASTA_TELA, carimbo + '-diagnostico.txt'), r.out + (r.err ? '\nERRO: ' + r.err.message : ''));
      let tela = null;
      try { tela = JSON.parse([...r.out.matchAll(/TELA:\s*(\{.*\})/g)].pop()[1]); } catch (_) { /* sem resposta */ }
      const sonda = [...r.out.matchAll(/^(?:ACENDER|CLIQUE): (.+)$/gm)].map(x => x[1].trim()).join(' · ').slice(0, 800);
      log('Alterdata: diagnóstico da tela (' + (quero.join(' ') || 'foto') + '): ' + (tela ? 'tela ' + tela.tela + ', modo ' + tela.modo + ', área de trabalho ' + tela.entrada
        + ', ' + tela.janelas.map(j => j.classe + ' ' + j.l + 'x' + j.a + (j.max ? ' max' : '')).join(', ') : 'sem resposta') + (sonda ? ' · ' + sonda : '') + ' → ' + PASTA_TELA);
    } catch (err) { log('Alterdata: o diagnóstico da tela não deu:', err.message); } finally { diagnosticando = false; }
  }

  const banco = {
    async ler(id) { const s = await pedidos.doc(id).get(); return s.exists ? s.data() : null; },
    async pegar(id) {
      if (diagnosticando) { setTimeout(() => fila.chegou(id), 30 * 1000).unref(); return null; }
      const ped = await pedidos.doc(id).get();
      // o robô no PC de uma pessoa (17/11/2026, Vitor: "se todo mundo for usar meu pc, lascou"): só pega os pedidos da conta do
      // dono (packages/core/src/robos/robosDePc.json). O balancete e o razão que o nads pede sozinho e os pedidos dos outros
      // ficam para o servidor; o servidor não pega o que é do dono de um PC (fica para o robô dele). Visto antes do Contábil
      // (02/12/2026): o pedido que não é desta máquina sai da vez sem esperar o Python do estado.
      const quem = ped.exists ? String(ped.data().criadoPorUid || '') : '';
      // o robô de um PC sem dono no robosDePc.json não pega nada (ALTERDATA_SO_DONO, alterdata-no-pc.js)
      if (process.env.ALTERDATA_SO_DONO === '1' && !DONO_UID) return null;
      // o SCI (27/11/2026) só existe no PC: o servidor nunca pega
      if (DONO_UID ? quem !== DONO_UID : (ONDE === 'servidor' && ((DONOS_DE_PC.has(quem) && ['fiscal', 'importar'].includes(ped.data().tipo)) || (ped.exists && ['sciLancamentos', 'sciBalancete', 'sciExcluir', 'sciImportar', 'olhar', 'abrirPrograma', 'rescisaoDp', 'inssFuncionarioDp', 'feriasDp', 'folhaDp', 'conferirRescisao', 'substituirContas', 'lote', 'integracaoContabil', 'lucrosReinf', 'pagamentosReceita', 'backupLote'].includes(ped.data().tipo))))) return null;
      let est = await verificar(true);
      // o login do robô no Contábil começou agora (ele abre o Contábil e digita na tela): nenhum pedido, nem o do SCI, roda junto
      // (02/12/2026, a fila dos dois sistemas). Espera o login terminar (até 6 min) e olha de novo; se ainda estiver entrando,
      // o pedido volta à vez depois
      if (entrando) {
        const ate = Date.now() + 6 * 60 * 1000;
        while (entrando && Date.now() < ate) await new Promise(r => setTimeout(r, 500));
        est = await verificar(true);
        if (entrando) { setTimeout(() => fila.chegou(id), 30 * 1000).unref(); return null; }
      }
      // o pedido do Fiscal (16/11/2026) precisa do Fiscal aberto e logado, não do Contábil (no PC do Vitor, o Contábil
      // ficou com a janela oculta e o pedido do Fiscal esperou à toa)
      const doFiscal = ped.exists && ['fiscal', 'integracaoContabil', 'lucrosReinf'].includes(ped.data().tipo);
      // os lançamentos do SCI não usam o Alterdata: nem o estado do Contábil, nem a espera de assentar (o roteiro vê se o SCI
      // está aberto e diz no erro)
      // olhar a tela (02/12/2026) também não depende do Contábil pronto: é justamente para ver o que está na tela
      // abrir um programa pelo WPHD (02/12/2026) também não: o Contábil pode nem estar aberto
      // os pagamentos da Receita (03/12/2026) são no Chrome do robô: também não dependem do Contábil
      const doSci = ped.exists && ['sciLancamentos', 'sciBalancete', 'sciExcluir', 'sciImportar', 'olhar', 'abrirPrograma', 'rescisaoDp', 'inssFuncionarioDp', 'feriasDp', 'folhaDp', 'pagamentosReceita'].includes(ped.data().tipo);
      // o Contábil fechado no PC (09/12/2026, o Vitor: "sempre deixo o Alterdata aberto"; se não estiver, o robô abre outro Contábil e
      // entra na empresa): abre pelo WPHD, como o Vitor faz; pedindo login, entra com a credencial do Windows ou avisa na barra
      if (DONO_UID && !doSci && !doFiscal && (est === 'fechado' || est === 'login')) est = await abrirPeloWphd(est);
      // o razão de uma conta usa o Contábil (o de sempre)
      if (!doSci && (doFiscal ? estadoFiscal !== 'ok' : est !== 'ok')) return null;   // fica para a máquina que estiver pronta
      // acabou de abrir: espera assentar e tenta de novo (o pedido continua pendente)
      const falta = doFiscal || doSci ? 0 : ASSENTAR_MS - (Date.now() - okDesde);
      if (falta > 0) { setTimeout(() => fila.chegou(id), falta + 1000).unref(); return null; }
      const ref = pedidos.doc(id);
      return db.runTransaction(async t => {
        const s = await t.get(ref);
        if (!s.exists || !ESPERANDO.includes(s.data().status)) return null;
        t.update(ref, { status: 'trabalhando', onde: ONDE, pegoEm: agora() });
        return s.data();
      }).then(p => { if (p) { rodando = { id, nome: nomeDoPedido(p), desde: Date.now() }; if (emCurso.size > 20) emCurso.clear(); emCurso.set(id, rodando); etapaAgora = ''; andou(); paradoMs = 0; } return p; });
    },
    atualizar: (id, campos) => pedidos.doc(id).update(campos),
    async gravarArquivo(id, rel, buf, nome, tipo) {
      const ref = pedidos.doc(id);
      if (tipo === 'balancete') {   // o da Conferência, como sempre foi
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
        await ref.collection('arquivo').doc('xlsx').set({ base64: buf.toString('base64'), nome, tamanho: buf.length, sha256, quando: agora() });
        return { partes: 1 };
      }
      const b64 = buf.toString('base64');
      const n = Math.max(1, Math.ceil(b64.length / PEDACO));
      for (let i = 0; i < n; i++) {
        await ref.collection('partes').doc(rel + '-' + String(i).padStart(3, '0')).set({ n: i, dados: b64.slice(i * PEDACO, (i + 1) * PEDACO) });
      }
      return { partes: n };
    },
    // os números lidos (05/11/2026): pedidosAlterdata/{id}/numeros/{balancete | razao | razao-nnn}; só no pedido mensal
    async importar(id, rel, arquivo, p) {
      if ((p.tipo || 'balancete') !== 'mensal') return null;
      const buf = fs.readFileSync(arquivo);
      const col = pedidos.doc(id).collection('numeros');
      if (rel === 'balancete') {
        // o mensal vem do Balancete Dinâmico (.xls); o da Conferência, do balancete Xlsx Dados
        const contas = /\.xls$/i.test(arquivo) ? numeros.lerDinamico(buf) : numeros.lerBalancete(buf);
        if (!contas.length) throw new Error('não achei conta nenhuma no balancete');
        await col.doc('balancete').set({ codigo: Number(p.codigo), competencia: p.competencia, contas, n: contas.length, em: agora() });
        return { contas: contas.length };
      }
      const r = numeros.lerRazao(buf);
      const pedacos = numeros.emPedacos(r.lancamentos);
      for (let i = 0; i < pedacos.length; i++) await col.doc('razao-' + String(i).padStart(3, '0')).set({ n: i, lancamentos: pedacos[i] });
      await col.doc('razao').set({ codigo: Number(p.codigo), competencia: p.competencia, contas: r.contas, n: r.lancamentos.length, pedacos: pedacos.length, em: agora() });
      return { contas: r.contas.length, lancamentos: r.lancamentos.length };
    },
    // a mesma planilha (sha256) já importada nesta empresa: não importa de novo (06/11/2026)
    async importadoIgual(id, codigo, sha256) {
      const s = await pedidos.where('codigo', '==', codigo).get();
      const igual = s.docs.find(d => d.id !== id && d.data().tipo === 'importar' && d.data().sha256 === sha256 && ['pronto', 'trabalhando'].includes(d.data().status));
      return igual ? { id: igual.id, lote: igual.data().lote || '' } : null;
    },
    async prontoIgual(id, p) {
      const s = await pedidos.where('codigo', '==', Number(p.codigo)).get();
      const igual = s.docs.find(d => {
        const o = d.data();
        return d.id !== id && o.tipo === 'mensal' && o.competencia === p.competencia && o.status === 'pronto' && !o.mesmoQue && String(o.fimEm || '') >= String(p.criadoEm || '');
      });
      return igual ? { id: igual.id, arquivos: igual.data().arquivos || {} } : null;
    },
  };

  // Cada roteiro, no servidor, com a sessão conferida antes e o erro explicado depois (19/11/2026: o acesso remoto no meio
  // dos pedidos). Antes: desconectada vai para o console e espera; com alguém conectado, nem roda (o pedido volta para a
  // fila, esperando). Depois de um erro: a sessão de agora (alterdata_sessao.py) contra a do começo; se alguém entrou ou
  // saiu, ou a tela mudou, o erro diz isso.
  let ultimaSessao = '';
  // para a barra suspensa do PC (controle, no fim): o passo de agora, o pedido que roda e o nome de cada um
  let etapaAgora = '';
  let rodando = null;   // {id, nome, desde}
  const emCurso = new Map();   // id → o mesmo, para a barra mostrar quem está com a tela (o revezamento)
  // parado no meio pelo Pausar da barra: desde quando, quanto já ficou parado neste pedido e o que falta para continuar
  // esperando: a pessoa está mexendo no PC e o roteiro espera 10 s sem ela mexer para seguir (com_pausa.py, 09/12/2026)
  let paradoDesde = 0, paradoMs = 0, volte = '', esperando = false;
  // no play depois do Pausar (10/12/2026, o Vitor: "deixa o cronômetro zerado pausado"): o relógio da barra começa do zero
  const andou = () => { if (paradoDesde && rodando) { rodando.desde = Date.now(); paradoMs = 0; } else if (paradoDesde) paradoMs += Date.now() - paradoDesde; paradoDesde = 0; volte = ''; esperando = false; };
  async function rodarComSessao(relatorio, a, passo, sinal, clique, extra) {
    if (ONDE !== 'servidor') return rodarRoteiro(relatorio, a, nome => { etapaAgora = String(nome); return passo(nome); }, sinal, clique, extra).finally(andou);
    const antes = await prepararSessao().catch(e => ({ ok: true, feito: 'não consegui ver a sessão: ' + e.message }));
    if (antes.feito) log('Alterdata: ' + antes.feito);
    if (!antes.ok) {
      if (antes.erro !== ultimaSessao) log('Alterdata: não rodei o ' + relatorio + ': ' + antes.erro);
      ultimaSessao = antes.erro;
      return { ok: false, erro: antes.erro };
    }
    ultimaSessao = '';
    const r = await rodarRoteiro(relatorio, a, passo, sinal, clique, extra);
    if (r.ok || (sinal && sinal.aborted)) return r;
    const p = await rodarPy(ROTEIRO_SESSAO, [], 60 * 1000);
    let depois = null;
    try { depois = JSON.parse((p.out.match(/SESSAO:\s*(\{.*\})/) || [])[1]); } catch (_) { /* sem resposta: o erro fica como veio */ }
    const erro = explicarErro(r.erro, r.sessao || null, depois);
    if (erro !== r.erro) log('Alterdata: o ' + relatorio + ' parou porque a sessão mudou (' + String(r.erro).slice(0, 160) + ')');
    return { ...r, erro };
  }

  // alguém mexendo no PC (09/12/2026, o Vitor: "quando eu tiver mexendo, nao inicie o robo, ta baguncando tudo"; "robo quando
  // tiver 15s sem mexer, ja pode comecar, se eu estiver mexendo no pc, deixa la embaixo, a tarefa que ele vai fazer pausada, eu
  // terminando dou play e ele mexe no meu pc"): só no PC de uma pessoa. O Windows guarda o último toque no mouse ou no teclado,
  // o do robô também; conta só o toque depois do fim do último pedido do robô (mais 3 s de folga). Com alguém mexendo, o pedido
  // seguinte fica pausado na barra; começa sozinho com 15 s sem ninguém mexer, ou na hora com o Continuar da barra
  let fimDoRobo = 0, pausaPorGente = false, liberadoAte = 0;
  const SEM_MEXER_MS = 15 * 1000;
  const msSemGente = async () => {
    const r = await rodarPy(path.join(__dirname, 'ocioso.py'), [], 15 * 1000);
    const m = String(r.out || '').match(/OCIOSO:\s*(\d+)/);
    if (!m) return Infinity;
    const toque = Date.now() - Number(m[1]);
    return toque > fimDoRobo + 3000 ? Date.now() - toque : Infinity;
  };
  // DESLIGADO em 10/12/2026 (o Vitor: "pode usar, que eu falei; deixa o robô ali pausado quando eu quiser mexer; terminando de usar o
  // PC, eu dou play nele e ele pode usar"): o robô não espera mais por quem mexe no PC; quem quer mexer pausa na barra (ou na Central)
  // e dá play depois. O código fica para ligar de novo (ESPERA_QUEM_MEXE = true)
  // LIGADO de novo em 10/12/2026, de outro jeito (o Vitor: "eu não interrompo o robô se ele já startar"): antes de começar um pedido,
  // o mouse ou o teclado dele nos últimos 10 s pausa o robô de verdade ("Pausado: Vitor mexendo", a fila parada com o cronômetro em
  // 00:00) até o play (a pílula do nads, a Central ou a barra do PC). O pedido que já começou vai até o fim: no meio, só o Pausar
  const ESPERA_QUEM_MEXE = true;
  const MEXEU_HA_MS = 10 * 1000;
  const genteNoPc = ESPERA_QUEM_MEXE && DONO_UID && process.platform === 'win32' ? async () => {
    if (Date.now() < liberadoAte) return false;     // o play: começa agora, mesmo com o clique dele
    if (await msSemGente() >= MEXEU_HA_MS) return false;
    if (!pausaLocal.estaPausado('alterdata')) {
      volte = 'Pausado: Vitor mexendo';
      pausa.gravar(true);
      pausaLocal.definir('alterdata', true);
      log('Alterdata: o Vitor está mexendo no PC; não comecei o pedido e fiquei pausado até o play');
    }
    return true;
  } : null;
  if (genteNoPc) {
    let olhando = false;
    setInterval(async () => {
      if (!pausaPorGente || olhando) return;
      olhando = true;
      try {
        if (await msSemGente() >= SEM_MEXER_MS && pausaPorGente) {
          pausaPorGente = false;
          liberadoAte = Date.now() + 10 * 1000;
          log('Alterdata: 15 s sem ninguém mexer no PC; sigo a fila');
          pausaLocal.definir('alterdata', false);
        }
      } finally { olhando = false; }
    }, 3000).unref();
  }
  const rodarMarcandoOFim = (...a) => rodarComSessao(...a).finally(() => { fimDoRobo = Date.now(); });

  // o revezamento só no PC de uma pessoa; ALTERDATA_REVEZAR=0 desliga. Ao soltar a tela, os cliques até ali são do robô
  const fila = criarFilaAlterdata({ banco, rodar: rodarMarcandoOFim, deixarDigitado, genteNoPc, revezar: ONDE.startsWith('pc-') && process.env.ALTERDATA_REVEZAR !== '0', aoSoltar: () => { fimDoRobo = Date.now(); }, pastaDoPedido: id => path.join(PASTA_PEDIDOS, id), log, painel, limiteMs: LIMITE_MS, reabrirContabil, pausado: () => pausaLocal.estaPausado('alterdata'), parado: () => !!paradoDesde,
    // ALTERDATA_COPIA: a pasta onde fica uma cópia de cada planilha do Fiscal (alterdata-no-pc.js: Downloads\robo)
    copiarPara: process.env.ALTERDATA_COPIA || '',
    // o Cancelar do nads (17/11/2026): fecha o que o roteiro deixou aberto no Alterdata
    limparTela: async (poupar = []) => {
      const r = await rodarPy(path.join(__dirname, 'alterdata_limpar.py'), poupar.map(x => '--poupar=' + x), 30 * 1000).finally(() => { fimDoRobo = Date.now(); });
      const m = r.out.match(/RESULTADO:\s*(\{.*\})/);
      log('Alterdata: voltei a tela ao ponto de antes: ' + (m ? m[1] : 'sem resultado'));
    } });
  pausaLocal.quandoRetomar('alterdata', () => fila.retomar());
  // pausado na barra do PC antes de reiniciar: continua pausado (só no PC, que tem a barra para tirar a pausa)
  const pausa = pausaEmDisco(ARQUIVO_PAUSA);
  registrarPausa = t => {
    log('Alterdata: pausa: ' + t);
    if (t === 'segue') { andou(); return; }
    if (!paradoDesde) paradoDesde = Date.now();
    if (t === 'esperando') { esperando = true; return; }
    esperando = false;
    if (t === 'parado') return;
    // não deu para voltar sozinho à mesma tela: continua pausado e a barra diz o que fazer
    volte = t.replace(/^CONFIRA:\s*/, '').replace(/^(VOLTE|CONFIRA)/, x => x[0] + x.slice(1).toLowerCase()).replace(/^./, x => x.toUpperCase());
    pausa.gravar(true); pausaLocal.definir('alterdata', true);
  };
  // a pausa que a espera de 10 s deixou (09/12/2026, desligada no mesmo dia) prendeu o robô, e a barra não abria para tirar:
  // a pausa gravada antes desta correção não segura mais o robô ao reiniciar
  const SOLTAR_PAUSA_ANTES = Date.parse('2026-12-09T12:55:00Z');
  if (DONO_UID && pausa.ler()) {
    let em = Date.now();
    try { em = fs.statSync(ARQUIVO_PAUSA).mtimeMs; } catch (e) { /* segue pausado */ }
    if (em < SOLTAR_PAUSA_ANTES) { pausa.gravar(false); log('Alterdata: soltei a pausa que sobrou da espera de 10 s'); }
    else { pausaLocal.definir('alterdata', true); log('Alterdata: continuo pausado (a barra do PC)'); }
  }

  // o que ficou no meio, nesta máquina, quando o robô reiniciou volta para a fila uma vez
  pedidos.where('status', '==', 'trabalhando').get().then(s => Promise.all(s.docs.filter(d => (d.data().onde || 'pc') === ONDE).map(d => {
    // a importação no SCI (07/12/2026) nunca volta sozinha: o SCI pode já ter gravado, e de novo duplicaria. O nads confere e só
    // importa o que faltou
    if (d.data().tipo === 'sciImportar') return d.ref.update({ status: 'erro', comecou: true, erro: 'o robô reiniciou no meio da importação; confira no SCI antes de importar de novo', fimEm: agora() });
    // as notas do Fiscal para o Contábil (07/12/2026), igual: o lote pode já ter saído, e o desmarcar de novo soltaria nota reimportada
    if (d.data().tipo === 'integracaoContabil') return d.ref.update({ status: 'erro', erro: 'o robô reiniciou no meio; confira no Alterdata antes de pedir de novo', fimEm: agora() });
    const t = Number(d.data().tentativas || 0);
    return t < 1 ? d.ref.update({ status: ONDE.startsWith('pc-') ? 'pendentePc' : 'pendente', tentativas: t + 1, passos: [] })
      : d.ref.update({ status: 'erro', erro: 'o robô reiniciou no meio duas vezes; peça de novo', fimEm: agora() });
  }))).catch(() => {});

  // os pendentes: cada um entra na fila (o mesmo id não entra duas vezes); a cada minuto, com o Contábil pronto, os que
  // ficaram (o Contábil estava fechado quando chegaram) entram de novo
  // id → {criadoEm, naFrente}: a ordem de chegada que a fila usa (02/12/2026, a fila dos dois sistemas)
  const pendentes = new Map();
  ouvir('pedidos do Alterdata', () => (ESPERANDO.length > 1 ? pedidos.where('status', 'in', ESPERANDO) : pedidos.where('status', '==', 'pendente')), snap => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') { pendentes.delete(ch.doc.id); fila.saiu(ch.doc.id); } else {
        // o robô do PC conectou (19/11/2026, Vitor: "se o robo nao conectar depois de 3 segundos, ja cancela ele no nads"): o
        // pedido do dono ganha recebidoEm na hora em que chega, antes de olhar o Contábil; sem isso em 3 s, o nads cancela
        const d = ch.doc.data();
        if (DONO_UID && d.criadoPorUid === DONO_UID && !d.recebidoEm) pedidos.doc(ch.doc.id).update({ recebidoEm: agora(), recebidoPor: ONDE }).catch(() => {});
        // na ordem de chegada (o criadoEm), com o "passar na frente" da Central dos robôs (depois de reiniciar, vale de novo:
        // naFrenteEm fica no pedido)
        const info = { criadoEm: String(d.criadoEm || ''), naFrente: !!d.naFrenteEm, nome: nomeDoPedido(d), meu: !!DONO_UID && d.criadoPorUid === DONO_UID };
        pendentes.set(ch.doc.id, info); fila.chegou(ch.doc.id, info);
      }
    }
  }, log);
  void verificar();
  // os razões não ficam guardados (Vitor, 17/12/2026: "de 7 em 7 dias, exclua os razões, não faz sentido ficar armazenando"): o
  // conteúdo (partes/) dos pedidos de razão com mais de 7 dias é apagado; o pedido fica, só sem o arquivo. Roda ao ligar e a cada
  // 24 h, então nenhum razão passa de 7 dias. Só o razão: balancetes e o resto não mexem
  const marcaDosRazoes = path.join(path.dirname(PASTA_PEDIDOS), 'razoes-limpos.json');
  limparRazoesAntigos(pedidos, log, Date.now(), marcaDosRazoes);
  setInterval(() => limparRazoesAntigos(pedidos, log, Date.now(), marcaDosRazoes), 24 * 60 * 60 * 1000).unref();
  setInterval(async () => {
    await diagnostico();
    // os pedidos do SCI não dependem do Contábil: com algum pendente, a fila também anda
    if (await verificar() === 'ok' || estadoFiscal === 'ok' || pendentes.size) for (const [id, info] of pendentes) fila.chegou(id, info);
  }, VERIFICAR_MS).unref();

  // o play automático com 60 s sem mexer, só quando pediram o play (22/12/2026, play-quando-parado.js)
  const continuar = () => { volte = ''; pausaPorGente = false; liberadoAte = Date.now() + 2 * 60 * 1000; pausa.gravar(false); pausaLocal.definir('alterdata', false); };
  const playParado = DONO_UID && process.platform === 'win32' ? require('./play-quando-parado').criarPlayQuandoParado({ msSemGente, estaPausado: () => pausaLocal.estaPausado('alterdata'), continuar, log }) : null;
  if (playParado) setInterval(() => { playParado.olhar().catch(e => log('Alterdata: o play automático:', e.message)); }, 5000).unref();
  // a barra suspensa do PC (07/12/2026, painel-do-robo.js): só os pedidos do dono do PC contam na fila dela
  const naFila = () => fila.emOrdem().filter(id => (pendentes.get(id) || {}).meu);
  return {
    estado() {
      const r = emCurso.get(fila.atual()) || null;
      return {
        rodando: r && { nome: r.nome, etapa: esperando ? 'Esperando 10 s sem você mexer' : etapaAgora, seg: paradoDesde ? 0 : Math.max(0, Math.round((Date.now() - r.desde - paradoMs) / 1000)), parado: !!paradoDesde, volte, podeParar: fila.podeParar() },
        fila: naFila().map(id => pendentes.get(id).nome), pausado: pausaLocal.estaPausado('alterdata'), motivo: volte,
        aviso: avisoContabil || (pausaPorGente ? ['Esperando você', 'Começo com 15 s sem mexer'] : null),
      };
    },
    // o Pausar dele vale mais que a espera de quem mexe: fica pausado até ele continuar
    pausar() { if (playParado) playParado.desfazer(); pausaPorGente = false; pausa.gravar(true); pausaLocal.definir('alterdata', true); },
    // o Continuar (o play) começa na hora, mesmo com ele no PC: o clique dele não segura o pedido
    continuar() { if (playParado) playParado.desfazer(); continuar(); },
    continuarQuandoParado() { if (!playParado) return false; playParado.pedir(); return true; },
    // parar segura a fila também: sem isso, o próximo pedido começava na mesma hora
    async parar() { this.pausar(); return fila.pararAtual(); },
    // só o que ainda espera: o que outra máquina acabou de pegar fica como está
    limpar: () => Promise.all(naFila().map(id => db.runTransaction(async t => {
      const s = await t.get(pedidos.doc(id));
      if (s.exists && ESPERANDO.includes(s.data().status)) t.update(s.ref, { status: 'cancelado', erro: 'tirado da fila no PC', fimEm: agora() });
    }))),
  };
}

const DIAS_DO_RAZAO = 7;
/** Apaga o arquivo (partes/) dos pedidos de razão (tipo razaoConta) criados há mais de 7 dias; marca partesApagadasEm no pedido. */
async function limparRazoesAntigos(pedidos, log = () => {}, agoraMs = Date.now(), marca = null) {
  try {
    const DIA = 24 * 60 * 60 * 1000;
    const corte = new Date(agoraMs - DIAS_DO_RAZAO * DIA).toISOString();
    // (30/12/2026) lia todos os pedidos de razão já feitos (3.266) a cada religada. A marca guarda até onde já limpou: no mesmo dia não lê
    // nada, e no outro só os criados de lá para cá, com um dia de folga (o que ainda rodava na vez passada)
    let antes = null;
    try { antes = JSON.parse(fs.readFileSync(marca, 'utf8')); } catch (e) { /* a primeira vez lê tudo */ }
    if (!antes || !(antes.em <= agoraMs) || !Number.isFinite(Date.parse(antes.corte))) antes = null;
    if (antes && agoraMs - antes.em < 20 * 60 * 60 * 1000) return;
    const consulta = antes ? pedidos.where('criadoEm', '>=', new Date(Date.parse(antes.corte) - DIA).toISOString()).where('criadoEm', '<', corte) : pedidos.where('tipo', '==', 'razaoConta');
    const s = await consulta.select('tipo', 'criadoEm', 'status', 'partesApagadasEm').get();
    let pedidosLimpos = 0, partes = 0, ate = corte;   // ate: a próxima volta ao mais antigo que ainda rodava (no máximo 45 dias)
    const maisAntigo = new Date(agoraMs - 45 * DIA).toISOString();
    for (const doc of s.docs) {
      const x = doc.data();
      if (x.tipo !== 'razaoConta' || x.partesApagadasEm || !x.criadoEm || String(x.criadoEm) >= corte) continue;
      if (['pendente', 'pendentePc', 'trabalhando'].includes(x.status)) { if (x.criadoEm < ate) ate = x.criadoEm > maisAntigo ? x.criadoEm : maisAntigo; continue; }   // o que ainda roda nunca
      const refs = await doc.ref.collection('partes').listDocuments();
      for (let i = 0; i < refs.length; i += 400) {
        const lote = doc.ref.firestore.batch();
        refs.slice(i, i + 400).forEach(r => lote.delete(r));
        await lote.commit();
      }
      await doc.ref.update({ partesApagadasEm: new Date().toISOString() });
      pedidosLimpos++; partes += refs.length;
    }
    if (marca) { fs.mkdirSync(path.dirname(marca), { recursive: true }); fs.writeFileSync(marca, JSON.stringify({ corte: ate, em: agoraMs })); }
    if (pedidosLimpos) log('Alterdata: apaguei o arquivo de ' + pedidosLimpos + ' razão(ões) com mais de ' + DIAS_DO_RAZAO + ' dias (' + partes + ' parte(s))');
  } catch (e) { log('Alterdata: não limpei os razões antigos:', e.message); }
}

module.exports = { iniciarAlterdata, periodo, estadoDoContabil, limparRazoesAntigos };
