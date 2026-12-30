// O banco de testes das personas (23/12/2026, o Vitor: "crie 50 personas diferentes e interaja com a Sona... estresse a Sona").
// Roda uma conversa inteira no robô de verdade (whatsapp.js), sem conectar nada: banco em memória, um "socket" que só anota o
// que a Sona mandaria e um relógio de mentira. Quem faz a persona escreve os passos num JSON e lê a conversa como o cliente a
// veria, com o que chega no nads para quem atende.
//
//   node robo/personas/conversa.js roteiro.json            imprime a conversa
//   node robo/personas/conversa.js roteiro.json --json     devolve em JSON (para as conferências automáticas)
//   node robo/personas/conversa.js --pasta <pasta de roteiros> --saida <pasta>
//        o lote: roda todos os .json da pasta (um arquivo pode ter um roteiro ou uma lista), cada roteiro num processo só dele
//        (4 ao mesmo tempo; --paralelo 8 muda), grava um .txt por roteiro em --saida (com --json, também um .json) e no fim
//        imprime uma linha por roteiro: ok, ou ERRO com o porquê (o roteiro não vale, ou o robô deu exceção)
//   a mais: --semana 2026-12-21 (a semana de todos os roteiros)   --semente 7 (as frases sorteadas saem sempre iguais)
//           --log (mostra o que o robô anotou no registro dele)   --prazo 180 (segundos por roteiro, no lote)
//
// O roteiro: { "persona": "quem é", "hora": "ter 14:00", "passos": [ ... ] }. No alto cabem também:
//   "semana": "2027-01-11"       a segunda-feira da semana simulada (sem isso, a de 14/12/2026: uma semana comum, sem feriado;
//                                a do Natal, com o dia 24 até as 11h e o 25 feriado, é "2026-12-21")
//   "consultoria": { ... }       a oferta da consultoria (config/whatsapp › consultoria)
//   "empresas": ["Padaria Boa"]  o número é de cliente cadastrado, com essas empresas (sem isso, número sem cadastro); o Claude do
//                                escritório fica calado no teste, e vale o que o robô faz sozinho
//   "saber": "aprovado"          a base de conhecimento toda aprovada, com a reforma
//   "semente": 7                 as frases sorteadas saem sempre iguais
// Cada passo é um destes:
//   { "diz": "texto" }                    o cliente escreve
//   { "toca": "rótulo da opção" }         o cliente toca na última enquete ("enquete": -2 para a penúltima)
//   { "audio": "o que ele falou" }        manda um áudio (a transcrição é o texto dado; "audio": "" é o que não deu para ouvir)
//   { "arquivo": "nota.pdf" }             manda um PDF ("legenda": "...")        { "imagem": "legenda" }   manda uma foto
//   { "figurinha": true }                 manda uma figurinha
//   { "passa": 2 }                        passam 2 minutos
//   { "hora": "qua 20:00" }               muda o dia e a hora (seg ter qua qui sex sab dom); o relógio nunca volta: a hora que já
//                                         passou é a do dia seguinte ("09:00") ou a da semana seguinte ("seg 09:00")
//   { "aceita": "Nilma" }                 quem foi chamado aceita o atendimento
//   { "repassa": "Nilma", "setor": "dp" } repassa para outro setor (ou "para": "Savio"; "nota": "a nota de passagem")
//   { "encerra": "Nilma" }                encerra o atendimento
//   { "status": "Nilma", "fica": "ferias" }   ausente | ferias | folga | disponivel, gravado como a tela grava (nadsStatus):
//        ausente: até o fim do dia, ou "minutos": 40;   ferias e folga: "em": 2 (começa daqui a 2 dias; sem isso, hoje),
//        "dias": 10 (quantos dias fora; sem isso, 15 nas férias e 1 na folga) e "cobre": "Vitor" (quem atende no lugar)
// Qualquer passo do cliente ou da equipe pode ter "de": "Maria" (ou um número): é outro cliente, com a conversa dele, para testar a
// fila (a pessoa com outro atendimento aceito). Sem "de", é o cliente da conversa.
//
// O relógio é todo de mentira (Date.now e new Date()), e anda em degraus de 10 segundos, como o robô olha as esperas: os 2 e os 5
// minutos saem na ordem, e de meia em meia hora rodam o encerramento sozinho e a pesquisa de satisfação. Cada passo leva 20 segundos
// (seis mensagens seguidas já são 2 minutos de espera). O que a Sona diz no meio de um salto sai com a hora: "--- seg 08:02 ---".
//
// A saída: CLIENTE, SONA, SONA (enquete), [equipe] e, depois de cada passo em que mudou, [no nads] { protocolo, status, setor, chamou,
// aceitoPor, oQueOClienteQuer, disse, urgencia, notaDePassagem, encerradoPor, motivoDoEncerramento, nota, comentario } (sem protocolo:
// { semProtocolo, naTelaDe }), sempre nessa ordem. "[equipe] o nads recusou: ..." é o robô dizendo não a quem atende (resposta dele,
// não defeito do banco). "!!! ERRO" é o roteiro que não vale, o passo que não coube (o toque numa enquete que não veio), a exceção
// do robô ou a falha que ele anotou no registro. No --json cada evento leva o passo, a hora (em) e, no do nads, o que mudou (mudou);
// os do outro cliente chamam cliente2, sona2 e nads2, e o registro do robô (quem: "log") só vai com --log.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

// uma semana comum, sem feriado, no mesmo mês e ano em que as personas foram escritas: "de janeiro a junho" e "últimos 6 meses" dão o
// mesmo período de antes (em janeiro de 2027 o ano vira e o período muda); a do Natal é "semana": "2026-12-21"
const SEMANA_PADRAO = '2026-12-14';
const DEGRAU_MS = 10000;          // o robô olha quem espera de 10 em 10 s (OLHA_A_ESPERA_MS)
const MEIA_HORA_MS = 30 * 60000;  // o relógio dos avisos do robô: encerramentos e pesquisa de satisfação
const PASSO_MS = 20000;
const DIA_MS = 86400000;

/** O que está errado no roteiro (e não no robô). */
class ErroDoRoteiro extends Error {}
/** O passo que não coube na conversa (o toque numa enquete que a Sona não mandou): o roteiro vale, a conversa é que foi por outro caminho. */
class PassoQueNaoCoube extends Error {}

// ---------- o banco em memória (só o que o whatsapp.js usa), igual ao do teste-whatsapp.js ----------
function bancoFalso(inicial) {
  const docs = new Map(Object.entries(inicial || {}));
  let seq = 0;
  const snapDoc = p => {
    const d = docs.get(p);
    return { id: p.split('/').pop(), exists: d !== undefined, data: () => (d === undefined ? undefined : JSON.parse(JSON.stringify(d))), get: k => (d ? d[k] : undefined), ref: refDoc(p) };
  };
  const juntar = (a, b) => {
    const r = Object.assign({}, a);
    for (const [k, v] of Object.entries(b)) r[k] = v && typeof v === 'object' && !Array.isArray(v) && !Buffer.isBuffer(v) && r[k] && typeof r[k] === 'object' ? juntar(r[k], v) : v;
    return r;
  };
  function refDoc(p) {
    return {
      id: p.split('/').pop(), path: p,
      get: async () => snapDoc(p),
      set: async (d, o) => { docs.set(p, o && o.merge ? juntar(docs.get(p) || {}, d) : d); },
      create: async d => { if (docs.has(p)) { const e = new Error('já existe'); e.code = 6; throw e; } docs.set(p, d); },
      update: async d => {
        const atual = Object.assign({}, docs.get(p) || {});
        for (const [k, v] of Object.entries(d)) {
          const partes = k.split('.');
          let alvo = atual;
          for (const x of partes.slice(0, -1)) { alvo[x] = Object.assign({}, alvo[x] || {}); alvo = alvo[x]; }
          alvo[partes[partes.length - 1]] = v;
        }
        docs.set(p, atual);
      },
      delete: async () => { docs.delete(p); },
      collection: n => colecao(p + '/' + n),
    };
  }
  function colecao(c, filtros, ordem, limite) {
    const f = filtros || [];
    return {
      doc: id => refDoc(c + '/' + id),
      add: async d => { const id = 'novo' + (++seq); docs.set(c + '/' + id, d); return refDoc(c + '/' + id); },
      where: (campo, op, valor) => colecao(c, f.concat([[campo, valor]]), ordem, limite),
      orderBy: (campo, dir) => colecao(c, f, [campo, dir], limite),
      limit: n => colecao(c, f, ordem, n),
      get: async () => {
        let chaves = [...docs.keys()].filter(k => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'))
          .filter(k => f.every(([campo, valor]) => campo.split('.').reduce((o, x) => (o == null ? undefined : o[x]), docs.get(k)) === valor)).sort();
        if (ordem) chaves.sort((a, b) => (Number(docs.get(a)[ordem[0]]) - Number(docs.get(b)[ordem[0]])) * (ordem[1] === 'desc' ? -1 : 1));
        if (limite) chaves = chaves.slice(0, limite);
        const lista = chaves.map(snapDoc);
        return { docs: lista, size: lista.length, empty: !lista.length, forEach: fn => lista.forEach(fn) };
      },
    };
  }
  const db = { collection: colecao, doc: refDoc, _docs: docs };
  db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
  return db;
}

// a equipe como está no nads (23/12/2026): só Diretor e Dono abrem a Sona; os outros estão aqui para provar que ninguém os chama
const EQUIPE = {
  un: { nome: 'Nilma', departamento: 'fiscal', nivel: 'dono', sexo: 'feminino' },
  us: { nome: 'Savio', departamento: 'dp', nivel: 'diretor', sexo: 'masculino' },
  uv: { nome: 'Vitor', departamento: 'contabil', nivel: 'diretor', sexo: 'masculino' },
  ug: { nome: 'Gustavo.S', departamento: '', nivel: 'diretor', sexo: 'masculino' },
  uh: { nome: 'Heverton', departamento: 'fiscal', nivel: 'senior', sexo: 'masculino' },
  uf: { nome: 'Fabiana', departamento: 'fiscal', nivel: 'pleno', sexo: 'feminino' },
  uc: { nome: 'Clara', departamento: 'contabil', nivel: 'junior', sexo: 'feminino' },
  ue: { nome: 'Felipe Souza', departamento: 'contabil', nivel: 'pleno', sexo: 'masculino' },
};

// ---------- o relógio: a semana, a hora de Brasília (UTC-3) e o Date de mentira ----------
const DIA_DA_SEMANA = { seg: 0, ter: 1, qua: 2, qui: 3, sex: 4, sab: 5, dom: 6 };   // a semana vai de segunda a domingo
const diaBr = ms => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
const diaCurto = ms => { const d = diaBr(ms); return d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); };
/** "seg 08:02" */
const diaEHora = ms => { const d = new Date(ms - 3 * 3600000); return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][d.getUTCDay()] + ' ' + d.toISOString().slice(11, 16); };
/** "2027-01-11" → a meia-noite (UTC) dessa segunda-feira. */
function segundaDe(texto) {
  const t = String(texto || '').trim(), ms = Date.parse(t + 'T00:00:00Z');
  if (!/^20\d\d-\d\d-\d\d$/.test(t) || isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== t) throw new ErroDoRoteiro('semana que não entendi: "' + texto + '" (use "AAAA-MM-DD", o dia de uma segunda-feira)');
  if (new Date(ms).getUTCDay() !== 1) throw new ErroDoRoteiro('a semana começa na segunda-feira, e ' + t + ' não é uma');
  return ms;
}
/**
 * "ter 14:00" → o instante. No alto do roteiro (`antes` vazio), o dia da semana simulada (sem dia, a terça). Num passo, a próxima
 * vez que essa hora chega depois de `antes`: o relógio não volta. A hora de até 10 minutos atrás é a de agora mesmo (cada passo já
 * gasta 20 segundos, e "14:02" depois de dez mensagens não quer dizer a outra semana).
 */
function horaDe(texto, semana, antes) {
  const m = /^\s*(dom|seg|ter|qua|qui|sex|sab)?\s*(\d{1,2})(?:[:h](\d{2})?)?\s*$/i.exec(String(texto == null ? '' : texto));
  if (!m || Number(m[2]) > 23 || Number(m[3] || 0) > 59) throw new ErroDoRoteiro('hora que não entendi: "' + texto + '" (use "ter 14:00")');
  const doDia = (Number(m[2]) + 3) * 3600000 + Number(m[3] || 0) * 60000;
  if (antes == null) return semana + (m[1] ? DIA_DA_SEMANA[m[1].toLowerCase()] : 1) * DIA_MS + doDia;
  let dia = Date.parse(diaBr(antes) + 'T00:00:00Z');
  if (m[1]) while ((new Date(dia).getUTCDay() + 6) % 7 !== DIA_DA_SEMANA[m[1].toLowerCase()]) dia += DIA_MS;
  let t = dia + doDia;
  if (t <= antes && antes - t <= 10 * 60000) return antes;
  if (t <= antes) t += m[1] ? 7 * DIA_MS : DIA_MS;
  return t;
}
/** O Date inteiro segue `ler()`: Date.now(), new Date() e Date(); new Date(valor), Date.UTC e Date.parse continuam os de verdade. */
function relogioDeMentira(ler) {
  const DeVerdade = Date;
  function DeMentira(...a) {
    if (!new.target) return new DeVerdade(ler()).toString();
    return Reflect.construct(DeVerdade, a.length ? a : [ler()], new.target);
  }
  Object.setPrototypeOf(DeMentira, DeVerdade);
  DeMentira.prototype = DeVerdade.prototype;   // a data de mentira e a de verdade são "instanceof Date" uma da outra
  DeMentira.now = () => ler();
  global.Date = DeMentira;
  return () => { global.Date = DeVerdade; };
}
/** O Math.random de semente fixa: as frases sorteadas da Sona saem iguais de uma rodada para outra. */
function sorteioFixo(semente) {
  const deVerdade = Math.random;
  let s = (Number(semente) || 0) >>> 0;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return () => { Math.random = deVerdade; };
}

// o almoço do escritório, como em packages/core/src/usuarios/regras/status.ts (de segunda a sexta, das 10h50 às 13h10)
function fimDoAlmoco(agora) {
  const local = new Date(agora - 3 * 3600000), minuto = local.getUTCHours() * 60 + local.getUTCMinutes();
  if ([0, 6].includes(local.getUTCDay()) || minuto < 650 || minuto >= 790) return '';
  return new Date(Date.parse(diaBr(agora)) + (790 + 180) * 60000).toISOString();
}
const fimDoDia = agora => new Date(Date.parse(diaBr(agora)) + 27 * 3600000).toISOString();

// o que o robô anota quando engole uma exceção ou não consegue ("whatsapp: não guardei na conversa: <erro>", "... falhou: <erro>")
const FALHA_NO_REGISTRO = /\b(falhou|falharam)\b|^whatsapp: n[ãa]o /;

async function rodar(roteiro, opcoes = {}) {
  if (!roteiro || typeof roteiro !== 'object' || Array.isArray(roteiro)) throw new ErroDoRoteiro('o roteiro tem de ser um objeto { "persona", "hora", "passos" }');
  if (!Array.isArray(roteiro.passos)) throw new ErroDoRoteiro('o roteiro não tem "passos" (uma lista)');
  const semana = segundaDe(opcoes.semana || roteiro.semana || SEMANA_PADRAO);
  let agora = horaDe(roteiro.hora || 'ter 14:00', semana);
  // o robô só é carregado aqui: o lote (que não roda roteiro nenhum no processo dele) não depende de o robô compilar
  const Z = require('../whatsapp');
  const W = require('../gerado/whatsapp');
  const B = await import('baileys');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'nads-persona-'));
  const semente = opcoes.semente != null ? opcoes.semente : roteiro.semente;
  const devolverSorteio = semente != null ? sorteioFixo(semente) : () => {};
  const devolverRelogio = relogioDeMentira(() => agora);
  const eventos = [];
  let passoAtual = 0;
  const emIso = () => new Date(agora).toISOString();
  const diz = (quem, texto, extra) => { eventos.push(Object.assign({ quem, passo: passoAtual, em: emIso(), texto }, extra || {})); };
  const erro = (tipo, texto) => diz('erro', texto, { tipo });
  const semDono = motivo => { erro('robo', 'o robô deixou uma exceção solta: ' + String((motivo && motivo.stack) || motivo).split('\n').slice(0, 3).join(' | ')); };
  process.on('unhandledRejection', semDono);
  try {
    const db = bancoFalso({});
    for (const [uid, p] of Object.entries(EQUIPE)) db._docs.set('usuarios/' + uid, Object.assign({ ativo: true, roles: ['staff', p.departamento].filter(Boolean) }, p));
    // os clientes: o da conversa e, com "de" no passo, os outros
    const principal = { numero: String(roteiro.numero || '5511977776666'), rotulo: '', visto: '' };
    const clientes = [principal];
    const clienteDe = de => {
      if (de == null || String(de).trim() === '') return principal;
      const texto = String(de).trim(), so = texto.replace(/\D/g, '');
      const ehNumero = /^\+?[\d\s().-]+$/.test(texto) && so.length >= 10;
      let c = clientes.find(x => (ehNumero ? x.numero === so : x.chave === texto.toLowerCase()));
      if (!c) {
        c = { numero: ehNumero ? so : '55119555' + String(50000 + clientes.length).padStart(5, '0'), rotulo: ehNumero ? so.slice(-4) : texto, chave: texto.toLowerCase(), visto: '' };
        if (c.numero === principal.numero) return principal;
        clientes.push(c);
      }
      return c;
    };
    for (const [i, nome] of (roteiro.empresas || []).entries()) db._docs.set('clientes/c' + (i + 1), { codigoOrigem: String(101 + i), nome: String(nome), ativo: true, telefone: principal.numero.replace(/^55/, '') });
    const mandadas = [];
    let falaDoAudio = '', iaChamada = 0;
    const sock = {
      mandadas, user: { id: '5538900000000:7@s.whatsapp.net', lid: '99887766@lid' },
      onWhatsApp: async jid => [{ exists: true, jid }],
      sendPresenceUpdate: async () => {},
      sendMessage: async (jid, conteudo) => {
        const m = Object.assign({ para: jid.split('@')[0] }, conteudo);
        mandadas.push(m);
        const c = clientes.find(x => x.numero === m.para);
        if (c) {
          const sona = c === principal ? 'sona' : 'sona2', para = c === principal ? {} : { para: c.rotulo };
          if (m.poll) diz(sona, m.poll.name, Object.assign({ enquete: m.poll.values.slice() }, para));
          else if (typeof m.text === 'string') diz(sona, m.text, para);
          else diz(sona, '[mandou um arquivo: ' + (m.fileName || m.mimetype || 'mídia') + ']' + (m.caption ? ' ' + m.caption : ''), para);
        }
        return { key: { id: 'MSG' + mandadas.length } };
      },
    };
    Z.prepararParaOTeste({
      nadszapFechado: true, db, sockFalso: sock, pasta,
      // o registro do robô: é nele que ficam as exceções que ele engole
      log: (...a) => {
        const linha = a.map(x => (typeof x === 'string' ? x : x instanceof Error ? x.message : JSON.stringify(x))).join(' ');
        eventos.push({ quem: 'log', passo: passoAtual, em: emIso(), texto: linha });
        if (FALHA_NO_REGISTRO.test(linha)) erro('robo', 'o robô registrou uma falha: ' + linha);
      },
      driveFalso: { files: { get: async () => ({ data: Buffer.from('%PDF') }) } },
      // o que ainda não está no ar: `consultoria` = a oferta (config/whatsapp › consultoria); `saber: 'aprovado'` = a base toda aprovada, com a reforma
      consultoriaDoTeste: roteiro.consultoria || null,
      saberDoTeste: roteiro.saber === 'aprovado' ? { itens: [...W.SABER_INICIAL, ...W.SABER_DA_REFORMA].map(i => Object.assign({}, i, { aprovado: true })) } : null,
      // as chaves como estão no ar (23/12/2026): tudo ligado, menos o resumo do dia e a tarefa da equipe
      chavesDoTeste: { guias: true, boletos: true, mandei: true, respostas: true, autoatendimento: true, ia: true, arquivos: true, audio: true, conversas: true, chamados: true, avaliacao: true, equipe: true, cobranca: true, documentosDp: true, enquetes: true, iaCuida: true, liberado: true },
      esperarFalso: async ms => { if (ms === Z.TOQUE_MS) await new Promise(ok => setTimeout(ok, 5)); },
      claudeFalso: async () => { iaChamada++; return null; },
      midiaFalsa: async () => Buffer.from('%PDF-do-cliente'),
      transcreverFalso: async () => { if (!falaDoAudio) throw new Error('não deu para ouvir'); return falaDoAudio; },
      leitorFalso: async () => ({ valor: 'R$ 100,00', vencimento: '20/12/2026' }),
    });
    // o status da equipe, como o robô lê em nadsStatus/{uid}: { agora: { tipo, ate }, ausencia: { tipo, de, volta, cobre } }
    const status = {};
    Z.statusParaOTeste(status, true);
    const idDe = c => W.idDaConversa(c.numero), docDe = c => db._docs.get('solicitacoesEmail/' + idDe(c)) || {};
    const atDe = c => W.lerAtendimento(docDe(c).atendimento);
    const nomeDe = uid => (EQUIPE[uid] || {}).nome || uid;
    const uidDe = nome => { const u = Object.keys(EQUIPE).find(k => EQUIPE[k].nome.toLowerCase() === String(nome).toLowerCase()); if (!u) throw new ErroDoRoteiro('não há ' + nome + ' na equipe (' + Object.values(EQUIPE).map(p => p.nome).join(', ') + ')'); return u; };
    const pausa = () => new Promise(ok => setTimeout(ok, 25));
    const chega = (c, message, extra) => ({ key: Object.assign({ remoteJid: c.numero + '@s.whatsapp.net', fromMe: false, id: 'IN' + crypto.randomBytes(5).toString('hex') }, extra || {}), messageTimestamp: Math.floor(agora / 1000), message });
    const enquetesDe = c => mandadas.map((m, i) => Object.assign({ wid: 'MSG' + (i + 1) }, m)).filter(m => m.poll && m.para === c.numero);
    let nVoto = 0;
    const votar = (c, enquete, rotulo) => {
      const voterJid = c.numero + '@s.whatsapp.net', pollMsgId = enquete.wid, pollCreatorJid = '99887766@lid';
      const sign = Buffer.concat([Buffer.from(pollMsgId), Buffer.from(pollCreatorJid), Buffer.from(voterJid), Buffer.from('Poll Vote'), new Uint8Array([1])]);
      const chave = B.hmacSign(sign, B.hmacSign(enquete.poll.messageSecret, new Uint8Array(32), 'sha256'), 'sha256');
      const encIv = crypto.randomBytes(12);
      const claro = B.proto.Message.PollVoteMessage.encode({ selectedOptions: [crypto.createHash('sha256').update(Buffer.from(rotulo)).digest()] }).finish();
      const encPayload = B.aesEncryptGCM(claro, chave, encIv, Buffer.from(pollMsgId + '\u0000' + voterJid));
      return chega(c, { pollUpdateMessage: { pollCreationMessageKey: { remoteJid: voterJid, fromMe: true, id: pollMsgId }, vote: { encPayload, encIv }, senderTimestampMs: agora } }, { id: 'VOTO' + (++nVoto) });
    };
    // o que chega no nads para quem atende, sempre com os mesmos campos e na mesma ordem; só sai quando muda
    const urgenciaDe = (a, d) => {
      const textos = a ? [].concat(a.pedido || [], a.disse || [], a.passagem ? a.passagem.nota : [], (a.passos || []).flatMap(p => [p.nota, p.motivo])) : [];
      return textos.concat(d.urgencia, d.motivo).map(t => String(t == null ? '' : t)).find(t => /^\s*urg[êe]ncia\b/i.test(t));
    };
    const fotoDoNads = c => {
      const a = atDe(c), d = docDe(c);
      if (a) return {
        protocolo: a.protocolo, status: a.status, setor: a.setor, chamou: (a.responsaveis || []).map(nomeDe), aceitoPor: a.aceitoPor ? a.aceitoPor.nome : undefined,
        oQueOClienteQuer: a.pedido, disse: a.disse, urgencia: urgenciaDe(a, d), notaDePassagem: a.passagem ? a.passagem.nota : undefined,
        encerradoPor: a.status === 'encerrado' ? a.encerradoPor : undefined, motivoDoEncerramento: a.status === 'encerrado' ? a.motivo : undefined,
        nota: a.nota, comentario: a.comentario,
      };
      return (d.esperaDe || []).length ? { semProtocolo: true, naTelaDe: d.esperaDe.map(nomeDe), urgencia: urgenciaDe(null, d) } : null;
    };
    const nads = () => {
      for (const c of clientes) {
        const r = fotoDoNads(c), s = JSON.stringify(r);
        if (r && s !== c.visto) {
          const dados = JSON.parse(s), antes = c.visto ? JSON.parse(c.visto) : {};
          const mudou = [...new Set(Object.keys(dados).concat(Object.keys(antes)))].filter(k => JSON.stringify(dados[k]) !== JSON.stringify(antes[k]));
          c.visto = s;
          eventos.push(Object.assign({ quem: c === principal ? 'nads' : 'nads2', passo: passoAtual, em: emIso(), dados, mudou }, c === principal ? {} : { de: c.rotulo }));
        }
        if (!r) c.visto = '';
      }
    };
    // o relógio anda em degraus, e em cada um roda o que o robô rodaria sozinho: quem espera o aceite (de 10 em 10 s) e, de meia em
    // meia hora, os protocolos que se encerram sozinhos e a pesquisa de satisfação
    let meiaHora = agora;
    const avancarAte = async alvo => {
      while (agora < alvo) {
        agora = Math.min(alvo, agora + DEGRAU_MS);
        const antes = mandadas.length, n = eventos.length;
        await Z.rodarEsperas(agora);
        if (agora - meiaHora >= MEIA_HORA_MS) { meiaHora += MEIA_HORA_MS; await Z.rodarEncerramentos(agora); await Z.rodarAvaliacoes(agora); }
        if (mandadas.length !== antes) await pausa();
        // o que a Sona disse no meio do caminho (mais de um minuto antes da chegada) leva a hora em que saiu
        if (alvo - agora >= 60000 && eventos.slice(n).some(e => e.quem === 'sona' || e.quem === 'sona2')) eventos.splice(n, 0, { quem: 'tempo', passo: passoAtual, em: emIso(), texto: diaEHora(agora), noCaminho: true });
      }
    };
    // a equipe age pelo nads: o que o robô recusa com uma frase ("Nilma já aceitou este atendimento") é resposta dele, não exceção
    const acaoDaEquipe = async p => {
      try { await Z.atenderAcao(p); } catch (e) {
        if (e && e.constructor === Error) { diz('recusa', e.message); return; }
        throw e;
      }
    };
    for (const [i, p] of roteiro.passos.entries()) {
      passoAtual = i + 1;
      const inicio = agora;
      try {
        if (!p || typeof p !== 'object' || Array.isArray(p)) throw new ErroDoRoteiro('não é um passo');
        const c = clienteDe(p.de), quem = c === principal ? {} : { de: c.rotulo };
        const fala = texto => diz(c === principal ? 'cliente' : 'cliente2', texto, quem);
        if (p.passa !== undefined) {
          if (!(Number(p.passa) >= 0)) throw new ErroDoRoteiro('"passa" pede os minutos, e veio ' + JSON.stringify(p.passa));
          diz('tempo', 'passaram ' + p.passa + ' min');
          await avancarAte(inicio + Number(p.passa) * 60000);
        } else if (p.hora !== undefined) {
          const alvo = horaDe(p.hora, semana, agora);
          diz('tempo', 'agora é ' + p.hora + ' (' + diaCurto(alvo) + ')');
          await avancarAte(alvo);
        } else {
          await avancarAte(inicio + PASSO_MS);
          if (p.diz !== undefined) { fala(String(p.diz)); await Z.receber(chega(c, { conversation: String(p.diz) })); }
          else if (p.toca !== undefined) {
            const todas = enquetesDe(c), e = todas[todas.length + (p.enquete || -1)];
            if (!e) throw new PassoQueNaoCoube('não há enquete para tocar em "' + p.toca + '"');
            const rotulo = e.poll.values.find(v => v === p.toca) || e.poll.values.find(v => v.toLowerCase().includes(String(p.toca).toLowerCase()));
            if (!rotulo) throw new PassoQueNaoCoube('a enquete "' + e.poll.name + '" não tem "' + p.toca + '"; tem: ' + e.poll.values.join(' | '));
            fala('[tocou em] ' + rotulo + (p.enquete ? ' (na enquete antiga "' + e.poll.name + '")' : ''));
            await Z.receber(votar(c, e, rotulo));
          } else if (p.audio !== undefined) { falaDoAudio = String(p.audio); fala('[áudio] ' + (falaDoAudio || '(não dá para entender)')); await Z.receber(chega(c, { audioMessage: { mimetype: 'audio/ogg; codecs=opus', seconds: Number(p.segundos || 8) } })); }
          else if (p.arquivo !== undefined) { fala('[arquivo] ' + p.arquivo + (p.legenda ? ' — ' + p.legenda : '')); await Z.receber(chega(c, { documentMessage: { fileName: String(p.arquivo), mimetype: 'application/pdf', caption: p.legenda || '' } })); }
          else if (p.imagem !== undefined) { fala('[foto] ' + p.imagem); await Z.receber(chega(c, { imageMessage: { mimetype: 'image/jpeg', caption: String(p.imagem || '') } })); }
          else if (p.figurinha) { fala('[figurinha]'); await Z.receber(chega(c, { stickerMessage: { mimetype: 'image/webp' } })); }
          else if (p.aceita !== undefined) { const u = uidDe(p.aceita); diz('equipe', p.aceita + ' aceitou o atendimento', quem); await acaoDaEquipe({ acao: 'aceitar', conversa: idDe(c), criadoPor: p.aceita, criadoPorUid: u }); }
          else if (p.repassa !== undefined) {
            const u = uidDe(p.repassa), para = p.para ? uidDe(p.para) : '';
            diz('equipe', p.repassa + ' repassou' + (p.setor ? ' para o setor ' + p.setor : '') + (p.para ? ' para ' + p.para : ''), quem);
            await acaoDaEquipe(Object.assign({ acao: 'transferir', conversa: idDe(c), nota: p.nota || 'é com vocês', criadoPor: p.repassa, criadoPorUid: u }, p.setor ? { setor: p.setor } : {}, para ? { pessoa: para, setor: EQUIPE[para].departamento } : {}));
          } else if (p.encerra !== undefined) { const u = uidDe(p.encerra); diz('equipe', p.encerra + ' encerrou o atendimento', quem); await acaoDaEquipe({ acao: 'encerrar', conversa: idDe(c), criadoPor: p.encerra, criadoPorUid: u }); await pausa(); await Z.rodarAvaliacoes(agora); }
          else if (p.status !== undefined) {
            const u = uidDe(p.status), antes = status[u] || {}, hoje = diaBr(agora);
            // a ausência marcada para depois continua, como na tela (ficarAusente e disponivelDeNovo do core)
            const marcada = antes.ausencia && antes.ausencia.de > hoje ? antes.ausencia : null;
            let novo, como = '';
            if (p.fica === 'disponivel') { const ate = fimDoAlmoco(agora); novo = { agora: ate ? { tipo: 'disponivel', ate } : null, ausencia: marcada }; }
            else if (p.fica === 'ausente') {
              novo = { agora: { tipo: 'ausente', ate: p.minutos ? new Date(agora + Number(p.minutos) * 60000).toISOString() : fimDoDia(agora) }, ausencia: marcada };
              if (p.minutos) como = ' por ' + p.minutos + ' min';
            } else if (p.fica === 'ferias' || p.fica === 'folga') {
              const em = Number(p.em || 0), dias = Number(p.dias || (p.fica === 'ferias' ? 15 : 1));
              if (!(em >= 0) || !(dias > 0)) throw new ErroDoRoteiro('"em" e "dias" pedem números de dias');
              const a = { tipo: p.fica, de: diaBr(agora + em * DIA_MS), volta: diaBr(agora + (em + dias) * DIA_MS), cobre: p.cobre ? uidDe(p.cobre) : '' };
              novo = { agora: antes.agora || null, ausencia: a };
              como = ' (de ' + a.de.slice(8) + '/' + a.de.slice(5, 7) + ', volta ' + a.volta.slice(8) + '/' + a.volta.slice(5, 7) + (p.cobre ? ', quem cobre é ' + p.cobre : '') + ')';
            } else throw new ErroDoRoteiro('"fica" que não entendi: ' + JSON.stringify(p.fica) + ' (use ausente, ferias, folga ou disponivel)');
            if (novo.agora || novo.ausencia) { status[u] = novo; db._docs.set('nadsStatus/' + u, novo); } else { delete status[u]; db._docs.delete('nadsStatus/' + u); }
            Z.statusParaOTeste(status, true);
            diz('equipe', p.status + ' ficou ' + p.fica + como);
          } else throw new ErroDoRoteiro('não entendi o passo');
        }
      } catch (e) {
        if (e instanceof ErroDoRoteiro || e instanceof PassoQueNaoCoube) erro(e instanceof ErroDoRoteiro ? 'roteiro' : 'passo', 'passo ' + (i + 1) + ' ' + JSON.stringify(p) + ': ' + e.message);
        else erro('robo', 'passo ' + (i + 1) + ' ' + JSON.stringify(p) + ': ' + ((e && e.message) || e) + (e && e.stack && e.constructor !== Error ? ' | ' + String(e.stack).split('\n').slice(1, 3).map(x => x.trim()).join(' | ') : ''));
      }
      await pausa();
      nads();
    }
    passoAtual = 0;
    if (iaChamada && !(roteiro.empresas || []).length) erro('aviso', 'a IA foi chamada ' + iaChamada + ' vez(es): não devia, sem cadastro');
    const linhas = [];
    const aoOutro = e => (e.para ? 'ao outro cliente, ' + e.para : '');
    for (const e of eventos) {
      if (e.quem === 'cliente' || e.quem === 'cliente2') linhas.push((e.de ? 'OUTRO CLIENTE (' + e.de + '): ' : 'CLIENTE: ') + e.texto);
      else if (e.quem === 'sona' || e.quem === 'sona2') linhas.push(e.enquete ? 'SONA (enquete' + (e.para ? ', ' + aoOutro(e) : '') + '): ' + e.texto + '\n    ' + e.enquete.map(v => '( ) ' + v).join('\n    ') : 'SONA' + (e.para ? ' (' + aoOutro(e) + ')' : '') + ': ' + e.texto.replace(/\n/g, '\n      '));
      else if (e.quem === 'nads' || e.quem === 'nads2') linhas.push('   [no nads' + (e.de ? ', do outro cliente, ' + e.de : '') + '] ' + JSON.stringify(e.dados));
      else if (e.quem === 'tempo') linhas.push('   --- ' + e.texto + ' ---');
      else if (e.quem === 'equipe') linhas.push('   [equipe] ' + e.texto + (e.de ? ' (do outro cliente, ' + e.de + ')' : ''));
      else if (e.quem === 'recusa') linhas.push('   [equipe] o nads recusou: ' + e.texto);
      else if (e.quem === 'log') { if (opcoes.log) linhas.push('   [registro do robô] ' + e.texto); }
      else linhas.push('   !!! ERRO: ' + e.texto);
    }
    const aberta = enquetesDe(principal).slice(-1)[0];
    return {
      persona: roteiro.persona || '', semana: new Date(semana).toISOString().slice(0, 10), eventos, texto: linhas.join('\n'),
      erros: eventos.filter(e => e.quem === 'erro').map(e => ({ tipo: e.tipo, texto: e.texto })), recusas: eventos.filter(e => e.quem === 'recusa').length,
      ultimaEnquete: aberta ? { pergunta: aberta.poll.name, opcoes: aberta.poll.values } : null, atendimento: atDe(principal), conversaGuardada: docDe(principal),
      outros: clientes.slice(1).map(c => ({ de: c.rotulo, numero: c.numero, atendimento: atDe(c) })),
    };
  } finally {
    process.removeListener('unhandledRejection', semDono);
    devolverRelogio(); devolverSorteio();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

/** Como a conversa sai impressa (no terminal e no .txt do lote). */
const impresso = (r, arquivo) => '\n===== ' + (r.persona || arquivo) + ' =====\n' + r.texto + (r.ultimaEnquete ? '\n   (enquete aberta: ' + r.ultimaEnquete.opcoes.join(' | ') + ')' : '');
const emJsonDe = (r, comLog) => ({ persona: r.persona, semana: r.semana, eventos: comLog ? r.eventos : r.eventos.filter(e => e.quem !== 'log'), atendimento: r.atendimento, erros: r.erros, recusas: r.recusas, outros: r.outros });
const umaLinha = t => String(t).replace(/\s+/g, ' ').trim();

// ---------- o lote: cada roteiro num processo só dele, alguns ao mesmo tempo ----------
async function rodarLote({ pasta, saida, paralelo, prazo, emJson, repassar }) {
  const { spawn } = require('child_process');
  if (!fs.existsSync(pasta) || !fs.statSync(pasta).isDirectory()) throw new Error('não achei a pasta de roteiros: ' + pasta);
  fs.mkdirSync(saida, { recursive: true });
  const guardado = fs.mkdtempSync(path.join(os.tmpdir(), 'nads-lote-'));
  const tarefas = [];
  for (const nome of fs.readdirSync(pasta).filter(n => n.toLowerCase().endsWith('.json')).sort()) {
    const arquivo = path.join(pasta, nome), base = nome.replace(/\.json$/i, '');
    let lido;
    try { lido = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { tarefas.push({ nome, saida: base, pronto: { erros: [{ tipo: 'roteiro', texto: 'o arquivo não é um JSON que se leia: ' + e.message }] } }); continue; }
    const lista = Array.isArray(lido) ? lido : [lido];
    if (!lista.length) tarefas.push({ nome, saida: base, pronto: { erros: [{ tipo: 'roteiro', texto: 'a lista de roteiros está vazia' }] } });
    lista.forEach((roteiro, i) => tarefas.push({ nome: nome + (lista.length > 1 ? ' [' + (i + 1) + ']' : ''), saida: base + (lista.length > 1 ? '-' + (i + 1) : ''), arquivo, indice: i, persona: roteiro && roteiro.persona }));
  }
  const umaTarefa = t => new Promise(ok => {
    if (t.pronto) { ok(t.pronto); return; }
    const resultado = path.join(guardado, tarefas.indexOf(t) + '.json');
    const filho = spawn(process.execPath, [__filename, t.arquivo, '--so', String(t.indice), '--resultado', resultado].concat(repassar), { stdio: ['ignore', 'ignore', 'pipe'] });
    let dito = '', venceu = false;
    filho.stderr.on('data', d => { dito = (dito + d).slice(-4000); });
    const relogio = setTimeout(() => { venceu = true; filho.kill('SIGKILL'); }, prazo * 1000);
    filho.on('error', e => { clearTimeout(relogio); ok({ erros: [{ tipo: 'robo', texto: 'o processo não abriu: ' + e.message }] }); });
    filho.on('close', codigo => {
      clearTimeout(relogio);
      let r = null;
      try { r = JSON.parse(fs.readFileSync(resultado, 'utf8')); } catch (e) { /* o processo caiu antes de terminar */ }
      if (r) ok(r);
      else ok({ erros: [{ tipo: 'robo', texto: venceu ? 'não terminou em ' + prazo + ' s' : 'o processo caiu (saída ' + codigo + '): ' + (umaLinha(dito).slice(-600) || 'sem nada escrito') }], caiu: dito });
    });
  });
  let proxima = 0;
  const braco = async () => {
    while (proxima < tarefas.length) {
      const t = tarefas[proxima++];
      t.r = await umaTarefa(t);
      const cabeca = '\n===== ' + (t.r.persona || t.persona || t.nome) + ' =====\n';
      fs.writeFileSync(path.join(saida, t.saida + '.txt'), (t.r.texto || cabeca + t.r.erros.map(e => '   !!! ERRO: ' + e.texto).join('\n') + (t.r.caiu ? '\n' + t.r.caiu : '')) + '\n');
      if (emJson) fs.writeFileSync(path.join(saida, t.saida + '.json'), JSON.stringify(t.r.json || { persona: t.persona || '', erros: t.r.erros }, null, 1) + '\n');
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(paralelo, tarefas.length)) }, braco));
  fs.rmSync(guardado, { recursive: true, force: true });
  // ERRO só o que derruba: o roteiro que não vale e a exceção do robô; o toque que não achou a enquete e a recusa do nads vão ao lado do ok
  const graves = t => (t.r.erros || []).filter(e => e.tipo === 'roteiro' || e.tipo === 'robo');
  const largura = Math.max(0, ...tarefas.map(t => t.nome.length));
  let comErro = 0, comNota = 0;
  for (const t of tarefas) {
    const erros = graves(t), leves = (t.r.erros || []).filter(e => !erros.includes(e));
    const notas = [].concat(leves.filter(e => e.tipo === 'passo').length ? leves.filter(e => e.tipo === 'passo').length + ' passo(s) que não coube(ram): ' + umaLinha(leves.find(e => e.tipo === 'passo').texto).slice(0, 160) : [],
      leves.filter(e => e.tipo !== 'passo').map(e => umaLinha(e.texto).slice(0, 160)), t.r.recusas ? 'o nads recusou ' + t.r.recusas + ' ação(ões) da equipe' : []);
    if (erros.length) comErro++; else if (notas.length) comNota++;
    const deQuem = [...new Set(erros.map(e => (e.tipo === 'roteiro' ? 'roteiro' : 'robô')))].join(' e ');
    console.log((erros.length ? 'ERRO' : 'ok  ') + '  ' + t.nome.padEnd(largura) + '  ' + (erros.length
      ? '(' + deQuem + ') ' + umaLinha(erros[0].texto).slice(0, 300) + (erros.length > 1 ? ' (e mais ' + (erros.length - 1) + ')' : '')
      : umaLinha(t.r.persona || t.persona || '').slice(0, 70) + (notas.length ? '  [' + notas.join('; ') + ']' : '')));
  }
  console.log(tarefas.length + ' roteiro(s): ' + (tarefas.length - comErro) + ' ok' + (comNota ? ' (' + comNota + ' com observação)' : '') + ', ' + comErro + ' com erro; as conversas estão em ' + saida);
  return comErro;
}

module.exports = { rodar, rodarLote, horaDe, segundaDe, SEMANA_PADRAO };

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2), COM_VALOR = ['--pasta', '--saida', '--paralelo', '--prazo', '--semana', '--semente', '--so', '--resultado'];
    const op = {}, arquivos = [];
    for (let i = 0; i < args.length; i++) {
      if (COM_VALOR.includes(args[i])) op[args[i].slice(2)] = args[++i];
      else if (args[i].startsWith('--')) op[args[i].slice(2)] = true;
      else arquivos.push(args[i]);
    }
    const uso = 'uso: node robo/personas/conversa.js roteiro.json [--json] [--semana AAAA-MM-DD] [--semente N] [--log]\n     node robo/personas/conversa.js --pasta <pasta de roteiros> --saida <pasta> [--paralelo 4] [--prazo 180] [--json]';
    const opcoes = { semana: op.semana, semente: op.semente, log: !!op.log };
    if (op.pasta !== undefined || op.saida !== undefined) {
      if (typeof op.pasta !== 'string' || typeof op.saida !== 'string') { console.error(uso); process.exit(2); }
      if (op.semana) segundaDe(op.semana);
      const repassar = [].concat(op.semana ? ['--semana', op.semana] : [], op.semente != null ? ['--semente', String(op.semente)] : [], op.log ? ['--log'] : []);
      const comErro = await rodarLote({ pasta: op.pasta, saida: op.saida, paralelo: Number(op.paralelo) || 4, prazo: Number(op.prazo) || 180, emJson: !!op.json, repassar });
      process.exit(comErro ? 1 : 0);
    }
    if (!arquivos.length) { console.error(uso); process.exit(2); }
    // um roteiro só, a pedido do lote: o resultado vai para um arquivo (o que o robô escrever na tela não atrapalha)
    if (op.so !== undefined) {
      let r;
      const entregar = x => { fs.writeFileSync(op.resultado, JSON.stringify(x)); process.exit(0); };
      process.on('uncaughtException', e => entregar({ erros: [{ tipo: 'robo', texto: 'o robô caiu: ' + String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ') }] }));
      try {
        const lido = JSON.parse(fs.readFileSync(arquivos[0], 'utf8')), roteiro = (Array.isArray(lido) ? lido : [lido])[Number(op.so)];
        const feito = await rodar(roteiro, opcoes);
        r = { persona: feito.persona, texto: impresso(feito, path.basename(arquivos[0])), erros: feito.erros, recusas: feito.recusas, json: emJsonDe(feito, opcoes.log) };
      } catch (e) {
        r = { erros: [e instanceof ErroDoRoteiro ? { tipo: 'roteiro', texto: e.message } : { tipo: 'robo', texto: 'o robô não rodou: ' + String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ') }] };
      }
      entregar(r);
    }
    const saida = [];
    for (const arq of arquivos) {
      const lido = JSON.parse(fs.readFileSync(arq, 'utf8'));
      for (const roteiro of Array.isArray(lido) ? lido : [lido]) {
        let r;
        try { r = await rodar(roteiro, opcoes); } catch (e) {
          if (!(e instanceof ErroDoRoteiro)) throw e;
          r = { persona: (roteiro && roteiro.persona) || '', eventos: [{ quem: 'erro', tipo: 'roteiro', passo: 0, texto: e.message }], texto: '   !!! ERRO: ' + e.message, erros: [{ tipo: 'roteiro', texto: e.message }], recusas: 0, ultimaEnquete: null, atendimento: null, outros: [] };
        }
        saida.push(r);
        if (!op.json) console.log(impresso(r, arq));
      }
    }
    if (op.json) console.log(JSON.stringify(saida.map(r => emJsonDe(r, opcoes.log)), null, 1));
    process.exit(0);
  })().catch(e => { console.error(e); process.exit(1); });
}
