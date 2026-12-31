// Mapa das pastas de ano no Drive (G:\Meu Drive\2026), pro app mostrar as
// pastas dos clientes e marcar sozinho o que já chegou.
//
// Quem lê é o robô da nuvem, pela API do Drive, com a permissão de só leitura
// da conta do escritório (drive.readonly). O navegador não fala com o Drive:
// ele lê o mapa que fica no banco. Assim quem usa o app vê as pastas sem
// ganhar acesso ao Drive — e sem poder apagar nada lá.
//
// No banco:
//   driveIndice/raiz                     uma pasta de ano (pastaNome diz qual): lista de clientes com
//                                        totais (e o marcador antigo, só de reserva);
//                                        em `anos`, as outras pastas de ano do Meu Drive
//   driveIndice/raiz-AAAA                um ano anterior, no mesmo formato (12/11/2026):
//                                        mapeado sozinho de madrugada (31/12/2026) e relido
//                                        só na pasta que mudar (ver "os anos velhos"); o
//                                        botão ⟳ relê na hora. O ano da virada fica ao vivo
//                                        como o atual (tem varreduraEm)
//   driveIndice/marcador                 o marcador de mudanças do Drive (10/11/2026)
//   driveIndice/{pastaDoCliente}         totais da pasta de um cliente
//   driveIndice/{pastaDoCliente}/partes/{n}
//                                        os itens (pastas e arquivos) em lista
//                                        plana, cada um com o id da pasta-mãe;
//                                        a tela monta a árvore. Em partes porque
//                                        um documento tem teto de 1 MB.
//
// Tempo real: depois da primeira leitura inteira, o robô pergunta ao Drive "o
// que mudou desde a última vez" a cada minuto (changes.list) e relê só a pasta
// do cliente afetado. Uma releitura completa por noite corrige qualquer coisa
// que tenha escapado.
//
// E o status automático do Pendências sai daqui: a rotina de arquivamento
// guarda extrato, comprovante e aplicação em pastas fixas
// (CONTÁBIL/EXTRATOS/AAAA/MM/BANCÁRIOS...), então arquivo nessas pastas quer
// dizer documento recebido naquele mês. Ver marcarPeloIndice.
const { google } = require('googleapis');
const { getAuth } = require('./gmail-client');
const { FieldValue } = require('firebase-admin/firestore');
// o painel do robô (21/10/2026): o extrato que chegou pelo Drive e foi para a fila do Extratudo
const painel = require('./painel');

// A virada do ano (30/12/2026). O ano atual e o anterior ficam os dois ao vivo, cada um no seu documento, e quem lê escolhe
// pelo ano (raizDoAno). De janeiro a março a raiz continua no ano anterior: a pasta nova começa sem cliente nenhum, e quem
// abre só a raiz ficaria vazio. Em abril, com a pasta nova cheia, a raiz passa para o ano atual, na releitura da madrugada.
// A releitura completa do ano anterior também só vai até março; depois dele só se relê a pasta que mudar.
const MESES_DA_VIRADA = 3;
const PROCURAR_ANO_A_CADA_MS = 10 * 60 * 1000;   // a pasta do ano novo ainda não existe: procura de novo
// A pasta de cliente que falhou (cota do Google, rede) é lida de novo sem esperar a madrugada: até 3 vezes, de 10 em 10 min, e
// poucas por volta, para não gastar a cota que já faltou.
const REFAZER_A_CADA_MS = 10 * 60 * 1000;
const REFAZER_VEZES = 3;
const REFAZER_POR_VOLTA = 20;
// Os anos velhos (31/12/2026, o dono: "deixar o drive mapeado assim como do pc so que sem gastar leituras"): a pasta que mudou é
// relida no máximo a cada 10 min, todas juntas, para quem arruma uma pasta antiga não virar uma gravação por minuto.
const VELHOS_A_CADA_MS = 10 * 60 * 1000;
const DIA_DE_CONFERIR_OS_VELHOS = 0;   // domingo, na releitura da madrugada
const COLECAO = 'driveIndice';
const MIME_PASTA = 'application/vnd.google-apps.folder';
const ITENS_POR_PARTE = 4000;          // ~130 bytes cada: ~520 KB por documento
const PASTAS_POR_CONSULTA = 25;        // "a in parents or b in parents or ..."
const LEITURAS_EM_PARALELO = 6;
const MUDANCAS_A_CADA_MS = 60 * 1000;
const HORA_DA_RELEITURA = 3;           // releitura completa, de madrugada
// O marcador de mudanças fica num documento só dele (10/11/2026, consumo do banco). Antes ia no driveIndice/raiz, que toda
// página de empresa aberta escuta: qualquer mudança no Drive inteiro (o arquivador mexe nele o dia todo) regravava a raiz
// a cada minuto e virava uma leitura em cada aba aberta, mesmo sem nada mudar nas pastas dos clientes. Agora a raiz só é
// gravada quando muda a pasta de algum cliente. O marcador fica na memória e vai para o banco no máximo a cada 10 min (ou
// junto com uma mudança de verdade): o robô que reinicia só repete a conferência dos últimos minutos.
const MARCADOR = 'marcador';
const MARCADOR_A_CADA_MS = 10 * 60 * 1000;

let drive = null;
function getDrive() {
  if (!drive) drive = google.drive({ version: 'v3', auth: getAuth('robo') });
  return drive;
}
// só para o teste: um Drive imitado (teste-consumo.js)
function usarDriveDeTeste(d) { drive = d; }

// ---------- funções puras (testadas sem rede) ----------

// O ano e o mês de agora no fuso de Brasília (o servidor pode estar em outro): { ano: '2027', mes: 1 }
function hojeEmBrasilia() {
  const d = new Date(Date.now() - 3 * 36e5);
  return { ano: String(d.getUTCFullYear()), mes: d.getUTCMonth() + 1 };
}
const anoAntesDe = ano => String(Number(ano) - 1);

// Que ano fica em driveIndice/raiz. daRaiz: o que está lá; existe(ano): a pasta existe no Drive; cheia: a do ano atual já
// tem os clientes. '' = nenhuma das duas pastas existe.
function anoParaARaiz(daRaiz, hoje, existe, cheia) {
  const anterior = anoAntesDe(hoje.ano);
  if (!existe(hoje.ano)) return existe(anterior) ? anterior : '';
  if (daRaiz === hoje.ano || !existe(anterior)) return hoje.ano;
  return hoje.mes <= MESES_DA_VIRADA || !cheia ? anterior : hoje.ano;
}

// "58 - TORNEARIA VOLPONI LTDA" -> { codigo: '58', nome: 'TORNEARIA VOLPONI LTDA' }
function codigoDaPasta(nome) {
  const m = /^(\d+)\s*-\s*(.+)$/.exec(String(nome || '').trim());
  return m ? { codigo: m[1], nome: m[2].trim() } : { codigo: null, nome: String(nome || '').trim() };
}

// Compara nome de pasta sem acento e sem diferença de maiúscula: o Drive pode
// devolver "BANCÁRIOS" com o acento em forma composta ou decomposta.
function chaveDeNome(nome) {
  return String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

// Caminho de cada item a partir da pasta do cliente: Map(id -> ['CONTÁBIL', 'EXTRATOS', ...])
function caminhos(itens, raizId) {
  const porId = new Map(itens.map(i => [i.i, i]));
  const memo = new Map([[raizId, []]]);
  function de(id, profundidade) {
    if (memo.has(id)) return memo.get(id);
    const it = porId.get(id);
    if (!it || profundidade > 60) return null;
    const pai = de(it.p, profundidade + 1);
    const c = pai ? pai.concat([it.n]) : null;
    memo.set(id, c);
    return c;
  }
  itens.forEach(i => de(i.i, 0));
  return memo;
}

// Pastas da rotina -> tipo do Pendências. MAQUININHAS fica de fora de
// propósito: não é o "Extrato Bancário" que o Pendências cobra.
const TIPO_POR_PASTA = { BANCARIOS: 'extrato', COMPROVANTES: 'comprovante', APLICACOES: 'aplicacao' };

// Nome da pasta do banco (CONTÁBIL/EXTRATOS/AAAA/MM/BANCÁRIOS/<BANCO>) -> id do
// banco no app (bancos-nilma.js). A rotina de arquivamento usa sempre o nome
// curto; o que não está aqui passa pelo reconhecedor de texto dos PDFs. Pasta
// de banco que o app não conhece (INFINITEPAY, BIGCARD) fica sem banco.
const BANCO_POR_PASTA = {
  'BANCO DO BRASIL': 'bb', BB: 'bb', SICOOB: 'sicoob', BANCOOB: 'sicoob', BRADESCO: 'bradesco', NUBANK: 'nubank',
  CAIXA: 'caixa', CEF: 'caixa', 'CAIXA ECONOMICA': 'caixa', 'CAIXA ECONOMICA FEDERAL': 'caixa',
  ITAU: 'itau', 'ITAU UNIBANCO': 'itau', SANTANDER: 'santander', BNB: 'bnb', 'BANCO DO NORDESTE': 'bnb',
  INTER: 'inter', 'BANCO INTER': 'inter', 'MERCADO PAGO': 'mercadopago', MERCADOPAGO: 'mercadopago',
  CORA: 'cora', PAGBANK: 'pagbank', PAGSEGURO: 'pagbank', C6: 'c6', 'C6 BANK': 'c6', STONE: 'stone',
  SICREDI: 'sicredi', CRESOL: 'cresol', BTG: 'btg', 'BTG PACTUAL': 'btg', SAFRA: 'safra', BANRISUL: 'banrisul',
};
function bancoDaPasta(nome) {
  const k = chaveDeNome(nome);
  if (!k) return null;
  if (BANCO_POR_PASTA[k]) return BANCO_POR_PASTA[k];
  try { return require('./bancos').bancosDoTexto(nome)[0] || null; } catch (e) { return null; }
}

// Quais documentos a pasta de um cliente prova que chegaram, e de que banco:
// Map("2026-06|extrato" -> [{ id, nome, banco }])
function documentosNaPasta(itens, raizId) {
  const cam = caminhos(itens, raizId);
  const achados = new Map();
  itens.forEach(it => {
    if (it.t === 'd') return;
    const original = cam.get(it.i) || [];
    const c = original.map(chaveDeNome);
    // CONTÁBIL / EXTRATOS / AAAA / MM / BANCÁRIOS / <BANCO> / ... / arquivo
    if (c.length < 6 || c[0] !== 'CONTABIL' || c[1] !== 'EXTRATOS') return;
    if (!/^\d{4}$/.test(c[2]) || !/^(0[1-9]|1[0-2])$/.test(c[3])) return;
    const tipo = TIPO_POR_PASTA[c[4]];
    if (!tipo) return;
    // o extrato que um novo substituiu (envios-do-nads, 06/11/2026) não prova nada: fica de fora
    if (c.slice(5, -1).includes('SUBSTITUIDOS')) return;
    const chave = c[2] + '-' + c[3] + '|' + tipo;
    if (!achados.has(chave)) achados.set(chave, []);
    // a pasta logo abaixo do tipo é o banco (só quando o arquivo está dentro dela)
    achados.get(chave).push({ id: it.i, nome: it.n, banco: c.length >= 7 ? bancoDaPasta(original[5]) : null });
  });
  return achados;
}

// Os produtores rurais que não estão no Cadastro (arquivador-regras.js › PASTA_SEM_CADASTRO): a pasta fica fora das de ano, e a
// tela a mostra no fim do seletor de ano (29/12/2026, o dono: "cadê no Drive?"). Vai em raiz.anos, como um ano anterior.
const PASTA_SEM_CADASTRO = 'PRODUTORES SEM CADASTRO';

// As pastas de ano na raiz do Meu Drive ("2025", "2024"...), menos o ano corrente: [{ nome, id }], do mais novo ao mais velho.
function pastasDeAno(itens, anoCorrente) {
  const vistos = new Set();
  const semCadastro = (itens || []).find(i => i.t === 'd' && chaveDeNome(i.n) === PASTA_SEM_CADASTRO);
  return (itens || [])
    .filter(i => i.t === 'd' && /^\d{4}$/.test(String(i.n || '').trim()) && String(i.n).trim() !== String(anoCorrente))
    .map(i => ({ nome: String(i.n).trim(), id: i.i }))
    .filter(a => (vistos.has(a.nome) ? false : vistos.add(a.nome)))
    .sort((a, b) => b.nome.localeCompare(a.nome))
    .concat(semCadastro ? [{ nome: PASTA_SEM_CADASTRO, id: semCadastro.i }] : []);
}

function totais(itens) {
  const t = { arquivos: 0, pastas: 0, bytes: 0, mod: null };
  itens.forEach(i => {
    if (i.t === 'd') t.pastas++; else { t.arquivos++; t.bytes += i.s || 0; }
    if (i.m && (!t.mod || i.m > t.mod)) t.mod = i.m;
  });
  return t;
}

// ---------- leitura do Drive ----------

function paraConsulta(texto) { return String(texto).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }

function itemDoDrive(f) {
  const t = f.mimeType === MIME_PASTA ? 'd' : /^application\/vnd\.google-apps\./.test(f.mimeType) ? 'g' : 'f';
  const it = { i: f.id, n: f.name, p: (f.parents || [])[0] || null, t };
  if (f.size) it.s = Number(f.size);
  if (f.modifiedTime) it.m = f.modifiedTime;
  if (t !== 'd' && f.mimeType) it.x = f.mimeType;
  return it;
}

async function listarFilhosDe(pastas) {
  const d = getDrive();
  const itens = [];
  let pageToken;
  do {
    const r = await d.files.list({
      q: '(' + pastas.map(id => `'${paraConsulta(id)}' in parents`).join(' or ') + ') and trashed = false',
      fields: 'nextPageToken, files(id, name, mimeType, size, modifiedTime, parents)',
      pageSize: 1000,
      pageToken,
    });
    (r.data.files || []).forEach(f => itens.push(itemDoDrive(f)));
    pageToken = r.data.nextPageToken;
  } while (pageToken);
  return itens;
}

// Tudo dentro de uma pasta, nível por nível, várias pastas por consulta.
async function varrerPasta(pastaId) {
  const itens = [];
  let nivel = [pastaId];
  let voltas = 0;
  while (nivel.length && voltas++ < 40) {
    const proximo = [];
    for (let i = 0; i < nivel.length; i += PASTAS_POR_CONSULTA) {
      const filhos = await listarFilhosDe(nivel.slice(i, i + PASTAS_POR_CONSULTA));
      filhos.forEach(f => { itens.push(f); if (f.t === 'd') proximo.push(f.i); });
    }
    nivel = proximo;
  }
  return itens;
}

// As pastas da raiz do Meu Drive (só a consulta ao Drive; nada no banco).
async function pastasDoMeuDrive() {
  const itens = [];
  let pageToken;
  do {
    const r = await getDrive().files.list({
      q: `'root' in parents and mimeType = '${MIME_PASTA}' and trashed = false`,
      fields: 'nextPageToken, files(id, name)', pageSize: 1000, pageToken,
    });
    (r.data.files || []).forEach(f => itens.push({ i: f.id, n: f.name, t: 'd' }));
    pageToken = r.data.nextPageToken;
  } while (pageToken);
  return itens;
}

// ---------- o documento de cada ano ----------

const documentoDoAno = (ano, anoDaRaiz) => (ano === anoDaRaiz ? 'raiz' : 'raiz-' + ano);

/** O mapa do ano pedido: a raiz, quando ela é daquele ano (ou não diz o ano), senão raiz-AAAA. null = ainda não mapeado. */
async function raizDoAno(db, ano) {
  const raiz = (await db.collection(COLECAO).doc('raiz').get()).data() || null;
  if (raiz && (!raiz.pastaNome || String(raiz.pastaNome) === String(ano))) return raiz;
  return (await db.collection(COLECAO).doc('raiz-' + ano).get()).data() || null;
}

// ---------- a pasta que está no Drive mas não foi lida ----------

// A pasta que falhou continua no mapa, com os totais de antes (ou zerados). Fora dele, a empresa pareceria não ter pasta naquele
// ano, e as listas do DP e das guias seriam apagadas quando a pasta do outro ano mudasse. antes: o resumo do mapa anterior.
function resumoSemLeitura(pasta, antes) {
  const c = codigoDaPasta(pasta.name);
  return Object.assign({ arquivos: 0, pastas: 0, bytes: 0, mod: null }, antes, { id: pasta.id, nomePasta: pasta.name, codigo: c.codigo, nome: c.nome });
}
function anotarFalha(estado, id) {
  if (!estado) return;
  estado.falhas = estado.falhas || new Map();
  if (!estado.falhas.has(id)) estado.falhas.set(id, { vezes: 0, em: Date.now() });
}
/** As pastas que falharam e já podem ser lidas de novo. */
function pastasARefazer(estado) {
  const ids = [];
  for (const [id, f] of estado.falhas || []) {
    if (ids.length >= REFAZER_POR_VOLTA) break;
    if (Date.now() - f.em < REFAZER_A_CADA_MS) continue;
    if (f.vezes >= REFAZER_VEZES) { estado.falhas.delete(id); continue; }
    f.vezes++; f.em = Date.now();
    ids.push(id);
  }
  return ids;
}

// ---------- gravação no banco ----------

async function gravarCliente(db, pasta, itens) {
  const ref = db.collection(COLECAO).doc(pasta.id);
  const antes = await ref.get();
  const partesAntes = antes.exists ? (antes.data().partes || 0) : 0;
  const partes = Math.max(1, Math.ceil(itens.length / ITENS_POR_PARTE));
  for (let n = 0; n < partes; n++) {
    await ref.collection('partes').doc(String(n)).set({ itens: itens.slice(n * ITENS_POR_PARTE, (n + 1) * ITENS_POR_PARTE) });
  }
  // Pasta que encolheu: as partes que sobraram são do próprio índice, não do Drive.
  for (let n = partes; n < partesAntes; n++) await ref.collection('partes').doc(String(n)).delete();
  const c = codigoDaPasta(pasta.name);
  const t = totais(itens);
  const resumo = Object.assign({ id: pasta.id, nomePasta: pasta.name, codigo: c.codigo, nome: c.nome, partes, atualizadoEm: new Date().toISOString() }, t);
  await ref.set(resumo);
  return resumo;
}

// ---------- status automático do Pendências ----------

// Liga a pasta do cliente ao cadastro pelo código ("58 - ..." -> codigoOrigem "58").
async function clientesPorCodigo(db) {
  const m = new Map();
  (await db.collection('clientes').get()).forEach(d => {
    const c = d.data();
    if (c.codigoOrigem != null && c.ativo !== false) m.set(String(c.codigoOrigem).trim(), Object.assign({ id: d.id }, c));
  });
  return m;
}

// A lista acima custa uma leitura por cliente (~400) e era relida a CADA minuto com mudança no Drive (07/11/2026: o
// arquivador e o SIEG mexem nas pastas o dia todo; era o maior gasto fixo do mapa). Agora a lista vale 30 min em memória
// (a releitura completa da madrugada a renova) e serve só para achar o cliente pelo código: o cliente da pasta que mudou
// é relido sozinho do banco (clienteDaPasta), então a marcação e o cadastro usam o dado de agora, como antes.
const CLIENTES_DO_MAPA_VALEM_MS = 30 * 60 * 1000;
let clientesDoMapa = { em: 0, mapa: null };
function guardarClientesDoMapa(mapa) {
  const m = new Map(mapa);
  m.daMemoria = true;
  m.semCliente = new Set();
  clientesDoMapa = { em: Date.now(), mapa: m };
  return m;
}
async function clientesPorCodigoGuardados(db) {
  if (clientesDoMapa.mapa && Date.now() - clientesDoMapa.em < CLIENTES_DO_MAPA_VALEM_MS) return clientesDoMapa.mapa;
  return guardarClientesDoMapa(await clientesPorCodigo(db));
}
// O cliente da pasta: da lista lida agora (a releitura completa) ou, com a lista da memória, do banco na hora (1 leitura;
// o código fora da lista é procurado uma vez por validade da lista: o cliente novo entra sem esperar 30 min).
async function clienteDaPasta(db, codigo, porCodigo) {
  if (!codigo) return null;
  const daLista = porCodigo.get(codigo) || null;
  if (!porCodigo.daMemoria) return daLista;
  if (daLista) {
    const s = await db.collection('clientes').doc(daLista.id).get();
    const c = s.exists ? Object.assign({ id: s.id }, s.data()) : null;
    if (!c || c.ativo === false || String(c.codigoOrigem).trim() !== codigo) { porCodigo.delete(codigo); return null; }
    porCodigo.set(codigo, c);
    return c;
  }
  if (porCodigo.semCliente.has(codigo)) return null;
  const codigos = /^\d+$/.test(codigo) ? [codigo, Number(codigo)] : [codigo];
  const achado = (await db.collection('clientes').where('codigoOrigem', 'in', codigos).limit(5).get()).docs
    .map(d => Object.assign({ id: d.id }, d.data())).find(c => c.ativo !== false) || null;
  if (achado) porCodigo.set(codigo, achado); else porCodigo.semCliente.add(codigo);
  return achado;
}

// Marca como recebido o que a pasta prova que chegou. Três cuidados:
//   - só MARCA, nunca desmarca: falta de arquivo na pasta não é prova de nada;
//   - lembra quais arquivos já usou (campo "pasta" do mês): se alguém
//     desmarcar à mão, o robô não remarca por causa do mesmo arquivo — só se
//     chegar um arquivo novo;
//   - não passa por cima de quem já marcou (Gmail, link, alguém da equipe):
//     nesses casos só anota que o arquivo também está na pasta.
// O que este processo já gravou em documentosMensal.pasta (12/11/2026, consumo do banco): a cada pasta de cliente que
// muda (o arquivador mexe nelas o dia todo), o robô relia o documento do mês de cada mês dos últimos 18 e de cada tipo,
// para quase sempre não achar arquivo novo (~2.000 a 2.700 leituras por hora no expediente). Agora lembra, por cliente,
// mês e tipo, os arquivos que já gravou: sem arquivo novo, nem lê. O robô que reinicia lê de novo uma vez.
const pastaJaGravada = new WeakMap();   // db → Map('clienteId_AAAA-MM|tipo' → Set(ids))
// Em disco (13/11/2026): o robô da nuvem é reiniciado várias vezes por dia (a cada atualização) e, com a memória só no
// processo, relia tudo a cada vez (~1.700 leituras na hora seguinte). O arquivo vale 24 h e é zerado na releitura
// completa da madrugada, que confere tudo de novo: o que mudar por fora se corrige em até um dia.
const MEMORIA_VALE_MS = 24 * 36e5;
let arquivoDaMemoria = null;
let memoriaDesde = Date.now();
let memoriaSuja = false;
/** Liga a memória em disco (o robô, ao ligar o mapa do Drive; o teste, num arquivo à parte). */
function usarArquivoDaMemoria(arquivo) { arquivoDaMemoria = arquivo; }
function carregarMemoria() {
  const m = new Map();
  memoriaDesde = Date.now();
  if (!arquivoDaMemoria) return m;
  try {
    const j = JSON.parse(require('fs').readFileSync(arquivoDaMemoria, 'utf8'));
    const desde = Date.parse(j.desde || '');
    if (Number.isFinite(desde) && Date.now() - desde < MEMORIA_VALE_MS) {
      for (const [k, ids] of Object.entries(j.chaves || {})) m.set(k, new Set(ids));
      memoriaDesde = desde;
    }
  } catch (e) { /* sem arquivo (ou estragado): começa vazia */ }
  return m;
}
function jaGravadosDo(db) {
  let m = pastaJaGravada.get(db);
  if (!m) { m = carregarMemoria(); pastaJaGravada.set(db, m); }
  if (m.size > 50000 || Date.now() - memoriaDesde >= MEMORIA_VALE_MS) { m.clear(); memoriaDesde = Date.now(); memoriaSuja = true; }
  return m;
}
/** Zera a memória (a releitura completa da madrugada confere tudo de novo). */
function esquecerMemoria(db) { const m = jaGravadosDo(db); m.clear(); memoriaDesde = Date.now(); memoriaSuja = true; }
/** Grava a memória no disco, se mudou (o relógio do mapa, de minuto em minuto). */
function salvarMemoria(db) {
  if (!arquivoDaMemoria || !memoriaSuja) return;
  const m = pastaJaGravada.get(db);
  if (!m) return;
  try {
    const fs = require('fs');
    const chaves = {};
    for (const [k, ids] of m) chaves[k] = [...ids];
    fs.writeFileSync(arquivoDaMemoria + '.tmp', JSON.stringify({ desde: new Date(memoriaDesde).toISOString(), chaves }));
    fs.renameSync(arquivoDaMemoria + '.tmp', arquivoDaMemoria);
    memoriaSuja = false;
  } catch (e) { /* fica para a próxima volta */ }
}

async function marcarPeloIndice(db, cliente, achados, log, soEnsaio) {
  if (!cliente || !achados.size) return 0;
  let marcados = 0;
  const gravados = jaGravadosDo(db);
  const lidos = new Map();   // o documento do mês lido nesta volta (um por mês, não um por tipo)
  const hoje = new Date();
  const limite = new Date(hoje.getFullYear(), hoje.getMonth() - 18, 1);
  for (const [chave, arquivos] of achados) {
    const [competencia, tipo] = chave.split('|');
    const [a, m] = competencia.split('-').map(Number);
    if (new Date(a, m - 1, 1) < limite) continue;
    const chaveDaMemoria = cliente.id + '_' + competencia + '|' + tipo;
    const naMemoria = gravados.get(chaveDaMemoria);
    if (naMemoria && arquivos.every(x => naMemoria.has(x.id))) continue;
    const ref = db.collection('documentosMensal').doc(cliente.id + '_' + competencia);
    if (!lidos.has(competencia)) { const snap = await ref.get(); lidos.set(competencia, snap.exists ? snap.data() : {}); }
    const d = lidos.get(competencia);
    const vistos = new Set(((d.pasta || {})[tipo]) || []);
    const novos = arquivos.filter(x => !vistos.has(x.id));
    if (!novos.length) { gravados.set(chaveDaMemoria, vistos); memoriaSuja = true; continue; }
    const agora = new Date().toISOString();
    const patch = {
      clienteId: cliente.id, clienteNome: cliente.nome || '', competencia,
      pasta: { [tipo]: Array.from(vistos).concat(novos.map(x => x.id)).slice(-500) },
      atualizadoEm: agora,
    };
    // De que banco(s) veio o documento do mês (a pasta do banco na rotina):
    // é o que a tela usa pra contar o mês banco a banco.
    const bancos = Array.from(new Set(novos.map(x => x.banco).filter(Boolean)));
    if (bancos.length && !soEnsaio) patch.bancosPorTipo = { [tipo]: FieldValue.arrayUnion(...bancos) };
    if (d[tipo] !== true) {
      // só conta o que marcaria (e lembra, para não ler de novo o mesmo mês a cada mudança da pasta)
      if (soEnsaio) { marcados++; gravados.set(chaveDaMemoria, new Set([...vistos, ...novos.map(x => x.id)])); memoriaSuja = true; continue; }
      patch[tipo] = true;
      patch.detalhes = { [tipo]: Object.assign({ origem: 'pasta', em: agora, arquivos: novos.slice(0, 20).map(x => x.nome) }, bancos.length ? { bancos } : {}) };
      marcados++;
      log('pasta do cliente:', (cliente.nome || cliente.id) + ',', tipo, competencia, 'marcado como recebido');
    }
    await ref.set(patch, { merge: true });
    gravados.set(chaveDaMemoria, new Set(patch.pasta[tipo]));
    memoriaSuja = true;
  }
  return marcados;
}

// ---------- o cadastro do cliente pela pasta ----------
// Duas coisas que a pasta ensina sobre o cliente, com os mesmos cuidados do
// robô do Gmail (download-attachments.js, aprenderBancos):
//
// 1. Bancos: o banco da pasta do extrato e da aplicação vai pro cadastro
//    (clientes.bancos, e bancosPeloRobo pra saber quem pôs). Banco que alguém
//    tirou do cadastro (bancosRecusados) não volta. Comprovante não ensina
//    banco: pode ser o banco de quem recebeu o pagamento.
//
// 2. "Não se aplica" automático (pedido do escritório em 25/09/2026): cliente
//    com movimento no ano (documento em pelo menos MESES_PRA_CONCLUIR meses)
//    e NENHUM extrato, ou NENHUMA aplicação, no ano inteiro — nem na pasta,
//    nem marcado por outro caminho — não tem esse documento: ele entra em
//    documentosNaoAplicaveis e some da cobrança e da tela. O robô anota o que
//    ele mesmo pôs em naoAplicavelAuto:
//      - se o documento aparecer depois, ele tira;
//      - se alguém tirar à mão, ele não põe de novo (a pessoa sabe mais).
const MESES_PRA_CONCLUIR = 3;
const TIPOS_QUE_PODEM_NAO_SE_APLICAR = ['extrato', 'aplicacao'];

// leuOAno: a pasta do ano atual foi lida; sem ela, a falta de um documento não prova nada (não põe "não se aplica").
async function ajustarCadastroPeloIndice(db, cliente, achados, log, leuOAno = true) {
  if (!cliente) return;
  const ano = hojeEmBrasilia().ano;
  const tiposNoAno = new Set();
  const mesesComMovimento = new Set();
  const bancos = new Set();
  for (const [chave, arquivos] of achados) {
    const [competencia, tipo] = chave.split('|');
    if (tipo !== 'comprovante') arquivos.forEach(x => { if (x.banco) bancos.add(x.banco); });
    if (competencia.slice(0, 4) !== ano) continue;
    tiposNoAno.add(tipo);
    mesesComMovimento.add(competencia);
  }
  // o que já está marcado no ano por qualquer caminho (Gmail, link, à mão)
  const docs = await db.collection('documentosMensal').where('clienteId', '==', cliente.id).get();
  docs.forEach(d => {
    const x = d.data();
    if (String(x.competencia || '').slice(0, 4) !== ano) return;
    ['extrato', 'comprovante', 'aplicacao'].forEach(t => { if (x[t] === true) { tiposNoAno.add(t); mesesComMovimento.add(x.competencia); } });
  });

  const atualizacao = {};
  const tem = new Set([].concat(cliente.bancos || [], cliente.bancosRecusados || []));
  const bancosNovos = Array.from(bancos).filter(b => !tem.has(b));
  if (bancosNovos.length) {
    atualizacao.bancos = FieldValue.arrayUnion(...bancosNovos);
    atualizacao.bancosPeloRobo = FieldValue.arrayUnion(...bancosNovos);
  }

  const na = new Set(cliente.documentosNaoAplicaveis || []);
  const auto = new Set(cliente.naoAplicavelAuto || []);
  const por = [], tirar = [];
  if (leuOAno && mesesComMovimento.size >= MESES_PRA_CONCLUIR) {
    TIPOS_QUE_PODEM_NAO_SE_APLICAR.forEach(t => {
      if (!tiposNoAno.has(t) && !na.has(t) && !auto.has(t)) por.push(t);
    });
  }
  TIPOS_QUE_PODEM_NAO_SE_APLICAR.forEach(t => {
    if (tiposNoAno.has(t) && auto.has(t) && na.has(t)) tirar.push(t);
  });
  if (por.length) {
    atualizacao.documentosNaoAplicaveis = FieldValue.arrayUnion(...por);
    atualizacao.naoAplicavelAuto = FieldValue.arrayUnion(...por);
  }
  if (tirar.length && !por.length) {
    // (um só arrayRemove por campo numa atualização; pôr e tirar o mesmo
    // tipo na mesma volta não acontece, porque dependem de tiposNoAno)
    atualizacao.documentosNaoAplicaveis = FieldValue.arrayRemove(...tirar);
    atualizacao.naoAplicavelAuto = FieldValue.arrayRemove(...tirar);
  }
  if (!Object.keys(atualizacao).length) return;
  await db.collection('clientes').doc(cliente.id).update(atualizacao);
  const nome = cliente.nome || cliente.id;
  if (bancosNovos.length) { log('pasta do cliente:', nome + ', banco(s) no cadastro:', bancosNovos.join(', ')); cliente.bancos = (cliente.bancos || []).concat(bancosNovos); }
  if (por.length) log('pasta do cliente:', nome + ', não se aplica (sem nenhum no ano):', por.join(', '));
  if (tirar.length && !por.length) log('pasta do cliente:', nome + ', voltou a se aplicar:', tirar.join(', '));
}

// ---------- varredura completa ----------

async function emParalelo(lista, n, fn) {
  let i = 0;
  const trabalhadores = Array.from({ length: Math.min(n, lista.length) }, async () => {
    while (i < lista.length) { const item = lista[i++]; await fn(item); }
  });
  await Promise.all(trabalhadores);
}

// A marcação automática só age com config/indiceDrive.marcar = true. Desligada,
// o mapa das pastas funciona igual e o robô só conta o que marcaria (ensaio).
async function marcacaoLigada(db) {
  try { return ((await db.collection('config').doc('indiceDrive').get()).data() || {}).marcar === true; }
  catch (e) { return false; }
}

// O que a pasta de um cliente prova: os documentos do Pendências, os do DP e as guias do Fiscal, por mês.
function conteudoDaPasta(p, itens) {
  const dp = require('./envios-do-dp'), gf = require('./guias-do-fiscal');
  return {
    achados: documentosNaPasta(itens, p.id),
    dp: dp.arquivosDoDpNaPasta(itens, p.id, p.ano, caminhos, chaveDeNome),
    guias: gf.guiasDoFiscalNaPasta(itens, p.id, caminhos, chaveDeNome),
  };
}
// O mesmo, da pasta do outro ano que não mudou: do mapa no banco (sem gastar a cota do Drive) e depois da memória. null = sem mapa.
async function conteudoGuardado(db, p, estado) {
  const memoria = estado && (estado.conteudo = estado.conteudo || new Map());
  if (memoria && memoria.has(p.id)) return memoria.get(p.id);
  const partes = (await db.collection(COLECAO).doc(p.id).collection('partes').get()).docs;
  if (!partes.length) return null;
  const c = conteudoDaPasta(p, [].concat(...partes.map(d => d.data().itens || [])));
  if (memoria) memoria.set(p.id, c);
  return c;
}
function juntarAchados(pastas) {
  if (pastas.length === 1) return pastas[0].achados;
  const m = new Map();
  pastas.forEach(p => p.achados.forEach((lista, k) => m.set(k, (m.get(k) || []).concat(lista))));
  return m;
}

/**
 * Relê as pastas de uma empresa. pastas: as que mudaram [{ id, name, ano }]; outras: as dos outros anos, que não mudaram; anos:
 * os anos ao vivo. As listas do DP e do Fiscal são por mês, e o mês pode ter arquivo nas duas pastas (dezembro, em janeiro):
 * só são gravadas depois de juntar. Devolve { lidas: [{ id, ano, resumo, itens }], marcados, erro }.
 */
async function releituraDoCliente(db, pastas, outras, anos, porCodigo, log, soEnsaio, estado) {
  const lidas = [];
  const naoLidas = outras.slice();
  let erro = null;
  for (const p of pastas) {
    try {
      const itens = await varrerPasta(p.id);
      const resumo = await gravarCliente(db, { id: p.id, name: p.name }, itens);
      const c = conteudoDaPasta(p, itens);
      if (estado && estado.conteudo && estado.conteudo.has(p.id)) estado.conteudo.set(p.id, c);
      lidas.push(Object.assign({ id: p.id, name: p.name, ano: p.ano, itens, resumo }, c));
    } catch (err) { erro = err; naoLidas.push(p); log('pasta', p.name, 'não foi lida:', err.message); }
  }
  if (!lidas.length) return { lidas, marcados: 0, erro };
  const dp = require('./envios-do-dp'), gf = require('./guias-do-fiscal');
  const codigo = lidas[0].resumo.codigo;
  // a pasta do outro ano só é buscada quando pode ter arquivo dos mesmos meses
  const meses = new Set(dp.mesesRecentes(new Date()).concat(...lidas.map(l => [...l.dp.keys(), ...l.guias.keys()])));
  const maisVelho = lidas.map(l => l.ano).sort()[0];
  const conferidos = new Set(anos);
  const juntas = lidas.slice();
  for (const p of naoLidas) {
    const precisa = p.ano > maisVelho || [...meses].some(m => m.slice(0, 4) === p.ano);
    const c = precisa ? await conteudoGuardado(db, p, estado) : null;
    if (c) juntas.push(Object.assign({ ano: p.ano }, c)); else conferidos.delete(p.ano);
  }
  const cliente = await clienteDaPasta(db, codigo, porCodigo);
  const nome = (cliente && cliente.nome) || lidas[0].name;
  const achados = juntarAchados(lidas);
  const marcados = await marcarPeloIndice(db, cliente, achados, log, soEnsaio);
  // cadastro (bancos, "não se aplica") só com a marcação ligada
  if (!soEnsaio) {
    try { await ajustarCadastroPeloIndice(db, cliente, juntarAchados(juntas), log, conferidos.has(hojeEmBrasilia().ano)); }
    catch (err) { log('pasta do cliente:', nome, '- cadastro não atualizou:', err.message); }
  }
  // agência e conta, dos extratos da pasta (independe da marcação: só acrescenta no cadastro)
  try { await aprenderContasDaPasta(db, cliente, achados, log); }
  catch (err) { log('pasta do cliente:', nome, '- contas não lidas:', err.message); }
  // e os extratos do mês na fila do Extratudo (prontos para entrar quando abrirem a tarefa; 08/10/2026)
  try { await filaDeExtratosDoDrive(db, cliente, achados, log); }
  catch (err) { log('pasta do cliente:', nome, '- extratos não foram para a fila:', err.message); }
  // e os documentos do DP de cada mês, para o DP › Envios mandar ao cliente (27/10/2026)
  try { await dp.gravarArquivosDoDp(db, codigo, dp.juntarAnos(juntas.map(j => ({ ano: j.ano, porMes: j.dp }))), conferidos); }
  catch (err) { log('pasta do cliente:', nome, '- documentos do DP não foram listados:', err.message); }
  // e as guias do Fiscal já arquivadas, para o Fiscal › Enviar guias › Já na pasta (plano do Acessórias, 17/11/2026, ficha E15; frase do dono: "Seguir")
  try { await gf.gravarGuiasDoFiscal(db, codigo, gf.juntarAnos(juntas.map(j => ({ ano: j.ano, porMes: j.guias }))), conferidos); }
  catch (err) { log('pasta do cliente:', nome, '- guias do Fiscal não foram listadas:', err.message); }
  return { lidas, marcados, erro };
}

// ---------- os extratos do Drive na fila do Extratudo (Vitor, 08/10/2026: "extratos prontos de manhã") ----------
// Os extratos do mês atual e do anterior que estão em CONTÁBIL/EXTRATOS/AAAA/MM/BANCÁRIOS vão para a mesma fila dos que
// chegam por e-mail (extratosRecebidos, origem 'drive', id drive_<arquivo>): ao abrir a tarefa de extratos, entram na
// hora, sem pedir um por um ao robô. O mesmo arquivo (o md5 do conteúdo) que já veio por e-mail não entra de novo.
const RECEBIDOS_POR_VEZ = 5;
const RECEBIDO_MAX_BYTES = 8 * 1024 * 1024;
const PEDACO_RECEBIDO = 900000;
async function filaDeExtratosDoDrive(db, cliente, achados, log) {
  if (!cliente) return;
  const codigo = String(cliente.codigo != null && cliente.codigo !== '' ? cliente.codigo : cliente.codigoOrigem || '').replace(/\D/g, '');
  if (!codigo) return;
  const hoje = new Date();
  const mes = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const meses = [mes(hoje), mes(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1))];
  let feitos = 0;
  for (const [chave, arquivos] of achados) {
    const [competencia, tipo] = chave.split('|');
    if (tipo !== 'extrato' || !meses.includes(competencia)) continue;
    for (const x of arquivos) {
      if (feitos >= RECEBIDOS_POR_VEZ) return;
      if (!/\.(pdf|ofx|xlsx?|csv)$/i.test(x.nome || '')) continue;
      const ref = db.collection('extratosRecebidos').doc('drive_' + x.id);
      if ((await ref.get()).exists) continue;
      const meta = (await comPrazo(getDrive().files.get({ fileId: x.id, fields: 'md5Checksum,size' }), BAIXAR_MS, 'ler o arquivo')).data;
      const md5 = meta.md5Checksum || '';
      const base = { codigo, clienteId: cliente.id, clienteNome: cliente.nome || '', competencia, nome: x.nome, origem: 'drive', fileId: x.id, md5, em: new Date().toISOString() };
      if (Number(meta.size) > RECEBIDO_MAX_BYTES) { await ref.set(Object.assign({ status: 'grande' }, base)); continue; }
      if (md5 && !(await db.collection('extratosRecebidos').where('codigo', '==', codigo).where('md5', '==', md5).limit(1).get()).empty) {
        await ref.set(Object.assign({ status: 'repetido' }, base));
        continue;
      }
      const r = await comPrazo(getDrive().files.get({ fileId: x.id, alt: 'media' }, { responseType: 'arraybuffer', timeout: BAIXAR_MS }), BAIXAR_MS + 5000, 'baixar');
      const buffer = Buffer.from(r.data);
      let texto = '';
      if (/\.ofx$/i.test(x.nome)) texto = buffer.toString('latin1');
      else if (/\.pdf$/i.test(x.nome)) { try { texto = (await comPrazo(require('pdf-parse')(buffer), LER_PDF_MS, 'ler o PDF')).text || ''; } catch (_) { /* sem texto: sem banco lido */ } }
      const doTexto = texto ? require('./bancos').bancosDoTexto(texto) : [];
      const bancos = x.banco ? [x.banco] : doTexto;
      const contas = texto ? require('./contas-bancarias').contasDoTexto(texto).map(c => ({ agencia: String(c.agencia || ''), conta: String(c.conta || '') })) : [];
      const b64 = buffer.toString('base64');
      let n = 0;
      for (let i = 0; i < b64.length; i += PEDACO_RECEBIDO) {
        n++;
        await ref.collection('partes').doc(String(n).padStart(3, '0')).set({ n, dados: b64.slice(i, i + PEDACO_RECEBIDO) });
      }
      await ref.set(Object.assign({ status: 'novo', bancos, contas, tamanho: buffer.length, partes: n, remetente: '' }, base));
      feitos++;
      log('extratos: ' + (cliente.nome || codigo) + ' — ' + x.nome + ' (' + competencia + ') na fila do Extratudo');
      painel.atividade('extratos', 'Extrato de ' + codigo + ' ' + (cliente.nome || '') + ' na fila do Extratudo', x.nome + ' · ' + competencia + ' · pelo Drive');
    }
  }
}

// ---------- agência e conta dos extratos (Cadastro do nads, 30/09/2026) ----------
// O robô baixa os extratos em PDF de CONTÁBIL/EXTRATOS/AAAA/MM/BANCÁRIOS/<BANCO> e lê a agência e a conta
// do cabeçalho (contas-bancarias.js). Poucos por vez (os mais novos primeiro) e cada arquivo uma vez só
// (clientes/{id}.contasBancariasLidas): os clientes antigos vão sendo preenchidos a cada releitura, e o
// extrato novo é lido quando chega. Desliga com config/indiceDrive.contas = false.
const CONTAS_POR_VEZ = 3;
const BAIXAR_MS = 60 * 1000;     // um PDF do Drive que não chega em 1 min fica para a próxima
const LER_PDF_MS = 30 * 1000;    // um PDF que o leitor não termina em 30 s conta como ilegível

/** A promessa, ou um erro depois de ms (para nada ficar pendurado para sempre). */
function comPrazo(promessa, ms, oque) {
  let t;
  return Promise.race([promessa, new Promise((_, nao) => { t = setTimeout(() => nao(new Error(oque + ' demorou mais de ' + Math.round(ms / 1000) + 's')), ms); })])
    .finally(() => clearTimeout(t));
}

async function contasLigadas(db) {
  try { return ((await db.collection('config').doc('indiceDrive').get()).data() || {}).contas !== false; }
  catch (e) { return true; }
}

async function aprenderContasDaPasta(db, cliente, achados, log) {
  if (!cliente) return;
  const lidas = new Set(cliente.contasBancariasLidas || []);
  const fila = [];
  for (const [chave, arquivos] of achados) {
    const [competencia, tipo] = chave.split('|');
    if (tipo !== 'extrato') continue;
    arquivos.forEach(x => { if (/\.pdf$/i.test(x.nome || '') && !lidas.has(x.id)) fila.push(Object.assign({ competencia }, x)); });
  }
  if (!fila.length || !(await contasLigadas(db))) return;
  fila.sort((a, b) => b.competencia.localeCompare(a.competencia));
  const pdfParse = require('pdf-parse');
  const { bancosDoTexto } = require('./bancos');
  const cb = require('./contas-bancarias');
  const contas = [];
  const lidasAgora = [];
  for (const x of fila.slice(0, CONTAS_POR_VEZ)) {
    try {
      const r = await comPrazo(getDrive().files.get({ fileId: x.id, alt: 'media' }, { responseType: 'arraybuffer', timeout: BAIXAR_MS }), BAIXAR_MS + 5000, 'baixar');
      const texto = (await comPrazo(pdfParse(Buffer.from(r.data)), LER_PDF_MS, 'ler o PDF')).text || '';
      // o banco da pasta vale; sem ele, o do cabeçalho (só se for um só)
      const doTexto = bancosDoTexto(texto);
      const banco = x.banco || (doTexto.length === 1 ? doTexto[0] : null);
      if (banco) cb.contasDoTexto(texto).forEach(c => contas.push(Object.assign({ banco }, c)));
      lidasAgora.push(x.id);
    } catch (err) {
      // PDF ilegível ou protegido: conta como lido, para não tentar toda vez
      if (!/rate|quota|ECONN|timeout|socket|baixar/i.test(err.message)) lidasAgora.push(x.id);
      log('contas: não li', x.nome, '(' + err.message + ')');
    }
  }
  const novas = await cb.aprenderContas(db, cliente, contas, 'drive', FieldValue);
  if (lidasAgora.length) {
    await db.collection('clientes').doc(cliente.id).update({ contasBancariasLidas: FieldValue.arrayUnion(...lidasAgora) });
    cliente.contasBancariasLidas = [...lidas, ...lidasAgora];
  }
  if (novas.length) log('contas: ' + cliente.nome + ' — ' + novas.map(c => c.banco + ' ag ' + c.agencia + ' cc ' + c.conta).join('; '));
}

// documento: 'raiz' ou 'raiz-AAAA'; pasta: a do ano no Drive { id, nome }.
async function atualizarRaiz(db, documento, pasta, clientes, extra) {
  const lista = clientes.map(c => ({ id: c.id, nome: c.nome, nomePasta: c.nomePasta, codigo: c.codigo, arquivos: c.arquivos, pastas: c.pastas, bytes: c.bytes, mod: c.mod }))
    .sort((a, b) => (Number(a.codigo) || 1e9) - (Number(b.codigo) || 1e9) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  await db.collection(COLECAO).doc(documento).set(Object.assign({ pastaId: pasta.id, pastaNome: pasta.nome, clientes: lista, atualizadoEm: new Date().toISOString() }, extra || {}), { merge: true });
}

// ---------- os anos anteriores (o seletor de ano do Drive, 12/11/2026) ----------
// Só o mapa: nada de marcação do Pendências, cadastro, contas, fila do Extratudo ou DP (são do ano corrente). Custo
// de mapear um ano: por pasta de cliente, 1 leitura (as partes de antes) e 2 gravações (as partes e o resumo).
async function mapearAnoAnterior(db, log, ano) {
  const t0 = Date.now();
  const topo = (await listarFilhosDe([ano.id])).filter(i => i.t === 'd');
  const resumos = [], falharam = [];
  await emParalelo(topo, LEITURAS_EM_PARALELO, async p => {
    try { resumos.push(await gravarCliente(db, { id: p.i, name: p.n }, await varrerPasta(p.i))); }
    catch (err) { falharam.push({ id: p.i, name: p.n }); log('pasta', ano.nome + '/' + p.n, 'não foi lida:', err.message); }
  });
  if (falharam.length) {
    const antes = ((await db.collection(COLECAO).doc('raiz-' + ano.nome).get()).data() || {}).clientes || [];
    falharam.forEach(p => resumos.push(resumoSemLeitura(p, antes.find(c => c.id === p.id))));
  }
  await atualizarRaiz(db, 'raiz-' + ano.nome, ano, resumos);
  const arquivos = resumos.reduce((s, r) => s + (r.arquivos || 0), 0);
  log('mapa do Drive: ' + ano.nome + ' mapeado, ' + resumos.length + ' pastas de cliente, ' + arquivos + ' arquivos, em ' + Math.round((Date.now() - t0) / 1000) + 's');
  return { pastas: resumos.length, arquivos };
}

// Uma pasta de cliente de um ano anterior, relida a pedido (o ⟳ dentro dela): acha o ano dela pelos raiz-AAAA.
async function relerClienteDeAnoAnterior(db, anos, pastaId) {
  for (const ano of anos) {
    const raiz = (await db.collection(COLECAO).doc('raiz-' + ano.nome).get()).data();
    const c = raiz && (raiz.clientes || []).find(x => x.id === pastaId);
    if (!c) continue;
    const resumo = await gravarCliente(db, { id: c.id, name: c.nomePasta }, await varrerPasta(c.id));
    await atualizarRaiz(db, 'raiz-' + ano.nome, { id: raiz.pastaId, nome: ano.nome }, (raiz.clientes || []).map(x => (x.id === c.id ? resumo : x)));
    return { ano, resumo };
  }
  return null;
}

// ---------- os anos velhos sempre mapeados (31/12/2026) ----------
// Quem diz o que mudou é o Drive (changes.list, que o robô já pergunta a cada minuto e não gasta o banco): aqui só se relê a
// pasta de cliente que mudou. O que escapa (apagado de vez, ou levado para outro ano) acerta na conferência do domingo.

/** As pastas de ano que não estão ao vivo: Map(id -> nome). Os produtores sem cadastro têm a releitura deles. */
function anosVelhos(estado, idsAoVivo) {
  const atual = Number(hojeEmBrasilia().ano);
  return new Map((estado.anos || []).filter(a => a && a.id && Number(a.nome) < atual && !idsAoVivo.has(a.id)).map(a => [a.id, a.nome]));
}

/** Anota a pasta de cliente de um ano velho que mudou. relistar: criaram, renomearam ou apagaram uma pasta de cliente. */
function anotarVelha(estado, anoId, pastaId, relistar) {
  if (!estado.velhasSujas) estado.velhasSujas = new Map();
  if (!estado.velhasSujas.has(anoId)) estado.velhasSujas.set(anoId, { ids: new Set(), relistar: false });
  const v = estado.velhasSujas.get(anoId);
  if (relistar) v.relistar = true; else v.ids.add(pastaId);
}

/** Relê as pastas de ano velho anotadas. Por ano: 1 leitura e 1 gravação; por pasta relida, 1 e 2. Sem nada anotado, nada. */
async function relerVelhas(db, estado, log) {
  if (!estado.velhasSujas || !estado.velhasSujas.size || Date.now() - (estado.velhasEm || 0) < VELHOS_A_CADA_MS) return 0;
  estado.velhasEm = Date.now();
  const fila = estado.velhasSujas;
  estado.velhasSujas = new Map();
  let relidas = 0;
  for (const [anoId, v] of fila) {
    const nome = ((estado.anos || []).find(a => a.id === anoId) || {}).nome;
    try {
      const raiz = nome && (await db.collection(COLECAO).doc('raiz-' + nome).get()).data();
      if (!raiz) continue;   // ainda sem mapa: a madrugada lê o ano inteiro
      const antes = new Map((raiz.clientes || []).map(c => [c.id, c]));
      let topo = [...antes.values()].map(c => ({ id: c.id, name: c.nomePasta }));
      if (v.relistar) topo = (await listarFilhosDe([anoId])).filter(i => i.t === 'd').map(i => ({ id: i.i, name: i.n }));
      const resumos = [];
      await emParalelo(topo, LEITURAS_EM_PARALELO, async p => {
        const tinha = antes.get(p.id);
        if (tinha && tinha.nomePasta === p.name && !v.ids.has(p.id)) { resumos.push(tinha); return; }
        try { resumos.push(await gravarCliente(db, p, await varrerPasta(p.id))); relidas++; }
        catch (err) { resumos.push(resumoSemLeitura(p, tinha)); anotarVelha(estado, anoId, p.id); log('pasta', nome + '/' + p.name, 'não foi relida:', err.message); }
      });
      await atualizarRaiz(db, 'raiz-' + nome, { id: anoId, nome }, resumos);
    } catch (err) {
      // cota ou rede: as mesmas pastas voltam para a fila, para a próxima vez
      v.ids.forEach(id => anotarVelha(estado, anoId, id));
      if (v.relistar) anotarVelha(estado, anoId, null, true);
      log('mapa do Drive: a pasta ' + nome + ' não foi conferida (' + err.message + ')');
    }
  }
  if (relidas) log('mapa do Drive: ' + relidas + ' pasta(s) de cliente de anos anteriores atualizada(s)');
  return relidas;
}

/** De madrugada, depois da releitura do ano: mapeia os anos velhos que ainda não têm mapa e, no domingo, confere todos. */
async function mapearAnosVelhos(db, estado, log) {
  const aoVivo = new Set((await raizesAoVivo(db, estado, log)).map(r => r.id));
  const todos = new Date().getDay() === DIA_DE_CONFERIR_OS_VELHOS;
  for (const [id, nome] of anosVelhos(estado, aoVivo)) {
    try {
      if (!todos && (await db.collection(COLECAO).doc('raiz-' + nome).get()).exists) continue;
      await mapearAnoAnterior(db, log, { id, nome });
      if (estado.velhasSujas) estado.velhasSujas.delete(id);
    } catch (err) { log('mapa do Drive: a pasta ' + nome + ' não foi lida (' + err.message + ')'); }
  }
}

// Os produtores sem cadastro são relidos sozinhos: na releitura da madrugada e quando a pasta entra na lista (os arquivos ainda
// estão chegando). Um erro aqui não derruba o mapa do ano.
async function mapearSemCadastro(db, log, anos) {
  const pasta = (anos || []).find(a => a.nome === PASTA_SEM_CADASTRO);
  if (pasta) await mapearAnoAnterior(db, log, pasta).catch(err => log('mapa do Drive: ' + PASTA_SEM_CADASTRO + ' não foi lida (' + err.message + ')'));
}

// A lista das pastas de ano vai para a raiz (que a tela já lê): na releitura completa e, uma vez, quando o robô liga e a
// raiz ainda não tem a lista (1 gravação).
async function gravarAnos(db, estado, log) {
  const daRaiz = estado.anoDaRaiz || String(((await db.collection(COLECAO).doc('raiz').get()).data() || {}).pastaNome || hojeEmBrasilia().ano);
  const anos = pastasDeAno(await pastasDoMeuDrive(), daRaiz);
  await db.collection(COLECAO).doc('raiz').set({ anos }, { merge: true });
  estado.semAnos = false; estado.anos = anos;
  log('mapa do Drive: pastas de ano no Drive: ' + (anos.map(a => a.nome).join(', ') || 'nenhuma além de ' + daRaiz));
  await mapearSemCadastro(db, log, anos);
}

async function varreduraCompleta(db, log, estado) {
  const t0 = Date.now();
  esquecerMemoria(db);
  // O marcador de mudanças é pego ANTES de ler: o que mudar durante a leitura
  // aparece na primeira conferência de mudanças, em vez de se perder.
  const inicio = await getDrive().changes.getStartPageToken({});
  const hoje = hojeEmBrasilia();
  const anterior = anoAntesDe(hoje.ano);
  // as pastas de ano (também o seletor da tela): uma consulta ao Drive, e vai junto na gravação da raiz
  const naRaizDoDrive = await pastasDoMeuDrive();
  const pastaDe = new Map(pastasDeAno(naRaizDoDrive, '').map(a => [a.nome, a]));
  const existe = ano => pastaDe.has(ano);
  if (!existe(hoje.ano) && !existe(anterior)) throw new Error('não achei a pasta "' + hoje.ano + '" nem a "' + anterior + '" no Meu Drive da conta do escritório');
  const raizDeAntes = (await db.collection(COLECAO).doc('raiz').get()).data() || {};
  const daRaizAntes = String(raizDeAntes.pastaNome || '');
  // o ano anterior só é relido inteiro até março, ou enquanto a raiz ainda é ele
  const lidos = [hoje.ano, anterior].filter(a => existe(a) && (a === hoje.ano || !existe(hoje.ano) || a === daRaizAntes || hoje.mes <= MESES_DA_VIRADA));
  const anoDoId = new Map(lidos.map(a => [pastaDe.get(a).id, a]));
  const topo = (await listarFilhosDe([...anoDoId.keys()])).filter(i => i.t === 'd');
  // depois de março, as pastas do ano anterior (ao vivo) entram só para juntar as listas do mês
  const outras = [];
  if (!lidos.includes(anterior)) {
    const d = (await db.collection(COLECAO).doc('raiz-' + anterior).get()).data() || {};
    if (d.varreduraEm) (d.clientes || []).forEach(c => outras.push({ id: c.id, name: c.nomePasta, ano: anterior }));
  }
  const porCodigo = await clientesPorCodigo(db);
  guardarClientesDoMapa(porCodigo);   // a lista lida agora vale para as mudanças dos próximos 30 min
  const soEnsaio = !(await marcacaoLigada(db));
  const resumos = new Map(lidos.map(a => [a, []]));
  let marcados = 0;
  if (estado) { estado.conteudo = null; estado.falhas = null; }
  const grupos = porEmpresa(topo.map(p => ({ id: p.i, name: p.n, ano: anoDoId.get(p.p) })));
  const outrasDe = porEmpresa(outras);
  await emParalelo([...grupos.entries()], LEITURAS_EM_PARALELO, async ([empresa, pastas]) => {
    try {
      const r = await releituraDoCliente(db, pastas, outrasDe.get(empresa) || [], outras.length ? lidos.concat(anterior) : lidos, porCodigo, log, soEnsaio, null);
      marcados += r.marcados;
      for (const l of r.lidas) { resumos.get(l.ano).push(l.resumo); if (estado) lembrarDonos(estado, l.id, l.itens); }
    } catch (err) { log('pasta', pastas[0].name, 'não foi lida:', err.message); }
  });
  // a que falhou continua no mapa do ano dela, como estava
  const lidasDoAnoNovo = (resumos.get(hoje.ano) || []).length;
  let falharam = 0;
  for (const ano of lidos) {
    const ok = new Set(resumos.get(ano).map(r => r.id));
    const faltam = topo.filter(p => anoDoId.get(p.p) === ano && !ok.has(p.i));
    if (!faltam.length) continue;
    falharam += faltam.length;
    const antes = (ano === daRaizAntes ? raizDeAntes : (await db.collection(COLECAO).doc('raiz-' + ano).get()).data() || {}).clientes || [];
    for (const p of faltam) { resumos.get(ano).push(resumoSemLeitura({ id: p.i, name: p.n }, antes.find(c => c.id === p.i))); anotarFalha(estado, p.i); }
  }
  // a pasta do ano novo com menos da metade das empresas da anterior (contando só as lidas) ainda não toma o lugar dela
  const cheia = lidasDoAnoNovo * 2 >= (resumos.get(anterior) || []).length;
  const daRaiz = anoParaARaiz(daRaizAntes, hoje, existe, cheia);
  const varreduraEm = new Date().toISOString();
  // o outro ano primeiro: na troca de abril, nenhum dos dois some do banco no meio
  for (const ano of lidos.filter(a => a !== daRaiz)) await atualizarRaiz(db, 'raiz-' + ano, pastaDe.get(ano), resumos.get(ano), { varreduraEm });
  const anos = pastasDeAno(naRaizDoDrive, daRaiz);
  await atualizarRaiz(db, 'raiz', pastaDe.get(daRaiz), resumos.get(daRaiz), { pageToken: inicio.data.startPageToken, varreduraEm, anos });
  if (estado) {
    estado.pastaId = pastaDe.get(daRaiz).id; estado.anoDaRaiz = daRaiz; estado.raizes = null; estado.semAnos = false; estado.anos = anos;
    await gravarMarcador(db, estado, inicio.data.startPageToken, true);
  }
  await mapearSemCadastro(db, log, anos);
  const todos = [].concat(...resumos.values());
  const arquivos = todos.reduce((s, r) => s + r.arquivos, 0);
  log('mapa do Drive (' + lidos.join(' e ') + '): ' + todos.length + ' pastas de cliente' + (falharam ? ' (' + falharam + ' sem ler agora)' : '') + ', ' + arquivos + ' arquivos, ' + marcados + ' documento(s) ' + (soEnsaio ? 'que seriam marcados (marcação automática desligada)' : 'marcado(s) pela pasta') + ', em ' + Math.round((Date.now() - t0) / 1000) + 's');
  return { raizId: pastaDe.get(daRaiz).id, resumos: todos };
}

// As pastas da mesma empresa (o código), dos dois anos, juntas: Map(código -> [{ id, name, ano }]); a sem código, sozinha.
function porEmpresa(pastas) {
  const m = new Map();
  pastas.forEach(p => { const k = codigoDaPasta(p.name).codigo || 'id:' + p.id; if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
  return m;
}

// ---------- mudanças (tempo real) ----------

// De que pasta de cliente é este arquivo? Sobe pelas pastas-mãe até achar a
// que está direto na pasta do ano. raizId: a pasta do ano, ou um Set com as
// pastas de ano aceitas (abrir-do-drive.js: os anos anteriores também).
async function pastaDoClienteDe(fileId, raizId, cache) {
  const ehRaiz = raizId instanceof Set ? x => raizId.has(x) : x => x === raizId;
  let id = fileId;
  for (let passo = 0; passo < 30 && id; passo++) {
    if (cache.has(id)) {
      const pai = cache.get(id);
      if (ehRaiz(pai)) return id;
      if (pai == null) return null;
      id = pai;
      continue;
    }
    let f;
    try { f = (await getDrive().files.get({ fileId: id, fields: 'id, parents' })).data; }
    catch (e) { return null; }
    const pai = (f.parents || [])[0] || null;
    cache.set(id, pai);
    if (ehRaiz(pai)) return id;
    id = pai;
  }
  return null;
}

/** O marcador de mudanças e a pasta do ano, da memória; sem eles (o robô acabou de ligar), do banco. */
async function lerMarcador(db, estado) {
  if (estado.token && estado.pastaId) return estado.token;
  const [m, r] = await Promise.all([db.collection(COLECAO).doc(MARCADOR).get(), db.collection(COLECAO).doc('raiz').get()]);
  const raiz = r.data() || {};
  estado.pastaId = raiz.pastaId || null;
  estado.anoDaRaiz = String(raiz.pastaNome || hojeEmBrasilia().ano);
  estado.raizes = null;
  // a raiz de antes do seletor de ano (ou dos produtores sem cadastro) não tem a lista: o robô grava uma vez (gravarAnos)
  estado.semAnos = !!raiz.pastaId && !(Array.isArray(raiz.anos) && raiz.anos.some(a => a && a.nome === PASTA_SEM_CADASTRO));
  estado.anos = Array.isArray(raiz.anos) ? raiz.anos : [];
  estado.token = (m.data() || {}).pageToken || raiz.pageToken || null;
  return estado.token;
}

/** Guarda o marcador na memória; no banco, no máximo a cada 10 min (forcar: já). */
async function gravarMarcador(db, estado, token, forcar) {
  if (!token) return;
  estado.token = token;
  if (!forcar && Date.now() - (estado.marcadorGravadoEm || 0) < MARCADOR_A_CADA_MS) return;
  estado.marcadorGravadoEm = Date.now();
  await db.collection(COLECAO).doc(MARCADOR).set({ pageToken: token, em: new Date().toISOString() });
}

/**
 * As pastas de ano acompanhadas agora: [{ ano, id, nova }] — a da raiz e a outra (o ano atual ou o anterior). A lista fica na
 * memória e é refeita quando vira o mês; sem a pasta do ano atual, procura de novo a cada 10 min. nova: ainda não tem mapa ao
 * vivo, as pastas de cliente dela são todas lidas.
 */
async function raizesAoVivo(db, estado, log) {
  const hoje = hojeEmBrasilia();
  const deAgora = hoje.ano + '-' + hoje.mes;
  const v = estado.raizes;
  if (v && v.de === deAgora && (!v.falta || Date.now() - v.em < PROCURAR_ANO_A_CADA_MS)) return v.lista;
  const lista = [{ ano: estado.anoDaRaiz, id: estado.pastaId, nova: false }];
  let falta = false, pastas = null;
  for (const ano of [hoje.ano, anoAntesDe(hoje.ano)]) {
    if (ano === estado.anoDaRaiz) continue;
    const d = (await db.collection(COLECAO).doc('raiz-' + ano).get()).data() || {};
    // varreduraEm: mapeado ao vivo por aqui; sem ele é o ano congelado do seletor
    if (d.pastaId && d.varreduraEm) { lista.push({ ano, id: d.pastaId, nova: false }); continue; }
    if (ano !== hoje.ano && hoje.mes > MESES_DA_VIRADA) continue;
    pastas = pastas || await pastasDoMeuDrive();
    const p = pastasDeAno(pastas, '').find(a => a.nome === ano);
    if (p) lista.push({ ano, id: p.id, nova: true }); else if (ano === hoje.ano) falta = true;
  }
  // o ano novo entra já no seletor da tela e nas pastas que o abrir-do-drive.js aceita
  if (lista.some(r => r.nova)) {
    estado.anos = pastasDeAno(pastas, estado.anoDaRaiz);
    await db.collection(COLECAO).doc('raiz').set({ anos: estado.anos }, { merge: true });
    log('mapa do Drive: a pasta ' + lista.filter(r => r.nova).map(r => r.ano).join(', ') + ' passa a ser acompanhada');
  }
  estado.raizes = { de: deAgora, em: Date.now(), falta, lista };
  return lista;
}

/** Os mapas dos anos ao vivo, do banco: Map(ano -> { raiz: { ano, id, nova }, clientes: Map(id -> resumo), antes, mudou }).
 * antes: os resumos gravados (no ano novo, clientes começa vazio para tudo ser lido). */
async function lerMapas(db, raizes, anoDaRaiz) {
  const mapas = new Map();
  for (const raiz of raizes) {
    const d = (await db.collection(COLECAO).doc(documentoDoAno(raiz.ano, anoDaRaiz)).get()).data() || {};
    const antes = new Map((d.clientes || []).map(c => [c.id, c]));
    mapas.set(raiz.ano, { raiz, clientes: raiz.nova ? new Map() : new Map(antes), antes, mudou: false });
  }
  return mapas;
}

/** Relê as pastas de cliente (ids) e grava o mapa de cada ano que mudou. nomes: os lidos agora no Drive. Devolve { lidas, erro }. */
async function relerPastas(db, estado, log, mapas, ids, nomes, pageToken) {
  const porCodigo = await clientesPorCodigoGuardados(db);
  const soEnsaio = !(await marcacaoLigada(db));
  const pastas = [];
  mapas.forEach((m, ano) => {
    const doAno = new Set([...m.clientes.keys(), ...[...nomes].filter(([, x]) => x.ano === ano).map(([id]) => id)]);
    doAno.forEach(id => pastas.push({ id, ano, name: (nomes.get(id) || {}).name || m.clientes.get(id).nomePasta }));
  });
  const lidas = [];
  const lidasIds = new Set();
  let erro = null;
  // uma empresa inteira por vez em cada leitura: as listas do mês juntam as pastas dos dois anos dela
  await emParalelo([...porEmpresa(pastas).values()], LEITURAS_EM_PARALELO, async daEmpresa => {
    const mudaram = daEmpresa.filter(p => ids.has(p.id));
    if (!mudaram.length) return;
    try {
      const r = await releituraDoCliente(db, mudaram, daEmpresa.filter(p => !ids.has(p.id)), [...mapas.keys()], porCodigo, log, soEnsaio, estado);
      if (r.erro) erro = r.erro;
      for (const l of r.lidas) {
        const m = mapas.get(l.ano);
        m.clientes.set(l.id, l.resumo);
        m.mudou = true;
        lembrarDonos(estado, l.id, l.itens, !pageToken);
        lidas.push(l.resumo);
        lidasIds.add(l.id);
        if (estado.falhas) estado.falhas.delete(l.id);
      }
    } catch (err) { erro = err; log('pasta', mudaram[0].name, 'não foi relida:', err.message); }
  });
  // a que falhou fica no mapa (a próxima mudança nela a relê) e é tentada de novo
  for (const p of pastas) {
    if (!ids.has(p.id) || lidasIds.has(p.id)) continue;
    const m = mapas.get(p.ano), tinha = m.clientes.get(p.id);
    if (!tinha || tinha.nomePasta !== p.name) { m.clientes.set(p.id, resumoSemLeitura(p, tinha || m.antes.get(p.id))); m.mudou = true; }
    anotarFalha(estado, p.id);
  }
  // só o mapa do ano que mudou: a raiz é escutada pelas telas
  for (const m of mapas.values()) {
    if (!m.mudou) continue;
    const documento = documentoDoAno(m.raiz.ano, estado.anoDaRaiz);
    const extra = documento === 'raiz' ? (pageToken ? { pageToken } : {}) : m.raiz.nova ? { varreduraEm: new Date().toISOString() } : {};
    await atualizarRaiz(db, documento, { id: m.raiz.id, nome: m.raiz.ano }, Array.from(m.clientes.values()), extra);
    m.raiz.nova = false;
  }
  return { lidas, erro };
}

async function conferirMudancas(db, estado, log) {
  const inicial = await lerMarcador(db, estado);
  if (!inicial || !estado.pastaId) return false;
  const raizes = await raizesAoVivo(db, estado, log);
  const anoDaPasta = new Map(raizes.map(r => [r.id, r.ano]));
  const velhos = anosVelhos(estado, new Set(anoDaPasta.keys()));
  const idsDasRaizes = new Set([...anoDaPasta.keys(), ...velhos.keys()]);
  const sujas = new Set();
  const relistar = new Set(raizes.filter(r => r.nova).map(r => r.ano));
  let token = inicial;
  let proximo = null;
  const mudancas = [];
  do {
    const r = await getDrive().changes.list({
      pageToken: token, pageSize: 1000, includeRemoved: true, spaces: 'drive',
      fields: 'nextPageToken, newStartPageToken, changes(fileId, removed, file(id, parents, trashed))',
    });
    mudancas.push(...(r.data.changes || []));
    token = r.data.nextPageToken;
    proximo = r.data.newStartPageToken || proximo;
  } while (token);
  // onde cada um está agora, todos antes de procurar os donos: o que mudou de pasta já visto na antiga ficava com o dono velho
  for (const ch of mudancas) {
    if (ch.removed) estado.pais.delete(ch.fileId);
    else if (ch.file && ch.file.parents) estado.pais.set(ch.fileId, ch.file.parents[0] || null);
  }
  for (const ch of mudancas) {
    const pais = (ch.file && ch.file.parents) || [];
    pais.forEach(p => { if (anoDaPasta.has(p)) relistar.add(anoDaPasta.get(p)); });     // pasta de cliente criada/renomeada
    // Apagado ou tirado de lugar: o cache de onde ele estava diz a quem pertencia.
    const antiga = estado.dono.get(ch.fileId);
    if (antiga) sujas.add(antiga);
    if (ch.removed || !ch.file) continue;
    const naLixeira = !!ch.file.trashed;
    // o que foi para a lixeira ainda diz a pasta-mãe: no ano velho, que não tem a lista dos donos na memória, vale ela
    if (naLixeira && !velhos.size) continue;
    const dono = await pastaDoClienteDe(ch.fileId, idsDasRaizes, estado.pais);
    if (!dono) continue;
    const anoVelho = estado.pais.get(dono);
    if (velhos.has(anoVelho)) anotarVelha(estado, anoVelho, dono, dono === ch.fileId);
    else if (!naLixeira) sujas.add(dono);
  }
  pastasARefazer(estado).forEach(id => sujas.add(id));

  if (!sujas.size && !relistar.size) {
    // só o marcador andou: nada de gravar a raiz (que as telas escutam)
    if (proximo && proximo !== inicial) await gravarMarcador(db, estado, proximo, false);
    return false;
  }
  const mapas = await lerMapas(db, raizes, estado.anoDaRaiz);
  const nomes = new Map();   // as pastas de cliente listadas agora: id -> { name, ano }
  for (const ano of relistar) {
    const { raiz, clientes } = mapas.get(ano);
    const topo = (await listarFilhosDe([raiz.id])).filter(i => i.t === 'd');
    topo.forEach(t => { nomes.set(t.i, { name: t.n, ano }); if (!clientes.has(t.i) || clientes.get(t.i).nomePasta !== t.n) sujas.add(t.i); });
    for (const id of Array.from(clientes.keys())) if (!nomes.has(id)) clientes.delete(id);
    mapas.get(ano).mudou = true;
  }
  await relerPastas(db, estado, log, mapas, sujas, nomes, proximo || inicial);
  await gravarMarcador(db, estado, proximo || inicial, true);
  log('mapa do Drive: ' + sujas.size + ' pasta(s) de cliente atualizada(s)');
  return true;
}

// Guarda "este arquivo é daquele cliente" pra saber a quem avisar quando ele
// for apagado (o Drive não diz mais onde ele estava). soNovos: no ⟳ de uma pasta, o arquivo que veio de outra continua com o
// dono antigo até a conferência de mudanças, que relê as duas (senão a de origem ficava com ele na lista até a madrugada).
function lembrarDonos(estado, clienteId, itens, soNovos) {
  if (!itens) return;
  itens.forEach(i => { if (!soNovos || !estado.dono.has(i.i)) estado.dono.set(i.i, clienteId); });
}

// ---------- ligar no robô ----------

// ---------- "Atualizar o mapa" pedido pela tela (Tarefas › Drive, 01/10/2026) ----------
//   pedidosMapaDrive/{id} { status: 'pendente' → 'atualizando' → 'pronto' | 'erro', pastaId ('' = a pasta do ano
//                           inteira; o id de uma pasta de ano anterior = mapear aquele ano; 12/11/2026), criadoEm,
//                           criadoPor, criadoPorUid }  — a resposta: pastas, arquivos, prontoEm, erro
// Uma pasta de cliente relê em segundos; a pasta inteira é a mesma releitura da madrugada (~1 min). Um pedido por vez,
// com a mesma trava da conferência de mudanças.
const PEDIDOS_DO_MAPA = 'pedidosMapaDrive';
const PEDIDO_DO_MAPA_DURA_MS = 24 * 36e5;

async function atenderPedidoDoMapa(db, log, estado, pedido) {
  const raiz = (await db.collection(COLECAO).doc('raiz').get()).data() || {};
  const pastaId = String(pedido.pastaId || '');
  const anos = Array.isArray(raiz.anos) ? raiz.anos : [];
  // os anos ao vivo: a memória está vazia com o robô recém-ligado e logo depois da releitura completa, e só com a raiz os
  // arquivos do mês que estão na pasta do outro ano sairiam das listas
  const marcador = pastaId ? await lerMarcador(db, estado) : null;
  const aoVivo = pastaId && estado.pastaId ? await raizesAoVivo(db, estado, log) : [];
  // um ano anterior inteiro (o seletor de ano da tela)
  const ano = pastaId && anos.find(a => a.id === pastaId);
  if (ano) {
    // o outro ano que está ao vivo é relido por inteiro, com o DP, as guias e a marcação
    const viva = marcador && aoVivo.find(r => r.id === pastaId);
    if (viva) {
      viva.nova = true;
      await conferirMudancas(db, estado, log);
      const clientes = ((await db.collection(COLECAO).doc('raiz-' + ano.nome).get()).data() || {}).clientes || [];
      return { pastas: clientes.length, arquivos: clientes.reduce((s, c) => s + (c.arquivos || 0), 0) };
    }
    const r = await mapearAnoAnterior(db, log, ano);
    log('mapa do Drive: ' + ano.nome + ' mapeado a pedido de', pedido.criadoPor || '?');
    return r;
  }
  if (pastaId && raiz.pastaId) {
    const mapas = await lerMapas(db, aoVivo.filter(r => !r.nova), estado.anoDaRaiz);
    if (![...mapas.values()].some(m => m.clientes.has(pastaId))) {
      const antigo = await relerClienteDeAnoAnterior(db, anos, pastaId);
      if (!antigo) throw new Error('essa pasta de cliente não está no mapa');
      log('mapa do Drive: pasta', antigo.ano.nome + '/' + antigo.resumo.nomePasta, 'relida a pedido de', pedido.criadoPor || '?');
      return { pastas: 1, arquivos: antigo.resumo.arquivos || 0 };
    }
    const { lidas, erro } = await relerPastas(db, estado, log, mapas, new Set([pastaId]), new Map());
    if (!lidas.length) throw erro || new Error('a pasta não foi relida');
    log('mapa do Drive: pasta', lidas[0].nomePasta, 'relida a pedido de', pedido.criadoPor || '?');
    return { pastas: 1, arquivos: lidas[0].arquivos || 0 };
  }
  estado.dono.clear();
  const { resumos } = await varreduraCompleta(db, log, estado);
  estado.pais.clear();
  log('mapa do Drive: releitura completa a pedido de', pedido.criadoPor || '?');
  return { pastas: resumos.length, arquivos: resumos.reduce((s, r) => s + (r.arquivos || 0), 0) };
}

function iniciarIndiceDrive(db, log) {
  const estado = { dono: new Map(), pais: new Map(), ocupado: false, ultimaCompleta: '' };
  // a memória do que já foi gravado em documentosMensal sobrevive ao reinício (fora do git: .gitignore)
  usarArquivoDaMemoria(require('path').join(__dirname, 'mapa-drive-memoria.json'));
  const relogioDaMemoria = setInterval(() => salvarMemoria(db), 60 * 1000);
  if (relogioDaMemoria.unref) relogioDaMemoria.unref();
  const hojeIso = () => new Date().toISOString().slice(0, 10);

  // os pedidos da tela esperam a vez (a trava é a mesma da volta de cada minuto)
  const filaDoMapa = [];
  async function atenderFilaDoMapa() {
    if (estado.ocupado || !filaDoMapa.length) return;
    const d = filaDoMapa.shift();
    estado.ocupado = true;
    try {
      await d.ref.update({ status: 'atualizando', inicioEm: new Date().toISOString() });
      const r = await atenderPedidoDoMapa(db, log, estado, d.data());
      await d.ref.update(Object.assign({ status: 'pronto', prontoEm: new Date().toISOString() }, r));
    } catch (err) {
      log('mapa do Drive: pedido não atendido -', err.message);
      await d.ref.update({ status: 'erro', erro: err.message, prontoEm: new Date().toISOString() }).catch(() => {});
    } finally {
      estado.ocupado = false;
      setTimeout(atenderFilaDoMapa, 0);
    }
  }
  require('./ouvinte').ouvir('pedidos do mapa do Drive', () => db.collection(PEDIDOS_DO_MAPA).where('status', '==', 'pendente').limit(5), snap => {
    for (const d of snap.docs) if (!filaDoMapa.some(x => x.id === d.id)) filaDoMapa.push(d);
    atenderFilaDoMapa();
  }, log);
  // os pedidos de mais de um dia somem
  setInterval(async () => {
    try {
      const velhos = await db.collection(PEDIDOS_DO_MAPA).where('criadoEm', '<', new Date(Date.now() - PEDIDO_DO_MAPA_DURA_MS).toISOString()).limit(50).get();
      await Promise.all(velhos.docs.map(d => d.ref.delete()));
    } catch (e) { /* tenta de novo depois */ }
  }, 6 * 36e5);

  async function volta() {
    if (estado.ocupado) return;
    estado.ocupado = true;
    try {
      const precisaCompleta = !(await lerMarcador(db, estado)) ||
        (new Date().getHours() === HORA_DA_RELEITURA && estado.ultimaCompleta !== hojeIso());
      if (precisaCompleta) {
        estado.dono.clear();
        await varreduraCompleta(db, log, estado);
        estado.ultimaCompleta = hojeIso();
        estado.pais.clear();
        await mapearAnosVelhos(db, estado, log);
      } else {
        await conferirMudancas(db, estado, log);
        await relerVelhas(db, estado, log);
        if (estado.semAnos) await gravarAnos(db, estado, log).catch(err => { estado.semAnos = false; log('mapa do Drive: não listei as pastas de ano (' + err.message + ')'); });
      }
    } catch (err) {
      log('mapa do Drive: erro (' + err.message + '); tento de novo no próximo minuto');
    } finally { estado.ocupado = false; atenderFilaDoMapa(); }
  }
  setTimeout(volta, 20 * 1000);
  setInterval(volta, MUDANCAS_A_CADA_MS);
  iniciarContasDoDrive(db, log, estado);
  log('mapa do Drive ligado (pasta ' + hojeEmBrasilia().ano + ' e a anterior, mudanças a cada minuto, releitura completa às ' + HORA_DA_RELEITURA + 'h)');
}

// ---------- agência e conta dos extratos que JÁ estão no Drive (sem esperar a releitura) ----------
// A cada minuto, lê até CONTAS_POR_MINUTO extratos ainda não lidos, passando de cliente em cliente pelo mapa
// que já está no banco (driveIndice). Quando não sobra nenhum, para até a próxima releitura completa.
const CONTAS_POR_MINUTO = 8;
const CLIENTES_VALEM_MS = 6 * 60 * 60 * 1000; // a lista de clientes (321 leituras) vale 6 h: as lidas ficam em memória
const TRAVADO_MS = 5 * 60 * 1000;

function iniciarContasDoDrive(db, log, estadoDoIndice) {
  const e = { cursor: 0, porCodigo: null, porCodigoEm: 0, semNada: new Set(), ocupado: false, ocupadoDesde: 0, acabou: false, ultimaCompleta: '' };
  async function volta() {
    // vigia: uma volta que ficou pendurada não trava a leitura para sempre
    if (e.ocupado && Date.now() - e.ocupadoDesde > TRAVADO_MS) { log('contas: a leitura anterior travou; recomeço'); e.ocupado = false; }
    // não espera o mapa do Drive: se ele ficar preso numa consulta, a leitura das contas seguiria parada
    if (e.ocupado) return;
    // depois de uma releitura completa pode ter extrato novo em qualquer cliente: recomeça
    if (estadoDoIndice && estadoDoIndice.ultimaCompleta !== e.ultimaCompleta) {
      e.ultimaCompleta = estadoDoIndice.ultimaCompleta; e.semNada.clear(); e.acabou = false;
    }
    if (e.acabou) return;
    e.ocupado = true;
    e.ocupadoDesde = Date.now();
    let lidos = 0;
    try {
      if (!(await contasLigadas(db))) return;
      if (!e.porCodigo || Date.now() - e.porCodigoEm > CLIENTES_VALEM_MS) { e.porCodigo = await clientesPorCodigo(db); e.porCodigoEm = Date.now(); }
      const raiz = (await db.collection(COLECAO).doc('raiz').get()).data() || {};
      const pastas = (raiz.clientes || []).filter(p => p.codigo && e.porCodigo.has(String(p.codigo)) && !e.semNada.has(p.id));
      if (!pastas.length) { e.acabou = true; log('contas: extratos do Drive todos lidos'); return; }
      for (let i = 0; i < pastas.length && lidos < CONTAS_POR_MINUTO; i++) {
        const p = pastas[(e.cursor + i) % pastas.length];
        const cliente = e.porCodigo.get(String(p.codigo));
        const partes = await db.collection(COLECAO).doc(p.id).collection('partes').get();
        const itens = [].concat(...partes.docs.map(d => d.data().itens || []));
        const achados = documentosNaPasta(itens, p.id);
        const antes = (cliente.contasBancariasLidas || []).length;
        await aprenderContasDaPasta(db, cliente, achados, log);
        const agora = (cliente.contasBancariasLidas || []).length;
        if (agora === antes) e.semNada.add(p.id); else lidos += agora - antes;
      }
      e.cursor = (e.cursor + 1) % Math.max(1, pastas.length);
      if (lidos) log('contas: ' + lidos + ' extrato(s) lido(s) neste minuto');
    } catch (err) {
      log('contas: erro (' + err.message + '); tento de novo no próximo minuto');
    } finally { e.ocupado = false; }
  }
  setTimeout(volta, 45 * 1000);
  setInterval(volta, MUDANCAS_A_CADA_MS);
}

module.exports = {
  iniciarIndiceDrive, varreduraCompleta, conferirMudancas, pastaDoClienteDe, getDrive,
  // puras, pro teste
  codigoDaPasta, chaveDeNome, caminhos, documentosNaPasta, totais, TIPO_POR_PASTA, bancoDaPasta, pastasDeAno,
  // os anos anteriores (seletor de ano), para o teste com o banco e o Drive imitados
  mapearAnoAnterior, mapearAnosVelhos, relerVelhas, gravarAnos, atenderPedidoDoMapa, usarDriveDeTeste,
  // a virada do ano: o mapa de um ano (quem lê o índice) e que ano fica na raiz (teste-virada-do-ano.js)
  raizDoAno, hojeEmBrasilia, anoParaARaiz,
  // cadastro pela pasta (bancos, "não se aplica"): exposta pra aplicar/testar fora do robô
  ajustarCadastroPeloIndice, marcarPeloIndice,
  // a lista dos clientes em memória (teste-consumo.js)
  clienteDaPasta, guardarClientesDoMapa,
  // o marcador de mudanças fora da raiz (teste-consumo.js)
  lerMarcador, gravarMarcador,
  // a memória do que já foi gravado, em disco (teste-consumo.js)
  usarArquivoDaMemoria, salvarMemoria, esquecerMemoria,
};
