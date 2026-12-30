// A moldura do arquivo aberto (previa.js decide; aqui só desenha e pede).
const $ = id => document.getElementById(id);
window.previa.aoDesenhar(d => {
  document.body.classList.toggle('aberta', !!d); $('caixa').hidden = !d;
  if (!d) return;
  document.documentElement.style.colorScheme = d.claro ? 'light' : 'dark';
  for (const [k, v] of Object.entries({ left: d.caixa.x, top: d.caixa.y, width: d.caixa.width, height: d.caixa.height })) $('caixa').style[k] = v + 'px';
  $('topo').style.height = d.alto + 'px';
  $('nome').textContent = $('nome').title = d.nome || 'Arquivo';
  $('espera').hidden = !d.buscando; $('baixar').hidden = !d.baixar && !d.pdf;
  $('pdf').hidden = !d.pdf;
  if (d.pdf) { $('pagina').textContent = d.pdf.paginas > 1 ? d.pdf.pagina + ' de ' + d.pdf.paginas : ''; $('zoom').textContent = d.pdf.zoom + '%'; }
});
$('baixar').onclick = () => window.previa.fazer('baixar'); $('fechar').onclick = () => window.previa.fazer('fechar');
for (const b of document.querySelectorAll('[data-acao]')) b.onclick = () => window.previa.fazer(b.dataset.acao);
// clicou fora da caixa: fecha, como nas janelas do nads
document.addEventListener('pointerdown', e => { if (!$('caixa').contains(e.target)) window.previa.fazer('fechar'); });
