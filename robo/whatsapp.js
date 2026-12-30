// O WhatsApp do robô (12/11/2026): o nads manda mensagem pelo WhatsApp de um CHIP NOVO do escritório, conectado pelo QR
// code como um WhatsApp Web (a biblioteca Baileys). As regras (trava, freio, número do cadastro) estão em whatsapp-regras.js.
//
// SÓ NA MÁQUINA DO GOOGLE (o vigia com ROBO_NA_NUVEM): o mesmo número conectado em duas máquinas derruba as duas.
//
// Como conversa com o nads, sem regra nova no banco:
//   - a situação vai em robo/estado.whatsapp (a mesma do Gmail, que admin e contábil leem): desligado, desconectado,
//     aguardando-qr (com o QR), conectando ou conectado (com o número); de 10 em 10 min, enquanto conectado, o
//     atualizadoEm é renovado, para o nads saber que o robô está vivo;
//   - os pedidos vêm pela fila do Gmail (solicitacoesEmail), que o vigia atende um de cada vez:
//       tipo 'whatsapp'              { para, texto, clienteId?, clienteNome?, origem } → enviado (whatsappId) ou erro
//       tipo 'whatsapp-conectar'     só admin: liga o QR code (vale uns 2 minutos)
//       tipo 'whatsapp-desconectar'  só admin: desconecta o chip e apaga a sessão
//
// A SESSÃO (a "senha" da conexão) fica só no disco desta máquina, em robo/whatsapp-sessao/ (fora do git, como o token do
// Gmail). Os instantes dos envios (o freio do dia) ficam em robo/whatsapp-envios.json, para não zerar quando o robô
// reinicia.
//
// PRONTO PARA O CHIP (27/11/2026, o dono: "deixe tudo pronto apenas para receber o chip"). As CHAVES ficam em
// config/whatsapp (o admin liga em Central dos robôs › Ajustes › WhatsApp; o robô escuta só esse documento), todas
// desligadas de começo; a regra é do core (packages/core/src/robos/whatsappAtendimento.ts, em robo/gerado/whatsapp.js):
//   - liberado: a trava. Fechada, o que iria a um cliente vai ao escritório como TESTE (pedirPeloWhatsapp);
//   - guias / boletos / mandei: o lote do Fiscal, o lote de Boletos e o Mandei põem o pedido na fila por pedirPeloWhatsapp;
//   - respostas: a mensagem que chega de um número a quem o robô mandou algo nos últimos 7 dias vai para o próprio pedido
//     (respostas.r1, r2..., respondidoEm, ultimaResposta). A quem mandou fica em robo/whatsapp-conversas.json (fora do git);
//   - autoatendimento: o menu (guias, boleto, documentos do DP, falar com o escritório), pela empresa do número no cadastro
//     do Entregas; a conversa fica em robo/whatsapp-atendimento.json. Com a trava fechada, só os números de teste usam, como
//     se fossem a "empresa de teste" das chaves. O "falar com o escritório" vira um registro whatsapp-recebida na fila
//     (status 'recebida': o vigia não atende), que a tela mostra em Respostas.
// Todo envio (fila, menu e documentos) passa um de cada vez pelo mesmo freio (emOrdem + enviar).
const fs = require('fs');
const path = require('path');

const { AsyncLocalStorage } = require('async_hooks');
const R = require('./whatsapp-regras');
const W = require('./gerado/whatsapp');
const ENVIADO = require('./enviado-ao-cliente');
const PASTA_DA_SESSAO = path.join(__dirname, 'whatsapp-sessao');
let ARQUIVO_DOS_ENVIOS = path.join(__dirname, 'whatsapp-envios.json');
/** os instantes das respostas a quem escreveu (o freio delas, à parte) */
let ARQUIVO_DAS_RESPOSTAS = path.join(__dirname, 'whatsapp-respostas-envios.json');
/** as mensagens mandadas esperando o tique de entregue/lido: id → { caminho do pedido, em, entregueEm, lidoEm } */
let ARQUIVO_DO_RASTREIO = path.join(__dirname, 'whatsapp-rastreio.json');
/** a quem o robô mandou: número → { caminho do pedido, em, n (respostas já guardadas) } */
let ARQUIVO_DAS_CONVERSAS = path.join(__dirname, 'whatsapp-conversas.json');
/** a conversa do autoatendimento: número → ConversaDoAtendimento */
// o dono do celular de teste (22/12/2026): só ele reinicia, e o que chega desse número é sempre dele ("chegar pra mim toda vez")
const COM_ROBO_DE_PC = require('../packages/core/src/robos/robosDePc.json');
const DONO_DO_TESTE = COM_ROBO_DE_PC.find(r => r.maquina === W.MAQUINA_DO_TESTE).uid;
const ehODoTeste = numero => W.mesmoNumero(String(numero || ''), W.NUMERO_QUE_REINICIA);
// com o Nadszap fechado para a equipe (22/12/2026, core quemVeONadszap), a conversa só vai para quem consegue abri-la
let nadszapParaAEquipe = W.NADSZAP_PARA_A_EQUIPE;
// o status da equipe (23/12/2026, core whatsappStatus.ts): uid → nadsStatus/{uid}, escutado em ligarWhatsapp
let statusDaEquipe = {};
// o Ausente do almoço (10h50 às 13h10) sem ninguém marcar: ligado com o robô de verdade (no teste, só quando ele pede: a hora é a do relógio)
let almocoSozinho = false;
let pararStatus = null;
// quem está de férias ou de folga dá lugar a quem cobre, antes e depois de ver quem abre o Nadszap
const quemVe = async (uids, setor, comoAqui) => {
  if (!uids.length) return uids;
  const equipe = comoAqui || await equipeDoNads(), agora = Date.now();
  const aqui = W.trocarAusentes(equipe, uids, setor, statusDaEquipe, agora);
  if (nadszapParaAEquipe) return aqui;
  // 23/12/2026 (as personas): com o Diretor do assunto de férias ou de folga, a troca caía nos colegas do setor, que não abrem a
  // Sona ("a sona é somente para diretores, donos"). Fica só quem abre; sem ninguém, os outros Diretores que estão no escritório
  const doAssunto = W.quemVeONadszap(equipe, aqui, setor), abrem = W.quemAbreONadszap(equipe);
  const ficam = W.trocarAusentes(equipe, doAssunto, setor, statusDaEquipe, agora).filter(u => abrem.includes(u));
  if (ficam.length) return ficam;
  const chefia = W.quemMandaNaSona(equipe);
  const outros = W.equipePresente(equipe.filter(x => chefia.includes(x.uid)), statusDaEquipe, agora).map(x => x.uid);
  return outros.length ? outros : doAssunto;
};
/**
 * Todos do setor, menos quem `sai` diz. Com o Nadszap fechado, o Fiscal inteiro (28/12/2026); nos outros, só Diretor e Dono (23/12/2026, "a sona é somente para diretores,
 * donos"): se os do setor já foram chamados, os outros Diretores; ninguém mais é avisado, nem que a lista fique vazia.
 */
const osDoSetor = async (setor, sai) => {
  const equipe = await equipeDoNads(), fila = W.filaDoSetor(equipe, setor).filter(u => !sai(u));
  if (nadszapParaAEquipe) { const aqui = (await quemVe(fila, setor)).filter(u => !sai(u)); return aqui.length ? aqui : fila; }
  const chefia = W.quemMandaNaSona(equipe).filter(u => !sai(u)), doDepartamento = u => equipe.some(x => x.uid === u && x.departamento === setor);
  const veem = W.quemAbreONadszap(equipe).filter(u => !sai(u)), doSetor = veem.filter(u => fila.includes(u) && (chefia.includes(u) || doDepartamento(u))), vao = doSetor.length ? doSetor : chefia;
  const aqui = vao.length ? (await quemVe(vao, setor)).filter(u => !sai(u) && veem.includes(u)) : [];
  return aqui.length ? aqui : vao;
};
/** O que dizer ao cliente sobre o status de quem ele chamou (ou de quem cuida dele); null = nada. */
const avisoDoStatus = async (pedidos, finais, setor) => W.avisoDoStatus({ equipe: await equipeDoNads(), pedidos, finais, setor, status: statusDaEquipe, agora: Date.now(), almocoSozinho });
/** No almoço de todos eles (23/12/2026: "para não iniciar um atendimento que atrapalha o almoço"), ninguém é chamado até a volta. */
const todosNoAlmoco = uids => W.todosNoAlmoco(uids, statusDaEquipe, Date.now(), almocoSozinho);
const quemCuida = async (numero, uids, setor) => (ehODoTeste(numero) && (await equipeDoNads()).some(p => p.uid === DONO_DO_TESTE && p.ativo !== false) ? [DONO_DO_TESTE] : quemVe(uids, setor));
let ARQUIVO_DO_ATENDIMENTO = path.join(__dirname, 'whatsapp-atendimento.json');
/** o último pedido de zerar já feito (22/12/2026): com o robô reiniciado, o mesmo pedido não zera de novo */
let ARQUIVO_DO_ZERADO = path.join(__dirname, 'whatsapp-zerado.json');
/** os avisos já mandados (chave → quando) e o último dia em que rodaram */
let ARQUIVO_DOS_AVISOS = path.join(__dirname, 'whatsapp-avisos.json');
// o resumo do dia (28/11/2026): a contagem de hoje e o dia em que já foi mandado (sem ler o banco)
let ARQUIVO_DO_RESUMO = path.join(__dirname, 'whatsapp-resumo.json');
// o freio do áudio (30/11/2026): quantos foram ao Gemini hoje (fora do git)
// o aviso da queda do chip aos admins (19/12/2026): quando avisou e se ainda falta o "voltou" (fora do git)
let ARQUIVO_DO_CHIP = path.join(__dirname, 'whatsapp-chip.json');
let ARQUIVO_DOS_AUDIOS = path.join(__dirname, 'whatsapp-audios.json');
// as caras das últimas mensagens (30/11/2026, nunca a mesma num lote; fora do git)
let ARQUIVO_DAS_CARAS = path.join(__dirname, 'whatsapp-caras.json');
let relogioDosAvisos = null;
let relogioDasRespostas = null;
let relogioDasEsperas = null;
// quem já ouviu o nome da Sona (23/12/2026) e quem espera a pessoa chamada aceitar (conversa → core EsperaDoAceite); fora do git
let ARQUIVO_DAS_APRESENTADAS = path.join(__dirname, 'whatsapp-apresentadas.json');
let ARQUIVO_DAS_ESPERAS = path.join(__dirname, 'whatsapp-esperas.json');
let apresentadas = {};
let esperasDoAceite = {};
const MAX_ARQUIVO_BYTES = 10 * 1024 * 1024;
const MAX_QRS = 5;                      // cada QR vale ~20 s: depois de uns 2 minutos sem ler, desiste
const RENOVAR_A_CADA_MS = 10 * 60000;   // o "estou vivo" enquanto conectado
const ESPERAS_PARA_RELIGAR = [5000, 15000, 60000, 5 * 60000];

let st = null;   // { db, log, roboRef, painel }
let sock = null;
let baileys = null;
let estado = { situacao: 'desligado', motivo: '' };
let comQr = false;
let qrs = 0;
let encerrando = false;
let tentativas = 0;
// (18/12/2026) as tentativas só zeram depois de a conexão ficar aberta um tempo: a que abre e cai logo não volta aos 5 s
let abertaEm = 0;
const ABERTA_POR_MS = 3 * 60000;
// (18/12/2026) cada conectar tem o seu número: o que terminou de esperar depois de um mais novo não cria socket
let geracao = 0;
let religar = null;
let renovar = null;
let enviados = [];
let respostasEnviadas = [];
let ultimoEnvio = 0;
let rastreio = {};
let chaves = Object.assign({}, W.CHAVES_DESLIGADAS);
/** as chaves já vieram do banco? (antes disso tudo parece desligado) */
let chavesLidas = false;
let pararChaves = null;
// a base de conhecimento da IA (21/12/2026): config/whatsappSaber escutado (um documento: uma leitura por mudança; sem ele, o
// rascunho do core, onde só a carta de balanço vem aprovada) e a Legislação do DP (legislacaoDp, ~30 documentos), lida ao
// ligar e depois 1 vez por dia: ~30 leituras/dia, menos que ouvir (o onSnapshot relê tudo a cada reconexão)
let saber = W.lerSaber(null);
// a consultoria vendida pelo chat (23/12/2026): o valor, a duração, o formato e o pagamento são do escritório (config/whatsapp › consultoria)
let consultoria = W.lerConsultoria(null);
// quem ela chama em cada caminho e os tempos, ajustados na tela (29/12/2026: config/whatsappAjustes, ao vivo)
let ajustes = W.lerAjustes(null);
let pararAjustes = null;
let legislacao = W.legislacaoDoDp([]);
let pararSaber = null;
let relogioDaLegislacao = null;
const LEGISLACAO_VALE_MS = 24 * 3600000;
async function lerALegislacao() {
  if (!st || !st.db) return;
  try {
    const s = await st.db.collection('legislacaoDp').get();
    legislacao = W.legislacaoDoDp(s.docs.map(d => Object.assign({}, d.data(), { id: d.id })));
    st.log('whatsapp: legislação do DP lida (' + legislacao.length + ' assuntos, ' + s.size + ' do banco)');
  } catch (err) { st.log('whatsapp: não li a legislação do DP (fica a de antes):', err.message); }
}
let conversas = {};
let atendimentos = {};
/**
 * O atendimento frequente de cada conversa (21/12/2026): id da conversa → a marca. Vem da leitura que a conversa já faz ao
 * guardar cada mensagem (nada lido a mais) e da ação que liga ou desliga.
 */
const frequentes = new Map();
function lembrarFrequente(id, doc) {
  const f = doc ? W.lerFrequente(doc.frequente) : null;
  if (f) frequentes.set(id, f); else frequentes.delete(id);
}
const frequenteDe = numero => frequentes.get(W.idDaConversa(String(numero))) || null;
let corrente = Promise.resolve();
// o simulador da Central (30/11/2026): enquanto atende uma simulação, o que seria mandado vai para `saidas` (nada sai pelo
// WhatsApp, nada é gravado) e a conversa fica em `simulacoes` (na memória, pela sessão), nunca em `atendimentos`
const simulacao = new AsyncLocalStorage();
const simulacoes = new Map();

const agoraIso = () => new Date().toISOString();
const dormir = ms => new Promise(ok => setTimeout(ok, ms));
let esperar = dormir;   // o teste troca por um que não espera
/** A mensagem é das últimas 24 h? (o messageTimestamp vem em segundos, às vezes como Long) */
const horaDe = m => {
  const t = m && m.messageTimestamp;
  const s = Number(t && typeof t.toNumber === 'function' ? t.toNumber() : t);
  return Number.isFinite(s) ? s * 1000 : NaN;
};
const recente = m => horaDe(m) > Date.now() - 24 * 3600000;

/** Os números de teste: os do código e os a mais das chaves (no banco: o repositório não leva número de cliente). */
function numerosDeTeste() {
  const lista = R.NUMEROS_DE_TESTE.slice();
  for (const n of chaves.numerosDeTeste) if (!lista.some(t => W.mesmoNumero(t, n))) lista.push(n);
  return lista;
}

/** A conversa guardada do número (na simulação, a da sessão). */
function lerAtendimento(numero) {
  if (simulacao.getStore()) return (simulacoes.get(numero) || {}).conversa || null;
  return atendimentos[numero] || null;
}
function gravarAtendimento(numero, conversa) {
  if (simulacao.getStore()) { simulacoes.set(numero, { conversa, em: Date.now() }); return; }
  // de quem são as falas guardadas (22/12/2026): core, semOutraEmpresa
  if (conversa.empresa) conversa.historicoDe = conversa.empresa.codigo;
  atendimentos[numero] = conversa;
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
}
/** A conversa do número com o que alguém da equipe escreveu nas falas que a IA lê (22/12/2026). */
function comFalaDaEquipe(numero, texto, mais) {
  const c = Object.assign({}, W.CONVERSA_NOVA, atendimentos[numero] || {}, mais);
  if (String(texto || '').trim()) c.historico = W.historicoCom(c.historico, W.falaDaEquipe(String(texto).trim()));
  return c;
}
/** O protocolo aberto fica na conversa do número (19/12/2026): daí o texto solto do cliente é de quem cuida dele (vale 3 dias). */
function guardarProtocolo(numero, protocolo) {
  if (simulacao.getStore()) return;
  const em = Date.now();   // abertoEm fica fixo; o `em` o receber renova (19/12/2026)
  gravarAtendimento(numero, Object.assign({}, W.CONVERSA_NOVA, atendimentos[numero] || {}, { protocolo: { numero: protocolo, em, abertoEm: em } }));
}
/** Na simulação: guarda o que seria mandado (com teto) e devolve true; fora dela, false. */
function naSimulacao(...saidas) {
  const sim = simulacao.getStore();
  if (!sim) return false;
  for (const x of saidas) if (sim.saidas.length < W.MAX_SAIDAS_DA_SIMULACAO) sim.saidas.push(x);
  return true;
}

/** Um envio de cada vez (a fila do vigia, o menu e os documentos do autoatendimento), para o freio valer para todos. */
function emOrdem(fn) {
  const r = corrente.then(fn);
  corrente = r.catch(() => {});
  return r;
}

/** O push aos admins (a chave Criar tarefa no Início manda, como o aviso de atendimento): só interno, nada vai ao cliente. */
async function avisarOsAdmins(a, tag = 'whatsapp') {
  if (!chaves.tarefaDaEquipe || !st || !st.avisos || !st.db) return;
  const uids = (await equipeDoNads()).filter(R.podeComandar).map(u => u.uid);
  if (uids.length) await st.avisos.enviarPara(uids, a.titulo, a.corpo, tag, 'https://nilma-nads.web.app/');   // tag própria: o push de atendimento não apaga este (19/12/2026)
}
/**
 * O chip que cai (19/12/2026): só depois de alguns minutos fora (a religação normal leva segundos; o timer morre ao reconectar),
 * push aos admins, no máximo 1 a cada 6 h; ao reconectar, um "voltou" se a queda foi avisada. A queda pedida (o botão de
 * desconectar) não avisa.
 */
let esperaDaQueda = null;
let ESPERA_DA_QUEDA_MS = 3 * 60000;
function avisarQuedaDoChip(antes, depois, pedida) {
  if (!st || simulacao.getStore() || antes === depois) return;
  if (depois === 'conectado' || pedida) { clearTimeout(esperaDaQueda); esperaDaQueda = null; }
  // 19/12/2026: também ao ligar (desligado → conectando/desconectado): a VM reiniciada com a sessão vencida fica fora sem aviso
  if ((antes === 'conectado' || antes === 'desligado') && depois !== 'conectado' && !pedida && !esperaDaQueda) {
    esperaDaQueda = setTimeout(() => {
      esperaDaQueda = null;
      const reg = lerJson(ARQUIVO_DO_CHIP);
      if (estado.situacao === 'conectado' || !W.podeAvisarQuedaDoChip(reg.avisadoEm, Date.now())) return;
      guardarJson(ARQUIVO_DO_CHIP, { avisadoEm: Date.now(), falta: true }, 'o aviso do chip');
      avisarOsAdmins(W.avisoDaQuedaDoChip(estado.motivo), 'whatsapp-chip').catch(err => st.log('whatsapp: não avisei a queda do chip -', err.message));
    }, ESPERA_DA_QUEDA_MS);
    if (esperaDaQueda.unref) esperaDaQueda.unref();
  } else if (depois === 'conectado') {
    const reg = lerJson(ARQUIVO_DO_CHIP);
    if (!reg.falta) return;
    guardarJson(ARQUIVO_DO_CHIP, { avisadoEm: reg.avisadoEm, falta: false }, 'o aviso do chip');
    avisarOsAdmins(W.avisoDoChipQueVoltou(), 'whatsapp-chip').catch(err => st.log('whatsapp: não avisei a volta do chip -', err.message));
  }
}

/**
 * O pedido que chega com o robô reiniciando ou religando espera a conexão voltar (28/12/2026: uma atualização derrubou a mensagem da
 * equipe a um cliente, 1 segundo antes de o WhatsApp conectar). A fila é uma só e atende um por vez: a espera conta do começo da
 * queda, e não de cada pedido, para uma queda longa não segurar os outros. Sem sessão, com QR ou desconectado, o erro sai na hora.
 */
let ESPERA_PARA_CONECTAR_MS = 60000;
let conectandoDesde = 0;
async function esperarAConexao() {
  const chegou = Date.now();
  const vindo = () => estado.situacao === 'conectando' || (estado.situacao === 'desligado' && !!st && temSessao());
  while (vindo() && Date.now() - (conectandoDesde || chegou) < ESPERA_PARA_CONECTAR_MS) await new Promise(r => setTimeout(r, Math.min(250, ESPERA_PARA_CONECTAR_MS / 4)));
}

function gravarEstado(novo, pedida = false) {
  const antes = estado.situacao;
  conectandoDesde = novo.situacao === 'conectando' ? conectandoDesde || Date.now() : 0;
  // o chip fica sabido mesmo depois de desconectar (21/12/2026): vai em cada mensagem guardada e no estado
  const chip = (novo.situacao === 'conectado' && String(novo.numero || '').replace(/\D/g, '')) || novo.chip || estado.chip || '';
  estado = Object.assign({}, novo, chip ? { chip } : {});
  if (!st) return;
  avisarQuedaDoChip(antes, estado.situacao, pedida);
  st.roboRef.set({ whatsapp: R.estadoParaOBanco(estado, Date.now(), { liberado: chaves.liberado, teste: numerosDeTeste() }) }, { merge: true }).catch(err => st.log('whatsapp: não gravei a situação:', err.message));
  if (st.painel) st.painel.modulo('whatsapp', 'WhatsApp', estado.situacao === 'conectado', estado.situacao === 'conectado' ? '' : estado.motivo || estado.situacao);
}

function lerEnvios() {
  try {
    const l = JSON.parse(fs.readFileSync(ARQUIVO_DOS_ENVIOS, 'utf8'));
    enviados = R.enviosQueContam(Array.isArray(l) ? l.filter(Number.isFinite) : [], Date.now());
    ultimoEnvio = enviados.length ? Math.max(...enviados) : 0;
  } catch (e) { enviados = []; }
}
function guardarEnvio(t) {
  enviados = R.enviosQueContam(enviados.concat(t), t);
  ultimoEnvio = t;
  try { fs.writeFileSync(ARQUIVO_DOS_ENVIOS, JSON.stringify(enviados)); } catch (e) { st.log('whatsapp: não guardei o envio no disco:', e.message); }
}
// as respostas a quem escreveu (27/11/2026, "faz a opção 2"): o freio próprio, maior (100 por hora, 500 por dia)
function lerRespostasEnviadas() {
  try {
    const l = JSON.parse(fs.readFileSync(ARQUIVO_DAS_RESPOSTAS, 'utf8'));
    respostasEnviadas = R.enviosQueContam(Array.isArray(l) ? l.filter(Number.isFinite) : [], Date.now());
  } catch (e) { respostasEnviadas = []; }
}
function guardarRespostaEnviada(t) {
  respostasEnviadas = R.enviosQueContam(respostasEnviadas.concat(t), t);
  ultimoEnvio = t;
  try { fs.writeFileSync(ARQUIVO_DAS_RESPOSTAS, JSON.stringify(respostasEnviadas)); } catch (e) { st.log('whatsapp: não guardei a resposta no disco:', e.message); }
}

function lerRastreio() {
  try { rastreio = R.rastreioQueConta(JSON.parse(fs.readFileSync(ARQUIVO_DO_RASTREIO, 'utf8')), Date.now()); } catch (e) { rastreio = {}; }
}
function guardarRastreio() {
  rastreio = R.rastreioQueConta(rastreio, Date.now());
  try { fs.writeFileSync(ARQUIVO_DO_RASTREIO, JSON.stringify(rastreio)); } catch (e) { st.log('whatsapp: não guardei o rastreio no disco:', e.message); }
}
/** Um tique da Baileys (messages.update): entregue ou lida, grava no pedido da fila (sem ler nada do banco). */
/** as mensagens das conversas que esperam o tique: id da mensagem → a conversa (na memória; o reinício esquece) */
const tiquesDasConversas = new Map();
function esperarTique(wid, ref) {
  if (!wid) return;
  tiquesDasConversas.set(wid, ref);
  if (tiquesDasConversas.size > 2000) tiquesDasConversas.delete(tiquesDasConversas.keys().next().value);
}
function tiqueNaConversa(wid, status) {
  const ref = tiquesDasConversas.get(wid);
  if (!ref || !(status >= 3)) return;
  const tique = status >= 4 ? 'lida' : 'entregue';
  if (tique === 'lida') tiquesDasConversas.delete(wid);
  filaDaConversa = filaDaConversa.then(async () => {
    const mensagens = ((await ref.get()).data() || {}).mensagens || [];
    const m = mensagens.find(x => x.wid === wid);
    if (!m || m.tique === tique || m.tique === 'lida') return;
    m.tique = tique;
    m[tique === 'lida' ? 'lidaEm' : 'entregueEm'] = agoraIso();
    await ref.update({ mensagens });
  }).catch(err => { if (st) st.log('whatsapp: não gravei o tique na conversa:', err.message); });
}

function marcarEntrega(key, update) {
  const id = key && key.id;
  if (id && update) tiqueNaConversa(id, Number(update.status));
  const r = id && rastreio[id];
  if (!r || !update || update.status == null) return;
  const novo = R.marcasDaEntrega(r, update.status, agoraIso());
  if (!novo) return;
  Object.assign(r, novo);
  guardarRastreio();
  st.db.doc(r.caminho).set(novo, { merge: true }).catch(err => st.log('whatsapp: não gravei o tique:', err.message));
}

function lerJson(arquivo) {
  try { const j = JSON.parse(fs.readFileSync(arquivo, 'utf8')); return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; }
}
function guardarJson(arquivo, dados, oque) {
  try { fs.writeFileSync(arquivo, JSON.stringify(dados)); } catch (e) { if (st) st.log('whatsapp: não guardei ' + oque + ' no disco:', e.message); }
}
/** Só as conversas dos últimos 7 dias (o resto não recebe mais resposta). */
function conversasQueContam(c, agora) {
  const fica = {};
  for (const [n, x] of Object.entries(c || {})) if (x && typeof x.caminho === 'string' && agora - (Number(x.em) || 0) < W.RESPOSTA_VALE_MS) fica[n] = x;
  return fica;
}
/** O robô mandou o pedido `caminho` para `numero`: a próxima resposta deste número vai para ele. */
function registrarConversa(numero, caminho) {
  conversas = conversasQueContam(conversas, Date.now());
  conversas[numero] = { caminho, em: Date.now(), n: 0 };
  guardarJson(ARQUIVO_DAS_CONVERSAS, conversas, 'as conversas');
}
/** quando o robô mandou o último pedido a este número (0 = nunca, nos últimos 7 dias) */
function ultimoPedidoPara(numero) {
  let em = 0;
  for (const [n, c] of Object.entries(conversas)) if (W.mesmoNumero(n, numero) && c.em > em) em = c.em;
  return em;
}

const temSessao = () => fs.existsSync(path.join(PASTA_DA_SESSAO, 'creds.json'));
function apagarSessao() {
  try { fs.rmSync(PASTA_DA_SESSAO, { recursive: true, force: true }); } catch (e) { st.log('whatsapp: não apaguei a sessão:', e.message); }
}

/** O registro da Baileys, quieto: só avisos e erros vão para o log do robô. */
function registro() {
  const nada = () => {};
  // como o pino: (objeto, frase) ou só (frase)
  const frase = (o, m) => {
    if (m) return String(m);
    if (typeof o === 'string') return o;
    const e = o && (o.err || o.error);
    const t = (o && o.msg) || (e && e.message) || '';
    if (t) return String(t);
    try { return JSON.stringify(o).slice(0, 200); } catch (x) { return ''; }
  };
  const r = {
    level: 'warn',
    child: () => r,
    trace: nada, debug: nada, info: nada,
    warn: (o, m) => st.log('whatsapp (aviso):', frase(o, m)),
    error: (o, m) => st.log('whatsapp (erro):', frase(o, m)),
    fatal: (o, m) => st.log('whatsapp (fatal):', frase(o, m)),
  };
  return r;
}

function pararSocket() {
  clearTimeout(religar); religar = null;
  clearInterval(renovar); renovar = null;
  if (sock) {
    encerrando = true;
    try { sock.ev.removeAllListeners(); } catch (e) { /* segue */ }
    try { sock.end(undefined); } catch (e) { /* segue */ }
    sock = null;
    encerrando = false;
  }
}

async function conectar(pedirQr) {
  const minha = ++geracao;
  pararSocket();
  comQr = !!pedirQr;
  qrs = 0;
  if (!baileys) baileys = await import('baileys');
  const makeWASocket = baileys.default && typeof baileys.default === 'function' ? baileys.default : baileys.makeWASocket;
  const { state, saveCreds } = await baileys.useMultiFileAuthState(PASTA_DA_SESSAO);
  let version;
  try { version = (await baileys.fetchLatestBaileysVersion()).version; } catch (e) { /* usa a que veio com a biblioteca */ }
  // (18/12/2026) outro conectar (o QR pedido pelo admin) começou enquanto este esperava: ele vale, este para aqui
  if (minha !== geracao) return;
  pararSocket();
  gravarEstado({ situacao: 'conectando', motivo: '' });
  const s = makeWASocket(Object.assign({
    auth: state,
    logger: registro(),
    // como um navegador conhecido (17/11/2026): com o nome "nads" o QR saía como "outro cliente" e o celular não
    // conectava; no celular aparece "Chrome (Ubuntu)" em Aparelhos conectados
    browser: baileys.Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,          // o celular continua recebendo as notificações
    // o histórico completo (18/12/2026, "resincroniza o whatsapp"): com só o recente, a releitura do QR do número do
    // escritório trouxe 1 mensagem e as conversas de 14/12 a 18/12 ficaram só no celular. A Baileys recusa a leva FULL
    // por padrão: aceita aqui; o trazerHistorico guarda só os últimos DIAS_DO_HISTORICO
    syncFullHistory: true,
    shouldSyncHistoryMessage: () => true,
    generateHighQualityLinkPreview: false,
  }, version ? { version } : {}));
  sock = s;
  // só o socket de agora grava a sessão (18/12/2026): um que sobrou não mistura as credenciais velhas na pasta
  s.ev.on('creds.update', (...a) => { if (sock === s) saveCreds(...a); });
  s.ev.on('messages.update', lista => {
    if (sock !== s) return;
    for (const u of lista || []) { try { marcarEntrega(u.key, u.update); } catch (e) { /* um tique a menos */ } }
  });
  // o que chega no chip (27/11/2026): a resposta ao pedido e o autoatendimento, só com as chaves ligadas
  // as conversas que já estavam no celular (08/12/2026): chegam uma vez, quando o QR code é lido
  s.ev.on('messaging-history.set', h => {
    if (sock !== s || !h) return;
    trazerHistorico(h).catch(err => st.log('whatsapp: não trouxe as conversas antigas:', err.message));
  });
  s.ev.on('messages.upsert', ev => {
    if (sock !== s || !ev || !['notify', 'append'].includes(ev.type)) return;
    // o que chegou com o robô fora vem como 'append' (18/12/2026): só o das últimas 24 h; a repetida o jaTratada tira. O fromMe
    // de antes desta conexão abrir saiu pelo celular com o robô fora (só guarda); o de depois é o eco do próprio robô (fora)
    const tudo = ev.type === 'notify' ? ev.messages || [] : (ev.messages || []).filter(m => m && m.key && recente(m));
    const doCelular = ev.type === 'notify' ? [] : tudo.filter(m => m.key.fromMe && (!abertaEm || horaDe(m) < abertaEm - 10000));
    const lista = ev.type === 'notify' ? tudo : tudo.filter(m => !m.key.fromMe);
    for (const m of lista) aplicarEvento(m).catch(err => st.log('whatsapp: não apliquei a reação ou a edição:', err.message));
    for (const m of lista) guardarDoGrupo(m).catch(err => st.log('whatsapp: não guardei a mensagem do grupo:', err.message));
    for (const m of lista) if (m && m.key && m.key.fromMe) guardarDoCelular(m).catch(err => st.log('whatsapp: não guardei o que saiu pelo celular:', err.message));
    for (const m of doCelular) guardarDoCelular(m).catch(err => st.log('whatsapp: não guardei o que saiu pelo celular:', err.message));
    for (const m of lista) {
      // a pessoa já respondeu pelo celular (fromMe do mesmo chat, depois dela): a do cliente só entra na conversa, sem autoatendimento
      if (ev.type !== 'notify' && doCelular.some(c => c.key.remoteJid === m.key.remoteJid && horaDe(c) > horaDe(m))) {
        const r = W.lerMensagemRecebida(m);
        if (r && st && chaves.conversas && !jaTratada(r.id)) guardarNaConversa(r, Date.now(), m).catch(err => st.log('whatsapp: não guardei na conversa:', err.message));
        continue;
      }
      receber(m).catch(err => st.log('whatsapp: não tratei a mensagem que chegou:', err.message));
    }
  });
  s.ev.on('connection.update', u => {
    if (sock !== s) return;
    if (u.qr) {
      if (!comQr) {
        // a sessão do disco não vale mais: não fica pedindo QR sozinho (alguém precisa estar com o celular na mão)
        pararSocket();
        apagarSessao();
        gravarEstado({ situacao: 'desconectado', motivo: 'a conexão foi perdida: peça o QR code de novo na Central dos robôs' });
        return;
      }
      qrs++;
      if (qrs > MAX_QRS) {
        pararSocket();
        apagarSessao();
        gravarEstado({ situacao: 'desconectado', motivo: 'o QR code venceu sem ser lido: peça de novo' });
        return;
      }
      gravarEstado({ situacao: 'aguardando-qr', qr: u.qr, motivo: '' });
    }
    if (u.connection === 'open') {
      abertaEm = Date.now();
      comQr = false;
      const id = String((s.user && s.user.id) || '');
      gravarEstado({ situacao: 'conectado', numero: id.split(':')[0].split('@')[0], nome: (s.user && (s.user.name || s.user.verifiedName)) || '', desde: agoraIso(), motivo: '' });
      st.log('whatsapp: conectado', R.numeroFormatado(estado.numero));
      setTimeout(() => { if (sock === s) fotosQueFaltam().catch(err => st.log('whatsapp: não olhei as fotos:', err.message)); }, 90000).unref();
      clearInterval(renovar);
      renovar = setInterval(() => { if (estado.situacao === 'conectado') gravarEstado(estado); }, RENOVAR_A_CADA_MS);
    }
    if (u.connection === 'close') {
      if (encerrando) return;
      const codigo = u.lastDisconnect && u.lastDisconnect.error && u.lastDisconnect.error.output && u.lastDisconnect.error.output.statusCode;
      clearInterval(renovar); renovar = null;
      sock = null;
      if (abertaEm && Date.now() - abertaEm >= ABERTA_POR_MS) tentativas = 0;
      abertaEm = 0;
      // outra máquina abriu esta sessão (440) ou o número foi barrado (403), 18/12/2026: religar sozinho só faz as duas se
      // derrubarem sem fim. Para e avisa o admin; no 440 a sessão fica no disco (vale de novo quando a outra sair)
      if (codigo === baileys.DisconnectReason.connectionReplaced || codigo === baileys.DisconnectReason.forbidden) {
        const motivo = codigo === baileys.DisconnectReason.forbidden
          ? 'o WhatsApp barrou este número (403): veja o chip no celular antes de pedir o QR code de novo'
          : 'outra máquina abriu esta mesma sessão do WhatsApp (440): desligue a outra e reinicie o robô, ou peça o QR code de novo';
        gravarEstado({ situacao: 'desconectado', motivo });
        st.log('whatsapp: parei de religar -', motivo);
        return;
      }
      if (codigo === baileys.DisconnectReason.loggedOut) {
        apagarSessao();
        gravarEstado({ situacao: 'desconectado', motivo: 'o celular desconectou o robô (ou o número foi bloqueado): peça o QR code de novo' });
        st.log('whatsapp: desconectado pelo celular');
        return;
      }
      if (codigo === baileys.DisconnectReason.restartRequired) { conectar(comQr).catch(err => falhou(err)); return; }
      const espera = ESPERAS_PARA_RELIGAR[Math.min(tentativas, ESPERAS_PARA_RELIGAR.length - 1)];
      tentativas++;
      gravarEstado({ situacao: 'conectando', motivo: 'a conexão caiu (' + (codigo || 'sem código') + '); tentando de novo' });
      religar = setTimeout(() => { conectar(comQr).catch(err => falhou(err)); }, espera);
    }
  });
}

function falhou(err) {
  st.log('whatsapp: não conectou:', err.message);
  gravarEstado({ situacao: 'desconectado', motivo: 'não conectou: ' + err.message });
}

/**
 * A libsignal (a criptografia dentro da Baileys) escreve no console as chaves da conversa ("Closing session: SessionEntry
 * {...}"), e o console do robô vai para o registro da máquina. 27/11/2026: essas linhas são engolidas (a regra é do core,
 * linhaComChaves); o resto passa igual. Uma vez só.
 */
let consoleFiltrado = false;
function filtrarConsole() {
  if (consoleFiltrado) return;
  consoleFiltrado = true;
  for (const nivel of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[nivel].bind(console);
    console[nivel] = (...args) => { if (!W.linhaComChaves(args[0])) original(...args); };
  }
}

/** Liga junto com o vigia (só na nuvem). Com sessão no disco, reconecta; sem, espera o QR ser pedido. */
function iniciarWhatsapp({ db, log, roboRef, painel, avisos }) {
  st = { db, log, roboRef, painel, avisos: avisos || null };
  filtrarConsole();
  lerEnvios();
  lerRespostasEnviadas();
  lerRastreio();
  conversas = conversasQueContam(lerJson(ARQUIVO_DAS_CONVERSAS), Date.now());
  atendimentos = lerJson(ARQUIVO_DO_ATENDIMENTO);
  apresentadas = lerJson(ARQUIVO_DAS_APRESENTADAS);
  esperasDoAceite = lerJson(ARQUIVO_DAS_ESPERAS);
  clearInterval(relogioDasEsperas);
  relogioDasEsperas = setInterval(() => { rodarEsperas(Date.now()).catch(err => log('whatsapp: a espera do cliente falhou:', err.message)); }, OLHA_A_ESPERA_MS);
  // os avisos do dia (guia vencendo, certificado, boleto vencido): confere de meia em meia hora, roda uma vez depois das 9h
  clearInterval(relogioDosAvisos);
  // (28/11/2026) no mesmo relógio: a nota das tarefas concluídas e o resumo das 18h
  relogioDosAvisos = setInterval(() => {
    rodarAvisos(Date.now()).catch(err => log('whatsapp: os avisos do dia falharam:', err.message));
    rodarAvaliacoes(Date.now()).catch(err => log('whatsapp: a pesquisa de satisfação falhou:', err.message));
    rodarResumo(Date.now()).catch(err => log('whatsapp: o resumo do dia falhou:', err.message));
    // o protocolo sem resposta do cliente há 3 dias úteis se encerra sozinho (10/12/2026; úteis desde 21/12/2026)
    rodarEncerramentos(Date.now()).catch(err => log('whatsapp: o encerramento dos protocolos falhou:', err.message));
  }, 30 * 60000);
  // a resposta das tarefas concluídas volta ao cliente (30/11/2026): mais perto do concluir que os avisos
  clearInterval(relogioDasRespostas);
  relogioDasRespostas = setInterval(() => {
    rodarRespostasDasTarefas(Date.now()).catch(err => log('whatsapp: a resposta das tarefas falhou:', err.message));
  }, 3 * 60000);
  // as chaves (27/11/2026): só este documento, escutado (uma leitura por mudança)
  pararChaves = db.collection('config').doc('whatsapp').onSnapshot(s => {
    const antes = JSON.stringify([chaves.liberado, chaves.numerosDeTeste]);
    chaves = W.lerChaves(s.exists ? s.data() : null);
    chavesLidas = true;
    consultoria = W.lerConsultoria(s.exists ? s.data().consultoria : null);
    const ligadas = W.CHAVES_DO_WHATSAPP.filter(c => chaves[c.chave]).map(c => c.rotulo);
    log('whatsapp: chaves ' + (ligadas.length ? ligadas.join(', ') : 'todas desligadas'));
    if (antes !== JSON.stringify([chaves.liberado, chaves.numerosDeTeste])) gravarEstado(estado);
    zerarONumero(s.exists ? s.data().zerar : null).catch(err => log('whatsapp: não zerei o número:', err.message));
  }, err => log('whatsapp: não li as chaves (ficam como estavam):', err.message));
  if (pararAjustes) { try { pararAjustes(); } catch (e) { /* segue */ } }
  pararAjustes = db.collection('config').doc(W.DOC_DOS_AJUSTES).onSnapshot(s => {
    ajustes = W.lerAjustes(s.exists ? s.data() : null);
    log('whatsapp: ajustes da Sona - ' + (Object.keys(ajustes.quem).length || 'nenhum') + ' caminho(s) com escolha; chama de novo em ' + ajustes.chamarDeNovoMin + ' min e pergunta em ' + ajustes.perguntarMin);
  }, err => log('whatsapp: não li os ajustes da Sona (ficam os de antes):', err.message));
  if (pararSaber) { try { pararSaber(); } catch (e) { /* segue */ } }
  pararSaber = db.collection('config').doc(W.DOC_DO_SABER).onSnapshot(s => {
    saber = W.lerSaber(s.exists ? s.data() : null);
    log('whatsapp: base de conhecimento com ' + saber.filter(i => i.aprovado).length + ' item(ns) aprovado(s)');
  }, err => log('whatsapp: não li a base de conhecimento (fica a de antes):', err.message));
  almocoSozinho = true;
  if (pararStatus) { try { pararStatus(); } catch (e) { /* segue */ } }
  pararStatus = db.collection('nadsStatus').onSnapshot(s => { statusDaEquipe = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); },
    err => log('whatsapp: não li o status da equipe (fica o de antes):', err.message));
  lerALegislacao();
  clearInterval(relogioDaLegislacao);
  relogioDaLegislacao = setInterval(() => { lerALegislacao(); }, LEGISLACAO_VALE_MS);
  pararContatos = db.collection('solicitacoesEmail').where('tipo', '==', W.TIPO_DO_CONTATO).onSnapshot(s => trocarContatos(new Map(s.docs.map(d => [d.id, W.lerContato(d.data())]))),
    err => log('whatsapp: não li os contatos:', err.message));
  if (temSessao()) conectar(false).catch(falhou);
  else gravarEstado({ situacao: 'desconectado', motivo: 'ainda não conectado: peça o QR code na Central dos robôs' });
}

/** Desliga com o vigia, sem desconectar o celular (a sessão fica no disco para a próxima vez). */
function pararWhatsapp() {
  if (pararContatos) { try { pararContatos(); } catch (e) { /* segue */ } pararContatos = null; }
  if (pararChaves) { try { pararChaves(); } catch (e) { /* segue */ } pararChaves = null; }
  if (pararSaber) { try { pararSaber(); } catch (e) { /* segue */ } pararSaber = null; }
  if (pararAjustes) { try { pararAjustes(); } catch (e) { /* segue */ } pararAjustes = null; }
  if (pararStatus) { try { pararStatus(); } catch (e) { /* segue */ } pararStatus = null; }
  clearInterval(relogioDaLegislacao); relogioDaLegislacao = null;
  clearInterval(relogioDosAvisos); relogioDosAvisos = null;
  clearInterval(relogioDasRespostas); relogioDasRespostas = null;
  clearInterval(relogioDasEsperas); relogioDasEsperas = null;
  pararSocket();
}

function naoLigado() {
  return new Error('o WhatsApp só roda no robô da nuvem, e ele não ligou aqui');
}

// o nome só na primeira das mensagens seguidas (22/12/2026, o dono: "quando for mensagem seguida nao precisava do nome nao?"):
// conversa → o último nome que saiu e quando. O Vitor, no mesmo dia: "o nome da Sona só na primeira" (o cliente
// falar só traz de volta o nome de uma pessoa da equipe). Outra pessoa escreveu, saiu algo pelo celular ou passaram 10 min sem mensagem: o nome volta. Fica na memória: com o robô reiniciado, a primeira sai com o nome.
// 23/12/2026, o Vitor: "o nome Sona seria só na primeira mensagem, no primeiro contato, pode remover depois, pois se for o atendente, fica o nome":
// acima vale para as pessoas; a Sona se apresenta uma vez por conversa e nunca mais (apresentadas, no arquivo), só o Reiniciar do teste volta
const ultimoNome = new Map();
const NOME_VALE_MS = 10 * 60000;
const esquecerONome = numero => ultimoNome.delete(W.idDaConversa(String(numero)));

/**
 * Manda uma mensagem (texto ou arquivo) para o número, com o freio do dia, o intervalo sorteado e a procura do número com e
 * sem o 9. Quem chama já está em emOrdem. Devolve o id da mensagem. `responder`: é a resposta do autoatendimento a quem
 * acabou de escrever (27/11/2026): espera de 3 a 8 s, não de 20 a 60.
 */
/** o texto sem o nome "NADS (...)" da frente (na conversa guardada ele só ocupa espaço) */
const semONome = t => (t.startsWith(W.comCabecalho("x").slice(0, -1)) ? t.slice(W.comCabecalho("x").length - 1) : t).trim();

async function enviar(numero, conteudo, responder, quem) {
  // a fala da Sona sem o ponto no fim (23/12/2026, o Vitor); a da equipe vai como a pessoa escreveu
  // o código do Pix vai cru: sem tirar ponto, sem o nome na frente, só ele na mensagem (28/12/2026)
  const cru = !!(quem && quem.cru);
  if (responder && !cru && !(quem && quem.comNome) && typeof conteudo.text === 'string') conteudo = Object.assign({}, conteudo, { text: W.semPontoFinal(conteudo.text) });
  if (naSimulacao(...W.saidaDoConteudo(conteudo))) return 'simulacao';
  if (estado.situacao !== 'conectado' || !sock) throw new Error('o WhatsApp do robô não está conectado (' + (estado.motivo || estado.situacao) + ')');
  // o freio: o que o escritório manda sozinho, 30 por hora e 150 por dia; a resposta a quem escreveu, 100 e 500 (27/11/2026)
  const freio = responder ? W.motivoDoFreioDaResposta(respostasEnviadas, Date.now()) : R.motivoDoFreio(enviados, Date.now());
  if (freio) throw new Error(freio);
  // a enquete colada no texto que acabou de sair (21/12/2026, o dono: "demora muito para enviar a 2ª mensagem") vai logo em
  // seguida, sem o intervalo sorteado nem o "digitando…": para o cliente, é a mesma resposta
  const colada = !!(quem && quem.colada);
  const espera = colada || (quem && quem.seguida) ? 0 : (responder ? W.esperaParaResponder : R.esperaAntesDeMandar)(ultimoEnvio, Date.now(), Math.random());
  // a pausa longa no meio do lote (30/11/2026, o anti-ban: "coloque pausas"): uns 8 a 12 envios seguidos, de 3 a 8 min
  const longa = responder || colada ? 0 : W.pausaDoLote(enviados, Date.now(), [Math.random(), Math.random()]);
  if (espera || longa) await esperar(Math.max(espera, longa));
  if (!sock || estado.situacao !== 'conectado') throw new Error('o WhatsApp desconectou antes de mandar');
  const achado = quem && quem.jid ? { jid: quem.jid } : await acharNoWhatsapp(numero);
  if (achado === undefined) throw new Error('não consegui consultar o WhatsApp de ' + R.numeroFormatado(numero) + ' agora: tente de novo');
  if (!achado) throw new Error(R.numeroFormatado(numero) + ' não tem WhatsApp');
  // o "digitando…" antes de mandar (30/11/2026): pelo tamanho do texto, como quem escreve; na resposta, no máximo 4 s
  // a enquete não é digitada (23/12/2026, o Vitor: "quando for mensagem digitada, tirando as enquetes")
  if (!colada && !cru) await digitando(numero, achado.jid, String(conteudo.text || conteudo.caption || (conteudo.poll && conteudo.poll.name) || ''), responder);
  // toda mensagem com o nome "Sona" na frente (27/11/2026): o texto e a legenda do
  // primeiro arquivo; o arquivo sozinho (sem legenda) vai como está
  const comNome = Object.assign({}, conteudo, quem && quem.encaminhada ? { contextInfo: { isForwarded: true, forwardingScore: 1 } } : {});
  // a resposta da pessoa, pela conversa do nads, sai com o nome dela (08/12/2026)
  const titulo = t => (quem && quem.comNome ? W.comNomeDaPessoa(t, quem.por, quem.setor || '') : W.comCabecalho(t));
  const nome = titulo('x'), chaveDoNome = W.idDaConversa(String(numero)), antes = ultimoNome.get(chaveDoNome);
  const daSona = !(quem && quem.comNome);
  const seguida = daSona ? !!apresentadas[chaveDoNome] : !!antes && antes.nome === nome && Date.now() - antes.em < NOME_VALE_MS;
  const comONome = t => (cru ? t : !seguida ? titulo(t) : quem && quem.comNome ? t.trim() : semONome(t));
  const temNome = !!((typeof comNome.text === 'string' && comNome.text.trim()) || (typeof comNome.caption === 'string' && comNome.caption.trim()));
  if (typeof comNome.text === 'string') comNome.text = comONome(comNome.text);
  if (typeof comNome.caption === 'string' && comNome.caption.trim()) comNome.caption = comONome(comNome.caption);
  const msg = await (quem && quem.citada ? sock.sendMessage(achado.jid, comNome, { quoted: quem.citada }) : sock.sendMessage(achado.jid, comNome));
  if (temNome && !cru) ultimoNome.set(chaveDoNome, { nome, em: Date.now() });
  if (temNome && !cru && daSona && !apresentadas[chaveDoNome]) { apresentadas[chaveDoNome] = agoraIso(); guardarJson(ARQUIVO_DAS_APRESENTADAS, apresentadas, 'a quem a Sona se apresentou'); }
  if (responder) { guardarRespostaEnviada(Date.now()); contar({ tipo: 'resposta' }); } else guardarEnvio(Date.now());
  // na conversa do número (chave conversas): o que o robô (ou a equipe, pela tela) mandou
  if (chaves.conversas) {
    const t = comNome.text || comNome.caption || (comNome.audio ? '(áudio)' : '') || (comNome.video ? '(vídeo)' : '') || (quem && quem.especial ? W.textoDoEspecial(quem.especial) : '') || (comNome.fileName ? '(arquivo ' + comNome.fileName + ')' : '');
    // o arquivo da equipe aparece pelo nome, com a legenda embaixo
    const dito = quem && quem.comNome ? String(conteudo.text || conteudo.caption || '').trim() : semONome(String(t));
    const naTela = cru ? '(o código do Pix)' : comNome.audio ? '🎤 Áudio' : quem && quem.especial ? W.textoDoEspecial(quem.especial) : quem && quem.arquivo ? '📎 ' + quem.arquivo + (dito && dito !== quem.arquivo ? '\n' + dito : '') : dito;
    const midia = W.midiaDaMensagem(msg);
    const wid = (msg && msg.key && msg.key.id) || '';
    if (t) registrarNaConversa(numero, { de: quem && quem.de === 'equipe' ? 'equipe' : 'robo', texto: naTela, em: agoraIso(), ...(quem && quem.ia ? { ia: true } : {}), ...(seguida && temNome && quem && quem.comNome ? { semNome: true } : {}), ...(wid ? { wid } : {}), ...(midia ? { midia } : {}), ...(quem && quem.especial ? { especial: quem.especial } : {}), ...(quem && quem.encaminhada ? { encaminhada: true } : {}), ...(quem && quem.cita ? { cita: quem.cita } : {}), ...(quem && quem.por ? { por: quem.por } : {}), ...(quem && quem.de === 'equipe' && quem.uid ? { uid: quem.uid } : {}) }, quem && quem.empresa, quem && quem.uid, quem && quem.nome);
  }
  return (msg && msg.key && msg.key.id) || '';
}

/** O "digitando…" no WhatsApp do cliente antes da mensagem (sem socket que saiba, nada; nunca derruba o envio). */
async function digitando(numero, jid, texto, responder) {
  if (!sock || typeof sock.sendPresenceUpdate !== 'function') return;
  try {
    const ms = W.tempoDigitando(texto, Math.random());
    digitouPara.delete(numero);
    await sock.sendPresenceUpdate('composing', jid);
    await esperar(responder ? Math.min(ms, 4000) : ms);
    if (digitandoPara.has(numero)) digitouPara.add(numero);
    await sock.sendPresenceUpdate('paused', jid);
  } catch (e) { /* segue: é só a aparência */ }
}

/**
 * O "digitando…" enquanto a Sona prepara a resposta (22/12/2026, o dono: "coloca um tipo simulador de digitação pra pessoa ter
 * o feedback"). O de cima só aparece nos últimos segundos, com a resposta já pronta; a IA leva de 10 a 40 s, e nesse tempo o
 * cliente não via nada. Aqui o robô fica "online", manda o "digitando…" e repete a cada 8 s (o WhatsApp apaga sozinho depois de
 * uns 10 s) até `fazer` terminar; no fim, "parou" e "offline" de novo (online direto, o celular do chip para de notificar).
 * Na simulação, sem socket ou sem saber o endereço de quem escreveu, só faz. Nunca derruba a resposta.
 */
const DIGITANDO_DE_NOVO_MS = 8000;
const enderecoDeQuemEscreveu = new Map();
const MAX_ENDERECOS = 500;
function lembrarEndereco(numero, jid) {
  if (!jid) return;
  enderecoDeQuemEscreveu.delete(numero);
  enderecoDeQuemEscreveu.set(numero, jid);
  while (enderecoDeQuemEscreveu.size > MAX_ENDERECOS) enderecoDeQuemEscreveu.delete(enderecoDeQuemEscreveu.keys().next().value);
}
/** já mandou uma mensagem nesta resposta: o "digitando…" não volta sozinho por cima da enquete */
const digitouPara = new Set();
const digitandoPara = new Set();   // já está digitando para este número: o de dentro só faz
async function comDigitando(numero, fazer) {
  const jid = enderecoDeQuemEscreveu.get(numero);
  if (digitandoPara.has(numero) || simulacao.getStore() || !jid || !sock || typeof sock.sendPresenceUpdate !== 'function') return fazer();
  const avisa = (tipo, para) => { try { return Promise.resolve(sock && sock.sendPresenceUpdate(tipo, para)).catch(() => {}); } catch (e) { return Promise.resolve(); } };
  digitandoPara.add(numero);
  await avisa('available');
  await avisa('composing', jid);
  const repete = setInterval(() => { if (!digitouPara.has(numero)) void avisa('composing', jid); }, DIGITANDO_DE_NOVO_MS);
  if (repete.unref) repete.unref();
  try { return await fazer(); } finally {
    digitandoPara.delete(numero);
    digitouPara.delete(numero);
    clearInterval(repete);
    await avisa('paused', jid);
    await avisa('unavailable');
  }
}

/** O boleto do lote de Boletos que vai junto (27/11/2026): só o já disparado e do mesmo cliente do pedido (`cliente`: o cadastroDoPedido). */
async function anexoDoBoleto(p, cliente) {
  const ref = st.db.collection('financeiroBoletos').doc(String(p.boleto));
  const s = await ref.get();
  const b = s.exists ? s.data() : null;
  if (!b) throw new Error('o boleto do pedido não existe mais');
  // só pelo WhatsApp (17/12/2026), o pedido entra na fila com o boleto ainda 'enviando' (o robô grava 'enviado' logo depois)
  if (!b.envio || !['enviado', 'enviando'].includes(b.envio.status)) throw new Error('o boleto ainda não foi enviado');
  const contrato = (await st.db.collection('financeiroHonorarios').doc(String(b.contratoId || '-')).get()).data();
  // o contrato criado pela tela não tem o clienteId (30/12/2026): vale o código, o mesmo do cliente do pedido
  const codigo = Number(contrato && contrato.codigo) || 0;
  const doCliente = !!contrato && (contrato.clienteId ? String(contrato.clienteId) === String(p.clienteId || '') : codigo > 0 && codigo === Number(cliente && cliente.codigoOrigem));
  if (!doCliente) throw new Error('o boleto não é do cliente do pedido');
  const buffer = await require('./lote-dp').bufferDoArquivo(ref, b);
  const quem = String(contrato.nome || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { nome: 'Boleto de honorários' + (quem ? ' - ' + quem : '') + '.pdf', mime: 'application/pdf', buffer };
}

/**
 * Contra o que conferir o número do pedido com a trava aberta: o cliente do Entregas (clienteId: guias, boleto, Pedir
 * extratos) ou o ticket do Mandei (o WhatsApp do ticket). null = não achou.
 */
async function cadastroDoPedido(p) {
  if (p.origem === 'mandei' && p.ticket) {
    const t = (await st.db.collection('tickets').doc(String(p.ticket)).get()).data();
    return t && t.para ? { telefone: t.para.whatsapp || '' } : null;
  }
  // a conversa nova do módulo WhatsApp vem com o código da empresa (08/12/2026)
  if (!p.clienteId && p.origem === 'conversa' && p.codigo) {
    let achado = null;
    (await require('./clientes-cache').clientesAtivos(st.db)).forEach(d => { const c = d.data() || {}; if (!achado && String(c.codigoOrigem || '').trim() === String(p.codigo)) achado = Object.assign({ id: d.id }, c); });
    return achado;
  }
  // o boleto de quem só está no Cadastro do nads, sem cliente no Entregas (30/12/2026): o WhatsApp de Empresas › Contato
  if (!p.clienteId && p.origem === 'boleto' && p.codigo) {
    const w = await telefoneDoCliente(st.db, null, p.codigo);
    return w ? { codigoOrigem: String(p.codigo), whatsappDoContato: w } : null;
  }
  if (!p.clienteId) return null;
  const snap = await st.db.collection('clientes').doc(String(p.clienteId)).get();
  if (!snap.exists) return null;
  const c = snap.data() || {};
  // o WhatsApp de Empresas › Contato também é do cadastro (09/12/2026, a RDS: o pedido ia para ele e a trava recusava)
  const w = await telefoneDoCliente(st.db, null, p.codigo || c.codigoOrigem).catch(() => '');
  return w ? Object.assign({}, c, { whatsappDoContato: w }) : c;
}

/** Só o cliente de verdade: nem o celular de teste (mesmo com a trava aberta), nem o do escritório, nem com a trava fechada. */
const podeIrParaAArea = numero => chaves.liberado && !W.ehGrupo(String(numero)) && !numerosDeTeste().some(t => W.mesmoNumero(t, numero)) && !ehOEscritorio(numero);

/**
 * A empresa do número é certa? A única dele, ou a que ele escolheu (no menu ou escrevendo o nome) há menos de um dia. A
 * `empresa` da conversa não basta: sem escolha, o robô às vezes fica com a primeira da lista.
 */
function empresaEhCerta(numero, codigo, empresas) {
  if (!empresas.some(x => x.codigo === codigo)) return false;
  const c = (lerAtendimento(numero) || {}).empresaCerta;
  return empresas.length === 1 || (!!c && c.codigo === codigo && Date.now() - Number(c.em || 0) < 864e5);
}

/** A conversa passa para a empresa que o cliente escreveu: outra empresa, sem as falas nem o pedido guardado da primeira. */
function comEmpresaDita(guardada, dita, agora) {
  const antes = guardada && ((guardada.empresa && guardada.empresa.codigo) || guardada.historicoDe);
  const outra = !!antes && antes !== dita.codigo;
  const conversa = Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { etapa: 'menu', empresa: dita, empresas: [], empresaCerta: { codigo: dita.codigo, em: agora } }, outra ? { historico: [], iaEm: 0 } : {});
  delete conversa.pendente;
  if (outra) delete conversa.chamado;
  return conversa;
}

/** Com uma pessoa na conversa a mensagem não passa pelo atender: o "agora os da Padaria Boa" ainda vale para os arquivos que vêm depois. */
async function anotarEmpresaDita(r, agora) {
  if (r.tipo !== 'texto' || r.voto) return;
  const empresas = await empresasDoNumero(r.numero, deTeste(r.numero));
  const dita = empresas.length > 1 ? W.empresaDita(r.texto, empresas) : null;
  const g = lerAtendimento(r.numero);
  if (dita) gravarAtendimento(r.numero, comEmpresaDita(g, dita, agora));
  else if (empresas.length > 1 && g && g.empresa && W.duvidaDaEmpresa(r.texto, empresas, g.empresa.codigo)) {
    // "esses não são da Padaria": os próximos arquivos não vão para a pasta dela sem alguém conferir
    const semCerteza = Object.assign({}, g, { menuEm: 0 });
    delete semCerteza.empresaCerta;
    gravarAtendimento(r.numero, semCerteza);
  }
}

/**
 * O atendimento em Solicitações da Área do Cliente (28/12/2026): areasCliente/{token}/resumo/atendimentos, só o protocolo, o
 * setor, quem atende e a situação. Uma gravação de cada vez; nunca joga erro (o atendimento no WhatsApp não depende disto).
 */
let filaDaArea = Promise.resolve();
function publicarAtendimento(numero, antes, depois) {
  const novo = W.atendimentoNaArea(W.lerAtendimento(depois)), velho = W.atendimentoNaArea(W.lerAtendimento(antes));
  if (JSON.stringify(novo) === JSON.stringify(velho)) return;
  // o mesmo protocolo ficou sem a empresa (o cliente mudou para outra): sai da Área da primeira
  const tirar = !novo && !!velho && velho.protocolo === (depois || {}).protocolo;
  const item = novo || (tirar ? velho : null);
  if (!item || !podeIrParaAArea(numero)) return;
  const db = st.db, log = st.log;
  filaDaArea = filaDaArea.then(async () => {
    for (const token of await require('./envios-do-nads').tokensDaEmpresa(db, item.codigo)) {
      const ref = db.collection('areasCliente').doc(token).collection('resumo').doc('atendimentos');
      await db.runTransaction(async tx => {
        const s = await tx.get(ref);
        tx.set(ref, require('./area-cliente-regras').conferirListaBranca('atendimentos', { itens: W.comAtendimento(s.exists ? (s.data() || {}).itens : [], item, tirar), atualizadoEm: agoraIso() }));
      });
    }
  }).catch(err => log('whatsapp: o atendimento não foi para a Área do Cliente:', err.message));
}

/**
 * O documento que a equipe mandou pela conversa também na Área do Cliente (28/12/2026, o dono: "o que enviado por whatsapp
 * aparece la tambem"; enviado-ao-cliente.js). codigo: a empresa escolhida na conversa nova; sem ela, as do número (com mais
 * de uma, o CNPJ no PDF decide). Nunca joga erro: a mensagem já foi.
 */
async function naAreaDoCliente(numero, codigo, arquivo) {
  try {
    const empresas = codigo ? [{ codigo: String(codigo) }] : await empresasDoNumero(numero, false);
    if (empresas.length > 1) {
      const cnpjs = new Map();
      (await require('./clientes-cache').clientesAtivos(st.db)).forEach(d => { const c = d.data() || {}; cnpjs.set(d.id, String(c.documento || c.cnpj || '')); });
      empresas.forEach(e => { e.cnpj = cnpjs.get(e.clienteId) || ''; });
    }
    if (empresas.length) await ENVIADO.publicarEnviado(st.db, { empresas, arquivos: [arquivo], area: 'contabil', em: agoraIso(), canal: 'WhatsApp' }, st.log);
  } catch (err) { st.log('whatsapp: o arquivo não foi para a Área do Cliente:', err.message); }
}

/** Grava no Drive o que a equipe anexou (o teste troca por um de mentira; sem a API do Drive, nada). */
let guardarEnviado = async (codigo, arquivo) => {
  if (process.env.USAR_DRIVE_API !== '1') return null;
  return require('./envios-do-nads').guardarEnviadoPeloWhatsApp(st.db, require('./drive-arquivos.js').getDrive(), codigo, arquivo);
};

/** O texto do PDF anexado (o teste troca por um de mentira). */
let lerTextoDoEnviado = (nome, buffer) => ENVIADO.textoDoArquivo(nome, buffer);

/** O código da empresa no começo do nome ("568-Balancete11.2026.pdf"): número, traço e letra. "12-2026.pdf" não é código. */
const codigoNoNome = nome => { const m = /^\s*(\d{1,5})\s*[-–_]\s*[A-Za-zÀ-ÿ]/.exec(String(nome || '')); return m ? String(Number(m[1])) : ''; };

/**
 * De qual empresa é o anexo, nesta ordem:
 * 1. o CNPJ escrito no PDF, entre as empresas possíveis (a da conversa e as do número), quando há mais de uma (30/12/2026: os
 *    recibos da GL Materiais saíram pela conversa marcada na outra empresa da mesma pessoa, e iam para a pasta errada);
 * 2. o código no começo do nome do arquivo, se for de um cliente ativo e o PDF não trouxer o CNPJ de outro cliente
 *    (30/12/2026: o "568-Balancete" saiu pela conversa que só tem a 581, e o balancete não traz CNPJ);
 * 3. a única possível; no número sem empresa, o CNPJ do PDF, se for de um cliente só.
 * '' = não dá para saber.
 */
async function empresaDoAnexo(numero, codigo, arquivo) {
  const possiveis = (await empresasDoNumero(numero, false)).map(e => ({ codigo: e.codigo }));
  if (codigo && !possiveis.some(e => e.codigo === String(codigo))) possiveis.push({ codigo: String(codigo) });
  const doNome = codigoNoNome(arquivo.nome);
  if (possiveis.length === 1 && !doNome) return possiveis[0].codigo;
  const todas = [];
  (await require('./clientes-cache').clientesAtivos(st.db)).forEach(d => { const c = d.data() || {}; const cod = String(c.codigoOrigem || '').trim(); if (cod) todas.push({ codigo: cod, cnpj: String(c.documento || c.cnpj || '') }); });
  const texto = await lerTextoDoEnviado(arquivo.nome, arquivo.buffer);
  const candidatas = possiveis.length ? todas.filter(t => possiveis.some(e => e.codigo === t.codigo)) : todas;
  // com uma só, o empresaCerta devolveria ela sem olhar o CNPJ
  const peloCnpj = candidatas.length < 2 ? null : ENVIADO.empresaCerta(candidatas, texto);
  if (peloCnpj) return String(peloCnpj.codigo);
  if (doNome && todas.some(t => t.codigo === doNome)) {
    const outra = todas.length < 2 ? null : ENVIADO.empresaCerta(todas, texto);
    if (!outra || String(outra.codigo) === doNome) return doNome;
  }
  return possiveis.length === 1 ? possiveis[0].codigo : '';
}

/**
 * O arquivo que a equipe anexou na conversa também fica no Drive, em WHATSAPP/ENVIADOS da pasta da empresa (30/12/2026: "o
 * que ta sendo enviado por aqui, nao ta sendo salvo no drive ne?"). Só com a empresa certa (empresaDoAnexo); na dúvida não
 * vai para a pasta errada: fica só no WhatsApp, e o log diz. Nada daqui derruba o envio.
 */
/** um de cada vez por empresa: dois anexos juntos não criam a pasta em dobro */
const filaDoDrive = new Map();
async function noDriveDaEmpresa(numero, codigo, arquivo) {
  let empresa = '';
  try { empresa = await empresaDoAnexo(numero, codigo, arquivo); } catch (err) { st.log('whatsapp: o arquivo enviado não foi para o Drive:', err.message); return; }
  if (!empresa) { st.log('whatsapp: o arquivo ' + arquivo.nome + ' não foi para o Drive: não dá para saber de qual empresa é'); return; }
  const esta = (filaDoDrive.get(empresa) || Promise.resolve()).then(() => guardarNoDriveDaEmpresa(empresa, arquivo));
  filaDoDrive.set(empresa, esta);
  void esta.finally(() => { if (filaDoDrive.get(empresa) === esta) filaDoDrive.delete(empresa); });
  return esta;
}
async function guardarNoDriveDaEmpresa(empresa, arquivo) {
  try {
    const r = await guardarEnviado(empresa, arquivo);
    if (r) st.log('whatsapp: arquivo enviado pela equipe ' + (r.jaEstava ? 'já estava no' : 'guardado no') + ' Drive: ' + r.pasta + '/' + r.nomeFinal);
  } catch (err) { st.log('whatsapp: o arquivo enviado não foi para o Drive:', err.message); }
}

/**
 * Um pedido da fila (tipo 'whatsapp'). Devolve o que vai no próprio pedido; erro vira exceção com o motivo. `ref`: o pedido
 * no banco (para os tiques e as respostas); `anexo`: { ler, apagar } do PDF que a tela subiu em partes (o mesmo do disparo).
 */
async function atenderPedido(p, ref, anexo) {
  if (!st) throw naoLigado();
  await esperarAConexao();
  // o aviso de pedido que esperou na fila (o limite do chip): a chave e o horário valem na hora de sair
  if (p.origem === 'pedidoDaArea') {
    if (!chavesLidas) return { status: 'pendente', esperarAte: new Date(Date.now() + 60000).toISOString(), aguardando: 'o robô ligou agora' };
    if (!chaves.avisoPedidos) return { status: 'cancelado', canceladoEm: agoraIso(), resumo: 'a chave dos avisos de pedidos foi desligada' };
    if (W.quandoAEquipeVolta(Date.now()) !== null) return { status: 'pendente', esperarAte: new Date(Date.now() + 36e5).toISOString(), aguardando: 'fora do horário do escritório' };
  }
  if (estado.situacao !== 'conectado' || !sock) throw new Error('o WhatsApp do robô não está conectado (' + (estado.motivo || estado.situacao) + ')');
  // a confirmação dos documentos é a resposta ao que o cliente acabou de fazer: sai a qualquer hora, se a chave ainda está ligada
  if (p.origem === 'envioDaArea' && chavesLidas && !chaves.avisoEnvios) return { status: 'cancelado', canceladoEm: agoraIso(), resumo: 'a chave da confirmação dos documentos foi desligada' };
  const cliente = await cadastroDoPedido(p);
  const daConversa = p.origem === 'conversa' ? (await st.db.collection('solicitacoesEmail').doc(String(p.conversa || '-')).get()).data() || null : null;
  const grupo = daConversa && W.ehGrupo(String(daConversa.numero)) ? String(daConversa.numero) : '';
  // a equipe responde quem já conversa com o número, ou um contato registrado, mesmo fora do cadastro
  // (18/12/2026) a resposta da tarefa e a pergunta da nota também: vão a quem escreveu e abriu a tarefa (não têm clienteId)
  const doPedido = R.numeroDoWhatsApp(p.para);
  const idDoNumero = W.idDaConversa(doPedido);
  const aQuemEscreveu = p.origem === 'tarefa' || p.origem === 'avaliacao' || (p.origem === 'pedidoDaArea' && p.aQuemPediu === true);
  // a conversa já lida acima é a do número: não lê de novo (18/12/2026)
  const jaConversa = async () => !!(((String(p.conversa) === idDoNumero ? daConversa : (await st.db.collection('solicitacoesEmail').doc(idDoNumero).get()).data()) || {}).mensagens || []).length;
  const conhecido = (p.origem === 'conversa' || (aQuemEscreveu && chaves.liberado)) &&(!!contatoDe(doPedido) || (aQuemEscreveu && !!atendimentos[doPedido]) || await jaConversa());
  const motivo = grupo ? (chaves.liberado ? '' : 'o WhatsApp do robô ainda não foi liberado para clientes') : R.motivoParaNaoMandar(p, cliente, { liberado: chaves.liberado, teste: numerosDeTeste(), conhecido });
  if (motivo) throw new Error(motivo);
  // o PDF do Drive (30/11/2026, os documentos do DP): baixado agora, com o nome do pedido
  const encaminhada = p.encaminhar ? await mensagemParaEncaminhar(p) : null;
  const arquivo = encaminhada && encaminhada.arquivo ? encaminhada.arquivo : p.boleto ? await anexoDoBoleto(p, cliente) : p.anexo && anexo ? await anexo.ler()
    : p.arquivoDrive && p.arquivoDrive.id ? Object.assign(await doDrive(String(p.arquivoDrive.id)), { nome: String(p.arquivoDrive.nome || 'documento.pdf') }) : null;
  const motivoDoArquivo = R.motivoDoAnexo(arquivo, p.origem === 'conversa');
  if (motivoDoArquivo) throw new Error(motivoDoArquivo);
  const numero = grupo || R.numeroDoWhatsApp(p.para);
  const texto = encaminhada && !encaminhada.arquivo ? encaminhada.texto : String(p.texto).trim();
  // a enquete, o evento ou o contato do menu do clipe (08/12/2026)
  const especial = p.origem === 'conversa' && p.especial ? W.lerEspecial(p.especial) : null;
  // a mensagem citada (08/12/2026)
  const alvo = p.citar && daConversa ? (daConversa.mensagens || []).find(x => x.wid === p.citar) : null;
  // com o PDF, a mensagem vai de legenda dele (uma mensagem só, como o Acessórias)
  // a resposta da equipe pela tela Conversas (28/11/2026): conta no freio de resposta e fica na conversa como da equipe
  const daEquipe = p.origem === 'conversa' || p.origem === 'tarefa';
  // com o atendimento aberto, a assinatura leva o setor ("Felipe · Contábil", 10/12/2026)
  // sem atendimento aberto, o setor de quem escreveu (21/12/2026: "deveria ter o setor aqui também")
  const setor = p.origem === 'conversa' ? setorAberto(daConversa) || W.NOME_DO_SETOR[String(p.criadoPorSetor || '')] || '' : '';
  let idDaMensagem;
  try {
    idDaMensagem = await emOrdem(() => enviar(numero, especial ? W.conteudoDoEspecial(especial) : arquivo && arquivo.mime === 'video/mp4' ? { video: arquivo.buffer, mimetype: arquivo.mime, caption: texto } : arquivo && /^audio\//.test(arquivo.mime) ? { audio: arquivo.buffer, mimetype: arquivo.mime } : arquivo && /^image\//.test(arquivo.mime) ? { image: arquivo.buffer, mimetype: arquivo.mime, caption: texto } : arquivo
      ? { document: arquivo.buffer, mimetype: arquivo.mime, fileName: arquivo.nome, caption: texto }
      // a conversa nova não é resposta: vai no ritmo dos envios (o intervalo maior e o limite do chip)
      : { text: texto }, daEquipe && !p.nova, daEquipe ? { de: 'equipe', por: String(p.criadoPor || ''), comNome: p.origem === 'conversa', setor, ...(especial ? { especial } : {}), ...(encaminhada ? { encaminhada: true } : {}), ...(grupo ? { jid: grupo } : {}), ...(alvo ? { citada: { key: chaveDaMensagem(daConversa, alvo), message: { conversation: alvo.texto } }, cita: { texto: String(alvo.texto).slice(0, 160), quem: alvo.por || (alvo.de === 'cliente' ? '' : 'Robô') } } : {}), uid: p.origem === 'conversa' ? String(p.criadoPorUid || '') : '', empresa: p.origem === 'conversa' && p.codigo ? { codigo: String(p.codigo), nome: String(p.clienteNome || ''), clienteId: String(p.clienteId || (cliente && cliente.id) || '') } : null, arquivo: arquivo ? arquivo.nome : '' } : { nome: p.clienteId ? String(p.clienteNome || '') : '' }));
  } catch (err) {
    // no limite do chip, o pedido que pode esperar volta para a fila (30/11/2026, os documentos do DP): o vigia tenta de
    // novo depois de ESPERA_NO_FREIO_MS, em vez de dar erro
    if (p.esperarNoFreio && W.ehFreioDoChip(err && err.message)) {
      return { status: 'pendente', esperarAte: new Date(Date.now() + W.ESPERA_NO_FREIO_MS).toISOString(), aguardando: String(err.message).slice(0, 160) };
    }
    throw err;
  }
  if (idDaMensagem && ref && ref.path) { rastreio[idDaMensagem] = { caminho: ref.path, em: Date.now() }; guardarRastreio(); }
  // a pergunta da nota com a enquete embaixo (21/12/2026, a chave enquetes)
  if (p.origem === 'avaliacao' && !grupo) await emOrdem(() => mandarEnquete(numero, W.ENQUETE_DA_NOTA));
  if (ref && ref.path) registrarConversa(numero, ref.path);
  // respondido pelo nads: a conversa fica com esta pessoa (o robô não se mete)
  // o que a equipe escreveu entra nas falas que a IA lê (22/12/2026: "tinha me pedido alguns extratos", e ela não sabia)
  // no celular de teste só o dono cala a Sona (22/12/2026: o Gustavo escreveu a ele no meio do teste, e o "Oi" seguinte ficou sem resposta)
  const calaASona = !ehODoTeste(numero) || String(p.criadoPorUid) === DONO_DO_TESTE || !(await equipeDoNads()).some(x => x.uid === DONO_DO_TESTE && x.ativo !== false);
  if (p.origem === 'conversa' && p.criadoPorUid && !grupo) gravarAtendimento(numero, comFalaDaEquipe(numero, texto || (arquivo ? '(mandou o arquivo ' + arquivo.nome + ')' : ''), calaASona ? { pessoa: { uid: String(p.criadoPorUid), em: Date.now() } } : {}));
  // respondeu sem aceitar o pedido: vale como aceito (o pedido sai da tela; o cliente já está falando com a pessoa)
  if (p.origem === 'conversa' && p.criadoPorUid && W.pedidoNaTela(W.lerAtendimento(daConversa && daConversa.atendimento), String(p.criadoPorUid))) await aceitarSemAvisar(String(p.conversa), String(p.criadoPorUid), String(p.criadoPor || '')).catch(err => st.log('whatsapp: não marquei o aceite -', err.message));
  if (arquivo && anexo && !p.boleto) await anexo.apagar().catch(() => {});
  // os envios do robô (guias, boleto, DP) já põem o deles na Área; aqui, o que a pessoa mandou
  if (arquivo && daEquipe && !grupo && podeIrParaAArea(numero)) void naAreaDoCliente(numero, p.codigo, { nome: arquivo.nome, buffer: arquivo.buffer });
  // e o que a pessoa anexou do computador, no Drive da empresa (o que veio do Drive já está lá; o encaminhado e o boleto não são anexo)
  if (arquivo && p.anexo && anexo && !p.boleto && !encaminhada && daEquipe && !grupo && podeIrParaAArea(numero)) void noDriveDaEmpresa(numero, p.codigo, { nome: arquivo.nome, buffer: arquivo.buffer });
  st.log('whatsapp: mandou para', p.clienteNome || R.numeroFormatado(numero));
  return { status: 'enviado', enviadoEm: agoraIso(), whatsappId: idDaMensagem, de: estado.numero, ...(arquivo ? { anexoEnviado: arquivo.nome } : {}) };
}

/**
 * O pedido de WhatsApp que os envios do robô põem na fila (27/11/2026): `origem` é a chave ('guias', 'boletos', 'mandei').
 * Desligada a chave (ou fora da nuvem), não faz nada (null). Com a trava fechada vai ao escritório como TESTE. `d`:
 * { telefone? (sem ele, o do cliente do Entregas), cliente, clienteId?, mensagem(atende) → texto, extra, criadoPor?, criadoPorUid? }.
 */
async function pedirPeloWhatsapp(db, origem, d) {
  if (!st || !chaves[origem]) return null;
  let telefone = d.telefone;
  if (telefone === undefined && (d.clienteId || d.codigo)) telefone = await telefoneDoCliente(db, d.clienteId, d.codigo);
  // nunca a mesma cara (30/11/2026, "num lote de 40 clientes todos recebem mensagens diferentes"): outra versão (o sal)
  // enquanto a sorteada já tiver saído nos últimos dias
  const texto = textoSemRepetir(d.mensagem, String(d.cliente || ''));
  const pedido = W.pedidoParaCliente({ telefone, cliente: String(d.cliente || ''), texto }, chaves.liberado, numerosDeTeste());
  if (!pedido) return { semEnvio: 'sem o WhatsApp no cadastro' };
  // o número tem WhatsApp? antes de entrar na fila (09/12/2026, a RDS: o envio ficava "Enviado" e o robô recusava depois)
  if ((await acharNoWhatsapp(pedido.para).catch(() => undefined)) === null) {
    return { semEnvio: R.numeroFormatado(pedido.para) + ' não tem WhatsApp: corrija o WhatsApp no Contato da empresa (Empresas › Contato)' };
  }
  const agora = agoraIso();
  const w = await db.collection('solicitacoesEmail').add(Object.assign({
    tipo: 'whatsapp', status: 'pendente', para: pedido.para, texto: pedido.texto, clienteNome: String(d.cliente || ''), teste: pedido.teste,
    criadoEm: agora, criadoPor: d.criadoPor || 'robô', criadoPorUid: d.criadoPorUid || '',
  }, d.clienteId ? { clienteId: String(d.clienteId) } : {}, d.extra || {}));
  return { pedido: w.id, para: pedido.para, teste: pedido.teste };
}

/** O aviso de pedido respondido pode sair agora? 'espera' (sem o WhatsApp ou fora do expediente), 'desligado' ou 'pronto'. */
function situacaoDoAvisoDePedidos(agora = Date.now()) {
  if (!st || !chavesLidas) return 'espera';
  if (!chaves.avisoPedidos) return 'desligado';
  return estado.situacao !== 'conectado' || !sock || W.quandoAEquipeVolta(agora) !== null ? 'espera' : 'pronto';
}

/**
 * O aviso de que a equipe respondeu (ou concluiu) o pedido da Área (28/12/2026, a chave avisoPedidos; quem chama é o
 * aviso-de-resposta.js, que já marcou). Vai a quem pediu pela Sona, se o número ainda é da empresa; senão, ao do cadastro.
 * O link com o código abre sem senha: só vai ao número do cadastro; os outros recebem a entrada. O pedido de um link com
 * várias empresas não avisa (não dá para saber de qual é). Devolve o que aconteceu, para o registro.
 */
async function avisarPedidoDaArea(db, c, tipo) {
  const codigos = [...new Set((c.codigos || []).map(Number).filter(Boolean))];
  if (codigos.length !== 1) return 'o link é de várias empresas';
  const cod = String(codigos[0]);
  let cliente = null;
  (await require('./clientes-cache').clientesAtivos(db)).forEach(d => { const x = d.data() || {}; if (!cliente && String(x.codigoOrigem || '').trim() === cod) cliente = { id: d.id, nome: String(x.nome || '').trim() }; });
  if (!cliente) return 'a empresa não está entre os clientes ativos';
  const doCadastro = await telefoneDoCliente(db, cliente.id, cod);
  const pediu = String(c.whatsapp || '');
  const dela = /^\d{12,13}$/.test(pediu) && (await empresasDoNumero(pediu, false)).some(e => e.codigo === cod);
  // o pedido que saiu de um celular de teste não vira mensagem a um cliente de verdade
  if (chaves.liberado && !dela && pediu && numerosDeTeste().some(t => W.mesmoNumero(t, pediu))) return 'pedido de teste';
  const outro = dela && !W.mesmoNumero(W.numeroDoWhatsapp(doCadastro), pediu);
  const link = (!outro && W.linkDaArea(c.token, 'chamados')) || W.ENTRADA_DA_AREA;
  const w = await pedirPeloWhatsapp(db, 'avisoPedidos', {
    telefone: outro ? pediu : doCadastro, cliente: cliente.nome, clienteId: cliente.id, codigo: cod,
    mensagem: (atende, sal) => W.mensagemDoPedidoDaArea({ cliente: W.nomeDaEmpresa(cliente.nome), titulo: String(c.titulo || ''), tipo, link, sal }, atende),
    extra: { origem: 'pedidoDaArea', codigo: cod, esperarNoFreio: true, ...(outro ? { aQuemPediu: true } : {}) },
  });
  return !w ? 'a chave está desligada' : w.semEnvio || (w.teste ? 'na fila, como teste' : 'na fila');
}

/** A confirmação dos documentos pode sair agora? 'espera' (sem o WhatsApp), 'desligado' ou 'pronto'. */
function situacaoDaConfirmacaoDeEnvio() {
  if (!st || !chavesLidas) return 'espera';
  return !chaves.avisoEnvios ? 'desligado' : estado.situacao !== 'conectado' || !sock ? 'espera' : 'pronto';
}

/**
 * A confirmação do Enviar para a contabilidade (30/12/2026: "alem da sona mandar uma confirmacao no whatsapp da pessoa"), ao
 * WhatsApp do cadastro. A janela de documentos é sempre da primeira empresa do link. envio: { mes, total }.
 */
async function confirmarEnvioDaArea(db, c, envio) {
  const cod = String((c.codigos || []).map(Number).filter(Boolean)[0] || '');
  let cliente = null;
  (await require('./clientes-cache').clientesAtivos(db)).forEach(d => { const x = d.data() || {}; if (!cliente && cod && String(x.codigoOrigem || '').trim() === cod) cliente = { id: d.id, nome: String(x.nome || '').trim() }; });
  if (!cliente) return 'a empresa não está entre os clientes ativos';
  const w = await pedirPeloWhatsapp(db, 'avisoEnvios', {
    cliente: cliente.nome, clienteId: cliente.id, codigo: cod,
    mensagem: (atende, sal) => W.mensagemDoEnvioRecebido({ cliente: W.nomeDaEmpresa(cliente.nome), mes: envio.mes, total: envio.total, sal }),
    extra: { origem: 'envioDaArea', codigo: cod, esperarNoFreio: true },
  });
  return !w ? 'a chave está desligada' : w.semEnvio || (w.teste ? 'na fila, como teste' : 'na fila');
}

/**
 * O WhatsApp do cliente (09/12/2026, a RDS: o número certo estava em Empresas › Contato e o robô lia só o telefone do
 * Entregas): o WhatsApp do Cadastro do nads (cadastro.contato.whatsapp, pelo código) vem na frente, como o e-mail do DP;
 * sem ele, o telefone do cliente do Entregas.
 */
async function telefoneDoCliente(db, clienteId, codigo) {
  const c = clienteId ? ((await db.collection('clientes').doc(String(clienteId)).get()).data() || null) : null;
  const cod = Number(String(codigo || (c && c.codigoOrigem) || '').replace(/\D/g, ''));
  const w = (await cadastrosDoCodigo(db, cod, 3)).map(x => (x.contato || {}).whatsapp).find(x => W.numeroDoWhatsapp(x));
  if (w) return String(w);
  return c ? String(c.telefone || '') : '';
}

/**
 * Os documentos do cadastro do código (09/12/2026, "o robo do whats ta lendo cadastro"): da cópia que a Área do Cliente já
 * escuta no mesmo robô, sem ler o banco; sem ela (outra máquina, ou antes da primeira leitura), do banco.
 */
async function cadastrosDoCodigo(db, codigo, limite) {
  const n = Number(codigo);
  if (!Number.isFinite(n) || !n) return [];
  let m;
  try { m = require('./area-cliente').cadastroDoCodigo(n); } catch (e) { m = undefined; }
  if (m !== undefined) return m ? [m] : [];
  const s = await db.collection('cadastro').where('codigo', '==', n).limit(limite || 1).get().catch(() => null);
  return s ? s.docs.map(d => d.data() || {}) : [];
}

/**
 * Onde o número está no WhatsApp (com e sem o 9): o { jid } achado, null se não tem WhatsApp, undefined se não deu para saber
 * (desconectado). A resposta fica 10 min guardada (o lote do DP pergunta uma vez por PDF).
 */
const ACHADOS = new Map();
async function acharNoWhatsapp(numero) {
  const k = String(numero || '');
  const g = ACHADOS.get(k);
  // a resposta vale para a conexão em que foi dada (reconectou: pergunta de novo)
  if (g && g.s === sock && Date.now() - g.em < 10 * 60000) return g.a;
  if (!sock || estado.situacao !== 'conectado') return undefined;
  let a = null;
  let semResposta = false;
  for (const n of R.variantesDoNumero(numero)) {
    // a Baileys 7 devolve undefined quando a consulta volta vazia (18/12/2026): segue com a outra variante
    const lista = await sock.onWhatsApp(R.jidDe(n));
    if (!lista) { semResposta = true; continue; }
    const x = lista[0];
    if (x && x.exists) { a = x; break; }
  }
  // nenhuma variante respondeu: não dá para saber (não guarda, e não é "não tem WhatsApp")
  if (!a && semResposta) return undefined;
  ACHADOS.set(k, { a, em: Date.now(), s: sock });
  return a;
}

/** O texto da mensagem com uma cara que não saiu nos últimos dias (guarda a cara nova). mensagem(atende, sal). */
function textoSemRepetir(mensagem, cliente) {
  const guardado = lerJson(ARQUIVO_DAS_CARAS);
  const caras = Array.isArray(guardado.caras) ? guardado.caras : [];
  const ja = new Set(caras);
  let texto = '';
  let cara = '';
  for (let t = 0; t < W.TENTATIVAS_SEM_REPETIR; t++) {
    texto = String(mensagem(chaves.autoatendimento, t ? '#' + t : '') || '');
    cara = W.assinaturaDaMensagem(texto, [cliente, W.nomeDaEmpresa(cliente)]);
    if (!ja.has(cara)) break;
  }
  if (cara) guardarJson(ARQUIVO_DAS_CARAS, { caras: caras.concat(cara).slice(-W.ASSINATURAS_LEMBRADAS) }, 'as caras das mensagens');
  return texto;
}

/** As chaves de agora (os outros envios do robô perguntam aqui). */
const chavesDoWhatsapp = () => Object.assign({}, chaves);

// ---------- o que chega no chip (27/11/2026) ----------

/** As mensagens já tratadas (o id): o WhatsApp pode entregar de novo depois de cair a conexão (09/12/2026, a varredura). */
let ARQUIVO_DAS_VISTAS = path.join(__dirname, 'whatsapp-vistas.json');
let vistas = null;
function jaTratada(id) {
  if (!id) return false;
  if (!vistas) vistas = (lerJson(ARQUIVO_DAS_VISTAS).ids || []).slice(-2000);
  if (vistas.includes(id)) return true;
  vistas.push(id);
  if (vistas.length > 2000) vistas = vistas.slice(-2000);
  guardarJson(ARQUIVO_DAS_VISTAS, { ids: vistas }, 'as mensagens tratadas');
  return false;
}
// ---------- o menu e a nota como enquete (21/12/2026, core whatsappEnquete.ts; a chave enquetes) ----------

/** as enquetes mandadas (id da mensagem → número, tipo, opções e o segredo que decifra o voto), por 3 dias */
let ARQUIVO_DAS_ENQUETES = path.join(__dirname, 'whatsapp-enquetes.json');
let enquetes = null;
const enquetesGuardadas = () => (enquetes = W.enquetesQueValem(enquetes || lerJson(ARQUIVO_DAS_ENQUETES), Date.now()));
/** Com a chave enquetes ligada: a todos com a trava aberta; com ela fechada, só aos números de teste. Nunca em grupo. */
const comEnquete = numero => !!chaves.enquetes && !W.ehGrupo(String(numero)) && (chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, numero)));
const hashDoRotulo = rotulo => require('crypto').createHash('sha256').update(Buffer.from(rotulo)).digest('hex');

/** Manda a enquete (depois do texto) e guarda o segredo dela. Falhou (false): o texto já foi, o número digitado continua valendo. */
async function mandarEnquete(numero, enquete) {
  if (simulacao.getStore() || !comEnquete(numero)) return false;
  try {
    const segredo = require('crypto').randomBytes(32);
    const id = await enviar(numero, W.conteudoDaEnquete(enquete, segredo), true, { especial: W.especialDaEnquete(enquete), colada: true });
    if (!id) return false;
    const guardadas = enquetesGuardadas();
    guardadas[id] = { numero: String(numero), tipo: enquete.tipo, opcoes: enquete.opcoes, segredo: segredo.toString('base64'), em: Date.now() };
    guardarJson(ARQUIVO_DAS_ENQUETES, guardadas, 'as enquetes');
    return true;
  } catch (err) { st.log('whatsapp: não mandei a enquete:', err.message); return false; }
}

/** O texto do robô e, se ele pede o número de uma opção (o menu, a empresa), a enquete com as opções logo depois. */
async function responderComEnquete(numero, texto) {
  const e = comEnquete(numero) ? W.enqueteDoTexto(texto) : null;
  await enviar(numero, { text: e ? e.texto : texto }, true);
  if (e) await mandarEnquete(numero, e.enquete);
}

/**
 * O voto numa enquete do robô (pollUpdateMessage, cifrado): vira a mensagem de texto que o cliente digitaria, com o rótulo
 * em `voto` (a conversa mostra "📊 Votou: ..."). null = não é voto, a enquete é velha (outra mais nova do mesmo tipo), venceu,
 * não decifrou, ou o cliente tirou o voto. Voto trocado chega de novo e vale o último.
 */
async function votoRecebido(m) {
  const v = W.lerVotoRecebido(m);
  if (!v) { if (temVoto(m)) st.log('whatsapp: chegou um voto de enquete sem o que decifrar (de', String((m.key && m.key.remoteJid) || '').replace(/\d(?=\d{4})/g, '•') + ')'); return null; }
  const e = W.enqueteDoVoto(enquetesGuardadas(), v.enquete, v.numero, Date.now(), W.mesmoNumero);
  if (!e) { st.log('whatsapp: voto numa enquete velha ou que não é do robô (não faz nada)'); return null; }
  if (!baileys) baileys = await import('baileys');
  const norm = j => (typeof baileys.jidNormalizedUser === 'function' ? baileys.jidNormalizedUser(j) : String(j).replace(/:\d+@/, '@'));
  const eu = sock && sock.user ? [sock.user.id, sock.user.lid].filter(Boolean).map(norm) : [];
  // quem criou é o próprio chip (pelo número ou pelo LID) e quem votou, o cliente (pelo LID ou pelo número): tenta cada par
  let escolhidas = null;
  for (const criador of eu) {
    for (const votante of v.votantes.map(norm)) {
      try {
        const voto = baileys.decryptPollVote({ encPayload: v.encPayload, encIv: v.encIv }, { pollCreatorJid: criador, pollMsgId: v.enquete, pollEncKey: Buffer.from(e.segredo, 'base64'), voterJid: votante });
        escolhidas = (voto.selectedOptions || []).map(o => Buffer.from(o).toString('hex'));
        break;
      } catch (err) { /* outro par */ }
    }
    if (escolhidas) break;
  }
  if (!escolhidas) { st.log('whatsapp: não decifrei o voto da enquete'); return null; }
  const op = W.opcaoVotada(e.opcoes, escolhidas, hashDoRotulo);
  if (!op) { st.log('whatsapp: voto decifrado, mas sem opção marcada (o cliente tirou o voto?)'); return null; }
  // 21/12/2026: o voto trocado vale como uma escolha nova (o dono: "eu troquei pelo 1 e não foi", e o aviso "já escolheu"
  // incomodou). A enquete é de escolha única: o WhatsApp só deixa uma marcada de cada vez
  return { id: v.id, numero: v.numero, em: v.em, tipo: 'texto', texto: op.digita, arquivo: '', voto: op.rotulo, enquete: e.tipo, enqueteId: v.enquete };
}

// 21/12/2026 (o dono votou no "1" e nada aconteceu, sem nada no registro): o voto e a mensagem que o WhatsApp não decifrou
// deixam rastro no registro, para saber onde o voto se perde (sem o número inteiro)
const temVoto = m => { const c = m && m.message; return !!(c && (c.pollUpdateMessage || (c.ephemeralMessage && c.ephemeralMessage.message && c.ephemeralMessage.message.pollUpdateMessage))); };
function contarOQueNaoLi(m) {
  if (!m || !m.key || m.key.fromMe || !st) return;
  const jid = String(m.key.remoteJid || '');
  if (/@(g\.us|broadcast|newsletter)$/.test(jid)) return;
  const de = jid.replace(/\d(?=\d{4})/g, '•');
  if (!m.message && m.messageStubType) st.log('whatsapp: mensagem de', de, 'que o WhatsApp não decifrou (tipo', m.messageStubType + (m.messageStubParameters ? ', ' + String(m.messageStubParameters[0] || '').slice(0, 60) : '') + ')');
}

/** O número de teste só vale com a trava fechada (09/12/2026): liberado, ele é um número como outro qualquer. */
const deTeste = numero => !chaves.liberado && numerosDeTeste().some(t => W.mesmoNumero(t, numero));

async function receber(m) {
  if (!st) return;
  // o voto na enquete do robô (21/12/2026) segue como se o cliente tivesse digitado a opção
  const r = W.lerMensagemRecebida(m) || await votoRecebido(m).catch(err => { st.log('whatsapp: não li o voto:', err.message); return null; });
  if (!r) { contarOQueNaoLi(m); return; }
  if (jaTratada(r.id)) return;
  if ((ultimoNome.get(W.idDaConversa(String(r.numero))) || {}).nome !== W.comCabecalho('x')) esquecerONome(r.numero);
  lembrarEndereco(r.numero, m && m.key && m.key.remoteJid);
  const agora = Date.now();
  if (chaves.conversas) await guardarNaConversa(r, agora, m).catch(err => st.log('whatsapp: não guardei na conversa:', err.message));
  // o número do próprio escritório é a equipe, não cliente (09/12/2026, "resolve todos os bugs nesse estilo"): fica só na
  // conversa. Nada de guardar arquivo, esperar resposta, avisar no celular, transcrever, autoatendimento, avaliação ou aviso
  // do dia. Com a trava fechada os pedidos de teste vão a ele, e aí a resposta dele vale como a do cliente (o teste da trava).
  if (ehOEscritorio(r.numero)) { if (chaves.respostas && !chaves.liberado) await guardarResposta(r, agora); return; }
  // o cliente que clica em tudo (23/12/2026, o Vitor: "faz esse bloqueio de segurança em todas as enquetes"): o menu, a nota e a espera
  // contam aqui; as outras enquetes, no core, com a conversa (whatsappSemCadastro.ts)
  if (await estaBloqueado(m, r, agora)) return;
  // o cliente encerrando o próprio atendimento (29/12/2026): antes do anti-spam, senão o toque em "Encerrar" contaria como troca
  if (await encerrarPeloCliente(r, agora).catch(err => { st.log('whatsapp: não encerrei a pedido do cliente:', err.message); return false; })) return;
  if (await toqueDemais(r, agora)) return;
  // 21/12/2026 ("depois que ele selecionar quero uma mensagem"): o toque na enquete do menu é confirmado na hora, antes da
  // resposta do pedido (a da nota já tem o agradecimento)
  // só a quem o robô atende (22/12/2026): o voto num menu antigo, de quem saiu do cadastro, não tem resposta
  if (r.voto && r.enquete === 'menu' && chaves.autoatendimento && (await empresasDoNumero(r.numero, deTeste(r.numero)).catch(() => [])).length && (chaves.liberado || deTeste(r.numero))) await emOrdem(() => enviar(r.numero, { text: W.textoDaEscolha(r.voto) }, true)).catch(err => st.log('whatsapp: não confirmei a escolha:', err.message));
  // quem falou com o robô (os avisos do dia só vão a quem conversou nos últimos 60 dias)
  atendimentos[r.numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[r.numero] || {}, { vistoEm: agora });
  // o voto na enquete do menu é a escolha de quem está vendo o menu (21/12/2026): vale mesmo depois dos 30 min do menu ou com o
  // protocolo aberto (o "Você escolheu" já saiu: o pedido tem de ir junto)
  if (r.voto && r.enquete === 'menu') Object.assign(atendimentos[r.numero], { etapa: atendimentos[r.numero].etapa || 'menu', menuEm: agora, aguardando: true });
  contar({ tipo: 'mensagem', numero: r.numero });
  if (chaves.respostas) await guardarResposta(r, agora).catch(err => st.log('whatsapp: não guardei a resposta:', err.message));
  // a nota da pesquisa de satisfação (28/11/2026): o número sozinho, logo depois da pergunta, é a nota (não a opção do menu)
  // só entra na fila quem está mesmo esperando a nota (22/12/2026): a mensagem que chegava enquanto a IA escrevia ficava presa aqui,
  // a IA não sabia dela, e o cliente recebia duas respostas
  if (chaves.avaliacao && r.tipo === 'texto' && esperaANota(r.numero) && await emOrdem(() => receberANota(r, agora))) return;
  if (chaves.avaliacao && r.tipo === 'texto' && !r.voto && (atendimentos[r.numero] || {}).comentarioDe && await emOrdem(() => receberOComentario(r, agora))) return;
  if (await despedidaDepoisDeEncerrar(r, agora).catch(err => { st.log('whatsapp: não me despedi:', err.message); return false; })) return;
  if (r.enquete === 'nota') return;   // a nota que não se espera mais: nunca vale como o número do menu
  // a conversa que está com uma pessoa da equipe (08/12/2026): o robô não responde, e ela vê a mensagem no balão do nads
  // a pessoa escreveu para o número do cadastro (com o 9) e o cliente responde pelo do WhatsApp (sem ele): é a mesma conversa
  const outro = Object.keys(atendimentos).find(n => n !== r.numero && atendimentos[n] && (atendimentos[n].pessoa || atendimentos[n].protocolo) && W.mesmoNumero(n, r.numero));
  if (outro) {
    // o protocolo vai junto com a pessoa (19/12/2026)
    for (const k of ['pessoa', 'protocolo']) if (atendimentos[outro][k]) { atendimentos[r.numero][k] = atendimentos[outro][k]; delete atendimentos[outro][k]; }
  }
  // trocou o voto do assunto e ninguém da equipe respondeu ainda: a Sona confirma a troca e avisa quem cuida do novo
  // 23/12/2026: só uma vez; depois ela pede para aguardar, sem repetir a cada toque (core, whatsappTrocaDeEscolha.ts)
  if (mexeNaEspera(r, agora) === 'fala') delete atendimentos[r.numero].pessoa;
  if (W.pediuOMenu(r.texto)) { delete atendimentos[r.numero].pessoa; delete atendimentos[r.numero].protocolo; }   // daqui em diante é com o robô de novo
  // o cliente esperando quem foi chamado (23/12/2026): a resposta a "consegue aguardar mais 5 minutos?"
  // só entra na fila a mensagem que é mesmo a resposta (como na nota): as outras se juntam e seguem como sempre
  if (ehRespostaDaEspera(r) && await emOrdem(() => respostaDeQuemEspera(r, agora)).catch(err => { st.log('whatsapp: não li a resposta de quem espera:', err.message); return false; })) return;
  await esperaDeQuemEscreveu(r).catch(err => st.log('whatsapp: não comecei a espera:', err.message));
  // o atendimento frequente (21/12/2026): sem protocolo e sem autoatendimento, a conversa fica com a equipe (avisada como
  // sempre); o menu só vem se o cliente pedir "menu" (e a escolha dele, nos 30 min do menu, segue com o robô)
  const noMenu = agora - Number(atendimentos[r.numero].menuEm || 0) < W.MENU_VALE_MS;
  if (chaves.conversas && frequenteDe(r.numero) && !noMenu && !(r.tipo === 'texto' && W.pediuOMenu(r.texto))) {
    await esperarResposta(r, '');
    await anotarEmpresaDita(r, agora).catch(err => st.log('whatsapp: não li a empresa da mensagem:', err.message));
    if (chaves.arquivos && W.TIPOS_DE_ARQUIVO_RECEBIDO.includes(r.tipo)) await emOrdem(() => guardarArquivo(m, r, agora, true));
    return;
  }
  // 19/12/2026: o cliente ainda fala no protocolo aberto; os 3 dias contam da última mensagem dele, não da abertura
  const prot = atendimentos[r.numero].protocolo;
  if (prot && agora - Number(prot.em || 0) < W.VALIDADE_DO_PROTOCOLO_LOCAL_MS) atendimentos[r.numero].protocolo = Object.assign({}, prot, { em: agora });
  const pessoa = chaves.conversas ? W.falandoComAPessoa(atendimentos[r.numero], r.texto, agora) : '';
  // sem empresa no cadastro o robô nunca responde (o autoatendimento é só dos registrados): quem vê é o Contábil
  const teste = deTeste(r.numero);
  const semCadastro = chaves.conversas && (!(await empresasDoNumero(r.numero, teste).catch(() => [])).length || (!chaves.liberado && !teste));
  const semRobo = semCadastro || (r.tipo === 'texto' && !chaves.autoatendimento) || (r.tipo === 'audio' && !(chaves.audio && chaves.autoatendimento))
    || (W.TIPOS_DE_ARQUIVO_RECEBIDO.includes(r.tipo) && !chaves.arquivos) || r.tipo === 'video' || r.tipo === 'outro';   // localização, contato e figurinha (19/12/2026): o robô não entende, a equipe vê
  // 21/12/2026 (a Nilma respondeu às 08:02 e o "Quero falar com vitor" das 08:45 ficou sem resposta): nas 4 h de uma pessoa,
  // o pedido claro de outra pessoa ou de um setor tira o robô do silêncio; o da mesma pessoa só confirma e segue com ela
  if (pessoa && pessoa !== W.PELO_CELULAR && !semRobo && r.tipo === 'texto' && chaves.equipe
    && await emOrdem(() => pedidoNaJanela(r, pessoa, agora)).catch(err => { st.log('whatsapp: não passei o pedido do cliente:', err.message); return ''; }) === 'passou') return;
  // sem cadastro e ainda conversando com a Sona (23/12/2026, as personas): o "a equipe está ausente" saía antes do bom dia e a cada
  // mensagem; ele só vem quando ela chama alguém (atenderSemCadastro), e depois disso, uma vez por status
  const comASona = semCadastro && chaves.autoatendimento && (atendimentos[r.numero] || {}).semCadastro !== 'passou';
  if (pessoa || semRobo) await anotarEmpresaDita(r, agora).catch(err => st.log('whatsapp: não li a empresa da mensagem:', err.message));
  if (pessoa || semRobo) await esperarResposta(r, '', { pessoa: pessoa === W.PELO_CELULAR ? '' : pessoa, semStatus: comASona });
  if (chaves.audio && chaves.autoatendimento && r.tipo === 'audio') await emOrdem(() => atenderAudio(m, r, agora, !!pessoa));
  // a pergunta na legenda do arquivo (19/12/2026): vai ao atendimento como texto, e a confirmação do arquivo não sai junto com a resposta
  const legenda = chaves.arquivos && chaves.autoatendimento && !pessoa && W.TIPOS_DE_ARQUIVO_RECEBIDO.includes(r.tipo) && W.vaiAoClaude(r.texto)
    && !W.ehOkOuObrigado(r.texto)   // "obrigado" na legenda fica só com a confirmação, sem o "Combinado!" (19/12/2026)
    && (chaves.ia || W.textoSoltoDoProtocolo(lerAtendimento(r.numero), r.texto, agora));
  let confirmacao = '';
  if (chaves.arquivos && W.TIPOS_DE_ARQUIVO_RECEBIDO.includes(r.tipo)) confirmacao = await emOrdem(() => guardarArquivo(m, r, agora, !!pessoa || !!legenda));
  // se o Claude não respondeu (calado, ou o protocolo aberto), o cliente ainda recebe a confirmação do arquivo
  if (legenda && !(await emOrdem(() => atender(Object.assign({}, r, { tipo: 'texto' }), agora, { soClaude: true }))) && confirmacao) await emOrdem(() => enviar(r.numero, { text: confirmacao }, true));
  // sem cadastro, esperando uma pessoa só aceitar (23/12/2026, as personas: o "alguém aí?" ficava no silêncio): a Sona ainda
  // responde; depois que a pessoa entra na conversa (pessoa de outra hora), é com ela
  const g = atendimentos[r.numero] || {};
  const esperaOAceite = !!pessoa && pessoa !== W.PELO_CELULAR && semCadastro && g.semCadastro === 'passou' && !!g.pessoa && g.pessoa.em === g.avisoEm;
  if (chaves.autoatendimento && r.tipo === 'texto' && (!pessoa || esperaOAceite)) await atenderJuntando(r, agora);
}

/**
 * As mensagens que o cliente manda em seguida ("oi" e "tudo bem?") viram uma só (21/12/2026, o dono no print: "repetiu";
 * a IA respondeu as duas, quase igual): o texto espera uns segundos; o que chegar nesse tempo vai junto, e o que chegar
 * enquanto a IA escreve faz a resposta dela ser jogada fora e refeita com tudo. O número do menu, o "menu" e o voto na
 * enquete não esperam nem se juntam.
 */
const juntando = new Map();
const JUNTAR_MS = 1500;   // eram 4 s (22/12/2026, o Vitor: "tá demorando pra atender, agiliza isso")
const ultimoToque = new Map();
const TOQUE_MS = 1000;
const vaiSozinho = (r) => !!r.voto || W.pediuOMenu(r.texto) || /^\s*\d{1,2}\s*$/.test(String(r.texto || ''));
/** Alguém da equipe escreveu a este número depois de `desde`. */
const assumiram = (numero, desde) => { const p = !simulacao.getStore() && atendimentos[numero] && atendimentos[numero].pessoa; return !!p && p.em >= desde; };
async function atenderJuntando(r, agora) {
  // o voto também (23/12/2026): sem o robô online, o cliente não via o "digitando…" da resposta dele
  if (r.voto) {
    // ele toca numa opção e logo em outra (23/12/2026): enquanto a Sona escreve ou espera um instante, vale só o último toque
    const qual = r.numero + '|' + r.enquete;
    ultimoToque.set(qual, r.id);
    const vale = async () => { await esperar(TOQUE_MS); return emOrdem(() => { if (ultimoToque.get(qual) !== r.id) return undefined; ultimoToque.delete(qual); return atender(r, agora); }); };
    return vaiFicarQuieta(r, agora) ? vale() : comDigitando(r.numero, vale);
  }
  if (vaiSozinho(r)) return vaiFicarQuieta(r, agora) ? emOrdem(() => atender(r, agora)) : comDigitando(r.numero, () => emOrdem(() => atender(r, agora)));
  const lista = juntando.get(r.numero);
  if (lista) { lista.push(r.texto); return undefined; }
  juntando.set(r.numero, [r.texto]);
  // o "digitando…" desde o começo (22/12/2026, o Vitor: "coloca para ele simular digitação"), só quando a Sona vai mesmo responder
  return vaiFicarQuieta(r, agora) ? juntarEAtender(r, agora) : comDigitando(r.numero, () => juntarEAtender(r, agora));
}
/** o cliente mudando de ideia com o pedido já com alguém; a equipe lida há pouco basta (os nomes, para o pedido por escrito) */
const mexeNaEspera = (r, agora) => W.mexeNaEspera(lerAtendimento(r.numero), { enquete: r.enquete, voto: r.voto, texto: String(r.texto || '') }, agora, equipeLida.lista);
/** quem já foi passado à equipe (sem cadastro, ou com o protocolo aberto): a Sona não fala mais, e o "digitando…" enganaria */
function vaiFicarQuieta(r, agora) {
  const g = lerAtendimento(r.numero);
  // trocou o voto antes de alguém responder: ela fala
  const mexe = mexeNaEspera(r, agora);
  if (mexe) return mexe === 'cala';
  if (g && g.semCadastro === 'passou' && !g.irritado && W.emocaoDoCliente(r.texto) && !W.textoSoltoDoProtocolo(g, r.texto, agora, !!chaves.iaCuida)) return false;
  return !!g && ((g.semCadastro === 'passou' && agora - Number(g.avisoEm || 0) < W.PERGUNTA_VALE_MS) || !!W.textoSoltoDoProtocolo(g, r.texto, agora, !!chaves.iaCuida));
}
async function juntarEAtender(r, agora) {
  await esperar(JUNTAR_MS);
  return emOrdem(() => {
    const textos = juntando.get(r.numero) || [r.texto];
    juntando.delete(r.numero);
    const junto = Object.assign({}, r, { texto: textos.join('\n') });
    // alguém da equipe respondeu nesses segundos (22/12/2026): a conversa é dela, o robô não fala por cima
    if (assumiram(r.numero, agora)) return esperarResposta(junto, '');
    return atender(junto, agora);
  });
}


// a conversa de cada número (28/11/2026): uma gravação de cada vez (lê, junta a mensagem e grava)
let filaDaConversa = Promise.resolve();
/** o número do chip conectado (21/12/2026): marca a mensagem guardada e a conversa (core, whatsappChip.ts); '' = não se sabe */
const chipAtual = () => String(estado.chip || (estado.situacao === 'conectado' ? estado.numero : '') || '').replace(/\D/g, '');
const comChip = mensagem => (chipAtual() && !mensagem.chip ? Object.assign({}, mensagem, { chip: chipAtual() }) : mensagem);
function registrarNaConversa(numero, mensagem, empresa, uid, nome, jid) {
  mensagem = comChip(mensagem);
  const vai = filaDaConversa.then(async () => {
    const ref = st.db.collection('solicitacoesEmail').doc(W.idDaConversa(numero));
    // o que vem de fora antes de ler a conversa: entre ler e gravar não há espera (o que a tela mudou não se perde)
    const grupo = W.ehGrupo(String(numero));
    const doNumero = grupo ? [] : await empresasDaConversa(numero);
    const atual = (await ref.get()).data() || null;
    if (!grupo) lembrarFrequente(W.idDaConversa(numero), atual);
    const contato = contatoDe(numero);
    // a conversa que tinha ficado com a empresa de teste volta a ser do número de verdade
    if (atual && atual.codigo && atual.codigo === chaves.empresaDeTeste && numerosDeTeste().some(t => W.mesmoNumero(t, numero)) && !doNumero.some(e => e.codigo === atual.codigo)) Object.assign(atual, { empresa: '', codigo: '', clienteId: '', outras: [] });
    const nova = W.conversaComMensagem(atual, numero, mensagem, empresa, (contato && contato.nome) || (ehOEscritorio(numero) ? 'Escritório' : '') || (atual && atual.nome ? '' : nome) || '');
    // cada um só vê o que é seu (10/12/2026): quem escreveu entra; o Contábil inteiro não entra mais em número sem cadastro
    nova.pessoas = W.pessoasDaConversa(nova.pessoas, uid ? [uid] : []);
    if (jid) nova.jid = jid;
    nova.outras = nova.codigo && !grupo ? doNumero.filter(e => e.codigo !== nova.codigo).map(e => ({ codigo: e.codigo, nome: e.nome })) : [];
    if (mensagem.wid && mensagem.de !== 'cliente') esperarTique(mensagem.wid, ref);
    await ref.set(nova);
    pedirFoto(ref, nova);
  });
  filaDaConversa = vai.catch(err => { if (st) st.log('whatsapp: não guardei na conversa:', err.message); });
  return filaDaConversa;
}

// os contatos registrados no nads (08/12/2026), escutados: id do contato → { numero, nome, codigo, empresa }
let contatos = new Map();
let pararContatos = null;
const contatoDe = numero => contatos.get(W.idDoContato(String(numero || ''))) || null;
let contatosLidos = false;
/**
 * Os contatos novos do snapshot (18/12/2026): o contato registrado agora, ou que mudou de empresa(s), esquece a empresa
 * lembrada do número (a de uma conversa antiga). A primeira leitura (o robô ligando) não esquece nada.
 */
function trocarContatos(novos) {
  if (contatosLidos) {
    const codigos = c => JSON.stringify(((c && c.empresas) || []).map(e => e.codigo).sort());
    let mudou = false;
    for (const [id, c] of novos) {
      if (codigos(contatos.get(id)) === codigos(c)) continue;
      for (const n of Object.keys(atendimentos)) {
        const a = atendimentos[n];
        if (a && a.empresa && W.mesmoNumero(n, c.numero)) { atendimentos[n] = Object.assign({}, a, { empresa: null, etapa: '', aguardando: false, invalidas: 0 }); mudou = true; }
      }
    }
    if (mudou) guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  }
  contatos = novos;
  contatosLidos = true;
}

// a equipe (para achar quem responde), guardada 10 min
let equipeLida = { em: 0, lista: [] };
async function equipeDoNads() {
  if (!equipeLida.lista.length || Date.now() - equipeLida.em > 10 * 60000) {
    equipeLida = { em: Date.now(), lista: (await st.db.collection('usuarios').get()).docs.map(d => Object.assign({}, d.data(), { uid: d.id })) };
  }
  return equipeLida.lista;
}

/**
 * A foto do perfil do cliente (08/12/2026): a pequena, guardada na própria conversa e olhada de novo a cada semana. Uma de cada
 * vez, com uma pausa, para o WhatsApp não estranhar. Quem esconde a foto fica com a inicial.
 */
let filaDasFotos = Promise.resolve();
const fotosNaFila = new Set();
let baixarFoto = async url => { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); };
function pedirFoto(ref, c) {
  if (!sock || typeof sock.profilePictureUrl !== 'function' || fotosNaFila.has(ref.path) || !W.fotoVelha(c, Date.now())) return filaDasFotos;
  fotosNaFila.add(ref.path);
  filaDasFotos = filaDasFotos.then(async () => {
    await esperar(5000);
    let foto = '';
    try {
      const url = await sock.profilePictureUrl(W.ehGrupo(c.numero) ? c.numero : R.jidDe(c.numero), 'preview', 10000);
      const bytes = url ? await baixarFoto(url) : null;
      if (bytes && bytes.length && bytes.length < 40000) foto = 'data:image/jpeg;base64,' + bytes.toString('base64');
    } catch (e) {
      // sem foto ou escondida (404/401, que a Baileys põe em e.data) grava a inicial; a falha passageira (tempo, HTTP, socket que caiu) não mexe na foto
      // boa: a próxima mensagem tenta de novo (18/12/2026)
      const cod = e && (typeof e.data === 'number' ? e.data : (e.output && e.output.statusCode));
      if (!(cod === 401 || cod === 404 || /item-not-found|not-authorized/i.test(String((e && e.message) || '')))) return;
      // escondida para este número (401: a pessoa mostra a foto só aos contatos dela) não apaga a que já estava (18/12/2026)
      if ((cod === 401 || /not-authorized/i.test(String((e && e.message) || ''))) && c.foto) foto = String(c.foto);
    }
    // a conversa pode ter sido excluída enquanto isso: o update não cria de novo
    await ref.update({ foto, fotoEm: agoraIso() });
  }).catch(() => {}).then(() => { fotosNaFila.delete(ref.path); });
  return filaDasFotos;
}
/** As conversas do mês que ainda não têm a foto (ao conectar). */
async function fotosQueFaltam() {
  if (!chaves.conversas) return;
  const snap = await st.db.collection('solicitacoesEmail').where('ultimaEm', '>=', W.desdeDasConversas(new Date())).orderBy('ultimaEm', 'desc').limit(150).get();
  for (const d of snap.docs) if (d.get('tipo') === 'whatsapp-conversa') pedirFoto(d.ref, d.data());
}

/** O link de meia hora de um arquivo, no mesmo lugar do abrir-do-drive.js (o Google apaga o que sobrar em um dia). */
let guardarPorMeiaHora = async (nome, mime, buffer) => {
  const balde = process.env.BUCKET_ABERTOS || 'entregas-2e5e2-abertos';
  const chave = require('crypto').randomUUID();
  const caminho = 'whatsapp/' + require('crypto').randomUUID();
  const arquivo = require('firebase-admin/storage').getStorage().bucket(balde).file(caminho);
  await arquivo.save(buffer, { resumable: false, metadata: { contentType: mime || 'application/octet-stream', contentDisposition: 'attachment; filename*=UTF-8\'\'' + encodeURIComponent(nome), cacheControl: 'private, max-age=0', metadata: { firebaseStorageDownloadTokens: chave } } });
  setTimeout(() => { arquivo.delete({ ignoreNotFound: true }).catch(() => {}); }, 30 * 60000).unref();
  return 'https://firebasestorage.googleapis.com/v0/b/' + balde + '/o/' + encodeURIComponent(caminho) + '?alt=media&token=' + chave;
};
const MAX_BAIXAR_BYTES = 25 * 1024 * 1024;

/** O Baixar da conversa (tipo W.TIPO_DO_ARQUIVO_DA_CONVERSA, 08/12/2026): só para quem vê a conversa. */
async function atenderArquivo(p) {
  const c = await conversaDeQuemPede(p, p.conversa, p.mensagem);
  const m = String(p.mensagem).startsWith('antiga|') ? await midiaAntiga(c, p) : (c.mensagens || []).map(x => x.midia).find(x => x && x.id === p.mensagem);
  if (!m) throw new Error('não achei o arquivo na conversa');
  const daMensagem = (c.mensagens || []).find(x => x.midia && x.midia.id === m.id);
  const buffer = await arquivoDaMensagem(m, { conversa: String(p.conversa), participante: (daMensagem && daMensagem.participante) || '' });
  return { status: 'concluido', concluidoEm: agoraIso(), url: await guardarPorMeiaHora(m.nome, m.mime, buffer) };
}

/**
 * O arquivo de uma mensagem antiga, que está na conversa só pelo nome (08/12/2026: "nao consigo relogar pois estou em casa"):
 * pede as mensagens daquela época ao celular do escritório (ele precisa estar com internet; o cliente não recebe nada). Elas
 * chegam pelo messaging-history.set e o comHistorico completa a que já estava guardada. O pedido parte da mensagem seguinte
 * que tem id; sem nenhuma, tenta só pela hora.
 */
const donosPedidos = new Map();
let esperaDoCelular = 1000;
/** até quando o histórico que chega entra sem o corte de DIAS_DO_HISTORICO (um Baixar antigo esperando o celular) */
let semCorteAte = 0;
async function midiaAntiga(c, p) {
  const alvo = (c.mensagens || []).find(x => { const a = W.arquivoAntigo(x); return a && a.id === p.mensagem; });
  if (!alvo) throw new Error('não achei o arquivo na conversa');
  if (estado.situacao !== 'conectado' || !sock || typeof sock.fetchMessageHistory !== 'function') throw new Error('o WhatsApp do robô não está conectado');
  const grupo = W.ehGrupo(String(c.numero));
  const pelo = R.jidDe(c.numero);
  const lid = grupo || !sock.signalRepository || !sock.signalRepository.lidMapping ? '' : await sock.signalRepository.lidMapping.getLIDForPN(pelo).catch(() => '');
  if (lid) donosPedidos.set(String(lid), pelo);
  if (c.jid && /@lid$/.test(String(c.jid))) donosPedidos.set(String(c.jid), pelo);
  const jids = grupo ? [String(c.numero)] : [...new Set([c.jid, lid, pelo].filter(Boolean).map(String))].slice(0, 2);
  const depois = (c.mensagens || []).filter(x => x.wid && x.em > alvo.em).sort((a, b) => a.em.localeCompare(b.em))[0];
  for (const jid of jids) {
    // enquanto espera o celular, o trazerHistorico não corta pela data (18/12/2026): o arquivo pedido é antigo
    semCorteAte = Math.max(semCorteAte, Date.now() + 10 * esperaDoCelular + 30000);
    const key = depois ? Object.assign(chaveDaMensagem(c, depois), { remoteJid: jid }) : { id: '3EB0' + require('crypto').randomBytes(9).toString('hex').toUpperCase(), remoteJid: jid, fromMe: false };
    await sock.fetchMessageHistory(50, key, Date.parse(depois ? depois.em : alvo.em) + (depois ? 0 : 60000));
    for (let i = 0; i < 10; i++) {
      await esperar(esperaDoCelular);
      const agora = (await st.db.collection('solicitacoesEmail').doc(String(p.conversa)).get()).data() || {};
      const veio = (agora.mensagens || []).find(x => x.midia && x.em === alvo.em && x.texto === alvo.texto);
      if (veio) { st.log('whatsapp: o celular mandou um arquivo antigo'); return veio.midia; }
    }
  }
  st.log('whatsapp: o celular não mandou o arquivo antigo (' + (depois ? 'com' : 'sem') + ' mensagem de referência, ' + jids.length + ' tentativa(s))');
  throw new Error('o celular do escritório não mandou esse arquivo antigo. Veja se ele está com internet, ou leia o QR code de novo');
}

/**
 * Quem pede vê esta conversa (e a mensagem, quando o pedido é sobre uma)? Devolve a conversa; senão, erro com o motivo. Desde
 * 10/12/2026 cada um só mexe nos próprios protocolos e mensagens (core, whatsappVisao.ts); tudo, só quem responde todos.
 */
async function conversaDeQuemPede(p, id, mensagem) {
  if (!st) throw naoLigado();
  const uid = String(p.criadoPorUid || '');
  const u = uid ? (await st.db.collection('usuarios').doc(uid).get()).data() : null;
  if (!u || u.ativo === false || !Array.isArray(u.roles) || !u.roles.includes('staff')) throw new Error('só a equipe mexe nas conversas');
  const c = (await st.db.collection('solicitacoesEmail').doc(String(id || '-')).get()).data();
  if (!c || c.tipo !== 'whatsapp-conversa') throw new Error('não achei a conversa');
  if (!W.respondeTodos(u.nome)) {
    const vista = W.conversaDaPessoa(W.lerConversa(String(id), c), { uid, nome: String(u.nome || '') });
    // o Aceitar de quem recebeu o pedido depois que um colega já aceitou: passa, para ouvir quem foi
    if (!vista && !(p.acao === 'aceitar' && (c.pessoas || []).includes(uid))) throw new Error('essa conversa é de outra pessoa');
    if (vista && mensagem && !W.veAMensagem(vista, String(mensagem))) throw new Error('essa mensagem é de outra pessoa');
  }
  return c;
}
const jidDaConversa = c => (W.ehGrupo(String(c.numero)) ? String(c.numero) : c.jid || R.jidDe(c.numero));
const chaveDaMensagem = (c, m) => Object.assign({ id: m.wid, remoteJid: jidDaConversa(c), fromMe: m.de !== 'cliente' }, m.participante ? { participant: m.participante } : {});

/**
 * O arquivo de uma mensagem, buscado no WhatsApp.
 * 22/12/2026 ("ele não guardou os arquivos"): o WhatsApp apaga o arquivo do servidor dele depois de umas semanas (em 200 pedidos,
 * 23 falharam, todos de arquivos com mais de 3 semanas). Quem ainda tem é o celular do escritório: o robô pede a ele para subir
 * de novo (updateMediaMessage) e baixa do endereço novo. A Baileys faria isso sozinha, mas ela só pede quando o erro traz o
 * `status`, e o erro dela mesma traz o código em `output.statusCode`: nunca pedia. O endereço novo fica na conversa (`onde`),
 * para o próximo Baixar não depender do celular. Ele não respondeu em PRAZO_DO_REENVIO_MS: por SEM_REENVIO_MS o robô nem pede
 * (a tela baixa várias fotos de uma vez, e a fila do nads é uma de cada vez).
 */
const PRAZO_DO_REENVIO_MS = 25000;
const SEM_REENVIO_MS = 2 * 60000;
let semReenvioAte = 0;
const codigoDoErro = err => Number((err && err.output && err.output.statusCode) || (err && err.status) || (err && err.response && err.response.status) || 0);
const SUMIU_DO_SERVIDOR = [403, 404, 410];
async function arquivoDaMensagem(m, onde) {
  if (m.tamanho > MAX_BAIXAR_BYTES) throw new Error('o arquivo passa de 25 MB: use o celular');
  await esperarAConexao();
  if (estado.situacao !== 'conectado' || !sock) throw new Error('o WhatsApp do robô não está conectado');
  const msg = { key: Object.assign({ id: m.id, remoteJid: m.jid, fromMe: !!m.minha }, onde && onde.participante ? { participant: onde.participante } : {}), message: { [m.tipo + 'Message']: {
    url: 'https://mmg.whatsapp.net' + m.caminho, directPath: m.caminho, mediaKey: Buffer.from(m.chave, 'base64'), mimetype: m.mime, ...(m.hash ? { fileEncSha256: Buffer.from(m.hash, 'base64') } : {}) } } };
  let erro;
  try { return await baixarMidia(msg); } catch (err) { erro = err; }
  const codigo = codigoDoErro(erro);
  st.log('whatsapp: não baixei um arquivo da conversa (' + (codigo || String(erro && erro.message).replace(/https?:\/\/\S+/g, '(endereço)').slice(0, 120)) + ')');
  if (!SUMIU_DO_SERVIDOR.includes(codigo)) throw new Error('não consegui baixar esse arquivo agora: tente de novo daqui a pouco');
  const sumiu = 'o WhatsApp não guarda mais esse arquivo, e o celular do escritório não mandou de novo: veja no celular';
  if (typeof sock.updateMediaMessage !== 'function' || Date.now() < semReenvioAte) throw new Error(sumiu);
  let prazo;
  try {
    const nova = await Promise.race([sock.updateMediaMessage(msg), new Promise((_, nao) => { prazo = setTimeout(() => nao(new Error('sem resposta do celular')), PRAZO_DO_REENVIO_MS); })]);
    const buffer = await baixarMidia(nova || msg);
    const caminho = String((((nova || msg).message || {})[m.tipo + 'Message'] || {}).directPath || '');
    if (onde && onde.conversa && caminho && caminho !== m.caminho) {
      await mudarConversa(onde.conversa, x => ({ mensagens: (x.mensagens || []).map(y => (y.midia && y.midia.id === m.id ? Object.assign({}, y, { midia: Object.assign({}, y.midia, { caminho }) }) : y)) }));
    }
    st.log('whatsapp: o celular do escritório mandou de novo um arquivo antigo');
    return buffer;
  } catch (err) {
    if (/sem resposta do celular/.test(String(err && err.message))) semReenvioAte = Date.now() + SEM_REENVIO_MS;
    st.log('whatsapp: o celular não mandou de novo o arquivo (' + (codigoDoErro(err) || String(err && err.message).slice(0, 80)) + ')');
    throw new Error(sumiu);
  } finally { clearTimeout(prazo); }
}

async function mensagemParaEncaminhar(p) {
  const c = await conversaDeQuemPede(p, p.encaminhar.conversa, p.encaminhar.mensagem);
  const m = (c.mensagens || []).find(x => x.wid === p.encaminhar.mensagem);
  if (!m || m.apagada) throw new Error('não achei a mensagem para encaminhar');
  return m.midia ? { arquivo: { nome: m.midia.nome, mime: m.midia.mime, buffer: await arquivoDaMensagem(m.midia) } } : { texto: String(m.texto) };
}

/** Muda as mensagens de uma conversa, uma gravação de cada vez. */
function mudarConversa(id, mudar) {
  const vai = filaDaConversa.then(async () => {
    const ref = st.db.collection('solicitacoesEmail').doc(id);
    const c = (await ref.get()).data();
    const novo = c ? mudar(c) : null;
    if (novo) await ref.update(novo);
    if (novo && novo.atendimento) try { publicarAtendimento(c.numero, c.atendimento, novo.atendimento); } catch (err) { st.log('whatsapp: o atendimento não foi para a Área do Cliente:', err.message); }
  });
  filaDaConversa = vai.catch(err => { if (st) st.log('whatsapp: não mudei a conversa:', err.message); });
  return vai;
}
const comMudanca = e => c => { const mensagens = W.comEvento(c.mensagens || [], e); return mensagens ? { mensagens, ultimaTexto: mensagens[mensagens.length - 1].texto.slice(0, 200) } : null; };

/** A reação, o apagar e a edição feitos no celular, de um lado ou do outro. */
async function aplicarEvento(m) {
  const e = st && chaves.conversas ? W.eventoDaMensagem(m) : null;
  if (!e) return;
  let id = W.ehGrupo(e.jid) ? W.idDaConversa(e.jid) : '';
  if (!id && /@s\.whatsapp\.net$/.test(e.jid)) id = W.idDaConversa(e.jid.split('@')[0].split(':')[0]);
  if (id) await mudarConversa(id, comMudanca(e));
}

/** As mensagens dos grupos (08/12/2026): só guardadas, com quem escreveu; o robô não responde nem avisa ninguém. */
const nomesDosGrupos = new Map();
/** No grupo, o participante pode vir só pelo código (LID): o telefone dele, se o WhatsApp já contou ao robô. */
async function comTelefone(m, donos) {
  const p = String((m && m.key && m.key.participant) || '');
  if (!/@lid$/.test(p) || (m.key && m.key.participantAlt)) return m;
  const pn = (donos && donos.get(p)) || (sock && sock.signalRepository && sock.signalRepository.lidMapping ? await sock.signalRepository.lidMapping.getPNForLID(p).catch(() => '') : '');
  return pn ? Object.assign({}, m, { key: Object.assign({}, m.key, { participantAlt: String(pn) }) }) : m;
}

async function guardarDoGrupo(m) {
  const g = st && chaves.conversas ? W.mensagemDoGrupo(await comTelefone(m)) : null;
  if (!g) return;
  if (!nomesDosGrupos.has(g.jid)) nomesDosGrupos.set(g.jid, await Promise.resolve().then(() => sock.groupMetadata(g.jid)).then(x => String(x.subject || ''), () => ''));
  esquecerONome(g.jid);
  await registrarNaConversa(g.jid, g.mensagem, null, '', nomesDosGrupos.get(g.jid), g.jid);
}

/** Reagir, apagar, editar e marcar como lida, pela conversa do nads (tipo W.TIPO_DA_ACAO). */
async function atenderAcao(p) {
  if (p.acao === 'zerar') {   // 22/12/2026: o Reiniciar do teste do Vitor; nunca a conversa de um cliente, e só ele
    if (!st) throw naoLigado();
    // 23/12/2026 (o Gustavo: "coloca o botão de resetar a conversa pra mim"): também os números de teste a mais das chaves (no
    // banco), para quem tem robô de PC (robosDePc.json); o celular do Vitor segue só dele
    const doVitor = String(p.conversa) === W.idDaConversa(W.NUMERO_QUE_REINICIA);
    const numero = doVitor ? W.NUMERO_QUE_REINICIA : chaves.numerosDeTeste.find(n => W.idDaConversa(n) === String(p.conversa));
    if (!numero) throw new Error('só a conversa do número de teste reinicia');
    const uid = String(p.criadoPorUid || '');
    if (doVitor ? uid !== DONO_DO_TESTE : !COM_ROBO_DE_PC.some(x => x.uid === uid)) throw new Error('só o dono do teste reinicia');
    await esquecerONumero(numero, true);
    return { status: 'concluido', concluidoEm: agoraIso() };
  }
  const c = await conversaDeQuemPede(p, p.conversa, p.mensagem);
  await esperarAConexao();
  if (estado.situacao !== 'conectado' || !sock) throw new Error('o WhatsApp do robô não está conectado');
  if (!chaves.liberado && !numerosDeTeste().some(t => W.mesmoNumero(t, c.numero))) throw new Error('o WhatsApp do robô ainda não foi liberado para clientes');
  const feito = { status: 'concluido', concluidoEm: agoraIso() };
  const jid = jidDaConversa(c);
  if (p.acao === 'lidas') {
    const quantas = Math.min(Number(c.naoLidas) || 0, 50);
    const novas = quantas ? (c.mensagens || []).filter(m => m.de === 'cliente' && m.wid).slice(-quantas) : [];
    if (novas.length) await sock.readMessages(novas.map(m => chaveDaMensagem(c, m)));
    await mudarConversa(String(p.conversa), () => ({ naoLidas: 0 }));
    return feito;
  }
  if (p.acao === 'transferir' || p.acao === 'encerrar' || p.acao === 'aceitar' || p.acao === 'devolver') { await mudarOAtendimento(p, c); return feito; }
  if (p.acao === 'frequente') { await mudarOFrequente(p, c); return feito; }
  if (p.acao === 'redirecionar') { await redirecionarAConversa(p, c); return feito; }
  const m = (c.mensagens || []).find(x => x.wid && x.wid === p.mensagem);
  if (!m || m.apagada) throw new Error('não achei a mensagem');
  const key = chaveDaMensagem(c, m);
  const evento = { alvo: m.wid, minha: true, quem: 'equipe', mudar: {} };
  if (p.acao === 'reagir') {
    evento.mudar.reacao = String(p.emoji || '').slice(0, 16);
    await sock.sendMessage(jid, { react: { text: evento.mudar.reacao, key } });
  } else if (p.acao === 'apagar') {
    if (m.de === 'cliente') throw new Error('só dá para apagar o que o escritório mandou');
    evento.mudar.apagada = true;
    await sock.sendMessage(jid, { delete: key });
  } else if (p.acao === 'editar') {
    const texto = String(p.texto || '').trim().slice(0, 3000);
    if (m.de !== 'equipe' || m.midia || !texto) throw new Error('essa mensagem não dá para editar');
    if (Date.now() - Date.parse(m.em) > W.EDITAR_ATE_MS) throw new Error('o WhatsApp só deixa editar por 15 minutos');
    evento.mudar.texto = texto;
    await sock.sendMessage(jid, { text: m.por === 'Celular' || m.semNome ? texto : W.comNomeDaPessoa(texto, m.por || '', setorAberto(c)), edit: key });
  } else if (p.acao === 'fixar' || p.acao === 'desafixar') {
    // fixar no alto da conversa (09/12/2026), para os dois lados, por 7 dias
    const fixa = p.acao === 'fixar';
    await sock.sendMessage(jid, fixa ? { pin: key, type: 1, time: W.FIXAR_POR_S } : { pin: key, type: 2 });
    evento.mudar.fixadaAte = fixa ? new Date(Date.now() + W.FIXAR_POR_S * 1000).toISOString() : '';
  } else throw new Error('ação desconhecida');
  await mudarConversa(String(p.conversa), comMudanca(evento));
  return feito;
}

/**
 * A empresa de verdade do número, para a conversa (08/12/2026: "pq ta com o nome torra torra?"): a empresa de teste só vale no
 * autoatendimento, não no nome de quem conversa.
 */
const empresasDaConversa = numero => empresasDoNumero(numero, false);
const ehOEscritorio = numero => W.mesmoNumero(W.NUMERO_DO_ESCRITORIO, String(numero));

/** As outras empresas do mesmo número, além da que está na conversa. */
async function outrasEmpresas(numero, codigo) {
  if (!codigo || W.ehGrupo(String(numero))) return [];
  return (await empresasDaConversa(numero)).filter(e => e.codigo !== codigo).map(e => ({ codigo: e.codigo, nome: e.nome }));
}

/** Quem responde a empresa no setor (os uids). */
async function responsaveisDe(codigo, setor) {
  const [cad] = await cadastrosDoCodigo(st.db, codigo, 1);
  return W.quemResponde(await equipeDoNads(), setor, cad ? (cad.responsaveis || {})[setor] : '');
}

/**
 * A resposta que saiu pelo celular ou pelo WhatsApp Web (08/12/2026): entra na conversa, tira a espera do balão, e o robô fica
 * quieto com esse cliente como se ela tivesse saído pelo nads. De qualquer número, menos grupo.
 */
async function guardarDoCelular(m) {
  const r = st && chaves.conversas ? W.lerMensagemMandada(m) : null;
  if (!r || r.tipo === 'outro') return;
  const empresas = await empresasDaConversa(r.numero);
  const { mensagem } = W.mensagemDoHistorico(m) || {};
  if (!mensagem) return;
  const atual = (await st.db.collection('solicitacoesEmail').doc(W.idDaConversa(r.numero)).get()).data();
  // a que o próprio robô mandou volta com o celular; sem o nome na frente (22/12/2026), só o id diz que não é do celular
  if (r.id && atual && (atual.mensagens || []).some(x => x.wid === r.id)) return;
  esquecerONome(r.numero);
  gravarAtendimento(r.numero, comFalaDaEquipe(r.numero, mensagem.texto, { pessoa: { uid: W.PELO_CELULAR, em: Date.now() } }));
  await registrarNaConversa(r.numero, mensagem, atual && atual.codigo ? null : empresas[0] || null);
  // o documento mandado pelo celular também na Área do Cliente (28/12/2026)
  if (r.arquivo && ENVIADO.ehDocumento(r.arquivo) && podeIrParaAArea(r.numero)) await naAreaDoCliente(r.numero, '', { nome: r.arquivo, buffer: await baixarMidia(m) });
}

/** As conversas do celular, com ou sem cadastro (08/12/2026, "libera todas as conversas do contabil"); com os grupos. */
/** do histórico completo do celular, só o que cabe na lista do nads (18/12/2026): o resto ficaria no banco sem aparecer */
const DIAS_DO_HISTORICO = 30;

async function trazerHistorico(h) {
  // a trava (liberado) é do que sai: guardar o que já estava no celular não manda nada a ninguém
  if (!st || !chaves.conversas) return;
  const donos = new Map([...donosPedidos, ...(h.lidPnMappings || []).map(x => [String(x.lid), String(x.pn)])]);
  // o nome de cada um na agenda do celular (ou no perfil)
  const nomes = new Map();
  for (const c of h.contacts || []) {
    const jid = [c.phoneNumber, donos.get(String(c.id)), c.id].find(x => /@s\.whatsapp\.net$/.test(String(x || '')));
    if (jid && (c.name || c.notify)) nomes.set(W.idDaConversa(String(jid).split('@')[0].split(':')[0]), String(c.name || c.notify));
  }
  for (const c of h.chats || []) if (c && W.ehGrupo(String(c.id)) && c.name) nomes.set(W.idDaConversa(String(c.id)), String(c.name));
  const porConversa = new Map();
  // com um Baixar antigo esperando (midiaAntiga), sem corte só na leva sob demanda (syncType ON_DEMAND): senão a mensagem que o celular mandou seria jogada fora
  const sobDemanda = baileys && baileys.proto && baileys.proto.HistorySync ? baileys.proto.HistorySync.HistorySyncType.ON_DEMAND : 6;
  const desde = Date.now() < semCorteAte && h.syncType === sobDemanda ? '' : new Date(Date.now() - DIAS_DO_HISTORICO * 86400000).toISOString();
  for (const m of h.messages || []) {
    const jid = String((m && m.key && m.key.remoteJid) || '');
    const g = W.mensagemDoGrupo(await comTelefone(m, donos));
    if (g) {
      if (!(String(g.mensagem.em || '') >= desde)) continue;
      // sem o nome no perfil, o da agenda do celular
      const pn = String((g.mensagem.participante && donos.get(g.mensagem.participante)) || '').split('@')[0].split(':')[0];
      if (pn && nomes.has(W.idDaConversa(pn)) && !(m && m.pushName)) g.mensagem.por = nomes.get(W.idDaConversa(pn));
      const id = W.idDaConversa(g.jid);
      if (!porConversa.has(id)) porConversa.set(id, { numero: g.jid, mensagens: [] });
      porConversa.get(id).mensagens.push(comChip(g.mensagem));
      continue;
    }
    const x = W.mensagemDoHistorico(donos.has(jid) ? Object.assign({}, m, { key: Object.assign({}, m.key, { remoteJidAlt: donos.get(jid) }) }) : m);
    if (!x || !(String(x.mensagem.em || '') >= desde)) continue;
    const id = W.idDaConversa(x.numero);
    if (!porConversa.has(id)) porConversa.set(id, { numero: x.numero, mensagens: [] });
    porConversa.get(id).mensagens.push(comChip(x.mensagem));   // o histórico vem do chip conectado (21/12/2026)
  }
  let trouxe = 0;
  for (const [id, c] of porConversa) {
    const empresa = (await empresasDoNumero(c.numero, false))[0] || null;
    const contato = contatoDe(c.numero);
    const vai = filaDaConversa.then(async () => {
      const ref = st.db.collection('solicitacoesEmail').doc(id);
      const atual = (await ref.get()).data() || null;
      const pessoas = empresa && !(atual && Array.isArray(atual.pessoas) && atual.pessoas.length) ? await responsaveisDe(empresa.codigo, 'contabil') : [];
      const nova = W.comHistorico(atual, c.numero, c.mensagens, empresa, pessoas, (contato && contato.nome) || nomes.get(id) || '');
      nova.outras = await outrasEmpresas(c.numero, nova.codigo);
      await ref.set(nova);
      pedirFoto(ref, nova);
      trouxe++;
    });
    filaDaConversa = vai.catch(err => { if (st) st.log('whatsapp: não trouxe uma conversa antiga:', err.message); });
    await filaDaConversa;
  }
  if ((h.messages || []).length) st.log('whatsapp: trouxe ' + trouxe + ' conversa(s) do celular (' + h.messages.length + ' mensagens lidas)');
}

/**
 * O cliente espera uma pessoa (08/12/2026, "o responsavel pela empresa vai responder"): marca na conversa quem deve responder
 * (esperaDe), e ela aparece no balão do nads dessa pessoa. opcoes: pessoa (o uid de quem já está conversando), codigo (a
 * empresa do pedido) e semAviso (a tarefa já avisa no celular). Só o primeiro pedido avisa; o "ok" e o "obrigado" não contam.
 */
function esperarResposta(r, motivo, opcoes = {}) {
  // a figurinha (o joinha, o "obrigado") vale como o ok de texto: não espera ninguém nem avisa no celular (19/12/2026)
  if (!chaves.conversas || simulacao.getStore() || (!motivo && ((r.tipo === 'texto' && W.ehOkOuObrigado(r.texto)) || (r.tipo === 'outro' && r.texto === 'Figurinha')))) return Promise.resolve();
  const vai = filaDaConversa.then(async () => {
    const ref = st.db.collection('solicitacoesEmail').doc(W.idDaConversa(r.numero));
    const c = (await ref.get()).data();
    if (!c) return;
    // já espera alguém: nada muda, a não ser que ninguém dali veja mais o Nadszap (22/12/2026)
    const espera = Array.isArray(c.esperaDe) ? c.esperaDe.map(String) : [];
    if (espera.length && (await quemVe(espera)).some(u => espera.includes(u))) { if (!opcoes.semStatus) await avisarDoStatus(ref, c, r, espera, espera); return; }
    // a última coisa que foi a este número diz o setor; se foi uma resposta da equipe, continua com quem respondeu
    const caminho = W.pedidoRespondido(conversas, r.numero, Date.now());
    const ultimo = caminho ? (await st.db.doc(caminho).get()).data() || {} : {};
    let uids = [opcoes.pessoa || (ultimo.origem === 'conversa' ? String(ultimo.criadoPorUid || '') : '')].filter(Boolean);
    // o atendimento frequente (21/12/2026): a pessoa da marca; sem ela, o setor da marca
    const freq = W.lerFrequente(c.frequente);
    if (freq && freq.pessoa && !opcoes.pessoa) uids = [freq.pessoa];
    // com o protocolo aberto (10/12/2026), quem cuida dele
    const aberto = W.lerAtendimento(c.atendimento);
    if (!uids.length && aberto && aberto.status === 'aberto' && aberto.responsaveis.length) uids = aberto.responsaveis.slice();
    if (!uids.length && !c.codigo && !opcoes.codigo && W.setorQueResponde(ultimo.origem) === 'contabil') { uids = W.quemCuidaDosSemCadastro(await equipeDoNads()); opcoes.semAviso = true; }
    if (!uids.length) {
      const setor = freq ? freq.setor : W.setorQueResponde(ultimo.origem);
      uids = await responsaveisDe(opcoes.codigo || c.codigo, setor);
    }
    const setorDele = aberto && aberto.status === 'aberto' ? aberto.setor : null;
    const pedidos = uids;
    uids = await quemCuida(r.numero, uids, setorDele);
    if (!uids.length) { st.log('whatsapp: ninguém para responder', c.empresa); return; }
    await ref.update({ ...W.espera(uids), pessoas: W.pessoasDaConversa(c.pessoas, uids) });
    if (!opcoes.semAviso) for (const uid of uids) avisarNoCelular(uid, { nome: c.empresa }, { motivo: motivo || c.ultimaTexto || 'mandou mensagem' }, false);
    if (!opcoes.semStatus) await avisarDoStatus(ref, c, r, pedidos, uids, setorDele);
  });
  filaDaConversa = vai.catch(err => { if (st) st.log('whatsapp: não marquei quem responde:', err.message); });
  return filaDaConversa;
}

/**
 * O cliente escreveu e quem cuida dele está fora ou ausente (23/12/2026): a Sona diz isso, uma vez por status
 * (avisoDoStatus na conversa). Só marca aqui, dentro da fila; o envio vai para a fila dele, sem esperar (o enviar também guarda
 * na conversa). Grupo, número do escritório e robô ainda não liberado: nada.
 */
async function avisarDoStatus(ref, c, r, pedidos, finais, setor) {
  if (!chaves.autoatendimento || (!chaves.liberado && !deTeste(r.numero)) || W.ehGrupo(String(r.numero)) || ehOEscritorio(r.numero)) return;
  if (Object.keys(atendimentos).some(n => Number((atendimentos[n] || {}).bloqueadoAte) > Date.now() && W.mesmoNumero(n, r.numero))) return;   // no bloqueio de 30 minutos a Sona não fala
  const aviso = await avisoDoStatus(pedidos, finais, setor);
  if (!aviso || c.avisoDoStatus === aviso.chave) return;
  await ref.update({ avisoDoStatus: aviso.chave });
  emOrdem(() => enviar(r.numero, { text: aviso.completo }, true)).catch(err => st.log('whatsapp: não avisei do status da equipe:', err.message));
}

/** A mensagem que chegou, na conversa do número (com ou sem cadastro; guardar não manda nada, então a trava não conta). */
async function guardarNaConversa(r, agora, m) {
  const empresas = await empresasDaConversa(r.numero);
  const conversa = atendimentos[r.numero] || null;
  const empresa = (conversa && conversa.empresa && empresas.find(e => e.codigo === conversa.empresa.codigo)) || empresas[0] || null;
  const t = r.voto ? W.textoDoVoto(r.voto) : W.textoNaConversa(r);
  const midia = W.midiaDaMensagem(m), cita = W.citacaoDa(m), encaminhada = W.foiEncaminhada(m), link = W.previaDoLink(m);
  await registrarNaConversa(r.numero, { de: 'cliente', texto: t || '(mensagem)', em: r.em || new Date(agora).toISOString(), wid: r.id, ...(midia ? { midia } : {}), ...(cita ? { cita } : {}), ...(encaminhada ? { encaminhada } : {}), ...(link ? { link } : {}) }, empresa, '', String((m && m.pushName) || ''), String((m && m.key && m.key.remoteJid) || ''));
}

/**
 * O áudio do cliente (chave audio, 28/11/2026): baixa, o Gemini transcreve e o texto segue como se ele tivesse escrito (o
 * menu ou o Claude). Áudio longo demais ou sem fala fica só no celular. O teste troca o transcrever por um de mentira.
 */
let transcrever = async (buffer, mime) => {
  const chave = require('./ia-atendente').lerChave();
  if (!chave) throw new Error('o robô está sem a chave do Gemini');
  const { GoogleGenAI } = require('@google/genai');
  const ai = new GoogleGenAI({ apiKey: chave });
  // o primeiro modelo da lista; o seguinte só quando o modelo não existe mais (30/11/2026), nunca no erro da cota
  let ultimo = null;
  for (const model of W.MODELOS_DA_TRANSCRICAO) {
    try {
      const r = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: String(mime || 'audio/ogg').split(';')[0], data: buffer.toString('base64') } }, { text: W.PEDIDO_DE_TRANSCRICAO }] }],
      });
      return r.text;
    } catch (err) {
      ultimo = err;
      if (!W.modeloIndisponivel(err && err.message) && !W.modeloCheio(err && err.message)) throw err;
      if (st) st.log('whatsapp: o modelo', model, 'não está disponível; tento o próximo');
    }
  }
  throw ultimo || new Error('nenhum modelo de transcrição disponível');
};
async function atenderAudio(m, r, agora, comPessoa) {
  const teste = deTeste(r.numero);
  if (!chaves.liberado && !teste) return;
  // só de número de cliente (30/11/2026). Desde 23/12/2026 ("pode entender áudio"), também o de quem não tem cadastro, enquanto é a
  // Sona que conversa com ele; com a equipe, ou já passado a ela, o áudio nem é baixado
  if (!(await empresasDoNumero(r.numero, teste)).length) {
    const g = lerAtendimento(r.numero) || {};
    if (!chaves.conversas || comPessoa || W.ehGrupo(String(r.numero)) || (g.semCadastro === 'passou' && agora - Number(g.avisoEm || 0) < W.PERGUNTA_VALE_MS)) return;
    await comDigitando(r.numero, () => ouvirSemCadastro(m, r, agora));
    return;
  }
  // o freio do Gemini: por dia, no total e por número; passou, pede para escrever (uma vez no dia)
  const freio = W.contarAudio(lerJson(ARQUIVO_DOS_AUDIOS), diaDeBrasilia(agora), r.numero);
  guardarJson(ARQUIVO_DOS_AUDIOS, freio.contagem, 'a contagem dos áudios');
  if (!freio.pode) {
    st.log('whatsapp: áudio de', R.numeroFormatado(r.numero), 'não transcrito: passou o limite do dia');
    if (freio.avisar) await enviar(r.numero, { text: W.TEXTO_AUDIO_DEMAIS }, true).catch(err => st.log('whatsapp: não avisei do limite do áudio -', err.message));
    await esperarResposta(r, 'mandou um áudio que o robô não transcreveu (passou o limite do dia)');   // 19/12/2026: a equipe ouve
    return;
  }
  const buffer = await baixarMidia(m);
  const motivo = W.motivoParaNaoTranscrever(Number(r.duracao) || 0, buffer ? buffer.length : 0);
  if (motivo) { st.log('whatsapp: áudio de', R.numeroFormatado(r.numero), 'não transcrito:', motivo); await esperarResposta(r, 'mandou um áudio que o robô não transcreveu (' + motivo + ')'); return; }
  let falhou = false;
  const t = W.transcricaoLimpa(await transcrever(buffer, r.mime).catch(err => { falhou = true; st.log('whatsapp: a transcrição falhou:', err.message); return ''; }));
  if (falhou) {
    // a cota do Gemini gratuito acabou (ou ele caiu): o cliente fica sabendo, uma vez no dia
    const c = W.contagemDeHoje(lerJson(ARQUIVO_DOS_AUDIOS), diaDeBrasilia(agora));
    if (W.avisarDoAudio(c, r.numero)) await enviar(r.numero, { text: W.TEXTO_AUDIO_FALHOU }, true).catch(() => {});
    guardarJson(ARQUIVO_DOS_AUDIOS, c, 'a contagem dos áudios');
    await esperarResposta(r, 'mandou um áudio que o robô não transcreveu (a transcrição falhou)');
    return;
  }
  if (!t) { await esperarResposta(r, 'mandou um áudio que o robô não transcreveu (sem fala)'); return; }
  st.log('whatsapp: áudio de', R.numeroFormatado(r.numero), 'transcrito (' + t.length + ' letras)');
  if (chaves.conversas) registrarNaConversa(r.numero, { de: 'cliente', texto: '(áudio, transcrito) ' + t, em: new Date(agora).toISOString() });
  // com uma pessoa na conversa, ela lê a transcrição e responde
  if (!comPessoa) await atender(Object.assign({}, r, { tipo: 'texto', texto: t }), agora);
}

/** O áudio de quem não tem cadastro: vira o texto que ele escreveria. Não deu para ouvir: a Sona pede para escrever. */
async function ouvirSemCadastro(m, r, agora) {
  const freio = W.contarAudio(lerJson(ARQUIVO_DOS_AUDIOS), diaDeBrasilia(agora), r.numero);
  guardarJson(ARQUIVO_DOS_AUDIOS, freio.contagem, 'a contagem dos áudios');
  let t = '', motivo = freio.pode ? '' : 'passou o limite do dia';
  if (!motivo) {
    try {
      const buffer = await baixarMidia(m);
      motivo = W.motivoParaNaoTranscrever(Number(r.duracao) || 0, buffer ? buffer.length : 0);
      if (!motivo) { t = W.transcricaoLimpa(await transcrever(buffer, r.mime)); if (!t) motivo = 'sem fala'; }
    } catch (err) { motivo = err.message; }
  }
  if (!t) {
    st.log('whatsapp: áudio de', R.numeroFormatado(r.numero), '(sem cadastro) não transcrito:', motivo);
    if (freio.pode || freio.avisar) await enviar(r.numero, { text: W.AUDIO_SEM_CADASTRO }, true).catch(err => st.log('whatsapp: não pedi para escrever -', err.message));
    return;
  }
  st.log('whatsapp: áudio de', R.numeroFormatado(r.numero), '(sem cadastro) transcrito (' + t.length + ' letras)');
  registrarNaConversa(r.numero, { de: 'cliente', texto: '(áudio, transcrito) ' + t, em: new Date(agora).toISOString() });
  await atender(Object.assign({}, r, { tipo: 'texto', texto: t }), agora);
}

/** A mídia da mensagem (o PDF, a foto) em bytes, pela Baileys. O teste troca por uma de mentira. */
let baixarMidia = async m => baileys.downloadMediaMessage(m, 'buffer', {}, { logger: registro(), reuploadRequest: sock.updateMediaMessage });

/**
 * O arquivo que o cliente mandou vai para o Drive (chave arquivos, 27/11/2026): pelo envio do formulário do Mandei
 * (enviosSecretario + partes; o robo/envios-do-nads.js grava). Só de número do cadastro (ou de teste, como a empresa de
 * teste); a resposta a um Mandei (o último pedido a este número) entra no ticket. Uma confirmação a cada 2 minutos.
 */
/** quieto: uma pessoa está na conversa; o arquivo vai para o Drive, mas o robô não responde (09/12/2026) */
async function guardarArquivo(m, r, agora, quieto) {
  const teste = deTeste(r.numero);
  if (!chaves.liberado && !teste) return;
  // o número do próprio escritório não é cliente (09/12/2026: a foto que a equipe encaminhou foi para a pasta da empresa de
  // teste, "nao faz sentido"); o celular de teste continua guardando na empresa de teste
  if (ehOEscritorio(r.numero)) return;
  const empresas = await empresasDoNumero(r.numero, teste);
  let conversa = W.semOutraEmpresa(atendimentos[r.numero] || null, empresas.map(e => e.codigo));
  // a legenda diz de qual empresa é ("extrato da Padaria Boa"): vale mais que a guardada (28/12/2026)
  const dita = empresas.length > 1 ? W.empresaDita(r.texto || '', empresas) : null;
  if (dita) { conversa = comEmpresaDita(conversa, dita, agora); gravarAtendimento(r.numero, conversa); }
  // com mais de uma empresa no número, a escolhida no menu só vale por um dia (09/12/2026): depois, a equipe confere
  const escolhida = conversa && conversa.empresa && (empresas.length === 1 || agora - (conversa.menuEm || 0) < 864e5 || empresaEhCerta(r.numero, conversa.empresa.codigo, empresas)) ? empresas.find(e => e.codigo === conversa.empresa.codigo) : null;
  // "esse não é da Padaria Boa": a guardada não serve, e a equipe confere
  const negou = !!escolhida && empresas.length > 1 && W.empresasNoTexto(r.texto || '', empresas).some(x => x.negada && x.e.codigo === escolhida.codigo);
  const empresa = negou ? null : escolhida || (empresas.length === 1 ? empresas[0] : null);
  if (!empresa) {
    // número fora do cadastro (fica só no celular) ou em mais de uma empresa (a equipe confere: o arquivo não vai para a pasta errada)
    if (empresas.length > 1) await avisarAEquipe(empresas[0], r, 'mandou um arquivo (' + (r.arquivo || r.tipo) + ') e o número está em mais de uma empresa');
    return;
  }
  const buffer = await baixarMidia(m);
  const motivo = W.motivoParaNaoGuardar(r.tipo, buffer ? buffer.length : 0);
  if (motivo) { st.log('whatsapp: arquivo de', empresa.nome, 'não guardado:', motivo); return; }
  // a resposta a um Mandei: a última mensagem do robô a este número foi o link de um ticket
  let ticketDoMandei = '';
  const caminho = W.pedidoRespondido(conversas, r.numero, agora);
  if (caminho) {
    const p = (await st.db.doc(caminho).get()).data() || {};
    if (p.origem === 'mandei' && typeof p.link === 'string' && p.link) ticketDoMandei = p.link;
  }
  const nome = W.nomeDoArquivoRecebido(r, r.mime || '', agora);
  const envio = W.envioDoArquivoRecebido({ empresa, nome, tamanho: buffer.length, agora, ticketDoMandei: ticketDoMandei || undefined });
  const ref = await st.db.collection('enviosSecretario').add(envio);
  const pedaco = W.PEDACO_DO_ARQUIVO_RECEBIDO;
  for (let n = 0; n < envio.partes; n++) await ref.collection('partes').doc(String(n)).set({ dados: buffer.subarray(n * pedaco, (n + 1) * pedaco) });
  await ref.update({ status: 'pendente' });
  // também em Documentos › Enviados da Área (28/12/2026): só com a empresa certa. Um DAS que ele mande não vira guia a pagar
  // a legenda ou o nome do arquivo citam outra empresa dele: na dúvida, fica só na pasta
  const duvida = empresas.length > 1 && W.empresasNoTexto((r.texto || '') + ' | ' + (r.arquivo || ''), empresas).some(x => !x.negada && x.e.codigo !== empresa.codigo);
  if (!duvida && podeIrParaAArea(r.numero) && empresaEhCerta(r.numero, empresa.codigo, empresas)) {
    void ENVIADO.publicarEnviado(st.db, { empresas: [{ codigo: empresa.codigo }], arquivos: [{ nome, buffer }], area: 'contabil', em: new Date(agora).toISOString(), canal: 'WhatsApp (do cliente)' }, st.log,
      { lerGuia: async () => null, aceita: ENVIADO.ehDocumentoOuFoto, extra: { doCliente: true, canal: 'whatsapp' } }).catch(err => st.log('whatsapp: o arquivo do cliente não foi para a Área:', err.message));
  }
  if (ticketDoMandei) {
    // na lista do formulário, como o anexo pelo link (sem a pergunta: veio pelo WhatsApp)
    const link = st.db.collection('ticketsLinks').doc(ticketDoMandei);
    const atual = (await link.get()).data() || {};
    const arquivos = (Array.isArray(atual.arquivos) ? atual.arquivos : []).concat([{ id: ref.id, nome: nome.slice(0, 200), tamanho: buffer.length, itemId: '', enviadoEm: new Date(agora).toISOString() }]);
    await link.update({ arquivos });
  }
  const h = W.historicoCom((conversa && conversa.historico) || [], { de: 'cliente', texto: '(mandou o arquivo ' + nome + ')' });
  const confirmar = !conversa || !conversa.confirmouEm || agora - conversa.confirmouEm > W.CONFIRMACAO_DE_NOVO_MS;
  atendimentos[r.numero] = Object.assign({}, W.CONVERSA_NOVA, conversa || {}, { empresa, historicoDe: empresa.codigo, empresas: [], historico: h }, confirmar ? { confirmouEm: agora } : {});
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  contar({ tipo: 'arquivo' });
  st.log('whatsapp: arquivo de ' + empresa.nome + ' para o Drive' + (ticketDoMandei ? ' (Mandei)' : '') + ': ' + nome);
  const texto = W.textoDoArquivoRecebido(nome, !!ticketDoMandei);
  if (confirmar && !quieto) await enviar(r.numero, { text: texto }, true);
  return confirmar ? texto : '';   // quem calou o robô por causa da legenda manda depois, se precisar
}

/** A resposta vai para o último pedido mandado a este número (7 dias), até MAX_RESPOSTAS_POR_PEDIDO. */
async function guardarResposta(r, agora) {
  const caminho = W.pedidoRespondido(conversas, r.numero, agora);
  if (!caminho) return;
  const c = Object.values(conversas).find(x => x.caminho === caminho);
  if (!c || (c.n || 0) >= W.MAX_RESPOSTAS_POR_PEDIDO) return;
  c.n = (c.n || 0) + 1;
  guardarJson(ARQUIVO_DAS_CONVERSAS, conversas, 'as conversas');
  const resposta = W.respostaParaGravar(r, agoraIso());
  await st.db.doc(caminho).set({
    // um mapa (r1, r2...) com o merge: junta sem ler o pedido e sem o FieldValue (a tela põe em ordem pela chave)
    respostas: { ['r' + c.n]: resposta }, respondidoEm: resposta.em, ultimaResposta: W.textoDaResposta(resposta).slice(0, 200),
  }, { merge: true });
  st.log('whatsapp: resposta de', R.numeroFormatado(r.numero), 'guardada no pedido');
}

/**
 * As empresas do número no cadastro do Entregas (o arquivo local do vigia); os números de teste são a empresa de teste.
 * 18/12/2026: o contato registrado com empresa(s) manda, em todos os caminhos (atendimento, arquivo, áudio, avisos, conversa):
 * o telefone que ficou no cadastro de outra empresa (um teste antigo) não entra. A empresa do contato que não está entre os
 * clientes ativos não vale para o robô (sem nenhuma ativa, o número fica sem empresa, como quem não tem cadastro).
 */
async function empresasDoNumero(numero, teste) {
  const snap = await require('./clientes-cache').clientesAtivos(st.db);
  // 21/12/2026 ("tá como Dornas mas tá caindo Torra Torra"): o número de teste que foi registrado como contato de uma empresa
  // fala como essa empresa; só o número de teste sem contato (ou contato sem empresa) cai na empresa de teste
  const contato = contatoDe(numero);
  const doContato = ((contato && contato.empresas) || []).map(x => x.codigo);
  if (doContato.length) teste = false;
  // o WhatsApp de Empresas › Contato (22/12/2026, a prova): os envios saem para ele, e quem respondia por ele era "sem cadastro"
  let doCadastro = [];
  if (!teste && !doContato.length) try { doCadastro = require('./area-cliente').cadastrosOuvidos().filter(x => x && x.contato && W.mesmoNumero(W.numeroDoWhatsapp(x.contato.whatsapp), numero)).map(x => String(Number(x.codigo))); } catch (e) { doCadastro = []; }
  const lista = [];
  snap.forEach(d => {
    const c = d.data() || {};
    const codigo = String(c.codigoOrigem || '').trim();
    if (!codigo) return;
    const casa = teste ? !!chaves.empresaDeTeste && codigo === chaves.empresaDeTeste
      : doContato.length ? doContato.includes(codigo) : W.mesmoNumero(W.numeroDoWhatsapp(c.telefone), numero) || doCadastro.includes(String(Number(codigo)));
    if (casa && !lista.some(e => e.codigo === codigo)) lista.push({ codigo, nome: String(c.nome || '').trim() || 'Cliente ' + codigo, clienteId: d.id });
  });
  // na ordem do contato
  if (doContato.length) lista.sort((a, b) => doContato.indexOf(a.codigo) - doContato.indexOf(b.codigo));
  return lista.slice(0, 9);
}

/**
 * Pede ao Claude do PC do escritório (robo/whatsapp-claude.js, no claude-do-pc.js) que escreva a resposta ao cliente: deixa
 * a pergunta em whatsappInterpretacoes/{id} (modo 'escrever'), espera até ESPERA_DO_CLAUDE_MS e apaga. Devolve a saída do
 * Claude (texto) ou null (o PC desligado, o Claude sem limite, sem resposta). O teste troca por um de mentira.
 */
const PC_PEGA_MS = 10000;
let perguntarAoClaude = async pergunta => {
  const ref = await st.db.collection('whatsappInterpretacoes').add({ status: 'pendente', modo: 'escrever', pergunta, criadoEm: agoraIso() });
  try {
    return await new Promise(ok => {
      let parar = () => {};
      const fim = setTimeout(() => { parar(); ok(null); }, W.ESPERA_DO_CLAUDE_MS);
      // o PC do escritório pega a pergunta em instantes (status 'interpretando'): sem isso em PC_PEGA_MS, está desligado e o
      // cliente não espera os 40 s (18/12/2026: o "torra torra?" pareceu sem resposta)
      let pegou = false;
      const ninguem = setTimeout(() => { if (!pegou) { clearTimeout(fim); parar(); ok(null); } }, PC_PEGA_MS);
      parar = ref.onSnapshot(s => {
        const d = s.data() || {};
        if (d.status && d.status !== 'pendente') { pegou = true; clearTimeout(ninguem); }
        if (d.status !== 'feito' && d.status !== 'erro') return;
        clearTimeout(fim); parar();
        ok(d.status === 'feito' && typeof d.saida === 'string' ? d.saida : null);
      }, () => { clearTimeout(fim); clearTimeout(ninguem); ok(null); });
    });
  } finally {
    await ref.delete().catch(() => {});
  }
};

// ---------- o atendimento com protocolo (10/12/2026, core whatsappProtocolo.ts) ----------
// "vamos usar um numero so para o contabil e fiscal, entao precisamos montar um sistema de encaminhamento e protocolo" (o
// dono; "dp tambem"): o cliente escolhe o setor no menu, o robô abre o protocolo e avisa quem cuida dele na empresa.

/** O próximo número de protocolo: o contador (config/whatsappProtocolo) numa transação, um por ano. */
async function novoProtocolo() {
  const ref = st.db.collection('config').doc(W.CONTADOR_DO_PROTOCOLO);
  return st.db.runTransaction(async tx => {
    const s = await tx.get(ref);
    const p = W.proximoProtocolo(s.exists ? s.data() : null, new Date());
    tx.set(ref, p.contador, { merge: true });
    return p.protocolo;
  });
}

/** Quem recebe o atendimento do setor na empresa (o responsável do cadastro; sem ele, o setor inteiro). */
async function quemRecebe(codigo, setor) {
  return quemVe(await quemReceberia(codigo, setor), setor);
}
/** O mesmo, sem olhar quem está fora nem quem abre o Nadszap (para dizer ao cliente que o responsável está de férias). */
async function quemReceberia(codigo, setor) {
  const [cad] = await cadastrosDoCodigo(st.db, codigo, 1);
  return W.quemRecebeOAtendimento(await equipeDoNads(), setor, cad ? (cad.responsaveis || {})[setor] : '');
}

/** Os nomes de quem cuida, para o cliente (até 2; o setor inteiro fica "a equipe"). */
async function nomesDe(uids) {
  if (!uids.length || uids.length > 2) return [];
  const equipe = await equipeDoNads();
  return uids.map(u => (equipe.find(p => p.uid === u) || {}).nome).filter(Boolean).map(String);
}

/** O setor quando o cliente não escolheu (o "não entendi" 2x, o Claude): o da última coisa que foi a ele; sem ela, o Contábil. */
async function setorDeduzido(numero) {
  const caminho = W.pedidoRespondido(conversas, numero, Date.now());
  const ultimo = caminho ? (await st.db.doc(caminho).get()).data() || {} : {};
  return W.setorQueResponde(ultimo.origem);
}

/**
 * Abre o atendimento com protocolo do número (ou retoma o aberto: o mesmo setor avisa de novo; outro setor encaminha, com o
 * mesmo número; `pessoas`: os uids de quem o cliente pediu pelo nome), grava na conversa quem cuida e avisa no celular. Devolve { atendimento, texto, setor, uids } (o texto ao
 * cliente: quem chama manda) ou null sem a conversa guardada (a chave conversas desligada): aí fica o aviso de antes.
 */
async function abrirAtendimento(e, r, { setor, naoEntendi = false, motivo = '', pessoas = [], pedido = [], disse = '', nome = null } = {}) {
  if (!chaves.conversas) return null;
  const id = W.idDaConversa(r.numero);
  const ref = st.db.collection('solicitacoesEmail').doc(id);
  const doc = (await ref.get()).data();
  if (!doc) return null;
  // o atendimento frequente não abre protocolo (21/12/2026): fica o aviso de antes, sem número
  if (W.lerFrequente(doc.frequente)) return null;
  const atual = W.lerAtendimento(doc.atendimento);
  // sem saber o setor, o atendimento aberto fica onde está (10/12/2026: ia sempre para o Contábil)
  const s = W.ehSetor(setor) ? setor : atual && atual.status === 'aberto' ? atual.setor : await setorDeduzido(r.numero).catch(() => 'contabil');
  const agora = new Date();
  const fora = W.foraDoHorario(agora.getTime());
  const continua = !!atual && atual.status === 'aberto' && atual.setor === s;
  const chamados = pessoas.length ? pessoas : continua ? atual.responsaveis : await quemReceberia(e.codigo, s);
  pessoas = await quemCuida(r.numero, pessoas, s);
  const quem = async () => (pessoas.length ? pessoas.slice() : quemRecebe(e.codigo, s));
  // quem cuida já é quem o cliente pediu?
  const comQuemPediu = a => !pessoas.length || (a.responsaveis.length > 0 && a.responsaveis.every(u => pessoas.includes(u)));
  let atendimento;
  let texto;
  let novo = false;
  if (atual && atual.status === 'aberto' && atual.setor === s && comQuemPediu(atual)) {
    // o mesmo setor de novo: continua com quem já cuida (pode ter sido passado a uma pessoa)
    const seguem = await quemVe(atual.responsaveis, s);
    atendimento = seguem.length ? (seguem === atual.responsaveis ? atual : Object.assign({}, atual, { responsaveis: seguem })) : Object.assign({}, atual, { responsaveis: await quem() });
    texto = W.textoDoProtocoloAberto({ protocolo: atual.protocolo, setor: s, nomes: await nomesDe(atendimento.responsaveis), fora, jaAberto: true });
  } else if (atual && atual.status === 'aberto') {
    const uids = await quem();
    atendimento = W.atendimentoEncaminhado(atual, s, uids, agora, 'cliente');
    texto = W.textoDoEncaminhado(atual.protocolo, s, await nomesDe(uids));
  } else {
    const uids = await quem();
    atendimento = W.atendimentoAberto(await novoProtocolo(), s, uids, agora);
    novo = true;
    texto = W.textoDoProtocoloAberto({ protocolo: atendimento.protocolo, setor: s, nomes: await nomesDe(uids), fora, naoEntendi });
  }
  // a empresa, só quando é certa (28/12/2026): é ela que leva o atendimento à Área do Cliente. O mesmo protocolo com o assunto de
  // outra empresa deixa de ser de uma só
  if (novo && !simulacao.getStore() && empresaEhCerta(r.numero, String(e.codigo), await empresasDoNumero(r.numero, deTeste(r.numero)).catch(() => []))) atendimento = Object.assign({}, atendimento, { codigo: String(e.codigo), empresa: String(e.nome || '') });
  else if (!novo && atendimento.codigo && atendimento.codigo !== String(e.codigo)) { atendimento = Object.assign({}, atendimento); delete atendimento.codigo; delete atendimento.empresa; }
  // o resumo do que o cliente quer, para quem vai assumir (21/12/2026): soma ao que já havia no protocolo aberto
  atendimento = W.comPedido(atendimento, pedido, disse);
  const uids = atendimento.responsaveis;
  // quem ele chamou (ou quem cuida da empresa) está fora ou ausente (23/12/2026): o porquê vem antes do protocolo
  const aviso = await avisoDoStatus(chamados, uids, s);
  if (aviso) texto = aviso.curto + '\n\n' + texto;
  await mudarConversa(id, c => {
    // o encerrado vai para os antigos quando um novo abre
    const antes = W.lerAtendimento(c.atendimento);
    const antigos = antes && antes.status === 'encerrado' && antes.protocolo !== atendimento.protocolo
      ? [antes].concat(Array.isArray(c.atendimentos) ? c.atendimentos : []).slice(0, W.MAX_ATENDIMENTOS_ANTIGOS) : (Array.isArray(c.atendimentos) ? c.atendimentos : []);
    return Object.assign({ atendimento, atendimentos: antigos, pessoas: W.pessoasDaConversa(c.pessoas, uids) }, uids.length ? W.espera(uids) : {}, aviso ? { avisoDoStatus: aviso.chave } : {});
  });
  // no almoço o celular não toca: na volta, a espera do aceite chama
  for (const uid of uids) if (!todosNoAlmoco([uid])) avisarNoCelular(uid, { nome: e.nome }, { motivo: 'Protocolo ' + atendimento.protocolo + ' (' + W.NOME_DO_SETOR[s] + ')' + (motivo ? ': ' + motivo : '') }, false);
  await comecarAEspera(id, r.numero, atendimento, nome);
  st.log('whatsapp: protocolo ' + atendimento.protocolo + ' de ' + e.nome + ' com o ' + W.NOME_DO_SETOR[s] + ' (' + uids.length + ' pessoa(s))');
  return { atendimento, texto, setor: s, uids, novo, aviso };
}

/**
 * Transferir (para outro setor, ou para uma pessoa dele) e encerrar, pela conversa do nads (10/12/2026). O cliente é avisado;
 * no encerramento, com a chave avaliacao, vem a pesquisa de satisfação (a nota fica no atendimento).
 */
async function mudarOAtendimento(p, c) {
  const a = W.lerAtendimento(c.atendimento);
  if (!a || a.status !== 'aberto') throw new Error('a conversa não tem atendimento aberto');
  const id = String(p.conversa);
  const por = String(p.criadoPor || 'Equipe').slice(0, 80);
  const agora = new Date();
  if (p.acao === 'aceitar') {
    // o pedido na tela (10/12/2026): quem aceita passa a cuidar sozinho e o cliente fica sabendo
    const uid = String(p.criadoPorUid || '');
    if (!uid) throw new Error('não sei quem aceitou');
    if (a.aceitoPor) {
      // o Ciente (21/12/2026): quem já recebeu como dono leu a nota de passagem; ela sai do alto, nada ao cliente
      if (a.aceitoPor.uid === uid) {
        if (a.passagem) await mudarConversa(id, x => { const a2 = W.lerAtendimento(x.atendimento); return a2 && a2.protocolo === a.protocolo ? { atendimento: W.passagemLida(a2) } : null; });
        return;
      }
      throw new Error((a.aceitoPor.nome || 'outra pessoa') + ' já aceitou este atendimento');
    }
    await mudarConversa(id, x => Object.assign({ atendimento: W.atendimentoAceito(a, { uid, nome: por }, agora), pessoas: W.pessoasDaConversa(x.pessoas, [uid]) }, W.espera([uid])));
    pararAEspera(id);
    agoraEDaPessoa(c.numero, uid);
    await tarefaDoProtocolo(a.protocolo, { uid, por });
    const pode = chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, c.numero));
    // a Sona só se despede se foi ela que conversou, e uma vez: na transferência, quem chega depois é só apresentado
    const conversou = !(a.passos || []).some(x => x.tipo === 'aceito') && (c.mensagens || []).some(m => m.de === 'robo' && agora - new Date(m.em) < W.PERGUNTA_VALE_MS);
    const antes = lerAtendimento(c.numero);
    if (pode) await emOrdem(() => enviar(c.numero, { text: W.textoDoAceito(por, W.vozDaSona(Math.random(), antes && antes.ditas), conversou) }, true));
    st.log('whatsapp: protocolo ' + a.protocolo + ' aceito por ' + por);
    return;
  }
  if (p.acao === 'transferir') {
    // a transferência (21/12/2026, o desenho aprovado pelo dono): setor, pessoa (opcional) e a nota de passagem (obrigatória, só
    // a equipe vê). Com a pessoa, ela já é a dona; sem ela, a fila do setor (todos avisados; o primeiro Aceitar vira o dono)
    if (!W.ehSetor(p.setor)) throw new Error('setor inválido');
    const nota = String(p.nota || '').trim().slice(0, W.MAX_NOTA_DE_PASSAGEM);
    if (!nota) throw new Error('escreva a nota de passagem');
    // aceito, só para outro setor; antes do aceite, também para o colega ou para todos do mesmo (23/12/2026, o Vitor)
    if (!W.podeRepassar(a, p.setor)) throw new Error(W.NAO_PODE_REPASSAR);
    const mudouDeSetor = p.setor !== a.setor;
    const equipe = await equipeDoNads();
    const nomeDe = uid => W.nomeCurto(String((equipe.find(x => x.uid === uid) || {}).nome || ''));
    const saiu = W.quemCuidaSozinho(a);
    let uids;
    let dono = null;
    if (p.pessoa) {
      const u = equipe.find(x => x.uid === String(p.pessoa) && x.ativo !== false);
      if (!u) throw new Error('não achei essa pessoa na equipe');
      if (!nadszapParaAEquipe && !W.quemAbreONadszap(equipe).includes(u.uid)) throw new Error(W.nomeCurto(String(u.nome || '')) + ' não abre a Sona: ela é dos Diretores e do Fiscal');
      uids = [u.uid];
      // o colega do mesmo setor recebe o pedido e aceita, como quem foi chamado primeiro
      if (mudouDeSetor) dono = { uid: u.uid, nome: String(u.nome || '') };
    } else {
      // "todos do setor": menos quem está passando; só quem abre o Nadszap (osDoSetor)
      const sai = u => !mudouDeSetor && (u === saiu || u === String(p.criadoPorUid || ''));
      uids = await osDoSetor(p.setor, sai);
    }
    if (!uids.length) throw new Error(mudouDeSetor ? 'ninguém na equipe para receber' : 'não tem mais ninguém do ' + W.NOME_DO_SETOR[p.setor] + ' para receber');
    // o mesmo setor e as mesmas pessoas não é transferência (nada gravado, nada ao cliente)
    if (!W.transferenciaMuda(a, p.setor, uids)) { st.log('whatsapp: protocolo ' + a.protocolo + ' já está com quem foi escolhido'); return; }
    const novo = W.atendimentoEncaminhado(a, p.setor, uids, agora, por, Object.assign({ nota, porUid: String(p.criadoPorUid || '') }, dono ? { dono } : {}));
    await mudarConversa(id, x => Object.assign({ atendimento: novo, pessoas: W.pessoasDaConversa(x.pessoas, uids) }, W.espera(uids)));
    await tarefaDoProtocolo(a.protocolo, { uid: uids[0], por });
    // o cliente fica tranquilo (23/12/2026): quem ele esperava não pode agora, e quem vem, sem citar o setor. Com o freio e a trava
    // como o aceite e o encerramento, nunca em grupo; sem conseguir mandar, a transferência já valeu (a equipe vê pelo passo)
    const pode = !W.ehGrupo(String(c.numero)) && estado.situacao === 'conectado' && sock && (chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, c.numero)));
    if (pode) {
      const antes = lerAtendimento(c.numero);
      const aviso = W.textoDoRepasse({ de: saiu ? nomeDe(saiu) || W.nomeCurto(a.aceitoPor ? a.aceitoPor.nome : '') : '', para: p.pessoa ? nomeDe(uids[0]) : '', mudouDeSetor }, W.vozDaSona(Math.random(), antes && antes.ditas), agora.getTime());
      await emOrdem(() => enviar(c.numero, { text: aviso }, true))
        .catch(err => st.log('whatsapp: não avisei o cliente da transferência do protocolo', a.protocolo, '-', err.message));
    }
    // sem dono, o cliente volta a esperar o aceite: os 2 e os 5 minutos recomeçam
    if (dono) pararAEspera(id); else await comecarAEspera(id, c.numero, novo, p.pessoa ? nomeDe(uids[0]) : '');
    for (const uid of uids) avisarNoCelular(uid, { nome: c.empresa }, { motivo: 'Protocolo ' + a.protocolo + ' passado por ' + por + ': ' + nota }, false);
    st.log('whatsapp: protocolo ' + a.protocolo + ' passado para o ' + W.NOME_DO_SETOR[p.setor] + (dono ? ' (' + dono.nome + ')' : ' (fila)') + ' por ' + por);
    return;
  }
  if (p.acao === 'devolver') {
    // o Devolver (21/12/2026): quem recebeu, ou alguém do setor de destino, devolve a quem transferiu, com o motivo
    const motivo = String(p.motivo || '').trim().slice(0, W.MAX_NOTA_DE_PASSAGEM);
    if (!motivo) throw new Error('escreva o motivo da devolução');
    const uid = String(p.criadoPorUid || '');
    if (!a.responsaveis.includes(uid) && !W.filaDoSetor(await equipeDoNads(), a.setor).includes(uid)) throw new Error('só quem recebeu, ou alguém do ' + W.NOME_DO_SETOR[a.setor] + ', devolve');
    const novo = W.atendimentoDevolvido(a, motivo, por, uid, agora);
    if (!novo) throw new Error('este atendimento não tem transferência para devolver');
    await mudarConversa(id, x => Object.assign({ atendimento: novo, pessoas: W.pessoasDaConversa(x.pessoas, novo.responsaveis) }, W.espera(novo.responsaveis)));
    await tarefaDoProtocolo(a.protocolo, { uid: novo.responsaveis[0], por });
    // nada ao cliente: volta ao setor de antes da transferência (o dono, 21/12/2026)
    for (const u of novo.responsaveis) avisarNoCelular(u, { nome: c.empresa }, { motivo: 'Protocolo ' + a.protocolo + ' devolvido por ' + por + ': ' + motivo }, false);
    st.log('whatsapp: protocolo ' + a.protocolo + ' devolvido por ' + por);
    return;
  }
  // sem concluir (21/12/2026, o dono: "preciso de um encerramento sem concluir, em caso de não conseguirmos completar")
  // 21/12/2026 ("quero opções de recusar do porquê o atendimento não foi concluído e que seja enviado para o cliente"): o motivo
  // escolhido e a explicação vão ao cliente; o `motivo` livre (a tela velha) continua só para a equipe
  const fim = p.resultado === 'nao-concluido'
    ? W.MOTIVOS_SEM_CONCLUIR.some(m => m.valor === p.porQue)
      ? { resultado: 'nao-concluido', porQue: p.porQue, explicacao: String(p.explicacao || '').trim().slice(0, W.MAX_EXPLICACAO_AO_CLIENTE) }
      : { resultado: 'nao-concluido', motivoDaEquipe: String(p.motivo || '').trim().slice(0, W.MAX_MOTIVO_DA_EQUIPE) }
    : undefined;
  await encerrarOAtendimento(id, c, a, agora, por, 'equipe', undefined, fim, false, String(p.criadoPorUid || ''));
}

/**
 * O prazo de aceite (21/12/2026): 30 min de expediente sem ninguém da fila aceitar, o responsável do setor (sem ele, os admins)
 * é avisado; mais 30 min, o atendimento volta para quem transferiu (nada ao cliente). Decide de novo com a conversa de agora.
 */
async function cuidarDoPrazo(id, c, a, prazo, agora) {
  const setor = W.NOME_DO_SETOR[a.setor];
  const vale = x => { const a2 = W.lerAtendimento(x.atendimento); return a2 && a2.protocolo === a.protocolo && W.prazoDoAceite(a2, agora) === prazo ? a2 : null; };
  if (prazo === 'cobrar') {
    const chefes = W.chefesDoSetor(W.equipePresente(await equipeDoNads(), statusDaEquipe, agora), a.setor);
    let mudou = false;
    await mudarConversa(id, x => { const a2 = vale(x); mudou = !!a2; return a2 ? { atendimento: W.atendimentoCobrado(a2, new Date(agora), chefes) } : null; });
    if (!mudou) return;
    const motivo = 'Protocolo ' + a.protocolo + ': ninguém do ' + setor + ' aceitou em 30 min';
    if (chefes.length) for (const u of chefes) avisarNoCelular(u, { nome: c.empresa }, { motivo }, false);
    else await avisarOsAdmins({ titulo: 'WhatsApp: atendimento sem aceite', corpo: String(c.empresa || '') + ' · ' + motivo }, 'whatsapp-aceite');
    st.log('whatsapp: ' + motivo + ' (' + (chefes.length ? chefes.length + ' responsável(is)' : 'os admins') + ' avisado(s))');
    return;
  }
  const motivo = 'ninguém do ' + setor + ' aceitou em 1 h de expediente';
  let novo = null;
  await mudarConversa(id, x => { const a2 = vale(x); novo = a2 ? W.atendimentoDevolvido(a2, motivo, 'robô', '', new Date(agora)) : null; return novo ? Object.assign({ atendimento: novo, pessoas: W.pessoasDaConversa(x.pessoas, novo.responsaveis) }, W.espera(novo.responsaveis)) : null; });
  if (!novo) return;
  await tarefaDoProtocolo(a.protocolo, { uid: novo.responsaveis[0], por: 'Robô' });
  for (const u of novo.responsaveis) avisarNoCelular(u, { nome: c.empresa }, { motivo: 'Protocolo ' + a.protocolo + ' voltou para você: ' + motivo }, false);
  st.log('whatsapp: protocolo ' + a.protocolo + ' voltou para quem transferiu (' + motivo + ')');
}

/**
 * Liga ou desliga o atendimento frequente (21/12/2026). Ligado com um protocolo aberto, ele se encerra sem mensagem ao cliente.
 */
async function mudarOFrequente(p, c) {
  const id = String(p.conversa);
  if (W.ehGrupo(String(c.numero))) throw new Error('grupo não tem atendimento');
  const por = String(p.criadoPor || 'Equipe').slice(0, 80);
  let marca = null;
  if (p.ligar) {
    marca = W.lerFrequente({ setor: p.setor, pessoa: p.pessoa, por, em: agoraIso() });
    if (!marca) throw new Error('setor inválido');
    if (marca.pessoa && !(await equipeDoNads()).some(x => x.uid === marca.pessoa && x.ativo !== false)) throw new Error('não achei essa pessoa na equipe');
  }
  await mudarConversa(id, () => ({ frequente: marca }));
  lembrarFrequente(id, { frequente: marca });
  const a = W.lerAtendimento(c.atendimento);
  if (marca && a && a.status === 'aberto') await encerrarOAtendimento(id, c, a, new Date(), por, 'equipe', undefined, undefined, true);
  st.log('whatsapp: atendimento frequente ' + (marca ? 'ligado (' + W.NOME_DO_SETOR[marca.setor] + ')' : 'desligado') + ' em ' + (c.empresa || id) + ' por ' + por);
}

/**
 * Redirecionar sem protocolo (22/12/2026, o dono: "coloca a opção de redirecionar sem protocolo"): a conversa passa para uma
 * pessoa, ou para o setor inteiro, com a nota que só a equipe vê. Nada vai ao cliente; com protocolo aberto, é o Transferir.
 */
async function redirecionarAConversa(p, c) {
  const id = String(p.conversa);
  const a = W.lerAtendimento(c.atendimento);
  if (a && a.status === 'aberto') throw new Error('a conversa tem protocolo aberto: use o Transferir atendimento');
  if (!W.ehSetor(p.setor)) throw new Error('setor inválido');
  const por = String(p.criadoPor || 'Equipe').slice(0, 80);
  const equipe = await equipeDoNads();
  let uids;
  if (p.pessoa) {
    const u = equipe.find(x => x.uid === String(p.pessoa) && x.ativo !== false);
    if (!u) throw new Error('não achei essa pessoa na equipe');
    if (!nadszapParaAEquipe && !W.quemAbreONadszap(equipe).includes(u.uid)) throw new Error(W.nomeCurto(String(u.nome || '')) + ' não abre a Sona: ela é dos Diretores e do Fiscal');
    uids = [u.uid];
  } else uids = await quemVe(W.filaDoSetor(equipe, p.setor), p.setor);
  if (!uids.length) throw new Error('ninguém na equipe para receber');
  const marca = W.lerRedirecionada({ por, porUid: String(p.criadoPorUid || ''), para: uids, nota: String(p.nota || '').trim(), em: agoraIso(), setor: p.setor });
  await mudarConversa(id, x => Object.assign({ redirecionada: marca, pessoas: W.pessoasDaConversa(x.pessoas, uids) }, W.espera(uids)));
  // as 4 h de quem responde passam para quem recebeu; para o setor com mais de um, sem dono (o robô também fica quieto: a prova
  // de 22/12/2026 mostrou a IA respondendo e tirando a conversa da fila do setor)
  if (!W.ehGrupo(String(c.numero)) && atendimentos[c.numero]) {
    const conversa = Object.assign({}, atendimentos[c.numero], { pessoa: { uid: uids.length === 1 ? uids[0] : W.PELO_CELULAR, em: Date.now() } });
    gravarAtendimento(c.numero, conversa);
  }
  for (const uid of uids) avisarNoCelular(uid, { nome: c.empresa || c.nome }, { motivo: 'Conversa passada por ' + por + (marca.nota ? ': ' + marca.nota : '') }, false);
  st.log('whatsapp: conversa de ' + (c.empresa || id) + ' redirecionada para ' + (p.pessoa ? 'uma pessoa' : 'o ' + W.NOME_DO_SETOR[p.setor]) + ' por ' + por);
}

/**
 * A tarefa do Início acompanha o protocolo (10/12/2026, "ta chamando sempre a mesma pessoa"): passa para quem cuida agora
 * (`uid`) ou conclui com o encerramento (`encerradoPor`). Sem a tarefa, ou com erro, nada: o atendimento não depende dela.
 */
async function tarefaDoProtocolo(protocolo, { uid = '', por = '', encerradoPor = '', semConcluir = false, porQue = '' }) {
  if (!chaves.tarefaDaEquipe) return;
  try {
    const ref = st.db.collection('nadsTarefasDelegadas').doc(W.idDaTarefaDoProtocolo(protocolo));
    const t = (await ref.get()).data();
    if (!t) return;
    const em = agoraIso();
    const mais = (quem, texto) => (Array.isArray(t.historico) ? t.historico : []).concat({ por: quem, em, texto });
    if (encerradoPor) {
      if (t.status === 'concluida' || t.status === 'cancelada') return;
      // a resposta já foi pela conversa, e a nota é a do protocolo: a tarefa concluída não manda mais nada ao cliente
      await ref.update({ status: 'concluida', concluidaEm: em, atualizadaEm: em, 'whatsapp.resposta': 'nao', historico: mais(encerradoPor, 'Encerrou o atendimento ' + protocolo + ' no WhatsApp' + (semConcluir ? ' sem concluir' + (porQue ? ': ' + porQue : '') : '')) });
      return;
    }
    const u = (await equipeDoNads()).find(x => x.uid === uid);
    if (!u || (t.responsavel && t.responsavel.uid === uid)) return;
    const responsavel = { uid, nome: String(u.nome || '') };
    await ref.update({ responsavel, pessoas: W.pessoasDaTarefa(Object.assign({}, t, { responsavel })), atualizadaEm: em, historico: mais(por || 'Robô', 'O atendimento ' + protocolo + ' ficou com ' + responsavel.nome) });
  } catch (err) { st.log('whatsapp: não mexi na tarefa do protocolo', protocolo, '-', err.message); }
}

/** O setor do atendimento aberto da conversa ('Contábil'; '' sem atendimento aberto), para a assinatura. */
function setorAberto(c) {
  const a = c ? W.lerAtendimento(c.atendimento) : null;
  return a && a.status === 'aberto' ? W.NOME_DO_SETOR[a.setor] : '';
}

/** A resposta pela conversa sem o Aceitar: a pessoa assume o atendimento em silêncio. */
async function aceitarSemAvisar(id, uid, nome) {
  await mudarConversa(id, c => {
    const a = W.lerAtendimento(c.atendimento);
    return a && a.status === 'aberto' && !a.aceitoPor ? { atendimento: W.atendimentoAceito(a, { uid, nome }, new Date()) } : null;
  });
  const agora = W.lerAtendimento(((await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {}).atendimento);
  if (agora) await tarefaDoProtocolo(agora.protocolo, { uid, por: nome });
}

/**
 * Encerra o protocolo, avisa o cliente e (encerrado pela equipe, com a chave avaliacao) pergunta a nota. `fim` (21/12/2026):
 * { resultado: 'nao-concluido', porQue, explicacao } encerra sem concluir: a mensagem com o motivo ao cliente e sem a nota. `calado`: nada ao
 * cliente (o atendimento frequente ligado com o protocolo aberto). `porUid`: quem encerrou, para o aviso das férias dele.
 */
async function encerrarOAtendimento(id, c, a, agora, por, motivo, aindaVale, fim, calado, porUid = '') {
  // `aindaVale` (18/12/2026, o encerramento sozinho): decide de novo com a conversa de agora, dentro da fila; se o cliente
  // respondeu ou alguém mexeu no protocolo nesse meio-tempo, não encerra nem manda nada (false)
  let encerrou = false;
  await mudarConversa(id, x => {
    const atual = aindaVale ? aindaVale(x) : a;
    if (!atual) return null;
    encerrou = true;
    return Object.assign({ atendimento: W.atendimentoEncerrado(atual, agora, por, motivo, fim) }, W.espera([]));
  });
  if (aindaVale && !encerrou) return false;
  pararAEspera(id);
  // encerrado, a conversa volta para o robô na hora (10/12/2026: ele ficava até 4 h quieto, como se a pessoa ainda atendesse)
  const daPessoa = Object.keys(atendimentos).filter(n => atendimentos[n] && (atendimentos[n].pessoa || atendimentos[n].protocolo) && W.mesmoNumero(n, c.numero));
  const eraDaSona = Object.keys(atendimentos).some(n => atendimentos[n] && atendimentos[n].semCadastro && W.mesmoNumero(n, c.numero));
  // quem não tem empresa (23/12/2026): encerrado o protocolo, a próxima mensagem recebe a pergunta do assunto de novo
  for (const n of daPessoa) { delete atendimentos[n].pessoa; delete atendimentos[n].protocolo; for (const k of ['semCadastro', 'avisoEm', 'assunto', 'setor', 'quem', 'disse', 'detalhe', 'grave', 'aquiEm', 'saudou', 'naoEntendi'].concat(W.CAMPOS_DAS_TROCAS)) delete atendimentos[n][k]; }
  const semConcluir = !!fim && fim.resultado === 'nao-concluido';
  // e a IA esquece as falas de antes (22/12/2026): o "oi" seguinte passava de novo à equipe o pedido já atendido
  const comHistorico = Object.keys(atendimentos).filter(n => atendimentos[n] && (atendimentos[n].historico || []).length && W.mesmoNumero(n, c.numero));
  for (const n of comHistorico) atendimentos[n].historico = W.historicoDepoisDeEncerrar(semConcluir);
  if (daPessoa.length || comHistorico.length) guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  // a hora do encerramento: o "obrigado" de depois não recomeça a conversa (despedidaDepoisDeEncerrar)
  if (!calado) {
    let marcou = false;
    for (const n of Object.keys(atendimentos)) if (atendimentos[n] && W.mesmoNumero(n, c.numero)) { atendimentos[n] = Object.assign({}, atendimentos[n], { encerradoEm: agora.getTime(), deuDeNada: false }); marcou = true; }
    if (marcou) guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  }
  await tarefaDoProtocolo(a.protocolo, { encerradoPor: motivo === 'equipe' ? por : motivo === 'cliente' ? 'Cliente' : 'Robô', semConcluir, porQue: semConcluir ? W.porQueParaAEquipe(fim) : '' });
  st.log('whatsapp: protocolo ' + a.protocolo + ' encerrado (' + (motivo === 'equipe' ? 'por ' + por : motivo === 'cliente' ? 'pelo cliente' : 'sem resposta') + (semConcluir ? ', sem concluir' : '') + ')');
  const pode = estado.situacao === 'conectado' && sock && (chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, c.numero)));
  if (!pode || calado) return;
  // quem não tem empresa no cadastro conversou com a Sona: o encerramento e a nota vão no jeito dela (23/12/2026, as personas)
  const daSona = !c.codigo && !W.ehGrupo(String(c.numero)) && eraDaSona;
  await emOrdem(() => enviar(c.numero, { text: daSona && !semConcluir ? W.textoDoEncerradoDaSona(a.protocolo, motivo, W.vozDaSona(Math.random(), (lerAtendimento(c.numero) || {}).ditas))
    : W.textoDoEncerrado(a.protocolo, motivo, semConcluir ? 'nao-concluido' : 'concluido', semConcluir ? fim : undefined) }, true));
  // quem atendeu e encerrou entra de férias em até 3 dias: o cliente já fica sabendo (23/12/2026)
  if (motivo === 'equipe' && porUid && a.aceitoPor && a.aceitoPor.uid === porUid && !W.ehGrupo(String(c.numero))) {
    const equipe = await equipeDoNads(), cobre = String(((W.lerStatus(statusDaEquipe[porUid]).ausencia) || {}).cobre || '');
    // o nome de quem cobre só quando ele abre a Sona; senão, a equipe
    const quem = cobre && (nadszapParaAEquipe || W.quemAbreONadszap(equipe).includes(cobre)) ? equipe.find(x => x.uid === cobre && x.ativo !== false) : null;
    const g = lerAtendimento(c.numero);
    const frase = W.avisoDasFerias(W.nomeCurto(a.aceitoPor.nome || por), statusDaEquipe[porUid], agora.getTime(), quem ? W.nomeCurto(String(quem.nome || '')) : '', W.vozDaSona(Math.random(), g && g.ditas));
    if (frase) await emOrdem(() => enviar(c.numero, { text: frase }, true));
  }
  if (motivo === 'equipe' && chaves.avaliacao && !semConcluir) {
    const empresa = String(c.empresa || '');
    // com a Sona, só a enquete: o texto pedia a nota e a enquete pedia de novo (se a enquete não sair, vai o texto)
    const saiu = await emOrdem(() => mandarEnquete(c.numero, W.ENQUETE_DA_NOTA));   // a nota como enquete (21/12/2026)
    if (!saiu) await emOrdem(() => enviar(c.numero, { text: W.perguntaDaAvaliacao(empresa) }, true));
    atendimentos[c.numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[c.numero] || {}, { aguardandoNota: { conversa: id, protocolo: a.protocolo, empresa, em: agora.getTime(), ...(daSona ? { daSona: true } : {}) } });
    guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  }
}

/**
 * Zera a conversa de um número (22/12/2026, o Vitor testando do celular dele: "tenta ficar zerando ele quando eu pedir, como se eu
 * fosse um cliente"): config/whatsapp › zerar { numero, em }, que só o admin grava. O robô esquece onde o atendimento parou, com
 * quem estava e o que a IA lembrava; o protocolo aberto se encerra calado. As mensagens da conversa ficam no nads.
 */
async function zerarONumero(pedido) {
  const numero = String((pedido && pedido.numero) || '').replace(/\D/g, ''), em = String((pedido && pedido.em) || '');
  if (numero.length < 12 || !em || String(lerJson(ARQUIVO_DO_ZERADO).em || '') >= em) return false;
  guardarJson(ARQUIVO_DO_ZERADO, { em }, 'o pedido de zerar');
  await esquecerONumero(numero, false);
  return true;
}
/** Tudo o que o robô lembra do número sai; com `apagar` (o Reiniciar da conversa), as mensagens do nads também. */
function esquecerONumero(numero, apagar) {
  return emOrdem(async () => {
    const id = W.idDaConversa(numero);
    const c = (await st.db.collection('solicitacoesEmail').doc(id).get()).data();
    const a = c ? W.lerAtendimento(c.atendimento) : null;
    if (a && a.status === 'aberto') await encerrarOAtendimento(id, c, a, new Date(), 'Teste', 'equipe', null, null, true);
    else if (c && !apagar) await mudarConversa(id, () => W.espera([]));
    if (c && apagar) {
      const vai = filaDaConversa.then(() => st.db.collection('solicitacoesEmail').doc(id).delete());
      filaDaConversa = vai.catch(err => { st.log('whatsapp: não apaguei a conversa de teste:', err.message); });
      await vai;
      frequentes.delete(id);
    }
    esquecerONome(numero);
    pararAEspera(id);
    const deles = enquetesGuardadas();   // os toques nas enquetes também recomeçam
    for (const e of Object.values(deles)) if (W.mesmoNumero(e.numero, numero)) delete e.toques;
    guardarJson(ARQUIVO_DAS_ENQUETES, deles, 'as enquetes');
    if (apresentadas[id]) { delete apresentadas[id]; guardarJson(ARQUIVO_DAS_APRESENTADAS, apresentadas, 'a quem a Sona se apresentou'); }
    for (const n of Object.keys(atendimentos)) if (W.mesmoNumero(n, numero)) delete atendimentos[n];
    guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
    // quem recomeça o teste também recomeça a conta dos áudios do dia
    const audios = lerJson(ARQUIVO_DOS_AUDIOS);
    if (audios.porNumero) {
      for (const n of Object.keys(audios.porNumero)) if (W.mesmoNumero(n, numero)) delete audios.porNumero[n];
      audios.avisados = (audios.avisados || []).filter(n => !W.mesmoNumero(n, numero));
      guardarJson(ARQUIVO_DOS_AUDIOS, audios, 'a contagem dos áudios');
    }
    st.log('whatsapp: número de teste zerado (final ' + numero.slice(-4) + ')' + (apagar ? ', com as mensagens' : ''));
  });
}

// ---------- o cliente esperando quem foi chamado (23/12/2026, core whatsappEsperaDoAceite.ts): 2 min, 5 min e a fila ----------

const OLHA_A_ESPERA_MS = 5000;   // só a memória: o banco é lido quando chega a hora de falar
const guardarEsperas = () => guardarJson(ARQUIVO_DAS_ESPERAS, esperasDoAceite, 'quem espera o aceite');
function pararAEspera(id) { if (esperasDoAceite[id]) { delete esperasDoAceite[id]; guardarEsperas(); } }
/** Sem ninguém ter aceitado, os 2 e os 5 minutos contam daqui. `nome`: quem o cliente ouviu que vem ('' = a equipe; null = quem recebe). */
async function comecarAEspera(id, numero, a, nome = null) {
  if (simulacao.getStore()) return;
  if (!a || a.status !== 'aberto' || a.aceitoPor || !a.responsaveis.length || W.ehGrupo(String(numero)) || W.foraDoHorario(Date.now())) { pararAEspera(id); return; }
  const quem = nome === null ? (a.responsaveis.length === 1 ? (await nomesDe(a.responsaveis))[0] || '' : '') : nome;
  const antes = esperasDoAceite[id];
  if (antes && antes.protocolo === a.protocolo && antes.nome === quem) return;
  esperasDoAceite[id] = { numero: String(numero), protocolo: a.protocolo, nome: quem, desde: Date.now() };
  guardarEsperas();
}
/** Quem ele espera está com outro cliente? (o escritório fechado não tem fila) */
async function estaNaFila(id, a) {
  if (!a || a.status !== 'aberto' || a.aceitoPor || W.foraDoHorario(Date.now())) return false;
  const snap = await st.db.collection('solicitacoesEmail').where('atendimento.status', '==', 'aberto').limit(50).get();
  return W.todosOcupados(a.responsaveis, snap.docs.filter(d => d.id !== id).map(d => W.lerAtendimento((d.data() || {}).atendimento)));
}
/** "ele" ou "ela", pelo cadastro da equipe (Usuários); null = não preenchido, ou dois com o mesmo nome e diferentes */
async function sexoDe(nome, uids = []) {
  const curto = W.nomeCurto(nome), equipe = (await equipeDoNads()).filter(p => p.ativo !== false && nome && (String(p.nome || '').trim() === nome || W.nomeCurto(p.nome || '') === curto));
  const certos = equipe.filter(p => uids.includes(p.uid)), sexos = [...new Set((certos.length ? certos : equipe).map(p => p.sexo || ''))];
  return sexos.length === 1 && sexos[0] ? sexos[0] : null;
}
/** Uma frase da Sona a quem espera, sem repetir as últimas. */
async function dizerAQuemEspera(numero, frases, nome) {
  const g = lerAtendimento(numero), frase = W.fraseDaEspera(frases, nome, W.vozDaSona(Math.random(), g && g.ditas));
  lembrarOQueDisse(numero, frase);
  await enviar(numero, { text: frase }, true);
}
function lembrarOQueDisse(numero, frase) {
  const g = lerAtendimento(numero);
  gravarAtendimento(numero, Object.assign({}, W.CONVERSA_NOVA, g || {}, { ditas: W.ultimasDitas(g && g.ditas, [frase]) }));
}
/** Logo depois do protocolo de quem tem cadastro: se a pessoa está com outro cliente, ele fica sabendo da fila. */
async function avisarDaFila(numero, a) {
  const id = W.idDaConversa(numero), e = esperasDoAceite[id];
  if (!e || e.fila || !(await estaNaFila(id, a).catch(() => false))) return;
  e.fila = true; guardarEsperas();
  await dizerAQuemEspera(numero, W.FRASES_DA_FILA, e.nome);
}
/** O pedido volta a tocar na tela (e no celular) de quem ainda não aceitou. */
async function chamarDeNovo(id, a) {
  let chamou = null;
  await mudarConversa(id, x => { const a2 = W.lerAtendimento(x.atendimento); chamou = a2 && a2.protocolo === a.protocolo && a2.status === 'aberto' && !a2.aceitoPor ? W.atendimentoChamado(a2, new Date()) : null; return chamou ? { atendimento: chamou } : null; });
  if (chamou) for (const uid of chamou.responsaveis) avisarNoCelular(uid, { nome: '' }, { motivo: 'Protocolo ' + a.protocolo + ': o cliente está esperando' }, false);
  return !!chamou;
}
const podeFalarCom = numero => estado.situacao === 'conectado' && !!sock && (chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, numero)));
let olhandoAsEsperas = false;
/** Só o "tudo bem?" no ar e 30 s sem resposta (29/12/2026): ela segue sozinha, com uma frase gentil e o menu. */
async function seguirSemResposta(numero, agora) {
  const g = atendimentos[numero];
  if (!W.ficouSemResposta(g, agora) || !podeFalarCom(numero) || W.ehGrupo(String(numero)) || ehOEscritorio(numero)) return;
  const afunila = W.AFUNILA_PARA_TODOS || ehODoTeste(numero);
  const passo = W.passoSemCadastro(g, '', agora, await equipeDoNads(), { ajustes, semResposta: true, afunila, sorteio: Math.random(), consultoria, saber });
  if (!passo) return;
  gravarAtendimento(numero, Object.assign({}, g, passo.guardar, { ditas: W.ultimasDitas(g.ditas, [passo.responder, passo.enquete.pergunta]) }));
  await enviar(numero, { text: passo.responder }, true);
  if (!await mandarEnquete(numero, passo.enquete)) await enviar(numero, { text: passo.enquete.pergunta }, true);
  st.log('whatsapp: número sem cadastro - não respondeu ao tudo bem, mandei o menu');
}
async function rodarOsCalados(agora) {
  if (!st || !chaves.conversas || estado.situacao !== 'conectado') return;
  for (const numero of Object.keys(atendimentos)) {
    if (!W.ficouSemResposta(atendimentos[numero], agora)) continue;
    await emOrdem(() => seguirSemResposta(numero, agora)).catch(err => st.log('whatsapp: não segui sem a resposta -', err.message));
  }
}
/** De 5 em 5 s: quem não respondeu ao "tudo bem?" e quem passou dos 2 ou dos 5 minutos sem ninguém aceitar. */
async function rodarEsperas(agora) {
  await rodarOsCalados(agora);
  if (!st || olhandoAsEsperas || !chaves.conversas || !chaves.equipe || estado.situacao !== 'conectado') return;
  olhandoAsEsperas = true;
  try {
    for (const id of Object.keys(esperasDoAceite)) {
      if (!W.passoDaEspera(esperasDoAceite[id], agora, ajustes)) continue;
      await emOrdem(() => cuidarDaEspera(id, agora)).catch(err => st.log('whatsapp: não falei com quem espera -', err.message));
    }
  } finally { olhandoAsEsperas = false; }
}
async function cuidarDaEspera(id, agora) {
  const e = esperasDoAceite[id], passo = e ? W.passoDaEspera(e, agora, ajustes) : null;
  if (!passo) return;
  const c = passo === 'parar' ? null : (await st.db.collection('solicitacoesEmail').doc(id).get()).data();
  const a = c ? W.lerAtendimento(c.atendimento) : null;
  if (!W.esperaOAceite(a, e, (c && c.mensagens) || []) || !podeFalarCom(e.numero)) { pararAEspera(id); return; }
  // todos no almoço (23/12/2026): os 2 e os 5 minutos só contam da volta
  if (todosNoAlmoco(a.responsaveis)) { e.desde = agora; guardarEsperas(); return; }
  const naFila = await estaNaFila(id, a), jaSabia = !!e.fila;
  // marca antes de mandar: se o envio falhar, ela não insiste de 10 em 10 s
  Object.assign(e, passo === 'chamar' ? { chamou: true } : { perguntou: true }, naFila ? { fila: true } : {});
  guardarEsperas();
  if (!(await chamarDeNovo(id, a))) { pararAEspera(id); return; }   // aceitaram agora mesmo
  if (passo === 'chamar') {
    // na fila ela já disse o que há: não repete aos 2 minutos
    if (!naFila || !jaSabia) await dizerAQuemEspera(e.numero, naFila ? W.FRASES_DA_FILA : W.FRASES_DE_CHAMAR_DE_NOVO, e.nome);
  } else {
    const g = lerAtendimento(e.numero), enquete = W.enqueteDaEspera(e, naFila, W.vozDaSona(Math.random(), g && g.ditas), await sexoDe(e.nome, a.responsaveis), ajustes.perguntarMin);
    lembrarOQueDisse(e.numero, enquete.pergunta);
    if (!await mandarEnquete(e.numero, enquete)) await enviar(e.numero, { text: W.perguntaEmTexto(enquete) }, true);
  }
  st.log('whatsapp: protocolo ' + e.protocolo + ' sem aceite: ' + (passo === 'chamar' ? 'chamei de novo' : 'perguntei se aguarda') + (naFila ? ' (na fila)' : ''));
}
/** Escreveu com o protocolo ainda sem aceite (aberto com o escritório fechado, por exemplo): o relógio começa agora. O "menu" para. */
async function esperaDeQuemEscreveu(r) {
  const id = W.idDaConversa(r.numero), g = atendimentos[r.numero] || {};
  if (r.tipo === 'texto' && W.pediuOMenu(r.texto)) { pararAEspera(id); return; }
  if (esperasDoAceite[id] || r.voto || !g.protocolo || !chaves.equipe || !chaves.conversas || W.foraDoHorario(Date.now())) return;
  const a = W.lerAtendimento(((await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {}).atendimento);
  if (a && a.status === 'aberto' && !a.aceitoPor) await comecarAEspera(id, r.numero, a, g.quem || null);
}
/** Uma frase do anti-spam, sem repetir as últimas. */
async function dizerDaTroca(numero, frases, trocas = {}) {
  const g = lerAtendimento(numero), frase = W.dizer(W.vozDaSona(Math.random(), g && g.ditas), frases, trocas);
  lembrarOQueDisse(numero, frase);
  await enviar(numero, { text: frase }, true);
}
/**
 * O protocolo ainda sem aceite passa a todos os que cuidam do assunto, com quem já estava: o primeiro que aceitar fica. O celular de
 * teste continua só com o dono dele. Devolve quem foi chamado; null = não há mais ninguém para chamar, ou alguém acabou de aceitar.
 */
async function chamarOSetorTodo(id, numero, a, nota) {
  const novos = ehODoTeste(numero) ? [] : await osDoSetor(a.setor, u => a.responsaveis.includes(u));
  if (!novos.length && !ehODoTeste(numero)) return null;
  const uids = [...new Set(a.responsaveis.concat(novos))];
  let passou = false, nome = '';
  await mudarConversa(id, x => {
    const a2 = W.lerAtendimento(x.atendimento);
    passou = !!a2 && a2.protocolo === a.protocolo && a2.status === 'aberto' && !a2.aceitoPor;
    nome = x.empresa;
    return passou ? Object.assign({ atendimento: W.atendimentoEncaminhado(a2, a.setor, uids, new Date(), 'cliente', { nota }), pessoas: W.pessoasDaConversa(x.pessoas, uids) }, W.espera(uids)) : null;
  });
  if (!passou) return null;
  esperasDoAceite[id] = { numero: String(numero), protocolo: a.protocolo, nome: '', desde: Date.now(), chamou: false };
  guardarEsperas();
  if (uids.length > 1 && atendimentos[numero]) delete atendimentos[numero].pessoa;
  for (const uid of uids) avisarNoCelular(uid, { nome }, { motivo: 'Protocolo ' + a.protocolo + ': ' + nota[0].toLowerCase() + nota.slice(1) }, false);
  return uids;
}
const CLICOU_DEMAIS = 'O cliente ficou trocando as opções da enquete';
const oAberto = async id => { const a = W.lerAtendimento(((await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {}).atendimento); return a && a.status === 'aberto' ? a : null; };
/**
 * O anti-spam do menu, da nota e da espera (23/12/2026, core whatsappTrocaDeEscolha.ts): a primeira escolha e uma troca seguem; a terceira
 * só ouve que vamos voltar para a segunda; depois o aviso, e depois o bloqueio de 30 minutos. Com o protocolo gerado, nenhuma muda mais
 * (a resposta da espera vale uma vez). No menu que o cliente pediu depois do protocolo, os documentos continuam valendo. true = parou aqui.
 */
async function toqueDemais(r, agora) {
  if (!r.voto || !['menu', 'nota', 'espera'].includes(r.enquete)) return false;
  const guardadas = enquetesGuardadas(), enq = guardadas[r.enqueteId];
  if (!enq) return false;
  // conta antes de ler o banco: dois toques colados não passam os dois
  const antes = enq.toques, conta = W.contarToque(antes, r.voto, agora);
  enq.toques = conta.toques;
  const id = W.idDaConversa(r.numero), aberto = r.enquete === 'nota' ? null : await oAberto(id);
  const documento = r.enquete === 'menu' && aberto && Number(enq.em) > Date.parse(aberto.abertoEm) && !/falar sobre/i.test(r.voto);
  const passa = aberto && !documento ? W.contarToque(antes, r.voto, agora, r.enquete === 'espera' ? 0 : -1).passa : conta.passa;
  if (!passa && antes) enq.toques.ultima = antes.ultima;
  guardarJson(ARQUIVO_DAS_ENQUETES, guardadas, 'as enquetes');
  const g = atendimentos[r.numero];
  if (passa) {
    // a nota trocada: vale a segunda
    // 23/12/2026 (as personas): quem escrevia qualquer coisa antes de tocar perdia a nota; o primeiro toque também vale
    if (r.enquete === 'nota' && g && g.notaDe && !esperaANota(r.numero)) g.aguardandoNota = Object.assign({}, g.notaDe, g.notaDe.dada ? { trocou: true } : {});
    return false;
  }
  if (!podeFalarCom(r.numero) || (aberto && aberto.aceitoPor)) return true;   // já está com uma pessoa: a Sona não fala mais
  // a nota não bloqueia ninguém: o atendimento já terminou
  if (r.enquete === 'nota') { if (enq.toques.vezes === W.TROCAS_PERMITIDAS + 2) await emOrdem(() => dizerDaTroca(r.numero, W.FRASES_DA_NOTA_ANOTADA)); return true; }
  const faz = W.quandoInsiste(g || {}, agora);
  if (faz === 'cala') return true;
  const avisos = { avisa: 1, alerta: 2, bloqueia: 3 }[faz], ultima = W.assuntoDoRotulo(enq.toques.ultima);
  gravarAtendimento(r.numero, Object.assign({}, W.CONVERSA_NOVA, g || {}, { avisouEm: agora, avisos }));
  await emOrdem(async () => {
    if (faz === 'bloqueia') await bloquearONumero(r, id, aberto, ultima, agora);
    else if (faz === 'alerta') await dizerDaTroca(r.numero, W.FRASES_DE_ALERTA);
    else if (aberto) await dizerDaTroca(r.numero, W.FRASES_DO_PROTOCOLO, { protocolo: '*' + aberto.protocolo + '*' });
    else await dizerDaTroca(r.numero, W.FRASES_DA_PRESSA, { volta: W.voltaPara(ultima) });
  }).catch(err => st.log('whatsapp: não respondi a quem clica demais:', err.message));
  return true;
}
/** Clicou de novo depois do aviso: a equipe toda do assunto é chamada, e a Sona para por 30 minutos. */
async function bloquearONumero(r, id, aberto, ultima, agora) {
  gravarAtendimento(r.numero, Object.assign({}, lerAtendimento(r.numero), { bloqueadoAte: agora + W.BLOQUEIO_MS }));
  st.log('whatsapp: clicou demais na enquete (' + r.enquete + '): 30 min sem resposta da Sona');
  await dizerDaTroca(r.numero, W.FRASES_DO_BLOQUEIO);
  await dizerDaTroca(r.numero, W.FRASES_DE_CALMA);
  if (aberto) { if (!await chamarOSetorTodo(id, r.numero, aberto, CLICOU_DEMAIS)) await chamarDeNovo(id, aberto); } else {
    const empresas = await empresasDoNumero(r.numero, deTeste(r.numero)), g = lerAtendimento(r.numero);
    const empresa = (g && g.empresa && empresas.find(e => e.codigo === g.empresa.codigo)) || empresas[0];
    if (empresa) {
      const setor = W.setorDoAssunto(ultima) || await setorDeduzido(r.numero).catch(() => 'contabil'), pessoas = W.filaDoSetor(await equipeDoNads(), setor);
      const p = chaves.equipe ? await abrirAtendimento(empresa, r, { setor, pessoas, motivo: CLICOU_DEMAIS, pedido: [CLICOU_DEMAIS, ultima].filter(Boolean) }) : null;
      if (p) guardarProtocolo(r.numero, p.atendimento.protocolo);
      await avisarAEquipe(empresa, r, CLICOU_DEMAIS, [], p);
    }
  }
  pararAEspera(id);   // nos 30 minutos ela também não chama nem pergunta se ele aguarda
}
/**
 * Nos 30 minutos do bloqueio a Sona não responde nada: a mensagem fica na conversa, a equipe vê, e o arquivo é guardado. Na primeira
 * mensagem depois disso ela volta: com o protocolo ainda aberto, diz que ele continua e chama a equipe de novo; sem ele, recomeça.
 */
async function estaBloqueado(m, r, agora) {
  const n = Object.keys(atendimentos).find(x => atendimentos[x] && atendimentos[x].bloqueadoAte && W.mesmoNumero(x, r.numero));
  if (!n) return false;
  const id = W.idDaConversa(r.numero), a = await oAberto(id), ainda = agora < atendimentos[n].bloqueadoAte;
  if (ainda && !(a && a.aceitoPor)) {
    if (r.voto) return true;
    if (chaves.respostas) await guardarResposta(r, agora).catch(err => st.log('whatsapp: não guardei a resposta:', err.message));
    await esperarResposta(r, '');
    if (chaves.arquivos && W.TIPOS_DE_ARQUIVO_RECEBIDO.includes(r.tipo)) await emOrdem(() => guardarArquivo(m, r, agora, true));
    return true;
  }
  for (const k of ['bloqueadoAte', 'avisos', 'avisouEm', 'mexeu'].concat(a ? [] : ['semCadastro', 'avisoEm', 'assunto', 'setor', 'quem', 'disse', 'detalhe', 'chamei', 'pessoa', 'protocolo'])) delete atendimentos[n][k];
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  if (!a || a.aceitoPor || r.voto || r.tipo !== 'texto' || !podeFalarCom(r.numero)) return false;
  await emOrdem(() => dizerDaTroca(r.numero, W.FRASES_DE_VOLTA, { protocolo: '*' + a.protocolo + '*' }));
  await esperarResposta(r, '');
  await chamarDeNovo(id, a);
  await comecarAEspera(id, r.numero, a, a.responsaveis.length > 1 ? '' : null);
  return true;
}
/**
 * O cliente encerra o próprio atendimento (29/12/2026, core whatsappEncerrar.ts): com protocolo aberto que ninguém aceitou. Pediu
 * para encerrar, encerra; "já resolvi" e "deixa pra lá", ela pergunta antes e espera a resposta por escrito. Depois do aceite a
 * conversa é da pessoa. true = era isso, e o resto do robô não precisa ver.
 */
async function encerrarPeloCliente(r, agora) {
  if (!chaves.conversas || !chaves.equipe || !chaves.autoatendimento || (r.tipo !== 'texto' && !r.voto) || W.ehGrupo(String(r.numero))) return false;
  const g = atendimentos[r.numero] || {};
  const pergunta = g.querEncerrar && agora - g.querEncerrar < W.CONFIRMA_O_ENCERRAMENTO_MS ? g.querEncerrar : 0;
  // o "0 Encerrar" do menu também encerra o protocolo (as personas: dizia encerrado e ele seguia aberto no nads)
  const doMenu = !!g.etapa && /^\s*0\s*$/.test(String(r.texto || ''));
  const parar = r.tipo === 'texto' && W.pedeParaParar(r.texto);
  const pedido = doMenu ? 'encerra' : W.pedeParaEncerrar(r.texto);
  if (g.querEncerrar) { delete g.querEncerrar; guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento'); }
  if ((!pedido && !pergunta) || !podeFalarCom(r.numero)) return false;
  const resposta = pergunta ? W.respostaDoEncerramento(r.texto) : null;
  if (!pedido && !resposta) return false;
  const id = W.idDaConversa(r.numero), c = (await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {};
  const a = W.lerAtendimento(c.atendimento);
  if (parar) return pararDeMandar(r, agora, id, c, a);
  if (!a || a.status !== 'aberto' || a.aceitoPor) return false;
  const nome = async () => (a.responsaveis.length === 1 ? (await nomesDe(a.responsaveis))[0] || '' : '');
  if (resposta === 'nao') {
    const quem = W.nomeCurto(await nome());
    await comDigitando(r.numero, () => emOrdem(() => dizerAQuemEspera(r.numero, W.FRASES_DE_QUEM_NAO_ENCERRA, quem)));
    return true;
  }
  if (pedido === 'confirma' && resposta !== 'sim') {
    atendimentos[r.numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[r.numero] || {}, { querEncerrar: agora });
    guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
    await comDigitando(r.numero, () => emOrdem(() => dizerDaTroca(r.numero, W.PERGUNTAS_SE_ENCERRA, { protocolo: '*' + a.protocolo + '*' })));
    return true;
  }
  const aindaVale = x => { const a2 = W.lerAtendimento(x.atendimento); return a2 && a2.protocolo === a.protocolo && a2.status === 'aberto' && !a2.aceitoPor ? a2 : null; };
  if (await encerrarOAtendimento(id, c, a, new Date(agora), 'cliente', 'cliente', aindaVale) === false) return false;
  if (doMenu && atendimentos[r.numero]) { atendimentos[r.numero] = Object.assign({}, atendimentos[r.numero], { etapa: '', aguardando: false }); guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento'); }
  // quem foi chamado fica sabendo: o pedido sai da tela sozinho
  for (const uid of a.responsaveis) avisarNoCelular(uid, { nome: String(c.nome || c.empresa || '') || R.numeroFormatado(r.numero) }, { motivo: 'Protocolo ' + a.protocolo + ': o cliente encerrou o atendimento' }, false);
  return true;
}
/**
 * "Parem de me mandar mensagem" (29/12/2026, as personas: ela abria protocolo e seguia chamando): pede desculpa, encerra o que
 * ninguém aceitou e não chama mais. Com o pedido aceito, ou alguém da equipe na conversa, é com a pessoa.
 */
async function pararDeMandar(r, agora, id, c, a) {
  const g = atendimentos[r.numero] || {};
  const comAPessoa = g.pessoa && g.pessoa.em !== g.avisoEm && agora - g.pessoa.em < W.FALOU_COM_A_EQUIPE_MS;
  if (comAPessoa || (a && a.status === 'aberto' && a.aceitoPor)) return false;
  const aberto = a && a.status === 'aberto' ? a : null;
  if (aberto) {
    await encerrarOAtendimento(id, c, aberto, new Date(agora), 'cliente', 'cliente', null, null, true);
    for (const uid of aberto.responsaveis) avisarNoCelular(uid, { nome: String(c.nome || c.empresa || '') || R.numeroFormatado(r.numero) }, { motivo: 'Protocolo ' + aberto.protocolo + ': o cliente pediu para parar de mandar mensagem' }, false);
  }
  pararAEspera(id);
  await mudarConversa(id, () => W.espera([]));
  atendimentos[r.numero] = Object.assign({}, W.CONVERSA_NOVA, { vistoEm: agora, avisoEm: agora, semCadastro: 'encerrou', encerradoEm: agora, deuDeNada: true });
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  await comDigitando(r.numero, () => emOrdem(() => dizerDaTroca(r.numero, W.FRASES_DE_QUEM_PEDE_PARA_PARAR)));
  return true;
}
/**
 * O "obrigado" e o "tchau" logo depois do encerramento (29/12/2026, as personas: recomeçava com "Bom dia, tudo bem?" e o segundo
 * agradecimento abria outro protocolo): ela responde uma vez e se cala.
 */
async function despedidaDepoisDeEncerrar(r, agora) {
  const g = atendimentos[r.numero];
  if (!g || !g.encerradoEm || agora - g.encerradoEm >= W.DESPEDIDA_VALE_MS || r.tipo !== 'texto' || r.voto) return false;
  if (!(W.soAgradeceu(r.texto) || W.soSeDespede(r.texto) || W.pedeParaEncerrar(r.texto)) || !podeFalarCom(r.numero)) return false;
  if (await oAberto(W.idDaConversa(r.numero))) return false;
  if (g.deuDeNada) return true;
  atendimentos[r.numero] = Object.assign({}, g, { deuDeNada: true });
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  await comDigitando(r.numero, () => emOrdem(() => dizerDaTroca(r.numero, W.FRASES_DE_NADA)));
  return true;
}
/**
 * Escreveu com o pedido esperando alguém aceitar e ela não tinha o que dizer (29/12/2026, as personas: ficava no silêncio e o resumo
 * não mudava): o que ele escreveu vai para o pedido de quem atende, com a urgência, e ela avisa, no máximo a cada 2 minutos.
 * "Qual meu protocolo?" tem resposta.
 */
async function anotarEnquantoEspera(r, agora) {
  if (simulacao.getStore() || !chaves.conversas || !chaves.equipe || r.tipo !== 'texto' || r.voto || !podeFalarCom(r.numero) || W.pediuOMenu(r.texto)) return false;
  const pergunta = W.perguntaDoPedido(r.texto);
  if (!pergunta && !W.temOQueAnotar(r.texto)) return false;
  const id = W.idDaConversa(r.numero), a = await oAberto(id);
  if (!a || a.aceitoPor) return false;
  const g = atendimentos[r.numero] || {};
  const nome = (g.chamei && g.chamei.nome) || g.quem || (a.responsaveis.length === 1 ? (await nomesDe(a.responsaveis))[0] || '' : '');
  const quem = nome ? '*' + W.nomeCurto(nome) + '*' : 'a equipe';
  const urgentes = W.palavrasDeUrgencia(r.texto), urgente = urgentes.length > 0;
  const emocao = W.emocaoDoCliente(r.texto);
  if (!pergunta) {
    const marca = urgentes.length ? 'URGENTE, citou ' + urgentes.join(', ') + '. ' : emocao ? 'Urgência ALTA. ' : '';
    const item = marca + 'Escreveu depois: ' + String(r.texto).replace(/\s+/g, ' ').trim().slice(0, 150);
    await mudarConversa(id, c => {
      const a2 = W.lerAtendimento(c.atendimento);
      if (!a2 || a2.protocolo !== a.protocolo || a2.status !== 'aberto') return null;
      // o resumo tem limite de itens: sai o "escreveu depois" mais antigo, nunca o pedido
      const antes = (a2.pedido || []).slice(), velho = antes.findIndex(x => x.includes('Escreveu depois: '));
      if (antes.length >= W.MAX_ITENS_DO_PEDIDO && velho >= 0) antes.splice(velho, 1);
      return { atendimento: W.comPedido(Object.assign({}, a2, { pedido: antes }), [item], '') };
    });
    if (marca) for (const uid of a.responsaveis) if (!todosNoAlmoco([uid])) avisarNoCelular(uid, { nome: '' }, { motivo: 'Protocolo ' + a.protocolo + ': ' + item }, false);
  }
  // um aviso a cada meia hora basta (o urgente, a cada 2 minutos): o resto entra no pedido sem ela falar
  // com raiva, ou já passado com urgência, ela anota calada: "anotei" em cima de um xingamento soa mal
  if (!pergunta && (emocao || g.irritado || g.irritadoEm)) return true;
  // a pergunta do protocolo é sempre respondida
  if (!pergunta && g.anotouEm && agora - g.anotouEm < (urgente ? W.REPETIR_DEPOIS_DE_MS : W.AVISA_QUE_ANOTOU_MS)) return true;
  atendimentos[r.numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[r.numero] || {}, { anotouEm: agora });
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  // já dentro da fila de quem atende a mensagem (atender): sem emOrdem de novo
  await dizerDaTroca(r.numero, pergunta ? W.FRASES_DO_SEU_ATENDIMENTO : W.FRASES_DE_ANOTADO, { nome: quem, protocolo: '*' + a.protocolo + '*' });
  return true;
}
/** Tocou na enquete da espera, ou escreveu a resposta com a pergunta no ar. */
function ehRespostaDaEspera(r) {
  if (r.enquete === 'espera') return true;
  const e = esperasDoAceite[W.idDaConversa(r.numero)];
  return !!e && !!e.perguntou && r.tipo === 'texto' && !r.voto && !!W.respostaDaEspera(r.texto);
}
/** A resposta à pergunta dos 5 minutos. true = era dela, e o resto do robô não precisa ver. */
async function respostaDeQuemEspera(r, agora) {
  const id = W.idDaConversa(r.numero), tocou = r.enquete === 'espera', quer = W.respostaDaEspera(r.texto);
  const e = esperasDoAceite[id];
  if (!e || !quer) return tocou;
  if (!e.perguntou) return tocou;   // já respondeu (a troca do voto para antes, em toqueDemais)
  const c = (await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {}, a = W.lerAtendimento(c.atendimento);
  if (!W.esperaOAceite(a, e, c.mensagens || []) || !podeFalarCom(r.numero)) { pararAEspera(id); return tocou; }
  const deNovo = nome => { esperasDoAceite[id] = { numero: e.numero, protocolo: e.protocolo, nome, desde: agora, chamou: nome === e.nome, ...(e.fila && nome === e.nome ? { fila: true } : {}) }; guardarEsperas(); };
  if (quer === 'aguarda') {
    const naFila = await estaNaFila(id, a);
    deNovo(e.nome);
    await chamarDeNovo(id, a);
    await dizerAQuemEspera(r.numero, naFila ? W.FRASES_DE_QUEM_AGUARDA_NA_FILA : W.FRASES_DE_QUEM_AGUARDA, e.nome);
    st.log('whatsapp: protocolo ' + e.protocolo + ': o cliente aguarda mais 5 min');
    return true;
  }
  if (!e.nome) {
    pararAEspera(id);
    await chamarDeNovo(id, a);
    await dizerAQuemEspera(r.numero, W.FRASES_DE_QUEM_NAO_ESPERA_A_EQUIPE, '');
    return true;
  }
  const uids = await chamarOSetorTodo(id, r.numero, a, 'O cliente não pôde esperar ' + e.nome);
  if (!uids) {
    deNovo(e.nome);
    await chamarDeNovo(id, a);
    await dizerAQuemEspera(r.numero, W.FRASES_SEM_OUTRA_PESSOA, e.nome);
    return true;
  }
  await dizerAQuemEspera(r.numero, W.FRASES_DE_ENCAMINHAR, '');
  // agora ele espera a equipe, e não mais aquela pessoa (23/12/2026, as personas: o "estou aqui" ainda dizia o nome de quem não veio)
  const g = atendimentos[r.numero];
  if (g && g.semCadastro === 'passou') { atendimentos[r.numero] = Object.assign({}, g, { quem: '', chamei: Object.assign({}, g.chamei || {}, { nome: '' }) }); guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento'); }
  st.log('whatsapp: protocolo ' + e.protocolo + ': o cliente não pôde esperar, chamei ' + uids.length + ' pessoa(s)');
  return true;
}

/** Aceito (23/12/2026): os toques nas enquetes de antes não têm mais resposta da Sona, e as trocas voltam a zero. */
function agoraEDaPessoa(numero, uid) {
  const n = Object.keys(atendimentos).find(x => atendimentos[x] && atendimentos[x].semCadastro === 'passou' && W.mesmoNumero(x, numero));
  if (!n) return;
  atendimentos[n].pessoa = { uid, em: Date.now() };
  for (const k of W.CAMPOS_DAS_TROCAS) delete atendimentos[n][k];
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
}

/** Os protocolos abertos sem resposta do cliente há 3 dias úteis (21/12/2026) se encerram sozinhos (no relógio dos avisos, a cada 30 min). */
async function rodarEncerramentos(agora) {
  if (!st || !chaves.conversas || !chaves.equipe || estado.situacao !== 'conectado') return 0;
  const snap = await st.db.collection('solicitacoesEmail').where('atendimento.status', '==', 'aberto').limit(50).get();
  let n = 0;
  for (const d of snap.docs) {
    const c = d.data() || {};
    const a = W.lerAtendimento(c.atendimento);
    // o prazo de aceite da transferência para a fila (21/12/2026), na mesma consulta
    const prazo = W.prazoDoAceite(a, agora);
    if (prazo) { await cuidarDoPrazo(d.id, c, a, prazo, agora).catch(err => st.log('whatsapp: não cuidei do prazo do protocolo', a.protocolo, '-', err.message)); continue; }
    if (!W.deveEncerrarSozinho(a, Array.isArray(c.mensagens) ? c.mensagens : [], agora)) continue;
    const aindaVale = x => {
      const a2 = W.lerAtendimento(x.atendimento);
      return a2 && a2.protocolo === a.protocolo && W.deveEncerrarSozinho(a2, Array.isArray(x.mensagens) ? x.mensagens : [], agora) ? a2 : null;
    };
    const feito = await encerrarOAtendimento(d.id, c, a, new Date(agora), 'robô', 'sem-resposta', aindaVale).catch(err => st.log('whatsapp: não encerrei o protocolo', a.protocolo, '-', err.message));
    if (feito !== false) n++;
  }
  return n;
}

/**
 * O pedido para falar com a equipe (o 4, o "não entendi" 2x, ou o Claude chamando): fica na fila como whatsapp-recebida.
 * Com o protocolo (`p`: { atendimento, setor, uids }), quem cuida já foi marcado e avisado: a tarefa vai ao primeiro deles.
 */
async function avisarAEquipe(e, r, oque, itens = [], p = null) {
  const resumo = itens.length ? itens.join('; ') : String(oque);
  // a chave equipe desligada (30/11/2026): ninguém é avisado (o cliente já recebeu o WhatsApp do escritório)
  if (!chaves.equipe) { naSimulacao({ tipo: 'nota', texto: 'A chave Passar para a equipe está desligada: ninguém seria avisado (' + resumo.slice(0, 200) + ').' }); return; }
  if (naSimulacao({ tipo: 'nota', texto: 'Avisaria a equipe (registro em Respostas' + (chaves.tarefaDaEquipe ? ', tarefa no Início do responsável e aviso no celular' : '; a chave Criar tarefa está desligada') + '): ' + resumo.slice(0, 300) })) return;
  const agora = agoraIso();
  await st.db.collection('solicitacoesEmail').add({
    tipo: 'whatsapp-recebida', status: 'recebida', origem: 'autoatendimento', pedeEscritorio: true, numero: r.numero, codigo: e.codigo,
    clienteId: e.clienteId, clienteNome: e.nome, empresa: e.nome, ultimaResposta: resumo.slice(0, 300), respondidoEm: agora,
    criadoEm: agora, criadoPor: 'robô', ...(p ? { protocolo: p.atendimento.protocolo, setor: p.setor } : {}),
  });
  st.log('whatsapp: ' + e.nome + ' pediu para falar com o escritório');
  contar({ tipo: 'pedido', empresa: e.nome, motivo: String(oque) });
  if (!p) await esperarResposta(r, resumo, { codigo: e.codigo, semAviso: !!chaves.tarefaDaEquipe });
  // a tarefa só com a chave (30/11/2026); sem ela, fica o registro em Respostas
  const motivo = p ? 'Protocolo ' + p.atendimento.protocolo + ' (' + W.NOME_DO_SETOR[p.setor] + '): ' + oque : oque;
  if (chaves.tarefaDaEquipe) await criarTarefaDaEquipe(e, r, motivo, itens, p).catch(err => st.log('whatsapp: não criei a tarefa da equipe de', e.nome, '-', err.message));
}

/**
 * A tarefa no Início do responsável do Contábil da empresa (o Cadastro do nads; sem ele, um Diretor), como a do documento
 * vencendo (papeis-vencendo.js): uma por empresa por dia (o id é fixo e a gravação é create). A regra é do core.
 */
/** O aviso no celular de quem cuida da tarefa (o envio do vigia; sem ele, nada). */
function avisarNoCelular(uid, e, d, novoPedido) {
  // segue a chave "Criar tarefa no Início" (Vitor, 16/12/2026: desligar os avisos de atendimento de todo mundo)
  if (!chaves.tarefaDaEquipe || !st.avisos || !uid || uid === 'robo') return;
  const a = W.avisoNoCelularDaEquipe(e.nome, d, novoPedido);
  Promise.resolve().then(() => st.avisos.enviarPara([uid], a.titulo, a.corpo, 'whatsapp', 'https://nilma-nads.web.app/'))
    .catch(err => st.log('whatsapp: não avisei no celular -', err.message));
}

async function criarTarefaDaEquipe(e, r, oque, itens = [], p = null) {
  const db = st.db;
  const agora = Date.now();
  const ref = db.collection('nadsTarefasDelegadas').doc(p ? W.idDaTarefaDoProtocolo(p.atendimento.protocolo) : W.idDaTarefaDoWhatsapp(String(e.codigo), agora));
  const existe = await ref.get();
  if (existe.exists) {
    // o segundo pedido do dia (30/11/2026): entra na mesma tarefa, com a hora; a já concluída (ou cancelada) volta a pendente
    const t = existe.data() || {};
    const acr = W.acrescimoNaTarefa({ motivo: String(oque), itens, agora });
    const mudar = { descricao: W.descricaoComAcrescimo(String(t.descricao || ''), acr.texto), historico: (Array.isArray(t.historico) ? t.historico : []).concat(acr.historico), atualizadaEm: new Date(agora).toISOString() };
    if (t.status === 'concluida' || t.status === 'cancelada') Object.assign(mudar, { status: 'pendente', concluidaEm: '' });
    // o novo pedido espera a nova resposta (a de antes já foi)
    if (t.whatsapp && t.whatsapp.numero) Object.assign(mudar, { 'whatsapp.resposta': 'pendente', 'whatsapp.respostaDesde': new Date(agora).toISOString() });
    await ref.update(mudar);
    st.log('whatsapp: novo pedido na tarefa #' + (t.numero || '?') + ' (' + e.nome + ')');
    // com o protocolo, quem cuida já foi avisado; se mudou (pediu outro setor, outra pessoa), a tarefa vai junto
    if (p && p.uids.length && !p.uids.includes(t.responsavel && t.responsavel.uid)) await tarefaDoProtocolo(p.atendimento.protocolo, { uid: p.uids[0] });
    if (!p) avisarNoCelular(t.responsavel && t.responsavel.uid, e, { motivo: String(oque), itens }, true);
    return true;
  }
  const equipe = (await db.collection('usuarios').get()).docs.map(d => Object.assign({ uid: d.id }, d.data())).filter(u => u.ativo !== false && u.nome);
  const diretor = equipe.find(u => u.nivel === 'diretor' || u.nivel === 'dono') || null;
  const codigo = Number(e.codigo);
  let nomeResp = '';
  if (Number.isFinite(codigo)) {
    const [cad] = await cadastrosDoCodigo(db, codigo, 1);
    nomeResp = cad ? String((cad.responsaveis || {}).contabil || '') : '';
  }
  // com o protocolo, a tarefa vai a quem cuida dele no setor escolhido (10/12/2026)
  const u = (p && p.uids.length && equipe.find(x => x.uid === p.uids[0]))
    || (nomeResp && equipe.find(x => W.chaveDoNome(x.nome) === W.chaveDoNome(nomeResp) && (x.departamento === 'contabil' || (x.roles || []).includes('contabil')))) || diretor;
  if (!u) { st.log('whatsapp: ninguém para receber a tarefa de', e.nome); return false; }
  const ultima = await db.collection('nadsTarefasDelegadas').orderBy('numero', 'desc').limit(1).get();
  const numero = (Number(ultima.empty ? 0 : ultima.docs[0].get('numero')) || 0) + 1;
  const historico = (atendimentos[r.numero] && atendimentos[r.numero].historico) || [];
  const t = W.tarefaDoWhatsapp({ empresa: e, motivo: String(oque), historico, numero: r.numero, itens }, { uid: u.uid, nome: String(u.nome) }, { numero, em: new Date(agora).toISOString(), agora });
  const campos = Object.assign({}, t, { pessoas: W.pessoasDaTarefa(t) });
  delete campos.id;
  // o número que pediu (28/11/2026): com a chave avaliacao, ao concluir a tarefa o robô pergunta a nota (rodarAvaliacoes)
  // a resposta da tarefa (30/11/2026): fica pendente até a tarefa ser concluída (com ou sem a resposta ao cliente)
  campos.whatsapp = Object.assign({ numero: r.numero, resposta: 'pendente', respostaDesde: new Date(agora).toISOString() }, chaves.avaliacao && !p && !frequenteDe(r.numero) ? { avaliacao: 'pendente' } : {});   // com o protocolo, a nota é pedida no encerramento dele
  try { await ref.create(campos); } catch (err) { if (err.code !== 6) throw err; return false; }
  st.log('whatsapp: tarefa #' + numero + ' para ' + u.nome + ' (' + e.nome + ')');
  if (!p) avisarNoCelular(u.uid, e, { motivo: String(oque), itens }, false);
  return true;
}

/**
 * Falar com o Fiscal, o Contábil ou o DP (o menu, ou o 2º "não entendi"; 10/12/2026): com a chave equipe, abre o protocolo e
 * manda o número ao cliente; sem a conversa guardada, o aviso de antes. Sem a chave, o passo já mandou o cliente chamar o
 * escritório.
 */
async function falarComOSetor(acao, r) {
  const e = acao.empresa;
  // depois da raiva (23/12/2026): a frase dela e o protocolo curto, no lugar do texto de sempre
  if (acao.frase) await enviar(r.numero, { text: acao.frase }, true, { seguida: true });
  const oque = acao.motivo || 'pediu para falar com ' + (acao.nome || (acao.setor ? 'o ' + W.NOME_DO_SETOR[acao.setor] : 'o escritório'));
  if (!chaves.equipe) { await avisarAEquipe(e, r, oque); return; }
  const agora = Date.now();
  if (simulacao.getStore()) {
    // no simulador nada é gravado: o texto mostra como seria, com um número de exemplo
    const s = acao.setor || 'contabil';
    await enviar(r.numero, { text: W.textoDoProtocoloAberto({ protocolo: new Date(agora).getUTCFullYear() + '-000000', setor: s, nomes: acao.nome ? [acao.nome] : [], fora: W.foraDoHorario(agora), naoEntendi: !!acao.naoEntendi }) }, true);
    await avisarAEquipe(e, r, oque);
    return;
  }
  const p = await abrirAtendimento(e, r, { setor: acao.setor, naoEntendi: !!acao.naoEntendi, motivo: oque, pessoas: acao.pessoas || [], pedido: acao.motivo ? [acao.motivo].concat(acao.frase ? [String(r.texto).slice(0, 160)] : []) : [], disse: r.voto ? '' : r.texto })
    .catch(err => { st.log('whatsapp: não abri o protocolo de', e.nome, '-', err.message); return null; });
  if (!acao.frase || p) await enviar(r.numero, { text: p && acao.frase ? (p.aviso ? p.aviso.completo + '\n\n' : '') + W.mensagemDoProtocolo(p.atendimento.protocolo, p.novo) : p ? p.texto : acao.naoEntendi ? W.textoNaoEntendiEquipe(agora) : W.textoDoEscritorio(agora) }, true);
  if (p) { guardarProtocolo(r.numero, p.atendimento.protocolo); await avisarDaFila(r.numero, p.atendimento); }
  await avisarAEquipe(e, r, oque, [], p);
}

/**
 * O pedido claro de outra pessoa ou de um setor dentro das 4 h de quem respondeu (21/12/2026, core whatsappPedidoDePessoa.ts).
 * Com o protocolo aberto, ele é transferido como pela tela (a nota de passagem diz que foi o cliente); sem ele, abre já com quem
 * foi pedido (sem o menu). Quem foi pedido é avisado no celular e fica com a janela; o cliente recebe uma frase curta. Devolve
 * 'passou', 'mesmo' (pediu quem já está com ele: só a frase, e a conversa segue com a pessoa) ou '' (não era pedido).
 */
async function pedidoNaJanela(r, pessoa, agora) {
  const equipe = await equipeDoNads();
  const pedidoDoCliente = W.pedidoDePessoaOuSetor(r.texto, equipe);
  if (!pedidoDoCliente) return '';
  // pediu quem não vê o Nadszap (22/12/2026): vai para o setor da pessoa, sem dizer que ela vai responder; a nota guarda o nome
  // quem ele pediu está fora (23/12/2026): vai para quem cobre, e o cliente lê o porquê no lugar do "já avisei"
  const ausente = !!pedidoDoCliente.uid && !!W.ausenciaDe(statusDaEquipe[pedidoDoCliente.uid], agora);
  const setorDeQuemPediu = pedidoDoCliente.uid && !(await quemVe([pedidoDoCliente.uid])).includes(pedidoDoCliente.uid) ? W.setorDaPessoa(equipe.find(p => p.uid === pedidoDoCliente.uid)) : null;
  const pedido = setorDeQuemPediu ? { setor: setorDeQuemPediu } : pedidoDoCliente;
  const id = W.idDaConversa(r.numero);
  const doc = (await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {};
  const empresas = await empresasDoNumero(r.numero, deTeste(r.numero));
  const guardada = lerAtendimento(r.numero);
  const e = empresas.find(x => x.codigo === doc.codigo) || (guardada && guardada.empresa && empresas.find(x => x.codigo === guardada.empresa.codigo)) || (empresas.length === 1 ? empresas[0] : null);
  if (!e) return '';
  let texto = W.textoDoPedidoAvisado(pedido);
  const daPessoa = equipe.find(p => p.uid === pessoa);
  if (ausente) {
    const cobrem = await quemCuida(r.numero, [pedidoDoCliente.uid], setorDeQuemPediu);
    const aviso = await avisoDoStatus([pedidoDoCliente.uid], cobrem, setorDeQuemPediu);
    if (aviso) texto = aviso.completo;
    // quem já está com ele é quem cobre: só a explicação, e a conversa segue
    if (cobrem.includes(pessoa)) { await enviar(r.numero, { text: texto }, true); return 'mesmo'; }
  } else if (pedido.uid) texto = ((await avisoDoStatus([pedido.uid], [pedido.uid])) || { completo: texto }).completo;
  if (!ausente && (pedido.uid ? pedido.uid === pessoa : W.setorDaPessoa(daPessoa) === pedido.setor)) {
    await enviar(r.numero, { text: texto }, true);
    return 'mesmo';
  }
  const nota = W.notaDoPedido(pedidoDoCliente);
  const pedida = pedido.uid && !ausente ? equipe.find(p => p.uid === pedido.uid) : null;
  const aberto = W.lerAtendimento(doc.atendimento);
  const s = pedido.setor || W.setorDaPessoa(pedida) || (aberto && aberto.status === 'aberto' ? aberto.setor : undefined);
  const uids = await quemCuida(r.numero, ausente ? [pedidoDoCliente.uid] : pedido.uid ? [pedido.uid] : await quemRecebe(e.codigo, s), s);
  if (!uids.length) return '';
  if (aberto && aberto.status === 'aberto') {
    // a transferência da tela, feita pelo cliente: quem foi pedido já é o dono; o setor, a fila (quem cuida da empresa nele)
    if (W.transferenciaMuda(aberto, s, uids)) {
      const novo = W.atendimentoEncaminhado(aberto, s, uids, new Date(agora), 'cliente', Object.assign({ nota, porUid: pessoa }, pedida ? { dono: { uid: pedida.uid, nome: String(pedida.nome || '') } } : {}));
      await mudarConversa(id, x => Object.assign({ atendimento: novo, pessoas: W.pessoasDaConversa(x.pessoas, uids) }, W.espera(uids)));
      await tarefaDoProtocolo(aberto.protocolo, { uid: uids[0], por: 'Cliente' });
    } else await mudarConversa(id, x => Object.assign({ pessoas: W.pessoasDaConversa(x.pessoas, uids) }, W.espera(uids)));
    for (const uid of uids) avisarNoCelular(uid, { nome: e.nome }, { motivo: 'Protocolo ' + aberto.protocolo + ': ' + nota }, false);
  } else {
    const p = await abrirAtendimento(e, r, { setor: s, motivo: nota, pessoas: uids });
    if (p) guardarProtocolo(r.numero, p.atendimento.protocolo);
    await avisarAEquipe(e, r, nota, [], p);
  }
  // a janela de 4 h passa para quem foi pedido (o setor com mais de um: sem janela, o protocolo segura o texto solto)
  const conversa = Object.assign({}, W.CONVERSA_NOVA, atendimentos[r.numero] || {});
  if (uids.length === 1) conversa.pessoa = { uid: uids[0], em: agora }; else delete conversa.pessoa;
  gravarAtendimento(r.numero, conversa);
  await enviar(r.numero, { text: texto }, true);
  st.log('whatsapp: ' + e.nome + ' pediu ' + (pedido.uid ? pedido.nome : W.NOME_DO_SETOR[pedido.setor]) + ' na conversa de outra pessoa');
  return 'passou';
}

/** Manda os arquivos (cada um baixado na hora); a legenda vai no primeiro. Devolve quantos foram. */
async function mandarArquivos(numero, arquivos, baixar, legenda, jaMandados) {
  if (simulacao.getStore()) {
    naSimulacao(...(legenda ? [{ tipo: 'texto', texto: legenda }] : []), ...arquivos.map(a => ({ tipo: 'arquivo', texto: String(a.nomeNoWhatsapp || a.nome || 'arquivo').slice(0, 150) })), ...(chaves.pixNasGuias && arquivos.some(a => a.guia) ? [{ tipo: 'nota', texto: 'Depois da guia iria o Pix copia e cola, se ela tiver e ainda não venceu' }] : []));
    return arquivos.length;
  }
  let mandou = 0;
  for (const a of arquivos) {
    let arq;
    try { arq = await baixar(a); } catch (err) { st.log('whatsapp: não baixei', a.nome || a.id, '-', err.message); continue; }
    if (!arq || !arq.buffer || !arq.buffer.length || arq.buffer.length > MAX_ARQUIVO_BYTES) continue;
    // o mesmo arquivo (os mesmos bytes) não sai duas vezes na mesma resposta (21/12/2026, o FGTS de novembro guardado duas vezes)
    if (jaMandados) {
      const marca = require('crypto').createHash('sha1').update(arq.buffer).digest('hex');
      if (jaMandados.has(marca)) { st.log('whatsapp: arquivo repetido, não mandei de novo:', a.nome || a.id); continue; }
      jaMandados.add(marca);
    }
    // o nome que o cliente entende ("DAS Outubro 2026 - Empresa.pdf"); o do Drive não muda
    await enviar(numero, { document: arq.buffer, mimetype: arq.mime, fileName: (a.nomeNoWhatsapp || a.nome || arq.nome).slice(0, 150), ...(mandou || !legenda ? {} : { caption: legenda }) }, true);
    mandou++;
    // sem esperar: a leitura leva segundos, e a fila dos envios é de todos os números
    if (a.guia && chaves.pixNasGuias) void mandarPixDaGuia(numero, a, arq).catch(err => st.log('whatsapp: o Pix da guia não foi -', err.message));
  }
  return mandou;
}

/** O leitor do Pix de uma guia (pix-da-guia.js), guardado por id do arquivo; o teste troca por um de mentira. */
const pixLidos = new Map();
let lerPixDaGuia = async (id, buffer, valor) => {
  const g = pixLidos.get(id);
  if (g && Date.now() < g.ate) return g.lido;
  const lido = await require('./pix-da-guia').pixDaGuia(buffer, valor);
  if (pixLidos.size > 500) pixLidos.clear();
  // a guia não muda: com Pix, ou lida até o fim sem ele, vale sempre; a que falhou ou passou do prazo, tenta de novo depois
  pixLidos.set(id, { lido, ate: lido.pix || lido.leu ? Infinity : Date.now() + 10 * 60000 });
  return lido;
};

/**
 * O Pix copia e cola depois do PDF da guia (28/12/2026, a chave pixNasGuias), lido fora da fila dos envios: uma mensagem dizendo de qual guia é e outra
 * só com o código. Só a guia com o valor e o vencimento lidos, que não venceu e não consta como paga na Área. Sem Pix na guia,
 * silêncio: o PDF já foi.
 */
async function mandarPixDaGuia(numero, a, arq) {
  if (!/pdf/i.test(String(arq.mime || '')) && !/\.pdf$/i.test(String(a.nome || arq.nome || ''))) return;
  const lido = await lerAGuia(a.id, async () => arq);
  const g = { valor: W.valorEmNumero(lido && lido.valor), vencimento: W.vencimentoComBarra(lido && lido.vencimento) };
  if (!W.podeMandarPix(g, Date.now())) return;
  const { pix, motivo } = await lerPixDaGuia(a.id, arq.buffer, g.valor);
  if (!pix) { st.log('whatsapp: guia sem Pix (' + (a.nome || a.id) + '): ' + (motivo || 'não achei')); return; }
  if (await guiaJaPaga(a.codigo, g)) { st.log('whatsapp: guia já paga na Área, sem o Pix (' + (a.nome || a.id) + ')'); return; }
  // o par sai junto (nada de outro número entra no meio) e inteiro: o limite por hora não pode cair entre a frase e o código
  await emOrdem(async () => {
    if (!chaves.pixNasGuias || !W.podeMandarPix(g, Date.now()) || W.motivoDoFreioDaResposta(respostasEnviadas.concat(Date.now()), Date.now())) return;
    await enviar(numero, { text: W.rotuloDoPix({ guia: String(a.nomeNoWhatsapp || a.nome || ''), valor: g.valor, vencimento: g.vencimento }) }, true, { seguida: true });
    await enviar(numero, { text: pix }, true, { seguida: true, cru: true });
  });
}

/** a guia de outra empresa do mesmo link: o id termina no código da empresa ("das-2026-11-58") */
const guiaDeOutra = (id, codigo) => { const m = /-\d{4}-\d{2}-(\d+)$/.exec(String(id)); return !!m && Number(m[1]) !== Number(codigo); };

/** A guia consta como paga na Área (o extrato da conta)? Sem Área ou sem extrato não dá para saber: false. */
async function guiaJaPaga(codigo, g) {
  if (!codigo) return false;
  for (const token of await require('./envios-do-nads').tokensDaEmpresa(st.db, codigo)) {
    const guias = (await st.db.collection('areasCliente').doc(token).collection('guias').where('vencimento', '==', g.vencimento).get()).docs.filter(d => !guiaDeOutra(d.id, codigo)).map(d => d.data() || {});
    if (guias.some(x => x.pagoEm && Math.abs(W.valorEmNumero(x.valor) - g.valor) < 0.01)) return true;
  }
  return false;
}

/** quantas guias o robô lê (valor e vencimento) antes de perguntar ao Claude */
const MAX_GUIAS_LIDAS = 6;
/** o que já foi lido, por id do arquivo (a guia não muda): id → { valor, vencimento } */
const guiasLidas = new Map();

/**
 * O valor e o vencimento de uma guia, lidos no PDF com o mesmo leitor do lote do Fiscal (o camposDaGuia das regras do
 * arquivador: DAS, DARF, DAE e DAM). Guardado por id. `baixar` só é chamado se ainda não leu. O teste troca por um de mentira.
 */
let lerAGuia = async (id, baixar) => {
  if (guiasLidas.has(id)) return guiasLidas.get(id);
  const arq = await baixar();
  const t = await require('./arquivador-novo').textoDoPdf(arq.buffer);
  const R2 = require('./arquivador-regras');
  const u = R2.norm((t.paginas || []).slice(0, 3).join('\n'));
  const regra = R2.REGRAS_PDF.find(x => ['DAS', 'DARF', 'DAE', 'DAM'].includes(x.tipo) && x.re.test(u));
  const c = (regra && regra.campos(u)) || {};
  const lido = { valor: String(c.valor || ''), vencimento: String(c.vencimento || '') };
  if (guiasLidas.size > 500) guiasLidas.clear();
  guiasLidas.set(id, lido);
  return lido;
};

/**
 * O que mais o Claude pode usar (27/11/2026, itens 4 a 7): as informações (certidões em certidoes/{codigo}, o que falta mandar
 * do mês anterior pela régua de cobrança, os honorários do Efí) e os documentos: as certidões que a Área do Cliente já tem
 * (areasCliente/{token}/documentos, em pedaços base64) e as NFS-e autorizadas do escritório (o PDF sai do XML). Cada parte
 * que falhar fica de fora sem derrubar as outras. Só lê quando o cliente escreve.
 */
async function extrasDaEmpresa(e) {
  const db = st.db;
  const cod = String(e.codigo);
  const agora = Date.now();
  const tenta = async (oque, f) => { try { return await f(); } catch (err) { st.log('whatsapp: não li ' + oque + ' de', cod, '-', err.message); return null; } };
  const cert = await tenta('as certidões', async () => { const s = await db.collection('certidoes').doc(cod).get(); return s.exists ? s.data() : null; });
  const pend = await tenta('as pendências', async () => {
    const cli = e.clienteId ? (await db.collection('clientes').doc(String(e.clienteId)).get()).data() : null;
    if (!cli) return null;
    const competencia = W.mesesParaProcurar(agora, 2)[1];
    const doc = (await db.collection('documentosMensal').doc(e.clienteId + '_' + competencia).get()).data() || null;
    return { competencia, faltando: require('./regua-cobranca').faltandoDo(cli, doc) };
  });
  const honorarios = await tenta('os honorários', async () => {
    const contratos = await db.collection('financeiroHonorarios').where('codigo', '==', cod).get();
    const lista = [];
    for (const c of contratos.docs) for (const [competencia, b] of Object.entries(c.get('boletosEfi') || {})) lista.push(Object.assign({ competencia }, b));
    return lista;
  });
  // os pedidos da Área (28/12/2026): "como está meu pedido?". Sem ler, nenhuma linha (melhor que dizer que não há)
  const pedidos = await tenta('os pedidos da Área', async () => W.linhasDosPedidos((await db.collection('chamados').where('codigos', 'array-contains', Number(cod)).get()).docs.map(d => d.data() || {}), cod, agora));
  const informacoes = W.informacoesDaEmpresa({ pedidos: pedidos || [], certidoes: cert, faltando: pend && pend.faltando, competenciaDasPendencias: pend && pend.competencia, honorarios: honorarios || [], agora });
  const achados = {};
  const mes = W.mesesParaProcurar(agora, 1)[0];
  await tenta('as certidões da Área do Cliente', async () => {
    const ponteiro = await db.collection('areasClientePorEmpresa').doc(cod).get();
    const token = ponteiro.exists ? String(ponteiro.get('token') || '') : '';
    if (!/^[0-9a-f]{40}$/.test(token)) return;
    const col = db.collection('areasCliente').doc(token).collection('documentos');
    const docs = (await col.where('tipo', '==', 'certidao').get()).docs
      // o link pode ser de várias empresas: só as desta (cert-<código>-…)
      .filter(d => Number(d.get('partes')) > 0 && (!/^cert-\d+-/.test(d.id) || d.id.startsWith('cert-' + Number(cod) + '-')));
    if (!docs.length) return;
    const partes = new Map(docs.map(d => [d.id, Number(d.get('partes'))]));
    achados.certidao = {
      registros: docs.map(d => ({ competencia: mes, enviadoEm: String(d.get('validoAte') || ''), arquivos: [{ nome: String(d.get('nome') || 'Certidão.pdf'), id: d.id }] })),
      baixar: async a => {
        const pedacos = [];
        for (let n = 0; n < (partes.get(a.id) || 0); n++) pedacos.push(String(((await col.doc(a.id + '~' + n).get()).data() || {}).base64 || ''));
        return { nome: a.nome, mime: 'application/pdf', buffer: Buffer.from(pedacos.join(''), 'base64') };
      },
    };
  });
  await tenta('as NFS-e', async () => {
    const notas = (await db.collection('nfseEmissoes').where('empresaCodigo', '==', Number(cod)).get()).docs
      .filter(d => d.get('status') === 'autorizada' && d.get('xmlNfse') && !/homolog/i.test(String(d.get('ambiente') || '')));
    if (!notas.length) return;
    const xml = new Map(notas.map(d => [d.id, String(d.get('xmlNfse'))]));
    achados.nfse = {
      registros: notas.map(d => ({ competencia: String(d.get('autorizadaEm') || '').slice(0, 7), enviadoEm: String(d.get('autorizadaEm') || ''), arquivos: [{ nome: 'NFS-e ' + (d.get('numeroNfse') || d.id) + '.pdf', id: d.id }] })),
      baixar: async a => ({ nome: a.nome, mime: 'application/pdf', buffer: Buffer.from(await require('./gerado/danfse').pdfDaDanfse(xml.get(a.id))) }),
    };
  });
  return { informacoes, achados };
}

/**
 * Os documentos e as informações da empresa para o Claude, guardados 60 s na memória (18/12/2026; curto para não esconder o documento que a equipe acabou de mandar): o cliente que manda 5
 * mensagens seguidas não faz o robô reler NFS-e, guias e boletos 5 vezes. A chave é a empresa (e os meses pedidos); o erro
 * não fica guardado. Com teto, sai a mais antiga.
 */
const documentosGuardados = new Map();
const GUARDAR_DOCUMENTOS_MS = 60000;
const MAX_DOCUMENTOS_GUARDADOS = 100;
async function guardadoPor1Min(partes, ler) {
  const k = partes.map(String).join('|');
  const g = documentosGuardados.get(k);
  if (g && Date.now() - g.em < GUARDAR_DOCUMENTOS_MS) return g.valor;
  const valor = await ler();
  documentosGuardados.delete(k);
  documentosGuardados.set(k, { em: Date.now(), valor });
  while (documentosGuardados.size > MAX_DOCUMENTOS_GUARDADOS) documentosGuardados.delete(documentosGuardados.keys().next().value);
  return valor;
}

/**
 * O Claude escreve (chave ia, 27/11/2026: "quero que o claude realmente escreva"): junta os documentos da empresa (o já
 * enviado e a pasta do Drive), manda ao Claude com as últimas falas, confere a resposta (só códigos da lista) e manda o
 * texto e os arquivos. false = o Claude não respondeu direito: quem chamou segue com o menu.
 */
function escreverComOClaude(r, empresa, guardada, agora, daEquipe) {
  return comDigitando(r.numero, () => escreverComOClaudeMesmo(r, empresa, guardada, agora, daEquipe));
}
async function escreverComOClaudeMesmo(r, empresa, guardada, agora, daEquipe) {
  const citados = W.mesesCitados(r.texto, agora);
  const achados = {};
  const grupos = [];
  for (const [tipo, acao] of [['guia', 'guias'], ['boleto', 'boleto'], ['dp', 'dp']]) {
    const a = await guardadoPor1Min([acao, empresa.codigo, citados.join(',')], () => registrosDe(acao, empresa, citados)).catch(err => { st.log('whatsapp: não li os documentos (' + acao + ') de', empresa.codigo, '-', err.message); return null; });
    if (a) { achados[tipo] = a; grupos.push({ tipo, registros: a.registros }); }
  }
  // as certidões (da Área do Cliente), as NFS-e do escritório e as informações (certidões, o que falta, honorários)
  const extras = await guardadoPor1Min(['extras', empresa.codigo, empresa.clienteId || ''], () => extrasDaEmpresa(empresa)).catch(err => { st.log('whatsapp: não li as informações de', empresa.codigo, '-', err.message); return null; });
  if (extras) for (const [tipo, a] of Object.entries(extras.achados)) { achados[tipo] = a; grupos.push({ tipo, registros: a.registros }); }
  const documentos = W.documentosParaOClaude(grupos, citados);
  // o valor e o vencimento de cada guia, lidos no PDF (27/11/2026: "que dia vence"): as mais recentes, ao mesmo tempo
  if (achados.guia) {
    const guias = documentos.filter(d => d.tipo === 'guia').slice(0, MAX_GUIAS_LIDAS);
    await Promise.all(guias.map(async d => {
      const lido = await lerAGuia(d.id, () => achados.guia.baixar({ id: d.id, nome: d.nome })).catch(() => null);
      if (lido) Object.assign(d, lido);
    }));
  }
  const historico = (guardada && guardada.historico) || [];
  // o que o escritório aprovou sobre o assunto (21/12/2026): só isso a IA pode explicar
  const trechos = W.saberDaConversa(r.texto, historico, saber, legislacao);
  const saida = await perguntarAoClaude(W.conversaParaOClaude({ empresa: empresa.nome, agora, documentos, historico, recebido: r.texto, informacoes: W.statusDosCitados(r.texto, await equipeDoNads(), statusDaEquipe, agora, almocoSozinho).concat(extras ? extras.informacoes : []), daEquipe: !!daEquipe, saber: trechos, cuidaDeTudo: !!chaves.iaCuida && !daEquipe })).catch(() => null);
  const resp = W.respostaDoEscritor(saida, documentos);
  if (!resp) return false;
  // só um "oi" não abre atendimento nem chamado (22/12/2026), mesmo que a IA lembre de um pedido antigo
  if (!daEquipe && (resp.equipe || resp.chamado) && W.ehSoCumprimento(r.texto)) {
    st.log('whatsapp: a IA quis chamar a equipe num cumprimento; não chamei');
    Object.assign(resp, { equipe: false, paraAEquipe: [], chamado: null, resposta: W.semFalarDaEquipe(resp.resposta).replace(W.SEM_FRASE, 'Oi! Em que posso ajudar?') });
  }
  // a ameaça clara (22/12/2026: Procon, Reclame Aqui, justiça, contestar pagamento) vai sempre a uma pessoa, mesmo que a IA não chame
  const delicado = !daEquipe && W.casoDelicado(r.texto);
  if (delicado && !resp.equipe) { resp.equipe = true; st.log('whatsapp: ' + delicado + '; passo para a equipe'); }
  // o cliente escreveu de novo enquanto a IA pensava (21/12/2026, "repetiu"): esta resposta não sai; a próxima responde tudo junto
  const depois = !daEquipe && !simulacao.getStore() && juntando.get(r.numero);
  if (depois) { depois.unshift(r.texto); st.log('whatsapp: o cliente escreveu de novo; a IA responde tudo junto'); return true; }
  if (!daEquipe && assumiram(r.numero, agora)) { st.log('whatsapp: a equipe respondeu enquanto a IA escrevia; a resposta dela não sai'); await esperarResposta(r, ''); return true; }
  // o pedido que a equipe precisa fazer (28/11/2026, item 6): com a chave chamados, vira chamado na Área do Cliente; sem a
  // chave ou sem a Área, vai para a equipe (o registro e a tarefa), uma vez só
  let chamado = '';
  // o mesmo assunto em seguida (22/12/2026, a prova: "a partir do dia 4" e "30 dias" abriam mais dois chamados das férias): o que
  // vem depois vai para a equipe, no mesmo protocolo
  const anterior = guardada && guardada.chamado;
  const continua = !!resp.chamado && !!anterior && anterior.tipo === resp.chamado.tipo && anterior.empresa === String(empresa.codigo) && agora - Number(anterior.em || 0) < CHAMADO_CONTINUA_MS;
  if (resp.chamado && chaves.chamados && !continua) chamado = await abrirChamado(empresa, resp.chamado, daEquipe ? '' : r.numero).catch(err => { st.log('whatsapp: não abri o chamado de', empresa.nome, '-', err.message); return 'erro'; });
  // para a equipe (30/11/2026, "melhora a questao de avisar a equipe"): a lista do Claude (ou o chamado que não abriu); o
  // cliente recebe, junto da resposta, o aviso de sempre com a lista
  resp.resposta = W.semCumprimentarDeNovo(resp.resposta, r.texto, agora, guardada && guardada.iaEm);
  const chamaAEquipe = resp.equipe || (resp.chamado && chamado !== 'aberto');
  const itens = resp.paraAEquipe.length ? resp.paraAEquipe : resp.chamado && chamado !== 'aberto' ? [resp.chamado.titulo || resp.chamado.texto.slice(0, 160)] : [];
  const ficaram = W.avisoDosQueFicaram(resp.ficaram);
  if (ficaram) resp.resposta += '\n' + ficaram;
  // a resposta sem as frases da equipe (o aviso com a lista vai embaixo e diz isso de um jeito só)
  // o chamado que abriu na Área sai sem o aviso da lista: a resposta diz que ficou registrado (22/12/2026)
  if (chamado === 'aberto' && !chamaAEquipe && !/registrad|anotad|registrei|anotei/i.test(resp.resposta)) resp.resposta += ' O pedido já está registrado.';
  const texto = chamaAEquipe ? W.semFalarDaEquipe(resp.resposta, resp.chamado) + '\n\n' + (chaves.equipe ? W.avisoDaEquipeAoCliente(itens, agora) : W.semEquipeAoCliente()) : resp.resposta;
  const h = W.historicoCom(W.historicoCom(historico, { de: 'cliente', texto: r.texto }), { de: 'robo', texto });
  // a conversa fica aberta no menu (o número digitado continua valendo), com as falas para a próxima vez
  // com a IA cuidando (21/12/2026), a resposta dela não reabre o menu: o número que vem depois é resposta a ela (iaEm)
  const cuida = !!chaves.iaCuida && !daEquipe;
  gravarAtendimento(r.numero, Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { etapa: 'menu', empresa, empresas: [], menuEm: cuida ? Number((guardada && guardada.menuEm) || 0) : agora, iaEm: agora, aguardando: false, invalidas: 0, historico: h }, chamado === 'aberto' ? { chamado: { tipo: resp.chamado.tipo, empresa: String(empresa.codigo), em: agora } } : {}));
  await enviar(r.numero, { text: texto }, true, { ia: true });
  let mandou = 0;
  // o arquivo que não saiu não derruba o aviso da equipe nem o protocolo, já prometidos ao cliente (18/12/2026)
  try {
    // dois arquivos com o mesmo nome para o cliente (os DAEs do mês) ganham (2), (3) (21/12/2026)
    const nomes = W.nomesSemRepetir(resp.documentos.map(d => W.nomeParaOCliente(d, empresa.nome)));
    const jaMandados = new Set();
    for (const [i, d] of resp.documentos.entries()) {
      const a = achados[d.tipo];
      if (a) mandou += await mandarArquivos(r.numero, [{ id: d.id, nome: d.nome, nomeNoWhatsapp: nomes[i], codigo: String(empresa.codigo), guia: d.tipo === 'guia' }], a.baixar, '', jaMandados);
    }
  } catch (err) { st.log('whatsapp: não mandei o arquivo para', empresa.nome, '-', err.message); }
  if (chamaAEquipe) {
    const oque = resp.chamado ? 'pediu (' + resp.chamado.tipo + '): ' + resp.chamado.texto : 'o cliente escreveu: ' + r.texto;
    // o resumo para quem assume (a urgência, o relato, o que já foi visto, a primeira frase): só no protocolo, nunca ao cliente
    const resumo = W.linhasDoTransbordo(delicado ? W.lerTransbordo(resp.transbordo, r.texto) : resp.transbordo);
    // o protocolo (10/12/2026): no setor da última coisa que foi ao cliente; a linha com o número vai logo depois
    const p = chaves.equipe && !simulacao.getStore()
      ? await abrirAtendimento(empresa, r, { setor: resp.setor || W.setorDoAssunto(r.texto + ' ' + itens.join(' ')), motivo: itens.join('; ') || oque, pedido: resumo.concat(itens.length ? itens : [r.texto]).slice(0, W.MAX_ITENS_DO_PEDIDO), disse: r.texto }).catch(err => { st.log('whatsapp: não abri o protocolo de', empresa.nome, '-', err.message); return null; })
      : null;
    if (p) { guardarProtocolo(r.numero, p.atendimento.protocolo); await enviar(r.numero, { text: (p.aviso ? p.aviso.curto + '\n\n' : '') + W.linhaDoProtocolo(p.atendimento.protocolo, p.setor, await nomesDe(p.uids)) }, true); await avisarDaFila(r.numero, p.atendimento); }
    await avisarAEquipe(empresa, r, oque, itens, p);
  } else if (!daEquipe) await tirarAEsperaDaIa(r);
  st.log('whatsapp: o Claude respondeu a ' + empresa.nome + (simulacao.getStore() ? ' na simulação' : '') + ' (' + mandou + ' arquivo(s)' + (chamado === 'aberto' ? ', abriu um chamado' : resp.equipe || resp.chamado ? ', chamou a equipe' : '') + ')');
  return true;
}

/**
 * A IA resolveu sozinha (22/12/2026: "como vamos gerenciar essa notify com a IA atendendo?"): a conversa que esperava alguém
 * deixa de esperar, e o aviso sai da tela. Com atendimento aberto ou outra pergunta no ar (W.aIaResolveuTudo), continua.
 */
function tirarAEsperaDaIa(r) {
  if (!chaves.conversas || simulacao.getStore()) return Promise.resolve();
  const vai = filaDaConversa.then(async () => {
    const ref = st.db.collection('solicitacoesEmail').doc(W.idDaConversa(r.numero));
    const c = (await ref.get()).data();
    if (!c || !Array.isArray(c.esperaDe) || !c.esperaDe.length) return;
    const a = W.lerAtendimento(c.atendimento);
    if ((a && a.status === 'aberto') || !W.aIaResolveuTudo(c.mensagens || [], r.texto)) return;
    await ref.update(W.espera([]));
    st.log('whatsapp: a IA resolveu, a conversa não espera mais ninguém');
  });
  filaDaConversa = vai.catch(err => { if (st) st.log('whatsapp: não tirei a espera:', err.message); });
  return filaDaConversa;
}

/**
 * A pessoa passou a pergunta do cliente para a IA (tipo W.TIPO_DA_IA, 08/12/2026, o balão do nads): o Claude responde as
 * últimas mensagens dele, com os documentos, e a conversa volta para o robô. Se ele não responder, a espera fica como estava.
 */
async function atenderComAIa(p) {
  if (!st) throw naoLigado();
  if (!chaves.ia) throw new Error('a chave Entender com o Claude do escritório está desligada (Ajustes › WhatsApp)');
  const u = p.criadoPorUid ? (await st.db.collection('usuarios').doc(String(p.criadoPorUid)).get()).data() : null;
  if (!u || u.ativo === false || !Array.isArray(u.roles) || !u.roles.includes('staff')) throw new Error('só a equipe passa a conversa para a IA');
  const ref = st.db.collection('solicitacoesEmail').doc(String(p.conversa || '-'));
  const c = (await ref.get()).data();
  if (!c || c.tipo !== 'whatsapp-conversa') throw new Error('não achei a conversa');
  const teste = deTeste(c.numero);
  if (!chaves.liberado && !teste) throw new Error('o WhatsApp do robô ainda não foi liberado para clientes');
  const empresa = (await empresasDoNumero(c.numero, teste)).find(e => e.codigo === c.codigo);
  if (!empresa) throw new Error('esse número não está mais no cadastro da empresa');
  if (!W.paraAIa(c.mensagens || []).pergunta) throw new Error('o cliente ainda não escreveu nada');
  // na vez dela, com a conversa lida de novo (22/12/2026): se a IA respondeu enquanto o pedido esperava (ou antes do clique),
  // não responde outra vez, e quem a conversa espera fica como está
  await emOrdem(async () => {
    await filaDaConversa;
    const atual = (await ref.get()).data() || c;
    if (W.aIaJaRespondeu(atual.mensagens || [])) { st.log('whatsapp: a IA já tinha respondido a', empresa.nome + '; não respondi de novo'); return; }
    const { pergunta, antes } = W.paraAIa(atual.mensagens || []);
    const espera = Array.isArray(atual.esperaDe) ? atual.esperaDe : [];
    await ref.update(W.espera([]));
    try {
      const guardada = Object.assign({}, W.CONVERSA_NOVA, atendimentos[c.numero] || {}, { historico: antes.reduce((h, f) => W.historicoCom(h, f), []) });
      delete guardada.pessoa;
      delete guardada.protocolo;   // 19/12/2026: volta para o robô também com o protocolo (senão a resposta seguinte do cliente não chega ao Claude)
      if (!await escreverComOClaude({ numero: c.numero, tipo: 'texto', texto: pergunta }, empresa, guardada, Date.now(), true)) throw new Error('a IA não respondeu (o Claude do PC do escritório está ligado?)');
    } catch (err) {
      await ref.update(W.espera(espera)).catch(() => {});
      throw err;
    }
  });
  return { status: 'concluido', concluidoEm: agoraIso() };
}

/**
 * O número sem cadastro (22/12/2026, core whatsappSemCadastro.ts): pergunta uma vez o assunto e passa a conversa para o setor
 * dele (ou para a pessoa que ela pedir); sem assunto conhecido, fica com quem já cuida dos sem cadastro (o esperarResposta do receber já marcou).
 * Grupo, contato registrado pela equipe e conversa desligada: nada, como antes.
 */
async function atenderSemCadastro(r, guardada, agora) {
  // o contato que a equipe registrou sem empresa também recebe a pergunta (23/12/2026, o dono: "caso seja um contato sem empresa
  // ela não deveria responder? e encaminhar para algum funcionário?"); antes a Sona ficava calada com ele
  if (!chaves.conversas || W.ehGrupo(String(r.numero)) || ehOEscritorio(r.numero)) return;
  // "3" no lugar do toque na enquete dos nomes (29/12/2026, as personas: chamava a equipe toda)
  if (guardada && guardada.semCadastro === 'escolhendo' && !r.voto && W.numeroDaOpcao(r.texto)) {
    const ultima = Object.values(enquetesGuardadas()).filter(e => e.tipo === 'pessoa' && W.mesmoNumero(e.numero, r.numero)).sort((x, y) => y.em - x.em)[0];
    const opcao = ultima && ultima.opcoes[W.numeroDaOpcao(r.texto) - 1];
    if (opcao) r = Object.assign({}, r, { texto: opcao.rotulo, voto: opcao.rotulo, enquete: 'pessoa' });
  }
  const equipe = await equipeDoNads();
  const sorteio = Math.random();
  // as perguntas do balancete (23/12/2026): para todos; com a chave do core desligada, só no celular de teste do Vitor
  const afunila = W.AFUNILA_PARA_TODOS || ehODoTeste(r.numero);
  let passo = W.passoSemCadastro(guardada, r.texto, agora, equipe, { ajustes, voto: r.enquete === 'assunto' ? r.voto : '', votoDaPessoa: r.enquete === 'pessoa' ? r.voto : '',
    votoDoDetalhe: W.ENQUETES_DO_DETALHE.includes(r.enquete) ? r.enquete : undefined, afunila, sorteio, consultoria, saber });
  if (!passo) { await anotarEnquantoEspera(r, agora); return; }
  // a raiva ou o cliente abalado (23/12/2026): o aviso de urgência que vai no pedido, no motivo e no celular de quem atende
  const urgencia = passo.acolhimento ? W.avisoDoAcolhimento(passo.acolhimento, r.texto) : passo.urgente ? W.avisoDaEmocao(passo.urgente, r.texto) : '';
  // falta a pessoa (23/12/2026): a enquete com os nomes do setor; com uma pessoa só, não há o que escolher e vai direto a ela
  // só os nomes de quem está no escritório (23/12/2026)
  // 23/12/2026 (as personas): a enquete listava quem não abre a Sona, e ela dizia "já chamei Fabiana" chamando a Nilma
  const abrem = nadszapParaAEquipe ? null : W.quemAbreONadszap(equipe);
  // no caminho em que o cliente escolhe o nome, "o setor" é quem o dono escolheu na tela (whatsappAjustes.ts)
  const equipeDela = W.equipeDoAssunto(equipe, ajustes, passo.guardar.assunto, passo.guardar.detalhe && passo.guardar.detalhe.docs, passo.escolher || (passo.alvo && passo.alvo.setor) || passo.guardar.setor);
  const todos = W.equipePresente(equipeDela, statusDaEquipe, agora);
  const presentes = todos.filter(x => !abrem || abrem.includes(x.uid));
  const daPessoa = passo.escolher ? W.enqueteDaPessoa(presentes, passo.escolher, afunila ? Math.random() : 0, !passo.guardar.detalhe, todos) : null;
  if (passo.escolher && !daPessoa) {
    const { assunto, disse, detalhe } = passo.guardar;
    const direto = W.escolheuAPessoa(equipeDela, passo.escolher, W.unicaDoSetor(presentes, passo.escolher), agora, { assunto, disse, detalhe, sorteio: Math.random(), ditas: W.ultimasDitas(guardada && guardada.ditas, [passo.responder]) });
    passo = Object.assign(direto, { responder: passo.responder, mais: [...(passo.mais || []), ...(passo.depois ? [passo.depois] : [])], depois: direto.responder });
  }
  const conversa = Object.assign({}, W.CONVERSA_NOVA, guardada || {}, passo.guardar);
  // enquanto ele escolhe, a conversa já espera o setor: se ele não tocar em ninguém, não fica perdida
  const setor = passo.alvo ? passo.alvo.setor : passo.escolher || (passo.guardar.semCadastro === 'detalhando' ? passo.guardar.setor : undefined);
  // quem ele pediu por escrito e não atende pela Sona dá lugar a quem atende, e ela diz o nome de quem vem de verdade
  let pediuOutra = '';
  if (abrem && passo.alvo && passo.alvo.uids.length && passo.alvo.nome && !passo.alvo.uids.some(u => abrem.includes(u))) {
    const atendem = W.quemVeONadszap(equipe, passo.alvo.uids, setor).filter(u => abrem.includes(u));
    const quem = atendem.length === 1 ? equipe.find(x => x.uid === atendem[0]) : null, novo = quem ? W.nomeCurto(String(quem.nome || '')) : '';
    if (atendem.length) {
      pediuOutra = passo.alvo.nome;
      const troca = t => (t ? String(t).split('*' + pediuOutra + '*').join(novo ? '*' + novo + '*' : 'a equipe').split(pediuOutra).join(novo || 'a equipe') : t);
      passo = Object.assign({}, passo, { responder: troca(passo.responder), depois: troca(passo.depois), mais: (passo.mais || []).map(troca), alvo: { uids: atendem, setor: passo.alvo.setor, nome: novo },
        guardar: Object.assign({}, passo.guardar, { quem: novo }) });
      // o "tudo bem?" da primeira mensagem continua na frente
      const porAqui = 'Por aqui quem cuida disso é *' + novo + '*', saudou = /, tudo bem\?$/.test(passo.responder || '');
      if (novo) passo = Object.assign({}, passo, saudou ? { mais: [porAqui, ...(passo.mais || [])] } : { mais: [passo.responder, ...(passo.mais || [])].filter(Boolean), responder: porAqui });
    }
  }
  const pedidos = passo.alvo && passo.alvo.uids.length ? passo.alvo.uids : W.doSetorSemEmpresa(equipeDela, setor || null);
  const doAssunto = await quemVe(pedidos, setor, equipeDela);
  const uids = setor || pedidos.length ? await quemCuida(r.numero, doAssunto) : [];
  // quem ele escolheu está fora ou ausente (23/12/2026): o porquê no lugar do "já chamei fulano"
  const avisoSemCadastro = passo.alvo && passo.alvo.uids.length ? await avisoDoStatus(pedidos, uids, setor) : null;
  if (avisoSemCadastro) passo = Object.assign({}, passo, passo.depois ? { depois: avisoSemCadastro.completo } : { responder: avisoSemCadastro.completo });
  // 23/12/2026 (o dono: "podia gerar um protocolo, não?"): com o setor do assunto, quem não tem empresa também ganha protocolo,
  // já com quem recebe; sem setor (o assunto que o robô não conhece), fica como antes, com a equipe toda e sem número
  const id = W.idDaConversa(r.numero);
  let p = null, naFila = false;
  if (passo.alvo && uids.length && setor && chaves.equipe) {
    const guardado = (await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {};
    const atual = W.lerAtendimento(guardado.atendimento);
    const nome = String(guardado.nome || guardado.empresa || '') || R.numeroFormatado(r.numero);
    // quem ele escolheu vai anotado só quando chega a outra pessoa: com o Nadszap fechado, quem recebe pode ser o diretor do setor
    const pedido = [urgencia ? urgencia : '', passo.bloqueou ? CLICOU_DEMAIS : '', W.pedidoDeQuemNaoTemCadastro(passo.guardar), pediuOutra ? 'Pediu para falar com ' + pediuOutra : passo.alvo.nome && !uids.some(u => passo.alvo.uids.includes(u)) ? (passo.indicou ? 'O assunto é com ' : 'Pediu para falar com ') + passo.alvo.nome : ''].filter(Boolean);
    // insistiu nas enquetes: o que já está aberto passa a todos do assunto
    if (passo.bloqueou && atual && atual.status === 'aberto' && !atual.aceitoPor && atual.setor === setor) {
      if (!await chamarOSetorTodo(id, r.numero, atual, CLICOU_DEMAIS)) await chamarDeNovo(id, atual);
      p = { atendimento: atual, novo: false };
    } else p = await abrirAtendimento({ codigo: '', nome }, r, { setor, pessoas: uids, motivo: (urgencia ? urgencia + '. ' : '') + 'sem empresa no cadastro' + (passo.alvo.nome ? (passo.indicou ? ', o assunto é com ' : ', quer falar com ') + passo.alvo.nome : ''), pedido, disse: passo.guardar.disse || '', nome: passo.alvo.nome || '' })
      .catch(err => { st.log('whatsapp: não abri o protocolo do número sem cadastro -', err.message); return null; });
  }
  // corrigiu o pedido com o protocolo aberto (23/12/2026, as personas): o resumo de quem atende troca o pedido antigo pelo novo
  if (passo.corrigiu && chaves.equipe) {
    const novoPedido = W.pedidoDeQuemNaoTemCadastro(passo.guardar);
    await mudarConversa(id, c => {
      const a = W.lerAtendimento(c.atendimento);
      if (!a || a.status !== 'aberto' || !novoPedido) return null;
      const itens = (a.pedido || []).filter(x => x !== passo.corrigiu.de && x !== novoPedido);
      return { atendimento: Object.assign({}, a, { pedido: [...itens, novoPedido] }) };
    }).catch(err => st.log('whatsapp: não troquei o resumo do pedido -', err.message));
  }
  if (!passo.responder && passo.alvo) passo = Object.assign({}, passo, { responder: W.agradecimento(passo.alvo.nome, W.vozDaSona(Math.random(), guardada && guardada.ditas), agora) });
  // a pessoa está com outro cliente (23/12/2026): no lugar do "já está vindo", a fila
  if (p && !urgencia && !passo.bloqueou && await estaNaFila(id, p.atendimento)) {
    naFila = true;
    const fila = W.fraseDaEspera(W.FRASES_DA_FILA, passo.alvo.nome || '', W.vozDaSona(Math.random(), W.ultimasDitas(guardada && guardada.ditas, [passo.depois ? passo.responder : ''])));
    passo = Object.assign({}, passo, passo.depois ? { depois: fila } : { responder: fila });
  }
  if (uids.length && !p) {
    let nome = '';
    await mudarConversa(id, x => { nome = String(x.nome || x.empresa || ''); return Object.assign({ pessoas: W.pessoasDaConversa(x.pessoas, uids) }, W.espera(uids), avisoSemCadastro ? { avisoDoStatus: avisoSemCadastro.chave } : {}); });
    if (passo.alvo) for (const uid of uids) avisarNoCelular(uid, { nome: nome || R.numeroFormatado(r.numero) }, { motivo: (urgencia ? urgencia + '. ' : '') + 'Número sem cadastro: "' + String(r.texto).slice(0, 160) + '"' }, false);
  }
  // com raiva e sem assunto (23/12/2026): a conversa é da equipe toda, e quem já a espera é chamado no celular
  if ((urgencia || passo.bloqueou) && !uids.length) {
    const doc = (await st.db.collection('solicitacoesEmail').doc(id).get()).data() || {};
    for (const uid of Array.isArray(doc.esperaDe) ? doc.esperaDe : []) avisarNoCelular(uid, { nome: String(doc.nome || doc.empresa || '') || R.numeroFormatado(r.numero) }, { motivo: (urgencia ? urgencia : CLICOU_DEMAIS) + ': "' + String(r.texto).slice(0, 160) + '"' }, false);
  }
  // com uma pessoa só, a conversa fica com ela (as 4 h de quem respondeu): o robô não pergunta mais nada
  if (passo.alvo && uids.length && doAssunto.length === 1) conversa.pessoa = { uid: uids[0], em: agora };
  else if (passo.bloqueou) delete conversa.pessoa;
  // ela se despediu, sem ninguém para chamar (23/12/2026): a conversa não fica pendente com a equipe
  if (passo.encerrou) await mudarConversa(id, () => W.espera([]));
  const enquete = passo.enquete || (passo.escolher ? daPessoa : null);
  const doProtocolo = p && !passo.bloqueou && (p.novo || !urgencia) ? W.mensagemDoProtocolo(p.atendimento.protocolo, p.novo) : '';
  // nas esperas de 2 e 5 minutos ela fala o nome de quem foi chamado de verdade (quem cobre as férias, e não quem está fora)
  const veio = p && uids.length === 1 && !passo.alvo.uids.includes(uids[0]) ? equipe.find(x => x.uid === uids[0]) : null;
  if (p) conversa.chamei = { protocolo: p.atendimento.protocolo, nome: veio ? W.nomeCurto(String(veio.nome || '')) : passo.alvo.nome || '' };
  // o que ela diz agora fica guardado, para não repetir palavra nas próximas 4 mensagens (23/12/2026)
  conversa.ditas = W.ultimasDitas(guardada && guardada.ditas, [passo.responder, ...(passo.mais || []), passo.depois, doProtocolo, enquete && enquete.pergunta]);
  gravarAtendimento(r.numero, conversa);
  if (p) guardarProtocolo(r.numero, p.atendimento.protocolo);
  if (passo.bloqueou) pararAEspera(id);   // nos 30 minutos ela não fala
  if (naFila && esperasDoAceite[id]) { esperasDoAceite[id].fila = true; guardarEsperas(); }
  if (passo.responder) await enviar(r.numero, { text: passo.responder }, true);
  // a resposta de uma dúvida e a oferta da consultoria (23/12/2026): em mensagens curtas, uma atrás da outra
  for (const m of passo.mais || []) await enviar(r.numero, { text: m }, true, { seguida: true });
  // em mensagens curtas, como gente (22/12/2026): a segunda com o "digitando", sem o intervalo sorteado; o protocolo, separado
  if (passo.depois) await enviar(r.numero, { text: passo.depois }, true, { seguida: true });
  if (doProtocolo) await enviar(r.numero, { text: doProtocolo }, true, { seguida: true });
  // a pergunta vai em outra mensagem, sem o nome: a enquete; sem ela (a chave desligada, não saiu), o texto
  if (enquete && !await mandarEnquete(r.numero, enquete)) await enviar(r.numero, { text: enquete.tipo === 'assunto' ? enquete.pergunta : W.perguntaEmTexto(enquete) }, true);
  st.log('whatsapp: número sem cadastro -', urgencia ? 'emoção: ' + (passo.urgente || passo.acolhimento) + ', passei para ' + (uids.length || 'a equipe') : passo.encerrou ? 'me despedi' : passo.guardar.semCadastro === 'cumprimentou' ? 'cumprimentei e espero a resposta' : !passo.alvo && enquete ? 'perguntei (' + enquete.tipo + ')' : passo.guardar.semCadastro === 'detalhando' ? 'perguntei (' + passo.guardar.detalhe.etapa + ')' : uids.length ? 'passei para ' + uids.length + ' pessoa(s)' : 'ficou com a equipe');
}

/** O autoatendimento: a regra (core) diz o que responder e o que buscar; aqui só busca e manda. */
async function atender(r, agora, opcoes = {}) {   // devolve true se o Claude respondeu ao cliente
  const sim = simulacao.getStore();
  // 22/12/2026: com a trava aberta o celular de teste é um número como outro qualquer (deTeste). Aqui ainda valia a lista crua,
  // e o celular de teste sem cadastro caía na empresa de teste: a IA falou a ele dos extratos que faltavam dela
  const teste = deTeste(r.numero);
  if (!sim && !chaves.liberado && !teste) return;
  const empresas = sim ? sim.empresas : await empresasDoNumero(r.numero, teste);
  let guardada = W.semOutraEmpresa(lerAtendimento(r.numero), empresas.map(e => e.codigo));
  // sem cadastro (22/12/2026): nada de documento, menu ou IA; só a pergunta "qual assunto você gostaria de tratar?"
  if (!sim && !empresas.length) { await atenderSemCadastro(r, guardada, agora); return; }
  // a empresa escrita na mensagem (28/12/2026: "Quero falar da guia do DAS, da empresa Mercado Sul", do botão da Área): vale mais
  // que a guardada, e só entre as deste número
  const dita = !r.voto && empresas.length > 1 ? W.empresaDita(r.texto, empresas) : null;
  const naPergunta = !!guardada && guardada.etapa === 'empresa';
  if (naPergunta && guardada.pendente && agora - Number(guardada.menuEm || 0) > W.PENDENTE_VALE_MS) { guardada = Object.assign({}, guardada, { historico: [] }); delete guardada.pendente; }
  if (dita && naPergunta && W.soONomeDaEmpresa(r.texto, dita.nome)) {
    // só o nome: a escolha na pergunta "Qual delas?", mesmo depois da meia hora em que o número vale
    r = Object.assign({}, r, { texto: String(empresas.indexOf(dita) + 1) });
    guardada = Object.assign({}, guardada, { menuEm: agora });
  } else if (dita) {
    // o pedido feito antes da pergunta vai junto com o que ele escreveu agora
    if (naPergunta && guardada.pendente) r = Object.assign({}, r, { texto: guardada.pendente + '\n' + r.texto });
    guardada = comEmpresaDita(guardada, dita, agora);
    gravarAtendimento(r.numero, guardada);
  }
  // com raiva, xingando ou reclamando (23/12/2026, o Vitor: "você sempre vai direcionar a um atendente o mais rápido possível"): sem
  // menu e sem esperar a IA, a Sona reconhece e abre o atendimento na hora
  const emocao = chaves.equipe && !r.voto && empresas.length ? W.emocaoDoCliente(r.texto) : null;
  if (emocao) {
    // já acolheu e já passou: não repete a desculpa, quem está com ele vê a mensagem
    if (guardada && agora - Number(guardada.irritadoEm || 0) < W.PERGUNTA_VALE_MS) { await esperarResposta(r, ''); return true; }
    const e = (guardada && guardada.empresa && empresas.find(x => x.codigo === guardada.empresa.codigo)) || empresas[0];
    const frase = W.acolher(emocao, '', agora, W.vozDaSona(Math.random(), guardada && guardada.ditas));
    const historico = W.historicoCom(W.historicoCom((guardada && guardada.historico) || [], { de: 'cliente', texto: r.texto }), { de: 'robo', texto: frase.responder + ' ' + frase.depois });
    gravarAtendimento(r.numero, Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { etapa: 'menu', empresa: e, empresas: [], menuEm: agora, aguardando: false, invalidas: 0, historico, irritadoEm: agora, ditas: W.ultimasDitas(guardada && guardada.ditas, [frase.responder, frase.depois]) }));
    await enviar(r.numero, { text: frase.responder }, true);
    st.log('whatsapp: emoção: ' + emocao + '; passo para a equipe');
    await fazer({ tipo: 'escritorio', empresa: e, setor: W.setorDoAssunto(r.texto) || undefined, motivo: W.avisoDaEmocao(emocao, r.texto), frase: frase.depois }, r);
    return true;
  }
  // o "tá", "ok", "obrigado" (30/11/2026): encerra o atendimento uma vez, sem o Claude; os seguintes, nada
  const ok = empresas.length ? W.passoDoOk(guardada, r.texto, agora) : null;
  if (ok) {
    gravarAtendimento(r.numero, Object.assign({}, ok.conversa, { empresas: [], historico: W.historicoCom((guardada && guardada.historico) || [], { de: 'cliente', texto: r.texto }) }));
    if (ok.responder) await enviar(r.numero, { text: ok.responder }, true);
    return;
  }
  // "queria falar com o Gustavo" (10/12/2026): o nome de alguém da equipe (ou o setor) abre o protocolo direto, sem o Claude
  const daConversa = (guardada && guardada.empresa && empresas.find(e => e.codigo === guardada.empresa.codigo)) || (empresas.length === 1 ? empresas[0] : null);
  if (chaves.equipe && daConversa && W.vaiAoClaude(r.texto)) {
    const [cad] = await cadastrosDoCodigo(st.db, daConversa.codigo, 1);
    const equipe = await equipeDoNads();
    // "quero o fiscal", "tem como o Vitor me ligar" (21/12/2026): o pedido claro também vale aqui
    const alvo = W.comQuemQuerFalar(r.texto, equipe, Object.values((cad && cad.responsaveis) || {})) || W.comQuemDoPedido(W.pedidoDePessoaOuSetor(r.texto, equipe), equipe);
    if (alvo) {
      const historico = W.historicoCom(W.historicoCom((guardada && guardada.historico) || [], { de: 'cliente', texto: r.texto }), { de: 'robo', texto: '(passou para ' + (alvo.nome || W.NOME_DO_SETOR[alvo.setor]) + ')' });
      gravarAtendimento(r.numero, Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { etapa: 'menu', empresa: daConversa, empresas: [], menuEm: agora, aguardando: false, invalidas: 0, historico }));
      await fazer({ tipo: 'escritorio', empresa: daConversa, pessoas: alvo.uids, nome: alvo.nome, ...(alvo.setor ? { setor: alvo.setor } : {}) }, r);
      return;
    }
    // "quero falar com um humano", "o responsável", "me liga" (21/12/2026): abre o atendimento direto, sem a IA pedir o assunto
    if (W.pedeUmaPessoa(r.texto)) {
      const historico = W.historicoCom(W.historicoCom((guardada && guardada.historico) || [], { de: 'cliente', texto: r.texto }), { de: 'robo', texto: '(passou para a equipe)' });
      gravarAtendimento(r.numero, Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { etapa: 'menu', empresa: daConversa, empresas: [], menuEm: agora, aguardando: false, invalidas: 0, historico }));
      await fazer({ tipo: 'escritorio', empresa: daConversa, motivo: 'pediu para falar com uma pessoa: "' + String(r.texto).slice(0, 160) + '"' }, r);
      return;
    }
  }
  // com o protocolo aberto (19/12/2026), o texto solto é de quem cuida dele: nem o "não entendi" nem o Claude; quem cuida responde pelo nads
  if (W.textoSoltoDoProtocolo(guardada, r.texto, agora, !!chaves.iaCuida)) { await esperarResposta(r, ''); if (!sim) await anotarEnquantoEspera(r, agora); return; }
  // citou outra empresa dele sem deixar claro, ou disse que não é a da conversa (28/12/2026): pergunta, com o pedido guardado
  if (chaves.iaCuida && chaves.ia && !opcoes.soClaude && !r.voto && daConversa && empresas.length > 1 && W.duvidaDaEmpresa(r.texto, empresas, daConversa.codigo)) {
    const conv = Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { etapa: 'empresa', empresa: null, empresas: [], menuEm: agora, aguardando: true, invalidas: 0, historico: [], iaEm: 0, pendente: r.texto });
    delete conv.empresaCerta;
    gravarAtendimento(r.numero, conv);
    await responderComEnquete(r.numero, W.textoDasEmpresas(empresas, agora));
    return true;
  }
  // "qual o link da área?", "esqueci a senha (28/12/2026): a resposta pronta, sem a IA; a segunda vez segue o caminho de sempre
  const daArea = !opcoes.soClaude && !r.voto && empresas.length ? W.pedidoDaArea(r.texto, empresas.map(e => e.nome)) : null;
  if (daArea && agora - Number((guardada && guardada.areaEm) || 0) > W.AREA_DE_NOVO_MS) {
    const [primeira, segunda] = W.respostaDaArea(daArea);
    const historico = W.historicoCom(W.historicoCom((guardada && guardada.historico) || [], { de: 'cliente', texto: r.texto }), { de: 'robo', texto: primeira + '\n' + segunda });
    gravarAtendimento(r.numero, Object.assign({}, W.CONVERSA_NOVA, guardada || {}, { historico, areaEm: agora }));
    await enviar(r.numero, { text: primeira }, true);
    await enviar(r.numero, { text: segunda }, true, { seguida: true });
    await tirarAEsperaDaIa(r);
    st.log('whatsapp: passei ' + (daArea === 'link' ? 'o endereço da Área do Cliente' : 'como criar a senha da Área do Cliente'));
    return true;
  }
  // o texto livre ("me manda o DAS") com a chave ia: o Claude do escritório escreve a resposta
  let claudeCalou = false;
  // com a chave iaCuida (21/12/2026), até o "oi" vai à IA; só o "menu" e o número sozinho ficam com o menu
  const paraAIa = chaves.iaCuida ? W.vaiAIaQueCuida(r.texto, guardada) : W.vaiAoClaude(r.texto);
  if (chaves.ia && paraAIa && empresas.length) {
    if (daConversa && await escreverComOClaude(r, daConversa, guardada, agora)) return true;   // o Claude respondeu
    claudeCalou = !!daConversa;
  }
  // a legenda do arquivo (19/12/2026): sem a resposta do Claude, nem menu nem "não entendi"; só a confirmação do arquivo, e a equipe vê
  if (opcoes.soClaude) { if (empresas.length) await esperarResposta(r, ''); return false; }
  const passo = W.passoDoAtendimento(guardada, r.texto, empresas, agora, ultimoPedidoPara(r.numero), { comClaude: !!chaves.ia, comEquipe: !!chaves.equipe, claudeCalou, iaCuida: !!chaves.iaCuida });
  // a empresa que ele acabou de escolher na pergunta "Qual delas?" (28/12/2026): empresaEhCerta
  const certa = passo.conversa.etapa === 'empresa' ? null : guardada && guardada.etapa === 'empresa' && passo.conversa.empresa ? { codigo: passo.conversa.empresa.codigo, em: agora } : (guardada && guardada.empresaCerta) || null;
  // com a IA cuidando e o número em mais de uma empresa (21/12/2026): o pedido escrito antes de escolher a empresa fica guardado
  // e, escolhida a empresa, vai à IA no lugar do menu
  const cuidando = chaves.iaCuida && chaves.ia;
  const guardado = cuidando && guardada && guardada.etapa === 'empresa' && guardada.pendente;
  if (guardado && passo.conversa.etapa === 'menu' && passo.conversa.empresa && !passo.acao) {
    const conv = Object.assign({}, passo.conversa, { empresas: [], aguardando: false, historico: (guardada && guardada.historico) || [] }, certa ? { empresaCerta: certa } : {});
    delete conv.pendente;
    gravarAtendimento(r.numero, conv);
    if (await escreverComOClaude(Object.assign({}, r, { texto: guardado }), passo.conversa.empresa, conv, agora)) return true;
  }
  const h = W.historicoCom(W.historicoCom((guardada && guardada.historico) || [], { de: 'cliente', texto: r.texto }),
    { de: 'robo', texto: passo.responder || (passo.acao ? '(mandou: ' + passo.acao.tipo + ')' : '') });
  const pendente = cuidando && paraAIa && !daConversa && passo.conversa.etapa === 'empresa' ? { pendente: r.texto } : {};
  const nova = Object.assign({}, passo.conversa, { empresas: [], historico: h }, pendente);
  if (certa) nova.empresaCerta = certa; else delete nova.empresaCerta;
  if (nova.etapa !== 'empresa') delete nova.pendente;   // o pedido guardado só vale até a escolha da empresa
  gravarAtendimento(r.numero, nova);
  if (passo.responder) await responderComEnquete(r.numero, passo.responder);   // o menu com a enquete (21/12/2026)
  if (passo.acao) await fazer(passo.acao, r);
  // o texto solto de quem responde a um envio: o robô fica quieto, e a pessoa responde pelo nads
  if (!passo.responder && !passo.acao && empresas.length) await esperarResposta(r, '');
}

let drive = () => require('./drive-indice').getDrive();   // o teste troca por um de mentira

/** Um arquivo do Drive (os ids vêm dos registros do próprio robô): { nome, mime, buffer }. */
async function doDrive(id) {
  const meta = await drive().files.get({ fileId: id, fields: 'name,mimeType,size', supportsAllDrives: true });
  if (Number(meta.data.size) > MAX_ARQUIVO_BYTES) throw new Error('o arquivo passa de 10 MB');
  const r = await drive().files.get({ fileId: id, alt: 'media', supportsAllDrives: true }, { responseType: 'arraybuffer', timeout: 120000 });
  return { nome: String(meta.data.name || 'documento'), mime: String(meta.data.mimeType || 'application/octet-stream'), buffer: Buffer.from(r.data) };
}

/** o mapa das pastas de cada ano (drive-indice.js › raizDoAno), guardado 10 min: é um documento grande. ano → { em, dados } */
const raizDoMapa = new Map();

/**
 * As guias do Fiscal dos meses pedidos, pelo mapa da pasta do cliente (driveIndice/{id} + partes, o mesmo que o robô do
 * Drive mantém): o mesmo filtro da lista curta (guias-do-fiscal.js › guiasDoFiscalNaPasta). Cada mês no mapa do ano dele.
 * Os ids vêm do mapa daquela empresa: nunca um id qualquer do Drive.
 */
async function guiasDoMapa(e, meses) {
  const anos = [...new Set(meses.map(m => m.slice(0, 4)))];
  return [].concat(...await Promise.all(anos.map(ano => guiasDoMapaDoAno(e, ano, meses.filter(m => m.slice(0, 4) === ano)))));
}
async function guiasDoMapaDoAno(e, ano, doAno) {
  const db = st.db;
  const di = require('./drive-indice');
  let guardado = raizDoMapa.get(ano);
  if (!guardado || Date.now() - guardado.em > 10 * 60000) { guardado = { em: Date.now(), dados: (await di.raizDoAno(db, ano)) || {} }; raizDoMapa.set(ano, guardado); }
  const raiz = guardado.dados;
  const cli = (raiz.clientes || []).find(x => String(x.codigo == null ? '' : x.codigo).trim() === String(e.codigo));
  if (!cli || !cli.id) return [];
  const ref = db.collection('driveIndice').doc(cli.id);
  const partes = Math.min(Number(((await ref.get()).data() || {}).partes || 0), 20);
  const itens = [];
  for (let n = 0; n < partes; n++) itens.push(...((((await ref.collection('partes').doc(String(n)).get()).data()) || {}).itens || []));
  const porMes = require('./guias-do-fiscal').guiasDoFiscalNaPasta(itens, cli.id, di.caminhos, di.chaveDeNome);
  return doAno.filter(m => porMes.has(m)).map(m => ({ competencia: m, enviadoEm: '', arquivos: porMes.get(m).map(a => ({ nome: a.n, id: a.i })) }));
}

/**
 * Os documentos da empresa: { registros, baixar(arquivo) }. Guias e DP: o que o escritório já enviou pelo nads e, desde
 * 27/11/2026 ("procura no drive"), as listas da pasta do Drive dos últimos meses (fiscalArquivos / dpArquivos, sem o que o
 * DP tirou em dpEnviosFora). Boleto: só o lote já mandado por e-mail. Só lê quando o cliente pede.
 */
async function registrosDe(tipo, e, citados = []) {
  const db = st.db;
  if (tipo === 'guias' || tipo === 'dp') {
    const snap = await db.collection('solicitacoesEmail').where('codigo', '==', e.codigo).where('tipo', '==', tipo === 'guias' ? 'envioFiscal' : 'envioDp').get();
    const enviados = snap.docs.map(d => d.data()).filter(x => x.status === 'enviado').map(x => ({
      competencia: String(x.competencia || ''), enviadoEm: String(x.enviadoEm || ''),
      arquivos: tipo === 'guias'
        ? (Array.isArray(x.guiasDrive) ? x.guiasDrive : []).filter(g => g && g.id).map(g => ({ nome: String(g.nome || ''), id: String(g.id) }))
        : (Array.isArray(x.arquivos) ? x.arquivos : []).filter(id => typeof id === 'string' && id).map(id => ({ nome: '', id })),
    }));
    const colecao = tipo === 'guias' ? 'fiscalArquivos' : 'dpArquivos';
    // os últimos meses e os que o cliente citou ("me manda os documentos de janeiro", 27/11/2026)
    const procurar = [...new Set(W.mesesParaProcurar(Date.now()).concat(citados))];
    const meses = await Promise.all(procurar.map(async competencia => {
      const d = await db.collection(colecao).doc(competencia).get();
      const fora = tipo === 'dp' ? await db.collection('dpEnviosFora').doc(competencia).get() : null;
      return { competencia, doc: d.exists ? d.data() : null, fora: fora && fora.exists ? fora.data() : null };
    }));
    const daPasta = W.registrosDaPasta(meses, String(e.codigo));
    // as guias de um mês citado que a lista curta (fiscalArquivos) não tem: direto no mapa da pasta do cliente
    // (27/11/2026, "Sim, faz aqui"): o mapa do ano tem todos os meses; só lê quando falta o mês pedido
    if (tipo === 'guias') {
      const faltam = citados.filter(c => !daPasta.some(x => x.competencia === c) && !enviados.some(x => x.competencia === c && x.arquivos.length));
      if (faltam.length) daPasta.push(...await guiasDoMapa(e, faltam).catch(err => { st.log('whatsapp: não li o mapa da pasta de', e.codigo, '-', err.message); return []; }));
    }
    // o envio do DP guarda só os ids: o nome vem da lista da pasta
    const nomes = new Map();
    daPasta.forEach(x => x.arquivos.forEach(a => nomes.set(a.id, a.nome)));
    enviados.forEach(x => x.arquivos.forEach(a => { if (!a.nome) a.nome = nomes.get(a.id) || ''; }));
    return { registros: enviados.concat(daPasta), baixar: a => doDrive(a.id) };
  }
  // o boleto: os contratos da empresa nos Honorários e os boletos já enviados por e-mail
  const contratos = await db.collection('financeiroHonorarios').where('codigo', '==', e.codigo).get();
  const registros = [];
  const dados = new Map();
  for (const c of contratos.docs) {
    const bs = await db.collection('financeiroBoletos').where('contratoId', '==', c.id).get();
    for (const b of bs.docs) {
      const x = b.data();
      // o já enviado por e-mail e, desde 27/11/2026 (a 2ª via), o boleto emitido pelo Efí (efi_<chargeId>), mesmo sem o envio
      const doEfi = b.id.startsWith('efi_') && Number(x.partes) > 0;
      if ((!x.envio || x.envio.status !== 'enviado') && !doEfi) continue;
      dados.set(b.id, x);
      registros.push({ competencia: String(x.competencia || ''), enviadoEm: String((x.envio && x.envio.enviadoEm) || ''), arquivos: [{ nome: 'Boleto de honorários - ' + e.nome + '.pdf', id: b.id }] });
    }
  }
  return {
    registros,
    baixar: async a => ({ nome: a.nome, mime: 'application/pdf', buffer: await require('./lote-dp').bufferDoArquivo(db.collection('financeiroBoletos').doc(a.id), dados.get(a.id)) }),
  };
}

/** A opção que o cliente escolheu no menu: o pedido para falar com a equipe ou os arquivos do mês mais recente. */
async function fazer(acao, r) {
  const e = acao.empresa;
  if (acao.tipo === 'escritorio') { await falarComOSetor(acao, r); return; }
  const achado = await registrosDe(acao.tipo, e).catch(err => { st.log('whatsapp: não achei os documentos (' + acao.tipo + ') de', e.codigo, '-', err.message); return null; });
  const registro = achado ? W.envioMaisRecente(achado.registros) : null;
  // o boleto de honorários que não achou vai direto ao DP (o Savio), sem o "responda 6", que no menu é funcionários (21/12/2026)
  const direto = !registro && acao.tipo === 'boleto' && !!chaves.equipe;
  const legenda = W.textoDosDocumentos(acao.tipo, e, registro, direto);
  if (!registro) {
    await enviar(r.numero, { text: legenda }, true);
    if (direto) await falarComOSetor({ tipo: 'escritorio', empresa: e, setor: W.setorDoDocumento('boleto'), motivo: 'o boleto de honorários não foi achado pelo robô' }, r);
    return;
  }
  const tipo = { guias: 'guia', boleto: 'boleto', dp: 'dp' }[acao.tipo];
  const nomes = W.nomesSemRepetir(registro.arquivos.map(a => W.nomeParaOCliente({ tipo, nome: a.nome, competencia: registro.competencia }, e.nome)));
  const arquivos = registro.arquivos.map((a, i) => Object.assign({}, a, { nomeNoWhatsapp: nomes[i], codigo: String(e.codigo), guia: tipo === 'guia' }));
  const mandou = await mandarArquivos(r.numero, arquivos, achado.baixar, legenda);
  // o documento que não saiu chama o setor que cuida dele (19/12/2026), em vez de mandar o cliente para outro número; sem a
  // chave equipe, o aviso de antes
  if (!mandou) {
    // o aviso diz o que faltou, e não só que pediu para falar (19/12/2026)
    const motivo = { guias: 'a guia', boleto: 'o boleto', dp: 'o documento do DP' }[acao.tipo] + ' não saiu pelo robô';
    if (chaves.equipe) await falarComOSetor({ tipo: 'escritorio', empresa: e, setor: W.setorDoDocumento(acao.tipo), motivo }, r);
    else await enviar(r.numero, { text: 'Não conseguimos pegar os arquivos agora. Fale com o escritório pelo WhatsApp ' + W.numeroFormatado(W.NUMERO_DO_ESCRITORIO) + '.' }, true);
  }
  st.log('whatsapp: autoatendimento ' + (simulacao.getStore() ? 'simulou' : 'mandou'), mandou, 'arquivo(s) (' + acao.tipo + ') para', e.nome);
}


/** Só para o teste: o envio do aviso no celular de mentira (null = sem aviso). */
function prepararAvisosParaOTeste(avisos) { if (st) st.avisos = avisos || null; }

/** A empresa ativa pelo código (o mesmo codigoOrigem do cadastro que o autoatendimento usa). */
async function empresaDoCodigo(codigo) {
  const snap = await require('./clientes-cache').clientesAtivos(st.db);
  let achada = null;
  snap.forEach(d => {
    const c = d.data() || {};
    if (!achada && String(c.codigoOrigem || '').trim() === codigo) achada = { codigo, nome: String(c.nome || '').trim() || 'Cliente ' + codigo, clienteId: d.id };
  });
  return achada;
}

/**
 * O simulador da Central (tipo W.TIPO_DA_SIMULACAO, só admin, 30/11/2026): o texto passa pelo mesmo autoatendimento (o
 * menu, o Claude do escritório, os documentos de verdade) como se viesse de um cliente da empresa, mas nada sai pelo
 * WhatsApp e nada é gravado: o que seria mandado volta no pedido (saidas). Funciona com o chip desconectado.
 */
/** O áudio do simulador, nos pedaços base64 do pedido (até 12, 4 MB). */
async function audioDaSimulacao(p, ref) {
  const n = Math.min(Number(p.anexo && p.anexo.partes) || 0, 12);
  const pedacos = [];
  for (let i = 0; i < n; i++) {
    const d = (await ref.collection('partes').doc(String(i)).get()).data();
    if (!d || typeof d.dados !== 'string') throw new Error('o áudio não chegou inteiro');
    pedacos.push(d.dados);
  }
  const buffer = Buffer.from(pedacos.join(''), 'base64');
  if (!buffer.length || buffer.length > 4 * 1024 * 1024) throw new Error('o áudio passa de 4 MB');
  for (let i = 0; i < n; i++) await ref.collection('partes').doc(String(i)).delete().catch(() => {});
  return buffer;
}

async function atenderSimulacao(p, ref) {
  if (!st) throw naoLigado();
  const u = p.criadoPorUid ? await st.db.collection('usuarios').doc(String(p.criadoPorUid)).get() : null;
  if (!R.podeComandar(u && u.exists ? u.data() : null)) throw new Error('só o administrador usa o simulador');
  let texto = String(p.texto || '').trim().slice(0, W.MAX_TEXTO_DA_SIMULACAO);
  const codigo = String(p.codigo || '').replace(/\D/g, '');
  // o áudio (30/11/2026): o mesmo Gemini do atendimento transcreve, e o texto segue como se o cliente tivesse escrito
  const antes = [];
  const comAudio = !!(p.anexo && /^audio\//.test(String(p.anexo.mime || '')) && ref);
  if (comAudio) {
    const buffer = await audioDaSimulacao(p, ref);
    if (!chaves.audio) return fimDaSimulacao([{ tipo: 'nota', texto: 'A chave Entender áudio está desligada: o áudio ficaria só no celular, sem resposta.' }]);
    const ouvido = await transcrever(buffer, String(p.anexo.mime)).then(t => ({ t: W.transcricaoLimpa(t) }), err => ({ erro: err.message }));
    if (ouvido.erro) return fimDaSimulacao([{ tipo: 'nota', texto: 'O Gemini não transcreveu o áudio: ' + String(ouvido.erro).slice(0, 300) + '. Com um cliente, ele receberia uma vez o pedido para escrever.' }]);
    if (!ouvido.t) return fimDaSimulacao([{ tipo: 'nota', texto: 'O Gemini não ouviu fala nenhuma no áudio: o robô não responderia nada.' }]);
    antes.push({ tipo: 'nota', texto: 'Áudio transcrito pelo Gemini: "' + ouvido.t.slice(0, 500) + '"' });
    texto = ouvido.t.slice(0, W.MAX_TEXTO_DA_SIMULACAO);
  }
  if (!texto || !codigo) throw new Error('a simulação veio sem a mensagem ou sem a empresa');
  const empresa = await empresaDoCodigo(codigo);
  if (!empresa) throw new Error('a empresa ' + codigo + ' não está entre os clientes ativos');
  const agora = Date.now();
  for (const [n, x] of simulacoes) if (agora - x.em > W.RECOMECAR_A_SIMULACAO_MS) simulacoes.delete(n);
  const sim = { empresas: [empresa], saidas: antes, depois: [] };
  const r = { numero: W.numeroDaSimulacao(String(p.sessao || '')), tipo: 'texto', texto, em: new Date(agora).toISOString() };
  await emOrdem(() => simulacao.run(sim, () => atender(r, agora)));
  sim.saidas.push(...sim.depois.slice(0, Math.max(0, W.MAX_SAIDAS_DA_SIMULACAO - sim.saidas.length)));
  if (!sim.saidas.length) sim.saidas.push({ tipo: 'nota', texto: 'O robô não responderia nada a esta mensagem.' });
  st.log('whatsapp: simulação de ' + (p.criadoPor || 'alguém') + ' como ' + empresa.nome + ' (' + sim.saidas.length + ' saída(s))' + (comAudio ? ', com áudio' : ''));
  return fimDaSimulacao(sim.saidas);
}
function fimDaSimulacao(saidas) {
  return {
    status: 'concluido', concluidoEm: agoraIso(), resumo: saidas.length + ' resposta(s) simulada(s)',
    saidas: saidas.slice(0, W.MAX_SAIDAS_DA_SIMULACAO), avisos: W.avisosDaSimulacao(chaves, estado.situacao === 'conectado'),
  };
}

/**
 * Cobrar os documentos pelo WhatsApp (tipo W.TIPO_DA_COBRANCA, 30/11/2026; só com a chave cobranca e só da equipe): o que
 * falta do mês com a mesma conta do e-mail (regua-cobranca.js › faltandoDo), pela fila do WhatsApp (a trava e o freio), e
 * fica registrado em documentosMensal.cobrancas (canal whatsapp), como as do e-mail.
 */
async function atenderCobranca(p) {
  if (!st) throw naoLigado();
  if (!chaves.cobranca) throw new Error('a chave Cobrar documentos está desligada (Ajustes › WhatsApp)');
  const u = p.criadoPorUid ? await st.db.collection('usuarios').doc(String(p.criadoPorUid)).get() : null;
  const pessoa = u && u.exists ? u.data() : null;
  if (!pessoa || pessoa.ativo === false || !Array.isArray(pessoa.roles) || !pessoa.roles.includes('staff')) throw new Error('só a equipe cobra pelo WhatsApp');
  const codigo = String(p.codigo || '').replace(/\D/g, '');
  const competencia = String(p.competencia || '');
  if (!codigo || !/^\d{4}-\d{2}$/.test(competencia)) throw new Error('a cobrança veio sem o cliente ou sem o mês');
  const snap = await require('./clientes-cache').clientesAtivos(st.db);
  let cliente = null;
  snap.forEach(d => { const c = d.data() || {}; if (!cliente && String(c.codigoOrigem || '').trim() === codigo) cliente = Object.assign({ id: d.id }, c); });
  if (!cliente) throw new Error('o cliente ' + codigo + ' não está entre os ativos');
  const ref = st.db.collection('documentosMensal').doc(cliente.id + '_' + competencia);
  const doc = (await ref.get()).data() || null;
  const faltando = require('./regua-cobranca').faltandoDo(cliente, doc);
  if (!faltando.length) throw new Error('nada falta de ' + competencia + ' (' + (cliente.nome || codigo) + ')');
  // o link da Área do Cliente (28/12/2026; era o portal antigo do Entregas); sem Área, sem link: o texto já pede para mandar por aqui
  const link = W.linkDaArea((await require('./envios-do-nads').tokensDaEmpresa(st.db, codigo))[0], 'documentos');
  const w = await pedirPeloWhatsapp(st.db, 'cobranca', {
    clienteId: cliente.id, cliente: cliente.nome || p.empresa || '',
    mensagem: (atende, sal) => W.textoDaCobrancaDeDocumentos({ empresa: cliente.nome || p.empresa || '', competencia, faltando: faltando.map(t => t.label), link, sal }),
    extra: { origem: 'cobranca', codigo, competencia }, criadoPor: p.criadoPor || 'Equipe', criadoPorUid: p.criadoPorUid || '',
  });
  if (!w || !w.pedido) throw new Error((w && w.semEnvio) || 'a cobrança não foi para a fila');
  const registro = { em: agoraIso(), por: String(p.criadoPor || 'Equipe'), para: w.para, tipos: faltando.map(t => t.chave), canal: 'whatsapp', departamento: 'contabil', ...(w.teste ? { teste: true } : {}) };
  await ref.set({ clienteId: cliente.id, clienteNome: cliente.nome || '', competencia, cobrancas: ((doc && doc.cobrancas) || []).concat(registro) }, { merge: true });
  st.log('whatsapp: cobrança de ' + competencia + ' para ' + (cliente.nome || codigo) + ' (' + faltando.length + ' documento(s))' + (w.teste ? ', como teste' : ''));
  return { status: 'concluido', concluidoEm: agoraIso(), resumo: 'cobrou ' + faltando.map(t => t.label.split(' — ')[0]).join(', ') + (w.teste ? ' (trava fechada: foi ao escritório como teste)' : '') };
}

/** 'whatsapp-conectar' e 'whatsapp-desconectar': só admin. */
async function atenderComando(p) {
  if (!st) throw naoLigado();
  const u = p.criadoPorUid ? await st.db.collection('usuarios').doc(String(p.criadoPorUid)).get() : null;
  if (!R.podeComandar(u && u.exists ? u.data() : null)) throw new Error('só o administrador conecta ou desconecta o WhatsApp');
  const quem = p.criadoPor || 'admin';
  if (p.tipo === 'whatsapp-conectar') {
    if (estado.situacao === 'conectado') return { status: 'concluido', concluidoEm: agoraIso(), resumo: 'já estava conectado' };
    pararSocket();
    apagarSessao();          // começa do zero: o QR é de uma sessão nova
    tentativas = 0;
    await conectar(true);
    st.log('whatsapp: QR code pedido por', quem);
    return { status: 'concluido', concluidoEm: agoraIso(), resumo: 'QR code no ar' };
  }
  if (p.tipo === 'whatsapp-desconectar') {
    // sai do celular primeiro (o chip deixa de mostrar o "nads" nos aparelhos conectados), sem os avisos de queda
    const s = sock;
    sock = null;
    geracao++;   // um conectar que ainda espera não cria socket depois do desconectar (18/12/2026)
    clearTimeout(religar); religar = null;
    clearInterval(renovar); renovar = null;
    if (s) {
      try { s.ev.removeAllListeners('connection.update'); } catch (e) { /* segue */ }
      try { await s.logout(); } catch (e) { /* já estava fora */ }
      try { s.end(undefined); } catch (e) { /* segue */ }
    }
    apagarSessao();
    gravarEstado({ situacao: 'desconectado', motivo: 'desconectado por ' + quem }, true);   // queda pedida: sem push (19/12/2026)
    st.log('whatsapp: desconectado por', quem);
    return { status: 'concluido', concluidoEm: agoraIso(), resumo: 'desconectado' };
  }
  throw new Error('comando de WhatsApp desconhecido: ' + p.tipo);
}

/**
 * Só para o teste (robo/teste-whatsapp.js): um banco e um socket de mentira, as chaves do teste, os arquivos numa pasta
 * temporária e sem a espera entre as mensagens. Nunca chamado pelo vigia.
 */
function prepararParaOTeste({ pixFalso, nadszapFechado, db, sockFalso, driveFalso, chavesDoTeste, pasta, log, esperarFalso, claudeFalso, leitorFalso, midiaFalsa, transcreverFalso, fotoFalsa, guardarFalso, guardarEnviadoFalso, textoDoEnviadoFalso, contatosDoTeste, saberDoTeste, consultoriaDoTeste, legislacaoDoTeste }) {
  ultimoNome.clear();
  // a base de conhecimento (21/12/2026): sem nada, o rascunho do core (só a carta de balanço aprovada) e a legislação do core
  saber = W.lerSaber(saberDoTeste || null);
  consultoria = W.lerConsultoria(consultoriaDoTeste || null);
  legislacao = W.legislacaoDoDp(legislacaoDoTeste || []);
  contatos = new Map((contatosDoTeste || []).map(c => [W.idDoContato(c.numero), c]));
  contatosLidos = false;
  tiquesDasConversas.clear();
  if (fotoFalsa) baixarFoto = fotoFalsa;
  if (guardarFalso) guardarPorMeiaHora = guardarFalso;
  equipeLida = { em: 0, lista: [] };
  nadszapParaAEquipe = nadszapFechado !== true;   // os testes de antes valem com a equipe toda vendo
  esperaDoCelular = 1;
  ESPERA_PARA_CONECTAR_MS = 400; conectandoDesde = 0;
  ESPERA_DA_QUEDA_MS = 30; clearTimeout(esperaDaQueda); esperaDaQueda = null;
  if (midiaFalsa) baixarMidia = midiaFalsa;
  semReenvioAte = 0;
  if (transcreverFalso) transcrever = transcreverFalso;
  filaDaConversa = Promise.resolve();
  if (claudeFalso) perguntarAoClaude = claudeFalso;
  raizDoMapa.clear();
  documentosGuardados.clear();
  semCorteAte = 0;
  if (leitorFalso) lerAGuia = leitorFalso;
  st = { db, log: log || (() => {}), roboRef: { set: async () => {} }, painel: null };
  ARQUIVO_DOS_AUDIOS = path.join(pasta, 'whatsapp-audios.json');
  ARQUIVO_DAS_CARAS = path.join(pasta, 'whatsapp-caras.json');
  sock = sockFalso;
  estado = { situacao: 'conectado', numero: '553800000000', motivo: '' };
  chaves = W.lerChaves(chavesDoTeste);
  chavesLidas = true;
  if (pixFalso) lerPixDaGuia = pixFalso;
  ARQUIVO_DOS_ENVIOS = path.join(pasta, 'whatsapp-envios.json');
  ARQUIVO_DAS_RESPOSTAS = path.join(pasta, 'whatsapp-respostas-envios.json');
  ARQUIVO_DO_RASTREIO = path.join(pasta, 'whatsapp-rastreio.json');
  ARQUIVO_DAS_CONVERSAS = path.join(pasta, 'whatsapp-conversas.json');
  ARQUIVO_DO_ATENDIMENTO = path.join(pasta, 'whatsapp-atendimento.json');
  ARQUIVO_DO_ZERADO = path.join(pasta, 'whatsapp-zerado.json');
  ARQUIVO_DAS_VISTAS = path.join(pasta, 'whatsapp-vistas.json');
  vistas = null;
  ARQUIVO_DAS_ENQUETES = path.join(pasta, 'whatsapp-enquetes.json');
  enquetes = null;
  ARQUIVO_DAS_APRESENTADAS = path.join(pasta, 'whatsapp-apresentadas.json');
  ARQUIVO_DAS_ESPERAS = path.join(pasta, 'whatsapp-esperas.json');
  apresentadas = {}; esperasDoAceite = {};
  ARQUIVO_DOS_AVISOS = path.join(pasta, 'whatsapp-avisos.json');
  ARQUIVO_DO_RESUMO = path.join(pasta, 'whatsapp-resumo.json');
  ARQUIVO_DO_CHIP = path.join(pasta, 'whatsapp-chip.json');
  enviados = []; respostasEnviadas = []; ultimoEnvio = 0; rastreio = {}; conversas = {}; atendimentos = {}; simulacoes.clear();
  esperar = esperarFalso || (async () => {});
  if (driveFalso) drive = () => driveFalso;
  guardarEnviado = guardarEnviadoFalso || (async () => null);
  lerTextoDoEnviado = textoDoEnviadoFalso || (async () => '');
}

/**
 * Os avisos do dia (27/11/2026, itens 8 a 10; cada um com a sua chave): uma vez por dia, depois das 9h de Brasília, para quem
 * conversou com o robô nos últimos 60 dias: a guia que vence depois de amanhã (lida no PDF), o certificado digital do Cofre
 * a 15, 5 e 1 dia, e o boleto do Efí vencido e em aberto. Vão pela fila (pedirPeloWhatsapp: a trava e o freio de sempre),
 * para o número que conversou. A regra é do core (avisosDoDia); o que já foi mandado fica em whatsapp-avisos.json.
 */
async function rodarAvisos(agora) {
  if (!st || !(chaves.avisoGuias || chaves.avisoCertificado || chaves.avisoBoleto)) return 0;
  const hojeBr = new Date(agora - 3 * 3600000);
  const hoje = hojeBr.toISOString().slice(0, 10);
  if (hojeBr.getUTCHours() < W.HORA_DOS_AVISOS) return 0;
  const reg = lerJson(ARQUIVO_DOS_AVISOS);
  if (reg.ultimoDia === hoje) return 0;
  reg.ultimoDia = hoje;
  reg.mandados = reg.mandados || {};
  guardarJson(ARQUIVO_DOS_AVISOS, reg, 'os avisos');
  const jaMandados = new Set(Object.keys(reg.mandados));
  const db = st.db;
  let mandou = 0;
  for (const [numero, conversa] of Object.entries(atendimentos)) {
    if (!W.conversouHaPouco(conversa && conversa.vistoEm, agora) || ehOEscritorio(numero)) continue;
    const teste = deTeste(numero);
    if (!chaves.liberado && !teste) continue;
    const empresas = await empresasDoNumero(numero, teste).catch(() => []);
    const e = (conversa.empresa && empresas.find(x => x.codigo === conversa.empresa.codigo)) || (empresas.length === 1 ? empresas[0] : null);
    if (!e) continue;
    const dados = { empresa: e };
    if (chaves.avisoGuias) {
      const g = await registrosDe('guias', e).catch(() => null);
      const registro = g ? W.envioMaisRecente(g.registros) : null;
      if (registro) {
        dados.guias = [];
        for (const a of registro.arquivos.slice(0, 4)) {
          const lido = await lerAGuia(a.id, () => g.baixar(a)).catch(() => null);
          dados.guias.push(Object.assign({ nome: a.nome, competencia: registro.competencia }, lido || {}));
        }
      }
    }
    if (chaves.avisoCertificado && Number.isFinite(Number(e.codigo))) {
      const c = await db.collection('cofre').where('codigo', '==', Number(e.codigo)).limit(1).get().catch(() => null);
      if (c && !c.empty) dados.certificado = String(c.docs[0].get('validade') || '');
    }
    if (chaves.avisoBoleto) {
      const contratos = await db.collection('financeiroHonorarios').where('codigo', '==', String(e.codigo)).get().catch(() => null);
      dados.boletos = [];
      if (contratos) for (const c of contratos.docs) for (const [competencia, b] of Object.entries(c.get('boletosEfi') || {})) dados.boletos.push(Object.assign({ competencia }, b));
    }
    for (const a of W.avisosDoDia([dados], { avisoGuias: chaves.avisoGuias, avisoCertificado: chaves.avisoCertificado, avisoBoleto: chaves.avisoBoleto }, agora, jaMandados)) {
      const w = await pedirPeloWhatsapp(db, a.tipo, { telefone: numero, cliente: e.nome, clienteId: e.clienteId, mensagem: () => a.texto, extra: { origem: a.tipo } }).catch(err => { st.log('whatsapp: o aviso não foi para a fila:', err.message); return null; });
      if (!w || !w.pedido) continue;
      jaMandados.add(a.chave);
      reg.mandados[a.chave] = new Date(agora).toISOString();
      mandou++;
    }
  }
  // só os avisos dos últimos 90 dias ficam lembrados
  for (const [k, em] of Object.entries(reg.mandados)) if (agora - Date.parse(em) > 90 * 864e5) delete reg.mandados[k];
  guardarJson(ARQUIVO_DOS_AVISOS, reg, 'os avisos');
  if (mandou) st.log('whatsapp: ' + mandou + ' aviso(s) do dia na fila');
  return mandou;
}

// ---------- o chamado, a nota e o resumo do dia (28/11/2026, itens 6, 8 e 7) ----------

const diaDeBrasilia = agora => new Date(agora - 3 * 3600000).toISOString().slice(0, 10);

/** O resumo do dia (chave resumoDoDia): conta no disco, sem ler o banco. */
function contar(e) {
  if (!chaves.resumoDoDia) return;
  const reg = lerJson(ARQUIVO_DO_RESUMO);
  reg.contagem = W.contarNoDia(reg.contagem || null, diaDeBrasilia(Date.now()), e);
  guardarJson(ARQUIVO_DO_RESUMO, reg, 'o resumo do dia');
}

/** por quanto tempo o cliente ainda está completando o chamado que a IA acabou de abrir */
const CHAMADO_CONTINUA_MS = 2 * 3600000;
/**
 * O chamado na Área do Cliente (chave chamados): vai para a caixa areaClienteChamados com o link da empresa
 * (areasClientePorEmpresa/{codigo}); o robô da Área confere e cria o chamado da equipe, como o que o cliente abre pela Área.
 * Devolve 'aberto' ou 'sem-area' (a empresa não tem Área do Cliente: quem chamou manda para a equipe).
 */
async function abrirChamado(e, c, numero = '') {
  const d = await st.db.collection('areasClientePorEmpresa').doc(String(e.codigo)).get();
  const x = d.exists ? d.data() || {} : {};
  const token = [].concat(x.token || [], x.tokens || []).find(t => typeof t === 'string' && t);
  if (!token) return 'sem-area';
  // na simulação, a nota vai depois da resposta (o chamado abre antes de mandar, para o aviso saber se abriu)
  const sim = simulacao.getStore();
  if (sim) { sim.depois.push({ tipo: 'nota', texto: 'Abriria um chamado (' + c.tipo + ') na Área do Cliente: ' + String(c.texto || '').slice(0, 300) }); return 'aberto'; }
  await st.db.collection('areaClienteChamados').add(W.pedidoDeChamadoDoWhatsapp(token, c, String(numero)));
  contar({ tipo: 'chamado' });
  st.log('whatsapp: chamado (' + c.tipo + ') de ' + e.nome + ' na Área do Cliente');
  return 'aberto';
}

/**
 * A pesquisa de satisfação (chave avaliacao): as tarefas do WhatsApp com a nota pendente; a concluída recebe a pergunta pela
 * fila (a trava e o freio de sempre) e o número fica esperando a nota por AVALIACAO_VALE_MS. A cancelada (ou sem número)
 * não pergunta. Lê só as pendentes (até 20).
 */
async function rodarAvaliacoes(agora) {
  if (!st || !chaves.avaliacao) return 0;
  const db = st.db;
  // só as concluídas e as canceladas (18/12/2026): a aberta não é lida a cada 30 min à toa, nem ocupa as 20 vagas
  const snap = await tarefasPendentes(db, 'whatsapp.avaliacao');
  let perguntou = 0;
  for (const d of snap) {
    const t = d.data() || {};
    const numero = String((t.whatsapp || {}).numero || '');
    // a cancelada, a sem número e a esquecida há mais de 30 dias (concluída ou não) saem da lista
    const velha = t.criadaEm && agora - Date.parse(t.criadaEm) > 30 * 864e5;
    if (t.status === 'cancelada' || !numero || velha) { await d.ref.update({ 'whatsapp.avaliacao': 'nao' }); continue; }
    // a resposta da equipe vai antes da pergunta da nota (rodarRespostasDasTarefas, a cada 3 min)
    if ((t.whatsapp || {}).resposta === 'pendente') continue;
    const empresa = String(((t.clientes || [])[0] || {}).nome || '');
    const w = await pedirPeloWhatsapp(db, 'avaliacao', { telefone: numero, cliente: empresa, mensagem: (atende, sal) => W.perguntaDaAvaliacao(empresa, sal), extra: { origem: 'avaliacao', tarefa: d.id, esperarNoFreio: true } })
      .catch(err => { st.log('whatsapp: a pergunta da nota não foi para a fila:', err.message); return null; });
    if (!w) continue;
    if (!w.pedido) { await d.ref.update({ 'whatsapp.avaliacao': 'nao' }); continue; }
    await d.ref.update({ 'whatsapp.avaliacao': 'perguntada', 'whatsapp.perguntadaEm': new Date(agora).toISOString() });
    atendimentos[numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[numero] || {}, { aguardandoNota: { tarefa: d.id, empresa, em: agora } });
    perguntou++;
  }
  if (perguntou) {
    guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
    st.log('whatsapp: ' + perguntou + ' pergunta(s) de satisfação na fila');
  }
  return perguntou;
}

/** As tarefas com `campo` 'pendente' já concluídas ou canceladas (até 20 de cada): duas igualdades, sem índice composto. */
async function tarefasPendentes(db, campo) {
  const docs = [];
  for (const status of ['concluida', 'cancelada']) docs.push(...(await db.collection('nadsTarefasDelegadas').where(campo, '==', 'pendente').where('status', '==', status).limit(20).get()).docs);
  return docs;
}

/**
 * A resposta da tarefa volta ao cliente (30/11/2026): as tarefas do WhatsApp com whatsapp.resposta 'pendente' (até 20). A
 * concluída com a resposta escrita ao concluir (o parecer com W.PREFIXO_DA_RESPOSTA_AO_CLIENTE, desde respostaDesde) vai ao
 * cliente pela fila; sem ela, 'sem-resposta'; a cancelada, a sem número e a esquecida há 30 dias, 'nao'.
 */
async function rodarRespostasDasTarefas(agora) {
  if (!st || !chaves.equipe) return 0;
  const db = st.db;
  // só as concluídas e as canceladas (18/12/2026): a aberta não é lida a cada 3 min à toa, nem ocupa as 20 vagas
  const snap = await tarefasPendentes(db, 'whatsapp.resposta');
  let mandou = 0;
  for (const d of snap) {
    const t = d.data() || {};
    const w = t.whatsapp || {};
    const numero = String(w.numero || '');
    const velha = t.criadaEm && agora - Date.parse(t.criadaEm) > 30 * 864e5;
    if (t.status === 'cancelada' || !numero || velha) { await d.ref.update({ 'whatsapp.resposta': 'nao' }); continue; }
    const resp = W.respostaAoClienteDaTarefa(t.pareceres, String(w.respostaDesde || ''));
    if (!resp) { await d.ref.update({ 'whatsapp.resposta': 'sem-resposta' }); continue; }
    const empresa = String(((t.clientes || [])[0] || {}).nome || '');
    const pedido = await pedirPeloWhatsapp(db, 'equipe', {
      telefone: numero, cliente: empresa, mensagem: () => W.textoDaRespostaDaTarefa(resp.texto, resp.por),
      extra: { origem: 'tarefa', tarefa: d.id, esperarNoFreio: true }, criadoPor: resp.por || 'Equipe',
    }).catch(err => { st.log('whatsapp: a resposta da tarefa não foi para a fila:', err.message); return null; });
    if (!pedido) continue;
    await d.ref.update({ 'whatsapp.resposta': pedido.pedido ? 'enviada' : 'nao', 'whatsapp.respostaEm': new Date(agora).toISOString() });
    if (pedido.pedido) mandou++;
  }
  if (mandou) st.log('whatsapp: ' + mandou + ' resposta(s) de tarefa para o cliente na fila');
  return mandou;
}

/** A resposta à pergunta da nota: grava na tarefa (e em Respostas), agradece. false = não era a nota (segue o atendimento). */
const esperaANota = numero => Object.keys(atendimentos).some(n => atendimentos[n] && atendimentos[n].aguardandoNota && W.mesmoNumero(n, numero));
async function receberANota(r, agora) {
  // a pergunta foi ao número da tarefa ou da conversa (com o 9, com o 55), e o WhatsApp entrega o número noutra forma
  // (18/12/2026): vale o mesmo número; a espera passa para r.numero (e é usada agora)
  const chave = atendimentos[r.numero] && atendimentos[r.numero].aguardandoNota ? r.numero
    : Object.keys(atendimentos).find(n => atendimentos[n] && atendimentos[n].aguardandoNota && W.mesmoNumero(n, r.numero));
  const espera = chave && atendimentos[chave].aguardandoNota;
  if (!espera) return false;
  // o "obrigado" e o "tchau" não gastam a nota (29/12/2026, as personas: o "5" que vinha depois se perdia)
  if (!W.notaDaAvaliacao(r.texto) && (W.soAgradeceu(r.texto) || W.soSeDespede(r.texto))) return false;
  const podeResponder = agora - espera.em <= W.AVALIACAO_VALE_MS && (chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, r.numero)));
  if (podeResponder && W.recusaANota(r.texto)) {
    atendimentos[chave] = Object.assign({}, atendimentos[chave], { aguardandoNota: null });
    guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
    await dizerDaTroca(r.numero, W.FRASES_DE_NOTA_RECUSADA);
    return true;
  }
  // "10", "ótimo": ela diz a escala uma vez e segue esperando o número
  if (podeResponder && !espera.repetiu && (W.notaForaDaEscala(r.texto) || W.elogioSemNota(r.texto))) {
    atendimentos[chave] = Object.assign({}, atendimentos[chave], { aguardandoNota: Object.assign({}, espera, { repetiu: true }) });
    guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
    await dizerDaTroca(r.numero, W.FRASES_DE_NOTA_FORA);
    return true;
  }
  // uma chance só: a próxima mensagem, dentro do prazo
  if (chave !== r.numero) atendimentos[chave] = Object.assign({}, atendimentos[chave], { aguardandoNota: null });
  atendimentos[r.numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[r.numero] || {}, { aguardandoNota: null, notaDe: espera });
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  if (agora - espera.em > W.AVALIACAO_VALE_MS) return false;
  // "nota 10 pela demora", "nota fiscal": só o toque na enquete ou a nota de 1 a 5 valem
  const n = W.notaDaAvaliacao(r.texto);
  if (!n) return false;
  // a nota baixa sem comentário (23/12/2026, as personas): a próxima mensagem dele é o comentário, e não um "bom dia" novo
  atendimentos[r.numero] = Object.assign({}, atendimentos[r.numero], { notaDe: Object.assign({}, espera, { dada: true }), comentarioDe: n.nota <= 3 && !n.comentario ? Object.assign({}, espera, { nota: n.nota, em: agora }) : null });
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  const em = new Date(agora).toISOString();
  let setorDaNota = '';
  if (espera.conversa) {
    // a nota do protocolo encerrado (10/12/2026): fica no atendimento, se ele ainda é o mesmo
    await mudarConversa(String(espera.conversa), c => {
      const a = W.lerAtendimento(c.atendimento);
      if (a && a.protocolo === espera.protocolo) setorDaNota = a.setor;
      return a && a.protocolo === espera.protocolo ? { atendimento: Object.assign({}, a, { nota: n.nota, ...(n.comentario ? { comentario: n.comentario } : {}) }) } : null;
    });
  } else {
    await st.db.collection('nadsTarefasDelegadas').doc(String(espera.tarefa)).update({
      'whatsapp.avaliacao': 'respondida', 'whatsapp.nota': n.nota, 'whatsapp.comentario': n.comentario, 'whatsapp.respondidaEm': em,
    }).catch(err => st.log('whatsapp: não gravei a nota na tarefa:', err.message));
  }
  // em Respostas: com a chave respostas ela já foi para o pedido da pergunta; sem ela, um registro à parte
  if (!chaves.respostas) {
    await st.db.collection('solicitacoesEmail').add({
      tipo: 'whatsapp-recebida', status: 'recebida', origem: 'avaliacao', pedeEscritorio: n.nota <= 2, numero: r.numero,
      empresa: espera.empresa || '', clienteNome: espera.empresa || '', ultimaResposta: ('Nota ' + n.nota + (n.comentario ? ': ' + n.comentario : '')).slice(0, 200),
      respondidoEm: em, criadoEm: em, criadoPor: 'robô',
    }).catch(err => st.log('whatsapp: não registrei a nota em Respostas:', err.message));
  }
  // a nota 1 ou 2 (19/12/2026): push aos admins com a empresa, o setor e o comentário
  if (n.nota <= 2) avisarOsAdmins(W.avisoDaNotaBaixa(espera.empresa, setorDaNota, n.nota, n.comentario), 'whatsapp-nota').catch(err => st.log('whatsapp: não avisei a nota baixa -', err.message));
  if (!espera.trocou) contar({ tipo: 'nota', nota: n.nota });
  if (chaves.liberado || numerosDeTeste().some(t => W.mesmoNumero(t, r.numero))) await enviar(r.numero, { text: espera.daSona ? W.obrigadaPelaNota(n.nota, !!n.comentario) : W.obrigadoPelaNota(n.nota) }, true);
  st.log('whatsapp: nota ' + n.nota + ' de ' + (espera.empresa || R.numeroFormatado(r.numero)));
  return true;
}

/** O comentário que vem logo depois da nota baixa tocada na enquete (23/12/2026, as personas: recebia "Bom dia, tudo bem?" e se perdia). */
async function receberOComentario(r, agora) {
  const g = atendimentos[r.numero], de = g && g.comentarioDe;
  if (!de) return false;
  atendimentos[r.numero] = Object.assign({}, g, { comentarioDe: null });
  guardarJson(ARQUIVO_DO_ATENDIMENTO, atendimentos, 'o autoatendimento');
  const t = String(r.texto || '').trim();
  // trocou a nota escrevendo ("1 péssimo, ninguém resolveu"): vale a nova, com o comentário, e não um protocolo novo
  if (agora - de.em <= W.COMENTARIO_VALE_MS && W.notaDaAvaliacao(t)) {
    atendimentos[r.numero] = Object.assign({}, atendimentos[r.numero], { aguardandoNota: Object.assign({}, de, { trocou: true }) });
    return receberANota(r, agora);
  }
  if (W.recusaANota(t)) { await dizerDaTroca(r.numero, W.FRASES_DE_NOTA_RECUSADA); return true; }
  if (agora - de.em > W.COMENTARIO_VALE_MS || !/\p{L}{3}/u.test(t) || W.ehOkOuObrigado(t) || W.ehSoCumprimento(t) || W.notaDaAvaliacao(t)) return false;
  const comentario = t.slice(0, 500);
  let setorDaNota = '';
  if (de.conversa) {
    await mudarConversa(String(de.conversa), c => {
      const a = W.lerAtendimento(c.atendimento);
      if (a && a.protocolo === de.protocolo) setorDaNota = a.setor;
      return a && a.protocolo === de.protocolo ? { atendimento: Object.assign({}, a, { comentario }) } : null;
    });
  } else if (de.tarefa) await st.db.collection('nadsTarefasDelegadas').doc(String(de.tarefa)).update({ 'whatsapp.comentario': comentario }).catch(err => st.log('whatsapp: não gravei o comentário na tarefa:', err.message));
  if (de.nota <= 2) avisarOsAdmins(W.avisoDaNotaBaixa(de.empresa, setorDaNota, de.nota, comentario), 'whatsapp-nota').catch(err => st.log('whatsapp: não avisei o comentário da nota baixa -', err.message));
  if (chaves.liberado || numerosDeTeste().some(x => W.mesmoNumero(x, r.numero))) await enviar(r.numero, { text: de.daSona ? W.OBRIGADA_PELO_COMENTARIO : 'Obrigada por contar, a equipe vai ver o seu comentário' }, true);
  st.log('whatsapp: comentário da nota ' + de.nota + ' de ' + (de.empresa || R.numeroFormatado(r.numero)));
  return true;
}

/** O resumo do dia (chave resumoDoDia): uma vez por dia, depois das 18h de Brasília, ao WhatsApp do escritório, pela fila. */
async function rodarResumo(agora) {
  if (!st || !chaves.resumoDoDia) return false;
  if (new Date(agora - 3 * 3600000).getUTCHours() < W.HORA_DO_RESUMO) return false;
  const hoje = diaDeBrasilia(agora);
  const reg = lerJson(ARQUIVO_DO_RESUMO);
  if (reg.enviadoDia === hoje) return false;
  // com o chip caído o pedido não sairia (19/12/2026): não marca o dia, tenta de novo no próximo ciclo
  if (estado.situacao !== 'conectado') return false;
  const c = reg.contagem && reg.contagem.dia === hoje ? reg.contagem : W.CONTAGEM_VAZIA(hoje);
  const w = await pedirPeloWhatsapp(st.db, 'resumoDoDia', { telefone: W.NUMERO_DO_ESCRITORIO, cliente: 'Escritório', mensagem: () => W.textoDoResumo(c), extra: { origem: 'resumoDoDia' } });
  if (!w || !w.pedido) return false;
  reg.enviadoDia = hoje;
  guardarJson(ARQUIVO_DO_RESUMO, reg, 'o resumo do dia');
  st.log('whatsapp: resumo do dia na fila');
  return true;
}

module.exports = { desconectarNoTeste: sim => { estado.situacao = sim ? 'conectando' : 'conectado'; }, pessoaNoTeste: (numero, uid) => { atendimentos[numero] = Object.assign({}, W.CONVERSA_NOVA, atendimentos[numero] || {}, { pessoa: { uid, em: Date.now() } }); }, situacaoDoAvisoDePedidos, confirmarEnvioDaArea, situacaoDaConfirmacaoDeEnvio, avisarPedidoDaArea, chamarOSetorTodo, statusParaOTeste: (s, almoco) => { statusDaEquipe = s || {}; almocoSozinho = !!almoco; }, TOQUE_MS, rodarEsperas, zerarONumero, gravarEstado, trocarContatos: lista => trocarContatos(new Map(lista.map(c => [W.idDoContato(c.numero), W.lerContato(c)]))), atenderAcao, aplicarEvento, guardarDoGrupo, atenderArquivo, atenderComAIa, atenderCobranca, rodarRespostasDasTarefas, prepararParaOTeste, prepararAvisosParaOTeste, rodarAvisos, rodarAvaliacoes, rodarEncerramentos, rodarResumo, filtrarConsole, iniciarWhatsapp, pararWhatsapp, atenderPedido, marcarEntrega, guardarDoCelular, trazerHistorico, atenderComando, atenderSimulacao, pedirPeloWhatsapp, telefoneDoCliente, chavesDoWhatsapp, receber };
