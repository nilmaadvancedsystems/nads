// A faxina dos razões do Alterdata só lê o que envelheceu desde a última (30/12/2026). Uso: node teste-razoes-limpos.js
const fs = require('fs'), os = require('os'), path = require('path');
const { limparRazoesAntigos } = require('./alterdata');
let falhas = 0, n = 0; const igual = (m, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU  ' + m + '\n  obtido ' + JSON.stringify(a) + '\n  esperado ' + JSON.stringify(b)); } };
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'razoes-')), marca = path.join(d, 'm', 'razoes.json'), DIA = 864e5, HOJE = Date.parse('2026-12-30T12:00:00Z');
  const dia = k => new Date(HOJE - k * DIA).toISOString();
  const docs = [[20, 'razaoConta', 'pronto'], [9, 'razaoConta', 'pronto'], [6.5, 'razaoConta', 'pronto'], [6.5, 'mensal', 'pronto'], [6.4, 'razaoConta', 'trabalhando'], [1, 'razaoConta', 'pronto']].map(([k, tipo, status], i) => ({ id: 'p' + i, x: { tipo, status, criadoEm: dia(k) } }));
  let lidos = 0;
  const banco = (fs2 = []) => ({ where: (c, op, v) => banco(fs2.concat([[c, op, v]])), select: () => banco(fs2), get: async () => {
    const r = docs.filter(p => fs2.every(([c, op, v]) => op === '==' ? p.x[c] === v : op === '>=' ? p.x[c] >= v : p.x[c] < v)); lidos += r.length;
    return { docs: r.map(p => ({ data: () => p.x, ref: { collection: () => ({ listDocuments: async () => [] }), update: async c => Object.assign(p.x, c) } })) }; } });
  const limpos = () => docs.filter(p => p.x.partesApagadasEm).map(p => p.id), vez = async ms => { lidos = 0; await limparRazoesAntigos(banco(), () => {}, ms, marca); return [lidos, limpos()]; };
  igual('a primeira vez lê todos os razões', await vez(HOJE), [5, ['p0', 'p1']]);
  igual('religou no mesmo dia: não lê nada', await vez(HOJE + 3600e3), [0, ['p0', 'p1']]);
  igual('no outro dia: só os que envelheceram; o que ainda roda fica', await vez(HOJE + DIA), [3, ['p0', 'p1', 'p2']]);
  await vez(HOJE + 2 * DIA); await vez(HOJE + 5 * DIA);
  docs[4].x.status = 'pronto';
  igual('o que ficou dias rodando sai quando termina', (await vez(HOJE + 6 * DIA))[1].filter(p => p !== 'p5'), ['p0', 'p1', 'p2', 'p4']);
  fs.writeFileSync(marca, 'x'); igual('marca estragada: lê tudo de novo', (await vez(HOJE + 9 * DIA))[0], 5);
  // a limpeza cortada no meio (o robô saiu, ou o banco caiu): a próxima ligada não relê
  const marca2 = path.join(d, 'cortada.json'), AGORA = HOJE + 20 * DIA; let consultas = 0;
  const cai = { where: () => cai, select: () => cai, get: async () => { consultas++; throw new Error('saiu no meio'); } }, ligar = ms => limparRazoesAntigos(cai, () => {}, ms, marca2);
  await ligar(AGORA); await ligar(AGORA + 20e3); await ligar(AGORA + 40e3);
  igual('cortada no meio: ligar três vezes seguidas consulta uma só', consultas, 1);
  void limparRazoesAntigos({ where: () => ({ select: () => ({ get: () => new Promise(() => {}) }) }) }, () => {}, AGORA, path.join(d, 'presa.json'));
  igual('a marca já está no disco enquanto a consulta ainda roda', fs.existsSync(path.join(d, 'presa.json')), true);
  const vez2 = async ms => { lidos = 0; await limparRazoesAntigos(banco(), () => {}, ms, marca2); return lidos; };
  docs.forEach(p => { delete p.x.partesApagadasEm; });
  igual('no outro dia ela é refeita inteira, e não pula nenhum', [await vez2(AGORA + DIA), limpos().length], [5, 5]);
  await ligar(AGORA + 2 * DIA);
  igual('cortada depois de uma que terminou: o corte da que terminou continua valendo', JSON.parse(fs.readFileSync(marca2, 'utf8')).corte, new Date(AGORA + DIA - 7 * DIA).toISOString());
  lidos = 0; await limparRazoesAntigos(banco(), () => {}, AGORA + 9 * DIA, d);
  igual('sem conseguir gravar a marca, não lê', lidos, 0);
  fs.rmSync(d, { recursive: true, force: true });
  console.log(falhas ? falhas + ' FALHA(S) em ' + n : 'todos os ' + n + ' passaram (faxina dos razões)'); process.exit(falhas ? 1 : 0);
})();
