// DP › Envios (27/10/2026: "uma aba de envios, onde vai ser enviado para o gmail do cliente arquivos que já foram
// arquivados nas pastas dos clientes, coisas como folha de pagamento, fgts, darf… com um clique de botão num formato
// padrão via VM"). Roda no robô da nuvem (vigia-robo.js, com USAR_DRIVE_API=1):
//
//   1. a lista: a cada releitura da pasta de um cliente (drive-indice.js), os arquivos do DP de cada mês vão para
//      dpArquivos/{AAAA-MM} (clientes.<código>: { arquivos: [{ i, n, c, s }], em }). A tela lê um documento por
//      competência, sem abrir o mapa inteiro do Drive. Contam como do DP no mês (Vitor, 27/10/2026: "tudo do DP no mês"):
//        DEPARTAMENTO PESSOAL/<MM>/...                  o FGTS e o resto do mês (FUNCIONÁRIOS fica de fora: não é do mês)
//        SOCIETÁRIO/FOLHA DE PAGAMENTO/<AAAA>/<MM>/...  a folha, os holerites, o pró-labore
//      Só o DP, separado por setor (11/11/2026: "os gmails sejam separados por setor, então envios do fiscal nao devem se
//      envolver com dp e vice versa"): a pasta FISCAL não entra (antes ia a "MM-AAAA - DARF INSS" de FISCAL/<regime>/DARF;
//      o que é do Fiscal sai pelo Relatório › Enviar guias) e a CONTÁBIL também não (antes ia o boleto de honorários do
//      escritório, de CONTÁBIL/PAGAMENTOS DE FORNECEDORES/<AAAA>/<MM>/<pasta da Nilma>; agora ele sai pelo Financeiro ›
//      Boletos). A DARF que o DP quiser mandar vai pelo lote ou pela pasta do DP.
//   2. o envio: o pedido solicitacoesEmail { tipo: 'envioDp', competencia, codigo, arquivos: [ids] } (só o admin e o DP,
//      nas regras do banco e aqui de novo pelo cadastro de quem pediu). Só vão os arquivos que estão na lista do mês
//      desse cliente (nunca um id qualquer do Drive); o robô baixa pela API do Drive (só leitura) e manda pela caixa do
//      robô (nilmacontabilidade) para os e-mails do cadastro do cliente, no modelo padrão (email-html.htmlDoEnvioDp).
//      O assunto e o texto vêm de config/envioDp ({ assunto, texto }, editados em DP › Envios › Modelo do e-mail, com
//      {cliente}, {competencia} e {mes}; vazio = o padrão), como o e-mail da NFS-e. A Entrega das Obrigações a tela marca
//      quando vê o envio feito (useEnviosDoDp).
const { FieldValue } = require('firebase-admin/firestore');

const COLECAO = 'dpArquivos';
// o que o DP tirou da lista de envios do mês (06/11/2026): clientes.<código>: { tudo, arquivos: [ids] }; nunca vai
const COLECAO_FORA = 'dpEnviosFora';
const MES = /^(0[1-9]|1[0-2])$/;
// um cliente com mais que isso num mês é pasta bagunçada: a lista fica nos primeiros (o documento tem teto de 1 MB)
const MAX_ARQUIVOS = 80;
// o Gmail aceita 25 MB por mensagem, e o anexo vai em base64 (+37%)
const MAX_BYTES = 18 * 1024 * 1024;
// o freio do envio do DP é dele (o "Enviar todos" passa de 100 clientes); a cota do Gmail é 500 destinatários por dia
const MAX_ENVIOS_POR_HORA = 200;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// ---------- funções puras (testadas sem rede) ----------

// De que mês do DP é o arquivo, pelo caminho na pasta do cliente (chaves sem acento, em maiúsculas, com o nome do
// arquivo no fim); null quando não é do DP. ano: o da pasta do ano no Drive (DEPARTAMENTO PESSOAL/<MM> não diz o ano).
function competenciaDoDp(c, ano) {
  if (c[0] === 'DEPARTAMENTO PESSOAL' && c.length >= 3 && MES.test(c[1])) return ano + '-' + c[1];
  if (c[0] === 'SOCIETARIO' && c[1] === 'FOLHA DE PAGAMENTO' && c.length >= 5 && /^20\d{2}$/.test(c[2]) && MES.test(c[3])) return c[2] + '-' + c[3];
  return null;
}

// "2026-01" -> "2025-12"
function mesAnterior(comp) {
  const d = new Date(Date.UTC(Number(comp.slice(0, 4)), Number(comp.slice(5, 7)) - 2, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

// O modelo do e-mail (config/envioDp), como o da NFS-e: vazio = o padrão; {cliente}, {competencia} ("10/2026") e {mes}
// ("outubro de 2026") trocados pelos dados (o que não conhece fica como está).
const MODELO_PADRAO = {
  assunto: 'Documentos do Departamento Pessoal · {competencia} · {cliente}',
  texto: 'Olá, {cliente}!\n\nSeguem em anexo os documentos do Departamento Pessoal referentes a {mes}.\n\nQualquer dúvida, é só responder este e-mail.\n\nAtenciosamente,\nNilma Contabilidade',
};
// padrao: o modelo que vale quando o do banco está vazio (o do DP; o lote do Fiscal passa o dele, 03/11/2026)
function mensagemDoEnvio(cfg, campos, padrao) {
  const p = padrao || MODELO_PADRAO;
  const t = x => (typeof x === 'string' ? x.trim() : '');
  const encher = modelo => modelo.replace(/\{(\w+)\}/g, (tudo, nome) => (Object.prototype.hasOwnProperty.call(campos, nome) ? campos[nome] : tudo));
  return {
    assunto: encher(t(cfg && cfg.assunto) || p.assunto).replace(/\s+/g, ' ').trim().slice(0, 200),
    texto: encher(t(cfg && cfg.texto) || p.texto).replace(/\r\n?/g, '\n').trim().slice(0, 5000),
  };
}

// Os arquivos do DP na pasta de um cliente, por mês: Map('2026-10' -> [{ i, n, c, s }]) — c é a pasta onde está
// ("DEPARTAMENTO PESSOAL/10/FGTS"), para a tela mostrar; s o tamanho. Só arquivo de verdade (não pasta nem Google Docs).
function arquivosDoDpNaPasta(itens, raizId, ano, caminhos, chaveDeNome) {
  const cam = caminhos(itens, raizId);
  const porMes = new Map();
  itens.forEach(it => {
    if (it.t !== 'f') return;
    const original = cam.get(it.i);
    if (!original || original.length < 2) return;
    const comp = competenciaDoDp(original.map(chaveDeNome), ano);
    if (!comp) return;
    if (!porMes.has(comp)) porMes.set(comp, []);
    porMes.get(comp).push({ i: it.i, n: it.n, c: original.slice(0, -1).join('/'), s: it.s || 0 });
  });
  porMes.forEach((lista, comp) => porMes.set(comp, lista.sort((a, b) => a.c.localeCompare(b.c, 'pt-BR') || a.n.localeCompare(b.n, 'pt-BR')).slice(0, MAX_ARQUIVOS)));
  return porMes;
}

// As listas por mês das pastas da mesma empresa nos dois anos ([{ ano, porMes }]) numa só, pelo id do arquivo: em janeiro o mês
// de dezembro pode ter arquivo na pasta de 2026 e na de 2027. A ordem das pastas não muda o resultado.
function juntarAnos(pastas) {
  if (pastas.length === 1) return pastas[0].porMes;
  const r = new Map();
  for (const { porMes } of pastas) {
    porMes.forEach((lista, comp) => {
      const ja = r.get(comp) || [];
      r.set(comp, ja.concat(lista.filter(a => !ja.some(b => b.i === a.i))));
    });
  }
  r.forEach((lista, comp) => r.set(comp, lista.sort((a, b) => a.c.localeCompare(b.c, 'pt-BR') || a.n.localeCompare(b.n, 'pt-BR') || a.i.localeCompare(b.i)).slice(0, MAX_ARQUIVOS)));
  return r;
}

// O arquivo é do setor do DP: nada da pasta FISCAL nem da CONTÁBIL (o boleto do escritório; 11/11/2026). Vale também para a
// lista já gravada antes da regra.
const doSetorDoDp = a => !/^(FISCAL|CONT[ÁA]BIL)(\/|$)/i.test(String((a && a.c) || '').normalize('NFC'));

// Os arquivos que vão no e-mail: os pedidos que estão na lista do mês (todos, se o pedido não escolheu nenhum), só os do DP.
function escolhidos(lista, pedidos) {
  const ids = new Set((Array.isArray(pedidos) ? pedidos : []).map(String));
  const doDp = lista.filter(doSetorDoDp);
  return ids.size ? doDp.filter(a => ids.has(a.i)) : doDp;
}

// Tira o que o DP tirou da lista do mês (DP › Envios, a lixeira; 06/11/2026: "excluir o arquivo em anexo assim como no
// fiscal e remover da lista de envios"): fora = { tudo, arquivos } do cliente em dpEnviosFora. O cliente inteiro tirado não
// recebe nada (erro, para o pedido não ficar parado); o arquivo tirado sai do e-mail, mesmo num pedido feito antes.
function tirarOsDeFora(lista, fora, comp) {
  if (fora && fora.tudo === true) throw new Error('o cliente foi tirado da lista de envios de ' + String(comp || '').slice(5) + '/' + String(comp || '').slice(0, 4));
  const ids = new Set((fora && Array.isArray(fora.arquivos) ? fora.arquivos : []).map(String));
  return ids.size ? lista.filter(a => !ids.has(String(a.i))) : lista;
}

// Para quem vai: o e-mail do Cadastro do nads (cadastro/{empresa}.contato.email; com mais de um documento do mesmo código,
// o primeiro que tiver) e os outros dele (contato.outrosEmails, 05/11/2026); senão os do Entregas (clientes: email + emails).
// Em minúsculas, sem repetir.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Mais de um e-mail no mesmo campo (02/12/2026: "adiciona suporte para envio para mais de um Gmail", a Artefato tem 2):
// "a@x.com; b@y.com", "a@x.com, b@y.com" ou "a@x.com b@y.com" viram dois; todos recebem.
const separar = v => (Array.isArray(v) ? v : [v]).flatMap(x => String(x || '').split(/[;,\s]+/)).map(e => e.trim().toLowerCase()).filter(e => EMAIL.test(e));
function paraQuem(cadastrosDoNads, clienteDoEntregas) {
  const cad = (cadastrosDoNads || []).find(c => separar(c && c.contato && c.contato.email).length);
  if (cad) return [...new Set(separar(cad.contato.email).concat(separar(cad.contato.outrosEmails || [])))];
  const c = clienteDoEntregas || {};
  return [...new Set(separar(c.email).concat(separar(Array.isArray(c.emails) ? c.emails : [])))];
}

// "2026-10" -> "outubro de 2026"
function mesPorExtenso(comp) {
  return MESES[Number(comp.slice(5, 7)) - 1] + ' de ' + comp.slice(0, 4);
}

// ---------- a lista no banco ----------

// o que já está em dpArquivos, por mês: Map(código -> assinatura), lido uma vez por mês (as releituras correm em paralelo)
const memoria = new Map();
function doMes(db, comp) {
  if (!memoria.has(comp)) {
    memoria.set(comp, db.collection(COLECAO).doc(comp).get().then(s => {
      const clientes = (s.exists && s.data().clientes) || {};
      return new Map(Object.keys(clientes).map(k => [k, JSON.stringify((clientes[k] && clientes[k].arquivos) || [])]));
    }).catch(err => { memoria.delete(comp); throw err; }));
  }
  return memoria.get(comp);
}
// os três últimos meses sempre são conferidos: o arquivo que saiu da pasta sai da lista
function mesesRecentes(agora) {
  const r = [];
  for (let k = 0; k < 3; k++) {
    const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - k, 1));
    r.push(d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'));
  }
  return r;
}

// Grava a lista do cliente em cada mês que mudou. Devolve quantos meses gravou. anos: os das pastas lidas; o mês recente de
// outro ano não é conferido (a pasta 2027 não ter dezembro de 2026 não quer dizer que ele saiu). Sem ele, confere todos.
async function gravarArquivosDoDp(db, codigo, porMes, anos) {
  if (!codigo) return 0;
  const meses = new Set([...porMes.keys(), ...mesesRecentes(new Date()).filter(c => !anos || anos.has(c.slice(0, 4)))]);
  let gravados = 0;
  for (const comp of meses) {
    const antes = await doMes(db, comp);
    const lista = porMes.get(comp) || [];
    const agora = JSON.stringify(lista);
    if ((antes.get(codigo) || '[]') === agora) continue;
    const ref = db.collection(COLECAO).doc(comp);
    await ref.set({ clientes: { [codigo]: lista.length ? { arquivos: lista, em: new Date().toISOString() } : FieldValue.delete() }, atualizadoEm: new Date().toISOString() }, { merge: true });
    if (lista.length) antes.set(codigo, agora); else antes.delete(codigo);
    gravados++;
  }
  return gravados;
}

// ---------- o envio ----------

const enviosRecentes = [];
function dentroDoLimite() {
  const umaHoraAtras = Date.now() - 36e5;
  while (enviosRecentes.length && enviosRecentes[0] < umaHoraAtras) enviosRecentes.shift();
  return enviosRecentes.length < MAX_ENVIOS_POR_HORA;
}

const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

// ctx: { db, getDrive, enviar(dados), clientesAtivos(), assinatura, caixa, log, pedidoId (o solicitacoesEmail/{id}, para a
// pasta do eContador marcar nele) }. Devolve o que vai no pedido.
/**
 * Os PDFs do DP pelo WhatsApp depois do envio (30/11/2026, chave documentosDp de config/whatsapp; desligada, nada; "vai
 * enviar o arquivo bruto"): um pedido da fila por PDF (o arquivo do Drive, baixado na hora do envio), o primeiro com a
 * mensagem e os outros com o nome; esperarNoFreio: no limite do chip, o pedido espera na fila em vez de dar erro. Nunca
 * derruba o envio: devolve { pedidos, para } | { semEnvio } | { erro }. Também o lote do DP (lote-dp.js).
 * d.arquivos: [{ id (do Drive), nome }]
 */
async function avisarDpPeloWhatsapp(db, d) {
  try {
    const Z = require('./whatsapp');
    if (!Z.chavesDoWhatsapp().documentosDp) return { semEnvio: 'a chave Documentos do DP está desligada' };
    const pdfs = (d.arquivos || []).filter(a => a && a.id && /\.pdf$/i.test(String(a.nome || '')));
    if (!pdfs.length) return { semEnvio: 'nenhum PDF para mandar (pelo WhatsApp só vai PDF)' };
    const W = require('./gerado/whatsapp');
    const pedidos = [];
    let para = '';
    let teste = false;
    for (let k = 0; k < pdfs.length; k++) {
      const r = await Z.pedirPeloWhatsapp(db, 'documentosDp', {
        clienteId: d.clienteId, codigo: d.codigo, cliente: d.empresa,
        // um cumprimento só por cliente no lote (09/12/2026): o primeiro grupo leva o resumo (os meses e o total de PDFs);
        // os outros grupos do mesmo cliente vão só com a legenda
        mensagem: (atende, sal) => (k === 0 && !d.semSaudacao
          ? W.mensagemDoDp({ cliente: d.empresa, competencia: d.competencia, quantos: (d.resumo && d.resumo.quantos) || pdfs.length, competencias: d.resumo && d.resumo.competencias, sal, semEmail: !!d.semEmail }, atende)
          : W.legendaDoArquivoDoDp(pdfs[k].nome, d.empresa, sal)),
        extra: { origem: d.origem || 'envio-dp', codigo: String(d.codigo), competencia: d.competencia, arquivoDrive: { id: String(pdfs[k].id), nome: String(pdfs[k].nome) }, esperarNoFreio: true, ordem: k },
        criadoPor: d.criadoPor || 'robô', criadoPorUid: d.criadoPorUid || '',
      });
      if (!r) return { semEnvio: 'o WhatsApp não está ligado nesta máquina' };
      if (!r.pedido) return r;   // sem WhatsApp no cadastro: o primeiro já diz
      pedidos.push(r.pedido);
      para = r.para;
      teste = !!r.teste;
    }
    return { pedidos, para, teste };
  } catch (err) { return { erro: String(err.message || err).slice(0, 200) }; }
}

/**
 * Por que o cliente não pode receber pelo WhatsApp agora ('' = pode): a chave desligada ou o WhatsApp que falta (o do Contato
 * da empresa no nads; sem ele, o telefone do Entregas: robo/whatsapp.js › telefoneDoCliente).
 */
async function motivoSemWhatsapp(db, clienteId, codigo) {
  const Z = require('./whatsapp');
  if (!Z.chavesDoWhatsapp().documentosDp) return 'o Envio pelo WhatsApp está desligado em DP › Configurações';
  const tel = await Z.telefoneDoCliente(db, clienteId, codigo);
  return require('./gerado/whatsapp').numeroDoWhatsapp(tel) ? '' : 'o cliente está sem WhatsApp com DDD (em Empresas › Contato ou no Entregas)';
}

/** O id do cliente do Entregas (ativo) pelo código (para o telefone do aviso pelo WhatsApp). */
function idDoAtivo(ativos, codigo) {
  let id = '';
  ativos.forEach(d => { if (!id && String(d.data().codigoOrigem || '').trim() === String(codigo)) id = d.id; });
  return id;
}

async function atenderEnvioDp(p, ctx) {
  const { db } = ctx;
  const quem = p.criadoPorUid ? ((await db.collection('usuarios').doc(String(p.criadoPorUid)).get()).data() || {}) : {};
  const papeis = Array.isArray(quem.roles) ? quem.roles : (quem.role ? [quem.role] : []);
  if (!papeis.includes('admin') && !papeis.includes('dp') && quem.departamento !== 'dp') throw new Error('só o DP e o administrador mandam os documentos do DP');
  const comp = String(p.competencia || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(comp)) throw new Error('competência inválida');
  const codigo = String(p.codigo || '').trim();
  if (!/^\d+$/.test(codigo)) throw new Error('o pedido veio sem o código do cliente');

  const doc = (await db.collection(COLECAO).doc(comp).get()).data() || {};
  const lista = ((doc.clientes || {})[codigo] || {}).arquivos || [];
  const fora = ((((await db.collection(COLECAO_FORA).doc(comp).get()).data() || {}).clientes) || {})[codigo];
  const vao = tirarOsDeFora(escolhidos(lista, p.arquivos), fora, comp);
  if (!vao.length) throw new Error(fora && fora.arquivos && fora.arquivos.length ? 'os arquivos pedidos foram tirados da lista de envios' : 'nenhum arquivo do DP de ' + comp.slice(5) + '/' + comp.slice(0, 4) + ' na pasta do cliente');

  // o cliente que recebe pelo eContador (07/11/2026, econtador.js): com a pasta ligada, os arquivos (já no Drive) entram
  // na fila da pasta do UpDocs; com semEmail, só nela, sem e-mail. Desligado (o padrão), nada muda.
  const EC = require('./econtador');
  const ec = await EC.decisaoDoDp(db, codigo, comp);
  const ativos = await ctx.clientesAtivos();
  const naFila = empresa => EC.anotarSaida(db, { origem: 'envio-dp', codigo, competencia: comp, empresa, registro: ctx.pedidoId || '', arquivos: vao.map(a => ({ driveId: a.i, nome: a.n, pasta: a.c })) });
  if (ec.semEmail) {
    const empresa = EC.nomeDoAtivo(ativos, codigo);
    if (!empresa) throw new Error('o cliente ' + codigo + ' não está no cadastro (ou está inativo)');
    const econtadorSaida = await naFila(empresa);
    if (!econtadorSaida) throw new Error('nenhum PDF para a pasta do eContador (o UpDocs só lê PDF)');
    ctx.log('DP: documentos de', comp, 'de', codigo, empresa, 'na fila da pasta do eContador (' + vao.length + ' arquivo(s), sem e-mail)');
    return {
      status: 'enviado', via: 'econtador', enviadoEm: new Date().toISOString(), gmailId: '', para: [], assunto: '', econtadorSaida,
      enviados: vao.map(a => a.n), resumo: vao.length + ' arquivo(s) para a pasta do eContador',
    };
  }
  // a Entrega do DP = WhatsApp (30/11/2026, o dono: "apenas os que estao marcados nas configuracoes na entrega como
  // whatsapp recebe via whatsapp"): com a chave documentosDp ligada, os PDFs vão só pelo WhatsApp, no lugar do e-mail
  const semEmail = require('./whatsapp').chavesDoWhatsapp().documentosDp && /whats/i.test(await EC.entregaDoDp(db, codigo, comp));
  if (semEmail) {
    const empresa = EC.nomeDoAtivo(ativos, codigo) || String(p.empresa || '');
    const whatsapp = await avisarDpPeloWhatsapp(db, { codigo, competencia: comp, empresa, clienteId: idDoAtivo(ativos, codigo), arquivos: vao.map(a => ({ id: a.i, nome: a.n })), criadoPor: p.criadoPor, criadoPorUid: p.criadoPorUid, semEmail: true });
    if (!whatsapp.pedidos) throw new Error('a Entrega é WhatsApp e não foi pelo WhatsApp: ' + (whatsapp.semEnvio || whatsapp.erro || 'sem motivo'));
    ctx.log('DP: documentos de', comp, 'de', codigo, empresa, 'pelo WhatsApp (a Entrega; ' + whatsapp.pedidos.length + ' PDF(s) na fila)');
    return {
      status: 'enviado', via: 'whatsapp', enviadoEm: new Date().toISOString(), gmailId: '', para: [], assunto: '', whatsapp,
      enviados: vao.filter(a => /\.pdf$/i.test(a.n)).map(a => a.n), resumo: whatsapp.pedidos.length + ' PDF(s) pelo WhatsApp (a Entrega do cliente)',
    };
  }
  const total = vao.reduce((s, a) => s + (a.s || 0), 0);
  if (total > MAX_BYTES) throw new Error('os arquivos passam de 18 MB juntos (' + (total / 1048576).toFixed(1).replace('.', ',') + ' MB); desmarque alguns');

  const { cliente, para } = await destinatarios(db, codigo, ativos);
  if (!dentroDoLimite()) throw new Error('limite de ' + MAX_ENVIOS_POR_HORA + ' envios do DP por hora atingido; tente mais tarde');

  const anexos = [];
  for (const a of vao) {
    const r = await ctx.getDrive().files.get({ fileId: a.i, alt: 'media' }, { responseType: 'arraybuffer', timeout: 120000 });
    anexos.push({ nome: a.n, mime: mimeDe(a.n), buffer: Buffer.from(r.data), pasta: a.c });
  }
  const nome = String(cliente.nome || p.empresa || '').trim();
  const { gmailId, assunto } = await mandarEmailDoDp(db, { comp, nome, para, anexos }, ctx);
  ctx.log('DP: documentos de', comp, 'enviados a', codigo, nome, '(' + anexos.length + ' arquivo(s), para ' + para.join(', ') + ')');
  // o e-mail já foi: a fila da pasta do eContador não vira erro do envio
  const econtadorSaida = ec.pasta ? await naFila(nome).catch(err => { ctx.log('DP: a fila do eContador de', codigo, 'deu erro:', err.message); return ''; }) : '';
  return {
    status: 'enviado', enviadoEm: new Date().toISOString(), gmailId, para, assunto,
    enviados: anexos.map(a => a.nome), resumo: anexos.length + ' arquivo(s) para ' + para.join(', ') + (econtadorSaida ? ' e a pasta do eContador' : ''),
    ...(econtadorSaida ? { econtadorSaida } : {}),
  };
}

const mimeDe = nome => MIME[(String(nome).match(/\.([a-z0-9]{2,5})$/i) || [, ''])[1].toLowerCase()] || 'application/octet-stream';

// O cliente do Entregas (ativo, pelo código) e para quem vai: o e-mail do Cadastro do nads manda (28/10/2026: "quando eu
// altero no cadastro da empresa o gmail não altera lá no envios"), como o regime; o do Entregas só quando o nads não tem.
// ativos: o snapshot dos clientes ativos (clientes-cache). Também o lote do DP (lote-dp.js).
// o nome da empresa no Cadastro do nads: a razão social trocada no nads, senão o nome de sempre
function clienteDoNads(c) {
  const trocada = c && c.razaoSocial && typeof c.razaoSocial.atual === 'string' ? c.razaoSocial.atual.trim() : '';
  return trocada || String((c && c.nome) || '').trim();
}

async function destinatarios(db, codigo, ativos) {
  let cliente = null;
  ativos.forEach(d => { if (!cliente && String(d.data().codigoOrigem || '').trim() === String(codigo)) cliente = d.data(); });
  const doNads = (await db.collection('cadastro').where('codigo', '==', Number(codigo)).limit(2).get()).docs.map(d => d.data());
  // fora da lista de clientes ativos do Entregas, mas no Cadastro do nads (30/11/2026: a carta da Aurora, 394 e 395, "não
  // está no cadastro" enquanto a tela das Cartas, que lê o Cadastro do nads, mostrava a empresa com e-mail): vale o nads
  if (!cliente && doNads.length === 1) cliente = { nome: clienteDoNads(doNads[0]), codigoOrigem: String(codigo) };
  if (!cliente) throw new Error('o cliente ' + codigo + ' não está no cadastro (ou está inativo)');
  const para = paraQuem(doNads, cliente);
  if (!para.length) throw new Error('o cliente não tem e-mail no cadastro');
  return { cliente, para };
}

// O nome do anexo no e-mail (05/11/2026, Vitor: "quero que os arquivos que forem colocados no gmail fiquem com renomeação
// correta pra não ficar feio"): "<Documento> MM-AAAA - <CLIENTE>.<ext>". O documento vem do que se sabe do arquivo, nesta
// ordem: o rótulo (a guia do Fiscal: "DAS", "DARF PIS"), o boleto do escritório (BOLETO… ou Fatura_…, sem o mês), o tipo
// do lote (FGTS, DARF, FOLHA, PRO-LABORE), a pasta do DP de onde saiu (…/FGTS, …/FOLHA…) e, sem nada disso, o próprio
// nome limpo (sem _ e sem a data, que vai no fim). Repetiu: " (2)", " (3)". Só o nome no e-mail muda: no Drive fica o de sempre.
const DOC_DO_TIPO = { FGTS: 'FGTS', DARF: 'DARF', FOLHA: 'Folha de pagamento', 'PRO-LABORE': 'Pró-labore', DAS: 'DAS', DAE: 'DAE', DAM: 'DAM' };
const DOC_DA_PASTA = [
  [/(^|\/)FGTS$/i, 'FGTS'], [/(^|\/)FOLHA( DE PAGAMENTO)?$/i, 'Folha de pagamento'], [/(^|\/)PR[ÓO]-?LABORE$/i, 'Pró-labore'],
  [/(^|\/)CART[ÃA]O DE PONTO$/i, 'Cartão de ponto'], [/(^|\/)DARF$/i, 'DARF'], [/(^|\/)F[ÉE]RIAS$/i, 'Férias'], [/(^|\/)RESCIS[ÃA]O$/i, 'Rescisão'],
];
const semProibidos = t => String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
function documentoDoAnexo(a) {
  if (a.rotulo) return semProibidos(a.rotulo);
  if (/^(BOLETO\b|Fatura_)/i.test(String(a.nome || ''))) return 'Boleto de honorários';
  if (a.tipo && DOC_DO_TIPO[a.tipo]) return DOC_DO_TIPO[a.tipo] + (a.tributo ? ' ' + semProibidos(a.tributo) : '');
  const pasta = (DOC_DA_PASTA.find(([re]) => re.test(String(a.pasta || '').replace(/\/+$/, ''))) || [])[1];
  if (pasta) return pasta;
  // sai a data inteira (23-11-2026, 2026_10_01), o mês (10-2026, 2026-10) e, no fim, os números soltos (códigos do
  // sistema que gerou: "00463_14843_23-11-2026.PDF" vira "Documento"); sem nenhuma palavra, fica "Documento"
  const base = String(a.nome || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ')
    .replace(/\b\d{1,2}[-. ]\d{1,2}[-. ]20\d{2}\b/g, ' ').replace(/\b20\d{2}[-. ]\d{1,2}[-. ]\d{1,2}\b/g, ' ')
    .replace(/\b(0?[1-9]|1[0-2])[-. ](20\d{2})\b/g, ' ').replace(/\b20\d{2}[-. ](0[1-9]|1[0-2])\b/g, ' ');
  const limpo = semProibidos(base).replace(/^[-–\s]+|[-–\s]+$/g, '');
  if (!/[a-zà-ú]{2,}/i.test(limpo)) return 'Documento';
  return limpo.replace(/(\s+\d+)+$/, '').replace(/^(\d+\s+)+/, '').replace(/^./, c => c.toUpperCase());
}
// anexos: [{ nome, rotulo?, tipo?, tributo?, pasta? }]; comp: 'AAAA-MM'; cliente: o nome. -> [{ nome, documento }] na mesma ordem
function nomesNoEmail(anexos, comp, cliente) {
  const mmaaaa = /^\d{4}-\d{2}$/.test(String(comp || '')) ? comp.slice(5) + '-' + comp.slice(0, 4) : '';
  const quem = semProibidos(cliente).slice(0, 60);
  const usados = new Map();
  return (anexos || []).map(a => {
    const ext = (String(a.nome || '').match(/\.([a-z0-9]{2,5})$/i) || [, ''])[1].toLowerCase();
    const documento = documentoDoAnexo(a).slice(0, 60);
    const boleto = documento === 'Boleto de honorários';
    const raiz = [documento, boleto ? '' : mmaaaa].filter(Boolean).join(' ') + (quem ? ' - ' + quem : '');
    const n = (usados.get(raiz.toLowerCase()) || 0) + 1;
    usados.set(raiz.toLowerCase(), n);
    return { nome: raiz + (n > 1 ? ' (' + n + ')' : '') + (ext ? '.' + ext : ''), documento };
  });
}

// O e-mail do DP no modelo (config/envioDp) com os anexos já em memória, pela caixa do robô. ctx: { enviar, assinatura,
// caixa, modelo }. Conta no freio por hora. Também o lote do DP (lote-dp.js) e o do Fiscal (lote-fiscal.js, 03/11/2026),
// que passa ctx.modelo { config: 'envioFiscal', padrao, chip, rodape, rotulo }; sem ele, o do DP como sempre.
async function mandarEmailDoDp(db, { comp, nome, para, anexos }, ctx) {
  const m = ctx.modelo || {};
  if (!dentroDoLimite()) throw new Error('limite de ' + MAX_ENVIOS_POR_HORA + ' envios ' + (m.rotulo || 'do DP') + ' por hora atingido; tente mais tarde');
  const competencia = comp.slice(5) + '/' + comp.slice(0, 4);
  const modelo = (await db.collection('config').doc(m.config || 'envioDp').get()).data() || {};
  const { assunto, texto } = mensagemDoEnvio(modelo, { cliente: nome, competencia, mes: mesPorExtenso(comp) }, m.padrao);
  // o nome limpo no e-mail (05/11/2026); o buffer e o tipo seguem os mesmos
  const nomes = nomesNoEmail(anexos, comp, nome);
  const vao = anexos.map((a, k) => ({ nome: nomes[k].nome, mime: a.mime, buffer: a.buffer }));
  // ctx.montarHtml: outro desenho de e-mail (o relatório do PGDAS-D, lote-pgdas.js, 16/12/2026); sem ele, o do DP e do Fiscal
  const montar = ctx.montarHtml || require('./email-html').htmlDoEnvioDp;
  const visual = montar({ assunto, texto, cliente: nome, competencia, anexos: anexos.map((a, k) => ({ nome: nomes[k].nome, rotulo: nomes[k].documento, valor: a.valor, vencimento: a.vencimento })), assinatura: ctx.assinatura, caixa: ctx.caixa, chip: m.chip, rodape: m.rodape, ...(ctx.extraDoHtml || {}) });
  const gmailId = await ctx.enviar({ para: para.join(', '), assunto, corpo: texto + '\n\n' + vao.map(a => '- ' + a.nome).join('\n'), html: visual.html, imagens: visual.imagens, anexos: vao, ...(ctx.naArea ? { naArea: ctx.naArea } : {}) });
  enviosRecentes.push(Date.now());
  return { gmailId, assunto };
}

module.exports = {
  gravarArquivosDoDp, juntarAnos, atenderEnvioDp, destinatarios, mandarEmailDoDp, mimeDe, MAX_BYTES,
  // puras, pro teste
  competenciaDoDp, arquivosDoDpNaPasta, nomesNoEmail, documentoDoAnexo, escolhidos, doSetorDoDp, tirarOsDeFora, paraQuem, mesPorExtenso, mesesRecentes, mesAnterior, mensagemDoEnvio, MODELO_PADRAO, COLECAO, avisarDpPeloWhatsapp, motivoSemWhatsapp, idDoAtivo,
};
