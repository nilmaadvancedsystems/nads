// Testes do WhatsApp do robô pronto para o chip (whatsapp.js, 27/11/2026). Rode antes de publicar:  node teste-whatsapp.js
// Não conecta nada: um banco em memória, um "socket" que só anota o que mandaria (no formato da Baileys) e um Drive de
// mentira. As mensagens que chegam são exemplos do messages.upsert da Baileys 7 (texto, PDF, LID, grupo).
const fs = require('fs');
const os = require('os');
const path = require('path');
const Z = require('./whatsapp');
const doRobo = require('./gerado/whatsapp');
// a Sona manda sem o ponto no fim (23/12/2026): as listas de frases são comparadas do jeito que saem
const semPonto = v => (typeof v === 'string' ? doRobo.semPontoFinal(v) : Array.isArray(v) ? v.map(semPonto) : v && typeof v === 'object' && !(v instanceof Date) && !Buffer.isBuffer(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, semPonto(x)])) : v);
const W = Object.fromEntries(Object.entries(doRobo).map(([k, v]) => [k, /^FRASES_/.test(k) ? semPonto(v) : v]));

let falhas = 0, total = 0;
function igual(nome, obtido, esperado) {
  total++;
  const veio = JSON.stringify(obtido), ok = veio === JSON.stringify(esperado) || veio === JSON.stringify(semPonto(esperado));
  if (!ok) { falhas++; console.log('FALHOU  ' + nome + '\n        obtido:   ' + JSON.stringify(obtido) + '\n        esperado: ' + JSON.stringify(esperado)); }
}
function verdade(nome, v) { igual(nome, !!v, true); }

// ---------- o banco em memória (só o que o whatsapp.js usa) ----------
function bancoFalso(inicial) {
  const docs = new Map(Object.entries(inicial || {}));
  let seq = 0;
  const snapDoc = (p) => {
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
      where: (campo, op, valor) => colecao(c, f.concat([[campo, valor, op]]), ordem, limite),
      orderBy: (campo, dir) => colecao(c, f, [campo, dir], limite),
      limit: n => colecao(c, f, ordem, n),
      get: async () => {
        let chaves = [...docs.keys()].filter(k => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/'))
          .filter(k => f.every(([campo, valor, op]) => { const v = campo.split('.').reduce((o, x) => (o == null ? undefined : o[x]), docs.get(k)); return op === 'array-contains' ? Array.isArray(v) && v.includes(valor) : v === valor; })).sort();
        if (ordem) chaves.sort((a, b) => (Number(docs.get(a)[ordem[0]]) - Number(docs.get(b)[ordem[0]])) * (ordem[1] === 'desc' ? -1 : 1));
        if (limite) chaves = chaves.slice(0, limite);
        const lista = chaves.map(snapDoc);
        return { docs: lista, size: lista.length, empty: !lista.length, forEach: fn => lista.forEach(fn) };
      },
    };
  }
  return { collection: colecao, doc: refDoc, _docs: docs };
}

// ---------- o socket e o Drive de mentira ----------
const CABECALHO = '*Sona*\n\n';
// a saudação, na 1ª mensagem com o nome; a pergunta, na 2ª (22/12/2026)
const SAUDACAO = W.saudacaoDoAtendimento(Date.now()) + ', tudo bem?';
// a pergunta do assunto é sorteada (23/12/2026): os testes comparam com a primeira
const semSorteio = f => W.PERGUNTAS_DO_ASSUNTO.reduce((x, q) => (x === q || x.startsWith(q + '\n') ? x.replace(q, W.PERGUNTA_A_QUEM_NAO_TEM_CADASTRO) : x), f);
function socketFalso(semWhatsapp) {
  const mandadas = [];
  return {
    mandadas,
    onWhatsApp: async jid => [{ exists: !(semWhatsapp || []).includes(jid.split('@')[0]), jid }],
    presencas: [],
    sendPresenceUpdate: async function (tipo, jid) { this.presencas.push(tipo + '@' + String(jid || '').split('@')[0]); },
    // guarda o texto e a legenda sem o nome "NADS (...)" da frente (os testes comparam o conteúdo); semNome anota se ele veio
    sendMessage: async (jid, conteudo) => {
      const m = { para: jid.split('@')[0], ...conteudo };
      for (const k of ['text', 'caption']) if (typeof m[k] === 'string') { m.comNome = m[k].startsWith(CABECALHO); m[k] = m[k].replace(CABECALHO, ''); }
      if (typeof m.text === 'string') m.text = semSorteio(m.text);
      if (m.poll) m.poll = Object.assign({}, m.poll, { name: semSorteio(m.poll.name) });
      mandadas.push(m);
      return { key: { id: 'MSG' + mandadas.length } };
    },
  };
}
const driveFalso = {
  files: {
    get: async (q) => (q.alt === 'media'
      ? { data: Buffer.from('%PDF-guia-' + q.fileId) }
      : { data: { name: 'Guia ' + q.fileId + '.pdf', mimeType: 'application/pdf', size: '20' } }),
  },
};

// a mensagem que chega, como a Baileys entrega
const chega = (numero, message, extra) => ({
  key: Object.assign({ remoteJid: numero + '@s.whatsapp.net', fromMe: false, id: 'IN' + Math.random().toString(36).slice(2) }, extra || {}),
  messageTimestamp: Math.floor(Date.now() / 1000), message,
});
const texto = (numero, t) => chega(numero, { conversation: t });

const ESCRITORIO = '553891383638';
const CELULAR_DO_TESTE = '553899197340';
const CLIENTE_FONE = '5538999991234';
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'nads-whatsapp-'));
const BOLETO_PDF = Buffer.from('%PDF-boleto');

let esperas = [];
// o Claude do escritório de mentira: anota as perguntas e devolve a saída combinada (uma função da pergunta; null = calado)
let perguntasAoClaude = [];
let falaDoAudio = '  "me manda o das"  ';
let transcricaoFalha = false;
let saidaDoClaude = () => null;
const claudeFalso = async pergunta => { perguntasAoClaude.push(pergunta); return saidaDoClaude(pergunta); };
function cenario(chaves, extras) {
  // passar para a equipe (30/11/2026) vem ligada nos testes; os da chave desligada dizem equipe: false
  chaves = Object.assign({ equipe: true, tarefaDaEquipe: true }, chaves);
  esperas = [];
  perguntasAoClaude = [];
  transcricaoFalha = false;
  saidaDoClaude = () => null;
  const db = bancoFalso({
    'clientes/c1': { ativo: true, codigoOrigem: '123', nome: 'Padaria Boa', telefone: '(38) 99999-1234' },
    'clientes/c2': { ativo: true, codigoOrigem: '456', nome: 'Mercado Bom', telefone: '(38) 3221-0000' },
    'financeiroHonorarios/h1': { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' },
    'financeiroBoletos/b1': { contratoId: 'h1', competencia: '2026-11', valor: 850, vencimento: '2026-12-10', partes: 1, tamanho: BOLETO_PDF.length, envio: { status: 'enviado', enviadoEm: '2026-11-20T12:00:00.000Z' } },
    'financeiroBoletos/b1/partes/0': { dados: BOLETO_PDF },
    'solicitacoesEmail/f1': { tipo: 'envioFiscal', codigo: '123', status: 'enviado', competencia: '2026-10', enviadoEm: '2026-11-05T12:00:00.000Z', guiasDrive: [{ nome: 'DAS 10-2026.pdf', id: 'drv1' }] },
    'solicitacoesEmail/f0': { tipo: 'envioFiscal', codigo: '123', status: 'enviado', competencia: '2026-09', enviadoEm: '2026-10-05T12:00:00.000Z', guiasDrive: [{ nome: 'DAS 09-2026.pdf', id: 'drv0' }] },
    'tickets/t1': { para: { email: 'a@b.com', whatsapp: '38999991234' }, empresa: { nome: 'Padaria Boa' } },
    // a equipe e o cadastro do nads (a tarefa vai ao responsável do Contábil; sem ele, ao Diretor)
    'usuarios/u1': { nome: 'Vitor', departamento: 'contabil', roles: ['contabil'], nivel: 'senior' },
    'usuarios/u2': { nome: 'Nilma', nivel: 'diretor', roles: ['admin'] },
    'cadastro/k1': { codigo: 123, responsaveis: { contabil: 'Vitor' } },
    'nadsTarefasDelegadas/t-antiga': { numero: 41, titulo: 'outra' },
  });
  const sock = socketFalso();
  for (const f of fs.readdirSync(pasta)) fs.rmSync(path.join(pasta, f));
  Z.prepararParaOTeste({ db, sockFalso: sock, driveFalso, chavesDoTeste: chaves, pasta, esperarFalso: async ms => { esperas.push(ms); if (ms === Z.TOQUE_MS) await new Promise(ok => setTimeout(ok, 20)); }, claudeFalso,
    midiaFalsa: async m => Buffer.from('%PDF-do-cliente-' + (m.key && m.key.id)),
    transcreverFalso: async () => { if (transcricaoFalha) throw new Error('429 RESOURCE_EXHAUSTED'); return falaDoAudio; },
    leitorFalso: async (id, baixar) => { const arq = await baixar(); return { valor: 'R$' + arq.buffer.length + ',00', vencimento: '20/12/2026' }; }, ...(extras || {}) });
  return { db, sock };
}
// o mês do nome do arquivo ('2026-12' → 'Dezembro 2026'): os testes usam o mês de hoje, não um mês fixo (01/12/2026)
const mesDoArquivo = comp => ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][Number(comp.slice(5, 7)) - 1] + ' ' + comp.slice(0, 4);
const pendentes = db => [...db._docs.entries()].filter(([k, v]) => k.startsWith('solicitacoesEmail/') && v.tipo === 'whatsapp');

(async () => {
  // ---------- 1. tudo desligado: nada sai, nada entra ----------
  {
    const { db, sock } = cenario({});
    igual('chave desligada: o boleto não vai para a fila', await Z.pedirPeloWhatsapp(db, 'boletos', { cliente: 'Padaria Boa', clienteId: 'c1', mensagem: () => 'x' }), null);
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    igual('chaves desligadas: o "oi" não recebe menu', sock.mandadas.length, 0);
  }

  // ---------- 2. o boleto pela fila, com a trava fechada ----------
  {
    const { db, sock } = cenario({ boletos: true, respostas: true });
    const w = await Z.pedirPeloWhatsapp(db, 'boletos', {
      cliente: 'Padaria Boa', clienteId: 'c1', extra: { origem: 'boleto', boleto: 'b1' },
      mensagem: atende => W.mensagemDoBoleto({ cliente: 'Padaria Boa', competencia: '2026-11', valor: 850, vencimento: '2026-12-10' }, atende),
    });
    igual('trava fechada: o pedido vai ao escritório, como teste', [w.para, w.teste], [ESCRITORIO, true]);
    const [caminho, p] = pendentes(db)[0];
    verdade('o texto diz para quem iria', p.texto.startsWith('[TESTE: iria para Padaria Boa, (38) 99999-1234]'));
    igual('o pedido leva o cliente e o boleto', [p.clienteId, p.boleto, p.status], ['c1', 'b1', 'pendente']);
    const r = await Z.atenderPedido(p, db.doc(caminho), null);
    igual('mandou o PDF do boleto, com a mensagem de legenda', [sock.mandadas[0].para, sock.mandadas[0].mimetype, sock.mandadas[0].document.toString()], [ESCRITORIO, 'application/pdf', '%PDF-boleto']);
    igual('o nome do anexo', r.anexoEnviado, 'Boleto de honorários - Padaria Boa.pdf');

    // a resposta (do celular do escritório, no teste) vai para o pedido
    await Z.receber(chega(ESCRITORIO, { documentMessage: { fileName: 'comprovante.pdf', mimetype: 'application/pdf', caption: 'pago' } }));
    await Z.receber(texto(ESCRITORIO, 'obrigado'));
    const depois = db._docs.get(caminho);
    igual('as duas respostas no pedido, em ordem', Object.keys(depois.respostas).sort(), ['r1', 'r2']);
    igual('a primeira: o PDF com a legenda', [depois.respostas.r1.tipo, depois.respostas.r1.arquivo, depois.respostas.r1.texto], ['pdf', 'comprovante.pdf', 'pago']);
    igual('a última em poucas palavras', depois.ultimaResposta, 'obrigado');
    await Z.receber(texto('5511911112222', 'oi'));
    igual('número a quem nada foi mandado: não grava nada', Object.keys(db._docs.get(caminho).respostas).length, 2);
    await Z.receber(chega(ESCRITORIO, { conversation: 'oi' }, { remoteJid: '123-456@g.us' }));
    igual('mensagem de grupo: ignorada', Object.keys(db._docs.get(caminho).respostas).length, 2);
  }

  // ---------- 2a. o boleto do contrato criado pela tela, sem o clienteId (30/12/2026) ----------
  {
    const { db, sock } = cenario({ boletos: true });
    db._docs.set('financeiroHonorarios/h1', { codigo: '123', nome: 'Padaria Boa', clienteId: '' });
    const mandar = async (quem, extra) => {
      const w = await Z.pedirPeloWhatsapp(db, 'boletos', { cliente: 'Padaria Boa', ...quem, mensagem: () => 'o boleto', extra: { origem: 'boleto', boleto: 'b1', ...extra } });
      const [caminho, p] = pendentes(db).find(([k]) => k.endsWith('/' + w.pedido));
      return Z.atenderPedido(p, db.doc(caminho), null).then(r => r.status, e => e.message);
    };
    igual('sem o clienteId, o código confere e o PDF sai; com a trava fechada, ao escritório', [await mandar({ clienteId: 'c1' }), sock.mandadas.map(m => m.para)], ['enviado', [ESCRITORIO]]);
    db._docs.set('cadastro/k2', { codigo: 456, contato: { whatsapp: '38988887777' } });
    igual('o boleto de um não vai a outro cliente', [await mandar({ clienteId: 'c2' }), sock.mandadas.length], ['o boleto não é do cliente do pedido', 1]);
  }
  {
    const { db, sock } = cenario({ boletos: true, liberado: true });
    db._docs.set('financeiroHonorarios/h1', { codigo: '789', nome: 'Só no Cadastro', clienteId: '' });
    db._docs.set('cadastro/k9', { codigo: 789, contato: { whatsapp: '38988886666' } });
    sock.onWhatsApp = async jid => [{ exists: true, jid }];
    const w = await Z.pedirPeloWhatsapp(db, 'boletos', { cliente: 'Só no Cadastro', codigo: '789', mensagem: () => 'o boleto', extra: { origem: 'boleto', boleto: 'b1', codigo: '789' } });
    const [caminho, p] = pendentes(db).find(([k]) => k.endsWith('/' + w.pedido));
    await Z.atenderPedido(p, db.doc(caminho), null);
    igual('quem só está no Cadastro recebe no WhatsApp do Contato', sock.mandadas.map(m => m.para), ['5538988886666']);
  }

  // ---------- 2b. o WhatsApp do Contato da empresa vem na frente; sem WhatsApp, nem entra na fila (09/12/2026, a RDS) ----------
  {
    const { db, sock } = cenario({ documentosDp: true, liberado: true });
    db._docs.set('cadastro/k2', { codigo: 456, contato: { whatsapp: '38988887777' } });
    sock.onWhatsApp = async jid => [{ exists: jid.split('@')[0] === '5538988887777', jid }];
    igual('o WhatsApp do Contato vem antes do telefone do Entregas', await Z.telefoneDoCliente(db, 'c2', '456'), '38988887777');
    igual('sem o código, acha pelo cliente do Entregas', await Z.telefoneDoCliente(db, 'c2'), '38988887777');
    igual('sem WhatsApp no Contato, o telefone do Entregas', await Z.telefoneDoCliente(db, 'c1'), '(38) 99999-1234');
    const w = await Z.pedirPeloWhatsapp(db, 'documentosDp', { cliente: 'Mercado Bom', clienteId: 'c2', codigo: '456', mensagem: () => 'os PDFs' });
    igual('o pedido vai para o WhatsApp do Contato', [w.para, !!w.pedido], ['5538988887777', true]);
    const [caminho, p] = pendentes(db).find(([k]) => k.endsWith('/' + w.pedido));
    await Z.atenderPedido(p, db.doc(caminho), null);
    igual('e sai: o WhatsApp do Contato é do cadastro (a trava aceita)', sock.mandadas.map(m => m.para), ['5538988887777']);
    const antes = pendentes(db).length;
    const n = await Z.pedirPeloWhatsapp(db, 'documentosDp', { cliente: 'Padaria Boa', clienteId: 'c1', mensagem: () => 'os PDFs' });
    verdade('número sem WhatsApp: não entra na fila e diz o porquê', !n.pedido && /não tem WhatsApp/.test(n.semEnvio));
    igual('nenhum pedido a mais na fila', pendentes(db).length, antes);
  }

  // ---------- 2c. o atendimento com protocolo (10/12/2026, "um numero so ... encaminhamento e protocolo") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u2', { nome: 'Nilma', nivel: 'diretor', roles: ['admin', 'staff'] });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'], nivel: 'senior' });
    const idConversa = 'solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE);
    const doc = () => db._docs.get(idConversa) || {};
    const ultimo = () => String(sock.mandadas[sock.mandadas.length - 1].text || '');
    let erro = '';
    const [p1, p2] = [1, 2].map(n => W.protocoloFormatado(Number(W.proximoProtocolo(null, new Date()).protocolo.slice(0, 4)), n));
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    verdade('o menu tem os três setores', /4️⃣ Falar sobre notas fiscais[\s\S]*5️⃣ Falar sobre balancete[\s\S]*6️⃣ Falar sobre funcionários/.test(ultimo()));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    igual('o 5 abre o protocolo com o Contábil, para o responsável da empresa', [doc().atendimento.protocolo, doc().atendimento.setor, doc().atendimento.responsaveis, doc().esperaDe], [p1, 'contabil', ['u1'], ['u1']]);
    verdade('o cliente recebe o número e quem responde', ultimo().includes('Abrimos o atendimento *nº ' + p1 + '* com o *Contábil*. Vitor vai te responder'));
    verdade('o pedido em Respostas leva o protocolo', [...db._docs.values()].some(d => d.tipo === 'whatsapp-recebida' && d.protocolo === p1 && d.setor === 'contabil'));
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    igual('outro setor com o aberto: encaminha, o número é o mesmo (sem ninguém no Fiscal, um Diretor)', [doc().atendimento.protocolo, doc().atendimento.setor, doc().atendimento.responsaveis], [p1, 'fiscal', ['u2']]);
    verdade('e o cliente é avisado', ultimo().includes('passou para *Nilma*, do *Fiscal*. Já está tudo registrado'));
    // pela tela (21/12/2026): sem a nota de passagem não transfere
    erro = '';
    try { await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Nilma', criadoPorUid: 'u2' }); } catch (e) { erro = e.message; }
    igual('sem a nota de passagem: recusa', erro, 'escreva a nota de passagem');
    // para a fila do Contábil (só o Vitor nele), com a nota; outro setor: o cliente é avisado
    await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', nota: 'Quer o balancete de novembro; já pedi o extrato.', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Nilma', criadoPorUid: 'u2' });
    igual('transferido para a fila do Contábil', [doc().atendimento.setor, doc().atendimento.responsaveis, doc().esperaDe, doc().atendimento.passagem.nota], ['contabil', ['u1'], ['u1'], 'Quer o balancete de novembro; já pedi o extrato.']);
    igual('o cliente sabe que mudou de setor (seguida de outra da Sona: sem repetir o nome)', [[...W.FRASES_DO_REPASSE_DE_ASSUNTO, ...W.FRASES_DO_REPASSE_DEPOIS].some(f => ultimo() === f.replace('{de}', '*Nilma*').replace('{para}', 'outra pessoa da equipe')), sock.mandadas[sock.mandadas.length - 1].comNome], [true, false]);
    verdade('a nota nunca vai ao cliente', sock.mandadas.every(m => !String(m.text || '').includes('balancete de novembro')));
    verdade('e a equipe vê na conversa a mensagem do robô', doc().mensagens.slice(-1)[0].de === 'robo' && doc().mensagens.slice(-1)[0].texto.includes('outra pessoa da equipe'));
    verdade('a linha de aviso da equipe: quem passou, de onde para onde e a nota', /^\d\d:\d\d · ↪ Nilma passou o atendimento nº \d{4}-\d{6}: Fiscal · Nilma → Contábil · Vitor · Nota: Quer o balancete/.test(W.avisosDoProtocolo([W.lerAtendimento(doc().atendimento)], u => ({ u1: 'Vitor', u2: 'Nilma' })[u] || '').slice(-1)[0].texto));
    // transferir para quem já cuida não muda nada: nada gravado e nada ao cliente
    const semMudar = [sock.mandadas.length, doc().atendimento.passos.length];
    erro = '';
    try { await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', nota: 'de novo', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Vitor', criadoPorUid: 'u1' }); } catch (e) { erro = e.message; }
    igual('sozinho no setor, não há "todos" para quem passar', erro, 'não tem mais ninguém do Contábil para receber');
    await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', pessoa: 'u1', nota: 'de novo', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('a mesma fila de novo: sem mensagem e sem passo', [sock.mandadas.length, doc().atendimento.passos.length], semMudar);
    verdade('transferido, o pedido fica na tela do Vitor (ninguém aceitou)', W.pedidoNaTela(W.lerAtendimento(doc().atendimento), 'u1'));
    // o pedido na tela (10/12/2026): o Vitor aceita; o cliente sabe; outra pessoa não aceita por cima
    await Z.atenderAcao({ acao: 'aceitar', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Vitor Hugo', criadoPorUid: 'u1' });
    igual('aceito pelo Vitor', [doc().atendimento.aceitoPor.uid, doc().atendimento.responsaveis, doc().esperaDe], ['u1', ['u1'], ['u1']]);
    verdade('o cliente recebe o aceite', W.FRASES_DO_ACEITE.concat(W.FRASES_DE_QUEM_CHEGOU).some(f => ultimo().includes(f.replace('{nome}', '*Vitor*'))));
    erro = '';
    try { await Z.atenderAcao({ acao: 'aceitar', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Nilma', criadoPorUid: 'u2' }); } catch (e) { erro = e.message; }
    igual('já aceito por outro: não aceita por cima', erro, 'Vitor Hugo já aceitou este atendimento');
    const resposta = W.pedidoDaEquipe(W.lerConversa(W.idDaConversa(CELULAR_DO_TESTE), doc()), 'Já vejo isso.', { nome: 'Vitor Hugo', email: '', uid: 'u1' });
    await Z.atenderPedido(resposta, await db.collection('solicitacoesEmail').add(resposta), null);
    igual('a resposta sai assinada com o setor', ultimo(), '*Vitor · Contábil*\n_Nilma Contabilidade_\n\nJá vejo isso.');
    await new Promise(ok => setTimeout(ok, 20));
    igual('a resposta guarda quem escreveu (o uid)', doc().mensagens[doc().mensagens.length - 1].uid, 'u1');
    // cada um só mexe no que é seu (10/12/2026): o admin que passou adiante não encerra o do Vitor
    erro = '';
    try { await Z.atenderAcao({ acao: 'encerrar', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Nilma', criadoPorUid: 'u2' }); } catch (e) { erro = e.message; }
    igual('o atendimento de outra pessoa: recusa, mesmo para o admin', erro, 'essa conversa é de outra pessoa');
    db._docs.set('usuarios/u9', { nome: 'Gustavo.S', departamento: 'contabil', roles: ['staff'] });
    await Z.atenderAcao({ acao: 'lidas', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Gustavo.S', criadoPorUid: 'u9' });
    igual('quem responde todos mexe em todas', doc().naoLidas, 0);
    await Z.atenderAcao({ acao: 'encerrar', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('encerrado pela equipe', [doc().atendimento.status, doc().atendimento.motivo, doc().atendimento.encerradoPor, doc().esperaDe], ['encerrado', 'equipe', 'Vitor', []]);
    verdade('o cliente recebe o encerramento', ultimo().includes('*nº ' + p1 + '* foi encerrado'));
    erro = '';
    try { await Z.atenderAcao({ acao: 'encerrar', conversa: W.idDaConversa(CELULAR_DO_TESTE), criadoPor: 'Vitor', criadoPorUid: 'u1' }); } catch (e) { erro = e.message; }
    igual('encerrar de novo: não tem atendimento aberto', erro, 'a conversa não tem atendimento aberto');
    // outro pedido: protocolo novo, o antigo vai para a lista
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '6'));
    igual('o 6 abre outro protocolo com o DP; o encerrado vai para os antigos', [doc().atendimento.protocolo, doc().atendimento.setor, doc().atendimentos.map(a => a.protocolo)], [p2, 'dp', [p1]]);
    // respondeu pela conversa sem o Aceitar: vale como aceito, sem outra mensagem ao cliente
    const doDp = doc().atendimento.responsaveis[0];
    const direto = W.pedidoDaEquipe(W.lerConversa(W.idDaConversa(CELULAR_DO_TESTE), doc()), 'Oi! Sou do DP.', { nome: 'Nilma', email: '', uid: doDp });
    const mandadasAntes = sock.mandadas.length;
    await Z.atenderPedido(direto, await db.collection('solicitacoesEmail').add(direto), null);
    igual('respondeu sem aceitar: aceito em silêncio', [doc().atendimento.aceitoPor && doc().atendimento.aceitoPor.uid, sock.mandadas.length - mandadasAntes], [doDp, 1]);
    // "queria falar com ..." (10/12/2026): o nome da pessoa no nads; o atendimento aberto vai para ela, com o mesmo número
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, 'Queria falar com Vitor'));
    igual('pediu pelo nome: o protocolo aberto vai para a pessoa, no setor dela', [doc().atendimento.protocolo, doc().atendimento.setor, doc().atendimento.responsaveis], [p2, 'contabil', ['u1']]);
    verdade('e o cliente lê o nome', ultimo().includes('passou para *Vitor*, do *Contábil*'));
    await Z.receber(texto(CELULAR_DO_TESTE, 'cadê o vitor?'));
    verdade('pediu de novo a mesma pessoa: avisa de novo', ultimo().includes('continua aberto: avisamos de novo Vitor'));
    const antesDoNome = doc().atendimento.responsaveis;
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero falar com a Joana'));
    igual('um nome que não é da equipe não mexe em nada', doc().atendimento.responsaveis, antesDoNome);
    // a equipe escreve por último (o cliente acabou de escrever: sem isto o teste falhava quando o segundo virava no meio)
    const porUltimo = W.pedidoDaEquipe(W.lerConversa(W.idDaConversa(CELULAR_DO_TESTE), doc()), 'Já vejo isso.', { nome: 'Vitor', email: '', uid: 'u1' });
    await new Promise(ok => setTimeout(ok, 5));
    await Z.atenderPedido(porUltimo, await db.collection('solicitacoesEmail').add(porUltimo), null);
    // 3 dias úteis sem resposta do cliente (o máximo corrido, que vale em qualquer dia da semana): encerra sozinho
    igual('antes dos 3 dias úteis, nada', await Z.rodarEncerramentos(Date.now() + 60000), 0);
    igual('depois dos 3 dias úteis, encerra', await Z.rodarEncerramentos(Date.now() + W.ENCERRA_SEM_RESPOSTA_MS + 60000), 1);
    igual('encerrado sem resposta', [doc().atendimento.status, doc().atendimento.motivo], ['encerrado', 'sem-resposta']);
    verdade('o cliente é avisado', ultimo().includes('3 dias úteis sem resposta'));
  }

  // ---------- 2c2. os defeitos do atendimento (10/12/2026): o encerramento sozinho, o robô depois de encerrar e a tarefa ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, avaliacao: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u5', { nome: 'Ana', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    const ultimo = () => String(sock.mandadas[sock.mandadas.length - 1].text || '');
    const tarefa = n => db._docs.get('nadsTarefasDelegadas/' + W.idDaTarefaDoProtocolo(n)) || {};
    const tresDias = () => Z.rodarEncerramentos(Date.now() + W.ENCERRA_SEM_RESPOSTA_MS + 60000);
    const responder = async (nome, uid, t) => { const p = W.pedidoDaEquipe(W.lerConversa(id, doc()), t, { nome, email: '', uid }); await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null); await new Promise(k => setTimeout(k, 30)); };
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    const p1 = doc().atendimento.protocolo;
    igual('ninguém da equipe respondeu: não encerra sozinho', [await tresDias(), doc().atendimento.status], [0, 'aberto']);
    igual('a tarefa é do protocolo, com quem cuida, e não pergunta a nota (quem pergunta é o encerramento)', [tarefa(p1).responsavel.nome, tarefa(p1).whatsapp.avaliacao], ['Vitor', undefined]);
    // pediu outra pessoa: a tarefa vai junto
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero falar com a Ana'));
    igual('outra pessoa: a tarefa passa para ela', [doc().atendimento.responsaveis, tarefa(p1).responsavel, tarefa(p1).pessoas.includes('u5')], [['u5'], { uid: 'u5', nome: 'Ana' }, true]);
    await Z.atenderAcao({ acao: 'aceitar', conversa: id, criadoPor: 'Ana', criadoPorUid: 'u5' });
    await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', pessoa: 'u1', nota: 'É do balanço.', conversa: id, criadoPor: 'Ana', criadoPorUid: 'u5' });
    igual('transferido pelo nads: a tarefa vai junto', [tarefa(p1).responsavel.nome, tarefa(p1).historico.slice(-1)[0].texto], ['Vitor', 'O atendimento ' + p1 + ' ficou com Vitor']);
    await responder('Vitor', 'u1', 'Resolvido.');
    await Z.atenderAcao({ acao: 'encerrar', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('encerrado: a tarefa conclui, sem mandar mais nada ao cliente', [tarefa(p1).status, tarefa(p1).whatsapp.resposta], ['concluida', 'nao']);
    igual('e a tarefa concluída não pergunta a nota de novo', await Z.rodarAvaliacoes(Date.now()), 0);
    // encerrado, o robô volta na hora
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    verdade('a nota do encerramento', ultimo() === W.obrigadoPelaNota(5));
    const antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '2'));
    verdade('encerrado, o robô responde na hora (sem precisar do menu)', sock.mandadas.length > antes);
    // outro protocolo no mesmo dia, em outro setor: outra tarefa, de outra pessoa
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const p2 = doc().atendimento.protocolo;
    igual('outro protocolo no mesmo dia: outra tarefa, de quem cuida dele', [p2 !== p1, tarefa(p2).responsavel.nome, tarefa(p1).status], [true, 'Ana', 'concluida']);
    // a equipe respondeu e o cliente sumiu: aí sim encerra sozinho
    await responder('Ana', 'u5', 'Segue a certidão.');
    igual('a equipe respondeu e o cliente não: encerra depois dos 3 dias', [await tresDias(), doc().atendimento.motivo], [1, 'sem-resposta']);
  }

  // ---------- 2c3. encerrar sem concluir (21/12/2026, "preciso de um encerramento sem concluir, em caso de não conseguirmos completar") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, avaliacao: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    const ultimo = () => String(sock.mandadas[sock.mandadas.length - 1].text || '');
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    const p1 = doc().atendimento.protocolo;
    const tarefa = () => db._docs.get('nadsTarefasDelegadas/' + W.idDaTarefaDoProtocolo(p1)) || {};
    const antes = sock.mandadas.length;
    await Z.atenderAcao({ acao: 'encerrar', resultado: 'nao-concluido', motivo: 'falta a senha do portal', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('encerrado sem concluir, com o motivo só na conversa da equipe', [doc().atendimento.status, doc().atendimento.resultado, doc().atendimento.motivoDaEquipe], ['encerrado', 'nao-concluido', 'falta a senha do portal']);
    igual('o cliente recebe só a mensagem honesta, sem a pergunta da nota', [sock.mandadas.length - antes, ultimo()], [1, W.textoDoEncerrado(p1, 'equipe', 'nao-concluido')]);
    verdade('e o motivo livre (a tela de antes, só a equipe via) não vai ao cliente', !ultimo().includes('senha'));
    igual('a tarefa conclui dizendo que foi sem concluir, com o motivo (só a equipe vê a tarefa)', tarefa().historico.slice(-1)[0].texto, 'Encerrou o atendimento ' + p1 + ' no WhatsApp sem concluir: falta a senha do portal');
    const depois = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    verdade('o "5" depois não vira nota (não houve pergunta): é o menu de novo', sock.mandadas.length > depois && ultimo() !== W.obrigadoPelaNota(5));
  }

  // ---------- 2c4. o motivo do sem concluir vai ao cliente (21/12/2026, "quero opções de recusar do porquê o atendimento não foi concluído e que seja enviado para o cliente") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, avaliacao: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    const ultimo = () => String(sock.mandadas[sock.mandadas.length - 1].text || '');
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    const p1 = doc().atendimento.protocolo;
    const tarefa = () => db._docs.get('nadsTarefasDelegadas/' + W.idDaTarefaDoProtocolo(p1)) || {};
    const antes = sock.mandadas.length;
    await Z.atenderAcao({ acao: 'encerrar', resultado: 'nao-concluido', porQue: 'documento', explicacao: '  Falta o extrato de novembro do Sicoob  ', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('encerrado sem concluir, com o motivo escolhido e a explicação', [doc().atendimento.resultado, doc().atendimento.porQue, doc().atendimento.explicacao, doc().atendimento.motivoDaEquipe], ['nao-concluido', 'documento', 'Falta o extrato de novembro do Sicoob', undefined]);
    igual('o cliente recebe o porquê e a explicação, numa mensagem só, sem a pergunta da nota', [sock.mandadas.length - antes, ultimo()],
      [1, 'Encerramos o atendimento *nº ' + p1 + '* sem concluir: *faltou documento ou informação sua*. Falta o extrato de novembro do Sicoob. Quando tiver, é só mandar *menu* para abrir um novo.']);
    verdade('e nada de enquete da nota', !sock.mandadas.slice(antes).some(m => m.poll));
    igual('a tarefa conclui com o motivo', tarefa().historico.slice(-1)[0].texto, 'Encerrou o atendimento ' + p1 + ' no WhatsApp sem concluir: Faltou documento do cliente · Falta o extrato de novembro do Sicoob');
    const depois = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    verdade('o "5" depois não vira nota: é o menu de novo', sock.mandadas.length > depois && ultimo() !== W.obrigadoPelaNota(5));
    // "Outro": a explicação é o porquê
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    const p2 = doc().atendimento.protocolo;
    await Z.atenderAcao({ acao: 'encerrar', resultado: 'nao-concluido', porQue: 'outro', explicacao: 'A Junta Comercial está em greve', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('"Outro": o cliente lê a explicação como o porquê', [p2 !== p1, ultimo()], [true, 'Encerramos o atendimento *nº ' + p2 + '* sem concluir. A Junta Comercial está em greve. Se precisar, é só mandar *menu* para abrir um novo.']);
  }

  // ---------- 2c5. a transferência do desenho aprovado (21/12/2026): dona, mesmo setor, Ciente, Devolver e o prazo de aceite ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u3', { nome: 'Felipe', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u5', { nome: 'Ana', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
    db._docs.set('usuarios/u7', { nome: 'Carla', departamento: 'contabil', roles: ['staff', 'contabil'], nivel: 'diretor' });
    const celular = [];
    Z.prepararAvisosParaOTeste({ enviarPara: async (uids, titulo, corpo) => { celular.push({ uids, titulo, corpo }); return 1; } });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    const at = () => W.lerAtendimento(doc().atendimento);
    let erro = '';
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    const p1 = at().protocolo, ultima = () => String(sock.mandadas[sock.mandadas.length - 1].text);
    const umaDe = (frases, de, para) => frases.some(f => ultima() === f.replace('{de}', '*' + de + '*').replace('{para}', para)), doRepasse = [...W.FRASES_DO_REPASSE, ...W.FRASES_DO_REPASSE_DEPOIS], deAssunto = [...W.FRASES_DO_REPASSE_DE_ASSUNTO, ...W.FRASES_DO_REPASSE_DEPOIS];
    // 23/12/2026, o Vitor: antes de aceitar, para todos do mesmo setor (menos quem passa) ou para um colega, que precisa aceitar; a Sona tranquiliza o cliente
    await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', nota: 'Quem puder.', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('para todos do setor: menos quem passou, sem dono', [at().responsaveis, at().aceitoPor], [['u3', 'u7'], undefined]);
    verdade('e o cliente sabe que a equipe foi chamada: ' + ultima(), umaDe(doRepasse, 'Vitor', 'a equipe'));
    await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', pessoa: 'u1', nota: 'É seu.', conversa: id, criadoPor: 'Felipe', criadoPorUid: 'u3' });
    igual('para o colega: ele recebe o pedido e ainda precisa aceitar', [at().responsaveis, at().aceitoPor, at().passos.slice(-1)[0].fila], [['u1'], undefined, true]);
    verdade('e o cliente sabe quem vem: ' + ultima(), umaDe(doRepasse, 'x', '*Vitor*'));
    await Z.atenderAcao({ acao: 'aceitar', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    // aceito: para o mesmo setor, não (nem um colega, nem todos), e nada muda nem vai ao cliente
    let antes = sock.mandadas.length;
    for (const pessoa of ['u3', '']) {
      erro = '';
      try { await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', ...(pessoa ? { pessoa } : {}), nota: 'Vê aí.', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' }); } catch (e) { erro = e.message; }
      igual('depois de aceito, não passa no mesmo setor (' + (pessoa || 'todos') + ')', [erro, at().responsaveis, sock.mandadas.length - antes], [W.NAO_PODE_REPASSAR, ['u1'], 0]);
    }
    // para uma pessoa de outro setor: ela já é a dona, e o cliente sabe quem vem
    await Z.atenderAcao({ acao: 'transferir', setor: 'fiscal', pessoa: 'u5', nota: 'Falta conferir o DRE.', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    verdade('outro setor: o cliente sabe quem cuida do assunto: ' + ultima(), umaDe(deAssunto, 'Vitor', '*Ana*'));
    antes = sock.mandadas.length;
    igual('com a pessoa: ela já é a dona, com a nota presa no alto', [at().aceitoPor.uid, at().responsaveis, at().passagem.nota], ['u5', ['u5'], 'Falta conferir o DRE.']);
    verdade('e é avisada no celular, com a nota', celular.some(c => c.uids.includes('u5') && c.corpo.includes('Falta conferir o DRE.')));
    await Z.atenderAcao({ acao: 'aceitar', conversa: id, criadoPor: 'Ana', criadoPorUid: 'u5' });
    igual('o Ciente: a nota sai do alto, fica nos passos, nada ao cliente', [at().passagem, at().passos.slice(-1)[0].nota, sock.mandadas.length - antes], [undefined, 'Falta conferir o DRE.', 0]);
    // o Devolver: só quem recebeu (ou alguém do setor), com o motivo
    try { await Z.atenderAcao({ acao: 'devolver', conversa: id, criadoPor: 'Ana', criadoPorUid: 'u5' }); } catch (e) { erro = e.message; }
    igual('devolver sem motivo: recusa', erro, 'escreva o motivo da devolução');
    await Z.atenderAcao({ acao: 'devolver', motivo: 'O DRE é com o Vitor.', conversa: id, criadoPor: 'Ana', criadoPorUid: 'u5' });
    igual('devolvido a quem transferiu, dono de novo, sem mensagem ao cliente', [at().setor, at().responsaveis, at().aceitoPor.uid, at().passagem.nota, sock.mandadas.length - antes], ['contabil', ['u1'], 'u1', 'O DRE é com o Vitor.', 0]);
    verdade('quem transferiu é avisado', celular.some(c => c.uids.includes('u1') && c.corpo.includes('O DRE é com o Vitor.')));
    erro = '';
    try { await Z.atenderAcao({ acao: 'devolver', motivo: 'de novo', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' }); } catch (e) { erro = e.message; }
    igual('já devolvido: não devolve de novo', erro, 'este atendimento não tem transferência para devolver');
    // para a fila do Fiscal: o cliente sabe do setor novo; ninguém aceita
    await Z.atenderAcao({ acao: 'transferir', setor: 'fiscal', nota: 'É a certidão negativa.', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('a fila do Fiscal, sem dono, com o mesmo protocolo', [at().setor, at().responsaveis, at().aceitoPor, at().protocolo], ['fiscal', ['u5'], undefined, p1]);
    verdade('e o cliente sabe, sem o setor: ' + ultima(), umaDe(deAssunto, 'Vitor', 'outra pessoa da equipe'));
    antes = sock.mandadas.length;
    // 30 min de expediente sem aceite: sem Diretor no Fiscal, os admins; o passo marca para não repetir
    const umaSemana = 7 * 86400000, t1 = Date.now() + umaSemana;
    await Z.rodarEncerramentos(t1);
    igual('o prazo venceu: cobrado', [at().passos.slice(-1)[0].tipo, at().responsaveis], ['cobrado', ['u5']]);
    const cobrados = at().passos.length;
    await Z.rodarEncerramentos(t1 + 60000);
    igual('não cobra de novo no minuto seguinte', at().passos.length, cobrados);
    await Z.rodarEncerramentos(t1 + umaSemana);
    igual('mais 30 min de expediente: volta para quem transferiu, sem mensagem ao cliente', [at().setor, at().responsaveis, at().aceitoPor.uid, at().passos.slice(-1)[0].tipo, sock.mandadas.length - antes], ['contabil', ['u1'], 'u1', 'devolvido', 0]);
    verdade('e quem transferiu é avisado', celular.some(c => c.uids.includes('u1') && c.corpo.includes('voltou para você')));
    // no Contábil há Diretor (a Carla): ela é a avisada
    await Z.atenderAcao({ acao: 'transferir', setor: 'fiscal', pessoa: 'u5', nota: 'É a certidão.', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', nota: 'Voltou ao balanço.', conversa: id, criadoPor: 'Ana', criadoPorUid: 'u5' });
    await Z.rodarEncerramentos(Date.now() + umaSemana);
    verdade('cobrado: a Diretora do setor é avisada', at().passos.slice(-1)[0].tipo === 'cobrado' && celular.some(c => c.uids.includes('u7') && c.corpo.includes('aceitou em 30 min')));
  }

  // ---------- 2c4. o atendimento frequente (21/12/2026, "vai ser ruim manter isso com um monte de protocolos") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, avaliacao: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u3', { nome: 'Felipe', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    const p1 = doc().atendimento.protocolo;
    let antes = sock.mandadas.length;
    await Z.atenderAcao({ acao: 'frequente', ligar: true, setor: 'contabil', pessoa: 'u3', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    igual('ligado: a marca na conversa, e o protocolo aberto se encerra sem mensagem ao cliente', [doc().frequente.setor, doc().frequente.pessoa, doc().atendimento.status, sock.mandadas.length - antes], ['contabil', 'u3', 'encerrado', 0]);
    // o menu de 30 min já passou: o cliente volta a escrever
    const deVerdade = Date.now;
    let mais = 31 * 60000;
    Date.now = () => deVerdade() + mais;
    try {
    antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'Bom dia, segue a dúvida do balancete'));
    await new Promise(k => setTimeout(k, 30));
    igual('o robô não responde nem abre protocolo; a conversa fica com a pessoa da marca', [sock.mandadas.length - antes, doc().atendimento.protocolo, doc().atendimento.status, doc().esperaDe], [0, p1, 'encerrado', ['u3']]);
    igual('a mensagem ficou guardada (a marca não se perde ao gravar)', [doc().mensagens.slice(-1)[0].texto, !!doc().frequente], ['Bom dia, segue a dúvida do balancete', true]);
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    igual('um número solto não é opção do menu', sock.mandadas.length - antes, 0);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    verdade('pediu o menu: o menu vem', sock.mandadas.length - antes === 1 && /Falar sobre balancete/.test(String(sock.mandadas[sock.mandadas.length - 1].text)));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    igual('e falar com o setor não abre protocolo novo', [doc().atendimento.protocolo, doc().atendimento.status], [p1, 'encerrado']);
    verdade('o cliente recebe o aviso de antes, sem número', !/atendimento \*nº/.test(String(sock.mandadas[sock.mandadas.length - 1].text)));
    igual('nada se encerra sozinho', await Z.rodarEncerramentos(Date.now() + W.ENCERRA_SEM_RESPOSTA_MS + 60000), 0);
    await Z.atenderAcao({ acao: 'frequente', ligar: false, conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    mais = 62 * 60000;
    igual('desligado: a marca sai', doc().frequente, null);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '5'));
    verdade('e o protocolo volta a abrir', doc().atendimento.protocolo !== p1 && doc().atendimento.status === 'aberto');
    } finally { Date.now = deVerdade; }
  }

  // ---------- 2d. o Claude diz o setor do assunto (10/12/2026, "ta chamando sempre a mesma pessoa") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, conversas: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u8', { nome: 'Beto', departamento: 'dp', roles: ['staff', 'dp'] });
    db._docs.set('usuarios/u9', { nome: 'Savio', departamento: 'dp', roles: ['staff', 'dp'] });
    const doc = () => db._docs.get('solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE)) || {};
    // o Claude do PC com as instruções de antes não diz o setor: o assunto diz
    saidaDoClaude = () => '{"resposta": "Não encontrei.", "documentos": [], "equipe": ["folha de novembro"], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'a folha de novembro veio errada'));
    igual('o assunto do DP vai para o DP, não para o Contábil', [doc().atendimento.setor, doc().atendimento.responsaveis], ['dp', ['u9']]);
    verdade('e o cliente lê com quem ficou', /com o \*DP\*\. Savio vai te responder/.test(String(sock.mandadas[sock.mandadas.length - 1].text)));
    saidaDoClaude = () => '{"resposta": "Não encontrei.", "documentos": [], "equipe": ["aquilo"], "setor": "", "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'e aquilo que eu pedi?'));
    igual('sem saber o setor, o aberto fica com quem está', [doc().atendimento.setor, doc().atendimento.responsaveis], ['dp', ['u9']]);
    const perguntas = perguntasAoClaude.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero falar com o Vitor'));
    igual('pelo nome, nem pergunta ao Claude', [doc().atendimento.responsaveis, perguntasAoClaude.length - perguntas], [['u1'], 0]);
  }

  // ---------- 3. o boleto de outro cliente não vai ----------
  {
    const { db } = cenario({ boletos: true });
    let erro = '';
    try { await Z.atenderPedido({ tipo: 'whatsapp', para: ESCRITORIO, texto: 'x', clienteId: 'c2', boleto: 'b1', origem: 'boleto' }, db.doc('solicitacoesEmail/x'), null); } catch (e) { erro = e.message; }
    igual('boleto de outro cliente: recusa', erro, 'o boleto não é do cliente do pedido');
  }

  // ---------- 3b. o pedido que chega com o robô religando espera a conexão (28/12/2026) ----------
  {
    const { db, sock } = cenario({ liberado: true });
    const p = { tipo: 'whatsapp', para: ESCRITORIO, texto: 'oi' };
    const mandar = async () => { const t = Date.now(); try { await Z.atenderPedido(p, db.doc('solicitacoesEmail/religando'), null); return ['mandou', Date.now() - t]; } catch (e) { return [e.message, Date.now() - t]; } };
    Z.gravarEstado({ situacao: 'conectando', motivo: '' });
    const indo = mandar();
    await new Promise(r => setTimeout(r, 120));
    igual('religando: nada sai antes da conexão', sock.mandadas.length, 0);
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
    igual('conectou: a mensagem sai, uma vez', [(await indo)[0], sock.mandadas.length], ['mandou', 1]);
    Z.gravarEstado({ situacao: 'conectando', motivo: '' });
    const [erro, levou] = await mandar();
    verdade('não voltou: o erro sai depois da espera', /não está conectado/.test(erro) && levou >= 300);
    // a queda continua (outra tentativa): o pedido seguinte não espera tudo de novo
    Z.gravarEstado({ situacao: 'conectando', motivo: 'a conexão caiu' });
    const [erro2, levou2] = await mandar();
    verdade('na queda longa, o pedido seguinte não segura a fila', /não está conectado/.test(erro2) && levou2 < 200);
    Z.gravarEstado({ situacao: 'desconectado', motivo: 'peça o QR code de novo' });
    const [erro3, levou3] = await mandar();
    verdade('desconectado: o erro sai na hora', /QR code/.test(erro3) && levou3 < 200);
    igual('e nada mais foi mandado', sock.mandadas.length, 1);
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
  }

  // ---------- 4. o Mandei com a trava aberta: só para o WhatsApp do ticket ----------
  {
    const { db, sock } = cenario({ mandei: true, liberado: true });
    const w = await Z.pedirPeloWhatsapp(db, 'mandei', { telefone: '38999991234', cliente: 'Padaria Boa', extra: { origem: 'mandei', ticket: 't1' }, mensagem: a => W.mensagemDoMandei({ cliente: 'Padaria Boa', numero: '#0003', link: 'https://l/ABC' }, a) });
    igual('liberado: vai ao cliente', [w.para, w.teste], [CLIENTE_FONE, false]);
    const [caminho, p] = pendentes(db)[0];
    await Z.atenderPedido(p, db.doc(caminho), null);
    igual('mandou ao telefone do ticket', sock.mandadas[0].para, CLIENTE_FONE);
    let erro = '';
    try { await Z.atenderPedido(Object.assign({}, p, { para: '38988887777' }), db.doc(caminho), null); } catch (e) { erro = e.message; }
    igual('outro número que não o do ticket: recusa', erro, '(38) 98888-7777 não é o telefone do cadastro deste cliente');
  }

  // ---------- 5. o autoatendimento com a trava fechada: só os números de teste, como a empresa de teste ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    await Z.receber(texto(CLIENTE_FONE, 'oi'));
    igual('trava fechada: cliente de verdade não recebe nada', sock.mandadas.length, 0);
    await Z.receber(texto(CELULAR_DO_TESTE, 'Bom dia'));
    verdade('o celular do teste recebe o menu da empresa de teste', sock.mandadas[0] && sock.mandadas[0].text.includes('atendimento de *Padaria Boa*') && sock.mandadas[0].text.includes('1️⃣ Guias do mês'));
    await Z.receber(texto(CELULAR_DO_TESTE, '1'));
    igual('1: a guia mais recente, do Drive, com a legenda', [sock.mandadas[1].fileName, sock.mandadas[1].document.toString(), sock.mandadas[1].caption],
      ['Guia Outubro 2026 - Padaria Boa.pdf', '%PDF-guia-drv1', 'Segue a guia de Padaria Boa (outubro de 2026).\n\n' + W.TEXTO_DE_MAIS_ALGUMA]);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '2'));
    igual('2: o boleto já enviado', [sock.mandadas[3].fileName, sock.mandadas[3].document.toString()], ['Boleto honorários Novembro 2026 - Padaria Boa.pdf', '%PDF-boleto']);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '3'));
    verdade('3: sem documento do DP enviado, avisa', sock.mandadas[5].text.startsWith('Não achamos os documentos do DP de Padaria Boa'));
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    igual('4: responde com o WhatsApp do escritório', sock.mandadas[7].text, W.textoDoEscritorio(Date.now()));
    const recebida = [...db._docs.values()].find(d => d.tipo === 'whatsapp-recebida');
    igual('4: o pedido para falar com o escritório fica registrado', recebida && [recebida.status, recebida.codigo, recebida.pedeEscritorio], ['recebida', '123', true]);
    const tarefa = db._docs.get('nadsTarefasDelegadas/' + W.idDaTarefaDoWhatsapp('123', Date.now()));
    igual('4: vira tarefa para o responsável do Contábil, com o próximo número', tarefa && [tarefa.numero, tarefa.responsavel.nome, tarefa.prioridade, tarefa.pessoas.includes('u1')], [42, 'Vitor', 'alta', true]);
    verdade('4: a tarefa traz as últimas mensagens', !!tarefa && tarefa.descricao.includes('Cliente: menu') && tarefa.descricao.includes('Cliente: 4') && tarefa.titulo === 'WhatsApp: Padaria Boa — pediu atendimento');
    verdade('o autoatendimento responde em até 4 s (não 20 a 60)', esperas.length > 0 && esperas.every(ms => ms <= W.RESPOSTA_MAX_MS));
    await Z.receber(texto(CELULAR_DO_TESTE, 'valeu'));
    igual('o "valeu" logo depois encerra o atendimento, uma vez (sem repetir o menu)', [sock.mandadas.length, sock.mandadas[8] && sock.mandadas[8].text], [9, W.TEXTO_DE_ATE_LOGO]);
    await Z.receber(texto(CELULAR_DO_TESTE, 'obrigado'));
    igual('o "obrigado" seguinte não recebe nada', sock.mandadas.length, 9);
    await Z.receber(chega(CELULAR_DO_TESTE, { imageMessage: { caption: 'foto' } }));
    igual('foto não puxa o menu', sock.mandadas.length, 9);
  }

  // ---------- 6. o autoatendimento liberado: a empresa pelo número do cadastro ----------
  {
    const { sock } = cenario({ autoatendimento: true, liberado: true });
    await Z.receber(texto('553899991234', 'oi'));   // o mesmo celular, sem o 9 (conta antiga)
    verdade('acha a empresa pelo telefone do cadastro, com ou sem o 9', sock.mandadas[0] && sock.mandadas[0].text.includes('atendimento de *Padaria Boa*'));
    await Z.receber(chega('', { conversation: 'oi' }, { remoteJid: '99887766@lid', remoteJidAlt: '5511911112222@s.whatsapp.net' }));
    igual('número fora do cadastro (contato novo em LID): o robô não responde', sock.mandadas.length, 1);
    await Z.receber(texto('5511911112222', 'oi de novo'));
    igual('nem na segunda mensagem', sock.mandadas.length, 1);
  }

  // ---------- 6b. um número de teste a mais (só nas chaves) com a empresa de teste ----------
  {
    const GERENTE = '5538988887777';
    const { db, sock } = cenario({ autoatendimento: true, guias: true, empresaDeTeste: '456', numerosDeTeste: ['(38) 98888-7777'] });
    db._docs.set('clientes/c2', Object.assign({}, db._docs.get('clientes/c2'), { telefone: '(38) 98888-7777' }));
    await Z.receber(texto(GERENTE, 'oi'));
    verdade('o número das chaves usa o menu, como a empresa de teste', sock.mandadas[0] && sock.mandadas[0].text.includes('atendimento de *Mercado Bom*'));
    const w = await Z.pedirPeloWhatsapp(db, 'guias', { cliente: 'Mercado Bom', clienteId: 'c2', mensagem: () => 'As guias' });
    igual('trava fechada, mas o telefone do cadastro é de teste: vai direto a ele', [w.para, w.teste], [GERENTE, true]);
    const [caminho, p] = pendentes(db)[0];
    await Z.atenderPedido(p, db.doc(caminho), null);
    igual('e o robô deixa sair', sock.mandadas[1].para, GERENTE);
  }

  // ---------- 6c. o envio do escritório segue com 20 a 60 s ----------
  {
    const { db } = cenario({});
    const p = { tipo: 'whatsapp', para: ESCRITORIO, texto: 'oi' };
    await Z.atenderPedido(p, db.doc('solicitacoesEmail/a'), null);
    await Z.atenderPedido(p, db.doc('solicitacoesEmail/b'), null);
    verdade('o segundo pedido da fila espera pelo menos 19 s (o resto é o "digitando")', esperas.filter(ms => ms >= 19000).length === 1 && esperas.filter(ms => ms > 10000).length === 1);
  }

  // ---------- 6d. o console sem as chaves da criptografia ----------
  {
    const vistos = [];
    const antes = console.info;
    console.info = (...a) => vistos.push(a[0]);
    Z.filtrarConsole();
    console.info('Closing session:', { rootKey: Buffer.from('segredo') });
    console.info('whatsapp: conectado');
    console.info = antes;
    igual('a linha com as chaves some; a outra passa', vistos, ['whatsapp: conectado']);
  }

  // ---------- 6e. o Claude do escritório entendendo o cliente (chave ia) ----------
  {
    const { sock } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'me manda o DAS de outubro'));
    igual('chave ia desligada: o Claude não é perguntado', perguntasAoClaude.length, 0);
    verdade('e o cliente recebe o menu', sock.mandadas[0] && sock.mandadas[0].text.includes('Escolha uma opção'));
  }
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    // a pasta do Drive de novembro tem a guia que ninguém enviou ainda (fiscalArquivos), além das enviadas
    const nov = W.mesesParaProcurar(Date.now())[0];
    db._docs.set('fiscalArquivos/' + nov, { clientes: { '123': { arquivos: [{ i: 'drvNov', n: '11-2026.pdf' }] } } });
    // o Claude escolhe pelo código o arquivo cujo nome é o DAS de novembro e ainda inventa um código
    saidaDoClaude = p => {
      const linha = p.split('\n').find(l => l.includes('11-2026.pdf'));
      return '{"resposta": "Segue o DAS de novembro!", "documentos": ["' + (linha ? linha.split(' | ')[0] : '') + '", "D99"], "equipe": false}';
    };
    await Z.receber(texto(CELULAR_DO_TESTE, 'me manda o DAS de novembro'));
    const pergunta = perguntasAoClaude[0] || '';
    verdade('a pergunta leva a empresa, a lista (com a pasta do Drive) e a mensagem', pergunta.includes('Empresa: Padaria Boa') && pergunta.includes('Guia DAS') && pergunta.includes('11-2026.pdf') && pergunta.includes('me manda o DAS de novembro'));
    verdade('o Claude não vê o id do Drive nem o telefone', !pergunta.includes('drvNov') && !pergunta.includes(CELULAR_DO_TESTE));
    // o leitor de mentira devolve o tamanho do PDF de mentira ('%PDF-guia-drvNov' = 16 bytes) como valor
    verdade('a guia vai com o valor e o vencimento lidos no PDF', pergunta.includes('11-2026.pdf | valor R$16,00 | vence 20/12/2026'));
    igual('o texto do Claude e só o arquivo da lista', [sock.mandadas[0] && sock.mandadas[0].text, sock.mandadas[1] && sock.mandadas[1].fileName, sock.mandadas[1] && sock.mandadas[1].document.toString(), sock.mandadas.length],
      ['Segue o DAS de novembro!', 'DAS ' + mesDoArquivo(W.mesesParaProcurar(Date.now())[0]) + ' - Padaria Boa.pdf', '%PDF-guia-drvNov', 2]);
    await Z.receber(texto(CELULAR_DO_TESTE, '2'));
    igual('o número digitado não passa pelo Claude (a conversa ficou no menu)', perguntasAoClaude.length, 1);
    igual('e é atendido (o boleto)', sock.mandadas[2] && sock.mandadas[2].fileName, 'Boleto honorários Novembro 2026 - Padaria Boa.pdf');
    // na próxima, o Claude recebe a conversa até aqui
    saidaDoClaude = () => '{"resposta": "A equipe vai verificar, tá?", "documentos": [], "equipe": true}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'o valor do DAS está errado'));
    verdade('a conversa vai junto na 2ª pergunta', (perguntasAoClaude[1] || '').includes('Cliente: me manda o DAS de novembro') && (perguntasAoClaude[1] || '').includes('Atendimento: Segue o DAS de novembro!'));
    const recebida = [...db._docs.values()].find(d => d.tipo === 'whatsapp-recebida');
    verdade('o Claude chamou a equipe: fica o pedido para o escritório', !!recebida && recebida.pedeEscritorio && /o valor do DAS/.test(recebida.ultimaResposta));
  }
  {
    const { sock } = cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = () => null;
    await Z.receber(texto(CELULAR_DO_TESTE, 'blablabla qualquer coisa'));
    verdade('o Claude calado (o PC desligado): segue o menu de sempre', sock.mandadas[0] && sock.mandadas[0].text.includes('Escolha uma opção'));
  }
  {
    // a IA cuida do atendimento (21/12/2026, a chave iaCuida): o "bom dia" vai a ela, com a linha de cuidar de tudo; o "menu" não
    const { sock } = cenario({ autoatendimento: true, ia: true, iaCuida: true, empresaDeTeste: '123' });
    saidaDoClaude = () => '{"resposta": "Bom dia! Tudo bem? Em que posso ajudar?", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'Bom dia'));
    igual('com a IA cuidando, o "bom dia" vai a ela (sem menu)', [perguntasAoClaude.length, /VOCÊ CUIDA DESTE ATENDIMENTO/.test(perguntasAoClaude[0] || ''), sock.mandadas.map(m => /Bom dia! Tudo bem/.test(m.text || ''))], [1, true, [true]]);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    verdade('o "menu" ainda mostra as opções', perguntasAoClaude.length === 1 && /Escolha uma opção|Toque numa opção/.test(sock.mandadas.slice(-1)[0].text || ''));
  }
  {
    const { sock } = cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = () => '{"resposta": "x", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'Bom dia'));
    verdade('sem a chave iaCuida, o "bom dia" mostra o menu', perguntasAoClaude.length === 0 && /Escolha uma opção/.test(sock.mandadas[0].text || ''));
  }
  {
    // o menu (sem o Claude) também acha na pasta do Drive: o mês mais novo ganha
    const { db, sock } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    const nov = W.mesesParaProcurar(Date.now())[0];
    db._docs.set('dpArquivos/' + nov, { clientes: { '123': { arquivos: [{ i: 'hol1', n: 'HOLERITE.pdf' }, { i: 'fgts1', n: 'FGTS.pdf' }] } } });
    db._docs.set('dpEnviosFora/' + nov, { clientes: { '123': { arquivos: ['fgts1'] } } });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '3'));
    igual('3: o DP da pasta, sem o que o DP tirou do envio', [sock.mandadas[1] && sock.mandadas[1].fileName, sock.mandadas.length], ['HOLERITE - ' + mesDoArquivo(W.mesesParaProcurar(Date.now())[0]) + ' - Padaria Boa.pdf', 2]);
  }

  // ---------- 6f. o lado do PC do escritório (whatsapp-claude.js) ----------
  {
    const C = require('./whatsapp-claude');
    const db = bancoFalso({ 'whatsappInterpretacoes/p1': { status: 'pendente', pergunta: 'Empresa: X\n<<<\nme manda o boleto\n>>>' } });
    db.runTransaction = async fn => fn({ get: r => r.get(), update: (r, d) => r.update(d) });
    let recebida = '';
    const opcao = await C.atender(db, db.doc('whatsappInterpretacoes/p1'), { rodar: async p => { recebida = p; return '{"opcao": 2}'; } });
    igual('o PC pergunta ao Claude e grava a opção', [opcao, db._docs.get('whatsappInterpretacoes/p1').status, db._docs.get('whatsappInterpretacoes/p1').opcao], [2, 'feito', 2]);
    verdade('o Claude recebe a pergunta da nuvem', recebida.includes('me manda o boleto'));
    igual('o mesmo pedido não é atendido duas vezes', await C.atender(db, db.doc('whatsappInterpretacoes/p1'), { rodar: async () => '{"opcao": 1}' }), null);
    const args = C.argumentos();
    igual('entender a mensagem também é com o Opus 5.6', args[args.indexOf('--model') + 1], process.env.WHATSAPP_CLAUDE_MODELO || 'claude-opus-5-6');
    verdade('o Claude roda sem nenhuma ferramenta e sem guardar sessão', args[args.indexOf('--tools') + 1] === '' && args.includes('--no-session-persistence'));
    db._docs.set('whatsappInterpretacoes/p2', { status: 'pendente', pergunta: 'x' });
    await C.atender(db, db.doc('whatsappInterpretacoes/p2'), { rodar: async () => { throw new Error('limite de uso'); } });
    igual('o Claude falhou: o pedido fica com o erro (a nuvem segue sem ele)', db._docs.get('whatsappInterpretacoes/p2').status, 'erro');
    db._docs.set('whatsappInterpretacoes/p3', { status: 'pendente', modo: 'escrever', pergunta: 'Empresa: X' });
    let modoVisto = '';
    await C.atender(db, db.doc('whatsappInterpretacoes/p3'), { rodar: async (p, modo) => { modoVisto = modo; return '{"resposta": "Oi!", "documentos": [], "equipe": false}'; } });
    igual('modo escrever: o PC devolve o texto do Claude para a nuvem conferir', [modoVisto, db._docs.get('whatsappInterpretacoes/p3').status, db._docs.get('whatsappInterpretacoes/p3').saida], ['escrever', 'feito', '{"resposta": "Oi!", "documentos": [], "equipe": false}']);
    const escrever = C.argumentos('escrever');
    igual('quem escreve ao cliente é o Opus 5.6', escrever[escrever.indexOf('--model') + 1], process.env.WHATSAPP_CLAUDE_MODELO || 'claude-opus-5-6');
    verdade('o Claude que escreve também roda sem ferramenta, com as instruções de escrever', escrever[escrever.indexOf('--tools') + 1] === '' && escrever[escrever.indexOf('--system-prompt') + 1] === W.INSTRUCOES_DO_ESCRITOR);
    // o jeito de escrever (21/12/2026): nas instruções do PC, antes do formato (o JSON continua por último)
    const prompt = escrever[escrever.indexOf('--system-prompt') + 1];
    verdade('o jeito do escritório entra antes do formato, e o JSON segue por último', prompt.includes('JEITO DE ESCREVER') && prompt.indexOf('JEITO DE ESCREVER') < prompt.lastIndexOf('Responda SÓ com uma linha de JSON') && prompt.split('\n').pop().startsWith('Responda SÓ com uma linha de JSON'));
  }

  // ---------- 6f2. as informações e os documentos novos para o Claude (certidões, pendências, honorários) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    const TOKEN = 'a'.repeat(40);
    db._docs.set('certidoes/123', { fgts: { vence: '2099-12-10', negativa: true } });
    db._docs.set('areasClientePorEmpresa/123', { token: TOKEN });
    db._docs.set('areasCliente/' + TOKEN + '/documentos/certF', { tipo: 'certidao', nome: 'Certidão FGTS.pdf', partes: 1, validoAte: '2099-12-10' });
    db._docs.set('areasCliente/' + TOKEN + '/documentos/certF~0', { base64: Buffer.from('%PDF-certidao').toString('base64'), n: 0 });
    db._docs.set('financeiroHonorarios/h1', Object.assign({}, db._docs.get('financeiroHonorarios/h1'), { boletosEfi: { '2026-11': { status: 'emitido', valor: 850, vencimento: '2026-12-10', link: 'https://efi/2via' } } }));
    db._docs.set('documentosMensal/c1_' + W.mesesParaProcurar(Date.now(), 2)[1], { comprovante: true });
    saidaDoClaude = p => {
      const linha = p.split('\n').find(l => l.includes('Certidão FGTS.pdf'));
      return '{"resposta": "Segue a sua certidão do FGTS.", "documentos": ["' + (linha ? linha.split(' | ')[0] : '') + '"], "equipe": false}';
    };
    await Z.receber(texto(CELULAR_DO_TESTE, 'me manda a cnd do fgts'));
    const pergunta = perguntasAoClaude[0] || '';
    verdade('a pergunta leva as informações: certidão, o que falta e os honorários com a 2ª via',
      pergunta.includes('Certidão FGTS: negativa (sem pendência), válida até 10/12/2099') && pergunta.includes('ainda não mandou: Extrato Bancário; Aplicação') && pergunta.includes('2ª via: https://efi/2via'));
    igual('o Claude escolheu a certidão: vai o PDF da Área do Cliente', [sock.mandadas[1] && sock.mandadas[1].fileName, sock.mandadas[1] && sock.mandadas[1].document.toString()], ['Certidão FGTS - Padaria Boa.pdf', '%PDF-certidao']);
  }

  // ---------- 6f3. o mês que o cliente cita: o robô procura aquele mês também ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    const ano = new Date(Date.now() - 3 * 3600000).getUTCFullYear();
    db._docs.set('dpArquivos/' + ano + '-01', { clientes: { '123': { arquivos: [{ i: 'holJan', n: 'HOLERITE JANEIRO.pdf' }] } } });
    saidaDoClaude = p => {
      const linha = p.split('\n').find(l => l.includes('HOLERITE JANEIRO.pdf'));
      return '{"resposta": "Segue o holerite de janeiro.", "documentos": ["' + (linha ? linha.split(' | ')[0] : '') + '"], "equipe": false}';
    };
    await Z.receber(texto(CELULAR_DO_TESTE, 'me manda os documentos de janeiro'));
    verdade('janeiro (fora dos 3 últimos meses) entra na lista do Claude', (perguntasAoClaude[0] || '').includes('HOLERITE JANEIRO.pdf'));
    igual('e o arquivo vai, renomeado', sock.mandadas[1] && sock.mandadas[1].fileName, 'HOLERITE JANEIRO - Janeiro ' + ano + ' - Padaria Boa.pdf');
  }

  // ---------- 6f4. a guia de um mês antigo: direto no mapa da pasta do cliente ----------
  // (30/12/2026: o ano pedido pode estar na raiz ou em raiz-AAAA)
  for (const naRaiz of [true, false]) {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    const ano = new Date(Date.now() - 3 * 3600000).getUTCFullYear();
    if (!naRaiz) db._docs.set('driveIndice/raiz', { pastaNome: String(ano - 1), clientes: [] });
    db._docs.set('driveIndice/raiz' + (naRaiz ? '' : '-' + ano), { pastaNome: String(ano), clientes: [{ id: 'pastaPB', codigo: '123', nome: 'Padaria Boa' }] });
    db._docs.set('driveIndice/pastaPB', { partes: 1 });
    db._docs.set('driveIndice/pastaPB/partes/0', { itens: [
      { i: 'fis', n: 'FISCAL', p: 'pastaPB', t: 'd' },
      { i: 'sn', n: 'SIMPLES NACIONAL', p: 'fis', t: 'd' },
      { i: 'darf', n: '16. DARF', p: 'sn', t: 'd' },
      { i: 'darfJan', n: '01-' + ano + ' - DARF INSS - VALOR R$502,51 - VENCIMENTO 20-02-' + ano + '.pdf', p: 'darf', t: 'f', s: 10 },
      { i: 'outra', n: 'extrato.pdf', p: 'fis', t: 'f' },
    ] });
    saidaDoClaude = p => {
      const linha = p.split('\n').find(l => l.includes('DARF INSS'));
      return '{"resposta": "Segue o DARF do INSS de janeiro.", "documentos": ["' + (linha ? linha.split(' | ')[0] : '') + '"], "equipe": false}';
    };
    await Z.receber(texto(CELULAR_DO_TESTE, 'me manda o darf do inss de janeiro'));
    verdade('o DARF de janeiro (fora da lista curta) vem do mapa da pasta', (perguntasAoClaude[0] || '').includes('01-' + ano + ' - DARF INSS'));
    igual('e vai, renomeado, baixado do Drive pelo id do mapa', [sock.mandadas[1] && sock.mandadas[1].fileName, sock.mandadas[1] && sock.mandadas[1].document.toString()],
      // o vencimento lido no PDF (o leitor de mentira dá 20/12/2026) vale sobre o do nome
      ['DARF INSS Janeiro ' + ano + ' - venc 20-12-2026 - Padaria Boa.pdf', '%PDF-guia-darfJan']);
  }

  // ---------- 6g. os arquivos que o cliente manda (chave arquivos) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, arquivos: true, empresaDeTeste: '123' });
    await Z.receber(chega(CELULAR_DO_TESTE, { documentMessage: { fileName: 'Extrato Sicoob 10-2026.pdf', mimetype: 'application/pdf' } }, { id: 'ARQ1' }));
    const envio = [...db._docs.entries()].find(([k, v]) => k.startsWith('enviosSecretario/') && !k.includes('/partes/'));
    igual('o PDF vira um envio para o Drive, como o do formulário', envio && [envio[1].status, envio[1].nome, envio[1].codigo, envio[1].cliente, envio[1].criadoPorUid, envio[1].partes],
      ['pendente', 'Extrato Sicoob 10-2026.pdf', '123', 'Padaria Boa', 'whatsapp', 1]);
    igual('com as partes do arquivo', envio && String(db._docs.get(envio[0] + '/partes/0').dados), '%PDF-do-cliente-ARQ1');
    verdade('o cliente recebe a confirmação', sock.mandadas[0] && sock.mandadas[0].text.startsWith('Recebemos o arquivo *Extrato Sicoob 10-2026.pdf*'));
    verdade('toda mensagem com texto começa com o nome Sona', sock.mandadas.every(m => (m.text === undefined && !m.caption) || m.comNome));
    await Z.receber(chega(CELULAR_DO_TESTE, { imageMessage: { caption: 'nota' } }, { id: 'ARQ2' }));
    igual('a 2ª em seguida não recebe outra confirmação', sock.mandadas.length, 1);
    await Z.receber(chega(CLIENTE_FONE, { documentMessage: { fileName: 'x.pdf', mimetype: 'application/pdf' } }, { id: 'ARQ3' }));
    igual('trava fechada: número de cliente que não é de teste não guarda', [...db._docs.keys()].filter(k => k.startsWith('enviosSecretario/') && !k.includes('/partes/')).length, 2);
    const antes = sock.mandadas.length;
    await Z.receber(chega(ESCRITORIO, { imageMessage: { caption: 'print do sistema' } }, { id: 'ARQ9' }));
    igual('o número do escritório não é cliente: não guarda nem responde', [[...db._docs.keys()].filter(k => k.startsWith('enviosSecretario/') && !k.includes('/partes/')).length, sock.mandadas.length - antes], [2, 0]);
  }
  // ---------- 6g2. a varredura de 09/12/2026: o número de teste, a mesma mensagem duas vezes, a pessoa na conversa, a edição ----------
  {
    const { db, sock } = cenario({ arquivos: true, conversas: true, liberado: true, empresaDeTeste: '123' });
    const envios = () => [...db._docs.keys()].filter(k => k.startsWith('enviosSecretario/') && !k.includes('/partes/')).length;
    await Z.receber(chega(CELULAR_DO_TESTE, { documentMessage: { fileName: 'print.pdf', mimetype: 'application/pdf' } }, { id: 'T1' }));
    igual('com a trava aberta, o número de teste não manda arquivo para a empresa de teste', [envios(), sock.mandadas.length], [0, 0]);
    const doc = chega(CLIENTE_FONE, { documentMessage: { fileName: 'extrato.pdf', mimetype: 'application/pdf' } }, { id: 'T2' });
    await Z.receber(doc); await Z.receber(doc);
    igual('a mesma mensagem entregue duas vezes é tratada uma vez', [envios(), sock.mandadas.length], [1, 1]);
    const id = W.idDaConversa(CLIENTE_FONE);
    const antes = (db._docs.get('solicitacoesEmail/' + id).mensagens || []).length;
    await Z.receber(chega(CLIENTE_FONE, { editedMessage: { message: { protocolMessage: { type: 14 } } } }, { id: 'T3' }));
    await Z.receber(chega(CLIENTE_FONE, { pinInChatMessage: { type: 1 } }, { id: 'T4' }));
    igual('a edição e o fixar não viram mensagem nova do cliente', (db._docs.get('solicitacoesEmail/' + id).mensagens || []).length, antes);
  }
  {
    const { db, sock } = cenario({ arquivos: true, conversas: true, liberado: true });
    await Z.guardarDoCelular({ key: { remoteJid: CLIENTE_FONE + '@s.whatsapp.net', fromMe: true, id: 'EU1' }, messageTimestamp: Math.floor(Date.now() / 1000), message: { conversation: 'Oi, aqui é o Vitor' } });
    await Z.receber(chega(CLIENTE_FONE, { documentMessage: { fileName: 'nota.pdf', mimetype: 'application/pdf' } }, { id: 'T5' }));
    const envios = [...db._docs.keys()].filter(k => k.startsWith('enviosSecretario/') && !k.includes('/partes/')).length;
    igual('com uma pessoa na conversa, o arquivo vai para o Drive mas o robô não responde', [envios, sock.mandadas.length], [1, 0]);
  }
  {
    // a resposta a um Mandei: o arquivo entra no ticket
    const { db } = cenario({ mandei: true, arquivos: true, liberado: true });
    db._docs.set('ticketsLinks/LINK123', { arquivos: [], envio: { codigo: '123', competencia: '2026-11' } });
    const w = await Z.pedirPeloWhatsapp(db, 'mandei', { telefone: '38999991234', cliente: 'Padaria Boa', extra: { origem: 'mandei', ticket: 't1', link: 'LINK123' }, mensagem: () => 'o link' });
    const [caminho, p] = pendentes(db)[0];
    await Z.atenderPedido(p, db.doc(caminho), null);
    await Z.receber(chega(CLIENTE_FONE, { documentMessage: { fileName: 'balancete.pdf', mimetype: 'application/pdf' } }, { id: 'ARQ4' }));
    const envio = [...db._docs.entries()].find(([k, v]) => k.startsWith('enviosSecretario/') && !k.includes('/partes/'));
    igual('o envio é do Mandei, com o ticket', envio && [envio[1].criadoPorUid, envio[1].ticket, envio[1].nome], ['mandei', 'LINK123', 'Mandei (WhatsApp) - balancete.pdf']);
    igual('e aparece na lista do formulário', (db._docs.get('ticketsLinks/LINK123').arquivos || []).map(a => a.nome), ['balancete.pdf']);
    verdade('o pedido do Mandei foi mesmo para o cliente', !!w && w.para === CLIENTE_FONE);
  }

  // ---------- 6h. os avisos do dia (guia vencendo, certificado, boleto vencido) ----------
  {
    const { db } = cenario({ autoatendimento: true, avisoGuias: true, avisoCertificado: true, avisoBoleto: true, empresaDeTeste: '123' });
    // o leitor de mentira dá vencimento 20/12/2026: no dia 18/12, 10h de Brasília, a guia vence depois de amanhã
    const DIA = Date.parse('2026-12-18T13:00:00Z');
    db._docs.set('cofre/k1', { codigo: 123, validade: '2027-01-02' });
    db._docs.set('financeiroHonorarios/h1', Object.assign({}, db._docs.get('financeiroHonorarios/h1'), { boletosEfi: { '2026-11': { status: 'emitido', valor: 850, vencimento: '2026-12-17', link: 'https://efi/2via' } } }));
    igual('quem nunca falou com o robô não recebe aviso', await Z.rodarAvisos(DIA - 864e5), 0);
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    igual('antes das 9h não roda', await Z.rodarAvisos(Date.parse('2026-12-18T10:00:00Z')), 0);
    igual('às 10h: a guia, o certificado e o boleto vão para a fila', await Z.rodarAvisos(DIA), 3);
    const avisos = pendentes(db).map(([, p]) => p).filter(p => /^aviso/.test(p.origem));
    verdade('cada um com o seu texto, para o número que conversou', avisos.length === 3 && avisos.every(p => p.para === CELULAR_DO_TESTE) &&
      avisos.some(p => p.texto.includes('vence em 20/12/2026 (depois de amanhã)')) && avisos.some(p => p.texto.includes('(em 15 dias)')) && avisos.some(p => p.texto.includes('2ª via: https://efi/2via')));
    igual('no mesmo dia não roda de novo', await Z.rodarAvisos(DIA + 3600000), 0);
    igual('no dia seguinte, o que já foi não vai de novo (a guia agora vence amanhã: não é aviso)', await Z.rodarAvisos(DIA + 864e5), 0);
  }

  // ---------- 7a. o freio das respostas é à parte (100 por hora) ----------
  {
    const { sock } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    // 35 conversas (menu + opção 4) = 70 respostas na hora: passam, mesmo com o freio de 30 do que o escritório manda
    for (let i = 0; i < 35; i++) { await Z.receber(texto(CELULAR_DO_TESTE, 'menu')); await Z.receber(texto(CELULAR_DO_TESTE, '4')); }
    igual('as respostas a quem escreveu não param no 30', sock.mandadas.length, 70);
  }

  // ---------- 6i. o áudio do cliente (chave audio): transcrito e tratado como texto ----------
  {
    const { sock } = cenario({ autoatendimento: true, audio: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = p => (p.includes('me manda o das') ? '{"resposta": "Ouvi seu áudio: segue o DAS.", "documentos": [], "equipe": false}' : null);
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg; codecs=opus', seconds: 5 } }));
    igual('o áudio transcrito vai ao Claude como texto e o cliente recebe a resposta', sock.mandadas[0] && sock.mandadas[0].text, 'Ouvi seu áudio: segue o DAS.');
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 600 } }));
    igual('áudio de 10 minutos fica só no celular', sock.mandadas.length, 1);
  }
  {
    const { sock } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    igual('chave audio desligada: o áudio não é ouvido', sock.mandadas.length, 0);
  }
  // ---------- 6i2. o que o robô não entende marca a equipe, sem mandar nada (19/12/2026) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, audio: true, conversas: true, empresaDeTeste: '123' });
    const espera = () => [...db._docs.values()].filter(d => d.tipo === 'whatsapp-conversa').map(d => d.esperaDe);
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 600 } }));
    await new Promise(ok => setTimeout(ok, 20));
    igual('áudio longo demais: a equipe é marcada e o cliente não recebe nada', [espera(), sock.mandadas.length], [[['u1', 'u2']], 0]);
  }
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    await Z.receber(chega(CELULAR_DO_TESTE, { locationMessage: { degreesLatitude: -16.7, degreesLongitude: -43.8 } }));
    await new Promise(ok => setTimeout(ok, 20));
    igual('localização: a equipe é marcada e o cliente não recebe nada', [[...db._docs.values()].filter(d => d.tipo === 'whatsapp-conversa').map(d => d.esperaDe), sock.mandadas.length], [[['u1', 'u2']], 0]);
  }
  {
    const { sock } = cenario({ autoatendimento: true, arquivos: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = p => (p.includes('me manda a guia') ? '{"resposta": "Já te mando a guia.", "documentos": [], "equipe": false}' : null);
    await Z.receber(chega(CELULAR_DO_TESTE, { imageMessage: { caption: 'segue o comprovante, me manda a guia' } }));
    igual('a pergunta na legenda do arquivo vai ao atendimento: só a resposta, sem a confirmação do arquivo', sock.mandadas.map(m => m.text), ['Já te mando a guia.']);
  }
  {
    // 19/12/2026: com o Claude calado (o PC desligado), a confirmação do arquivo ainda sai
    const { sock } = cenario({ autoatendimento: true, arquivos: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = () => null;
    await Z.receber(chega(CELULAR_DO_TESTE, { imageMessage: { caption: 'segue o comprovante, me manda a guia' } }));
    verdade('legenda com o Claude calado: o cliente recebe só a confirmação do arquivo (sem o menu)', sock.mandadas.length === 1 && /Recebemos o arquivo/.test(sock.mandadas[0].text || ''));
  }
  {
    // 19/12/2026: "obrigado" na legenda, com o menu aberto, não manda o "Combinado!"; só a confirmação do arquivo
    const { sock } = cenario({ autoatendimento: true, arquivos: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = () => null;
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await Z.receber(texto(CELULAR_DO_TESTE, '1'));   // pediu a guia: o "obrigado" de texto agora encerraria com o "Combinado!"
    const antes = sock.mandadas.length;
    await Z.receber(chega(CELULAR_DO_TESTE, { imageMessage: { caption: 'obrigado' } }));
    const novas = sock.mandadas.slice(antes).map(m => m.text || '');
    verdade('legenda "obrigado": só a confirmação do arquivo, sem o "Combinado!"', novas.length === 1 && /Recebemos o arquivo/.test(novas[0]) && !novas.some(t => /Combinado/.test(t)));
  }

  // ---------- 6j. as conversas (chave conversas): guardadas por número e a resposta da equipe pela fila ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    await new Promise(ok => setTimeout(ok, 20));
    const c = db._docs.get('solicitacoesEmail/' + id);
    igual('a conversa guarda o cliente e o robô, em ordem (o número de teste não leva o nome da empresa de teste)', c && [c.tipo, c.status, c.empresa, c.mensagens.map(x => x.de).join(',')], ['whatsapp-conversa', 'conversa', '', 'cliente,robo,cliente,robo']);
    verdade('sem o nome NADS na conversa guardada', !!c && !c.mensagens.some(x => x.texto.startsWith('*NADS')));
    // a equipe responde pela tela: o pedido da fila, com o freio de resposta e marcado como da equipe
    const p = W.pedidoDaEquipe(W.lerConversa(id, c), 'Bom dia! Já vou verificar.', { nome: 'Vitor', email: 'v@x', uid: 'u1' });
    const ref = await db.collection('solicitacoesEmail').add(p);
    await Z.atenderPedido(p, ref, null);
    await new Promise(ok => setTimeout(ok, 20));
    const depois = db._docs.get('solicitacoesEmail/' + id);
    igual('a resposta da equipe sai pelo chip, com o nome da pessoa', [sock.mandadas[sock.mandadas.length - 1].text, sock.mandadas[sock.mandadas.length - 1].comNome], ['*Vitor*\n_Nilma Contabilidade_\n\nBom dia! Já vou verificar.', false]);
    // quem responde (08/12/2026): o 4 marcou o responsável do Contábil, e a resposta da equipe tirou a espera
    igual('o pedido espera o responsável da empresa; respondido, não espera mais', [c.esperaDe, depois.esperaDe], [['u1'], []]);
    // o arquivo da conversa (08/12/2026): a foto vai como imagem, e a conversa mostra o nome dela
    const foto = W.pedidoDaEquipe(W.lerConversa(id, c), '', { nome: 'Vitor', email: 'v@x', uid: 'u1' }, 'recibo.jpg');
    const comFoto = Object.assign({}, foto, { anexo: { nome: 'recibo.jpg', mime: 'image/jpeg', partes: 1 } });
    await Z.atenderPedido(comFoto, await db.collection('solicitacoesEmail').add(comFoto), { ler: async () => ({ nome: 'recibo.jpg', mime: 'image/jpeg', buffer: Buffer.from('foto') }), apagar: async () => {} });
    await new Promise(ok => setTimeout(ok, 20));
    igual('a foto da equipe sai como imagem', [!!sock.mandadas[sock.mandadas.length - 1].image, db._docs.get('solicitacoesEmail/' + id).mensagens.slice(-1)[0].texto], [true, '📎 recibo.jpg']);
    const antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'pode ser amanhã cedo'));
    await new Promise(ok => setTimeout(ok, 20));
    igual('com a pessoa na conversa, o robô não responde e a mensagem espera por ela', [sock.mandadas.length - antes, db._docs.get('solicitacoesEmail/' + id).esperaDe], [0, ['u1']]);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    verdade('o "menu" devolve a conversa ao robô', sock.mandadas.length > antes);
    const depoisDoMenu = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '3'));
    verdade('e o que vem depois do "menu" também é com o robô', sock.mandadas.length > depoisDoMenu);
    igual('e fica na conversa como da equipe, com quem respondeu', depois && depois.mensagens.slice(-1)[0], { de: 'equipe', texto: 'Bom dia! Já vou verificar.', em: depois.mensagens.slice(-1)[0].em, por: 'Vitor', uid: 'u1', wid: depois.mensagens.slice(-1)[0].wid, chip: depois.mensagens.slice(-1)[0].chip });   // o chip (21/12/2026): conferido no 6j0b2
  }

  // ---------- 6i9. o pedido de outra pessoa nas 4 h de quem respondeu (21/12/2026, o caso real das 08:45) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u2', { nome: 'Nilma', nivel: 'diretor', roles: ['admin', 'staff'] });
    db._docs.set('usuarios/u5', { nome: 'Ana', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
    const celular = [];
    Z.prepararAvisosParaOTeste({ enviarPara: async (uids, titulo, corpo) => { celular.push({ uids, titulo, corpo }); return 1; } });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    const at = () => W.lerAtendimento(doc().atendimento);
    const pausa = () => new Promise(ok => setTimeout(ok, 30));
    // 08:02: a Nilma escreve "oi" pelo nads; a conversa fica com ela por 4 h
    const oi = W.pedidoDaEquipe(W.conversaNova({ numero: CELULAR_DO_TESTE, empresa: 'Padaria Boa', codigo: '123' }), 'oi', { nome: 'Nilma', email: '', uid: 'u2' });
    await Z.atenderPedido(oi, await db.collection('solicitacoesEmail').add(oi), null);
    await pausa();
    let antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'bom dia, tudo bem?'));
    await pausa();
    igual('nas 4 h da Nilma, o texto comum: o robô fica quieto e espera a Nilma', [sock.mandadas.length - antes, doc().esperaDe], [0, ['u2']]);
    // 08:45: "Quero falar com vitor" tira o robô do silêncio
    antes = sock.mandadas.length;
    celular.length = 0;
    await Z.receber(texto(CELULAR_DO_TESTE, 'Quero falar com vitor'));
    await pausa();
    igual('o pedido do Vitor: o robô responde uma frase, com o nome (é a primeira dela nesta conversa), sem o menu', sock.mandadas.slice(antes).map(m => [m.text, m.comNome]), [['Certo! Já avisei *Vitor*, que te responde por aqui.', true]]);
    igual('abre o atendimento já com o Vitor, e a conversa espera por ele', [at() && at().status, at() && at().setor, at() && at().responsaveis, doc().esperaDe], ['aberto', 'contabil', ['u1'], ['u1']]);
    verdade('o Vitor é avisado no celular, com o pedido', celular.some(c => c.uids[0] === 'u1' && /O cliente pediu para falar com Vitor/.test(c.corpo)));
    antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'é sobre o balancete'));
    await pausa();
    igual('a janela passou para o Vitor: o texto seguinte fica quieto', sock.mandadas.length - antes, 0);
    // pediu de novo quem já está com ele: só a frase, sem transferir
    const passos = at().passos.length;
    antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero falar com o Vitor'));
    await pausa();
    igual('o pedido do mesmo: só confirma', [sock.mandadas.slice(antes).map(m => m.text), at().passos.length, at().responsaveis], [['Certo! Já avisei *Vitor*, que te responde por aqui.'], passos, ['u1']]);
    // só cita o nome: continua quieto
    antes = sock.mandadas.length;
    for (const t of ['obrigado vitor', 'o vitor já me mandou']) await Z.receber(texto(CELULAR_DO_TESTE, t));
    await pausa();
    igual('a frase que só cita o nome: o robô continua quieto', [sock.mandadas.length - antes, at().responsaveis], [0, ['u1']]);
    // o setor: o protocolo aberto passa para o Fiscal, com a nota de passagem
    antes = sock.mandadas.length;
    celular.length = 0;
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero o fiscal'));
    await pausa();
    igual('o pedido do setor: a frase do setor', sock.mandadas.slice(antes).map(m => m.text), ['Certo! Já avisei o *Fiscal*, alguém de lá te responde por aqui.']);
    igual('transferido para o Fiscal, com a nota de passagem e quem estava', [at().setor, at().responsaveis, at().passagem && at().passagem.nota, at().passos.slice(-1)[0].por, at().passos.slice(-1)[0].porUid, doc().esperaDe],
      ['fiscal', ['u5'], 'O cliente pediu para falar com o Fiscal', 'cliente', 'u1', ['u5']]);
    verdade('a Ana é avisada no celular', celular.some(c => c.uids[0] === 'u5' && /O cliente pediu para falar com o Fiscal/.test(c.corpo)));
    // a pessoa, com o protocolo aberto: a Nilma vira a dona
    await Z.receber(texto(CELULAR_DO_TESTE, 'pode chamar a Nilma?'));
    await pausa();
    igual('a pessoa com o protocolo aberto: transferido, ela já é a dona', [at().responsaveis, at().aceitoPor && at().aceitoPor.uid, at().passagem.nota], [['u2'], 'u2', 'O cliente pediu para falar com Nilma']);
  }

  // ---------- 6i10. o menu e a nota como enquete (21/12/2026, a chave enquetes; o voto cifrado como o WhatsApp manda) ----------
  {
    const B = await import('baileys');
    const crypto = require('crypto');
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123', enquetes: true, avaliacao: true, boletos: true });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    // o chip pelo número e pelo LID (números fictícios): o voto vem cifrado com o LID, o robô tenta os dois
    sock.user = { id: '5538900000000:7@s.whatsapp.net', lid: '99887766@lid' };
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id) || {};
    const pausa = () => new Promise(ok => setTimeout(ok, 30));
    const enquetes = () => sock.mandadas.map((m, i) => Object.assign({ wid: 'MSG' + (i + 1) }, m)).filter(m => m.poll);
    let nVoto = 0;
    // o voto como o celular do cliente manda: o hash da opção, cifrado com o segredo da enquete
    const votar = (enquete, rotulos) => {
      const voterJid = CELULAR_DO_TESTE + '@s.whatsapp.net', pollMsgId = enquete.wid, pollCreatorJid = '99887766@lid';
      const sign = Buffer.concat([Buffer.from(pollMsgId), Buffer.from(pollCreatorJid), Buffer.from(voterJid), Buffer.from('Poll Vote'), new Uint8Array([1])]);
      const chave = B.hmacSign(sign, B.hmacSign(enquete.poll.messageSecret, new Uint8Array(32), 'sha256'), 'sha256');
      const encIv = crypto.randomBytes(12);
      const claro = B.proto.Message.PollVoteMessage.encode({ selectedOptions: rotulos.map(r => crypto.createHash('sha256').update(Buffer.from(r)).digest()) }).finish();
      const encPayload = B.aesEncryptGCM(claro, chave, encIv, Buffer.from(pollMsgId + '\u0000' + voterJid));
      return chega(CELULAR_DO_TESTE, { pollUpdateMessage: { pollCreationMessageKey: { remoteJid: voterJid, fromMe: true, id: pollMsgId }, vote: { encPayload, encIv }, senderTimestampMs: Date.now() } }, { id: 'VOTO' + (++nVoto) });
    };
    sock.presencas.length = 0;
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await pausa();
    const [menu] = enquetes();
    // 21/12/2026 ("demora muito para enviar a 2ª mensagem"): a enquete sai colada no texto, sem outro intervalo nem "digitando"
    igual('a enquete vai logo depois do texto (o "digitando" é só do texto: depois do "parou", nenhum)', sock.presencas.slice(sock.presencas.indexOf('paused@' + CELULAR_DO_TESTE)).filter(x => x.startsWith('composing')).length, 0);
    verdade('o texto do menu diz da enquete, e os números continuam', sock.mandadas[0].text.includes('*Toque numa opção* na enquete abaixo 👇') && !sock.mandadas[0].text.includes('1️⃣ Guias do mês'));
    igual('logo depois, a enquete de escolha única com os rótulos do menu', menu && [menu.poll.name.endsWith('O que você precisa?') && menu.poll.name.includes('atendimento de'), menu.poll.values, menu.poll.selectableCount, sock.mandadas.length],
      [true, ['1️⃣ Guias do mês', '2️⃣ Boleto de honorários', '3️⃣ Documentos dos funcionários (folha, holerites, férias)', '4️⃣ Falar sobre notas fiscais (impostos, guias, certidões)', '5️⃣ Falar sobre balancete (balanço, extratos, contabilidade)', '6️⃣ Falar sobre funcionários (admissão, férias, rescisão)', '0️⃣ Encerrar'], 1, 2]);
    igual('na conversa do nads, a enquete do robô aparece como enquete', doc().mensagens.slice(-1)[0].especial, { tipo: 'enquete', pergunta: menu.poll.name, opcoes: menu.poll.values, varias: false });
    // o voto: vale como o 2 digitado (o boleto)
    let antes = sock.mandadas.length;
    await Z.receber(votar(menu, ['2️⃣ Boleto de honorários']));
    await pausa();
    verdade('o voto no Boleto manda o boleto, como o 2 digitado', sock.mandadas.slice(antes).some(m => m.mimetype === 'application/pdf'));
    igual('a conversa mostra o voto', doc().mensagens.filter(x => x.de === 'cliente').slice(-1)[0].texto, '📊 Votou: 2️⃣ Boleto de honorários');
    // o voto trocado (21/12/2026: "eu troquei pelo 1 e não foi"): vale como escolha nova, sem o aviso "já escolheu"
    antes = sock.mandadas.length;
    await Z.receber(votar(menu, ['5️⃣ Falar sobre balancete (balanço, extratos, contabilidade)']));
    await pausa();
    verdade('o voto trocado vale como escolha nova (nada de "já escolheu")', !sock.mandadas.slice(antes).some(m => m.text && m.text.includes('já escolheu')));
    igual('o voto no 5 abre o protocolo do Contábil', W.lerAtendimento(doc().atendimento) && W.lerAtendimento(doc().atendimento).setor, 'contabil');
    // o cliente tira o voto: nada
    antes = sock.mandadas.length;
    await Z.receber(votar(menu, []));
    await pausa();
    igual('tirou o voto: nada', sock.mandadas.length, antes);
    // um menu novo: o voto no velho não faz nada
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await pausa();
    igual('o menu de novo manda outra enquete', enquetes().length, 2);
    antes = sock.mandadas.length;
    const conversaAntes = doc().mensagens.length;
    await Z.receber(votar(menu, ['1️⃣ Guias do mês']));
    await pausa();
    igual('voto na enquete velha: nada sai e nada entra na conversa', [sock.mandadas.length, doc().mensagens.length], [antes, conversaAntes]);
    // o mesmo voto chegando de novo (a Baileys entrega outra vez) não conta duas vezes
    const novo = votar(enquetes()[1], ['1️⃣ Guias do mês']);
    await Z.receber(novo);
    await pausa();
    antes = sock.mandadas.length;
    await Z.receber(novo);
    await pausa();
    igual('o mesmo voto de novo: nada', sock.mandadas.length, antes);
    // a nota do encerramento com a enquete; o voto vale como a nota digitada
    await Z.atenderAcao({ acao: 'aceitar', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    await Z.atenderAcao({ acao: 'encerrar', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' });
    await pausa();
    const nota = enquetes().slice(-1)[0];
    igual('a pergunta da nota vem com a enquete de 5 a 1', nota && [nota.poll.name, nota.poll.values], ['Que nota você dá para o atendimento?', ['5 - Ótimo', '4 - Bom', '3 - Regular', '2 - Ruim', '1 - Péssimo']]);
    await Z.receber(votar(nota, ['4 - Bom']));
    await pausa();
    igual('o voto 4 é a nota 4', [String(sock.mandadas.slice(-1)[0].text), W.lerAtendimento(doc().atendimento).nota], [W.obrigadoPelaNota(4), 4]);
    // a chave desligada: o menu de sempre, sem enquete
    const outro = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    igual('a chave desligada: o texto de sempre, sem enquete', [outro.sock.mandadas.length, outro.sock.mandadas[0].text.includes('responda só com o número'), outro.sock.mandadas.some(m => m.poll)], [1, true, false]);
  }

  // ---------- 6j0. a conversa nova e o número com e sem o 9 (08/12/2026) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const p = W.pedidoDaEquipe(W.conversaNova({ numero: '5538999991234', empresa: 'Padaria Boa', codigo: '123' }), 'Bom dia!', { nome: 'Vitor', email: '', uid: 'u1' });
    await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null);
    await new Promise(ok => setTimeout(ok, 20));
    const id = W.idDaConversa('5538999991234');
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    igual('a conversa nova sai para o cliente do código e fica com a pessoa', [sock.mandadas.length, c() && [c().empresa, c().codigo, c().clienteId, c().pessoas]], [1, ['Padaria Boa', '123', 'c1', ['u1']]]);
    await Z.receber(texto('553899991234', 'oi, pode falar'));
    await new Promise(ok => setTimeout(ok, 20));
    igual('o cliente responde sem o 9: é a mesma conversa, com a pessoa', [sock.mandadas.length, c().esperaDe, c().mensagens.length], [1, ['u1'], 2]);
    const r = W.pedidoDaEquipe(Object.assign(W.lerConversa(id, c()), { numero: '553899991234' }), 'Tudo certo.', { nome: 'Vitor', email: '', uid: 'u1' });
    await Z.atenderPedido(r, await db.collection('solicitacoesEmail').add(r), null);
    igual('a resposta ao número sem o 9 sai (o cadastro tem com o 9)', sock.mandadas.length, 2);
    esperas = [];
    await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null);
    verdade('a conversa nova vai no ritmo dos envios (espera mais que a resposta)', esperas.some(ms => ms >= 15000));
    let erro = '';
    const outro = Object.assign({}, p, { para: '5538988887777' });
    await Z.atenderPedido(outro, await db.collection('solicitacoesEmail').add(outro), null).catch(e => { erro = e.message; });
    verdade('um número que não é do cadastro continua recusado', /não é o telefone do cadastro/.test(erro));
  }

  // ---------- 6j0b. o que sai pelo celular e as conversas antigas (08/12/2026) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CLIENTE_FONE);
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    const antes = (minutos, t, fromMe, numero) => Object.assign(chega(numero || '553899991234', { conversation: t }, { fromMe: !!fromMe }), { messageTimestamp: Math.floor(Date.now() / 1000) - minutos * 60 });
    const historico = [antes(50, 'Já vi, obrigada'), antes(60, 'Segue a guia', true), antes(40, '*Vitor · Nilma Contabilidade*\n\nPor nada!', true), antes(30, 'oi', false, '5511900001111'),
      Object.assign(antes(55, 'de grupo'), { key: { remoteJid: '123@g.us', id: 'G' } })];
    const semTrava = cenario({ conversas: true });
    await Z.trazerHistorico({ messages: historico });
    verdade('com a trava fechada também traz (nada sai)', !!semTrava.db._docs.get('solicitacoesEmail/' + id) && !semTrava.sock.mandadas.length);
    Z.prepararParaOTeste({ db, sockFalso: sock, driveFalso, chavesDoTeste: { autoatendimento: true, conversas: true, liberado: true }, pasta });
    await Z.trazerHistorico({ messages: historico });
    igual('as conversas antigas entram em ordem (com os grupos), sem esperar ninguém', [c().mensagens.map(m => [m.de, m.texto, m.por]), c().pessoas, c().espera, pendentes(db).length, [...db._docs.keys()].filter(k => k.includes('whatsapp-conversa')).length],
      [[['equipe', 'Segue a guia', 'Celular'], ['cliente', 'Já vi, obrigada', undefined], ['equipe', 'Por nada!', 'Vitor']], ['u1'], false, 0, 3]);
    await Z.trazerHistorico({ messages: historico });
    igual('trazer de novo não repete', c().mensagens.length, 3);
    const lid = Object.assign(antes(20, 'pelo lid'), { key: { remoteJid: '999@lid', id: 'L', fromMe: false } });
    await Z.trazerHistorico({ messages: [lid], lidPnMappings: [{ lid: '999@lid', pn: '553899991234@s.whatsapp.net' }] });
    igual('o contato novo (LID) é achado pelo número', c().mensagens.length, 4);
    await db.doc('solicitacoesEmail/' + id).update(W.espera(['u1']));
    await Z.guardarDoCelular(antes(0, 'Respondi pelo celular', true));
    igual('a resposta pelo celular entra na conversa e tira a espera', [c().mensagens.slice(-1)[0].texto, c().esperaDe, c().espera], ['Respondi pelo celular', [], false]);
    await Z.receber(texto('553899991234', 'e o prazo?'));
    await new Promise(ok => setTimeout(ok, 20));
    igual('o robô não se mete, e quem cuida da empresa é avisado', [sock.mandadas.length, c().esperaDe, c().espera], [0, ['u1'], true]);
  }

  // ---------- 6j0b2. a marca do chip (21/12/2026, "as conversas do outro whatsapp não apareçam aqui") ----------
  {
    const { db } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    const R = require('./whatsapp-regras');
    // chips de mentira (111 e 222), nunca um número de verdade
    Z.gravarEstado({ situacao: 'conectado', numero: '111', motivo: '' });
    const id = W.idDaConversa(CLIENTE_FONE);
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    // uma conversa gravada antes da marca (do outro número): fica no banco, e a conversa passa a ter o chip de agora também
    db._docs.set('solicitacoesEmail/' + id, W.conversaComMensagem(null, CLIENTE_FONE, { de: 'cliente', texto: 'de 11/12', em: '2026-12-11T13:00:00.000Z', chip: '222' }));
    await Z.receber(texto('553899991234', 'bom dia'));
    await new Promise(ok => setTimeout(ok, 20));
    const recebida = c().mensagens.find(m => m.texto === 'bom dia');
    igual('a mensagem recebida leva o chip conectado, e a conversa junta os chips', [recebida && recebida.chip, c().chips, c().mensagens[0].chip], ['111', ['222', '111'], '222']);
    const robo = c().mensagens.filter(m => m.de === 'robo');
    verdade('a resposta do robô também leva o chip', robo.length > 0 && robo.every(m => m.chip === '111'));
    const p = W.pedidoDaEquipe(W.lerConversa(id, c()), 'Já vejo.', { nome: 'Vitor', email: '', uid: 'u1' });
    await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null);
    await new Promise(ok => setTimeout(ok, 20));
    igual('a resposta da equipe leva o chip', c().mensagens.slice(-1)[0].chip, '111');
    // desconectado, o chip continua sabido: o histórico que chegar e o estado que vai ao banco levam o último
    Z.gravarEstado({ situacao: 'desconectado', motivo: 'caiu' });
    const antiga = Object.assign(chega('5511900002222', { conversation: 'do celular' }), { messageTimestamp: Math.floor(Date.now() / 1000) - 600 });
    await Z.trazerHistorico({ messages: [antiga] });
    const h = db._docs.get('solicitacoesEmail/' + W.idDaConversa('5511900002222'));
    igual('o histórico entra com o chip, na mensagem e na conversa', h && [h.mensagens.map(m => m.chip), h.chips], [['111'], ['111']]);
    igual('o estado ao banco guarda o último chip mesmo desconectado', [R.estadoParaOBanco({ situacao: 'desconectado', chip: '111' }, Date.now()).chip, R.estadoParaOBanco({ situacao: 'conectado', numero: '111' }, Date.now()).chip, 'chip' in R.estadoParaOBanco({ situacao: 'desconectado' }, Date.now())], ['111', '111', false]);
  }

  // ---------- 6j0c. a foto do cliente e o Baixar (08/12/2026) ----------
  {
    const { db, sock } = cenario({ conversas: true, liberado: true });
    sock.profilePictureUrl = async () => 'https://exemplo/foto.jpg';
    Z.prepararParaOTeste({ db, sockFalso: sock, driveFalso, chavesDoTeste: { conversas: true, liberado: true }, pasta, fotoFalsa: async () => Buffer.from('foto'), guardarFalso: async (nome, mime, b) => 'link:' + nome + ':' + mime + ':' + b.toString() });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u5', { nome: 'Outra', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
    const id = W.idDaConversa(CLIENTE_FONE);
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    const doc = chega('553899991234', { documentMessage: { fileName: 'extrato.pdf', mimetype: 'application/pdf', directPath: '/v/x', mediaKey: Buffer.from('chave'), fileLength: 10 } });
    await Z.receber(doc);
    await new Promise(ok => setTimeout(ok, 40));
    igual('a foto do cliente fica na conversa', c().foto, 'data:image/jpeg;base64,' + Buffer.from('foto').toString('base64'));
    await Z.receber(texto('553899991234', 'segue o extrato'));
    await new Promise(ok => setTimeout(ok, 20));
    verdade('e continua depois da próxima mensagem', /^data:image/.test(c().foto));
    igual('a mensagem guarda como buscar o arquivo', [c().mensagens[0].midia.nome, c().mensagens[0].midia.chave], ['extrato.pdf', Buffer.from('chave').toString('base64')]);
    const r = await Z.atenderArquivo({ conversa: id, mensagem: doc.key.id, criadoPorUid: 'u1' });
    igual('o Baixar devolve o link do arquivo', [r.status, r.url], ['concluido', 'link:extrato.pdf:application/pdf:%PDF-do-cliente-' + doc.key.id]);
    let erro = '';
    await Z.atenderArquivo({ conversa: id, mensagem: doc.key.id, criadoPorUid: 'u5' }).catch(e => { erro = e.message; });
    verdade('quem não está na conversa não baixa', /outra pessoa/.test(erro));
  }

  // ---------- 6j0c1. o arquivo antigo, que o WhatsApp já apagou do servidor (22/12/2026, "ele não guardou os arquivos") ----------
  {
    const { db, sock } = cenario({ conversas: true, liberado: true });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const sumiu = () => Object.assign(new Error('Failed to fetch stream from https://mmg.whatsapp.net/v/x?segredo=1'), { output: { statusCode: 410 } });
    let pedidos = 0, responde = true;
    // o servidor só tem o arquivo no endereço novo, que o celular manda
    const midia = async m => { const d = m.message.documentMessage; if (d.directPath !== '/v/novo') throw sumiu(); return Buffer.from('%PDF-de-novo'); };
    sock.updateMediaMessage = m => { pedidos++; if (!responde) return new Promise(() => {}); m.message.documentMessage.directPath = '/v/novo'; return Promise.resolve(m); };
    const linhas = [];
    Z.prepararParaOTeste({ db, sockFalso: sock, driveFalso, chavesDoTeste: { conversas: true, liberado: true }, pasta, midiaFalsa: midia, log: (...x) => linhas.push(x.join(' ')), guardarFalso: async (nome, mime, b) => 'link:' + b.toString() });
    const id = W.idDaConversa(CLIENTE_FONE);
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    const doc = chega('553899991234', { documentMessage: { fileName: 'extrato.pdf', mimetype: 'application/pdf', directPath: '/v/x', mediaKey: Buffer.from('chave'), fileLength: 10 } });
    await Z.receber(doc);
    await new Promise(ok => setTimeout(ok, 40));
    const r = await Z.atenderArquivo({ conversa: id, mensagem: doc.key.id, criadoPorUid: 'u1' });
    await new Promise(ok => setTimeout(ok, 20));
    igual('o arquivo que sumiu do servidor: o robô pede ao celular, baixa do endereço novo e guarda o endereço na conversa', [r.url, pedidos, c().mensagens[0].midia.caminho], ['link:%PDF-de-novo', 1, '/v/novo']);
    verdade('o registro não leva o endereço do arquivo, só o código', !linhas.some(l => /segredo|mmg\.whatsapp/.test(l)) && linhas.some(l => /\(410\)/.test(l)));
    await Z.atenderArquivo({ conversa: id, mensagem: doc.key.id, criadoPorUid: 'u1' });
    igual('da segunda vez baixa direto, sem pedir ao celular', pedidos, 1);
    // falha de rede não é arquivo apagado: não pede ao celular e diz para tentar de novo
    Z.prepararParaOTeste({ db, sockFalso: sock, driveFalso, chavesDoTeste: { conversas: true, liberado: true }, pasta, midiaFalsa: async () => { throw new Error('socket hang up'); }, guardarFalso: async () => 'x' });
    let erro = '';
    await Z.atenderArquivo({ conversa: id, mensagem: doc.key.id, criadoPorUid: 'u1' }).catch(e => { erro = e.message; });
    igual('falha de rede: tente de novo, sem pedir ao celular', [/tente de novo/.test(erro), pedidos], [true, 1]);
  }

  // ---------- 6j0d. quem não está no cadastro, o contato registrado e os tiques (08/12/2026) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    const DE_FORA = '5511988887777';
    const id = W.idDaConversa(DE_FORA);
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    await Z.receber(Object.assign(texto(DE_FORA, 'oi'), { pushName: 'João' }));
    await new Promise(ok => setTimeout(ok, 20));
    // 22/12/2026: a quem não tem cadastro o robô só pergunta o assunto (antes, nada)
    igual('quem não está no cadastro: só o "tudo bem?", e a conversa aparece para a equipe toda', [sock.mandadas.map(m => m.text), W.lerConversa(id, c()).empresa, c().codigo, c().esperaDe], [[SAUDACAO], 'João', '', ['u1', 'u2']]);
    const p = W.pedidoDaEquipe(W.lerConversa(id, c()), 'Oi, João!', { nome: 'Vitor', email: '', uid: 'u1' });
    await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null);
    await new Promise(ok => setTimeout(ok, 20));
    igual('a equipe responde a ele pelo nads', [sock.mandadas.length, c().mensagens.length, c().esperaDe], [2, 3, []]);
    Z.marcarEntrega({ id: 'MSG1' }, { status: 4 });
    await new Promise(ok => setTimeout(ok, 20));
    igual('o tique de lida entra na conversa', c().mensagens[1].tique, 'lida');
    let erro = '';
    const estranho = Object.assign({}, p, { para: '5511900001111' });
    await Z.atenderPedido(estranho, await db.collection('solicitacoesEmail').add(estranho), null).catch(e => { erro = e.message; });
    verdade('quem nunca escreveu e não é contato continua recusado', !!erro);
    // registrado com a empresa: vale como o telefone do cadastro
    const outro = cenario({ autoatendimento: true, conversas: true, liberado: true });
    Z.prepararParaOTeste({ db: outro.db, sockFalso: outro.sock, driveFalso, chavesDoTeste: { autoatendimento: true, conversas: true, liberado: true, equipe: true }, pasta, contatosDoTeste: [{ numero: DE_FORA, nome: 'João da Padaria', empresas: [{ codigo: '123', nome: 'Padaria Boa' }] }] });
    await Z.receber(texto(DE_FORA, 'menu'));
    await new Promise(ok => setTimeout(ok, 20));
    const k = outro.db._docs.get('solicitacoesEmail/' + id);
    igual('o contato registrado recebe o autoatendimento da empresa dele', [outro.sock.mandadas.length, /Padaria Boa/.test((outro.sock.mandadas[0] || {}).text), k.codigo, k.nome], [1, true, '123', 'João da Padaria']);
    Z.prepararParaOTeste({ db: outro.db, sockFalso: outro.sock, driveFalso, chavesDoTeste: { autoatendimento: true, conversas: true, liberado: true, equipe: true }, pasta, contatosDoTeste: [{ numero: DE_FORA, nome: 'João', empresas: [{ codigo: '123', nome: 'Padaria Boa' }, { codigo: '456', nome: 'Mercado Bom' }] }] });
    outro.db._docs.delete('solicitacoesEmail/' + id);
    await Z.receber(texto(DE_FORA, 'menu'));
    await new Promise(ok => setTimeout(ok, 20));
    const duas = W.lerConversa(id, outro.db._docs.get('solicitacoesEmail/' + id));
    igual('com duas empresas no número, o robô pergunta qual, e a conversa leva o nome da pessoa', [/Padaria Boa[^]*Mercado Bom/.test(outro.sock.mandadas[outro.sock.mandadas.length - 1].text), duas.empresa, duas.outras.map(e => e.codigo)], [true, 'João', ['456']]);
  }

  // ---------- 6j0d0. o Nadszap só dos Diretores (22/12/2026, "desativa pra quem não é diretor") ----------
  // o caso real: "Felipe vai te responder por aqui", e o Felipe não via mais a conversa
  {
    const pausa = () => new Promise(ok => setTimeout(ok, 30));
    const monta = chaves => {
      const k = cenario({ autoatendimento: true, conversas: true, liberado: true, ...chaves }, { nadszapFechado: true });
      k.db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
      const pessoa = (uid, nome, departamento, nivel) => k.db._docs.set('usuarios/' + uid, { nome, departamento, nivel, roles: ['staff', departamento].filter(Boolean) });
      pessoa('u1', 'Felipe', 'contabil', 'pleno'); pessoa('u2', 'Nilma', 'fiscal', 'dono'); pessoa('u3', 'Vitor', 'contabil', 'diretor');
      pessoa('u4', 'Savio', 'dp', 'diretor'); pessoa('u5', 'Heverton', 'fiscal', 'senior'); pessoa('u6', 'Gustavo.S', '', 'diretor');
      k.db._docs.set('cadastro/k1', { codigo: 123, responsaveis: { contabil: 'Felipe', fiscal: 'Heverton' } });
      return k;
    };
    {
      const { db, sock } = monta();
      const doc = () => db._docs.get('solicitacoesEmail/' + W.idDaConversa(CLIENTE_FONE));
      const at = () => W.lerAtendimento(doc().atendimento);
      await Z.receber(texto(CLIENTE_FONE, 'quero falar com o contábil'));
      await pausa();
      igual('o responsável da empresa não vê o Nadszap: o protocolo abre com o Diretor do setor', [at().setor, at().responsaveis, doc().esperaDe], ['contabil', ['u3'], ['u3']]);
      verdade('o cliente lê o nome de quem vai mesmo responder', /Vitor/.test(sock.mandadas.slice(-1)[0].text) && !sock.mandadas.some(x => /Felipe/.test(x.text)));
      // o protocolo que já estava com quem não vê (aberto antes de fechar): o texto novo passa para quem vê
      db._docs.set('solicitacoesEmail/' + W.idDaConversa(CLIENTE_FONE), { ...doc(), esperaDe: ['u1'], atendimento: { ...doc().atendimento, responsaveis: ['u1'] } });
      await Z.receber(texto(CLIENTE_FONE, 'e aí, alguma novidade?'));
      await pausa();
      igual('a conversa parada em quem não vê passa para quem vê', doc().esperaDe, ['u3']);
    }
    {
      const { db, sock } = monta();
      db._docs.set('usuarios/u7', { nome: 'Bianca', departamento: 'dp', nivel: 'junior', roles: ['staff', 'dp'] });
      const doc = () => db._docs.get('solicitacoesEmail/' + W.idDaConversa(CLIENTE_FONE));
      const oi = W.pedidoDaEquipe(W.conversaNova({ numero: CLIENTE_FONE, empresa: 'Padaria Boa', codigo: '123' }), 'oi', { nome: 'Vitor', email: '', uid: 'u3' });
      await Z.atenderPedido(oi, await db.collection('solicitacoesEmail').add(oi), null);
      await pausa();
      const antes = sock.mandadas.length;
      await Z.receber(texto(CLIENTE_FONE, 'quero falar com a Bianca'));
      await pausa();
      const a = W.lerAtendimento(doc().atendimento);
      igual('pediu pelo nome quem não vê: vai para o setor dele, sem prometer o nome', [sock.mandadas.slice(antes).map(x => x.text), a.setor, a.responsaveis, doc().esperaDe],
        [['Certo! Já avisei o *DP*, alguém de lá te responde por aqui.'], 'dp', ['u4'], ['u4']]);
    }
    // 28/12/2026 (o dono): o Fiscal também atende. Com empresa, o responsável fiscal dela; sem empresa, o Fiscal inteiro
    {
      const { db } = monta();
      const doc = n => db._docs.get('solicitacoesEmail/' + W.idDaConversa(n)), at = n => W.lerAtendimento(doc(n).atendimento);
      await Z.receber(texto(CLIENTE_FONE, 'quero falar com o fiscal')); await pausa();
      igual('com empresa: o responsável fiscal dela, e só ele', [at(CLIENTE_FONE).setor, at(CLIENTE_FONE).responsaveis, doc(CLIENTE_FONE).esperaDe], ['fiscal', ['u5'], ['u5']]);
      const SEM = '5511977776666';
      await Z.receber(texto(SEM, 'oi')); await pausa();
      await Z.receber(texto(SEM, 'quero todas as guias do mês')); await pausa(); await pausa();
      igual('sem empresa, a guia: o Fiscal inteiro, e mais ninguém', [at(SEM).setor, at(SEM).responsaveis.slice().sort(), doc(SEM).esperaDe.slice().sort(), at(SEM).pedido], ['fiscal', ['u2', 'u5'], ['u2', 'u5'], ['Quer todas as guias do mês']]);
      let erro = '';
      try { await Z.atenderAcao({ acao: 'aceitar', conversa: W.idDaConversa(SEM), criadoPor: 'Felipe', criadoPorUid: 'u1' }); } catch (e) { erro = e.message; }
      verdade('quem não é do Fiscal não aceita', /outra pessoa/.test(erro) && !at(SEM).aceitoPor);
      await Z.atenderAcao({ acao: 'aceitar', conversa: W.idDaConversa(SEM), criadoPor: 'Heverton', criadoPorUid: 'u5' }); await pausa();
      igual('o primeiro do Fiscal que aceita fica com ele', [at(SEM).aceitoPor && at(SEM).aceitoPor.uid, at(SEM).responsaveis], ['u5', ['u5']]);
    }
    // "a sona é somente para diretores, donos" (23/12/2026): chamar o setor inteiro nunca avisa quem não é Diretor nem Dono
    {
      const { db } = monta();
      const id = W.idDaConversa(CLIENTE_FONE), at = () => W.lerAtendimento(db._docs.get('solicitacoesEmail/' + id).atendimento);
      const DIRETORES = ['u2', 'u3', 'u4', 'u6'], soDiretores = () => [at().responsaveis, db._docs.get('solicitacoesEmail/' + id).pessoas, db._docs.get('solicitacoesEmail/' + id).esperaDe].flat().every(u => DIRETORES.includes(u));
      await Z.receber(texto(CLIENTE_FONE, 'quero falar com o contábil')); await pausa();
      const uids = await Z.chamarOSetorTodo(id, CLIENTE_FONE, at(), 'O cliente ficou trocando as opções'); await pausa();
      igual('o Diretor do setor já estava: chamam os outros Diretores, nunca o Felipe', [uids.slice().sort(), soDiretores()], [DIRETORES, true]);
      igual('todos os Diretores já chamados: mais ninguém', await Z.chamarOSetorTodo(id, CLIENTE_FONE, at(), 'De novo'), null);
      let erro = '';
      try { await Z.atenderAcao({ acao: 'transferir', setor: 'contabil', pessoa: 'u1', nota: 'é dele', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u3' }); } catch (e) { erro = e.message; }
      verdade('transferir para quem não abre a Sona: recusa', /dos Diretores e do Fiscal/.test(erro) && soDiretores());
      await Z.atenderAcao({ acao: 'transferir', setor: 'fiscal', nota: 'é nota', conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u3' }); await pausa();
      igual('todos do Fiscal: o setor inteiro (28/12/2026)', [at().setor, at().responsaveis], ['fiscal', ['u2', 'u5']]);
    }
    const ANO = new Date().getFullYear();
    for (const [caso, frase, resposta, quem] of [
      ['pelo nome', 'Queria falar com o Felipe', 'Se perguntarem o número do seu atendimento, é *' + ANO + '-000001*.', ['u3']],
      ['pelo nome de quem vê', 'Queria falar com o Savio', 'Se perguntarem o número do seu atendimento, é *' + ANO + '-000001*.', ['u4']],
      // 23/12/2026 (o Vitor): a enquete lista só quem abre a Sona (desde 28/12/2026, também o Fiscal)
      ['pelo assunto', 'é sobre uma nota fiscal', 'a pergunta da pessoa\n\n• Heverton\n• Nilma\n• Sem preferência\n• Selecionei errado 😢', ['u2', 'u5']],
      ['sem assunto', 'oi', SAUDACAO, ['u2', 'u3', 'u4', 'u6']],
    ]) {
      const { db, sock } = monta();
      await Z.receber(texto('5511977776666', frase));
      await pausa();
      const c = db._docs.get('solicitacoesEmail/' + W.idDaConversa('5511977776666'));
      igual('sem cadastro, ' + caso + ': só quem vê o Nadszap recebe', [sock.mandadas.slice(-1)[0].text.replace(new RegExp('^(' + W.PERGUNTAS_DA_PESSOA.map(q => q.replace('?', '\\?')).join('|') + ')'), 'a pergunta da pessoa'), c.esperaDe.slice().sort()], [resposta, quem]);
    }
  }

  // ---------- 6j0d1. sem cadastro: "qual assunto você gostaria de tratar?" (22/12/2026) ----------
  // o caso real: o celular de teste, sem empresa e com a trava aberta, escreveu "Tinha me pedido alguns extratos" e a IA
  // respondeu com os documentos que faltavam da empresa de teste
  {
    const pronto = () => new Promise(ok => setTimeout(ok, 20));
    const monta = () => {
      const k = cenario({ autoatendimento: true, conversas: true, liberado: true, ia: true, iaCuida: true, empresaDeTeste: '123' });
      k.db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
      k.db._docs.set('usuarios/u5', { nome: 'Ana', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
      k.db._docs.set('usuarios/u6', { nome: 'Bia', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
      return k;
    };
    const DE_FORA = '5511977776666';
    // o agradecimento é sorteado: diz só se é um deles, com o nome certo
    const OBRIGADA = nome => 'o agradecimento com ' + nome;
    const textos = sock => sock.mandadas.map(m => { const f = String(m.text || ''); const n = (/\*[^*]+\*|a equipe/.exec(f) || [''])[0]; return n && W.FRASES_DO_AGRADECIMENTO.concat(W.FRASES_DO_AGRADECIMENTO_DEPOIS).some(x => x.replace('{nome}', n) === f) ? OBRIGADA(n) : m.text; });
    const id = W.idDaConversa(DE_FORA);
    {
      const { db, sock } = monta();
      saidaDoClaude = () => JSON.stringify({ resposta: 'De novembro ainda faltam o extrato bancário e o comprovante.', arquivos: [] });
      await Z.receber(texto(CELULAR_DO_TESTE, 'Tinha me pedido alguns extratos'));
      await pronto();
      igual('o celular de teste sem cadastro, com a trava aberta, não cai na empresa de teste: a IA nem é chamada, só a equipe é avisada',
        [perguntasAoClaude.length, textos(sock)], [0, [SAUDACAO, OBRIGADA('*Vitor*')]]);
      void db;
    }
    {
      const { db, sock } = monta();
      const c = () => db._docs.get('solicitacoesEmail/' + id);
      await Z.receber(texto(DE_FORA, 'boa tarde, tudo bem?'));
      await pronto();
      await Z.receber(texto(DE_FORA, 'é com a Ana do fiscal'));
      await pronto();
      igual('a resposta com o nome: a conversa passa para a pessoa, que é avisada ao cliente', [textos(sock), c().esperaDe], [[SAUDACAO, OBRIGADA('*Ana*')], ['u5']]);
      await Z.receber(texto(DE_FORA, 'é sobre a nota de dezembro'));
      await pronto();
      igual('daí em diante o robô fica quieto, e a conversa segue com ela', [sock.mandadas.length, c().esperaDe, perguntasAoClaude.length], [2, ['u5'], 0]);
    }
    {
      const { db, sock } = monta();
      const c = () => db._docs.get('solicitacoesEmail/' + id);
      await Z.receber(texto(DE_FORA, 'boa tarde'));
      await pronto();
      await Z.receber(texto(DE_FORA, 'é sobre uma nota fiscal'));
      await pronto();
      igual('a resposta com o assunto: pergunta com quem quer falar, e o setor já espera', [textos(sock).slice(1).map(f => f.replace(new RegExp('^(' + W.PERGUNTAS_DA_PESSOA.map(q => q.replace('?', '\\?')).join('|') + ')'), 'a pergunta da pessoa')), c().esperaDe.slice().sort()], [['Claro! 😊', 'a pergunta da pessoa\n\n• Ana\n• Bia\n• Sem preferência\n• Selecionei errado 😢'], ['u5', 'u6']]);
      await Z.receber(texto(DE_FORA, 'Bia'));
      await pronto();
      igual('sem a enquete, o nome escrito também vale', [textos(sock).slice(3), c().esperaDe], [[OBRIGADA('*Bia*')], ['u6']]);
    }
    {
      const { db, sock } = monta();
      const c = () => db._docs.get('solicitacoesEmail/' + id);
      await Z.receber(texto(DE_FORA, 'oi'));
      await pronto();
      await Z.receber(texto(DE_FORA, 'não sei explicar direito'));
      await pronto();
      await Z.receber(texto(DE_FORA, 'alguém?'));
      await pronto();
      igual('sem assunto que o robô conheça: ela pede uma vez para contar de novo (23/12/2026), e a conversa segue com a equipe toda', [textos(sock).map(f => (W.FRASES_DO_QUE_ELE_CONTOU.includes(f) ? W.FRASES_DO_QUE_ELE_CONTOU[0] : f.replace('Desculpa, não entendi direitinho', 'Desculpa, me perdi um pouquinho'))), c().esperaDe], [[SAUDACAO, W.FRASES_DO_QUE_ELE_CONTOU[0], W.PERGUNTA_A_QUEM_NAO_TEM_CADASTRO, 'Desculpa, me perdi um pouquinho', 'Pode me contar com outras palavras o que você precisa?'], ['u1', 'u2', 'u5', 'u6']]);
    }
    {
      const { db, sock } = monta();
      const c = () => db._docs.get('solicitacoesEmail/' + id);
      await Z.receber(texto(DE_FORA, 'Queria falar com o Vitor'));
      await pronto();
      igual('quem já chega pedindo a pessoa não recebe a pergunta', [textos(sock), c().esperaDe], [[SAUDACAO, OBRIGADA('*Vitor*')], ['u1']]);
    }
    {
      const { sock } = monta();
      await Z.receber(texto(DE_FORA, 'obrigado'));
      await pronto();
      igual('o "obrigado" solto de quem não tem cadastro não puxa a pergunta', sock.mandadas.length, 0);
    }
    {
      // zerar o número de teste (22/12/2026): depois da resposta da equipe o robô fica quieto; zerado, recomeça como novo
      const { db, sock } = monta();
      const c = () => db._docs.get('solicitacoesEmail/' + id);
      await Z.receber(texto(DE_FORA, 'Queria falar com o Vitor'));
      await pronto();
      await Z.receber(texto(DE_FORA, 'oi'));
      await pronto();
      const antes = sock.mandadas.length;
      const pedido = { numero: DE_FORA, em: '2026-12-22T20:00:00.000Z' };
      const vez = [await Z.zerarONumero(pedido), await Z.zerarONumero(pedido), await Z.zerarONumero({ numero: '99', em: '2027' }), await Z.zerarONumero(null)];
      igual('zerar: calado, uma vez por pedido, e ninguém mais espera', [vez, sock.mandadas.length, c().esperaDe], [[true, false, false, false], antes, []]);
      await Z.receber(texto(DE_FORA, 'oi'));
      await pronto();
      igual('zerado, o "oi" recebe a pergunta de novo, e as mensagens de antes continuam na conversa', [antes, sock.mandadas[sock.mandadas.length - 1].text, c().mensagens.length > 3], [2, SAUDACAO, true]);
      // o Reiniciar da conversa (só o número de teste do Vitor): some tudo; a de cliente é recusada
      let recusou = '';
      const pcs = require('../packages/core/src/robos/robosDePc.json'), dono = pcs.find(x => x.maquina === 'pc-vitor').uid;
      await Z.atenderAcao({ acao: 'zerar', conversa: id, criadoPorUid: dono }).catch(e => { recusou = e.message; });
      igual('reiniciar: a conversa de um cliente não se apaga', [recusou, !!c()], ['só a conversa do número de teste reinicia', true]);
      const idV = W.idDaConversa(W.NUMERO_QUE_REINICIA), v = () => db._docs.get('solicitacoesEmail/' + idV);
      await Z.receber(texto(W.NUMERO_QUE_REINICIA, 'é sobre uma guia'));
      await pronto();
      const tinha = v().mensagens.length;
      await Z.atenderAcao({ acao: 'zerar', conversa: idV, criadoPorUid: pcs.find(x => x.uid !== dono).uid }).catch(e => { recusou = e.message; });
      igual('reiniciar: outra pessoa da equipe não apaga', [recusou, !!v()], ['só o dono do teste reinicia', true]);
      // a conversa foi para o Fiscal: o dono reinicia mesmo sem ela na lista dele
      await Z.atenderAcao({ acao: 'zerar', conversa: idV, criadoPorUid: dono });
      igual('reiniciar: a conversa de teste some do nads', [tinha > 1, v()], [true, undefined]);
      await Z.receber(texto(W.NUMERO_QUE_REINICIA, 'oi'));
      await pronto();
      igual('e o próximo "oi" é como o primeiro', v().mensagens.map(m => semSorteio(m.texto)), ['oi', SAUDACAO]);
      // 23/12/2026: o número de teste das chaves (no banco) reinicia para quem tem robô de PC; o contato salvo sem empresa
      // recebe a pergunta e é encaminhado, como quem não tem cadastro
      {
        const M = '553877665544', idM = W.idDaConversa(M), outroPc = pcs.find(x => x.uid !== dono).uid;
        const k = monta();
        Z.prepararParaOTeste({ db: k.db, sockFalso: k.sock, driveFalso, chavesDoTeste: { autoatendimento: true, conversas: true, liberado: true, equipe: true, numerosDeTeste: [M] }, pasta, contatosDoTeste: [{ numero: M, nome: 'Gustavo Santos', empresas: [] }] });
        const m = () => k.db._docs.get('solicitacoesEmail/' + idM);
        await Z.receber(texto(M, 'oi'));
        await pronto();
        igual('o contato salvo sem empresa: a Sona pergunta o assunto', k.sock.mandadas.map(x => x.text), [SAUDACAO]);
        await Z.receber(texto(M, 'é sobre uma guia'));
        await pronto();
        igual('e encaminha para o setor do assunto', [k.sock.mandadas.length, m().esperaDe.slice().sort()], [3, ['u5', 'u6']]);
        let nao = '';
        await Z.atenderAcao({ acao: 'zerar', conversa: idM, criadoPorUid: 'u5' }).catch(e => { nao = e.message; });
        igual('reiniciar o número de teste das chaves: quem não tem robô de PC não apaga', [nao, !!m()], ['só o dono do teste reinicia', true]);
        await Z.atenderAcao({ acao: 'zerar', conversa: idM, criadoPorUid: outroPc });
        igual('quem tem robô de PC reinicia: a conversa some', m(), undefined);
        const antes = k.sock.mandadas.length;
        await Z.receber(texto(M, 'oi'));
        await pronto();
        igual('e o "oi" seguinte é como o primeiro', k.sock.mandadas.slice(antes).map(x => x.text), [SAUDACAO]);
        nao = '';
        await Z.atenderAcao({ acao: 'zerar', conversa: W.idDaConversa(W.NUMERO_QUE_REINICIA), criadoPorUid: outroPc }).catch(e => { nao = e.message; });
        igual('o celular do Vitor continua só dele', nao, 'só o dono do teste reinicia');
      }
    }
    {
      // o celular de teste do Vitor (22/12/2026, "coloca o usuário Vitor Dias para chegar pra mim toda vez"): registrado como contato
      // sem empresa, a Sona responde mesmo assim, e qualquer assunto chega só a ele
      const dono = require('../packages/core/src/robos/robosDePc.json').find(x => x.maquina === 'pc-vitor').uid;
      const N = W.NUMERO_QUE_REINICIA, v = d => d._docs.get('solicitacoesEmail/' + W.idDaConversa(N));
      for (const [assunto, resposta] of [['é sobre uma nota fiscal', ['Claro! 😊', 'a pergunta da pessoa\n\n• Ana\n• Bia\n• Sem preferência\n• Selecionei errado 😢']], ['não sei explicar direito', [W.FRASES_DO_QUE_ELE_CONTOU[0], W.PERGUNTA_A_QUEM_NAO_TEM_CADASTRO]]]) {
        const outro = monta();
        outro.db._docs.set('usuarios/' + dono, { nome: 'Vitor', departamento: 'contabil', nivel: 'diretor', ativo: true, roles: ['staff', 'admin'] });
        Z.prepararParaOTeste({ db: outro.db, sockFalso: outro.sock, driveFalso, chavesDoTeste: { autoatendimento: true, conversas: true, liberado: true, equipe: true }, pasta, contatosDoTeste: [{ numero: N, nome: 'Vitor Dias', empresas: [] }] });
        await Z.receber(texto(N, 'Ola'));
        await pronto();
        igual('o celular de teste registrado: a Sona pergunta o assunto, e a conversa já é do dono', [outro.sock.mandadas.map(m => m.text), v(outro.db).esperaDe], [[SAUDACAO], [dono]]);
        await Z.receber(texto(N, assunto));
        await pronto();
        igual('e "' + assunto + '" também chega só ao dono', [textos(outro.sock).slice(1).map(f => W.PERGUNTAS_DA_PESSOA.reduce((x, q) => x.replace(q, 'a pergunta da pessoa'), W.FRASES_DO_QUE_ELE_CONTOU.includes(f) ? W.FRASES_DO_QUE_ELE_CONTOU[0] : f)), v(outro.db).esperaDe], [resposta, [dono]]);
      }
      {
        // 22/12/2026: o Gustavo escreveu ao celular de teste, e o "Oi" seguinte ficou sem resposta. Só o dono cala a Sona ali
        const com = async quem => {
          const k = monta();
          k.db._docs.set('usuarios/' + dono, { nome: 'Vitor', departamento: 'contabil', nivel: 'diretor', ativo: true, roles: ['staff', 'admin'] });
          k.db._docs.set('usuarios/u6', { nome: 'Gustavo.S', nivel: 'diretor', ativo: true, roles: ['staff', 'admin'] });
          Z.prepararParaOTeste({ db: k.db, sockFalso: k.sock, driveFalso, chavesDoTeste: { autoatendimento: true, conversas: true, liberado: true, equipe: true }, pasta, contatosDoTeste: [{ numero: N, nome: 'Vitor Dias', empresas: [] }] });
          await Z.atenderPedido({ tipo: 'whatsapp', para: N, texto: 'fala', origem: 'conversa', conversa: W.idDaConversa(N), criadoPorUid: quem, criadoPor: 'x', clienteNome: 'Vitor Dias' }, k.db.doc('solicitacoesEmail/eq1'), null);
          await pronto();
          const antes = k.sock.mandadas.length;
          k.sock.presencas.length = 0;
          await Z.receber(texto(N, 'Oi'));
          await pronto();
          return { novas: k.sock.mandadas.slice(antes).map(m => m.text), presencas: k.sock.presencas };
        };
        const outraPessoa = await com('u6');
        igual('no celular de teste, outra pessoa da equipe escrever não cala a Sona', outraPessoa.novas.length, 1);
        igual('e o "digitando…" aparece antes de tudo e no texto', [outraPessoa.presencas.slice(0, 2), outraPessoa.presencas.filter(x => x.startsWith('composing')).length], [['available@', 'composing@' + N], 2]);
        igual('o dono escrever pelo nads continua calando', (await com(dono)).novas, []);
      }
    }
  }

  // ---------- o documento mandado pela equipe na Área do Cliente (28/12/2026) ----------
  {
    const pronto = () => new Promise(ok => setTimeout(ok, 250));
    const pelaTela = numero => Z.atenderPedido({ origem: 'conversa', conversa: W.idDaConversa(numero), para: numero, texto: 'segue', anexo: true, criadoPorUid: 'u9', criadoPor: 'Dora' }, null,
      { ler: async () => ({ nome: 'Contrato.pdf', mime: 'application/pdf', buffer: Buffer.from('%PDF-contrato') }), apagar: async () => {} });
    const naArea = db => [...db._docs.entries()].filter(([k, v]) => /^areasCliente\/tk\/documentos\//.test(k) && v.tipo === 'enviado').map(([, v]) => [v.nome, v.area, v.partes]);
    const comArea = extra => { const x = cenario({ conversas: true, liberado: true, ...extra }); for (const c of ['123', '58']) x.db._docs.set('areasClientePorEmpresa/' + c, { token: 'tk' }); return x; };
    {
      const { db } = comArea();
      await Z.receber(texto(CLIENTE_FONE, 'oi'));
      await pelaTela(CLIENTE_FONE); await pronto();
      igual('o documento mandado pela tela aparece na Área', naArea(db), [['Contrato.pdf', 'contabil', 1]]);
      await pelaTela(CLIENTE_FONE); await pronto();
      igual('o mesmo de novo continua um só', naArea(db).length, 1);
    }
    {
      const { db } = comArea();
      await Z.guardarDoCelular({ key: { remoteJid: CLIENTE_FONE + '@s.whatsapp.net', fromMe: true, id: 'AR1' }, messageTimestamp: Math.floor(Date.now() / 1000), message: { documentMessage: { fileName: 'Balanço.pdf', mimetype: 'application/pdf' } } });
      await pronto();
      igual('o mandado pelo celular também', naArea(db), [['Balanço.pdf', 'contabil', 1]]);
      await Z.guardarDoCelular({ key: { remoteJid: CLIENTE_FONE + '@s.whatsapp.net', fromMe: true, id: 'AR2' }, messageTimestamp: Math.floor(Date.now() / 1000), message: { imageMessage: { mimetype: 'image/jpeg' } } });
      await pronto();
      igual('foto não vai', naArea(db).length, 1);
    }
    {
      const { db } = comArea({ liberado: false });
      await Z.guardarDoCelular({ key: { remoteJid: CLIENTE_FONE + '@s.whatsapp.net', fromMe: true, id: 'AR3' }, messageTimestamp: Math.floor(Date.now() / 1000), message: { documentMessage: { fileName: 'x.pdf', mimetype: 'application/pdf' } } });
      await pronto();
      igual('com a trava fechada, nada vai', naArea(db), []);
    }
  }

  // ---------- o anexo da equipe também fica no Drive da empresa (30/12/2026) ----------
  {
    const pronto = () => new Promise(ok => setTimeout(ok, 250));
    const anexo = { ler: async () => ({ nome: 'recibo_socio.pdf', mime: 'application/pdf', buffer: Buffer.from('%PDF-recibo') }), apagar: async () => {} };
    const pedido = (numero, mais) => Z.atenderPedido(Object.assign({ origem: 'conversa', conversa: W.idDaConversa(numero), para: numero, texto: 'segue', anexo: true, criadoPorUid: 'u9', criadoPor: 'Dora' }, mais), null, anexo);
    const com = chaves => { const guardados = []; const x = cenario(Object.assign({ conversas: true, liberado: true }, chaves), { guardarEnviadoFalso: async (codigo, a) => { guardados.push([String(codigo), a.nome, a.buffer.length]); return { pasta: 'p', nomeFinal: a.nome, jaEstava: false }; } }); return Object.assign(x, { guardados }); };
    {
      const { guardados } = com();
      await Z.receber(texto(CLIENTE_FONE, 'oi'));
      await pedido(CLIENTE_FONE); await pronto();
      igual('o anexo mandado pela tela vai para a pasta da empresa do número', guardados, [['123', 'recibo_socio.pdf', 11]]);
    }
    {
      // dois anexos juntos: um espera o outro (a pasta não é criada em dobro)
      let juntos = 0, maximo = 0;
      const guardados = [];
      cenario({ conversas: true, liberado: true }, { guardarEnviadoFalso: async (codigo, x) => { juntos++; maximo = Math.max(maximo, juntos); await new Promise(ok => setTimeout(ok, 40)); juntos--; guardados.push(x.nome); return null; } });
      await Z.receber(texto(CLIENTE_FONE, 'oi'));
      await Promise.all([pedido(CLIENTE_FONE), pedido(CLIENTE_FONE)]); await pronto();
      igual('dois anexos da mesma empresa vão um de cada vez', [guardados.length, maximo], [2, 1]);
    }
    {
      const { guardados } = com({ liberado: false });
      await Z.receber(texto(CLIENTE_FONE, 'oi'));
      await pedido(CLIENTE_FONE).catch(() => {}); await pronto();
      igual('com a trava fechada, nada vai para o Drive', guardados, []);
    }
    {
      // o número em duas empresas: o CNPJ escrito no PDF decide, mesmo com a conversa marcada na outra (os recibos da Elza)
      const duas = texto => { const x = com(); const guardados = x.guardados; Z.prepararParaOTeste({ db: x.db, sockFalso: x.sock, driveFalso, chavesDoTeste: { conversas: true, liberado: true, equipe: true }, pasta, guardarEnviadoFalso: async (codigo, a) => { guardados.push([String(codigo), a.nome]); return null; }, textoDoEnviadoFalso: async () => texto });
        x.db._docs.set('clientes/c1', { ativo: true, codigoOrigem: '123', nome: 'Padaria Boa', telefone: '(38) 99999-1234', documento: '11.222.333/0001-81' });
        x.db._docs.set('clientes/c2', { ativo: true, codigoOrigem: '456', nome: 'Mercado Bom', telefone: '(38) 99999-1234', documento: '44.555.666/0001-99' });
        return guardados; };
      let guardados = duas('MERCADO BOM CNPJ 44.555.666/0001-99 recibo');
      await pedido(CLIENTE_FONE, { codigo: '123' }); await pronto();
      igual('com duas empresas no número, o anexo vai para a do CNPJ escrito nele, não para a da conversa', guardados, [['456', 'recibo_socio.pdf']]);
      guardados = duas('um papel sem CNPJ nenhum');
      await pedido(CLIENTE_FONE, { codigo: '123' }); await pronto();
      igual('com duas empresas e sem CNPJ no arquivo, não vai para o Drive', guardados, []);
      guardados = duas('PADARIA BOA 11.222.333/0001-81');
      await Z.receber(texto('5538977770000', 'oi')); await pedido('5538977770000'); await pronto();
      igual('o número sem empresa: vai para a do CNPJ escrito no arquivo', guardados, [['123', 'recibo_socio.pdf']]);
      // o código no começo do nome do arquivo (o "568-Balancete" mandado pela conversa da outra empresa)
      const comNome = (nome, mais) => Z.atenderPedido(Object.assign({ origem: 'conversa', conversa: W.idDaConversa(CLIENTE_FONE), para: CLIENTE_FONE, texto: 'segue', anexo: true, criadoPorUid: 'u9', criadoPor: 'Dora' }, mais), null, { ler: async () => ({ nome, mime: 'application/pdf', buffer: Buffer.from('%PDF-balancete') }), apagar: async () => {} });
      guardados = duas('balancete sem CNPJ');
      await comNome('456-Balancete11.2026.pdf', { codigo: '123' }); await pronto();
      igual('sem CNPJ no arquivo, o código no começo do nome escolhe a empresa', guardados, [['456', '456-Balancete11.2026.pdf']]);
      guardados = duas('PADARIA BOA 11.222.333/0001-81');
      await comNome('456-Balancete11.2026.pdf', { codigo: '123' }); await pronto();
      igual('o CNPJ escrito no arquivo vale mais que o código do nome', guardados, [['123', '456-Balancete11.2026.pdf']]);
      guardados = duas('balancete sem CNPJ');
      await comNome('999-Balancete.pdf', { codigo: '123' }); await pronto();
      igual('código do nome que não é de cliente nenhum não escolhe nada', guardados, []);
      guardados = duas('folha sem CNPJ');
      await comNome('12-2026.pdf', { codigo: '123' }); await pronto();
      igual('"12-2026.pdf" não é código de empresa', guardados, []);
      // o caso da 568: o número só tem uma empresa, e o arquivo é de outra
      guardados = duas('balancete sem CNPJ');
      await Z.receber(texto('5538977770000', 'oi'));
      await Z.atenderPedido({ origem: 'conversa', conversa: W.idDaConversa('5538977770000'), para: '5538977770000', texto: 'segue', anexo: true, criadoPorUid: 'u9', criadoPor: 'Dora', codigo: '123' }, null, { ler: async () => ({ nome: '456-DRE11.2026.pdf', mime: 'application/pdf', buffer: Buffer.from('%PDF-dre') }), apagar: async () => {} }); await pronto();
      igual('a conversa de uma empresa só: o código do nome leva para a outra', guardados, [['456', '456-DRE11.2026.pdf']]);
    }
  }

  // ---------- 6j0d1a. a empresa e a pessoa certas (22/12/2026, as provas da Sona) ----------
  {
    const pronto = () => new Promise(ok => setTimeout(ok, 30));
    const CH = { autoatendimento: true, conversas: true, liberado: true, ia: true, iaCuida: true };
    const NOVO = '5538988887777';
    const doCelular = (numero, t, id) => Z.guardarDoCelular({ key: { remoteJid: numero + '@s.whatsapp.net', fromMe: true, id }, messageTimestamp: Math.floor(Date.now() / 1000), message: { conversation: t } });
    const resposta = t => () => JSON.stringify({ resposta: t, documentos: [], equipe: [] });
    {
      const { db } = cenario(CH);
      saidaDoClaude = resposta('Faltam os extratos SICOOB da Padaria.');
      await Z.receber(texto(CLIENTE_FONE, 'o que falta mandar?'));
      await pronto();
      db._docs.get('clientes/c1').telefone = '';
      db._docs.get('clientes/c2').telefone = '(38) 99999-1234';
      perguntasAoClaude = [];
      await Z.receber(texto(CLIENTE_FONE, 'e agora, o que falta?'));
      await pronto();
      igual('o número mudou de empresa: a IA fala como a nova e não recebe a conversa da antiga', perguntasAoClaude.map(p => [/Mercado Bom/.test(p), /SICOOB/.test(p)]), [[true, false]]);
    }
    {
      const { db, sock } = cenario(CH);
      const area = require('./area-cliente'), antes = area.cadastrosOuvidos;
      area.cadastrosOuvidos = () => [{ codigo: 456, contato: { whatsapp: '(38) 98888-7777' } }];
      saidaDoClaude = resposta('Vence dia 20.');
      await Z.receber(texto(NOVO, 'recebi a guia, qual o vencimento?'));
      await pronto();
      area.cadastrosOuvidos = antes;
      igual('quem responde pelo WhatsApp de Empresas › Contato é a empresa, não "sem cadastro"', [perguntasAoClaude.map(p => /Mercado Bom/.test(p)), sock.mandadas.some(x => x.text === W.PERGUNTA_A_QUEM_NAO_TEM_CADASTRO)], [[true], false]);
      void db;
    }
    {
      const { sock } = cenario(CH);
      await doCelular(NOVO, 'Oi, me manda os extratos', 'CEL1');
      const agora = Date.now;
      Date.now = () => agora() + 5 * 3600000;
      await Z.receber(texto(NOVO, 'segue amanhã'));
      await pronto();
      Date.now = agora;
      igual('sem cadastro, mas a equipe falou com ele há 5 h: sem a pergunta', sock.mandadas.length, 0);
    }
    {
      const { db, sock } = cenario(CH);
      for (const [u, n] of [['u3', 'Ana'], ['u4', 'Bia']]) db._docs.set('usuarios/' + u, { nome: n, departamento: 'dp', roles: ['staff'], ativo: true });
      db._docs.set('usuarios/u1', { nome: 'Gustavo.S', departamento: 'contabil', roles: ['staff', 'contabil'], ativo: true });
      saidaDoClaude = resposta('Resposta da IA');
      await Z.receber(texto(CLIENTE_FONE, 'preciso de ajuda com a folha'));
      await pronto();
      const id = W.idDaConversa(CLIENTE_FONE), n = sock.mandadas.length;
      await Z.atenderAcao({ acao: 'redirecionar', conversa: id, setor: 'dp', criadoPorUid: 'u1', criadoPor: 'Vitor' });
      await Z.receber(texto(CLIENTE_FONE, 'e a folha, saiu?'));
      await pronto();
      igual('redirecionada para o setor: a IA não responde por cima, e a conversa continua na fila dele', [sock.mandadas.length - n, db._docs.get('solicitacoesEmail/' + id).esperaDe.slice().sort()], [0, ['u3', 'u4']]);
    }
    {
      const esperarFalso = async ms => { if (ms === 1500) await doCelular(CLIENTE_FONE, 'Deixa comigo', 'CEL2'); };
      const { sock } = cenario(CH, { esperarFalso });
      saidaDoClaude = resposta('Resposta da IA');
      await Z.receber(texto(CLIENTE_FONE, 'preciso de ajuda com a folha'));
      await pronto();
      igual('alguém respondeu enquanto o robô juntava as mensagens: ele fica quieto', [sock.mandadas.length, perguntasAoClaude.length], [0, 0]);
    }
    {
      const { sock } = cenario(CH);
      saidaDoClaude = () => resposta('Resposta da IA')();
      const original = saidaDoClaude;
      saidaDoClaude = p => { doCelular(CLIENTE_FONE, 'Eu respondo', 'CEL3'); return new Promise(ok => setTimeout(() => ok(original(p)), 40)); };
      await Z.receber(texto(CLIENTE_FONE, 'preciso de ajuda com a folha'));
      await pronto();
      igual('alguém respondeu enquanto a IA escrevia: a resposta dela não sai', sock.mandadas.filter(x => /Resposta da IA/.test(x.text || '')).length, 0);
    }
    {
      cenario(CH);
      saidaDoClaude = resposta('Pode mandar.');
      await doCelular(CLIENTE_FONE, 'Preciso dos extratos do SICOOB de novembro', 'CEL4');
      const agora = Date.now;
      Date.now = () => agora() + 5 * 3600000;
      await Z.receber(texto(CLIENTE_FONE, 'tinha me pedido alguns extratos'));
      await pronto();
      Date.now = agora;
      igual('o que a equipe pediu ao cliente chega à IA', perguntasAoClaude.map(p => /alguém da equipe escreveu\) Preciso dos extratos do SICOOB de novembro/.test(p)), [true]);
    }
  }

  // ---------- 6j0d1b. redirecionar sem protocolo (22/12/2026, "coloca a opção de redirecionar sem protocolo") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u5', { nome: 'Ana', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
    db._docs.set('usuarios/u6', { nome: 'Bia', departamento: 'fiscal', roles: ['staff', 'fiscal'] });
    const DE_FORA = '5511966665555';
    const id = W.idDaConversa(DE_FORA);
    const c = () => db._docs.get('solicitacoesEmail/' + id);
    const pronto = () => new Promise(ok => setTimeout(ok, 20));
    await Z.receber(texto(DE_FORA, 'Queria falar com o Vitor'));
    await pronto();
    const antes = sock.mandadas.length;
    const agir = async a => { const r = await Z.atenderAcao(Object.assign({ conversa: id, criadoPor: 'Vitor', criadoPorUid: 'u1' }, a)); await pronto(); return r; };
    await agir({ acao: 'redirecionar', setor: 'fiscal', pessoa: 'u5', nota: 'Quer a guia de dezembro' });
    igual('redirecionar para a pessoa: ela passa a ser quem responde, a nota fica na conversa e nada vai ao cliente',
      [c().esperaDe, c().redirecionada.por, c().redirecionada.para, c().redirecionada.nota, c().pessoas.includes('u5'), sock.mandadas.length - antes, c().atendimento === undefined],
      [['u5'], 'Vitor', ['u5'], 'Quer a guia de dezembro', true, 0, true]);
    await Z.receber(texto(DE_FORA, 'é sobre a guia'));
    await pronto();
    igual('a mensagem seguinte do cliente continua com quem recebeu, e o robô não responde', [c().esperaDe, sock.mandadas.length - antes, !!c().redirecionada], [['u5'], 0, true]);
    let erro = '';
    await agir({ acao: 'redirecionar', setor: 'fiscal' }).catch(e => { erro = e.message; });
    verdade('quem passou adiante não mexe mais: a conversa agora é de quem recebeu', /de outra pessoa/.test(erro));
    const daAna = a => agir(Object.assign({ criadoPor: 'Ana', criadoPorUid: 'u5' }, a));
    await daAna({ acao: 'redirecionar', setor: 'fiscal' });
    igual('redirecionar para o setor: todos do setor, sem nota', [c().esperaDe.slice().sort(), c().redirecionada.nota], [['u5', 'u6'], '']);
    erro = '';
    await daAna({ acao: 'redirecionar', setor: 'fiscal', pessoa: 'ninguem' }).catch(e => { erro = e.message; });
    verdade('pessoa que não é da equipe: recusado', /não achei essa pessoa/.test(erro));
  }

  // ---------- 6j0d2. o caso de 18/12/2026: o contato registrado manda, e o cliente nunca fica sem resposta ----------
  // um celular (fictício) testado em 27/11 ficou no telefone do cadastro de A; hoje a equipe o registrou como contato de B,
  // escreveu para ele pelo nads, e ele mandou "menu" (saiu o menu de A), um texto solto (nada) e a nota (o "Combinado!" e o menu)
  {
    const N = '553888776655';            // como o WhatsApp entrega (sem o 9)
    const N9 = '5538988776655';          // como está no cadastro e no contato (com o 9)
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true, ia: true, respostas: true, avaliacao: true });
    db._docs.set('clientes/cA', { ativo: true, codigoOrigem: '700', nome: 'Torra Torra LTDA', telefone: '(38) 98877-6655' });
    db._docs.set('clientes/cB', { ativo: true, codigoOrigem: '800', nome: 'Dornas Havana', telefone: '(38) 3221-1111' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const ultimas = desde => sock.mandadas.slice(desde).map(m => m.text || m.caption || '');
    // 27/11: o teste antigo deixou a empresa A lembrada no número
    const deVerdade = Date.now;
    Date.now = () => deVerdade() - 21 * 864e5;
    try {
      await Z.receber(texto(N, 'menu'));
      await Z.receber(texto(N, '1'));
    } finally { Date.now = deVerdade; }
    verdade('27/11: o número só tinha A (o menu de A)', /Torra Torra/.test(ultimas(0)[0]));
    // hoje: o contato registrado com B, com o robô já ligado (a primeira leitura, sem o contato, já tinha passado)
    Z.trocarContatos([]);
    const lembrada = () => { const a = JSON.parse(fs.readFileSync(path.join(pasta, 'whatsapp-atendimento.json'), 'utf8')); return Object.keys(a).filter(n => W.mesmoNumero(n, N)).map(n => a[n].empresa); };
    verdade('antes do registro: A lembrada no número', lembrada().some(e => e && e.codigo === '700'));
    Z.trocarContatos([{ numero: N9, nome: 'Fulano', empresas: [{ codigo: '800', nome: 'Dornas Havana' }] }]);
    verdade('o contato registrado esquece a lembrada (A)', lembrada().every(e => !e));
    // a equipe escreve pelo nads duas vezes (uma pelo número do cadastro, com o 9)
    const id = W.idDaConversa(N);
    const conv = () => W.lerConversa(id, db._docs.get('solicitacoesEmail/' + id));
    const p1 = W.pedidoDaEquipe(conv(), 'Oi! Tudo bem?', { nome: 'Vitor', email: '', uid: 'u1' });
    await Z.atenderPedido(p1, await db.collection('solicitacoesEmail').add(p1), null);
    const p2 = Object.assign({}, W.pedidoDaEquipe(conv(), 'Pode mandar o menu?', { nome: 'Vitor', email: '', uid: 'u1' }), { para: N9 });
    await Z.atenderPedido(p2, await db.collection('solicitacoesEmail').add(p2), null);
    await new Promise(ok => setTimeout(ok, 20));
    let antes = sock.mandadas.length;
    await Z.receber(texto(N, 'menu'));
    const menu = ultimas(antes);
    igual('"menu": sai um menu só', menu.length, 1);
    verdade('"menu": o menu é da empresa do contato registrado (B), não da lembrada (A)', /Dornas Havana/.test(menu[0]) && !/Torra Torra/.test(menu[0]));
    // o texto solto, com o Claude do PC desligado: o robô não fica mudo
    antes = sock.mandadas.length;
    perguntasAoClaude = [];
    await Z.receber(texto(N, 'torra torra?'));
    const solto = ultimas(antes);
    igual('texto solto depois do menu: foi ao Claude', perguntasAoClaude.length, 1);
    verdade('o Claude não respondeu: o robô responde com o "não entendi" e o menu de B', solto.length === 1 && solto[0].startsWith(W.TEXTO_NAO_ENTENDI) && /Dornas Havana/.test(solto[0]));
    // a pesquisa de satisfação da tarefa de B, com o número da tarefa com o 9 (o do cadastro)
    const tarefa = 'nadsTarefasDelegadas/t-dornas';
    db._docs.set(tarefa, { numero: 90, titulo: 'Dornas', status: 'concluida', clientes: [{ nome: 'Dornas Havana' }], criadaEm: new Date().toISOString(), whatsapp: { numero: N9, avaliacao: 'pendente', resposta: 'sem-resposta' } });
    igual('a tarefa concluída: a pergunta vai para a fila', await Z.rodarAvaliacoes(Date.now()), 1);
    const [cam, pa] = pendentes(db).find(([, x]) => x.origem === 'avaliacao') || [];
    await Z.atenderPedido(pa, db.doc(cam), null);
    antes = sock.mandadas.length;
    await Z.receber(texto(N, '5'));
    igual('o "5" (o número em outra forma) é a nota, e só o obrigado vai', ultimas(antes), [W.obrigadoPelaNota(5)]);
    igual('a nota fica na tarefa', [db._docs.get(tarefa).whatsapp.avaliacao, db._docs.get(tarefa).whatsapp.nota], ['respondida', 5]);
    // a pessoa que responde pelo nads continua com o silêncio do robô (4 h), e o "menu" volta ao robô
    const p3 = W.pedidoDaEquipe(conv(), 'Já vi aqui, te respondo já', { nome: 'Vitor', email: '', uid: 'u1' });
    await Z.atenderPedido(p3, await db.collection('solicitacoesEmail').add(p3), null);
    antes = sock.mandadas.length;
    await Z.receber(texto(N, 'obrigado, e a guia?'));
    igual('com a pessoa da equipe na conversa: o robô fica quieto', ultimas(antes), []);
    await Z.receber(texto(N, 'menu'));
    verdade('e o "menu" volta ao robô', ultimas(antes).length === 1 && /Dornas Havana/.test(ultimas(antes)[0]));
    // o contato muda de empresa: a lembrada é esquecida
    Z.trocarContatos([{ numero: N9, nome: 'Fulano', empresas: [{ codigo: '800', nome: 'Dornas Havana' }, { codigo: '700', nome: 'Torra Torra LTDA' }] }]);
    antes = sock.mandadas.length;
    await Z.receber(texto(N, 'oi'));
    verdade('contato com duas empresas (a lembrada esquecida): o robô pergunta qual', ultimas(antes).length === 1 && /Dornas Havana[^]*Torra Torra/.test(ultimas(antes)[0]));
  }
  {
    // a empresa do contato fora dos clientes ativos (inativa): não vale para o robô, e o telefone velho (A) também não
    const N = '553888776655';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    db._docs.set('clientes/cA', { ativo: true, codigoOrigem: '700', nome: 'Torra Torra LTDA', telefone: '(38) 98877-6655' });
    const ultimas = desde => sock.mandadas.slice(desde).map(m => m.text || '');
    Z.trocarContatos([]);
    await Z.receber(texto(N, 'oi'));   // o teste antigo: o menu de A, que fica lembrada
    Z.trocarContatos([{ numero: N, nome: 'Fulano', empresas: [{ codigo: '801', nome: 'Dornas Havana Filial' }] }]);
    const antes = sock.mandadas.length;
    await Z.receber(texto(N, 'menu'));
    igual('contato só com a empresa inativa: como sem cadastro (a pergunta do assunto, desde 23/12/2026), nunca o menu de A', ultimas(antes), [SAUDACAO, W.PERGUNTA_A_QUEM_NAO_TEM_CADASTRO]);
  }
  {
    // o mesmo número nos outros caminhos (18/12/2026): o arquivo e o aviso do dia vão para a empresa do contato (B), não para A
    const N = '553888776655';
    const { db } = cenario({ autoatendimento: true, conversas: true, liberado: true, arquivos: true });
    db._docs.set('clientes/cA', { ativo: true, codigoOrigem: '700', nome: 'Torra Torra LTDA', telefone: '(38) 98877-6655' });
    db._docs.set('clientes/cB', { ativo: true, codigoOrigem: '800', nome: 'Dornas Havana', telefone: '(38) 3221-1111' });
    Z.trocarContatos([{ numero: N, nome: 'Fulano', empresas: [{ codigo: '800', nome: 'Dornas Havana' }] }]);
    const id = W.idDaConversa(N);
    await Z.receber(texto(N, 'oi'));
    await new Promise(ok => setTimeout(ok, 20));
    const conversa = db._docs.get('solicitacoesEmail/' + id) || {};
    igual('a conversa fica com B, sem A nas outras', [conversa.codigo, (conversa.outras || []).length], ['800', 0]);
    await Z.receber(chega(N, { documentMessage: { fileName: 'nota.pdf', mimetype: 'application/pdf' } }, { id: 'ARQ-N' }));
    const envio = [...db._docs.entries()].find(([k, v]) => k.startsWith('enviosSecretario/') && !k.includes('/partes/'));
    verdade('o arquivo vai para a pasta de B', !!envio && /Dornas Havana/.test(JSON.stringify(envio[1])) && !/Torra Torra/.test(JSON.stringify(envio[1])));
  }
  {
    // depois de uma resposta do Claude (o menu não espera o número), o texto solto com o Claude calado não fica sem resposta
    const N = '553888776655';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true, ia: true });
    db._docs.set('clientes/cB', { ativo: true, codigoOrigem: '800', nome: 'Dornas Havana', telefone: '(38) 98877-6655' });
    const ultimas = desde => sock.mandadas.slice(desde).map(m => m.text || '');
    await Z.receber(texto(N, 'menu'));
    saidaDoClaude = () => '{"resposta": "A guia de novembro ainda não saiu.", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(N, 'e a guia de novembro?'));
    let antes = sock.mandadas.length;
    saidaDoClaude = () => null;
    await Z.receber(texto(N, 'torra torra?'));
    verdade('o Claude respondeu antes e agora calou: o "não entendi" com o menu', ultimas(antes).length === 1 && ultimas(antes)[0].startsWith(W.TEXTO_NAO_ENTENDI));
  }
  {
    // quem escolheu uma opção e depois recebeu um envio está respondendo ao envio: o robô continua quieto (sem o Claude)
    const N = '553888776655';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    db._docs.set('clientes/cB', { ativo: true, codigoOrigem: '800', nome: 'Dornas Havana', telefone: '(38) 98877-6655' });
    await Z.receber(texto(N, 'menu'));
    await Z.receber(texto(N, '1'));
    let antes = sock.mandadas.length;
    await Z.receber(texto(N, 'e a de outubro?'));
    // (sem o Claude) depois da opção o texto solto segue quieto, como antes: o "não entendi" só quando o Claude não responde
    verdade('depois da opção, sem o Claude, o texto solto segue quieto', sock.mandadas.slice(antes).length === 0);
    await Z.receber(texto(N, '1'));
    const p = W.pedidoDaEquipe(W.lerConversa(W.idDaConversa(N), db._docs.get('solicitacoesEmail/' + W.idDaConversa(N))), 'Segue o aviso', { nome: 'Vitor', email: '', uid: '' });
    await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null);
    antes = sock.mandadas.length;
    await Z.receber(texto(N, 'recebi o aviso de novo'));
    igual('texto solto depois de um envio: o robô fica quieto', sock.mandadas.slice(antes).map(m => m.text), []);
  }

  {
    // 19/12/2026: com o protocolo aberto, o texto solto do cliente é de quem cuida dele (nada de "não entendi" nem de Claude);
    // e o documento que não sai chama o setor certo, em vez de mandar o cliente para outro número
    const N = '553888776655';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true, ia: true });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('clientes/cB', { ativo: true, codigoOrigem: '800', nome: 'Dornas Havana', telefone: '(38) 98877-6655' });
    const ultimas = desde => sock.mandadas.slice(desde).map(m => m.text || '');
    const doc = () => db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)) || {};
    await Z.receber(texto(N, 'menu'));
    await Z.receber(texto(N, '5'));
    verdade('o 5 abre o protocolo', !!doc().atendimento && doc().atendimento.status === 'aberto');
    let antes = sock.mandadas.length;
    perguntasAoClaude = [];
    await Z.receber(texto(N, 'é sobre a nota 123'));
    // 29/12/2026 (as personas: ficava no silêncio): ela só avisa que anotou, ou diz o protocolo
    const soAviso = lista => lista.every(t => /Vitor/.test(t) && !/não (consegui )?entend/i.test(t));
    igual('protocolo aberto: o texto solto não vai ao Claude nem recebe "não entendi"', [perguntasAoClaude.length, ultimas(antes).length, soAviso(ultimas(antes))], [0, 1, true]);
    // 19/12/2026: o cliente que continua falando renova o protocolo: 2 dias depois e mais 2, ainda é de quem cuida dele
    const agoraDeVerdade = Date.now;
    try {
      Date.now = () => agoraDeVerdade() + 2 * 864e5;
      await Z.receber(texto(N, 'alguma novidade da nota?'));
      Date.now = () => agoraDeVerdade() + 4 * 864e5;
      await Z.receber(texto(N, 'e aí, conseguiram ver?'));
    } finally { Date.now = agoraDeVerdade; }
    igual('protocolo aberto há 4 dias, com o cliente falando: ainda sem Claude nem "não entendi"', [perguntasAoClaude.length, soAviso(ultimas(antes))], [0, true]);
    antes = sock.mandadas.length;
    await Z.receber(texto(N, 'menu'));
    verdade('"menu" volta a mostrar o menu', /Escolha uma opção/.test(ultimas(antes)[0] || ''));
    // o documento que não sai chama o setor, e o texto diz o número da opção
    antes = sock.mandadas.length;
    const baixar = driveFalso.files.get;
    driveFalso.files.get = async () => { throw new Error('sem rede'); };
    db._docs.set('solicitacoesEmail/g1', { tipo: 'envioFiscal', codigo: '800', status: 'enviado', competencia: '2026-11', enviadoEm: '2026-12-05T12:00:00.000Z', guiasDrive: [{ nome: 'DAS 11-2026.pdf', id: 'drv9' }] });
    await Z.receber(texto(N, '1'));
    driveFalso.files.get = baixar;
    const saiu = ultimas(antes).join(' | ');
    verdade('a guia que não saiu: o aviso à equipe diz o que faltou', [...db._docs.values()].some(d => /a guia não saiu pelo robô/.test(JSON.stringify(d))));
    verdade('a guia que não saiu: não manda o cliente para outro número', !/Fale com o escritório pelo WhatsApp/.test(saiu) && /atendimento/.test(saiu));
    const semDp = W.textoDosDocumentos('dp', { codigo: '800', nome: 'Dornas Havana' }, null);
    verdade('"não achamos" diz o número da opção do DP', /responda \*6\* para falar com a nossa equipe/.test(semDp) && !/digitar menu/.test(semDp));
    verdade("21/12/2026: o boleto que não achou vai para o DP (o Savio)", /responda \*6\* para falar com a nossa equipe/.test(W.textoDosDocumentos("boleto", { codigo: "800", nome: "Dornas Havana" }, null)));
  }

  // ---------- o nome só na primeira das mensagens seguidas (22/12/2026: "quando for mensagem seguida nao precisava do nome nao?") ----------
  {
    const { db, sock } = cenario({ conversas: true, liberado: true });
    for (const [u, nome] of [['u1', 'Vitor'], ['u3', 'Gustavo']]) db._docs.set('usuarios/' + u, { nome, departamento: 'contabil', roles: ['staff', 'contabil'] });
    const brutas = [];
    const mandar = sock.sendMessage;
    sock.sendMessage = async (jid, conteudo, o) => { brutas.push(conteudo); return mandar.call(sock, jid, conteudo, o); };
    const id = W.idDaConversa(CLIENTE_FONE);
    const doc = () => db._docs.get('solicitacoesEmail/' + id);
    const espera = () => new Promise(ok => setTimeout(ok, 20));
    const cliente = async t => { await Z.receber(texto('553899991234', t)); await espera(); };
    const pessoa = async (nome, uid, t) => { const p = W.pedidoDaEquipe(W.lerConversa(id, doc()), t, { nome, email: '', uid }); await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null); await espera(); return brutas[brutas.length - 1].text; };
    const com = (nome, t) => '*' + nome + '*\n_Nilma Contabilidade_\n\n' + t;
    await cliente('oi');
    igual('a primeira leva o nome; as seguidas, não', [await pessoa('Gustavo', 'u3', 'preciso de x'), await pessoa('Gustavo', 'u3', 'a'), await pessoa('Gustavo', 'u3', 'b')], [com('Gustavo', 'preciso de x'), 'a', 'b']);
    igual('outra pessoa da equipe: o nome dela', [await pessoa('Vitor', 'u1', 'c'), await pessoa('Vitor', 'u1', 'd')], [com('Vitor', 'c'), 'd']);
    const seguida = doc().mensagens.slice(-1)[0];
    await Z.atenderAcao({ conversa: id, criadoPorUid: 'u1', acao: 'editar', mensagem: seguida.wid, texto: 'd2' });
    igual('editar a seguida não põe o nome', brutas[brutas.length - 1].text, 'd2');
    await cliente('certo, e o DAS?');
    igual('o cliente falou no meio: o nome volta', await pessoa('Vitor', 'u1', 'e'), com('Vitor', 'e'));
    const deVerdade = Date.now;
    try { Date.now = () => deVerdade() + 11 * 60000; igual('passaram 10 minutos: o nome volta', await pessoa('Vitor', 'u1', 'f'), com('Vitor', 'f')); } finally { Date.now = deVerdade; }
    // a própria mensagem do robô, sem o nome, voltando com o celular: não vira "Celular" nem repete
    const quantas = doc().mensagens.length;
    await Z.guardarDoCelular(chega('553899991234', { conversation: 'd' }, { fromMe: true, id: seguida.wid }));
    await espera();
    igual('a seguida que volta pelo celular não entra de novo na conversa', doc().mensagens.length, quantas);
  }

  // ---------- 6j0e. citar, reagir, apagar, editar, encaminhar, lidas e grupos (08/12/2026) ----------
  {
    const { db, sock } = cenario({ conversas: true, liberado: true });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const brutas = [];
    const mandar = sock.sendMessage;
    sock.sendMessage = async (jid, conteudo, opcoes) => { brutas.push({ jid, conteudo, opcoes }); return mandar.call(sock, jid, conteudo); };
    sock.lidas = []; sock.readMessages = async k => { sock.lidas.push(...k); };
    sock.groupMetadata = async () => ({ subject: 'Grupo da Padaria' });
    const id = W.idDaConversa(CLIENTE_FONE);
    const c = k => db._docs.get('solicitacoesEmail/' + (k || id));
    const espera = () => new Promise(ok => setTimeout(ok, 20));
    const pergunta = texto('553899991234', 'qual o prazo?');
    await Z.receber(pergunta); await espera();
    igual('a não lida conta', c().naoLidas, 1);
    const pedir = async (conv, t, mais) => { const p = Object.assign(W.pedidoDaEquipe(W.lerConversa(conv, c(conv)), t, { nome: 'Vitor', email: '', uid: 'u1' }), mais); await Z.atenderPedido(p, await db.collection('solicitacoesEmail').add(p), null); await espera(); };
    await pedir(id, 'Dia 20', { citar: pergunta.key.id });
    const minha = c().mensagens[1];
    igual('a resposta cita a mensagem do cliente', [brutas[0].opcoes.quoted.key.id, minha.cita.texto, c().naoLidas], [pergunta.key.id, 'qual o prazo?', 0]);
    const acao = a => Z.atenderAcao(Object.assign({ conversa: id, criadoPorUid: 'u1' }, a));
    await acao({ acao: 'reagir', mensagem: pergunta.key.id, emoji: '👍' });
    await acao({ acao: 'editar', mensagem: minha.wid, texto: 'Dia 21' });
    igual('reagir e editar', [c().mensagens[0].reacoes, c().mensagens[1].texto, c().mensagens[1].editada, brutas[1].conteudo.react.text, brutas[2].conteudo.edit.id], [{ equipe: '👍' }, 'Dia 21', true, '👍', minha.wid]);
    await Z.aplicarEvento(chega('553899991234', { reactionMessage: { key: { id: minha.wid }, text: '❤️' } }));
    igual('a reação do cliente aparece', c().mensagens[1].reacoes, { cliente: '❤️' });
    await acao({ acao: 'fixar', mensagem: pergunta.key.id });
    const fixada = c().mensagens[0].fixadaAte;
    await acao({ acao: 'desafixar', mensagem: pergunta.key.id });
    igual('fixar e desafixar no alto da conversa', [brutas[3].conteudo.pin.id, brutas[3].conteudo.type, Date.parse(fixada) > Date.now(), brutas[4].conteudo.type, 'fixadaAte' in c().mensagens[0]], [pergunta.key.id, 1, true, 2, false]);
    await acao({ acao: 'apagar', mensagem: minha.wid });
    await Z.aplicarEvento(chega('553899991234', { protocolMessage: { type: 0, key: { id: pergunta.key.id } } }));
    igual('apagar, dos dois lados', c().mensagens.map(m => [m.apagada, m.texto]), [[true, 'Mensagem apagada'], [true, 'Mensagem apagada']]);
    const doGrupo = Object.assign(chega('x', { conversation: 'bom dia, grupo' }), { pushName: 'Maria' });
    doGrupo.key.remoteJid = '123-456@g.us'; doGrupo.key.participant = '5538988880000@s.whatsapp.net';
    await Z.guardarDoGrupo(doGrupo); await Z.receber(doGrupo); await espera();
    const g = W.idDaConversa('123-456@g.us');
    igual('o grupo entra com o nome e quem escreveu, sem avisar ninguém', [W.lerConversa(g, c(g)).empresa, c(g).mensagens.map(m => m.por), c(g).esperaDe, c(g).naoLidas], ['Grupo da Padaria', ['Maria'], [], 1]);
    // o grupo em que ninguém escreveu pelo nads só é de quem responde todos (10/12/2026)
    let recusa = '';
    await Z.atenderAcao({ conversa: g, acao: 'lidas', criadoPorUid: 'u1' }).catch(e => { recusa = e.message; });
    igual('o grupo não é de quem nunca escreveu nele', recusa, 'essa conversa é de outra pessoa');
    db._docs.set('usuarios/u9', { nome: 'Gustavo.S', departamento: 'contabil', roles: ['staff'] });
    await Z.atenderAcao({ conversa: g, acao: 'lidas', criadoPorUid: 'u9' });
    igual('marcar como lida', [sock.lidas.map(k => [k.id, k.participant]), c(g).naoLidas], [[[doGrupo.key.id, '5538988880000@s.whatsapp.net']], 0]);
    await pedir(g, 'x', { criadoPorUid: 'u9', encaminhar: { conversa: g, mensagem: doGrupo.key.id } });
    igual('encaminhar, e escrever no grupo', [brutas[brutas.length - 1].jid, c(g).mensagens[1].texto], ['123-456@g.us', 'bom dia, grupo']);
    await pedir(g, 'x', { especial: { tipo: 'enquete', pergunta: 'Qual dia?', opcoes: ['Seg', 'Ter'], varias: false } });
    igual('a enquete sai como enquete e fica na conversa', [brutas[brutas.length - 1].conteudo.poll.values, c(g).mensagens[2].texto, c(g).mensagens[2].especial.tipo], [['Seg', 'Ter'], '📊 Qual dia?\n○ Seg\n○ Ter', 'enquete']);
  }

  // ---------- 6j0f. o arquivo antigo, que está só pelo nome: o robô pede ao celular (08/12/2026) ----------
  for (const responde of [true, false]) {
    const { db, sock } = cenario({ conversas: true });
    db._docs.set('usuarios/u1', { nome: 'Gustavo.S', departamento: 'contabil', roles: ['staff', 'admin'] });
    const id = W.idDaConversa(CLIENTE_FONE);
    const chegou = chega(CLIENTE_FONE, { documentMessage: { fileName: 'Extrato.pdf', mimetype: 'application/pdf', directPath: '/v/x', mediaKey: Buffer.from('chave'), fileLength: 4 } });
    const { mensagem } = W.mensagemDoHistorico(chegou);
    const soONome = { de: 'cliente', texto: mensagem.texto, em: mensagem.em };
    db._docs.set('solicitacoesEmail/' + id, W.conversaComMensagem(null, CLIENTE_FONE, soONome, null));
    const pedidos = [];
    sock.fetchMessageHistory = async (n, key) => { pedidos.push(key.remoteJid); if (responde) await Z.trazerHistorico({ messages: [chegou] }); };
    let r = null, erro = '';
    await Z.atenderArquivo({ conversa: id, mensagem: W.arquivoAntigo(soONome).id, criadoPorUid: 'u1' }).then(x => { r = x; }, e => { erro = e.message; });
    igual('o arquivo antigo ' + (responde ? 'vem do celular' : 'não veio: diz o que fazer'), [!!(r && r.url), /celular do escritório não mandou/.test(erro), pedidos.length, sock.mandadas.length], responde ? [true, false, 1, 0] : [false, true, 1, 0]);
  }

  // ---------- 6j1. a pessoa passa a pergunta para a IA (08/12/2026) ----------
  for (const responde of [true, false]) {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, empresaDeTeste: '123' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    const PADARIA = { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' };
    db._docs.set('solicitacoesEmail/' + id, Object.assign(W.conversaComMensagem(null, CELULAR_DO_TESTE, { de: 'cliente', texto: 'quais documentos para registrar um funcionário?', em: '2026-12-08T18:00:00.000Z' }, PADARIA), { esperaDe: ['u1'] }));
    saidaDoClaude = () => (responde ? '{"resposta": "RG, CPF e carteira de trabalho.", "documentos": [], "equipe": [], "chamado": null}' : null);
    let erro = '';
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(e => { erro = e.message; });
    await new Promise(ok => setTimeout(ok, 20));
    igual('a IA ' + (responde ? 'responde o cliente e tira a espera' : 'não respondeu: a espera continua'), [sock.mandadas.map(m => m.text), db._docs.get('solicitacoesEmail/' + id).esperaDe, /não respondeu/.test(erro)],
      responde ? [['RG, CPF e carteira de trabalho.'], [], false] : [[], ['u1'], true]);
    if (responde) verdade('a pergunta vai com a liberação da equipe', JSON.stringify(perguntasAoClaude).includes('A EQUIPE LEU ESTA PERGUNTA'));
  }
  // ---------- a IA resolveu sozinha: a conversa deixa de esperar a equipe (22/12/2026) ----------
  for (const [nome, antes, atendimento, equipe, fica] of [
    ['nada mais no ar', '.', null, false, false],
    ['outra pergunta sem resposta', 'preciso mudar o contrato social', null, false, true],
    ['atendimento aberto', '.', { protocolo: '2026-000001', setor: 'fiscal', status: 'aberto', abertoEm: new Date().toISOString(), responsaveis: ['u1'], passos: [] }, false, true],
    ['a IA chamou a equipe', '.', null, true, true],
  ]) {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, iaCuida: true, equipe: false, empresaDeTeste: '123' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    db._docs.set('solicitacoesEmail/' + id, Object.assign(W.conversaComMensagem(null, CELULAR_DO_TESTE, { de: 'cliente', texto: antes, em: new Date(Date.now() - 3600000).toISOString() }, { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' }), { esperaDe: ['u1'], espera: true, ...(atendimento ? { atendimento } : {}) }));
    saidaDoClaude = () => '{"resposta": "O valor é R$ 10,00.", "documentos": [], "equipe": [' + (equipe ? '"ver o valor"' : '') + '], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'qual o valor da guia deste mês?'));
    await new Promise(ok => setTimeout(ok, 30));
    igual('a IA respondeu, ' + nome + ': ' + (fica ? 'continua esperando' : 'não espera mais ninguém'), [sock.mandadas.length > 0, db._docs.get('solicitacoesEmail/' + id).esperaDe], [true, fica ? ['u1'] : []]);
  }
  // ---------- a base de conhecimento (21/12/2026): o caso real da carta de balanço ----------
  for (const pergunta of ['o que preciso para lancar a carta de balanco 2026?', 'qual o prazo do alvará dos bombeiros?']) {
    const { db } = cenario({ autoatendimento: true, conversas: true, ia: true, empresaDeTeste: '123' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    db._docs.set('solicitacoesEmail/' + id, Object.assign(W.conversaComMensagem(null, CELULAR_DO_TESTE, { de: 'cliente', texto: pergunta, em: '2026-12-21T12:00:00.000Z' }, { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' }), { esperaDe: ['u1'] }));
    saidaDoClaude = () => '{"resposta": "Vou confirmar isso para você.", "documentos": [], "equipe": ["' + pergunta + '"], "setor": "fiscal", "chamado": null}';
    let erro = '';
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(e => { erro = e.message; });
    await new Promise(ok => setTimeout(ok, 20));
    if (erro) console.log('   (a IA: ' + erro + ')');
    const p = String(perguntasAoClaude[perguntasAoClaude.length - 1] || '');
    verdade('a pergunta ao Claude leva a regra dura (' + pergunta + ')', p.includes(W.REGRA_DO_SABER) && p.includes('A EQUIPE LEU ESTA PERGUNTA') && !p.includes('orientação geral'));
    if (pergunta.includes('carta')) verdade('e o item aprovado da carta de balanço, com o conteúdo certo', p.includes('[Fiscal] Quando perguntam: carta de balanço') && p.includes('até 10/01 do ano seguinte') && p.includes('declaração de inventário'));
    else verdade('sem item aprovado sobre o assunto, a pergunta diz isso (e a regra manda confirmar e passar à equipe)', p.includes('(nada aprovado sobre este assunto)') && !p.includes('Quando perguntam: alvará'));
  }
  {
    // o rascunho não vai; aprovado na tela, vai; a Legislação do DP entra nas perguntas de DP
    const alvara = W.SABER_INICIAL.find(i => i.id === 'alvara');
    const { db } = cenario({ autoatendimento: true, conversas: true, ia: true, empresaDeTeste: '123' }, { saberDoTeste: { itens: [Object.assign({}, alvara, { aprovado: true })] } });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    const PADARIA = { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' };
    db._docs.set('solicitacoesEmail/' + id, Object.assign(W.conversaComMensagem(null, CELULAR_DO_TESTE, { de: 'cliente', texto: 'preciso do alvará dos bombeiros', em: '2026-12-21T12:00:00.000Z' }, PADARIA), { esperaDe: ['u1'] }));
    saidaDoClaude = () => '{"resposta": "Certo.", "documentos": [], "equipe": [], "chamado": null}';
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(() => {});
    verdade('o item aprovado na tela vai na pergunta', String(perguntasAoClaude[perguntasAoClaude.length - 1]).includes('Quando perguntam: alvará'));
    db._docs.set('solicitacoesEmail/' + id, Object.assign(W.conversaComMensagem(null, CELULAR_DO_TESTE, { de: 'cliente', texto: 'quantos dias de férias o funcionário tem direito?', em: '2026-12-21T12:05:00.000Z' }, PADARIA), { esperaDe: ['u1'] }));
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(() => {});
    verdade('a Legislação do DP entra na pergunta de férias', String(perguntasAoClaude[perguntasAoClaude.length - 1]).includes('• Legislação do DP — '));
  }
  {
    // 19/12/2026: com o protocolo aberto, "Passar para a IA" devolve a conversa ao robô: a resposta seguinte do cliente vai ao Claude
    const N = '553888776633';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, liberado: true });
    db._docs.set('clientes/cD', { ativo: true, codigoOrigem: '802', nome: 'Serralheria Teste', telefone: '(38) 98877-6633' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(N);
    await Z.receber(texto(N, 'menu'));
    await Z.receber(texto(N, '5'));
    verdade('o 5 abre o protocolo (antes de passar para a IA)', !!(db._docs.get('solicitacoesEmail/' + id) || {}).atendimento);
    await Z.receber(texto(N, 'preciso de uma guia'));
    saidaDoClaude = () => '{"resposta": "De qual mês você precisa?", "documentos": [], "equipe": [], "chamado": null}';
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' });
    perguntasAoClaude = [];
    const antes = sock.mandadas.length;
    saidaDoClaude = () => '{"resposta": "Certo, vou ver a de novembro.", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(N, 'de novembro, por favor'));
    igual('passou para a IA com o protocolo aberto: a resposta do cliente vai ao Claude', [perguntasAoClaude.length > 0, sock.mandadas.slice(antes).map(m => m.text)], [true, ['Certo, vou ver a de novembro.']]);
  }
  {
    // 19/12/2026: com o protocolo aberto, o "oi" mostra o menu, e o número seguinte é a opção (o receber renova o `em` do protocolo)
    const N = '553888776644';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, liberado: true });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('clientes/cC', { ativo: true, codigoOrigem: '801', nome: 'Oficina Teste', telefone: '(38) 98877-6644' });
    await Z.receber(texto(N, 'menu'));
    await Z.receber(texto(N, '5'));
    verdade('o 5 abre o protocolo (oi e o número)', !!(db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)) || {}).atendimento);
    const agoraDeVerdade = Date.now;
    let depoisDoOi = 0, antes = 0;
    try {
      Date.now = () => agoraDeVerdade() + 2 * 3600000;
      antes = sock.mandadas.length;
      await Z.receber(texto(N, 'oi'));
      depoisDoOi = sock.mandadas.length;
      verdade('protocolo aberto: o "oi" mostra o menu', /Escolha uma opção/.test(sock.mandadas.slice(antes).map(m => m.text || '').join(' ')));
      Date.now = () => agoraDeVerdade() + 2 * 3600000 + 60000;
      await Z.receber(texto(N, '1'));
    } finally { Date.now = agoraDeVerdade; }
    verdade('protocolo aberto, menu pedido depois: o "1" é a opção (o robô responde)', sock.mandadas.length > depoisDoOi);
  }

  // ---------- 6j2. o cliente responde ao documento do DP: quem recebe é o DP (08/12/2026) ----------
  for (const autoatendimento of [true, false]) {
    const { db, sock } = cenario({ autoatendimento, conversas: true, documentosDp: true, empresaDeTeste: '123' });
    db._docs.set('usuarios/u9', { nome: 'Beto', departamento: 'dp', roles: ['dp'] });
    const p = { tipo: 'whatsapp', origem: 'lote-dp', para: CELULAR_DO_TESTE, texto: 'Os documentos do DP de outubro.' };
    const ref = await db.collection('solicitacoesEmail').add(p);
    await Z.atenderPedido(p, ref, null);
    const antes = sock.mandadas.length;
    const espera = () => (db._docs.get('solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE)) || {}).esperaDe;
    await Z.receber(texto(CELULAR_DO_TESTE, 'obrigado'));
    await new Promise(ok => setTimeout(ok, 20));
    igual('o obrigado não espera ninguém (autoatendimento ' + autoatendimento + ')', espera(), []);
    // 19/12/2026: a figurinha (o joinha) também não
    await Z.receber(chega(CELULAR_DO_TESTE, { stickerMessage: {} }));
    await new Promise(ok => setTimeout(ok, 20));
    igual('a figurinha não espera ninguém (autoatendimento ' + autoatendimento + ')', espera(), []);
    await Z.receber(texto(CELULAR_DO_TESTE, 'faltou o holerite do João'));
    await new Promise(ok => setTimeout(ok, 20));
    igual('a resposta ao documento do DP espera o DP, e o robô fica quieto (autoatendimento ' + autoatendimento + ')', [espera(), sock.mandadas.length - antes], [['u9'], 0]);
  }

  // ---------- 6k. o chamado na Área do Cliente (chave chamados, 28/11/2026) ----------
  const CHAMADO_DO_CLAUDE = '{"resposta": "Pedido registrado: a equipe vai marcar as férias.", "documentos": [], "equipe": false, "chamado": {"tipo": "ferias", "titulo": "Férias do João", "texto": "Férias do João de 05/01 a 03/02"}}';
  const chamadosNa = db => [...db._docs.entries()].filter(([k]) => k.startsWith('areaClienteChamados/')).map(([, v]) => v);
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, chamados: true, empresaDeTeste: '123' });
    db._docs.set('areasClientePorEmpresa/123', { token: 'TOKEN-DA-PADARIA-123' });
    saidaDoClaude = () => CHAMADO_DO_CLAUDE;
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero marcar as férias do João de 05/01 a 03/02'));
    igual('o pedido vira chamado na Área, com o link da empresa e a marca do WhatsApp', chamadosNa(db).map(c => [c.token, c.tipo, c.titulo, c.texto]),
      [['TOKEN-DA-PADARIA-123', 'ferias', 'Férias do João', 'Férias do João de 05/01 a 03/02\n\n(pedido pelo WhatsApp)']]);
    igual('com o chamado aberto, não vira pedido para a equipe', [...db._docs.values()].filter(d => d.tipo === 'whatsapp-recebida').length, 0);
    igual('o cliente recebe a resposta do Claude', sock.mandadas[0] && sock.mandadas[0].text, 'Pedido registrado: a equipe vai marcar as férias.');
    // 22/12/2026, as provas da Sona: cada dado que o cliente completava abria outro chamado das mesmas férias
    await Z.receber(texto(CELULAR_DO_TESTE, 'são 30 dias, a partir do dia 5'));
    igual('o que o cliente completa em seguida não abre outro chamado: vai para a equipe', [chamadosNa(db).length, [...db._docs.values()].filter(d => d.tipo === 'whatsapp-recebida').length], [1, 1]);
    await Z.receber(texto(CELULAR_DO_TESTE, 'e pode ser com abono'));
    igual('na terceira mensagem também não', chamadosNa(db).length, 1);
  }
  for (const [nome, chavesDoCaso] of [['sem Área do Cliente', { chamados: true }], ['chave chamados desligada', {}]]) {
    const { db } = cenario(Object.assign({ autoatendimento: true, ia: true, empresaDeTeste: '123' }, chavesDoCaso));
    if (!chavesDoCaso.chamados) db._docs.set('areasClientePorEmpresa/123', { token: 'TOKEN-DA-PADARIA-123' });
    saidaDoClaude = () => CHAMADO_DO_CLAUDE;
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero marcar as férias do João de 05/01 a 03/02'));
    const recebidas = [...db._docs.values()].filter(d => d.tipo === 'whatsapp-recebida');
    igual(nome + ': nenhum chamado', chamadosNa(db).length, 0);
    verdade(nome + ': o pedido vai para a equipe uma vez, com o que o cliente pediu', recebidas.length === 1 && /Férias do João/.test(recebidas[0].ultimaResposta));
  }

  // ---------- 6l. a pesquisa de satisfação (chave avaliacao, 28/11/2026) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, avaliacao: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const id = 'nadsTarefasDelegadas/' + W.idDaTarefaDoWhatsapp('123', Date.now());
    const w0 = db._docs.get(id) && db._docs.get(id).whatsapp;
    igual('a tarefa guarda o número e a nota pendente', w0 && [w0.numero, w0.avaliacao], [CELULAR_DO_TESTE, 'pendente']);
    igual('tarefa aberta: ainda não pergunta', await Z.rodarAvaliacoes(Date.now()), 0);
    db._docs.set(id, Object.assign({}, db._docs.get(id), { status: 'concluida' }));
    await Z.rodarRespostasDasTarefas(Date.now());   // concluída sem a resposta ao cliente: a nota já pode ir
    igual('concluída: a pergunta vai para a fila', await Z.rodarAvaliacoes(Date.now()), 1);
    const [caminho, p] = pendentes(db).find(([, x]) => x.origem === 'avaliacao') || [];
    verdade('a pergunta vai ao número que pediu, com a empresa', !!p && p.para === CELULAR_DO_TESTE && p.texto.includes('*Padaria Boa*') && /1 a 5/.test(p.texto));
    await Z.atenderPedido(p, db.doc(caminho), null);
    igual('não pergunta de novo', await Z.rodarAvaliacoes(Date.now()), 0);
    const antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '5 muito bom'));
    const w = db._docs.get(id).whatsapp;
    igual('a nota e o comentário ficam na tarefa', [w.avaliacao, w.nota, w.comentario], ['respondida', 5, 'muito bom']);
    igual('o cliente recebe o obrigado (o 5 não é opção do menu)', sock.mandadas.slice(antes).map(m => m.text), [W.obrigadoPelaNota(5)]);
    verdade('a nota aparece em Respostas', [...db._docs.values()].some(d => d.tipo === 'whatsapp-recebida' && d.origem === 'avaliacao' && d.ultimaResposta === 'Nota 5: muito bom'));
    await Z.receber(texto(CELULAR_DO_TESTE, '3'));
    verdade('depois da nota, o número volta a ser a opção do menu', (sock.mandadas[sock.mandadas.length - 1].text || '').startsWith('Não achamos os documentos do DP'));
  }
  {
    const { db } = cenario({ autoatendimento: true, avaliacao: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const id = 'nadsTarefasDelegadas/' + W.idDaTarefaDoWhatsapp('123', Date.now());
    db._docs.set(id, Object.assign({}, db._docs.get(id), { status: 'cancelada' }));
    igual('tarefa cancelada: não pergunta', await Z.rodarAvaliacoes(Date.now()), 0);
    igual('e sai da lista', db._docs.get(id).whatsapp.avaliacao, 'nao');
  }

  // ---------- 6l2. os avisos internos aos admins (19/12/2026): nota baixa, chip que cai e o resumo só com o chip conectado ----------
  {
    const { db } = cenario({ autoatendimento: true, avaliacao: true, empresaDeTeste: '123' });
    const celular = [];
    Z.prepararAvisosParaOTeste({ enviarPara: async (uids, titulo, corpo) => { celular.push({ uids, titulo, corpo }); return 1; } });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const id = 'nadsTarefasDelegadas/' + W.idDaTarefaDoWhatsapp('123', Date.now());
    db._docs.set(id, Object.assign({}, db._docs.get(id), { status: 'concluida' }));
    await Z.rodarRespostasDasTarefas(Date.now());
    await Z.rodarAvaliacoes(Date.now());
    const [caminho, p] = pendentes(db).find(([, x]) => x.origem === 'avaliacao') || [];
    await Z.atenderPedido(p, db.doc(caminho), null);
    await Z.receber(texto(CELULAR_DO_TESTE, '2 demorou muito'));
    await new Promise(r => setTimeout(r, 0));
    igual('nota 2: push só aos admins, com a empresa e o comentário', celular.filter(c => /nota 2/.test(c.titulo)).map(c => [c.uids.join(','), c.titulo, c.corpo]), [['u2', 'WhatsApp: nota 2 de Padaria Boa', 'demorou muito']]);
  }
  {
    const { db } = cenario({ autoatendimento: true, resumoDoDia: true, empresaDeTeste: '123' });
    const celular = [];
    Z.prepararAvisosParaOTeste({ enviarPara: async (uids, titulo, corpo, tag) => { celular.push({ uids, titulo, corpo, tag }); return 1; } });
    const espera = () => new Promise(r => setTimeout(r, 120));   // a espera da queda no teste é de 30 ms
    // queda curta (a religação normal): reconectou antes da espera, nenhum push
    Z.gravarEstado({ situacao: 'conectando', motivo: 'a conexão caiu (428); tentando de novo' });
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
    await espera();
    igual('queda curta: sem push de "caiu" nem de "voltou"', celular.length, 0);
    // a queda pedida pelo botão de desconectar não avisa
    Z.gravarEstado({ situacao: 'desconectado', numero: '553800000000', motivo: 'desconectado por Nilma' }, true);
    await espera();
    igual('desconectar pelo admin: sem push', celular.length, 0);
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
    Z.gravarEstado({ situacao: 'desconectado', numero: '553800000000', motivo: 'a conexão foi perdida' });
    igual('o chip caiu agora: ainda não avisa', celular.length, 0);
    await espera();
    igual('o chip continua fora: push aos admins, com tag própria', celular.map(c => [c.uids.join(','), c.titulo, c.tag]), [['u2', 'WhatsApp do robô caiu', 'whatsapp-chip']]);
    Z.gravarEstado({ situacao: 'conectando', motivo: '' });
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
    await espera();
    igual('reconectou: um "voltou"', celular.map(c => c.titulo), ['WhatsApp do robô caiu', 'WhatsApp do robô voltou']);
    Z.gravarEstado({ situacao: 'desconectado', numero: '553800000000', motivo: 'de novo' });
    await espera();
    igual('caiu de novo dentro de 6 h: não repete', celular.length, 2);
    const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    igual('chip caído: o resumo não é marcado como enviado', [await Z.rodarResumo(Date.parse(hoje + 'T22:00:00Z')), pendentes(db).length], [false, 0]);
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
    igual('conectado: o resumo vai para a fila', await Z.rodarResumo(Date.parse(hoje + 'T22:00:00Z')), true);
  }
  {
    // 19/12/2026: o robô religado (VM reiniciada) com a sessão vencida nunca chega a conectado: avisa do mesmo jeito
    cenario({ autoatendimento: true, empresaDeTeste: '123' });
    const celular = [];
    Z.prepararAvisosParaOTeste({ enviarPara: async (uids, titulo, corpo, tag) => { celular.push({ uids, titulo, corpo, tag }); return 1; } });
    Z.gravarEstado({ situacao: 'desligado', motivo: '' }, true);
    Z.gravarEstado({ situacao: 'conectando', motivo: '' });
    Z.gravarEstado({ situacao: 'desconectado', motivo: 'a conexão foi perdida: peça o QR code de novo na Central dos robôs' });
    await new Promise(r => setTimeout(r, 120));
    igual('ligou e não conectou: push aos admins', celular.map(c => c.titulo), ['WhatsApp do robô caiu']);
    Z.gravarEstado({ situacao: 'conectado', numero: '553800000000', motivo: '' });
  }

  // ---------- 6m. o resumo do dia (chave resumoDoDia, 28/11/2026) ----------
  {
    const { db } = cenario({ autoatendimento: true, resumoDoDia: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    igual('antes das 18h não manda', await Z.rodarResumo(Date.parse(hoje + 'T13:00:00Z')), false);
    igual('às 19h: o resumo vai para a fila', await Z.rodarResumo(Date.parse(hoje + 'T22:00:00Z')), true);
    const p = pendentes(db).map(([, x]) => x).find(x => x.origem === 'resumoDoDia');
    // o 4 do menu é o Fiscal desde 10/12/2026 (um número só para o escritório)
    verdade('para o escritório, com o dia contado', !!p && p.para === ESCRITORIO && p.texto.includes('1 cliente(s) escreveram (2 mensagens); o robô respondeu 2 vez(es)') &&
      p.texto.includes('1 pedido(s) para a equipe:') && p.texto.includes('Padaria Boa: pediu para falar com o Fiscal'));
    igual('uma vez por dia', await Z.rodarResumo(Date.parse(hoje + 'T23:00:00Z')), false);
  }
  {
    const { db } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    igual('chave resumoDoDia desligada: não conta nem manda', [await Z.rodarResumo(Date.now() + 864e5), fs.existsSync(path.join(pasta, 'whatsapp-resumo.json')), pendentes(db).length], [false, false, 0]);
  }

  // ---------- 6n. o simulador da Central (30/11/2026): o autoatendimento de verdade, sem mandar nada ----------
  {
    const { db, sock } = cenario({});
    const antes = db._docs.size;
    const sim = (texto, extra) => Z.atenderSimulacao(Object.assign({ tipo: W.TIPO_DA_SIMULACAO, sessao: 'sessaoA', codigo: '123', criadoPorUid: 'u2', criadoPor: 'Nilma', texto }, extra || {}));
    const r1 = await sim('oi');
    verdade('com tudo desligado, a simulação mostra o menu da empresa escolhida', r1.status === 'concluido' && r1.saidas[0].tipo === 'texto' && r1.saidas[0].texto.includes('Escolha uma opção') && r1.saidas[0].texto.includes('Padaria Boa'));
    verdade('e avisa que o autoatendimento está desligado', r1.avisos.some(a => /Autoatendimento está desligado/.test(a)));
    const r2 = await sim('1');
    verdade('a mesma sessão continua no menu: o 1 traz as guias pelo nome', r2.saidas.some(x => x.tipo === 'arquivo' && /^Guia Outubro 2026/.test(x.texto)));
    igual('nada sai pelo WhatsApp', sock.mandadas.length, 0);
    igual('nada é gravado no banco', db._docs.size, antes);
    const outra = await sim('1', { sessao: 'sessaoB' });
    verdade('outra sessão começa do zero', outra.saidas[0] && outra.saidas[0].texto.includes('Escolha uma opção'));
    const arq = path.join(pasta, 'whatsapp-atendimento.json');
    verdade('a conversa simulada não vai para o arquivo do autoatendimento', !fs.existsSync(arq) || !fs.readFileSync(arq, 'utf8').includes('simulacao'));
    let erro = '';
    try { await sim('oi', { criadoPorUid: 'u1' }); } catch (e) { erro = e.message; }
    verdade('quem não é admin não simula', /administrador/.test(erro));
    erro = '';
    try { await sim('oi', { codigo: '999' }); } catch (e) { erro = e.message; }
    verdade('empresa fora dos ativos é recusada', /999/.test(erro));
  }
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, chamados: true, empresaDeTeste: '123' });
    db._docs.set('areasClientePorEmpresa/123', { token: 'TOKEN-DA-PADARIA-123' });
    const antes = db._docs.size;
    saidaDoClaude = () => CHAMADO_DO_CLAUDE;
    const r = await Z.atenderSimulacao({ sessao: 'sessaoC', codigo: '123', criadoPorUid: 'u2', texto: 'quero marcar as férias do João de 05/01 a 03/02' });
    igual('o Claude de verdade escreve; o chamado vira nota', r.saidas.map(x => x.tipo), ['texto', 'nota']);
    verdade('a nota diz o chamado que abriria', /Abriria um chamado \(ferias\)/.test(r.saidas[1].texto));
    igual('nenhum chamado, nenhum WhatsApp, nada gravado', [chamadosNa(db).length, sock.mandadas.length, db._docs.size], [0, 0, antes]);
    saidaDoClaude = () => '{"resposta": "A equipe vai verificar, tá?", "documentos": [], "equipe": true}';
    const r2 = await Z.atenderSimulacao({ sessao: 'sessaoC', codigo: '123', criadoPorUid: 'u2', texto: 'o valor do DAS está errado' });
    verdade('o Claude chamando a equipe vira a nota do aviso, sem tarefa', r2.saidas.some(x => x.tipo === 'nota' && /Avisaria a equipe/.test(x.texto)) && db._docs.size === antes);
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    verdade('depois da simulação, o número de teste de verdade recebe pelo chip', sock.mandadas.length > 0);
  }

  // ---------- 6n2. o "oi" depois de encerrado (22/12/2026, "eu mandei um oi e abriu um trem pro contabil") ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, iaCuida: true, equipe: true, conversas: true, empresaDeTeste: '123' });
    db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    db._docs.set('usuarios/u2', { nome: 'Nilma', nivel: 'diretor', roles: ['staff', 'admin'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE), doc = () => db._docs.get('solicitacoesEmail/' + id);
    let pergunta = '';
    saidaDoClaude = p => { pergunta = String(p); return '{"resposta": "Vou passar para a equipe.", "documentos": [], "equipe": ["certidão da empresa"], "chamado": null}'; };
    await Z.receber(texto(CELULAR_DO_TESTE, 'preciso da certidão da empresa'));
    const p1 = doc().atendimento.protocolo;
    igual('o pedido de verdade abre o atendimento', doc().atendimento.status, 'aberto');
    await Z.atenderAcao({ acao: 'encerrar', conversa: id, criadoPor: 'Vitor', criadoPorUid: doc().atendimento.responsaveis[0] || 'u1' });
    saidaDoClaude = p => { pergunta = String(p); return '{"resposta": "Oi! Se quiser, já pode adiantar o assunto por aqui.", "documentos": [], "equipe": ["Falar com Vitor"], "chamado": null}'; };
    const antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, 'Oi'));
    igual('o "Oi" recebe só o cumprimento, sem protocolo novo', [sock.mandadas.slice(antes).map(m => m.text), doc().atendimento.protocolo, doc().atendimento.status], [['Oi! Se quiser, já pode adiantar o assunto por aqui.'], p1, 'encerrado']);
    verdade('a IA não relê o pedido encerrado', !pergunta || (!pergunta.includes('preciso da certidão') && pergunta.includes('já foi tratado')));
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero ver o balanço do ano passado'));
    igual('um pedido novo depois do "Oi" abre outro atendimento', [doc().atendimento.protocolo !== p1, doc().atendimento.status], [true, 'aberto']);
  }

  // ---------- 6o. avisar a equipe (30/11/2026): a lista, o aviso ao cliente, o segundo pedido e a chave ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, equipe: true, empresaDeTeste: '123' });
    const celular = [];
    Z.prepararAvisosParaOTeste({ enviarPara: async (uids, titulo, corpo) => { celular.push({ uids, titulo, corpo }); return 1; } });
    saidaDoClaude = () => '{"resposta": "Não encontrei o DARF do INSS de janeiro.", "documentos": [], "equipe": ["DARF do INSS de janeiro", "INSS que veio alto"], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'cadê o darf do inss? e veio alto'));
    const msg = sock.mandadas[0] && sock.mandadas[0].text;
    verdade('o cliente recebe a resposta e o aviso com a lista', msg && msg.startsWith('Não encontrei o DARF do INSS de janeiro.\n\n📌 *Passei para a equipe do escritório:*\n• DARF do INSS de janeiro\n• INSS que veio alto'));
    const tarefas = () => [...db._docs.entries()].filter(([k]) => /^nadsTarefasDelegadas\/whatsapp-/.test(k)).map(([, v]) => v);
    igual('a tarefa leva a lista no título', tarefas().map(x => x.titulo), ['WhatsApp: Padaria Boa — DARF do INSS de janeiro (+1)']);
    verdade('e nos detalhes', /O que ver:\n• DARF do INSS de janeiro\n• INSS que veio alto/.test(tarefas()[0].descricao));
    await new Promise(r => setTimeout(r, 0));
    igual('o responsável recebe o aviso no celular', celular.map(c => [c.uids.join(','), c.titulo, c.corpo]), [['u1', 'WhatsApp: Padaria Boa', 'DARF do INSS de janeiro · INSS que veio alto']]);
    const registro = [...db._docs.values()].find(d => d.tipo === 'whatsapp-recebida');
    igual('o registro em Respostas leva a lista', registro && registro.ultimaResposta, 'DARF do INSS de janeiro; INSS que veio alto');
    // concluída e o cliente pede de novo no mesmo dia: volta a pendente, com o novo pedido
    const id = [...db._docs.keys()].find(k => /^nadsTarefasDelegadas\/whatsapp-/.test(k));
    db._docs.set(id, Object.assign({}, db._docs.get(id), { status: 'concluida', concluidaEm: 'x' }));
    saidaDoClaude = () => '{"resposta": "Não achei o boleto.", "documentos": [], "equipe": ["boleto de janeiro"], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'e o boleto de janeiro?'));
    await new Promise(r => setTimeout(r, 0));
    const t2 = tarefas();
    verdade('o segundo pedido entra na mesma tarefa e a reabre', t2.length === 1 && t2[0].status === 'pendente' && t2[0].concluidaEm === '' && /— Novo pedido às \d\dh\d\d —\n• boleto de janeiro/.test(t2[0].descricao) && /Novo pedido pelo WhatsApp: boleto de janeiro/.test(t2[0].historico.slice(-1)[0].texto));
    igual('e avisa no celular de novo', celular.length === 2 && celular[1].titulo, 'WhatsApp: Padaria Boa pediu de novo');
    Z.prepararAvisosParaOTeste(null);
  }
  {
    const { db, sock } = cenario({ autoatendimento: true, ia: true, equipe: false, empresaDeTeste: '123' });
    saidaDoClaude = () => '{"resposta": "Não encontrei o DARF.", "documentos": [], "equipe": ["DARF do INSS"], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'cadê o darf?'));
    verdade('chave equipe desligada: o cliente recebe o WhatsApp do escritório, sem "passei"', sock.mandadas[0] && /Para isso, fale com a equipe pelo WhatsApp do escritório/.test(sock.mandadas[0].text) && !/Passei/.test(sock.mandadas[0].text));
    igual('e ninguém é avisado (nem registro, nem tarefa)', [...db._docs.entries()].filter(([k, v]) => v.tipo === 'whatsapp-recebida' || /^nadsTarefasDelegadas\/whatsapp-/.test(k)).length, 0);
  }
  {
    const { db, sock } = cenario({ autoatendimento: true, equipe: false, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    verdade('chave desligada: o 4 manda chamar o escritório', sock.mandadas[1] && /Para falar com a equipe do escritório, chame no WhatsApp/.test(sock.mandadas[1].text));
    igual('sem registro nem tarefa', [...db._docs.entries()].filter(([k, v]) => v.tipo === 'whatsapp-recebida' || /^nadsTarefasDelegadas\/whatsapp-/.test(k)).length, 0);
    verdade('sem o Claude, o menu não tem a dica de escrever', sock.mandadas[0] && !/Se preferir, escreva/.test(sock.mandadas[0].text));
  }

  // ---------- 6p. só número de cliente, o freio do áudio e a resposta da tarefa (30/11/2026) ----------
  {
    const { sock } = cenario({ autoatendimento: true, audio: true, liberado: true });
    await Z.receber(chega('5511911112222', { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    igual('áudio de quem não é cliente: nada (nem baixa)', sock.mandadas.length, 0);
  }
  {
    const { sock } = cenario({ autoatendimento: true, audio: true, empresaDeTeste: '123' });
    for (let i = 0; i < W.LIMITE_DE_AUDIOS_POR_NUMERO; i++) await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    const antes = sock.mandadas.length;
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    igual('passou o limite do dia: pede para escrever', sock.mandadas.length === antes + 1 && sock.mandadas[antes].text, W.TEXTO_AUDIO_DEMAIS);
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    igual('e só uma vez no dia', sock.mandadas.length, antes + 1);
  }
  {
    const { sock } = cenario({ autoatendimento: true, audio: true, empresaDeTeste: '123' });
    transcricaoFalha = true;
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    await Z.receber(chega(CELULAR_DO_TESTE, { audioMessage: { mimetype: 'audio/ogg', seconds: 5 } }));
    igual('o Gemini sem cota: o cliente fica sabendo, uma vez', sock.mandadas.map(m => m.text), [W.TEXTO_AUDIO_FALHOU]);
  }
  {
    const { db, sock } = cenario({ autoatendimento: true, avaliacao: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const id = [...db._docs.keys()].find(k => /^nadsTarefasDelegadas\/whatsapp-/.test(k));
    const t0 = db._docs.get(id);
    verdade('a tarefa nasce com a resposta pendente', t0 && t0.whatsapp && t0.whatsapp.resposta === 'pendente' && !!t0.whatsapp.respostaDesde);
    igual('aberta, nada vai ao cliente', await Z.rodarRespostasDasTarefas(Date.now()), 0);
    // concluída com a resposta escrita ao concluir (o parecer com o prefixo)
    const depois = new Date(Date.now() + 1000).toISOString();
    db._docs.set(id, Object.assign({}, t0, { status: 'concluida', pareceres: [{ por: 'Vitor Lima', em: depois, texto: W.PREFIXO_DA_RESPOSTA_AO_CLIENTE + 'Conferimos: o INSS está certo.' }] }));
    igual('a avaliação espera a resposta ir primeiro', await Z.rodarAvaliacoes(Date.now()), 0);
    igual('concluída com a resposta: vai para a fila', await Z.rodarRespostasDasTarefas(Date.now()), 1);
    const pedido = pendentes(db).map(([, v]) => v).find(v => v.origem === 'tarefa');
    verdade('o pedido leva a resposta, o nome e a origem tarefa', pedido && pedido.texto.includes('Conferimos: o INSS está certo.') && pedido.texto.includes('— Vitor') && pedido.criadoPor === 'Vitor Lima');
    igual('a tarefa marca enviada', db._docs.get(id).whatsapp.resposta, 'enviada');
    igual('e aí a nota é perguntada', await Z.rodarAvaliacoes(Date.now()), 1);
    igual('nada direto pelo socket (vai pela fila)', sock.mandadas.filter(m => /Conferimos/.test(m.text || '')).length, 0);
  }
  {
    const { db } = cenario({ autoatendimento: true, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    const id = [...db._docs.keys()].find(k => /^nadsTarefasDelegadas\/whatsapp-/.test(k));
    db._docs.set(id, Object.assign({}, db._docs.get(id), { status: 'concluida', pareceres: [{ por: 'Vitor', em: new Date().toISOString(), texto: 'nota interna' }] }));
    await Z.rodarRespostasDasTarefas(Date.now());
    igual('concluída sem a resposta ao cliente: nada vai, marca sem-resposta', [db._docs.get(id).whatsapp.resposta, pendentes(db).length], ['sem-resposta', 0]);
  }

  {
    const { db } = cenario({ autoatendimento: true, tarefaDaEquipe: false, empresaDeTeste: '123' });
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await Z.receber(texto(CELULAR_DO_TESTE, '4'));
    igual('chave da tarefa desligada: o registro fica, a tarefa não', [[...db._docs.values()].filter(d => d.tipo === 'whatsapp-recebida').length, [...db._docs.keys()].filter(k => /^nadsTarefasDelegadas\/whatsapp-/.test(k)).length], [1, 0]);
  }

  // ---------- 6q. cobrar os documentos pelo WhatsApp (30/11/2026) ----------
  {
    const { db } = cenario({ cobranca: true });
    db._docs.set('usuarios/u3', { nome: 'Ana', roles: ['staff', 'contabil'] });
    db._docs.set('documentosMensal/c1_2026-10', { clienteId: 'c1', extrato: true, cobrancas: [{ em: '2026-11-05T12:00:00.000Z', canal: 'robo' }] });
    const r = await Z.atenderCobranca({ codigo: '123', competencia: '2026-10', criadoPorUid: 'u3', criadoPor: 'Ana' });
    const pedido = pendentes(db).map(([, v]) => v).find(v => v.origem === 'cobranca');
    verdade('vai para a fila com o que falta (sem o extrato, que já veio)', !!pedido && pedido.texto.includes('outubro de 2026') && pedido.texto.includes('• Comprovante') && !pedido.texto.includes('• Extrato'));
    verdade('trava fechada: vai ao escritório como teste', pedido && pedido.teste === true && /teste/.test(r.resumo));
    const cobs = db._docs.get('documentosMensal/c1_2026-10').cobrancas;
    igual('fica registrado como cobrança do mês (canal whatsapp), sem perder a de antes', [cobs.length, cobs[1].canal, cobs[1].por, cobs[0].canal], [2, 'whatsapp', 'Ana', 'robo']);
    let erro = '';
    try { await Z.atenderCobranca({ codigo: '123', competencia: '2026-10', criadoPorUid: 'u2x' }); } catch (e) { erro = e.message; }
    verdade('quem não é da equipe não cobra', /equipe/.test(erro));
  }
  {
    cenario({});
    let erro = '';
    try { await Z.atenderCobranca({ codigo: '123', competencia: '2026-10', criadoPorUid: 'u2' }); } catch (e) { erro = e.message; }
    verdade('chave desligada: não cobra', /desligada/.test(erro));
  }

  // ---------- 6r. o áudio no simulador (30/11/2026) ----------
  {
    const { db, sock } = cenario({ autoatendimento: true, audio: true, ia: true });
    saidaDoClaude = p => (p.includes('me manda o das') ? '{"resposta": "Segue o DAS.", "documentos": [], "equipe": []}' : null);
    const ref = db.doc('solicitacoesEmail/simaudio');
    await ref.collection('partes').doc('0').set({ dados: Buffer.from('RIFF-audio-de-mentira').toString('base64') });
    const r = await Z.atenderSimulacao({ sessao: 'sessaoAudio', codigo: '123', criadoPorUid: 'u2', texto: '', anexo: { nome: 'audio.wav', mime: 'audio/wav', partes: 1 } }, ref);
    igual('o áudio é transcrito e segue como texto', r.saidas.map(x => x.tipo + ':' + x.texto), ['nota:Áudio transcrito pelo Gemini: "me manda o das"', 'texto:Segue o DAS.']);
    igual('os pedaços do áudio são apagados e nada sai pelo WhatsApp', [[...db._docs.keys()].filter(k => k.startsWith('solicitacoesEmail/simaudio/partes')).length, sock.mandadas.length], [0, 0]);
  }
  {
    const { db } = cenario({ autoatendimento: true, audio: true });
    transcricaoFalha = true;
    const ref = db.doc('solicitacoesEmail/simaudio2');
    await ref.collection('partes').doc('0').set({ dados: Buffer.from('x').toString('base64') });
    const r = await Z.atenderSimulacao({ sessao: 'sessaoAudio2', codigo: '123', criadoPorUid: 'u2', anexo: { mime: 'audio/wav', partes: 1 } }, ref);
    verdade('o Gemini sem cota aparece na simulação', /O Gemini não transcreveu o áudio: 429/.test(r.saidas[0].texto));
  }

  // ---------- 6s. os documentos do DP pelo WhatsApp (30/11/2026): os PDFs, e a espera no limite do chip ----------
  {
    const DP = require('./envios-do-dp');
    const { db, sock } = cenario({ documentosDp: true, liberado: true });
    const r = await DP.avisarDpPeloWhatsapp(db, { codigo: '123', competencia: '2026-10', empresa: 'Padaria Boa', clienteId: 'c1',
      arquivos: [{ id: 'drvFolha', nome: 'Folha de pagamento 10-2026.pdf' }, { id: 'drvFgts', nome: 'FGTS 10-2026.pdf' }, { id: 'drvX', nome: 'planilha.xlsx' }], criadoPor: 'Ana' });
    const peds = pendentes(db).filter(([, v]) => v.origem === 'envio-dp').sort((a, b) => a[1].ordem - b[1].ordem);
    igual('um pedido por PDF (a planilha fica de fora), o primeiro com a mensagem', [r.pedidos && r.pedidos.length, peds.map(([, v]) => v.arquivoDrive.id), /documentos do (DP|Departamento Pessoal) de outubro de 2026/.test(peds[0][1].texto), peds[1][1].texto.includes('FGTS 10-2026') && !peds[1][1].texto.includes('.pdf')], [2, ['drvFolha', 'drvFgts'], true, true]);
    await Z.atenderPedido(peds[0][1], db.doc(peds[0][0]), null);
    const m = sock.mandadas[0];
    igual('o PDF do Drive vai com a legenda e o nome do pedido', [m && m.fileName, m && m.document.toString(), m && /outubro de 2026/.test(m.caption)], ['Folha de pagamento 10-2026.pdf', '%PDF-guia-drvFolha', true]);
    // o limite do chip: o pedido que pode esperar volta para a fila em vez de dar erro
    const comum = { tipo: 'whatsapp', para: ESCRITORIO, texto: 'oi' };
    for (let i = 0; i < 40; i++) { try { await Z.atenderPedido(comum, db.doc('solicitacoesEmail/cheio' + i), null); } catch (e) { break; } }
    const espera = await Z.atenderPedido(peds[1][1], db.doc(peds[1][0]), null);
    verdade('no limite, o PDF do DP espera na fila (pendente, com esperarAte)', espera.status === 'pendente' && W.aindaEspera(espera, Date.now()) && /por hora/.test(espera.aguardando));
    let erro = '';
    try { await Z.atenderPedido(comum, db.doc('solicitacoesEmail/cheioX'), null); } catch (e) { erro = e.message; }
    verdade('o pedido comum continua dando o erro do limite', /por hora/.test(erro));
  }
  {
    const DP = require('./envios-do-dp');
    const { db } = cenario({});
    const r = await DP.avisarDpPeloWhatsapp(db, { codigo: '123', competencia: '2026-10', empresa: 'Padaria Boa', clienteId: 'c1', arquivos: [{ id: 'a', nome: 'a.pdf' }] });
    igual('chave desligada: nada', [r.semEnvio, pendentes(db).length], ['a chave Documentos do DP está desligada', 0]);
    verdade('o lote do DP sabe antes: a chave desligada', /desligado/.test(await DP.motivoSemWhatsapp(db, 'c1')));
    const ligada = cenario({ documentosDp: true }).db;
    ligada._docs.set('clientes/semfone', { ativo: true, codigoOrigem: '9', nome: 'Sem Fone' });
    igual('e o telefone que falta', [await DP.motivoSemWhatsapp(ligada, 'c1'), /sem WhatsApp/.test(await DP.motivoSemWhatsapp(ligada, 'semfone')), /sem WhatsApp/.test(await DP.motivoSemWhatsapp(ligada, ''))], ['', true, true]);
    // o WhatsApp do Contato da empresa vale para o lote do DP (09/12/2026)
    ligada._docs.set('cadastro/k9', { codigo: 9, contato: { whatsapp: '38988887777' } });
    igual('o lote do DP vê o WhatsApp do Contato', await DP.motivoSemWhatsapp(ligada, 'semfone', '9'), '');
    // um cumprimento só por cliente no lote (09/12/2026, a RDS com 11/2026 e 12/2026: "foi repetido o texto")
    const r1 = await DP.avisarDpPeloWhatsapp(ligada, { codigo: '123', competencia: '2026-12', empresa: 'Padaria Boa', clienteId: 'c1', arquivos: [{ id: 'h', nome: 'HONORARIOS.pdf' }], resumo: { competencias: ['2026-12', '2026-11'], quantos: 3 }, semEmail: true });
    const r2 = await DP.avisarDpPeloWhatsapp(ligada, { codigo: '123', competencia: '2026-11', empresa: 'Padaria Boa', clienteId: 'c1', arquivos: [{ id: 'd', nome: 'DARF.pdf' }, { id: 'p', nome: 'PRO.pdf' }], semSaudacao: true, semEmail: true });
    const textos = r1.pedidos.concat(r2.pedidos).map(id => ligada._docs.get('solicitacoesEmail/' + id).texto);
    verdade('o primeiro fala dos dois meses e dos 3 arquivos', /novembro e dezembro de 2026/.test(textos[0]) && textos[0].includes('(3 arquivos)'));
    verdade('os outros vão só com a legenda, sem outro cumprimento', textos.length === 3 && textos.slice(1).every(t => !/novembro|dezembro|Padaria Boa!/.test(t.replace(/^\[TESTE[^\]]*\]\s*/, ''))));
  }

  // ---------- 6t. o digitando e a pausa longa (30/11/2026) ----------
  {
    const { db, sock } = cenario({ guias: true, liberado: true });
    const p = { tipo: 'whatsapp', para: ESCRITORIO, texto: 'As guias de outubro chegaram.' };
    await Z.atenderPedido(p, db.doc('solicitacoesEmail/d1'), null);
    igual('antes da mensagem, o "digitando" e depois o "parou"', sock.presencas, ['composing@' + ESCRITORIO, 'paused@' + ESCRITORIO]);
    esperas = [];
    for (let i = 0; i < 14; i++) await Z.atenderPedido(p, db.doc('solicitacoesEmail/d' + (i + 2)), null);
    verdade('no meio do lote, uma pausa longa (3 a 8 min)', esperas.some(ms => ms >= 3 * 60000 && ms <= 8 * 60000));
  }

  // ---------- 6t1. o "digitando…" enquanto a IA prepara a resposta (22/12/2026) ----------
  {
    const { sock } = cenario({ autoatendimento: true, conversas: true, liberado: true, ia: true });
    let naHoraDaIa = null;
    saidaDoClaude = () => { naHoraDaIa = sock.presencas.slice(); return '{"resposta": "O DAS de novembro vence dia 20.", "documentos": [], "equipe": [], "chamado": null}'; };
    await Z.receber(texto('553899991234', 'que dia vence o DAS?'));
    await new Promise(ok => setTimeout(ok, 30));
    const N = '553899991234';
    igual('enquanto a IA pensa, o cliente já vê o "digitando…" (o robô fica online para ele aparecer)', naHoraDaIa, ['available@', 'composing@' + N]);
    igual('a resposta sai e o robô volta a ficar offline', [sock.mandadas.length, sock.presencas.slice(-2)], [1, ['paused@' + N, 'unavailable@']]);
    // a IA calada: o "digitando…" também para
    const outro = cenario({ autoatendimento: true, conversas: true, liberado: true, ia: true });
    saidaDoClaude = () => null;
    await Z.receber(texto('553899991234', 'que dia vence o DAS?'));
    await new Promise(ok => setTimeout(ok, 30));
    verdade('sem resposta da IA, o "digitando…" não fica preso', outro.sock.presencas.includes('unavailable@') && outro.sock.presencas.lastIndexOf('unavailable@') > outro.sock.presencas.lastIndexOf('available@'));
  }

  // ---------- 6u. num lote, nunca a mesma cara (30/11/2026) ----------
  {
    const DP = require('./envios-do-dp');
    const { db } = cenario({ documentosDp: true, liberado: true });
    for (let i = 0; i < 40; i++) {
      db._docs.set('clientes/lote' + i, { ativo: true, codigoOrigem: String(900 + i), nome: 'Empresa Lote ' + i, telefone: '(38) 9' + String(80000000 + i) });
      await DP.avisarDpPeloWhatsapp(db, { codigo: String(900 + i), competencia: '2026-10', empresa: 'Empresa Lote ' + i, clienteId: 'lote' + i, arquivos: [{ id: 'f' + i, nome: 'Folha de pagamento 10-2026.pdf' }, { id: 'g' + i, nome: 'FGTS 10-2026.pdf' }] });
    }
    const textos = pendentes(db).map(([, v]) => v).filter(v => v.origem === 'envio-dp');
    const primeiros = textos.filter(v => v.ordem === 0).map(v => W.assinaturaDaMensagem(v.texto, [v.clienteNome]));
    const legendas = textos.filter(v => v.ordem === 1).map(v => W.assinaturaDaMensagem(v.texto, [v.clienteNome]));
    igual('40 clientes: 40 mensagens com caras diferentes', [primeiros.length, new Set(primeiros).size], [40, 40]);
    igual('e as legendas do 2º PDF também', [legendas.length, new Set(legendas).size], [40, 40]);
  }

  // ---------- 6v. a Entrega do DP decide quem recebe pelo WhatsApp (30/11/2026) ----------
  {
    const EC = require('./econtador');
    const { db } = cenario({});
    db._docs.set('cadastro/kw', { codigo: 777, dp: { entrega: 'E-mail', porCompetencia: { '2026-10': { entrega: 'WhatsApp' } } } });
    igual('a Entrega vale da competência em diante', [await EC.entregaDoDp(db, '777', '2026-09'), await EC.entregaDoDp(db, '777', '2026-11')], ['E-mail', 'WhatsApp']);
  }

  // ---------- 7. o freio ----------
  {
    const { db } = cenario({ guias: true });
    const p = { tipo: 'whatsapp', para: ESCRITORIO, texto: 'oi' };
    for (let i = 0; i < W.MAX_RESPOSTAS_POR_PEDIDO + 10; i++) await Z.atenderPedido(p, db.doc('solicitacoesEmail/f' + i), null);
    let erro = '';
    try { await Z.atenderPedido(p, db.doc('solicitacoesEmail/fim'), null); } catch (e) { erro = e.message; }
    verdade('o 31º da hora é recusado', /por hora/.test(erro));
  }

  // =====================================================================================================================
  // ---------- CAÇA AOS BUGS (21/12/2026): cada teste abaixo descreve o comportamento CERTO; se falha, é bug ----------
  // =====================================================================================================================
  const pausaB = () => new Promise(ok => setTimeout(ok, 30));
  const comTransacao = db => { db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) }); };

  // 21/12/2026, achado pelos agentes (A): com a chave iaCuida o cliente nunca vê o menu, mas o número que ele digita depois da resposta da IA vira opção do menu
  {
    const { sock } = cenario({ autoatendimento: true, ia: true, iaCuida: true, empresaDeTeste: '123' });
    saidaDoClaude = () => '{"resposta": "Claro! Quantos funcionários você vai admitir?", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'quero admitir funcionarios este mes'));
    const antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '2'));
    const depois = sock.mandadas.slice(antes);
    igual('BUG-A iaCuida: o "2" que responde à pergunta da IA não pode mandar o boleto de honorários (opção 2 de um menu que o cliente não viu)',
      depois.some(m => m.mimetype === 'application/pdf'), false);
    igual('BUG-A iaCuida: o "2" que responde à pergunta da IA vai à IA', perguntasAoClaude.length, 2);
  }

  // 21/12/2026, achado pelos agentes (B): a mensagem nova do cliente é cortada em 400 letras na pergunta à IA (o fim, onde costuma estar a pergunta, some)
  {
    cenario({ autoatendimento: true, ia: true, empresaDeTeste: '123' });
    saidaDoClaude = () => '{"resposta": "ok", "documentos": [], "equipe": [], "chamado": null}';
    const longa = 'Bom dia, tudo bem? ' + 'Estou explicando o contexto da empresa com bastante detalhe. '.repeat(7) + 'PERGUNTA FINAL: qual o vencimento do DAS de novembro?';
    await Z.receber(texto(CELULAR_DO_TESTE, longa));
    verdade('BUG-B a mensagem nova (' + longa.length + ' letras) chega inteira à IA, com a pergunta do fim', (perguntasAoClaude[0] || '').includes('PERGUNTA FINAL: qual o vencimento do DAS'));
  }
  {
    // o mesmo no "Passar para a IA": as mensagens seguidas do cliente vão juntas, e a última (a pergunta) é a que some
    const { db } = cenario({ autoatendimento: true, conversas: true, ia: true, empresaDeTeste: '123' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    const PADARIA = { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' };
    let c = null;
    const falas = ['Boa tarde! ' + 'Contratamos uma pessoa nova na padaria e ela começa semana que vem. '.repeat(3), 'Ela já trabalhou em outra empresa e tem carteira assinada desde 2019, tudo certinho. '.repeat(2), 'ULTIMA: quais documentos preciso mandar para registrar?'];
    falas.forEach((t, i) => { c = W.conversaComMensagem(c, CELULAR_DO_TESTE, { de: 'cliente', texto: t, em: '2026-12-21T12:0' + i + ':00.000Z' }, PADARIA); });
    db._docs.set('solicitacoesEmail/' + id, Object.assign(c, { esperaDe: ['u1'] }));
    saidaDoClaude = () => '{"resposta": "RG e CPF.", "documentos": [], "equipe": [], "chamado": null}';
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(() => {});
    verdade('BUG-B "Passar para a IA": a última mensagem do cliente (a pergunta) chega à IA', String(perguntasAoClaude.slice(-1)[0] || '').includes('ULTIMA: quais documentos'));
  }

  // 21/12/2026, achado pelos agentes (C): o boleto de honorários que não saiu (o arquivo falhou) abre o protocolo no Contábil; desde hoje o boleto é do DP (Savio)
  {
    const { db } = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123' });
    comTransacao(db);
    db._docs.set('usuarios/u9', { nome: 'Savio', departamento: 'dp', roles: ['staff', 'dp'] });
    db._docs.delete('financeiroBoletos/b1/partes/0');   // o PDF do boleto não está inteiro: o envio falha
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    await Z.receber(texto(CELULAR_DO_TESTE, '2'));
    await pausaB();
    const a = W.lerAtendimento((db._docs.get('solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE)) || {}).atendimento);
    igual('BUG-C o boleto que não saiu abre o protocolo no DP (com o Savio), como o "responda 6" do não achado', a && [a.setor, a.responsaveis], ['dp', ['u9']]);
  }

  // 21/12/2026, achado pelos agentes (D): o voto trocado na enquete do menu depois que a escolha anterior abriu o protocolo: o robô confirma "Você escolheu" e não faz nada
  // 21/12/2026, achado pelos agentes (E): o voto na enquete do menu depois dos 30 min do menu: confirma "Você escolheu Boleto" e manda o menu de novo, sem o boleto
  {
    const B = await import('baileys');
    const crypto = require('crypto');
    const prepara = () => {
      const x = cenario({ autoatendimento: true, conversas: true, empresaDeTeste: '123', enquetes: true, boletos: true });
      comTransacao(x.db);
      x.db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
      x.sock.user = { id: '5538900000000:7@s.whatsapp.net', lid: '99887766@lid' };
      return x;
    };
    let nVoto = 0;
    const votar = (enquete, rotulos, de = CELULAR_DO_TESTE) => {
      const voterJid = de + '@s.whatsapp.net', pollMsgId = enquete.wid, pollCreatorJid = '99887766@lid';
      const sign = Buffer.concat([Buffer.from(pollMsgId), Buffer.from(pollCreatorJid), Buffer.from(voterJid), Buffer.from('Poll Vote'), new Uint8Array([1])]);
      const chave = B.hmacSign(sign, B.hmacSign(enquete.poll.messageSecret, new Uint8Array(32), 'sha256'), 'sha256');
      const encIv = crypto.randomBytes(12);
      const claro = B.proto.Message.PollVoteMessage.encode({ selectedOptions: rotulos.map(r => crypto.createHash('sha256').update(Buffer.from(r)).digest()) }).finish();
      const encPayload = B.aesEncryptGCM(claro, chave, encIv, Buffer.from(pollMsgId + '\u0000' + voterJid));
      return chega(de, { pollUpdateMessage: { pollCreationMessageKey: { remoteJid: voterJid, fromMe: true, id: pollMsgId }, vote: { encPayload, encIv }, senderTimestampMs: Date.now() } }, { id: 'VOTOB' + (++nVoto) });
    };
    const enquetesDe = sock => sock.mandadas.map((m, i) => Object.assign({ wid: 'MSG' + (i + 1) }, m)).filter(m => m.poll);
    {
      // quem não tem cadastro (22/12/2026): a saudação com o nome, a enquete dos assuntos em seguida e, tocada, a equipe
      const N = CELULAR_DO_TESTE, pausa = () => new Promise(ok => setTimeout(ok, 30));
      const x = cenario({ autoatendimento: true, conversas: true, liberado: true, enquetes: true, equipe: true });
      comTransacao(x.db);
      x.sock.user = { id: '5538900000000:7@s.whatsapp.net', lid: '99887766@lid' };
      for (const k of [...x.db._docs.keys()]) if (k.startsWith('clientes/') || k.startsWith('empresas/')) x.db._docs.delete(k);
      x.db._docs.set('usuarios/uf', { nome: 'Fabi', departamento: 'fiscal', nivel: 'diretor', ativo: true, roles: ['staff'] });
      x.db._docs.set('usuarios/ug', { nome: 'Gil', departamento: 'fiscal', nivel: 'senior', ativo: true, roles: ['staff'] });
      x.db._docs.set('usuarios/ud', { nome: 'Dora', departamento: 'dp', nivel: 'diretor', ativo: true, roles: ['staff'] });
      await Z.receber(texto(N, 'oi'));
      await pausa();
      igual('sem cadastro: a saudação com o nome, sozinha, esperando a resposta', x.sock.mandadas.map(m => [m.text, m.comNome]), [[SAUDACAO, true]]);
      x.sock.presencas.length = 0;
      await Z.receber(texto(N, 'Tudo bem, e você?'));
      await pausa();
      const [e] = enquetesDe(x.sock);
      verdade('ele responde ao "tudo bem": ela conversa e só então vem a enquete dos assuntos', x.sock.mandadas.length === 3 && W.FRASES_DO_BEM_E_EU.includes(x.sock.mandadas[1].text) && !!e && e.poll.name === W.PERGUNTA_A_QUEM_NAO_TEM_CADASTRO && e.poll.values.length === 8 && e.poll.values[7] === W.ENCERRAR_ATENDIMENTO);
      const semDigitarNaEnquete = p => p.lastIndexOf('composing@' + N) >= 0 && p.lastIndexOf('composing@' + N) < p.indexOf('paused@' + N);
      verdade('o "digitando…" é do texto, a enquete sai sem ele', semDigitarNaEnquete(x.sock.presencas));
      x.sock.mandadas.splice(1, 1); e.wid = 'MSG3';   // a conta das mensagens segue como antes; o id é o da enquete
      x.sock.presencas.length = 0;
      await Z.receber(votar(e, ['Outro assunto']));
      await pausa();
      igual('depois do voto também: o robô fica online e digita cada mensagem escrita', [x.sock.presencas[0], x.sock.presencas.filter(q => q.startsWith('composing')).length], ['available@', 3]);
      await Z.receber(votar(e, ['Notas fiscais']));
      await pausa();
      const ANO1 = new Date().getFullYear() + '-000001';
      const obrigada = nome => f => W.FRASES_DO_AGRADECIMENTO.concat(W.FRASES_DO_AGRADECIMENTO_DEPOIS).some(x => x.replace('{nome}', nome) === f);
      const doc = () => x.db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)), espera = () => doc().esperaDe.slice().sort();
      const at = () => W.lerAtendimento(doc().atendimento);
      const daPessoa = () => enquetesDe(x.sock).filter(q => W.PERGUNTAS_DA_PESSOA.includes(q.poll.name)).pop();
      igual('o toque: "Outro assunto" pede para contar', x.sock.mandadas.slice(2, 4).map(m => [m.text, m.comNome]), [['Claro! 😊', false], ['Me conta em poucas palavras o que você precisa?', false]]);
      verdade('o reforço repete o assunto escolhido, numa das 17 frases', W.FRASES_DO_REFORCO.some(f => f.replace('{assunto}', 'notas fiscais') === x.sock.mandadas[4].text));
      igual('em seguida, a enquete com as pessoas do setor; o setor já espera e ainda não há protocolo', [x.sock.mandadas.length, daPessoa() && daPessoa().poll.values, espera(), !!doc().atendimento], [6, ['Fabi', 'Gil', 'Sem preferência', 'Selecionei errado 😢'], ['uf', 'ug'], false]);
      let n = x.sock.mandadas.length;
      const primeira = daPessoa();
      await Z.receber(votar(primeira, ['Gil']));
      await pausa();
      verdade('tocou no nome: agradece com ele', obrigada('*Gil*')(x.sock.mandadas[n].text));
      igual('e o protocolo sai em outra mensagem, sem o setor; o atendimento é da pessoa, com o assunto e o nome anotados', [x.sock.mandadas.slice(n + 1).map(m => m.text), at().responsaveis, at().pedido, espera()],
        [['Se perguntarem o número do seu atendimento, é *' + ANO1 + '*.'], ['ug'], ['Quer falar de notas fiscais'], ['ug']]);
      n = x.sock.mandadas.length;
      await Z.receber(votar(primeira, ['Fabi']));
      await pausa();
      const doProt = f => W.FRASES_DO_PROTOCOLO.some(q => q.replace('{protocolo}', '*' + ANO1 + '*') === f);
      let m = x.sock.mandadas.slice(n).map(q => q.text);
      verdade('com o protocolo gerado, a pessoa não muda: aguardar o encerramento dele: ' + JSON.stringify(m), m.length === 1 && doProt(m[0]));
      n = x.sock.mandadas.length;
      for (const quem of ['Gil', 'Fabi']) { await Z.receber(votar(primeira, [quem])); await pausa(); }
      await Z.receber(votar(e, ['Funcionários'])); await pausa();
      igual('os toques em seguida: ela não repete', x.sock.mandadas.length, n);
      igual('e o protocolo fica como estava', [at().protocolo, at().setor, at().responsaveis, espera()], [ANO1, 'fiscal', ['ug'], ['ug']]);
      verdade('em nenhuma mensagem aparece o setor nem o "já avisei"', !x.sock.mandadas.some(q => /\*(Fiscal|DP|Cont[aá]bil)\*|setor|J[aá] avisei/i.test(q.text || '')));
      await Z.atenderPedido({ tipo: 'whatsapp', para: N, texto: 'Oi, aqui é o Gil', origem: 'conversa', conversa: W.idDaConversa(N), criadoPorUid: 'ug', criadoPor: 'Gil' }, x.db.doc('solicitacoesEmail/eq2'), null);
      const antes = x.sock.mandadas.length;
      await Z.receber(votar(e, ['Balancete, balanço e DRE']));
      await pausa();
      igual('a pessoa já respondeu: a Sona não fala por cima', x.sock.mandadas.length, antes);
      // encerrado o protocolo, a próxima mensagem recebe a pergunta de novo (sem esperar as 24 h)
      await Z.atenderAcao({ acao: 'encerrar', conversa: W.idDaConversa(N), criadoPorUid: 'ug', criadoPor: 'Gil' });
      await pausa();
      const fim = x.sock.mandadas.length;
      await Z.receber(texto(N, 'oi'));
      await pausa();
      igual('protocolo encerrado: o "oi" seguinte recebe a saudação e a pergunta', [at().status, x.sock.mandadas.slice(fim).map(m => m.text)], ['encerrado', [SAUDACAO]]);
    }
    {
      // as perguntas do balancete (23/12/2026), liberadas para todos no mesmo dia
      const pausa = () => new Promise(ok => setTimeout(ok, 30));
      const dono = require('../packages/core/src/robos/robosDePc.json').find(q => q.maquina === 'pc-vitor').uid;
      const eUma = (frases, trocas, dita) => frases.some(f => f.replace(/\{(\w+)\}/g, (_, k) => trocas[k] || '') === dita);
      const F = W.FRASES_DO_DETALHE, EXTRATOS = 'Extratos e comprovantes';
      const monta = async N => {
        const x = cenario({ autoatendimento: true, conversas: true, liberado: true, enquetes: true, equipe: true, audio: true });
        comTransacao(x.db);
        x.sock.user = { id: '5538900000000:7@s.whatsapp.net', lid: '99887766@lid' };
        for (const k of [...x.db._docs.keys()]) if (k.startsWith('clientes/') || k.startsWith('empresas/')) x.db._docs.delete(k);
        x.db._docs.set('usuarios/' + dono, { nome: 'Vitor', departamento: 'contabil', nivel: 'diretor', ativo: true, roles: ['staff'] });
        x.db._docs.set('usuarios/uc', { nome: 'Clara', departamento: 'contabil', nivel: 'junior', ativo: true, roles: ['staff'], sexo: 'feminino' });
        x.db._docs.set('usuarios/udp', { nome: 'Dora', departamento: 'dp', nivel: 'diretor', ativo: true, roles: ['staff'], sexo: 'feminino' });
        const y = Object.assign(x, {
          ultima: () => enquetesDe(x.sock).pop(), doc: () => x.db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)),
          diz: async t => { const n = x.sock.mandadas.length; await Z.receber(texto(N, t)); await pausa(); return x.sock.mandadas.slice(n).map(m => m.text); },
          toca: async (e, r) => { const n = x.sock.mandadas.length; await Z.receber(votar(e, [r], N)); await pausa(); return x.sock.mandadas.slice(n).map(m => m.text); },
        });
        await y.diz('oi');
        await y.diz('tudo bem');
        return y;
      };
      {
        const x = await monta('5511977776666');
        await x.toca(x.ultima(), 'Balancete, balanço e DRE');
        igual('qualquer número sem cadastro recebe as perguntas do balancete', x.ultima().poll.values, ['Fornecedor me pediu', 'Auditoria está me cobrando', 'Preciso para uma licitação', 'Selecionei errado 😢']);
        const errou = await x.toca(x.ultima(), 'Selecionei errado 😢');
        verdade('"selecionei errado": acolhe e volta aos assuntos, com outra pergunta', errou.length === 2 && W.FRASES_DO_ENGANO.includes(errou[0]) && W.PERGUNTAS_DE_VOLTA.includes(x.ultima().poll.name) && !x.doc().atendimento);
        const m = await x.toca(x.ultima(), EXTRATOS);
        verdade('os extratos vão direto para a escolha da pessoa, a primeira enquete depois do menu', eUma(W.FRASES_DO_REFORCO, { assunto: 'extratos e comprovantes' }, m[0]) && x.ultima().poll.values.join() === 'Clara,Vitor,Sem preferência,Selecionei errado 😢');
        await x.toca(x.ultima(), 'Vitor');
        igual('e quem atende lê que são os extratos', W.lerAtendimento(x.doc().atendimento).pedido, ['Quer falar de extratos e comprovantes']);
      }
      {
        // guias e impostos (23/12/2026, o fluxo do Vitor): as perguntas e, no fim, a Sona já diz com quem é e passa
        const x = await monta(W.NUMERO_QUE_REINICIA), at = () => W.lerAtendimento(x.doc().atendimento);
        let m = await x.toca(x.ultima(), 'Guias e impostos');
        verdade('guias e impostos: repete o assunto e pergunta como ajudar', eUma(W.FRASES_DO_REFORCO, { assunto: 'guias e impostos' }, m[0]) && x.ultima().poll.name === 'Como podemos te ajudar?' && x.ultima().poll.values.join() === 'Esqueci de pagar,Quero minha guia do mês,Quero tirar uma dúvida,Selecionei errado 😢');
        await x.toca(x.ultima(), 'Quero tirar uma dúvida');
        const qual = x.ultima();
        igual('qual dos impostos, sem protocolo ainda', [qual.poll.name, qual.poll.values.length, !!x.doc().atendimento], ['Qual dos impostos abaixo?', 7, false]);
        m = await x.toca(qual, 'FGTS');
        // a dúvida sem opção (23/12/2026, as personas: quem atendia lia só "tem uma dúvida sobre o FGTS"): ela pergunta qual é, por escrito
        verdade('FGTS: antes de encaminhar, pergunta qual é a dúvida, ainda sem protocolo', m.length === 2 && W.FRASES_DO_IMPOSTO.conta.includes(m[1]) && !x.doc().atendimento);
        m = await x.diz('queria saber se o fgts da doméstica vence dia 7 ou dia 20');
        verdade('FGTS: diz com quem é e encaminha, sem perguntar a pessoa, e o protocolo vai separado', /a \*Dora\*.*encaminhar/.test(m[0]) && /número do seu atendimento/.test(m.slice(-1)[0]) && m.length === (W.foraDoHorario(Date.now()) ? 3 : 2));
        igual('quem atende lê o pedido', [at().pedido, at().setor], [['Tem uma dúvida sobre o FGTS, se o fgts da doméstica vence dia 7 ou dia 20', 'O assunto é com Dora'], 'dp']);
        m = await x.toca(qual, 'ICMS');
        verdade('encaminhado, a enquete não muda mais nada', m.length === 1 && m[0].includes(at().protocolo));
      }
      {
        // falar sobre minha empresa (23/12/2026): sim ou não é por escrito, e quem não quer conversar não fica pendente com a equipe
        const x = await monta(W.NUMERO_QUE_REINICIA), F = W.FRASES_DA_EMPRESA;
        await x.toca(x.ultima(), 'Falar sobre minha empresa');
        igual('a empresa: o que ele quer fazer', x.ultima().poll.values, ['Abrir uma empresa', 'Alterar minha empresa', 'Fechar minha empresa', 'Trocar de contador', 'Selecionei errado 😢']);
        const enquetes = enquetesDe(x.sock).length;
        let m = await x.toca(x.ultima(), 'Fechar minha empresa');
        verdade('pergunta se já é cliente, por escrito', m.length === 2 && F.cliente.includes(m[1]) && enquetesDe(x.sock).length === enquetes);
        igual('enquanto conversa, a equipe já espera', x.doc().espera, true);
        m = await x.diz('não');
        igual('não é cliente: oferece o horário', m[1], F.horario[0]);
        m = await x.diz('não quero');
        igual('não quis: explica e confirma', m, [F.soComHorario[0], F.certeza[0]]);
        // a pergunta agora termina em "quer que eu marque um horário?" (as personas: o "sim" ao "tem certeza que não quer" confundia)
        m = await x.diz('tenho certeza');
        verdade('tem certeza: ela se despede', m.length === 1 && F.tchau.includes(m[0]));
        igual('sem protocolo e fora da espera da equipe', [!!x.doc().atendimento, x.doc().espera, x.doc().esperaDe], [false, false, []]);
        igual('o "obrigado" não recomeça nada', [await x.diz('obrigado'), x.doc().espera], [[], false]);
        m = await x.diz('mudei de ideia');
        igual('mudou de ideia: abre o atendimento', [W.lerAtendimento(x.doc().atendimento).pedido[0], /número do seu atendimento/.test(m.slice(-1)[0])], ['Quer marcar um horário para fechar a empresa, ainda não é cliente', true]);
      }
      {
        const x = await monta(W.NUMERO_QUE_REINICIA), ANO = new Date().getFullYear(), at = () => W.lerAtendimento(x.doc().atendimento);
        let m = await x.toca(x.ultima(), 'Balancete, balanço e DRE');
        const praQue = x.ultima();
        verdade('o assunto do balancete: repete o assunto e pergunta para qual finalidade, nas palavras do cliente', eUma(W.FRASES_DO_REFORCO, { assunto: 'balancete, balanço e DRE' }, m[0]) && praQue.poll.name === 'E para qual finalidade seria?');
        igual('enquanto ele responde, a conversa já espera alguém, sem protocolo', [x.doc().esperaDe, !!x.doc().atendimento], [[dono], false]);
        m = await x.toca(praQue, 'Preciso para uma licitação');
        verdade('tom de ajuda e o período, por escrito e sem exemplo', m.length === 2 && /ajuda|cuidar/.test(m[0]) && eUma(F.periodo, { o: 'o balancete, o balanço e a DRE' }, m[1]));
        const enquetes = enquetesDe(x.sock).length;
        m = await x.diz('jan a nov de 2025');
        const O = 'o balancete, o balanço e a DRE de 01/2025 a 11/2025 para a licitação', DO = 'do balancete, do balanço e da DRE de 01/2025 a 11/2025 para a licitação';
        verdade('leu o período e pede a confirmação por escrito, sem enquete', m.length === 2 && F.li.includes(m[0]) && eUma(F.confirma, { o: O, do: DO }, m[1]) && enquetesDe(x.sock).length === enquetes);
        m = await x.diz('sim, isso mesmo');
        verdade('confirmou: repete o pedido e pergunta com quem ele quer falar', eUma(F.feito, { o: O, do: DO }, m[0]) && W.PERGUNTAS_DA_PESSOA.includes(x.ultima().poll.name) && x.ultima().poll.values.join() === 'Clara,Vitor,Sem preferência' && !x.doc().atendimento);
        m = await x.toca(x.ultima(), 'Clara');
        verdade('escolheu: agradece e, separado, o protocolo', eUma(W.FRASES_DO_AGRADECIMENTO.concat(W.FRASES_DO_AGRADECIMENTO_DEPOIS), { nome: '*Clara*' }, m[0]) && m.length === 2 && m[1] === 'Se perguntarem o número do seu atendimento, é *' + ANO + '-000001*');
        igual('quem atende lê o pedido inteiro, e no celular de teste chega ao dono', [at().pedido, at().disse, at().responsaveis], [['Precisa do balancete, do balanço e da DRE de 01/2025 a 11/2025 para uma licitação', 'Pediu para falar com Clara'], 'jan a nov de 2025', [dono]]);
        const conversa = W.idDaConversa(W.NUMERO_QUE_REINICIA), ultima = () => x.sock.mandadas.slice(-1)[0].text, umaDe = l => l.some(f => ultima().includes(f.replace('{nome}', '*Vitor*')));
        await Z.atenderAcao({ acao: 'aceitar', conversa, criadoPor: 'Vitor Dias', criadoPorUid: dono });
        verdade('a pessoa aceitou: a Sona apresenta quem chegou e se despede, com a carinha triste', umaDe(W.FRASES_DO_ACEITE) && /😢$/.test(ultima()));
        await Z.atenderAcao({ acao: 'transferir', conversa, setor: 'fiscal', nota: 'vê para mim', criadoPor: 'Vitor Dias', criadoPorUid: dono });
        await Z.atenderAcao({ acao: 'aceitar', conversa, criadoPor: 'Vitor Dias', criadoPorUid: dono });
        verdade('na transferência, quem chega é só apresentado, sem outra despedida', umaDe(W.FRASES_DE_QUEM_CHEGOU) && !/😢/.test(ultima()));
        igual('depois disso, o voto trocado não reabre as perguntas', await x.toca(praQue, 'Fornecedor me pediu'), []);
      }
      {
        // o cliente esperando (23/12/2026, o Vitor): 2 min chama de novo, 5 min pergunta, e a fila de quem está com outro cliente
        const MIN = 60000, relogio = Date.now, meioDia = Date.UTC(2026, 11, 22, 15);   // sempre a mesma hora: perto do fim do expediente, os minutos do teste passavam dele
        let agora = meioDia;
        Date.now = () => agora;
        try {
          const N = '5511966665555', id = W.idDaConversa(N), x = await monta(N), at = () => W.lerAtendimento(x.doc().atendimento);
          verdade('o nome Sona só na primeira mensagem do primeiro contato', x.sock.mandadas[0].comNome === true && x.sock.mandadas.slice(1).every(m => !m.comNome));
          const passa = async min => { agora += min * MIN; const n = x.sock.mandadas.length; await Z.rodarEsperas(agora); await pausa(); return x.sock.mandadas.slice(n).map(m => m.text || (m.poll && m.poll.name)); };
          const da = (l, nome, t) => l.some(f => { const c = f.replace('{nome}', nome); return t === c || t === c.replace(/^(\*?)(.)/, (_, a, b) => a + b.toUpperCase()); });
          const chama = async quem => { await x.toca(x.ultima(), EXTRATOS); return x.toca(x.ultima(), quem); };
          let m = await chama('Clara');
          verdade('chamou a Clara', da(W.FRASES_DO_AGRADECIMENTO, '*Clara*', m[0]));
          igual('antes dos 2 minutos, nada', await passa(1.5), []);
          m = await passa(0.6);
          verdade('2 minutos: chama de novo, uma vez: ' + m[0], m.length === 1 && da(W.FRASES_DE_CHAMAR_DE_NOVO, '*Clara*', m[0]) && at().passos.slice(-1)[0].tipo === 'chamado');
          igual('e não repete', await passa(1), []);
          m = await passa(2);
          verdade('5 minutos: a enquete, com as duas respostas dele', m.length === 1 && da(W.PERGUNTAS_DA_ESPERA, 'Clara', m[0]) && x.ultima().poll.values.join('|') === W.euAguardo('Clara', 'feminino') + '|' + W.ME_ENCAMINHA + '|' + W.ENCERRAR_ATENDIMENTO);
          igual('sem resposta, ela não insiste', await passa(10), []);
          m = await x.toca(x.ultima(), W.euAguardo('Clara', 'feminino'));
          verdade('aguarda: agradece e chama de novo', m.length === 1 && da(W.FRASES_DE_QUEM_AGUARDA, '*Clara*', m[0]));
          igual('mais 4 minutos em silêncio', await passa(4), []);
          m = await passa(1.1);
          verdade('mais 5 minutos: pergunta de novo, com outras palavras ou as mesmas', da(W.PERGUNTAS_DA_ESPERA, 'Clara', m[0]));
          m = await x.diz('não posso esperar, me encaminha');
          verdade('escrito também vale: encaminha para a equipe', m.length === 1 && W.FRASES_DE_ENCAMINHAR.includes(m[0]));
          igual('todos os do assunto recebem o pedido, sem dono', [at().responsaveis.slice().sort(), at().aceitoPor], [[dono, 'uc', 'u1'].sort(), undefined]);
          m = await passa(2.1);
          verdade('com a equipe, os mesmos 2 minutos', da(W.FRASES_DE_CHAMAR_DE_NOVO, 'a equipe', m[0]));
          await passa(3);
          igual('e a enquete sem "só com ele(a)"', x.ultima().poll.values, [W.AGUARDO_A_EQUIPE, W.NAO_POSSO_AGORA, W.ENCERRAR_ATENDIMENTO]);
          await Z.atenderAcao({ acao: 'aceitar', conversa: id, criadoPor: 'Clara', criadoPorUid: 'uc' });
          igual('aceito: a Sona não fala mais, nem com o voto atrasado', [await passa(6), await x.toca(x.ultima(), W.AGUARDO_A_EQUIPE)], [[], []]);

          // a Clara ficou com esse cliente aberto: o próximo entra na fila
          const M = '5511955554444', y = Object.assign({}, x, { doc: () => x.db._docs.get('solicitacoesEmail/' + W.idDaConversa(M)),
            diz: async t => { const n = x.sock.mandadas.length; await Z.receber(texto(M, t)); await pausa(); return x.sock.mandadas.slice(n).map(q => q.text); },
            toca: async (e, r) => { const n = x.sock.mandadas.length; await Z.receber(votar(e, [r], M)); await pausa(); return x.sock.mandadas.slice(n).map(q => q.text); } });
          await y.diz('oi'); await y.diz('tudo bem');
          await y.toca(x.ultima(), EXTRATOS);
          m = await y.toca(x.ultima(), 'Clara');
          verdade('com a pessoa em outro atendimento, ela diz que está na fila, e o protocolo separado: ' + m[0], m.length === 2 && da(W.FRASES_DA_FILA, '*Clara*', m[0]) && m[1].startsWith('Se perguntarem'));
          igual('na fila, aos 2 minutos ela não repete', await passa(2.5), []);
          m = await passa(2.6);
          verdade('aos 5, a mesma enquete, falando da fila', da(W.PERGUNTAS_DA_ESPERA_NA_FILA, 'Clara', m[0]) && x.ultima().poll.values.join('|') === W.euAguardo('Clara', 'feminino') + '|' + W.ME_ENCAMINHA + '|' + W.ENCERRAR_ATENDIMENTO);
          m = await y.toca(x.ultima(), W.euAguardo('Clara', 'feminino'));
          verdade('aguarda na fila', da(W.FRASES_DE_QUEM_AGUARDA_NA_FILA, '*Clara*', m[0]));
          await Z.atenderAcao({ acao: 'encerrar', conversa: id, criadoPorUid: 'uc', criadoPor: 'Clara' });
          m = await passa(5.1);
          verdade('encerrou o outro: a pergunta já não fala da fila', da(W.PERGUNTAS_DA_ESPERA, 'Clara', m.slice(-1)[0]));
          m = await y.toca(x.ultima(), W.ME_ENCAMINHA);
          verdade('tocou em me encaminha', W.FRASES_DE_ENCAMINHAR.includes(m[0]) && W.lerAtendimento(y.doc().atendimento).responsaveis.length === 3);
          agora = Date.UTC(2026, 11, 23, 1);   // o escritório fechou
          igual('fora do expediente ela para', await passa(0), []);
          verdade('e tudo no jeito dela, sem o nome', x.sock.mandadas.filter(q => q.comNome).length === 2);
        } finally { Date.now = relogio; }
      }
      {
        // o cliente que fica tocando na enquete (23/12/2026, o Vitor)
        const N = '5511944443333', x = await monta(N), at = () => W.lerAtendimento(x.doc().atendimento);
        await x.toca(x.ultima(), EXTRATOS);
        const nomes = x.ultima(), corre = async (...quem) => { const n = x.sock.mandadas.length; await Promise.all(quem.map(q => Z.receber(votar(nomes, [q], N)))); await pausa(); return x.sock.mandadas.slice(n).map(m => m.text); };
        let m = await corre('Vitor', 'Clara', 'Vitor');
        verdade('três toques seguidos: vale só o último, com um agradecimento e um protocolo: ' + JSON.stringify(m), m.length === 2 && m[0].includes('*Vitor*') && /, é \*/.test(m[1]) && at().responsaveis.join() === dono);
        const primeiro = at().protocolo;
        m = await corre('Clara');
        verdade('protocolo gerado: pede para aguardar o encerramento, e nada muda', m.length === 1 && m[0].includes('*' + primeiro + '*') && /encerramento/.test(m[0]) && at().protocolo === primeiro && at().responsaveis.join() === dono);
        igual('tocou de novo em seguida: silêncio', await corre('Clara'), []);
        await Z.atenderAcao({ acao: 'aceitar', conversa: W.idDaConversa(N), criadoPor: 'Vitor', criadoPorUid: dono });
        igual('aceito: os toques de antes não têm resposta, e o atendimento é do Vitor', [await corre('Clara'), await x.diz('menu').then(q => q.some(t => /Clara/.test(t || ''))), at().aceitoPor.uid, at().protocolo], [[], false, dono, primeiro]);
        verdade('nenhuma mensagem da Sona termina com ponto', x.sock.mandadas.every(q => !/[^.]\.$/.test(q.text || '')));
      }
      {
        // o anti-spam (23/12/2026): 1ª e 2ª seguem, a 3ª volta para a 2ª, a 4ª avisa, a 5ª bloqueia por 30 minutos
        const N = '5511944442222', x = await monta(N), at = () => W.lerAtendimento((x.doc() || {}).atendimento), relogio = Date.now;
        try {
          let mais = 0; Date.now = () => relogio() + mais;
          const documento = x.ultima();
          await x.toca(documento, 'Balancete, balanço e DRE'); mais += 20000;
          await x.toca(documento, EXTRATOS); mais += 20000;
          let m = await x.toca(documento, 'Balancete, balanço e DRE');
          verdade('3ª escolha: volta para a segunda, com a pergunta dela de novo: ' + JSON.stringify(m), /vamos voltar a falar de extratos/.test(m[0]) && x.ultima().poll.values.includes('Clara') && !at());
          mais += 20000;
          m = await x.toca(documento, 'Balancete, balanço e DRE');
          verdade('4ª: avisa que mais um bloqueia: ' + JSON.stringify(m), m.length === 1 && /30 minutos/.test(m[0]) && !at());
          mais += 20000;
          m = await x.toca(documento, 'Balancete, balanço e DRE');
          verdade('5ª: bloqueia, a água com açúcar, e o protocolo com todos do assunto: ' + JSON.stringify(m), m.length === 2 && /bloqueou/.test(m[0]) && /água com açúcar/.test(m[1]) && ['uc', dono].every(u => at().responsaveis.includes(u)));
          mais += 6 * 60000;
          await Z.rodarEsperas(Date.now()); await pausa();
          const n = x.sock.mandadas.length;
          igual('nos 30 minutos, nada: nem ao toque, nem ao texto, nem ao menu, nem o "irei chamar de novo"', [await x.toca(documento, EXTRATOS), await x.diz('oi'), await x.diz('menu'), n], [[], [], [], n]);
          igual('mas a mensagem fica na conversa', x.doc().mensagens.slice(-1)[0].texto, 'menu');
          Z.statusParaOTeste(Object.fromEntries(['uc', 'u1', dono].map(u => [u, { agora: { tipo: 'ausente', ate: new Date(Date.now() + 3600000).toISOString() } }])));
          igual('nem o aviso de ausente da equipe sai no bloqueio', await x.diz('alguém aí?'), []);
          Z.statusParaOTeste({});
          mais += 25 * 60000;
          m = await x.diz('oi, voltei');
          verdade('depois dos 30 minutos ela volta, com o protocolo que continua aberto: ' + JSON.stringify(m), m.length === 1 && m[0].includes('*' + at().protocolo + '*'));
          m = await x.toca(documento, 'Balancete, balanço e DRE');
          verdade('e a enquete continua travada pelo protocolo', m.length === 1 && /encerramento/.test(m[0]));
          await Z.atenderAcao({ acao: 'encerrar', conversa: W.idDaConversa(N), criadoPor: 'Vitor', criadoPorUid: dono }); await pausa();
          verdade('encerrado o protocolo, o "oi" recomeça com a saudação', (await x.diz('oi')).join().includes('tudo bem'));
        } finally { Date.now = relogio; }
      }
      {
        // o mesmo com alguém já chamado; o Reiniciar tira o bloqueio
        const N = '5511944441111', x = await monta(N), at = () => W.lerAtendimento(x.doc().atendimento), relogio = Date.now;
        try {
          let mais = 0; Date.now = () => relogio() + mais;
          await x.toca(x.ultima(), EXTRATOS);
          const nomes = x.ultima(), falas = [];
          await x.toca(nomes, 'Vitor');
          const numero = at().protocolo;
          for (const quem of ['Clara', 'Vitor', 'Clara', 'Vitor']) { mais += 20000; falas.push((await x.toca(nomes, quem)).join(' | ')); }
          verdade('com o protocolo: aguardar, aviso, bloqueio, silêncio: ' + JSON.stringify(falas), /encerramento/.test(falas[0]) && /30 minutos/.test(falas[1]) && !/bloqueou/.test(falas[1]) && /bloqueou.*água com açúcar/.test(falas[2]) && falas[3] === '');
          verdade('o mesmo protocolo vai a todos do assunto', at().protocolo === numero && ['uc', dono].every(u => at().responsaveis.includes(u)));
          // aceito no meio do bloqueio: a pessoa conversa, e a Sona não atrapalha
          await Z.atenderAcao({ acao: 'aceitar', conversa: W.idDaConversa(N), criadoPor: 'Clara', criadoPorUid: 'uc' }); await pausa();
          igual('aceito durante o bloqueio: ela não fala por cima', await x.diz('obrigada'), []);
        } finally { Date.now = relogio; }
      }
      {
        const x = await monta(W.NUMERO_QUE_REINICIA);
        let m = await x.diz('preciso do balanço de 2025 para auditoria');
        verdade('quem escreve tudo de uma vez só confirma', /balanço de 01\/2025 a 12\/2025 para a auditoria/.test(m[1]));
        m = await x.diz('não');
        verdade('não era isso: pergunta o que corrigir', m.length === 1 && F.corrige.includes(m[0]));
        m = await x.diz('é de 2024');
        verdade('e confirma de novo, só com o que mudou', /balanço de 01\/2024 a 12\/2024 para a auditoria/.test(m[1]));
      }
      {
        // o áudio de quem não tem cadastro (23/12/2026, "pode entender áudio")
        const N = W.NUMERO_QUE_REINICIA, x = await monta(N);
        const fala = async (t, seconds = 3) => { falaDoAudio = t; const n = x.sock.mandadas.length; await Z.receber(chega(N, { audioMessage: { mimetype: 'audio/ogg; codecs=opus', seconds } })); await pausa(); return x.sock.mandadas.slice(n).map(m => m.text); };
        await fala('Eu preciso do balanço para uma auditoria.');
        let m = await fala('De janeiro a novembro de dois mil e vinte e cinco.');
        verdade('o áudio vale como o texto: o pedido e o período falados', /balanço de 01\/2025 a 11\/2025 para a auditoria/.test(m[1]));
        transcricaoFalha = true;
        m = await fala('');
        transcricaoFalha = false;
        igual('não deu para ouvir: ela pede para escrever', m, [W.AUDIO_SEM_CADASTRO]);
        igual('áudio longo demais: também', await fala('x', 600), [W.AUDIO_SEM_CADASTRO]);
        m = await fala('Sim, isso mesmo.');
        verdade('e a confirmação falada também vale', eUma(F.feito, { o: 'o balanço de 01/2025 a 11/2025 para a auditoria', do: 'do balanço de 01/2025 a 11/2025 para a auditoria' }, m[0]));
        await x.toca(x.ultima(), 'Clara');
        igual('depois de passar para a equipe, o áudio fica para ela', await fala('mais uma coisa'), []);
        falaDoAudio = '  "me manda o das"  ';
      }
    }
    {
      const { sock } = prepara();
      await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
      await pausaB();
      const [menu] = enquetesDe(sock);
      await Z.receber(votar(menu, ['5️⃣ Falar sobre balancete (balanço, extratos, contabilidade)']));
      await pausaB();
      const antes = sock.mandadas.length;
      await Z.receber(votar(menu, ['2️⃣ Boleto de honorários']));
      await pausaB();
      const depois = sock.mandadas.slice(antes);
      const confirmou = depois.some(m => /Você escolheu: \*2️⃣ Boleto/.test(m.text || ''));
      verdade('BUG-D voto trocado para o Boleto com o protocolo aberto: se confirma "Você escolheu: Boleto", manda o boleto',
        !confirmou || depois.some(m => m.mimetype === 'application/pdf'));
    }
    {
      // o anti-spam no menu de quem tem cadastro (23/12/2026)
      const k = prepara(), sock = k.sock, relogio = Date.now;
      await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
      await pausaB();
      const [menu] = enquetesDe(sock), at = () => W.lerAtendimento((k.db._docs.get('solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE)) || {}).atendimento);
      const toca = async o => { const n = sock.mandadas.length; await Z.receber(votar(menu, [o])); await pausaB(); return sock.mandadas.slice(n); };
      const [guias, boleto] = menu.poll.values;
      try {
        let mais = 0; Date.now = () => relogio() + mais;
        await toca(guias); mais += 20000;
        verdade('menu, 2ª escolha: segue normal, com o boleto', (await toca(boleto)).some(m => m.mimetype === 'application/pdf'));
        mais += 20000;
        let m = await toca(guias);
        verdade('menu, 3ª escolha: só a frase, voltando para a segunda: ' + JSON.stringify(m.map(q => q.text)), m.length === 1 && /vamos voltar a falar de boleto de honorários/.test(m[0].text));
        mais += 20000;
        m = await toca(guias);
        verdade('menu, 4ª: o aviso: ' + JSON.stringify(m.map(q => q.text)), m.length === 1 && /30 minutos/.test(m[0].text) && !at());
        mais += 20000;
        m = await toca(guias);
        verdade('menu, 5ª: bloqueia e abre o atendimento: ' + JSON.stringify(m.map(q => q.text)), m.length === 2 && /água com açúcar/.test(m[1].text) && !!at() && at().status === 'aberto');
        mais += 60000;
        const n = sock.mandadas.length;
        await Z.receber(texto(CELULAR_DO_TESTE, 'menu')); await pausaB();
        igual('menu, no bloqueio: silêncio', [(await toca(boleto)).length, sock.mandadas.length], [0, n]);
      } finally { Date.now = relogio; }
    }
    {
      const { sock } = prepara();
      await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
      await pausaB();
      const [menu] = enquetesDe(sock);
      const deVerdade = Date.now;
      let depois = [];
      try {
        Date.now = () => deVerdade() + 31 * 60000;   // o cliente volta à enquete (vale 3 dias) 31 min depois
        const antes = sock.mandadas.length;
        await Z.receber(votar(menu, ['2️⃣ Boleto de honorários']));
        await pausaB();
        depois = sock.mandadas.slice(antes);
      } finally { Date.now = deVerdade; }
      const confirmou = depois.some(m => /Você escolheu: \*2️⃣ Boleto/.test(m.text || ''));
      verdade('BUG-E voto na enquete (válida por 3 dias) 31 min depois do menu: se confirma "Você escolheu: Boleto", manda o boleto (não o menu de novo)',
        !confirmou || depois.some(m => m.mimetype === 'application/pdf'));
    }
  }

  // 21/12/2026, achado pelos agentes (F): iaCuida com o protocolo aberto: o "bom dia" vai à IA ("em que posso ajudar?") e o pedido seguinte fica sem resposta
  {
    const N = '553888776655';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, iaCuida: true, liberado: true });
    comTransacao(db);
    db._docs.set('clientes/cF', { ativo: true, codigoOrigem: '803', nome: 'Vidraçaria Teste', telefone: '(38) 98877-6655' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    await Z.receber(texto(N, 'menu'));
    await Z.receber(texto(N, '5'));
    verdade('(preparo) o 5 abre o protocolo', !!(db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)) || {}).atendimento);
    saidaDoClaude = p => (/<<<\nbom dia\n>>>/i.test(p) ? '{"resposta": "Bom dia! Em que posso ajudar?", "documentos": [], "equipe": [], "chamado": null}' : '{"resposta": "Segue o que você pediu.", "documentos": [], "equipe": [], "chamado": null}');
    const deVerdade = Date.now;
    let aIaCumprimentou = false, respondeuOPedido = false;
    try {
      Date.now = () => deVerdade() + 2 * 3600000;
      let antes = sock.mandadas.length;
      await Z.receber(texto(N, 'bom dia'));
      aIaCumprimentou = sock.mandadas.slice(antes).some(m => /Em que posso ajudar/.test(m.text || ''));
      Date.now = () => deVerdade() + 2 * 3600000 + 60000;
      antes = sock.mandadas.length;
      await Z.receber(texto(N, 'me manda o extrato de novembro'));
      respondeuOPedido = sock.mandadas.length > antes;
    } finally { Date.now = deVerdade; }
    verdade('BUG-F iaCuida + protocolo aberto: se a IA respondeu o "bom dia" ("em que posso ajudar?"), ela responde o pedido seguinte', !aIaCumprimentou || respondeuOPedido);
  }

  // 21/12/2026, achado pelos agentes (G): "Passar para a IA" duas vezes (clique duplo, dois pedidos na fila): a mesma pergunta é respondida duas vezes ao cliente
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, empresaDeTeste: '123' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(CELULAR_DO_TESTE);
    db._docs.set('solicitacoesEmail/' + id, Object.assign(W.conversaComMensagem(null, CELULAR_DO_TESTE, { de: 'cliente', texto: 'qual o prazo da DEFIS?', em: '2026-12-21T12:00:00.000Z' }, { codigo: '123', nome: 'Padaria Boa', clienteId: 'c1' }), { esperaDe: ['u1'] }));
    saidaDoClaude = () => '{"resposta": "Vou confirmar isso para você.", "documentos": [], "equipe": [], "chamado": null}';
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(() => {});
    await pausaB();
    await Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(() => {});
    await pausaB();
    igual('BUG-G a mesma pergunta passada duas vezes para a IA: o cliente recebe uma resposta só', sock.mandadas.filter(m => /Vou confirmar/.test(m.text || '')).length, 1);
  }

  // 22/12/2026, o "atendente-humano": quem assume vê a urgência e a primeira frase, e o cliente não; a ameaça passa a uma pessoa mesmo que a IA não chame
  for (const [caso, fala, saida, noPedido] of [
    ['a IA escreveu o resumo', 'o DAS de novembro veio com outro valor', { equipe: ['DAS de novembro errado'], transbordo: { urgencia: 'alta', motivo: 'erro que se repete', resumo: 'DAS errado pela segunda vez', verificado: 'mandei o DAS de novembro', primeiraFrase: 'Oi, já estou com o seu DAS aqui.' } },
      ['Urgência ALTA: erro que se repete', 'Relato: DAS errado pela segunda vez', 'Já verificado: mandei o DAS de novembro', 'Sugestão para começar: "Oi, já estou com o seu DAS aqui."', 'DAS de novembro errado']],
    ['a ameaça que a IA não passou', 'vou no Procon contra vocês', { equipe: [] }, ['Urgência ALTA: o cliente falou em Procon', 'vou no Procon contra vocês']],
  ]) {
    const N = '553888776688';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, iaCuida: true, liberado: true, equipe: true });
    comTransacao(db);
    db._docs.set('clientes/cIA', { ativo: true, codigoOrigem: '821', nome: 'Loja da Nota', telefone: '(38) 98877-6688' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    saidaDoClaude = () => JSON.stringify(Object.assign({ resposta: 'Sinto muito por isso.', documentos: [], chamado: null }, saida));
    await Z.receber(texto(N, fala));
    await pausaB();
    const a = (db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)) || {}).atendimento || {};
    igual('o resumo para quem assume, ' + caso, a.pedido, noPedido);
    verdade('e o cliente não lê a urgência nem a sugestão, ' + caso, sock.mandadas.length > 0 && !sock.mandadas.some(m => /urg[eê]ncia|Sugest[aã]o para|Relato:|Procon/i.test(m.text || '')));
  }

  // 23/12/2026, o Vitor: "se o cliente estressar, xingar ou comentário negativo, você sempre vai direcionar a um atendente o mais rápido possível"
  {
    const N = '553888776688';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, iaCuida: true, liberado: true, equipe: true });
    comTransacao(db);
    db._docs.set('clientes/cIA', { ativo: true, codigoOrigem: '821', nome: 'Loja da Nota', telefone: '(38) 98877-6688' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    let chamou = 0;
    saidaDoClaude = () => { chamou++; return '{"resposta": "resposta da IA", "documentos": [], "equipe": [], "chamado": null}'; };
    await Z.receber(texto(N, 'que merda, ninguém responde nessa porcaria'));
    await pausaB();
    const c = db._docs.get('solicitacoesEmail/' + W.idDaConversa(N)) || {};
    const foi = sock.mandadas.map(m => m.text || '').filter(Boolean);
    verdade('com raiva: ela reconhece, passa a uma pessoa e manda o protocolo, sem menu e sem a IA', W.FRASES_DA_EMOCAO.xingou.includes(foi[0]) && /uma pessoa da equipe/.test(foi[1] || '') && /número do seu atendimento/.test(foi[2] || '') && foi.length === 3 && !chamou);
    igual('com raiva: quem atende vê a urgência e o que ele escreveu', (c.atendimento || {}).pedido, ['Urgência ALTA: o cliente está com raiva', 'que merda, ninguém responde nessa porcaria']);
    verdade('com raiva: a conversa espera a equipe', (c.esperaDe || []).length > 0);
    await Z.receber(texto(N, 'absurdo isso'));
    await pausaB();
    igual('com raiva de novo: ela não repete por cima da equipe', sock.mandadas.filter(m => m.text).length, 3);
  }

  // 22/12/2026, o print do dono: a IA respondeu e chamou a equipe; no cartão, "Deixar com a IA" fez o cliente receber outra resposta
  for (const quando of ['depois da resposta', 'com a IA escrevendo']) {
    const N = '553888776688';
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, iaCuida: true, liberado: true });
    db._docs.set('clientes/cIA', { ativo: true, codigoOrigem: '821', nome: 'Loja da Nota', telefone: '(38) 98877-6688' });
    db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'] });
    const id = W.idDaConversa(N);
    let vez = 0, clique = null, erro = '';
    const clicar = () => Z.atenderComAIa({ conversa: id, criadoPorUid: 'u1' }).catch(e => { erro = e.message; });
    saidaDoClaude = () => { vez++; if (vez === 1 && quando === 'com a IA escrevendo') clique = clicar(); return JSON.stringify({ resposta: 'RESPOSTA ' + vez, documentos: [], equipe: ['ver a nota'], chamado: null }); };
    await Z.receber(texto(N, 'preciso da nota da venda ainda hoje'));
    await pausaB();
    if (!clique) clique = clicar();
    await clique;
    await pausaB();
    const respostas = () => sock.mandadas.filter(m => /RESPOSTA/.test(m.text || '')).length;
    igual('"Deixar com a IA" ' + quando + ': o cliente recebe uma resposta só', [respostas(), erro], [1, '']);
    // a mensagem nova do cliente pode ser passada para a IA
    const doc = db._docs.get('solicitacoesEmail/' + id);
    db._docs.set('solicitacoesEmail/' + id, W.conversaComMensagem(doc, N, { de: 'cliente', texto: 'e o DAS?', em: new Date(Date.now() + 1000).toISOString() }, { codigo: '821', nome: 'Loja da Nota', clienteId: 'cIA' }));
    await clicar();
    await pausaB();
    igual('... e a mensagem nova do cliente ainda pode ir para a IA', respostas(), 2);
  }

  // 21/12/2026, achado pelos agentes (H): iaCuida, número com duas empresas: o pedido escrito antes de escolher a empresa se perde (vem o menu, a IA nunca vê o pedido)
  {
    const N2 = '553888776677';
    const { db, sock } = cenario({ autoatendimento: true, ia: true, iaCuida: true, liberado: true });
    db._docs.set('clientes/cX', { ativo: true, codigoOrigem: '811', nome: 'Loja Um', telefone: '(38) 98877-6677' });
    db._docs.set('clientes/cY', { ativo: true, codigoOrigem: '812', nome: 'Loja Dois', telefone: '(38) 98877-6677' });
    saidaDoClaude = () => '{"resposta": "Segue o DAS de outubro.", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(N2, 'me manda o DAS de outubro'));
    const perguntouEmpresa = /mais de uma empresa/.test((sock.mandadas[0] || {}).text || '');
    await Z.receber(texto(N2, '1'));
    verdade('(preparo) com duas empresas, o robô pergunta qual', perguntouEmpresa);
    verdade('BUG-H iaCuida: escolhida a empresa, o pedido de antes ("me manda o DAS de outubro") vai à IA', perguntasAoClaude.some(p => p.includes('me manda o DAS de outubro')));
  }

  // 22/12/2026: as férias na segunda empresa do mesmo número não são continuação das da primeira
  {
    const N3 = '553888776678';
    const { db } = cenario({ autoatendimento: true, ia: true, iaCuida: true, liberado: true, chamados: true });
    db._docs.set('clientes/cX', { ativo: true, codigoOrigem: '811', nome: 'Loja Um', telefone: '(38) 98877-6678' });
    db._docs.set('clientes/cY', { ativo: true, codigoOrigem: '812', nome: 'Loja Dois', telefone: '(38) 98877-6678' });
    db._docs.set('areasClientePorEmpresa/811', { token: 'TOKEN-DA-LOJA-UM' });
    db._docs.set('areasClientePorEmpresa/812', { token: 'TOKEN-DA-LOJA-DOIS' });
    saidaDoClaude = () => '{"resposta": "Certo, férias da Ana.", "documentos": [], "equipe": [], "chamado": {"tipo": "ferias", "titulo": "Férias da Ana", "texto": "Férias da Ana"}}';
    await Z.receber(texto(N3, 'férias da Ana'));
    await Z.receber(texto(N3, '1'));
    await Z.receber(texto(N3, 'menu'));
    await Z.receber(texto(N3, '2'));
    await Z.receber(texto(N3, 'férias da Ana aqui também'));
    const tokens = [...new Set([...db._docs.entries()].filter(([k]) => k.startsWith('areaClienteChamados/')).map(([, v]) => v.token))].sort();
    igual('férias em duas empresas do mesmo número: um chamado em cada', tokens, ['TOKEN-DA-LOJA-DOIS', 'TOKEN-DA-LOJA-UM']);
  }

  // 21/12/2026, achado pelos agentes (I): iaCuida com o Claude do PC calado, de 30 min a 6 h depois da última resposta da IA: o cliente fica sem nada (a chave promete o menu)
  {
    const { sock } = cenario({ autoatendimento: true, ia: true, iaCuida: true, empresaDeTeste: '123' });
    saidaDoClaude = () => '{"resposta": "Bom dia! Em que posso ajudar?", "documentos": [], "equipe": [], "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'bom dia'));
    saidaDoClaude = () => null;   // o PC do escritório desligou
    const deVerdade = Date.now;
    let depois = [];
    try {
      Date.now = () => deVerdade() + 45 * 60000;
      const antes = sock.mandadas.length;
      await Z.receber(texto(CELULAR_DO_TESTE, 'preciso da guia do DAS'));
      depois = sock.mandadas.slice(antes);
    } finally { Date.now = deVerdade; }
    verdade('BUG-I iaCuida, Claude calado 45 min depois: "Com o Claude do PC desligado, volta o menu de sempre"', depois.some(m => /Escolha uma opção|não entendi/.test(m.text || '')));
  }


  // 21/12/2026, achado pelos agentes (J): a IA diz que o assunto é do DP (honorários, com o Savio), mas uma palavra solta do texto ("extrato") manda o protocolo ao Contábil
  {
    const { db } = cenario({ autoatendimento: true, conversas: true, ia: true, empresaDeTeste: '123' });
    comTransacao(db);
    db._docs.set('usuarios/u9', { nome: 'Savio', departamento: 'dp', roles: ['staff', 'dp'] });
    saidaDoClaude = () => '{"resposta": "Vou confirmar isso para você.", "documentos": [], "equipe": ["Valor do boleto de honorários diferente do combinado"], "setor": "dp", "chamado": null}';
    await Z.receber(texto(CELULAR_DO_TESTE, 'o valor do boleto de honorarios esta diferente do que aparece no meu extrato'));
    await pausaB();
    const a = W.lerAtendimento((db._docs.get('solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE)) || {}).atendimento);
    igual('BUG-J honorários (a IA disse "dp"): o protocolo vai ao DP, não ao Contábil por causa da palavra "extrato"', a && a.setor, 'dp');
    // 21/12/2026 ("quando a pessoa vai assumir, um resumo do que o cliente quer"): a lista da IA fica no protocolo
    igual('o protocolo guarda o que o cliente quer (a lista da IA)', a && a.pedido, ['Valor do boleto de honorários diferente do combinado']);
    igual('e as palavras do cliente ("mais específico")', a && a.disse, 'o valor do boleto de honorarios esta diferente do que aparece no meu extrato');
  }

  // 21/12/2026 ("repetiu"): o "oi" e o "tudo bem?" seguidos, o segundo chegando enquanto a IA escreve: uma resposta só, com os dois
  {
    const { sock } = cenario({ autoatendimento: true, ia: true, iaCuida: true, avaliacao: true, empresaDeTeste: '123' });
    let segunda = null;
    saidaDoClaude = async () => {
      if (!segunda) { segunda = Z.receber(texto(CELULAR_DO_TESTE, 'tudo bem?')); await new Promise(ok => setTimeout(ok, 30)); }
      return '{"resposta": "Oi! Tudo bem, e você? Em que posso ajudar?", "documentos": [], "equipe": [], "chamado": null}';
    };
    await Z.receber(texto(CELULAR_DO_TESTE, 'oi'));
    await segunda;
    const ditas = sock.mandadas.map(m => m.text || '').filter(Boolean);
    igual('oi e tudo bem? seguidos: a IA responde uma vez, com os dois', [ditas.length, perguntasAoClaude.length, (perguntasAoClaude[1] || '').includes('oi\ntudo bem?')], [1, 2, true]);
  }

  // o boleto de honorários que não achou vai direto ao DP (21/12/2026, os agentes do simulador: o "responda 6" é funcionários)
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, equipe: true, empresaDeTeste: '123' });
    comTransacao(db);
    db._docs.set('usuarios/u9', { nome: 'Savio', departamento: 'dp', roles: ['staff', 'dp'] });
    for (const k of [...db._docs.keys()]) if (k.startsWith('financeiroBoletos/')) db._docs.delete(k);
    await Z.receber(texto(CELULAR_DO_TESTE, 'menu'));
    const antes = sock.mandadas.length;
    await Z.receber(texto(CELULAR_DO_TESTE, '2'));
    await pausaB();
    const depois = sock.mandadas.slice(antes).map(m => m.text || '');
    const a = W.lerAtendimento((db._docs.get('solicitacoesEmail/' + W.idDaConversa(CELULAR_DO_TESTE)) || {}).atendimento);
    igual('boleto não achado: sem o "responda 6", e o protocolo abre no DP com o Savio', [depois.some(t => /responda *6*/.test(t)), depois.some(t => /Já passei para a nossa equipe/.test(t)), a && a.setor, a && a.responsaveis], [false, true, 'dp', ['u9']]);
  }

  // simulação: nada de verdade é gravado quando a IA chama a equipe
  {
    const { db, sock } = cenario({ autoatendimento: true, conversas: true, ia: true, chamados: true, tarefaDaEquipe: true });
    comTransacao(db);
    db._docs.set('usuarios/u2', { nome: 'Nilma', nivel: 'diretor', roles: ['admin', 'staff'] });
    const antes = new Set(db._docs.keys());
    saidaDoClaude = () => '{"resposta": "Vou confirmar.", "documentos": [], "equipe": ["ver a folha"], "setor": "dp", "chamado": null}';
    const ref = db.doc('solicitacoesEmail/simB');
    await Z.atenderSimulacao({ sessao: 'sB', codigo: '123', criadoPorUid: 'u2', texto: 'a folha de novembro veio errada' }, ref).catch(e => console.log('   (simulação: ' + e.message + ')'));
    await pausaB();
    const novos = [...db._docs.keys()].filter(k => !antes.has(k) && !k.startsWith('whatsappInterpretacoes/'));
    igual('simulação com a IA chamando a equipe: nada gravado no banco e nada mandado', [novos, sock.mandadas.length], [[], 0]);
  }

  // ---------- o status da equipe (23/12/2026): férias, folga e ausente ----------
  {
    const dia = n => new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
    const ferias = cobre => ({ ausencia: { tipo: 'ferias', de: dia(-2), volta: dia(5), cobre } });
    const volta = dia(5).slice(8) + '/' + dia(5).slice(5, 7);
    const pausa = () => new Promise(ok => setTimeout(ok, 60));
    const chaves = { liberado: true, autoatendimento: true, conversas: true, tarefaDaEquipe: false };
    const montar = async status => {
      const x = cenario(chaves);
      x.db._docs.set('usuarios/u3', { nome: 'Clara', departamento: 'contabil', roles: ['contabil'], nivel: 'pleno' });
      x.db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
      Z.prepararParaOTeste({ db: x.db, sockFalso: x.sock, driveFalso, chavesDoTeste: Object.assign({ equipe: true }, chaves), pasta, esperarFalso: async () => {}, claudeFalso });
      Z.statusParaOTeste(status);
      await Z.receber(texto(CLIENTE_FONE, 'menu')); await pausa();
      x.sock.mandadas.length = 0;
      x.doc = () => x.db._docs.get('solicitacoesEmail/' + W.idDaConversa(CLIENTE_FONE));
      x.textos = () => x.sock.mandadas.map(m => m.text || '').join('\n---\n');
      return x;
    };
    let x = await montar({ u1: ferias('u3') });
    await Z.receber(texto(CLIENTE_FONE, 'Queria falar com o Vitor')); await pausa();
    igual('de férias: o protocolo vai para quem cobre', x.doc().atendimento.responsaveis, ['u3']);
    verdade('e o cliente lê que ele está de férias, quando volta e quem responde: ' + x.textos(), x.textos().includes('*Vitor* está de férias e volta dia ' + volta + '.') && /Clara vai te responder/.test(x.textos()));
    x.sock.mandadas.length = 0;
    await Z.receber(texto(CLIENTE_FONE, 'é sobre o balanço')); await pausa();
    verdade('não repete o aviso: ' + x.textos(), !/férias/.test(x.textos()));

    // o atendimento já era do Vitor e ele saiu de férias depois
    x = await montar({});
    await Z.receber(texto(CLIENTE_FONE, 'Queria falar com o Vitor')); await pausa();
    igual('sem status, tudo como antes', [x.doc().atendimento.responsaveis, /férias|reunião/.test(x.textos())], [['u1'], false]);
    Z.statusParaOTeste({ u1: ferias('u3') });
    x.sock.mandadas.length = 0;
    await Z.receber(texto(CLIENTE_FONE, 'alguma novidade?')); await pausa();
    igual('saiu de férias com o atendimento aberto: a conversa espera quem cobre', x.doc().esperaDe, ['u3']);
    igual('e a Sona avisa, uma vez', x.textos().split('Quem te atende enquanto isso é *Clara*').length - 1, 1);
    x.sock.mandadas.length = 0;
    await Z.receber(texto(CLIENTE_FONE, 'ok, aguardo')); await pausa();
    verdade('na mensagem seguinte não avisa de novo', !/férias/.test(x.textos()));

    // ausente (um clique, sem hora para voltar): continua com ele
    x = await montar({ u1: { agora: { tipo: 'ausente', ate: new Date(Date.parse(dia(0)) + 27 * 3600000).toISOString() } } });
    await Z.receber(texto(CLIENTE_FONE, 'Queria falar com o Vitor')); await pausa();
    igual('ausente: o atendimento continua com ele', x.doc().atendimento.responsaveis, ['u1']);
    verdade('e o cliente sabe: ' + x.textos(), x.textos().includes('*Vitor* está ausente agora') && !/almoço|reunião/.test(x.textos()));

    // no almoço ninguém é chamado, e a espera só conta da volta (23/12/2026)
    {
      const relogio = Date.now, MIN = 60000;
      try {
        let agora = Date.UTC(2026, 11, 23, 14, 0);
        Date.now = () => agora;
        x = await montar({});
        Z.statusParaOTeste({}, true);
        await Z.receber(texto(CLIENTE_FONE, 'Queria falar com o Vitor')); await pausa();
        verdade('no almoço o cliente sabe a volta: ' + x.textos(), x.textos().includes('*Vitor* está ausente agora e volta às 13h10'));
        const passa = async min => { agora += min * MIN; const n = x.sock.mandadas.length; await Z.rodarEsperas(agora); await pausa(); return x.sock.mandadas.length - n; };
        const chamados = () => x.doc().atendimento.passos.filter(p => p.tipo === 'chamado').length;
        igual('aos 3, aos 10 e aos 60 minutos, nada', [await passa(3), await passa(7), await passa(50), chamados()], [0, 0, 0, 0]);
        igual('13h09, ainda nada', await passa(69), 0);
        igual('de volta, chama uma vez', [await passa(4), chamados()], [1, 1]);
      } finally { Date.now = relogio; Z.statusParaOTeste({}); }
    }

    // quem encerra entra de férias em até 3 dias: o cliente já fica sabendo
    for (const [n, tipo, quer] of [[3, 'ferias', true], [4, 'ferias', false], [2, 'folga', false]]) {
      x = await montar({});
      x.db._docs.set('usuarios/u1', Object.assign({}, x.db._docs.get('usuarios/u1'), { roles: ['staff', 'contabil'] }));
      await Z.receber(texto(CLIENTE_FONE, 'Queria falar com o Vitor')); await pausa();
      const conversa = W.idDaConversa(CLIENTE_FONE), quem = { conversa, criadoPor: 'Vitor', criadoPorUid: 'u1' };
      await Z.atenderAcao(Object.assign({ acao: 'aceitar' }, quem));
      Z.statusParaOTeste({ u1: { ausencia: { tipo, de: dia(n), volta: dia(n + 20), cobre: '' } } });
      x.sock.mandadas.length = 0;
      await Z.atenderAcao(Object.assign({ acao: 'encerrar' }, quem)); await pausa();
      igual('encerrou com ' + tipo + ' em ' + n + ' dias: ' + x.textos(), [/foi encerrado/.test(x.textos()), /\*Vitor\*.*férias/.test(x.textos())], [true, quer]);
    }

    // nas 4 h de quem respondeu, o cliente pede quem está de férias
    x = await montar({ u1: ferias('u2') });
    const daClara = W.pedidoDaEquipe(W.lerConversa(W.idDaConversa(CLIENTE_FONE), x.doc()), 'Oi, sou a Clara.', { nome: 'Clara', email: '', uid: 'u3' });
    await Z.atenderPedido(daClara, await x.db.collection('solicitacoesEmail').add(daClara), null); await pausa();
    x.sock.mandadas.length = 0;
    await Z.receber(texto(CLIENTE_FONE, 'Quero falar com o Vitor')); await pausa();
    verdade('pediu na conversa de outra pessoa: lê as férias e quem cobre, sem o "já avisei Vitor": ' + x.textos(), x.textos().includes('Quem te atende enquanto isso é *Nilma*') && !/avisei \*Vitor/.test(x.textos()));
    igual('e a conversa espera quem cobre', x.doc().esperaDe, ['u2']);
    Z.statusParaOTeste({});
  }


  // ---------- a Sona com a Área do Cliente (28/12/2026) ----------
  {
    const TOKEN = 'a'.repeat(40);
    const espera = (ms = 60) => new Promise(ok => setTimeout(ok, ms));
    const comArea = (chaves, extras) => {
      const x = cenario(Object.assign({ autoatendimento: true, ia: true, liberado: true, conversas: true }, chaves), extras);
      x.db.runTransaction = async fn => fn({ get: r => r.get(), set: (r, d, o) => r.set(d, o), update: (r, d) => r.update(d) });
      x.db._docs.set('areasClientePorEmpresa/123', { token: TOKEN });
      return x;
    };
    // as duas empresas no mesmo número
    const comDuas = (chaves, extras) => { const x = comArea(chaves, extras); x.db._docs.set('clientes/c2', { ativo: true, codigoOrigem: '456', nome: 'Mercado Bom LTDA', telefone: '(38) 99999-1234' }); x.db._docs.set('areasClientePorEmpresa/456', { token: 'b'.repeat(40) }); return x; };
    const RESPOSTA = '{"resposta": "Aqui está.", "documentos": [], "equipe": [], "chamado": null}';

    // 1. a situação do pedido
    {
      const { db } = comArea();
      db._docs.set('chamados/p1', { token: TOKEN, codigos: [123], tipo: 'ferias', titulo: 'Férias da Joana', situacao: 'respondido', criadoEm: new Date(Date.now() - 5 * 864e5).toISOString(), atualizadoEm: new Date().toISOString(), mensagens: [{ de: 'escritorio', texto: 'segredo da resposta', em: '2026-12-27T12:00:00.000Z' }] });
      db._docs.set('chamados/p2', { token: TOKEN, codigos: [123, 456], tipo: 'outro', titulo: 'Pedido do grupo', situacao: 'aberto', criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString(), mensagens: [] });
      saidaDoClaude = () => RESPOSTA;
      await Z.receber(texto(CLIENTE_FONE, 'como está o meu pedido das férias?'));
      const p = String(perguntasAoClaude[0]);
      verdade('a IA recebe a situação do pedido', p.includes('Pedido na Área do Cliente "Férias da Joana"') && p.includes('a resposta está na Área do Cliente'));
      igual('sem o texto da resposta nem o pedido do link de várias empresas', [p.includes('segredo da resposta'), p.includes('Pedido do grupo')], [false, false]);
    }

    // 1b. o aviso de pedido respondido
    {
      const pedido = x => Object.assign({ token: TOKEN, codigos: [123], titulo: 'Férias da Joana', whatsapp: CLIENTE_FONE }, x);
      const { db } = comArea({ avisoPedidos: true });
      const util0 = Date.parse('2026-12-28T17:00:00.000Z'), domingo0 = Date.parse('2026-12-27T17:00:00.000Z');
      igual('vai para a fila', await Z.avisarPedidoDaArea(db, pedido(), 'resposta'), 'na fila');
      const [caminho, w] = pendentes(db)[0];
      igual('para quem pediu, com o link da empresa (é o número do cadastro)', [w.para, w.origem, w.texto.includes(TOKEN + '/chamados'), w.texto.includes('"Férias da Joana"')], [CLIENTE_FONE, 'pedidoDaArea', true, true]);
      const agoraDeVerdade = Date.now;
      Date.now = () => domingo0;
      const noDomingo = await Z.atenderPedido(w, db.doc(caminho), null);
      Date.now = agoraDeVerdade;
      igual('na fila até fora do horário: espera', [noDomingo.status, !!noDomingo.esperarAte], ['pendente', true]);
      Date.now = () => util0;
      const saiu = await Z.atenderPedido(w, db.doc(caminho), null);
      Date.now = agoraDeVerdade;
      igual('e sai no expediente', saiu.status, 'enviado');
      verdade('link de várias empresas: não avisa', /várias empresas/.test(await Z.avisarPedidoDaArea(db, pedido({ codigos: [123, 456] }), 'resposta')));
      igual('número que não é mais da empresa: vai ao do cadastro', [await Z.avisarPedidoDaArea(db, pedido({ whatsapp: '5531988887777' }), 'conclusao'), pendentes(db).pop()[1].para], ['na fila', CLIENTE_FONE]);
      // outra pessoa da empresa (um contato registrado)
      Z.trocarContatos([{ numero: '5531977776666', nome: 'Rita', empresas: [{ codigo: '123', nome: 'Padaria Boa' }] }]);
      await Z.avisarPedidoDaArea(db, pedido({ whatsapp: '5531977776666' }), 'resposta');
      const [cr, rita] = pendentes(db).pop();
      igual('a outra pessoa recebe a entrada, sem o código', [rita.para, rita.texto.includes(TOKEN), rita.texto.includes('https://nilmacontabilidade.com/cliente')], ['5531977776666', false, true]);
      Date.now = () => util0 + 60000;
      const paraRita = await Z.atenderPedido(rita, db.doc(cr), null);
      Date.now = agoraDeVerdade;
      igual('e o envio a ela é aceito', paraRita.status, 'enviado');
      igual('o pedido feito pelo celular de teste não vira mensagem ao cliente', [await Z.avisarPedidoDaArea(db, pedido({ whatsapp: CELULAR_DO_TESTE }), 'conclusao'), pendentes(db).length], ['pedido de teste', pendentes(db).length]);
      Z.trocarContatos([]);
      const fechada = comArea({ avisoPedidos: true, liberado: false });
      igual('trava fechada: vai ao escritório como teste', [await Z.avisarPedidoDaArea(fechada.db, pedido(), 'resposta'), pendentes(fechada.db)[0][1].para], ['na fila, como teste', ESCRITORIO]);
      const desligada = comArea({});
      igual('a chave desligada com o aviso na fila: não sai', (await Z.atenderPedido(w, desligada.db.doc(caminho), null)).status, 'cancelado');
      const util = Date.parse('2026-12-28T17:00:00.000Z'), domingo = Date.parse('2026-12-27T17:00:00.000Z');
      igual('a chave desligada', Z.situacaoDoAvisoDePedidos(util), 'desligado');
      comArea({ avisoPedidos: true });
      Z.desconectarNoTeste(true); igual('sem o WhatsApp conectado: espera, sem gastar a marca', Z.situacaoDoAvisoDePedidos(util), 'espera'); Z.desconectarNoTeste(false);
      igual('no expediente sai, no domingo espera', [Z.situacaoDoAvisoDePedidos(util), Z.situacaoDoAvisoDePedidos(domingo)], ['pronto', 'espera']);
    }
    // a confirmação dos documentos enviados pela Área (30/12/2026)
    {
      const { db } = comArea({ avisoEnvios: true });
      const c = { token: TOKEN, codigos: [123], titulo: 'Documentos de 11/2026 enviados' };
      igual('a confirmação vai para a fila, ao número do cadastro', [await Z.confirmarEnvioDaArea(db, c, { mes: '11/2026', total: 4 }), pendentes(db)[0][1].para, pendentes(db)[0][1].origem], ['na fila', CLIENTE_FONE, 'envioDaArea']);
      const [caminho, w] = pendentes(db)[0];
      verdade('com o mês e quantos arquivos, sem o link', w.texto.includes('11/2026') && w.texto.includes('4 arquivos') && !w.texto.includes(TOKEN));
      igual('pronta com a chave ligada', Z.situacaoDaConfirmacaoDeEnvio(), 'pronto');
      const desligada = comArea({});
      igual('chave desligada: não sai', [Z.situacaoDaConfirmacaoDeEnvio(), (await Z.atenderPedido(w, desligada.db.doc(caminho), null)).status], ['desligado', 'cancelado']);
    }
    // o chamado aberto pela Sona leva o número
    {
      const { db } = comArea({ chamados: true });
      saidaDoClaude = () => '{"resposta": "Pedido registrado.", "documentos": [], "equipe": [], "chamado": {"tipo": "ferias", "titulo": "Férias do João", "texto": "Férias do João de 05/01 a 03/02"}}';
      await Z.receber(texto(CLIENTE_FONE, 'quero marcar as férias do João de 05/01 a 03/02'));
      igual('o pedido leva o número de quem pediu', [...db._docs.entries()].filter(([k]) => k.startsWith('areaClienteChamados/')).map(([, v]) => v.whatsapp), [CLIENTE_FONE]);
    }

    // 2. o Pix da guia
    {
      const futuro = new Date(Date.now() + 5 * 864e5), passado = new Date(Date.now() - 5 * 864e5);
      const br = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
      const guia = (chaves, venc, pix = '00020101PIX.', extra = {}) => { const lidos = []; const x = comArea(chaves, Object.assign({ leitorFalso: async () => ({ valor: 'R$1.102,94', vencimento: venc.replace(/\//g, '-') }), pixFalso: async (id, buffer, valor) => { lidos.push([id, valor]); return { pix }; } }, extra)); x.lidos = lidos; return x; };
      const mandaADas = async x => { const n = () => x.sock.mandadas.map(m => (m.document ? 'PDF' : m.text)); await Z.receber(texto(CLIENTE_FONE, 'menu')); const antes = n().length; await Z.receber(texto(CLIENTE_FONE, '1')); await espera(); return n().slice(antes); };
      let x = guia({ pixNasGuias: true, ia: false }, br(futuro));
      const saiu = await mandaADas(x);
      igual('o PDF, a frase e só o código, nesta ordem (o ponto do fim fica): ' + saiu[1], [saiu.length, saiu[0], /Pix copia e cola de .*R\$ 1\.102,94, vence em/.test(saiu[1]), saiu[2]], [3, 'PDF', true, '00020101PIX.']);
      igual('o leitor recebe o valor da guia', x.lidos, [['drv1', 1102.94]]);
      igual('a conversa guarda a frase, não o código', (x.db._docs.get('solicitacoesEmail/' + W.idDaConversa(CLIENTE_FONE)).mensagens || []).filter(m => m.texto.includes('00020101')).length, 0);
      for (const [nome, y] of [['chave desligada', () => guia({ ia: false }, br(futuro))], ['vencida', () => guia({ pixNasGuias: true, ia: false }, br(passado))], ['guia sem Pix', () => guia({ pixNasGuias: true, ia: false }, br(futuro), '')],
        ['leitor com erro', () => guia({ pixNasGuias: true, ia: false }, br(futuro), '', { pixFalso: async () => { throw new Error('x'); } })]]) igual(nome + ': só o PDF', await mandaADas(y()), ['PDF']);
      x = guia({ pixNasGuias: true, ia: false }, br(futuro));
      x.db._docs.set('areasCliente/' + TOKEN + '/guias/das', { valor: '1.102,94', vencimento: br(futuro), pagoEm: '2026-12-20' });
      igual('já paga: só o PDF', await mandaADas(x), ['PDF']);
      x = guia({ pixNasGuias: true, ia: false }, br(futuro));
      x.db._docs.set('areasCliente/' + TOKEN + '/guias/das-2026-11-456', { valor: '1.102,94', vencimento: br(futuro), pagoEm: '2026-12-20' });
      igual('a paga é de outra empresa do mesmo link: o Pix vai', (await mandaADas(x)).length, 3);
      // a leitura demorada não segura os outros números
      let solta;
      x = guia({ pixNasGuias: true, ia: false }, br(futuro), '', { pixFalso: () => new Promise(ok => { solta = ok; }) });
      igual('lendo o Pix: o PDF já foi e a fila anda', await mandaADas(x), ['PDF']);
      await Z.receber(texto(CLIENTE_FONE, 'menu'));
      const ate = x.sock.mandadas.length;
      solta({ pix: '00020101PIX.' }); await espera();
      igual('e o par sai quando a leitura acaba', x.sock.mandadas.slice(ate).map(m => m.text).pop(), '00020101PIX.');
    }

    // 3. o atendimento em Solicitações
    {
      const naArea = (db, t = TOKEN) => ((db._docs.get('areasCliente/' + t + '/resumo/atendimentos') || {}).itens || []);
      let x = comArea({ ia: false });
      x.db._docs.set('usuarios/u1', { nome: 'Vitor', departamento: 'contabil', roles: ['staff', 'contabil'], nivel: 'senior' });
      await Z.receber(texto(CLIENTE_FONE, 'Queria falar com o Vitor sobre um segredo meu')); await espera();
      igual('o atendimento aparece na Área da empresa', naArea(x.db).map(i => [i.codigo, i.empresa, i.situacao, i.quem]), [[123, 'Padaria Boa', 'recebido', '']]);
      igual('sem nada do que foi escrito', /segredo|999991234/.test(JSON.stringify(naArea(x.db))), false);
      const conversa = W.idDaConversa(CLIENTE_FONE), quem = { conversa, criadoPor: 'Vitor Souza', criadoPorUid: 'u1' };
      await Z.atenderAcao(Object.assign({ acao: 'aceitar' }, quem)); await espera();
      igual('aceito: em andamento, com o primeiro nome', naArea(x.db).map(i => [i.situacao, i.quem]), [['em andamento', 'Vitor']]);
      await Z.atenderAcao(Object.assign({ acao: 'encerrar' }, quem)); await espera();
      igual('encerrado: concluído, um item só', naArea(x.db).map(i => i.situacao), ['concluido']);
      x = comDuas({ ia: false });
      await Z.receber(texto(CLIENTE_FONE, 'isso é um absurdo, vocês são uns incompetentes')); await espera();
      igual('duas empresas e nenhuma escolhida: não vai para a Área de ninguém', [naArea(x.db), naArea(x.db, 'b'.repeat(40))], [[], []]);
      x = comArea({ ia: false, liberado: false });
      await Z.receber(texto(CELULAR_DO_TESTE, 'Queria falar com o Vitor')); await espera();
      igual('o celular de teste não entra na Área', naArea(x.db), []);
    }

    // 4. o arquivo do cliente em Enviados, e o link
    {
      const enviados = (db, t = TOKEN) => [...db._docs.entries()].filter(([k, v]) => k.startsWith('areasCliente/' + t + '/documentos/') && v.tipo === 'enviado').map(([, v]) => [v.nome, v.doCliente, v.canal]);
      const manda = m => Z.receber(chega(CLIENTE_FONE, m));
      let x = comArea({ arquivos: true, ia: false });
      await manda({ documentMessage: { fileName: 'extrato.pdf', mimetype: 'application/pdf' } }); await espera(250);
      igual('o PDF do cliente vai para Enviados', enviados(x.db).map(e => e.slice(1)), [[true, 'whatsapp']]);
      igual('e não vira guia', [...x.db._docs.keys()].filter(k => k.includes('/guias/')).length, 0);
      await manda({ imageMessage: { mimetype: 'image/jpeg' } }); await espera(250);
      igual('a foto também', enviados(x.db).length, 2);
      x = comDuas({ arquivos: true, ia: false });
      await manda({ documentMessage: { fileName: 'extrato.pdf', mimetype: 'application/pdf' } }); await espera(250);
      igual('duas empresas sem escolha: em nenhuma', [enviados(x.db), enviados(x.db, 'b'.repeat(40))], [[], []]);

      // a legenda e a mensagem a uma pessoa dizem de qual é
      const B = 'b'.repeat(40), pdf = (nome, caption) => ({ documentMessage: { fileName: nome, mimetype: 'application/pdf', ...(caption ? { caption } : {}) } });
      x = comDuas({ arquivos: true, ia: false });
      await Z.receber(texto(CLIENTE_FONE, 'é da Padaria Boa'));
      await manda(pdf('extrato.pdf', 'extrato da Mercado Bom')); await espera(250);
      igual('a legenda vale mais que a empresa escolhida antes', [enviados(x.db).length, enviados(x.db, B).length], [0, 1]);
      const naPasta = () => [...x.db._docs.keys()].filter(k => /^enviosSecretario\/[^/]+$/.test(k)).length;
      const antesDeNegar = naPasta();
      await manda(pdf('extrato.pdf', 'esse não é da Mercado Bom')); await espera(250);
      igual('a legenda nega a empresa da conversa: nem pasta nem Área', [naPasta() - antesDeNegar, enviados(x.db).length, enviados(x.db, B).length], [0, 0, 1]);
      await manda(pdf('NF Padaria Boa 12.pdf')); await espera(250);
      igual('o nome do arquivo cita a outra: não vai para a Área de nenhuma', [enviados(x.db).length, enviados(x.db, B).length], [0, 1]);
      x = comDuas({ arquivos: true, ia: false });
      await Z.receber(texto(CLIENTE_FONE, 'é da Padaria Boa'));
      Z.pessoaNoTeste(CLIENTE_FONE, 'u1');
      await Z.receber(texto(CLIENTE_FONE, 'agora os da Mercado Bom'));
      await manda(pdf('extrato.pdf')); await espera(250);
      igual('com uma pessoa na conversa, a troca escrita também vale', [enviados(x.db).length, enviados(x.db, B).length], [0, 1]);
      x = comArea({ arquivos: true, ia: false, numerosDeTeste: [CLIENTE_FONE] });
      await manda(pdf('extrato.pdf')); await espera(250);
      igual('o arquivo do celular de teste não entra na Área, nem com a trava aberta', enviados(x.db), []);

      x = comArea();
      await Z.receber(texto(CLIENTE_FONE, 'esqueci a senha da área do cliente'));
      const ditas = x.sock.mandadas.map(m => m.text).join('\n');
      igual('a senha: o endereço certo, sem o código e sem a IA', [ditas.includes('https://nilmacontabilidade.com/cliente'), /[0-9a-f]{40}/.test(ditas), perguntasAoClaude.length], [true, false, 0]);
      saidaDoClaude = () => RESPOSTA;
      await Z.receber(texto(CLIENTE_FONE, 'esqueci a senha da área do cliente'));
      igual('perguntou de novo: segue para a IA', perguntasAoClaude.length, 1);
      x = comArea();
      await Z.receber(texto('5531900001111', 'esqueci a senha da área do cliente'));
      igual('número sem cadastro: nenhum código nem nome de empresa', /[0-9a-f]{40}|Padaria/.test(x.sock.mandadas.map(m => m.text || (m.poll || {}).name).join('\n')), false);
    }

    // 5. a empresa escrita na mensagem
    {
      let x = comDuas();
      saidaDoClaude = () => RESPOSTA;
      await Z.receber(texto(CLIENTE_FONE, 'Olá! Quero falar da guia do DAS de novembro de 2026, da empresa Mercado Bom LTDA.'));
      verdade('responde direto pela empresa escrita', perguntasAoClaude.length === 1 && /Mercado Bom/.test(perguntasAoClaude[0]) && !/Padaria Boa/.test(perguntasAoClaude[0]));
      await Z.receber(texto(CLIENTE_FONE, 'e agora quero o balanço, da empresa Padaria Boa'));
      verdade('trocou de empresa: sem as falas da outra', /Padaria Boa/.test(perguntasAoClaude[1]) && !/Mercado Bom/.test(perguntasAoClaude[1]));
      x = comDuas({ iaCuida: true });
      saidaDoClaude = () => RESPOSTA;
      await Z.receber(texto(CLIENTE_FONE, 'me manda o balanço'));
      igual('sem dizer a empresa, pergunta', perguntasAoClaude.length, 0);
      await Z.receber(texto(CLIENTE_FONE, 'é da Padaria Boa'));
      verdade('o nome vale como resposta, e o pedido guardado segue', perguntasAoClaude.length === 1 && /Padaria Boa/.test(perguntasAoClaude[0]) && /me manda o balanço/.test(perguntasAoClaude[0]));
      const pergunta = async (resposta, minutos = 0) => {
        const y = comDuas({ iaCuida: true });
        saidaDoClaude = () => RESPOSTA;
        await Z.receber(texto(CLIENTE_FONE, 'me manda o balanço'));
        const real = Date.now;
        if (minutos) Date.now = () => real() + minutos * 60000;
        try { await Z.receber(texto(CLIENTE_FONE, resposta)); } finally { Date.now = real; }
        return [String(perguntasAoClaude[0] || ''), y];
      };
      const [longa] = await pergunta('é da Padaria Boa, preciso dele até amanhã para o banco');
      verdade('a resposta mais longa leva junto o pedido de antes', /me manda o balanço/.test(longa) && /até amanhã/.test(longa));
      const [comPedido] = await pergunta('a guia do DAS da Padaria Boa');
      verdade('o nome com outro pedido: o pedido não se perde', /guia do DAS/.test(comPedido) && /me manda o balanço/.test(comPedido));
      const [velho] = await pergunta('preciso da folha de dezembro da Padaria Boa', 10 * 24 * 60);
      verdade('dez dias depois, o pedido velho não volta', /folha de dezembro/.test(velho) && !/me manda o balanço/.test(velho));
      x = comDuas({ iaCuida: true });
      saidaDoClaude = () => RESPOSTA;
      await Z.receber(texto(CLIENTE_FONE, 'me manda o balanço da Padaria Boa'));
      await Z.receber(texto(CLIENTE_FONE, 'preciso emitir uma nota para a Mercado Bom'));
      igual('citou a outra sem deixar claro: pergunta, sem passar pela IA', [perguntasAoClaude.length, /Qual delas/.test(JSON.stringify(x.sock.mandadas.slice(-2)))], [1, true]);
      await Z.receber(texto(CLIENTE_FONE, 'Padaria Boa'));
      verdade('e o pedido segue pela escolhida', perguntasAoClaude.length === 2 && /emitir uma nota/.test(perguntasAoClaude[1]) && /Padaria Boa/.test(perguntasAoClaude[1]));
      const [tarde] = await pergunta('a Padaria Boa', 40);
      verdade('o nome 40 minutos depois ainda vale', /me manda o balanço/.test(tarde));
    }
  }


  // ---- 29/12/2026: os buracos das 100 personas, em conversas inteiras (robo/personas/conversa.js) ----
  {
    const lote = fs.mkdtempSync(path.join(require('os').tmpdir(), 'nads-buracos-'));
    const inicio = [{ diz: 'oi' }, { diz: 'tudo bem' }], func = inicio.concat({ toca: 'Funcionários' }), feito = func.concat({ aceita: 'Savio' }, { encerra: 'Savio' });
    const roteiros = {
      parar: inicio.concat({ toca: 'Guias e impostos' }, { toca: 'Quero minha guia do mês' }, { toca: 'DAS' }, { diz: 'para de me mandar mensagem, que saco' }, { passa: 6 }, { diz: 'obrigado' }),
      desistiu: inicio.concat({ diz: 'depois eu falo' }, { diz: 'obrigado' }, { diz: 'cancela' }),
      acidente: func.concat({ diz: 'meu funcionário sofreu um acidente, preciso abrir a CAT' }, { passa: 3 }, { diz: 'qual meu protocolo?' }, { diz: 'encerrar' }),
      nota: feito.concat({ diz: 'muito obrigada pela ajuda' }, { diz: 'obrigada' }, { diz: '10' }, { diz: '5' }),
      semNota: feito.concat({ diz: 'não quero dar nota' }),
      negado: inicio.concat({ toca: 'Extratos e comprovantes' }, { diz: 'a Nilma não, quero o Gustavo' }),
      menuZero: { empresas: ['Padaria Boa'], passos: [{ diz: 'menu' }, { diz: '6' }, { diz: 'a guia vence hoje!!!' }, { diz: 'menu' }, { diz: '0' }] },
    };
    for (const [nome, r] of Object.entries(roteiros)) fs.writeFileSync(path.join(lote, nome + '.json'), JSON.stringify(Array.isArray(r) ? { passos: r } : r));
    require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'personas', 'conversa.js'), '--pasta', lote, '--saida', path.join(lote, 'saida'), '--paralelo', '7', '--semente', '7', '--json']);
    const ler = nome => { try { return JSON.parse(fs.readFileSync(path.join(lote, 'saida', nome + '.json'), 'utf8')); } catch (e) { return {}; } };
    const falas = x => (x.eventos || []).filter(e => e.quem === 'sona').map(e => e.texto), ultima = x => falas(x).slice(-1)[0] || '';
    const parar = ler('parar');
    igual('parar de mandar: encerra o protocolo, pelo cliente', [parar.atendimento && parar.atendimento.status, parar.atendimento && parar.atendimento.motivo], ['encerrado', 'cliente']);
    verdade('parar de mandar: pede desculpa e não fala mais', /inc[oô]modo/.test(ultima(parar)));
    const desistiu = ler('desistiu');
    verdade('quem desistiu não vira protocolo', !desistiu.atendimento && falas(desistiu).length > 0 && W.FRASES_DE_QUEM_DESISTIU.includes(ultima(desistiu)));
    const acidente = ler('acidente'), pedido = ((acidente.atendimento || {}).pedido || []).join(' | ');
    verdade('o que escreve esperando entra no pedido, com a urgência', /URGENTE, citou ACIDENTE/.test(pedido) && falas(acidente).some(t => /anot|guardei/i.test(t)));
    verdade('qual meu protocolo? tem resposta', falas(acidente).filter(t => t.includes('2026-000001')).length >= 3);
    igual('encerrar escrito fecha o protocolo', acidente.atendimento && acidente.atendimento.status, 'encerrado');
    const nota = ler('nota');
    igual('obrigado e 10 não gastam a nota', nota.atendimento && nota.atendimento.nota, 5);
    verdade('o obrigado depois de encerrado não recomeça a conversa', !falas(nota).slice(-5).some(t => /tudo bem\?/.test(t)));
    verdade('não quero dar nota: agradece, sem virar pedido', W.FRASES_DE_NOTA_RECUSADA.includes(ultima(ler('semNota'))));
    verdade('a Nilma não: não chama a Nilma', !falas(ler('negado')).some(t => /\*Nilma\*/.test(t)));
    const zero = ler('menuZero');
    igual('o 0 Encerrar do menu fecha o protocolo aberto', zero.atendimento && zero.atendimento.status, 'encerrado');
    fs.rmSync(lote, { recursive: true, force: true });
  }

  fs.rmSync(pasta, { recursive: true, force: true });
  console.log(falhas ? falhas + ' de ' + total + ' testes do WhatsApp FALHARAM' : 'todos os ' + total + ' testes do WhatsApp passaram');
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
