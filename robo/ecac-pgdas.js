// O faturamento fiel do Simples pela Receita (25/11/2026, o dono: "preciso que o robô baixe relatório de faturamento do ecac
// para ter um relatório fiel na área do cliente e no faturamento"; escolheu o PGDAS-D como o faturamento fiel do Simples, o
// robô no e-CAC já, e o escritório tem procuração de todas). Roda no NILMA-SERVER, num processo próprio (robo-modulo.js).
//
// Como entra: no Chrome do robô do FGTS (fgts-chrome.js: o perfil com o certificado e-CNPJ do ESCRITÓRIO e a regra que
// escolhe esse certificado sozinho no gov.br), numa aba só sua. Entra no e-CAC uma vez, e para cada cliente troca o perfil
// para "Procurador" com o CNPJ dele. Nunca digita senha e nunca resolve verificação "não sou um robô": com ela na tela, o
// lote para e os pedidos esperam a próxima noite.
//
// Quando: só das 23h às 8h (o e-CAC só aceita robô fora das 8h–23h; core tarefas.pgdas.dentroDaJanelaDoEcac). A trava vale
// por cima do horário da Central dos robôs. Entre uma troca de perfil e outra, no mínimo 35 s (a Receita pede 30 s).
//
// O que faz em cada pedido (pedidosPgdas/{id}: { status: 'pendente', modo, cnpj, codigo, empresa, competencia: 'aaaa-mm' }):
//   modo 'ensaio':  só entra, troca o perfil e anota as telas (passos) até a lista das declarações do ano, sem baixar nada:
//                   para acertar o caminho do portal na primeira noite;
//   modo 'extrato': baixa o extrato do PGDAS-D da competência, lê (core tarefas.pgdas.extratoDoPgdas), confere o CNPJ,
//                   junta no resumo da empresa (pgdas/{código}: os meses, a RBT12, a declaração, a data da consulta) e deixa
//                   o PDF na pasta Claudio Secretario/<aaaa-mm>/<cód> - <nome>, de onde o arquivador já arquiva o PGDAS-D
//                   no FISCAL do cliente.
//
// O caminho no portal (os endereços e os textos em PORTAL) foi escrito pelo que a Receita publica, sem ter entrado ainda: é
// a primeira coisa a acertar com o modo 'ensaio' (pedido pela Central dos robôs, numa empresa de teste).
'use strict';
const fs = require('fs');
const path = require('path');

const COLECAO = 'pedidosPgdas';
const ROBO = 'pgdas';
const NOME = 'Simples na Receita (e-CAC)';
const ENTRADA = process.env.PGDAS_ENTRADA || 'G:\\Meu Drive\\Claudio Secretario';
const MAX_TENTATIVAS = 3;
const { limparDocumento, ehCnpj, documentoComPontuacao } = require('./gerado/documento');
const COMPETENCIA_OK = /^20\d{2}-(0[1-9]|1[0-2])$/;
const dormirPadrao = ms => new Promise(r => setTimeout(r, ms));
// a tela do Chrome do robô (a tela ao vivo e os cliques da pessoa usam estas medidas)
const LARGURA = 1280, ALTURA = 900;
// a Central dos robôs, para o aviso no celular
const LINK_CENTRAL = 'https://robos.nilmacontabilidade.com';
const core = () => require('./gerado/danfse');

// ---------- funções puras (o teste-ecac-pgdas.js roda sem banco e sem portal) ----------

/** O pedido dá para atender? '' = sim; senão, o motivo. */
function motivoDoPedidoRuim(p) {
  if (!p || typeof p !== 'object') return 'pedido vazio';
  if (!['extrato', 'ensaio'].includes(p.modo)) return 'modo desconhecido (' + String(p.modo) + ')';
  if (!ehCnpj(String(p.cnpj || ''))) return 'sem o CNPJ da empresa (14 posições)';
  if (!Number.isInteger(Number(p.codigo)) || Number(p.codigo) <= 0) return 'sem o código da empresa';
  if (!COMPETENCIA_OK.test(String(p.competencia || ''))) return 'competência inválida (' + String(p.competencia) + ')';
  return '';
}

/** A fila na ordem: o "na frente" primeiro, depois o mais antigo. */
function ordemDaFila(itens) {
  return [...itens].sort((a, b) => (Number(!!b.dados.naFrente) - Number(!!a.dados.naFrente)) || String(a.dados.criadoEm || '').localeCompare(String(b.dados.criadoEm || '')));
}

const semCaracteresRuins = s => String(s || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

/** "PGDAS-D EXTRATO 10-2026 58.pdf" (o arquivador reconhece pelo conteúdo; o nome só ajuda quem olha a pasta) */
function nomeDoPdf(codigo, competencia) {
  const [ano, mes] = String(competencia).split('-');
  return 'PGDAS-D EXTRATO ' + mes + '-' + ano + ' ' + codigo + '.pdf';
}

/** Claudio Secretario/<aaaa-mm>/<cód> - <nome> (a pasta de mês e a do cliente, como o robô do Gmail e o nads gravam) */
function pastaDeEntrada(raiz, competencia, codigo, empresa) {
  return path.join(raiz, competencia, semCaracteresRuins(codigo + ' - ' + (empresa || 'sem nome')));
}

/** O próximo momento em que a janela do e-CAC abre DEPOIS desta noite (depois de uma verificação de robô, só amanhã). */
function proximaNoite(agoraMs) {
  const P = core();
  let t = agoraMs;
  while (P.dentroDaJanelaDoEcac(t)) t += 15 * 60000;
  return t + P.esperaAteAJanela(t);
}

// ---------- a manhã com a pessoa (28/11/2026, o dono: "alguém clica de manhã") ----------
// Na primeira noite com o login certo, o gov.br mostrou o desafio "não sou um robô" (hCaptcha). Ninguém resolve de madrugada:
// o robô deixa para as 7h, ainda dentro da janela do e-CAC (até as 8h). Às 7h ele tenta de novo; com o desafio na tela, avisa
// no celular e manda a tela ao vivo para a Central dos robôs, onde a pessoa clica (o robô repete o clique, como no FGTS).
// Depois do login, segue sozinho até as 8h. O robô nunca resolve o desafio.
function minutoEmBrasilia(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return Number(p.hour) * 60 + Number(p.minute);
}
/** das 7h às 7h59, em Brasília: a hora da pessoa */
const naManha = ms => Math.floor(minutoEmBrasilia(ms) / 60) === 7;
/** a próxima vez que der 7h (se já é 7h, a de amanhã) */
function proximaManha(ms) {
  const m = minutoEmBrasilia(ms);
  const faltam = ((7 * 60 - m) + 1440) % 1440 || 1440;
  return ms + faltam * 60000 - (new Date(ms).getUTCSeconds() * 1000 + new Date(ms).getUTCMilliseconds());
}
/**
 * até quando a pessoa pode resolver: 20 min, sem passar das 7h55. 01/12/2026: são dois desafios (o da Receita e, no
 * "Seu certificado digital", o do gov.br), e 10 min não deram.
 */
function fimDaEsperaDaPessoa(ms) {
  const m = minutoEmBrasilia(ms);
  return Math.min(ms + 20 * 60000, ms + (7 * 60 + 55 - m) * 60000);
}

/** "58 PADARIA (10/2026)" para o painel. */
const quem = p => String(p.codigo) + ' ' + String(p.empresa || '').slice(0, 40) + ' (' + String(p.competencia).slice(5) + '/' + String(p.competencia).slice(0, 4) + ')';

/**
 * Atende um lote de pedidos, um por vez. Tudo de fora vem em `o` (o teste passa versões falsas):
 *   o.pedidos: [{ ref, dados }] na ordem; o.portal: { entrar(), trocarPerfil(cnpj), baixarExtrato(competencia), ensaio(competencia) };
 *   o.lerPgdas(codigo) / o.gravarPgdas(codigo, doc); o.textoDoPdf(bytes); o.gravarPdf(pedido, bytes) (devolve o caminho);
 *   o.agora(), o.dormir(ms), o.log, o.painel (opcional), o.parar() (true = pare de pegar pedido).
 * Devolve { feitos, parouPor: '' | 'janela' | 'captcha' | 'login' | 'parada', esperarAte }.
 */
async function atenderLote(o) {
  const P = core();
  const agora = o.agora || Date.now;
  const dormir = o.dormir || dormirPadrao;
  const painel = o.painel || { fazendo() {}, atividade() {}, erro() {} };
  let feitos = 0;
  let ultimoPerfilEm = o.ultimoPerfilEm || 0;
  if (!P.dentroDaJanelaDoEcac(agora())) return { feitos, parouPor: 'janela', esperarAte: agora() + P.esperaAteAJanela(agora()) };
  const manha = naManha(agora());
  // de manhã, com quem avisar, o desafio vai para a pessoa (a tela ao vivo no primeiro pedido do lote)
  const pessoa = manha && o.pessoa && o.pedidos.length ? { ref: o.pedidos[0].ref, ate: fimDaEsperaDaPessoa(agora()), avisar: o.pessoa.avisar } : null;
  const entrada = await o.portal.entrar(pessoa ? { pessoa } : {});
  // a tela de agora, quando algo não fecha (27/11/2026): vai para o pedido, para acertar o caminho do portal
  const tela = async () => { try { return o.portal.diagnostico ? String(await o.portal.diagnostico()) : ''; } catch (_) { return ''; } };
  if (entrada) {
    const naTela = await tela();
    // a verificação de robô de madrugada: fica para as 7h, com a pessoa; de manhã sem ninguém (ou o login que não fecha): a
    // próxima noite
    const praManha = entrada === 'captcha' && !manha;
    const quando = praManha ? 'às 7h alguém resolve na Central dos robôs' : 'tento de novo na próxima noite';
    painel.erro(ROBO, entrada === 'captcha' ? 'O gov.br pediu a verificação "não sou um robô"' : 'O e-CAC não entrou com o certificado do escritório', 'os pedidos esperam: ' + quando);
    for (const it of o.pedidos) await it.ref.update({ aviso: (entrada === 'captcha' ? 'o gov.br pediu a verificação "não sou um robô"; ' : 'o e-CAC não entrou com o certificado; ') + quando, ...(naTela ? { tela: naTela } : {}) }).catch(() => {});
    return { feitos, parouPor: entrada === 'captcha' ? 'captcha' : 'login', esperarAte: praManha ? proximaManha(agora()) : proximaNoite(agora()) };
  }
  for (const it of o.pedidos) {
    if (o.parar && o.parar()) return { feitos, parouPor: 'parada', esperarAte: 0 };
    const p = it.dados;
    const ruim = motivoDoPedidoRuim(p);
    if (ruim) { await it.ref.update({ status: 'erro', erro: ruim, fimEm: new Date(agora()).toISOString() }); continue; }
    // a troca de perfil só a cada 35 s (a Receita pede 30); a janela é conferida DEPOIS da espera
    const falta = ultimoPerfilEm + P.ESPERA_ENTRE_PERFIS_MS - agora();
    if (falta > 0) await dormir(falta);
    if (o.parar && o.parar()) return { feitos, parouPor: 'parada', esperarAte: 0 };
    if (!P.dentroDaJanelaDoEcac(agora())) return { feitos, parouPor: 'janela', esperarAte: agora() + P.esperaAteAJanela(agora()), ultimoPerfilEm };
    const tentativas = (Number(p.tentativas) || 0) + 1;
    await it.ref.update({ status: 'trabalhando', inicioEm: new Date(agora()).toISOString(), tentativas, aviso: '' });
    painel.fazendo(ROBO, 'PGDAS-D de ' + quem(p));
    const passos = [];
    const passo = t => { passos.push({ em: new Date(agora()).toISOString(), texto: String(t).slice(0, 900) }); };
    try {
      passo('trocando o perfil para Procurador de ' + p.cnpj);
      const perfil = await o.portal.trocarPerfil(p.cnpj);
      ultimoPerfilEm = agora();
      if (perfil) throw new Error(perfil);
      if (p.modo === 'ensaio') {
        const r = await o.portal.ensaio(p.competencia);
        for (const x of r.passos || []) passos.push(x);
        await it.ref.update({ status: 'pronto', fimEm: new Date(agora()).toISOString(), passos: passos.slice(-40), resultado: { ensaio: true, achouOMes: !!r.achouOMes } });
        painel.atividade(ROBO, 'Conferiu o caminho do PGDAS-D de ' + quem(p) + ' (ensaio, nada baixado)', r.achouOMes ? 'achou a declaração do mês' : 'não achou a declaração do mês');
        feitos++;
        continue;
      }
      passo('baixando o extrato do PGDAS-D de ' + p.competencia);
      const baixado = await o.portal.baixarExtrato(p.competencia);
      if (baixado.erro) throw new Error(baixado.erro);
      const bytes = baixado.bytes;
      if (!bytes || bytes.length < 5 || Buffer.from(bytes.slice(0, 5)).toString('latin1') !== '%PDF-') throw new Error('o arquivo baixado não é um PDF');
      const extrato = P.extratoDoPgdas(await o.textoDoPdf(bytes));
      if (!extrato) throw new Error('o PDF baixado não é um extrato do PGDAS-D');
      if (extrato.competencia !== p.competencia) throw new Error('o extrato baixado é de ' + extrato.competencia + ', não de ' + p.competencia);
      const empresa = { codigo: Number(p.codigo), cnpj: String(p.cnpj), nome: String(p.empresa || '') };
      // o CNPJ que não bate é recusado aqui (nada é gravado)
      const doc = P.juntarExtrato(P.lerPgdasDaEmpresa(await o.lerPgdas(empresa.codigo)), extrato, empresa, new Date(agora()));
      await o.gravarPgdas(empresa.codigo, doc);
      passo('gravado no resumo da empresa (pgdas/' + empresa.codigo + ')');
      let arquivo = '';
      try { arquivo = await o.gravarPdf(p, bytes); passo('PDF deixado para o arquivador: ' + arquivo); }
      catch (err) { passo('o PDF não foi para o Drive: ' + err.message); o.log('PGDAS: o PDF de', quem(p), 'não foi para o Drive -', err.message); }
      await it.ref.update({ status: 'pronto', fimEm: new Date(agora()).toISOString(), passos: passos.slice(-40), erro: '',
        resultado: { receita: extrato.receita.total, rbt12: extrato.rbt12, declaracao: extrato.declaracao, transmitidaEm: extrato.transmitidaEm, meses: 1 + extrato.anteriores.length, arquivo } });
      painel.atividade(ROBO, 'Baixou o PGDAS-D de ' + quem(p), 'receita do mês R$ ' + extrato.receita.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + (extrato.rbt12 != null ? ' · RBT12 R$ ' + extrato.rbt12.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''));
      feitos++;
    } catch (err) {
      const motivo = String((err && err.message) || err).slice(0, 300);
      const naTela = await tela();
      if (naTela) passo('tela: ' + naTela);
      const deNovo = tentativas < MAX_TENTATIVAS && !/procura[cç][aã]o|outro CNPJ|n[aã]o h[aá] declara/i.test(motivo);
      await it.ref.update({ status: deNovo ? 'pendente' : 'erro', erro: motivo, fimEm: new Date(agora()).toISOString(), passos: passos.slice(-40) });
      painel.erro(ROBO, 'O PGDAS-D de ' + quem(p) + (deNovo ? ' fica para a próxima volta' : ' não saiu'), motivo, { pedido: it.ref.id });
      o.log('PGDAS:', quem(p), '-', motivo);
    } finally {
      painel.fazendo(ROBO, null);
    }
  }
  return { feitos, parouPor: '', esperarAte: 0, ultimoPerfilEm };
}

// ---------- o portal de verdade (o Chrome do robô) ----------

const PORTAL = {
  login: 'https://cav.receita.fazenda.gov.br/autenticacao/login',
  ecac: 'https://cav.receita.fazenda.gov.br/ecac/',
  // o PGDAS-D 2018 (a consulta das declarações transmitidas)
  consulta: 'https://sinac.cav.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/pgdasd2018.app/Consulta',
};

/** Liga no Chrome do robô (o do FGTS) e abre uma aba só do PGDAS. */
function criarPortalNoChrome(log) {
  const chrome = require('./fgts-chrome');
  let browser = null, page = null;
  const textoDaPagina = () => page.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => '');
  const temCaptcha = () => page.evaluate(() => [...document.querySelectorAll('iframe[src*="hcaptcha"], iframe[src*="recaptcha"]')]
    .some(f => { const r = f.getBoundingClientRect(); const s = getComputedStyle(f); return r.width > 250 && r.height > 60 && s.visibility !== 'hidden' && s.display !== 'none'; })).catch(() => false);
  // Clica no elemento visível com este texto, na página e nos quadros (iframes). 27/11/2026: na primeira noite o "Acesso Gov
  // BR" do login era uma IMAGEM com onclick (não botão nem link), e o robô não achava; agora olha também imagem (alt), o que
  // tem onclick e os itens de menu, e escolhe o menor elemento que tem o texto (o próprio botão, não a página inteira).
  const clicarEm = (quadro, fonte) => quadro.evaluate(f => {
    const re = new RegExp(f, 'i');
    const rotulo = e => (e.innerText || e.value || e.getAttribute('aria-label') || e.title || e.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
    const visivel = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const candidatos = [...document.querySelectorAll('button, a, [role=button], [role=menuitem], input[type=submit], input[type=button], input[type=image], img[alt], [onclick], li, span, div')]
      .filter(e => visivel(e) && re.test(rotulo(e)) && rotulo(e).length <= 120);
    if (!candidatos.length) return false;
    candidatos.sort((a, b) => rotulo(a).length - rotulo(b).length);
    candidatos[0].click();
    return true;
  }, fonte).catch(() => false);
  const clicarTexto = async re => {
    for (const q of [page.mainFrame(), ...page.mainFrame().childFrames()]) if (await clicarEm(q, re.source)) return true;
    return false;
  };
  // logado de verdade: a página interna do e-CAC (/ecac) com o cabeçalho de quem entrou. 27/11/2026: a página de LOGIN tem a
  // palavra "procurador" no texto, e o robô achou que já estava dentro
  // 30/11/2026: nas 3 primeiras noites o desafio do hCaptcha estava na tela (o quadro challenge), mas o temCaptcha não o
  // via (tamanho/visibilidade), e o robô dava 'login' (próxima noite) em vez de 'captcha' (a pessoa às 7h). Agora: se depois
  // do clique no gov.br a página continua no login da Receita com o quadro do desafio, é o desafio.
  const presoNoDesafio = async () => /cav\.receita\.fazenda\.gov\.br\/autenticacao/i.test(page.url())
    && (await page.evaluate(() => !!document.querySelector('iframe[src*="hcaptcha"][src*="challenge"], iframe[src*="recaptcha"][src*="bframe"]')).catch(() => false));
  const logado = async () => /cav\.receita\.fazenda\.gov\.br\/ecac/i.test(page.url()) && !/autenticacao/i.test(page.url())
    && /Alterar perfil de acesso|Sair com seguran/i.test(await textoDaPagina());
  const resumoDaTela = async () => ({ em: new Date().toISOString(), texto: (page.url() + ' · ' + String(await textoDaPagina()).replace(/\s+/g, ' ')).slice(0, 300) });

  return {
    /**
     * A pessoa resolve o desafio (28/11/2026): a tela ao vivo no pedido (ao-vivo/tela, a cada 1,5 s) e os cliques dela
     * (cliques), repetidos no navegador como uma mão; até entrar no e-CAC (true) ou passar o tempo (false).
     */
    async esperarPessoa(pessoa) {
      const ref = pessoa.ref;
      await ref.update({ status: 'verificacao', verificacaoDesde: new Date().toISOString() }).catch(() => {});
      // 01/12/2026: a foto congelou depois do "Verificar". A aba do e-CAC divide o Chrome com a do robô do FGTS, e a aba de
      // fundo o Chrome não desenha (a foto espera um quadro que não vem; o hCaptcha também para). Agora a aba do e-CAC fica na
      // frente, "com o foco" para a página, e a foto tem prazo: se não vier em 5 s, o laço segue com os cliques.
      await page.bringToFront().catch(() => {});
      try { const cdp = await page.target().createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (_) { /* segue sem */ }
      const foto = () => Promise.race([
        page.screenshot({ type: 'jpeg', quality: 50, fullPage: false, encoding: 'base64' }),
        new Promise((_, falhou) => setTimeout(() => falhou(new Error('a foto não veio em 5 s')), 5000)),
      ]);
      let fotosPerdidas = 0;
      try { if (pessoa.avisar) await pessoa.avisar(); } catch (_) { /* o aviso no celular não segura a tela */ }
      const aoVivo = ref.collection('ao-vivo').doc('tela');
      const cliques = [];
      const parar = ref.collection('cliques').onSnapshot(s => { for (const ch of s.docChanges()) if (ch.type === 'added') cliques.push(ch.doc); }, () => {});
      let ultimaFoto = 0, clicouCert = false;
      try {
        while (Date.now() < pessoa.ate && !page.isClosed()) {
          if (await logado()) break;
          // desafio resolvido: segue o login (o "Seu certificado digital" do gov.br)
          if (!(await temCaptcha()) && /acesso\.gov\.br/.test(page.url()) && !clicouCert) clicouCert = await clicarTexto(/Seu certificado digital/);
          while (cliques.length) {
            const c = cliques.shift();
            const { x, y } = c.data();
            if (Number.isFinite(x) && Number.isFinite(y)) {
              const cx = Math.max(0, Math.min(LARGURA, x)), cy = Math.max(0, Math.min(ALTURA, y));
              log('PGDAS: clique da pessoa em', Math.round(cx), Math.round(cy));
              await page.mouse.move(cx, cy, { steps: 12 }).catch(() => {});
              await dormirPadrao(120);
              await page.mouse.down().catch(() => {});
              await dormirPadrao(90);
              await page.mouse.up().catch(() => {});
            }
            await c.ref.delete().catch(() => {});
            ultimaFoto = 0;
          }
          if (Date.now() - ultimaFoto > 1500) {
            ultimaFoto = Date.now();
            try {
              const imagem = await foto();
              await aoVivo.set({ imagem, largura: LARGURA, altura: ALTURA, quando: new Date().toISOString() });
              fotosPerdidas = 0;
            } catch (err) {
              // a página está trocando, ou a aba foi para o fundo: traz para a frente de novo; a próxima foto vem
              if (++fotosPerdidas % 3 === 1) log('PGDAS: a foto da tela não veio -', err.message, '·', page.url().split('?')[0]);
              await page.bringToFront().catch(() => {});
            }
          }
          await dormirPadrao(300);
        }
      } finally {
        parar();
        await aoVivo.delete().catch(() => {});
        await ref.update({ status: 'pendente' }).catch(() => {});
      }
      return logado();
    },
    async entrar(opcoes = {}) {
      if (!browser) {
        ({ browser } = await chrome.ligarNoChrome(log));
        page = await browser.newPage();
        // o tamanho fixo: a tela ao vivo e os cliques da pessoa usam as mesmas medidas (a regra aceita até 1280 × 900)
        await page.setViewport({ width: LARGURA, height: ALTURA }).catch(() => {});
      }
      // a aba do e-CAC na frente (01/12/2026: a de fundo o Chrome não desenha, e o hCaptcha e a foto param)
      await page.bringToFront().catch(() => {});
      await page.goto(PORTAL.ecac, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
      await dormirPadrao(3000);
      if (await logado()) return '';
      if (!/acesso\.gov\.br/.test(page.url())) {
        if (!/autenticacao/i.test(page.url())) await page.goto(PORTAL.login, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
        await dormirPadrao(2000);
        // o "Acesso Gov BR" é a imagem gov-br.png com onclick validarHcaptcha('govBr'): o hCaptcha invisível roda no clique,
        // como para qualquer pessoa; se ele abrir um desafio de verdade, o laço abaixo para com 'captcha'
        const clicouImagem = await page.evaluate(() => {
          const img = document.querySelector('img[onclick*="govBr"], img[alt*="Gov BR" i], img[src*="gov-br"]');
          if (!img) return false;
          img.click();
          return true;
        }).catch(() => false);
        if (!clicouImagem) await clicarTexto(/Entrar com gov\.?br|Acesso gov\.?br/);
        await dormirPadrao(5000);
      }
      const ate = Date.now() + 90000, desafioDepois = Date.now() + 20000;
      let clicouCert = false;
      while (Date.now() < ate) {
        if ((await temCaptcha()) || (Date.now() > desafioDepois && (await presoNoDesafio()))) {
          // de manhã, com a pessoa: a tela ao vivo; de madrugada: para (fica para as 7h)
          if (!opcoes.pessoa) return 'captcha';
          return (await this.esperarPessoa(opcoes.pessoa)) ? '' : 'captcha';
        }
        if (await logado()) return '';
        if (/acesso\.gov\.br/.test(page.url()) && !clicouCert) clicouCert = await clicarTexto(/Seu certificado digital/);
        await dormirPadrao(2000);
      }
      return ((await temCaptcha()) || (await presoNoDesafio())) ? 'captcha' : 'login';
    },
    async trocarPerfil(cnpj) {
      await page.goto(PORTAL.ecac, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
      await dormirPadrao(2000);
      const abriu = (await page.evaluate(() => { const b = document.querySelector('#btnPerfil'); if (!b) return false; b.click(); return true; }).catch(() => false))
        || (await clicarTexto(/Alterar perfil de acesso/));
      if (!abriu) return 'não achei o "Alterar perfil de acesso" no e-CAC';
      await dormirPadrao(2500);
      // o campo do CNPJ do bloco "Procurador" (o mais perto do texto "Procurador"), na página ou num quadro (o "Alterar
      // perfil" pode abrir num iframe); o Alterar do mesmo bloco
      let quadro = null;
      for (const q of [page.mainFrame(), ...page.mainFrame().childFrames()]) {
        const ok = await q.evaluate(() => {
          const campos = [...document.querySelectorAll('input[type=text], input:not([type])')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
          const doProcurador = document.querySelector('#txtNIPapel2') || campos.find(e => { let p = e.parentElement; for (let i = 0; i < 5 && p; i++, p = p.parentElement) if (/Procurador/i.test(p.innerText || '')) return true; return false; });
          if (!doProcurador) return false;
          doProcurador.setAttribute('data-nads-pgdas', 'cnpj');
          doProcurador.value = '';
          return true;
        }).catch(() => false);
        if (ok) { quadro = q; break; }
      }
      if (!quadro) return 'não achei o campo do CNPJ de Procurador no "Alterar perfil de acesso"';
      await quadro.type('[data-nads-pgdas="cnpj"]', cnpj, { delay: 40 });
      const clicou = await quadro.evaluate(() => {
        const campo = document.querySelector('[data-nads-pgdas="cnpj"]');
        let p = campo && campo.parentElement;
        for (let i = 0; i < 6 && p; i++, p = p.parentElement) {
          const b = [...p.querySelectorAll('button, input[type=button], input[type=submit], a')].find(x => /^Alterar$/i.test((x.innerText || x.value || '').trim()));
          if (b) { b.click(); return true; }
        }
        return false;
      }).catch(() => false);
      if (!clicou) return 'não achei o botão Alterar do perfil de Procurador';
      await dormirPadrao(4000);
      const t = await textoDaPagina();
      if (/n[aã]o (possui|h[aá]) procura[cç][aã]o|procura[cç][aã]o (n[aã]o encontrada|inexistente|vencida)/i.test(t)) return 'sem procuração no e-CAC para ' + cnpj;
      const comMascara = documentoComPontuacao(cnpj);
      if (!t.includes(comMascara) && !t.includes(cnpj)) return 'o perfil não mudou para ' + comMascara;
      return '';
    },
    /** a lista das declarações do ano da competência; devolve o link do extrato da última declaração do mês */
    async abrirDeclaracoesDoAno(competencia) {
      const [ano, mes] = competencia.split('-');
      await page.goto(PORTAL.consulta, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
      await dormirPadrao(3000);
      await page.evaluate(a => {
        const campo = [...document.querySelectorAll('input, select')].find(e => e.offsetParent !== null && /ano/i.test((e.name || '') + ' ' + (e.id || '') + ' ' + (e.placeholder || '')));
        if (!campo) return;
        campo.value = a;
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        campo.dispatchEvent(new Event('change', { bubbles: true }));
      }, ano).catch(() => {});
      await clicarTexto(/^(Consultar|Pesquisar|Continuar|OK)$/);
      await dormirPadrao(4000);
      // a linha do mês: o PA "mm/aaaa"; dentro dela, o último link de extrato (a declaração mais nova vem por último)
      return page.evaluate(pa => {
        const linhas = [...document.querySelectorAll('tr, li, .row')].filter(l => (l.innerText || '').includes(pa));
        const links = linhas.flatMap(l => [...l.querySelectorAll('a, button')]).filter(a => /extrato/i.test((a.innerText || '') + ' ' + (a.title || '') + ' ' + (a.getAttribute('href') || '')));
        const ultimo = links[links.length - 1];
        return { achouOMes: linhas.length > 0, href: ultimo && ultimo.href ? ultimo.href : '', temBotao: !!ultimo };
      }, mes + '/' + ano).catch(() => ({ achouOMes: false, href: '', temBotao: false }));
    },
    async ensaio(competencia) {
      const passos = [await resumoDaTela()];
      const r = await this.abrirDeclaracoesDoAno(competencia);
      passos.push(await resumoDaTela());
      passos.push({ em: new Date().toISOString(), texto: r.achouOMes ? ('achou a linha do mês; link do extrato: ' + (r.href || (r.temBotao ? 'botão sem endereço' : 'nenhum'))) : 'não achou a linha do mês na lista' });
      return { passos, achouOMes: r.achouOMes };
    },
    async baixarExtrato(competencia) {
      const r = await this.abrirDeclaracoesDoAno(competencia);
      if (!r.achouOMes) return { erro: 'não há declaração do PGDAS-D de ' + competencia.slice(5) + '/' + competencia.slice(0, 4) + ' na lista do e-CAC' };
      if (!r.href) return { erro: 'achei a declaração do mês, mas não o link do extrato (confira com um ensaio)' };
      // o PDF pela sessão da própria aba (os cookies do e-CAC vão juntos)
      const b64 = await page.evaluate(async url => {
        const resp = await fetch(url, { credentials: 'include' });
        if (!resp.ok) return 'ERRO:' + resp.status;
        const buf = new Uint8Array(await resp.arrayBuffer());
        let s = '';
        for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        return btoa(s);
      }, r.href).catch(err => 'ERRO:' + err.message);
      if (/^ERRO:/.test(b64)) return { erro: 'o extrato não baixou (' + b64.slice(5, 80) + ')' };
      return { bytes: Buffer.from(b64, 'base64') };
    },
    /** a tela de agora, para o pedido (27/11/2026: acertar o caminho sem adivinhar): o endereço, o começo do texto e o que fala de perfil */
    async diagnostico() {
      if (!page) return '';
      const texto = String(await textoDaPagina()).replace(/s+/g, ' ');
      const quadros = page.mainFrame().childFrames().map(q => q.url()).filter(Boolean).slice(0, 4);
      return (page.url() + (quadros.length ? ' [quadros: ' + quadros.join(' , ') + ']' : '') + ' · ' + texto.slice(0, 500)).slice(0, 900);
    },
    async fechar() {
      try { if (page) await page.close(); } catch (_) { /* já fechada */ }
      try { if (browser) browser.disconnect(); } catch (_) { /* já solto */ }
      browser = null; page = null;
    },
  };
}

// ---------- o lote da noite (26/11/2026, o dono: "pode ir puxando todas as empresas do nads a noite, um pouco cada dia") ----------

/** quantas empresas o robô pede sozinho por noite (cada uma: 35 s de troca de perfil e mais ~1 min no portal) */
const LOTE_POR_NOITE = 20;

/** A data da noite (aaaa-mm-dd do dia em que a janela abriu às 23h; de madrugada, a noite é a do dia anterior), em Brasília. */
function noiteDe(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  const dia = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) - (Number(p.hour) < 12 ? 86400000 : 0);
  return new Date(dia).toISOString().slice(0, 10);
}

/** O último PA que já devia estar declarado: o PGDAS-D vence no dia 20 do mês seguinte (até o dia 20, o mês retrasado). */
function competenciaAlvo(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  const voltar = Number(p.day) > 20 ? 1 : 2;
  const d = new Date(Date.UTC(Number(p.year), Number(p.month) - 1 - voltar, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * As empresas do lote da noite: as do Simples com CNPJ, que ainda não têm o extrato da competência (nem pedido na fila);
 * primeiro as que nunca foram consultadas, depois as consultadas há mais tempo. empresas: [{ codigo, nome, cnpj, regime }];
 * resumos: Map código → pgdas/{código} (os dados); naFila: Set dos códigos com pedido pendente ou trabalhando.
 */
function planoDaNoite({ empresas, resumos, naFila, competencia, limite = LOTE_POR_NOITE }) {
  return empresas
    .filter(e => e.regime === 'Simples' && ehCnpj(String(e.cnpj || '')) && Number(e.codigo) > 0 && !naFila.has(Number(e.codigo)))
    .filter(e => { const r = resumos.get(Number(e.codigo)); const m = r && r.meses && r.meses[competencia]; return !(m && m.origem === 'extrato'); })
    .map(e => ({ e, consultado: String((resumos.get(Number(e.codigo)) || {}).consultadoEm || '') }))
    .sort((a, b) => a.consultado.localeCompare(b.consultado) || Number(a.e.codigo) - Number(b.e.codigo))
    .slice(0, limite)
    .map(({ e }) => ({ status: 'pendente', modo: 'extrato', cnpj: String(e.cnpj), codigo: Number(e.codigo), empresa: String(e.nome || '').slice(0, 200), competencia }));
}

/**
 * O lote automático pode começar? Só depois que o caminho do portal funcionou (um extrato gravado, ou um ensaio que achou o
 * mês) e não se a noite anterior só deu erro (o portal mudou: alguém precisa olhar antes de pedir mais). '' = pode.
 */
function motivoParaNaoPedir({ temResumo, ensaioAchou, ontem, parados = 0 }) {
  // 30/11/2026: o e-CAC travou no login 3 noites e o lote empilhou 61 pedidos parados; sem lote novo enquanto o de antes espera
  if (parados >= LOTE_POR_NOITE) return parados + ' pedido(s) ainda esperando na fila; o lote novo sai quando eles andarem';
  if (!temResumo && !ensaioAchou) return 'o caminho do portal ainda não foi provado (falta um ensaio que ache o mês ou um extrato baixado)';
  if (ontem && ontem.total >= 3 && ontem.prontos === 0 && ontem.erros >= Math.ceil(ontem.total / 2)) return 'o lote da noite anterior só deu erro (' + ontem.erros + ' de ' + ontem.total + '); confira o portal com um ensaio';
  return '';
}

// ---------- o módulo (robo-modulo.js pgdas) ----------

function iniciarPgdas(db, log) {
  const painel = require('./painel');
  const pausaLocal = require('./pausa-local');
  const ocupado = require('./ocupado');
  const { ouvir } = require('./ouvinte');
  const P = core();
  painel.modulo(ROBO, NOME, true);
  let fila = [];
  let trabalhando = false;
  let esperarAte = 0;
  let ultimoPerfilEm = 0;
  let timer = null;

  const gravarPdf = async (p, bytes) => {
    if (!fs.existsSync(ENTRADA)) throw new Error('falta a pasta ' + ENTRADA);
    const pasta = pastaDeEntrada(ENTRADA, p.competencia, p.codigo, p.empresa);
    fs.mkdirSync(pasta, { recursive: true });
    const arq = path.join(pasta, nomeDoPdf(p.codigo, p.competencia));
    // o mesmo nome com outro conteúdo (a retificação): o arquivador decide; aqui nunca sobrescreve
    const final = fs.existsSync(arq) && !fs.readFileSync(arq).equals(Buffer.from(bytes)) ? arq.replace(/\.pdf$/, ' (' + Date.now() + ').pdf') : arq;
    if (!fs.existsSync(final)) fs.writeFileSync(final, Buffer.from(bytes));
    return path.relative(ENTRADA, final);
  };

  async function proximo() {
    if (trabalhando || !fila.length || pausaLocal.estaPausado(ROBO) || ocupado.parando()) return;
    if (Date.now() < esperarAte) return;
    trabalhando = true;
    const portal = criarPortalNoChrome(log);
    try {
      const lote = ordemDaFila(fila);
      painel.fazendo(ROBO, NOME + ': lote de ' + lote.length + (lote.length === 1 ? ' empresa' : ' empresas'));
      const r = await atenderLote({
        pedidos: lote, portal, log, painel, ultimoPerfilEm,
        // de manhã (28/11/2026): o aviso no celular do admin e do Fiscal quando o desafio aparece
        pessoa: { avisar: async () => {
          const envio = require('./avisos-push').criarEnvio(db, log);
          const corpo = 'Abra a Central dos robôs › Simples na Receita › Fila e clique no "não sou um robô" da tela (até as 7h55).';
          await Promise.all([envio.enviar('admin', '', 'e-CAC: o robô precisa de você', corpo, 'ecac', LINK_CENTRAL), envio.enviar('fiscal', '', 'e-CAC: o robô precisa de você', corpo, 'ecac', LINK_CENTRAL)]).catch(() => {});
        } },
        parar: () => pausaLocal.estaPausado(ROBO) || ocupado.parando(),
        lerPgdas: async codigo => { const s = await db.collection('pgdas').doc(String(codigo)).get(); return s.exists ? s.data() : null; },
        gravarPgdas: (codigo, doc) => db.collection('pgdas').doc(String(codigo)).set(doc),
        textoDoPdf: async bytes => P.textoDoPdf(await P.itensDoPdf(new Uint8Array(bytes))),
        gravarPdf,
      });
      if (r.ultimoPerfilEm) ultimoPerfilEm = r.ultimoPerfilEm;
      if (r.esperarAte) esperarAte = r.esperarAte;
      if (r.parouPor === 'janela') log('PGDAS: fora da janela do e-CAC (23h às 8h); os pedidos esperam');
      if (r.parouPor === 'captcha' || r.parouPor === 'login') log('PGDAS: o e-CAC não entrou (' + r.parouPor + '); volto em', new Date(esperarAte).toLocaleString('pt-BR'));
    } catch (err) {
      log('PGDAS: o lote não abriu -', err.message);
      painel.erro(ROBO, 'O lote do PGDAS-D não abriu', err.message);
      esperarAte = Date.now() + 30 * 60000;
    } finally {
      await portal.fechar().catch(() => {});
      painel.fazendo(ROBO, null);
      trabalhando = false;
    }
  }

  // o lote da noite (26/11/2026): uma vez por noite, dentro da janela, o robô pede sozinho as próximas empresas do Simples.
  // O lote fica marcado no pedido (lote: a data da noite), então reiniciar o robô não pede de novo.
  let loteFeitoEm = '';
  async function loteDaNoite() {
    const agora = Date.now();
    if (!P.dentroDaJanelaDoEcac(agora) || pausaLocal.estaPausado(ROBO) || ocupado.parando()) return;
    const noite = noiteDe(agora);
    if (loteFeitoEm === noite) return;
    try {
      const cfg = (await db.collection('config').doc('pgdas').get()).data() || {};
      if (cfg.automatico === false) { loteFeitoEm = noite; log('PGDAS: lote da noite desligado (config/pgdas.automatico)'); return; }
      if (!(await db.collection(COLECAO).where('lote', '==', noite).limit(1).get()).empty) { loteFeitoEm = noite; return; }
      const resumosSnap = await db.collection('pgdas').get();
      const resumos = new Map(resumosSnap.docs.map(d => [Number(d.id), d.data() || {}]));
      const ensaios = await db.collection(COLECAO).where('modo', '==', 'ensaio').limit(50).get();
      const ensaioAchou = ensaios.docs.some(d => { const x = d.data() || {}; return x.status === 'pronto' && x.resultado && x.resultado.achouOMes === true; });
      const ontemSnap = await db.collection(COLECAO).where('lote', '==', noiteDe(agora - 86400000)).get();
      const ontem = ontemSnap.empty ? null : { total: ontemSnap.size, prontos: ontemSnap.docs.filter(d => d.get('status') === 'pronto').length, erros: ontemSnap.docs.filter(d => d.get('status') === 'erro').length };
      const motivo = motivoParaNaoPedir({ temResumo: resumos.size > 0, ensaioAchou, ontem, parados: fila.length });
      if (motivo) { loteFeitoEm = noite; log('PGDAS: sem lote esta noite -', motivo); painel.atividade(ROBO, 'Sem o lote do PGDAS-D esta noite', motivo); return; }
      // as empresas ativas e o regime que vale (o cadastro do nads e, sem ele, o do Entregas; a mesma regra da Área do Cliente)
      const R = require('./area-cliente-regras');
      const cadastro = new Map();
      for (const d of (await db.collection('cadastro').get()).docs) { const x = d.data() || {}; const c = Number(String(x.codigo == null ? '' : x.codigo).replace(/\D/g, '')); if (c) cadastro.set(c, x); }
      const empresas = (await require('./clientes-cache').clientesAtivos(db)).docs.map(d => {
        const x = d.data() || {};
        const codigo = Number(String(x.codigo != null && x.codigo !== '' ? x.codigo : x.codigoOrigem || '').replace(/\D/g, ''));
        return { codigo, nome: String(x.nome || x.razaoSocial || ''), cnpj: limparDocumento(x.documento || ''), regime: R.regimeQueVale({ cadastro: cadastro.get(codigo) || null, entregas: x, lista: null }) };
      });
      // fora do lote: quem já está na fila e quem já deu erro nesta competência (sem procuração, portal que recusou): esse
      // volta só pelo "Refazer" da Central, para não ocupar a vaga de outra empresa toda noite
      const naFila = new Set(fila.map(it => Number(it.dados.codigo)));
      for (const d of (await db.collection(COLECAO).where('competencia', '==', competenciaAlvo(agora)).get()).docs) {
        const x = d.data() || {};
        if (x.status === 'erro' || x.status === 'trabalhando') naFila.add(Number(x.codigo));
      }
      const plano = planoDaNoite({ empresas, resumos, naFila, competencia: competenciaAlvo(agora), limite: Number(cfg.porNoite) > 0 ? Math.min(60, Number(cfg.porNoite)) : LOTE_POR_NOITE });
      const em = new Date().toISOString();
      for (const p of plano) await db.collection(COLECAO).add(Object.assign(p, { lote: noite, criadoEm: em, criadoPor: 'Robô (lote da noite)', criadoPorUid: 'robo' }));
      loteFeitoEm = noite;
      log('PGDAS: lote da noite', noite, '-', plano.length, 'empresa(s) do Simples, competência', competenciaAlvo(agora));
      if (plano.length) painel.atividade(ROBO, 'Lote da noite do PGDAS-D: ' + plano.length + ' empresa(s)', 'competência ' + competenciaAlvo(agora));
    } catch (err) { log('PGDAS: o lote da noite não saiu -', err.message); }
  }
  const timerDoLote = setInterval(() => { void loteDaNoite(); }, 5 * 60000);
  if (timerDoLote.unref) timerDoLote.unref();
  setTimeout(() => { void loteDaNoite(); }, 60000).unref();

  // a fila (uma igualdade só: não precisa de índice)
  ouvir('pgdas: pedidos', () => db.collection(COLECAO).where('status', '==', 'pendente'), snap => {
    fila = snap.docs.map(d => ({ ref: d.ref, dados: d.data() || {} }));
    setTimeout(proximo, 1000);
  }, log);
  // de 5 em 5 minutos (a janela que abre, a espera depois da verificação de robô que acaba)
  timer = setInterval(proximo, 5 * 60000);
  if (timer.unref) timer.unref();
  pausaLocal.quandoRetomar(ROBO, () => setTimeout(proximo, 1000));
  log('PGDAS: ligado (atende só das 23h às 8h)');
}

module.exports = { iniciarPgdas, atenderLote, naManha, proximaManha, fimDaEsperaDaPessoa, criarPortalNoChrome, motivoDoPedidoRuim, ordemDaFila, nomeDoPdf, pastaDeEntrada, proximaNoite, noiteDe, competenciaAlvo, planoDaNoite, motivoParaNaoPedir, LOTE_POR_NOITE, COLECAO, PORTAL };
