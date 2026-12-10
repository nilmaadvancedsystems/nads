// Os avisos do "Chamar na mesa" para o supervisor (Vitor, 10/12/2026: "Vai fazer um barulho para o supervisor daquele júnior, ou
// o navegador vai ficar piscando, para quem não tem fone"). O que uma página consegue fazer, tudo junto:
//   - o som (dois toques, pelo Web Audio, sem arquivo), que repete enquanto ninguém responde;
//   - a aba piscando: o título e o ícone da aba trocam a cada segundo;
//   - a notificação do sistema (Windows e Mac), que fica na tela até clicar (requireInteraction);
//   - o número no ícone do app instalado (navigator.setAppBadge: no Dock do Mac e na barra de tarefas do Windows);
//   - o window.focus(), que no Windows faz a janela piscar na barra de tarefas quando o navegador deixa.
// Fazer o ícone "pular" no Dock do Mac não existe para página da web (nem para o app instalado pelo navegador): fica o número no
// ícone e a notificação, que o Mac mostra com som.

let audio: AudioContext | null = null;

/** O navegador só deixa tocar depois de um clique na página: o primeiro clique já prepara o som. */
export function prepararSom(): () => void {
  const preparar = () => {
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume();
    } catch { /* sem som neste navegador */ }
  };
  window.addEventListener('pointerdown', preparar, { capture: true });
  window.addEventListener('keydown', preparar, { capture: true });
  return () => {
    window.removeEventListener('pointerdown', preparar, { capture: true });
    window.removeEventListener('keydown', preparar, { capture: true });
  };
}

/** Dois toques de campainha (dim-dom), duas vezes. */
export function tocar(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const a = audio;
    const nota = (freq: number, em: number, dura: number) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const t0 = a.currentTime + em;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dura);
      o.connect(g).connect(a.destination);
      o.start(t0);
      o.stop(t0 + dura + 0.05);
    };
    for (const em of [0, 0.9]) { nota(988, em, 0.45); nota(784, em + 0.32, 0.6); }
  } catch { /* sem som: ficam a aba piscando e a notificação */ }
}

// ---------- a aba piscando ----------

let pisca: { relogio: number; titulo: string; icone: string | null; texto: string } | null = null;

function iconeDaAba(): HTMLLinkElement | null {
  return document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
}

/** O ícone vermelho com o sino (desenhado na hora). */
function iconeDeAlerta(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (!x) return '';
  x.fillStyle = '#d93025';
  x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#fff';
  x.font = 'bold 40px system-ui, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('!', 32, 35);
  return c.toDataURL('image/png');
}

/** Pisca o título e o ícone da aba até parar. */
export function piscarAba(texto: string): void {
  if (pisca) { pisca.texto = texto; return; }
  const link = iconeDaAba();
  const alerta = iconeDeAlerta();
  let ligado = false;
  pisca = { relogio: 0, titulo: document.title, icone: link?.href || null, texto };
  const estado = pisca;
  estado.relogio = window.setInterval(() => {
    ligado = !ligado;
    document.title = ligado ? '🔔 ' + estado.texto : estado.titulo;
    const l = iconeDaAba();
    if (l && alerta) l.href = ligado ? alerta : estado.icone || l.href;
  }, 900);
}

/** Para de piscar e devolve o título e o ícone. */
export function pararDePiscar(): void {
  if (!pisca) return;
  window.clearInterval(pisca.relogio);
  document.title = pisca.titulo;
  const l = iconeDaAba();
  if (l && pisca.icone) l.href = pisca.icone;
  pisca = null;
}

// ---------- a notificação do sistema e o número no ícone ----------

const notificacoes = new Map<string, Notification>();

/** A notificação do sistema (só com a permissão; o tag troca a anterior da mesma chamada). */
export function notificar(tag: string, titulo: string, texto: string, aoClicar: () => void): void {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    notificacoes.get(tag)?.close();
    const n = new Notification(titulo, { body: texto, tag: 'nads-mesa-' + tag, requireInteraction: true, silent: false });
    n.onclick = () => { window.focus(); aoClicar(); n.close(); };
    notificacoes.set(tag, n);
  } catch { /* o navegador não deixou: ficam o som e a aba */ }
}

/** Fecha as notificações das chamadas que já não pedem aviso. */
export function fecharNotificacoes(ficam: ReadonlySet<string>): void {
  for (const [tag, n] of notificacoes) if (!ficam.has(tag)) { n.close(); notificacoes.delete(tag); }
}

/** Pede a permissão das notificações (no clique, que é quando o navegador deixa perguntar). */
/** O teste do ⚡ Dados de teste (10/12/2026: "deixa dados teste, o som e uma notificacao"): toca o som e mostra a notificação do supervisor. */
export async function testarAviso(): Promise<'ok' | 'sem-permissao' | 'sem-notificacao'> {
  tocar();
  if (typeof Notification === 'undefined') return 'sem-notificacao';
  try { if (Notification.permission === 'default') await Notification.requestPermission(); } catch { /* segue */ }
  if (Notification.permission !== 'granted') return 'sem-permissao';
  notificar('teste-da-mesa', 'Matheus chamou você na mesa', 'Teste do Chamar na mesa: é assim que o supervisor é avisado.', () => window.focus());
  return 'ok';
}

export function pedirPermissao(): void {
  try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission(); } catch { /* nada */ }
}

/** O número no ícone do app instalado (Dock do Mac, barra de tarefas do Windows); 0 tira. */
export function numeroNoIcone(n: number): void {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (n > 0) void nav.setAppBadge?.(n).catch(() => undefined);
    else void nav.clearAppBadge?.().catch(() => undefined);
  } catch { /* sem o número */ }
}

/** Chama a atenção da janela: no Windows, a janela pisca na barra de tarefas quando o navegador não deixa trazer para a frente. */
export function chamarAtencaoDaJanela(): void {
  try { window.focus(); } catch { /* nada */ }
}
