// O celular por baixo do app da Área do Cliente (02/12/2026, o app Android com o Capacitor): abrir o arquivo (a guia, o
// documento, a planilha) no próprio Android — o PDF no leitor de PDF, o resto no "Compartilhar" (WhatsApp, Drive, salvar) —,
// o link de fora (WhatsApp, ligação) no app certo, o link da Área que abriu o app, o botão Voltar e a barra de cima do
// Android. No navegador (o site da Área), nada daqui roda: ehApp() é falso.
import { App } from '@capacitor/app';
import { Clipboard } from '@capacitor/clipboard';
import { Capacitor } from '@capacitor/core';
import { FileViewer } from '@capacitor/file-viewer';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

export const ehApp = () => Capacitor.isNativePlatform();

function base64(arquivo: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => falha(r.error || new Error('não deu para ler o arquivo'));
    r.readAsDataURL(arquivo);
  });
}

/** O nome do arquivo sem o que o Android não aceita no nome ("/", ":", "?"…). */
const nomeSeguro = (nome: string) => (nome || 'arquivo').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120);

/**
 * O "Baixar" no app: grava o arquivo no aparelho (a pasta do app, que o Android limpa sozinho) e abre — o PDF no leitor de PDF
 * do celular; o resto (e o PDF, se não houver leitor) no "Compartilhar" do Android, de onde a pessoa manda no WhatsApp ou salva.
 */
export async function abrirArquivoNoAparelho(nome: string, arquivo: Blob): Promise<void> {
  const caminho = 'arquivos/' + Date.now() + '-' + nomeSeguro(nome);
  const gravado = await Filesystem.writeFile({ path: caminho, data: await base64(arquivo), directory: Directory.Cache, recursive: true });
  const ehPdf = arquivo.type === 'application/pdf' || /\.pdf$/i.test(nome);
  if (ehPdf) {
    try {
      await FileViewer.openDocumentFromLocalPath({ path: gravado.uri.replace(/^file:\/\//, '') });
      return;
    } catch { /* sem leitor de PDF: vai pelo Compartilhar */ }
  }
  await Share.share({ title: nome, files: [gravado.uri], dialogTitle: 'Abrir ou mandar ' + nome });
}

/**
 * Os links de fora no app: o window.open da Área (o WhatsApp do escritório, a ligação) sai para o app certo do Android. A
 * aba em branco ou o endereço de arquivo (blob:) devolvem null — a Área então baixa o arquivo pelo "Baixar" (que, no app, abre).
 */
export function linksDeForaNoApp(): () => void {
  if (!ehApp()) return () => undefined;
  const original = window.open;
  window.open = ((url?: string | URL) => {
    const u = String(url || '');
    if (/^(https?:|tel:|mailto:|whatsapp:)/i.test(u)) window.location.href = u;
    return null;
  }) as typeof window.open;
  return () => { window.open = original; };
}

/** O link da Área que abriu o app (tocado no WhatsApp ou no e-mail), já com o app aberto ou não. */
export function aoAbrirPeloLink(f: (url: string) => void): () => void {
  if (!ehApp()) return () => undefined;
  void App.getLaunchUrl().then(l => { if (l?.url) f(l.url); }).catch(() => undefined);
  const h = App.addListener('appUrlOpen', e => f(e.url));
  return () => { void h.then(x => x.remove()); };
}

/** O botão Voltar do Android: quem cuida diz se fez alguma coisa (fechou o que estava aberto, voltou uma tela); se não, o app vai para trás. */
export function aoVoltar(fazer: () => boolean): () => void {
  if (!ehApp()) return () => undefined;
  const h = App.addListener('backButton', () => { if (!fazer()) void App.minimizeApp(); });
  return () => { void h.then(x => x.remove()); };
}

/** A barra de cima do Android da cor da Área (o texto claro ou escuro conforme o fundo). */
export function pintarBarraDeStatus(cor: string, fundoEscuro: boolean): void {
  if (!ehApp()) return;
  void StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined);
  void StatusBar.setBackgroundColor({ color: cor }).catch(() => undefined);
  void StatusBar.setStyle({ style: fundoEscuro ? Style.Dark : Style.Light }).catch(() => undefined);
}

/** O que está copiado no celular (o "Colar o link" da entrada): no app pelo Android; no navegador, pelo navegador (se deixar). */
export async function lerOQueEstaCopiado(): Promise<string> {
  try {
    if (ehApp()) return (await Clipboard.read()).value || '';
    return await navigator.clipboard.readText();
  } catch {
    return '';
  }
}
