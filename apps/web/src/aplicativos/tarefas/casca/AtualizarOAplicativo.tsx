// "Atualizar" no cabeçalho, dentro do aplicativo do Windows (22/12/2026, o dono: "tinha que aparecer na tela do nads"): só aparece
// com a versão nova já baixada; o clique fecha, instala e volta. No navegador e no aplicativo sem a ponte nova, nada.
import { useState, useSyncExternalStore } from 'react';
import { Icone } from '@nads/ui';

interface Ponte { versaoNova?: () => string; aoMudarVersao?: (f: () => void) => void; atualizar?: () => void }
const ponte = (): Ponte | undefined => (window as { nadszapApp?: Ponte }).nadszapApp;
const ouvintes = new Set<() => void>();
function assinar(f: () => void) {
  ouvintes.add(f);
  // a ponte guarda um só: ele chama todos
  ponte()?.aoMudarVersao?.(() => ouvintes.forEach(o => o()));
  return () => { ouvintes.delete(f); };
}

export function AtualizarOAplicativo() {
  const versao = useSyncExternalStore(assinar, () => ponte()?.versaoNova?.() || '');
  const [indo, setIndo] = useState(false);
  if (!versao) return null;
  return (
    <button type="button" className="btn btn-primary btn-sm" disabled={indo} onClick={() => { setIndo(true); ponte()?.atualizar?.(); }}
      title={'Versão ' + versao + ' do aplicativo pronta. Ele fecha e volta em alguns segundos.'}>
      <Icone nome="download" width={16} height={16} />{indo ? 'Atualizando…' : 'Atualizar'}
    </button>
  );
}
