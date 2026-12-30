// Os downloads no cabeçalho, dentro do aplicativo do Windows (30/12/2026): abre a lista, que é do aplicativo (programas/
// nadszap-windows/baixar.js). Só aparece quando há o que mostrar. No navegador e no aplicativo sem a ponte nova, nada.
import { useSyncExternalStore } from 'react';
import { Icone } from '@nads/ui';

interface Resumo { baixando: number; andamento: number; tem: number }
interface Ponte { downloads?: () => Resumo; aoMudarDownloads?: (f: () => void) => void; abrirDownloads?: () => void }
const ponte = (): Ponte | undefined => (window as { nadszapApp?: Ponte }).nadszapApp;
const ouvintes = new Set<() => void>();
function assinar(f: () => void) {
  ouvintes.add(f);
  // a ponte guarda um só: ele chama todos
  ponte()?.aoMudarDownloads?.(() => ouvintes.forEach(o => o()));
  return () => { ouvintes.delete(f); };
}
/** "3|45": quantos baixando e o quanto já foi; '' = nada para mostrar. Um texto só, para a tela não refazer à toa. */
function situacao(): string {
  const r = ponte()?.downloads?.();
  if (!r?.tem) return '';
  return r.baixando + '|' + (r.andamento >= 0 && r.andamento <= 1 ? Math.round(r.andamento * 100) : '');
}

export function BotaoDosDownloads() {
  const agora = useSyncExternalStore(assinar, situacao);
  if (!agora) return null;
  const [baixando, foi] = agora.split('|');
  const texto = baixando === '0' ? 'Downloads' : 'Baixando ' + baixando + (baixando === '1' ? ' arquivo' : ' arquivos') + (foi ? ', ' + foi + '%' : '');
  return (
    <button type="button" className="icon-btn botao-downloads" aria-label={texto} title={texto + ' (Ctrl + J)'} onClick={() => ponte()?.abrirDownloads?.()}>
      <Icone nome="download" width={18} height={18} />
      {baixando !== '0' && <span className="botao-downloads-barra" aria-hidden="true"><i style={{ width: (foi || 100) + '%' }} /></span>}
    </button>
  );
}
