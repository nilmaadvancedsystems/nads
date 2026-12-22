// Desenha os cartões. O texto do cliente entra só como texto (textContent), nunca como HTML.
const pilha = document.getElementById('pilha');
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; };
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
  erro.hidden = true;
  const agir = async (acao, texto) => {
    e.classList.add('mandando');
    const motivo = await window.app.agir({ acao, conversa: c.conversa, texto }).catch(() => 'Não deu certo. Tente de novo.');
    e.classList.remove('mandando');
    if (motivo) { erro.textContent = 'Não enviei: ' + motivo; erro.hidden = false; medir(); }
  };
  const botao = (texto, acao, classe, extra) => { const b = cria('button', classe, texto); b.type = 'button'; b.title = extra || ''; b.onclick = () => void agir(acao, extra); return b; };
  const fechar = botao('×', 'fechar', 'fechar'); fechar.setAttribute('aria-label', 'Fechar o aviso'); fechar.title = 'Fechar o aviso';
  topo.append(foto, quem, quando, fechar);
  const itens = cria('div', 'itens');
  for (const i of c.itens) itens.append(cria('div', 'item', i));
  e.append(topo, itens);
  const botoes = cria('div', 'botoes');
  if (c.pedido) botoes.append(botao('Aceitar', 'aceitar', 'forte'));
  else if (!c.erro) {
    if (c.rapidas.length) { const r = cria('div', 'botoes'); for (const t of c.rapidas) r.append(botao(t, 'responder', '', t)); e.append(r); }
    const f = cria('form', 'campo'), campo = cria('input'), manda = cria('button', 'forte', 'Enviar');
    campo.placeholder = 'Responder'; campo.setAttribute('aria-label', 'Responder a ' + c.nome); campo.maxLength = 3000;
    f.onsubmit = ev => { ev.preventDefault(); if (campo.value.trim()) void agir('responder', campo.value); };
    f.append(campo, manda); e.append(f);
  }
  botoes.append(botao('Abrir conversa', 'abrir'), botao('Lembrar em 10 min', 'lembrar'));
  e.append(botoes, erro);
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
