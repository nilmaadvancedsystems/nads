// A AUDITORIA QUE RODA SOZINHA, uma vez por semana, de madrugada (22/12/2026: "quero que voce resolva todo tipo de incoerencia
// e nao deixe isso acontecer mais"). A limpeza do arquivador-repetidos.js roda uma vez só, e a auditoria (arquivador-auditoria.js)
// só rodava à mão: o que ficasse errado depois ninguém via.
//
//   1. AUDITORIA  (só leitura, num processo à parte): cliente, ano, pasta, nome e repetidos, sem abrir o conteúdo.
//   2. REPETIDOS  o plano do arquivador-repetidos.js (mesma pasta, conteúdo igual): vai SEMPRE para a quarentena do G:.
//   3. CORREÇÃO   os passos que a auditoria marca "automatico" de ANO, PASTA e NOME. Só com "auditoriaCorrige": true no
//                 config.json do controle; sem isso, conta e mostra na Central, sem mexer. Trocar de CLIENTE nunca é automático
//                 (a auditoria já marca para revisão), e o repetido em pastas diferentes só entra na contagem.
//
// Quem mexe é o executor de sempre (arquivador-correcao.js): não apaga nem sobrescreve, confere cada lote e tem o --desfazer.
// Se depois de uma semana limpa voltarem a aparecer muitos repetidos, avisa como erro: é sinal de causa nova.
'use strict';
const fs = require('fs');
const path = require('path');

const DIAS = 7;
const MUITOS = 10;   // repetidos novos numa semana que já valem aviso
const CORRIGE = ['ano', 'pasta', 'renomes'];
const dois = n => String(n).padStart(2, '0');
const diaDe = d => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
const lerJson = p => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };

/** As contagens do plano da auditoria: o que dá para corrigir sozinho (ano, pasta, nome) e o que espera uma pessoa. */
function contar(plano) {
  const c = { corrigiveis: 0, revisar: 0, porEtapa: {} };
  for (const p of plano) {
    if (p.excluido) continue;
    const e = c.porEtapa[p.etapa] || (c.porEtapa[p.etapa] = { sozinho: 0, revisar: 0 });
    if (CORRIGE.includes(p.etapa) && p.automatico) { e.sozinho++; c.corrigiveis++; } else { e.revisar++; c.revisar++; }
  }
  return c;
}
const frase = c => ['cliente', 'ano', 'pasta', 'renomes', 'duplicados'].filter(e => c.porEtapa[e])
  .map(e => ({ cliente: 'cliente errado', ano: 'ano errado', pasta: 'pasta errada', renomes: 'nome fora do padrão', duplicados: 'repetido em outra pasta' })[e] + ' ' + (c.porEtapa[e].sozinho + c.porEtapa[e].revisar)).join(', ') || 'nada fora do lugar';

/**
 * o: { log, painel, ocupado, ocupar, desocupar, controle, drive, anos, agora, esperar(ms), corrigir(): bool,
 *      auditar(raiz, saida, ate) → { ok, erro }, planejarRepetidos(raizes), rodarExecutor(arq, ate, etapas) → { ok, saida, erro } }
 */
function criarAuditoriaSemanal(o) {
  const log = o.log || (() => {}), agora = o.agora || (() => new Date());
  const esperar = o.esperar || (ms => new Promise(r => setTimeout(r, ms)));
  const base = path.join(o.controle, 'auditoria-semanal'), arqEstado = path.join(base, 'estado.json');
  const corrigir = o.corrigir || (() => (lerJson(path.join(o.controle, 'config.json')) || {}).auditoriaCorrige === true);
  const naHora = d => d.getHours() >= 1 && d.getHours() < 5;
  let rodando = false;

  async function tique() {
    const d = agora();
    if (rodando || !naHora(d)) return 'fora da hora';
    const antes = lerJson(arqEstado) || {};
    if (antes.noite === diaDe(d)) return 'já tentou hoje';
    // por dia do calendário: a hora em que terminou da outra vez não empurra a próxima para a noite seguinte
    if (antes.concluida && (Date.parse(diaDe(d)) - Date.parse(antes.concluida)) / 864e5 < DIAS) return 'nada a fazer';
    if (o.ocupado && o.ocupado()) return 'o arquivador está ocupado';
    // de 2026 (que segue recebendo papel de competência antiga) até o ano de agora: o robô fica ligado na virada
    const anos = o.anos || Array.from({ length: Math.max(1, d.getFullYear() - 2025) }, (_, i) => 2026 + i);
    const raizes = anos.map(ano => ({ ano, raiz: path.join(o.drive, String(ano)) })).filter(x => fs.existsSync(x.raiz));
    if (!raizes.length) return 'sem a raiz';
    rodando = true;
    let segurando = false;
    const ate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 0, 0).getTime();
    const saida = path.join(base, diaDe(d));
    const estado = Object.assign({}, antes, { noite: diaDe(d) });
    try {
      fs.mkdirSync(saida, { recursive: true });
      fs.writeFileSync(arqEstado, JSON.stringify(estado, null, 1));   // uma tentativa por noite, mesmo se o processo cair
      if (o.painel) o.painel.fazendo('auditoria-semanal', 'Auditoria da semana: conferindo as pastas dos clientes');
      const planos = [];
      for (const x of raizes) {
        const dir = path.join(saida, String(x.ano));
        const a = await o.auditar(x.raiz, dir, ate);
        if (!a.ok) throw new Error(a.erro || 'a auditoria parou');
        const arq = path.join(dir, 'plano-simulado.jsonl');
        planos.push({ arq, passos: fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) });
      }
      const conta = contar([].concat(...planos.map(p => p.passos)));
      // daqui em diante mexe: espera o arquivador ficar livre e o segura
      while (o.ocupado && o.ocupado()) { if (!naHora(agora())) throw new Error('o arquivador ficou ocupado até o fim da madrugada'); await esperar(30000); }
      if (o.ocupar) o.ocupar();
      segurando = true;
      const executar = async (arq, etapas) => {
        const r = await o.rodarExecutor(arq, ate, etapas);
        if (!r.ok) throw new Error(r.erro || 'o executor parou');
        if (r.saida && r.saida.parouPelaHora) throw new Error('chegou às 6h antes de terminar');
        return r;
      };
      const r = await o.planejarRepetidos(raizes);
      if (!r.pastas) throw new Error('nenhuma pasta de cliente abriu');
      if (r.plano.length) {
        const arq = path.join(saida, 'plano-repetidos.jsonl');
        fs.writeFileSync(arq, r.plano.map(p => JSON.stringify(p)).join('\n') + '\n');
        await executar(arq, 'duplicados');
      }
      const liga = corrigir();
      if (liga && conta.corrigiveis) for (const p of planos) if (contar(p.passos).corrigiveis) await executar(p.arq, CORRIGE.join(','));
      const resumo = { repetidos: r.plano.length, corrigiveis: conta.corrigiveis, corrigidos: !!liga, revisar: conta.revisar, porEtapa: conta.porEtapa };
      fs.writeFileSync(arqEstado, JSON.stringify(Object.assign(estado, { concluida: diaDe(d), resumo, pasta: saida }), null, 1));
      const texto = r.plano.length + ' repetido(s) para a quarentena; ' + frase(conta) + '; ' + conta.corrigiveis + (liga ? ' na correção automática' : ' dá para corrigir sozinho (desligado)') + '; ' + conta.revisar + ' para revisar';
      log('auditoria da semana: ' + texto + ' (' + saida + ')');
      if (o.painel) {
        o.painel.atividade('arquivamento', 'Auditoria da semana nas pastas dos clientes', texto);
        if (antes.concluida && r.plano.length >= MUITOS) o.painel.erro('arquivamento', 'Voltaram a aparecer arquivos repetidos', r.plano.length + ' em uma semana: já foram para a quarentena, mas algum robô está gravando em dobro. A lista está em ' + saida);
      }
      return 'feito';
    } catch (err) {
      log('auditoria da semana: parou - ' + err.message + ' (tenta de novo na próxima madrugada)');
      if (o.painel) o.painel.erro('arquivamento', 'A auditoria da semana parou', err.message + ': tenta de novo na próxima madrugada');
      return 'erro';
    } finally {
      rodando = false;
      if (o.painel) o.painel.fazendo('auditoria-semanal', null);
      if (segurando && o.desocupar) o.desocupar();
    }
  }
  return { tique };
}

/** A auditoria num processo à parte (o arquivador segue respondendo), encerrada na hora marcada. */
function auditarNumProcesso(raiz, saida, ate, log) {
  return new Promise(resolve => {
    const p = require('child_process').spawn(process.execPath, [path.join(__dirname, 'arquivador-auditoria.js'), '--saida', saida, '--raiz', raiz, '--reinventariar', '--sem-conteudo', '--sem-medir-cache'], { cwd: __dirname, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '', venceu = false;
    const matar = () => { try { p.kill(); } catch (_) { /* já saiu */ } };
    const t = setTimeout(() => { venceu = true; matar(); }, Math.max(0, ate - Date.now()));
    process.once('exit', matar);
    const fim = r => { clearTimeout(t); process.removeListener('exit', matar); resolve(r); };
    p.stderr.on('data', b => { err = (err + b).slice(-4000); });
    p.on('error', e => fim({ ok: false, erro: e.message }));
    p.on('close', code => {
      if (code === 0) return fim({ ok: true });
      if (log && err) log('auditoria da semana: ' + err.trim().slice(0, 500));
      fim({ ok: false, erro: venceu ? 'a auditoria não terminou até as 6h' : (err.trim().split('\n')[0] || 'a auditoria saiu com o código ' + code) });
    });
  });
}

module.exports = { criarAuditoriaSemanal, auditarNumProcesso, contar, frase };
