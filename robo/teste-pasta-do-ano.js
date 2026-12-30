// A pasta do cliente na virada do ano (30/12/2026): os lotes e o "Enviar ao cliente" usam a que já existe pelo código, a empresa
// sem nenhuma ganha a deste ano, e o mapa é o do ano pedido. Drive e banco imitados: node teste-pasta-do-ano.js
const Module = require('module');
process.env.USAR_DRIVE_API = '1';
const linhas = [{ codigo: 9001, razao: 'Empresa Inventada Comércio', doc: '', regime: 'Simples' }, { codigo: 9002, razao: 'Loja: Nova', doc: '', regime: 'Simples' }];
const carregar = Module._load;
Module._load = function (pedido, pai, ...resto) {
  if (pedido === './arquivador-cadastro') return { atualizar: async () => ({}), juntar: () => ({ linhas }) };
  if (/^\.\/(gmail-client|download-attachments|anexos-de-notificacao(\.js)?|painel|ouvinte)$/.test(pedido)) return {};
  try { return carregar.call(this, pedido, pai, ...resto); } catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && !pedido.startsWith('.')) return new Proxy({}, { get: () => () => ({}) });
    throw e;
  }
};
const DA = require('./drive-arquivos.js');
const N = require('./envios-do-nads');
const L = require('./lote-dp');

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}

/** Um Drive em memória. itens: { id: { name, pai } }; entende as buscas por pai, nome e trecho do nome. */
let n = 0;
function driveDeMentira(anos) {
  const itens = [];
  const criar = (name, pai) => { const x = { id: 'd' + (++n), name, pai }; itens.push(x); return x; };
  for (const [ano, pastas] of Object.entries(anos)) { const a = criar(ano, 'root'); pastas.forEach(p => criar(p, a.id)); }
  const caminho = x => { const pai = itens.find(i => i.id === x.pai); return (pai ? caminho(pai) + '/' : '') + x.name; };
  const files = {
    list: async ({ q }) => {
      const pai = /'([^']*)' in parents/.exec(q)[1], nome = (/name = '([^']*)'/.exec(q) || [])[1], trecho = (/name contains '([^']*)'/.exec(q) || [])[1];
      return { data: { files: itens.filter(x => x.pai === pai && (nome === undefined || x.name === nome) && (trecho === undefined || x.name.includes(trecho))) } };
    },
    create: async ({ requestBody }) => ({ data: criar(requestBody.name, requestBody.parents[0]) }),
  };
  return { files, idDe: p => itens.find(x => caminho(x) === p).id, caminhos: () => itens.map(caminho).sort(), clientes: () => itens.map(caminho).filter(c => c.split('/').length === 2).sort() };
}
/** driveIndice de mentira: { raiz: {...}, 'raiz-2026': {...} } */
const banco = docs => ({ collection: () => ({ doc: id => ({ get: async () => ({ data: () => docs[id] }) }) }) });
const erroDe = async p => { try { await p; return ''; } catch (e) { return e.message; } };

(async () => {
  // ---------- 1. a gravação dos lotes ----------
  const d1 = driveDeMentira({ 2027: ['9001 - Empresa Inventada', '90010 - OUTRA', '9003 - UMA', '9003 - DUAS'] });
  const p = await DA.garantirCaminhoDoCliente(d1, ['2027', '9001 - EMPRESA INVENTADA', 'FISCAL', '01. DAS']);
  igual('lote: usa a pasta do código, mesmo com outro nome', [p.caminho.join('/'), d1.clientes()], ['2027/9001 - Empresa Inventada/FISCAL/01. DAS', ['2027/9001 - Empresa Inventada', '2027/90010 - OUTRA', '2027/9003 - DUAS', '2027/9003 - UMA']]);
  const [a, b] = await Promise.all(['A', 'B'].map(x => DA.garantirCaminhoDoCliente(d1, ['2027', '900 - NOVA', x])));
  igual('lote: sem pasta, nasce uma só, mesmo com dois arquivos juntos (e o 900 não casa com o 9001)', [d1.clientes().filter(c => c.startsWith('2027/900 -')), a.caminho[1], b.caminho[1]], [['2027/900 - NOVA'], '900 - NOVA', '900 - NOVA']);
  igual('lote: com duas pastas do código e nenhuma com o nome pedido, não escolhe', /mais de uma pasta no Drive de 2027/.test(await erroDe(DA.garantirCaminhoDoCliente(d1, ['2027', '9003 - TRÊS']))), true);
  igual('lote: com duas, a do nome pedido vale', (await DA.garantirCaminhoDoCliente(d1, ['2027', '9003 - DUAS'])).caminho[1], '9003 - DUAS');
  const d1b = driveDeMentira({});
  await DA.garantirCaminhoDoCliente(d1b, ['OUTRA PASTA', 'banco']);
  igual('o caminho que não é de cliente continua pelo nome', d1b.caminhos(), ['OUTRA PASTA', 'OUTRA PASTA/banco']);

  // ---------- 2. o mapa do ano ----------
  const m26 = { pastaNome: '2026', clientes: [{ codigo: 9001, id: 'v26', nomePasta: '9001 - EMPRESA INVENTADA' }] };
  const m27 = { pastaNome: '2027', clientes: [{ codigo: 9001, id: 'v27', nomePasta: '9001 - Empresa Inventada' }] };
  const nomeEm = async (docs, ano) => ((await N.mapaDoAno(banco(docs), ano)).clientes || []).map(c => c.id);
  igual('o mapa do ano, em qualquer dos dois documentos', [
    await nomeEm({ raiz: m26, 'raiz-2027': m27 }, 2026), await nomeEm({ raiz: m26, 'raiz-2027': m27 }, 2027),
    await nomeEm({ raiz: m27, 'raiz-2026': m26 }, 2026), await nomeEm({ raiz: m27, 'raiz-2026': m26 }, '2027'),
    await nomeEm({ raiz: m26 }, 2027), await nomeEm({ raiz: { clientes: m26.clientes } }, 2027)], [['v26'], ['v27'], ['v26'], ['v27'], [], ['v26']]);

  // o cadastro dos lotes: cada ano com as pastas dele, mesmo com o ano novo no documento raiz
  const ctx = await L.contextoDoArquivador(banco({ raiz: m27, 'raiz-2026': m26 }));
  igual('lotes: a pasta de 2026 vem do mapa de 2026', [ctx.pastaDoCliente(9001, '2026'), ctx.cadastro.pastas.get(9001), ctx.pastaDoCliente(9002, '2026')], ['9001 - EMPRESA INVENTADA', '9001 - EMPRESA INVENTADA', '']);

  // ---------- 3. o arquivo para o cliente ----------
  const mandar = (docs, drive, codigo, ano = 2027) => N.gravarParaOCliente(banco(docs), drive, { codigo }, { nome: 'Aviso.pdf', buffer: Buffer.from('x') }, 'fiscal', false, ano);
  const d3 = driveDeMentira({ 2026: ['9001 - EMPRESA INVENTADA'], 2027: [] });
  const soEm26 = { raiz: { pastaNome: '2027', clientes: [] }, 'raiz-2026': { pastaNome: '2026', clientes: [{ codigo: 9001, id: d3.idDe('2026/9001 - EMPRESA INVENTADA'), nomePasta: '9001 - EMPRESA INVENTADA' }] } };
  igual('o ano é o da pasta onde ficou', (await mandar(soEm26, d3, '9001')).anoDaPasta, 2026);
  igual('só com a pasta do ano anterior, vai para ela', d3.caminhos().filter(c => c.endsWith('.pdf')), ['2026/9001 - EMPRESA INVENTADA/ÁREA DO CLIENTE/DO ESCRITÓRIO/FISCAL/Aviso.pdf']);
  const d4 = driveDeMentira({ 2026: [], 2027: ['9002 - NOVA'] });
  const soEm27 = { raiz: { pastaNome: '2026', clientes: [] }, 'raiz-2027': { pastaNome: '2027', clientes: [{ codigo: 9002, id: d4.idDe('2027/9002 - NOVA'), nomePasta: '9002 - NOVA' }] } };
  igual('empresa nova, só no ano novo', (({ pasta, anoDaPasta }) => [pasta, anoDaPasta])(await mandar(soEm27, d4, '9002')), ['9002 - NOVA/ÁREA DO CLIENTE/DO ESCRITÓRIO/FISCAL', 2027]);
  // (o drive-arquivos lembra as pastas dos anos: cada Drive de mentira daqui tem o ano dele)
  const vazio = { raiz: { pastaNome: '2026', clientes: [] } };
  const d5 = driveDeMentira({ 2030: ['9001 - NOME DE ANTES'], 2031: ['9002 - JÁ NO DRIVE'] });
  igual('o mapa atrasado: a pasta do Drive vale, e a nova leva o nome do ano anterior', [(await mandar(vazio, d5, '9002', 2031)).pasta.split('/')[0], (await mandar(vazio, d5, '9001', 2031)).pasta.split('/')[0], d5.clientes()],
    ['9002 - JÁ NO DRIVE', '9001 - NOME DE ANTES', ['2030/9001 - NOME DE ANTES', '2031/9001 - NOME DE ANTES', '2031/9002 - JÁ NO DRIVE']]);
  const d6 = driveDeMentira({ 2041: [] });
  const r = await mandar(vazio, d6, '9002', 2041);
  igual('sem pasta nenhuma: nasce com o nome do arquivador', [d6.clientes(), r.cliente], [['2041/9002 - Loja Nova'], 'Loja Nova']);
  igual('sem pasta e sem cadastro: erro definitivo', /não tem pasta/.test(await erroDe(mandar(vazio, d6, '9009', 2041))), true);
  igual('sem o código: erro definitivo', /sem a empresa/.test(await erroDe(mandar(vazio, d6, '', 2041))), true);

  // ---------- o que a equipe anexa no WhatsApp: de janeiro a março o mapa ainda é o do ano anterior ----------
  const este = new Date().getFullYear(), antes = String(este - 1);
  const dw = driveDeMentira({ [antes]: ['9001 - EMPRESA INVENTADA', '9002 - NOVA'], [este]: ['9001 - EMPRESA INVENTADA'] });
  const cliente = (ano, codigo, nome) => ({ codigo, id: dw.idDe(ano + '/' + nome), nomePasta: nome });
  const janeiro = banco({ raiz: { pastaNome: antes, clientes: [cliente(antes, 9001, '9001 - EMPRESA INVENTADA'), cliente(antes, 9002, '9002 - NOVA')] },
    ['raiz-' + este]: { pastaNome: String(este), clientes: [cliente(este, 9001, '9001 - EMPRESA INVENTADA')] } });
  for (const cod of ['9001', '9002']) await N.guardarEnviadoPeloWhatsApp(janeiro, dw, cod, { nome: 'Foto.pdf', buffer: Buffer.from('x') });
  igual('o anexo do WhatsApp vai para a pasta deste ano e, sem ela, para a do anterior', dw.caminhos().filter(c => c.endsWith('.pdf')),
    [antes + '/9002 - NOVA/WHATSAPP/ENVIADOS/Foto.pdf', este + '/9001 - EMPRESA INVENTADA/WHATSAPP/ENVIADOS/Foto.pdf']);

  // ---------- 4. o que a pessoa muda na revisão do lote do DP: a pasta do ano escolhido ----------
  const vai = L.doArquivo({ nome: 'x.pdf', leitura: { cliente: 9001, tipo: 'FOLHA', competencia: '2026-12' }, escolha: { cliente: 9001, tipo: 'FOLHA', competencia: '2027-01' } }, (c, ano) => c + ' - DE ' + ano);
  igual('a competência mudada procura a pasta do ano dela', vai.destino.slice(0, 2), ['2027', '9001 - DE 2027']);

  console.log(falhas ? falhas + ' de ' + total + ' testes FALHARAM' : total + ' testes, todos passaram');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error('FALHOU:', e); process.exit(1); });
