// A faixa das abas do nads (Vitor, 08/12/2026), no alto do cabeçalho da Casca: as telas que a pessoa deixou abertas, uma por aba,
// com o ×. Quem diz quais são é o aplicativo (a Tarefas: casca/TelasAbertas.tsx), pelo AbasDaCasca. Com uma só, não aparece.
import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { Icone, type NomeIcone } from './icones';
import { LogoDrive, LogoGmail, LogoWhatsApp } from './logos';

export interface AbaDaCasca { id: number; nome: string; dica: string; icone: NomeIcone; marca?: 'drive' | 'gmail' | 'minimum' | 'whatsapp'; ativa: boolean }
export const AbasDaCasca = createContext<{ abas: readonly AbaDaCasca[]; abrir: (id: number) => void; fechar: (id: number) => void } | null>(null);

/** O elemento é de uma aba escondida (a tela dela continua na página, sem aparecer)? */
export const emAbaEscondida = (el: Element): boolean => !!el.closest('[data-aba-escondida]');

export function FaixaDasAbas() {
  const vm = useContext(AbasDaCasca);
  const faixa = useRef<HTMLElement>(null);
  const ativa = vm?.abas.find(a => a.ativa)?.id;
  const quantas = vm?.abas.length ?? 0;
  // com muitas abas a faixa rola para o lado: a da tela fica à vista
  useLayoutEffect(() => {
    const f = faixa.current;
    const el = f?.querySelector<HTMLElement>('.aba-aberta.active');
    if (!f || !el) return;
    const r = el.getBoundingClientRect(), dela = f.getBoundingClientRect();
    if (r.left < dela.left + 16) f.scrollLeft += r.left - dela.left - 16;
    else if (r.right > dela.right - 16) f.scrollLeft += r.right - dela.right + 16;
  }, [ativa, quantas]);
  if (!vm || quantas < 2) return null;
  return (
    <nav ref={faixa} className="abas-abertas" aria-label="Abas abertas">
      {vm.abas.map(a => (
        // o botão do meio do mouse fecha, como no navegador
        <div key={a.id} className={'aba-aberta' + (a.ativa ? ' active' : '')} onAuxClick={e => { if (e.button === 1) { e.preventDefault(); vm.fechar(a.id); } }}>
          <button type="button" className="aba-aberta-ir" title={a.dica} aria-current={a.ativa ? 'page' : undefined} onClick={() => vm.abrir(a.id)}>
            {a.marca === 'drive' ? <LogoDrive cor /> : a.marca === 'gmail' ? <LogoGmail /> : a.marca === 'whatsapp' ? <LogoWhatsApp /> : a.marca === 'minimum' ? <span className="logo-minimum aba-aberta-m" aria-hidden="true">m</span> : <Icone nome={a.icone} />}
            <span>{a.nome}</span>
          </button>
          <button type="button" className="aba-aberta-x" title="Fechar a aba" aria-label={'Fechar a aba ' + a.nome} onClick={() => vm.fechar(a.id)}><Icone nome="x" /></button>
        </div>
      ))}
    </nav>
  );
}
