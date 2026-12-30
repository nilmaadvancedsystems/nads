// Testes do envio dos boletos de honorários (boletos-financeiro.js). Rode antes de publicar:  node teste-boletos-financeiro.js
// Não acessa o banco nem o Gmail: um banco de mentira em memória e um "enviar" que só anota o que mandaria.
const fs = require('fs');
const path = require('path');
const B = require('./boletos-financeiro');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

// ---------- 1. puras ----------
igual('destinatários: limpa, tira repetido e inválido', B.destinatariosValidos([' A@x.com ', 'a@x.com', 'ruim', '', 'b@y.com.br']), ['a@x.com', 'b@y.com.br']);
igual('destinatários: no máximo 10', B.destinatariosValidos(Array.from({ length: 12 }, (_, i) => 'p' + i + '@x.com')).length, 10);
igual('reais', B.reais(1234.5), 'R$ 1.234,50');
igual('reais: sem valor', B.reais(null), '');
igual('data', B.dataBr('2026-11-28'), '28/11/2026');
igual('mês', B.mesDe('2026-10'), 'outubro de 2026');
igual('anexo', B.nomeDoAnexo('ETA: Comércio / Ltda'), 'Boleto de honorários - ETA Comércio Ltda.pdf');
igual('modelo: campos', B.camposDoModelo({ competencia: '2026-10', valor: 780, vencimento: '2026-11-20' }, 'ETA'),
  { cliente: 'ETA', competencia: '10/2026', mes: 'outubro de 2026', valor: 'R$ 780,00', vencimento: '20/11/2026' });
igual('modelo: sem valor lido', B.camposDoModelo({ competencia: '2026-10', valor: null, vencimento: null }, '').valor, 'indicado no boleto');
igual('freio: 59 na hora passa', B.dentroDoFreio(Array(59).fill(1000), 2000), true);
igual('freio: 60 na hora para', B.dentroDoFreio(Array(60).fill(1000), 2000), false);
igual('freio: os de mais de 1h não contam', B.dentroDoFreio(Array(60).fill(0), 36e5 + 1), true);

const naFila = (para, extra) => Object.assign({ contratoId: 'h7', envio: { status: 'fila', para, porUid: 'u1' } }, extra || {});
const trava = { diretor: true, liberado: false, internos: ['nilmacontabilidade@gmail.com'] };
igual('trava: interno passa', B.motivoParaNaoMandar(naFila(['nilmacontabilidade@gmail.com']), trava), '');
igual('trava: cliente não passa', /ainda não foi liberado.*cliente@empresa\.com/.test(B.motivoParaNaoMandar(naFila(['nilmacontabilidade@gmail.com', 'cliente@empresa.com']), trava)), true);
igual('liberado: cliente passa', B.motivoParaNaoMandar(naFila(['cliente@empresa.com']), Object.assign({}, trava, { liberado: true })), '');
igual('liberado para os clientes (10/11/2026)', B.LIBERADO_PARA_CLIENTES, true);
igual('não Diretor', B.motivoParaNaoMandar(naFila(['nilmacontabilidade@gmail.com']), Object.assign({}, trava, { diretor: false })), 'só o Diretor dispara os boletos');
igual('fora do lote', B.motivoParaNaoMandar(naFila(['nilmacontabilidade@gmail.com'], { fora: true }), trava), 'o boleto foi tirado do lote');
igual('sem cliente', B.motivoParaNaoMandar(naFila(['nilmacontabilidade@gmail.com'], { contratoId: '' }), trava), 'o boleto está sem cliente');
igual('sem e-mail', B.motivoParaNaoMandar(naFila(['ruim']), trava), 'sem e-mail válido para mandar');
igual('já enviado', B.motivoParaNaoMandar({ contratoId: 'h7', envio: { status: 'enviado', para: ['nilmacontabilidade@gmail.com'] } }, trava), 'o boleto não está na fila');

// ---------- 2. o envio, num banco de mentira ----------
function bancoDeMentira(dados) {
  const docs = new Map(Object.entries(dados));
  const aplicar = (id, mudar) => {
    const d = JSON.parse(JSON.stringify(docs.get(id) || {}));
    for (const [k, v] of Object.entries(mudar)) {
      const partes = k.split('.');
      let o = d;
      for (const p of partes.slice(0, -1)) o = o[p] = o[p] || {};
      o[partes[partes.length - 1]] = v;
    }
    docs.set(id, d);
  };
  const ref = id => ({
    id, get: async () => ({ data: () => docs.get(id) }), update: async m => aplicar(id, m),
    collection: sub => ({ get: async () => ({ docs: [...docs.entries()].filter(([k]) => k.startsWith(id + '/' + sub + '/')).map(([k, v]) => ({ id: k.split('/').pop(), get: c => v[c] })) }) }),
  });
  return {
    docs,
    collection: c => ({ doc: id => ref(c + '/' + id),
      where: (campo, _op, valor) => ({ get: async () => { const l = [...docs.entries()].filter(([k, v]) => k.startsWith(c + '/') && v[campo] === valor).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })); return { size: l.length, docs: l, forEach: f => l.forEach(f) }; } }) }),
    runTransaction: async f => f({ get: r => r.get(), update: (r, m) => aplicar(r.id, m) }),
    ref,
  };
}
const pdf = Buffer.from('%PDF-1.4 boleto de teste');
function banco(para, usuario) {
  return bancoDeMentira({
    'financeiroBoletos/b1': { competencia: '2026-10', contratoId: 'h7', valor: 780, vencimento: '2026-11-20', partes: 1, tamanho: pdf.length, destinatarios: para, envio: { status: 'fila', para, porUid: 'u1', em: '2026-11-10T12:00:00Z' } },
    'financeiroBoletos/b1/partes/0': { dados: pdf },
    'financeiroHonorarios/h7': { nome: 'ETA Comércio', codigo: 7 },
    'usuarios/u1': usuario || { nivel: 'diretor' },
  });
}
(async () => {
  const mandados = [];
  const deps = { log: () => {}, caixa: 'nilmacontabilidade@gmail.com', enviar: async d => { mandados.push(d); return 'gmail-1'; } };

  let db = banco(['nilmacontabilidade@gmail.com']);
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  let b = db.docs.get('financeiroBoletos/b1');
  igual('envio interno: enviado', b.envio.status, 'enviado');
  igual('envio interno: gmailId', b.envio.gmailId, 'gmail-1');
  igual('envio interno: um e-mail, para o interno', mandados.map(m => m.para), ['nilmacontabilidade@gmail.com']);
  igual('envio interno: o PDF inteiro no anexo', mandados[0].anexos.map(a => [a.nome, a.mime, a.buffer.equals(pdf)]), [['Boleto de honorários - ETA Comércio.pdf', 'application/pdf', true]]);
  igual('envio interno: assunto', mandados[0].assunto, 'Boleto de honorários · outubro de 2026 · ETA Comércio');
  igual('envio interno: o texto tem o valor e o vencimento', /R\$ 780,00.*20\/11\/2026/.test(mandados[0].corpo), true);
  igual('envio interno: html no desenho com o chip', /Financeiro/.test(mandados[0].html) && /Seu boleto de honorários de outubro chegou/.test(mandados[0].html), true);
  fs.writeFileSync(path.join(require('os').tmpdir(), 'boleto-email.html'), mandados[0].html);

  // de novo: já enviado, nada sai
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  igual('disparo repetido não manda outra vez', mandados.length, 1);

  db = banco(['cliente@empresa.com']);
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  // liberado em 10/11/2026: o e-mail do cliente sai (a trava continua testada acima, pelo motivoParaNaoMandar)
  igual('cliente liberado: enviado', b.envio.status, 'enviado');
  igual('cliente liberado: sai para o cliente', [mandados.length, mandados[1] && mandados[1].para], [2, 'cliente@empresa.com']);

  db = banco(['nilmacontabilidade@gmail.com'], { nivel: 'colaborador', roles: ['admin'] });
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  igual('quem não é Diretor: erro, nada sai', [db.docs.get('financeiroBoletos/b1').envio.erro, mandados.length], ['só o Diretor dispara os boletos', 2]);

  db = banco(['nilmacontabilidade@gmail.com']);
  db.docs.delete('financeiroBoletos/b1/partes/0');
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  igual('PDF que não chegou inteiro: erro, nada sai', [db.docs.get('financeiroBoletos/b1').envio.status, mandados.length], ['erro', 2]);

  db = banco(['nilmacontabilidade@gmail.com']);
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), Object.assign({}, deps, { enviar: async () => { throw new Error('Gmail fora'); } }));
  igual('Gmail falhou: erro com a mensagem', [db.docs.get('financeiroBoletos/b1').envio.status, db.docs.get('financeiroBoletos/b1').envio.erro], ['erro', 'Gmail fora']);

  // ---------- 3. a via escolhida no Disparar (17/12/2026: "opcao de disparar para whatsapp") ----------
  // o whatsapp.js de mentira: anota o pedido; `chave` diz se a chave boletos está ligada (desligada, null como o de verdade)
  const pedidosZap = [];
  let chave = true, semZap = '';
  require.cache[require.resolve('./whatsapp')] = { id: 'whatsapp', filename: require.resolve('./whatsapp'), loaded: true, exports: {
    pedirPeloWhatsapp: async (_db, origem, d) => { if (!chave) return null; if (semZap) return { semEnvio: semZap }; pedidosZap.push([origem, d.clienteId, d.extra]); return { pedido: 'w' + pedidosZap.length, para: '5527999990000', teste: true }; },
  } };
  const comVia = (via, para) => {
    const d = banco(para || ['nilmacontabilidade@gmail.com']);
    d.docs.get('financeiroBoletos/b1').envio.via = via;
    d.docs.get('financeiroHonorarios/h7').clienteId = 'c7';
    return d;
  };
  igual('via: sem e-mail, só pelo WhatsApp passa', B.motivoParaNaoMandar({ contratoId: 'h7', envio: { status: 'fila', para: [], porUid: 'u1', via: 'whatsapp' } }, trava), '');
  igual('via: os dois ainda pedem o e-mail', B.motivoParaNaoMandar({ contratoId: 'h7', envio: { status: 'fila', para: [], porUid: 'u1', via: 'ambos' } }, trava), 'sem e-mail válido para mandar');
  igual('via: a desconhecida vale como a de antes', B.viaDoEnvio({ via: 'sms' }), '');

  const antes = mandados.length;
  db = comVia('email');
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  igual('só e-mail: o e-mail sai e o WhatsApp não', [db.docs.get('financeiroBoletos/b1').envio.status, mandados.length - antes, pedidosZap.length], ['enviado', 1, 0]);

  db = comVia('whatsapp', []);
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  igual('só WhatsApp: nenhum e-mail, o pedido na fila com o boleto', [b.envio.status, mandados.length - antes, pedidosZap.length, pedidosZap[0] && pedidosZap[0][0], pedidosZap[0] && pedidosZap[0][2]],
    ['enviado', 1, 1, 'boletos', { origem: 'boleto', boleto: 'financeiroBoletos/b1' }]);
  igual('só WhatsApp: guarda o número', b.envio.whatsapp, { pedido: 'w1', para: '5527999990000', teste: true });

  db = comVia('ambos');
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  igual('os dois: o e-mail e o WhatsApp', [b.envio.status, mandados.length - antes, pedidosZap.length, b.envio.whatsapp.pedido], ['enviado', 2, 2, 'w2']);

  // 30/12/2026: o contrato criado pela tela só tem o código (clienteId vazio) e dava erro
  const daTela = (contrato, clientes) => {
    const d = comVia('whatsapp', []);
    Object.assign(d.docs.get('financeiroHonorarios/h7'), { clienteId: '' }, contrato);
    for (const [id, c] of Object.entries(clientes || {})) d.docs.set('clientes/' + id, Object.assign({ ativo: true }, c));
    return d;
  };
  const antesDaTela = pedidosZap.length;
  db = daTela({}, { c6: { codigoOrigem: '70' }, c9: { codigoOrigem: '7' } });
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  igual('criado pela tela: acha o cliente pelo código, um pedido só e nenhum e-mail', [b.envio.status, b.envio.erro, pedidosZap.slice(antesDaTela).map(p => p[1]), mandados.length - antes], ['enviado', undefined, ['c9'], 2]);
  igual('dois clientes no mesmo código: o do CNPJ do contrato',
    await B.clienteDoContrato(daTela({}, { c1: { codigoOrigem: '7', documento: '11.222.333/0001-81' }, c2: { codigoOrigem: '7', documento: '44.555.666/0001-99' } }), { codigo: '7', cnpj: '44555666000199' }), { clienteId: 'c2' });
  igual('o clienteId do contrato antigo continua valendo', await B.clienteDoContrato(null, { clienteId: 'c7', codigo: '7' }), { clienteId: 'c7' });
  igual('fora do Entregas: pelo código', await B.clienteDoContrato(daTela({}), { codigo: '7' }), { codigo: '7' });
  db = daTela({ codigo: '' });
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  igual('sem o código: erro com o motivo', db.docs.get('financeiroBoletos/b1').envio.erro, 'não foi pelo WhatsApp: o cliente dos honorários está sem o código do escritório');
  pedidosZap.length = antesDaTela;

  chave = false;
  db = comVia('whatsapp', []);
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  igual('só WhatsApp com a chave desligada: erro, nada sai', [b.envio.status, /desligado/.test(b.envio.erro), mandados.length - antes, pedidosZap.length], ['erro', true, 2, 2]);

  db = comVia('ambos');
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  igual('os dois com a chave desligada: o e-mail sai e o motivo fica', [b.envio.status, /desligado/.test(b.envio.whatsapp.semEnvio), mandados.length - antes], ['enviado', true, 3]);

  chave = true; semZap = '(27) 99999-0000 não tem WhatsApp';
  db = comVia('whatsapp', []);
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  igual('só WhatsApp com número sem WhatsApp: erro com o motivo', db.docs.get('financeiroBoletos/b1').envio.erro, 'não foi pelo WhatsApp: (27) 99999-0000 não tem WhatsApp');

  chave = false; semZap = '';
  db = banco(['nilmacontabilidade@gmail.com']);
  db.docs.get('financeiroHonorarios/h7').clienteId = 'c7';
  await B.mandarUm(db, db.ref('financeiroBoletos/b1'), deps);
  b = db.docs.get('financeiroBoletos/b1');
  igual('sem via (os de antes) e a chave desligada: só o e-mail, sem motivo gravado', [b.envio.status, b.envio.whatsapp, mandados.length - antes], ['enviado', undefined, 4]);

  console.log((total - falhas) + ' de ' + total + ' passaram' + (falhas ? '  <<< ' + falhas + ' FALHARAM' : ''));
  process.exit(falhas ? 1 : 0);
})();
