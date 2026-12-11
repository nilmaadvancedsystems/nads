// Backup do banco em JSON, disparado pelo vigia do robô: desde 17/11/2026, o retrato completo de 7 em 7 dias (o de
// todo dia é o backup agendado do próprio Firestore; ver RETRATO_A_CADA_DIAS).
//
// O backup-firestore.js já existia e já é seguro (só lê o banco, nunca apaga
// nada, pula se o retrato de hoje já existe), mas dependia de alguém lembrar
// de rodar. Aqui o PC do robô roda sozinho, uma vez por dia a partir do
// meio-dia, e deixa em robo/estado.backup quando foi e se deu certo — é o
// que a tela de funções usa pra avisar quando o backup está atrasado.
//
// Depois de um backup-firestore.js bom, roda o backup-planilha.js em cima do
// MESMO arquivo que acabou de ser escrito — sem ler o Firestore de novo, sem
// gastar cota — e deixa uma planilha .xlsx (Clientes, Documentos Mensais,
// Entregas) na mesma pasta, ordenada por empresa.
//
// 07/11/2026: o backup tem prazo (passou, é interrompido e conta como
// tentativa); as tentativas do dia ficam em robo/estado (sobrevivem a
// reinício: no máximo duas leituras completas do banco por dia); a planilha
// roda com limite de memória próprio; o envio ao Drive é em partes e
// retomável; e, se o dia acabar sem backup, o admin recebe um aviso (uma vez).
//
// 09/12/2026: as duas tentativas passaram do prazo. Era a descoberta das subcoleções (uma pergunta por documento, da
// máquina nos EUA ao banco em São Paulo, uma atrás da outra) que já não cabia em 2 h; agora vão 25 de cada vez
// (backup-firestore.js), a 2ª tentativa do dia usa o mapa antigo, e o .parcial de uma tentativa interrompida é apagado.
//
// 11/12/2026 (o dono: "Sim, resolve"): (1) ATUALIZAÇÃO NO MEIO NÃO GASTA TENTATIVA. Em 10/12 foram 6 atualizações
// "urgentes" do robô, várias dentro da janela do retrato; cada uma mata o backup que estiver rodando (o vigia espera até
// 10 min, o retrato leva mais) e a tentativa, anotada antes de ler, ficava gasta: duas assim e a semana ficava sem retrato.
// Agora a tentativa fica marcada "em curso" enquanto lê; se o processo morre no meio (atualização, máquina desligada) ou o
// filho é morto por sinal, a tentativa volta (no máximo MAX_INTERRUPCOES por dia, para não ler o banco sem fim). O prazo
// estourado e o erro do próprio backup continuam contando. (2) DISCO: o retrato fica no disco da máquina (20 GB) e nada
// apagava os antigos. Depois de um envio bom ao Drive, ficam só os RETRATOS_NO_DISCO mais novos; os mais velhos (o
// banco-AAAA-MM-DD.json e a planilha-AAAA-MM-DD.xlsx do mesmo dia) saem do disco, e só se o Drive tem o arquivo.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// Entre 12h e 20h: nesse intervalo a data daqui e a data UTC (que o
// backup-firestore.js usa no nome do arquivo) são a mesma. Rodando depois das
// 21h o arquivo saía com a data de amanhã, e o backup de amanhã respondia "já
// existe" sem ter lido nada.
const HORA_MINIMA = 12;
const HORA_MAXIMA = 20;
const MAX_TENTATIVAS = 2;     // o backup lê o banco inteiro: duas leituras completas por dia, mesmo com reinícios
const MAX_TENTATIVAS_PLANILHA = 2;
const MAX_TENTATIVAS_DRIVE = 6;   // o envio é retomável e barato: pode insistir a cada hora
const MAX_INTERRUPCOES = 3;       // tentativas que voltam por dia, quando o robô é desligado no meio (11/12/2026)
const RETRATOS_NO_DISCO = 2;      // retratos que ficam no disco da máquina depois de subirem ao Drive (11/12/2026)
const PRAZO_BACKUP_MS = 2 * 60 * 60 * 1000;   // 05/11/2026: um backup ficou 12 h preso
const PRAZO_PLANILHA_MS = 30 * 60 * 1000;
// A máquina do robô (e2-micro) tem 1 GB de memória + 1 GB de troca, e o vigia já ocupa parte: a planilha lê o
// retrato em fluxo (backup-planilha.js) e cabe folgada em 512 MB.
const MEMORIA_PLANILHA_MB = 512;
const diaIso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const hojeIso = () => diaIso(new Date());

// O retrato completo uma vez por semana (17/11/2026, consumo do banco): ele lia o banco inteiro todo dia (35.562 documentos,
// ~38 mil leituras, 357 MB). O backup de todo dia passou a ser o do próprio Firestore (o agendamento do projeto, gcloud
// firestore backups schedules: diário, 14 semanas, sem gastar leitura); este fica como a cópia fora do Google, no Drive,
// de 7 em 7 dias. Conta em dias do calendário (o horário de cada vez varia dentro da janela das 12h às 20h).
const RETRATO_A_CADA_DIAS = 7;
/** Já é dia de um retrato novo? (sem retrato bom registrado, sim) */
function retratoVence(estado, agora) {
  const em = Date.parse((estado && estado.backup && estado.backup.em) || '');
  if (!(em > 0)) return true;
  const dia = d => { const x = new Date(d); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()); };
  return Math.round((dia(agora) - dia(em)) / 864e5) >= RETRATO_A_CADA_DIAS;
}

// Quantas tentativas o dia já gastou, lido do documento robo/estado (campo backupTentativas), que sobrevive a
// reinício. Outro dia: tudo zerado.
function tentativasDoDia(estado, dia) {
  const t = (estado && estado.backupTentativas) || {};
  if (t.dia !== dia) return { dia, backup: 0, planilha: 0, drive: 0, interrompidas: 0, emCurso: false, avisado: {} };
  return { dia, backup: t.backup || 0, planilha: t.planilha || 0, drive: t.drive || 0, interrompidas: t.interrompidas || 0, emCurso: !!t.emCurso, avisado: t.avisado || {} };
}

// A tentativa que ficou "em curso" não terminou: o robô foi desligado ou atualizado no meio (ou o filho morreu por sinal).
// Ela volta, até MAX_INTERRUPCOES no dia; depois disso conta como as outras. Devolve true se voltou. Mexe em t.
function devolverInterrompida(t) {
  if (!t.emCurso) return false;
  t.emCurso = false;
  if (t.interrompidas >= MAX_INTERRUPCOES) return false;
  t.interrompidas++;
  t.backup = Math.max(0, t.backup - 1);
  return true;
}

// Os arquivos de retrato (banco-AAAA-MM-DD.json e planilha-AAAA-MM-DD.xlsx) que podem sair do disco: os dos dias mais
// velhos que os `manter` retratos mais novos, e só os que o Drive tem (noDrive: Set dos nomes confirmados lá).
function retratosParaApagar(nomes, noDrive, manter) {
  const diaDe = n => (/^(?:banco-(\d{4}-\d{2}-\d{2})\.json|planilha-(\d{4}-\d{2}-\d{2})\.xlsx)$/.exec(n) || []).slice(1).find(Boolean);
  const dias = [...new Set(nomes.filter(n => /^banco-\d{4}-\d{2}-\d{2}\.json$/.test(n)).map(diaDe))].sort().reverse();
  const ficam = new Set(dias.slice(0, Math.max(1, manter)));
  if (!dias.length) return [];
  const maisVelhoQueFica = dias[Math.min(dias.length, Math.max(1, manter)) - 1];
  return nomes.filter(n => { const d = diaDe(n); return d && !ficam.has(d) && d < maisVelhoQueFica && noDrive && noDrive.has(n); }).sort();
}

// Apaga do disco os retratos velhos que já estão no Drive (retratosParaApagar). Devolve { apagados, bytes }.
function limparRetratosAntigos(pasta, noDrive, manter) {
  const apagados = [];
  let bytes = 0;
  for (const nome of retratosParaApagar(fs.readdirSync(pasta), noDrive, manter == null ? RETRATOS_NO_DISCO : manter)) {
    const arq = path.join(pasta, nome);
    try { const t = fs.statSync(arq).size; fs.unlinkSync(arq); apagados.push(nome); bytes += t; } catch (e) { /* segue com os outros */ }
  }
  return { apagados, bytes };
}

// Roda um script do robô num processo filho, com prazo: passou do prazo, mata o filho e devolve { ok: false, prazo: true }.
// opcoes: { prazoMs, execArgv, args, filtro(linhas, fatal) -> resumo }
function rodarFilho(script, opcoes) {
  opcoes = opcoes || {};
  const prazoMs = opcoes.prazoMs || PRAZO_BACKUP_MS;
  const msgPrazo = 'passou do prazo de ' + (prazoMs >= 60000 ? Math.round(prazoMs / 60000) + ' min' : prazoMs + ' ms') + ' e foi interrompido';
  return new Promise(resolve => {
    const linhas = [];
    let fatal = '', terminou = false, estourou = false;
    const filho = spawn(process.execPath, [].concat(opcoes.execArgv || [], [script], opcoes.args || []), { cwd: opcoes.cwd || __dirname });
    const fim = r => { if (terminou) return; terminou = true; clearTimeout(relogio); resolve(r); };
    // no prazo, diz também onde parou (a última linha do filho, ex.: "lendo controleTributos..."), pra saber o que demorou
    const comOnde = () => String(msgPrazo + (linhas.length ? ' (parou em: ' + linhas[linhas.length - 1] + ')' : '')).slice(0, 300);
    const relogio = setTimeout(() => {
      estourou = true;
      try { filho.kill('SIGKILL'); } catch (e) { /* já saiu */ }
      // se o sistema não entregar o "close", não fica esperando: o prazo é o prazo
      setTimeout(() => fim({ ok: false, prazo: true, resumo: comOnde() }), 5000).unref();
    }, prazoMs);
    const guardar = b => String(b).split(/\r?\n/).filter(Boolean).forEach(l => { if (/FATAL/.test(l)) fatal = l; linhas.push(l); if (linhas.length > 12) linhas.shift(); });
    filho.stdout.on('data', guardar);
    filho.stderr.on('data', guardar);
    filho.on('error', err => fim({ ok: false, resumo: err.message }));
    filho.on('close', (code, sinal) => {
      if (estourou) return fim({ ok: false, prazo: true, resumo: comOnde() });
      // morto por fora (08/12/2026: a atualização do robô desligou o serviço e o SIGTERM pegou o backup no meio)
      if (sinal) return fim({ ok: false, sinal, resumo: String('interrompido por ' + sinal + ' (robô desligado ou atualizado)' + (linhas.length ? ' em: ' + linhas[linhas.length - 1] : '')).slice(0, 300) });
      const util = opcoes.filtro ? opcoes.filtro(linhas, fatal) : linhas.slice(-2).join(' | ');
      fim({ ok: code === 0, resumo: String(util || '').slice(0, 300) });
    });
  });
}

// Os argumentos do backup em cada tentativa do dia. A 2ª usa o mapa das subcoleções que houver, mesmo vencido
// (--sem-descobrir): se a 1ª não terminou, a descoberta (uma pergunta por documento) é a parte mais demorada, e repeti-la
// gastaria as leituras de novo e arriscaria o prazo de novo. Sem mapa nenhum, o backup descobre assim mesmo.
function argsDaTentativa(tentativa) {
  return tentativa >= 2 ? ['--sem-descobrir'] : [];
}

function rodarBackup(prazoMs, args) {
  return rodarFilho(path.join(__dirname, 'backup-firestore.js'), {
    prazoMs: prazoMs || PRAZO_BACKUP_MS,
    args: args || [],
    // FATAL: quando o Node cai (falta de memória) a última linha é a pilha ("13: 0x19fb1be ..."), não o motivo (03/11/2026)
    filtro: (linhas, fatal) => fatal || linhas.filter(l => /^OK:|documentos:|ja existe|ERRO/.test(l)).join(' | ') || linhas.slice(-1)[0] || '',
  });
}

function rodarPlanilha(prazoMs) {
  return rodarFilho(path.join(__dirname, 'backup-planilha.js'), {
    prazoMs: prazoMs || PRAZO_PLANILHA_MS,
    execArgv: ['--max-old-space-size=' + MEMORIA_PLANILHA_MB],
  });
}

function iniciarBackupDiario(db, log, avisos) {
  const estadoRef = db.collection('robo').doc('estado');
  let rodando = false;
  let feitoNoDia = '';
  const anotar = campos => estadoRef.set(campos, { merge: true });
  const anotarTentativas = t => anotar({ backupTentativas: { dia: t.dia, backup: t.backup, planilha: t.planilha, drive: t.drive, interrompidas: t.interrompidas, emCurso: t.emCurso } });
  const limparParciais = () => {
    try {
      const sobras = require('./backup-firestore').limparParciais(process.env.BACKUP_PASTA || require('./backup-firestore').DESTINO_PADRAO);
      if (sobras.length) log('backup do dia: apaguei o que a tentativa deixou pela metade:', sobras.join(', '));
    } catch (err) { log('backup do dia: não consegui limpar o .parcial:', err.message); }
  };
  // avisa o admin uma vez por assunto por dia (a marca fica no estado, então reinício não repete)
  async function avisarUmaVez(t, assunto, titulo, corpo) {
    if (t.avisado[assunto] === t.dia) return;   // a marca guarda o dia, então a de ontem não vale
    t.avisado[assunto] = t.dia;
    await anotar({ backupTentativas: { avisado: { [assunto]: t.dia } } }).catch(() => {});
    if (!avisos) { log('backup: sem como avisar o admin (avisos desligados):', titulo); return; }
    try { await avisos.enviar('admin', '', titulo, corpo, 'backup'); }
    catch (err) { log('aviso do backup não saiu:', err.message); }
  }
  async function talvez() {
    const hora = new Date().getHours();
    if (rodando || hora < HORA_MINIMA || hora >= HORA_MAXIMA || feitoNoDia === hojeIso()) return;
    rodando = true;
    require('./ocupado').marcar('backup', 'Backup do dia');   // sair com calma espera o backup (07/11/2026)
    try {
      const dia = hojeIso();
      const estado = (await estadoRef.get()).data() || {};
      const t = tentativasDoDia(estado, dia);
      // a tentativa anterior ficou "em curso": o processo que lia morreu no meio (este não está lendo nada)
      if (t.emCurso) {
        const voltou = devolverInterrompida(t);
        await anotarTentativas(t);
        log('backup do dia: a tentativa anterior foi interrompida (robô atualizado ou desligado no meio)' + (voltou ? ' e não conta (' + t.interrompidas + ' de ' + MAX_INTERRUPCOES + ' hoje)' : ', e conta: já foram ' + MAX_INTERRUPCOES + ' interrupções hoje'));
        limparParciais();
      }
      let backupBom = !!(estado.backup && estado.backup.dia === dia && estado.backup.ok);
      // o retrato da semana ainda vale: hoje não lê o banco (o diário é o backup do Firestore)
      if (!backupBom && !retratoVence(estado, Date.now())) { feitoNoDia = dia; return; }

      if (!backupBom) {
        if (t.backup >= MAX_TENTATIVAS) return;   // já leu o banco duas vezes hoje: fica pra amanhã
        // a tentativa é anotada ANTES de ler, marcada "em curso": se o robô cair no meio, a próxima partida a devolve
        t.backup++;
        t.emCurso = true;
        await anotarTentativas(t);
        const args = argsDaTentativa(t.backup);
        log('backup do dia: começando (tentativa ' + t.backup + ' de ' + MAX_TENTATIVAS + (args.length ? ', ' + args.join(' ') : '') + ')');
        const r = await rodarBackup(0, args);
        // morto por sinal (a atualização): a tentativa volta; o resto (ok, erro, prazo) já não está "em curso"
        const voltou = r.sinal ? devolverInterrompida(t) : false;
        t.emCurso = false;
        await anotarTentativas(t);
        if (voltou) r.resumo = String(r.resumo + ' (não conta: ' + t.interrompidas + ' de ' + MAX_INTERRUPCOES + ' interrupções hoje)').slice(0, 300);
        // interrompido (prazo, robô desligado): o .parcial dele não é backup e não pode ir ao Drive nem ocupar o disco
        if (!r.ok) limparParciais();
        // "em" só anda quando deu certo: é a data do último backup BOM
        const patch = { dia, ok: r.ok, resumo: r.resumo, tentadoEm: new Date().toISOString() };
        if (r.ok) patch.em = patch.tentadoEm;
        await anotar({ backup: patch });
        log('backup do dia:', r.ok ? 'ok' : 'FALHOU', '-', r.resumo);
        backupBom = r.ok;
        if (!r.ok && !voltou && t.backup >= MAX_TENTATIVAS) {
          await avisarUmaVez(t, 'backup', 'Backup do dia falhou', ('Duas tentativas hoje. ' + r.resumo).slice(0, 140));
        }
      }
      if (!backupBom) return;

      // Planilha: em cima do arquivo que acabou de sair do forno, sem ler o banco de novo. Se falhar, o backup já
      // está salvo e seguro; só a planilha (um extra) fica pra próxima hora, até o limite do dia.
      let planilhaFeita = !!(estado.backup && estado.backup.planilhaDia === dia);
      if (!planilhaFeita && t.planilha < MAX_TENTATIVAS_PLANILHA) {
        t.planilha++;
        await anotarTentativas(t);
        const p = await rodarPlanilha();
        log('planilha do backup:', p.ok ? 'ok' : 'falhou', '-', p.resumo);
        if (p.ok) { planilhaFeita = true; await anotar({ backup: { planilhaDia: dia } }); }
      }
      const planilhaResolvida = planilhaFeita || t.planilha >= MAX_TENTATIVAS_PLANILHA;

      // Na nuvem o backup nasce no disco da máquina, e daqui vai pra mesma pasta do Drive onde o PC sempre gravou.
      // O envio é em partes e retomável (drive-arquivos.js): falhou, a próxima hora continua de onde parou.
      let driveFeito = !(process.env.USAR_DRIVE_API === '1' && process.env.BACKUP_PASTA) || !!(estado.backup && estado.backup.driveDia === dia);
      if (!driveFeito && t.drive < MAX_TENTATIVAS_DRIVE) {
        t.drive++;
        await anotarTentativas(t);
        try {
          const da = require('./drive-arquivos.js');
          const drive = da.getDrive();
          const destino = await da.garantirCaminho(drive, ['NILMA-PROTOCOLO-BACKUPS', 'banco']);
          const e = await da.espelharPasta(drive, process.env.BACKUP_PASTA, destino);
          log('backup no Drive:', e.enviados, 'arquivo(s) novo(s) (' + (e.bytes / 1048576).toFixed(1) + ' MB),', e.jaEstavam, 'já estavam lá');
          driveFeito = true;
          await anotar({ backup: { driveDia: dia } });
          // o disco da máquina não enche: os retratos velhos que o Drive confirmou saem daqui (11/12/2026)
          try {
            const l = limparRetratosAntigos(process.env.BACKUP_PASTA, e.noDrive);
            if (l.apagados.length) log('backup: tirei do disco ' + l.apagados.length + ' arquivo(s) antigo(s) que já estão no Drive (' + (l.bytes / 1048576).toFixed(1) + ' MB); ficam os ' + RETRATOS_NO_DISCO + ' retratos mais novos');
          } catch (err) { log('backup: não consegui tirar os retratos antigos do disco:', err.message); }
        } catch (err) {
          log('backup no Drive falhou (fica no disco e continua na próxima hora, tentativa ' + t.drive + ' de ' + MAX_TENTATIVAS_DRIVE + '):', err.message);
          if (t.drive >= MAX_TENTATIVAS_DRIVE) await avisarUmaVez(t, 'drive', 'Backup não subiu ao Drive', ('Ficou no disco da máquina. ' + err.message).slice(0, 140));
        }
      }
      if (planilhaResolvida && (driveFeito || t.drive >= MAX_TENTATIVAS_DRIVE)) feitoNoDia = dia;
    } catch (err) {
      log('backup do dia falhou:', err.message);
    } finally { rodando = false; require('./ocupado').marcar('backup', null); }
  }
  setTimeout(talvez, 10 * 60 * 1000);
  setInterval(talvez, 60 * 60 * 1000);
  log('backup ligado (o retrato completo de ' + RETRATO_A_CADA_DIAS + ' em ' + RETRATO_A_CADA_DIAS + ' dias, entre ' + HORA_MINIMA + 'h e ' + HORA_MAXIMA + 'h, prazo de ' + PRAZO_BACKUP_MS / 3600000 + ' h; o diário é o do Firestore)');
}

module.exports = { iniciarBackupDiario, rodarFilho, tentativasDoDia, retratoVence, argsDaTentativa, devolverInterrompida, retratosParaApagar, limparRetratosAntigos, RETRATO_A_CADA_DIAS, PRAZO_BACKUP_MS, MAX_TENTATIVAS, MAX_INTERRUPCOES, RETRATOS_NO_DISCO };
