// O celular por baixo do app do Entregas (01/12/2026, o app Android com o Capacitor): os avisos do Android (a permissão, o
// código do aparelho, o aviso que chega com o app aberto e o toque no aviso), o botão Voltar e a volta do app para a frente.
// A câmera e a localização não passam por aqui: o app libera as do próprio navegador (o <input capture> da foto e o
// navigator.geolocation da parada continuam iguais ao site). Fora do app (o site no navegador), tudo aqui não faz nada.
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { PushNotifications } from '@capacitor/push-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';

/** O canal dos avisos (o mesmo do AndroidManifest: o aviso que chega com o app fechado usa este). */
export const CANAL_DOS_AVISOS = 'entregas';

export const ehApp = () => Capacitor.isNativePlatform();

export interface AvisoQueChegou { titulo: string; texto: string }

export type PermissaoDosAvisos = 'sim' | 'nao' | 'perguntar' | 'fora-do-app' | 'falhou';

const CHAVE_DO_CODIGO = 'nads-app-entregas|codigo-dos-avisos';

/** O último código que este celular registrou (para o sair da conta tirar da lista); '' se nenhum. */
export function codigoDesteAparelho(): string {
  try { return localStorage.getItem(CHAVE_DO_CODIGO) || ''; } catch { return ''; }
}

export interface LigacaoDosAvisos {
  /** a pessoa negou os avisos no Android (o app mostra como ligar nas configurações) */
  permissao: PermissaoDosAvisos;
  desligar(): void;
}

/**
 * Liga os avisos: cria o canal (som e vibração, prioridade alta), pede a permissão (uma vez; o Android lembra), registra o
 * aparelho e entrega o código dele (que vai para usuarios/{uid}.fcmTokens). O aviso que chega com o app aberto não aparece
 * na barra do Android: vai para aoChegar (a tela mostra). O toque no aviso só abre o app (a rota já está ao vivo).
 */
export async function ligarAvisos(aoCodigo: (token: string) => void, aoChegar: (a: AvisoQueChegou) => void, aoFalhar: () => void): Promise<LigacaoDosAvisos> {
  if (!ehApp()) return { permissao: 'fora-do-app', desligar: () => undefined };
  const ouvintes: PluginListenerHandle[] = [];
  const desligar = () => { ouvintes.splice(0).forEach(o => void o.remove()); };
  try {
    await PushNotifications.createChannel({ id: CANAL_DOS_AVISOS, name: 'Entregas', description: 'Parada nova na rota e tarefa nova', importance: 5, visibility: 1, vibration: true, lights: true });
  } catch { /* Android antigo (sem canal): segue com o padrão */ }
  let estado = (await PushNotifications.checkPermissions()).receive;
  if (estado === 'prompt' || estado === 'prompt-with-rationale') estado = (await PushNotifications.requestPermissions()).receive;
  if (estado !== 'granted') return { permissao: estado === 'denied' ? 'nao' : 'perguntar', desligar };
  ouvintes.push(
    await PushNotifications.addListener('registration', t => {
      try { localStorage.setItem(CHAVE_DO_CODIGO, t.value); } catch { /* sem armazenamento: o sair não tira da lista */ }
      aoCodigo(t.value);
    }),
    // o registro pode falhar depois do register() (sem internet, sem os serviços do Google): não dizer "Ligados"
    await PushNotifications.addListener('registrationError', () => aoFalhar()),
    // o robô manda o texto no aviso e também nos dados (titulo, corpo: o mesmo envio serve ao navegador)
    await PushNotifications.addListener('pushNotificationReceived', n => {
      const d = (n.data || {}) as Record<string, unknown>;
      aoChegar({ titulo: n.title || String(d.titulo || 'Entregas'), texto: n.body || String(d.corpo || '') });
    }),
  );
  await PushNotifications.register();
  return { permissao: 'sim', desligar };
}

/**
 * O botão Voltar do Android: quem cuida diz se fechou alguma coisa (uma janela aberta); se não, o app vai para trás (como
 * o Início), sem fechar — ao voltar, a rota está como ficou.
 */
export function aoVoltar(fecharAlgo: () => boolean): () => void {
  if (!ehApp()) return () => undefined;
  const h = App.addListener('backButton', () => { if (!fecharAlgo()) void App.minimizeApp(); });
  return () => { void h.then(x => x.remove()); };
}

/** O toque que o celular dá: leve (um botão), sucesso (entrega confirmada), erro (faltou algo). */
export function vibrar(tipo: 'leve' | 'sucesso' | 'erro'): void {
  if (!ehApp()) return;
  const feito = tipo === 'leve' ? Haptics.impact({ style: ImpactStyle.Light })
    : Haptics.notification({ type: tipo === 'sucesso' ? NotificationType.Success : NotificationType.Error });
  void feito.catch(() => undefined);
}

/** A barra de cima do Android (a hora, a bateria) da cor do topo do app, com o texto claro ou escuro conforme o fundo. */
export function pintarBarraDeStatus(cor: string, fundoEscuro: boolean): void {
  if (!ehApp()) return;
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: cor }).catch(() => undefined);
  void StatusBar.setStyle({ style: fundoEscuro ? Style.Dark : Style.Light }).catch(() => undefined);
}

/**
 * Abre fora do app (o mapa, a ligação). No app, o Capacitor não deixa a tela sair do app: todo endereço de fora vira um
 * "abrir com" do Android, que leva ao app certo (Google Maps ou Waze, o discador). No navegador, o mapa abre numa aba nova.
 */
export function abrirFora(link: string): void {
  if (ehApp() || link.startsWith('tel:')) window.location.href = link;
  else window.open(link, '_blank', 'noopener');
}

/** Avisa quando o app volta para a frente (a pessoa abriu de novo o app que estava atrás); devolve como parar. */
export function aoVoltarParaAFrente(f: () => void): () => void {
  if (!ehApp()) return () => undefined;
  let ouvinte: PluginListenerHandle | null = null;
  let parou = false;
  void App.addListener('resume', f).then(o => { if (parou) void o.remove(); else ouvinte = o; });
  return () => { parou = true; void ouvinte?.remove(); };
}
