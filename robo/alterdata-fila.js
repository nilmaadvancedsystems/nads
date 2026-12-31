// A fila do robô do Alterdata (04/11/2026). O Contábil é uma tela só: um pedido por vez, na ordem de chegada. O Vitor:
// "tambem preciso que ele aguente requisições simultaneas, um não pode atrapalhar o outro". Por isso:
//   - os pedidos que chegam juntos entram na fila (o mesmo id não entra duas vezes) e esperam a vez;
//   - antes de atender, relê o pedido: o cancelado ou já atendido sai sem rodar;
//   - cada pedido trabalha numa pasta própria e vazia (pastaDoPedido(id), uma subpasta por relatório): o arquivo de um
//     nunca é pego por outro;
//   - o pedido mensal repetido (mesma empresa e mês, pedido enquanto o outro estava na fila) não roda de novo: aponta para
//     o que já saiu (mesmoQue) e usa os arquivos dele;
//   - cada relatório tem prazo (limiteMs): estourou, o roteiro é parado (o sinal mata o Python), o relatório vira erro com
//     o motivo e a fila segue.
// O andamento (05/11/2026, Vitor: "quero que no nads tenha um feedback do que o robo ta fazendo, onde ele ta clicando com
// uma barra de progresso"): o pedido leva andamento = {pct, etapa, clique, em}; a etapa muda a cada PASSO do roteiro e o
// clique a cada CLIQUE (no máximo um a cada CLIQUE_MS no banco, menos o Concluir e o Gravar). Os arquivos subidos saem da pasta do pedido (05/11/2026:
// "os dados tem que sair da pasta D: e subir pro nads"): com tudo pronto e no banco, a pasta é apagada.
// Tipos: 'balancete' (o da Conferência: só o balancete, arquivo/xlsx), 'mensal' (o da página Alterdata da empresa: o
// balancete e o razão de todas as contas) e 'importar' (06/11/2026: a planilha de lançamentos de 10 colunas importada no
// Contábil, num lote novo). O banco e o roteiro entram por fora (o robô usa o Firestore e o Python; o teste,
// memória e um roteiro de mentira): teste-alterdata-fila.js.
//
// UMA FILA SÓ PARA OS DOIS SISTEMAS (02/12/2026, Vitor: "organizasse meus robôs em fila, mas não só de um sistema, mas dos
// dois... tem vez que vai puxar do minimum e tem vez que vai puxar do Tarefa"). A regra:
//   - por máquina há UMA fila e UM pedido por vez, seja do Alterdata (os da Tarefa: balancete, razão, importar, notas do Fiscal)
//     ou do SCI (os do minimum: sciLancamentos, sciBalancete, sciExcluir). O mouse, o teclado e a tela são um só: dois roteiros
//     juntos brigariam por eles. Os pedidos dos dois sistemas ficam em pedidosAlterdata e entram aqui pelo mesmo ouvinte.
//   - a ordem: primeiro o que voltou para a fila esperando o ambiente (já era a vez dele), depois o "passar na frente" da Central
//     dos robôs, depois a ordem de chegada pelo criadoEm do pedido (o empate fica com quem chegou antes aqui). É a MESMA ordem
//     que o nads usa para dizer "Na fila · N na frente" (apps/web/src/aplicativos/tarefas/dados/filaDoPc.ts, aFrenteNaFila).
//     Antes, a ordem era a do ouvinte: ao reiniciar o robô (cada atualização do GitHub) os pendentes vinham na ordem dos ids,
//     e o pedido adiado (o Contábil assentando) voltava para o fim.
//   - o pedido que não pode rodar agora (o Contábil fechado, a tela em diagnóstico, o login do robô no meio) não segura os
//     outros: sai da vez e volta depois para o seu lugar na ordem.
//   - nada mais mexe na tela com um pedido andando: o "Ver depois" e o login do robô no Contábil esperam a fila (alterdata.js).
'use strict';

/** O aviso do pedido enquanto o dono do PC pausou o robô (10/12/2026). */
const PAUSADO_PELO_DONO = 'pausado pelo Vitor';
// o lote da integração Online do Fiscal, pelo nome que o Alterdata dá (18/12/2026): o grupo 1 é o código da empresa
// o lote do banco do mês (21/12/2026): relançar o recebimento no lote em que o banco está
const LOTE_DO_BANCO = /^(ITAU|SANTANDER|BANCO SANTANDER) \d{2}\/\d{4}$/;
const LOTE_ONLINE = /^Int\. Online Fiscal - Emp: (\d{5}) - (Entradas|Sa[íi]das) - \d{2}\/\d{4}$/i;
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { trava: travaDoVitor } = require('./travas-do-vitor');
const MANTER_ENTRE_RAZOES = false;

const agora = () => new Date().toISOString();
const competenciaValida = c => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(c || ''));

/** O primeiro e o último dia da competência, como o Alterdata pede (dd/mm/aaaa). */
function periodo(competencia) {
  const [a, m] = competencia.split('-').map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return ['01/' + mm + '/' + a, String(ultimo).padStart(2, '0') + '/' + mm + '/' + a];
}

/** Uma pasta nova e vazia (se já existe com coisa dentro, a próxima com -2, -3…). */
function pastaVazia(base) {
  for (let n = 1; n < 100; n++) {
    const p = n === 1 ? base : base + '-' + n;
    if (!fs.existsSync(p)) { fs.mkdirSync(p, { recursive: true }); return p; }
    if (!fs.readdirSync(p).length) return p;
  }
  throw new Error('não consegui uma pasta vazia para ' + base);
}

/**
 * @param {object} o
 * @param {object} o.banco  { pegar(id) → o pedido como estava (pendente) ou null, ler(id), atualizar(id, campos), gravarArquivo(id, relatorio, buffer, nome, tipo) → {partes},
 *                            prontoIgual(id, pedido) → {id, arquivos} | null }
 * @param {Function} o.rodar  (relatorio, {codigo, inicio, fim, pasta, destino}, passo, sinal) → Promise<{ok, erro?}>
 * @param {Function} o.pastaDoPedido  id → caminho da pasta do pedido
 * @param {number} [o.limiteMs]  o prazo de cada relatório
 */
// quantos PASSO: cada roteiro escreve (mais o "pronto" da fila), para a porcentagem da barra
const PASSOS_DO_ROTEIRO = { balancete: 6, dinamico: 6, razao: 5, importar: 6, fiscal: 7, sciLancamentos: 5, sciBalancete: 7, sciExcluir: 6, sciImportar: 14 };
// a competência do SCI (27/11/2026): MM/AAAA; o mês 00 é o ano todo e 00/0000 é tudo
const competenciaDoSciValida = c => /^(0\d|1[0-2])\/\d{4}$/.test(String(c || ''));
/**
 * O que excluir no SCI (27/11/2026): o lote do minimum (M583EDT: M + empresa + letras, 7) ou o do primeiro formato (M00583BR6W) e,
 * para um lançamento só, a chave (M583EDT001). O SCI filtra pelo começo do texto: só lote do minimum e da própria empresa, nunca um
 * texto curto que pegaria o que não é dele. Devolve o erro ('' = pode).
 */
function exclusaoDoSciInvalida(codigo, lote, chave, ano = '') {
  const l = String(lote || '');
  const c = String(chave || '');
  // o de agora (27/11/2026, a regra final: empresa + lote + ano): M + 6 algarismos, sem a empresa dentro
  const sequencia = /^M\d{6}$/.test(l);
  const letras = /^M(\d{1,5})[A-Z]+$/.exec(l);
  const antigo = /^M(\d{5})[A-Z0-9]{4}$/.exec(l);
  const empresa = sequencia ? codigo : letras && l.length === 7 ? Number(letras[1]) : antigo ? Number(antigo[1]) : null;
  if (empresa == null) return 'o lote "' + l + '" não é um lote do minimum';
  if (empresa !== codigo) return 'o lote ' + l + ' é da empresa ' + empresa + ', não da ' + codigo;
  if (c && !((sequencia || (letras && l.length === 7)) && c.length === 10 && c.startsWith(l) && /^\d{3}$/.test(c.slice(7)))) return 'a chave "' + c + '" não é de um lançamento do lote ' + l;
  if (!/^(\d{4})?$/.test(String(ano || ''))) return 'o ano "' + ano + '" não é AAAA';
  return '';
}
// as notas do Alterdata Fiscal (16/11/2026): o relatório de cada uma e o nome do arquivo
const RELATORIOS_FISCAIS = { entradas: 'Entradas', saidas: 'Saídas', tomados: 'Tomados', prestados: 'Prestados' };
// o razão de uma conta do Contábil (17/11/2026, o caminho que o Vitor gravou): o mesmo jeito do Fiscal, outro roteiro
const ROTULO_RAZAO_CONTA = 'Razão'; 
const MAX_MESES_FISCAL = 12;

/** "MOVIMENTO 2026": o ano que mais aparece nas datas da planilha de importação (a coluna D, data do Excel); sem data, o ano de hoje. */
function loteDoAno(buf) {
  const anos = {};
  try {
    const XLSX = require('xlsx');
    const wb = XLSX.read(buf, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true });
    for (const r of rows) {
      const v = r && r[3];
      if (typeof v !== 'number' || v < 30000 || v > 80000) continue;
      const d = XLSX.SSF.parse_date_code(v);
      if (d && d.y) anos[d.y] = (anos[d.y] || 0) + 1;
    }
  } catch (_) { /* segue com o ano de hoje */ }
  const ano = Object.keys(anos).sort((a, b) => anos[b] - anos[a])[0] || String(new Date().getFullYear());
  return 'MOVIMENTO ' + ano;
}

/**
 * As linhas de um F7 linha a linha que o razão ainda mostra sem conciliar (21/12/2026). Cada item { data, valor, lado } casa com as
 * linhas do razão (lerRazao: valor positivo = crédito) da mesma data, valor e lado; por chave, ficam abertos tantos itens quantas
 * linhas do razão continuam "Não conciliado"/"Pendente" (no máximo os itens da chave).
 */
function linhasAbertasDoF7(itens, linhas, cr) {
  const chave = (data, lado, cent) => data + '|' + lado + '|' + cent;
  const abertasNoRazao = {};
  for (const l of linhas) {
    const st = cr.norm(l.status);
    if (st && !/nao concil|pendente/.test(st)) continue;
    const k = chave(cr.dataTexto(l.data), l.valor > 0 ? 'C' : 'D', Math.abs(cr.centavos(l.valor)));
    abertasNoRazao[k] = (abertasNoRazao[k] || 0) + 1;
  }
  const fora = [];
  for (const it of itens) {
    const k = chave(it.data, it.lado, Number(String(it.valor).replace(/\./g, '').replace(',', '')));
    if (abertasNoRazao[k] > 0) { abertasNoRazao[k]--; fora.push(it); }
  }
  return fora;
}

/** Quantos lançamentos o razão exportado tem (as linhas com Valor); -1 se não deu para ler. */
function linhasDoRazao(arquivo) {
  try {
    const XLSX = require('xlsx');
    const wb = XLSX.readFile(arquivo);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
    const i = (rows[0] || []).map(c => String(c).toLowerCase()).indexOf('valor');
    if (i < 0) return -1;
    return rows.slice(1).filter(r => r && r[i] !== undefined && r[i] !== null && r[i] !== '').length;
  } catch (_) { return -1; }
}
// (30/12/2026, consumo do banco) era um a cada 700 ms: cada gravação do andamento é relida por todas as telas que olham o pedido, e só
// isso dava dezenas de gravações por razão. O clique é enfeite da barra (o passo, que faz a barra andar, continua na hora); o que
// decide o aoReligar (Concluir e Gravar: pode já ter gravado no Alterdata) também vai sempre, na hora
const CLIQUE_MS = 10 * 1000;
const CLIQUE_QUE_GRAVA = /^(Concluir|Gravar)/;
const segurarClique = (nome, ultimo, agoraMs = Date.now()) => agoraMs - ultimo < CLIQUE_MS && !CLIQUE_QUE_GRAVA.test(String(nome));

// ---------- o revezamento (16/12/2026, Vitor: "revezar os apps, do Contábil, Fiscal e DP, dependendo da demanda") ----------
// Os programas que cada pedido usa na tela. O tipo que não está aqui (SCI, olhar, abrir programa, Receita) roda sozinho.
const PROGRAMAS = {
  fiscal: ['fiscal'], integracaoContabil: ['fiscal'], lucrosReinf: ['fiscal'],
  razaoConta: ['contabil'], balanceteDinamico: ['contabil'], balancetePeriodo: ['contabil'], balancete: ['contabil'], mensal: ['contabil'], importar: ['contabil'], substituirContas: ['contabil'], lote: ['contabil'],
  rescisaoDp: ['dp'], feriasDp: ['dp'], folhaDp: ['dp'], inssFuncionarioDp: ['dp'], conferirRescisao: ['dp', 'contabil'],
};
/**
 * Dois pedidos podem estar em andamento ao mesmo tempo (um só na tela)? Só de programas diferentes. Da mesma empresa, a exportação do
 * Fiscal para o Contábil não anda junto com nada do Contábil: ela grava os lançamentos que o outro estaria lendo ou mexendo.
 */
function cabeJunto(a, b) {
  if (!a.programas || !b.programas || a.programas.some(x => b.programas.includes(x))) return false;
  if (a.codigo !== b.codigo) return true;
  const exporta = (x, y) => x.tipo === 'integracaoContabil' && y.programas.includes('contabil');
  return !exporta(a, b) && !exporta(b, a);
}
const vagaDe = (id, p) => { const tipo = (p && p.tipo) || 'balancete'; return { id, tipo, codigo: Number(p && p.codigo), programas: PROGRAMAS[tipo] || null, solto: false, querendo: null }; };
// o teto que um roteiro pode pedir para o pedido inteiro (o razão grande, 09/12/2026): 60 min
const MAX_PRAZO_MIN = 60;

// O Contábil que não responde (07/11/2026: 38 pedidos da 571 seguidos, todos "a janela não abriu", um por minuto depois de um
// reinício): três falhas de ambiente seguidas fecham e reabrem o Contábil uma vez (reabrirContabil); se continuar, a fila
// pausa (pausaMs) e os pedidos ficam "esperando o Contábil" (pendentes, com esperandoContabil), em vez de virar erro; o admin é
// avisado uma vez. Sem sessão de tela ativa (SendInput com 0 eventos) o clique nem existe: pausa curta, sem queimar a fila.
const RE_JANELA = /n[ãa]o abriu|not responding|n[ãa]o respond/i;
const RE_SEM_TELA = /SendInput|no active desktop|sem sess[ãa]o de tela/i;
// Alguém no servidor por acesso remoto (19/11/2026: o dono entrou de um notebook com outra resolução e os pedidos falharam no
// meio): a frase vem do sessao-no-console.js / alterdata_sessao.py. Não é culpa do Contábil: não conta para reabrir, o pedido
// volta para a fila e espera (pausaRemotoMs, até MAX_ESPERAS_REMOTO vezes) e só então vira erro com a frase clara.
const RE_REMOTO = /usando o servidor por acesso remoto|a tela do servidor mudou/i;
const FALHAS_PARA_REABRIR = 3;
const MAX_ESPERAS = 3;
const MAX_ESPERAS_REMOTO = 6;

/** 'remoto' | 'semTela' | 'janela' | '' — o que as mensagens de erro de um pedido dizem sobre o ambiente (todas precisam ser de ambiente). */
function classeDoErro(erros) {
  const l = (erros || []).map(e => String(e || '')).filter(Boolean);
  if (!l.length) return '';
  const deAmbiente = e => RE_REMOTO.test(e) || RE_SEM_TELA.test(e) || RE_JANELA.test(e);
  if (l.some(e => RE_REMOTO.test(e)) && l.every(deAmbiente)) return 'remoto';
  if (l.some(e => RE_SEM_TELA.test(e)) && l.every(deAmbiente)) return 'semTela';
  return l.every(e => RE_JANELA.test(e)) ? 'janela' : '';
}

/** O erro que vale uma segunda tentativa: a tela não fez o que o robô pediu. O que é resposta (sem movimento), decisão de alguém (cancelado),
 * ambiente (sem tela, acesso remoto), login, banco fora ou lançamento da pessoa aberto não se resolve tentando de novo. */
function podeTentarDeNovo(r) {
  return !r.ok && !r.cancelado && !r.prazo && !r.semMovimento && !r.login && !['remoto', 'semTela'].includes(classeDoErro([r.erro]))
    && !/não mexi|login|Falha na conexão|falta o roteiro|não está aberto|fechado/i.test(String(r.erro || ''));
}

// ---------- o que pode já ter entrado no Alterdata: nunca de novo sem conferência (o lançamento em dobro) ----------
/** O passo que o alterdata_importar.py diz logo antes de clicar em Concluir. */
const PASSO_DO_CONCLUIR = /^importando no Alterdata/;
const CONFIRA_O_LOTE = 'confira o lote no Alterdata antes de mandar de novo';
/** O fim da origem do pedido quando a pessoa disse na tela que conferiu o lote (a origem é texto livre: não pede regra nova no banco). */
const CONFERIDO = / · conferido$/;
/** A importação que falhou pode ter entrado? O roteiro diz (concluiu); sem a palavra dele (o prazo, o Python que caiu), vale o passo. */
const podeTerImportado = (r, passos) => !r.ok && (typeof r.concluiu === 'boolean' ? r.concluiu : passos.some(x => PASSO_DO_CONCLUIR.test(x.nome)));

/**
 * O pedido que estava andando quando o robô reiniciou: os campos a gravar. Volta para a fila uma vez; o que pode já ter gravado
 * lançamento vira erro, para conferir. Os passos são gravados sem espera e o último pode ter se perdido: na etapa logo antes de
 * gravar, também é erro.
 */
function aoReligar(p, onde) {
  // a importação no SCI (07/12/2026) nunca volta sozinha: o SCI pode já ter gravado, e de novo duplicaria. O nads confere e só
  // importa o que faltou
  if (p.tipo === 'sciImportar') return { status: 'erro', comecou: true, erro: 'o robô reiniciou no meio da importação; confira no SCI antes de importar de novo', fimEm: agora() };
  // as notas do Fiscal para o Contábil (07/12/2026), igual: o lote pode já ter saído, e o desmarcar de novo soltaria nota reimportada
  if (p.tipo === 'integracaoContabil') return { status: 'erro', erro: 'o robô reiniciou no meio; confira no Alterdata antes de pedir de novo', fimEm: agora() };
  const passou = re => (Array.isArray(p.passos) ? p.passos : []).some(x => re.test(String((x && x.nome) || '')));
  const clique = String((p.andamento && p.andamento.clique) || '');
  if (p.tipo === 'importar' && (passou(PASSO_DO_CONCLUIR) || passou(/^layout /) || /^Concluir/.test(clique))) {
    return { status: 'erro', podeTerImportado: true, erro: 'o robô reiniciou no meio da importação e ela pode ter entrado; ' + CONFIRA_O_LOTE, fimEm: agora() };
  }
  if (p.tipo === 'razaoConta' && p.lancamento && p.lancamento.acao === 'inserir' && (passou(/^(data \d|gravando|gravado)/) || /^Gravar/.test(clique))) {
    return { status: 'erro', erro: 'o robô reiniciou no meio do lançamento e ele pode ter sido gravado; confira no Alterdata antes de pedir de novo', fimEm: agora() };
  }
  const t = Number(p.tentativas || 0);
  return t < 1 ? { status: onde.startsWith('pc-') ? 'pendentePc' : 'pendente', tentativas: t + 1, passos: [] }
    : { status: 'erro', erro: 'o robô reiniciou no meio duas vezes; peça de novo', fimEm: agora() };
}

/** O programa do Alterdata que o roteiro achou fechado ('fiscal' | 'contabil' | 'dp'), ou '' (o SCI, o login, o WPHD fechado não contam). */
function programaFechado(r) {
  const e = String((r && r.erro) || '');
  if (!r || r.ok || r.cancelado || r.prazo || r.login || r.concluiu || !/n[ãa]o est[áa] aberto/i.test(e) || /SCI|WPHD também não|login/i.test(e)) return '';
  if (/Fiscal/.test(e)) return 'fiscal';
  if (/Cont[áa]bil/.test(e)) return 'contabil';
  if (/Departamento Pessoal|\bDP\b/.test(e)) return 'dp';
  return '';
}

/** A frase para quem pediu (o detalhe técnico vai junto, no fim). */
function mensagemClara(classe, erros, extra) {
  const detalhe = [...new Set((erros || []).map(e => String(e).trim()).filter(Boolean))].join(' · ');
  const base = classe === 'remoto'
    ? 'Alguém está usando o servidor por acesso remoto e o robô não clica no Contábil junto com uma pessoa, então nada foi gerado.'
    : classe === 'semTela'
    ? 'O robô não conseguiu clicar no Contábil: o servidor está sem sessão de tela ativa.'
    : classe === 'janela'
      ? 'O Contábil não respondeu ao robô (as janelas dos relatórios não abriram), então nada foi gerado.'
      : '';
  if (!base) return detalhe;
  const depois = classe === 'remoto' ? ' Feche a conexão remota (desconectar, sem sair do Windows) e peça de novo.' : ' Peça de novo em alguns minutos; se continuar, avise o suporte.';
  return (base + (extra ? ' ' + extra : depois) + ' Detalhe: ' + detalhe).slice(0, 500);
}

function criarFilaAlterdata({ banco, rodar, pastaDoPedido, log = () => {}, painel = null, limiteMs = 9 * 60 * 1000, apagarPasta = true,
  reabrirContabil = null, deixarDigitado = async () => ({ ok: false, erro: 'só no PC de uma pessoa' }), pausaMs = 30 * 60 * 1000, pausaSemTelaMs = 5 * 60 * 1000, pausaRemotoMs = 5 * 60 * 1000, pausado = () => false, parado = () => false, genteNoPc = null, genteNoPcMs = 5000, copiarPara = '',
  limparTela = null, cancelarVerificarMs = 2000, esperaAbrirMs = 30 * 1000, revezar = true, aoSoltar = null }) {
  const fila = [];
  // ocupado = a tela está com alguém (um pedido, ou a fila marcando os que esperam); atual = o pedido que está com ela
  let ocupado = false;
  let atual = null;
  const esperando = [];
  // os pedidos em andamento (16/12/2026): no máximo dois, de programas diferentes; o que só espera o sistema solta a tela
  const vagas = new Map();   // id → vagaDe()
  const paradores = new Map();   // id → para na hora o roteiro dele
  // o ambiente: falhas seguidas, se já reabriu o Contábil nesta sequência, a pausa
  let falhasSeguidas = 0;
  let jaReabriu = false;
  let reabrirAgora = false;
  let pausadoAte = 0;
  let pausaMotivo = '';
  let pausaTimer = null;
  let avisouPausa = false;
  let avisouSemTela = false;
  let avisouRemoto = false;
  const marcados = new Set();
  // o login do robô no Fiscal que não deu: nenhum pedido do Fiscal tenta de novo até reiniciar
  let fiscalSemLogin = '';
  const emPausa = () => pausadoAte > Date.now();

  function pausar(ms, motivo) {
    pausadoAte = Date.now() + ms;
    pausaMotivo = motivo;
    clearTimeout(pausaTimer);
    pausaTimer = setTimeout(() => {
      pausadoAte = 0; falhasSeguidas = 0; jaReabriu = false; marcados.clear();
      log('Alterdata: fim da pausa; a fila volta a tentar');
      setImmediate(proximo);
    }, ms);
    if (pausaTimer.unref) pausaTimer.unref();
    log('Alterdata: fila pausada por ' + Math.round(ms / 60000) + ' min (' + motivo + ')');
  }

  /** Depois de um pedido que não saiu por causa do ambiente: 'esperar' (volta para a fila, pausada) ou 'erro' (termina com a mensagem). */
  function aposFalhaDeAmbiente(classe, esperasAntes) {
    if (classe === 'remoto') {
      if (!avisouRemoto) { avisouRemoto = true; log('Alterdata: alguém está usando o servidor por acesso remoto; os pedidos esperam a conexão fechar'); }
      if (esperasAntes >= MAX_ESPERAS_REMOTO) return 'erro';
      pausar(pausaRemotoMs, 'alguém está usando o servidor por acesso remoto');
      return 'esperar';
    }
    if (classe === 'semTela') {
      if (!avisouSemTela) { avisouSemTela = true; if (painel) painel.erro('alterdata', 'O servidor está sem sessão de tela ativa', 'o robô não consegue clicar no Contábil (SendInput sem eventos); a fila foi pausada e os pedidos esperam'); }
      if (esperasAntes >= MAX_ESPERAS) return 'erro';
      pausar(pausaSemTelaMs, 'o servidor está sem sessão de tela ativa');
      return 'esperar';
    }
    falhasSeguidas++;
    if (falhasSeguidas < FALHAS_PARA_REABRIR) return 'erro';
    if (!jaReabriu && reabrirContabil) { jaReabriu = true; falhasSeguidas = 0; reabrirAgora = true; return 'erro'; }
    if (!avisouPausa) { avisouPausa = true; if (painel) painel.erro('alterdata', 'O Contábil do servidor não está respondendo', 'as janelas dos relatórios não abrem, nem depois de reabrir o Contábil; pausei a fila por ' + Math.round(pausaMs / 60000) + ' min e os pedidos esperam'); }
    if (esperasAntes >= MAX_ESPERAS) return 'erro';
    pausar(pausaMs, 'esperando o Contábil');
    return 'esperar';
  }
  function deuCerto() { falhasSeguidas = 0; jaReabriu = false; avisouPausa = false; avisouSemTela = false; avisouRemoto = false; }
  const textoEspera = () => (pausaMotivo === 'esperando o Contábil' ? 'esperando o Contábil voltar a responder' : pausaMotivo);
  const camposEspera = () => ({ esperandoContabil: textoEspera(), andamento: { pct: 0, etapa: textoEspera(), clique: '', em: agora() } });

  // Os pedidos mensais iguais que esperavam na fila (mesma empresa e mês) recebem o resultado deste, sem rodar de novo
  // (07/11/2026: 38 pedidos iguais da 571, um por minuto). Cada um é relido antes: só o ainda pendente é atendido.
  const lidos = new Map();   // id → {codigo, competencia, tipo} (o que não muda no pedido)
  async function repassar(id, p, final) {
    for (const q of [...fila]) {
      let d = lidos.get(q);
      if (!d) { const l = await banco.ler(q); if (!l) continue; d = { codigo: Number(l.codigo), competencia: l.competencia, tipo: l.tipo || 'balancete' }; lidos.set(q, d); }
      if (d.tipo !== 'mensal' || d.codigo !== Number(p.codigo) || d.competencia !== p.competencia) continue;
      const agoraQ = await banco.ler(q);
      if (!agoraQ || agoraQ.status !== 'pendente') continue;
      saiu(q);
      const passos = [{ n: 1, nome: 'o mesmo pedido (empresa e mês) já foi atendido agora há pouco: recebeu o mesmo resultado', quando: agora() }];
      await banco.atualizar(q, { status: final.status, mesmoQue: id, arquivos: final.arquivos, erro: final.erro || '', passos, andamento: final.andamento, inicioEm: agora(), fimEm: agora() }).catch(() => {});
      log('Alterdata: pedido igual na fila', q, '→', id, final.status);
    }
  }

  // a ordem de cada pedido (02/12/2026, a fila dos dois sistemas): {voltou, frente, chave (o criadoEm), seq (a chegada aqui)}
  const ordem = new Map();
  let seq = 0;
  const peso = o => (o.voltou ? 0 : o.frente ? 1 : 2);
  function comparar(a, b) {
    const x = ordem.get(a), y = ordem.get(b);
    return peso(x) - peso(y) || (x.chave < y.chave ? -1 : x.chave > y.chave ? 1 : 0) || x.seq - y.seq;
  }
  const ordenar = () => fila.sort(comparar);

  /** info (do pedido no banco): {criadoEm, naFrente}. Sem ela, vale a que o pedido já tinha (ou a hora de agora). */
  function chegou(id, info = null) {
    if (!id) return;
    const antes = ordem.get(id);
    if (!antes || info) {
      ordem.set(id, {
        voltou: antes ? antes.voltou : false,
        frente: !!((info && info.naFrente) || (antes && antes.frente)),
        chave: String((info && info.criadoEm) || (antes && antes.chave) || agora()),
        seq: antes ? antes.seq : ++seq,
      });
    }
    if (atual === id || vagas.has(id)) return;
    if (!fila.includes(id)) fila.push(id);
    ordenar();
    setImmediate(proximo);
  }
  function saiu(id) {
    const i = fila.indexOf(id);
    if (i >= 0) fila.splice(i, 1);
    if (atual !== id && !vagas.has(id)) ordem.delete(id);
  }
  /** "Passar na frente" (a Central dos robôs): o pedido que ainda espera vai antes dos outros; o que já está rodando não muda. */
  function naFrente(id) {
    const o = ordem.get(id);
    if (o) o.frente = true;
    if (fila.includes(id)) ordenar();
  }
  /** O pedido que voltou esperando o ambiente: era a vez dele, continua sendo o próximo. */
  function deVolta(id) {
    const o = ordem.get(id) || { frente: false, chave: agora(), seq: ++seq };
    ordem.set(id, { ...o, voltou: true });
    if (!fila.includes(id)) fila.push(id);
    ordenar();
  }

  const saindo = () => { try { return require('./ocupado').parando(); } catch (_) { return false; } };
  let avisouGente = false, relogioGente = null;
  const marcadosPausa = new Set();
  async function proximo() {
    if (ocupado) return;
    // atualização pedida (22/12/2026): entre um pedido e outro o robô sai, e o próximo fica para o código novo. Sem isto ele pegava
    // mais um, e a importação das notas (ENTRADAS 02/2026 da 309) foi cortada no começo
    if (saindo()) { if (!vagas.size) while (esperando.length) esperando.shift()(); return; }
    const querendo = () => [...vagas.values()].find(v => v.querendo);
    const acabou = () => { if (!vagas.size) while (esperando.length) esperando.shift()(); };
    // quem já está no meio e pede a tela de volta vem antes de começar outro (pausado pelo dono, espera o play)
    if (querendo() && !pausado()) return darATela(querendo());
    if (!fila.length) { acabou(); return; }
    if (vagas.size >= 2) return;
    // pausado pela Central dos robôs: ninguém novo começa; retomar() põe a fila para andar de novo
    // (10/12/2026, o Vitor: "quando tiver com a requisição, deixa o cronômetro zerado pausado; terminei de usar, libero pra ele"):
    // os que esperam ficam marcados (uma vez) como "pausado pelo Vitor", com o cronômetro em zero; no play, começam do zero
    if (pausado()) {
      ocupado = true;
      for (const q of [...fila]) if (!marcadosPausa.has(q)) { marcadosPausa.add(q); await banco.atualizar(q, { esperandoContabil: PAUSADO_PELO_DONO, andamento: { pct: 0, etapa: PAUSADO_PELO_DONO, clique: '', em: agora() } }).catch(() => {}); }
      ocupado = false;
      acabou();
      return;
    }
    marcadosPausa.clear();
    // alguém mexendo no PC (09/12/2026, o Vitor: "quando eu tiver mexendo, nao inicie o robo, ta baguncando tudo"): nenhum
    // pedido novo começa; olha de novo a cada genteNoPcMs. O que já está rodando segue (para esse, a barra tem o Pausar)
    if (genteNoPc) {
      ocupado = true;
      let mexendo = false;
      try { mexendo = !!(await genteNoPc()); } catch (_) { mexendo = false; }
      ocupado = false;
      if (mexendo) {
        if (!avisouGente) { avisouGente = true; log('Alterdata: tem alguém mexendo no PC; o próximo pedido espera'); }
        clearTimeout(relogioGente);
        relogioGente = setTimeout(proximo, genteNoPcMs);
        return;
      }
      if (avisouGente) { avisouGente = false; log('Alterdata: ninguém mexe no PC; sigo a fila'); }
    }
    if (emPausa()) {
      // pausada: ninguém roda; os pedidos que esperam ficam marcados (uma vez) como "esperando o Contábil"
      ocupado = true;
      for (const q of [...fila]) if (!marcados.has(q)) { marcados.add(q); await banco.atualizar(q, camposEspera()).catch(() => {}); }
      ocupado = false;
      acabou();
      return;
    }
    ocupado = true;
    const id = await escolher();
    if (!id) {   // nada do que espera pode andar junto com o que está em andamento
      ocupado = false;
      if (querendo() || !vagas.size) setImmediate(proximo);
      return;
    }
    if (ordem.has(id)) ordem.get(id).voltou = false;
    const vaga = vagaDe(id, await banco.ler(id).catch(() => null));
    vagas.set(id, vaga);
    atual = id;
    void rodarVaga(vaga);
  }

  /** O primeiro que espera é um razaoConta da mesma empresa? (a Consulta de Movimentos pode ficar aberta para ele) */
  async function proximoNaMesmaConsulta(codigo) {
    const id = fila[0];
    if (!id) return false;
    try {
      const q = await banco.ler(id);
      return !!q && q.tipo === 'razaoConta' && Number(q.codigo) === codigo && ['pendente', 'pendentePc'].includes(q.status);
    } catch (_) { return false; }
  }

  /** O próximo: o primeiro da fila; com um em andamento (sem a tela), o primeiro que cabe junto dele. */
  async function escolher() {
    if (!vagas.size) return fila.shift() || null;
    const outros = [...vagas.values()];
    for (const q of [...fila]) {
      const p = await banco.ler(q).catch(() => null);
      if (!p || !outros.every(v => cabeJunto(v, vagaDe(q, p)))) continue;
      const i = fila.indexOf(q);
      if (i < 0) continue;
      fila.splice(i, 1);
      log('Alterdata: enquanto ' + outros.map(v => v.id).join(', ') + ' espera o sistema, começo', q);
      return q;
    }
    return null;
  }

  async function rodarVaga(vaga) {
    const id = vaga.id;
    try { await atender(id); } catch (err) {
      log('Alterdata: erro', id, err.message);
      if (painel) painel.erro('alterdata', 'O robô do Alterdata parou num pedido', err.message);
      await banco.atualizar(id, { status: 'erro', ...(vaga.concluiu ? { podeTerImportado: true } : {}), erro: (vaga.concluiu ? 'pode ter importado; ' + CONFIRA_O_LOTE + ' · ' : '') + 'o robô parou: ' + String(err.message).slice(0, 200), fimEm: agora() }).catch(() => {});
    }
    vagas.delete(id);
    if (reabrirAgora && !vaga.solto && ![...vagas.values()].some(v => !v.programas || v.programas.includes('contabil'))) {
      reabrirAgora = false;
      log('Alterdata: ' + FALHAS_PARA_REABRIR + ' pedidos seguidos sem a janela abrir; fechando e abrindo o Contábil uma vez');
      try { await reabrirContabil(); } catch (err) { log('Alterdata: não consegui reabrir o Contábil', err.message); }
    }
    // terminou sem a tela (cancelado, o prazo, o roteiro que caiu): a tela continua com quem está com ela
    if (!vaga.solto) { atual = null; ocupado = false; }
    if (painel && !vagas.size) painel.fazendo('alterdata', null);
    setImmediate(proximo);
  }

  // ---------- a vez da tela ----------
  /** O roteiro só está esperando o sistema: a tela fica livre para um pedido de outro programa. */
  function soltou(v) {
    if (!revezar || !v || v.solto || atual !== v.id) return;
    v.solto = true; ocupado = false; atual = null;
    if (aoSoltar) aoSoltar();
    setImmediate(proximo);
  }
  /** Ele quer voltar a mexer: agora, se não tinha soltado; senão, quando a tela vagar. */
  function querer(v, conceder) {
    if (!v || !v.solto) { conceder(); return; }
    v.querendo = conceder;
    setImmediate(proximo);
  }
  function darATela(v) {
    ocupado = true; atual = v.id; v.solto = false;
    const conceder = v.querendo;
    v.querendo = null;
    log('Alterdata: a tela volta para o pedido', v.id);
    conceder();
  }

  // a barra suspensa do PC (07/12/2026): para na hora o roteiro que está rodando; null = nada, ou um que não pode parar no meio

  /**
   * O sistema fechado (10/12/2026, Vitor: "te ensinei a abrir um sistema se ele estiver fechado; tenta de novo a requisição depois
   * de 30 s, do app que estava fechado"): o roteiro que para com "o Alterdata Fiscal/Contábil/DP não está aberto" abre o programa
   * pelo WPHD (o abrirPrograma, a gravação de 02/12/2026), espera 30 s e roda o mesmo pedido mais uma vez. Na tela de login o
   * abrirPrograma entra com a credencial do Windows (23/12/2026); sem ela, ou recusada, para e diz: o pedido termina com esse erro.
   */
  async function comPrazo(relatorio, args, passo, clique, idDoPedido) {
    const r = await comPrazoUmaVez(relatorio, args, passo, clique, idDoPedido);
    const programa = programaFechado(r);
    if (relatorio === 'abrirPrograma' || !programa) return r;
    const nome = { fiscal: 'o Fiscal', contabil: 'o Contábil', dp: 'o DP' }[programa];
    passo(nome + ' estava fechado: abro pelo WPHD e tento de novo em ' + Math.round(esperaAbrirMs / 1000) + ' s');
    log('Alterdata: ' + nome + ' fechado; abro pelo WPHD e tento de novo', relatorio, idDoPedido || '');
    const a = await comPrazoUmaVez('abrirPrograma', { programa }, passo, clique, idDoPedido);
    if (a.cancelado) return a;
    if (!a.ok) return { ...r, erro: String(r.erro || '') + ' · abri pelo WPHD e não deu: ' + String(a.erro || '') };
    await new Promise(res => setTimeout(res, esperaAbrirMs));
    return comPrazoUmaVez(relatorio, args, passo, clique, idDoPedido);
  }

  /** Roda um relatório com prazo: estourou, o sinal para o roteiro e volta o erro. */
  async function comPrazoUmaVez(relatorio, args, passo, clique, idDoPedido) {
    const ctl = new AbortController();
    let relogio, vigia, pararDeOuvir = null, acabou = false;
    // o prazo conta desde o último passo (09/12/2026): a exclusão de 5 lançamentos anda, mas o Contábil às vezes leva 4 a 5 min
    // para filtrar uma pesquisa, e os 9 min do pedido inteiro paravam no meio um pedido que estava andando. Agora para o que fica
    // limiteMs sem andar nenhum passo, e nenhum passa de 3 vezes o limiteMs no total
    let falta = limiteMs, total = 3 * limiteMs, antes = Date.now(), ultimoPasso = Date.now(), teto = 3 * limiteMs;
    const comeco = Date.now();
    const andouUmPasso = (...a) => { ultimoPasso = Date.now(); return passo(...a); };
    // o razão grande (09/12/2026, o Caixa da 66 com 39 mil lançamentos: a consulta e o Excel levam muitos minutos, e não há relatório
    // mais leve): o roteiro diz que está vivo enquanto o Contábil trabalha (VIVO:, vale como passo, sem ir para a lista de passos) e,
    // quando vê que é grande, pede um teto maior (PRAZO: <min>, até MAX_PRAZO_MIN). O que fica parado de verdade para do mesmo jeito
    const extra = {
      vivo: () => { ultimoPasso = Date.now(); },
      prazo: min => {
        const novo = Math.min(Math.max(Number(min) || 0, 0), MAX_PRAZO_MIN) * 60 * 1000;
        if (novo <= teto) return;
        total += novo - teto; teto = novo;
        log('Alterdata: o roteiro pediu mais tempo: até ' + Math.round(novo / 60000) + ' min no total (' + Math.round((Date.now() - comeco) / 60000) + ' min até agora)');
      },
      // o revezamento: soltou a tela; quer de volta (conceder avisa o roteiro). Esperando a vez, o prazo não conta
      soltou: () => soltou(vagas.get(idDoPedido)),
      querer: conceder => {
        esperandoVez = true;
        querer(vagas.get(idDoPedido), () => { esperandoVez = false; ultimoPasso = Date.now(); conceder(); });
      },
    };
    let esperandoVez = false;
    const prazo = new Promise(resolve => {
      // parado pelo Pausar da barra (08/12/2026), o tempo não conta
      // pausado pelo dono do PC (10/12/2026): o cronômetro fica zerado e parado (nenhum pedido cai por tempo pausado); no play,
      // começa do zero, e o pedido mostra o novo início
      let estavaPausado = false;
      const olhar = () => {
        const agora = Date.now();
        if (parado() || pausado()) {
          if (!estavaPausado && idDoPedido) void banco.atualizar(idDoPedido, { andamento: { pct: 0, etapa: PAUSADO_PELO_DONO, clique: '', em: new Date(agora).toISOString() } }).catch(() => {});
          estavaPausado = true;
          antes = agora;
          relogio = setTimeout(olhar, Math.min(250, limiteMs));
          return;
        }
        if (estavaPausado) {
          estavaPausado = false;
          falta = limiteMs; total = teto; ultimoPasso = agora; antes = agora;
          log('Alterdata: play: o cronômetro do pedido começa do zero');
          if (idDoPedido) void banco.atualizar(idDoPedido, { inicioEm: new Date(agora).toISOString(), andamento: { pct: 0, etapa: 'continuando depois da pausa', clique: '', em: new Date(agora).toISOString() } }).catch(() => {});
        }
        if (esperandoVez) { antes = agora; ultimoPasso = agora; relogio = setTimeout(olhar, Math.min(500, limiteMs)); return; }
        if (ultimoPasso > antes) { falta = limiteMs - (agora - ultimoPasso); total -= agora - antes; }
        else if (!parado()) { falta -= agora - antes; total -= agora - antes; }
        antes = agora;
        if (falta > 0 && total > 0) { relogio = setTimeout(olhar, Math.min(falta, total, 1000)); return; }
        ctl.abort();
        resolve({ ok: false, prazo: true, erro: total > 0
          ? 'passou de ' + Math.round(limiteMs / 60000) + ' min sem andar; o robô parou e seguiu a fila'
          : 'passou de ' + Math.round(teto / 60000) + ' min sem terminar; o robô parou e seguiu a fila' });
      };
      relogio = setTimeout(olhar, Math.min(falta, 1000));
    });
    // o Cancelar do nads (17/11/2026, Vitor: "o robô para tudo e volta pro ponto inicial"): o pedido cancelado no meio para o
    // roteiro na hora (o sinal mata o Python); quem chamou limpa a tela
    const cancelou = new Promise(resolve => {
      if (!idDoPedido) return;
      paradores.set(idDoPedido, () => { ctl.abort(); resolve({ ok: false, cancelado: true, erro: 'cancelado' }); });
      const conferir = p => { if (p && p.status === 'cancelado') { ctl.abort(); resolve({ ok: false, cancelado: true, erro: 'cancelado' }); } };
      const perguntar = () => { if (!acabou && !vigia) vigia = setInterval(() => { void banco.ler(idDoPedido).then(conferir).catch(() => {}); }, cancelarVerificarMs); };
      // (30/12/2026, consumo do banco) o banco avisa quando o pedido muda, em vez de o robô perguntar a cada 2 s (também com o robô
      // pausado, a tarde toda). Se o aviso cair ou não existir, volta a perguntar
      if (!banco.ouvirPedido) { perguntar(); return; }
      try { pararDeOuvir = banco.ouvirPedido(idDoPedido, conferir, perguntar); } catch (_) { perguntar(); }
    });
    try {
      return await Promise.race([rodar(relatorio, args, typeof passo === 'function' ? andouUmPasso : passo, ctl.signal, clique, extra).catch(e => ({ ok: false, erro: e.message })), prazo, cancelou]);
    } finally { acabou = true; clearTimeout(relogio); clearInterval(vigia); if (pararDeOuvir) pararDeOuvir(); paradores.delete(idDoPedido); }
  }

  const programasDosOutros = id => [...new Set([...vagas.values()].filter(v => v.id !== id).flatMap(v => v.programas || []))];

  async function atender(id) {
    // pegar: de uma vez só (transação), passa de pendente a trabalhando nesta máquina; null = cancelado, já pego por outra
    // máquina, ou o Contábil daqui não está pronto (o pedido fica para quem estiver)
    const p = banco.pegar ? await banco.pegar(id) : await banco.ler(id);
    if (!p || (p.status !== 'pendente' && p.status !== 'pendentePc')) return;
    const tipo = p.tipo || 'balancete';
    const codigo = Number(p.codigo);
    if (tipo === 'importar') return importar(id, p, codigo);
    if (tipo === 'fiscal' || tipo === 'razaoConta' || tipo === 'balanceteDinamico' || tipo === 'balancetePeriodo') return fiscal(id, p, codigo);
    if (tipo === 'sciLancamentos' || tipo === 'sciBalancete') return lancamentosDoSci(id, p, codigo, tipo);
    if (tipo === 'sciExcluir') return excluirNoSci(id, p, codigo);
    if (tipo === 'sciImportar') return importarNoSci(id, p, codigo);
    if (tipo === 'olhar') return olhar(id, p);
    if (tipo === 'abrirPrograma') return abrirPrograma(id, p);
    if (tipo === 'rescisaoDp') return rescisaoDp(id, p, codigo);
    if (tipo === 'inssFuncionarioDp') return inssFuncionarioDp(id, p, codigo);
    if (tipo === 'feriasDp') return feriasDp(id, p, codigo);
    if (tipo === 'folhaDp') return folhaDp(id, p, codigo);
    if (tipo === 'conferirRescisao') return conferirRescisao(id, p, codigo);
    if (tipo === 'substituirContas') return substituirContas(id, p, codigo);
    if (tipo === 'lote') return mexerNoLote(id, p, codigo);
    if (tipo === 'integracaoContabil') return integracaoContabil(id, p, codigo);
    if (tipo === 'lucrosReinf') return lucrosReinf(id, p, codigo);
    if (tipo === 'backupLote') return backupLote(id, p, codigo);
    if (tipo === 'pagamentosReceita') return pagamentosReceita(id, p, codigo);
    if (tipo !== 'balancete' && tipo !== 'mensal') { await banco.atualizar(id, { status: 'erro', erro: 'tipo de relatório desconhecido: ' + tipo, fimEm: agora() }); return; }
    if (!Number.isInteger(codigo) || codigo <= 0) { await banco.atualizar(id, { status: 'erro', erro: 'código da empresa inválido', fimEm: agora() }); return; }
    if (!competenciaValida(p.competencia)) { await banco.atualizar(id, { status: 'erro', erro: 'competência inválida', fimEm: agora() }); return; }

    // o mesmo mês da mesma empresa já saiu enquanto este esperava: usa o que saiu
    if (tipo === 'mensal') {
      const igual = await banco.prontoIgual(id, p);
      if (igual) {
        await banco.atualizar(id, { status: 'pronto', mesmoQue: igual.id, arquivos: igual.arquivos, passos: [{ n: 1, nome: 'o mesmo mês já tinha saído agora há pouco: são os mesmos arquivos', quando: agora() }], inicioEm: agora(), fimEm: agora() });
        log('Alterdata: pedido igual', id, '→', igual.id);
        return;
      }
    }

    const [inicio, fim] = periodo(p.competencia);
    const comp = p.competencia.slice(5) + '/' + p.competencia.slice(0, 4);
    const relatorios = tipo === 'mensal' ? ['balancete', 'razao'] : ['balancete'];
    // no pedido mensal o balancete é o Balancete Dinâmico (06/11/2026, Vitor: "e mais facil ele puxar o balancete dinamico
    // ao invez do balancete"): Consultas → Balancete Dinâmico → Exportar (XLS com o saldo anterior de cada conta)
    const roteiroDe = rel => (tipo === 'mensal' && rel === 'balancete' ? 'dinamico' : rel);
    // a barra: cada passo é uma fatia igual; o último pedaço (subir para o nads) fecha em 100
    const totalPassos = relatorios.reduce((n, r) => n + PASSOS_DO_ROTEIRO[roteiroDe(r)], 0) + 1;
    const passos = [];
    let etapa = 'começando';
    let ultimoClique = 0;
    const pct = () => Math.min(99, Math.round(passos.length / totalPassos * 100));
    const passo = nome => {
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      etapa = String(nome).slice(0, 200);
      ultimoClique = Date.now();
      return banco.atualizar(id, { passos, andamento: { pct: pct(), etapa, clique: '', em: agora() } }).catch(() => {});
    };
    const clique = nome => {
      if (segurarClique(nome, ultimoClique)) return;
      ultimoClique = Date.now();
      return banco.atualizar(id, { andamento: { pct: pct(), etapa, clique: String(nome).slice(0, 120), em: agora() } }).catch(() => {});
    };
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 0, etapa, clique: '', em: agora() } });
    const pasta = pastaVazia(pastaDoPedido(id));
    const arquivos = {};
    for (const rel of relatorios) {
      // o pedido cancelado no meio não segue para o próximo relatório
      const agoraP = await banco.ler(id);
      if (!agoraP || agoraP.status === 'cancelado') { log('Alterdata: cancelado no meio', id); return; }
      const rotulo = rel === 'razao' ? 'razão' : 'balancete';
      if (painel) painel.fazendo('alterdata', (rel === 'razao' ? 'Razão ' : 'Balancete ') + codigo + ' ' + comp + ' no Alterdata');
      log('Alterdata:', rotulo, codigo, p.competencia, id);
      const sub = pastaVazia(path.join(pasta, rel));
      const nome = (rel === 'razao' ? 'Razao ' : 'Balancete ') + codigo + ' ' + p.competencia + (rel === 'razao' ? '.csv' : roteiroDe(rel) === 'dinamico' ? '.xls' : '.xlsx');
      const destino = path.join(sub, nome);
      const r = await comPrazo(roteiroDe(rel), { codigo, inicio, fim, pasta: sub, destino }, nome => passo(rotulo + ': ' + nome), clique);
      if (!r.ok || !fs.existsSync(destino)) {
        arquivos[rel] = { status: 'erro', nome: '', tamanho: 0, partes: 0, erro: String(r.erro || 'o arquivo não apareceu').slice(0, 300) };
        log('Alterdata: erro', rotulo, codigo, p.competencia, arquivos[rel].erro);
        // estourou o prazo: o Contábil provavelmente travou; o próximo relatório deste pedido nem tenta
        if (r.prazo) {
          for (const resto of relatorios.slice(relatorios.indexOf(rel) + 1)) arquivos[resto] = { status: 'erro', nome: '', tamanho: 0, partes: 0, erro: 'não tentei: o ' + rotulo + ' travou antes' };
          break;
        }
        // alguém no servidor por acesso remoto, ou sem tela (19/11/2026): o próximo relatório também não clicaria; o pedido
        // inteiro volta para a fila com o mesmo motivo
        const cl = classeDoErro([arquivos[rel].erro]);
        if (cl === 'remoto' || cl === 'semTela') {
          for (const resto of relatorios.slice(relatorios.indexOf(rel) + 1)) arquivos[resto] = { status: 'erro', nome: '', tamanho: 0, partes: 0, erro: arquivos[rel].erro };
          break;
        }
        continue;
      }
      const buf = fs.readFileSync(destino);
      clique('subindo o ' + rotulo + ' para o nads');
      const g = await banco.gravarArquivo(id, rel, buf, nome, tipo);
      arquivos[rel] = { status: 'pronto', nome, tamanho: buf.length, partes: g.partes, erro: '' };
      await passo(rotulo + ' pronto');
    }
    const prontos = relatorios.filter(r => arquivos[r].status === 'pronto');
    const erros = relatorios.filter(r => arquivos[r].status === 'erro').map(r => (r === 'razao' ? 'razão' : 'balancete') + ': ' + arquivos[r].erro);
    // os números para dentro do nads (o balancete e o razão lidos, por conta), se o banco souber importar
    if (banco.importar && prontos.length) {
      await passo('lendo os números para o nads');
      for (const rel of prontos) {
        try {
          const resumo = await banco.importar(id, rel, path.join(pasta, rel, arquivos[rel].nome), p);
          if (resumo) arquivos[rel].importado = resumo;
        } catch (err) {
          arquivos[rel].importado = { erro: String(err.message).slice(0, 200) };
          log('Alterdata: não consegui ler os números do', rel, id, err.message);
        }
      }
    }
    const fimP = await banco.ler(id);
    if (fimP && fimP.status === 'cancelado') return;
    // tudo pronto e no banco: a cópia da pasta sai (com erro, fica para ver o que houve)
    const apagou = apagarPasta && prontos.length === relatorios.length;
    if (apagou) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (err) { log('Alterdata: não apaguei a pasta', pasta, err.message); } }
    const andamentoFim = { pct: 100, etapa: prontos.length ? 'pronto' : 'erro', clique: '', em: agora() };
    // sem nada pronto e por causa do ambiente (Contábil mudo, sem tela): conta a falha; pode voltar à fila, esperando
    const classe = prontos.length ? '' : classeDoErro(relatorios.map(r => arquivos[r].erro));
    if (prontos.length) deuCerto();
    const acao = classe ? aposFalhaDeAmbiente(classe, Number(p.esperas || 0)) : 'erro';
    if (acao === 'esperar') {
      await banco.atualizar(id, { status: 'pendente', onde: '', esperas: Number(p.esperas || 0) + 1, ...camposEspera(), arquivos, erro: '', fimEm: '' });
      deVolta(id);
      log('Alterdata: pedido de volta para a fila,', textoEspera(), id);
      return;
    }
    const semRotulo = erros.map(e => e.replace(/^(razão|balancete): /, ''));
    const msgErro = classe ? mensagemClara(classe, semRotulo, reabrirAgora ? 'O robô vai fechar e abrir o Contábil agora; peça de novo em uns 5 minutos.' : '') : erros.join(' · ').slice(0, 500);
    let final;
    if (tipo === 'balancete') {
      final = prontos.length ? { status: 'pronto', arquivoNome: arquivos.balancete.nome, arquivadoEm: apagou ? '' : path.join(pasta, 'balancete'), andamento: andamentoFim, fimEm: agora() }
        : { status: 'erro', erro: classe ? msgErro : arquivos.balancete.erro, andamento: andamentoFim, fimEm: agora() };
    } else {
      final = prontos.length
        ? { status: 'pronto', arquivos, erro: msgErro, arquivadoEm: apagou ? '' : pasta, andamento: andamentoFim, fimEm: agora() }
        : { status: 'erro', arquivos, erro: msgErro, andamento: andamentoFim, fimEm: agora() };
    }
    await banco.atualizar(id, final);
    if (tipo === 'mensal' && !emPausa()) await repassar(id, p, final);
    if (painel) {
      if (prontos.length) painel.atividade('alterdata', 'Gerou ' + prontos.map(r => (r === 'razao' ? 'o razão' : 'o balancete')).join(' e ') + ' ' + codigo + ' ' + comp + ' no Alterdata', p.criadoPor ? 'pedido de ' + p.criadoPor : '');
      // o "Refazer" da Central só onde nada saiu: com o balancete pronto e o razão com erro, o pedido fica 'pronto'
      if (erros.length) painel.erro('alterdata', 'Alterdata ' + codigo + ' ' + comp, erros.join(' · '), prontos.length ? {} : { pedido: id });
    }
    log('Alterdata: fim', id, codigo, p.competencia, prontos.join('+') || 'nada', erros.length ? '(' + erros.join(' · ') + ')' : '');
  }

  /**
   * A importação dos lançamentos no Contábil (06/11/2026, Vitor: "importar os lancamentos direto no alterdata"): o pedido
   * leva a planilha de 10 colunas (planilha, base64) e o nome do lote; o robô grava a planilha na pasta do pedido, roda o
   * roteiro (Importação financeira → empresa → novo lote → planilha → Importação Personalizada - Excel → Concluir) e
   * apaga a pasta. A mesma planilha da mesma empresa já importada não entra de novo (o duplo clique, o pedido repetido):
   * o pedido aponta para o que já importou (mesmoQue). A que falhou depois do Concluir, sem resposta do Alterdata, pode ter
   * entrado (podeTerImportado): a mesma planilha só vai de novo num pedido feito depois dela e com a pessoa dizendo que conferiu.
   */
  async function importar(id, p, codigo) {
    const erro = msg => banco.atualizar(id, { status: 'erro', erro: msg, fimEm: agora(), andamento: { pct: 100, etapa: 'erro', clique: '', em: agora() } });
    if (!Number.isInteger(codigo) || codigo <= 0) return erro('código da empresa inválido');
    const lote = String(p.lote || '').trim();
    if (!lote) return erro('sem o nome do lote');
    let buf = Buffer.from(String(p.planilha || ''), 'base64');
    // a planilha compactada (17/12/2026, as saídas sem cartão de 3 mil lançamentos passavam de 1 MiB do pedido): gzip no mesmo
    // campo, reconhecido pelos 2 primeiros bytes (1f 8b); o sha256 e o que o Alterdata importa são os da planilha de verdade
    if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
      try { buf = require('zlib').gunzipSync(buf); } catch (e) { return erro('não consegui abrir a planilha compactada: ' + String(e.message || e).slice(0, 120)); }
    }
    if (buf.length < 512) return erro('a planilha veio vazia');
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    if (banco.importadoIgual) {
      const igual = await banco.importadoIgual(id, codigo, sha256);
      if (igual && igual.duvidaEm !== undefined) {
        if (!CONFERIDO.test(String(p.origem || '')) || String(p.criadoEm || '') <= igual.duvidaEm) {
          log('Alterdata: a mesma planilha pode já ter entrado', id, '→', igual.id);
          await banco.atualizar(id, { sha256, podeTerImportado: true });
          return erro('esta mesma planilha pode já ter entrado (lote "' + (igual.lote || '') + '"); ' + CONFIRA_O_LOTE);
        }
      } else if (igual) {
        await banco.atualizar(id, { status: 'pronto', sha256, mesmoQue: igual.id, resultado: 'esta mesma planilha já foi importada nesta empresa (lote "' + (igual.lote || '') + '"); não importei de novo', inicioEm: agora(), fimEm: agora(), andamento: { pct: 100, etapa: 'pronto', clique: '', em: agora() } });
        log('Alterdata: importação igual', id, '→', igual.id);
        return;
      }
    }
    const total = PASSOS_DO_ROTEIRO.importar + 1;
    const passos = [];
    let etapa = 'começando';
    let ultimoClique = 0;
    const pct = () => Math.min(99, Math.round(passos.length / total * 100));
    const passo = nome => {
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      etapa = String(nome).slice(0, 200);
      ultimoClique = Date.now();
      return banco.atualizar(id, { passos, andamento: { pct: pct(), etapa, clique: '', em: agora() } }).catch(() => {});
    };
    const clique = nome => {
      if (segurarClique(nome, ultimoClique)) return;
      ultimoClique = Date.now();
      return banco.atualizar(id, { andamento: { pct: pct(), etapa, clique: String(nome).slice(0, 120), em: agora() } }).catch(() => {});
    };
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', sha256, inicioEm: agora(), passos: [], andamento: { pct: 0, etapa, clique: '', em: agora() } });
    const vaga = vagas.get(id);
    const passoDoRoteiro = nome => { if (vaga && PASSO_DO_CONCLUIR.test(nome)) vaga.concluiu = true; return passo(nome); };
    if (painel) painel.fazendo('alterdata', 'Importando lançamentos na ' + codigo + ' no Alterdata');
    log('Alterdata: importar', codigo, '"' + lote + '"', id);
    // os lotes da integração Online do Fiscal (18/12/2026, o Vitor: as notas da FITO que ficaram fora da integração "nos lotes
    // Online"): "Int. Online Fiscal - Emp: 00292 - Entradas - 10/2026". Só o já existente (o robô pesquisa e usa, nunca cria) e só
    // o da própria empresa: o Emp do nome tem de ser o código do pedido
    const loteOnline = lote.match(LOTE_ONLINE);
    if (loteOnline && Number(loteOnline[1]) !== codigo) return erro('o lote "' + lote + '" é da empresa ' + Number(loteOnline[1]) + ', não da ' + codigo);
    const pasta = pastaVazia(pastaDoPedido(id));
    const destino = path.join(pasta, 'lancamentos ' + codigo + '.xls');
    fs.writeFileSync(destino, buf);
    // o lote MOVIMENTO [ano] (04/12/2026, Vitor: "ao invés de jogar no IMPORTAÇÃO NADS, colocar no lote MOVIMENTO [ANO]"): o
    // ano que mais aparece nas datas da planilha (a coluna D); o roteiro só usa o lote já existente, nunca cria outro
    // os lotes da Vendas no cartão (04/12/2026, Vitor: "Cielo em CIELO 10/2026 e vendas sem cartão, SAIDAS/2026"): pedidos pelo nome
    // o lote do banco do mês (21/12/2026, Vitor: "ITAU MM/2026", "BANCO SANTANDER MM/2026"): só o já existente, o roteiro nunca cria
    // o CRED LIQUIDAÇÃO do ano (17/12/2026, o dono: o Creditor da FITO): lote que já existe no Alterdata; o robô só pesquisa e usa, nunca cria
    const loteDoPedido = /^(CIELO|REDE|GETNET|STONE|PAGBANK) \d{2}\/\d{4}$|^SAIDAS\/\d{4}$|^SAIDAS SEM CARTAO \d{2}\/\d{4}$|^BNB [A-Z]{3} A [A-Z]{3}$|^CRED LIQUIDA(Ç|C)(Ã|A)O \d{4}$|^SICOOB \d{2}\/\d{4}$|^(ITAU|SANTANDER|BANCO SANTANDER) \d{2}\/\d{4}$/.test(lote.toUpperCase()) ? lote.toUpperCase() : loteOnline ? lote : '';
    let r = await comPrazo('importar', { codigo, lote: loteDoPedido || loteDoAno(buf), destino }, passoDoRoteiro, clique);
    // o lote do banco do mês que não existe no Alterdata (21/12/2026, o Vitor: "se esse lote não existe, fica no MOVIMENTO"): o roteiro
    // para antes de importar ("não achei o lote"), e a fila manda de novo, uma vez, no MOVIMENTO do ano das datas da planilha
    let foiParaOMovimento = '';
    if (!r.ok && LOTE_DO_BANCO.test(loteDoPedido) && /não achei o lote/i.test(String(r.erro || ''))) {
      foiParaOMovimento = loteDoAno(buf);
      await passo('o lote "' + loteDoPedido + '" não existe: vai no ' + foiParaOMovimento);
      r = await comPrazo('importar', { codigo, lote: foiParaOMovimento, destino }, passoDoRoteiro, clique);
      if (Array.isArray(r.mensagens)) r.mensagens.unshift('o lote "' + loteDoPedido + '" não existe; importei no ' + foiParaOMovimento);
    }
    const msgs = Array.isArray(r.mensagens) ? r.mensagens.map(m => String(m).slice(0, 300)).slice(0, 10) : [];
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (err) { log('Alterdata: não apaguei a pasta', pasta, err.message); } }
    const duvida = podeTerImportado(r, passos);
    if (vaga) vaga.concluiu = r.ok || duvida;
    const andamentoFim = { pct: 100, etapa: r.ok ? 'pronto' : 'erro', clique: '', em: agora() };
    const oErro = duvida ? ('pode ter importado; ' + CONFIRA_O_LOTE + ' · ' + String(r.erro || '')).slice(0, 500) : String(r.erro || 'não deu').slice(0, 500);
    // cancelado no meio: a importação não para, então o que aconteceu fica escrito (a que entrou vira pronto, senão importariam de novo)
    const fimP = await banco.ler(id);
    if (fimP && fimP.status === 'cancelado') {
      if (!r.ok) {
        await banco.atualizar(id, { erro: oErro, ...(duvida ? { podeTerImportado: true } : {}), andamento: andamentoFim, fimEm: agora() });
        log('Alterdata: importação cancelada no meio', id, 'erro: ' + r.erro);
        return;
      }
      msgs.unshift('cancelado no meio, mas a importação já tinha terminado');
    }
    if (r.ok) deuCerto();
    // o que pode ter entrado não volta para a fila, mesmo que o erro seja do ambiente
    const classe = r.ok || duvida ? '' : classeDoErro([r.erro]);
    if (classe && aposFalhaDeAmbiente(classe, Number(p.esperas || 0)) === 'esperar') {
      await banco.atualizar(id, { status: 'pendente', onde: '', esperas: Number(p.esperas || 0) + 1, ...camposEspera(), erro: '', fimEm: '' });
      deVolta(id);
      log('Alterdata: importação de volta para a fila,', textoEspera(), id);
      return;
    }
    if (r.ok) {
      await banco.atualizar(id, { status: 'pronto', resultado: msgs.join(' · ') || 'importação concluída', empresaAlterdata: String(r.empresa || '').slice(0, 200), andamento: andamentoFim, fimEm: agora() });
      if (painel) painel.atividade('alterdata', 'Importou lançamentos na ' + codigo + ' (lote "' + (foiParaOMovimento || lote) + '") no Alterdata', p.criadoPor ? 'pedido de ' + p.criadoPor : '');
    } else {
      // o que o roteiro viu na tela (DIAG:) vai junto no pedido (02/12/2026: o layout que não trocava, sem pista de por quê)
      await banco.atualizar(id, { status: 'erro', ...(duvida ? { podeTerImportado: true } : {}), erro: classe ? mensagemClara(classe, [r.erro]) : oErro, resultado: msgs.join(' · '), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], andamento: andamentoFim, fimEm: agora() });
      if (painel) painel.erro('alterdata', 'Importação na ' + codigo, oErro);
    }
    log('Alterdata: fim da importação', id, codigo, r.ok ? 'ok' : 'erro: ' + r.erro);
  }

  /**
   * As notas do Alterdata Fiscal (16/11/2026, Vitor: "ensinar o robo do servidor a pegar entradas, saidas e tomados e
   * prestados"): o pedido leva o relatório (entradas, saidas, tomados, prestados), a empresa e o período (competencia até
   * ate, um mês ou o lote da Tarefa). O roteiro (alterdata_fiscal.py) filtra e exporta no Fiscal; a planilha sobe em pedaços
   * (partes/fiscal-nnn) e o resumo vai em arquivos.fiscal, como o razão do pedido mensal. O login do Fiscal que não deu
   * para tudo (fiscalSemLogin) até o robô reiniciar: nunca tenta de novo em laço, a conta pode ser bloqueada.
   */
  async function fiscal(id, p, codigo) {
    const andamentoFim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const erro = msg => banco.atualizar(id, { status: 'erro', erro: String(msg).slice(0, 500), fimEm: agora(), andamento: andamentoFim('erro') });
    const razaoConta = p.tipo === 'razaoConta';
    // o Balancete Dinâmico do período numa consulta só (17/11/2026, o caminho que o Vitor gravou)
    const dinamico = p.tipo === 'balanceteDinamico';
    // o Balancete (Livros e Relatórios) do período, com o Salvar da visualização (17/11/2026, o caminho que o Vitor gravou)
    const balancete = p.tipo === 'balancetePeriodo';
    const conta = String(p.conta || '').replace(/[^\d.]/g, '');
    const rel = balancete ? 'balancetePeriodo' : dinamico ? 'dinamicoPeriodo' : razaoConta ? 'razaoConta' : String(p.relatorio || '');
    if (dinamico || balancete ? false : razaoConta ? !conta : !RELATORIOS_FISCAIS[rel]) return erro(razaoConta ? 'sem a conta contábil' : 'relatório fiscal desconhecido: ' + rel);
    const rotuloRel = balancete ? 'Balancete' : dinamico ? 'Balancete dinamico' : razaoConta ? ROTULO_RAZAO_CONTA + ' ' + conta : RELATORIOS_FISCAIS[rel];
    const doContabil = razaoConta || dinamico || balancete;
    if (!Number.isInteger(codigo) || codigo <= 0) return erro('código da empresa inválido');
    const ate = p.ate || p.competencia;
    if (!competenciaValida(p.competencia) || !competenciaValida(ate) || ate < p.competencia) return erro('período inválido');
    // as regras do Vitor que valem para qualquer pedido que grava (só de 2026 em diante; a conta que ele mandou deixar quieta)
    const recusa = travaDoVitor(p, codigo);
    if (recusa) return erro(recusa);
    const [a0, m0] = p.competencia.split('-').map(Number), [a1, m1] = ate.split('-').map(Number);
    // o razão de uma conta vai até 10 anos (03/12/2026, o Vitor: as depreciações acumuladas da 237 de 2020 a 2026); o resto, 12 meses
    const maxMeses = razaoConta ? 120 : MAX_MESES_FISCAL;
    if ((a1 - a0) * 12 + (m1 - m0) + 1 > maxMeses) return erro('o período passa de ' + maxMeses + ' meses');
    if (!doContabil && fiscalSemLogin) return erro('o login do robô no Alterdata Fiscal não deu (' + fiscalSemLogin + '); entre no Fiscal do servidor e reinicie o robô');
    const total = PASSOS_DO_ROTEIRO.fiscal + 1;
    const passos = [];
    let etapa = 'começando';
    let ultimoClique = 0;
    const pct = () => Math.min(99, Math.round(passos.length / total * 100));
    const passo = nome => {
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      etapa = String(nome).slice(0, 200);
      ultimoClique = Date.now();
      return banco.atualizar(id, { passos, andamento: { pct: pct(), etapa, clique: '', em: agora() } }).catch(() => {});
    };
    const clique = nome => {
      if (segurarClique(nome, ultimoClique)) return;
      ultimoClique = Date.now();
      return banco.atualizar(id, { andamento: { pct: pct(), etapa, clique: String(nome).slice(0, 120), em: agora() } }).catch(() => {});
    };
    const [inicio] = periodo(p.competencia);
    // o razão vai até o último dia do mês seguinte (Vitor, 18/11/2026: "sempre se for puxar um razao, puxar ate o ultimo dia do
    // mes subsequente, que as vezes os pagamentos estao la"); se o mês seguinte não tiver movimento, de novo só até o pedido
    const [aA, mA] = ate.split('-').map(Number);
    const mesSeguinte = mA === 12 ? (aA + 1) + '-01' : aA + '-' + String(mA + 1).padStart(2, '0');
    const [, fimDoPedido] = periodo(ate);
    // o "só consultar" (02/12/2026, Vitor ensinando do zero): o período exato do pedido, preenche, Consultar e para com a tela aberta
    // a contrapartida em bloco (02/12/2026, o "Alterar contas em lote" do Vitor): consulta e troca a contrapartida de todas as linhas;
    // como o "só consultar", sem planilha e com a tela aberta no fim
    const contrapartida = razaoConta && typeof p.contrapartida === 'string' && /^[0-9]{1,10}$/.test(p.contrapartida) ? p.contrapartida : '';
    // o lançamento (03/12/2026, a correção da rescisão): por enquanto só "explorar" (abre o da primeira linha, descreve e fecha sem gravar)
    // e "editar" (troca a conta credora do lançamento da primeira linha, só se o valor e o crédito antigo baterem)
    const L = p.lancamento && typeof p.lancamento === 'object' ? p.lancamento : {};
    const contaOk = v => typeof v === 'string' && /^[0-9]{1,10}$/.test(v);
    const valorTotalOk = v => v === undefined || (typeof v === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(v));
    const centavos = v => Number(String(v).replace(/\./g, '').replace(',', ''));
    const abertaParaF7 = x => typeof x.status === 'string' && /^(n[aã]o conciliado|pendente)$/i.test(x.status.trim());
    // o F7 de uma linha sozinha (10/12/2026, o Vitor: "troca para conciliado", o pagamento de 19/06 da 21309 da 49): as outras linhas
    // do grupo vêm em "conciliadas", cada uma com o status do razão já conciliado; nenhum F7 nelas, só contam na soma, que tem de zerar
    const conciliadaNoRazao = x => typeof x.status === 'string' && /concilia/i.test(x.status) && !/n[aã]o|pendente/i.test(x.status);
    const conciliadas = Array.isArray(L.conciliadas) && L.conciliadas.length >= 1 && L.conciliadas.length <= 200
      && L.conciliadas.every(x => x && Object.keys(x).every(k => ['data', 'valor', 'lado', 'status'].includes(k)) && conciliadaNoRazao(x) && ['D', 'C'].includes(x.lado)
        && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor) && centavos(x.valor) > 0
        && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data)) ? L.conciliadas : null;
    const somaDe = xs => xs.reduce((t, x) => t + (x.lado === 'D' ? -1 : 1) * centavos(x.valor), 0);
    // o F7 de conta grande em partes (22/12/2026, a 429, a PREFEITURA 90508 com 3.700 linhas): cada pedido leva um pedaço do ano e diz
    // na "referencia" quanto o pedaço soma, em centavos ("parte -12345"). Quem pede garante que as partes juntas somam zero e confere
    // no razão no fim. Sem a referencia, a soma do pedido continua tendo de ser zero
    const parteF7 = L.acao === 'conciliar' && typeof L.referencia === 'string' && /^parte -?[1-9][0-9]{0,11}$/.test(L.referencia) ? Number(L.referencia.slice(6)) : 0;
    const lancamento = !razaoConta ? null
      : L.acao === 'explorarLote' && typeof L.lote === 'string' && /^[A-Za-z0-9 /]{1,40}$/.test(L.lote) ? { acao: L.acao, lote: L.lote }   // a pesquisa pela descrição (07/12/2026): só olha
      // o F7 linha a linha (09/12/2026, o Vitor: "pesquisa valor por valor, seleciona o lançamento, aperta F7"): até 80 linhas (eram 40 até 18/12/2026, menos pedidos), cada uma
      // com a data, o valor e o lado da conta consultada; os créditos e os débitos têm de fechar exatos
      // nenhum F7 numa linha já conciliada (09/12/2026, depois que o Vitor corrigiu à mão a 21309 da 49): cada linha vem com o status
      // do razão, e só "Não conciliado" ou "Pendente" passa
      : L.acao === 'conciliar' && Array.isArray(L.itens) && L.itens.length >= (conciliadas ? 1 : 2) && L.itens.length <= 80
        && (L.conciliadas === undefined || conciliadas)
        && L.itens.every(x => x && Object.keys(x).every(k => ['data', 'valor', 'lado', 'linha', 'pesquisa', 'status'].includes(k)) && abertaParaF7(x)
          && (x.pesquisa === undefined || (typeof x.pesquisa === 'string' && /^[A-Za-zÀ-ú0-9 .,'\/<>-]{1,60}$/.test(x.pesquisa))) && ['D', 'C'].includes(x.lado)
          && Number.isInteger(x.linha) && x.linha >= 1 && x.linha <= 12
          && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor) && centavos(x.valor) > 0
          && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data))
        && somaDe(L.itens) + (conciliadas ? somaDe(conciliadas) : 0) === 0
        ? { acao: 'conciliar', itens: L.itens.map(x => ({ data: x.data, valor: x.valor, lado: x.lado, linha: x.linha || 1, ...(x.pesquisa ? { pesquisa: x.pesquisa } : {}) })) }
      // refazer o F7 da conta (21/12/2026, a 429, o Vitor: "F7 estao pessimos, refaz todos"; "F7 tem que zerar em todos esses,
      // primeiramente, antes de toda e qualquer conferencia"): F7 em todas as linhas da consulta (o período inteiro, sem pesquisa) e
      // F6 (Não conciliado) só nas que ficam abertas. "todas" são as linhas do razão no período, com qualquer status; "abertas" são as
      // que ficam sem F7, cada uma como no F7 linha a linha. O que fica com F7 (todas menos abertas) tem de somar exatamente zero
      // (pelos campos que a regra do banco já aceita: acao 'conciliar' com historico 'refazerF7', "conciliadas" = todas, "itens" = abertas)
      : L.acao === 'conciliar' && L.historico === 'refazerF7' && !p.pesquisa && Array.isArray(L.conciliadas) && L.conciliadas.length >= 2 && L.conciliadas.length <= 1500
        && L.conciliadas.every(x => x && Object.keys(x).every(k => ['data', 'valor', 'lado', 'status'].includes(k)) && ['D', 'C'].includes(x.lado)
          && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor) && centavos(x.valor) > 0
          && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data))
        && Array.isArray(L.itens) && L.itens.length <= 120 && L.itens.length < L.conciliadas.length
        && L.itens.every(x => x && Object.keys(x).every(k => ['data', 'valor', 'lado', 'linha', 'pesquisa'].includes(k))
          && (x.pesquisa === undefined || (typeof x.pesquisa === 'string' && /^[A-Za-zÀ-ú0-9 .,'\/<>-]{1,60}$/.test(x.pesquisa))) && ['D', 'C'].includes(x.lado)
          && Number.isInteger(x.linha) && x.linha >= 1 && x.linha <= 12
          && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor) && centavos(x.valor) > 0
          && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data))
        && somaDe(L.conciliadas) - somaDe(L.itens) === parteF7
        ? { acao: 'refazerF7', abertas: L.itens.map(x => ({ data: x.data, valor: x.valor, lado: x.lado, linha: x.linha, ...(x.pesquisa ? { pesquisa: x.pesquisa } : {}) })) }
      // o F7 com a pesquisa (marca todas as linhas da consulta): os itens são todas as linhas que a consulta mostra, sem a "linha",
      // cada uma com o status do razão; uma já conciliada recusa o pedido inteiro, e a soma tem de fechar
      : L.acao === 'conciliar' && Array.isArray(L.itens) && L.itens.length >= 2 && L.itens.length <= 200
        && L.itens.every(x => x && Object.keys(x).every(k => ['data', 'valor', 'lado', 'status'].includes(k)) && abertaParaF7(x) && ['D', 'C'].includes(x.lado)
          && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor) && centavos(x.valor) > 0
          && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data))
        && L.itens.reduce((t, x) => t + (x.lado === 'D' ? -1 : 1) * centavos(x.valor), 0) === parteF7
        ? { acao: 'conciliar' }
      : ['explorar', 'explorarInserir', 'explorarLote'].includes(L.acao) && L.itens === undefined ? { acao: L.acao }
        : L.acao === 'editar' && contaOk(L.credito) && (contaOk(L.creditoAntes) || L.creditoAntes === '') && typeof L.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(L.valor)
          ? { acao: 'editar', credito: L.credito, creditoAntes: L.creditoAntes, valor: L.valor }
          // o "editar" com itens (08/12/2026, Vitor, na 66: "alterando as datas dos lançamentos para a do banco"): troca só a data, até 10
          // por pedido, no mesmo mês; cada um com a data de hoje no razão, a nova, o valor, as contas (uma é a consultada) e o nome no
          // histórico (a pesquisa). Usa o "editar" que a regra do banco já aceita
          : L.acao === 'editar' && L.credito === undefined && Array.isArray(L.itens) && L.itens.length >= 1 && L.itens.length <= 10 && ate === p.competencia && !p.pesquisa
            && (L.simular === undefined || typeof L.simular === 'boolean')
            && L.itens.every(x => x && contaOk(x.debito) && contaOk(x.credito) && [x.debito, x.credito].includes(conta) && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor)
              && [x.data, x.dataNova].every(d => typeof d === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(d) && d.slice(6) + '-' + d.slice(3, 5) === ate) && x.data !== x.dataNova
              && typeof x.pesquisa === 'string' && /^[A-Za-zÀ-ú0-9 .,'-]{5,60}$/.test(x.pesquisa) && /[A-Za-z]{3}/.test(x.pesquisa))
            ? { acao: 'editarData', simular: L.simular === true, itens: L.itens.map(x => ({ data: x.data, dataNova: x.dataNova, valor: x.valor, debito: x.debito, credito: x.credito, pesquisa: x.pesquisa })) }
          // o "editar" com itens sem dataNova (23/12/2026, a 429, o Vitor: "faz essa alteração lançamento por lançamento"): troca uma conta
          // em até 20 lançamentos do banco, um por um, na mesma consulta. Cada item traz a data, o valor, a conta de hoje e a nova, de um
          // lado só; o banco (a conta consultada) nunca muda, e o nome da conta nova é obrigatório (contrapartidaNome)
          : L.acao === 'editar' && L.credito === undefined && L.debito === undefined && Array.isArray(L.itens) && L.itens.length >= 1 && L.itens.length <= 20 && ate === p.competencia && !p.pesquisa
            && typeof p.contrapartidaNome === 'string' && /^[A-Za-zÀ-ú ]{3,40}$/.test(p.contrapartidaNome)
            && L.itens.every(x => x && Object.keys(x).every(k => ['data', 'valor', 'debito', 'debitoAntes', 'credito', 'creditoAntes', 'pesquisa'].includes(k))
              && (x.debito === undefined) !== (x.credito === undefined) && (x.debito === undefined) === (x.debitoAntes === undefined) && (x.credito === undefined) === (x.creditoAntes === undefined)
              && [x.debito || x.credito, x.debitoAntes || x.creditoAntes].every(c => contaOk(c) && c !== conta) && (x.debito || x.credito) !== (x.debitoAntes || x.creditoAntes)
              && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor)
              && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data) && x.data.slice(6) + '-' + x.data.slice(3, 5) === ate
              && (x.pesquisa === undefined || (typeof x.pesquisa === 'string' && /^[A-Za-zÀ-ú0-9 .,'\/-]{3,60}$/.test(x.pesquisa))))
            ? { acao: 'trocarVarios', itens: L.itens.map(x => ({ ...x })) }
          // e "inserir" (03/12/2026: um lançamento novo no lote MOVIMENTO [ano] já existente, desde 04/12/2026: a data, o valor, as contas e o histórico)
          // e "editarValor" (03/12/2026: o pagamento da rescisão pelo caixa vira o líquido do TRCT; a trava do nome exige "caixa")
          : L.acao === 'editarValor' && contaOk(L.debito) && contaOk(L.credito) && [L.valor, L.valorNovo].every(v => typeof v === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(v))
            && valorTotalOk(L.valorTotal)
            ? { acao: 'editarValor', valor: L.valor, valorNovo: L.valorNovo, debito: L.debito, credito: L.credito, ...(L.valorTotal ? { valorTotal: L.valorTotal } : {}) }
          // o "dividirPartida" (09/12/2026, o Vitor: "duplo clique no lançamento e altere"; a 49, o DARF de 374,25 com PIS e COFINS juntos):
          // vem como "editarDebito" com itens (a regra do banco já aceita): o valor é o total do lançamento, o debitoAntes a devedora de
          // hoje e os itens as devedoras novas (2 a 8), uma delas a debitoAntes; a soma dos itens é o total. O banco (a conta) não muda
          : L.acao === 'editarDebito' && L.debito === undefined && Array.isArray(L.itens) && L.itens.length >= 2 && L.itens.length <= 8
            && contaOk(L.debitoAntes) && L.debitoAntes !== conta && typeof L.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(L.valor)
            && typeof L.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(L.data)
            && L.itens.every(x => x && Object.keys(x).every(k => k === 'debito' || k === 'valor') && contaOk(x.debito) && x.debito !== conta
              && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor) && centavos(x.valor) > 0)
            && L.itens.filter(x => x.debito === L.debitoAntes).length === 1 && new Set(L.itens.map(x => x.debito)).size === L.itens.length
            && L.itens.reduce((t, x) => t + centavos(x.valor), 0) === centavos(L.valor)
            ? { acao: 'dividirPartida', valor: L.valor, debitoAntes: L.debitoAntes, credito: conta, data: L.data, itens: L.itens.map(x => ({ debito: x.debito, valor: x.valor })) }
          // e "editarDebito" (03/12/2026: o pagamento do banco lançado com a devedora errada; o banco, a credora, nunca muda)
          : L.acao === 'editarDebito' && contaOk(L.debito) && contaOk(L.debitoAntes) && typeof L.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(L.valor)
            && (L.historicoCodigo === undefined || (typeof L.historicoCodigo === 'string' && /^[0-9]{1,6}$/.test(L.historicoCodigo)))
            && (L.referencia === undefined || (typeof L.referencia === 'string' && /^[A-Za-zÀ-ú0-9 .,<>\/()-]{1,60}$/.test(L.referencia)))
            && (L.data === undefined || (typeof L.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(L.data)))
            && (L.historico === undefined || (typeof L.historico === 'string' && /^[A-Za-zÀ-ú0-9 .,<>\/()º°-]{3,200}$/.test(L.historico)))
            // o Documento (03/12/2026, o ICMS antecipação: "no documento colocar o número do DAE")
            && (L.documento === undefined || (typeof L.documento === 'string' && /^[A-Za-z0-9 .\/-]{1,30}$/.test(L.documento)))
            // o lançamento múltiplo (09/12/2026, a 66: o PIX de 5.928,18 com a partida de 154,20 no 10101): o valor é o da partida e o
            // valorTotal, o do lançamento (o que a linha do banco mostra e a pesquisa procura); só a partida troca
            && valorTotalOk(L.valorTotal)
            // o simular (14/12/2026, o primeiro histórico numa partida de múltiplo): faz e confere tudo, a foto, e fecha sem gravar
            && (L.simular === undefined || typeof L.simular === 'boolean')
            ? { acao: 'editarDebito', valor: L.valor, debito: L.debito, debitoAntes: L.debitoAntes, historicoCodigo: L.historicoCodigo || '', referencia: L.referencia || '', historico: L.historico || '', data: L.data || '', documento: L.documento || '', ...(L.valorTotal ? { valorTotal: L.valorTotal } : {}), ...(L.simular === true ? { simular: true } : {}) }
          // e "excluir" (04/12/2026: os pagamentos de energia da 237 em dobro pelo Caixa): data, valor, débito e crédito conferidos
          // no lançamento antes; com simular, responde Não à pergunta e devolve a foto
          : L.acao === 'excluir' && contaOk(L.debito) && contaOk(L.credito) && typeof L.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(L.valor)
            && typeof L.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(L.data) && (L.simular === undefined || typeof L.simular === 'boolean')
            ? { acao: 'excluir', valor: L.valor, debito: L.debito, credito: L.credito, data: L.data, simular: L.simular === true }
          // e "excluirVarios" (04/12/2026: as 249 vendas da 237 em dobro no Caixa): até 20 por pedido, cada um com data, valor, débito,
          // crédito e a pesquisa (o número-documento da nota)
          : L.acao === 'excluirVarios' && Array.isArray(L.itens) && L.itens.length >= 1 && L.itens.length <= 20
            && L.itens.every(x => x && contaOk(x.debito) && contaOk(x.credito) && typeof x.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(x.valor)
              && typeof x.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(x.data)
              && (x.pesquisa === undefined || (typeof x.pesquisa === 'string' && /^[A-Za-z0-9 .,'-]{1,60}$/.test(x.pesquisa))))
            ? { acao: 'excluirVarios', itens: L.itens.map(x => ({ data: x.data, valor: x.valor, debito: x.debito, credito: x.credito, pesquisa: x.pesquisa || '' })) }
          // o "excluirVarios" sem itens e com a quantidade no valor (08/12/2026, Vitor, na 49: "deleta tudo e importa apenas um"): todos os
          // lançamentos da conta em UM mês, de uma vez; simule antes e confira a quantidade na foto. Com pesquisa, não vale
          // (17/12/2026, a 429: os 120 lançamentos do cheque especial do Santander importados errados, 2 min cada um pelo "itens"):
          // com a pesquisa (o histórico, 12 caracteres ou mais) o período pode passar de um mês, e a grade só mostra o que a pesquisa
          // acha; quem pede simula antes e confere "Registros: 1/N" na foto
          : L.acao === 'excluirVarios' && L.itens === undefined && typeof L.valor === 'string' && /^[1-9][0-9]{0,2}$/.test(L.valor)
            && ((ate === p.competencia && !p.pesquisa) || (typeof p.pesquisa === 'string' && p.pesquisa.length >= 12 && L.simular !== undefined))
            && (L.simular === undefined || typeof L.simular === 'boolean')
            ? { acao: 'excluirTodos', registros: Number(L.valor), simular: L.simular === true }
          // o bloco com o histórico (17/12/2026, a 429): vem como acao 'editar' só com historicoCodigo (a regra do banco já aceita),
          // junto da contrapartida; marca "alterar histórico" na Alteração em bloco e põe o código
          : L.acao === 'editar' && L.valor === undefined && L.debito === undefined && L.credito === undefined && contrapartida && typeof L.historicoCodigo === 'string' && /^[0-9]{1,6}$/.test(L.historicoCodigo)
            && (L.simular === undefined || typeof L.simular === 'boolean')
            ? { acao: 'bloco', historicoCodigo: L.historicoCodigo, simular: L.simular === true }
          : L.acao === 'inserir' && contaOk(L.debito) && contaOk(L.credito) && typeof L.valor === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(L.valor)
            && typeof L.data === 'string' && /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/.test(L.data) && typeof L.historico === 'string' && /^[A-Za-zÀ-ú0-9 .,<>\/()º°-]{3,200}$/.test(L.historico)
            && (L.lote === undefined || (typeof L.lote === 'string' && /^[A-Za-zÀ-ú0-9 -]{1,40}$/.test(L.lote)))
            ? { acao: 'inserir', data: L.data, valor: L.valor, debito: L.debito, credito: L.credito, historico: L.historico, lote: L.lote || '' } : null;
    // o lançamento que não passou na conferência (um F7 com linha já conciliada, por exemplo) recusa o pedido, em vez de virar só o razão
    if (razaoConta && p.lancamento && !lancamento) {
      return erro(L.acao === 'conciliar' ? 'F7 recusado: alguma linha já está conciliada, sem o status do razão ou não fecha' : 'pedido inválido (lançamento)');
    }
    const soConsultar = razaoConta && (p.soConsultar === true || !!contrapartida || !!lancamento);
    // a pesquisa na Localização avançada (02/12/2026, a rescisão: o nome do funcionário)
    // a competência do histórico ("<03/2026>", "ref. 03/2026") também (09/12/2026: o F7 nos zerados isola o grupo por ela)
    const pesquisa = razaoConta && typeof p.pesquisa === 'string' && /^[A-Za-zÀ-ú0-9 .,'\/<>-]{1,60}$/.test(p.pesquisa) ? p.pesquisa : '';
    const nomeTem = (contrapartida || lancamento) && typeof p.contrapartidaNome === 'string' && /^[A-Za-zÀ-ú ]{1,40}$/.test(p.contrapartidaNome) ? p.contrapartidaNome : '';
    const fim = razaoConta && !soConsultar ? periodo(mesSeguinte)[1] : fimDoPedido;
    const lote = ate !== p.competencia ? p.competencia + ' a ' + ate : p.competencia;
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 0, etapa, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', rotuloRel + ' ' + codigo + ' ' + lote + (doContabil ? ' no Alterdata Contábil' : ' no Alterdata Fiscal'));
    log('Alterdata: Fiscal', rel, codigo, lote, id);
    const pasta = pastaVazia(pastaDoPedido(id));
    // o número da empresa na frente (17/11/2026, Vitor: "ele coloca o numero da empresa e o nome do arquivo")
    const nomeBase = codigo + ' ' + rotuloRel + ' ' + lote;
    const destino = path.join(pasta, nomeBase + '.xls');
    // a Consulta fica aberta entre razões seguidos da mesma empresa (22/12/2026, o Vitor: "ele tá indo e voltando demais"; em dois dias
    // o robô fechou e reabriu a Consulta 92 vezes, 14 s cada): se o próximo da fila é outro razaoConta desta empresa, o roteiro não
    // fecha a tela no fim (o "manter" do conferir rescisões) e o seguinte continua dali, trocando só o que mudou
    // 30/12/2026, a 389: com a tela que ficou aberta de um razão, o Salvar do razão seguinte não grava o arquivo e o robô perde 2 min
    // até tentar de novo; reabrir a Consulta custa 14 s. Desligado até achar por quê
    const manter = MANTER_ENTRE_RAZOES && razaoConta && !soConsultar && await proximoNaMesmaConsulta(codigo);
    let r = await comPrazo(balancete ? 'balancetePeriodo' : dinamico ? 'dinamicoPeriodo' : razaoConta ? 'razaoConta' : 'fiscal', { relatorio: rel, codigo, conta, inicio, fim, destino, soConsultar, contrapartida, nomeTem, pesquisa, lancamento, ...(manter ? { manter: true } : {}) }, passo, clique, id);
    // o F7 linha a linha conferido no razão (21/12/2026, a RENATA da 429: o robô disse "F7 em 39 de 39" e "3 de 3", e uma linha ficou
    // aberta nas duas vezes; o Vitor: "Corrige o F7"): a grade não se lê, então exporta o razão, olha a Status conciliação de cada
    // linha pedida, dá F7 de novo só nas que ficaram abertas (uma vez) e só então diz quantas conciliaram
    if (r.ok && !r.cancelado && lancamento && lancamento.acao === 'conciliar' && lancamento.itens) {
      r = { ...r, ...(await conferirF7({ id, rel, codigo, conta, inicio, fim, pasta, nomeBase, lancamento, passo, clique })) };
    }
    if (soConsultar) {
      // nada de planilha nem de limpar a tela: a consulta fica aberta para o próximo passo do Vitor
      try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ }
      if (r.ok) await banco.atualizar(id, { status: 'pronto', erro: '', resultado: (lancamento && lancamento.acao === 'trocarVarios' ? 'conta trocada em ' + (r.trocados ?? '?') + ' de ' + lancamento.itens.length + (Array.isArray(r.falhas) && r.falhas.length ? ' (não foram: ' + r.falhas.slice(0, 10).join(' | ').slice(0, 400) + ')' : '') + ', consulta de ' : lancamento && lancamento.acao === 'editarData' ? (lancamento.simular ? 'simulei (nada gravado) ' : 'data trocada em ') + (r.datas ?? '?') + ' de ' + lancamento.itens.length + (Array.isArray(r.falhas) && r.falhas.length ? ' (não foram: ' + r.falhas.slice(0, 10).join(' | ').slice(0, 400) + ')' : '') + ', consulta de ' : lancamento && lancamento.acao === 'excluirTodos' ? 'mandei excluir os ' + r.excluidos + ' lançamentos (confira consultando de novo), consulta de ' : lancamento && lancamento.acao === 'excluirVarios' ? 'excluídos ' + (r.excluidos ?? '?') + ' de ' + lancamento.itens.length + (Array.isArray(r.falhas) && r.falhas.length ? ' (não foram: ' + r.falhas.slice(0, 5).join(' | ').slice(0, 400) + ')' : '') + ', consulta de ' : lancamento && lancamento.acao === 'excluir' ? 'excluído o lançamento de ' + lancamento.data + ' de ' + lancamento.valor + ' (D ' + lancamento.debito + ' / C ' + lancamento.credito + '), consulta de ' : lancamento && lancamento.acao === 'editarDebito' ? (r.simulado ? 'simulei (nada gravado) ' : '') + 'lançamento de ' + lancamento.valor + ': débito ' + lancamento.debitoAntes + ' → ' + lancamento.debito + (r.nomeConta ? ' (' + String(r.nomeConta).slice(0, 60) + ')' : '') + ', o banco ficou; consulta de ' : lancamento && lancamento.acao === 'refazerF7' ? 'F7 refeito: F7 em todas e F6 em ' + (r.abertas ?? '?') + ' de ' + lancamento.abertas.length + ' abertas' + (Array.isArray(r.falhas) && r.falhas.length ? ' (não foram: ' + r.falhas.slice(0, 10).join(' | ').slice(0, 400) + ')' : '') + ', consulta de ' : lancamento && lancamento.acao === 'conciliar' && lancamento.itens ? 'F7 em ' + (r.conciliados ?? '?') + ' de ' + lancamento.itens.length + ' linhas' + (Array.isArray(r.falhas) && r.falhas.length ? ' (não foram: ' + r.falhas.slice(0, 10).join(' | ').slice(0, 400) + ')' : '') + ', consulta de ' : lancamento && lancamento.acao === 'conciliar' ? 'conciliado (F7) ' + (pesquisa ? '"' + pesquisa + '" ' : '') + 'em ' : lancamento && lancamento.acao === 'dividirPartida' ? 'lançamento de ' + lancamento.valor + ' dividido: ' + lancamento.itens.map(x => 'D ' + x.debito + ' ' + x.valor).join(' + ') + ' / C ' + lancamento.credito + ', consulta de ' : lancamento && lancamento.acao === 'editarValor' ? 'pagamento de ' + lancamento.valor + ' → ' + lancamento.valorNovo + ' (C ' + lancamento.credito + (r.nomeConta ? ' ' + String(r.nomeConta).slice(0, 60) : '') + '), consulta de ' : lancamento && lancamento.acao === 'inserir' ? 'lançamento novo ' + lancamento.data + ' de ' + lancamento.valor + ': D ' + lancamento.debito + ' / C ' + lancamento.credito + (r.lote ? ' (' + String(r.lote).slice(0, 80) + ')' : '') + ', consulta de ' : lancamento && lancamento.acao === 'editar' ? 'lançamento de ' + lancamento.valor + ': crédito ' + lancamento.creditoAntes + ' → ' + lancamento.credito + (r.nomeConta ? ' (' + String(r.nomeConta).slice(0, 80) + ')' : '') + ' em ' : contrapartida ? 'contrapartida trocada para ' + contrapartida + (r.nomeConta ? ' (' + String(r.nomeConta).slice(0, 80) + ')' : '') + ' em ' : 'consultado ' + (pesquisa ? '"' + pesquisa + '" ' : '')) + inicio + ' a ' + fim + '; a tela ficou aberta', andamento: andamentoFim('pronto'), fimEm: agora() });
      else {
        // a foto da tela quando parou (03/12/2026: a "Informação" do Contábil não se lê pelo texto; a foto fica no PC e vem junto)
        const arquivos = await fotoDoErro(id, r.erro);
        await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'não deu').slice(0, 500), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], arquivos, andamento: andamentoFim('erro'), fimEm: agora() });
      }
      log('Alterdata: só consultar', codigo, conta, inicio, fim, r.ok ? 'ok' : 'erro: ' + r.erro, id);
      return;
    }
    // deu errado (07/12/2026, Vitor: "ao bugar, tenta outros caminhos"): fecha o que ficou aberto, abre a tela do zero e tenta mais uma
    // vez, o razão já começando por outro jeito de preencher. Aqui só há consulta (o que grava volta no soConsultar, acima)
    if (podeTentarDeNovo(r)) {
      passo('não deu: limpo a tela e tento por outro caminho');
      log('Alterdata: segunda tentativa', rel, codigo, conta, id, String(r.erro).slice(0, 160));
      const antes = Array.isArray(r.diag) ? r.diag.slice(0, 12) : [];
      if (limparTela) { try { await limparTela(programasDosOutros(id)); } catch (_) { /* segue */ } }
      r = await comPrazo(balancete ? 'balancetePeriodo' : dinamico ? 'dinamicoPeriodo' : razaoConta ? 'razaoConta' : 'fiscal', { relatorio: rel, codigo, conta, inicio, fim, destino, pesquisa, caminho: 2 }, passo, clique, id);
      r.diag = ['1ª tentativa:', ...antes, '2ª tentativa:', ...(Array.isArray(r.diag) ? r.diag : [])].slice(0, 40);
    }
    if (razaoConta && fim !== fimDoPedido && !r.ok && !r.cancelado && r.semMovimento) {
      log('Alterdata: o mês seguinte não tem movimento; o razão de novo até', fimDoPedido, id);
      if (limparTela) { try { await limparTela(programasDosOutros(id)); } catch (_) { /* segue */ } }
      r = await comPrazo('razaoConta', { relatorio: rel, codigo, conta, inicio, fim: fimDoPedido, destino }, passo, clique, id);
    }
    // o razão que sai sem nenhum lançamento (03/12/2026: o 16702 da 237 veio vazio logo depois da importação, e o mesmo pedido de
    // novo trouxe as 48 linhas): consulta e exporta mais uma vez; vazio de novo, vai com o aviso, para ninguém achar que não tem
    if (razaoConta && r.ok && !r.cancelado) {
      const arq1 = [r.arquivo, destino].find(x => x && fs.existsSync(x));
      if (arq1 && linhasDoRazao(arq1) === 0) {
        passo('o razão veio sem nenhum lançamento: consulto e exporto de novo');
        log('Alterdata: razão vazio, de novo', codigo, conta, id);
        try { fs.rmSync(arq1, { force: true }); } catch (_) { /* segue */ }
        if (limparTela) { try { await limparTela(programasDosOutros(id)); } catch (_) { /* segue */ } }
        r = await comPrazo('razaoConta', { relatorio: rel, codigo, conta, inicio, fim, destino }, passo, clique, id);
        const arq2 = r.ok ? [r.arquivo, destino].find(x => x && fs.existsSync(x)) : '';
        if (arq2 && linhasDoRazao(arq2) === 0) { r.vazio = true; passo('o razão veio vazio duas vezes'); }
      }
    }
    const fimP = await banco.ler(id);
    if (r.cancelado || (fimP && fimP.status === 'cancelado')) {
      // volta o Alterdata ao ponto de antes (fecha o que o roteiro abriu) e apaga a pasta do pedido
      if (limparTela) { try { await limparTela(programasDosOutros(id)); } catch (err) { log('Alterdata: não limpei a tela depois de cancelar', err.message); } }
      try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ }
      await banco.atualizar(id, { andamento: { pct: 0, etapa: 'cancelado', clique: '', em: agora() } }).catch(() => {});
      log('Alterdata: cancelado no meio', id);
      return;
    }
    const arquivo = r.ok ? [r.arquivo, destino].find(x => x && fs.existsSync(x)) : '';
    // alguém no servidor por acesso remoto ou sem tela (19/11/2026): o pedido volta para a fila e espera, como o mensal
    const classe = arquivo ? '' : classeDoErro([r.erro]);
    // deu errado: o Alterdata volta ao ponto de antes (17/11/2026: a consulta e o aviso que ficavam abertos travavam o próximo);
    // com alguém usando a tela, nada é fechado debaixo da pessoa
    if (!arquivo && !r.semMovimento && limparTela && classe !== 'remoto' && !/não mexi/.test(String(r.erro || ''))) { try { await limparTela(programasDosOutros(id)); } catch (err) { log('Alterdata: não limpei a tela depois do erro', err.message); } }
    if ((classe === 'remoto' || classe === 'semTela') && aposFalhaDeAmbiente(classe, Number(p.esperas || 0)) === 'esperar') {
      try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ }
      await banco.atualizar(id, { status: p.status === 'pendentePc' ? 'pendentePc' : 'pendente', onde: '', esperas: Number(p.esperas || 0) + 1, ...camposEspera(), erro: '', fimEm: '' });
      deVolta(id);
      log('Alterdata: pedido de volta para a fila,', textoEspera(), id);
      return;
    }
    if (!arquivo) {
      if (r.login) fiscalSemLogin = String(r.erro || 'recusado').slice(0, 200);
      const msg = (classe === 'remoto' ? mensagemClara(classe, [r.erro]) : String(r.erro || 'a planilha não apareceu')).slice(0, 500);
      await banco.atualizar(id, { status: 'erro', erro: msg, semMovimento: !!r.semMovimento, diag: Array.isArray(r.diag) ? r.diag : [], arquivos: { fiscal: { status: 'erro', nome: '', tamanho: 0, partes: 0, erro: msg.slice(0, 300) }, ...(razaoConta ? await fotoDoErro(id, r.erro) : {}) }, andamento: andamentoFim('erro'), fimEm: agora() });
      if (painel) painel.erro('alterdata', (doContabil ? 'Contábil ' : 'Fiscal ') + rotuloRel + ' ' + codigo + ' ' + lote, msg, { pedido: id });
      log('Alterdata: fim do Fiscal', id, 'erro:', msg);
      return;
    }
    const buf = fs.readFileSync(arquivo);
    const nome = nomeBase + path.extname(arquivo);
    clique('subindo a planilha para o nads');
    const g = await banco.gravarArquivo(id, 'fiscal', buf, nome, 'fiscal');
    // a cópia na pasta da máquina (17/11/2026, no PC do Vitor: Downloads\robo), além da que sobe para o nads
    if (copiarPara) {
      try { fs.mkdirSync(copiarPara, { recursive: true }); fs.writeFileSync(path.join(copiarPara, nome), buf); }
      catch (err) { log('Alterdata: não copiei a planilha para', copiarPara, err.message); }
    }
    deuCerto();
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (err) { log('Alterdata: não apaguei a pasta', pasta, err.message); } }
    await banco.atualizar(id, { status: 'pronto', erro: '', ...(r.vazio ? { aviso: 'o razão veio sem nenhum lançamento duas vezes (consultado e exportado de novo)' } : {}), diag: Array.isArray(r.diag) ? r.diag : [], arquivos: { fiscal: { status: 'pronto', nome, tamanho: buf.length, partes: g.partes, erro: '' } }, andamento: andamentoFim('pronto'), fimEm: agora() });
    if (painel) painel.atividade('alterdata', 'Puxou ' + rotuloRel.toLowerCase() + ' ' + codigo + ' ' + lote + (doContabil ? ' no Alterdata Contábil' : ' no Alterdata Fiscal'), p.criadoPor ? 'pedido de ' + p.criadoPor : '');
    log('Alterdata: fim do Fiscal', id, nome, buf.length, 'bytes');
  }

  /**
   * Os lançamentos de uma empresa do SCI (27/11/2026, Vitor: "pega o layout completo de lancamentos, e cria um botao chamado
   * vitor com o icone da sci"): o roteiro que ele ensinou (sci_extrair_lancamentos.py) exporta a "Impressão de campos da
   * consulta" da competência do SCI (MM/AAAA; 00 = o ano todo) e a planilha sobe em pedaços (partes/fiscal-nnn), como as do
   * Fiscal. Só no PC com o SCI aberto e logado; não mexe no Alterdata (nem limpa a tela dele, nem conta para reabrir o Contábil).
   */
  /** os lançamentos (sciLancamentos) ou o balancete (sciBalancete, 27/11/2026) do SCI: o mesmo caminho, outro roteiro */
  async function lancamentosDoSci(id, p, codigo, roteiro = 'sciLancamentos') {
    const oQue = roteiro === 'sciBalancete' ? 'Balancete' : 'Lançamentos';
    const andamentoFim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const erro = msg => banco.atualizar(id, { status: 'erro', erro: String(msg).slice(0, 500), fimEm: agora(), andamento: andamentoFim('erro') });
    if (!Number.isInteger(codigo) || codigo <= 0) return erro('código da empresa inválido');
    if (!competenciaDoSciValida(p.competencia)) return erro('competência do SCI inválida (MM/AAAA; 00 = o ano todo)');
    const total = PASSOS_DO_ROTEIRO[roteiro] + 1;
    const passos = [];
    let etapa = 'começando';
    const pct = () => Math.min(99, Math.round(passos.length / total * 100));
    const passo = nome => {
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      etapa = String(nome).slice(0, 200);
      return banco.atualizar(id, { passos, andamento: { pct: pct(), etapa, clique: '', em: agora() } }).catch(() => {});
    };
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 0, etapa, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', oQue + ' do SCI ' + codigo + ' ' + p.competencia);
    log('SCI: ' + oQue.toLowerCase(), codigo, p.competencia, id);
    const r = await comPrazo(roteiro, { codigo, competenciaSci: p.competencia }, passo, () => {}, id);
    const fimP = await banco.ler(id);
    if (r.cancelado || (fimP && fimP.status === 'cancelado')) {
      await banco.atualizar(id, { andamento: { pct: 0, etapa: 'cancelado', clique: '', em: agora() } }).catch(() => {});
      log('SCI: cancelado no meio', id);
      return;
    }
    const arquivo = r.ok && r.arquivo && fs.existsSync(r.arquivo) ? r.arquivo : '';
    if (!arquivo) {
      const msg = String(r.erro || 'a planilha não apareceu').slice(0, 500);
      await banco.atualizar(id, { status: 'erro', erro: msg, arquivos: { fiscal: { status: 'erro', nome: '', tamanho: 0, partes: 0, erro: msg.slice(0, 300) } }, andamento: andamentoFim('erro'), fimEm: agora() });
      if (painel) painel.erro('alterdata', oQue + ' do SCI ' + codigo + ' ' + p.competencia, msg, { pedido: id });
      log('SCI: fim (' + oQue.toLowerCase() + ')', id, 'erro:', msg);
      return;
    }
    const buf = fs.readFileSync(arquivo);
    const nome = path.basename(arquivo);
    const g = await banco.gravarArquivo(id, 'fiscal', buf, nome, 'fiscal');
    // a planilha fica também na pasta do SCI (Downloads\robo_sci_nads\<dia>\<empresa>\lancamentos), onde o roteiro a salvou
    await banco.atualizar(id, { status: 'pronto', erro: '', arquivos: { fiscal: { status: 'pronto', nome, tamanho: buf.length, partes: g.partes, erro: '' } }, andamento: andamentoFim('pronto'), fimEm: agora() });
    if (painel) painel.atividade('alterdata', 'Puxou ' + (roteiro === 'sciBalancete' ? 'o balancete' : 'os lançamentos') + ' do SCI ' + codigo + ' ' + p.competencia, p.criadoPor ? 'pedido de ' + p.criadoPor : '');
    log('SCI: fim (' + oQue.toLowerCase() + ')', id, nome, buf.length, 'bytes');
  }

  /**
   * Excluir no SCI (27/11/2026, o Vitor: um lançamento excluído no nads sai do SCI pela chave): com a chave, o roteiro filtra a coluna
   * Lote por ela e usa a lixeira verde (sem senha); sem a chave, filtra pelo lote e usa a vermelha, e a "Senha de segurança do
   * processo" a PESSOA digita no SCI (o roteiro espera até 5 min; nenhuma senha passa pelo robô nem pelo banco).
   */
  async function excluirNoSci(id, p, codigo) {
    const andamentoFim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const erro = msg => banco.atualizar(id, { status: 'erro', erro: String(msg).slice(0, 500), fimEm: agora(), andamento: andamentoFim('erro') });
    if (!Number.isInteger(codigo) || codigo <= 0) return erro('código da empresa inválido');
    const lote = String(p.lote || '');
    const chave = String(p.chave || '');
    const ano = String(p.ano || '');
    const invalida = exclusaoDoSciInvalida(codigo, lote, chave, ano);
    if (invalida) return erro(invalida);
    const alvo = (chave ? 'o lançamento ' + chave : 'o lote ' + lote) + (ano ? ' de ' + ano : '');
    const total = PASSOS_DO_ROTEIRO.sciExcluir + 1;
    const passos = [];
    let etapa = 'começando';
    const pct = () => Math.min(99, Math.round(passos.length / total * 100));
    const passo = nome => {
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      etapa = String(nome).slice(0, 200);
      return banco.atualizar(id, { passos, andamento: { pct: pct(), etapa, clique: '', em: agora() } }).catch(() => {});
    };
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 0, etapa, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'Excluir no SCI ' + codigo + ': ' + alvo);
    log('SCI: excluir', codigo, chave || lote, ano || 'todos os anos', id);
    const r = await comPrazo('sciExcluir', { codigo, lote, chave, ano }, passo, () => {}, id);
    const fimP = await banco.ler(id);
    if (r.cancelado || (fimP && fimP.status === 'cancelado')) {
      await banco.atualizar(id, { andamento: { pct: 0, etapa: 'cancelado', clique: '', em: agora() } }).catch(() => {});
      log('SCI: exclusão cancelada no meio', id);
      return;
    }
    if (!r.ok) {
      const msg = String(r.erro || 'o roteiro parou sem dizer').slice(0, 500);
      await banco.atualizar(id, { status: 'erro', erro: msg, andamento: andamentoFim('erro'), fimEm: agora() });
      if (painel) painel.erro('alterdata', 'Excluir no SCI ' + codigo + ': ' + alvo, msg, { pedido: id });
      log('SCI: fim da exclusão', id, 'erro:', msg);
      return;
    }
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: String(r.mensagem || '').slice(0, 300), andamento: andamentoFim('pronto'), fimEm: agora() });
    if (painel) painel.atividade('alterdata', 'Excluiu no SCI ' + codigo + ': ' + alvo, p.criadoPor ? 'pedido de ' + p.criadoPor : '');
    log('SCI: fim da exclusão', id, chave || lote);
  }

  /**
   * Importar no SCI (07/12/2026, Vitor: "pode fazer o botao de importar"): a planilha do minimum vem em base64 no pedido e entra pelo
   * gerador 14 (sci_importar_planilha.py). O id do pedido é a empresa + o ano + o lote: o mesmo lote nunca é pedido duas vezes.
   * Começou, vai até o fim: não se cancela no meio (o SCI gravando pela metade é pior), e o que aconteceu sempre fica escrito.
   */
  async function importarNoSci(id, p, codigo) {
    const andamentoFim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const erro = msg => banco.atualizar(id, { status: 'erro', erro: String(msg).slice(0, 500), comecou: false, fimEm: agora(), andamento: andamentoFim('erro') });
    if (!Number.isInteger(codigo) || codigo <= 0) return erro('código da empresa inválido');
    const lote = String(p.lote || '');
    const ano = String(p.ano || '');
    if (!/^M\d{6}$/.test(lote)) return erro('o lote "' + lote + '" não é um lote do minimum');
    if (!/^\d{4}$/.test(ano)) return erro('o ano "' + ano + '" não é AAAA');
    const nomeDaEmpresa = String(p.empresa || '').replace(/["\r\n]/g, ' ').trim();
    if (!nomeDaEmpresa) return erro('o pedido veio sem o nome da empresa');
    const buf = Buffer.from(String(p.planilha || ''), 'base64');
    // o .xlsx é um zip: começa com PK
    if (buf.length < 512 || buf[0] !== 0x50 || buf[1] !== 0x4b) return erro('a planilha veio vazia ou não é .xlsx');
    const total = PASSOS_DO_ROTEIRO.sciImportar + 1;
    const passos = [];
    let etapa = 'começando';
    // o ✔ clicado: daqui em diante o SCI pode ter gravado alguma coisa (o nads confere antes de importar de novo)
    let comecou = false;
    const pct = () => Math.min(99, Math.round(passos.length / total * 100));
    const passo = nome => {
      if (/^cliquei no ✔/.test(String(nome))) comecou = true;
      passos.push({ n: passos.length + 1, nome: String(nome).slice(0, 200), quando: agora() });
      etapa = String(nome).slice(0, 200);
      return banco.atualizar(id, { passos, andamento: { pct: pct(), etapa, clique: '', em: agora() } }).catch(() => {});
    };
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 0, etapa, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'Importar no SCI ' + codigo + ': o lote ' + lote);
    log('SCI: importar', codigo, lote, ano, id);
    const pasta = pastaVazia(pastaDoPedido(id));
    const destino = path.join(pasta, 'Lote ' + lote + ' - ' + codigo + '.xlsx');
    fs.writeFileSync(destino, buf);
    const r = await comPrazo('sciImportar', { codigo, destino, nomeDaEmpresa }, passo, () => {});
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (err) { log('SCI: não apaguei a pasta', pasta, err.message); } }
    if (!r.ok) {
      const msg = String(r.erro || 'o roteiro parou sem dizer').slice(0, 500);
      await banco.atualizar(id, { status: 'erro', erro: msg, comecou, andamento: andamentoFim('erro'), fimEm: agora() });
      if (painel) painel.erro('alterdata', 'Importar no SCI ' + codigo + ': o lote ' + lote, msg, { pedido: id });
      log('SCI: fim da importação', id, 'erro:', msg);
      return;
    }
    await banco.atualizar(id, { status: 'pronto', erro: '', comecou: true, resultado: String(r.mensagem || '').slice(0, 300), andamento: andamentoFim('pronto'), fimEm: agora() });
    if (painel) painel.atividade('alterdata', 'Importou no SCI ' + codigo + ': o lote ' + lote, p.criadoPor ? 'pedido de ' + p.criadoPor : '');
    log('SCI: fim da importação', id, lote);
  }

  /** A foto da tela que o roteiro tirou ao parar (o caminho vem no fim do erro): sobe junto com o pedido, em arquivos.foto. */
  /**
   * Confere o F7 linha a linha pelo razão exportado (21/12/2026): devolve { conciliados, falhas } com o que o razão mostra; uma
   * linha pedida que continua "Não conciliado" leva o F7 de novo (uma vez); se ainda ficar aberta, o pedido vira erro com as linhas.
   * Sem razão para conferir, fica o que o roteiro disse, com o aviso.
   */
  async function conferirF7(o) {
    const cr = require('./conferir-rescisao');
    const itens = o.lancamento.itens;
    let vez = 0;
    const lerRazao = async () => {
      vez++;
      const destino = path.join(o.pasta, o.nomeBase + ' conferir F7 ' + vez + '.xls');
      o.passo('confiro o F7 no razão exportado');
      const e = await comPrazo('razaoConta', { relatorio: o.rel, codigo: o.codigo, conta: o.conta, inicio: o.inicio, fim: o.fim, destino }, o.passo, o.clique, o.id);
      const arq = [e && e.arquivo, destino].find(x => x && fs.existsSync(x));
      if (!e || !e.ok || !arq) return null;
      try { return cr.lerRazao(cr.linhasDoArquivo(fs.readFileSync(arq))); } catch (_) { return null; }
    };
    const abertas = linhas => linhasAbertasDoF7(itens, linhas, cr);
    let linhas = await lerRazao();
    if (!linhas) return { falhas: ['não consegui exportar o razão para conferir o F7: confira a Status conciliação'] };
    let faltam = abertas(linhas);
    if (faltam.length) {
      o.passo('o razão mostra ' + faltam.length + ' linha(s) sem o F7: dou F7 de novo só nelas');
      log('Alterdata: F7 de novo em', faltam.length, 'linha(s)', o.codigo, o.conta, o.id);
      const r2 = await comPrazo('razaoConta', { relatorio: o.rel, codigo: o.codigo, conta: o.conta, inicio: o.inicio, fim: o.fim, destino: path.join(o.pasta, o.nomeBase + ' F7 de novo.xls'), soConsultar: true, lancamento: { acao: 'conciliar', itens: faltam } }, o.passo, o.clique, o.id);
      if (r2 && r2.cancelado) return { cancelado: true, ok: false, erro: 'cancelado' };
      linhas = await lerRazao();
      if (!linhas) return { falhas: ['dei F7 de novo em ' + faltam.length + ' linha(s), mas não consegui exportar o razão para conferir'] };
      faltam = abertas(linhas);
    }
    const conciliados = itens.length - faltam.length;
    o.passo('F7 conferido no razão: ' + conciliados + ' de ' + itens.length + ' em Conciliação manual');
    if (!faltam.length) return { conciliados, falhas: [] };
    const lista = faltam.map(x => x.data + ' ' + x.lado + ' ' + x.valor);
    return { ok: false, conciliados, falhas: lista, erro: 'F7 conferido no razão: ' + conciliados + ' de ' + itens.length + '; continuam sem conciliar: ' + lista.join(' | ').slice(0, 400) };
  }

  async function fotoDoErro(id, erro) {
    const m = String(erro || '').match(/foto ([A-Za-z]:\\[^)]+?\.png)/);
    if (!m || !fs.existsSync(m[1])) return {};
    try {
      const buf = fs.readFileSync(m[1]);
      const g = await banco.gravarArquivo(id, 'foto', buf, path.basename(m[1]), 'olhar');
      return { foto: { status: 'pronto', nome: path.basename(m[1]), tamanho: buf.length, partes: g.partes, erro: '' } };
    } catch (_) { return {}; }
  }

  /**
   * Olhar a tela (02/12/2026, Vitor ensinando a rotina contábil: "ja ta na tela aberta, pode olhar"): o roteiro só tira a foto
   * da tela e a árvore das janelas do Alterdata (alterdata_olhar.py), sem clicar. Os dois arquivos sobem em pedaços
   * (partes/foto-nnn e partes/arvore-nnn) e o resumo vai em arquivos.{foto, arvore}. Passa pela fila como os outros: nunca no
   * meio de um roteiro.
   */
  async function olhar(id, p) {
    const fim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    // programa 'reiniciar' (21/12/2026, Vitor: "reinicia o robo"): o robô sai com calma e o iniciar.cmd o liga de novo
    if (p.programa === 'reiniciar') {
      await banco.atualizar(id, { status: 'pronto', resultado: 'reiniciando o robô do PC', andamento: fim('pronto'), fimEm: agora() });
      log('Alterdata: reiniciar o robô (pedido)', id);
      try { require('./ocupado').pedirParada('pedido para reiniciar'); } catch (_) { /* segue */ }
      return;
    }
    // programa 'pdfDosDownloads' (31/12/2026): traz um PDF da pasta Downloads deste PC, pelo nome exato (vem em "empresa", que a
    // regra do banco já aceita); não mexe na tela
    if (p.programa === 'pdfDosDownloads') {
      const r = require('./alterdata-pdf-dos-downloads').pdfDosDownloads(p.empresa, path.join(require('os').homedir(), 'Downloads'));
      if (r.erro) return banco.atualizar(id, { status: 'erro', erro: r.erro, andamento: fim('erro'), fimEm: agora() });
      const g = await banco.gravarArquivo(id, 'foto', r.dados, r.nome, 'olhar');
      await banco.atualizar(id, { status: 'pronto', erro: '', arquivos: { foto: { status: 'pronto', nome: r.nome, tamanho: r.dados.length, partes: g.partes, erro: '' } }, andamento: fim('pronto'), fimEm: agora() });
      log('Alterdata: li um PDF dos Downloads', id);
      return;
    }
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'olhando a tela', clique: '', em: agora() } });
    log('Alterdata: olhar a tela', id);
    // programa 'deixarDigitado' (23/12/2026): o Contábil aberto com o login preenchido, sem entrar; a foto mostra como ficou
    let digitado = '';
    if (p.programa === 'deixarDigitado') {
      const d = await deixarDigitado().catch(e => ({ ok: false, erro: e.message }));
      digitado = !d.ok ? 'não digitei: ' + d.erro : d.jaEntrou ? 'o Contábil já estava aberto e logado' : 'digitei e não entrei · usuário ' + (d.usuarioCompleto ? 'completo' : 'NÃO conferiu') + ' · senha ' + (d.senhaCompleta ? 'completa' : 'NÃO conferiu');
    }
    const pasta = pastaVazia(pastaDoPedido(id));
    // programa 'teste' (07/12/2026, Vitor: "roda o robo por 10s sem fazer nada e para, so pra eu ver"): só conta 10 s, para ver a barra
    const teste = p.programa === 'teste';
    const r = await comPrazo('olhar', { pasta, modo: teste || ['ultimoErro', 'atalhos'].includes(p.programa) ? p.programa : '' }, () => {}, () => {}, id);
    if (r.cancelado || (teste && r.ok)) {
      if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
      const st = r.cancelado ? 'cancelado' : 'pronto';
      await banco.atualizar(id, { status: st, andamento: fim(st), fimEm: agora() });
      return;
    }
    const arquivos = {};
    for (const [rel, arq] of [['foto', r.foto], ['arvore', r.arvore]]) {
      if (!arq || !fs.existsSync(arq)) continue;
      const buf = fs.readFileSync(arq);
      const g = await banco.gravarArquivo(id, rel, buf, path.basename(arq), 'olhar');
      arquivos[rel] = { status: 'pronto', nome: path.basename(arq), tamanho: buf.length, partes: g.partes, erro: '' };
    }
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    if (!r.ok || !arquivos.arvore) {
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'a árvore da tela não saiu').slice(0, 500), arquivos, andamento: fim('erro'), fimEm: agora() });
      return;
    }
    await banco.atualizar(id, { status: 'pronto', erro: '', ...(digitado ? { resultado: digitado.slice(0, 200) } : {}), semFoto: String(r.semFoto || ''), arquivos, andamento: fim('pronto'), fimEm: agora() });
    log('Alterdata: olhei a tela', id, Object.keys(arquivos).join('+'));
  }

  /**
   * Abrir um programa do Alterdata pelo WPHD (02/12/2026, o caminho que o Vitor gravou): o DP, o Contábil ou o Fiscal; já aberto,
   * vai direto (alterdata_abrir.py). O WPHD fechado abre antes (23/12/2026); na tela de login, entra com a credencial do Windows,
   * uma tentativa. programa 'wphd': só abre o WPHD e entra. programa 'fechar': encerra o Contábil, o Fiscal, o DP e o WPHD, só
   * com nenhum outro pedido andando. programa 'contabil' com empresa 'reiniciar' (23/12/2026, "reinicia o contabil"): encerra só o
   * Contábil e abre de novo; o que estava aberto nele sem gravar se perde, então só quando o Vitor manda. Vem pela empresa porque a
   * regra do banco já aceita, e um robô sem este código só abre o Contábil que já está aberto.
   */
  async function abrirPrograma(id, p) {
    const programa = ['dp', 'contabil', 'fiscal', 'wphd', 'fechar'].includes(p.programa) ? p.programa : '';
    const fechar = programa === 'fechar';
    const reiniciar = programa === 'contabil' && p.empresa === 'reiniciar';
    const fim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    if (!programa) { await banco.atualizar(id, { status: 'erro', erro: 'programa desconhecido', andamento: fim('erro'), fimEm: agora() }); return; }
    if ((fechar || reiniciar) && [...vagas.keys()].some(v => v !== id)) { await banco.atualizar(id, { status: 'erro', erro: 'tem outro pedido andando no Alterdata: não fechei nada', andamento: fim('erro'), fimEm: agora() }); return; }
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: fechar ? 'fechando o Alterdata' : (reiniciar ? 'reiniciando o ' : 'abrindo o ') + programa, clique: '', em: agora() } });
    const passos = [];
    const r = await comPrazo('abrirPrograma', { programa: reiniciar ? 'reiniciar-contabil' : programa }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    // as janelas do programa como estavam (10/12/2026: o DP fora da tela depois da troca de resolução): título, posição, estado
    const janelas = Array.isArray(r.janelas) ? r.janelas.slice(0, 30).map(x => String(x).slice(0, 200)) : [];
    if (!r.ok) { await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'não abriu').slice(0, 500), janelas, passos, andamento: fim('erro'), fimEm: agora() }); return; }
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: (fechar ? ((r.fechados || []).length ? 'fechei: ' + r.fechados.join(', ') : 'já estava tudo fechado') : String(r.janela || 'aberto')).slice(0, 200), janelas, passos, andamento: fim('pronto'), fimEm: agora() });
    log('Alterdata: ' + (fechar ? 'fechei os programas (' + (r.fechados || []).join(', ') + ')' : 'abri o programa ' + programa), id);
  }

  /**
   * Os pagamentos da Receita (DAS, DARF) de uma empresa (03/12/2026, a rotina "puxar guia do DAS" que o Vitor ensinou): o Chrome
   * do robô entra com o certificado da Nilma, representa o CNPJ como procurador e lê Meus Pagamentos (receita-pagamentos.js). O
   * período de ARRECADAÇÃO é um mês depois da competência (o Vitor: "o Simples é pago um mês depois"): competencia 2026-09 a
   * ate 2026-10 lê de 01/10/2026 a 30/11/2026. A lista fica no pedido (pagamentos).
   */
  async function pagamentosReceita(id, p, codigo) {
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    // desligado (03/12/2026, Vitor: "esse robô de puxar DAS pode esquecer, não vai funcionar"): o login da Receita ficava em laço
    // no "não sou um robô" e segurava a fila do Contábil. Sai na hora, sem abrir o Chrome.
    if (!process.env.RECEITA_PAGAMENTOS_LIGADO) {
      await banco.atualizar(id, { status: 'erro', erro: 'o robô do DAS (pagamentos da Receita) está desligado', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const ok = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    const cnpj = require('./gerado/documento').limparDocumento(p.cnpj || '');
    if (!ok.test(p.competencia || '') || !ok.test(p.ate || '') || cnpj.length !== 14) {
      await banco.atualizar(id, { status: 'erro', erro: 'pedido inválido (período ou CNPJ)', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const seguinte = c => { const [a, m] = c.split('-').map(Number); return m === 12 ? (a + 1) + '-01' : a + '-' + String(m + 1).padStart(2, '0'); };
    const iso = br => br.split('/').reverse().join('-');
    const ini = iso(periodo(seguinte(p.competencia))[0]), fim = iso(periodo(seguinte(p.ate))[1]);
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'pagamentos da Receita ' + codigo, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'pagamentos da Receita ' + codigo);
    const passos = [];
    const passo = t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); };
    const { puxarPagamentos } = require('./receita-pagamentos');
    const r = await puxarPagamentos({ cnpj, ini, fim }, passo, log);
    if (!r.ok) {
      // a foto da janela do Chrome do robô quando o login não passa (03/12/2026: para ver o que ele vê)
      let arquivos = {};
      if (r.foto) {
        try { const g = await banco.gravarArquivo(id, 'foto', Buffer.from(r.foto), 'receita.png', 'olhar'); arquivos = { foto: { status: 'pronto', nome: 'receita.png', tamanho: r.foto.length, partes: g.partes, erro: '' } }; } catch (_) { /* segue */ }
      }
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'não deu').slice(0, 500), arquivos, passos, andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const das = r.pagamentos.filter(x => x.tipo === 'DAS' || x.codigo === '3333');
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: r.pagamentos.length + ' pagamento(s) com arrecadação de ' + ini.split('-').reverse().join('/') + ' a ' + fim.split('-').reverse().join('/') + ' (' + das.length + ' DAS)',
      pagamentos: r.pagamentos.slice(0, 400), passos, andamento: fimSt('pronto'), fimEm: agora() });
    log('Alterdata: pagamentos da Receita', codigo, r.pagamentos.length, id);
  }

  /**
   * Substituir contas pela Manutenção do Contábil (03/12/2026, o caminho que o Vitor gravou): a conta "de" vira a "para" em todo o
   * movimento do período (o ano inteiro lançado na conta errada). Não é o "alterar lançamento em lote" da Consulta de Movimentos.
   * simular=true preenche, confere e cancela sem concluir. contrapartidaNome: a trava do nome da conta "para".
   */
  // um lote do Contábil (16/12/2026, o Vitor ensinando): ver, renomear (e liberar) ou apagar; só o admin (a regra do banco)
  async function mexerNoLote(id, p, codigo) {
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const nomeOk = v => typeof v === 'string' && /^[A-Z0-9 /]{0,40}$/.test(v);
    if (!['ver', 'renomear', 'apagar'].includes(p.acao) || !/^[0-9]{1,6}$/.test(p.lote || '') || !Number.isInteger(codigo) || codigo <= 0
      || !nomeOk(p.nome || '') || !nomeOk(p.novoNome || '') || (p.acao === 'apagar' && !p.nome) || (p.acao === 'renomear' && !p.novoNome)) {
      await banco.atualizar(id, { status: 'erro', erro: 'pedido inválido (ação, empresa, lote ou nome)', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const oque = p.acao + ' o lote ' + p.lote + ' da ' + codigo;
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: oque, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', oque);
    const passos = [];
    const r = await comPrazo('lote', { codigo, acao: p.acao, lote: p.lote, nome: p.nome || '', novoNome: p.novoNome || '', liberar: p.liberar === true }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivos = {};
    for (const [i, arq] of (Array.isArray(r.fotos) ? r.fotos : []).slice(-6).entries()) {
      if (!arq || !fs.existsSync(arq)) continue;
      const buf = fs.readFileSync(arq), rel = 'foto' + (i || '');
      const g = await banco.gravarArquivo(id, rel, buf, path.basename(arq), 'olhar');
      arquivos[rel] = { status: 'pronto', nome: path.basename(arq), tamanho: buf.length, partes: g.partes, erro: '' };
    }
    const diag = Array.isArray(r.diag) ? r.diag.slice(-120) : [];
    await banco.atualizar(id, { status: r.ok ? 'pronto' : 'erro', erro: r.ok ? '' : String(r.erro || 'não deu').slice(0, 500), resultado: r.ok ? oque + ': feito' : '', diag, arquivos, passos, andamento: fimSt(r.ok ? 'pronto' : 'erro'), fimEm: agora() });
    log('Alterdata:', oque, r.ok ? 'ok' : r.erro, id);
  }

  async function substituirContas(id, p, codigo) {
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const ok = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    const conta = v => typeof v === 'string' && /^[0-9]{1,10}$/.test(v);
    if (!ok.test(p.competencia || '') || !ok.test(p.ate || '') || !conta(p.de) || !conta(p.para) || p.de === p.para) {
      await banco.atualizar(id, { status: 'erro', erro: 'pedido inválido (período, conta de ou conta para)', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const recusa = travaDoVitor(p, codigo);
    if (recusa) { await banco.atualizar(id, { status: 'erro', erro: recusa, andamento: fimSt('erro'), fimEm: agora() }); return; }
    const inicio = periodo(p.competencia)[0], fim = periodo(p.ate)[1];
    const nomeTem = typeof p.contrapartidaNome === 'string' && /^[A-Za-zÀ-ú ]{1,40}$/.test(p.contrapartidaNome) ? p.contrapartidaNome : '';
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'substituir ' + p.de + ' por ' + p.para, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'substituir contas ' + codigo + ': ' + p.de + ' → ' + p.para);
    const passos = [];
    const r = await comPrazo('substituirContas', { codigo, de: p.de, para: p.para, inicio, fim, nomeTem, simular: p.simular === true }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    if (!r.ok) {
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'não deu').slice(0, 500), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], passos, andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const txt = (r.simulado ? 'simulado (nada foi trocado): ' : 'substituída: ') + p.de + ' ' + String(r.nomeDe || '').slice(0, 60) + ' → ' + p.para + ' ' + String(r.nomePara || '').slice(0, 60) + ', ' + inicio + ' a ' + fim;
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: txt, log: String(r.log || '').slice(0, 3000), diag: Array.isArray(r.diag) ? r.diag.slice(0, 20) : [], passos, andamento: fimSt('pronto'), fimEm: agora() });
    log('Alterdata: substituir contas', codigo, p.de, '→', p.para, r.simulado ? '(simulado)' : '', id);
  }

  /**
   * As notas do Fiscal para o Contábil (07/12/2026, as duas rotinas que o Vitor gravou). acao 'importar': Exportar para o Contábil, com o
   * lote do nome pedido; 'desmarcar': Desmarcar Exportação. Nota importada fica marcada e não importa de novo: para reimportar, desmarca
   * primeiro. São sempre dois pedidos: o desmarcar não apaga o lote antigo no Contábil, e os dois juntos dobrariam as notas. Um tipo por
   * pedido (relatorio: entradas, saidas, prestados ou tomados); simular=true preenche, devolve a foto e cancela.
   */
  async function integracaoContabil(id, p, codigo) {
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const ok = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    const lote = p.acao === 'importar' && typeof p.lote === 'string' && /^[A-Z0-9][A-Z0-9 /]{2,39}$/.test(p.lote) ? p.lote : '';
    if (!['importar', 'desmarcar'].includes(p.acao) || !['entradas', 'saidas', 'prestados', 'tomados'].includes(p.relatorio) || !Number.isInteger(codigo) || codigo <= 0
      || !ok.test(p.competencia || '') || !ok.test(p.ate || '') || p.ate < p.competencia || (p.acao === 'importar' && !lote)) {
      await banco.atualizar(id, { status: 'erro', erro: 'pedido inválido (ação, notas, empresa, período ou nome do lote)', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const inicio = periodo(p.competencia)[0], fim = periodo(p.ate)[1];
    const oque = p.acao + ' ' + p.relatorio;
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: oque, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', oque + ' ' + codigo);
    const passos = [];
    const pasta = pastaVazia(pastaDoPedido(id));
    const r = await comPrazo('integracaoContabil', { acao: p.acao, relatorio: p.relatorio, codigo, inicio, fim, pasta, lote, simular: p.simular === true }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivos = {};
    for (const [rel, arq] of [['foto', r.foto], ['fotoEmpresa', r.fotoEmpresa]]) {
      if (!arq || !fs.existsSync(arq)) continue;
      const buf = fs.readFileSync(arq);
      const g = await banco.gravarArquivo(id, rel, buf, path.basename(arq), 'olhar');
      arquivos[rel] = { status: 'pronto', nome: path.basename(arq), tamanho: buf.length, partes: g.partes, erro: '' };
    }
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    const diag = Array.isArray(r.diag) ? r.diag.slice(-60) : [];
    if (!r.ok) {
      await banco.atualizar(id, { status: r.cancelado ? 'cancelado' : 'erro', erro: String(r.erro || 'não deu').slice(0, 500), diag, arquivos, passos, andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const txt = (r.simulado ? 'simulado (nada foi feito): ' : r.semMovimento ? 'sem movimento: ' : !r.leu ? 'terminou, mas não li o resultado (veja a foto): ' : 'terminou (veja o log): ') + oque + ' da ' + codigo + ', ' + inicio + ' a ' + fim + (lote ? ', lote ' + lote : '');
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: txt, semMovimento: r.semMovimento === true, log: String(r.log || r.naTela || '').slice(0, 3000), diag, arquivos, passos, andamento: fimSt('pronto'), fimEm: agora() });
    log('Alterdata:', txt, id);
  }

  /**
   * A distribuição de lucros no REINF do Fiscal (07/12/2026, a rotina que o Vitor gravou): de onde sai a provisão dos lucros. Só consulta:
   * o relatório do Movimento de pagamentos/créditos, uma planilha XLS por mês (até 12), em partes/relAAAAMM; a foto da tela em partes/fotoAAAAMM.
   */
  async function lucrosReinf(id, p, codigo) {
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const ok = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    if (!Number.isInteger(codigo) || codigo <= 0 || !ok.test(p.competencia || '') || !ok.test(p.ate || '') || p.ate < p.competencia) {
      await banco.atualizar(id, { status: 'erro', erro: 'pedido inválido (empresa ou período)', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'lucros no REINF', clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'lucros no REINF ' + codigo);
    const passos = [];
    const pasta = pastaVazia(pastaDoPedido(id));
    const r = await comPrazo('lucrosReinf', { codigo, de: p.competencia, ate: p.ate, pasta }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivos = {};
    const meses = (Array.isArray(r.meses) ? r.meses : []).filter(m => m && ok.test(m.mes || '')).slice(0, 12);
    for (const [rel, arq] of [['foto', r.foto], ...meses.flatMap(m => [['rel' + m.mes.replace('-', ''), m.arquivo], ['foto' + m.mes.replace('-', ''), m.foto]])]) {
      if (!arq || !fs.existsSync(arq)) continue;
      const buf = fs.readFileSync(arq);
      const g = await banco.gravarArquivo(id, rel, buf, path.basename(arq), 'olhar');
      arquivos[rel] = { status: 'pronto', nome: path.basename(arq), tamanho: buf.length, partes: g.partes, erro: '' };
    }
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    const diag = Array.isArray(r.diag) ? r.diag.slice(-60) : [];
    const avisos = meses.filter(m => m.aviso).map(m => m.mes + ': ' + String(m.aviso).slice(0, 120));
    if (!r.ok) {
      await banco.atualizar(id, { status: r.cancelado ? 'cancelado' : 'erro', erro: String(r.erro || 'não deu').slice(0, 500), diag, arquivos, passos, andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const txt = 'lucros no REINF da ' + codigo + ', ' + p.competencia + ' a ' + p.ate + ': ' + meses.filter(m => m.arquivo).length + ' relatório(s)' + (avisos.length ? '; ' + avisos.join('; ') : '');
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: txt.slice(0, 1500), diag, arquivos, passos, andamento: fimSt('pronto'), fimEm: agora() });
    log('Alterdata:', txt, id);
  }

  /**
   * O backup de um lote (17/12/2026, a rotina que o Vitor gravou): Exportar lançamentos (WCont), o ano todo, num .txt dentro de
   * Downloads\\robo\\Backup de lotes (a pasta de backup nunca é excluída nem limpa, e o arquivo nunca é sobrescrito: o nome leva a
   * data e a hora). O arquivo fica no PC (não sobe para o banco). Pedido: { tipo: 'backupLote', codigo, empresa, lote, ano?, ensaio? }.
   */
  async function backupLote(id, p, codigo) {
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const lote = typeof p.lote === 'string' ? p.lote.trim() : '';
    const ano = String(p.ano || (lote.match(/\/(\d{4})\b/) || [])[1] || new Date().getFullYear());
    if (!Number.isInteger(codigo) || codigo <= 0 || !/^[A-Za-z0-9][A-Za-z0-9 \/.-]{2,59}$/.test(lote) || !/^20\d{2}$/.test(ano)) {
      await banco.atualizar(id, { status: 'erro', erro: 'pedido inválido (empresa, lote ou ano)', andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const os = require('os');
    const pasta = path.join(process.env.ALTERDATA_PEDIDOS || path.join(os.homedir(), 'Downloads', 'robo'), 'Backup de lotes');
    try { fs.mkdirSync(pasta, { recursive: true }); } catch (e) {
      await banco.atualizar(id, { status: 'erro', erro: 'não criei a pasta de backup ' + pasta + ': ' + e.message, andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const d = new Date(), z = n => String(n).padStart(2, '0');
    const carimbo = d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
    const nome = (String(codigo) + ' ' + lote + ' ' + carimbo).replace(/[\\/:*?"<>|]/g, '-');
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'backup do lote', clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'backup do lote ' + codigo);
    const passos = [];
    const r = await comPrazo('backupLote', { codigo, lote, ano, pasta, nome, ensaio: p.ensaio === true }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const diag = Array.isArray(r.diag) ? r.diag.slice(-60) : [];
    if (!r.ok) {
      await banco.atualizar(id, { status: r.cancelado ? 'cancelado' : 'erro', erro: String(r.erro || 'não deu').slice(0, 500), diag, passos, andamento: fimSt('erro'), fimEm: agora() });
      return;
    }
    const txt = r.ensaio ? 'ensaio do backup do lote ' + lote + ' da ' + codigo + ' (tudo conferido, sem exportar)'
      : 'backup do lote ' + lote + ' da ' + codigo + ': ' + r.arquivo + ' (' + r.tamanho + ' bytes), período 01/01/' + ano + ' a 31/12/' + ano;
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: txt.slice(0, 1500), diag, passos, andamento: fimSt('pronto'), fimEm: agora() });
    log('Alterdata:', txt, id);
  }

  /**
   * A conferência da rescisão de ponta a ponta (03/12/2026, o Vitor: "eu mandei a requisição, ele já faz as coisas seguidas ... não
   * quero que você feche, abre de novo"): o TRCT do DP; para cada funcionário, a Rescisões a pagar exportada com o nome na pesquisa;
   * as verbas contra as linhas (conferir-rescisao.js); as correções das regras dele (o salário-família, o pagamento pelo caixa); a
   * conferência no fim; zerou, a conciliação (F7). A consulta fica aberta de um passo para o outro. O relatório fica no pedido.
   */
  async function conferirRescisao(id, p, codigo) {
    const cr = require('./conferir-rescisao');
    const fimSt = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const ok = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    if (!ok.test(p.competencia || '') || !ok.test(p.ate || '')) { await banco.atualizar(id, { status: 'erro', erro: 'período inválido', andamento: fimSt('erro'), fimEm: agora() }); return; }
    const contaOk = v => typeof v === 'string' && /^[0-9]{1,10}$/.test(v);
    const valorTotalOk = v => v === undefined || (typeof v === 'string' && /^[0-9.]{1,15},[0-9]{2}$/.test(v));
    const pc = p.contas && typeof p.contas === 'object' ? p.contas : {};
    const contas = { rescisoes: contaOk(pc.rescisoes) ? pc.rescisoes : '21303', salarios: contaOk(pc.salarios) ? pc.salarios : '21301', inss: contaOk(pc.inss) ? pc.inss : '21401' };
    const corrigir = p.corrigir !== false;
    const inicio = periodo(p.competencia)[0];
    const fimDoPedido = periodo(p.ate)[1];
    // até o fim do mês seguinte: o pagamento da rescisão costuma cair no mês seguinte
    const [aA, mA] = p.ate.split('-').map(Number);
    const fimComPagamento = periodo(mA === 12 ? (aA + 1) + '-01' : aA + '-' + String(mA + 1).padStart(2, '0'))[1];
    const passos = [];
    let pct = 5;
    const passo = t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos, andamento: { pct, etapa: String(t).slice(0, 120), clique: '', em: agora() } }); };
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct, etapa: 'TRCT ' + codigo, clique: '', em: agora() } });
    if (painel) painel.fazendo('alterdata', 'conferir rescisões ' + codigo);
    const pasta = pastaVazia(pastaDoPedido(id));
    const sair = async (status, campos) => {
      if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
      await banco.atualizar(id, { status, passos, andamento: fimSt(status), fimEm: agora(), ...campos });
      log('Alterdata: conferir rescisões', codigo, status, id);
    };

    // 1. o TRCT
    passo('DP: o TRCT de ' + inicio + ' a ' + fimDoPedido);
    const destinoTrct = path.join(pasta, 'TRCT ' + codigo + '.xls');
    const rt = await comPrazo('rescisaoDp', { codigo, inicio, fim: fimDoPedido, destino: destinoTrct }, passo, () => {}, id);
    if (rt.cancelado) return sair('cancelado', { erro: 'cancelado' });
    const arqTrct = rt.arquivo && fs.existsSync(rt.arquivo) ? rt.arquivo : destinoTrct;
    if (!rt.ok || !fs.existsSync(arqTrct)) return sair('erro', { erro: 'o TRCT não saiu: ' + String(rt.erro || '').slice(0, 400), diag: Array.isArray(rt.diag) ? rt.diag.slice(0, 40) : [] });
    if (!/\.xls$/i.test(arqTrct)) return sair('erro', { erro: 'o TRCT saiu em ' + path.extname(arqTrct) + ', não em planilha: não sei ler' });
    let funcs;
    try { funcs = cr.lerTrct(cr.linhasDoArquivo(fs.readFileSync(arqTrct))); } catch (e) { return sair('erro', { erro: 'não li o TRCT: ' + e.message }); }
    if (!funcs.length) return sair('pronto', { erro: '', resultado: 'nenhuma rescisão no TRCT de ' + inicio + ' a ' + fimDoPedido, relatorio: [] });
    passo('TRCT: ' + funcs.length + ' funcionário(s): ' + funcs.map(f => f.nome).join(', '));

    // um passo no Contábil: o razão da conta (exportado, ou só a tela com um lançamento/conciliação)
    let n = 0;
    const razao = async (conta, ini, fim, pesquisa, extra = {}) => {
      n += 1;
      const destino = path.join(pasta, 'razao ' + n + ' ' + conta + '.xls');
      let r = await comPrazo('razaoConta', { relatorio: 'razaoConta', codigo, conta, inicio: ini, fim, destino, soConsultar: !!extra.lancamento, pesquisa, manter: true, ...extra }, passo, () => {}, id);
      // o mês seguinte sem movimento: de novo só até o pedido
      if (!r.ok && r.semMovimento && fim !== fimDoPedido && !extra.lancamento) {
        fim = fimDoPedido;
        r = await comPrazo('razaoConta', { relatorio: 'razaoConta', codigo, conta, inicio: ini, fim, destino, pesquisa, manter: true }, passo, () => {}, id);
      }
      if (r.cancelado) throw Object.assign(new Error('cancelado'), { cancelado: true });
      if (!r.ok) throw new Error((extra.lancamento ? extra.lancamento.acao + ' na ' : 'o razão da ') + conta + ': ' + String(r.erro || 'não deu').slice(0, 300));
      if (extra.lancamento) return { r, fim };
      const arq = r.arquivo && fs.existsSync(r.arquivo) ? r.arquivo : destino;
      return { linhas: cr.lerRazao(cr.linhasDoArquivo(fs.readFileSync(arq))), fim };
    };
    const mesInteiro = x => { const ini = '01/' + String(x.m).padStart(2, '0') + '/' + x.a; return [ini, cr.ultimoDia(x)]; };

    const relatorio = [];
    for (const [k, f] of funcs.entries()) {
      pct = Math.round(10 + 85 * k / funcs.length);
      const item = { nome: f.nome, afastamento: cr.dataTexto(f.afastamento), liquido: f.liquido, verbas: f.verbas, correcoes: [], obs: [] };
      relatorio.push(item);
      try {
        // 2. a Rescisões a pagar do funcionário
        passo(f.nome + ': Rescisões a pagar (' + contas.rescisoes + ')');
        const r1 = await razao(contas.rescisoes, inicio, fimComPagamento, f.nome);
        const a = cr.analisar(f, r1.linhas);
        Object.assign(item, { faltando: a.faltando, bate: a.bate, aMais: a.aMais, pago: a.pago, saldoAntes: a.saldo, obs: a.obs });
        passo(f.nome + ': saldo ' + cr.brl(a.saldo) + (a.faltando.length ? '; faltando ' + a.faltando.map(v => v.codigo + ' ' + v.nome + ' ' + cr.brl(v.valor)).join(', ') : '; todas as verbas lançadas'));
        let saldo = a.saldo, linhas = r1.linhas;
        // 3. as correções das regras
        if (corrigir && a.correcoes.length) {
          for (const c of a.correcoes) {
            if (c.tipo === 'salarioFamilia') {
              const [ii, ff] = mesInteiro(f.afastamento);
              passo(f.nome + ': salário-família ' + cr.brl(c.valor) + ' faltando: a Salários a pagar (' + contas.salarios + ')');
              const r2 = await razao(contas.salarios, inicio, fimComPagamento, f.nome);
              const d = cr.decidirSalarioFamilia(f, c.valor, r2.linhas);
              if (d.acao === 'editar') {
                passo(f.nome + ': ' + d.porque + ' → troco a credora para ' + contas.rescisoes);
                await razao(contas.inss, ii, ff, f.nome, { nomeTem: 'rescis', lancamento: { acao: 'editar', valor: cr.campo(c.valor), credito: contas.rescisoes, creditoAntes: contas.salarios } });
              } else {
                passo(f.nome + ': ' + d.porque + ' → D ' + contas.inss + ' / C ' + contas.rescisoes + ' em ' + d.data);
                await razao(contas.rescisoes, ii, ff, f.nome, { nomeTem: 'rescis', lancamento: { acao: 'inserir', data: d.data, valor: cr.campo(c.valor), debito: contas.inss, credito: contas.rescisoes, historico: 'Pelo valor do salário família em rescisão <' + d.mes + '> ' + f.nome } });
              }
              item.correcoes.push({ tipo: 'salarioFamilia', acao: d.acao, valor: c.valor, data: d.data, porque: d.porque });
            } else if (c.tipo === 'pagamentoCaixa') {
              const [ii, ff] = mesInteiro(c.data);
              passo(f.nome + ': pagamento pelo caixa ' + cr.brl(c.de) + ' → o líquido do TRCT ' + cr.brl(c.para));
              await razao(contas.rescisoes, ii, ff, f.nome, { nomeTem: 'caixa', lancamento: { acao: 'editarValor', valor: cr.campo(c.de), valorNovo: cr.campo(c.para), debito: contas.rescisoes, credito: c.contrapartida } });
              item.correcoes.push({ tipo: 'pagamentoCaixa', de: c.de, para: c.para, data: cr.dataTexto(c.data) });
            }
          }
          // 4. a conferência depois das correções (a mesma consulta, o mesmo filtro)
          passo(f.nome + ': conferindo a Rescisões a pagar depois das correções');
          const r3 = await razao(contas.rescisoes, inicio, fimComPagamento, f.nome);
          linhas = r3.linhas;
          saldo = cr.soma(linhas);
          const a2 = cr.analisar(f, linhas);
          Object.assign(item, { faltando: a2.faltando, aMais: a2.aMais, pago: a2.pago });
        } else if (a.correcoes.length) {
          item.obs.push('correções não feitas (pedido só para conferir): ' + a.correcoes.map(c => c.tipo).join(', '));
        }
        item.saldo = saldo;
        // 5. zerou: a conciliação manual (F7) das linhas dele
        if (cr.centavos(saldo) === 0) {
          const jaConciliado = linhas.length && linhas.every(l => /conciliacao manual/.test(cr.norm(l.status)));
          if (jaConciliado) passo(f.nome + ': zerou e já estava conciliado');
          else {
            passo(f.nome + ': zerou: conciliação (F7)');
            await razao(contas.rescisoes, inicio, fimComPagamento, f.nome, { lancamento: { acao: 'conciliar' } });
          }
          item.conciliado = true;
        } else {
          item.conciliado = false;
          item.obs.push('não zera: ' + cr.brl(saldo) + (item.aMais && item.aMais.length ? '; linhas sem verba no TRCT: ' + item.aMais.map(l => cr.brl(l.valor) + ' ' + l.historico.slice(0, 60)).join(' | ') : ''));
        }
        passo(f.nome + ': ' + (item.conciliado ? 'zerado e conciliado' : 'não zera (' + cr.brl(saldo) + ')'));
      } catch (e) {
        if (e.cancelado) return sair('cancelado', { erro: 'cancelado', relatorio });
        item.erro = String(e.message).slice(0, 400);
        passo(f.nome + ': parou: ' + item.erro);
      }
    }
    const zerados = relatorio.filter(x => x.conciliado).length;
    const resumo = relatorio.map(x => x.nome + ': ' + (x.erro ? 'parou (' + x.erro.slice(0, 120) + ')' : x.conciliado ? 'zerado e conciliado' + (x.correcoes.length ? ' (' + x.correcoes.length + ' correção(ões))' : '') : 'não zera ' + cr.brl(x.saldo))).join('; ');
    return sair(relatorio.some(x => x.erro) ? 'erro' : 'pronto', { erro: relatorio.some(x => x.erro) ? resumo.slice(0, 500) : '', resultado: (zerados + '/' + relatorio.length + ' zerado(s). ' + resumo).slice(0, 900), relatorio: JSON.parse(JSON.stringify(relatorio)) });
  }

  /** O TRCT da rescisão do DP em planilha (02/12/2026): a empresa e o período (competencia até ate); a planilha volta em partes/rescisao-nnn. */
  async function rescisaoDp(id, p, codigo) {
    const fim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const ok = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    if (!ok.test(p.competencia || '') || !ok.test(p.ate || '')) { await banco.atualizar(id, { status: 'erro', erro: 'período inválido', andamento: fim('erro'), fimEm: agora() }); return; }
    const inicio = periodo(p.competencia)[0];
    const fimP = periodo(p.ate)[1];
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'TRCT ' + codigo, clique: '', em: agora() } });
    const pasta = pastaVazia(pastaDoPedido(id));
    const destino = path.join(pasta, 'TRCT ' + codigo + ' ' + p.competencia + ' a ' + p.ate + '.xls');
    const passos = [];
    const r = await comPrazo('rescisaoDp', { codigo, inicio, fim: fimP, destino }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivo = r.arquivo && fs.existsSync(r.arquivo) ? r.arquivo : destino;   // o roteiro pode trocar a extensão (o PDF)
    if (!r.ok || !fs.existsSync(arquivo)) {
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'a planilha não saiu').slice(0, 500), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], passos, andamento: fim('erro'), fimEm: agora() });
      return;
    }
    const buf = fs.readFileSync(arquivo);
    const g = await banco.gravarArquivo(id, 'rescisao', buf, path.basename(arquivo), 'rescisao');
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: 'TRCT ' + inicio + ' a ' + fimP + ': ' + (r.funcionarios || []).length + ' linha(s) na grade', funcionarios: (r.funcionarios || []).slice(0, 30), formato: String(r.formato || '').slice(0, 60), arquivos: { rescisao: { status: 'pronto', nome: path.basename(arquivo), tamanho: buf.length, partes: g.partes, erro: '' } }, passos, andamento: fim('pronto'), fimEm: agora() });
    log('Alterdata: TRCT', codigo, inicio, fimP, id);
  }

  /** A Conferência INSS por Funcionário do DP em planilha (10/12/2026, a gravação do Vitor): a empresa e a competência; a planilha volta
   * em partes/inss-nnn. Só gera o relatório: não grava nada no DP. */
  async function inssFuncionarioDp(id, p, codigo) {
    const fim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(p.competencia || '') || (p.ate && p.ate !== p.competencia)) { await banco.atualizar(id, { status: 'erro', erro: 'competência inválida (um mês só)', andamento: fim('erro'), fimEm: agora() }); return; }
    const mesAno = p.competencia.slice(5, 7) + p.competencia.slice(0, 4);
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'INSS por funcionário ' + codigo, clique: '', em: agora() } });
    const pasta = pastaVazia(pastaDoPedido(id));
    const destino = path.join(pasta, 'INSS por funcionario ' + codigo + ' ' + p.competencia + '.xlsx');
    const passos = [];
    const r = await comPrazo('inssFuncionarioDp', { codigo, mesAno, destino }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivo = r.arquivo && fs.existsSync(r.arquivo) ? r.arquivo : destino;   // o roteiro pode trocar a extensão (xls)
    if (!r.ok || !fs.existsSync(arquivo)) {
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'a planilha não saiu').slice(0, 500), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], passos, andamento: fim('erro'), fimEm: agora() });
      return;
    }
    const buf = fs.readFileSync(arquivo);
    const g = await banco.gravarArquivo(id, 'inss', buf, path.basename(arquivo), 'inss');
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: 'INSS por funcionário de ' + mesAno.slice(0, 2) + '/' + mesAno.slice(2), formato: String(r.formato || '').slice(0, 60), arquivos: { inss: { status: 'pronto', nome: path.basename(arquivo), tamanho: buf.length, partes: g.partes, erro: '' } }, passos, andamento: fim('pronto'), fimEm: agora() });
    log('Alterdata: INSS por funcionário', codigo, p.competencia, id);
  }

  /** Os recibos de férias do DP em planilha (10/12/2026, o "PUXAR RELATORIO DE FERIAS" que o Vitor gravou): a empresa e o período
   * (as férias iniciadas nele, de todos os funcionários, os demitidos também); a planilha volta em partes/ferias-nnn. Só gera o
   * relatório: não grava nada no DP. */
  async function feriasDp(id, p, codigo) {
    const fim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    const mes = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
    if (!mes.test(p.competencia || '') || !mes.test(p.ate || p.competencia) || (p.ate || p.competencia) < p.competencia) { await banco.atualizar(id, { status: 'erro', erro: 'período inválido', andamento: fim('erro'), fimEm: agora() }); return; }
    const ate = p.ate || p.competencia;
    const ultimo = new Date(Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7), 0)).getUTCDate();
    const inicio = '01' + p.competencia.slice(5, 7) + p.competencia.slice(0, 4);
    const fimP = String(ultimo).padStart(2, '0') + ate.slice(5, 7) + ate.slice(0, 4);
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'férias ' + codigo, clique: '', em: agora() } });
    const pasta = pastaVazia(pastaDoPedido(id));
    const destino = path.join(pasta, 'Ferias ' + codigo + ' ' + p.competencia + ' a ' + ate + '.xlsx');
    const passos = [];
    const r = await comPrazo('feriasDp', { codigo, inicio, fim: fimP, destino }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivo = r.arquivo && fs.existsSync(r.arquivo) ? r.arquivo : destino;   // o roteiro pode trocar a extensão (xls)
    if (!r.ok || !fs.existsSync(arquivo)) {
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'a planilha não saiu').slice(0, 500), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], passos, andamento: fim('erro'), fimEm: agora() });
      return;
    }
    const buf = fs.readFileSync(arquivo);
    const g = await banco.gravarArquivo(id, 'ferias', buf, path.basename(arquivo), 'ferias');
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: 'férias iniciadas de ' + inicio.slice(0, 2) + '/' + inicio.slice(2, 4) + '/' + inicio.slice(4) + ' a ' + fimP.slice(0, 2) + '/' + fimP.slice(2, 4) + '/' + fimP.slice(4), formato: String(r.formato || '').slice(0, 60), arquivos: { ferias: { status: 'pronto', nome: path.basename(arquivo), tamanho: buf.length, partes: g.partes, erro: '' } }, passos, andamento: fim('pronto'), fimEm: agora() });
    log('Alterdata: férias', codigo, p.competencia, ate, id);
  }

  // a folha de pagamento do DP de um mês (10/12/2026, o "PUXAR FOLHA DE PAGAMENTO DO DP" do Vitor): todos os funcionários; o nads lê
  async function folhaDp(id, p, codigo) {
    const fim = st => ({ pct: 100, etapa: st, clique: '', em: agora() });
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(p.competencia || '')) { await banco.atualizar(id, { status: 'erro', erro: 'competência inválida', andamento: fim('erro'), fimEm: agora() }); return; }
    if (!Number.isInteger(codigo) || codigo <= 0) { await banco.atualizar(id, { status: 'erro', erro: 'código da empresa inválido', andamento: fim('erro'), fimEm: agora() }); return; }
    const inicio = '01' + p.competencia.slice(5, 7) + p.competencia.slice(0, 4);
    await banco.atualizar(id, { status: 'trabalhando', esperandoContabil: '', inicioEm: agora(), passos: [], andamento: { pct: 10, etapa: 'folha ' + codigo + ' ' + p.competencia, clique: '', em: agora() } });
    const pasta = pastaVazia(pastaDoPedido(id));
    // 17/12/2026: com o "ate" depois da competência, a Folha Geral do período, só sócios (o pró-labore)
    const geral = /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(p.ate || '') && p.ate > p.competencia;
    const ate = geral ? p.ate.slice(5, 7) + p.ate.slice(0, 4) : '';
    const destino = path.join(pasta, (geral ? 'Folha geral socios ' + codigo + ' ' + p.competencia + ' a ' + p.ate : 'Folha ' + codigo + ' ' + p.competencia) + '.xls');
    const passos = [];
    const r = await comPrazo('folhaDp', { codigo, inicio, destino, ate }, t => { passos.push({ n: passos.length + 1, nome: String(t).slice(0, 200), quando: agora() }); void banco.atualizar(id, { passos }); }, () => {}, id);
    const arquivo = r.arquivo && fs.existsSync(r.arquivo) ? r.arquivo : destino;
    if (!r.ok || !fs.existsSync(arquivo)) {
      await banco.atualizar(id, { status: 'erro', erro: String(r.erro || 'a planilha não saiu').slice(0, 500), diag: Array.isArray(r.diag) ? r.diag.slice(0, 40) : [], passos, andamento: fim('erro'), fimEm: agora() });
      return;
    }
    const buf = fs.readFileSync(arquivo);
    const g = await banco.gravarArquivo(id, 'folha', buf, path.basename(arquivo), 'folha');
    if (apagarPasta) { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) { /* segue */ } }
    await banco.atualizar(id, { status: 'pronto', erro: '', resultado: (geral ? 'folha geral (' + (r.socios ? 'só sócios' : 'sem achar a opção de sócios') + ') de ' + p.competencia + ' a ' + p.ate : 'folha de ' + p.competencia.slice(5, 7) + '/' + p.competencia.slice(0, 4)), formato: String(r.formato || '').slice(0, 60), arquivos: { folha: { status: 'pronto', nome: path.basename(arquivo), tamanho: buf.length, partes: g.partes, erro: '' } }, passos, andamento: fim('pronto'), fimEm: agora() });
    log('Alterdata: folha', codigo, p.competencia, id);
  }

  return {
    chegou,
    saiu,
    naFrente,
    /** depois da pausa da Central dos robôs: a fila volta a andar */
    retomar: () => { setImmediate(proximo); },
    /** quantos esperam (sem o que está com o robô) */
    tamanho: () => fila.length,
    /** os ids que esperam, na ordem em que vão rodar (o teste e o log usam) */
    emOrdem: () => [...fila],
    /** o pedido que está com o robô agora (null = nenhum) */
    atual: () => atual,
    pausada: () => emPausa(),
    /** dá para parar no meio o que está rodando? (a importação não: pode já ter gravado) */
    podeParar: () => paradores.size > 0,
    /** para agora o que está em andamento, como o Cancelar do nads, sem esperar a próxima leitura do banco */
    async pararAtual() {
      const alvos = [...paradores];
      for (const [id, parar] of alvos) {
        await banco.atualizar(id, { status: 'cancelado', erro: 'parado no PC', fimEm: agora() }).catch(() => {});
        if (paradores.get(id) === parar) parar();
      }
      return alvos.length > 0;
    },
    /** se um pedido está com o robô agora (o diagnóstico da tela espera) */
    ocupado: () => ocupado || vagas.size > 0,
    /** resolve quando a fila esvazia e nada está rodando (o teste usa) */
    ocioso: () => (!ocupado && !vagas.size && (!fila.length || emPausa()) ? Promise.resolve() : new Promise(r => esperando.push(r))),
  };
}

/** De uma lista de pedidos da empresa, o que já importou esta planilha; sem ele, o último que pode ter importado (duvidaEm). */
function igualJaImportado(lista, id, sha256) {
  const iguais = lista.filter(o => o.id !== id && o.tipo === 'importar' && o.sha256 === sha256);
  const feito = iguais.find(o => ['pronto', 'trabalhando'].includes(o.status));
  if (feito) return { id: feito.id, lote: feito.lote || '' };
  const [duvida] = iguais.filter(o => o.podeTerImportado === true).sort((a, b) => String(b.fimEm || '').localeCompare(String(a.fimEm || '')));
  return duvida ? { id: duvida.id, lote: duvida.lote || '', duvidaEm: String(duvida.fimEm || '') } : null;
}

module.exports = { criarFilaAlterdata, segurarClique, aoReligar, igualJaImportado, linhasAbertasDoF7, cabeJunto, exclusaoDoSciInvalida, periodo, pastaVazia, classeDoErro, mensagemClara, RELATORIOS_FISCAIS };
