// Os avisos do "Chamar na mesa" para o supervisor (Vitor, 10/12/2026: "Vai fazer um barulho para o supervisor daquele júnior, ou
// o navegador vai ficar piscando, para quem não tem fone"). O que uma página consegue fazer, tudo junto:
//   - o som (dois toques, pelo Web Audio, sem arquivo), que repete enquanto ninguém responde;
//   - a aba piscando: o título e o ícone da aba trocam devagar, num compasso;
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

// ---------- os sons para escolher ----------
// A lista de barulhos (Vitor, 10/12/2026: "faz uma lista de barulhos de notificacoes para o usuario escolher"): todos feitos na
// hora pelo Web Audio (sem arquivo); a escolha fica neste navegador. Sem escolher, toca a Campainha de sempre.

type Toque = { freq: number; em: number; dura: number; tipo?: OscillatorType; vol?: number; ate?: number };
export type IdDoSom = 'campainha' | 'sininho' | 'gota' | 'marimba' | 'bolha' | 'suave' | 'alerta';
export const SONS: { id: IdDoSom; nome: string; descricao: string; toques: Toque[] }[] = [
  { id: 'campainha', nome: 'Campainha', descricao: 'Dim-dom, duas vezes', toques: [0, 0.9].flatMap(em => [{ freq: 988, em, dura: 0.45 }, { freq: 784, em: em + 0.32, dura: 0.6 }]) },
  { id: 'sininho', nome: 'Sininho', descricao: 'Três notas subindo', toques: [1319, 1568, 2093].map((freq, i) => ({ freq, em: i * 0.12, dura: 0.5, tipo: 'triangle' as const, vol: 0.25 })) },
  { id: 'gota', nome: 'Gota', descricao: 'Um pingo curto', toques: [{ freq: 1400, ate: 700, em: 0, dura: 0.18, vol: 0.4 }, { freq: 1600, ate: 900, em: 0.2, dura: 0.16, vol: 0.25 }] },
  { id: 'marimba', nome: 'Marimba', descricao: 'Madeira, leve', toques: [523, 659, 784].flatMap((freq, i) => [{ freq, em: i * 0.1, dura: 0.28, vol: 0.35 }, { freq: freq * 4, em: i * 0.1, dura: 0.06, vol: 0.08 }]) },
  { id: 'bolha', nome: 'Bolha', descricao: 'Plop, subindo', toques: [{ freq: 300, ate: 900, em: 0, dura: 0.14, vol: 0.4 }, { freq: 420, ate: 1200, em: 0.16, dura: 0.12, vol: 0.3 }] },
  { id: 'suave', nome: 'Suave', descricao: 'Baixinho, para não assustar', toques: [{ freq: 440, em: 0, dura: 0.9, vol: 0.15 }, { freq: 554, em: 0.25, dura: 1, vol: 0.12 }] },
  { id: 'alerta', nome: 'Alerta', descricao: 'Bipes firmes, para não passar', toques: [0, 0.22, 0.44].map(em => ({ freq: 880, em, dura: 0.14, tipo: 'square' as const, vol: 0.12 })) },
];

const CHAVE_DO_SOM = 'nads-som-das-notificacoes';
const ouvintesDoSom = new Set<() => void>();
export function somEscolhido(): IdDoSom {
  try { const v = localStorage.getItem(CHAVE_DO_SOM) as IdDoSom | null; return v && SONS.some(x => x.id === v) ? v : 'campainha'; } catch { return 'campainha'; }
}
export function escolherSom(id: IdDoSom): void {
  try { localStorage.setItem(CHAVE_DO_SOM, id); } catch { /* vale só agora */ }
  ouvintesDoSom.forEach(f => f());
  tocar(id);
}
// desligar o som (Vitor, 10/12/2026: "coloca configuracoes ... so para desabilitar o som"): a aba segue piscando
const CHAVE_SEM_SOM = 'nads-notificacoes-sem-som';
export function somDesligado(): boolean { try { return localStorage.getItem(CHAVE_SEM_SOM) === '1'; } catch { return false; } }
export function desligarSom(sim: boolean): void {
  try { localStorage.setItem(CHAVE_SEM_SOM, sim ? '1' : '0'); } catch { /* vale só agora */ }
  ouvintesDoSom.forEach(f => f());
  if (!sim) tocar();
}
export function ouvirSom(f: () => void): () => void { ouvintesDoSom.add(f); return () => { ouvintesDoSom.delete(f); }; }

/** Toca o som escolhido (ou o pedido, na prévia da lista). */
export function tocar(id?: IdDoSom): void {
  if (!id && somDesligado()) return;
  id ??= somEscolhido();
  const som = SONS.find(x => x.id === id) || SONS[0];
  if (!som.toques.length) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    const a = audio;
    for (const n of som.toques) {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = n.tipo || 'sine';
      const t0 = a.currentTime + n.em;
      o.frequency.setValueAtTime(n.freq, t0);
      if (n.ate) o.frequency.exponentialRampToValueAtTime(n.ate, t0 + n.dura);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(n.vol ?? 0.35, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dura);
      o.connect(g).connect(a.destination);
      o.start(t0);
      o.stop(t0 + n.dura + 0.05);
    }
  } catch { /* sem som: ficam a aba piscando e a notificação */ }
}

// ---------- a aba piscando ----------

/** Quanto dura cada lado da piscada (Vitor, 16/12/2026: "tá muito rápido, deixa mais compassado e devagar"; era 0,9 s). */
const PISCADA_MS = 2500;

let pisca: { relogio: number; titulo: string; icone: string | null; texto: string } | null = null;
// quem pediu para piscar (a mesa e o sino das notificações; 10/12/2026): para só quando nenhum pede mais; o texto é o do último
const pedidos = new Map<string, string>();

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

/** Pisca o título e o ícone da aba até parar (dono: quem pede; a mesa é o padrão). */
export function piscarAba(texto: string, dono = 'mesa'): void {
  pedidos.set(dono, texto);
  if (pisca) { pisca.texto = texto; return; }
  const link = iconeDaAba();
  const alerta = iconeDeAlerta();
  let ligado = false;
  // sem o "(3) " das não lidas do WhatsApp (19/12/2026): ao parar, não volta uma contagem velha
  pisca = { relogio: 0, titulo: document.title.replace(/^\(\d+\) /, ''), icone: link?.href || null, texto };
  const estado = pisca;
  estado.relogio = window.setInterval(() => {
    ligado = !ligado;
    document.title = ligado ? '🔔 ' + estado.texto : estado.titulo;
    const l = iconeDaAba();
    if (l && alerta) l.href = ligado ? alerta : estado.icone || l.href;
  }, PISCADA_MS);
}

/** Para de piscar e devolve o título e o ícone (se outro ainda pede, segue com o texto dele). */
export function pararDePiscar(dono = 'mesa'): void {
  pedidos.delete(dono);
  if (!pisca) return;
  if (pedidos.size) { pisca.texto = [...pedidos.values()].pop() || pisca.texto; return; }
  window.clearInterval(pisca.relogio);
  document.title = pisca.titulo;
  const l = iconeDaAba();
  if (l && pisca.icone) l.href = pisca.icone;
  pisca = null;
}

// ---------- a notificação do sistema e o número no ícone ----------

const notificacoes = new Map<string, Notification>();

/** A notificação do sistema (só com a permissão; o tag troca a anterior da mesma chamada). fica: até clicar; sem isso, some sozinha. */
export function notificar(tag: string, titulo: string, texto: string, aoClicar: () => void, fica = true): void {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    notificacoes.get(tag)?.close();
    const n = new Notification(titulo, { body: texto, tag: 'nads-mesa-' + tag, requireInteraction: fica, silent: false });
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
  notificar('teste-da-mesa', 'Matheus chamou você na mesa', 'Teste do Chama: é assim que o supervisor é avisado.', () => window.focus());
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
