// A lista do que foi baixado (baixar.js guarda e faz; aqui só desenha e pede).
const $ = id => document.getElementById(id), P = window.baixados;
const TRACO = {
  xis: 'M6 6l12 12M18 6L6 18', pasta: 'M3 7.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  denovo: 'M19 12a7 7 0 1 1-2-5M19 4v4h-4', papel: 'M7 3.5h7l4 4V20.5H7zM14 3.5v4h4',
};
function icone(nome) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', TRACO[nome]); s.append(p);
  return s;
}
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; };
const num = (n, casas) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas });
const tamanho = b => (b < 1024 ? b + ' B' : b < 1048576 ? num(b / 1024, 0) + ' KB' : b < 1073741824 ? num(b / 1048576, 1) + ' MB' : num(b / 1073741824, 2) + ' GB');
function quando(em) {
  const d = new Date(em), hoje = new Date(), hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === hoje.toDateString() ? 'hoje às ' + hora : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + hora;
}
function falta(x) {
  const s = x.porSegundo > 0 && x.total ? (x.total - x.recebido) / x.porSegundo : 0;
  return !s ? '' : s < 60 ? ' · falta ' + Math.max(1, Math.round(s)) + ' s' : ' · falta ' + Math.round(s / 60) + ' min';
}
function sobre(x) {
  if (x.estado === 'baixando') return x.total ? tamanho(x.recebido) + ' de ' + tamanho(x.total) + falta(x) : x.recebido ? tamanho(x.recebido) : 'Começando';
  if (x.estado === 'cancelado') return 'Cancelado';
  if (x.estado === 'falhou') return x.erro;
  return x.sumiu ? 'Não está mais na pasta' : [tamanho(x.total), x.pasta, quando(x.em)].filter(Boolean).join(' · ');
}

let dados = { itens: [], perguntar: false, pasta: '' }, ancora = '';
const marcados = new Set(), linhas = new Map(), figuras = new Map();
const servem = () => dados.itens.filter(x => x.estado === 'pronto' && !x.sumiu).map(x => x.id);
async function fazer(acao, ids) { const erro = await P.fazer(acao, ids); $('erro').textContent = erro; $('erro').hidden = !erro; medir(); }
function marcar(id, ate) {
  const s = servem(), a = s.indexOf(ancora), b = s.indexOf(id);
  if (ate && a >= 0 && b >= 0) for (const i of s.slice(Math.min(a, b), Math.max(a, b) + 1)) marcados.add(i);
  else if (!marcados.delete(id)) marcados.add(id);
  ancora = id; desenhar(dados);
}
const botao = (nome, texto, f) => { const b = cria('button', 'ico'); b.type = 'button'; b.title = texto; b.setAttribute('aria-label', texto); b.append(icone(nome)); b.onclick = f; return b; };

function linha(x) {
  const li = cria('li', x.estado + (x.sumiu ? ' sumiu' : '')), tipo = cria('span', 'tipo'), meio = cria('button', 'meio'), acoes = cria('span', 'acoes');
  const da = x.estado === 'pronto' && !x.sumiu, ext = x.nome.split('.').pop().toLowerCase();
  const figura = () => { const i = cria('img'); i.alt = ''; i.draggable = false; i.src = figuras.get(ext); return i; };
  tipo.append(figuras.get(ext) ? figura() : icone('papel'));
  if (da && !figuras.has(ext)) void P.icone(x.id).then(u => { if (u) { figuras.set(ext, u); tipo.firstChild.replaceWith(figura()); } });
  if (da) {
    const c = cria('input'); c.type = 'checkbox'; c.setAttribute('aria-label', 'Marcar ' + x.nome);
    c.onclick = e => marcar(x.id, e.shiftKey); tipo.append(c);
    li.draggable = true;
    // arrastar um marcado leva todos os marcados
    li.ondragstart = e => { e.preventDefault(); P.tocou(); P.arrastar(marcados.has(x.id) ? [...marcados] : [x.id]); };
  }
  meio.type = 'button'; meio.disabled = !da; meio.title = da ? x.nome + '\nClique para abrir. Arraste para levar a outro lugar.' : x.nome;
  meio.onclick = e => { if (e.ctrlKey || e.shiftKey || marcados.size) marcar(x.id, e.shiftKey); else void fazer('abrir', [x.id]); };
  const texto = cria('span', 'sobre');
  meio.append(cria('span', 'nome', x.nome));
  let barra = null;
  if (x.estado === 'baixando') { barra = cria('progress'); barra.setAttribute('aria-label', 'Baixando ' + x.nome); meio.append(barra); }
  meio.append(texto);
  if (x.estado === 'baixando') acoes.append(botao('xis', 'Cancelar', () => void fazer('cancelar', [x.id])));
  else {
    if (da) acoes.append(botao('pasta', 'Ver na pasta', () => void fazer('pasta', [x.id])));
    else if (x.denovo) acoes.append(botao('denovo', 'Baixar de novo', () => void fazer('denovo', [x.id])));
    acoes.append(botao('xis', 'Tirar da lista (o arquivo fica)', () => void fazer('tirar', [x.id])));
  }
  li.append(tipo, meio, acoes);
  return { li, atualizar: y => {
    texto.textContent = sobre(y);
    if (barra) { if (y.total) { barra.max = y.total; barra.value = y.recebido; } else barra.removeAttribute('value'); }
    li.classList.toggle('marcado', marcados.has(y.id));
    const c = tipo.querySelector('input'); if (c) c.checked = marcados.has(y.id);
  } };
}
function medir() { requestAnimationFrame(() => {
  const l = $('lista'), cresce = Math.min(l.scrollHeight, 6 * 56);
  l.style.maxHeight = 6 * 56 + 'px';
  P.altura([...$('caixa').children].reduce((s, e) => s + (e === l ? cresce : e.hidden ? 0 : e.offsetHeight + parseFloat(getComputedStyle(e).marginTop) + parseFloat(getComputedStyle(e).marginBottom)), 2));
}); }
function desenhar(d) {
  dados = d;
  document.documentElement.style.colorScheme = d.claro ? 'light' : 'dark';
  const ok = servem();
  for (const id of [...marcados]) if (!ok.includes(id)) marcados.delete(id);
  const vivos = new Set(d.itens.map(x => x.id));
  for (const id of [...linhas.keys()]) if (!vivos.has(id)) linhas.delete(id);
  // só refaz a linha que mudou de situação: a que está baixando não pode piscar nem perder o foco
  const nos = d.itens.map(x => {
    const chave = [x.estado, x.sumiu, x.nome].join();
    let l = linhas.get(x.id);
    if (!l || l.chave !== chave) { l = { ...linha(x), chave }; linhas.set(x.id, l); }
    l.atualizar(x);
    return l.li;
  });
  const lista = $('lista');
  for (const f of [...lista.children]) if (!nos.includes(f)) f.remove();
  nos.forEach((n, i) => { if (lista.children[i] !== n) lista.insertBefore(n, lista.children[i] || null); });
  lista.classList.toggle('escolhendo', marcados.size > 0);
  lista.hidden = !nos.length; $('vazio').hidden = !!nos.length; $('limpar').hidden = !d.itens.some(x => x.estado !== 'baixando');
  $('escolhidos').hidden = !marcados.size; $('quantos').textContent = marcados.size === 1 ? '1 marcado' : marcados.size + ' marcados';
  $('perguntar').checked = d.perguntar;
  $('pasta').textContent = d.pasta.split('\\').filter(Boolean).pop() || d.pasta; $('destino').title = d.pasta + '\nClique para trocar a pasta';
  medir();
}
const soltar = () => { marcados.clear(); ancora = ''; desenhar(dados); };
$('fechar').append(icone('xis')); $('soltar').append(icone('xis'));
$('fechar').onclick = () => void fazer('fechar'); $('soltar').onclick = soltar; $('limpar').onclick = () => void fazer('limpar');
$('mover').onclick = () => void fazer('mover', [...marcados]); $('tirar').onclick = () => void fazer('tirar', [...marcados]);
$('destino').onclick = () => void fazer('destino'); $('perguntar').onchange = () => void fazer('perguntar');
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (marcados.size) soltar(); else void fazer('fechar'); }
  else if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); for (const i of servem()) marcados.add(i); desenhar(dados); }
  else if (e.ctrlKey && e.key.toLowerCase() === 'j') { e.preventDefault(); void fazer('fechar'); }
});
document.addEventListener('pointerdown', () => P.tocou());
document.documentElement.addEventListener('mouseenter', () => P.emCima(true)); document.documentElement.addEventListener('mouseleave', () => P.emCima(false));
P.aoFechar(() => { marcados.clear(); ancora = ''; $('erro').hidden = true; });
P.aoDesenhar(desenhar);
