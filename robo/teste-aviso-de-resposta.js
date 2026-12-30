// Testes do e-mail quando o escritório responde (plano do Acessórias, 17/11/2026, ficha aviso-de-resposta, parte B).
// Rode antes de publicar:  node teste-aviso-de-resposta.js
// Não acessa o banco nem o Gmail. As dependências de fora que faltarem nesta máquina viram um módulo vazio só aqui.
const Module = require('module');
const fs = require('fs');
const path = require('path');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const A = require('./aviso-de-resposta');
const R = require('./area-cliente-regras');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

// ---------- 1. a trava ----------
igual('começa travado', A.LIBERADO_PARA_CLIENTES, false);
igual('travado: só para o escritório', A.destinoComTrava(['cliente@x.com']), { para: ['nilmacontabilidade@gmail.com'], teste: true, seria: ['cliente@x.com'] });
igual('teto diário', A.MAX_POR_DIA, 40);

// ---------- 2. não avisa duas vezes: a marca é o instante da resposta avisada ----------
const c = { situacao: 'respondido', mensagens: [{ de: 'cliente', em: '2026-11-18T10:00:00.000Z' }, { de: 'escritorio', em: '2026-11-18T11:00:00.000Z' }, { de: 'escritorio', em: '2026-11-18T11:05:00.000Z', interna: true }] };
igual('a marca é a última resposta visível (a nota interna não conta)', A.marcaDoAviso(c, 'resposta', 'agora'), { avisoEnviadoEm: '2026-11-18T11:00:00.000Z' });
igual('concluído junto: marca a conclusão também', A.marcaDoAviso({ ...c, situacao: 'concluido' }, 'resposta', 'agora'), { avisoEnviadoEm: '2026-11-18T11:00:00.000Z', avisoConclusaoEm: 'agora' });
igual('só a conclusão', A.marcaDoAviso(c, 'conclusao', 'agora'), { avisoConclusaoEm: 'agora' });
const temPacote = (() => { try { require('./gerado/danfse'); return true; } catch (e) { return false; } })();
if (temPacote) {
  const P = require('./gerado/danfse');
  const depois = Object.assign({}, c, A.marcaDoAviso(c, 'resposta', '2026-11-18T12:00:00.000Z'));
  igual('depois de avisar, não avisa de novo', P.precisaAvisar(depois, new Date('2026-11-18T13:00:00.000Z')), null);
  igual('antes de avisar, avisa (15 min depois)', P.precisaAvisar(c, new Date('2026-11-18T11:20:00.000Z')), 'resposta');
}

// ---------- 2b. ao ligar, o passado não vira enxurrada ----------
const agora = Date.parse('2026-11-18T12:00:00.000Z');
igual('mexido há 1 dia: avisa', A.recente({ atualizadoEm: '2026-11-17T12:00:00.000Z' }, agora), true);
igual('mexido há 3 dias: não', A.recente({ atualizadoEm: '2026-11-15T12:00:00.000Z' }, agora), false);
igual('sem data: não', A.recente({}, agora), false);

// ---------- 3. o espelho do cliente não leva as marcas ----------
igual('a projeção do chamado é lista branca: as marcas do aviso não saem',
  ['avisoEnviadoEm', 'avisoConclusaoEm'].some(k => (R.CAMPOS_DO_ESPELHO.chamado || []).includes(k)), false);

// ---------- 4. o vigia liga o aviso, e só na nuvem ----------
const vigia = fs.readFileSync(path.join(__dirname, 'vigia-robo.js'), 'utf8');
const i = vigia.indexOf("require('./aviso-de-resposta').iniciarAvisoDeResposta");
igual('o vigia inicia o aviso', i > 0, true);
igual('só na nuvem', /if \(process\.env\.ROBO_NA_NUVEM\) \{\s*try \{ require\('\.\/aviso-de-resposta'\)/.test(vigia), true);

(async () => {
  // ---------- 5a. a confirmação dos documentos enviados (30/12/2026) ----------
  if (temPacote) {
    const hoje = new Date('2026-12-30T13:00:00.000Z');
    const texto = 'Documentos de 11/2026 enviados\n\nNotas de entrada: 3 arquivos\nExtrato Sicoob: 1 arquivo';
    const envio = x => Object.assign({ tipo: 'documento', titulo: 'Documentos de 11/2026 enviados', situacao: 'aberto', criadoEm: '2026-12-30T12:59:00.000Z', mensagens: [{ de: 'cliente', texto }] }, x);
    const roda = async (situacao, chamado, vezes = 1) => {
      const marcas = [], saidas = [], chamados = new Map([['e1', chamado]]);
      const db = { collection: () => ({ doc: () => ({ update: async m => { marcas.push(Object.keys(m).join()); } }) }) };
      const zap = { situacaoDaConfirmacaoDeEnvio: () => situacao, confirmarEnvioDaArea: async (_, __, e) => { saidas.push([e.mes, e.total, marcas.length]); return 'na fila'; } };
      for (let i = 0; i < vezes; i++) await A.confirmarEnvios({ db, log: () => {}, chamados, agora: hoje, zap });
      return { marcas, saidas };
    };
    igual('confirma uma vez só, com a marca antes', await roda('pronto', envio(), 3), { marcas: ['avisoEnvioEm'], saidas: [['11/2026', 4, 1]] });
    igual('sem o WhatsApp: espera, sem gastar a marca', await roda('espera', envio()), { marcas: [], saidas: [] });
    igual('com a chave desligada: só marca', await roda('desligado', envio()), { marcas: ['avisoEnvioEm'], saidas: [] });
    igual('o de anteontem não sai', await roda('pronto', envio({ criadoEm: '2026-12-28T12:00:00.000Z' })), { marcas: [], saidas: [] });
    igual('o recálculo não é envio', await roda('pronto', envio({ titulo: 'Recalcular guia', mensagens: [{ de: 'cliente', texto: 'Recalcular guia' }] })), { marcas: [], saidas: [] });
    igual('a marca não sai no espelho', (R.CAMPOS_DO_ESPELHO.chamado || []).includes('avisoEnvioEm'), false);
  }
  // ---------- 5. o aviso pelo WhatsApp (28/12/2026) ----------
  if (temPacote) {
    const roda = async (situacao, chamado, em = '2026-11-18T11:30:00.000Z') => {
      const marcas = [], avisos = [], chamados = new Map([['p1', Object.assign({ atualizadoEm: '2026-11-18T11:05:00.000Z', titulo: 'x' }, c, chamado)]]);
      const db = { collection: () => ({ doc: () => ({ update: async m => { marcas.push(m); } }) }) };
      const zap = { situacaoDoAvisoDePedidos: () => situacao, avisarPedidoDaArea: async (_, x, tipo) => { avisos.push([tipo, marcas.length]); return 'na fila'; } };
      const volta = () => A.avisarPeloWhatsapp({ db, log: () => {}, chamados, agora: new Date(em), zap });
      await volta(); await volta();
      return [marcas, avisos];
    };
    const MARCA = { avisoZapEm: '2026-11-18T11:00:00.000Z' };
    igual('pronto: marca antes e avisa uma vez', await roda('pronto', {}), [[MARCA], [['resposta', 1]]]);
    igual('desligado: só marca', await roda('desligado', {}), [[MARCA], []]);
    igual('fora do expediente: nem marca', await roda('espera', {}), [[], []]);
    igual('o aviso do e-mail não conta como o do WhatsApp', (await roda('pronto', { avisoEnviadoEm: '2026-11-18T11:00:00.000Z' }))[1].length, 1);
    // respondido há meses e mexido agora: não é resposta nova; a conclusão de agora sai na volta seguinte
    const antigo = { atualizadoEm: '2027-01-10T11:00:00.000Z' };
    igual('resposta antiga, passo marcado agora: só marca', await roda('pronto', antigo, '2027-01-10T11:30:00.000Z'), [[MARCA], []]);
    igual('resposta antiga, concluído agora: avisa a conclusão', (await roda('pronto', Object.assign({ situacao: 'concluido' }, antigo), '2027-01-10T11:30:00.000Z'))[1].map(a => a[0]), ['conclusao']);
    {
      const chamados = new Map(Array.from({ length: 60 }, (_, k) => ['q' + k, Object.assign({ atualizadoEm: '2027-02-10T11:05:00.000Z', titulo: 'x' }, c, { mensagens: [{ de: 'escritorio', em: '2027-02-10T11:00:00.000Z' }] })]));
      let marcas = 0, avisos = 0;
      const db = { collection: () => ({ doc: () => ({ update: async () => { marcas++; } }) }) };
      const zap = { situacaoDoAvisoDePedidos: () => 'pronto', avisarPedidoDaArea: async () => { avisos++; return 'na fila'; } };
      const volta = em => A.avisarPeloWhatsapp({ db, log: () => {}, chamados, agora: new Date(em), zap });
      await volta('2027-02-10T12:00:00.000Z'); await volta('2027-02-10T12:05:00.000Z');
      igual('60 de uma vez: 10 na primeira hora, os outros sem marca', [marcas, avisos], [10, 10]);
      for (let h = 13; h < 20; h++) await volta('2027-02-10T' + h + ':01:00.000Z');
      igual('e 40 no dia', [marcas, avisos], [40, 40]);
    }
    igual('mexido há mais de 7 dias: não', await roda('pronto', {}, '2026-11-26T11:30:00.000Z'), [[], []]);
  }

console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
process.exitCode = falhas ? 1 : 0;
})();
