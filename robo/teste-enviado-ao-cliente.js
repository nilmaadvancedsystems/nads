// Testes do que foi por e-mail ou WhatsApp na Área do Cliente (28/12/2026). Rode antes de publicar:
//   node teste-enviado-ao-cliente.js
// Não acessa o banco, o Gmail nem o Drive: um banco de mentira em memória.
const Module = require('module');
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const E = require('./enviado-ao-cliente');
const { enviadosNaArea } = require('./download-attachments');
const { montarMensagem } = require('./mensagem-gmail');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
function banco(links) {
  const docs = new Map();
  const colecao = base => ({
    doc: id => { const c = base + '/' + id; return { get: async () => ({ exists: docs.has(c), data: () => docs.get(c) }), set: async d => { docs.set(c, d); }, collection: n => colecao(c + '/' + n) }; },
    get: async () => ({ docs: [] }),
  });
  for (const [codigo, tokens] of Object.entries(links)) docs.set('areasClientePorEmpresa/' + codigo, { tokens });
  return { docs, collection: colecao, dos: token => [...docs.entries()].filter(([k]) => k.startsWith('areasCliente/' + token + '/')).map(([k, v]) => [k.split('/').slice(2).join('/'), v]) };
}
const pdf = t => Buffer.from('%PDF-' + t);
const EM = '2026-12-28T12:00:00.000Z';
const semGuia = { lerGuia: async () => null, lerTexto: async (n, b) => String(b) };

(async () => {
  // a empresa certa
  const A = { codigo: '10', cnpj: '26.124.295/0001-00' }, B = { codigo: '11', cnpj: '26124295000282' };
  igual('uma empresa só', E.empresaCerta([A, A], ''), A);
  igual('nenhuma', E.empresaCerta([], ''), null);
  igual('duas, o CNPJ decide', E.empresaCerta([A, B], 'CNPJ 26.124.295/0002-82 fim'), B);
  igual('duas, sem CNPJ', E.empresaCerta([A, B], 'nada'), null);
  igual('duas, os dois CNPJs', E.empresaCerta([A, B], '26124295000100 e 26.124.295/0002-82'), null);
  igual('o CNPJ dentro de um número maior não vale', E.empresaCerta([A, B], '99926124295000100123'), null);
  igual('sem código não vale', E.empresaCerta([{ codigo: '' }], ''), null);
  const L = { codigo: '12', cnpj: '12.ABC.345/01DE-35' };
  igual('duas, o CNPJ com letras decide', [E.empresaCerta([A, L], 'CNPJ 12.ABC.345/01DE-35 fim'), E.empresaCerta([A, L], '12ABC34501DE35')], [L, L]);
  igual('com letras e de número: dois, não vai', E.empresaCerta([A, L], '12ABC34501DE35 e 26124295000100'), null);
  igual('documento sim, foto e áudio não', ['a.pdf', 'b.XLSX', 'c.jpg', 'image001.png', 'd.ogg', 'e.mp4', ''].map(E.ehDocumento), [true, true, false, false, false, false, false]);

  // grava o documento e os pedaços; o mesmo arquivo de novo é um só
  let db = banco({ 10: ['t1', 't2'], 11: ['t3'] });
  let r = await E.publicarEnviado(db, { empresas: [A], arquivos: [{ nome: 'Contrato.pdf', buffer: pdf('x') }], area: 'fiscal', em: EM }, () => {}, semGuia);
  const id = E.idDoEnviado('10', pdf('x'));
  igual('publicou', r, { publicados: 1, fora: [] });
  igual('o documento', db.docs.get('areasCliente/t1/documentos/' + id), { tipo: 'enviado', id, nome: 'Contrato.pdf', area: 'fiscal', enviadoEm: EM, tamanho: 6, partes: 1 });
  igual('o pedaço', db.docs.get('areasCliente/t1/documentos/' + id + '~0'), { base64: pdf('x').toString('base64'), n: 0, total: 1, de: id });
  igual('nos dois links', db.dos('t2').length, 2);
  igual('a outra empresa não recebe', db.dos('t3').length, 0);
  await E.publicarEnviado(db, { empresas: [A], arquivos: [{ nome: 'Outro nome.pdf', buffer: pdf('x') }], area: 'contabil', em: '2026-12-29T00:00:00.000Z' }, () => {}, semGuia);
  igual('o mesmo arquivo de novo não duplica nem muda', [db.dos('t1').length, db.docs.get('areasCliente/t1/documentos/' + id).enviadoEm], [2, EM]);

  // na dúvida, não vai
  db = banco({ 10: ['t1'], 11: ['t3'] });
  r = await E.publicarEnviado(db, { empresas: [A, B], arquivos: [{ nome: 'a.pdf', buffer: pdf('sem nada') }, { nome: 'b.pdf', buffer: pdf(' 26.124.295/0002-82 ') }], area: 'dp', em: EM }, () => {}, semGuia);
  igual('a dúvida fica fora, a certa vai', [r.publicados, r.fora.length, db.dos('t1').length, db.dos('t3').length], [1, 1, 0, 2]);
  r = await E.publicarEnviado(db, { empresas: [{ codigo: '99' }], arquivos: [{ nome: 'a.pdf', buffer: pdf('y') }], area: 'dp', em: EM }, () => {}, semGuia);
  igual('sem Área, nada', r, { publicados: 0, fora: [] });
  r = await E.publicarEnviado(db, { empresas: [A], arquivos: [{ nome: 'g.pdf', buffer: Buffer.alloc(E.MAIOR + 1) }], area: 'dp', em: EM }, () => {}, semGuia);
  igual('grande demais fica fora', [r.publicados, r.fora.length], [0, 1]);

  // a guia lida vai para Guias, não para Documentos
  db = banco({ 10: ['t1'] });
  await E.publicarEnviado(db, { empresas: [A], arquivos: [{ nome: 'das.pdf', buffer: pdf('das') }], area: 'fiscal', em: EM }, () => {}, { ...semGuia, lerGuia: async () => ({ tipo: 'DAS', competencia: '2026-11', vencimento: '20/12/2026', valor: 10, codigo: '10' }) });
  igual('a guia em guias', db.dos('t1').map(([k]) => k).sort(), ['guias/das-2026-11-10', 'guias/das-2026-11-10/pdf/0']);
  // erro no banco não vira exceção
  r = await E.publicarEnviado({ collection: () => { throw new Error('caiu'); } }, { empresas: [A], arquivos: [{ nome: 'a.pdf', buffer: pdf('z') }] }, () => {}, semGuia);
  igual('o erro não derruba', r, { publicados: 0, fora: ['a.pdf: caiu'] });

  // os Enviados do Gmail
  const porEmail = new Map([['dono@x.com', [{ id: 'a', codigoOrigem: '10', documento: A.cnpj }]]]);
  const msg = (id, para, extra, nome) => ({ id, internalDate: String(Date.parse(EM)), payload: { headers: [{ name: 'To', value: para }, ...(extra || [])], parts: [{ filename: nome || 'doc.pdf', mimeType: 'application/pdf', body: { attachmentId: 'x', size: 5 } }] } });
  const pedidos = [];
  await enviadosNaArea(null, [
    msg('1', 'Dono <dono@x.com>'), msg('2', 'dono@x.com', [{ name: E.CABECALHO_DO_ROBO, value: '1' }]), msg('3', 'socio@x.com'), msg('4', 'dono@x.com', [], 'foto.jpg'),
  ], porEmail, async () => pdf('m'), 'fiscal', async (db0, p) => { pedidos.push(p); });
  igual('só o mandado à mão, ao e-mail do cadastro, com documento', pedidos.map(p => [p.empresas, p.arquivos.map(a => a.nome), p.area, p.em]), [[[{ codigo: '10', cnpj: A.cnpj }], ['doc.pdf'], 'fiscal', EM]]);
  const cru = Buffer.from(montarMensagem({ de: 'a@b.c', para: 'd@e.f', assunto: 'x', corpo: 'y', cabecalhos: [E.CABECALHO_DO_ROBO + ': 1'] }), 'base64url').toString();
  igual('a marca do robô sai no e-mail', cru.includes('\r\nX-Nilma-Robo: 1\r\n') || cru.includes('\nX-Nilma-Robo: 1\n'), true);

  // os retroativos de uma empresa só (area-retroativo.js)
  {
    const RT = require('./area-retroativo');
    db = banco({ 309: ['f'], 292: ['irma'] });
    const F = { codigo: '309', cnpj: '26.124.295/0001-00' }, I = { codigo: '292', cnpj: '11.222.333/0001-44' };
    const conta = { publicados: 0, repetidos: 0, fora: [], nomes: [] };
    const tem = { tamanhos: new Set([777]), guias: new Set(['das-2026-05-309']) };
    const guia = m => ({ tipo: 'DAS', competencia: m, vencimento: '20/06/2026', valor: 10, codigo: '309' });
    const pub = RT.publicadorDoPedido('309', tem, conta, false, { pausa: 0, lerTexto: async (n, b) => String(b), lerGuia: async (d, n) => (n === 'das5.pdf' ? guia('2026-05') : n === 'das4.pdf' ? guia('2026-04') : null) });
    const cj = ' 26.124.295/0001-00 ';
    await pub(db, { empresas: [F, I], area: 'fiscal', em: '2026-03-01T00:00:00.000Z', arquivos: [
      { nome: 'balanço.pdf', buffer: pdf('a' + cj) }, { nome: 'balanço 2.pdf', buffer: pdf('a' + cj) }, 
      { nome: 'mesmo tamanho.pdf', buffer: Buffer.alloc(777) }, { nome: 'Boleto de honorários.pdf', buffer: pdf('ccc' + cj) },
      { nome: 'das5.pdf', buffer: pdf('dddd' + cj) }, { nome: 'das4.pdf', buffer: pdf('eeeee' + cj) },
      { nome: 'da irmã.pdf', buffer: pdf('ffffff 11.222.333/0001-44 ') }, { nome: 'sem cnpj.pdf', buffer: pdf('ggggggg') },
    ] }, () => {});
    igual('publica só o da 309 que falta', conta.nomes, ['balanço.pdf', 'das4.pdf']);
    igual('o repetido e o de honorários ficam', conta.repetidos, 4);
    igual('o antigo não conta como novo', db.dos('f').filter(([, v]) => v.tipo).map(([, v]) => [v.antigo, v.doCliente]), [[true, undefined], [true, undefined]]);
    igual('o da irmã e o sem CNPJ ficam fora', conta.fora, ['da irmã.pdf: é da 292', 'sem cnpj.pdf: não dá para saber de qual empresa é']);
    igual('a guia antiga vai para Documentos, nunca para Guias', [db.dos('f').filter(([k]) => k.startsWith('guias/')).length, db.dos('irma').length], [0, 0]);
    igual('com a data do envio', db.dos('f').filter(([, v]) => v.tipo).map(([, v]) => v.enviadoEm.slice(0, 10)), ['2026-03-01', '2026-03-01']);
    // o DAE de outro valor no mesmo mês é outra guia (30/12/2026); o mesmo valor é a mesma
    {
      const dae = valor => ({ tipo: 'DAE', competencia: '2026-05', vencimento: '20/06/2026', valor, codigo: '309' });
      const c = { publicados: 0, repetidos: 0, fora: [], nomes: [] };
      const daes = RT.publicadorDoPedido('309', { tamanhos: new Set(), guias: new Set(['dae-2026-05-309|10.00']) }, c, false, { pausa: 0, lerTexto: async (n, b) => String(b), lerGuia: async (d, n) => dae(n === 'icms.pdf' ? 10 : 20) });
      await daes(banco({ 309: ['g'] }), { empresas: [F], area: 'fiscal', em: EM, arquivos: [{ nome: 'icms.pdf', buffer: pdf('jj' + cj) }, { nome: 'st.pdf', buffer: pdf('kkk' + cj) }] }, () => {});
      igual('retroativo: só o DAE que falta', [c.nomes, c.repetidos], [['st.pdf'], 1]);
    }
    // o que a empresa mandou: a foto vale, vai marcado como dela
    const conta2 = { publicados: 0, repetidos: 0, fora: [], nomes: [] };
    await RT.publicadorDoPedido('309', tem, conta2, true, { pausa: 0, lerTexto: async (n, b) => String(b) })(db, { empresas: [F], area: 'contabil', em: EM, arquivos: [{ nome: 'foto.jpg', buffer: pdf('hhhhhhhhh') }, { nome: 'boleto luz.pdf', buffer: pdf('iiiiiiiiiiiii') }] }, () => {});
    igual('o mandado por eles', [conta2.nomes, db.dos('f').filter(([, v]) => v.doCliente).length], [['foto.jpg', 'boleto luz.pdf'], 2]);
    igual('a foto pequena, o XML e o áudio não', [['a.jpg', 200000], ['b.jpg', 9000], ['c.pdf', 10], ['d.xml', 10], ['e.ogg', 999999]].map(([filename, tamanho]) => RT.aceitaDoCliente({ filename, tamanho })), [true, false, true, false, false]);
    // o Gmail: só procura os e-mails da 309
    const buscas = [];
    const gmail = { users: { messages: { list: async o => { buscas.push(o.q); return { data: { messages: [{ id: 'm1' }] } }; }, get: async () => ({ data: msg('m1', 'dono@fito.com') }), attachments: { get: async () => ({ data: { data: pdf('x').toString('base64') } }) } } } };
    const clientes = { forEach: f => [{ codigoOrigem: 309, email: 'dono@fito.com', documento: F.cnpj }, { codigoOrigem: 58, email: 'x@y.com' }].forEach((c, i) => f({ id: 'c' + i, data: () => c })) };
    const vindos = [];
    igual('um e-mail visto', await RT.doGmail(null, gmail, 'fiscal', { codigo: '309', desde: '2026-01-01' }, clientes, async (d, p) => { vindos.push([p.empresas[0].codigo, p.arquivos[0].nome]); }, f => f()), 1);
    igual('a busca', buscas, ['in:sent has:attachment after:2026/01/01 {to:dono@fito.com cc:dono@fito.com bcc:dono@fito.com}']);
    igual('o anexo com a empresa', vindos, [['309', 'doc.pdf']]);
    gmail.users.messages.get = async () => ({ data: { id: 'm2', internalDate: '1', payload: { headers: [{ name: 'From', value: 'Dono <dono@fito.com>' }, { name: 'To', value: 'x@y.com' }], parts: [{ filename: 'extrato.pdf', body: { attachmentId: 'x', size: 5 } }] } } });
    await RT.doGmail(null, gmail, 'robo', { codigo: '309', desde: '2026-01-01' }, clientes, async (d, p) => { vindos.push([p.empresas.map(e => e.codigo).join(), p.arquivos[0].nome]); }, f => f(), true);
    // pelo domínio: o nome no assunto separa a 309 da irmã; sem nome, vão as duas e o CNPJ decide
    const duas = [{ id: 'a', data: () => ({ codigoOrigem: '309', nome: 'FITO ALIMENTOS LTDA', email: 'contato@fito.com', documento: '26124295000100' }) },
      { id: 'b', data: () => ({ codigoOrigem: '292', nome: 'FITO INDUSTRIA E COMERCIO DE ALIMENTOS LTDA', nomeFantasia: 'FITO ALIMENTOS', documento: '11111111000111' }) }];
    const deQuem = async (assunto, snippet = '') => {
      const saiu = [];
      const g = { users: { messages: { list: async ({ q }) => { deQuem.q = q; return { data: { messages: [{ id: 'm' }] } }; }, get: async () => ({ data: { id: 'm', internalDate: '1', snippet, payload: { headers: [{ name: 'From', value: 'x@fito.com' }, { name: 'Subject', value: assunto }], parts: [{ filename: 'a.rar', body: { attachmentId: 'x', size: 5 } }] } } }), attachments: { get: async () => ({ data: { data: 'AAAA' } }) } } } };
      await RT.doGmail(null, g, 'robo', { codigo: '309', desde: '2026-01-01', dominio: 'fito.com' }, duas, async (d, p) => { saiu.push(p.empresas.map(e => e.codigo).join()); }, f => f(), true);
      return saiu.join('|');
    };
    igual('pelo domínio, a empresa do assunto', [await deQuem('Arquivos 10/2026 - Fito Alimentos LTDA'), await deQuem('Arquivos 10/2026 - Fito Indústria e Comércio de Alimentos LTDA'), await deQuem('Arquivos 07/2026', 'Segue da Fito Alimentos LTDA'), await deQuem('Checklist Mensal')], ['309', '292', '309', '309,292']);
    igual('a busca pelo domínio', deQuem.q, '-in:sent has:attachment after:2026/01/01 from:fito.com');
    igual('os recebidos: pelo remetente', [buscas[1], vindos[1]], ['-in:sent has:attachment after:2026/01/01 from:dono@fito.com', ['309', 'extrato.pdf']]);
  }

  console.log(falhas ? falhas + ' de ' + total + ' falharam' : 'ok: ' + total + ' testes');
  process.exit(falhas ? 1 : 0);
})();
