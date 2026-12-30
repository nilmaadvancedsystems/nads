// A lista do que foi baixado (baixar.js guarda e faz; aqui só desenha e pede).
const $ = id => document.getElementById(id), P = window.baixados;
const TRACO = {
  xis: 'M6 6l12 12M18 6L6 18', pasta: 'M3 7.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  denovo: 'M19 12a7 7 0 1 1-2-5M19 4v4h-4', certo: 'm5.5 12.5 4.2 4.2L18.5 8', caixa: 'M12 3.5v10M8 10l4 4 4-4M4 14.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5',
};
function icone(nome) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', TRACO[nome]); s.append(p);
  return s;
}
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; };
const num = (n, casas) => n.toLocaleString('pt-BR', { maximumFractionDigits: casas });
const tamanho = b => (b < 1024 ? b + ' B' : b < 1048576 ? num(b / 1024, 0) + ' KB' : b < 1073741824 ? num(b / 1048576, 1) + ' MB' : num(b / 1073741824, 2) + ' GB');
const DIA = 86400000, meiaNoite = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const quando = em => new Date(em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** o título de cada dia na lista */
function dia(em) {
  const d = new Date(em), faz = Math.round((meiaNoite(new Date()) - meiaNoite(d)) / DIA);
  return faz <= 0 ? 'Hoje' : faz === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
}
function falta(x) {
  const s = x.porSegundo > 0 && x.total ? (x.total - x.recebido) / x.porSegundo : 0;
  return !s ? '' : s < 60 ? ' · falta ' + Math.max(1, Math.round(s)) + ' s' : ' · falta ' + Math.round(s / 60) + ' min';
}
function sobre(x) {
  if (x.estado === 'baixando') return x.total ? tamanho(x.recebido) + ' de ' + tamanho(x.total) + falta(x) : x.recebido ? tamanho(x.recebido) : 'Começando';
  if (x.estado === 'cancelado') return 'Cancelado';
  if (x.estado === 'falhou') return x.erro;
  return x.sumiu ? 'Não está mais na pasta' : [tamanho(x.total), x.pasta].filter(Boolean).join(' · ');
}

let dados = { itens: [], perguntar: false, pasta: '' }, ancora = '';
const marcados = new Set(), linhas = new Map();
const servem = () => dados.itens.filter(x => x.estado === 'pronto' && !x.sumiu).map(x => x.id);
async function fazer(acao, ids) { const erro = await P.fazer(acao, ids); $('erro').textContent = erro; $('erro').hidden = !erro; medir(); }
function marcar(id, ate) {
  const s = servem(), a = s.indexOf(ancora), b = s.indexOf(id);
  if (ate && a >= 0 && b >= 0) for (const i of s.slice(Math.min(a, b), Math.max(a, b) + 1)) marcados.add(i);
  else if (!marcados.delete(id)) marcados.add(id);
  ancora = id; desenhar(dados);
}
const botao = (nome, texto, f) => { const b = cria('button', 'ico'); b.type = 'button'; b.title = texto; b.setAttribute('aria-label', texto); b.append(icone(nome)); b.onclick = f; return b; };

// a folha do nads com a etiqueta do tipo (packages/ui/src/iconeDeArquivo.tsx): mudou lá, muda aqui
const LINHAS = 'M10.5 7.5h5M10.5 10.5h11M10.5 13.5h11', FOTO = 'M10.9 8.25a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M10 15l3.5-3.5 2.25 2.25 2.25-2.5L22 15';
const GRADE = 'M11 6.5h10a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H11a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1zM14 6.5V15M18 6.5V15M10 10.75h12';
const TIPOS = [
  [['pdf'], 'PDF', 'vermelho', LINHAS], [['xls', 'xlsx', 'csv', 'ods'], 'XLS', 'verde', GRADE], [['doc', 'docx', 'odt', 'rtf'], 'DOC', 'azul', LINHAS],
  [['xml'], 'XML', 'ambar', 'M12.5 7.5 9.75 10.75l2.75 3.25M19.5 7.5l2.75 3.25-2.75 3.25M17.25 6.75l-2.5 8'], [['zip', 'rar', '7z'], 'ZIP', 'fraco', 'M14 3h2M16 5.25h2M14 7.5h2M16 9.75h2M15 12h2a1 1 0 0 1 1 1v1.5a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V13a1 1 0 0 1 1-1z'],
  [['jpg', 'jpeg', 'heic', 'webp'], 'JPG', 'roxo', FOTO], [['png', 'gif', 'bmp', 'tif', 'tiff'], 'PNG', 'roxo', FOTO], [['ofx'], 'OFX', 'azul', 'M11 15V9.5M14.5 15V7M18 15v-4M21.5 15V8.5'], [['txt', 'ret', 'rem'], 'TXT', 'ciano', LINHAS],
];
function folha(nome) {
  const ext = (/\.([a-z0-9]+)$/i.exec(nome)?.[1] || '').toLowerCase(), t = TIPOS.find(x => x[0].includes(ext)) || [[], ext.slice(0, 4).toUpperCase(), 'fraco', LINHAS];
  const no = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const s = no('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true' });
  s.style.setProperty('--arq', 'var(--' + t[2] + ')');
  s.append(no('path', { class: 'folha', d: 'M8.5 2.5h10.25L25.5 9.25V27a2.5 2.5 0 0 1-2.5 2.5H8.5A2.5 2.5 0 0 1 6 27V5a2.5 2.5 0 0 1 2.5-2.5Z' }), no('path', { class: 'canto', d: 'M18.75 2.5v4.25a2.5 2.5 0 0 0 2.5 2.5h4.25' }), no('path', { class: 'dentro', d: t[3] }));
  if (t[1]) { const x = no('text', { class: 'ext', x: 12.5, y: 24.3, 'text-anchor': 'middle' }); x.textContent = t[1]; s.append(no('rect', { class: 'etiqueta', x: 2.5, y: 17.5, width: 20, height: 9, rx: 2 }), x); }
  return s;
}
/** o nome comprido corta no meio: o fim (o mês, o tipo) é o que diferencia um do outro */
function nomeNaTela(nome) {
  const e = cria('span', 'nome'), corte = nome.length > 24 ? nome.length - 12 : nome.length;
  e.append(cria('i', '', nome.slice(0, corte))); if (corte < nome.length) e.append(cria('u', '', nome.slice(corte)));
  return e;
}
function linha(x, terminouAgora) {
  const li = cria('li', 'arq ' + x.estado + (x.sumiu ? ' sumiu' : '')), tipo = cria('span', 'tipo'), meio = cria('button', 'meio'), acoes = cria('span', 'acoes'), lado = cria('span', 'lado');
  const da = x.estado === 'pronto' && !x.sumiu;
  tipo.append(folha(x.nome));
  if (da) {
    const c = cria('input'); c.type = 'checkbox'; c.setAttribute('aria-label', 'Marcar ' + x.nome);
    c.onclick = e => marcar(x.id, e.shiftKey); tipo.append(c);
    if (terminouAgora) { const f = cria('span', 'feito'); f.append(icone('certo')); f.onanimationend = () => f.remove(); tipo.append(f); }
    li.draggable = true;
    // arrastar um marcado leva todos os marcados
    li.ondragstart = e => { e.preventDefault(); P.tocou(); P.arrastar(marcados.has(x.id) ? [...marcados] : [x.id]); };
  }
  meio.type = 'button'; meio.disabled = !da; meio.title = da ? x.nome + '\nClique para abrir. Arraste para levar a outro lugar.' : x.nome;
  meio.onclick = e => { if (e.ctrlKey || e.shiftKey || marcados.size) marcar(x.id, e.shiftKey); else void fazer('abrir', [x.id]); };
  const texto = cria('span', 'sobre');
  meio.append(nomeNaTela(x.nome));
  let barra = null;
  if (x.estado === 'baixando') { barra = cria('span', 'trilho'); barra.setAttribute('role', 'progressbar'); barra.setAttribute('aria-label', 'Baixando ' + x.nome); barra.append(cria('i')); meio.append(barra); }
  meio.append(texto);
  if (x.estado === 'baixando') acoes.append(botao('xis', 'Cancelar', () => void fazer('cancelar', [x.id])));
  else {
    if (da) acoes.append(botao('pasta', 'Ver na pasta', () => void fazer('pasta', [x.id])));
    else if (x.denovo) acoes.append(botao('denovo', 'Baixar de novo', () => void fazer('denovo', [x.id])));
    acoes.append(botao('xis', 'Tirar da lista (o arquivo fica)', () => void fazer('tirar', [x.id])));
  }
  li.append(tipo, meio, lado, acoes);
  return { li, atualizar: y => {
    texto.textContent = sobre(y);
    const foi = y.total ? Math.min(100, Math.floor(y.recebido / y.total * 100)) : -1;
    if (barra) { barra.classList.toggle('solto', foi < 0); barra.firstChild.style.width = foi < 0 ? '' : foi + '%'; if (foi >= 0) barra.setAttribute('aria-valuenow', foi); }
    lado.textContent = barra ? (foi < 0 ? '' : foi + '%') : quando(y.em);
    li.classList.toggle('marcado', marcados.has(y.id));
    const c = tipo.querySelector('input'); if (c) c.checked = marcados.has(y.id);
  } };
}
const LINHAS_A_VISTA = 6;
function medir() { requestAnimationFrame(() => {
  const l = $('lista');
  // a altura inteira, sem o limite de agora: a janela cresce até ela
  l.style.maxHeight = LINHAS_A_VISTA * 62 + 40 + 'px';
  const alto = [...$('caixa').children].reduce((s, e) => s + (e === l && !l.hidden ? Math.min(l.scrollHeight, LINHAS_A_VISTA * 62 + 40) : e.offsetHeight), 0);
  P.altura(alto);
}); }
const cabecas = new Map();
function desenhar(d) {
  const primeira = !dados.desenhou;
  dados = { ...d, desenhou: true };
  document.documentElement.style.colorScheme = d.claro ? 'light' : 'dark';
  const ok = servem();
  for (const id of [...marcados]) if (!ok.includes(id)) marcados.delete(id);
  const vivos = new Set(d.itens.map(x => x.id));
  for (const id of [...linhas.keys()]) if (!vivos.has(id)) linhas.delete(id);
  // só refaz a linha que mudou de situação: a que está baixando não pode piscar nem perder o foco
  const nos = [];
  let ultimo = 'Hoje';
  for (const x of d.itens) {
    const chave = [x.estado, x.sumiu, x.nome].join(), titulo = dia(x.em), antes = linhas.get(x.id);
    // "Hoje" não precisa dizer: o título só aparece quando o dia muda
    if (titulo !== ultimo) { ultimo = titulo; if (!cabecas.has(titulo)) cabecas.set(titulo, cria('li', 'dia', titulo)); nos.push(cabecas.get(titulo)); }
    let l = antes;
    if (!l || l.chave !== chave) {
      l = { ...linha(x, antes?.estado === 'baixando'), chave, estado: x.estado }; linhas.set(x.id, l);
      if (!antes && !primeira) l.li.classList.add('novo');
    }
    l.atualizar(x); nos.push(l.li);
  }
  const lista = $('lista');
  for (const f of [...lista.children]) if (!nos.includes(f)) f.remove();
  nos.forEach((n, i) => { if (lista.children[i] !== n) lista.insertBefore(n, lista.children[i] || null); });
  lista.classList.toggle('escolhendo', marcados.size > 0);
  lista.hidden = !nos.length; $('vazio').hidden = !!nos.length; $('limpar').hidden = !d.itens.some(x => x.estado !== 'baixando');
  $('escolhidos').hidden = !marcados.size; $('pe').hidden = !!marcados.size; $('quantos').textContent = marcados.size === 1 ? '1 marcado' : marcados.size + ' marcados';
  $('perguntar').checked = d.perguntar;
  $('pasta').textContent = d.pasta.split('\\').filter(Boolean).pop() || d.pasta; $('destino').title = d.pasta + '\nClique para trocar a pasta';
  medir();
}
const soltar = () => { marcados.clear(); ancora = ''; desenhar(dados); };
$('destino-figura').append(icone('pasta')); $('vazio-figura').append(icone('caixa'));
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
document.addEventListener('pointerdown', e => { if (!$('caixa').contains(e.target)) void fazer('fechar'); });
P.aoAbrir(() => { document.body.classList.remove('abrindo'); void document.body.offsetWidth; document.body.classList.add('abrindo'); });
P.aoFechar(() => { marcados.clear(); ancora = ''; $('erro').hidden = true; });
P.aoDesenhar(desenhar);
