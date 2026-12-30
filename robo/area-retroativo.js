// Os documentos antigos de UMA empresa na Área do Cliente (28/12/2026, o dono: "tem como puxar documentos retroativos so da
// fito 309?" e "pode puxar tudo que e util no gmail, incluido enviado por eles, e por nos"). Roda uma vez, na nuvem, para cada
// pedido da lista: os anexos dos e-mails que o escritório mandou e dos que a empresa mandou (as três caixas), desde a data. A
// marca em robo/areaRetroativo não deixa repetir.
//
// Diferente do envio de hoje (enviado-ao-cliente.js):
//   - só a empresa do pedido: o que for (ou puder ser) da empresa irmã não entra;
//   - a guia antiga vai para Documentos, nunca para Guias (apareceria como vencida, a pagar); a que já está em Guias, não vai;
//   - o que já está na Área (o mesmo tamanho) e o boleto e a nota de honorários não vão de novo;
//   - o que a empresa mandou leva doCliente (a tela põe em "Enviados por você"); tudo leva antigo (não conta como novo).
const E = require('./enviado-ao-cliente');

// dominio: a equipe da FITO escreve de fiscal@, financeiro@ e marcos@, e o cadastro só tem contato@ (a primeira busca, de
// 28/12/2026, achou 7 e-mails); no domínio há duas empresas, e o nome no assunto (ou o CNPJ no PDF) diz de qual é
// 30/12/2026 ("Deixa esses ja disponiveis, puxa tudo o que der"; "vera reflorestamento tbm"): a 292, a 237 e a 417. As duas últimas
// têm e-mail comum (Gmail, Outlook), então valem só os endereços do cadastro, nunca o domínio
const PEDIDOS = [
  { id: 'fito-309-2026-dominio', codigo: '309', desde: '2026-01-01', dominio: 'fitoalimentos.ind.br' },
  { id: 'fito-292-2026-dominio', codigo: '292', desde: '2026-01-01', dominio: 'fitoalimentos.ind.br' },
  { id: 'berizal-237-2026', codigo: '237', desde: '2026-01-01' },
  { id: 'vera-417-2026', codigo: '417', desde: '2026-01-01' },
];
const JA_TEM_LUGAR = /boleto|^fatura_|honor[aá]rio|^nfs-?e\b|danfs-?e/i;
// a foto de papel que o cliente mandou vale; a imagem pequena é logo ou assinatura
const FOTO = /\.(jpe?g|png)$/i;
const MENOR_FOTO = 100 * 1024;
const aceitaDoCliente = a => !/\.(xml|txt)$/i.test(a.filename) && (E.ehDocumento(a.filename) || (FOTO.test(a.filename) && a.tamanho >= MENOR_FOTO));
// cada arquivo é lido pelo cliente toda vez que a Área abre: um teto, e o que passar fica anotado
const MAX_ARQUIVOS = 500;
// o freio do banco do robô é por 10 minutos: devagar
const PAUSA_MS = 700;
const dormir = ms => new Promise(ok => setTimeout(ok, ms));
const ESPERA_MS = 3 * 60 * 1000;
const MAX_TENTATIVAS = 5;

/** A guia no que a Área já tem: pelo id; no DAE e no DAM, também o valor (30/12/2026: os de valores diferentes são guias diferentes). */
function chaveDaGuia(g) {
  const id = require('./envios-do-nads').idDaGuiaDoCliente(g);
  return g.tipo === 'DAE' || g.tipo === 'DAM' ? id + '|' + Number(g.valor).toFixed(2) : id;
}

/** O que já está na Área da empresa: { tamanhos, guias, links }. */
async function oQueJaTem(db, codigo) {
  const N = require('./envios-do-nads');
  const r = { tamanhos: new Set(), guias: new Set(), links: 0 };
  for (const token of await N.tokensDaEmpresa(db, codigo)) {
    r.links++;
    const area = db.collection('areasCliente').doc(token);
    for (const tipo of ['dp', 'escritorio', 'certidao']) {
      (await area.collection('documentos').where('tipo', '==', tipo).select('tamanho').get()).docs.forEach(d => {
        r.tamanhos.add(Number(d.get('tamanho')) || 0);
      });
    }
    (await area.collection('guias').select('tipo', 'competencia', 'valor').get()).docs.forEach(d => {
      const doisNoMes = /^(?:dae|dam)-(?:\d+-)?\d{4}-\d{2}-(\d+)$/.exec(d.id);
      r.guias.add(doisNoMes ? chaveDaGuia({ tipo: d.get('tipo'), competencia: d.get('competencia'), valor: d.get('valor'), codigo: doisNoMes[1] }) : d.id);
    });
  }
  return r;
}

/**
 * O publicar de um envio antigo: só a empresa do pedido, sem repetir o que a Área já tem. conta: { publicados, repetidos, fora,
 * nomes }. doCliente: foi a empresa que mandou.
 */
function publicadorDoPedido(codigo, tem, conta, doCliente, partes = {}) {
  const N = require('./envios-do-nads');
  const lerGuia = partes.lerGuia || N.guiaDoArquivoParaOCliente;
  return async (db, p, log) => {
    for (const a of p.arquivos || []) {
      const nome = String(a.nome || '').trim();
      if ((!doCliente && JA_TEM_LUGAR.test(nome)) || tem.tamanhos.has(a.buffer.length)) { conta.repetidos++; continue; }
      if (conta.publicados >= MAX_ARQUIVOS) { conta.fora.push(nome + ': passou de ' + MAX_ARQUIVOS); continue; }
      const guia = !doCliente && /\.pdf$/i.test(nome) ? await Promise.resolve(lerGuia(db, nome, a.buffer, codigo)).catch(() => null) : null;
      if (guia && tem.guias.has(chaveDaGuia(guia))) { conta.repetidos++; continue; }
      const r = await E.publicarEnviado(db, Object.assign({}, p, { arquivos: [a] }), log, { so: codigo, lerGuia: async () => null, aceita: () => true,
        extra: doCliente ? { antigo: true, doCliente: true } : { antigo: true }, ...(partes.lerTexto ? { lerTexto: partes.lerTexto } : {}) });
      conta.publicados += r.publicados;
      conta.fora.push(...r.fora);
      if (r.publicados) conta.nomes.push(nome); else if (!r.fora.length) conta.repetidos++;
      await dormir(partes.pausa ?? PAUSA_MS);
    }
  };
}

/** Os e-mails trocados com as pessoas da empresa, de uma caixa, um de cada vez. recebidos: os que elas mandaram. */
async function doGmail(db, gmail, caixa, pedido, clientes, publicar, comRetentativa, recebidos) {
  const B = require('./download-attachments');
  const { porEmail } = B.montarIndices(clientes);
  const doPedido = c => String(c.codigoOrigem || '').trim() === pedido.codigo;
  let porAssunto = null;
  if (pedido.dominio) {
    // as empresas possíveis: as do domínio e as de mesmo primeiro nome (a irmã pode não ter e-mail no cadastro)
    const todos = [];
    clientes.forEach(d => todos.push(Object.assign({ id: d.id }, d.data())));
    const primeiro = c => String(c.nome || '').trim().toUpperCase().split(/\s+/)[0];
    const alvo = todos.find(doPedido);
    if (!alvo) throw new Error('a empresa ' + pedido.codigo + ' não está no cadastro');
    const possiveis = todos.filter(c => primeiro(c) === primeiro(alvo) || [c.email].concat(c.emails || []).some(e => String(e || '').trim().toLowerCase().endsWith('@' + pedido.dominio)));
    porAssunto = (m, assunto) => {
      const certa = B.desempatarPorNome(possiveis, assunto) || B.desempatarPorNome(possiveis, assunto + ' ' + (m.snippet || ''));
      return certa ? [certa] : possiveis.length > 1 ? possiveis : [];   // sem o nome, só o CNPJ no PDF decide
    };
  }
  const enderecos = pedido.dominio ? [pedido.dominio] : [...porEmail].filter(([, cs]) => cs.some(doPedido)).map(([e]) => e);
  let vistos = 0;
  for (const e of enderecos) {
    let pageToken;
    do {
      const q = (recebidos ? '-in:sent' : 'in:sent') + ' has:attachment after:' + pedido.desde.replace(/-/g, '/') + (recebidos ? ' from:' + e : ' {to:' + e + ' cc:' + e + ' bcc:' + e + '}');
      const r = (await comRetentativa(() => gmail.users.messages.list({ userId: 'me', q, maxResults: 100, pageToken }))).data;
      for (const { id } of r.messages || []) {
        const m = (await comRetentativa(() => gmail.users.messages.get({ userId: 'me', id, format: 'full' }))).data;
        vistos++;
        await B.enviadosNaArea(db, [m], porEmail, async (mensagemId, anexo) => Buffer.from((await comRetentativa(() => gmail.users.messages.attachments.get({ userId: 'me', messageId: mensagemId, id: anexo }))).data.data, 'base64'), caixa, publicar, { ...(recebidos ? { recebidos: true, aceita: aceitaDoCliente } : {}), ...(porAssunto ? { empresas: porAssunto } : {}) });
      }
      pageToken = r.nextPageToken;
    } while (pageToken);
  }
  return vistos;
}

async function fazer(db, pedido, { log, caixas, getGmail }) {
  const tem = await oQueJaTem(db, pedido.codigo);
  if (!tem.links) throw new Error('a empresa ' + pedido.codigo + ' não tem a Área do Cliente');
  const conta = { publicados: 0, repetidos: 0, fora: [], nomes: [] };
  const clientes = await require('./clientes-cache').clientesAtivos(db, m => log(m));
  const { comRetentativa } = require('./download-attachments');
  const emails = { nossos: 0, deles: 0 };
  // os nossos primeiro: são os que têm de caber no teto
  for (const caixa of caixas) emails.nossos += await doGmail(db, getGmail(caixa), caixa, pedido, clientes, publicadorDoPedido(pedido.codigo, tem, conta, false), comRetentativa, false);
  const nossos = conta.publicados;
  for (const caixa of caixas) emails.deles += await doGmail(db, getGmail(caixa), caixa, pedido, clientes, publicadorDoPedido(pedido.codigo, tem, conta, true), comRetentativa, true);
  return { emails, nossos, ...conta };
}

/** deps: { log, caixas() (as que o robô lê), getGmail } */
function iniciarRetroativos(db, deps) {
  const { log } = deps;
  const marca = db.collection('robo').doc('areaRetroativo');
  const rodar = async n => {
    const feito = (await marca.get()).data() || {};
    let faltou = false;
    for (const p of PEDIDOS) {
      if (feito[p.id] && feito[p.id].status === 'feito') continue;
      try {
        const r = await fazer(db, p, { log, caixas: deps.caixas(), getGmail: deps.getGmail });
        await marca.set({ [p.id]: { status: 'feito', em: new Date().toISOString(), emails: r.emails, nossos: r.nossos, publicados: r.publicados, repetidos: r.repetidos, nomes: r.nomes.slice(0, 300), fora: r.fora.slice(0, 100) } }, { merge: true });
        const porque = {};
        r.fora.forEach(x => { const m = x.slice(x.lastIndexOf(': ') + 2); porque[m] = (porque[m] || 0) + 1; });
        log('retroativo ' + p.id + ' FEITO: ' + r.publicados + ' publicado(s) (' + r.nossos + ' do escritorio, ' + (r.publicados - r.nossos) + ' do cliente), ' + r.repetidos + ' ja estavam la, fora: ' + JSON.stringify(porque) + ', e-mails: ' + JSON.stringify(r.emails));
      } catch (err) { faltou = true; log('retroativo ' + p.id + ' não terminou:', err.message); }
    }
    if (faltou && n < MAX_TENTATIVAS) setTimeout(() => rodar(n + 1).catch(() => {}), ESPERA_MS);
  };
  // depois de o robô assentar
  setTimeout(() => rodar(1).catch(err => log('retroativo:', err.message)), ESPERA_MS);
}

module.exports = { iniciarRetroativos, aceitaDoCliente, publicadorDoPedido, oQueJaTem, doGmail, PEDIDOS };
