// As certidões pelo robô (27/11/2026, o dono: "certidões digitais"; a municipal de Taiobeiras primeiro). Roda no NILMA-SERVER,
// num processo próprio (robo-modulo.js certidoes).
//
// A municipal de Taiobeiras: o portal GPI da prefeitura (sem login, sem captcha). O caminho, conferido em 27/11/2026: Emissão
// de Documentos › "CERTIDAO NEGATIVA DE DEBITOS MUNICIPAIS" › filtro CNPJ › o CNPJ › Imprimir; o portal abre a certidão em
// HTML (reportHtml?idDocumento=…). O campo do CNPJ tem máscara e é "meio bugado" (o dono): o texto colado de uma vez não
// vale ("Código de emissão não informado!"), e o que entra com o cursor fora do começo vai depois da máscara. Por isso o robô
// limpa o campo, volta ao começo e digita tecla por tecla.
//
// O que faz em cada pedido (pedidosCertidao/{id}: { status: 'pendente', orgao: 'municipal', cnpj, codigo, empresa }): emite,
// lê a certidão (core tarefas.certidoes), confere o CNPJ, salva o PDF na entrada do arquivador (Claudio Secretario/<aaaa-mm>/
// <cód> - <nome>/CND - MUNICIPAL - Venc. dd.mm.aaaa.pdf; o arquivador já arquiva em SOCIETÁRIO\CERTIDÕES\MUNICIPAL, e dali
// vêm a Área do Cliente e a tarefa de renovar) e guarda o resumo em certidoes/{código}. A empresa que a prefeitura não tem
// fica marcada (municipalSemCadastro) e não entra mais no lote.
//
// O lote do dia: uma vez por dia, depois das 8h, as empresas ativas sem a certidão ou com ela vencendo em até 10 dias (até
// 15 por dia), só depois da primeira certidão que deu certo e não se o lote de ontem só deu erro. config/certidoes:
// automatico false desliga; porDia muda o tamanho (até 60); reemitirCdt true refaz as estaduais de antes de 22/12/2026.
'use strict';
const fs = require('fs');
const path = require('path');

const COLECAO = 'pedidosCertidao';
const ROBO = 'certidoes';
const NOME = 'Certidões';
const ENTRADA = process.env.CERTIDOES_ENTRADA || 'G:\\Meu Drive\\Claudio Secretario';
const PORTAL_TAIOBEIRAS = 'https://gpi17.cloud.el.com.br/ServerExec/acessoBase/?idPortal=cbbbcdf6-33fc-4449-abb4-28178f54f3ae&idFunc=f452dd1d-392b-4929-88b3-1116265adebb';
const MAX_TENTATIVAS = 3;
const LINK_CENTRAL = 'https://robos.nilmacontabilidade.com';
const POR_DIA = 15;
const ESPERA_ENTRE_MS = 20000;
const dormirPadrao = ms => new Promise(r => setTimeout(r, ms));
const core = () => require('./gerado/danfse');

// ---------- funções puras (o teste-certidoes.js roda sem banco e sem portal) ----------

/** O CNPJ tem 14 números e os dígitos verificadores batem? (o mesmo do core, empresas/cadastro/receita.ts) */
function cnpjValido(cnpj) {
  const d = String(cnpj || '').replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = b => {
    const pesos = b.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const r = b.split('').reduce((s, c, i) => s + Number(c) * pesos[i], 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(d.slice(0, 12)) === Number(d[12]) && dv(d.slice(0, 13)) === Number(d[13]);
}

/**
 * O uid do responsável fiscal da empresa (01/12/2026, o dono: "ta notificando pra todos os responsáveis, e apenas pro do
 * fiscal"): o nome em cadastro.responsaveis.fiscal casado com a equipe ativa do Fiscal (pelo nome, sem acento nem caixa).
 * '' quando a empresa não tem responsável escolhido ou ele não é do Fiscal.
 */
function uidDoResponsavelFiscal(cadastro, equipe, chave) {
  const nome = String(((cadastro || {}).responsaveis || {}).fiscal || '').trim();
  if (!nome) return '';
  const u = (equipe || []).find(x => x && x.uid && x.ativo !== false && chave(x.nome) === chave(nome) && (x.departamento === 'fiscal' || (x.roles || []).includes('fiscal')));
  return u ? u.uid : '';
}

function motivoDoPedidoRuim(p) {
  if (!p || typeof p !== 'object') return 'pedido vazio';
  if (!ORGAOS[p.orgao]) return 'órgão que o robô ainda não emite (' + String(p.orgao) + ')';
  if (!/^\d{14}$/.test(String(p.cnpj || ''))) return 'sem o CNPJ da empresa (14 números)';
  // 30/11/2026: 3 empresas com o dígito errado no cadastro davam erro em todo portal ("informar o CNPJ correto", na Caixa)
  if (!cnpjValido(p.cnpj)) return 'o CNPJ do cadastro está com o dígito errado; corrija o cadastro da empresa e peça de novo';
  if (!Number.isInteger(Number(p.codigo)) || Number(p.codigo) <= 0) return 'sem o código da empresa';
  return '';
}

/** os órgãos que o robô emite: o nome na tela, a leitura do core e as chaves do resumo (certidoes/{código}) */
const ORGAOS = {
  municipal: { nome: 'Certidão municipal', ler: P => P.certidaoMunicipalDoTexto, chave: 'municipal', semCadastro: 'municipalSemCadastro', quem: 'a prefeitura' },
  // o CRF do FGTS (27/11/2026, o dono: "o do fgts, usa o mesmo estilo do fgts que já puxamos"): o Chrome do robô do FGTS
  fgts: { nome: 'CRF do FGTS', ler: P => P.certidaoFgtsDoTexto, chave: 'fgts', semCadastro: 'fgtsSemCadastro', quem: 'a Caixa' },
  // a CDT de Minas (27/11/2026): o Login Único da SEF-MG com o certificado do escritório
  estadual: { nome: 'Certidão estadual (MG)', ler: P => P.certidaoEstadualDoTexto, chave: 'estadual', semCadastro: 'estadualSemCadastro', quem: 'a SEF-MG' },
  // a CNDT do TST (27/11/2026, semiautomática: alguém da equipe digita o captcha na Central dos robôs)
  trabalhista: { nome: 'Certidão trabalhista (CNDT)', ler: P => P.certidaoTrabalhistaDoTexto, chave: 'trabalhista', semCadastro: 'trabalhistaSemCadastro', quem: 'o TST' },
};

/** a prefeitura (ou a Caixa) respondeu que não tem a empresa (não adianta tentar de novo) */
const semCadastroNaPrefeitura = msg => /n[aã]o (foi )?(encontrad|cadastrad|localizad)|inexistente|sem cadastro|nenhum (registro|contribuinte)/i.test(String(msg || ''));

/** O dia (aaaa-mm-dd) e a hora em Brasília. */
function diaEHora(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { dia: p.year + '-' + p.month + '-' + p.day, hora: Number(p.hour) };
}

/** O lote do dia pode começar? '' = pode. Só depois da primeira certidão boa; não se o lote de ontem só deu erro. */
function motivoParaNaoPedir({ algumaPronta, ontem }) {
  if (!algumaPronta) return 'ainda não saiu nenhuma certidão pelo robô (peça uma pela Central primeiro)';
  if (ontem && ontem.total >= 3 && ontem.prontos === 0 && ontem.erros >= Math.ceil(ontem.total / 2)) return 'o lote de ontem só deu erro (' + ontem.erros + ' de ' + ontem.total + '); o portal pode ter mudado';
  return '';
}

/**
 * A reemissão das estaduais que eram só a tela (22/12/2026): com config/certidoes.reemitirCdt = true, a estadual sem a marca
 * `baixada` conta como se não existisse, e entra no lote do dia no ritmo de sempre. Só depois da primeira baixada pelo botão
 * (peça uma pela Central), e acaba sozinha: a nova sai com a marca. Desligada, devolve os resumos como estão.
 */
function resumosParaReemitir(resumos, ligado) {
  if (ligado !== true || ![...resumos.values()].some(r => r.estadual && r.estadual.baixada)) return resumos;
  return new Map([...resumos].map(([k, r]) => [k, r.estadual && !r.estadual.baixada ? Object.assign({}, r, { estadual: undefined }) : r]));
}

const quem = p => String(p.codigo) + ' ' + String(p.empresa || '').slice(0, 40);

/** quanto tempo o robô espera alguém digitar o captcha (27/11/2026) */
const ESPERA_DO_CAPTCHA_MS = 10 * 60000;

/**
 * O vaivém do captcha pelo próprio pedido (27/11/2026, a trabalhista): o robô grava a imagem no pedido (status 'captcha'),
 * a Central dos robôs mostra a imagem e um campo, a pessoa digita (captchaResposta) e o robô continua. Ninguém em 10 min:
 * devolve '' (o pedido volta para a fila depois). O robô nunca tenta resolver o captcha sozinho.
 */
function ajudaDoPedido(it, o, agora, dormir, painel) {
  return {
    async pedirCaptcha(imagem) {
      await it.ref.update({ status: 'captcha', captchaImagem: String(imagem).slice(0, 200000), captchaPedidoEm: new Date(agora()).toISOString(), captchaResposta: '', captchaRespondidoPor: '' });
      painel.atividade(ROBO, 'Captcha esperando na Central dos robôs: ' + quem(it.dados), 'Certidões › Fila › digite os caracteres da imagem');
      const ate = agora() + ESPERA_DO_CAPTCHA_MS;
      while (agora() < ate) {
        await dormir(3000);
        const snap = await it.ref.get();
        const resposta = String((snap && typeof snap.get === 'function' ? snap.get('captchaResposta') : '') || '').trim();
        if (resposta) {
          await it.ref.update({ status: 'trabalhando', captchaImagem: '' });
          return resposta;
        }
      }
      await it.ref.update({ status: 'trabalhando', captchaImagem: '' });
      return '';
    },
  };
}

/**
 * Atende os pedidos, um por vez, com ESPERA_ENTRE_MS entre um e outro. Tudo de fora vem em `o` (o teste passa versões falsas):
 * o.pedidos [{ ref, dados }]; o.portal { emitir(cnpj) → { texto, pdf } | { erro } }; o.gravarResumo(codigo, parcial);
 * o.gravarPdf(pedido, nome, bytes) → caminho; o.agora(), o.dormir(ms), o.log, o.painel, o.parar().
 */
async function atenderPedidos(o) {
  const P = core();
  const agora = o.agora || Date.now;
  const dormir = o.dormir || dormirPadrao;
  const painel = o.painel || { fazendo() {}, atividade() {}, erro() {} };
  let feitos = 0, primeiro = true;
  for (const it of o.pedidos) {
    if (o.parar && o.parar()) break;
    const p = it.dados;
    const ruim = motivoDoPedidoRuim(p);
    if (ruim) { await it.ref.update({ status: 'erro', erro: ruim, fimEm: new Date(agora()).toISOString() }); continue; }
    if (!primeiro) await dormir(ESPERA_ENTRE_MS);
    primeiro = false;
    const tentativas = (Number(p.tentativas) || 0) + 1;
    await it.ref.update({ status: 'trabalhando', inicioEm: new Date(agora()).toISOString(), tentativas });
    const org = ORGAOS[p.orgao];
    painel.fazendo(ROBO, org.nome + ' de ' + quem(p));
    try {
      const portal = (o.portais && o.portais[p.orgao]) || o.portal;
      const r = await portal.emitir(String(p.cnpj), ajudaDoPedido(it, o, agora, dormir, painel));
      if (r.erro) {
        if (r.impedimento) {
          const em = new Date(agora()).toISOString();
          // o aviso antes do resumo: quem avisa olha o resumo para não avisar a mesma empresa todo dia
          if (o.avisarImpedimento) { try { await o.avisarImpedimento(p, r.impedimento); } catch (err) { o.log('Certidões: o aviso do impedimento não foi -', err.message); } }
          await o.gravarResumo(Number(p.codigo), { codigo: Number(p.codigo), [p.orgao + 'Impedimento']: { texto: String(r.impedimento).slice(0, 400), em, empresa: String(p.empresa || '').slice(0, 120) } });
        }
        if (semCadastroNaPrefeitura(r.erro)) {
          await o.gravarResumo(Number(p.codigo), { codigo: Number(p.codigo), [org.semCadastro]: diaEHora(agora()).dia });
          throw Object.assign(new Error(org.quem + ' não tem a empresa no cadastro: ' + r.erro), { final: true });
        }
        throw Object.assign(new Error(r.erro), { final: !!r.final });
      }
      // a tela da CDT traz a validade e o CNPJ, e passava por certidão (22/12/2026)
      if (eTelaDaCdt(r.texto)) throw new Error('veio a tela "CDT emitida" no lugar da certidão');
      const c = org.ler(P)(r.texto);
      if (!c) throw new Error('a página aberta não é a certidão · tela: ' + String(r.texto || '').replace(/\s+/g, ' ').slice(0, 400));
      if (c.cnpj && c.cnpj.slice(0, 8) !== String(p.cnpj).slice(0, 8)) throw Object.assign(new Error('a certidão é de outro CNPJ (' + c.cnpj + ')'), { final: true });
      const bytes = r.pdf;
      if (!bytes || bytes.length < 5 || Buffer.from(bytes.slice(0, 5)).toString('latin1') !== '%PDF-') throw new Error('o PDF da certidão não saiu');
      let arquivo = '';
      try { arquivo = await o.gravarPdf(p, P.nomeDoPdfDaCertidao(Object.assign({ orgao: p.orgao }, c)), bytes); }
      catch (err) { o.log('Certidões: o PDF de', quem(p), 'não foi para o Drive -', err.message); }
      const resumo = { numero: c.numero, emitidaEm: c.emitidaEm, vence: c.vence, chave: c.chave, negativa: c.negativa, consultadoEm: new Date(agora()).toISOString() };
      if (p.orgao === 'estadual') resumo.baixada = true;   // o PDF do botão, e não a tela (ver resumosParaReemitir)
      await o.gravarResumo(Number(p.codigo), { codigo: Number(p.codigo), [org.chave]: resumo, [org.semCadastro]: '', [p.orgao + 'Impedimento']: '' });
      await it.ref.update({ status: 'pronto', fimEm: new Date(agora()).toISOString(), erro: '', resultado: Object.assign({ arquivo }, resumo) });
      painel.atividade(ROBO, org.nome + ' de ' + quem(p) + (c.negativa ? '' : ' (POSITIVA)'), 'vence em ' + (c.vence || '?').split('-').reverse().join('/'));
      feitos++;
    } catch (err) {
      const motivo = String((err && err.message) || err).slice(0, 300);
      const deNovo = !(err && err.final) && tentativas < MAX_TENTATIVAS;
      await it.ref.update({ status: deNovo ? 'pendente' : 'erro', erro: motivo, fimEm: new Date(agora()).toISOString() });
      painel.erro(ROBO, org.nome + ' de ' + quem(p) + (deNovo ? ' fica para a próxima volta' : ' não saiu'), motivo, { pedido: it.ref.id });
      o.log('Certidões:', quem(p), '-', motivo);
    } finally {
      painel.fazendo(ROBO, null);
    }
  }
  return { feitos };
}

// ---------- o portal de verdade (um Chrome só do robô, sem janela: a prefeitura não pede certificado) ----------

// Um Chrome sem janela só, para o lote inteiro (27/11/2026, a sexta volta: a municipal e o CRF abriam um cada, e o segundo dava
// "The browser is already running"). Pasta de perfil própria, por processo; fecha no fim do lote (fecharSemJanela).
let semJanelaDoLote = null;
async function chromeSemJanela() {
  if (semJanelaDoLote && semJanelaDoLote.isConnected()) return semJanelaDoLote;
  const os = require('os');
  const pasta = path.join(os.tmpdir(), 'nads-certidoes-' + process.pid + '-' + Date.now());
  semJanelaDoLote = await require('puppeteer-core').launch({ executablePath: require('./fgts-chrome').CHROME, headless: true, userDataDir: pasta, args: ['--lang=pt-BR', '--no-first-run'] });
  return semJanelaDoLote;
}
async function fecharSemJanela() {
  try { if (semJanelaDoLote) await semJanelaDoLote.close(); } catch (_) { /* já fechado */ }
  semJanelaDoLote = null;
}

function criarPortalDeTaiobeiras(log) {
  let browser = null, doFgts = false;
  return {
    async emitir(cnpj) {
      // o Chrome sem janela; se ele não abrir (27/11/2026: não abre enquanto o do FGTS está aberto), o Chrome do robô do FGTS
      if (!browser) {
        try { browser = await chromeSemJanela(); doFgts = false; }
        catch (err) { log('Certidões: o Chrome sem janela não abriu (' + String(err.message || err).slice(0, 80) + '); uso o do robô'); ({ browser } = await require('./fgts-chrome').ligarNoChrome(log)); doFgts = true; }
      }
      const page = await browser.newPage();
      try {
        await page.setViewport({ width: 1280, height: 900 });
        await page.goto(PORTAL_TAIOBEIRAS, { waitUntil: 'networkidle2', timeout: 90000 }).catch(() => {});
        // 27/11/2026, a primeira volta no servidor: o portal deixa a camada "Aguarde..." (div.mostrar_carregando e o
        // DialogBoxLoad) por cima da tela por uns 24 s depois de abrir, e de novo a cada passo; o clique dado com ela por cima
        // não chega. Antes de cada passo, o robô espera ela sumir.
        const esperarLivre = (ms = 90000) => page.waitForFunction(() => ![...document.querySelectorAll('.mostrar_carregando, .DialogBoxLoad')].some(e => {
          const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
          return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05;
        }), { timeout: ms, polling: 500 }).then(() => true, () => false);
        await page.waitForFunction(() => [...document.querySelectorAll('p.gpi-fav-card-title, p')].some(p => /^Emiss[aã]o de Documentos$/i.test((p.innerText || '').trim())), { timeout: 90000, polling: 1000 }).catch(() => {});
        await esperarLivre();
        // o cartão "Emissão de Documentos" (o cartão inteiro: div.gpi-fav-card)
        const clicarNoCartao = () => page.evaluate(() => {
          const t = [...document.querySelectorAll('p.gpi-fav-card-title, p')].find(p => /^Emiss[aã]o de Documentos$/i.test((p.innerText || '').trim()));
          const c = t && (t.closest('.gpi-fav-card') || t);
          if (!c) return false;
          c.click();
          return true;
        }).catch(() => false);
        let abriu = false;
        for (let i = 0; i < 4 && !abriu; i++) {
          if (!(await clicarNoCartao())) { await dormirPadrao(3000); continue; }
          abriu = await page.waitForFunction(() => /CERTIDAO NEGATIVA DE DEBITOS MUNICIPAIS/i.test(document.body.innerText || ''), { timeout: 20000 }).then(() => true, () => false);
          if (!abriu) await esperarLivre();
        }
        if (!abriu) return { erro: 'não abri a "Emissão de Documentos" no portal da prefeitura' };
        await esperarLivre();
        await page.waitForFunction(() => [...document.querySelectorAll('label')].some(l => /^CNPJ$/i.test((l.innerText || '').trim()) && l.getBoundingClientRect().width > 0), { timeout: 30000 }).catch(() => {});
        await dormirPadrao(1000);
        // o modelo (a CND municipal) e o filtro (CNPJ), se não estiverem marcados
        const marcados = await page.evaluate(() => {
          const marcar = re => {
            const l = [...document.querySelectorAll('label')].find(x => re.test((x.innerText || '').trim()));
            const r = l && (document.getElementById(l.htmlFor) || (l.parentElement && l.parentElement.querySelector('input[type=radio]')));
            if (!r) return false;
            if (!r.checked) r.click();
            return true;
          };
          return marcar(/^CERTIDAO NEGATIVA DE DEBITOS MUNICIPAIS$/i) && marcar(/^CNPJ$/i);
        }).catch(() => false);
        if (!marcados) return { erro: 'não achei o modelo da certidão ou o filtro CNPJ' };
        await dormirPadrao(1500);
        await esperarLivre();
        // o campo do CNPJ: limpar, voltar ao começo e digitar tecla por tecla
        // 27/11/2026, a terceira volta: o campo aparece depois que a tela se redesenha (ao marcar o modelo e o filtro); o robô
        // espera o campo com a máscara do CNPJ ("__.___.___/____-__") e escolhe ele, não a busca do alto da página
        await page.waitForFunction(() => [...document.querySelectorAll('input')].some(e => /_\._|__\./.test(e.placeholder || '') && e.getBoundingClientRect().width > 0), { timeout: 45000, polling: 500 }).catch(() => {});
        const temCampo = await page.evaluate(() => {
          const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          const todos = [...document.querySelectorAll('input')].filter(e => vis(e) && !/radio|checkbox|hidden|button|submit/i.test(e.type || ''));
          const c = todos.find(e => /_\._|__\./.test(e.placeholder || '')) || todos.filter(e => !/pesquis|digite o que/i.test(e.placeholder || '') && !/tt-hint|tt-input/.test(e.className || '')).pop();
          if (!c) return false;
          c.setAttribute('data-nads-cnpj', '1');
          return true;
        }).catch(() => false);
        if (!temCampo) {
          const naTela = String(await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
          return { erro: 'não achei o campo do CNPJ · tela: ' + naTela };
        }
        const campo = await page.$('[data-nads-cnpj="1"]');
        await campo.click({ clickCount: 3 });
        await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Home');
        await page.keyboard.type(cnpj, { delay: 90 });
        await dormirPadrao(1000);
        const digitado = String(await page.$eval('[data-nads-cnpj="1"]', e => e.value).catch(() => '')).replace(/\D/g, '');
        if (digitado !== cnpj) return { erro: 'o campo do CNPJ não aceitou o número (ficou "' + digitado + '")' };
        // a certidão abre numa janela nova: o robô pega o endereço em vez de abrir a janela
        await esperarLivre();
        await page.evaluate(() => { window.__nadsAbriu = []; window.open = u => { window.__nadsAbriu.push(String(u)); return null; }; });
        const imprimiu = await page.evaluate(() => {
          const b = [...document.querySelectorAll('button')].find(x => /^\s*Imprimir\s*$/i.test(x.innerText || '') && x.getBoundingClientRect().width > 0);
          if (!b) return false;
          b.click();
          return true;
        }).catch(() => false);
        if (!imprimiu) return { erro: 'não achei o botão Imprimir' };
        let url = '';
        for (let i = 0; i < 60 && !url; i++) {
          await dormirPadrao(1000);
          url = await page.evaluate(() => (window.__nadsAbriu || [])[0] || '').catch(() => '');
          if (!url) {
            // o aviso da prefeitura: a caixa de erro (o ícone dlg_*) ou qualquer janela de aviso do GWT na tela (28/11/2026: 8
            // empresas deram "o portal não abriu a certidão" sem o robô ler o aviso; a empresa de fora de Taiobeiras, por exemplo)
            const aviso = await page.evaluate(() => {
              const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; };
              const img = [...document.querySelectorAll('img[src*="dlg_"]')].find(i => vis(i) && !/load/i.test(i.src));
              let p = img && img.parentElement;
              for (let k = 0; k < 5 && p && (p.innerText || '').trim().length < 5; k++) p = p.parentElement;
              if (p) return (p.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200);
              const caixa = [...document.querySelectorAll('.gwt-DialogBox, [role=dialog], [role=alertdialog]')].find(d => vis(d) && !/DialogBoxLoad/.test(d.className) && (d.innerText || '').trim().length > 3);
              return caixa ? (caixa.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '';
            }).catch(() => '');
            if (aviso) return { erro: 'a prefeitura respondeu: ' + aviso };
            const debito = respostaDaPrefeitura(await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => ''));
            if (debito) return debito;
          }
        }
        if (!url) {
          const naTela = String(await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '')).replace(/\s+/g, ' ');
          const debito = respostaDaPrefeitura(naTela);
          if (debito) return debito;
          const i = naTela.search(/03 - DADOS PARA EMISS/i);
          return { erro: 'o portal não abriu a certidão · tela: ' + (i >= 0 ? naTela.slice(i, i + 300) : naTela.slice(-300)) };
        }
        // 27/11/2026, a segunda volta no servidor: a página da certidão chama a impressão sozinha ao abrir, e o PDF dava
        // "Page is already being printed". A certidão é HTML parado: abre sem os scripts da página.
        await page.setJavaScriptEnabled(false);
        await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
        const texto = await page.evaluate(() => document.body ? document.body.innerText : '');
        const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '8mm', bottom: '8mm', left: '8mm', right: '8mm' } });
        return { texto, pdf: Buffer.from(pdf) };
      } finally {
        await page.close().catch(() => {});
      }
    },
    async fechar() {
      // o Chrome do robô do FGTS só se solta (fica aberto); o sem janela fecha
      if (browser && doFgts) { try { browser.disconnect(); } catch (_) { /* já solto */ } }
      browser = null; doFgts = false;
      await fecharSemJanela();
    },
  };
}

// ---------- o CRF do FGTS (27/11/2026): consulta-crf.caixa.gov.br no Chrome do robô do FGTS ----------
// A Caixa tem um anti-robô (ShieldSquare) que barra navegador sem janela; o Chrome do robô do FGTS (o perfil da
// nilmacontabilidade, com janela) passa, como passou no teste de 27/11/2026. O caminho: Tipo de Inscrição CNPJ › a inscrição
// › Consultar › "Certificado de Regularidade do FGTS - CRF" › Visualizar (a página de impressão). O PDF é feito num Chrome sem
// janela a partir do HTML da página de impressão. Com o desafio do anti-robô na tela, o pedido para (nunca resolve).
const CRF = 'https://consulta-crf.caixa.gov.br/consultacrf/pages/consultaEmpregador.jsf';

/**
 * A CDT que não saiu (30/11/2026): o que o portal avisou depois do emitir. Com pendência ou débito no aviso, é a pendência
 * de verdade (final, no resumo e no aviso); sem aviso nenhum, um erro comum (tenta de novo) com a tela.
 */
function respostaDaCdt(avisos, tela) {
  // 01/12/2026: 8 empresas viraram "pendência na SEF-MG" por engano: a janela "informe o CNPJ desejado" entrou como aviso e o
  // nome do portal ("Certidão de Débitos Tributários") casou com "débito". Agora essa janela não conta e o nome sai antes.
  const ditos = (avisos || []).filter(a => !/informe o CNPJ desejado/i.test(a)).join(' | ');
  // 02/12/2026: "Usuário sem permissão" é o certificado do escritório sem autorização na SEF-MG para o CNPJ, não uma
  // pendência da empresa: erro explicado, sem marcar o resumo nem avisar ninguém
  if (/usu.rio sem permiss/i.test(ditos)) return { erro: 'o escritório não tem permissão na SEF-MG para emitir a CDT desta empresa ("usuário sem permissão"); confira a procuração ou a autorização no portal do estado', final: true };
  const semONome = ditos.replace(/Certid.o de D.bitos Tribut.rios/gi, '');
  if (/pend.ncia|d.bito|irregular|inadimpl|positiva|n.o .{0,20}poss.vel emitir/i.test(semONome)) {
    return { erro: 'a SEF-MG não emitiu a CDT: ' + ditos.slice(0, 300), final: true, impedimento: 'SEF-MG: ' + ditos.slice(0, 300) };
  }
  if (/n.o (encontrad|localizad|cadastrad|inscrit)|inv.lid/i.test(ditos)) return { erro: 'a SEF-MG não emitiu a CDT: ' + ditos.slice(0, 300), final: true };
  return { erro: 'a CDT não saiu (o portal voltou ao menu)' + (ditos ? ' · o portal disse: ' + ditos.slice(0, 300) : ' sem aviso') + ' · tela: ' + String(tela || '').slice(0, 200) };
}

/**
 * A prefeitura de Taiobeiras sem a certidão (30/11/2026): "O retorno das validações para modelo de documento selecionado foi
 * POSITIVO" quer dizer que a empresa tem débito no município, e a negativa não sai pela internet. null quando não é isso.
 */
function respostaDaPrefeitura(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ');
  if (!/retorno das valida..es[^.]{0,80}foi POSITIVO/i.test(t)) return null;
  return { erro: 'a prefeitura não emitiu: a empresa tem débito no município (a validação deu POSITIVO); regularize na prefeitura', final: true,
    impedimento: 'Débito na Prefeitura de Taiobeiras (a validação da certidão deu POSITIVO).' };
}

/**
 * A resposta da Caixa que não é o CRF (30/11/2026), pelo texto da página depois do Consultar; null quando é o resultado com o
 * link do CRF. { erro, final, impedimento? }: o "tentar mais tarde" e o CNPJ recusado não se repetem no mesmo dia (o lote de
 * amanhã pede de novo); o "Constam impedimentos" é a pendência de FGTS de verdade (vai para o resumo e para o aviso).
 */
function respostaDoCrf(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ');
  if (/N.o foi poss.vel verificar a regularidade/i.test(t)) return { erro: 'a Caixa não conseguiu verificar a regularidade agora ("tentar mais tarde"); o lote de amanhã pede de novo', final: true };
  if (/informar o CNPJ correto/i.test(t)) return { erro: 'a Caixa recusou o CNPJ ("informar o CNPJ correto"); confira o CNPJ no cadastro da empresa', final: true };
  const imp = /(Constam impedimentos na CAIXA[^.]*\.)/i.exec(t);
  if (imp) return { erro: 'a Caixa não deu o CRF: ' + imp[1] + ' É uma pendência de FGTS da empresa (veja no Conectividade Social).', final: true, impedimento: imp[1] };
  return null;
}

function criarPortalDoFgts(log) {
  let browser = null;
  return {
    async emitir(cnpj) {
      if (!browser) ({ browser } = await require('./fgts-chrome').ligarNoChrome(log));
      const page = await browser.newPage();
      try {
        await page.goto(CRF, { waitUntil: 'networkidle2', timeout: 90000 }).catch(() => {});
        const desafio = await page.evaluate(() => /shieldsquare|captcha/i.test(document.title || '') || [...document.querySelectorAll('iframe')].some(f => /captcha|perfdrive|shieldsquare/i.test(f.src || ''))).catch(() => false);
        if (desafio) return { erro: 'a Caixa mostrou a verificação anti-robô; tento de novo depois', final: false };
        const campo = '[id="mainForm:txtInscricao1"]';
        // 01/12/2026: as 15 do lote deram "não achei o campo" sem dizer o que a página mostrava. Agora a aba vai para a frente
        // (a de fundo o Chrome não desenha), espera o campo até 20 s e, se ele não vier, o erro leva o endereço e o texto da tela.
        await page.bringToFront().catch(() => {});
        await page.waitForSelector(campo, { timeout: 20000 }).catch(() => {});
        if (!(await page.$(campo))) {
          const onde = page.url().split('?')[0];
          const naTela = String(await page.evaluate(() => (document.title || '') + ' · ' + (document.body ? document.body.innerText : '')).catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
          return { erro: 'não achei o campo da inscrição na consulta do CRF · ' + onde + ' · ' + naTela };
        }
        await page.evaluate(() => { const s = document.getElementById('mainForm:tipoEstabelecimento'); if (s && s.value !== '1') { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
        await page.$eval(campo, e => { e.value = ''; });
        await page.type(campo, cnpj, { delay: 60 });
        // 27/11/2026, a terceira volta: a consulta não andava e o robô pegava um link de ajuda que também fala do CRF. Agora espera
        // a página do resultado; se não vier, clica de novo pelo próprio botão. 27/11/2026, a quinta volta: "situação de
        // regularidade do empregador" também está no texto da página INICIAL; o resultado se reconhece pelo "A empresa abaixo
        // identificada" (regular ou não) ou pelo "não são suficientes" (a Caixa não decide sozinha).
        // 30/11/2026: "Não foi possível verificar a regularidade ... tentar mais tarde" e "informar o CNPJ correto" também são
        // respostas (antes o robô esperava 60 s e tentava 3 vezes)
        const resultado = () => page.waitForFunction(() => /A empresa abaixo identificada|informa..es dispon.veis n.o s.o suficientes|n.o (foi )?(encontrad|localizad)|N.o foi poss.vel verificar a regularidade|informar o CNPJ correto/i.test(document.body.innerText || ''), { timeout: 30000, polling: 500 }).then(() => true, () => false);
        await page.click('[id="mainForm:btnConsultar"]').catch(() => {});
        let veio = await resultado();
        if (!veio) { await page.evaluate(() => { const b = document.getElementById('mainForm:btnConsultar'); if (b) b.click(); }).catch(() => {}); veio = await resultado(); }
        const consulta = String(await page.evaluate(() => document.body.innerText || '')).replace(/\s+/g, ' ');
        if (!veio) return { erro: 'a consulta do CRF não trouxe o resultado · tela: ' + consulta.slice(0, 300) };
        const respostaDaCaixa = respostaDoCrf(consulta);
        if (respostaDaCaixa) return respostaDaCaixa;
        const link = await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find(x => /^\s*Certificado de Regularidade do FGTS\s*-\s*CRF\s*$/i.test(x.innerText || '')); if (!a) return false; a.click(); return true; });
        if (!link) {
          // irregular, sem cadastro ou sem informação suficiente: o texto da Caixa vai para o pedido
          const m = /((?:A empresa abaixo identificada|As informa..es dispon.veis|.{0,40}n.o (?:foi )?(?:encontrad|localizad)).{0,220})/i.exec(consulta);
          return { erro: 'a Caixa não deu o CRF: ' + (m ? m[1] : consulta.slice(0, 220)), final: true };
        }
        await page.waitForFunction(() => /Validade:/i.test(document.body.innerText || ''), { timeout: 60000 }).catch(() => {});
        await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {}), page.evaluate(() => { const b = document.getElementById('mainForm:btnVisualizar'); if (b) b.click(); })]);
        await page.waitForFunction(() => /Validade:/i.test(document.body.innerText || ''), { timeout: 30000 }).catch(() => {});
        const texto = await page.evaluate(() => document.body.innerText || '');
        const html = await page.content();
        // o PDF: primeiro no próprio Chrome do robô (27/11/2026, a sétima volta: o Chrome sem janela não abre enquanto o do
        // FGTS está aberto, "The browser is already running"); se esse não imprimir, no sem janela
        const limpo = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<head>/i, '<head><base href="https://consulta-crf.caixa.gov.br/consultacrf/pages/">');
        const imprimirEm = async b => {
          const p2 = await b.newPage();
          try {
            // sem os scripts da página (a impressão automática trava o PDF)
            await p2.setJavaScriptEnabled(false);
            await p2.setContent(limpo, { waitUntil: 'networkidle0', timeout: 60000 }).catch(() => {});
            return Buffer.from(await p2.pdf({ format: 'A4', printBackground: true, margin: { top: '8mm', bottom: '8mm', left: '8mm', right: '8mm' } }));
          } finally { await p2.close().catch(() => {}); }
        };
        let pdf = null, falha = '';
        try { pdf = await imprimirEm(browser); } catch (err) { falha = String(err.message || err).slice(0, 120); }
        if (!pdf) {
          try { pdf = await imprimirEm(await chromeSemJanela()); }
          catch (err) { return { erro: 'o PDF do CRF não saiu (no Chrome do robô: ' + falha + '; no sem janela: ' + String(err.message || err).slice(0, 120) + ')' }; }
        }
        return { texto, pdf };
      } finally {
        await page.close().catch(() => {});
      }
    },
    async fechar() {
      try { if (browser) browser.disconnect(); } catch (_) { /* já solto: o Chrome do FGTS fica aberto */ }
      await fecharSemJanela();
      browser = null;
    },
  };
}

// ---------- a CDT de Minas (27/11/2026): cdt.fazenda.mg.gov.br pelo Login Único da SEF-MG, com o certificado ----------
// O Chrome do robô do FGTS, com o certificado e-CNPJ do escritório; a regra que escolhe o certificado sozinho para a SEF-MG
// o robô acrescenta ao ligar (chrome-certificado.js). O portal por dentro ainda não foi visto (só abre com o certificado):
// o robô procura o campo do CNPJ e o botão de emitir pelos textos de costume e, se algo não fechar, a tela vai junto do erro
// no pedido, para acertar o caminho.
const CDT = 'https://cdt.fazenda.mg.gov.br/';
// 27/11/2026, a sexta volta: a regra do certificado foi gravada com o Chrome do robô já aberto, e ele não a releu; antes do
// primeiro login na SEF-MG, o robô manda o Chrome reler as regras (o botão da página chrome://policy), sem fechar o Chrome
let regrasRelidas = false;
async function relerRegrasDoChrome(browser) {
  if (regrasRelidas) return;
  const p = await browser.newPage();
  try {
    await p.goto('chrome://policy', { timeout: 20000 }).catch(() => {});
    await p.evaluate(() => { const b = document.querySelector('#reload-policies') || [...document.querySelectorAll('button, cr-button')].find(x => /reload|recarregar|atualizar/i.test(x.innerText || '')); if (b) b.click(); }).catch(() => {});
    await dormirPadrao(4000);
    regrasRelidas = true;
  } finally { await p.close().catch(() => {}); }
}
// o que aconteceu com a regra do certificado da SEF-MG ao ligar (vai junto do erro do Login Único)
let regraDoCertificado = 'ainda não conferida';
const SEFMG_PADRAO = 'https://[*.]fazenda.mg.gov.br';

// 22/12/2026: a CDT emitida é uma TELA com o botão "BAIXAR CERTIDÃO"; de 27/11 a 05/12 o robô salvou essa tela (page.pdf) como se
// fosse a certidão, em 110 empresas. Agora clica no botão e pega o PDF; sem o PDF é erro, a tela nunca é salva.
const eTelaDaCdt = t => /CDT\s+EMITIDA/i.test(String(t || '')) && /BAIXAR\s+CERTID/i.test(String(t || ''));
const ePdf = b => !!b && b.length > 5 && Buffer.from(b.slice(0, 5)).toString('latin1') === '%PDF-';
/** Na página: guarda em window.__nadsPdf (base64) o PDF que ela montar (blob) ou mandar abrir/baixar (link, janela nova). */
async function vigiarOPdf(page) {
  await page.evaluate(() => {
    if (window.__nadsVigia) return;
    window.__nadsVigia = true; window.__nadsPdf = window.__nadsPdf || ''; window.__nadsAbriu = [];
    const guardar = blob => {
      const l = new FileReader();
      l.onload = () => { const s = String(l.result), b = s.slice(s.indexOf(',') + 1); if (b.startsWith('JVBERi0')) window.__nadsPdf = b; };
      l.readAsDataURL(blob);
    };
    const buscar = u => { fetch(u, { credentials: 'include' }).then(r => r.blob()).then(guardar).catch(() => { if (/^https?:/i.test(u)) window.__nadsAbriu.push(u); }); };
    const criar = URL.createObjectURL.bind(URL);
    URL.createObjectURL = o => { if (o instanceof Blob) guardar(o); return criar(o); };
    window.open = u => { if (u) buscar(new URL(String(u), location.href).href); return null; };
    const eArquivo = a => a.href && (a.hasAttribute('download') || /^(blob|data):/i.test(a.href) || /\.pdf(\?|$)/i.test(a.href) || a.target === '_blank');
    const clicar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (eArquivo(this)) buscar(this.href); else clicar.call(this); };
    document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a'); if (a && eArquivo(a)) { e.preventDefault(); buscar(a.href); } }, true);
  }).catch(() => {});
}
/** O PDF que o Chrome baixou sozinho depois de `desde`: só o que é a CDT deste CNPJ (a pasta é a do robô do FGTS). Tira de lá. */
async function cdtNaPasta(pasta, desde, cnpj) {
  let nomes = [];
  try { nomes = fs.readdirSync(pasta); } catch (_) { return null; }
  for (const n of nomes) {
    if (!/\.pdf$/i.test(n)) continue;
    const arq = path.join(pasta, n);
    try {
      if (fs.statSync(arq).mtimeMs < desde) continue;
      const b = fs.readFileSync(arq), P = core();
      const c = ePdf(b) && P.certidaoEstadualDoTexto(P.textoDoPdf(await P.itensDoPdf(new Uint8Array(b))));
      if (!c || c.cnpj !== String(cnpj)) continue;
      fs.unlinkSync(arq);
      return b;
    } catch (_) { /* ainda baixando, ou de outro robô */ }
  }
  return null;
}
/**
 * Espera a certidão depois do "emitir": na tela "CDT emitida", clica em "BAIXAR CERTIDÃO" (uma vez) e devolve o PDF, ou null.
 * o.pelaRede() = o PDF que veio como resposta; o.pelaPasta() = o que o Chrome baixou sozinho; o.aCada() = lê os avisos.
 */
async function esperarOPdfDaCdt(page, o) {
  const dormir = o.dormir || dormirPadrao;
  let clicou = false;
  for (let i = 0; i < (o.voltas || 60); i++) {
    await dormir(o.passoMs || 1000);
    if (o.aCada) await o.aCada();
    const daRede = o.pelaRede && o.pelaRede();
    if (ePdf(daRede)) return { pdf: daRede, clicou };
    const b64 = await page.evaluate(() => window.__nadsPdf || '').catch(() => '');
    if (b64) return { pdf: Buffer.from(b64, 'base64'), clicou };
    const daPasta = clicou && o.pelaPasta ? await o.pelaPasta() : null;
    if (ePdf(daPasta)) return { pdf: daPasta, clicou };
    // o endereço de outro site, que a página não deixou ler: abre na própria aba
    const url = await page.evaluate(() => (window.__nadsAbriu || []).shift() || '').catch(() => '');
    if (url) {
      const r = await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 }).catch(() => null);
      const corpo = r && /pdf/i.test(r.headers()['content-type'] || '') ? await r.buffer().catch(() => null) : null;
      if (ePdf(corpo)) return { pdf: Buffer.from(corpo), clicou };
      continue;
    }
    if (!clicou && eTelaDaCdt(await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => ''))) {
      await vigiarOPdf(page);
      clicou = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button, a, [role=button], input[type=button], input[type=submit], span, div')]
          .filter(x => x.getBoundingClientRect().width > 0 && /^\s*BAIXAR\s+CERTID.O\s*$/i.test(x.innerText || x.value || ''));
        if (!b.length) return false;
        (b[0].closest('button, a, [role=button]') || b[b.length - 1]).click();
        return true;
      }).catch(() => false);
    }
  }
  return { pdf: null, clicou };
}

function criarPortalEstadualMG(log) {
  let browser = null;
  return {
    async emitir(cnpj) {
      if (!browser) ({ browser } = await require('./fgts-chrome').ligarNoChrome(log));
      await relerRegrasDoChrome(browser).catch(() => {});
      const page = await browser.newPage();
      const tela = async () => (page.url() + ' · ' + String(await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '')).replace(/\s+/g, ' ')).slice(0, 400);
      // o PDF da certidão: pela resposta (application/pdf) ou pela janela nova
      let pdf = null;
      page.on('response', async r => { try { if (!pdf && /application\/pdf/i.test(r.headers()['content-type'] || '')) pdf = Buffer.from(await r.buffer()); } catch (_) { /* segue */ } });
      // 30/11/2026: 8 empresas voltavam ao menu da CDT sem PDF e sem o robô ler o porquê; agora guarda os alertas do navegador e
      // as mensagens que aparecem na tela depois do emitir
      const avisos = [];
      const guardarAviso = t => { const s = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 240); if (s && !avisos.includes(s) && avisos.length < 6) avisos.push(s); };
      page.on('dialog', async d => { guardarAviso(d.message()); await d.dismiss().catch(() => {}); });
      const lerAvisosDaTela = async () => {
        for (const s of await page.evaluate(() => [...document.querySelectorAll('[role=alert], [role=alertdialog], [role=dialog], .alert, .toast, .swal2-popup, .modal.show, .mat-snack-bar-container, .mat-mdc-snack-bar-container, .p-toast-message, .ui-messages, .erro, .error, .mensagem, .msg')]
          .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(e => e.innerText || '')).catch(() => [])) guardarAviso(s);
      };
      try {
        await page.goto(CDT, { waitUntil: 'networkidle2', timeout: 90000 }).catch(() => {});
        // o Login Único: "Entrar com Certificado Digital" (o Chrome escolhe o certificado pela regra)
        // 27/11/2026: o endereço do login tem "cdt.fazenda.mg.gov.br" no meio (o redirect_uri); vale o nome do site. O botão é o
        // link #certificate (a entrada por certificado do Login Único).
        const noCdt = () => { try { return new URL(page.url()).host === 'cdt.fazenda.mg.gov.br'; } catch (_) { return false; } };
        if (!noCdt()) {
          await page.waitForSelector('#certificate', { timeout: 30000 }).catch(() => {});
          await page.click('#certificate').catch(() => {});
          await page.waitForFunction(() => location.host === 'cdt.fazenda.mg.gov.br', { timeout: 90000, polling: 1000 }).catch(() => {});
        }
        if (!noCdt()) return { erro: 'o Login Único da SEF-MG não entrou com o certificado (o Chrome pode ter pedido para escolher o certificado; regra: ' + regraDoCertificado + ') · tela: ' + await tela() };
        // 27/11/2026, a sétima volta: dentro da CDT, a tela pede "Selecione uma das opções abaixo para emitir uma nova CDT":
        // CIDADÃO, EMPRESA ou PRODUTOR RURAL PF. O robô escolhe EMPRESA (o menor elemento com esse texto) e espera o campo.
        await page.waitForFunction(() => /EMPRESA/i.test(document.body.innerText || '') || document.querySelectorAll('input').length > 0, { timeout: 60000 }).catch(() => {});
        const escolheu = await page.evaluate(() => {
          const els = [...document.querySelectorAll('button, a, [role=button], div, span, label, li, p, h2, h3, h4')]
            .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && /^\s*EMPRESA\s*$/i.test(e.innerText || ''); });
          if (!els.length) return false;
          els.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
          const alvo = els[0].closest('button, a, [role=button]') || els[0];
          alvo.click();
          return true;
        }).catch(() => false);
        if (escolheu) await dormirPadrao(2000);
        await page.waitForFunction(() => document.querySelectorAll('input:not([type=hidden]):not([type=radio]):not([type=checkbox])').length > 0, { timeout: 60000, polling: 500 }).catch(() => {});
        // o campo do CNPJ: pelo rótulo, pelo nome ou pelo placeholder
        const achou = await page.evaluate(() => {
          const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          const campos = [...document.querySelectorAll('input:not([type=hidden]):not([type=radio]):not([type=checkbox])')].filter(vis);
          const rotulo = e => ((e.labels && e.labels[0] && e.labels[0].innerText) || e.placeholder || e.name || e.id || e.getAttribute('aria-label') || '');
          const c = campos.find(e => /cnpj|cpf|identifica|inscri|documento/i.test(rotulo(e))) || (campos.length === 1 ? campos[0] : null);
          if (!c) return false;
          c.setAttribute('data-nads-cnpj', '1');
          return true;
        }).catch(() => false);
        if (!achou) return { erro: 'não achei o campo do CNPJ na CDT · tela: ' + await tela() };
        await page.click('[data-nads-cnpj="1"]', { clickCount: 3 }).catch(() => {});
        await page.keyboard.press('Backspace');
        await page.keyboard.type(cnpj, { delay: 60 });
        await vigiarOPdf(page);
        const clicou = await page.evaluate(() => {
          const b = [...document.querySelectorAll('button, input[type=submit], input[type=button], a')].find(x => x.getBoundingClientRect().width > 0 && /emitir|gerar|consultar|pesquisar|solicitar/i.test((x.innerText || x.value || '').trim()));
          if (!b) return false;
          b.click();
          return true;
        }).catch(() => false);
        if (!clicou) return { erro: 'não achei o botão de emitir na CDT · tela: ' + await tela() };
        const inicio = Date.now();
        const e = await esperarOPdfDaCdt(page, { aCada: lerAvisosDaTela, pelaRede: () => pdf, pelaPasta: () => cdtNaPasta(require('./fgts-chrome').BAIXADOS, inicio, cnpj) });
        pdf = e.pdf;
        if (!pdf) {
          const naTela = await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '');
          if (e.clicou || eTelaDaCdt(naTela)) return { erro: 'a CDT foi emitida, mas o PDF não baixou pelo botão "BAIXAR CERTIDÃO" · tela: ' + await tela() };
          const controles = await page.evaluate(() => [...document.querySelectorAll('button, input, a[role=button]')].filter(x => x.getBoundingClientRect().width > 0).map(x => (x.tagName === 'INPUT' ? 'campo:' + (x.placeholder || x.name || x.type) + '=' + (x.value ? x.value.length + ' car.' : 'vazio') : 'botão:' + (x.innerText || x.value || x.getAttribute('aria-label') || '').trim().slice(0, 30) + (x.disabled ? '(desligado)' : ''))).slice(0, 14).join(' ; ')).catch(() => '');
          const r = respostaDaCdt(avisos, await tela());
          // os controles na frente: o motivo é cortado em 300 letras no pedido
          if (!r.final) r.erro = 'a CDT não saiu · controles: ' + controles.slice(0, 220);
          return r;
        }
        // o texto da certidão: sempre do PDF (pelo pdf.js do robô)
        const P = core();
        let texto = '';
        try { texto = P.textoDoPdf(await P.itensDoPdf(new Uint8Array(pdf))); } catch (_) { texto = ''; }
        if (!texto.trim()) return { erro: 'o PDF da CDT veio sem texto para conferir' };
        return { texto, pdf };
      } finally {
        await page.close().catch(() => {});
      }
    },
    async fechar() { try { if (browser) browser.disconnect(); } catch (_) { /* já solto */ } browser = null; },
  };
}

// ---------- a CNDT do TST (27/11/2026): a API da própria página (cndt-certidao.tst.jus.br) ----------
// A página do TST usa duas chamadas: GET /api/captcha ({ token, imagem em base64 }) e POST /api/certidao ({ cpfCnpj,
// tokenDesafio, resposta, email }), que devolve o PDF ou { erro }. O robô pega o captcha, manda a imagem para alguém digitar
// (ajuda.pedirCaptcha) e envia; com a resposta errada, pede outro captcha (até 3 vezes). Sem navegador.
const TST = 'https://cndt-certidao.tst.jus.br';

function criarPortalTrabalhista(log, buscar = (...a) => fetch(...a)) {
  return {
    async emitir(cnpj, ajuda) {
      if (!ajuda || !ajuda.pedirCaptcha) return { erro: 'a certidão trabalhista precisa de alguém para digitar o captcha' };
      for (let vez = 0; vez < 3; vez++) {
        const c = await (await buscar(TST + '/api/captcha')).json();
        if (!c || !c.imagem || !c.token) return { erro: 'o TST não mandou o captcha' };
        const resposta = await ajuda.pedirCaptcha('data:image/jpeg;base64,' + c.imagem);
        if (!resposta) return { erro: 'ninguém digitou o captcha da certidão trabalhista em 10 min (volta para a fila)' };
        const r = await buscar(TST + '/api/certidao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cpfCnpj: cnpj, tokenDesafio: c.token, resposta, email: '' }) });
        const tipo = (r.headers && r.headers.get && r.headers.get('content-type')) || '';
        if (r.ok && /pdf/i.test(tipo)) {
          const pdf = Buffer.from(await r.arrayBuffer());
          const P = core();
          let texto = '';
          try { texto = P.textoDoPdf(await P.itensDoPdf(new Uint8Array(pdf))); } catch (err) { log('Certidões: não li o texto da CNDT -', err.message); }
          return { texto, pdf };
        }
        let erro = '';
        try { erro = String(((await r.json()) || {}).erro || ''); } catch (_) { erro = 'HTTP ' + r.status; }
        if (/captcha|caracter|resposta|desafio|imagem/i.test(erro)) { log('Certidões: captcha da CNDT errado (' + erro.slice(0, 80) + '); pedindo outro'); continue; }
        return { erro: 'o TST respondeu: ' + erro.slice(0, 200), final: /cpf|cnpj|inv.lid/i.test(erro) };
      }
      return { erro: 'o captcha da certidão trabalhista deu errado 3 vezes' };
    },
    async fechar() { /* sem navegador */ },
  };
}

// ---------- o módulo (robo-modulo.js certidoes) ----------

function iniciarCertidoes(db, log) {
  const painel = require('./painel');
  const pausaLocal = require('./pausa-local');
  const ocupado = require('./ocupado');
  const { ouvir } = require('./ouvinte');
  const P = core();
  painel.modulo(ROBO, NOME, true);
  // a regra do Chrome que escolhe o certificado sozinho no Login Único da SEF-MG (o dono: "pode fazer", 27/11/2026)
  try { regraDoCertificado = require('./chrome-certificado').garantirRegra(SEFMG_PADRAO, 'fazenda.mg.gov.br'); log('Certidões:', regraDoCertificado); }
  catch (err) { log('Certidões: a regra do certificado da SEF-MG não saiu -', err.message); }
  let fila = [];
  let trabalhando = false;
  let loteFeitoEm = '';

  const gravarPdf = async (p, nome, bytes) => {
    if (!fs.existsSync(ENTRADA)) throw new Error('falta a pasta ' + ENTRADA);
    const { pastaDeEntrada } = require('./ecac-pgdas');
    const pasta = pastaDeEntrada(ENTRADA, diaEHora(Date.now()).dia.slice(0, 7), p.codigo, p.empresa);
    fs.mkdirSync(pasta, { recursive: true });
    let arq = path.join(pasta, nome);
    if (fs.existsSync(arq)) arq = arq.replace(/\.pdf$/, ' (' + Date.now() + ').pdf');
    fs.writeFileSync(arq, Buffer.from(bytes));
    return path.relative(ENTRADA, arq);
  };

  async function proximo() {
    if (trabalhando || !fila.length || pausaLocal.estaPausado(ROBO) || ocupado.parando()) return;
    trabalhando = true;
    const portais = { municipal: criarPortalDeTaiobeiras(log), fgts: criarPortalDoFgts(log), estadual: criarPortalEstadualMG(log), trabalhista: criarPortalTrabalhista(log) };
    try {
      const lote = [...fila].sort((a, b) => (Number(!!b.dados.naFrente) - Number(!!a.dados.naFrente)) || String(a.dados.criadoEm || '').localeCompare(String(b.dados.criadoEm || '')));
      await atenderPedidos({
        pedidos: lote, portais, log, painel,
        parar: () => pausaLocal.estaPausado(ROBO) || ocupado.parando(),
        gravarResumo: (codigo, parcial) => db.collection('certidoes').doc(String(codigo)).set(parcial, { merge: true }),
        gravarPdf,
        // 30/11/2026: "Constam impedimentos na CAIXA" é pendência de FGTS de verdade: um aviso no celular do DP e do admin, só
        // na primeira vez (enquanto o resumo da empresa já tem o impedimento, não avisa de novo)
        avisarImpedimento: async (p, texto) => {
          const antes = (await db.collection('certidoes').doc(String(p.codigo)).get()).data() || {};
          const ja = antes[p.orgao + 'Impedimento'];
          if (ja && ja.texto) return;
          const envio = require('./avisos-push').criarEnvio(db, log);
          const titulo = p.orgao === 'fgts' ? 'FGTS: impedimento na Caixa' : ORGAOS[p.orgao].nome + ': pendência';
          const corpo = quem(p) + ': ' + String(texto).slice(0, 160) + ' A certidão não sai até resolver.';
          const tag = 'certidao-impedimento-' + p.orgao + '-' + p.codigo;
          // só o responsável fiscal da empresa (o do Cadastro); sem ele, o admin, para a pendência não se perder
          const cad = await db.collection('cadastro').where('codigo', '==', Number(p.codigo)).limit(1).get().catch(() => null);
          const equipe = (await db.collection('usuarios').get()).docs.map(d => Object.assign({ uid: d.id }, d.data()));
          const uid = uidDoResponsavelFiscal(cad && !cad.empty ? cad.docs[0].data() : null, equipe, P.chaveDoNome);
          if (uid) await envio.enviarPara([uid], titulo, corpo, tag, LINK_CENTRAL);
          else log('Certidões: a empresa', p.codigo, 'não tem responsável fiscal no Cadastro; sem aviso no celular (a pendência fica no resumo)');
        },
      });
    } catch (err) {
      log('Certidões: o lote não abriu -', err.message);
      painel.erro(ROBO, 'O lote das certidões não abriu', err.message);
    } finally {
      for (const pt of Object.values(portais)) await pt.fechar().catch(() => {});
      painel.fazendo(ROBO, null);
      trabalhando = false;
    }
  }

  async function loteDoDia() {
    const { dia, hora } = diaEHora(Date.now());
    if (hora < 8 || hora >= 20 || loteFeitoEm === dia || pausaLocal.estaPausado(ROBO) || ocupado.parando()) return;
    try {
      const cfg = (await db.collection('config').doc('certidoes').get()).data() || {};
      if (cfg.automatico === false) { loteFeitoEm = dia; return; }
      if (!(await db.collection(COLECAO).where('lote', '==', dia).limit(1).get()).empty) { loteFeitoEm = dia; return; }
      const resumosSnap = await db.collection('certidoes').get();
      const resumos = new Map(resumosSnap.docs.map(d => [Number(d.id), d.data() || {}]));
      const prontaDo = orgao => [...resumos.values()].some(r => r[orgao] && r[orgao].emitidaEm);
      const ontemDia = diaEHora(Date.now() - 86400000).dia;
      const ontemSnap = await db.collection(COLECAO).where('lote', '==', ontemDia).get();
      const ontem = ontemSnap.empty ? null : { total: ontemSnap.size, prontos: ontemSnap.docs.filter(d => d.get('status') === 'pronto').length, erros: ontemSnap.docs.filter(d => d.get('status') === 'erro').length };
      loteFeitoEm = dia;
      const empresas = (await require('./clientes-cache').clientesAtivos(db)).docs.map(d => {
        const x = d.data() || {};
        return { codigo: Number(String(x.codigo != null && x.codigo !== '' ? x.codigo : x.codigoOrigem || '').replace(/\D/g, '')), nome: String(x.nome || x.razaoSocial || ''), cnpj: String(x.documento || '').replace(/\D/g, '') };
      });
      const limite = Number(cfg.porDia) > 0 ? Math.min(60, Number(cfg.porDia)) : POR_DIA;
      const plano = [];
      for (const orgao of Object.keys(ORGAOS)) {
        // cada órgão só entra no lote depois da primeira certidão dele que deu certo
        const motivo = motivoParaNaoPedir({ algumaPronta: prontaDo(orgao), ontem });
        if (motivo) { log('Certidões: sem o lote de ' + orgao + ' hoje -', motivo); continue; }
        const naFila = new Set(fila.filter(it => it.dados.orgao === orgao).map(it => Number(it.dados.codigo)));
        // a trabalhista precisa de alguém digitando o captcha: no máximo 5 por dia, e só em horário de expediente (8h às 17h)
        if (orgao === 'trabalhista' && (hora < 8 || hora >= 17)) continue;
        plano.push(...P.certidoesParaPedir({ empresas, resumos: orgao === 'estadual' ? resumosParaReemitir(resumos, cfg.reemitirCdt) : resumos, naFila, hoje: dia, limite: orgao === 'trabalhista' ? Math.min(limite, 5) : limite, orgao }));
      }
      const em = new Date().toISOString();
      for (const p of plano) await db.collection(COLECAO).add(Object.assign(p, { lote: dia, criadoEm: em, criadoPor: 'Robô (lote do dia)', criadoPorUid: 'robo' }));
      log('Certidões: lote do dia', dia, '-', plano.length, 'empresa(s)');
      if (plano.length) painel.atividade(ROBO, 'Lote do dia das certidões: ' + plano.length + ' pedido(s)', '');
    } catch (err) { log('Certidões: o lote do dia não saiu -', err.message); }
  }

  ouvir('certidoes: pedidos', () => db.collection(COLECAO).where('status', '==', 'pendente'), snap => {
    fila = snap.docs.map(d => ({ ref: d.ref, dados: d.data() || {} }));
    setTimeout(proximo, 1000);
  }, log);
  const t1 = setInterval(proximo, 5 * 60000);
  const t2 = setInterval(() => { void loteDoDia(); }, 10 * 60000);
  for (const t of [t1, t2]) if (t.unref) t.unref();
  setTimeout(() => { void loteDoDia(); }, 90000).unref();
  pausaLocal.quandoRetomar(ROBO, () => setTimeout(proximo, 1000));
  log('Certidões: ligado (a municipal de Taiobeiras)');
}

module.exports = { eTelaDaCdt, vigiarOPdf, esperarOPdfDaCdt, cdtNaPasta, resumosParaReemitir, uidDoResponsavelFiscal, cnpjValido, respostaDoCrf, respostaDaPrefeitura, respostaDaCdt, iniciarCertidoes, atenderPedidos, criarPortalDeTaiobeiras, criarPortalDoFgts, criarPortalEstadualMG, criarPortalTrabalhista, ORGAOS, motivoDoPedidoRuim, motivoParaNaoPedir, semCadastroNaPrefeitura, diaEHora, COLECAO, PORTAL_TAIOBEIRAS, POR_DIA };
