// O relatório do PGDAS-D ao cliente (16/12/2026: "suba o extrato do PGDAS-D, crie um relatório bem bonito e dispare para o
// cliente"). A tela (nads › Fiscal › Relatório › Extratos do PGDAS-D) lê o extrato, confere e desenha o PDF de uma página;
// ao pedir o envio ela grava o lote e os PDFs prontos e o robô só manda:
//
//   lotesPgdas/{lote} { status: 'enviando' → 'disparar' (a tela, com disparadoPor/disparadoPorUid) → disparando → disparado
//                       (o robô), criadoEm, criadoPor, criadoPorUid, total, resultados.<código>_<AAAA-MM> }
//   lotesPgdas/{lote}/itens/{k} { codigo, empresa, cnpj, periodo ('AAAA-MM'), nome, rascunho, pdf: Bytes }
//
// A TRAVA (como a do Mandei, mandei.js): enquanto LIBERADO_PARA_CLIENTES for false, o e-mail sai SÓ para o escritório
// (INTERNOS), com "[TESTE]" no assunto, e nada é gravado no Drive do cliente. O relatório em rascunho (a regra do IBS/CBS
// ainda não validada pelo Fiscal) nunca vai ao cliente, mesmo liberado. Liberar é mudar a constante, com o ok do escritório
// e a validação do Fiscal, e atualizar o robô (a versão da robo-nilma).
//
// Cada envio fica registrado em solicitacoesEmail (tipo 'envioPgdas'). Não mexe no Relatório do Fiscal (controleTributos).
const { ouvir } = require('./ouvinte');
const dp = require('./envios-do-dp');
const painel = require('./painel');

const COLECAO = 'lotesPgdas';
// liberado em 18/12/2026 pelo dono ("libera o extrato do PGDAS envio para clientes para enviar mesmo fora de teste")
const LIBERADO_PARA_CLIENTES = true;
const INTERNOS = ['nilmacontabilidade@gmail.com'];
const MAX_ITENS = 60;
const MAX_PDF = 900000;
// lote esquecido (a pessoa fechou a tela no meio): some do banco, com os itens, como o das guias
const ESQUECIDO_MS = 3 * 24 * 36e5;
const COMPETENCIA = /^20\d{2}-(0[1-9]|1[0-2])$/;

const ROTULO_DO_ANEXO = 'Resumo do Simples Nacional';
const MODELO_PADRAO = {
  assunto: 'Resumo do Simples Nacional · {competencia} · {cliente}',
  texto: 'Olá, {cliente}!\n\nSegue em anexo o resumo do Simples Nacional referente a {mes}: o faturamento dos últimos 12 meses, a faixa em que a empresa está e as alíquotas de cada atividade.\n\nQualquer dúvida, é só responder este e-mail.\n\nAtenciosamente,\nNilma Contabilidade',
};
const MODELO_TESTE = {
  assunto: '[TESTE · não foi ao cliente] ' + MODELO_PADRAO.assunto,
  // o aviso de teste vai numa faixa amarela no alto do e-mail (htmlDoRelatorioPgdas); o texto é o mesmo
  texto: MODELO_PADRAO.texto,
};
const MODELO = { config: 'envioPgdas', padrao: MODELO_PADRAO, chip: 'Fiscal', rotulo: 'do relatório do PGDAS-D', rodape: 'Mensagem enviada pelo sistema do escritório com o resumo do Simples Nacional.' };

// ---------- funções puras (testadas sem rede) ----------

/**
 * Para quem o e-mail vai. Só chega ao cliente com a trava liberada, o relatório validado (não rascunho) e e-mail no cadastro;
 * em qualquer outro caso vai ao escritório, e `motivo` diz por quê (aparece no resultado do lote).
 */
function destinoDoEnvio({ liberado = LIBERADO_PARA_CLIENTES, rascunho, doCliente, internos = INTERNOS }) {
  const clientes = Array.isArray(doCliente) ? doCliente.filter(Boolean) : [];
  if (liberado && !rascunho && clientes.length) return { para: clientes, teste: false, motivo: '' };
  const motivo = !liberado ? 'o envio do relatório aos clientes ainda não foi liberado (modo teste)'
    : rascunho ? 'relatório em rascunho (a regra do IBS/CBS ainda não foi validada pelo Fiscal)'
      : 'o cliente não tem e-mail no cadastro';
  return { para: internos.slice(), teste: true, motivo };
}

/**
 * Os números do relatório que a tela gravou no item (resumo), conferidos: só o que é número ou texto do formato esperado
 * entra no e-mail (o que vem do banco nunca vai direto para o HTML sem passar por aqui). Sem resumo, o e-mail sai só com o PDF.
 */
function resumoDoItem(it) {
  const r = it && typeof it.resumo === 'object' && it.resumo ? it.resumo : {};
  const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const t = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  return {
    rbt12: n(r.rbt12), media: n(r.media), mesesNaMedia: n(r.mesesNaMedia), faixa: n(r.faixa), faixaTexto: t(r.faixaTexto, 80), percentualDoLimite: n(r.percentualDoLimite), limite: n(r.limite), rascunho: r.rascunho === true,
    das: r.das && n(r.das.valor) != null ? { valor: r.das.valor, vencimento: t(r.das.vencimento, 12) } : null,
    aliquotas: lista(r.aliquotas, 12).filter(a => a && n(a.aliquotaEfetiva) != null).map(a => ({ atividade: t(a.atividade, 120), aliquotaEfetiva: a.aliquotaEfetiva })),
    meses: lista(r.meses, 12).filter(m => m && n(m.valor) != null).map(m => ({ rotulo: t(m.rotulo, 10), valor: m.valor })),
  };
}

/** Por que o item não pode ir ('' = pode): o que a tela gravou conferido de novo no robô. */
function motivoDoItem(it) {
  if (!it || typeof it !== 'object') return 'item vazio';
  if (!Number.isInteger(it.codigo) || it.codigo <= 0) return 'item sem o código do cliente';
  if (!COMPETENCIA.test(String(it.periodo || ''))) return 'item sem a apuração (AAAA-MM)';
  const pdf = it.pdf;
  if (!pdf || typeof pdf.length !== 'number' || pdf.length < 100 || pdf.length > MAX_PDF) return 'o PDF do relatório não veio (ou passa do tamanho)';
  if (String(Buffer.from(pdf).slice(0, 5)) !== '%PDF-') return 'o arquivo do relatório não é um PDF';
  return '';
}

// ---------- o banco e o Drive ----------

async function quemPode(db, uid) {
  const u = uid ? ((await db.collection('usuarios').doc(String(uid)).get()).data() || {}) : {};
  const papeis = Array.isArray(u.roles) ? u.roles : (u.role ? [u.role] : []);
  return papeis.includes('admin') || papeis.includes('fiscal') || u.departamento === 'fiscal';
}

// o disparo: um e-mail por cliente e apuração
async function dispararLote(db, ref, lote, deps) {
  const { log } = deps;
  if (!(await quemPode(db, lote.disparadoPorUid))) throw new Error('só o Fiscal e o administrador disparam o relatório do PGDAS-D');
  await ref.update({ status: 'disparando', disparandoEm: new Date().toISOString() });
  const itens = (await ref.collection('itens').get()).docs.map(d => Object.assign({ id: d.id }, d.data())).slice(0, MAX_ITENS);
  const ativos = await require('./clientes-cache').clientesAtivos(db, m => log(m));
  const jaFeitos = lote.resultados && typeof lote.resultados === 'object' ? lote.resultados : {};
  let enviados = 0;
  let erros = 0;
  let drive = null;
  let destinoDaPasta = null;
  for (const it of itens) {
    const chave = it.codigo + '_' + it.periodo;
    // disparar de novo não manda outra vez para quem já recebeu
    if (jaFeitos[chave] && jaFeitos[chave].status === 'enviado') { enviados++; continue; }
    const resultado = { codigo: it.codigo, periodo: it.periodo, empresa: String(it.empresa || ''), nome: String(it.nome || '') };
    try {
      const motivo = motivoDoItem(it);
      if (motivo) throw new Error(motivo);
      let doCliente = [];
      let cliente = null;
      try { ({ cliente, para: doCliente } = await dp.destinatarios(db, it.codigo, ativos)); } catch (e) { /* sem e-mail: o destino cai no escritório */ }
      const destino = destinoDoEnvio({ rascunho: !!it.rascunho, doCliente });
      const nomeDoCliente = String((cliente && cliente.nome) || it.empresa || '').trim();
      const buffer = Buffer.from(it.pdf);
      const cfg = deps.config ? await deps.config().catch(() => ({})) : {};
      // o e-mail é o do relatório (email-html.js, htmlDoRelatorioPgdas), com os números que a tela gravou no item
      const ctx = {
        enviar: deps.enviar, caixa: deps.caixa, assinatura: cfg.assinatura || 'Nilma Contabilidade', modelo: destino.teste ? Object.assign({}, MODELO, { config: 'envioPgdasTeste', padrao: MODELO_TESTE }) : MODELO,
        montarHtml: require('./email-html').htmlDoRelatorioPgdas, extraDoHtml: { teste: destino.teste, resumo: resumoDoItem(it) },
        // o relatório também na Área do Cliente (28/12/2026); no teste, não
        ...(destino.teste ? {} : { naArea: { codigos: [String(it.codigo)], area: 'fiscal' } }),
      };
      const anexos = [{ nome: String(it.nome || 'resumo.pdf'), mime: 'application/pdf', buffer, rotulo: ROTULO_DO_ANEXO }];
      const { gmailId, assunto } = await dp.mandarEmailDoDp(db, { comp: it.periodo, nome: nomeDoCliente, para: destino.para, anexos }, ctx);
      const agora = new Date().toISOString();
      await db.collection('solicitacoesEmail').add({
        tipo: 'envioPgdas', origem: 'lote', lote: ref.id, status: 'enviado', teste: destino.teste, competencia: it.periodo, codigo: String(it.codigo), empresa: nomeDoCliente,
        arquivos: [], para: destino.para, enviados: [String(it.nome || '')], assunto, gmailId, enviadoEm: agora, criadoEm: agora,
        criadoPor: lote.disparadoPor || '', criadoPorUid: lote.disparadoPorUid || '',
      });
      Object.assign(resultado, { status: 'enviado', para: destino.para, teste: destino.teste, motivoDoTeste: destino.motivo, enviadoEm: agora, salvo: null });
      // no Drive, na pasta do cliente, só quando foi mesmo ao cliente (no teste nada é gravado lá)
      if (!destino.teste) {
        try {
          if (!drive) {
            drive = deps.getDrive();
            const L = require('./lote-dp');
            destinoDaPasta = require('./lote-fiscal').destinoPeloArquivador(await L.contextoDoArquivador(db));
          }
          const m = destinoDaPasta(it.codigo, 'DAS', it.periodo, String(it.nome));
          if (!m || !m.destino.length) throw new Error('sem a pasta do DAS no Drive');
          const DA = require('./drive-arquivos');
          const pastaId = await DA.garantirCaminho(drive, m.destino.map(p => String(p).normalize('NFC')));
          const salvo = await DA.salvarArquivoComId(drive, pastaId, m.nome, buffer);
          resultado.salvo = { nome: salvo.nome || m.nome, pasta: m.destino.join('/'), id: salvo.id || '' };
        } catch (err) { resultado.erroNoDrive = String(err.message || err).slice(0, 200); }
      }
      enviados++;
    } catch (err) {
      Object.assign(resultado, { status: 'erro', erro: String(err.message || err).slice(0, 300) });
      erros++;
    }
    await ref.update({ ['resultados.' + chave]: resultado });
  }
  await ref.update({ status: 'disparado', disparadoEm: new Date().toISOString(), enviados, erros });
  log('relatório do PGDAS-D: disparado para', enviados, 'cliente(s)' + (LIBERADO_PARA_CLIENTES ? '' : ' (modo teste: só o escritório)') + (erros ? ', ' + erros + ' com erro' : ''));
  painel.atividade('gmail', 'Disparou o relatório do PGDAS-D (' + enviados + ' clientes' + (erros ? ', ' + erros + ' com erro' : '') + ')', lote.disparadoPor ? 'pedido de ' + lote.disparadoPor : '');
}

// deps: { enviar(dados), getDrive(), config() (a assinatura: config/cobranca), caixa, log }, os mesmos do lote do Fiscal
function iniciarLotePgdas(db, deps) {
  const { log } = deps;
  let ocupado = false;
  let deNovo = false;
  async function atender() {
    if (ocupado) { deNovo = true; return; }
    ocupado = true;
    require('./ocupado').marcar('lote-pgdas', 'Relatório do PGDAS-D');
    try {
      do {
        deNovo = false;
        const snap = await db.collection(COLECAO).where('status', 'in', ['disparar', 'cancelado']).get();
        for (const doc of snap.docs.sort((a, b) => String(a.get('criadoEm')).localeCompare(String(b.get('criadoEm'))))) {
          const lote = doc.data();
          try {
            if (lote.status === 'cancelado') { await db.recursiveDelete(doc.ref); log('lote do PGDAS-D', doc.id, 'excluído por', lote.canceladoPor || '?'); }
            else await dispararLote(db, doc.ref, lote, deps);
          } catch (err) {
            log('lote do PGDAS-D', doc.id, 'deu erro:', err.message);
            painel.erro('gmail', 'O relatório do PGDAS-D deu erro', err.message);
            await doc.ref.update({ status: 'erro', erro: String(err.message || err).slice(0, 300), erroEm: new Date().toISOString() }).catch(() => {});
          }
        }
      } while (deNovo);
    } catch (err) { log('lote do PGDAS-D: não li a fila:', err.message); } finally { ocupado = false; require('./ocupado').marcar('lote-pgdas', null); }
  }
  // primeiro o disparo que ficou no meio (vira erro, sem repetir); só depois a fila, para não pegar o lote que esta partida já atende
  require('./lote-dp').recuperarInterrompidos(db, { colecao: COLECAO, nome: 'lote do PGDAS-D', onde: 'na lista deste envio e nos Enviados do Gmail' }, log)
    .catch(err => log('lote do PGDAS-D: não recuperei os interrompidos:', err.message))
    .then(() => ouvir('Relatório do PGDAS-D', () => db.collection(COLECAO).where('status', 'in', ['disparar', 'cancelado']), () => { void atender(); }, log));
  setInterval(async () => {
    try {
      const velhos = await db.collection(COLECAO).where('criadoEm', '<', new Date(Date.now() - ESQUECIDO_MS).toISOString()).limit(10).get();
      for (const d of velhos.docs) await db.recursiveDelete(d.ref);
    } catch (e) { /* tenta de novo depois */ }
  }, 6 * 36e5);
  log('relatório do PGDAS-D: ligado' + (LIBERADO_PARA_CLIENTES ? '' : ' (modo teste: só o escritório)'));
}

module.exports = {
  iniciarLotePgdas,
  // puras, pro teste
  destinoDoEnvio, motivoDoItem, resumoDoItem,
  LIBERADO_PARA_CLIENTES, INTERNOS, MODELO_PADRAO, MODELO_TESTE, COLECAO,
};
