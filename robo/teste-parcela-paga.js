// Testes da parcela paga pelo comprovante (parcela-paga.js) e do dia da régua de cobrança (regua-cobranca.js), com um
// banco de mentira em memória e dados inventados (28/12/2026).   node teste-parcela-paga.js
'use strict';
const ppg = require('./parcela-paga');
const rg = require('./regua-cobranca');

let total = 0, falhas = 0;
const igual = (nome, a, b) => { total++; if (JSON.stringify(a) !== JSON.stringify(b)) { falhas++; console.log('FALHOU ', nome, JSON.stringify(a), '≠', JSON.stringify(b)); } };

/** um banco de mentira só com a coleção parcelamentos; devolve os meses marcados de cada um */
function banco(pagas = { '2026-09': {} }) {
  const docs = [{ id: 'p1', d: { clienteId: 'c1', orgao: 'pgfn', parcelas: 10, primeira: '2026-09', valorParcela: 500, aberto: true, status: 'ativo', pagas: JSON.parse(JSON.stringify(pagas)) } }];
  return {
    meses: () => Object.keys(docs[0].d.pagas).sort(),
    marca: m => docs[0].d.pagas[m],
    collection: () => ({
      where: () => ({ get: async () => ({ docs: docs.map(x => ({ id: x.id, data: () => JSON.parse(JSON.stringify(x.d)) })) }) }),
      doc: () => ({ update: async campos => { for (const [k, v] of Object.entries(campos)) if (k.startsWith('pagas.')) docs[0].d.pagas[k.slice(6)] = v; } }),
    }),
  };
}
const comprovante = (mais = '') => 'COMPROVANTE DE PAGAMENTO\nPGFN - Parcelamento\nValor pago R$ 500,00\nData do pagamento: 20/10/2026\n' + mais;
async function manda(db, texto, mensagemId, conteudo = texto) {
  const logs = [];
  await ppg.conferirGuias({ db, FV: null, cliente: { id: 'c1' }, anexos: [{ mimeType: 'application/pdf', filename: 'comprovante.pdf', buffer: Buffer.from(conteudo) }],
    textoDe: async () => texto, dicas: 'comprovante', tipos: [], mensagemId, dataMs: Date.parse('2026-10-21T12:00:00Z'), log: l => logs.push(l) });
  return logs.join(' | ');
}

(async () => {
  // ── o mesmo comprovante reenviado ──
  const db = banco();
  await manda(db, comprovante(), 'm1');
  igual('1º envio: marca a parcela em aberto', db.meses(), ['2026-09', '2026-10']);
  const log = await manda(db, comprovante(), 'm2');
  igual('2º envio do mesmo arquivo: não marca outra', db.meses(), ['2026-09', '2026-10']);
  igual('2º envio: o motivo no log', /já deu baixa na parcela de 2026-10/.test(log), true);

  // o mesmo pagamento em outro arquivo, sem identificação: na dúvida, não marca
  await manda(db, comprovante(), 'm3', 'outro arquivo');
  igual('mesmo valor e dia sem identificação: não marca', db.meses(), ['2026-09', '2026-10']);

  // a marca antiga (sem hash nem autenticação) continua valendo
  const antigo = banco({ '2026-09': { valor: 500, pagoEm: '2026-10-20', arquivo: 'x.pdf' } });
  await manda(antigo, comprovante('Autenticação: AA11.2233.4455'), 'm4');
  igual('marca antiga com o mesmo valor e dia: não marca', antigo.meses(), ['2026-09']);

  // ── duas parcelas pagas no mesmo dia, com autenticações diferentes: as duas marcam ──
  const dois = banco();
  await manda(dois, comprovante('Autenticação: AA11.2233.4455'), 'm1');
  await manda(dois, comprovante('Autenticação: BB99.8877.6655'), 'm1');
  igual('autenticações diferentes: as duas', dois.meses(), ['2026-09', '2026-10', '2026-11']);
  igual('a autenticação fica gravada na marca', dois.marca('2026-10').autenticacao, 'AA1122334455');
  await manda(dois, comprovante('Autenticação: BB99.8877.6655'), 'm9', 'o mesmo pagamento, impresso de novo');
  igual('a mesma autenticação em outro arquivo: não marca', dois.meses().length, 3);

  // parcelas diferentes de mesmo valor pagas em dias diferentes continuam marcando
  const dias = banco();
  await manda(dias, comprovante(), 'm1');
  await manda(dias, comprovante().replace('20/10/2026', '21/10/2026'), 'm2');
  igual('dias diferentes: as duas', dias.meses(), ['2026-09', '2026-10', '2026-11']);

  // o comprovante que diz a parcela marca a dele, mesmo com o mesmo valor e dia
  const num = banco();
  await manda(num, comprovante('Parcela 2/10'), 'm1');
  await manda(num, comprovante('Parcela 3/10'), 'm1');
  igual('com o número da parcela: as duas', num.meses(), ['2026-09', '2026-10', '2026-11']);

  // dois parcelamentos do cliente, mesmo valor e dia: cada um com a sua baixa
  igual('não atrapalha a baixa de outro parcelamento', ppg.jaDeuBaixa([{ pagas: { '2026-10': { valor: 500, pagoEm: '2026-10-20', hash: 'a' } } }], { valor: 500, pagoEm: '2026-10-20' }, { hash: 'b', escolhido: {} }), null);

  // ── o valor não é número de parcela ──
  igual('"VALOR DA PARCELA 1.250,00" não é a parcela 1', ppg.lerGuiaPaga(comprovante('VALOR DA PARCELA 1.250,00')).parcela, null);
  igual('nem "VALOR DA PARCELA 850,00"', ppg.lerGuiaPaga(comprovante('VALOR DA PARCELA 850,00')).parcela, null);
  igual('"Parcela 5." no fim da frase é a 5', ppg.lerGuiaPaga(comprovante('Parcela 5.')).parcela, 5);
  igual('"Parcela 012/060" é a 12 de 60', (g => [g.parcela, g.de])(ppg.lerGuiaPaga(comprovante('Parcela 012/060'))), [12, 60]);

  // ── a régua no dia 28 que caiu no domingo no fim do mês ──
  const as10 = (a, m, d) => new Date(a, m - 1, d, 10, 0);
  igual('28/02/2027 (domingo): não roda', rg.diaDeRodar(as10(2027, 2, 28), [28], '2027-01-28'), false);
  igual('01/03/2027: roda o dia 28 de fevereiro', rg.diaDeRodar(as10(2027, 3, 1), [28], '2027-01-28'), true);
  igual('a competência é a do dia marcado (janeiro)', rg.competenciaAnterior(rg.diaMarcado(as10(2027, 3, 1), [28])), '2027-01');
  igual('já rodou em 01/03: não repete', rg.diaDeRodar(as10(2027, 3, 2), [28], '2027-03-01'), false);
  igual('dia marcado do mês anterior já rodado: não roda', rg.diaDeRodar(as10(2027, 3, 1), [28], '2027-02-28'), false);
  igual('muito depois do dia marcado: não roda', rg.diaDeRodar(as10(2027, 3, 15), [28], '2027-01-28'), false);
  igual('religada depois de meses: não puxa o mês anterior', rg.diaDeRodar(as10(2027, 1, 4), [28], '2026-09-28'), false);
  igual('régua que nunca rodou: não puxa o mês anterior', rg.diaDeRodar(as10(2027, 3, 1), [28], ''), false);
  igual('dia marcado no mês corrente vale primeiro', rg.competenciaAnterior(rg.diaMarcado(as10(2027, 3, 1), [1, 28])), '2027-02');
  // os casos que já valiam
  igual('dia marcado, ainda não rodou: roda', rg.diaDeRodar(as10(2026, 9, 10), [10], ''), true);
  igual('já rodou depois do dia marcado: não roda', rg.diaDeRodar(as10(2026, 9, 10), [10], '2026-09-10'), false);
  igual('antes do primeiro dia da régua: não roda', rg.diaDeRodar(as10(2026, 9, 3), [5, 15], '2026-08-15'), false);

  console.log(falhas ? falhas + ' de ' + total + ' FALHARAM' : 'parcela paga e régua: ' + total + ' testes ok');
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
