// Arquivo mandado pelo nads (Tarefas › Drive › "Enviar para o Claudio Secretário") para a pasta
// Claudio Secretario, de onde a rotina de arquivamento (a do PC, /organizar) tira na próxima rodada.
//
// A tela cria enviosSecretario/{id} ({ status: 'enviando', nome, tamanho, partes, competencia, cliente,
// codigo, criadoPor, criadoPorUid }), sobe o arquivo em pedaços (partes/{n} { dados: bytes }) e passa
// o envio para 'pendente'. Este módulo, no vigia:
//   1. junta os pedaços e confere o tamanho;
//   2. grava em Claudio Secretario/<competencia>/<cliente> — o nome do cliente vem do cadastro pelo
//      código ("58" -> clientes.codigoOrigem), senão o que a tela mandou, senão "Enviados pelo nads" —,
//      na mesma pasta onde o robô do Gmail guarda (pela API na nuvem, em disco no PC);
//   3. apaga os pedaços (o arquivo não fica no banco) e responde no envio ('pronto', pasta, nomeFinal).
// Nunca apaga nem sobrescreve nada no Drive (o extrato substituído só muda para a pasta SUBSTITUÍDOS, 06/11/2026): nome
// repetido com conteúdo diferente vira "nome (2).pdf" e
// o mesmo arquivo de novo não é gravado duas vezes (salvarArquivo).
// O extrato do mês que a Importação manda ("Extrato SICOOB 06-2026.pdf", com o código da empresa) não espera o
// arquivamento: vai direto para CONTÁBIL/EXTRATOS/AAAA/MM/BANCÁRIOS/<BANCO> na pasta da empresa, na frente da fila
// (Vitor, 19/10/2026: "após eu pesquisar no e-mail, upe imediatamente na pasta… em até 2 minutos, priorize eles acima
// de todos"). Sem a empresa no mapa do Drive (ou sem a API do Drive), cai no Claudio Secretario como antes.
// O comprovante do mês da aba Comprovantes ("Comprovante BRADESCO 02-2026 - <nome original>.pdf") vai igual, para
// CONTÁBIL/EXTRATOS/AAAA/MM/COMPROVANTES/<BANCO>, com o nome original (Vitor, 27/10/2026: "não tá upando o comprovante no
// drive… deixe a lógica idêntica ao que funciona").
const fs = require('fs');
const path = require('path');
const { ouvir } = require('./ouvinte');
// o painel do robô (21/10/2026): o arquivo mandado pelo nads que foi gravado e o que deu erro
const painel = require('./painel');
const baixar = require('./download-attachments');
const USAR_DRIVE_API = process.env.USAR_DRIVE_API === '1';
const driveArquivos = USAR_DRIVE_API ? require('./drive-arquivos.js') : null;
// o anexo das notificações (o PDF do comunicado, o print da dúvida) em "Anexos do nads" (10/12/2026): só na nuvem
const anexosDeNotificacao = USAR_DRIVE_API ? require('./anexos-de-notificacao.js') : null;

const PASTA_SEM_CLIENTE = 'Enviados pelo nads';
// 50 MB (30/12/2026, eram 25): até aqui o envio é montado na memória. O mesmo limite vale para o anexo de notificação na regra do banco.
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_PARTES = 60;
// a máquina da nuvem tem 1 GB de memória: arquivo a partir deste tamanho é tratado um de cada vez
const GRANDE_BYTES = 10 * 1024 * 1024;
// O arquivo de até 200 MB (30/12/2026, o Vitor: "para caber tbm uns 200mb"). Acima de 50 MB a máquina da nuvem não junta tudo
// na memória: os pedaços são lidos do banco aos poucos e gravados num arquivo do disco, que sobe ao Drive em partes de 8 MB (o
// envio retomável do backup) ou, no PC, é copiado para a pasta. Um de cada vez, na mesma fila dos de 10 MB para cima. Só o envio
// comum ao Claudio Secretario: o anexo de notificação e o arquivo para o cliente continuam até 50 MB, e o Mandei, até 25.
// Os mesmos números estão no core (MAX_ENVIO_SECRETARIO) e na regra do banco.
const MAX_BYTES_GRANDE = 200 * 1024 * 1024;
const MAX_PARTES_GRANDE = 240;
const PARTES_POR_LEITURA = 8;
const PASTA_DOS_GRANDES = process.env.ENVIOS_GRANDES_PASTA || path.join(require('os').tmpdir(), 'nads-envios-grandes');
// o que tem de sobrar no disco depois de guardar o arquivo
const FOLGA_NO_DISCO = 500 * 1024 * 1024;
// envio que ficou pela metade (a pessoa fechou a tela no meio) e resposta velha: some do banco
const ABANDONADO_MS = 2 * 36e5;
// a resposta (sem os pedaços, que já foram apagados) fica 30 dias: a tela mostra onde o arquivo foi parar
const RESPOSTA_DURA_MS = 30 * 24 * 36e5;
const ESPERA_MS = 15 * 60 * 1000;
// o PDF da guia no espelho da Área do Cliente: pedaços de até 700 KB (em base64), cabem folgados num documento
const PEDACO_PDF_CLIENTE = 700 * 1024;

// Confere o envio e junta os pedaços. Devolve { erro } ou { buffer, nome, competencia }.
// pegar(i) devolve o pedaço i (ou null): vem um de cada vez, direto para o lugar dele no arquivo, para um arquivo de 50 MB
// não ocupar a memória duas vezes.
async function montarEnvio(envio, pegar) {
  if (!envio || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(envio.competencia || '')) return { erro: 'competência inválida' };
  const n = Number(envio.partes);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PARTES) return { erro: 'quantidade de partes inválida' };
  const tamanho = Number(envio.tamanho);
  if (!Number.isInteger(tamanho) || tamanho < 1 || tamanho > MAX_BYTES) return { erro: 'tamanho fora do limite' };
  const buffer = Buffer.alloc(tamanho);
  let lidos = 0;
  for (let i = 0; i < n; i++) {
    const dados = await pegar(i);
    if (!dados) return { erro: 'faltam partes do arquivo (' + i + ' de ' + n + ')' };
    if (lidos + dados.length > tamanho) return { erro: 'o arquivo chegou incompleto' };
    buffer.set(dados, lidos);
    lidos += dados.length;
  }
  if (lidos !== tamanho) return { erro: 'o arquivo chegou incompleto' };
  const nome = String(envio.nome || '').split(/[\\/]/).pop().trim() || 'arquivo';
  return { buffer, nome, competencia: envio.competencia };
}

/** O envio passa de 50 MB (vai pelo disco)? */
const envioGrande = envio => Number(envio && envio.tamanho) > MAX_BYTES;

/** Confere o envio grande antes de ler os pedaços. Devolve { erro } ou { nome, competencia, partes, tamanho }. */
function conferirEnvioGrande(envio) {
  if (!envio || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(envio.competencia || '')) return { erro: 'competência inválida' };
  const tamanho = Number(envio.tamanho);
  if (!Number.isInteger(tamanho) || tamanho > MAX_BYTES_GRANDE) return { erro: 'passa de ' + MAX_BYTES_GRANDE / 1024 / 1024 + ' MB' };
  // só o envio comum: os outros caminhos leem o arquivo inteiro (a guia, o anexo, a Área do Cliente)
  if (envio.criadoPorUid === 'mandei' || envio.anexoDe || areaDoEnvioAoCliente(envio.cliente)) return { erro: 'passa de ' + MAX_BYTES / 1024 / 1024 + ' MB' };
  const partes = Number(envio.partes);
  if (!Number.isInteger(partes) || partes < 1 || partes > MAX_PARTES_GRANDE) return { erro: 'quantidade de partes inválida' };
  const nome = String(envio.nome || '').split(/[\\/]/).pop().trim() || 'arquivo';
  return { nome, competencia: envio.competencia, partes, tamanho };
}

/**
 * Os pedaços do envio grande, do banco para um arquivo do disco, poucos de cada vez (a memória não cresce com o arquivo).
 * ref: o documento do envio. Devolve { erro } ou { md5, bytes }.
 */
async function baixarEnvioParaODisco(ref, c, caminho) {
  const crypto = require('crypto');
  const hash = crypto.createHash('md5');
  let bytes = 0;
  const saida = fs.openSync(caminho, 'w');
  try {
    for (let i = 0; i < c.partes; i += PARTES_POR_LEITURA) {
      const refs = [];
      for (let n = i; n < Math.min(i + PARTES_POR_LEITURA, c.partes); n++) refs.push(ref.collection('partes').doc(String(n)));
      const docs = await ref.firestore.getAll(...refs);
      for (const d of docs) {
        if (!d.exists) return { erro: 'faltam partes do arquivo' };
        const pedaco = Buffer.from(d.get('dados') || []);
        bytes += pedaco.length;
        if (bytes > c.tamanho) return { erro: 'o arquivo chegou maior do que o anunciado' };
        fs.writeSync(saida, pedaco);
        hash.update(pedaco);
      }
    }
  } finally { fs.closeSync(saida); }
  if (bytes !== c.tamanho) return { erro: 'o arquivo chegou incompleto' };
  return { md5: hash.digest('hex'), bytes };
}

/** O md5 de um arquivo do disco, lido aos poucos. */
function md5DoDisco(caminho) {
  const hash = require('crypto').createHash('md5');
  const fd = fs.openSync(caminho, 'r');
  try {
    const buf = Buffer.alloc(4 * 1024 * 1024);
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) hash.update(buf.subarray(0, n));
  } finally { fs.closeSync(fd); }
  return hash.digest('hex');
}

/** Copia o arquivo grande para a pasta do disco (o robô do PC), como o salvarArquivo: nunca sobrescreve. Devolve { nome, jaEstava }. */
function copiarGrandeParaAPasta(pasta, nome, caminho, md5DoArquivo) {
  const limpo = baixar.sanitizar(nome);
  const ext = path.extname(limpo);
  const base = path.basename(limpo, ext);
  const tamanho = fs.statSync(caminho).size;
  let candidato = limpo;
  let n = 1;
  while (fs.existsSync(path.join(pasta, candidato))) {
    const la = path.join(pasta, candidato);
    if (fs.statSync(la).size === tamanho && md5DoDisco(la) === md5DoArquivo) return { nome: candidato, jaEstava: true };
    candidato = base + ' (' + (++n) + ')' + ext;
  }
  fs.copyFileSync(caminho, path.join(pasta, candidato));
  return { nome: candidato, jaEstava: false };
}

// A pasta do cliente dentro do mês: o nome do cadastro (pelo código), o que veio, ou "Enviados pelo nads".
function nomeDaPastaDoCliente(envio, porCodigo) {
  const doCadastro = envio.codigo ? porCodigo.get(String(envio.codigo).trim()) : null;
  return (doCadastro && doCadastro.nome) || String(envio.cliente || '').trim() || PASTA_SEM_CLIENTE;
}

async function clientesPorCodigo(db) {
  const m = new Map();
  try {
    (await require('./clientes-cache').clientesAtivos(db)).forEach(d => {
      const c = d.data();
      if (c.codigoOrigem != null) m.set(String(c.codigoOrigem).trim(), Object.assign({ id: d.id }, c));
    });
  } catch (e) { /* sem o cadastro: fica o nome que veio da tela */ }
  return m;
}

// ---------- a guia (DAS/DAE) na Área do Cliente (16/10/2026) ----------
// Quando o envio traz guia/vencimento/valor (lidos do PDF pela tela), além de gravar no Drive o robô põe a guia no espelho
// de cada link da empresa: areasCliente/{token}/guias/{das|dae}-{AAAA-MM}-{codigo} (a GuiaDoCliente do core) e o PDF em
// pedaços em guias/{id}/pdf/{n} ({ base64, n, total }, n de 0). Sem link (areasClientePorEmpresa/{codigo}), não faz nada.

/** O que a tela leu da guia, conferido (ou null: o envio é um arquivo comum). */
function guiaDoEnvio(envio) {
  if (!envio || envio.criadoPorUid === 'mandei') return null;   // o cliente do link nunca põe guia na Área do Cliente
  const tipo = envio.guia === 'DAS' || envio.guia === 'DAE' ? envio.guia : null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(envio.vencimento || ''));
  const data = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
  if (!tipo || !data || data.getDate() !== Number(m[1]) || data.getMonth() !== Number(m[2]) - 1) return null;
  const texto = String(envio.valor || '').trim();
  const valor = /^(\d{1,3}(\.\d{3})*|\d+),\d{2}$/.test(texto) ? Number(texto.replace(/\./g, '').replace(',', '.')) : NaN;
  const codigo = String(envio.codigo == null ? '' : envio.codigo).trim();
  if (!Number.isFinite(valor) || !codigo || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(envio.competencia || '')) return null;
  return { tipo, vencimento: String(envio.vencimento), valor, valorTexto: texto, codigo, competencia: envio.competencia };
}

/** "INSS" -> "inss", "PIS/COFINS" -> "pis-cofins" (o tributo no id; o mesmo do idDaGuiaNoEspelho do core). */
const tributoNoId = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * "dae-2026-09-58", "darf-inss-2026-10-58": o mesmo mês e empresa sobrescreve a guia (a nova substitui a velha; o DAE e o DAM, não). O
 * tributo entra no id da DARF (plano do Acessórias, 17/11/2026, ficha todas-as-guias; frase do dono: "Todas as guias (robô)"), senão a do INSS apaga a do IRRF do mesmo mês.
 * A parcela do parcelamento do Simples tem o id dela ("das-parcelamento-2026-12-58"): não apaga o DAS do mês.
 * n > 1: outra guia do mesmo mês e tipo ("dae-2-2026-12-58"); o fim do id continua sendo o mês e o código.
 */
function idDaGuiaDoCliente(g, n = 1) {
  return [g.tipo.toLowerCase(), tributoNoId(g.tributo), g.tipo === 'DAS' && g.parcelamento ? 'parcelamento' : '', n > 1 ? n : ''].filter(Boolean).join('-') + '-' + g.competencia + '-' + g.codigo;
}

/** A mesma guia: o mesmo valor e o mesmo vencimento. */
const mesmaGuia = (a, b) => a.vencimento === b.vencimento && Math.abs(Number(a.valor) - Number(b.valor)) < 0.005;

/** O aviso à equipe: as duas aparecem, e o cliente pode pagar a velha também. */
const avisoDaGuiaAoLado = velhas => 'ficou ao lado da' + (velhas.length > 1 ? 's' : '') + ' de ' + velhas.join(' e ') + ' do mesmo mês, e o cliente vê todas. '
  + 'Se esta é a refeita, a antiga precisa sair da Área: avise o cliente para não pagar as duas';

/**
 * O DAE e o DAM de outro valor ou vencimento no mesmo mês são outra guia (o ICMS normal, o ST, o DIFAL), também em envios separados:
 * ficam os dois (30/12/2026, decisão do dono). O DAS e a DARF mandados de novo são a refeita.
 */
const ficaAoLado = tipo => tipo === 'DAE' || tipo === 'DAM';

/**
 * O id de cada guia do mesmo mês e tipo, mandadas juntas, diante das que o link já tem (existentes: [{ id, valor, vencimento }]).
 * Mandadas no mesmo lote são guias diferentes (o ICMS normal e o ST): ficam lado a lado. Mandada depois, com outro valor, é a
 * refeita: a nova substitui a velha, como sempre, mas agora com aviso. Primeiro cada nova toma o lugar da única de mesmo
 * vencimento; com outro vencimento, só quando havia uma no lugar e sobrou uma nova. Na dúvida fica ao lado, também com aviso.
 * O DAE e o DAM nunca substituem (ficaAoLado): o aviso diz ao lado de qual ficou, porque pode ser a refeita.
 * Devolve [{ id, aviso }], na ordem das guias.
 */
function idsDasGuiasDoMes(guias, existentes) {
  const r = guias.map(() => null);
  const usados = new Set();
  const pendentes = [];
  const repetidas = [];   // [a guia, a igual a ela no próprio lote]
  guias.forEach((g, k) => {
    const igual = existentes.find(e => mesmaGuia(e, g));
    if (igual) { r[k] = { id: igual.id, aviso: '' }; usados.add(igual.id); return; }
    const jaVai = pendentes.find(j => mesmaGuia(guias[j], g));
    if (jaVai !== undefined) repetidas.push([k, jaVai]); else pendentes.push(k);
  });
  const ocupados = new Set(existentes.map(e => e.id));
  const reais = e => 'R$ ' + (Number(e.valor) || 0).toFixed(2).replace('.', ',') + ' (vence ' + e.vencimento + ')';
  const livres = () => existentes.filter(e => !usados.has(e.id));
  const substitui = (k, sai) => { r[k] = { id: sai.id, aviso: 'substituiu a guia de ' + reais(sai) + ' do mesmo mês' }; usados.add(sai.id); };
  const substituem = !guias.some(g => ficaAoLado(g.tipo));
  if (substituem) for (const k of pendentes) {
    const doVencimento = livres().filter(e => e.vencimento === guias[k].vencimento);
    if (doVencimento.length === 1) substitui(k, doVencimento[0]);
  }
  const sobraram = pendentes.filter(k => !r[k]);
  if (substituem && existentes.length === 1 && livres().length === 1 && sobraram.length === 1) substitui(sobraram.pop(), existentes[0]);
  const ficam = livres();
  for (const k of sobraram) {
    const g = guias[k];
    let n = 1;
    while (ocupados.has(idDaGuiaDoCliente(g, n))) n++;
    const id = idDaGuiaDoCliente(g, n);
    ocupados.add(id);
    r[k] = { id, aviso: ficam.length ? avisoDaGuiaAoLado(ficam.map(reais)) : '' };
  }
  for (const [k, igual] of repetidas) r[k] = { id: r[igual].id, aviso: '' };
  return r;
}

/** 'a vencer' | 'vence hoje' | 'vencida' pela data de hoje (quem mostra recalcula). */
function situacaoDaGuia(vencimento, hoje) {
  const [d, m, a] = vencimento.split('/').map(Number);
  const v = new Date(a, m - 1, d).getTime();
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  return v > h ? 'a vencer' : v === h ? 'vence hoje' : 'vencida';
}

/** O documento guias/{id}: só os campos da GuiaDoCliente (lista branca). */
function docDaGuiaDoCliente(g, hoje) {
  return { id: idDaGuiaDoCliente(g), tipo: g.tipo, competencia: g.competencia, vencimento: g.vencimento, valor: g.valor,
    ...(g.tributo ? { tributo: g.tributo } : {}), situacao: situacaoDaGuia(g.vencimento, hoje || new Date()), temPdf: true };
}

/** O PDF em pedaços de base64: [{ base64, n, total }]. */
function pedacosDoPdfCliente(buffer, tamanho) {
  const b64 = Buffer.from(buffer).toString('base64');
  const t = Math.max(4, Math.floor((tamanho || PEDACO_PDF_CLIENTE) / 4) * 4);   // múltiplo de 4: cada pedaço é base64 inteiro
  const total = Math.max(1, Math.ceil(b64.length / t));
  return Array.from({ length: total }, (_, n) => ({ base64: b64.slice(n * t, (n + 1) * t), n, total }));
}

/** Os links da empresa (areasClientePorEmpresa/{codigo}: { token }, ou { tokens: [] }); vazio = sem Área do Cliente. */
async function tokensDaEmpresa(db, codigo) {
  const d = await db.collection('areasClientePorEmpresa').doc(String(codigo)).get();
  if (!d.exists) return [];
  const x = d.data() || {};
  return [...new Set([].concat(x.token || [], x.tokens || []).filter(t => typeof t === 'string' && t))];
}

async function guiaNaAreaDoCliente(db, envio, buffer, log, avisos) {
  const g = guiaDoEnvio(envio);
  if (!g) return 0;
  return gravarGuiaNaArea(db, g, buffer, log, avisos);
}

/**
 * Grava a guia { tipo, tributo?, vencimento 'dd/mm/aaaa', valor, competencia, codigo } e o PDF no espelho de cada link
 * da empresa (sem link, nada). avisos: recebe o que a equipe precisa conferir (a guia que saiu do lugar ou a que ficou ao lado). Usada pelo envio do nads e pelos lotes do Fiscal e do DP (plano do Acessórias, 17/11/2026, ficha todas-as-guias; frase do dono: "Todas as guias (robô)").
 */
async function gravarGuiaNaArea(db, g, buffer, log, avisos = []) {
  const [r] = await gravarGuiasDoMesNaArea(db, [{ g, buffer }], log);
  avisos.push(...r.avisos);
  if (r.erro) throw r.erro;
  return r.links;
}

/** As guias que o link já tem no lugar desta: a do id de sempre e as que ficaram ao lado. */
async function guiasNoLugar(col, g) {
  const achadas = [];
  // no DAE e no DAM a antiga pode ter sido tirada e deixado um buraco no meio da numeração (30/12/2026)
  const maxFaltas = ficaAoLado(g.tipo) ? 3 : 1;
  for (let n = 1, faltas = 0; faltas < maxFaltas; n++) {
    const d = await col.doc(idDaGuiaDoCliente(g, n)).get();
    if (!d.exists) { faltas++; continue; }
    faltas = 0;
    achadas.push(Object.assign({}, d.data(), { id: idDaGuiaDoCliente(g, n) }));
  }
  // a parcela gravada antes de ter o id dela: a mesma guia fica onde está, não aparece duas vezes
  if (g.parcelamento) {
    const id = idDaGuiaDoCliente(Object.assign({}, g, { parcelamento: false }));
    const d = await col.doc(id).get();
    if (d.exists && !achadas.some(a => a.id === id) && mesmaGuia(d.data(), g)) achadas.push(Object.assign({}, d.data(), { id }));
  }
  return achadas;
}

const vezDaEmpresa = new Map();   // código → a gravação em andamento
/**
 * As guias de um mesmo mês e tipo (o mesmo idDaGuiaDoCliente) que vão juntas: lista [{ g, buffer }]. Devolve, na ordem,
 * { links, avisos, erro }: em quantos links entrou, a guia que ela substituiu e o erro (o de uma não segura as outras).
 */
async function gravarGuiasDoMesNaArea(db, lista, log) {
  // uma por vez em cada empresa (30/12/2026): duas ao mesmo tempo achavam o lugar vazio e uma apagava a outra
  const codigo = String(lista[0].g.codigo);
  const minha = (vezDaEmpresa.get(codigo) || Promise.resolve()).then(() => gravarAsGuiasDoMes(db, lista, log));
  vezDaEmpresa.set(codigo, minha);
  try { return await minha; } finally { if (vezDaEmpresa.get(codigo) === minha) vezDaEmpresa.delete(codigo); }
}

/** Nunca joga erro (o de cada guia volta no resultado): a fila da empresa não para. */
async function gravarAsGuiasDoMes(db, lista, log) {
  const r = lista.map(() => ({ links: 0, avisos: [], erro: null }));
  const falhou = (k, err) => { r[k].erro = r[k].erro || err; };
  try {
    for (const token of await tokensDaEmpresa(db, lista[0].g.codigo)) {
      const col = db.collection('areasCliente').doc(token).collection('guias');
      const ids = idsDasGuiasDoMes(lista.map(x => x.g), await guiasNoLugar(col, lista[0].g));
      for (let k = 0; k < lista.length; k++) {
        const { g, buffer } = lista[k];
        const doc = Object.assign(docDaGuiaDoCliente(g), { id: ids[k].id });
        const pedacos = pedacosDoPdfCliente(buffer);
        try {
          const ref = col.doc(doc.id);
          // o PDF antes da guia (a guia diz temPdf); pedaços velhos de uma guia anterior saem
          const velhos = await ref.collection('pdf').get();
          for (const p of pedacos) await ref.collection('pdf').doc(String(p.n)).set(p);
          await Promise.all(velhos.docs.filter(d => Number(d.id) >= pedacos.length).map(d => d.ref.delete()));
          await ref.set(doc);
        } catch (err) { falhou(k, err); continue; }
        r[k].links++;
        log('guia ' + g.tipo + ' na Área do Cliente:', doc.id, '(' + pedacos.length + ' pedaço' + (pedacos.length > 1 ? 's' : '') + ')' + (ids[k].aviso ? ' - ' + ids[k].aviso : ''));
        if (ids[k].aviso && !r[k].avisos.includes(ids[k].aviso)) {
          r[k].avisos.push(ids[k].aviso);
          painel.atividade('area-cliente', 'Confira a guia ' + [g.tipo, g.tributo].filter(Boolean).join(' ') + ' da empresa ' + g.codigo + ' na Área do Cliente', ids[k].aviso, { aviso: true });
        }
      }
    }
  } catch (err) { lista.forEach((x, k) => falhou(k, err)); }
  return r;
}

// ---------- as guias dos lotes na Área do Cliente (plano do Acessórias, 17/11/2026, ficha todas-as-guias; frase do dono: "Todas as guias (robô)") ----------
// Os lotes do Fiscal (lote-fiscal.js) e do DP (lote-dp.js) mandam as guias por e-mail, impresso, eContador, SCI Report
// ou WhatsApp; antes de apagar os pedaços do PDF, cada guia DAS, DARF, DAE ou DAM vai para a Área do Cliente, seja qual for
// a via. Sem vencimento lido (ou sem valor), a guia não vai e fica anotada no resultado do lote, para a equipe ver.

const TIPOS_DOS_LOTES = ['DAS', 'DARF', 'DAE', 'DAM'];

/** A guia do item do lote ({ vai, leitura }) no formato do gravarGuiaNaArea; null = não é guia da Área ou falta dado. */
function guiaDoLote(vai, leitura) {
  const tipo = String((vai && vai.tipo) || '').toUpperCase();
  if (!TIPOS_DOS_LOTES.includes(tipo)) return null;
  // o leitor dá o vencimento como "20-01-2027"; a guia da Área quer "20/01/2027"
  const vencimento = String((leitura && leitura.vencimento) || '').trim().replace(/^(\d{2})[-.](\d{2})[-.](\d{4})$/, '$1/$2/$3');
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(vencimento);
  const data = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
  if (!data || data.getDate() !== Number(m[1]) || data.getMonth() !== Number(m[2]) - 1) return null;
  const valor = typeof vai.valor === 'number' ? vai.valor : Number(String(vai.valor || '').replace(/[^\d,]/g, '').replace(',', '.'));
  const codigo = String(vai.codigo == null ? '' : vai.codigo).trim();
  if (!Number.isFinite(valor) || valor <= 0 || !codigo || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(vai.competencia || ''))) return null;
  // o tributo só na DARF (o DAS, o DAE e o DAM têm um só): texto curto, só letras, espaço e barra
  const tributo = tipo === 'DARF' ? String(vai.tributo || '').toUpperCase().replace(/[^A-Z /]/g, '').trim().slice(0, 20) : '';
  // a parcela do DAS só muda o id (não vai ao espelho)
  return { tipo, ...(tributo ? { tributo } : {}), vencimento, valor, competencia: vai.competencia, codigo, ...(tipo === 'DAS' && leitura.parcelamento === true ? { parcelamento: true } : {}) };
}

/**
 * As guias de um cliente do lote na Área do Cliente. itens: [{ vai, leitura }]; buffers: o PDF de cada um (na mesma
 * ordem); tipos: as que valem (o lote do DP só a DARF: o FGTS dele já vem do pedidosFgts). Nunca joga erro: devolve
 * { gravadas, semArea: [nome do arquivo + o porquê], avisos?: [nome do arquivo + a guia que saiu do lugar] }.
 */
async function guiasDoLoteNaArea(db, itens, buffers, log, tipos = TIPOS_DOS_LOTES) {
  const r = { gravadas: 0, semArea: [] };
  const porMes = new Map();   // as guias do mesmo mês e tipo vão juntas: uma não apaga a outra
  for (let k = 0; k < itens.length; k++) {
    const vai = itens[k].vai || {};
    if (!tipos.includes(String(vai.tipo || '').toUpperCase())) continue;
    const g = guiaDoLote(vai, itens[k].leitura);
    if (!g) { r.semArea.push((vai.nome || 'guia') + ': sem vencimento ou valor lido'); continue; }
    const id = idDaGuiaDoCliente(g);
    porMes.set(id, [...(porMes.get(id) || []), { g, buffer: buffers[k], nome: vai.nome || 'guia' }]);
  }
  for (const lista of porMes.values()) {
    (await gravarGuiasDoMesNaArea(db, lista, log)).forEach((x, k) => {
      if (x.erro) r.semArea.push(lista[k].nome + ': ' + String(x.erro.message || x.erro).slice(0, 120));
      else if (x.links) r.gravadas++;
      if (x.avisos.length) r.avisos = [...(r.avisos || []), ...x.avisos.map(a => lista[k].nome + ': ' + a)];
    });
  }
  return r;
}

// ---------- o extrato direto na pasta do banco (19/10/2026) ----------

/** "Extrato SICOOB 06-2026.pdf" (o nome que a Importação dá: nomeDoExtratoDoMes) → { banco, mes, ano, ext }; null = não é. */
function extratoDoNome(nome) {
  const m = /^Extrato (.+) (0[1-9]|1[0-2])-(20\d{2})(\.[A-Za-z0-9]{2,5})$/.exec(String(nome || '').trim());
  return m ? { banco: m[1].trim(), mes: m[2], ano: m[3], ext: m[4].toLowerCase() } : null;
}

/** "Comprovante BRADESCO 02-2026 - TITULOS PAGOS.pdf" (o nome que a aba Comprovantes dá) → { banco, mes, ano, ext, original }. */
function comprovanteDoNome(nome) {
  const m = /^Comprovante (.+?) (0[1-9]|1[0-2])-(20\d{2}) - (.+\.[A-Za-z0-9]{2,5})$/.exec(String(nome || '').trim());
  return m ? { banco: m[1].trim(), mes: m[2], ano: m[3], ext: path.extname(m[4]).toLowerCase(), original: m[4].trim() } : null;
}

/**
 * Onde o extrato vai na pasta da empresa, pelo mapa do Drive (os itens do driveIndice): o nome da pasta do banco é o que a
 * empresa já usa para ele (em qualquer mês); senão, o nome do arquivo. Devolve a pasta mais funda que já existe no caminho,
 * as que faltam criar (com o nome certo, acentuado) e o nome final ("06-2026.pdf", como a rotina de arquivamento deixa).
 */
function caminhoDoExtratoNoIndice(itens, clienteId, ex, sub = 'BANCÁRIOS', nomeFinal = ex.mes + '-' + ex.ano + ex.ext) {
  const indice = require('./drive-indice');
  const k = indice.chaveDeNome;
  const idBanco = indice.bancoDaPasta(ex.banco);
  const cam = indice.caminhos(itens, clienteId);
  const usados = new Map();
  for (const it of itens) {
    if (it.t !== 'd') continue;
    const c = cam.get(it.i);
    if (!c || c.length !== 6) continue;
    const ck = c.map(k);
    // o nome da pasta do banco que a empresa já usa (nos extratos; o comprovante também olha os comprovantes)
    if (ck[0] !== 'CONTABIL' || ck[1] !== 'EXTRATOS' || (ck[4] !== 'BANCARIOS' && ck[4] !== k(sub))) continue;
    if ((idBanco && indice.bancoDaPasta(c[5]) === idBanco) || ck[5] === k(ex.banco)) usados.set(c[5], (usados.get(c[5]) || 0) + 1);
  }
  const nomeDoBanco = [...usados].sort((a, b) => b[1] - a[1])[0]?.[0] || ex.banco.toUpperCase();
  const alvo = ['CONTÁBIL', 'EXTRATOS', ex.ano, ex.mes, sub, nomeDoBanco];
  let pai = clienteId;
  let i = 0;
  for (; i < alvo.length; i++) {
    const filho = itens.find(it => it.t === 'd' && it.p === pai && k(it.n) === k(alvo[i]));
    if (!filho) break;
    pai = filho.i;
  }
  return { existente: pai, faltam: alvo.slice(i), caminho: alvo.join('/'), nomeFinal };
}

/**
 * O mapa do Drive de um ano (30/12/2026): o ano atual e o anterior ficam mapeados, um em driveIndice/raiz (o pastaNome diz o ano;
 * sem ele, vale) e o outro em driveIndice/raiz-AAAA. O mesmo do documentoDoAno do core. {} = o ano não está mapeado.
 */
async function mapaDoAno(db, ano) {
  const raiz = (await db.collection('driveIndice').doc('raiz').get()).data() || {};
  if (!raiz.pastaNome || String(raiz.pastaNome) === String(ano)) return raiz;
  return (await db.collection('driveIndice').doc('raiz-' + ano).get()).data() || {};
}

/** Grava o extrato direto na pasta do banco (pela API do Drive). null = não dá (não é extrato, empresa fora do mapa, outro ano). */
const { envioDoMandeiConferido } = require('./mandei-conferir');

async function gravarNaPastaDoBanco(db, drive, envio, c) {
  const comp = extratoDoNome(c.nome) ? null : comprovanteDoNome(c.nome);
  const ex = extratoDoNome(c.nome) || comp;
  const codigo = String(envio.codigo == null ? '' : envio.codigo).trim();
  if (!ex || !codigo) return null;
  // o ano atual e o anterior, os que o mapa acompanha: o extrato de outro ano fica para o arquivamento
  const esteAno = new Date().getFullYear();
  if (![esteAno, esteAno - 1].includes(Number(ex.ano))) return null;
  const raiz = await mapaDoAno(db, ex.ano);
  if (String(raiz.pastaNome || '') !== ex.ano) return null;
  const cli = (raiz.clientes || []).find(x => String(x.codigo == null ? '' : x.codigo).trim() === codigo);
  if (!cli) return null;
  const ref = db.collection('driveIndice').doc(cli.id);
  const partes = Number(((await ref.get()).data() || {}).partes || 0);
  const itens = [];
  for (let n = 0; n < partes; n++) itens.push(...((((await ref.collection('partes').doc(String(n)).get()).data()) || {}).itens || []));
  const cam = comp ? caminhoDoExtratoNoIndice(itens, cli.id, ex, 'COMPROVANTES', comp.original) : caminhoDoExtratoNoIndice(itens, cli.id, ex);
  const res = { pasta: cli.nomePasta + '/' + cam.caminho, codigo, cliente: String(cli.nome || cli.nomePasta || ''), subpasta: cam.caminho };
  // o extrato do mês que este substitui (o que veio do e-mail ou do computador é o certo): vai para SUBSTITUÍDOS
  const antigo = !comp && typeof envio.substituir === 'string' ? envio.substituir : '';
  if (antigo && (await moverParaSubstituidos(drive, itens, cli.id, antigo, c.buffer)) === 'igual') return Object.assign(res, { nomeFinal: cam.nomeFinal, jaEstava: true });
  let pastaId = cam.existente;
  for (const nome of cam.faltam) pastaId = await driveArquivos.garantirPasta(drive, pastaId, nome);
  const salvo = await driveArquivos.salvarArquivo(drive, pastaId, cam.nomeFinal, c.buffer);
  return Object.assign(res, { nomeFinal: salvo || cam.nomeFinal, jaEstava: !salvo, ...(antigo ? { substituiu: antigo } : {}) });
}

const PASTA_DOS_SUBSTITUIDOS = 'SUBSTITUÍDOS';

// ---------- o arquivo que a equipe manda ao cliente (26/11/2026, o módulo Área do Cliente refeito; o dono escolheu
// "Pelo Drive") ----------
// A tela (Área do Cliente › Documentos › Enviar ao cliente, e o Anexar da resposta da solicitação) manda pelo mesmo
// enviosSecretario, com o campo cliente = "@area-do-cliente/<área>" (a regra do banco só aceita os campos de sempre). O
// robô grava direto em <ano>\<cód> - nome\ÁREA DO CLIENTE\DO ESCRITÓRIO\<ÁREA>\, a pasta que o robô do PC espelha na
// Central de documentos › Do escritório (robo/area-cliente.js, a cada 30 min). Nunca sobrescreve: nome repetido vira
// "nome (2).pdf". A marca e as subpastas são as do core (areaCliente/documentosDoEscritorio.ts).
const MARCA_DO_ENVIO_AO_CLIENTE = '@area-do-cliente/';
const SUBPASTA_DA_AREA = { fiscal: 'FISCAL', dp: 'DP', contabil: 'CONTÁBIL', societario: 'SOCIETÁRIO' };

/**
 * O imposto que a equipe sobe pela Área do Cliente (30/12/2026, o Vitor: "coloca aqui a funcao de upar os impostos tbm... que ja
 * vao para ser amazenados no drive"): a guia lida entra em Minhas guias do cliente e o arquivo segue pelo Claudio Secretario, de
 * onde o arquivador guarda na pasta do imposto. O que não for lido como guia só vai para o Drive, nunca para o cliente.
 */
const ENVIO_DE_IMPOSTO = MARCA_DO_ENVIO_AO_CLIENTE + 'impostos';
const ehEnvioDeImposto = envio => !!envio && envio.criadoPorUid !== 'mandei' && envio.cliente === ENVIO_DE_IMPOSTO;

/** O que a equipe confere na guia que entrou (a que substituiu ou ficou ao lado de outra), no documento do envio. */
const avisoDaGuia = avisos => (avisos && avisos.length ? { avisoDaGuia: avisos.join('; ').slice(0, 600) } : {});

/** O que o envio responde do imposto: a guia lida e, quando o cliente não recebeu, por quê. links: quantas Áreas receberam. */
function respostaDoImposto(guia, links, avisos) {
  if (!guia) return { soNoDrive: 'nao-lida' };
  return { ...avisoDaGuia(avisos), ...(links ? { comoGuia: [guia.tipo, guia.tributo].filter(Boolean).join(' ') } : { soNoDrive: links === null ? 'erro' : 'sem-area' }), guiaVencimento: guia.vencimento, guiaValor: guia.valor };
}

/** A área do envio ao cliente ('fiscal' | 'dp' | 'contabil' | 'societario'), ou null: é um envio comum. */
function areaDoEnvioAoCliente(cliente) {
  const s = String(cliente || '');
  if (!s.startsWith(MARCA_DO_ENVIO_AO_CLIENTE)) return null;
  const area = s.slice(MARCA_DO_ENVIO_AO_CLIENTE.length);
  return Object.prototype.hasOwnProperty.call(SUBPASTA_DA_AREA, area) ? area : null;
}

/**
 * O caminho de ÁREA DO CLIENTE/DO ESCRITÓRIO/<ÁREA> na pasta do cliente pelo mapa: o que já existe e o que falta criar. A guia
 * fica em ÁREA DO CLIENTE/GUIAS (fora do DO ESCRITÓRIO, que o robô do PC publica como documento: a guia sairia duas vezes).
 */
function caminhoDoEnvioAoCliente(itens, clienteId, area, guia = false) {
  const k = require('./drive-indice').chaveDeNome;
  const alvo = guia ? ['ÁREA DO CLIENTE', 'GUIAS'] : ['ÁREA DO CLIENTE', 'DO ESCRITÓRIO', SUBPASTA_DA_AREA[area]];
  let pai = clienteId;
  let i = 0;
  for (; i < alvo.length; i++) {
    const filho = itens.find(it => it.t === 'd' && it.p === pai && k(it.n) === k(alvo[i]));
    if (!filho) break;
    pai = filho.i;
  }
  return { existente: pai, faltam: alvo.slice(i), caminho: alvo.join('/') };
}

// O arquivo também vai direto para a Área do Cliente (26/11/2026: "o cliente nao tem acesso ao drive, e para aparecer no
// chat dele para baixar e na parte de central de documentos"): o mesmo documento que o robô do PC publica a partir da pasta
// DO ESCRITÓRIO (areasCliente/{token}/documentos/{id}, tipo 'escritorio', e os bytes em {id}~{n}), com o mesmo id
// (idDoDocumentoDoEscritorio do core, pela empresa, por "<SUBPASTA>/<nome>" e pelo ano da pasta), sem esperar o robô do PC nem o Drive deste PC.
const MAIOR_ARQUIVO_NA_AREA = 5 * 1024 * 1024;

/** O documento do escritório no espelho (lista branca 'documentoEscritorio' do robo/area-cliente-regras.js) e os pedaços. */
function documentoDoEscritorioNoEspelho(codigo, area, nomeFinal, buffer, agora, idDoDocumento, anoDaPasta) {
  const id = idDoDocumento(Number(codigo), SUBPASTA_DA_AREA[area] + '/' + nomeFinal, anoDaPasta);
  const pedacos = buffer.length > MAIOR_ARQUIVO_NA_AREA ? [] : pedacosDoPdfCliente(buffer).map(p => ({ base64: p.base64, n: p.n, total: p.total, de: id }));
  return { doc: { tipo: 'escritorio', id, nome: nomeFinal, area, enviadoEm: agora, tamanho: buffer.length, partes: pedacos.length }, pedacos };
}

/** Grava o documento em cada link da empresa (sem link, nada). anoDaPasta: o da pasta onde ele ficou. Devolve quantos links receberam. */
async function documentoNaAreaDoCliente(db, codigo, area, nomeFinal, buffer, log, anoDaPasta) {
  const tokens = await tokensDaEmpresa(db, codigo);
  if (!tokens.length) return 0;
  const { idDoDocumentoDoEscritorio } = require('./gerado/danfse');
  const { doc, pedacos } = documentoDoEscritorioNoEspelho(codigo, area, nomeFinal, buffer, new Date().toISOString(), idDoDocumentoDoEscritorio, anoDaPasta);
  for (const token of tokens) {
    const col = db.collection('areasCliente').doc(token).collection('documentos');
    // os bytes antes do documento (o documento diz quantos pedaços tem)
    for (const p of pedacos) await col.doc(doc.id + '~' + p.n).set(p);
    await col.doc(doc.id).set(doc);
  }
  log('arquivo do escritório na Área do Cliente:', nomeFinal, '(' + tokens.length + ' link' + (tokens.length > 1 ? 's' : '') + ', ' + pedacos.length + ' pedaço' + (pedacos.length === 1 ? '' : 's') + ')');
  return tokens.length;
}

/**
 * A guia do arquivo que a equipe mandou ao cliente (26/11/2026, o dono: "enviei um darf pelo enviar guias e nao leu como
 * darf"): o mesmo leitor do lote do Fiscal (o arquivador decide o tipo; a regra da guia lê o tributo, o valor, o vencimento e o
 * período de apuração). Devolve a guia no formato do gravarGuiaNaArea (com a empresa escolhida na tela), ou null: não é guia
 * (DAS, DARF, DAE, DAM) ou faltou o vencimento ou o valor; aí o arquivo segue como documento.
 */
async function guiaDoArquivoParaOCliente(db, nome, buffer, codigo) {
  if (!/\.pdf$/i.test(String(nome || ''))) return null;
  // na hora (o lote do Fiscal também usa este módulo: sem ciclo no carregamento)
  const AR = require('./arquivador-regras');
  const L = require('./lote-dp');
  const F = require('./lote-fiscal');
  const novo = require('./arquivador-novo');
  const ctx = await L.contextoDoArquivador(db);
  const entrada = await novo.montarEntrada(nome, nome, buffer);
  const d = AR.decidir(entrada, { cadastro: ctx.cadastro, hoje: new Date() });
  if (!TIPOS_DOS_LOTES.includes(d.tipo)) return null;
  const c = F.camposDaGuiaFiscal(d.tipo, AR.norm((entrada.texto || []).slice(0, 3).join(String.fromCharCode(10))));
  if (!c) return null;
  const competencia = L.competenciaIso(c.competencia) || (d.tipo === 'DAM' || d.periodosDiversos ? '' : L.competenciaIso(d.competencia));
  // o guiaDoLote acerta o vencimento ("20-04-2026") e o valor ("R$220,00")
  const g = guiaDoLote({ tipo: d.tipo, tributo: c.tributo, valor: c.valor, competencia, codigo }, { vencimento: c.vencimento });
  return g && c.parcelamento ? Object.assign(g, { parcelamento: true }) : g;   // o impostos-antigos.js e o id do DAS olham (não vai ao espelho)
}

/** A pasta nova da empresa que ainda não tem nenhuma: na do ano atual, com o nome que o arquivador usaria. */
async function criarPastaDaEmpresa(db, drive, codigo, esteAno) {
  // o Drive na hora: o mapa pode estar atrasado
  let nome = await driveArquivos.nomeDaPastaNoAno(drive, esteAno, codigo) || await driveArquivos.nomeDaPastaNoAno(drive, esteAno - 1, codigo);
  if (!nome) {
    const AR = require('./arquivador-regras');
    const { cadastro } = await require('./lote-dp').contextoDoArquivador(db);
    const cli = cadastro.porCod.get(Number(codigo));
    if (!cli || !cli.razao) throw new Error('a empresa ' + codigo + ' não tem pasta no Drive nem cadastro');
    const parecida = AR.pastaParecida(cli, cadastro);
    if (parecida) throw new Error('a empresa ' + codigo + ' não tem pasta no Drive com o código dela, só "' + parecida + '"');
    nome = codigo + ' - ' + AR.nomeSeguro(cli.razao);
  }
  const p = await driveArquivos.garantirPastaDoCliente(drive, String(esteAno), nome);
  return { id: p.id, nome: p.nome.slice(codigo.length + 3), nomePasta: p.nome };
}

/** Grava o arquivo da equipe na pasta DO ESCRITÓRIO da empresa (pela API do Drive). Erro em português quando não dá. */
async function gravarParaOCliente(db, drive, envio, c, area, guia = false, esteAno = new Date().getFullYear()) {
  const codigo = String(envio.codigo == null ? '' : envio.codigo).trim();
  if (!codigo) throw new Error('o envio ao cliente veio sem a empresa');
  // a pasta deste ano; sem ela, a do ano anterior (o robô do PC publica das duas); sem nenhuma, nasce a deste ano
  let cli = null, anoDaPasta = esteAno;
  for (const ano of [esteAno, esteAno - 1]) {
    const mapa = cli ? null : await mapaDoAno(db, ano);
    cli = cli || (mapa.clientes || []).find(x => String(x.codigo == null ? '' : x.codigo).trim() === codigo);
    if (mapa && cli) anoDaPasta = Number(mapa.pastaNome) || ano;
  }
  if (!cli) cli = await criarPastaDaEmpresa(db, drive, codigo, esteAno);
  const ref = db.collection('driveIndice').doc(cli.id);
  const partes = Number(((await ref.get()).data() || {}).partes || 0);
  const itens = [];
  for (let n = 0; n < partes; n++) itens.push(...((((await ref.collection('partes').doc(String(n)).get()).data()) || {}).itens || []));
  const cam = caminhoDoEnvioAoCliente(itens, cli.id, area, guia);
  let pastaId = cam.existente;
  for (const nome of cam.faltam) pastaId = await driveArquivos.garantirPasta(drive, pastaId, nome);
  // o nome com que está no Drive, também quando já estava lá ("Balancete (2).pdf"): é ele que diz qual documento da Área é este
  const salvo = await driveArquivos.salvarArquivoComId(drive, pastaId, c.nome, c.buffer);
  return { pasta: cli.nomePasta + '/' + cam.caminho, nomeFinal: salvo.nome, jaEstava: salvo.jaEstava, codigo, cliente: String(cli.nome || cli.nomePasta || ''), subpasta: cam.caminho, anoDaPasta };
}

/** Onde fica o que a equipe anexa na conversa do WhatsApp, dentro da pasta da empresa. */
const PASTA_DO_ENVIADO_PELO_WHATSAPP = ['WHATSAPP', 'ENVIADOS'];
/** a lista das pastas dos clientes (driveIndice/raiz), guardada 10 min: é um documento grande e só serve para achar a pasta */
let raizDoEnviado = { em: 0, dados: null };

/**
 * O arquivo que a equipe anexou na conversa do WhatsApp fica na pasta da empresa, em WHATSAPP/ENVIADOS (30/12/2026, o dono:
 * "o que ta sendo enviado por aqui, nao ta sendo salvo no drive ne?"): antes ficava só no WhatsApp (e, sendo documento, na
 * Área do Cliente). Do banco, só a lista das pastas (uma leitura a cada 10 min); a pasta é achada ou criada pelo Drive
 * (garantirPasta procura antes de criar e lembra o id). Nunca sobrescreve: o mesmo arquivo de novo não é gravado outra vez.
 */
async function guardarEnviadoPeloWhatsApp(db, drive, codigo, c, agora = Date.now()) {
  const cod = String(codigo == null ? '' : codigo).trim();
  if (!cod) throw new Error('sem a empresa');
  if (!raizDoEnviado.dados || agora - raizDoEnviado.em > 10 * 60000) {
    const raiz = (await db.collection('driveIndice').doc('raiz').get()).data() || {};
    // de janeiro a março a raiz é a do ano anterior: a pasta deste ano, quando a empresa já tem, vem na frente
    const ano = String(new Date().getFullYear());
    const deste = raiz.pastaNome && Number(raiz.pastaNome) < Number(ano) ? (await db.collection('driveIndice').doc('raiz-' + ano).get()).data() || {} : {};
    raizDoEnviado = { em: agora, dados: { ...raiz, clientes: [...(deste.clientes || []), ...(raiz.clientes || [])] } };
  }
  const raiz = raizDoEnviado.dados;
  const cli = raiz.clientes.find(x => String(x.codigo == null ? '' : x.codigo).trim() === cod);
  if (!cli) throw new Error('a empresa ' + cod + ' não tem pasta no Drive de ' + (raiz.pastaNome || 'este ano'));
  let pastaId = cli.id;
  for (const nome of PASTA_DO_ENVIADO_PELO_WHATSAPP) pastaId = await driveArquivos.garantirPasta(drive, pastaId, nome);
  const nome = String(c.nome || 'arquivo').split(/[\\/]/).pop().trim() || 'arquivo';
  const salvo = await driveArquivos.salvarArquivo(drive, pastaId, nome, c.buffer);
  return { pasta: cli.nomePasta + '/' + PASTA_DO_ENVIADO_PELO_WHATSAPP.join('/'), nomeFinal: salvo || nome, jaEstava: !salvo };
}

/**
 * Tira o extrato antigo do caminho (Vitor, 06/11/2026: "deixa o último fora dessa pasta de substituídos e deixa os antigos
 * nela"): o arquivo vai para SUBSTITUÍDOS, dentro da pasta onde estava; nada é apagado. Só arquivo da pasta da empresa (pelo
 * mapa). 'igual' = o antigo tem o mesmo conteúdo (fica onde está e o novo não é gravado); 'movido'; '' = não mexeu.
 */
async function moverParaSubstituidos(drive, itens, clienteId, arquivoId, buffer) {
  const da = driveArquivos || require('./drive-arquivos.js');
  const indice = require('./drive-indice');
  const it = itens.find(x => x.i === arquivoId);
  const cam = it && it.t === 'f' ? indice.caminhos(itens, clienteId).get(arquivoId) : null;
  if (!cam) return '';
  const meta = (await drive.files.get({ fileId: arquivoId, fields: 'id, name, parents, size, md5Checksum, trashed', supportsAllDrives: true })).data;
  if (!meta || meta.trashed || !(meta.parents || []).length) return '';
  if (da.mesmoConteudo(meta, buffer)) return 'igual';
  const pai = meta.parents[0];
  // já está em SUBSTITUÍDOS (o envio foi tentado de novo depois de mover)
  const nomeDoPai = (await drive.files.get({ fileId: pai, fields: 'name', supportsAllDrives: true })).data.name;
  if (indice.chaveDeNome(nomeDoPai) === indice.chaveDeNome(PASTA_DOS_SUBSTITUIDOS)) return '';
  const destino = await da.garantirPasta(drive, pai, PASTA_DOS_SUBSTITUIDOS);
  await drive.files.update({ fileId: arquivoId, addParents: destino, removeParents: meta.parents.join(','), fields: 'id', supportsAllDrives: true });
  return 'movido';
}

// Apaga os pedaços do envio. Só os endereços (select() sem campo): apagar não pode trazer os pedaços do arquivo grande
// para a memória.
async function apagarPartes(ref) {
  const partes = ref.collection('partes');
  const ps = await (typeof partes.select === 'function' ? partes.select() : partes).get();
  for (let i = 0; i < ps.docs.length; i += 50) await Promise.all(ps.docs.slice(i, i + 50).map(d => d.ref.delete()));
}

/**
 * Grava no Claudio Secretario o envio de mais de 50 MB. o: { db, doc, envio, log, apagarPartes } e, só nos testes,
 * { pastaDosGrandes, usarDriveApi, drive, enviarAoDrive, pastaDestino }. O erro do Drive (ou do G:) sobe para quem chamou:
 * o envio fica 'gravando' e a limpeza o devolve à fila.
 */
async function gravarEnvioGrande(o) {
  const { db, doc, envio, log, apagarPartes } = o;
  const pastaDosGrandes = o.pastaDosGrandes || PASTA_DOS_GRANDES;
  const usarDriveApi = o.usarDriveApi == null ? USAR_DRIVE_API : o.usarDriveApi;
  const agora = () => new Date().toISOString();
  const recusar = async erro => {
    await apagarPartes(doc.ref);
    await doc.ref.update({ status: 'erro', erro, prontoEm: agora() });
    log('envio grande pelo nads recusado (' + erro + '):', envio.nome);
    painel.erro('envios', 'Arquivo mandado pelo nads recusado: ' + (envio.nome || ''), erro);
  };
  const c = conferirEnvioGrande(envio);
  if (c.erro) return recusar(c.erro);
  fs.mkdirSync(pastaDosGrandes, { recursive: true });
  // sem espaço: recusa antes de ler (um disco cheio derrubaria o robô inteiro)
  try {
    const d = fs.statfsSync(pastaDosGrandes);
    if (Number(d.bavail) * Number(d.bsize) < c.tamanho + FOLGA_NO_DISCO) return recusar('o robô está sem espaço no disco para um arquivo desse tamanho');
  } catch (e) { /* sem a medida (Node antigo): segue */ }
  const caminho = path.join(pastaDosGrandes, doc.id + '.parcial');
  const sessoes = caminho + '.sessoes.json';
  await doc.ref.update({ status: 'gravando', gravandoEm: agora() });
  painel.fazendo('envio-grande', 'Gravando no Drive o arquivo grande do nads: ' + c.nome);
  try {
    const lido = await baixarEnvioParaODisco(doc.ref, c, caminho);
    if (lido.erro) return await recusar(lido.erro);
    // a limpeza devolve à fila o 'gravando' de mais de 15 min: o envio ao Drive começa com o relógio novo
    await doc.ref.update({ gravandoEm: agora() });
    const cliente = nomeDaPastaDoCliente(envio, await clientesPorCodigo(db));
    let r;
    if (usarDriveApi) {
      const drive = o.drive || driveArquivos.getDrive();
      const da = driveArquivos || require('./drive-arquivos.js');
      const pastaId = await da.pastaDoCliente(drive, c.competencia, cliente);
      r = await da.salvarArquivoDoDisco(drive, pastaId, c.nome, caminho, lido.md5, { sessoesArquivo: sessoes, enviar: o.enviarAoDrive });
    } else {
      const pasta = path.join(o.pastaDestino || baixar.PASTA_DESTINO, c.competencia, baixar.sanitizar(cliente));
      fs.mkdirSync(pasta, { recursive: true });           // G: fora do ar dá erro aqui e o envio espera
      r = copiarGrandeParaAPasta(pasta, c.nome, caminho, lido.md5);
    }
    const pasta = c.competencia + '/' + baixar.sanitizar(cliente);
    await apagarPartes(doc.ref);
    await doc.ref.update({ status: 'pronto', pasta, nomeFinal: r.nome, jaEstava: r.jaEstava, prontoEm: agora() });
    const mb = Math.round(lido.bytes / 1024 / 1024) + ' MB';
    log('enviado pelo nads, arquivo grande de ' + mb + ' (' + (envio.criadoPor || '?') + '):', c.nome, '->', 'Claudio Secretario/' + pasta + (r.jaEstava ? ' (já estava lá)' : ''));
    painel.atividade('envios', 'Gravou no Claudio Secretario: ' + c.nome + ' (' + mb + ')', pasta + (r.jaEstava ? ' (já estava lá)' : '') + (envio.criadoPor ? ' · de ' + envio.criadoPor : ''));
  } finally {
    painel.fazendo('envio-grande', null);
    for (const f of [caminho, sessoes]) { try { fs.rmSync(f, { force: true }); } catch (e) { /* a partida seguinte limpa a pasta */ } }
  }
}

function iniciarEnviosDoNads(db, log) {
  const envios = db.collection('enviosSecretario');
  const tratando = new Set();

  // o arquivo de mais de 50 MB vai pelo disco (ver MAX_BYTES_GRANDE); o que sobrou de uma queda no meio sai na partida
  try { fs.rmSync(PASTA_DOS_GRANDES, { recursive: true, force: true }); } catch (e) { /* a próxima partida apaga */ }
  const tratarGrande = (doc, envio) => gravarEnvioGrande({ db, doc, envio, log, apagarPartes });

  async function tratar(doc) {
    if (tratando.has(doc.id)) return;
    tratando.add(doc.id);
    let envio = doc.data();
    try {
      // o envio do cliente pelo Mandei: a empresa, o cliente e o mês são os do link, não os que o navegador mandou
      if (envio.criadoPorUid === 'mandei') {
        const link = envio.ticket ? await db.collection('ticketsLinks').doc(String(envio.ticket)).get() : null;
        envio = envioDoMandeiConferido(envio, link && link.exists ? link.data() : null);
        if (envio.erro) {
          await apagarPartes(doc.ref);
          await doc.ref.update({ status: 'erro', erro: envio.erro, prontoEm: new Date().toISOString() });
          log('envio do Mandei recusado (' + envio.erro + '):', envio.nome);
          return;
        }
      }
      // o anexo de notificação só a nuvem grava (pela API): o robô do PC deixa o envio na fila
      if (envio.anexoDe && !anexosDeNotificacao) return;
      // o arquivo de mais de 50 MB (30/12/2026): pelo disco. Um de cada vez, pela fila do tratarNaVez; o erro do Drive cai no catch
      // daqui e o envio espera
      if (envioGrande(envio)) { await tratarGrande(doc, envio); return; }
      await doc.ref.update({ status: 'gravando', gravandoEm: new Date().toISOString() });
      const c = await montarEnvio(envio, async i => {
        const p = await doc.ref.collection('partes').doc(String(i)).get();
        return p.exists ? p.get('dados') : null;
      });
      if (c.erro) {
        await apagarPartes(doc.ref);
        await doc.ref.update({ status: 'erro', erro: c.erro, prontoEm: new Date().toISOString() });
        log('envio pelo nads recusado (' + c.erro + '):', envio.nome);
        painel.erro('envios', 'Arquivo mandado pelo nads recusado: ' + (envio.nome || ''), c.erro);
        return;
      }
      // o anexo de uma notificação do nads (10/12/2026): "Anexos do nads/AAAA-MM", o fileId volta no documento da notificação
      if (envio.anexoDe) {
        const agora = () => new Date().toISOString();
        let r;
        try { r = await anexosDeNotificacao.gravarAnexoDeNotificacao(db, driveArquivos.getDrive(), envio, c); }
        catch (err) {
          if (err.definitivo) { await apagarPartes(doc.ref); await doc.ref.update({ status: 'erro', erro: err.message, prontoEm: agora() }); log('anexo de notificação recusado (' + err.message + '):', envio.nome); return; }
          throw err;
        }
        await apagarPartes(doc.ref);
        await doc.ref.update({ status: 'pronto', pasta: r.pasta, nomeFinal: r.nomeFinal, fileId: r.fileId, prontoEm: agora(), direto: true });
        log('anexo de notificação no Drive (' + (envio.criadoPor || '?') + '):', c.nome, '->', r.pasta + '/' + r.nomeFinal);
        painel.atividade('envios', 'Anexo de notificação no Drive: ' + c.nome, r.pasta + (envio.criadoPor ? ' · de ' + envio.criadoPor : ''));
        return;
      }
      // o arquivo da equipe para o cliente (26/11/2026): direto na pasta DO ESCRITÓRIO; nunca cai no Claudio Secretario
      // (lá ele seria arquivado em outra pasta e o cliente não veria). Sem a API do Drive (o robô do PC): erro, e a tela avisa
      const areaDoCliente = envio.criadoPorUid === 'mandei' ? null : areaDoEnvioAoCliente(envio.cliente);
      if (areaDoCliente) {
        const agora = () => new Date().toISOString();
        if (!USAR_DRIVE_API) { await apagarPartes(doc.ref); await doc.ref.update({ status: 'erro', erro: 'este robô não grava no Drive pela API', prontoEm: agora() }); return; }
        // a guia (DARF, DAS, DAE, DAM) vai para as Guias da Área do Cliente, não para os documentos; a leitura que falhar
        // não segura o envio (vai como documento)
        let guia = null;
        try { guia = await guiaDoArquivoParaOCliente(db, c.nome, c.buffer, String(envio.codigo == null ? '' : envio.codigo).trim()); }
        catch (err) { log('envio ao cliente: não li como guia (' + c.nome + '):', err.message); }
        let r;
        try { r = await gravarParaOCliente(db, driveArquivos.getDrive(), envio, c, areaDoCliente, !!guia); }
        catch (err) {
          // a empresa sem pasta no mapa é definitivo; o Drive fora do ar espera (o catch de fora)
          if (/não tem pasta|mais de uma pasta|sem a empresa/.test(err.message)) { await apagarPartes(doc.ref); await doc.ref.update({ status: 'erro', erro: err.message, prontoEm: agora() }); return; }
          throw err;
        }
        // na Área do Cliente já (antes do "pronto": a resposta da solicitação só sai depois, e o cliente já acha o arquivo);
        // um erro aqui não desfaz o Drive: o robô do PC publica da pasta depois
        const avisos = [];
        if (guia) {
          try { await gravarGuiaNaArea(db, guia, c.buffer, log, avisos); }
          catch (err) { log('guia do envio ao cliente na Área falhou:', err.message); }
        } else {
          try { await documentoNaAreaDoCliente(db, r.codigo, areaDoCliente, r.nomeFinal, c.buffer, log, r.anoDaPasta); }
          catch (err) { log('arquivo do escritório na Área do Cliente falhou (fica para o robô do PC):', err.message); }
        }
        await apagarPartes(doc.ref);
        await doc.ref.update({
          status: 'pronto', pasta: r.pasta, nomeFinal: r.nomeFinal, jaEstava: r.jaEstava, prontoEm: agora(), direto: true,
          // a guia lida (a tela mostra "Guia DARF" em Enviados por mim)
          ...(guia ? { comoGuia: [guia.tipo, guia.tributo].filter(Boolean).join(' '), guiaVencimento: guia.vencimento, guiaValor: guia.valor, ...avisoDaGuia(avisos) } : {}),
          arquivamento: { situacao: 'arquivado', em: agora(), execucao: 'direto', codigo: r.codigo, cliente: r.cliente, subpasta: r.subpasta, final: r.nomeFinal },
        });
        log('arquivo ao cliente pelo nads (' + (envio.criadoPor || '?') + '):', c.nome, '->', r.pasta + '/' + r.nomeFinal + (r.jaEstava ? ' (já estava lá)' : ''));
        painel.atividade('envios', 'Arquivo para a Área do Cliente: ' + c.nome, r.pasta + '/' + r.nomeFinal + (envio.criadoPor ? ' · de ' + envio.criadoPor : ''));
        return;
      }
      // o extrato do mês: direto na pasta do banco (sem esperar o arquivamento); não deu, segue para o Claudio Secretario
      if (USAR_DRIVE_API && (extratoDoNome(c.nome) || comprovanteDoNome(c.nome))) {
        const oQue = extratoDoNome(c.nome) ? 'extrato' : 'comprovante';
        try {
          const direto = await gravarNaPastaDoBanco(db, driveArquivos.getDrive(), envio, c);
          if (direto) {
            await apagarPartes(doc.ref);
            const agora = new Date().toISOString();
            await doc.ref.update({
              status: 'pronto', pasta: direto.pasta, nomeFinal: direto.nomeFinal, jaEstava: direto.jaEstava, prontoEm: agora, direto: true,
              arquivamento: { situacao: 'arquivado', em: agora, execucao: 'direto', codigo: direto.codigo, cliente: direto.cliente, subpasta: direto.subpasta, final: direto.nomeFinal },
            });
            log(oQue + ' pelo nads direto na pasta do banco (' + (envio.criadoPor || '?') + '):', c.nome, '->', direto.pasta + '/' + direto.nomeFinal + (direto.jaEstava ? ' (já estava lá)' : '') + (direto.substituiu ? ' (o antigo foi para ' + PASTA_DOS_SUBSTITUIDOS + ')' : ''));
            painel.atividade('envios', 'Arquivou o ' + oQue + ' mandado pelo nads: ' + c.nome, direto.pasta + '/' + direto.nomeFinal + (direto.jaEstava ? ' (já estava lá)' : '') + (envio.criadoPor ? ' · de ' + envio.criadoPor : ''));
            return;
          }
        } catch (err) { log(oQue + ' direto na pasta do banco não deu (vai para o Claudio Secretario):', err.message); }
      }
      const imposto = ehEnvioDeImposto(envio);
      const cliente = nomeDaPastaDoCliente(imposto ? Object.assign({}, envio, { cliente: '' }) : envio, await clientesPorCodigo(db));
      let nomeFinal;
      if (USAR_DRIVE_API) {
        const drive = driveArquivos.getDrive();
        const pastaId = await driveArquivos.pastaDoCliente(drive, c.competencia, cliente);
        nomeFinal = await driveArquivos.salvarArquivo(drive, pastaId, c.nome, c.buffer);
      } else {
        const pasta = path.join(baixar.PASTA_DESTINO, c.competencia, baixar.sanitizar(cliente));
        fs.mkdirSync(pasta, { recursive: true });           // G: fora do ar dá erro aqui e o envio espera
        const destino = baixar.salvarArquivo(pasta, c.nome, c.buffer);
        nomeFinal = destino ? path.basename(destino) : null;
      }
      const pasta = c.competencia + '/' + baixar.sanitizar(cliente);
      // o imposto: já guardado, a guia vai para a Área do Cliente (um erro aqui não desfaz o Drive, e a tela diz que não foi)
      let doImposto = {};
      if (imposto) {
        let guia = null, links = 0;
        const avisos = [];
        try { guia = await guiaDoArquivoParaOCliente(db, c.nome, c.buffer, String(envio.codigo == null ? '' : envio.codigo).trim()); }
        catch (err) { log('imposto pelo nads: não li como guia (' + c.nome + '):', err.message); }
        if (guia) {
          try { links = await gravarGuiaNaArea(db, guia, c.buffer, log, avisos); }
          catch (err) { links = null; log('imposto pelo nads: a guia não foi para a Área do Cliente:', err.message); }
        }
        doImposto = respostaDoImposto(guia, links, avisos);
      }
      // a guia lida pela tela (DAS/DAE) também vai para a Área do Cliente; se falhar, o Drive já está feito. Antes do "pronto"
      // (30/12/2026): a tela para de acompanhar ali, e o aviso da guia que ficou ao lado de outra tem de chegar a quem mandou
      const avisosDaTela = [];
      try { await guiaNaAreaDoCliente(db, envio, c.buffer, log, avisosDaTela); } catch (err) { log('guia na Área do Cliente falhou:', err.message); }
      await apagarPartes(doc.ref);
      await doc.ref.update({
        status: 'pronto', pasta, nomeFinal: nomeFinal || c.nome, jaEstava: !nomeFinal, prontoEm: new Date().toISOString(),
        ...doImposto, ...avisoDaGuia(avisosDaTela),
      });
      log('enviado pelo nads (' + (envio.criadoPor || '?') + '):', c.nome, '->', 'Claudio Secretario/' + pasta + (nomeFinal ? '' : ' (já estava lá)'));
      painel.atividade('envios', 'Gravou no Claudio Secretario: ' + c.nome, pasta + (nomeFinal ? '' : ' (já estava lá)') + (envio.criadoPor ? ' · de ' + envio.criadoPor : ''));
    } catch (err) {
      // Drive fora do ar: fica 'gravando' e a limpeza devolve para a fila (sem ficar tentando sem parar)
      log('envio pelo nads ficou esperando:', err.message);
      try { await doc.ref.update({ esperando: err.message, gravandoEm: new Date().toISOString() }); } catch (e) { /* a limpeza acha */ }
    } finally { tratando.delete(doc.id); }
  }

  // o arquivo grande espera o grande anterior terminar (os pequenos não esperam); quem já está na fila não entra de novo
  const naFila = new Set();
  let fila = Promise.resolve();
  function tratarNaVez(d) {
    if (!(Number(d.get('tamanho')) >= GRANDE_BYTES)) return void tratar(d);
    if (naFila.has(d.id) || tratando.has(d.id)) return;
    naFila.add(d.id);
    fila = fila.then(() => { naFila.delete(d.id); return tratar(d); }).catch(err => log('envio pelo nads:', err.message));
  }

  // os extratos do mês na frente (19/10/2026: "priorize eles acima de todos"), depois os outros
  ouvir('envios do nads', () => envios.where('status', '==', 'pendente').limit(20), snap => {
    // (o comprovante do mês também: Vitor, 27/10/2026)
    const ehExtrato = d => (extratoDoNome(d.get('nome')) || comprovanteDoNome(d.get('nome')) ? 0 : 1);
    snap.docs.slice().sort((a, b) => ehExtrato(a) - ehExtrato(b)).forEach(tratarNaVez);
  }, log);

  // o envio direto ao Drive (30/12/2026, envio-direto.js): só na nuvem, que grava pela API
  const direto = USAR_DRIVE_API ? require('./envio-direto').criar({
    log, painel, drive: () => driveArquivos.getDrive(), cliente: () => require('./gmail-client').getAuth('robo'),
    apagarCampo: require('firebase-admin/firestore').FieldValue.delete(),
    ehDoBanco: e => !!(extratoDoNome(e.nome) || comprovanteDoNome(e.nome) || String(e.cliente || '').startsWith('@') || e.guia || e.anexoDe),
    pastaDe: async e => nomeDaPastaDoCliente(e, await clientesPorCodigo(db)),
  }) : null;
  if (direto) ouvir('envios diretos do nads', () => envios.where('status', 'in', ['pedindo', 'conferir']).limit(20), snap => { snap.docs.forEach(d => { direto.tratar(d); }); }, log);

  // limpeza: envio abandonado no meio (com os pedaços) e respostas velhas
  async function limpar() {
    try {
      const agora = Date.now();
      // só o que pode sair (11/11/2026, consumo do banco): "os 50 criados há mais de 2 h" trazia sempre os mesmos 50 envios
      // prontos (eles ficam 30 dias), relidos a cada 15 min para não apagar nada (~200 leituras por hora). Agora: os parados
      // em "enviando" e os criados há mais de 30 dias
      const [enviando, antigos] = await Promise.all([
        envios.where('status', 'in', ['enviando', 'pedindo', 'subindo', 'conferir', 'pelobanco']).limit(50).get(),
        envios.where('criadoEm', '<', new Date(agora - RESPOSTA_DURA_MS).toISOString()).limit(50).get(),
      ]);
      const velhos = { docs: [...enviando.docs.filter(d => d.get('status') === 'enviando' && String(d.get('criadoEm') || '') < new Date(agora - ABANDONADO_MS).toISOString()), ...antigos.docs] };
      for (const d of velhos.docs) {
        const e = d.data();
        const fim = e.status === 'pronto' || e.status === 'erro';
        if (e.status === 'enviando' || (fim && Date.parse(e.prontoEm || e.criadoEm) < agora - RESPOSTA_DURA_MS)) {
          await apagarPartes(d.ref);
          await d.ref.delete();
        }
      }
      if (direto) for (const d of enviando.docs) if (d.get('status') !== 'enviando') { try { await direto.abandonado(d, agora); } catch (e) { log('limpeza do envio direto:', e.message); } }
      // o que ficou esperando (Drive fora do ar, robô reiniciou no meio) volta para a fila
      const parados = await envios.where('status', '==', 'gravando').limit(20).get();
      for (const d of parados.docs) {
        if (tratando.has(d.id) || Date.parse(d.get('gravandoEm') || 0) > agora - ESPERA_MS) continue;
        await d.ref.update({ status: 'pendente' });
      }
    } catch (e) { log('limpeza dos envios do nads:', e.message); }
  }
  setInterval(limpar, 15 * 60 * 1000);
  setTimeout(limpar, 60 * 1000);
  log('arquivos enviados pelo nads para o Claudio Secretario: ligado');
}

// ---------- onde o arquivo foi parar (01/10/2026) ----------
// Depois de cada rodada do arquivamento (arquivador.js publica arquivamentos/{EXEC-…} e detalhe/tudo), os envios
// prontos que ainda não sabem o destino são procurados pelo nome com que ficaram no Claudio Secretario (nomeFinal):
// em detalhe.arquivos (arquivado: código, cliente, subpasta e o nome final), em detalhe.naoIdentificados, ou como
// DUPLICADO no relatório. O manifesto não guarda a pasta de origem, então o casamento é pelo nome e pelo código.
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** O destino do envio numa rodada (ou null quando a rodada não fala dele). */
function destinoNoArquivamento(envio, run, detalhe) {
  const nome = semAcento(envio.nomeFinal);
  if (!nome || !detalhe) return null;
  const doCodigo = a => !envio.codigo || !a.codigo || String(a.codigo) === String(envio.codigo);
  const arq = (detalhe.arquivos || []).find(a => semAcento(a.original) === nome && doCodigo(a));
  if (arq) {
    return { situacao: 'arquivado', em: run.em || '', execucao: run.id || '', codigo: String(arq.codigo || ''), cliente: String(arq.cliente || ''),
      subpasta: String(arq.subpasta || ''), final: String(arq.final || arq.original || '') };
  }
  const nao = (detalhe.naoIdentificados || []).find(n => semAcento(n.nome).endsWith(nome));
  if (nao) return { situacao: 'nao_identificado', em: run.em || '', execucao: run.id || '', motivo: String(nao.motivo || '') };
  const linha = String(detalhe.relatorio || '').split(/\r?\n/).find(l => /^\s*DUPLICADO:/.test(l) && semAcento(l).includes(nome));
  if (linha) return { situacao: 'duplicado', em: run.em || '', execucao: run.id || '', motivo: linha.replace(/^\s*DUPLICADO:\s*/, '').slice(0, 300) };
  return null;
}

function iniciarDestinoDosEnvios(db, log) {
  const envios = db.collection('enviosSecretario');
  const vistos = new Map();   // rodada -> publicadoEm já conferido
  async function conferir(runs) {
    const prontos = (await envios.where('status', '==', 'pronto').limit(200).get()).docs.filter(d => !d.get('arquivamento'));
    if (!prontos.length) return;
    for (const run of runs.sort((a, b) => String(a.em).localeCompare(String(b.em)))) {
      const aguardando = prontos.filter(d => !d._resolvido && String(d.get('prontoEm') || '') < String(run.em || ''));
      if (!aguardando.length) continue;
      const det = (await db.collection('arquivamentos').doc(run.id).collection('detalhe').doc('tudo').get()).data();
      for (const d of aguardando) {
        const destino = destinoNoArquivamento(d.data(), run, det);
        if (!destino) continue;
        d._resolvido = true;
        await d.ref.update({ arquivamento: destino });
        log('envio pelo nads', destino.situacao + ':', d.get('nomeFinal'), destino.subpasta ? '-> ' + destino.codigo + ' - ' + destino.cliente + '/' + destino.subpasta : '');
      }
    }
  }
  ouvir('arquivamentos para os envios', () => db.collection('arquivamentos').orderBy('em', 'desc').limit(5), snap => {
    const runs = snap.docs.map(d => Object.assign({ id: d.id }, d.data()))
      .filter(r => r.modo === 'PRODUCAO' && vistos.get(r.id) !== r.publicadoEm);
    if (!runs.length) return;
    runs.forEach(r => vistos.set(r.id, r.publicadoEm));
    conferir(runs).catch(err => log('destino dos envios do nads:', err.message));
  }, log);
}

/**
 * O link trocado (30/12/2026): o id do DAE ou do DAM levado do link velho para o novo. Outra guia no lugar (mandada já no link
 * novo) não a deixa para trás: vai ao lado. null = a mesma já está lá.
 */
async function idDaGuiaLevada(col, id, dados) {
  const [, tipo, competencia, codigo] = /^(dae|dam)-(?:\d+-)?(\d{4}-\d{2})-(\d+)$/.exec(id);
  const g = { ...dados, tipo: tipo.toUpperCase(), competencia, codigo };
  const existentes = await guiasNoLugar(col, g);
  if (existentes.some(e => mesmaGuia(e, g))) return null;
  return existentes.some(e => e.id === id) ? idsDasGuiasDoMes([g], existentes)[0].id : id;
}

module.exports = { envioGrande, conferirEnvioGrande, baixarEnvioParaODisco, gravarEnvioGrande, apagarPartes, copiarGrandeParaAPasta, md5DoDisco, MAX_BYTES_GRANDE, tokensDaEmpresa, envioDoMandeiConferido, extratoDoNome, comprovanteDoNome, caminhoDoExtratoNoIndice, moverParaSubstituidos, montarEnvio, nomeDaPastaDoCliente, PASTA_SEM_CLIENTE, iniciarEnviosDoNads, guiaDoEnvio, idDaGuiaDoCliente, idsDasGuiasDoMes, docDaGuiaDoCliente, pedacosDoPdfCliente, guiaNaAreaDoCliente,
  gravarGuiaNaArea, idDaGuiaLevada, guiaDoLote, guiasDoLoteNaArea, TIPOS_DOS_LOTES, destinoNoArquivamento, iniciarDestinoDosEnvios, areaDoEnvioAoCliente, ehEnvioDeImposto, respostaDoImposto, caminhoDoEnvioAoCliente, guardarEnviadoPeloWhatsApp, PASTA_DO_ENVIADO_PELO_WHATSAPP, documentoDoEscritorioNoEspelho, guiaDoArquivoParaOCliente, gravarParaOCliente, mapaDoAno };
