// A barra de cima e o que aparece enquanto o nads abre ou está sem internet.
for (const b of document.querySelectorAll('[data-acao]')) b.onclick = () => window.barra.agir(b.dataset.acao);
const [voltar, avancar] = document.querySelectorAll('nav button');
window.barra.aoMudar(e => {
  document.documentElement.style.setProperty('--fundo', e.fundo);
  document.documentElement.style.setProperty('--texto', e.texto);
  // com o cabeçalho do nads no lugar, esta barra não pode continuar arrastando a janela por baixo dele
  document.querySelector('header').hidden = e.escondida;
  voltar.disabled = !e.voltar; avancar.disabled = !e.avancar;
  document.getElementById('recado').textContent = e.semInternet ? 'Não consegui abrir o NADS. Confira a internet: tento de novo sozinho.' : 'Abrindo o NADS';
  document.getElementById('tentar').hidden = !e.semInternet;
});
window.barra.aoBaixar(r => { document.getElementById('downloads').hidden = !r.tem; });
// a bolinha com o número, em cima do ícone na barra de tarefas (o Windows só aceita imagem)
window.barra.aoContar(n => {
  if (!n) { window.barra.selo(''); return; }
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 32;
  x.fillStyle = '#d8323a'; x.beginPath(); x.arc(16, 16, 16, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#fff'; x.font = '700 ' + (n > 9 ? 17 : 22) + 'px "Segoe UI"'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(n > 9 ? '9+' : String(n), 16, 17);
  window.barra.selo(c.toDataURL('image/png'));
});
