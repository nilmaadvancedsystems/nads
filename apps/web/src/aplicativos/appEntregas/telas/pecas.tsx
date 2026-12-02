// As peças pequenas das telas do app do Entregas (02/12/2026): o anel do progresso, o mês com ‹ › e a busca.
import { Icone } from '@nads/ui';

/** O anel: a fração cheia em verde, o número no meio. */
export function Anel({ fracao, numero, legenda, tamanho = 72 }: { fracao: number; numero: string; legenda: string; tamanho?: number }) {
  const r = 26, volta = 2 * Math.PI * r;
  return (
    <div className="appx-anel-caixa" style={{ width: tamanho, height: tamanho }}>
      <svg className="appx-anel" viewBox="0 0 64 64" aria-hidden="true" style={{ width: tamanho, height: tamanho }}>
        <circle cx="32" cy="32" r={r} className="appx-anel-fundo" />
        <circle cx="32" cy="32" r={r} className="appx-anel-cheio" strokeDasharray={volta} strokeDashoffset={volta * (1 - Math.max(0, Math.min(1, fracao)))} />
      </svg>
      <span className="appx-anel-numero"><b>{numero}</b><small>{legenda}</small></span>
    </div>
  );
}

/** O mês com ‹ e ›. */
export function MesComSetas({ mes, anterior, proximo }: { mes: string; anterior: () => void; proximo: () => void }) {
  return (
    <div className="appx-mes">
      <button type="button" className="appx-botao-redondo" aria-label="Mês anterior" onClick={anterior}><Icone nome="chevronLeft" /></button>
      <b>{mes}</b>
      <button type="button" className="appx-botao-redondo" aria-label="Próximo mês" onClick={proximo}><Icone nome="chevronRight" /></button>
    </div>
  );
}

/** A busca: o poço com a lupa e o ✕ para limpar. */
export function Busca({ valor, mudar, dica, rotulo }: { valor: string; mudar: (v: string) => void; dica: string; rotulo: string }) {
  return (
    <label className="appx-busca"><Icone nome="search" />
      <input type="search" enterKeyHint="search" placeholder={dica} aria-label={rotulo} value={valor} onChange={e => mudar(e.target.value)} />
      {valor && <button type="button" aria-label="Limpar a busca" onClick={() => mudar('')}><Icone nome="x" /></button>}
    </label>
  );
}
