// O ajudante das notificações do Nadszap (22/12/2026: "tem como fazer essa notify ficar melhor?"): só um service worker põe botões e
// o campo de resposta na notificação do Windows. Ele não guarda nada nem mexe nas páginas (sem "fetch"): recebe o clique e passa
// para a aba do nads que mostrou o aviso (avisoDoComputador.ts), que abre a conversa, aceita ou manda a resposta. Servido em
// /nadszap-avisos.js (vite.config.ts).
/* global self, clients, MessageChannel, setTimeout */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

/** Entrega às abas e devolve a que respondeu "é comigo" (null = nenhuma em 2 s: o nads foi fechado). */
async function entregar(pedido) {
  const abas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  return new Promise(ok => {
    setTimeout(() => ok(null), 2000);
    for (const aba of abas) {
      const canal = new MessageChannel();
      canal.port1.onmessage = () => ok(aba);
      aba.postMessage(pedido, [canal.port2]);
    }
  });
}

self.addEventListener('notificationclick', e => {
  const n = e.notification, d = n.data || {}, texto = String(e.reply || '').trim();
  n.close();
  if (d.tipo !== 'nadszap') return;
  // "Responder" sem texto (o navegador que não tem o campo) abre a conversa
  const acao = e.action === 'responder' ? (texto ? 'responder' : 'abrir') : e.action || 'abrir';
  e.waitUntil(entregar({ tipo: 'nadszap', aba: d.aba, conversa: d.conversa, acao, texto }).then(aba => {
    if (acao === 'responder') return aba ? undefined : self.registration.showNotification('Não enviei a resposta', { body: 'O nads foi fechado. Abra e mande de novo: ' + texto, tag: 'nads-zap-erro' });
    return aba ? aba.focus() : clients.openWindow('/tarefas/inicio');
  }));
});
