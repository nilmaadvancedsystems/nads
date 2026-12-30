// O pedido de reprocesso dos NÃO IDENTIFICADOS (05/11/2026). O reprocesso precisa do G:, que só existe na sessão do
// Administrador do servidor (a tarefa remota roda como SYSTEM e não vê o Drive). Então o arquivador, que roda nessa sessão,
// olha a cada minuto o arquivo <CONTROLE>\reprocessar-ni.pedido. Quem pede escreve nele o filtro do caminho (ex.:
// "20261105-NOVO"; vazio = todos). O arquivador renomeia o pedido para .rodando, roda "reprocessar-ni.js --aplicar --apenas <filtro>"
// e, no fim, renomeia para .feito com o código de saída. A saída vai para reprocesso-ni-<AAAA-MM-DD>.log no CONTROLE.
// Sem a pasta NÃO IDENTIFICADOS (o G: ainda montando) o pedido espera; a rodada que falha devolve o filtro ao .pedido, até
// TENTATIVAS vezes (a linha "tentativa N" do pedido), e depois vira .falhou, com aviso no painel.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// (26/11/2026, decisão do dono) as levas únicas: o reprocesso automático olha só as pastas-dia dos últimos 3 dias, e o produtor rural (NFA-e, GTA, GCA, ITR e o DAE da
// GTA, regras novas) está nas pastas-dia de 09/11 e de outros dias. Cada leva roda UMA vez (o id fica em reprocesso-auto.json) na próxima mudança de regras e não volta.
const LEVAS_UNICAS = [{ id: 'produtor-rural-2026-11-26', filtro: 'PRODUTOR RURAL' },
  // (22/12/2026, "resolva também os 2.669 arquivos em NÃO IDENTIFICADOS") tudo o que está lá, uma vez, com o --ultimo-recurso (arquivador-regras.ultimoRecurso)
  // Ficou segurada até as regras específicas rodarem (certidões, o zip da BRAZILIAN, papéis rurais em SOCIETÁRIO\RURAL); LIGADA pelo dono em 22/12/2026
  { id: 'todos-2026-12-22', filtro: '*' },
  // (22/12/2026, autorizadas pelo dono) só as causas corrigidas, SEM o último recurso: o produtor rural, o zip "NOVEMBRO-2028" da BRAZILIAN e as certidões
  { id: 'produtor-rural-2026-12-22', filtro: 'PRODUTOR RURAL' }, { id: 'zip-ano-errado-2026-12-22', filtro: 'NOVEMBRO-2028' }, { id: 'certidoes-2026-12-22', filtro: 'CND - ' },
  // (22/12/2026, autorizada pelo dono) os "CRED LIQUIDACAO MMAAAA.pdf" da FITO (Sicoob, Títulos por Período), de 30/11 e 17/12: fora dos 3 dias do automático
  { id: 'cred-liquidacao-2026-12-22', filtro: 'CRED LIQUIDACAO' },
  // (22/12/2026, autorizada pelo dono) a GTA, a taxa e o requerimento digitalizados (papelDaGta): o produtor rural está nas pastas-dia antigas
  { id: 'gta-digitalizada-2026-12-22', filtro: 'PRODUTOR RURAL' },
  // (23/12/2026) a cédula de crédito longa, com a data e o CNPJ só no fim (arquivador-regras.fimDaCedula): estão nas pastas-dia antigas
  { id: 'cedula-de-credito-2026-12-23', filtro: 'CEDULA' }, { id: 'cedula-de-credito-2026-12-23-acento', filtro: 'CÉDULA' },
  // (23/12/2026) a cédula atrás da certidão do cartório (imagem) e a do BNB com o "Nº" mal lido
  { id: 'cedula-do-cartorio-2026-12-23', filtro: 'CEDULA' },
  // (28/12/2026) os que restaram, uma vez, com o --ultimo-recurso: o produtor com vários códigos (o do CPF), o CNPJ que a pasta também cita, a taxa paga por outra conta e o extrato do SISBB
  { id: 'todos-2026-12-28', filtro: '*' },
  // (28/12/2026) os produtores que não estão no Cadastro, para a pasta deles
  { id: 'produtor-sem-cadastro-2026-12-28', filtro: 'PRODUTOR RURAL' },
  // (28/12/2026) os protocolos de NFA e requerimentos de GTA desses produtores, que a regra de 22/12 segurava
  { id: 'protocolo-sem-cadastro-2026-12-28', filtro: 'PRODUTOR RURAL' },
  // (29/12/2026) os zips de movimento (o DARF de períodos diversos, a segunda palavra do nome, o DAE do parcelamento) e o extrato salvo com o nome de outro banco: fora dos 3 dias
  { id: 'zip-de-movimento-2026-12-29', filtro: 'MOVIMENTO_' }, { id: 'extrato-banco-trocado-2026-12-29', filtro: 'EXTRATO CAIXA' },
  // (29/12/2026, o dono: "tem muita coisa que era para estar arquivada") todos os parados, uma vez, com as regras de hoje (a InfinitePay, o Aegro da ZELO, a multa, a foto do comprovante)
  { id: 'todos-2026-12-29', filtro: '*' },
];
/** Os filtros do reprocesso automático: as pastas-dia dos últimos 3 dias e as levas únicas que ainda não rodaram. → { dias, filtros, levas: [ids] } */
function filtrosDoReprocessoAuto(agoraMs, jaFeitas) {
  const dias = [0, 1, 2].map(n => { const d = new Date(agoraMs - n * 864e5); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-NOVO'; });
  const levas = LEVAS_UNICAS.filter(l => !(jaFeitas || []).includes(l.id));
  return { dias, filtros: dias.concat(levas.map(l => l.filtro)), levas: levas.map(l => l.id) };
}
// todos os arquivos (todo caminho tem um ponto) SEM ligar o --ultimo-recurso, que é só do '*' (a leva geral)
const TODOS = '.';
const vivoPadrao = pid => { try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; } };
const PARADO_MS = 45 * 60000;   // sem o pid no pedido: o log quieto por mais que isto (um lote de 150 com OCR leva ~20 min)
const PID_VELHO_MS = 12 * 36e5; // o Windows reaproveita o número do processo: depois disto, vale só o log
/**
 * O reprocesso que um reinício cortou. Em 22/12/2026 o servidor reiniciou no meio, e o que faltava só voltaria 6 h depois, e só
 * se houvesse OUTRO reinício. O ".rodando" guarda o filtro, "pid N" e "log <arquivo>": com o processo morto (ou, sem o pid, com
 * o log quieto há 45 min) vira ".interrompido" e o filtro volta; enquanto ele estiver vivo, mesmo solto do robô que o abriu,
 * ninguém começa outro. O que já foi arquivado ou decidido com as mesmas regras não é relido. → o filtro ou null.
 */
function interrompido(pedido, log, agoraMs, vivo) {
  const emCurso = pedido.replace(/\.pedido$/, '.rodando'), agora = agoraMs || Date.now();
  try {
    const desde = fs.statSync(emCurso).mtimeMs, linhas = fs.readFileSync(emCurso, 'utf8').split(/\r?\n/).map(l => l.trim());
    const pid = Number((linhas.find(l => /^pid \d+$/.test(l)) || '').slice(4)) || 0, arqLog = (linhas.find(l => /^log /.test(l)) || '').slice(4);
    let sinal = desde;
    // o pedido de antes desta versão não diz o log: vale o mais novo dos arquivos do reprocesso na pasta de controle
    const dir = path.dirname(pedido), sinais = arqLog ? [arqLog] : fs.readdirSync(dir).filter(n => /^reprocesso-ni-/.test(n)).map(n => path.join(dir, n));
    for (const a of sinais) { try { sinal = Math.max(sinal, fs.statSync(a).mtimeMs); } catch (e) { /* segue */ } }
    if (pid && agora - desde < PID_VELHO_MS ? (vivo || vivoPadrao)(pid) : agora - sinal < PARADO_MS) return null;
    const filtro = linhas[0] || TODOS;
    fs.renameSync(emCurso, pedido.replace(/\.pedido$/, '.interrompido'));
    if (log) log('reprocesso dos NÃO IDENTIFICADOS interrompido por um reinício (' + filtro + '): retomando o que faltou');
    return filtro;
  } catch (e) { return null; }
}
/** Antes de começar um pedido: false = o de antes do reinício ainda está vivo; true = livre (o que ele deixou já foi para o pedido). */
function liberar(pedido, log, agoraMs, vivo) {
  if (!fs.existsSync(pedido.replace(/\.pedido$/, '.rodando'))) return true;
  const sobra = interrompido(pedido, log, agoraMs, vivo);
  if (!sobra) return false;
  let novo = []; try { novo = (fs.readFileSync(pedido, 'utf8').trim().split(/\r?\n/)[0].trim() || TODOS).split(','); } catch (e) { /* só a sobra */ }
  fs.writeFileSync(pedido, [...new Set(novo.concat(sobra.split(',')))].join(',') + '\n');
  return true;
}
const TENTATIVAS = 3;
/** A rodada que falhou: o filtro volta ao pedido (junto do que chegou no meio), ou desiste. → true = vai tentar de novo */
function devolver(pedido, emCurso) {
  const linhas = fs.readFileSync(emCurso, 'utf8').split(/\r?\n/).map(l => l.trim());
  const n = (Number((linhas.find(l => /^tentativa \d+$/.test(l)) || '').slice(10)) || 0) + 1;
  const deNovo = n < TENTATIVAS;
  if (deNovo) {
    let novo = []; try { novo = (fs.readFileSync(pedido, 'utf8').trim().split(/\r?\n/)[0].trim() || TODOS).split(','); } catch (e) { /* só o que falhou */ }
    fs.writeFileSync(pedido, [...new Set((linhas[0] || TODOS).split(',').concat(novo))].join(',') + '\ntentativa ' + n + '\n');
  }
  fs.renameSync(emCurso, pedido.replace(/\.pedido$/, '.falhou'));
  return deNovo;
}
/** o: { controle, log } e, nos testes, { origem, painel, abrir (o spawn) } */
function iniciar({ controle, log, origem = 'G:\\Meu Drive\\Claudio Secretario', painel = null, abrir = spawn }) {
  const pedido = path.join(controle, 'reprocessar-ni.pedido');
  // a pasta existe e tem alguma coisa: vazia, ou o Drive ainda está montando, ou não há o que reprocessar
  const temNi = () => { try { return fs.readdirSync(path.join(origem, 'NÃO IDENTIFICADOS')).length > 0; } catch (e) { return false; } };
  let rodando = false, avisouEspera = false;
  const olhar = () => {
    // saindo com calma (ocupado.js, 07/11/2026): o pedido fica para o arquivador que ligar depois
    if (rodando || require('./ocupado').parando()) return;
    try { if (!liberar(pedido, log)) return; } catch (e) { return; }
    if (!fs.existsSync(pedido)) return;
    if (!temNi()) { if (!avisouEspera) { avisouEspera = true; log('reprocesso dos NÃO IDENTIFICADOS: a pasta ainda não aparece no G: (ou está vazia); o pedido espera'); } return; }
    avisouEspera = false;
    let filtro = '';
    try { filtro = fs.readFileSync(pedido, 'utf8').trim().split(/\r?\n/)[0].trim(); } catch (e) { return; }
    const emCurso = pedido.replace(/\.pedido$/, '.rodando');
    try { fs.renameSync(pedido, emCurso); fs.utimesSync(emCurso, new Date(), new Date()); } catch (e) { return; }
    rodando = true;
    require('./ocupado').marcar('reprocesso', 'Reprocessando os NÃO IDENTIFICADOS' + (filtro ? ' (' + filtro + ')' : ''));
    const dia = new Date().toISOString().slice(0, 10);
    const saida = path.join(controle, 'reprocesso-ni-' + dia + (filtro ? '-' + filtro.replace(/[^A-Za-z0-9-]+/g, '_') : ''));
    const args = [path.join(__dirname, 'reprocessar-ni.js'), '--aplicar', '--saida', saida].concat(filtro ? ['--apenas', filtro] : []).concat(filtro.split(',').includes('*') ? ['--ultimo-recurso'] : []);
    const arqLog = fs.openSync(saida + '.log', 'a');
    log('reprocesso dos NÃO IDENTIFICADOS pedido' + (filtro ? ' (só "' + filtro + '")' : ' (todos)') + ': começando');
    const p = abrir(process.execPath, args, { cwd: __dirname, stdio: ['ignore', arqLog, arqLog], windowsHide: true });
    try { fs.appendFileSync(emCurso, '\npid ' + p.pid + '\nlog ' + saida + '.log\n'); } catch (e) { /* sem o pid: vale o log parado */ }
    let acabou = false;
    const fim = (code, err) => {
      if (acabou) return;
      acabou = true; rodando = false;
      require('./ocupado').marcar('reprocesso', null);
      try { fs.closeSync(arqLog); } catch (e) { /* segue */ }
      if (code !== 0) {
        let deNovo = false; try { deNovo = devolver(pedido, emCurso); } catch (e) { log('reprocesso dos NÃO IDENTIFICADOS: não devolvi o pedido: ' + e.message); }
        const porque = err ? 'não rodou: ' + err.message : 'saiu com o código ' + code;
        log('reprocesso dos NÃO IDENTIFICADOS ' + porque + (deNovo ? '; tento de novo' : '; desisti') + ' (' + saida + '.log)');
        if (!deNovo) (painel || require('./painel')).erro('arquivamento', 'O reprocesso dos NÃO IDENTIFICADOS falhou ' + TENTATIVAS + ' vezes', porque + (filtro ? ' (' + filtro.slice(0, 200) + ')' : '') + '. O registro está em ' + saida + '.log');
        return;
      }
      try { fs.renameSync(emCurso, pedido.replace(/\.pedido$/, '.feito')); fs.appendFileSync(pedido.replace(/\.pedido$/, '.feito'), '\nsaiu com ' + code + ' em ' + new Date().toISOString() + '\n'); } catch (e) { /* segue */ }
      log('reprocesso dos NÃO IDENTIFICADOS: terminou (código ' + code + '); resumo em ' + saida);
    };
    p.on('exit', code => fim(code));
    p.on('error', err => fim(null, err));
  };
  // (Vitor, 05/11/2026: "quero que isso não aconteça de novo") quando as regras mudam (o robô religa com outro arquivador-regras/arquivador-novo), os
  // NÃO IDENTIFICADOS dos últimos 3 dias são reprocessados sozinhos: o que a regra nova resolve sai de lá sem ninguém pedir
  try {
    const versao = require('./arquivador-novo').versaoDasRegras();   // a mesma versão que o reprocessar-ni.js carimba nos já decididos
    const marca = path.join(controle, 'reprocesso-auto.json');
    let antes = null, feitas = [];
    try { const m = JSON.parse(fs.readFileSync(marca, 'utf8')); antes = m.versao; feitas = m.levas || []; } catch (e) { /* primeira vez */ }
    // dispara quando as regras mudaram OU quando há uma leva única que ainda não rodou (e a marca já existe: a primeira vez só anota a versão)
    const pendentes = filtrosDoReprocessoAuto(Date.now(), feitas).levas.length;
    const sobra = interrompido(pedido, log);
    if ((antes !== versao || (antes && (pendentes || sobra))) && !fs.existsSync(pedido) && !fs.existsSync(pedido.replace(/\.pedido$/, '.rodando'))) {
      const { dias, filtros, levas } = filtrosDoReprocessoAuto(Date.now(), feitas);
      if (antes) fs.writeFileSync(pedido, [...new Set(filtros.concat(sobra ? sobra.split(',') : []))].join(',') + '\n');   // a primeira vez só anota a versão
      fs.writeFileSync(marca, JSON.stringify({ versao, em: new Date().toISOString(), dias: antes ? dias : [], levas: antes ? feitas.concat(levas) : feitas }));
      if (antes) log('as regras do arquivador mudaram: os NÃO IDENTIFICADOS de ' + filtros.join(', ') + ' vão ser reprocessados');
    }
  } catch (e) { log('reprocesso automático: ' + e.message); }
  setInterval(olhar, 60 * 1000);
  setTimeout(olhar, 15 * 1000);
  return { olhar };
}

module.exports = { iniciar, filtrosDoReprocessoAuto, interrompido, liberar, LEVAS_UNICAS };
