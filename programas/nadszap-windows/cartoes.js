// Desenha os cartões. O texto do cliente entra só como texto (textContent), nunca como HTML.
const pilha = document.getElementById('pilha');
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; };
const DESENHOS = { relogio: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18', xis: 'M6 6l12 12M18 6L6 18', enviar: 'M4 12l16-8l-6 16l-3-7zM11 13l9-9' };
function icone(nome) {
  const NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('aria-hidden', 'true'); p.setAttribute('d', DESENHOS[nome]); v.append(p);
  return v;
}
const naTela = new Map();
let ultimo = { cartoes: [], mais: 0 };

const espera = desde => { const m = Math.floor((Date.now() - desde) / 60000); return m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : 'há ' + Math.floor(m / 60) + ' h'; };
const medir = () => { if (pilha.childElementCount) window.app.altura(pilha.getBoundingClientRect().height); };

function cartao(c) {
  const e = cria('section', 'cartao'), topo = cria('div', 'topo'), quem = cria('div', 'quem');
  e.setAttribute('aria-label', c.nome);
  let foto;
  if (c.foto) { foto = cria('img', 'foto'); foto.src = c.foto; foto.alt = ''; } else foto = cria('div', 'foto', c.inicial || 'N');
  quem.append(cria('div', 'nome', c.nome), cria('div', 'linha', [c.linha, c.pedido && 'pediu atendimento'].filter(Boolean).join(' · ')));
  const quando = cria('span', 'quando', espera(c.desde)), erro = cria('div', 'erro');
  erro.textContent = c.aviso || '';
  erro.hidden = !c.aviso;
  const agir = async (acao, texto) => {
    e.classList.add('mandando');
    const motivo = await window.app.agir({ acao, conversa: c.conversa, texto }).catch(() => 'Não deu certo. Tente de novo.');
    e.classList.remove('mandando');
    if (motivo) { erro.textContent = 'Não enviei: ' + motivo; erro.hidden = false; medir(); }
  };
  const botao = (texto, acao, classe, extra) => { const b = cria('button', classe, texto); b.type = 'button'; if (extra) b.title = extra; b.onclick = () => void agir(acao, extra); return b; };
  const deIcone = (nome, rotulo, acao) => { const b = botao('', acao, 'so-icone'); b.append(icone(nome)); b.title = rotulo; b.setAttribute('aria-label', rotulo); return b; };
  // 22/12/2026 ("melhora"): sem a fileira de botões embaixo; o cartão inteiro abre a conversa e o lembrete é o relógio do alto
  const abre = cria('button', 'abre'); abre.type = 'button'; abre.title = 'Abrir a conversa'; abre.onclick = () => void agir('abrir');
  abre.append(foto, quem);
  topo.append(abre, quando, deIcone('relogio', 'Lembrar em 10 minutos', 'lembrar'), deIcone('xis', 'Fechar o aviso', 'fechar'));
  const itens = cria('div', 'itens');
  itens.title = 'Abrir a conversa'; itens.onclick = () => void agir('abrir');
  for (const t of c.itens) itens.append(cria('div', c.pedido ? 'pedido' : 'item', t));
  e.append(topo, itens);
  if (c.pedido) { const b = cria('div', 'botoes'); b.append(botao('Aceitar atendimento', 'aceitar', 'forte'));
    if (c.podeIa) b.append(botao('Deixar com a IA', 'ia', 'rapida ia')); e.append(b); }
  else if (!c.erro) {
    const f = cria('form', 'campo'), campo = cria('input'), manda = cria('button', 'manda');
    campo.placeholder = 'Responder'; campo.setAttribute('aria-label', 'Responder a ' + c.nome); campo.maxLength = 3000; campo.required = true;
    manda.title = 'Enviar'; manda.setAttribute('aria-label', 'Enviar'); manda.append(icone('enviar'));
    f.noValidate = true;
    f.onsubmit = ev => { ev.preventDefault(); if (campo.value.trim()) void agir('responder', campo.value); };
    f.append(campo, manda); e.append(f);
    const r = cria('div', 'botoes');
    for (const t of c.rapidas.slice(0, 2)) r.append(botao(t, 'responder', 'rapida', t));
    if (c.podeIa) r.append(botao('Deixar com a IA', 'ia', 'rapida ia'));
    if (r.childElementCount) e.append(r);
  }
  e.append(erro);
  return { e, quando, desde: c.desde };
}

function desenhar(d) {
  ultimo = d;
  const vivos = new Set(d.cartoes.map(c => c.conversa));
  for (const id of [...naTela.keys()]) if (!vivos.has(id)) naTela.delete(id);
  const nos = d.cartoes.map(c => {
    const assinatura = JSON.stringify(c), antes = naTela.get(c.conversa);
    if (antes?.assinatura === assinatura) return antes.e;
    // mensagem nova no cartão em que a pessoa está escrevendo: o que ela digitou continua
    const campo = antes?.e.querySelector('input'), escrito = campo?.value || '', foco = !!campo && document.activeElement === campo;
    const x = cartao(c);
    if (!antes) x.e.classList.add('novo');
    naTela.set(c.conversa, { ...x, assinatura, foco, escrito });
    const novo = x.e.querySelector('input');
    if (novo) novo.value = escrito;
    return x.e;
  });
  // o cartão que continua não sai da página: tirar e pôr de volta perderia o foco do campo
  const certos = d.mais ? [cria('div', 'mais', d.mais === 1 ? 'mais 1 esperando' : 'mais ' + d.mais + ' esperando'), ...nos] : nos;
  for (const f of [...pilha.children]) if (!certos.includes(f)) f.remove();
  certos.forEach((n, i) => { if (pilha.children[i] !== n) pilha.insertBefore(n, pilha.children[i] || null); });
  for (const x of naTela.values()) if (x.foco) { x.foco = false; x.e.querySelector('input')?.focus(); }
  medir();
}
window.app.aoDesenhar(desenhar);
setInterval(() => { for (const x of naTela.values()) x.quando.textContent = espera(x.desde); }, 20000);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => desenhar(ultimo));
