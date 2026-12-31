// O robô da Área do Cliente (16/10/2026; contrato em docs/area-do-cliente/contrato.md). Roda no arquivador do PC.
//
// O cliente abre cliente.nilmacontabilidade.com/{token} e só lê o ESPELHO areasCliente/{token}/..., que só este robô
// grava (Admin SDK), com lista branca de campos (area-cliente-regras.js, porte das projeções do core). Ele faz:
//   1. o espelho de cada link: resumo/atual (empresas e o contato do escritório), guias/{id} do FGTS (pedidosFgts prontos
//      e de emitir; com aviso, só liberadoCliente == true; o PDF em guias/{id}/pdf/{n}, n de 0) e agenda/{AAAA-MM} (as
//      rotinas da competência atual e da anterior pela tabela de vencimentos). Grava só o que mudou (hash). Roda ao ligar,
//      a cada 30 min e quando muda o link, um pedido do FGTS, uma rotina ou o cadastro (ouvintes).
//   2. a caixa areaClienteChamados: confere, cria/atualiza chamados/{id} (o interno da equipe), copia a visão do cliente
//      para o espelho e apaga o pedido. Até 20 por link por dia.
//   3. ouve chamados/{id}: a resposta da equipe vai para o espelho na hora.
//   4. a caixa areaClienteEnvios: confere (o tipo pelos primeiros bytes), guarda no Drive do cliente
//      (G:\Meu Drive\<ano>\<cód> - <nome>\ÁREA DO CLIENTE\<MM>), registra em areaClienteRecebidos/{id}, devolve o recibo
//      em areasCliente/{token}/envios/{id} e apaga o pedido. Até 50 por link por dia. Drive fora do ar: o envio espera.
//   5. uma vez por dia apaga os espelhos órfãos (subcoleções de um token que não existe mais).
//   6. o Registro (12/11/2026, junto do espelho de cada link): resumo/pessoal (os funcionários pelas guias do FGTS, o CPF
//      mascarado) e os documentos do DP dos últimos meses (a lista dpArquivos; o arquivo lido da pasta do cliente no Drive
//      deste PC) em documentos/{id} (tipo 'dp') com os bytes em documentos/{id}~{n}. As regras são do core
//      (areaCliente/pessoal.ts, pelo robo/gerado/danfse.js).
//   7. o Faturamento (12/11/2026): resumo/faturamento, os meses de cada empresa pelas notas emitidas no SIEG
//      (siegSaidas, a mesma fonte da relação de faturamento do Fiscal; ouvidas a partir de janeiro do ano passado, para
//      o acumulado do ano comparar com o ano passado) e o regime (o limite do Simples/MEI); e o painel do mês, pelo
//      resumo das notas (siegNotas) das empresas com link: a venda por dia, os maiores clientes e as operações.
//   8. a relação de documentos do mês (29/12/2026): resumo/relacao, do cadastro do nads (o segmento, os bancos, o que a
//      empresa não manda e o visto da equipe); não sai para a empresa com o checklist desligado no cadastro (relacaoNaArea: false).
//
// As guias de DAS/DAE do espelho são do envios-do-nads.js (ids das-/dae-…): este robô nunca as apaga nem regrava; só
// mexe nas guias com tipo 'FGTS'.
const fs = require('fs');
const path = require('path');
const { ouvir } = require('./ouvinte');
const R = require('./area-cliente-regras');
const { limparDocumento, ehCnpj } = require('./gerado/documento');
// o painel do robô (21/10/2026): os chamados abertos e os arquivos recebidos pela Área do Cliente
const painel = require('./painel');

// O contato do escritório que aparece para o cliente (o WhatsApp é o mesmo do e-mail de pedir extratos do nads).
// O telefone fixo ainda não foi informado: quando houver, entra aqui.
const ESCRITORIO = { whatsapp: '(38) 9138-3638', email: 'nilmacontabilidade@gmail.com' };

const DRIVE = process.env.ARQUIVO_DRIVE || 'G:\\Meu Drive';
const PASTA_DOS_RECEBIDOS = 'ÁREA DO CLIENTE';
const A_CADA_MS = 30 * 60 * 1000;
const ESPERA_ENTRE_EMPRESAS_MS = 1000;
const ESPERA_ENTRE_LINKS_MS = 2000;
const CLIENTES_VALEM_MS = 6 * 36e5;
const MESES_DE_GUIAS = 12;
// os boletos dos honorários (24/11/2026, ficha 50): os dos últimos 6 meses
const MESES_DE_HONORARIOS = 6;
// o Registro: os documentos do DP do mês atual e dos dois anteriores; os funcionários pelas guias de seis meses
const MESES_DO_DP = 3;
const MESES_DO_REGISTRO = 6;
const MAIOR_ARQUIVO_DP = 5 * 1024 * 1024;
const DP_VALE_MS = 10 * 60 * 1000;
let geradoDoCore = null;
const doCore = () => geradoDoCore || (geradoDoCore = require('./gerado/danfse'));
const CORE = path.join(__dirname, '..', 'packages', 'core', 'src');

const dormir = ms => new Promise(r => setTimeout(r, ms));
const hojeIso = () => R.isoDaData(new Date());

/** A pasta do cliente no Drive (a mesma regra do fgts-claude.js): a que começa com "<cód> - "; senão o nome da pasta do ano anterior; senão "<cód> - <nome>". */
function pastaDoCliente(ano, codigo, empresa) {
  const raiz = path.join(DRIVE, ano);
  fs.mkdirSync(raiz, { recursive: true });
  const doCodigo = pasta => fs.readdirSync(pasta, { withFileTypes: true }).filter(d => d.isDirectory() && d.name.startsWith(codigo + ' - '));
  const achada = doCodigo(raiz)[0];
  if (achada) return path.join(raiz, achada.name);
  // outro nome aqui viraria uma segunda pasta do cliente quando o robô da nuvem usasse o do ano anterior (30/12/2026)
  const anterior = path.join(DRIVE, String(Number(ano) - 1));
  const antes = fs.existsSync(anterior) ? doCodigo(anterior) : [];
  return path.join(raiz, antes.length === 1 ? antes[0].name : (codigo + ' - ' + empresa).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim());
}

/** Grava sem sobrescrever: o mesmo conteúdo de novo não duplica; nome repetido com outro conteúdo vira "nome (2).ext". */
function salvarSemRepetir(pasta, nome, buffer) {
  const ext = path.extname(nome);
  const base = path.basename(nome, ext);
  let destino = path.join(pasta, nome);
  for (let n = 2; fs.existsSync(destino); n++) {
    try { if (fs.readFileSync(destino).equals(buffer)) return destino; } catch (e) { /* segue para o próximo nome */ }
    destino = path.join(pasta, base + ' (' + n + ')' + ext);
  }
  fs.writeFileSync(destino, buffer);
  return destino;
}

// ---------- a baixa do documento do mês (documentosMensal) pelo que o cliente mandou pela Área ----------

/**
 * O arquivo da Área baixa o documento do mês (qual: extrato, aplicação ou comprovante). O que já estava recebido por outro
 * caminho, ou marcado à mão, fica como está; o que veio da Área junta o arquivo à lista. Depois de uma recusa, a lista é nova.
 */
async function baixarPelaArea(db, id, qual, { cliente, competencia, em, arquivo }) {
  const ref = db.collection('documentosMensal').doc(id);
  await db.runTransaction(async tx => {
    const d = (await tx.get(ref)).data() || {};
    const det = (d.detalhes || {})[qual] || {};
    if (d[qual] === true && det.origem !== 'areaCliente') return;
    const arquivos = d[qual] === true ? [...new Set([...(det.arquivos || []), arquivo])] : [arquivo];
    tx.set(ref, { clienteId: cliente.id, clienteNome: cliente.nome, competencia, atualizadoEm: em, [qual]: true, detalhes: { [qual]: { origem: 'areaCliente', em, arquivos } } },
      { mergeFields: ['clienteId', 'clienteNome', 'competencia', 'atualizadoEm', qual, 'detalhes.' + qual] });
  });
}

/** O arquivo recusado sai da lista; a pendência só volta quando a baixa era da Área e não sobrou nenhum. Devolve se voltou. */
async function desfazerBaixaDaArea(db, id, qual, { arquivo, em, motivo }) {
  const ref = db.collection('documentosMensal').doc(id);
  return db.runTransaction(async tx => {
    const d = (await tx.get(ref)).data() || {};
    const det = (d.detalhes || {})[qual] || {};
    if (d[qual] !== true || det.origem !== 'areaCliente' || !(det.arquivos || []).includes(arquivo)) return false;
    const arquivos = det.arquivos.filter(a => a !== arquivo);
    if (arquivos.length) { tx.set(ref, { atualizadoEm: em, detalhes: { [qual]: { arquivos } } }, { merge: true }); return false; }
    tx.set(ref, { [qual]: false, atualizadoEm: em, detalhes: { [qual]: { origem: 'areaCliente', recusadoEm: em, motivo } } }, { merge: true });
    return true;
  });
}

// ---------- as certidões e o acervo do escritório, lidos do Drive ----------
// A pasta deste ano e a do anterior (30/12/2026): em 1º de janeiro a certidão válida e o documento guardados no ano que passou
// continuam na Área. A pasta que não existe é uma lista vazia; a leitura que falhou (o Drive fora do ar) joga erro, e quem chama
// não apaga nada do espelho. Tudo sem parar o programa: abrir estas pastas no G: era um terço do tempo do arquivador depois de religar.

/** O conteúdo da pasta; [] = ela não existe. */
async function listarPasta(pasta, drive) {
  try { return await fs.promises.readdir(pasta, { withFileTypes: true }); }
  catch (e) { if (e.code === 'ENOENT' && fs.existsSync(drive)) return []; throw e; }
}

/** O tamanho e a data do arquivo; null = saiu da pasta agora há pouco. */
async function dadosDoArquivo(arquivo, drive) {
  try { return await fs.promises.stat(arquivo); }
  catch (e) { if (e.code === 'ENOENT' && fs.existsSync(drive)) return null; throw e; }
}

/** As pastas da empresa, a deste ano primeiro: [{ ano, pasta }]. */
async function pastasDaEmpresa(codigo, drive, hoje) {
  const r = [];
  let anos = 0;
  for (const ano of [hoje.getFullYear(), hoje.getFullYear() - 1]) {
    const raiz = path.join(drive, String(ano));
    const itens = await listarPasta(raiz, drive);
    if (itens.length) anos++;
    const cliente = itens.find(d => d.isDirectory() && d.name.startsWith(codigo + ' - '));
    if (cliente) r.push({ ano, pasta: path.join(raiz, cliente.name) });
  }
  // nenhum dos dois anos: o Drive ainda está subindo, não é a empresa sem arquivo
  if (!anos) throw new Error('o Drive (' + drive + ') está sem as pastas dos anos');
  return r;
}

/** O que a equipe pôs em ÁREA DO CLIENTE\DO ESCRITÓRIO (até 60, os deste ano na frente; nome repetido nos dois anos: ficam os dois). */
async function arquivosDoEscritorio(codigo, { drive = DRIVE, hoje = new Date() } = {}) {
  const P = doCore();
  const achados = new Map();
  const ler = async (ano, pasta, sub) => {
    for (const it of await listarPasta(pasta, drive)) {
      if (it.isDirectory()) { if (!sub) await ler(ano, path.join(pasta, it.name), it.name); continue; }
      if (!it.isFile() || it.name.startsWith('.') || /^desktop\.ini$/i.test(it.name)) continue;
      const st = await dadosDoArquivo(path.join(pasta, it.name), drive);
      if (!st) continue;
      const id = P.idDoDocumentoDoEscritorio(Number(codigo), (sub ? sub + '/' : '') + it.name, ano);
      if (!achados.has(id)) achados.set(id, { id, nome: it.name, area: P.areaDaSubpasta(sub), arquivo: path.join(pasta, it.name), tamanho: st.size, enviadoEm: st.mtime.toISOString() });
    }
  };
  for (const { ano, pasta } of await pastasDaEmpresa(codigo, drive, hoje)) await ler(ano, path.join(pasta, PASTA_DOS_RECEBIDOS, P.PASTA_DO_ESCRITORIO), '');
  return [...achados.values()].slice(0, 60);
}

/** A última certidão de cada órgão, entre as deste ano e as do anterior (destas, a já vencida não volta). */
async function certidoesDaPasta(codigo, { drive = DRIVE, hoje = new Date() } = {}) {
  const P = doCore();
  const arquivos = [];
  for (const { ano, pasta } of await pastasDaEmpresa(codigo, drive, hoje)) {
    const base = path.join(pasta, 'SOCIETÁRIO', 'CERTIDÕES');
    for (const o of (await listarPasta(base, drive)).filter(d => d.isDirectory())) {
      for (const it of await listarPasta(path.join(base, o.name), drive)) {
        if (!it.isFile() || !/\.pdf$/i.test(it.name)) continue;
        const st = await dadosDoArquivo(path.join(base, o.name, it.name), drive);
        if (!st) continue;
        const c = { orgao: P.orgaoDaCertidao(o.name), nome: it.name, modificadoEm: st.mtime.toISOString(), arquivo: path.join(base, o.name, it.name), tamanho: st.size };
        const { validoAte } = P.ultimaPorOrgao([c])[0];
        if (ano < hoje.getFullYear() && validoAte && validoAte < R.isoDaData(hoje)) continue;
        arquivos.push(c);
      }
    }
  }
  const slug = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return P.ultimaPorOrgao(arquivos).map(c => Object.assign(c, { id: 'cert-' + codigo + '-' + slug(c.orgao) }));
}

/**
 * Os documentos do escritório que saem do espelho: o que estava (antes) e não está mais (vivos). Com a leitura da pasta que
 * falhou, só as notas dos honorários (nfse-, que não vêm do Drive) podem sair, e o resto continua guardado.
 */
function saidaDoEscritorio(antes, vivos, leituraFalhou) {
  const saem = [...antes].filter(id => !vivos.has(id) && (!leituraFalhou || id.startsWith('nfse-')));
  return { saem, ficam: new Set([...antes, ...vivos].filter(id => !saem.includes(id))) };
}

/** Os dados do core (a lista de empresas e a planilha do DP), lidos do arquivo; sem eles, a agenda usa só o banco. */
function lerDadosDoCore(log) {
  const ler = (arq, f) => {
    try { return f(fs.readFileSync(path.join(CORE, arq), 'utf8')); } catch (e) { log('Área do Cliente: não li ' + arq + ' (' + e.message + ')'); return new Map(); }
  };
  return { lista: ler('empresas/lista.ts', R.lerListaDoCore), dp: ler('empresas/dp.ts', R.lerDpDoCore) };
}

/**
 * O link foi trocado: os atendimentos do WhatsApp vão para o novo, cada um para o da empresa dele (estes só a Sona escreve, e só
 * quando mudam). Revogado, não há link novo e nada é copiado.
 */
async function levarAtendimentos(db, ref, log) {
  try {
    const s = await ref.collection('resumo').doc('atendimentos').get();
    const itens = s.exists && Array.isArray((s.data() || {}).itens) ? s.data().itens : [];
    const W = require('./gerado/whatsapp');
    for (const codigo of new Set(itens.map(i => Number(i && i.codigo)).filter(Boolean))) {
      for (const token of await require('./envios-do-nads').tokensDaEmpresa(db, codigo)) {
        if (token === ref.id || !R.tokenValido(token)) continue;
        const novo = db.collection('areasCliente').doc(token).collection('resumo').doc('atendimentos');
        await db.runTransaction(async tx => {
          const d = await tx.get(novo);
          let lista = d.exists ? (d.data() || {}).itens || [] : [];
          // o que o link novo já tem é mais novo que a cópia
          for (const i of itens) if (Number(i.codigo) === codigo && !lista.some(x => x.protocolo === i.protocolo)) lista = W.comAtendimento(lista, i);
          tx.set(novo, R.conferirListaBranca('atendimentos', { itens: lista, atualizadoEm: new Date().toISOString() }));
        });
      }
    }
    return true;
  } catch (e) { log('Área do Cliente: os atendimentos do WhatsApp não foram para o link novo -', e.message); return false; }
}

/**
 * O que mais o robô não refaz sozinho no link novo: as guias de imposto (DAS, DARF, DAE, DAM), os documentos enviados ao cliente
 * e os que ele mandou, com os recibos. Cada item vai para o link da empresa dele (nunca para o de outra) e não troca o que o
 * link novo já tem (o DAE e o DAM de outro valor ficam ao lado, 30/12/2026). O recebido passa a apontar para o link novo: a recusa, a aprovação e o pedido do arquivo usam esse campo.
 */
async function levarGuiasEDocumentos(db, ref, log, pausaMs) {
  try {
    const porCodigo = new Map();   // código → os links novos da empresa
    const linksDe = async codigo => {
      const c = Number(codigo);
      if (!c) return [];
      if (!porCodigo.has(c)) porCodigo.set(c, (await require('./envios-do-nads').tokensDaEmpresa(db, c)).filter(t => t !== ref.id && R.tokenValido(t)));
      return porCodigo.get(c);
    };
    const recebidos = new Map();   // id do recibo → o registro interno (diz de que empresa é)
    const recebido = async id => {
      if (!recebidos.has(id)) recebidos.set(id, (await db.collection('areaClienteRecebidos').doc(id).get()).data() || {});
      return recebidos.get(id);
    };
    const novoDe = (token, nome) => db.collection('areasCliente').doc(token).collection(nome);
    let levados = 0;

    for (const d of (await ref.collection('guias').get()).docs) {
      // o FGTS e os honorários a volta do espelho refaz
      if (['FGTS', 'HON'].includes(d.get('tipo'))) continue;
      const links = await linksDe((/-(\d+)$/.exec(d.id) || [])[1]);
      for (const token of links) {
        const doisNoMes = ['DAE', 'DAM'].includes(d.get('tipo')) && /^da[em]-(\d+-)?\d{4}-\d{2}-\d+$/.test(d.id);
        const id = doisNoMes ? await require('./envios-do-nads').idDaGuiaLevada(novoDe(token, 'guias'), d.id, d.data()) : d.id;
        if (!id) continue;
        const novo = novoDe(token, 'guias').doc(id);
        if (!doisNoMes && (await novo.get()).exists) continue;
        // o PDF antes da guia (a guia diz temPdf)
        for (const p of (await d.ref.collection('pdf').get()).docs) await novo.collection('pdf').doc(p.id).set(p.data());
        await novo.set(id === d.id ? d.data() : Object.assign({}, d.data(), { id }));
        levados++;
        await dormir(pausaMs);
      }
    }

    const documentos = ref.collection('documentos');
    for (const tipo of ['enviado', 'mandado']) {
      for (const d of (await documentos.where('tipo', '==', tipo).get()).docs) {
        const links = await linksDe(tipo === 'enviado' ? (/^env-(\d+)-/.exec(d.id) || [])[1] : (await recebido(d.id)).codigo);
        for (const token of links) {
          const col = novoDe(token, 'documentos');
          if ((await col.doc(d.id).get()).exists) continue;
          for (let n = 0; n < Number(d.get('partes') || 0); n++) {
            const p = await documentos.doc(d.id + '~' + n).get();
            if (!p.exists) throw new Error('falta um pedaço de ' + d.id);
            await col.doc(d.id + '~' + n).set(p.data());
          }
          await col.doc(d.id).set(d.data());
          levados++;
          await dormir(pausaMs);
        }
      }
    }

    // os recibos por último: só então o recebido aponta para o link novo
    for (const d of (await ref.collection('envios').get()).docs) {
      const rec = await recebido(d.id);
      const links = await linksDe(rec.codigo);
      for (const token of links) {
        const novo = novoDe(token, 'envios').doc(d.id);
        if ((await novo.get()).exists) continue;
        // lido de novo: a equipe pode ter recusado ou aprovado durante a cópia
        await novo.set((await d.ref.get()).data() || d.data());
        levados++;
        await dormir(pausaMs);
      }
      if (links.length && rec.token === ref.id) await db.collection('areaClienteRecebidos').doc(d.id).set({ token: links[0] }, { merge: true });
    }
    if (levados) log('Área do Cliente: link trocado, ' + levados + ' guia(s), documento(s) e recibo(s) levados para o novo');
    return true;
  } catch (e) { log('Área do Cliente: as guias e os documentos não foram para o link novo -', e.message); return false; }
}

/**
 * Apaga o espelho dos links que não existem mais: o nads revoga (e troca) apagando areasCliente/{token}, mas as
 * subcoleções (resumo, guias + pdf, agenda, envios, chamados, documentos) ficam. listDocuments() traz também esses
 * tokens sem documento ("missing"). Em lotes, com pausa entre eles, e confere de novo antes de apagar (um link criado
 * agora há pouco não é órfão). `vivos`: os tokens que o ouvinte conhece; `so`: só estes tokens (o link que acabou de
 * sumir). Devolve os tokens apagados.
 */
async function limparEspelhosOrfaos(db, vivos, log, { so = null, lote = 20, pausaMs = 1000, pausaDaCopiaMs = Math.min(pausaMs, 300) } = {}) {
  const col = db.collection('areasCliente');
  const refs = so ? so.map(t => col.doc(t)) : await col.listDocuments();
  const candidatos = refs.filter(r => R.tokenValido(r.id) && !vivos.has(r.id));
  const apagados = [];
  for (let i = 0; i < candidatos.length; i += lote) {
    for (const ref of candidatos.slice(i, i + lote)) {
      if ((await ref.get()).exists) continue;
      // sem a cópia, o antigo fica para a varredura do dia seguinte (sem o documento do link, o cliente já não o lê)
      if (!(await levarAtendimentos(db, ref, log)) || !(await levarGuiasEDocumentos(db, ref, log, pausaDaCopiaMs))) continue;
      await db.recursiveDelete(ref);
      apagados.push(ref.id);
    }
    if (i + lote < candidatos.length) await dormir(pausaMs);
  }
  if (apagados.length) log('Área do Cliente: espelho de ' + apagados.length + ' link(s) revogado(s) apagado(s) (' + apagados.map(t => t.slice(0, 6) + '…').join(', ') + ')');
  return apagados;
}

// o cadastro que o ouvinte daqui já guarda, para os outros módulos do mesmo robô (09/12/2026, o WhatsApp: "ta lendo
// cadastro"): null enquanto a primeira leitura não chegou (quem pergunta lê do banco)
let cadastroOuvido = null;
/** O documento do cadastro pelo código, sem ler o banco; undefined = o ouvinte não está pronto (leia do banco). */
const cadastroDoCodigo = codigo => (cadastroOuvido ? cadastroOuvido.get(Number(codigo)) || null : undefined);

/** Todos os documentos do cadastro já ouvidos (22/12/2026, o WhatsApp do contato), sem ler o banco; [] = ainda não chegou. */
const cadastrosOuvidos = () => (cadastroOuvido ? [...cadastroOuvido.values()] : []);

function iniciarAreaDoCliente(db, log) {
  const espelhoDe = token => db.collection('areasCliente').doc(token);
  const core = lerDadosDoCore(log);
  require('./clientes-cache').manterNaMemoria(db, log);   // os clientes ativos: um ouvinte em vez de reler a lista (28/12/2026)
  log('Área do Cliente: ' + core.lista.size + ' empresas e ' + core.dp.size + ' clientes do DP lidos do core');

  // ---------- o que os ouvintes guardam ----------
  const links = new Map();            // token → { codigos, nome }
  const { comAFolhaDoDp } = require('./dp-folha');
  const dpDoBackup = require('./dp-funcionarios').criarDpDoBackup({ log });   // os funcionários do DP, só na memória
  const impostosAntigos = require('./impostos-antigos').criarImpostosAntigos(db, log);   // o valor das guias antigas que estão em Documentos
  const dpGuardado = new Map();       // token → quem veio do DP e já estava no espelho (para quando o backup não abre)
  // os comunicados do escritório aos clientes (22/11/2026, ficha comunicados; o dono: "pode fazer tudo"): id → comunicado
  const comunicados = new Map();
  const pedidosFgts = new Map();      // id → pedido pronto
  const saidasSieg = new Map();       // '<código>_<AAAA-MM>' → as saídas do SIEG do mês (o Faturamento)
  const pgdasPorCodigo = new Map();   // código → o resumo do PGDAS-D da empresa (pgdas/{código}, o robô do e-CAC; 25/11/2026)
  // as notas escrituradas no Alterdata, pelo backup (30/12/2026): a receita de cada mês, de todas as empresas
  const escriturado = require('./faturamento-alterdata').criarFaturamentoAlterdata({ db, core: doCore, log,
    aoMudar: codigos => { for (const c of codigos) for (const t of tokensDaEmpresa(c)) fila.add(t); agendar(); } });
  const notasDoMesSieg = new Map();   // '<código>_<AAAA-MM>' → o resumo das notas do mês (o painel do mês; a nota não fica)
  // as notas de entrada com a destinação (30/12/2026)
  const entradas = require('./area-cliente-entradas').criarEntradas({ db, core: () => doCore(), gravar: (...a) => gravar(...a), espelhoDe: t => espelhoDe(t), tokenValido: R.tokenValido, lerXmls: (c, m) => xmlsDoMes(c, m), log,
    avisar: (codigo, comp, n) => painel.atividade('area-cliente', 'Notas de entrada destinadas pelo cliente — ' + codigo, n + ' notas de ' + comp.slice(5, 7) + '/' + comp.slice(0, 4)) });
  const listaDeNotasSieg = new Map(); // '<código>_<AAAA-MM>' → as notas do mês em lista enxuta (o relatório do dia)
  const logosDasEmpresas = new Map(); // código → a logo (data URL) que o gestor pôs no nads (logosDasEmpresas/{código})
  const cadastroPorCodigo = new Map();
  const cadastroPorSlug = new Map();
  const execucoes = new Map();        // 'codigo|competencia|departamento' → execução
  const chamados = new Map();         // id → chamado interno
  const prontos = { links: false, fgts: false, cadastro: false, rotinas: false, chamados: false };
  const tudoPronto = () => Object.values(prontos).every(Boolean);
  let revogados = null;   // ligado lá embaixo (5): apaga o espelho do link que acabou de sumir
  const tokensDaEmpresa = codigo => [...links.entries()].filter(([, l]) => l.codigos.some(c => String(c) === String(codigo))).map(([t]) => t);

  // os certificados do cofre (plano do Acessórias, 17/11/2026, ficha certificado-digital; frase do dono: "Seguir"): só o que a conta precisa (código, empresa, validade,
  // tipo), lidos de vez em quando; nunca o .pfx, a senha nem o titular cifrado
  // o documentosMensal de cada cliente no mês, guardado por 10 minutos (um link de grupo lê uma vez por empresa) (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino")
  const pendenciasEmCache = new Map();
  async function documentoDoMes(id) {
    const c = pendenciasEmCache.get(id);
    if (c && Date.now() - c.em < 10 * 60 * 1000) return c.doc;
    const s = await db.collection('documentosMensal').doc(id).get();
    const doc = s.exists ? s.data() : null;
    pendenciasEmCache.set(id, { em: Date.now(), doc });
    return doc;
  }
  // os tickets do Mandei ainda não resolvidos (os dos últimos 90 dias), em memória: a conta de quem espera o cliente é do core
  const ticketsAbertos = new Map();

  let certificados = { em: 0, lista: [] };
  async function certificadosDoCofre() {
    if (Date.now() - certificados.em < CLIENTES_VALEM_MS) return certificados.lista;
    // o que sobrou da partida anterior (só código, empresa e validade; nunca a senha), pelo mesmo prazo de 6 h: a religada não relê o cofre
    const guardado = path.join(__dirname, 'listas', 'area-cliente-validades.json');
    if (!certificados.em) {
      try {
        const g = JSON.parse(fs.readFileSync(guardado, 'utf8'));
        if (Array.isArray(g.lista) && g.em <= Date.now() && Date.now() - g.em < CLIENTES_VALEM_MS) { certificados = { em: g.em, lista: g.lista }; return certificados.lista; }
      } catch (e) { /* ainda não há */ }
    }
    try {
      const s = await db.collection('cofre').where('temCertificado', '==', true).get();
      const lista = s.docs.map(d => ({ codigo: d.get('codigo') == null ? null : Number(d.get('codigo')), empresa: String(d.get('empresa') || ''), validade: String(d.get('validade') || ''), temCertificado: true, tipo: String(d.get('tipo') || '') }));
      certificados = { em: Date.now(), lista };
      if (lista.length) { try { fs.mkdirSync(path.dirname(guardado), { recursive: true }); fs.writeFileSync(guardado, JSON.stringify(certificados)); } catch (e) { /* só o atalho */ } }
    } catch (e) { log('Área do Cliente: os certificados do cofre não vieram -', e.message); }
    return certificados.lista;
  }

  // os clientes do Entregas (nome, CPF/CNPJ, enquadramento): lidos de vez em quando, não a cada volta
  let clientes = { em: 0, mapa: new Map() };
  async function clientesDoEntregas() {
    if (Date.now() - clientes.em < CLIENTES_VALEM_MS) return clientes.mapa;
    try {
      const mapa = new Map();
      (await require('./clientes-cache').clientesAtivos(db)).forEach(d => {
        const c = d.data();
        // o _id (o documento clientes/{id}) serve ao documentosMensal/{id}_{AAAA-MM} (17/11/2026, ficha o-que-falta-mandar); não sai no espelho
        if (c.codigoOrigem != null && String(c.codigoOrigem).trim()) mapa.set(String(c.codigoOrigem).trim(), Object.assign({ _id: d.id }, c));
      });
      clientes = { em: Date.now(), mapa };
    } catch (e) { log('Área do Cliente: clientes do Entregas não vieram -', e.message); }
    return clientes.mapa;
  }

  /** O cadastro do código; a filial com o nome da matriz usa o mesmo, achado pelo nome. */
  function cadastroDoCodigo(cod) {
    const li = core.lista.get(cod) || null;
    return cadastroPorCodigo.get(cod) || (li ? cadastroPorSlug.get(R.slug(li.nome)) : null) || null;
  }

  /** A empresa do código: nome e CNPJ (Entregas → cadastro do nads → lista), o regime que vale e o cliente do DP. */
  function empresaDoCodigo(codigo, mapaClientes, link) {
    const cod = Number(codigo);
    const cl = mapaClientes.get(String(cod)) || null;
    const li = core.lista.get(cod) || null;
    const cad = cadastroDoCodigo(cod);
    return {
      codigo: cod,
      nome: (cl && cl.nome) || (cad && cad.nome) || (li && li.nome) || (link && link.codigos.length === 1 && link.nome) || 'Empresa ' + cod,
      cnpj: limparDocumento((cl && cl.documento) || (cad && cad.cnpj) || ''),
      regime: R.regimeQueVale({ cadastro: cad, entregas: cl, lista: li }),
      dp: core.dp.get(cod) || null,
    };
  }

  // ---------- gravar só o que mudou ----------
  const hashes = new Map();           // 'token/caminho' → hash do que está no espelho
  const fgtsNoEspelho = new Map();    // token → Set(ids das guias do FGTS no espelho)
  const historicoLido = new Set();    // tokens cujos chamados antigos já foram lidos
  const chamadosAntigos = new Map();  // id → chamado fora dos 400 mais recentes
  const pdfsNoEspelho = new Map();    // 'token/guias/id' → hash da guia cujo PDF está lá

  /** O hash do que já está no espelho (da memória; depois de religar, lendo o documento uma vez). */
  async function hashAtual(ref, chave) {
    if (hashes.has(chave)) return hashes.get(chave);
    const s = await ref.get();
    const h = s.exists ? R.hashDoEspelho(s.data()) : '';
    hashes.set(chave, h);
    return h;
  }

  async function gravar(token, caminho, doc, tipo) {
    R.conferirListaBranca(tipo, doc);
    const ref = espelhoDe(token).collection(caminho.split('/')[0]).doc(caminho.split('/')[1]);
    const chave = token + '/' + caminho;
    const novo = R.hashDoEspelho(doc);
    if (await hashAtual(ref, chave) === novo) return false;
    await ref.set(doc);
    hashes.set(chave, novo);
    return true;
  }

  function esquecer(token) {
    for (const m of [hashes, pdfsNoEspelho, pagasNoEspelho]) for (const k of [...m.keys()]) if (k.startsWith(token + '/')) m.delete(k);
    pagasConferidas.delete(token);
    fgtsNoEspelho.delete(token);
    honNoEspelho.delete(token);
    dpNoEspelho.delete(token);
    historicoLido.delete(token);
    for (const c of (links.get(token) || { codigos: [] }).codigos || []) entradas.esquecer(Number(c));
  }

  // a guia do FGTS que o portal mostrou com o valor zerado (28/12/2026): o valor sai do PDF, lido uma vez por guia
  const valoresDoFgts = new Map();
  const valorDoPdfDoFgts = async bytes => R.valorNaGuiaDoFgts(((await require('./arquivador-novo').montarEntrada('guia.pdf', 'guia.pdf', bytes)).texto || []).join('\n'));
  async function valoresDoFgtsPeloPdf(codigos) {
    const doLink = new Set(codigos.map(String));
    for (const p of [...pedidosFgts.values()]) {
      if (!doLink.has(String(p.codigo)) || !R.semValorDoFgts(p)) continue;
      const chave = p.id + '|' + p.pdfNome + '|' + (p.fimEm || '');
      if (!valoresDoFgts.has(chave)) {
        try {
          const arq = await db.collection('pedidosFgts').doc(p.id).collection('arquivo').doc('pdf').get();
          const b64 = arq.exists ? arq.get('base64') : '';
          valoresDoFgts.set(chave, b64 ? await valorDoPdfDoFgts(Buffer.from(b64, 'base64')) : null);
        } catch (e) { log('Área do Cliente: não li o valor da guia do FGTS', p.id, '-', e.message); continue; }
      }
      const lido = valoresDoFgts.get(chave);
      if (lido) pedidosFgts.set(p.id, Object.assign({}, p, { valor: lido.valor, vencimento: p.vencimento || lido.vencimento || '' }));
    }
  }

  // ---------- 1. o espelho de um link ----------
  async function espelharGuia(token, g) {
    const ref = espelhoDe(token).collection('guias').doc(g.id);
    const chave = token + '/guias/' + g.id;
    let guia = g;
    if (guia.temPdf) {
      const assinatura = R.assinaturaDoPdf(guia);
      let pdfOk = pdfsNoEspelho.get(chave) === assinatura;
      if (!pdfOk && !pdfsNoEspelho.has(chave)) {
        // depois de religar: se a guia do espelho é a mesma (número, valor, vencimento) e os pedaços estão todos lá, o
        // PDF é o mesmo — não baixa de novo
        const s = await ref.get();
        if (s.exists) {
          hashes.set(chave, R.hashDoEspelho(s.data()));
          if (s.get('temPdf') === true && R.assinaturaDoPdf(s.data()) === assinatura) {
            const ps = await ref.collection('pdf').select('n', 'total').get();
            pdfOk = ps.size > 0 && ps.docs.every(d => d.get('total') === ps.size);
          }
        }
      }
      if (!pdfOk) {
        const arq = await db.collection('pedidosFgts').doc(g.id).collection('arquivo').doc('pdf').get();
        const b64 = arq.exists ? arq.get('base64') : '';
        if (b64) {
          // o PDF antes da guia (a guia diz temPdf); pedaços velhos de uma guia anterior saem
          const pedacos = R.pedacosDoPdf(b64);
          const velhos = await ref.collection('pdf').select().get();
          for (const p of pedacos) await ref.collection('pdf').doc(String(p.n)).set(R.conferirListaBranca('pdf', p));
          await Promise.all(velhos.docs.filter(d => Number(d.id) >= pedacos.length).map(d => d.ref.delete()));
          pdfOk = true;
        } else guia = Object.assign({}, guia, { temPdf: false });
      }
      if (pdfOk) pdfsNoEspelho.set(chave, assinatura);
    }
    // a paga continua paga quando a guia do FGTS é regravada igual (o mesmo valor e vencimento) (plano do Acessórias, 18/11/2026, ficha guia-paga-confirmada; frase do dono: "Seguir")
    const paga = pagasNoEspelho.get(chave);
    if (paga && paga.valor === guia.valor && paga.vencimento === guia.vencimento) guia = Object.assign({}, guia, { pagoEm: paga.pagoEm });
    return gravar(token, 'guias/' + g.id, guia, 'guia');
  }

  // ---------- a guia paga pelo extrato (plano do Acessórias, 18/11/2026, ficha guia-paga-confirmada; frase do dono: "Seguir") ----------
  // Só quando os lançamentos de alguma empresa do link mudaram (o cache dos extratos renova a cada 6 h) e só para as
  // empresas com extrato: lê as guias do link uma vez, acha as pagas (core: o mesmo valor perto do vencimento; na dúvida
  // não marca) e grava só o campo pagoEm (update), sem tocar no resto: as de DAS/DAE são do envios-do-nads.js. Nunca
  // tira um pagoEm. A guia regravada pelo envios-do-nads.js (ref.set) perde o pagoEm e volta a ser conferida no próximo
  // extrato; a retificada (outro valor) não herda.
  const pagasNoEspelho = new Map(); // token/guias/id -> { pagoEm, valor, vencimento }
  const pagasConferidas = new Map(); // token -> a assinatura dos extratos da última conferência
  async function marcarGuiasPagas(token, empresas) {
    const comExtrato = empresas.filter(e => lancamentosEmCache.has(e.codigo));
    if (!comExtrato.length) return 0;
    const assinatura = comExtrato.map(e => e.codigo + ':' + ((entradasEmCache.get(e.codigo) || {}).em || 0)).join('|');
    if (pagasConferidas.get(token) === assinatura) return 0;
    const P = doCore();
    const snap = await espelhoDe(token).collection('guias').get();
    let marcadas = 0;
    for (const e of comExtrato) {
      const sufixo = '-' + e.codigo;
      // o boleto dos honorários nunca vira "pago" (24/11/2026, ficha 50; o dono: "Só o boleto, sem 'pago'")
      const guias = snap.docs.filter(d => d.id.endsWith(sufixo) && d.get('tipo') !== 'HON').map(d => Object.assign({ id: d.id }, d.data()));
      if (!guias.length) continue;
      const pagas = P.guiasPagasPeloExtrato(guias, P.saidasDosMeses(lancamentosEmCache.get(e.codigo)));
      for (const [id, pagoEm] of pagas) {
        const g = guias.find(x => x.id === id);
        const ref = espelhoDe(token).collection('guias').doc(id);
        await ref.update({ pagoEm });
        const { id: _id, ...doc } = g;
        hashes.set(token + '/guias/' + id, R.hashDoEspelho(Object.assign({}, doc, { pagoEm })));
        pagasNoEspelho.set(token + '/guias/' + id, { pagoEm, valor: g.valor, vencimento: g.vencimento });
        log('Área do Cliente: guia paga pelo extrato -', e.codigo + ' ' + e.nome, id, pagoEm);
        marcadas++;
      }
      // as que já estavam pagas (depois de religar): a do FGTS regravada igual continua paga
      for (const g of guias) if (g.pagoEm && !pagasNoEspelho.has(token + '/guias/' + g.id)) pagasNoEspelho.set(token + '/guias/' + g.id, { pagoEm: g.pagoEm, valor: g.valor, vencimento: g.vencimento });
    }
    pagasConferidas.set(token, assinatura);
    if (marcadas) painel.atividade('area-cliente', 'Guias pagas pelo extrato', marcadas + (marcadas === 1 ? ' guia marcada' : ' guias marcadas') + ' como paga na Área do Cliente');
    return marcadas;
  }

  /** Tira do espelho as guias do FGTS que saíram (só tipo FGTS: as de DAS/DAE são do envios-do-nads.js). */
  async function limparGuiasDoFgts(token, ids) {
    let antes = fgtsNoEspelho.get(token);
    if (!antes) antes = new Set((await espelhoDe(token).collection('guias').where('tipo', '==', 'FGTS').select().get()).docs.map(d => d.id));
    for (const id of antes) {
      if (ids.has(id)) continue;
      await db.recursiveDelete(espelhoDe(token).collection('guias').doc(id));
      hashes.delete(token + '/guias/' + id);
      pdfsNoEspelho.delete(token + '/guias/' + id);
    }
    fgtsNoEspelho.set(token, ids);
  }

  // ---------- os boletos dos honorários (24/11/2026, ficha 50; o dono: "Só o boleto, sem 'pago'") ----------
  // Só os já ENVIADOS por e-mail ao cliente (financeiroBoletos, envio.status 'enviado'), pelo contrato
  // (financeiroHonorarios/{contratoId}.codigo = o código da empresa). Ficam em guias/hon-{AAAA-MM}-{cód}, com o PDF em
  // guias/{id}/pdf/{n} como as do FGTS; o site os separa das guias de imposto. Nunca pagoEm (marcarGuiasPagas pula).
  const boletosHon = new Map();   // id -> o boleto
  const contratosHon = new Map(); // contratoId -> código da empresa (texto)
  const pixHon = new Map();       // 'contratoId|AAAA-MM' -> o Pix copia e cola do boleto do Efí (24/11/2026)
  const honNoEspelho = new Map(); // token -> Set(ids das guias HON no espelho)

  async function espelharHonorario(token, guia, boletoId) {
    const ref = espelhoDe(token).collection('guias').doc(guia.id);
    const chave = token + '/guias/' + guia.id;
    let g = guia;
    if (g.temPdf) {
      const assinatura = R.assinaturaDoPdf(g) + '|' + boletoId;
      let pdfOk = pdfsNoEspelho.get(chave) === assinatura;
      if (!pdfOk && !pdfsNoEspelho.has(chave)) {
        // depois de religar: a mesma guia (valor, vencimento) com os pedaços todos lá não baixa de novo
        const s = await ref.get();
        if (s.exists) {
          hashes.set(chave, R.hashDoEspelho(s.data()));
          if (s.get('temPdf') === true && R.assinaturaDoPdf(s.data()) === R.assinaturaDoPdf(g)) {
            const ps = await ref.collection('pdf').select('n', 'total').get();
            pdfOk = ps.size > 0 && ps.docs.every(d => d.get('total') === ps.size);
          }
        }
      }
      if (!pdfOk) {
        try {
          const bref = db.collection('financeiroBoletos').doc(boletoId);
          const buffer = await require('./lote-dp').bufferDoArquivo(bref, boletosHon.get(boletoId) || {});
          const pedacos = R.pedacosDoPdf(buffer.toString('base64'));
          const velhos = await ref.collection('pdf').select().get();
          for (const p of pedacos) await ref.collection('pdf').doc(String(p.n)).set(R.conferirListaBranca('pdf', p));
          await Promise.all(velhos.docs.filter(d => Number(d.id) >= pedacos.length).map(d => d.ref.delete()));
          pdfOk = true;
        } catch (e) {
          log('Área do Cliente: o PDF do boleto de honorários não veio -', guia.id, e.message);
          g = Object.assign({}, g, { temPdf: false });
        }
      }
      if (pdfOk) pdfsNoEspelho.set(chave, assinatura);
    }
    return gravar(token, 'guias/' + guia.id, g, 'guia');
  }

  /** Tira do espelho os boletos de honorários que saíram (só tipo HON). */
  async function limparHonorarios(token, ids) {
    let antes = honNoEspelho.get(token);
    if (!antes) antes = new Set((await espelhoDe(token).collection('guias').where('tipo', '==', 'HON').select().get()).docs.map(d => d.id));
    for (const id of antes) {
      if (ids.has(id)) continue;
      await db.recursiveDelete(espelhoDe(token).collection('guias').doc(id));
      hashes.delete(token + '/guias/' + id);
      pdfsNoEspelho.delete(token + '/guias/' + id);
    }
    honNoEspelho.set(token, ids);
  }

  /** Um chamado no espelho de um link (se o link dele foi trocado, o chamado passa a ser do link novo). */
  async function espelharChamado(id, c, token) {
    if (c.token !== token) {
      await db.collection('chamados').doc(id).update({ token }).catch(e => log('Área do Cliente: chamado', id, 'não mudou de link -', e.message));
      c.token = token;
    }
    return gravar(token, 'chamados/' + id, R.chamadoDoCliente(R.chamadoInterno(id, c)), 'chamado');
  }

  // ---------- 6. o Registro ----------
  const dpNoEspelho = new Map();      // token → Set(ids dos documentos do DP no espelho)
  const caminhosDp = new Map();       // 'token/id' → { arquivo, nome } dos meses antigos (ficha 37: o PDF sob pedido)
  const servidosDp = new Set();       // 'token/id' dos antigos já entregues (os pedaços estão no espelho)
  const dpDoMes = new Map();          // 'AAAA-MM' → { em, clientes } (a lista dpArquivos do mês)
  const guiasLidas = new Map();       // 'origem|id|tamanho' → as guias do FGTS lidas daquele PDF
  const informesLidos = new Map();    // 'inf|caminho|tamanho|data' → o informe é da empresa? (ficha 37)
  const folhasLidas = new Map();      // 'folha|id|tamanho' → { holerites, ferias } lidos daquele PDF (13/11/2026)

  /**
   * Os holerites e a previsão de férias de um PDF do DP (folhaLida.ts), lidos uma vez por arquivo. O CPF do holerite só
   * fica nesta memória (serve para achar a pessoa); para o espelho vai o que a lista branca deixa.
   */
  async function folhaDoPdf(chave, bytes) {
    if (folhasLidas.has(chave)) return folhasLidas.get(chave);
    let lido = { holerites: [], ferias: null };
    try {
      const P = doCore();
      const paginas = await P.itensDoPdf(new Uint8Array(bytes));
      lido = { holerites: P.holeritesDasPaginas(paginas), ferias: P.feriasDasPaginas(paginas) };
    } catch (e) { log('Registro: não li a folha ' + chave + ' -', e.message); }
    folhasLidas.set(chave, lido);
    return lido;
  }

  async function arquivosDoDp(mes) {
    const c = dpDoMes.get(mes);
    if (c && Date.now() - c.em < DP_VALE_MS) return c.clientes;
    let clientesDoMes = {};
    try { const s = await db.collection('dpArquivos').doc(mes).get(); clientesDoMes = (s.exists && s.get('clientes')) || {}; } catch (e) { log('Registro: dpArquivos/' + mes + ' não veio -', e.message); }
    dpDoMes.set(mes, { em: Date.now(), clientes: clientesDoMes });
    return clientesDoMes;
  }

  /** As guias do FGTS de um PDF (o "Detalhe da Guia Emitida"), lidas uma vez por arquivo. */
  async function guiasDoPdf(chave, bytes) {
    if (guiasLidas.has(chave)) return guiasLidas.get(chave);
    let guias = [];
    try {
      const P = doCore();
      guias = P.guiasDoFgtsDasLinhas(P.linhasDaGuiaDoFgts(await P.itensDoPdf(new Uint8Array(bytes))));
    } catch (e) { log('Registro: não li a guia do FGTS ' + chave + ' -', e.message); }
    guiasLidas.set(chave, guias);
    return guias;
  }

  /** O id do documento no espelho, a partir do id do arquivo no Drive (só letras, números, - e _). */
  const idDoDocumentoDp = i => 'dp-' + String(i).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 120);
  /** Quantos pedaços de base64 (como os do PDF da guia) o arquivo de tantos bytes dá. */
  const pedacosDe = bytes => { const t = Math.floor(R.PEDACO_PDF / 4) * 4; return Math.max(1, Math.ceil((4 * Math.ceil(bytes / 3)) / t)); };

  // ---------- o acervo do escritório (plano do Acessórias, 17/11/2026, ficha documentos-do-escritorio; frase do dono: "Pasta fixa") ----------
  // A pasta fixa <ano>\<cód> - nome\ÁREA DO CLIENTE\DO ESCRITÓRIO\ (e as subpastas FISCAL, DP, CONTÁBIL, SOCIETÁRIO) de
  // cada empresa do link: o que a equipe pôs lá vai para a Central de documentos › Do escritório. A pasta não é criada:
  // sem ela, nada. O arquivo só é lido quando muda (o tamanho e a data); o que sai da pasta sai do espelho.
  const escritorioNoEspelho = new Map();
  // a NFS-e dos honorários (24/11/2026, ficha 50, segunda etapa; o dono: "Depois do boleto"): as notas autorizadas em
  // produção dos últimos 6 meses (nfseEmissoes, o robô da nuvem emite), por empresa tomadora; o PDF desenhado do XML como no
  // nads (pdfDaDanfse), uma vez por nota. Vão para a Central › Do escritório, junto do acervo
  const notasHon = new Map();     // id → { id, empresaCodigo, numeroNfse, competencia, autorizadaEm, xmlNfse }
  const pdfsDasNotas = new Map(); // id → Buffer do PDF
  const MESES_DA_NOTA = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function nomeDaNotaDeHonorarios(n) {
    const c = String(n.competencia || '');
    const mes = /^\d{4}-\d{2}/.test(c) ? ' - honorários de ' + MESES_DA_NOTA[Number(c.slice(5, 7)) - 1] + ' de ' + c.slice(0, 4) : ' - honorários';
    return ('NFS-e ' + String(n.numeroNfse || '').trim() + mes).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
  }
  async function espelharDoEscritorio(token, empresas) {
    let gravados = 0;
    const vivos = new Set();
    let leituraFalhou = false;
    for (const e of empresas) {
      let arquivos = [];
      try { arquivos = await arquivosDoEscritorio(e.codigo); }
      catch (err) { leituraFalhou = true; log('Do escritório: a pasta da ' + e.codigo + ' não foi lida, nada sai do espelho -', err.message); }
      for (const d of arquivos) {
        if (vivos.has(d.id)) continue;
        const doc = { tipo: 'escritorio', id: d.id, nome: d.nome, area: d.area, enviadoEm: d.enviadoEm, tamanho: d.tamanho, partes: d.tamanho > MAIOR_ARQUIVO_DP ? 0 : pedacosDe(d.tamanho) };
        const ref = espelhoDe(token).collection('documentos').doc(d.id);
        if (await hashAtual(ref, token + '/documentos/' + d.id) === R.hashDoEspelho(doc)) { vivos.add(d.id); continue; }
        if (doc.partes) {
          let bytes;
          try { bytes = fs.readFileSync(d.arquivo); } catch (err) { vivos.add(d.id); continue; } // ainda não sincronizou neste PC: o que está no espelho fica
          doc.tamanho = bytes.length;
          if (bytes.length > MAIOR_ARQUIVO_DP) doc.partes = 0;
          else {
            const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
            doc.partes = pedacos.length;
            const col = espelhoDe(token).collection('documentos');
            for (const pd of pedacos) await col.doc(d.id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: d.id }));
            const velhos = await col.where('de', '==', d.id).select().get();
            await Promise.all(velhos.docs.filter(x => Number(x.id.split('~')[1]) >= pedacos.length).map(x => x.ref.delete()));
          }
        }
        if (await gravar(token, 'documentos/' + d.id, doc, 'documentoEscritorio')) gravados++;
        vivos.add(d.id);
      }
    }
    // as notas dos honorários das empresas do link (um erro numa nota não para o resto)
    const codigos = new Set(empresas.map(e => Number(e.codigo)));
    for (const n of notasHon.values()) {
      if (!codigos.has(Number(n.empresaCodigo))) continue;
      const id = 'nfse-' + String(n.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100);
      if (vivos.has(id)) continue;
      try {
        if (!pdfsDasNotas.has(id)) pdfsDasNotas.set(id, Buffer.from(await doCore().pdfDaDanfse(n.xmlNfse)));
        const bytes = pdfsDasNotas.get(id);
        if (bytes.length > MAIOR_ARQUIVO_DP) continue;
        const doc = { tipo: 'escritorio', id, nome: nomeDaNotaDeHonorarios(n), area: 'contabil', enviadoEm: String(n.autorizadaEm || ''), tamanho: bytes.length, partes: pedacosDe(bytes.length) };
        const ref = espelhoDe(token).collection('documentos').doc(id);
        if (await hashAtual(ref, token + '/documentos/' + id) !== R.hashDoEspelho(doc)) {
          const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
          doc.partes = pedacos.length;
          const col = espelhoDe(token).collection('documentos');
          for (const pd of pedacos) await col.doc(id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: id }));
          if (await gravar(token, 'documentos/' + id, doc, 'documentoEscritorio')) gravados++;
        }
        vivos.add(id);
      } catch (err) { log('Área do Cliente: a NFS-e dos honorários não foi para a Central -', n.id, err.message); }
    }
    let antes = escritorioNoEspelho.get(token);
    if (!antes) antes = new Set((await espelhoDe(token).collection('documentos').where('tipo', '==', 'escritorio').select().get()).docs.map(x => x.id));
    const { saem, ficam } = saidaDoEscritorio(antes, vivos, leituraFalhou);
    for (const id of saem) await apagarDocumentoDp(token, id);
    escritorioNoEspelho.set(token, ficam);
    return gravados;
  }

  // ---------- as certidões (plano do Acessórias, 18/11/2026, ficha certidoes) ----------
  // A última certidão de cada órgão de <ano>\<cód> - nome\SOCIETÁRIO\CERTIDÕES\<ÓRGÃO> (a pasta do arquivador, deste ano e
  // do anterior: certidoesDaPasta), com a validade do nome do arquivo. O id é por empresa e órgão: a certidão nova substitui a velha no espelho.
  const certidoesNoEspelho = new Map();
  async function espelharCertidoes(token, empresas) {
    let gravados = 0;
    const vivos = new Set();
    for (const e of empresas) {
      for (const c of await certidoesDaPasta(e.codigo)) {
        const doc = { tipo: 'certidao', id: c.id, nome: 'Certidão ' + c.orgao + '.pdf', orgao: c.orgao, validoAte: c.validoAte || '', tamanho: c.tamanho, partes: c.tamanho > MAIOR_ARQUIVO_DP ? 0 : pedacosDe(c.tamanho) };
        // a mesma certidão (o mesmo arquivo) não é lida de novo: o hash leva o nome do arquivo e a data dele
        const marca = Object.assign({}, doc, { de: c.nome + '|' + c.modificadoEm });
        const ref = espelhoDe(token).collection('documentos').doc(c.id);
        if (await hashAtual(ref, token + '/documentos/' + c.id) === R.hashDoEspelho(doc) && certidoesLidas.get(token + '/' + c.id) === marca.de) { vivos.add(c.id); continue; }
        if (doc.partes) {
          let bytes;
          try { bytes = fs.readFileSync(c.arquivo); } catch (err) { vivos.add(c.id); continue; } // o que está no espelho fica
          doc.tamanho = bytes.length;
          if (bytes.length > MAIOR_ARQUIVO_DP) doc.partes = 0;
          else {
            const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
            doc.partes = pedacos.length;
            const col = espelhoDe(token).collection('documentos');
            for (const pd of pedacos) await col.doc(c.id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: c.id }));
            const velhos = await col.where('de', '==', c.id).select().get();
            await Promise.all(velhos.docs.filter(x => Number(x.id.split('~')[1]) >= pedacos.length).map(x => x.ref.delete()));
          }
        }
        if (await gravar(token, 'documentos/' + c.id, doc, 'documentoCertidao')) gravados++;
        certidoesLidas.set(token + '/' + c.id, marca.de);
        vivos.add(c.id);
      }
    }
    let antes = certidoesNoEspelho.get(token);
    if (!antes) antes = new Set((await espelhoDe(token).collection('documentos').where('tipo', '==', 'certidao').select().get()).docs.map(x => x.id));
    for (const id of antes) if (!vivos.has(id)) await apagarDocumentoDp(token, id);
    certidoesNoEspelho.set(token, vivos);
    return gravados;
  }
  // o arquivo de cada certidão já publicada (nome|data): a certidão nova com o mesmo tamanho também é lida
  const certidoesLidas = new Map();

  async function apagarDocumentoDp(token, id) {
    const col = espelhoDe(token).collection('documentos');
    const pedacos = await col.where('de', '==', id).select().get();
    await Promise.all(pedacos.docs.map(d => d.ref.delete()));
    await col.doc(id).delete();
    hashes.delete(token + '/documentos/' + id);
    servidosDp.delete(token + '/' + id);
    caminhosDp.delete(token + '/' + id);
  }

  /**
   * O Registro do link: os funcionários pelas guias do FGTS (as do robô do FGTS e as da pasta FGTS do Drive) e os
   * documentos do DP dos últimos meses. Grava só o que mudou; o arquivo só é lido do Drive quando muda (o tamanho).
   */
  async function espelharPessoal(token, link, empresas, hoje) {
    const P = doCore();
    let gravados = 0;
    // os funcionários: as guias do robô do FGTS (pedidosFgts, com o PDF no banco)
    const guias = [];
    for (const g of R.guiasDoFgtsDoLink([...pedidosFgts.values()], link.codigos, hoje, MESES_DO_REGISTRO).filter(x => x.temPdf)) {
      const chave = 'fgts|' + g.id + '|' + R.assinaturaDoPdf(g);
      if (!guiasLidas.has(chave)) {
        const arq = await db.collection('pedidosFgts').doc(g.id).collection('arquivo').doc('pdf').get().catch(() => null);
        const b64 = arq && arq.exists ? arq.get('base64') : '';
        if (!b64) { guiasLidas.set(chave, []); continue; }
        await guiasDoPdf(chave, Buffer.from(b64, 'base64'));
      }
      guias.push(...guiasLidas.get(chave));
    }
    // os documentos do DP dos últimos meses, de cada empresa do link
    // (ficha 37, 24/11/2026) a lista vai a 12 meses; o PDF fica só nos 3 recentes, os outros vêm sob pedido
    const mesesNaLista = P.MESES_NA_LISTA_DP || MESES_DO_DP;
    const meses = Array.from({ length: mesesNaLista }, (_, k) => R.competenciaDe(new Date(hoje.getFullYear(), hoje.getMonth() - k, 1)));
    const deHoje = R.competenciaDe(hoje);
    const recente = c => (P.mesComArquivoDp ? P.mesComArquivoDp(c, deHoje, MESES_DO_DP) : true);
    const docs = [];
    for (const mes of meses) {
      const clientesDoMes = await arquivosDoDp(mes);
      for (const e of empresas) {
        const lista = (clientesDoMes[String(e.codigo)] || {}).arquivos || [];
        for (const a of lista) {
          if (!a || !a.i || !a.n || !P.ehDoDp(String(a.c || ''))) continue;
          const pasta = pastaDoCliente(mes.slice(0, 4), e.codigo, e.nome);
          docs.push({ id: idDoDocumentoDp(a.i), nome: String(a.n).slice(0, 200), pasta: String(a.c), categoria: P.categoriaDoArquivoDp(String(a.n), String(a.c)), competencia: mes,
            tamanho: Number(a.s) || 0, arquivo: path.join(pasta, ...String(a.c).split('/'), String(a.n)) });
        }
      }
    }
    // o informe de rendimentos que a empresa emite aos funcionários (ficha 37; o dono, 24/11/2026: "Sim, pelo CNPJ"): da
    // pasta CONTÁBIL/INFORME DE RENDIMENTOS dos dois últimos anos-base, só os em que a fonte pagadora é a própria empresa
    // (o CNPJ escrito no PDF; os dos bancos ficam de fora). Cada PDF é lido uma vez (pelo caminho, tamanho e data)
    for (const e of empresas) {
      if (!P.informeDaEmpresa || !ehCnpj(e.cnpj || '')) continue;
      for (const ano of [hoje.getFullYear() - 1, hoje.getFullYear()]) {
        const raiz = path.join(DRIVE, String(ano));
        let cliente = null;
        try { cliente = fs.readdirSync(raiz, { withFileTypes: true }).find(d => d.isDirectory() && d.name.startsWith(e.codigo + ' - ')); } catch (err) { continue; }
        if (!cliente) continue;
        const pasta = path.join(raiz, cliente.name, 'CONTÁBIL', 'INFORME DE RENDIMENTOS', String(ano));
        let nomes = [];
        try { nomes = fs.readdirSync(pasta).filter(n => /\.pdf$/i.test(n) && P.anoDoInforme(n) === ano); } catch (err) { continue; }
        for (const nome of nomes) {
          const arquivo = path.join(pasta, nome);
          let st;
          try { st = fs.statSync(arquivo); } catch (err) { continue; }
          const chave = 'inf|' + arquivo + '|' + st.size + '|' + st.mtimeMs;
          if (!informesLidos.has(chave)) {
            let daEmpresa = false;
            try { daEmpresa = P.informeDaEmpresa(P.textoDoPdf(await P.itensDoPdf(new Uint8Array(fs.readFileSync(arquivo)))), e.cnpj); } catch (err) { log('Registro: não li o informe ' + nome + ' -', err.message); }
            informesLidos.set(chave, daEmpresa);
          }
          if (!informesLidos.get(chave)) continue;
          const id = 'inf-' + require('crypto').createHash('sha1').update(arquivo).digest('hex').slice(0, 24);
          docs.push({ id, nome: nome.slice(0, 200), pasta: 'CONTÁBIL/INFORME DE RENDIMENTOS', categoria: 'informe', competencia: ano + '-12', tamanho: st.size, arquivo });
        }
      }
    }
    // as guias da pasta FGTS do Drive (o Detalhe da Guia, quando o DP salvou lá)
    for (const d of docs.filter(x => recente(x.competencia) && x.categoria === 'fgts' && /\.pdf$/i.test(x.nome) && x.tamanho <= MAIOR_ARQUIVO_DP)) {
      const chave = 'drive|' + d.id + '|' + d.tamanho;
      if (!guiasLidas.has(chave)) {
        try { await guiasDoPdf(chave, fs.readFileSync(d.arquivo)); } catch (e) { guiasLidas.set(chave, []); }
      }
      guias.push(...guiasLidas.get(chave));
      // o valor e o vencimento da guia, na linha da Central (28/12/2026)
      if (!valoresDoFgts.has(chave)) {
        try { valoresDoFgts.set(chave, await valorDoPdfDoFgts(fs.readFileSync(d.arquivo))); } catch (e) { continue; }   // ainda não sincronizou
      }
      const lido = valoresDoFgts.get(chave);
      if (lido) d.daGuia = { valor: R.valorEmReais(lido.valor), ...(lido.vencimento ? { vencimento: lido.vencimento } : {}) };
    }
    // (13/11/2026) a folha de verdade: os holerites (a folha e os recibos de salário) e a previsão de férias do DP
    // completam o que as guias dão; sem eles, fica a estimativa pelas guias
    const holerites = [];
    const feriasDaFolha = [];
    for (const d of docs.filter(x => recente(x.competencia) && ['folha', 'recibo', 'ferias'].includes(x.categoria) && /\.pdf$/i.test(x.nome) && x.tamanho <= MAIOR_ARQUIVO_DP)) {
      const chave = 'folha|' + d.id + '|' + d.tamanho;
      if (!folhasLidas.has(chave)) {
        let bytes;
        try { bytes = fs.readFileSync(d.arquivo); } catch (e) { continue; } // ainda não sincronizou neste PC
        await folhaDoPdf(chave, bytes);
      }
      const lido = folhasLidas.get(chave);
      if (d.categoria !== 'ferias') holerites.push(...lido.holerites);
      if (lido.ferias) feriasDaFolha.push(lido.ferias);
    }
    let reg = P.registroComAFolha(P.registroDasGuias(guias), holerites, feriasDaFolha);
    // o cadastro do DP no backup do Alterdata (28/12/2026, dp-funcionarios.js). Sem o backup à mão, quem já tinha vindo dele fica
    const doDp = dpDoBackup.pessoas(link.codigos);
    let folhaDoDp = doDp.folha || [];
    if (doDp.lista) reg = P.registroComODp(reg, doDp.lista, R.isoDaData(hoje));
    else if (!doDp.lendo) {
      if (!dpGuardado.has(token)) {
        const s = await espelhoDe(token).collection('resumo').doc('pessoal').get();
        const doDpEm = campo => (s.get(campo) || []).filter(x => x && x.fonte === 'dp');
        dpGuardado.set(token, { funcionarios: doDpEm('funcionarios'), folha: doDpEm('historico') });
      }
      folhaDoDp = dpGuardado.get(token).folha;
      const tem = new Set(reg.funcionarios.map(f => f.id));
      reg = { ...reg, funcionarios: reg.funcionarios.concat(dpGuardado.get(token).funcionarios.filter(f => !tem.has(f.id))) };
    }
    // o que já está no espelho (uma leitura depois de religar): os que têm o PDF lá ficam como estão quando o mês fica
    // antigo, e os antigos já entregues sob pedido também (ficha 37, 24/11/2026)
    let antes = dpNoEspelho.get(token);
    if (!antes) {
      const s = await espelhoDe(token).collection('documentos').where('tipo', '==', 'dp').select('partes').get();
      antes = new Set(s.docs.map(x => x.id));
      for (const x of s.docs) if (Number(x.get('partes')) > 0) servidosDp.add(token + '/' + x.id);
    }
    const vivos = new Set();
    for (const d of docs) {
      if (vivos.has(d.id)) continue;
      // o mês antigo (ficha 37): só na lista, sob pedido; guarda onde o arquivo está para quando o cliente pedir. O que já
      // foi pedido e entregue (os pedaços no espelho) fica como está
      if (!recente(d.competencia)) {
        caminhosDp.set(token + '/' + d.id, { arquivo: d.arquivo, nome: d.nome });
        if (servidosDp.has(token + '/' + d.id)) { vivos.add(d.id); continue; }
        const velho = { tipo: 'dp', id: d.id, nome: d.nome, categoria: d.categoria, competencia: d.competencia, tamanho: d.tamanho,
          funcionario: P.donoDoArquivo(d.nome, reg.funcionarios), partes: 0, sobPedido: true };
        if (await gravar(token, 'documentos/' + d.id, velho, 'documentoDp')) gravados++;
        vivos.add(d.id);
        continue;
      }
      const doc = { tipo: 'dp', id: d.id, nome: d.nome, categoria: d.categoria, competencia: d.competencia, tamanho: d.tamanho,
        funcionario: P.donoDoArquivo(d.nome, reg.funcionarios), partes: d.tamanho > MAIOR_ARQUIVO_DP ? 0 : pedacosDe(d.tamanho), ...(d.daGuia || {}) };
      const ref = espelhoDe(token).collection('documentos').doc(d.id);
      const chave = token + '/documentos/' + d.id;
      if (await hashAtual(ref, chave) === R.hashDoEspelho(doc)) { vivos.add(d.id); continue; }
      if (doc.partes) {
        let bytes;
        try { bytes = fs.readFileSync(d.arquivo); } catch (e) { continue; } // ainda não sincronizou neste PC: tenta na próxima volta
        doc.tamanho = bytes.length;
        if (bytes.length > MAIOR_ARQUIVO_DP) doc.partes = 0;
        else {
          const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
          doc.partes = pedacos.length;
          const col = espelhoDe(token).collection('documentos');
          for (const pd of pedacos) await col.doc(d.id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: d.id }));
          const velhos = await col.where('de', '==', d.id).select().get();
          await Promise.all(velhos.docs.filter(x => Number(x.id.split('~')[1]) >= pedacos.length).map(x => x.ref.delete()));
        }
      }
      if (await gravar(token, 'documentos/' + d.id, doc, 'documentoDp')) gravados++;
      if (doc.partes > 0) servidosDp.add(token + '/' + d.id);
      vivos.add(d.id);
    }
    // os que saíram (o mês passou dos 12, o arquivo foi tirado da pasta)
    for (const id of antes) if (!vivos.has(id)) await apagarDocumentoDp(token, id);
    dpNoEspelho.set(token, vivos);
    // o cadastro no RH NET da SCI (25/11/2026, robo/rhnet.js): só com config/sci.rhNet, a empresa na lista e o token dela
    const rhnet = await require('./rhnet').cadastrosParaArea(db, link.codigos, log).catch(() => null);
    // os cargos da empresa no RH NET, para o Cargo da admissão (26/11/2026)
    const rhnetCargos = rhnet ? require('./rhnet').cargosParaArea(link.codigos) : [];
    // o backup ainda está sendo lido (o robô acabou de ligar): o resumo fica como está; quando terminar, este link volta à fila
    if (doDp.lendo) return gravados;
    // o resumo do pessoal: só quando tem funcionário, documento ou alguém no RH NET (sem nada, a aba nem aparece para o cliente)
    if (reg.funcionarios.length || vivos.size || (rhnet && rhnet.length)) {
      // (13/11/2026) e a folha mês a mês pelas mesmas guias: o custo da folha no Registro
      if (await gravar(token, 'resumo/pessoal', { funcionarios: reg.funcionarios, competencia: reg.competencia, total: reg.total, historico: comAFolhaDoDp(P.historicoComAFolha(P.historicoDaFolha(guias), holerites), folhaDoDp), ...(rhnet && rhnet.length ? { rhnet } : {}), ...(rhnetCargos.length ? { rhnetCargos } : {}), atualizadoEm: hoje.toISOString() }, 'pessoal')) gravados++;
    } else if (await hashAtual(espelhoDe(token).collection('resumo').doc('pessoal'), token + '/resumo/pessoal')) {
      await espelhoDe(token).collection('resumo').doc('pessoal').delete();
      hashes.set(token + '/resumo/pessoal', '');
    }
    return gravados;
  }

  async function espelhar(token) {
    const link = links.get(token);
    if (!link) return;
    const hoje = new Date();
    const agora = hoje.toISOString();
    const mapaClientes = await clientesDoEntregas();
    const comps = R.competenciasDaAgenda(hoje);
    const empresas = [];
    for (const codigo of link.codigos) {
      const e = empresaDoCodigo(codigo, mapaClientes, link);
      e.execucoes = {};
      for (const comp of comps) {
        e.execucoes[comp] = {};
        for (const dep of ['fiscal', 'dp']) e.execucoes[comp][dep] = execucoes.get(e.codigo + '|' + comp + '|' + dep) || null;
      }
      empresas.push(e);
    }
    let gravados = 0;
    if (await gravar(token, 'resumo/atual', R.resumoDoCliente(empresas, ESCRITORIO, agora), 'resumo')) gravados++;

    await valoresDoFgtsPeloPdf(link.codigos);
    const guias = R.guiasDoFgtsDoLink([...pedidosFgts.values()], link.codigos, hoje, MESES_DE_GUIAS);
    for (const g of guias) {
      if (await espelharGuia(token, g)) gravados++;
      await dormir(ESPERA_ENTRE_EMPRESAS_MS / 4);
    }
    await limparGuiasDoFgts(token, new Set(guias.map(g => g.id)));

    // os boletos dos honorários já enviados (24/11/2026, ficha 50): um erro aqui não para o resto do espelho
    try {
      const hon = R.honorariosDoLink([...boletosHon.values()], contratosHon, link.codigos, hoje, MESES_DE_HONORARIOS, pixHon);
      for (const h of hon) if (await espelharHonorario(token, h.guia, h.boletoId)) gravados++;
      await limparHonorarios(token, new Set(hon.map(h => h.guia.id)));
    } catch (e) { log('Honorários: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    // o Registro (os funcionários e os documentos do DP): um erro aqui não para o resto do espelho
    try { gravados += await espelharPessoal(token, link, empresas, hoje); } catch (e) { log('Registro: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // a ficha cadastral (plano do Acessórias, 18/11/2026, ficha dados-cadastrais; frase do dono: "Sim, comece assim"): a da primeira empresa do link (a do
    // retrato da Receita que o vigia-cnpj grava e o cadastro do Entregas); sem ficha, o resumo sai
    try {
      const e0 = empresas[0];
      const ficha = e0 ? doCore().fichaDoCliente(mapaClientes.get(String(e0.codigo)) || null, e0.regime || '') : null;
      const ref = espelhoDe(token).collection('resumo').doc('ficha');
      if (ficha) { if (await gravar(token, 'resumo/ficha', Object.assign({}, ficha, { atualizadoEm: agora }), 'ficha')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/ficha')) { await ref.delete(); hashes.set(token + '/resumo/ficha', ''); }
    } catch (e) { log('Ficha: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    try { await impostosAntigos(token); } catch (e) { log('Impostos antigos: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // a relação de documentos do mês (29/12/2026, a integração com o nads): a da primeira empresa do link (a que recebe os
    // envios), tirada do cadastro do nads. Desde 30/12/2026 vai para todas; a que o escritório desligou no cadastro
    // (relacaoNaArea: false) segue na janela de sempre. Sem os bancos no cadastro, valem os do Entregas. O visto da equipe (relacaoConferidos)
    // volta para o cliente por aqui: o ouvinte do cadastro põe o link na fila a cada mudança.
    try {
      const e0 = empresas[0];
      const relacao = e0 ? doCore().relacaoDoDocumentoDoCadastro(Number(e0.codigo), cadastroDoCodigo(Number(e0.codigo)), hoje, mapaClientes.get(String(e0.codigo)) || null) : null;
      const ref = espelhoDe(token).collection('resumo').doc('relacao');
      if (relacao) { if (await gravar(token, 'resumo/relacao', Object.assign({}, relacao, { atualizadoEm: agora }), 'relacao')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/relacao')) { await ref.delete(); hashes.set(token + '/resumo/relacao', ''); }
    } catch (e) { log('Relação de documentos: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // os parcelamentos ativos (plano do Acessórias, 18/11/2026, ficha parcelamentos; frase do dono: "Serve, seguir"); sem nenhum, o resumo sai
    try {
      const lista = [];
      for (const e of empresas) {
        const cli = mapaClientes.get(String(e.codigo));
        if (cli && cli._id) lista.push(...(parcelamentosAtivos.get(String(cli._id)) || []));
      }
      const itens = doCore().parcelamentosDoCliente(lista, hoje);
      const ref = espelhoDe(token).collection('resumo').doc('parcelamentos');
      if (itens.length) { if (await gravar(token, 'resumo/parcelamentos', { itens, atualizadoEm: agora }, 'parcelamentos')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/parcelamentos')) { await ref.delete(); hashes.set(token + '/resumo/parcelamentos', ''); }
    } catch (e) { log('Parcelamentos: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // as entregas que esperam o cliente confirmar (plano do Acessórias, 18/11/2026, ficha confirmar-entrega; frase do dono: "Seguir"); sem nenhuma, o resumo sai
    try {
      const lista = [];
      for (const e of empresas) {
        const cli = mapaClientes.get(String(e.codigo));
        if (!cli || !cli._id) continue;
        const s = await db.collection('entregas').where('clienteId', '==', cli._id).where('status', '==', 'link').limit(20).get();
        lista.push(...s.docs.map(d => Object.assign({ id: d.id }, d.data())));
      }
      const itens = doCore().entregasParaConfirmar(lista);
      const ref = espelhoDe(token).collection('resumo').doc('entregas');
      if (itens.length) { if (await gravar(token, 'resumo/entregas', { itens, atualizadoEm: agora }, 'entregas')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/entregas')) { await ref.delete(); hashes.set(token + '/resumo/entregas', ''); }
    } catch (e) { log('Entregas: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // as certidões (a última de cada órgão) (plano do Acessórias, 18/11/2026, ficha certidoes)
    try { gravados += await espelharCertidoes(token, empresas); } catch (e) { log('Certidões: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // o acervo do escritório (a pasta fixa DO ESCRITÓRIO): um erro aqui não para o resto do espelho
    try { gravados += await espelharDoEscritorio(token, empresas); } catch (e) { log('Do escritório: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // o Faturamento: os 12 meses de cada empresa pelas notas emitidas no SIEG; sem nenhum mês, o resumo sai. Com o PGDAS-D
    // que o robô do e-CAC trouxe (25/11/2026), o total do mês é a receita declarada à Receita; sem ele, vale o escriturado no
    // Alterdata (30/12/2026). Enquanto o Alterdata não foi lido, fica o faturamento que já estava lá
    try {
      const P = doCore();
      const fat = P.faturamentoDoCliente(empresas.map(e => ({ codigo: e.codigo, nome: e.nome, regime: e.regime || '' })), P.competenciasDoFaturamento(hoje),
        (c, m) => saidasSieg.get(c + '_' + m), hoje, (c, m) => notasDoMesSieg.get(c + '_' + m), c => pgdasPorCodigo.get(Number(c)) || null, c => escriturado.receita(c));
      const ref = espelhoDe(token).collection('resumo').doc('faturamento');
      // o que entrou no banco em cada mês, pelos extratos que o escritório leu (13/11/2026); sem acesso, o faturamento segue sem
      const banco = fat ? await entradasDoBanco(empresas) : new Map();
      const fatComBanco = fat && banco.size ? P.comOBanco(fat, c => banco.get(c) || null) : fat;
      if (!escriturado.pronto()) log('Faturamento: ' + (link.nome || token.slice(0, 6)) + ' espera os totais do Alterdata');
      else if (fatComBanco) { if (await gravar(token, 'resumo/faturamento', fatComBanco, 'faturamento')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/faturamento')) { await ref.delete(); hashes.set(token + '/resumo/faturamento', ''); }
      // os lançamentos de cada mês com extrato (os últimos 6), um documento por empresa e mês (13/11/2026)
      for (const emp of empresas) {
        const lancs = lancamentosEmCache.get(emp.codigo);
        if (!lancs) continue;
        for (const [mes, l] of lancs) {
          if (await gravar(token, 'resumo/extrato-' + emp.codigo + '-' + mes, { codigo: emp.codigo, competencia: mes, lancamentos: l.lancamentos, cortados: l.cortados, atualizadoEm: agora }, 'extratoLista')) gravados++;
        }
      }
      // o relatório do dia: a lista das notas de cada mês, um documento por empresa e mês (resumo/notas-{código}-{mês})
      for (const emp of empresas) {
        for (const [k, l] of listaDeNotasSieg) {
          if (!k.startsWith(emp.codigo + '_')) continue;
          const mes = k.slice(k.indexOf('_') + 1);
          if (await gravar(token, 'resumo/notas-' + emp.codigo + '-' + mes, { codigo: emp.codigo, competencia: mes, notas: l.notas, cortadas: l.cortadas, atualizadoEm: agora }, 'notasLista')) gravados++;
        }
      }
    } catch (e) { log('Faturamento: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // as notas de entrada com a destinação (30/12/2026): as da primeira empresa do link, a mesma do checklist
    try { if (empresas[0]) gravados += await entradas.espelhar(token, Number(empresas[0].codigo)); } catch (e) { log('Notas de entrada: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }
    // a guia paga pelo extrato (plano do Acessórias, 18/11/2026, ficha guia-paga-confirmada; frase do dono: "Seguir"): um erro aqui não para o resto do espelho
    try { gravados += await marcarGuiasPagas(token, empresas); } catch (e) { log('Guias pagas: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    // a logo da empresa (12/11/2026): a primeira empresa do link que tem logo no nads; sem nenhuma, a marca sai
    try {
      const comLogo = empresas.map(e => logosDasEmpresas.get(e.codigo)).find(Boolean);
      const ref = espelhoDe(token).collection('resumo').doc('marca');
      if (comLogo) { if (await gravar(token, 'resumo/marca', { logo: comLogo, atualizadoEm: agora }, 'marca')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/marca')) { await ref.delete(); hashes.set(token + '/resumo/marca', ''); }
    } catch (e) { log('Logo: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    // os comunicados do escritório que valem para as empresas do link (22/11/2026, ficha comunicados): sem nenhum, o resumo sai
    try {
      const itens = doCore().comunicadosDoLink([...comunicados.values()], empresas.map(e => ({ codigo: Number(e.codigo), regime: e.regime || '' })), hojeIso());
      const ref = espelhoDe(token).collection('resumo').doc('comunicados');
      if (itens.length) { if (await gravar(token, 'resumo/comunicados', { itens, atualizadoEm: agora }, 'comunicados')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/comunicados')) { await ref.delete(); hashes.set(token + '/resumo/comunicados', ''); }
    } catch (e) { log('Comunicados: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    // o que falta mandar no mês (a matriz do documentosMensal, a mesma da régua) (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino").
    // Sem nada faltando, o resumo sai.
    try {
      const P = doCore();
      const comp = require('./regua-cobranca').competenciaAnterior(hoje);
      const itens = [];
      for (const e of empresas) {
        const cli = mapaClientes.get(String(e.codigo));
        if (!cli || !cli._id) continue;
        const docMes = await documentoDoMes(cli._id + '_' + comp);
        const faltando = require('./regua-cobranca').faltandoDo(cli, docMes).map(t => t.chave);
        for (const p of P.pendenciasDoMes(faltando, comp)) if (!itens.some(x => x.id === p.id)) itens.push(p);
      }
      const ref = espelhoDe(token).collection('resumo').doc('pendencias');
      if (itens.length) { if (await gravar(token, 'resumo/pendencias', { itens, competencia: comp, atualizadoEm: agora }, 'pendencias')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/pendencias')) { await ref.delete(); hashes.set(token + '/resumo/pendencias', ''); }
    } catch (e) { log('Pendências: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    // os pedidos do Mandei esperando o cliente (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e
    // pedidos-do-mandei; frase do dono: "No sino"). Entra todo ticket das empresas do link que está aguardando o cliente,
    // inclusive o que não foi enviado (a trava do Mandei, robo/mandei.js, segura só o envio). Todos os setores, o DP também (o dono, 17/11/2026: "Mostrar também").
    try {
      const lista = doCore().ticketsDaArea([...ticketsAbertos.values()], link.codigos.map(Number), hoje);
      const ref = espelhoDe(token).collection('resumo').doc('tickets');
      if (lista.length) { if (await gravar(token, 'resumo/tickets', { tickets: lista, atualizadoEm: agora }, 'tickets')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/tickets')) { await ref.delete(); hashes.set(token + '/resumo/tickets', ''); }
    } catch (e) { log('Pedidos do Mandei: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    // o certificado A1 do cofre (plano do Acessórias, 17/11/2026, ficha certificado-digital; frase do dono: "Seguir"): o que vence primeiro entre as empresas do link;
    // sem nenhum, o resumo sai (a tela não mostra nada)
    try {
      const cert = doCore().certificadoDoLink(await certificadosDoCofre(), empresas.map(e => ({ codigo: Number(e.codigo), nome: String(e.nome || '') })));
      const ref = espelhoDe(token).collection('resumo').doc('certificado');
      if (cert) { if (await gravar(token, 'resumo/certificado', Object.assign({}, cert, { atualizadoEm: agora }), 'certificado')) gravados++; }
      else if (await hashAtual(ref, token + '/resumo/certificado')) { await ref.delete(); hashes.set(token + '/resumo/certificado', ''); }
    } catch (e) { log('Certificado: ' + (link.nome || token.slice(0, 6)) + ' falhou -', e.message); }

    for (const a of R.agendaDoLink(empresas, comps)) {
      if (await gravar(token, 'agenda/' + a.mes, { mes: a.mes, itens: a.itens, atualizadoEm: agora }, 'agenda')) gravados++;
    }

    // os chamados do link (e os de um link trocado com as mesmas empresas). O ouvinte só traz os 400 mais recentes do
    // escritório: os mais antigos da empresa são lidos uma vez por link (depois de religar) e não mudam mais.
    if (!historicoLido.has(token)) {
      const s = await db.collection('chamados').where('codigos', 'array-contains', link.codigos[0]).get();
      s.docs.forEach(d => { if (!chamados.has(d.id)) chamadosAntigos.set(d.id, d.data()); });
      historicoLido.add(token);
    }
    for (const [id, c] of [...chamadosAntigos, ...chamados]) {
      if (chamados.has(id) && chamados.get(id) !== c) continue;
      if (!R.linksDoChamado(c, links).includes(token)) continue;
      if (await espelharChamado(id, c, token)) gravados++;
    }
    if (gravados) log('Área do Cliente: espelho de ' + (link.nome || token.slice(0, 6)) + ' atualizado (' + gravados + ' documento' + (gravados > 1 ? 's' : '') + ')');
  }

  // a fila dos links a espelhar: um por vez, com espera entre eles
  const fila = new Set();
  let trabalhando = false;
  function agendar(token) { if (token) fila.add(token); setTimeout(trabalhar, 1500); }
  async function trabalhar() {
    if (trabalhando || !tudoPronto() || !fila.size) return;
    trabalhando = true;
    try {
      while (fila.size) {
        const token = fila.values().next().value;
        fila.delete(token);
        try { await espelhar(token); } catch (err) { log('Área do Cliente: espelho de', token.slice(0, 6) + '… falhou -', err.message); }
        await dormir(ESPERA_ENTRE_LINKS_MS);
      }
    } finally { trabalhando = false; }
  }
  const pronto = nome => { if (!prontos[nome]) { prontos[nome] = true; if (tudoPronto()) { log('Área do Cliente: dados carregados; espelhando ' + links.size + ' link(s)'); trabalhar(); } } };

  // ---------- os ouvintes ----------
  const listas = require('./listas-do-banco');   // as grandes, guardadas em arquivo (30/12/2026): a religada só lê o que mudou
  ouvir('Área do Cliente: links', () => db.collection('areasCliente'), snap => {
    const novos = new Map();
    for (const d of snap.docs) {
      const x = d.data();
      const codigos = (Array.isArray(x.codigos) ? x.codigos : []).map(Number).filter(n => Number.isInteger(n) && n > 0);
      if (R.tokenValido(d.id) && codigos.length) novos.set(d.id, { codigos, nome: typeof x.nome === 'string' ? x.nome : '' });
    }
    for (const t of links.keys()) if (!novos.has(t)) esquecer(t);
    links.clear();
    for (const [t, l] of novos) links.set(t, l);
    ouvirNotas();
    for (const ch of snap.docChanges()) {
      if (ch.type !== 'removed' && links.has(ch.doc.id)) fila.add(ch.doc.id);
      // revogado ou trocado (o nads apaga o link e deixa o espelho): o espelho dele sai já
      if (ch.type === 'removed' && !links.has(ch.doc.id) && revogados) revogados(ch.doc.id);
    }
    pronto('links');
    agendar();
  }, log);

  // os parcelamentos ativos (plano do Acessórias, 18/11/2026, ficha parcelamentos; frase do dono: "Serve, seguir"): um ouvinte só (não uma leitura por
  // empresa a cada volta); a mudança (a parcela paga pelo comprovante, um cadastro novo) põe os links da empresa na fila
  const parcelamentosAtivos = new Map(); // clienteId -> [documentos]
  let primeirosParcelamentos = true;
  ouvir('Área do Cliente: parcelamentos', () => db.collection('parcelamentos').where('status', '==', 'ativo'), snap => {
    parcelamentosAtivos.clear();
    for (const d of snap.docs) {
      const c = String(d.get('clienteId') || '');
      if (c) parcelamentosAtivos.set(c, [...(parcelamentosAtivos.get(c) || []), doCore().parcelamentoDoDocumento(d.id, d.data())]);
    }
    if (!primeirosParcelamentos) {
      const ids = new Set(snap.docChanges().map(ch => String(ch.doc.get('clienteId') || '')));
      clientesDoEntregas().then(mapa => {
        for (const [codigo, cli] of mapa) if (cli && ids.has(String(cli._id))) tokensDaEmpresa(codigo).forEach(t => fila.add(t));
        agendar();
      }).catch(e => log('Parcelamentos: a fila falhou -', e.message));
    }
    primeirosParcelamentos = false;
  }, log);

  let primeiraFgts = true;
  listas.ouvirConsulta(db, 'pedidosFgts', 'pronto', () => db.collection('pedidosFgts').where('status', '==', 'pronto'), snap => {
    pedidosFgts.clear();
    for (const d of snap.docs) pedidosFgts.set(d.id, Object.assign({ id: d.id }, d.data()));
    if (!primeiraFgts) for (const ch of snap.docChanges()) tokensDaEmpresa(ch.doc.get('codigo')).forEach(t => fila.add(t));
    primeiraFgts = false;
    pronto('fgts');
    agendar();
  }, log);

  // os boletos dos honorários (24/11/2026, ficha 50): os contratos (código da empresa) e os boletos dos últimos meses (o
  // filtro do enviado é aqui, na memória: um "==" com ">=" noutro campo pediria um índice novo). Não seguram o "pronto":
  // sem eles, o espelho sai sem os honorários e entra na próxima volta.
  const primeiroDosHon = { contratos: true, boletos: true };
  const filaDoContrato = contratoId => { const c = contratosHon.get(String(contratoId || '')); if (c) tokensDaEmpresa(c).forEach(t => fila.add(t)); };
  ouvir('Área do Cliente: contratos dos honorários', () => db.collection('financeiroHonorarios'), snap => {
    const antes = new Map(contratosHon);
    contratosHon.clear();
    pixHon.clear();
    for (const d of snap.docs) {
      const c = String(d.get('codigo') ?? '').trim();
      if (/^\d+$/.test(c)) contratosHon.set(d.id, String(Number(c)));
      // o Pix de cada boleto do Efí emitido (só o copia e cola; o resto do contrato fica no Financeiro)
      const efi = d.get('boletosEfi') || {};
      for (const [comp, x] of Object.entries(efi)) { const pix = R.pixValido(x && x.status === 'emitido' ? x.pix : ''); if (pix) pixHon.set(d.id + '|' + comp, pix); }
    }
    // um contrato que trocou de empresa: as duas empresas refazem
    if (!primeiroDosHon.contratos) for (const ch of snap.docChanges()) { const a = antes.get(ch.doc.id); if (a !== contratosHon.get(ch.doc.id)) { if (a) tokensDaEmpresa(a).forEach(t => fila.add(t)); filaDoContrato(ch.doc.id); } }
    primeiroDosHon.contratos = false;
    agendar();
  }, log);
  const desdeDosHon = (() => { const h = new Date(); return R.competenciaDe(new Date(h.getFullYear(), h.getMonth() - MESES_DE_HONORARIOS, 1)); })();
  ouvir('Área do Cliente: boletos dos honorários', () => db.collection('financeiroBoletos').where('competencia', '>=', desdeDosHon), snap => {
    boletosHon.clear();
    for (const d of snap.docs) boletosHon.set(d.id, Object.assign({ id: d.id }, d.data()));
    if (!primeiroDosHon.boletos) for (const ch of snap.docChanges()) filaDoContrato(ch.doc.get('contratoId'));
    primeiroDosHon.boletos = false;
    agendar();
  }, log);

  // as notas dos honorários (24/11/2026, ficha 50, segunda etapa): as autorizadas dos últimos 6 meses ("autorizadaEm" é um
  // campo só, sem índice novo); o filtro da produção, da situação e da empresa é aqui, na memória
  let primeirasNotasHon = true;
  const desdeDasNotas = (() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth() - 6, 1).toISOString(); })();
  listas.ouvirConsulta(db, 'nfseEmissoes', desdeDasNotas.slice(0, 10), () => db.collection('nfseEmissoes').where('autorizadaEm', '>=', desdeDasNotas), snap => {
    notasHon.clear();
    for (const d of snap.docs) {
      const x = d.data();
      if (x.status !== 'autorizada' || x.ambiente !== 'producao' || x.empresaCodigo == null || !x.xmlNfse) continue;
      notasHon.set(d.id, { id: d.id, empresaCodigo: Number(x.empresaCodigo), numeroNfse: x.numeroNfse, competencia: x.servico && x.servico.competencia, autorizadaEm: x.autorizadaEm, xmlNfse: x.xmlNfse });
    }
    if (!primeirasNotasHon) for (const ch of snap.docChanges()) { const c = ch.doc.get('empresaCodigo'); if (c != null) tokensDaEmpresa(c).forEach(t => fila.add(t)); pdfsDasNotas.delete('nfse-' + String(ch.doc.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100)); }
    primeirasNotasHon = false;
    agendar();
  }, log);

  // as notas do mês (siegNotas, o "Baixar XMLs do SIEG") só das empresas com link (12/11/2026, o painel do mês do
  // Faturamento): cada documento vira o resumo (por dia, os clientes, as operações) e só ele fica na memória. O ouvinte
  // troca quando as empresas dos links mudam; o "in" do Firestore aceita até 30 códigos.
  let codigosDasNotas = null, pararNotas = null, primeirasNotas = true;
  // ---------------------------------------------------------------------------------------------------------------
  // Os extratos (13/11/2026: "no faturamento quero comparação com os extratos bancários"): extrator/{nome da empresa}/arquivos,
  // no banco do Entregas (até 25/12/2026, no conferencia-nilma); as entradas de cada empresa guardadas por 6 horas (cada
  // leitura traz os arquivos inteiros).
  const EXTRATOS_A_CADA_MS = 6 * 36e5;
  const entradasEmCache = new Map(); // codigo -> { em, porMes }
  const lancamentosEmCache = new Map(); // codigo -> Map(mês -> { lancamentos, cortados }), os últimos 6 meses com extrato
  async function entradasDoBanco(empresas) {
    const porCodigo = new Map();
    for (const e of empresas) {
      const guardado = entradasEmCache.get(e.codigo);
      if (guardado && Date.now() - guardado.em < EXTRATOS_A_CADA_MS) { if (guardado.porMes) porCodigo.set(e.codigo, guardado.porMes); continue; }
      try {
        const doc = db.collection('extrator').doc(R.slug(e.nome));
        const snap = await doc.collection('arquivos').where('lado', '==', 'banco').get();
        // os bancos da empresa no Extrator (o nome e a marca de cada conta, para a escolha do banco no Faturamento)
        const bancos = snap.empty ? [] : ((await doc.get()).data()?.bancos || []).map(b => ({ id: String(b.id || ''), nome: String(b.nome || ''), marca: b.marca ? String(b.marca) : undefined })).filter(b => b.id);
        const arquivos = snap.docs.map(d => d.data());
        const porMes = snap.empty ? null : doCore().entradasDosExtratos(arquivos, bancos);
        // os lançamentos dos últimos 6 meses com extrato (a lista do mês na aba Banco do Faturamento)
        if (porMes) {
          const meses = Object.keys(porMes).sort().slice(-6);
          lancamentosEmCache.set(e.codigo, new Map(meses.map(m => [m, doCore().lancamentosDoMes(arquivos, m, bancos)])));
        } else lancamentosEmCache.delete(e.codigo);
        entradasEmCache.set(e.codigo, { em: Date.now(), porMes: porMes && Object.keys(porMes).length ? porMes : null });
        if (porMes && Object.keys(porMes).length) porCodigo.set(e.codigo, porMes);
      } catch (x) {
        log('Área do Cliente: extratos de ' + e.nome + ' falharam -', x.message);
      }
    }
    return porCodigo;
  }

  function ouvirNotas() {
    const codigos = [...new Set([...links.values()].flatMap(l => l.codigos))].sort((a, b) => a - b);
    if (codigos.length > 30) log('Área do Cliente: mais de 30 empresas com link; o painel do mês só das 30 primeiras');
    const chave = codigos.slice(0, 30).join();
    if (chave === codigosDasNotas) return;
    if (pararNotas) { pararNotas(); pararNotas = null; }
    codigosDasNotas = chave;
    notasDoMesSieg.clear();
    primeirasNotas = true;
    let inteiras = true;   // ligando ou depois de perder o ouvinte: monta da lista inteira (continuando do arquivo, docChanges() traz só o que mudou)
    if (!codigos.length) return;
    const desde = (new Date().getFullYear() - 1) + '-01';
    pararNotas = listas.ouvirConsulta(db, 'siegNotas', codigos.slice(0, 30).join('-'), () => db.collection('siegNotas').where('codigo', 'in', codigos.slice(0, 30).map(String)), snap => {
      const P = doCore();
      if (inteiras) { notasDoMesSieg.clear(); listaDeNotasSieg.clear(); entradas.limpar(); }
      for (const ch of inteiras ? snap.docs.map(doc => ({ type: 'added', doc })) : snap.docChanges()) {
        const d = ch.doc.data();
        const k = Number(d.codigo) + '_' + d.competencia;
        if (ch.type === 'removed' || !(String(d.competencia || '') >= desde)) { notasDoMesSieg.delete(k); listaDeNotasSieg.delete(k); entradas.guardar(Number(d.codigo), d.competencia, null); continue; }
        try {
          const r = P.notasDoMes(d); if (r) notasDoMesSieg.set(k, r); else notasDoMesSieg.delete(k);
          const l = P.listaDeNotasDoMes(d); if (l) listaDeNotasSieg.set(k, l); else listaDeNotasSieg.delete(k);
          entradas.guardar(Number(d.codigo), d.competencia, d);
        } catch (e) { log('Área do Cliente: notas de', ch.doc.id, 'falharam -', e.message); }
        if (!primeirasNotas) tokensDaEmpresa(d.codigo).forEach(t => fila.add(t));
      }
      primeirasNotas = false;
      inteiras = false;
      agendar();
    }, log, () => { inteiras = true; });
  }

  // as logos das empresas (12/11/2026): o gestor põe no nads (logosDasEmpresas/{código}); só a que passa no erroDaLogo
  // (PNG, JPG ou WebP em data URL, dentro do tamanho) vai para o espelho
  // os tickets do Mandei (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino"): os dos últimos 90 dias; resolvido sai da memória
  ouvir('Área do Cliente: tickets do Mandei', () => db.collection('tickets').where('criadoEm', '>=', new Date(Date.now() - 90 * 864e5).toISOString()), snap => {
    for (const ch of snap.docChanges()) {
      const t = Object.assign({ id: ch.doc.id }, ch.doc.data());
      if (ch.type === 'removed' || t.resolvidoEm) ticketsAbertos.delete(ch.doc.id); else ticketsAbertos.set(ch.doc.id, t);
      if (t.empresa && t.empresa.codigo != null) tokensDaEmpresa(Number(t.empresa.codigo)).forEach(tk => fila.add(tk));
    }
    agendar();
  }, log);

  ouvir('Área do Cliente: logos', () => db.collection('logosDasEmpresas'), snap => {
    const P = doCore();
    for (const ch of snap.docChanges()) {
      const cod = Number(ch.doc.id);
      const logo = ch.doc.get('logo');
      if (ch.type === 'removed' || P.erroDaLogo(logo)) logosDasEmpresas.delete(cod); else logosDasEmpresas.set(cod, logo);
      tokensDaEmpresa(cod).forEach(t => fila.add(t));
    }
    agendar();
  }, log);

  // as saídas do SIEG dos últimos 12 meses (o Faturamento): lidas uma vez ao ligar; depois, só o mês que muda
  // (30/12/2026) ligando ou depois de perder o ouvinte, a lista inteira; docChanges() continuando do arquivo traz só o que mudou
  let primeirasSaidas = true, saidasInteiras = true;
  const saidasDesde = (new Date().getFullYear() - 1) + '-01';
  listas.ouvirConsulta(db, 'siegSaidas', saidasDesde, () => db.collection('siegSaidas').where('competencia', '>=', saidasDesde), snap => {
    if (saidasInteiras) { saidasSieg.clear(); for (const d of snap.docs) saidasSieg.set(d.id, d.data()); saidasInteiras = false; }
    for (const ch of snap.docChanges()) {
      const s = ch.doc.data();
      if (ch.type === 'removed') saidasSieg.delete(ch.doc.id); else saidasSieg.set(ch.doc.id, s);
      if (!primeirasSaidas) tokensDaEmpresa(s.codigo).forEach(t => fila.add(t));
    }
    primeirasSaidas = false;
    agendar();
  }, log, () => { saidasInteiras = true; });

  escriturado.iniciar();

  // o PGDAS-D de cada empresa (25/11/2026, robo/ecac-pgdas.js): um documento por empresa, que muda uma vez por noite
  let primeiroPgdas = true;
  ouvir('Área do Cliente: PGDAS-D', () => db.collection('pgdas'), snap => {
    for (const ch of snap.docChanges()) {
      const e = ch.type === 'removed' ? null : doCore().lerPgdasDaEmpresa(ch.doc.data());
      const cod = Number(ch.doc.id);
      if (e) pgdasPorCodigo.set(e.codigo, e); else pgdasPorCodigo.delete(cod);
      if (!primeiroPgdas) tokensDaEmpresa(cod).forEach(tk => fila.add(tk));
    }
    primeiroPgdas = false;
    agendar();
  }, log);

  let primeiroCadastro = true;
  require('./listas-do-banco').ouvirLista(db, 'cadastro', snap => {
    cadastroPorCodigo.clear(); cadastroPorSlug.clear();
    for (const d of snap.docs) {
      const x = d.data();
      cadastroPorSlug.set(d.id, x);
      if (Number.isInteger(Number(x.codigo)) && x.codigo != null) cadastroPorCodigo.set(Number(x.codigo), x);
    }
    if (!primeiroCadastro) for (const ch of snap.docChanges()) tokensDaEmpresa(ch.doc.get('codigo')).forEach(t => fila.add(t));
    primeiroCadastro = false;
    cadastroOuvido = cadastroPorCodigo;
    pronto('cadastro');
    agendar();
  }, log);

  // as rotinas das duas competências da agenda; na virada do mês o ouvinte é refeito
  let pararRotinas = null, compsRotinas = '', primeiraRotina = true;
  function ouvirRotinas() {
    const comps = R.competenciasDaAgenda(new Date());
    if (comps.join() === compsRotinas) return;
    if (pararRotinas) pararRotinas();
    compsRotinas = comps.join();
    primeiraRotina = true;
    prontos.rotinas = false;
    pararRotinas = listas.ouvirConsulta(db, 'rotinas', comps.join('-'), () => db.collection('rotinas').where('competencia', 'in', comps), snap => {
      execucoes.clear();
      for (const d of snap.docs) {
        const x = d.data();
        if (x.codigo != null) execucoes.set(Number(x.codigo) + '|' + x.competencia + '|' + x.departamento, x);
      }
      if (!primeiraRotina) for (const ch of snap.docChanges()) tokensDaEmpresa(ch.doc.get('codigo')).forEach(t => fila.add(t));
      if (primeiraRotina && links.size) links.forEach((_, t) => fila.add(t));   // virada do mês: a agenda muda para todos
      primeiraRotina = false;
      pronto('rotinas');
      agendar();
    }, log);
  }
  ouvirRotinas();

  // a Tela de Insights (plano do Acessórias, 18/11/2026, ficha tela-de-insights; frase do dono: "Todos os seis"): vem desligada (Robôs › Ajustes);
  // reaproveita o que este robô já ouve (rotinas, cadastro, chamados, tickets) e as guias pagas que ele marcou
  require('./insights').iniciarInsights({
    db, log, ouvir, ouvirConsulta: listas.ouvirConsulta, core: doCore,
    fontes: {
      execucoes, cadastroPorCodigo, cadastroPorSlug, chamados, ticketsAbertos,
      guiasPagas: comp => new Set([...pagasNoEspelho.keys()].map(k => k.split('/').pop()).filter(id => id.includes('-' + comp + '-'))).size,
      // o resultado do banco tem forEach, não map: com map, a conta dos documentos faltando falhava sempre (28/12/2026)
      clientesAtivos: async () => { const r = []; (await require('./clientes-cache').clientesAtivos(db)).forEach(d => { r.push(Object.assign({ id: d.id }, d.data())); }); return r; },
    },
  });
  setInterval(ouvirRotinas, 36e5);

  // 3. os chamados: a resposta da equipe vai para o espelho na hora
  let primeiroChamado = true;
  ouvir('Área do Cliente: chamados', () => db.collection('chamados').orderBy('atualizadoEm', 'desc').limit(400), snap => {
    chamados.clear();
    for (const d of snap.docs) chamados.set(d.id, d.data());
    if (!primeiroChamado && tudoPronto()) {
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') continue;
        const c = chamados.get(ch.doc.id);
        for (const token of R.linksDoChamado(c, links)) {
          espelharChamado(ch.doc.id, c, token).catch(err => log('Área do Cliente: chamado', ch.doc.id, 'não foi para o espelho -', err.message));
        }
      }
    }
    primeiroChamado = false;
    pronto('chamados');
  }, log);

  // a volta completa a cada 30 min (a situação das guias muda com o dia; o que os ouvintes perderam entra aqui)
  setInterval(() => { links.forEach((_, t) => fila.add(t)); agendar(); }, A_CADA_MS);

  // os funcionários do DP (28/12/2026): lê o backup do Alterdata quando há um novo (de madrugada) e refaz o RH de cada link
  async function lerODp() {
    if (!links.size) { setTimeout(lerODp, 5000); return; }
    const leu = await dpDoBackup.atualizar([...links.values()].flatMap(l => l.codigos || []));
    if (leu) { links.forEach((_, t) => fila.add(t)); agendar(); }
    setTimeout(lerODp, 36e5);
  }
  lerODp();

  // ---------- os limites por link por dia (guardados no banco: religar o robô não zera) ----------
  const limitesRef = db.collection('robo').doc('areaCliente');
  const limites = { chamados: null, envios: null };
  const limitesProntos = limitesRef.get().then(s => {
    const x = s.exists ? s.data() : {};
    limites.chamados = { dia: x.dia || '', porToken: x.chamados || {} };
    limites.envios = { dia: x.dia || '', porToken: x.envios || {} };
  }).catch(e => { log('Área do Cliente: limites não vieram -', e.message); limites.chamados = { dia: '', porToken: {} }; limites.envios = { dia: '', porToken: {} }; });
  async function contar(qual, token) {
    const dia = hojeIso();
    const virou = limites[qual].dia !== dia;
    limites[qual] = R.contarNoLimite(limites[qual], dia, token);
    if (virou) {
      const outro = qual === 'chamados' ? 'envios' : 'chamados';
      if (limites[outro].dia !== dia) limites[outro] = { dia, porToken: {} };
      await limitesRef.set({ dia, chamados: limites.chamados.porToken, envios: limites.envios.porToken });
    } else await limitesRef.set({ dia, [qual]: { [token]: limites[qual].porToken[token] } }, { merge: true });
  }

  // ---------- 2. a caixa dos chamados ----------
  const tratandoChamados = new Set();
  async function tratarChamado(doc) {
    if (tratandoChamados.has(doc.id)) return;
    tratandoChamados.add(doc.id);
    try {
      await limitesProntos;
      // o snapshot pode ser de antes de o pedido ser tratado e apagado: relê (senão a resposta entraria duas vezes)
      const atual = await doc.ref.get();
      if (!atual.exists) return;
      // o pedido de DANFE do relatório do dia (12/11/2026) vem pela mesma caixa, marcado: não vira chamado
      // a avaliação do atendimento (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir"): não vira chamado
      const avaliacao = doCore().avaliacaoDoPedido(atual.data());
      if (avaliacao) { await tratarAvaliacao(doc, atual.data(), avaliacao); return; }
      // o "Confirmar que recebi" da entrega (plano do Acessórias, 18/11/2026, ficha confirmar-entrega; frase do dono: "Seguir"): não vira chamado
      const entregaRecebida = doCore().entregaDoPedidoDeRecebido(atual.data());
      if (entregaRecebida) { await tratarRecebido(doc, atual.data(), entregaRecebida); return; }
      // o "Não tive movimento" do aviso "Falta mandar" (22/11/2026, Documentos do cliente): não vira chamado
      const semMovimento = doCore().competenciaDoPedidoDeSemMovimento(atual.data());
      if (semMovimento) { await tratarSemMovimento(doc, atual.data(), semMovimento); return; }
      // a guia que o cliente baixou (plano do Acessórias, 17/11/2026, ficha comprovante-de-leitura; frase do dono: "vamos continuar"): não vira chamado
      const guiaLida = doCore().guiaDoPedidoDeLeitura(atual.data());
      if (guiaLida) { await tratarLeitura(doc, atual.data(), guiaLida); return; }
      // o documento antigo do RH pedido pelo cliente (ficha 37, 24/11/2026): não vira chamado
      const idDocDp = doCore().idDoPedidoDeDocumentoDp ? doCore().idDoPedidoDeDocumentoDp(atual.data()) : '';
      if (idDocDp) { await tratarDocumentoDp(doc, atual.data(), idDocDp); return; }
      // a destinação das notas de entrada (30/12/2026): não vira chamado; ligando, espera as notas do SIEG (a caixa é relida)
      const destino = doCore().destinosDoPedido(atual.data());
      if (destino) { if (!primeirasNotas) await entradas.tratar(doc, atual.data(), destino); return; }
      const chaveDanfe = doCore().chaveDoPedidoDeDanfe(atual.data());
      if (chaveDanfe) { await tratarDanfe(doc, atual.data(), chaveDanfe); return; }
      const v = R.validarPedidoDeChamado(atual.data());
      const token = v.pedido ? v.pedido.token : '';
      const linkSnap = token ? await espelhoDe(token).get() : null;
      const ctx = { linkExiste: !!(linkSnap && linkSnap.exists), contagem: limites.chamados, dia: hojeIso(), espelhoExiste: false, chamado: null };
      if (ctx.linkExiste && v.pedido.chamadoId) {
        const [esp, ch] = await Promise.all([espelhoDe(token).collection('chamados').doc(v.pedido.chamadoId).get(), db.collection('chamados').doc(v.pedido.chamadoId).get()]);
        ctx.espelhoExiste = esp.exists;
        ctx.chamado = ch.exists ? ch.data() : null;
      }
      const d = R.decidirChamado(v, ctx);
      if (d.acao === 'descartar') {
        log('Área do Cliente: pedido de chamado descartado (' + d.motivo + ')');
        await doc.ref.delete();
        return;
      }
      const link = Object.assign({ codigos: [] }, linkSnap.data());
      link.codigos = (link.codigos || []).map(Number);
      const agora = new Date().toISOString();
      const id = d.acao === 'criar' ? doc.id : v.pedido.chamadoId;
      const ref = db.collection('chamados').doc(id);
      if (d.acao === 'criar') {
        const empresa = link.nome || empresaDoCodigo(link.codigos[0], await clientesDoEntregas(), link).nome;
        // o id do chamado é o do pedido (a tela do cliente já o conhece); pedido repetido não cria outro
        await ref.create(R.chamadoNovo(v.pedido, link, empresa, agora)).catch(err => { if (err.code !== 6) throw err; });
      } else {
        await ref.update({
          mensagens: require('firebase-admin/firestore').FieldValue.arrayUnion(R.mensagemDoCliente(v.pedido.texto, agora)),
          situacao: R.situacaoDepoisDoCliente(ctx.chamado.situacao),
          token,
          atualizadoEm: agora,
        });
      }
      const c = (await ref.get()).data();
      chamados.set(id, c);
      await espelharChamado(id, c, token);
      await contar('chamados', token);
      await doc.ref.delete();
      log('Área do Cliente: chamado ' + (d.acao === 'criar' ? 'aberto' : 'respondido pelo cliente') + ' -', (link.nome || ''), '·', c.titulo);
      painel.atividade('area-cliente', (d.acao === 'criar' ? 'Chamado aberto pelo cliente' : 'O cliente respondeu um chamado') + (link.nome ? ' — ' + link.nome : ''), c.titulo || '');
    } catch (err) {
      log('Área do Cliente: pedido de chamado ficou esperando -', err.message);
      painel.erro('area-cliente', 'Um chamado da Área do Cliente ficou esperando', err.message);
    } finally { tratandoChamados.delete(doc.id); }
  }
  // ---------- a DANFE pedida pelo relatório do dia (12/11/2026: "quero poder clicar e ver a danfe da nota") ----------
  // 31/12/2026 ("Coloca tbm para visualizar o pdf"): também a nota de entrada que está na lista da destinação de uma empresa do link.
  // O cliente pede pela caixa dos chamados (título "DANFE", texto "danfe:<chave>"). Só a nota de uma empresa do link (o
  // CNPJ do emitente na chave); o XML vem do Drive pela mesma busca do robô do SIEG (a pasta arquivada do cliente e a do
  // Claudio Secretario); a DANFE é o desenho do nads (desenharDanfe). Sem o XML, o documento sai com o erro (a tela diz).
  const LIMITE_DANFES_POR_DIA = 200;

  // o registro de abertura da guia (plano do Acessórias, 17/11/2026, ficha comprovante-de-leitura; frase do dono: "vamos continuar"): confere o link e que a guia está no espelho
  // dele, e anota em areaClienteLeituras/{token}_{guia} (interno; a equipe lê no Tarefas, com a regra do Vitor) a
  // primeira e a última abertura e quantas vezes. Limite próprio por link por dia (não conta nos 20 chamados).
  // o "Confirmar que recebi" (plano do Acessórias, 18/11/2026, ficha confirmar-entrega; frase do dono: "Seguir"): a entrega tem de ser de um cliente do link e
  // ainda esperar no link (status 'link'); confirma como o link antigo (entrega-pelo-link.js), sem passar por cima de
  // quem mudou a entrega no mesmo instante. Conferir o status impede a confirmação em dobro pelo link antigo.
  const recebidosHoje = { dia: '', porToken: {} };
  async function tratarRecebido(doc, p, entregaId) {
    const token = R.tokenValido(p.token) ? p.token : '';
    const linkSnap = token ? await espelhoDe(token).get() : null;
    if (!linkSnap || !linkSnap.exists) { await doc.ref.delete(); return; }
    const dia = hojeIso();
    if (recebidosHoje.dia !== dia) { recebidosHoje.dia = dia; recebidosHoje.porToken = {}; }
    if ((recebidosHoje.porToken[token] || 0) >= 50) { await doc.ref.delete(); return; }
    recebidosHoje.porToken[token] = (recebidosHoje.porToken[token] || 0) + 1;
    const link = Object.assign({ codigos: [] }, linkSnap.data());
    const mapa = await clientesDoEntregas();
    const idsDoLink = new Set((link.codigos || []).map(c => (mapa.get(String(c)) || {})._id).filter(Boolean));
    const ref = db.collection('entregas').doc(entregaId);
    const snap = await ref.get();
    const e = snap.exists ? snap.data() : null;
    if (!e || e.status !== 'link' || !idsDoLink.has(String(e.clienteId || ''))) { await doc.ref.delete(); return; }
    const agora = new Date().toISOString();
    try {
      await ref.update({
        status: 'confirmada', confirmadoEm: agora, recebedor: 'cliente, pela Área do Cliente', recebidoPeloLink: true, tocouEm: agora,
        entregadoPor: 'area-do-cliente', entregadoPorNome: 'Área do Cliente', temAssinatura: false, falha: false,
      }, { lastUpdateTime: snap.updateTime });
      db.collection('auditoria').add({ acao: 'entrega_pela_area_do_cliente', detalhe: (e.clienteNome || 'cliente'), origem: 'area-cliente', feitoPor: '', feitoPorNome: 'Área do Cliente (pelo robô)', quando: agora }).catch(() => {});
      log('Área do Cliente: entrega confirmada pelo cliente -', e.clienteNome || entregaId);
      fila.add(token); agendar();
    } catch (err) { log('Área do Cliente: a entrega', entregaId, 'mudou no meio; deixei como estava'); }
    await doc.ref.delete();
  }

  // "Não tive movimento" (22/11/2026, Documentos do cliente; o dono: "vamos continuar e terminar as funcionalidades"): marca
  // documentosMensal.semMovimento das empresas do link no mês (só o anterior ou o atual), com quem marcou; a régua para de
  // cobrar e o aviso do sino some na próxima volta do espelho. Até 20 por link por dia.
  const semMovimentoHoje = { dia: '', porToken: {} };
  async function tratarSemMovimento(doc, p, comp) {
    const token = R.tokenValido(p.token) ? p.token : '';
    const linkSnap = token ? await espelhoDe(token).get() : null;
    if (!linkSnap || !linkSnap.exists || !doCore().competenciaAceitaNoSemMovimento(comp, new Date())) { await doc.ref.delete(); return; }
    const dia = hojeIso();
    if (semMovimentoHoje.dia !== dia) { semMovimentoHoje.dia = dia; semMovimentoHoje.porToken = {}; }
    if ((semMovimentoHoje.porToken[token] || 0) >= 20) { await doc.ref.delete(); return; }
    semMovimentoHoje.porToken[token] = (semMovimentoHoje.porToken[token] || 0) + 1;
    const link = Object.assign({ codigos: [] }, linkSnap.data());
    const mapa = await clientesDoEntregas();
    const agora = new Date().toISOString();
    for (const codigo of link.codigos || []) {
      const cli = mapa.get(String(codigo));
      if (!cli || !cli._id) continue;
      await db.collection('documentosMensal').doc(cli._id + '_' + comp).set({
        clienteId: cli._id, clienteNome: cli.nome || '', competencia: comp, atualizadoEm: agora,
        semMovimento: true, semMovimentoPor: 'cliente', semMovimentoEm: agora,
      }, { merge: true });
      pendenciasEmCache.delete(cli._id + '_' + comp);
      db.collection('auditoria').add({ acao: 'sem_movimento_pela_area_do_cliente', detalhe: (cli.nome || 'cliente') + ' · ' + comp, origem: 'area-cliente', feitoPor: '', feitoPorNome: 'Área do Cliente (pelo robô)', quando: agora }).catch(() => {});
    }
    log('Área do Cliente: sem movimento marcado pelo cliente -', (link.nome || token.slice(0, 6)) + ' ' + comp);
    await doc.ref.delete();
    fila.add(token); agendar();
  }

  // a avaliação do atendimento (plano do Acessórias, 18/11/2026, ficha avaliacao-do-atendimento; frase do dono: "Seguir"): só no chamado concluído
  // deste link; grava `avaliacao` no chamados/{id} interno (o espelho não leva: chamadoInterno escolhe os campos). Avaliar
  // de novo substitui. Sem mexer no atualizadoEm (a avaliação não reabre nem sobe o chamado na lista da equipe).
  const avaliacoesHoje = { dia: '', porToken: {} };
  async function tratarAvaliacao(doc, p, a) {
    const token = R.tokenValido(p.token) ? p.token : '';
    if (!token) { await doc.ref.delete(); return; }
    const dia = hojeIso();
    if (avaliacoesHoje.dia !== dia) { avaliacoesHoje.dia = dia; avaliacoesHoje.porToken = {}; }
    if ((avaliacoesHoje.porToken[token] || 0) >= 30) { await doc.ref.delete(); return; }
    avaliacoesHoje.porToken[token] = (avaliacoesHoje.porToken[token] || 0) + 1;
    const ref = db.collection('chamados').doc(a.chamadoId);
    const snap = await ref.get();
    const c = snap.exists ? snap.data() : null;
    if (!c || c.token !== token || c.situacao !== 'concluido') { await doc.ref.delete(); return; }
    await ref.update({ avaliacao: { nota: a.nota, comentario: a.comentario, em: new Date().toISOString() } });
    log('Área do Cliente: avaliação', a.nota, 'de 5 -', c.empresa || a.chamadoId);
    painel.atividade('area-cliente', 'Avaliação do atendimento — ' + (c.empresa || 'cliente'), a.nota + ' de 5 · ' + (c.titulo || '') + (a.comentario ? ' · "' + a.comentario.slice(0, 120) + '"' : ''));
    await doc.ref.delete();
  }

  const LIMITE_LEITURAS_POR_DIA = 200;
  const leiturasHoje = { dia: '', porToken: {} };
  async function tratarLeitura(doc, p, guiaId) {
    const token = R.tokenValido(p.token) ? p.token : '';
    const linkSnap = token ? await espelhoDe(token).get() : null;
    if (!linkSnap || !linkSnap.exists) { await doc.ref.delete(); return; }
    const dia = hojeIso();
    if (leiturasHoje.dia !== dia) { leiturasHoje.dia = dia; leiturasHoje.porToken = {}; }
    if ((leiturasHoje.porToken[token] || 0) >= LIMITE_LEITURAS_POR_DIA) { await doc.ref.delete(); return; }
    leiturasHoje.porToken[token] = (leiturasHoje.porToken[token] || 0) + 1;
    const guia = await espelhoDe(token).collection('guias').doc(guiaId).get();
    if (!guia.exists) { await doc.ref.delete(); return; }
    const agora = new Date().toISOString();
    const ref = db.collection('areaClienteLeituras').doc(doCore().idDaLeitura(token, guiaId));
    const antes = await ref.get();
    const link = Object.assign({ codigos: [] }, linkSnap.data());
    await ref.set({
      token, guiaId, codigos: (link.codigos || []).map(Number), tipo: String(guia.get('tipo') || ''), competencia: String(guia.get('competencia') || ''),
      primeiraEm: (antes.exists && antes.get('primeiraEm')) || agora, ultimaEm: agora, vezes: ((antes.exists && Number(antes.get('vezes'))) || 0) + 1,
    });
    await doc.ref.delete();
  }
  const danfesHoje = { dia: '', porToken: {} };
  let xmlsGuardados = { chave: '', em: 0, xmls: [] };   // os XMLs do último mês lido (10 min): várias DANFEs do mesmo mês
  async function xmlsDoMes(codigo, competencia) {
    const k = codigo + '_' + competencia;
    if (xmlsGuardados.chave !== k || Date.now() - xmlsGuardados.em > 10 * 60_000) {
      const n = await db.collection('siegNotas').doc(k).get();
      const pasta = n.exists ? path.basename(String(n.get('pasta') || '').replace(/\\/g, '/')) : '';
      const r = await require('./sieg').xmlsJaNoDrive(codigo, pasta || String(codigo), competencia, db);
      xmlsGuardados = { chave: k, em: Date.now(), xmls: r.xmls };
    }
    return xmlsGuardados.xmls;
  }
  async function xmlDaNota(codigo, competencia, chave) {
    return (await xmlsDoMes(codigo, competencia)).find(x => x.includes('Id="NFe' + chave + '"')) || null;
  }
  // ---------- o documento antigo do RH sob pedido (ficha 37, 24/11/2026) ----------
  // Só um documento deste link, marcado sobPedido no espelho e com o caminho conhecido (a última volta do espelho). Lê o
  // arquivo da pasta do cliente e grava os pedaços; os pedaços primeiro, o documento por último (a tela espera por ele).
  const LIMITE_DOCS_DP_POR_DIA = 100;
  const docsDpHoje = { dia: '', porToken: {} };
  async function tratarDocumentoDp(doc, p, id) {
    const token = R.tokenValido(p.token) ? p.token : '';
    const linkSnap = token ? await espelhoDe(token).get() : null;
    if (!linkSnap || !linkSnap.exists) { log('Área do Cliente: pedido de documento do RH descartado (o link não existe)'); await doc.ref.delete(); return; }
    const dia = hojeIso();
    if (docsDpHoje.dia !== dia) { docsDpHoje.dia = dia; docsDpHoje.porToken = {}; }
    if ((docsDpHoje.porToken[token] || 0) >= LIMITE_DOCS_DP_POR_DIA) { log('Área do Cliente: pedido de documento do RH descartado (passou de ' + LIMITE_DOCS_DP_POR_DIA + ' hoje)'); await doc.ref.delete(); return; }
    docsDpHoje.porToken[token] = (docsDpHoje.porToken[token] || 0) + 1;
    const col = espelhoDe(token).collection('documentos');
    const ref = col.doc(id);
    const snap = await ref.get();
    const falhar = async motivo => {
      if (snap.exists) await ref.update({ erro: motivo, atualizadoEm: new Date().toISOString() });
      await doc.ref.delete();
      log('Área do Cliente: documento do RH sob pedido -', id, motivo);
    };
    // o que o próprio cliente mandou pela Área: vem pelo mesmo pedido, com o id do recibo (28/12/2026)
    if (!snap.exists || snap.get('tipo') === 'mandado') { await tratarMandado(doc, token, id); return; }
    if (snap.get('tipo') !== 'dp' || snap.get('sobPedido') !== true) { await falhar('Este documento não pode ser pedido.'); return; }
    if (Number(snap.get('partes')) > 0) { await doc.ref.delete(); return; }
    const onde = caminhosDp.get(token + '/' + id);
    if (!onde) { await falhar('O escritório ainda está organizando este documento. Tente de novo em alguns minutos.'); return; }
    let bytes;
    try { bytes = fs.readFileSync(onde.arquivo); } catch (e) { await falhar('O arquivo ainda não chegou ao computador do escritório. Tente mais tarde.'); return; }
    if (bytes.length > MAIOR_ARQUIVO_DP) { await falhar('Este arquivo é grande demais para baixar por aqui. Peça ao escritório.'); return; }
    const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
    for (const pd of pedacos) await col.doc(id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: id }));
    await ref.update({ partes: pedacos.length, tamanho: bytes.length, erro: null, atualizadoEm: new Date().toISOString() });
    servidosDp.add(token + '/' + id);
    hashes.delete(token + '/documentos/' + id);
    await doc.ref.delete();
    log('Área do Cliente: documento do RH entregue sob pedido -', onde.nome);
  }

  // ---------- o que o cliente mandou pela Área (28/12/2026: "o cliente nao pode ver oque ele enviou pq?") ----------
  // documentos/{id do recibo} com o tipo 'mandado' e os pedaços em {id}~{n}: gravado ao receber; os de antes, quando o
  // cliente pede (o arquivo do Drive, e só o deste link).
  async function guardarMandado(token, id, nome, bytes) {
    const col = espelhoDe(token).collection('documentos');
    const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
    // os pedaços primeiro; o documento por último (a tela espera por ele)
    for (const pd of pedacos) await col.doc(id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: id }));
    await col.doc(id).set(R.conferirListaBranca('documentoMandado', { tipo: 'mandado', id, nome, tamanho: bytes.length, partes: pedacos.length, atualizadoEm: new Date().toISOString() }));
  }
  async function tratarMandado(doc, token, id) {
    const rec = await db.collection('areaClienteRecebidos').doc(id).get();
    // de outro link, ou de ninguém: descarta sem dizer nada
    if (!rec.exists || rec.get('token') !== token) { await doc.ref.delete(); return; }
    const nome = String(rec.get('nome') || 'documento');
    const falhar = async erro => {
      await espelhoDe(token).collection('documentos').doc(id).set(R.conferirListaBranca('documentoMandado', { tipo: 'mandado', id, nome, partes: 0, erro, atualizadoEm: new Date().toISOString() }));
      await doc.ref.delete();
      log('Área do Cliente: o que o cliente mandou, sob pedido -', id, erro);
    };
    if (!fs.existsSync(DRIVE)) { await falhar('O computador do escritório está sem o Drive agora. Tente mais tarde.'); return; }
    let bytes;
    try { bytes = fs.readFileSync(R.caminhoDoRecebido(DRIVE, token, rec.data())); }
    catch (e) { await falhar('O escritório já guardou este arquivo em outra pasta. Peça pelas Solicitações.'); return; }
    if (bytes.length > MAIOR_ARQUIVO_DP) { await falhar('Este arquivo é grande demais para abrir por aqui. Peça ao escritório.'); return; }
    await guardarMandado(token, id, nome, bytes);
    await doc.ref.delete();
    log('Área do Cliente: o que o cliente mandou, entregue sob pedido -', id);
  }

  async function tratarDanfe(doc, p, chave) {
    const P = doCore();
    const token = R.tokenValido(p.token) ? p.token : '';
    const linkSnap = token ? await espelhoDe(token).get() : null;
    if (!linkSnap || !linkSnap.exists) { log('Área do Cliente: pedido de DANFE descartado (o link não existe)'); await doc.ref.delete(); return; }
    const link = Object.assign({ codigos: [] }, linkSnap.data());
    const nfse = P.nfseDaChave(chave), partes = nfse ? null : P.partesDaChave(chave);
    const mapa = nfse ? null : await clientesDoEntregas();
    const emitente = nfse ? null : (link.codigos || []).map(Number).map(c => empresaDoCodigo(c, mapa, link)).find(e => e.cnpj === partes.cnpj);
    // ligando, a lista das notas recebidas ainda não chegou: o pedido fica na caixa, que é relida
    if (!nfse && !emitente && primeirasNotas) return;
    const dia = hojeIso();
    if (danfesHoje.dia !== dia) { danfesHoje.dia = dia; danfesHoje.porToken = {}; }
    if ((danfesHoje.porToken[token] || 0) >= LIMITE_DANFES_POR_DIA) { log('Área do Cliente: pedido de DANFE descartado (passou de ' + LIMITE_DANFES_POR_DIA + ' hoje)'); await doc.ref.delete(); return; }
    danfesHoje.porToken[token] = (danfesHoje.porToken[token] || 0) + 1;
    const id = P.idDaDanfe(chave);
    const col = espelhoDe(token).collection('documentos');
    const ja = await col.doc(id).get();
    if (ja.exists && !ja.get('erro')) { await doc.ref.delete(); return; }
    // a NFS-e (30/11/2026): a empresa do link pelo código, o XML pelo número na pasta do mês, a DANFSe do nads
    if (nfse) { await tratarDanfse(doc, link, col, id, chave, nfse); return; }
    const nome = 'DANFE ' + partes.numero + '.pdf';
    const recebida = emitente ? null : entradas.empresaDaNota(link.codigos || [], chave);
    const emp = emitente || (recebida && empresaDoCodigo(recebida.codigo, mapa, link));
    const gravarMeta = extra => col.doc(id).set(R.conferirListaBranca('documentoDanfe', Object.assign({ tipo: 'danfe', id, nome, chave, partes: 0, atualizadoEm: new Date().toISOString() }, recebida ? { entrada: true } : {}, extra)));
    if (!emp) { await gravarMeta({ erro: 'Esta nota não é de uma empresa deste link.' }); await doc.ref.delete(); return; }
    const xml = await xmlDaNota(emp.codigo, recebida ? recebida.competencia : partes.competencia, chave);
    if (!xml) {
      await gravarMeta({ erro: 'O XML desta nota ainda não chegou ao Drive do escritório. Tente de novo mais tarde.' });
      await doc.ref.delete();
      log('Área do Cliente: DANFE sem o XML no Drive -', emp.nome, chave);
      return;
    }
    const bytes = Buffer.from(await require('./gerado/danfse').desenharDanfe(xml));
    const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
    // os pedaços primeiro; o documento por último (a tela espera por ele)
    for (const pd of pedacos) await col.doc(id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: id }));
    await gravarMeta({ partes: pedacos.length });
    await doc.ref.delete();
    log('Área do Cliente: DANFE no espelho -', emp.nome, '· nota', partes.numero);
    painel.atividade('area-cliente', 'DANFE pedida pelo cliente' + (link.nome ? ' — ' + link.nome : ''), 'nota ' + partes.numero);
  }

  /** A DANFSe de uma NFS-e do relatório do dia: só da empresa do link; só a NFS-e nacional tem o desenho. */
  async function tratarDanfse(doc, link, col, id, chave, nfse) {
    const nome = 'DANFSe ' + nfse.numero + '.pdf';
    const gravarMeta = extra => col.doc(id).set(R.conferirListaBranca('documentoDanfe', Object.assign({ tipo: 'danfe', id, nome, chave, partes: 0, atualizadoEm: new Date().toISOString() }, extra)));
    if (!(link.codigos || []).map(Number).includes(nfse.codigo)) { await gravarMeta({ erro: 'Esta nota não é de uma empresa deste link.' }); await doc.ref.delete(); return; }
    // os XMLs do mês (a mesma busca da DANFE); a nota de serviço pelo número dela
    await xmlDaNota(nfse.codigo, nfse.competencia, '');
    const numero = new RegExp('<(?:\\w+:)?(?:nNFSe|Numero)>0*' + nfse.numero + '</');
    const xml = xmlsGuardados.xmls.find(x => /<(?:\w+:)?(?:infNFSe|CompNfse|Nfse)\b/.test(x) && numero.test(x)) || null;
    if (!xml) {
      await gravarMeta({ erro: 'O XML desta nota ainda não chegou ao Drive do escritório. Tente de novo mais tarde.' });
      await doc.ref.delete();
      log('Área do Cliente: DANFSe sem o XML no Drive -', nfse.codigo, nfse.competencia, 'nota', nfse.numero);
      return;
    }
    // a DANFSe do nads é a da NFS-e nacional; a nota no padrão antigo da prefeitura (ABRASF) não tem o desenho
    if (!/<(?:\w+:)?infNFSe\b/.test(xml)) {
      await gravarMeta({ erro: 'Esta nota é do sistema da prefeitura: o PDF dela fica com o escritório. Peça pelas Solicitações.' });
      await doc.ref.delete();
      return;
    }
    const bytes = Buffer.from(await doCore().pdfDaDanfse(xml));
    const pedacos = R.pedacosDoPdf(bytes.toString('base64'));
    for (const pd of pedacos) await col.doc(id + '~' + pd.n).set(R.conferirListaBranca('pedacoDp', { base64: pd.base64, n: pd.n, total: pd.total, de: id }));
    await gravarMeta({ partes: pedacos.length });
    await doc.ref.delete();
    log('Área do Cliente: DANFSe no espelho -', nfse.codigo, '· nota', nfse.numero);
    painel.atividade('area-cliente', 'DANFSe pedida pelo cliente' + (link.nome ? ' — ' + link.nome : ''), 'nota ' + nfse.numero);
  }

  let filaChamados = Promise.resolve();
  const verChamados = docs => docs.forEach(d => { filaChamados = filaChamados.then(() => tratarChamado(d)); });
  ouvir('Área do Cliente: caixa dos chamados', () => db.collection('areaClienteChamados').limit(20), snap => verChamados(snap.docs), log);
  // a destinação e o PDF da nota de entrada que chegaram antes das notas do SIEG (o robô ligando) tentam de novo
  setInterval(() => { db.collection('areaClienteChamados').limit(20).get().then(s => verChamados(s.docs.filter(d => doCore().destinosDoPedido(d.data()) || doCore().chaveDoPedidoDeDanfe(d.data())))).catch(() => {}); }, 60e3);

  // ---------- 4. a caixa dos envios ----------
  const tratandoEnvios = new Set();
  async function tratarEnvio(doc) {
    if (tratandoEnvios.has(doc.id)) return;
    tratandoEnvios.add(doc.id);
    try {
      await limitesProntos;
      const atual = await doc.ref.get();
      if (!atual.exists) return;
      const v = R.validarPedidoDeEnvio(atual.data());
      const token = v.envio ? v.envio.token : '';
      const linkSnap = token ? await espelhoDe(token).get() : null;
      // a empresa com o checklist do mês ligado (a primeira do link, a que recebe os envios) tem o teto maior do dia
      const primeira = Number((((linkSnap && linkSnap.exists && linkSnap.data().codigos) || [])[0]));
      let comRelacao = false;
      try { comRelacao = prontos.cadastro && !!doCore().relacaoDoDocumentoDoCadastro(primeira, cadastroDoCodigo(primeira), new Date()); } catch (e) { log('Área do Cliente: a relação da empresa não foi lida -', e.message); }
      const d = R.decidirEnvio(v, { linkExiste: !!(linkSnap && linkSnap.exists), contagem: limites.envios, dia: hojeIso(), comRelacao });
      // o cadastro ainda não carregou e o envio passaria do teto comum: espera (a caixa é relida), em vez de jogar fora
      if (d.acao === 'descartar' && !v.erro && linkSnap && linkSnap.exists && !prontos.cadastro) return;
      if (d.acao === 'descartar') {
        log('Área do Cliente: envio descartado (' + d.motivo + ')');
        await doc.ref.delete();
        return;
      }
      const link = Object.assign({ codigos: [] }, linkSnap.data());
      // link de grupo: vai para a pasta da primeira empresa do link
      const empresa = empresaDoCodigo(Number((link.codigos || [])[0]), await clientesDoEntregas(), link);
      if (!fs.existsSync(DRIVE)) throw new Error('o Drive (' + DRIVE + ') não está no ar');
      const agora = new Date();
      const pasta = path.join(pastaDoCliente(String(agora.getFullYear()), String(empresa.codigo), empresa.nome), PASTA_DOS_RECEBIDOS, String(agora.getMonth() + 1).padStart(2, '0'));
      fs.mkdirSync(pasta, { recursive: true });
      const final = salvarSemRepetir(pasta, R.nomeNoDrive(v.envio, agora), v.envio.buffer);
      const recebidoEm = agora.toISOString();
      // o comprovante mandado pela guia leva de que guia é (plano do Acessórias, 18/11/2026, ficha comprovante-da-guia, parte B; frase do dono: "Seguir")
      const guiaDoEnvio = v.envio.tipo === 'comprovante' ? doCore().guiaDoComprovante(v.envio.nome) : null;
      // a distribuição de lucro vai em dados para o banco (data, valor e banco de cada lançamento): a tela não abre o arquivo
      const distribuicao = doCore().distribuicaoDoArquivo(v.envio.nome) ? doCore().lancamentosDoPdf(v.envio.buffer.toString('latin1')) : [];
      await db.collection('areaClienteRecebidos').doc(doc.id).set({
        token, codigo: empresa.codigo, empresa: empresa.nome, nome: v.envio.nome, tipo: v.envio.tipo, tamanho: v.envio.tamanho,
        pastaDrive: path.relative(DRIVE, pasta), arquivoDrive: path.basename(final), recebidoEm,
        ...(guiaDoEnvio ? { guiaTipo: guiaDoEnvio.tipo, guiaCompetencia: guiaDoEnvio.competencia, ...(guiaDoEnvio.tributo ? { guiaTributo: guiaDoEnvio.tributo } : {}) } : {}),
        ...(distribuicao.length ? { distribuicao } : {}),
      });
      await gravar(token, 'envios/' + doc.id, R.reciboDoEnvio({ id: doc.id, nome: v.envio.nome, tipo: v.envio.tipo, tamanho: v.envio.tamanho, recebidoEm, distribuicao }), 'recibo');
      // o cliente abre o que mandou; um erro aqui não impede o recibo (sem isto, o pedido dele busca no Drive)
      try { await guardarMandado(token, doc.id, v.envio.nome, v.envio.buffer); } catch (e) { log('Área do Cliente: o arquivo recebido não ficou para o cliente abrir -', e.message); }
      // o extrato mandado pela Área baixa a pendência do mês (documentosMensal, origem areaCliente), como fazia o portal
      // antigo: a tela de Pendências mostra recebido e a régua para de cobrar (plano do Acessórias, 17/11/2026, fichas o-que-falta-mandar e pedidos-do-mandei; frase do dono: "No sino").
      // Um erro aqui não impede o recibo.
      try {
        // qual documento baixa (22/11/2026, Documentos do cliente): o extrato, a aplicação (o nome começa por "Aplicação") e o
        // comprovante; antes o comprovante nunca baixava e a aplicação baixava o extrato
        const qual = doCore().documentoDoEnvio(v.envio.tipo, v.envio.nome);
        const comp = qual ? doCore().competenciaDoEnvio(v.envio.tipo, agora, v.envio.nome) : null;
        const cli = comp ? (await clientesDoEntregas()).get(String(empresa.codigo)) : null;
        if (comp && cli && cli._id) {
          await baixarPelaArea(db, cli._id + '_' + comp, qual, { cliente: { id: cli._id, nome: cli.nome || empresa.nome }, competencia: comp, em: recebidoEm, arquivo: path.basename(final) });
          pendenciasEmCache.delete(cli._id + '_' + comp);
        }
      } catch (e) { log('Área do Cliente: a pendência do mês não baixou -', e.message); }
      await contar('envios', token);
      await doc.ref.delete();
      // o "Falta enviar" do sino some já, sem esperar a volta de 30 min
      fila.add(token); agendar();
      log('Área do Cliente: arquivo recebido -', empresa.codigo + ' ' + empresa.nome, '->', path.relative(DRIVE, final));
      if (guiaDoEnvio) painel.atividade('area-cliente', 'Comprovante de guia recebido — ' + empresa.codigo + ' ' + empresa.nome, doCore().rotuloDoComprovante(guiaDoEnvio) + ' → ' + path.relative(DRIVE, final));
      else painel.atividade('area-cliente', 'Arquivou o que o cliente mandou — ' + empresa.codigo + ' ' + empresa.nome, v.envio.nome + ' → ' + path.relative(DRIVE, final));
    } catch (err) {
      log('Área do Cliente: envio ficou esperando -', err.message);
      painel.erro('area-cliente', 'Um arquivo da Área do Cliente ficou esperando', err.message);
    } finally { tratandoEnvios.delete(doc.id); }
  }
  let filaEnvios = Promise.resolve();
  const verEnvios = docs => docs.forEach(d => { filaEnvios = filaEnvios.then(() => tratarEnvio(d)); });
  ouvir('Área do Cliente: caixa dos envios', () => db.collection('areaClienteEnvios').limit(5), snap => verEnvios(snap.docs), log);
  // o que ficou esperando (Drive fora do ar) tenta de novo
  setInterval(() => { db.collection('areaClienteEnvios').limit(5).get().then(s => verEnvios(s.docs)).catch(() => {}); }, A_CADA_MS);

  // ---------- 4c. os comunicados do escritório (22/11/2026, ficha comunicados) ----------
  // A coleção é pequena (o admin e os diretores publicam de vez em quando): mudou, todos os links refazem o resumo/comunicados.
  let primeiroComunicado = true;
  ouvir('Área do Cliente: comunicados', () => db.collection('areaClienteComunicados'), snap => {
    comunicados.clear();
    for (const d of snap.docs) { const c = doCore().lerComunicado(d.id, d.data()); if (c) comunicados.set(d.id, c); }
    if (!primeiroComunicado) { for (const t of links.keys()) fila.add(t); agendar(); }
    primeiroComunicado = false;
  }, log);

  // ---------- 4b. as recusas da equipe (22/11/2026, Documentos do cliente; o dono: "Faz e publica a regra") ----------
  // A equipe grava areaClienteRecusas/{id do recebido} { motivo, por, porUid, em, tratada: false }. O robô: marca o recibo do
  // cliente como recusado (o motivo aparece na lista de enviados e no sino), desfaz a baixa do documento no mês só quando
  // foi este envio pela Área que a deu (o "Falta mandar" volta), anota em areaClienteRecebidos para a equipe ver e marca a
  // recusa como tratada. Recusa torta ou de recebido que não existe: tratada sem mexer em nada.
  const tratandoRecusas = new Set();
  async function tratarRecusa(doc) {
    if (tratandoRecusas.has(doc.id)) return;
    tratandoRecusas.add(doc.id);
    try {
      const recusa = doCore().recusaLida(doc.data());
      const recSnap = await db.collection('areaClienteRecebidos').doc(doc.id).get();
      const rec = recSnap.exists ? recSnap.data() : null;
      const agora = new Date().toISOString();
      if (!recusa || !rec || !R.tokenValido(rec.token)) { await doc.ref.set({ tratada: true, tratadaEm: agora, semEfeito: true }, { merge: true }); return; }
      // o recibo do cliente com o motivo
      await gravar(rec.token, 'envios/' + doc.id, R.reciboDoEnvio({ id: doc.id, nome: rec.nome, tipo: rec.tipo, tamanho: rec.tamanho, recebidoEm: rec.recebidoEm, recusa: { motivo: recusa.motivo, em: recusa.em || agora } }), 'recibo');
      // a baixa do documento no mês volta atrás (só a que veio deste envio pela Área)
      try {
        const qual = doCore().documentoDoEnvio(rec.tipo, rec.nome);
        const comp = qual ? doCore().competenciaDoEnvio(rec.tipo, new Date(rec.recebidoEm || agora), rec.nome) : null;
        const cli = comp ? (await clientesDoEntregas()).get(String(rec.codigo)) : null;
        if (comp && cli && cli._id) {
          const id = cli._id + '_' + comp;
          if (await desfazerBaixaDaArea(db, id, qual, { arquivo: rec.arquivoDrive, em: agora, motivo: recusa.motivo })) pendenciasEmCache.delete(id);
        }
      } catch (e) { log('Área do Cliente: a recusa não reabriu a pendência -', e.message); }
      await recSnap.ref.set({ recusa: { motivo: recusa.motivo, por: recusa.por, em: recusa.em || agora } }, { merge: true });
      await doc.ref.set({ tratada: true, tratadaEm: agora }, { merge: true });
      db.collection('auditoria').add({ acao: 'recusa_de_documento', detalhe: (rec.empresa || '') + ' · ' + (rec.nome || '') + ' · ' + recusa.motivo, origem: 'area-cliente', feitoPor: '', feitoPorNome: (recusa.por || 'Escritório') + ' (pelo robô)', quando: agora }).catch(() => {});
      log('Área do Cliente: documento recusado -', (rec.empresa || '') + ' · ' + (rec.nome || ''));
      fila.add(rec.token); agendar();
    } catch (e) { log('Área do Cliente: a recusa ficou esperando -', e.message); } finally { tratandoRecusas.delete(doc.id); }
  }
  ouvir('Área do Cliente: recusas', () => db.collection('areaClienteRecusas').where('tratada', '==', false).limit(20), snap => { for (const d of snap.docs) void tratarRecusa(d); }, log);

  // ---------- 5. os espelhos órfãos: na hora em que o link some e, por garantia, uma varredura por dia ----------
  let limpoEm = '';
  async function varrer() {
    if (limpoEm === hojeIso() || !prontos.links) return;
    limpoEm = hojeIso();
    const apagados = await limparEspelhosOrfaos(db, new Set(links.keys()), log);
    apagados.forEach(esquecer);
  }
  setTimeout(() => varrer().catch(e => log('Área do Cliente: limpeza dos órfãos falhou -', e.message)), 10 * 60 * 1000);
  setInterval(() => varrer().catch(e => log('Área do Cliente: limpeza dos órfãos falhou -', e.message)), 36e5);
  revogados = token => {
    limparEspelhosOrfaos(db, new Set(links.keys()), log, { so: [token] })
      .then(a => a.forEach(esquecer))
      .catch(e => log('Área do Cliente: o espelho do link revogado não foi apagado -', e.message));
  };

  log('Área do Cliente: ligado (espelho dos links, caixas de chamados e de envios)');
}

module.exports = { iniciarAreaDoCliente, limparEspelhosOrfaos, arquivosDoEscritorio, certidoesDaPasta, saidaDoEscritorio, pastaDoCliente, baixarPelaArea, desfazerBaixaDaArea, salvarSemRepetir, cadastroDoCodigo, cadastrosOuvidos, ESCRITORIO };
