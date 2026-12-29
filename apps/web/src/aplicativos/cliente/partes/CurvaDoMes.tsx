// A curva dos últimos meses no Início (28/12/2026, pela referência da Mercury): a linha fina de borda a borda, com a área clara
// embaixo. Passar o mouse, tocar ou usar as setas mostra o ponto, o mês e o valor.
import { useId, useState } from 'react';
import { caminhoSuave, type PontoDaCurva } from '../dados/painelDoInicio';

export function CurvaDoMes({ pontos, rotulo, marcado }: { pontos: readonly PontoDaCurva[]; rotulo: string; marcado?: string }) {
  const id = useId();
  const [foco, setFoco] = useState<number | null>(null);
  // o mês escolhido no alto fica marcado na linha; passar o mouse continua mostrando os outros
  const escolhido = pontos.findIndex(x => x.mes === marcado), aqui = foco ?? (escolhido < 0 ? null : escolhido);
  const ultimo = pontos.length - 1, i = Math.min(aqui ?? ultimo, ultimo), p = pontos[i];
  const linha = caminhoSuave(pontos);
  const perto = (ev: React.PointerEvent<HTMLDivElement>) => {
    const c = ev.currentTarget.getBoundingClientRect();
    setFoco(Math.max(0, Math.min(ultimo, Math.round(((ev.clientX - c.left) / c.width) * ultimo))));
  };
  return (
    <div className="cli-curva">
      <div className="cli-curva-area" role="slider" tabIndex={0} aria-label={rotulo} aria-valuemin={0} aria-valuemax={ultimo} aria-valuenow={i} aria-valuetext={p.dica + ': ' + p.valor}
        onPointerMove={perto} onPointerDown={perto} onPointerLeave={() => setFoco(null)} onBlur={() => setFoco(null)}
        onKeyDown={ev => {
          const passo = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
          if (passo) { ev.preventDefault(); setFoco(Math.max(0, Math.min(ultimo, i + passo))); }
        }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="cli-curva-de" /><stop offset="1" className="cli-curva-ate" /></linearGradient></defs>
          <path d={linha + 'L100,100L0,100Z'} fill={'url(#' + id + ')'} />
        </svg>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path className="cli-curva-linha" d={linha} /></svg>
        {aqui != null && <span className="cli-curva-guia" style={{ left: p.x + '%' }} aria-hidden="true" />}
        {aqui != null && <span className="cli-curva-ponto" style={{ left: p.x + '%', top: p.y + '%' }} aria-hidden="true" />}
        {foco != null && <span className={'cli-curva-dica' + (p.x < 15 ? ' esq' : p.x > 85 ? ' dir' : '')} style={{ left: p.x + '%', top: p.y + '%' }} aria-hidden="true"><small>{p.dica}</small><b>{p.valor}</b></span>}
      </div>
      <div className="cli-curva-meses" aria-hidden="true">{pontos.map((x, k) => k > 0 && k < ultimo && (pontos.length < 7 || k % 2 === 1) && <span key={x.mes} className={k === aqui ? 'aqui' : ''} style={{ left: x.x + '%' }}>{x.rotulo}</span>)}</div>
    </div>
  );
}
