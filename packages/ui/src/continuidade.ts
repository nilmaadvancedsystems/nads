// Continuar de onde parou depois de atualizar (Vitor, 02/10/2026: "quando clicar em atualizar, não sai da tela e não perde
// nada do que digitou ou fez; não resete nada"). Ao atualizar, cada página (a de cima e as ferramentas das etapas, que são
// do mesmo endereço) guarda os campos em que a pessoa mexeu — texto, número, data, seleção — e a rolagem, no
// sessionStorage da aba, pelo endereço dela. Ao voltar (o mesmo endereço), põe tudo de volta assim que os campos aparecem
// (o React recebe como se a pessoa tivesse digitado). Senha e arquivo não são guardados.
// 30/12/2026: muita tela grava na hora em que o campo muda, e a volta gravava sozinha (nas Compras Forestry, a lista voltava
// em outro filtro e a conta de uma nota ia para outra). Por isso:
// - caixinha e bolinha nunca são clicadas: não dá para saber se é um filtro ou uma chave que grava na hora;
// - o campo é achado pelo nome dele (id, name ou rótulo), nunca pela posição; com dois de mesmo nome na tela, nenhum volta;
// - em linha de lista, a escolha (select, data) não volta, e o texto só volta na linha com o mesmo conteúdo;
// - só volta se o campo ainda está com o valor que tinha antes de a pessoa mexer: outro valor é de outra empresa ou de outra
//   pessoa que gravou.
import { emAbaEscondida } from './abasDaCasca';

const FLAG = 'nads-atualizando';
const PREFIXO = 'nads-campos:';
type CampoDaTela = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
/** k: o nome do campo; v: o que a pessoa deixou; a: o que estava antes de ela mexer (as fotos antigas não têm) */
type Campo = { k: string; v: string | boolean; a?: string };
type Foto = { campos: Campo[]; rolagem: number; em: number };

// a senha fica de fora também com o olho ligado, quando o campo vira texto: pelo autocomplete (24/12/2026)
const ignorar = (el: Element) => el instanceof HTMLInputElement
  && (['password', 'file', 'hidden', 'submit', 'button', 'image', 'reset', 'checkbox', 'radio', 'range'].includes(el.type) || /(^|\s)(current|new)-password(\s|$)/.test(el.autocomplete));
const eCampo = (el: EventTarget | null): el is CampoDaTela => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) && !ignorar(el);
/** O campo que se escolhe de uma vez (e que muitas telas gravam na hora), e não o que se digita. */
const eEscolha = (el: CampoDaTela) => el instanceof HTMLSelectElement || ['date', 'month', 'week', 'time', 'datetime-local', 'color'].includes(el.type);

// as linhas em div em que a escolha grava na hora: .pt-tarefa, o checklist do Executor (a presunção e o anexo), e .dp, os
// lançamentos automáticos da Conferência (a conta)
const LINHA = 'tr, li, [role="row"], [role="listitem"], .pt-tarefa, .dp';

const limpar = (t: string | null | undefined) => (t || '').replace(/\s+/g, ' ').trim();
/** O texto do elemento sem o que está dentro dos campos (as opções do select chegam depois). */
function textoSemCampos(el: Element): string {
  const copia = el.cloneNode(true) as Element;
  copia.querySelectorAll('input, textarea, select, datalist, button').forEach(x => x.remove());
  return limpar(copia.textContent).slice(0, 200);
}

/** O rótulo que a pessoa vê (ou ouve) no campo. */
function rotuloDe(el: CampoDaTela): string {
  const dito = limpar(el.getAttribute('aria-label'));
  if (dito) return dito;
  const dela = Array.from(el.labels ?? [], textoSemCampos).join(' ').trim();
  return dela || limpar(el.previousElementSibling?.matches('input, textarea, select, button') ? '' : el.previousElementSibling?.textContent).slice(0, 200)
    || limpar(el.getAttribute('placeholder')) || limpar(el.title);
}

// o id do useId (":r1:", "«r1»", "_r_1_") é a ordem em que a tela foi desenhada: não diz qual é o campo
const idFixo = (el: Element) => (el.id && !/[:«»]|_[rR]_/.test(el.id) ? '#' + el.id : '');

/**
 * De quem é o campo que serve a vários registros e em que o texto no lugar errado faz estrago: a página das Anotações (grava
 * sozinha ao digitar, e a "Nova página" recebia o texto da outra) e a conversa do WhatsApp (o rascunho ia para outro cliente).
 */
function donoDe(el: Element): string {
  const pagina = el.closest('.anot-papel');
  if (pagina) return '@' + (el.getAttribute('data-bloco') || 'titulo ' + (pagina.querySelector('[data-bloco]')?.getAttribute('data-bloco') || ''));
  const conversa = el.closest('.zap-pe')?.parentElement;
  return conversa ? '@' + limpar(conversa.querySelector('.zap-topo-contato b')?.textContent) : '';
}

/** O nome do campo: o id, o name ou o rótulo. Nunca a posição: ao voltar, a lista pode estar em outra ordem ou outro filtro. */
function nomeDe(el: CampoDaTela): string {
  const nome = el.getAttribute('name');
  return idFixo(el) || (nome ? el.tagName + '[name="' + nome + '"]' : el.tagName + '|' + rotuloDe(el)) + donoDe(el);
}

const camposDaTela = () => Array.from(document.querySelectorAll('input, textarea, select')).filter((el): el is CampoDaTela => eCampo(el) && !emAbaEscondida(el));
const chaveDaPagina = () => PREFIXO + location.pathname + location.search;

/** Os campos da tela com estes nomes; na linha de uma lista, o nome leva o conteúdo dela. Repetido na tela fica null (não dá para saber qual é). */
function acharCampos(nomes: ReadonlySet<string>): Map<string, CampoDaTela | null> {
  const achados = new Map<string, CampoDaTela | null>();
  for (const el of camposDaTela()) {
    const nome = nomeDe(el);
    if (!nomes.has(nome)) continue;
    const linha = idFixo(el) ? null : el.closest(LINHA);
    const k = linha ? nome + '\n' + textoSemCampos(linha) : nome;
    achados.set(k, achados.has(k) ? null : el);
  }
  return achados;
}

/** O que a pessoa mexeu: a = o valor quando ela chegou no campo; v = o que ela deixou. */
type Mexida = { a?: string; v?: string };
let mexidas = new WeakMap<CampoDaTela, Mexida>();
// o campo que sai e volta para a tela (outra aba do formulário) é outro elemento, com o mesmo nome
let mexidasPorNome = new Map<string, Mexida>();
const mexidaDe = (el: CampoDaTela) => mexidas.get(el) ?? mexidasPorNome.get(nomeDe(el));

const soLetras = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** O campo ainda tem o que a pessoa digitou? Vale arrumado pela tela ("420" → "420,00", a máscara) ou com algo a mais (um emoji). */
function aindaEDela(el: CampoDaTela, v: string): boolean {
  if (el.value === v) return true;
  if (eEscolha(el) || !el.value || !v) return false;
  const agora = soLetras(el.value), dela = soLetras(v);
  return !!dela && (agora === dela || agora === dela + '00' || (dela.length >= 3 && agora.includes(dela)));
}

function chegouNoCampo(e: Event) {
  const el = e.target;
  if (!eCampo(el)) return;
  const m = mexidaDe(el);
  if (m?.v !== undefined && aindaEDela(el, m.v)) { mexidas.set(el, m); return; }
  mexidas.set(el, { a: el.value });
}

function mexeuNoCampo(e: Event) {
  const el = e.target;
  if (!eCampo(el)) return;
  const m = mexidas.get(el) ?? {};
  m.v = el.value;
  mexidas.set(el, m);
  mexidasPorNome.set(nomeDe(el), m);
  // a tela pode arrumar o que foi digitado (a máscara) logo depois
  setTimeout(() => { if (el.isConnected) m.v = el.value; }, 0);
}

function fotografar() {
  const doNome = new Map<string, Mexida>();
  for (const el of camposDaTela()) {
    const m = mexidaDe(el);
    if (m?.v !== undefined && m.v !== m.a) doNome.set(nomeDe(el), m);
  }
  const campos: Campo[] = [];
  for (const [k, el] of acharCampos(new Set(doNome.keys()))) {
    const m = el && mexidaDe(el);
    if (!el || m?.v === undefined || m.v === m.a || !aindaEDela(el, m.v)) continue;
    if (eEscolha(el) && el.closest(LINHA)) continue;
    campos.push({ k, v: el.value, a: m.a });
  }
  const foto: Foto = { campos, rolagem: window.scrollY, em: Date.now() };
  try { sessionStorage.setItem(chaveDaPagina(), JSON.stringify(foto)); } catch { /* sem espaço: segue sem guardar */ }
}

/** Escreve no campo como se a pessoa tivesse digitado (o React fica sabendo). true: não há mais o que fazer nele. */
function devolver(el: CampoDaTela, c: Campo, pessoaMexeu: boolean): boolean {
  const v = c.v as string;
  if (el.value === v) { mexidas.set(el, { a: c.a, v }); return true; }
  // a tela ainda pode estar carregando: tenta de novo no próximo passo
  if (el.disabled || el.value !== (c.a ?? '') || (!(el instanceof HTMLSelectElement) && el.readOnly)) return false;
  if (eEscolha(el)) {
    // depois que a pessoa já clicou em algo, a escolha pode ser a de outra coisa que ela abriu; e a foto antiga não diz se ela mexeu
    if (pessoaMexeu || c.a === undefined || el.closest(LINHA)) return true;
    if (el instanceof HTMLSelectElement && !Array.from(el.options).some(o => o.value === v && !o.disabled)) return false;
  }
  mexidas.set(el, { a: c.a ?? '', v });
  const proto = Object.getPrototypeOf(el) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, v); else el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function lerFoto(): Foto | null {
  try { const t = sessionStorage.getItem(chaveDaPagina()); return t ? JSON.parse(t) as Foto : null; } catch { return null; }
}

function restaurar() {
  const foto = lerFoto();
  if (!foto || Date.now() - foto.em > 5 * 60 * 1000) return;
  const guardada = chaveDaPagina();
  const caminho = location.pathname;
  const faltam = new Map(foto.campos.filter(c => typeof c.v === 'string').map(c => [c.k, c]));
  const rolagem = foto.rolagem;
  let rolou = false;
  const inicio = Date.now();
  let pessoaMexeu = false;
  const mexeu = () => { pessoaMexeu = true; };
  for (const uso of ['pointerdown', 'keydown']) window.addEventListener(uso, mexeu, { capture: true, passive: true });
  // os campos aparecem aos poucos (a tela carrega do banco): tenta de novo até uns 10 s
  const passo = () => {
    // a pessoa já foi para outra tela: os campos de lá não são os desta foto
    if (location.pathname !== caminho) faltam.clear();
    if (faltam.size) for (const [k, el] of acharCampos(new Set(Array.from(faltam.keys(), x => x.split('\n')[0])))) {
      const c = faltam.get(k);
      if (c && el && devolver(el, c, pessoaMexeu)) faltam.delete(k);
    }
    if (!rolou && document.body.scrollHeight >= rolagem + window.innerHeight * 0.5) { window.scrollTo(0, rolagem); rolou = true; }
    if ((faltam.size || !rolou) && Date.now() - inicio < 10000) setTimeout(passo, 300);
    else {
      for (const uso of ['pointerdown', 'keydown']) window.removeEventListener(uso, mexeu, { capture: true });
      try { sessionStorage.removeItem(guardada); } catch { /* nada */ }
    }
  };
  setTimeout(passo, 300);
}

/** Uma vez por página (main.tsx): ao sair por uma atualização, guarda; ao voltar, devolve. */
export function iniciarContinuidade(): void {
  mexidas = new WeakMap();
  mexidasPorNome = new Map();
  window.addEventListener('focusin', chegouNoCampo, true);
  for (const mudou of ['input', 'change']) window.addEventListener(mudou, mexeuNoCampo, true);
  window.addEventListener('pagehide', () => {
    try { if (sessionStorage.getItem(FLAG)) fotografar(); } catch { /* nada */ }
  });
  let atualizando = false;
  try { atualizando = !!sessionStorage.getItem(FLAG); } catch { /* nada */ }
  if (!atualizando) return;
  restaurar();
  // a de cima apaga o aviso depois que as de dentro (as ferramentas) também já leram
  if (window.self === window.top) setTimeout(() => { try { sessionStorage.removeItem(FLAG); } catch { /* nada */ } }, 15000);
}

/** Atualiza a página guardando o que está na tela (a de cima e as ferramentas de dentro guardam ao sair). */
/** Esta página acabou de voltar de uma atualização de versão (vale nos primeiros 15 s; depois o aviso some). */
export function estamosAtualizando(): boolean {
  try { return !!sessionStorage.getItem(FLAG); } catch { return false; }
}

export function atualizarSemPerder(): void {
  try { sessionStorage.setItem(FLAG, String(Date.now())); } catch { /* nada */ }
  fotografar();
  window.location.reload();
}
