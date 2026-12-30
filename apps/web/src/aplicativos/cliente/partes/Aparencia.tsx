// A aparência da Área do Cliente (13/11/2026): Claro e Escuro para todos ("deixa escuro e claro apenas") e o OLED (o escuro
// com o preto puro) só no modo desenvolvedor do nads ("a OLED fica para dev"), no pé do menu. Desde 29/12/2026 é a
// chave do eclipse (ChaveClaroEscuro), com o OLED num botão ao lado. Claro e escuro usam o tema do nads (useTema); o OLED liga o escuro e o data-oled. O modo dev é a marca data-dev no <html> (o
// nads põe ao ligar): o site do cliente nunca tem, e a Área do Cliente não leva o módulo do modo dev da equipe.
import { useTema } from '@nads/ui';
import { useState, useSyncExternalStore } from 'react';
import { aplicarOled, guardarOled, lerOled } from '../dados/aparencia';
import { ChaveClaroEscuro } from './ChaveClaroEscuro';
import { trocarAosPoucos } from './movimento';

const emModoDev = () => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-dev');
function assinarModoDev(aoMudar: () => void) {
  const o = new MutationObserver(aoMudar);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-dev'] });
  return () => o.disconnect();
}
const escuroNoSistema = () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

// já ao carregar, antes de desenhar: o preto puro só com o modo dev (sem piscar o cinza antes do preto)
aplicarOled(lerOled() && emModoDev());

type Opcao = 'light' | 'dark' | 'oled';

export function Aparencia({ recolhida }: { recolhida?: boolean }) {
  const [tema, mudarTema] = useTema();
  const dev = useSyncExternalStore(assinarModoDev, emModoDev, () => false);
  const [oledGuardado, setOled] = useState(lerOled);
  const oled = oledGuardado && dev;
  // desligou o modo dev com o OLED escolhido: volta ao escuro normal
  if (!dev && typeof document !== 'undefined' && document.documentElement.hasAttribute('data-oled')) aplicarOled(false);
  const atual: Opcao = oled ? 'oled' : tema === 'system' ? (escuroNoSistema() ? 'dark' : 'light') : tema;
  const escolher = (o: Opcao) => {
    const ligar = o === 'oled';
    setOled(ligar);
    guardarOled(ligar);
    aplicarOled(ligar);
    mudarTema(ligar ? 'dark' : o);
  };
  const escuro = atual !== 'light';
  return (
    <div className={'cli-aparencia' + (recolhida ? ' recolhida' : '')}>
      {!recolhida && <span className="cli-aparencia-rotulo">Aparência</span>}
      {dev && (
        <button type="button" aria-pressed={oled} title="OLED (preto puro) · só no modo desenvolvedor" className={'cli-aparencia-oled' + (oled ? ' ativa' : '')}
          onClick={() => trocarAosPoucos(() => escolher(oled ? 'dark' : 'oled'))}>OLED</button>
      )}
      <ChaveClaroEscuro escuro={escuro} recolhida={recolhida} mudar={e => escolher(e ? 'dark' : 'light')} />
    </div>
  );
}
