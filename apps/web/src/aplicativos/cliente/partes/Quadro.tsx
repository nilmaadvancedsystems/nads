// As peças dos painéis da Área do Cliente (28/12/2026, a referência que o dono aprovou é a tela da Mercury): o quadro com o nome
// em cima e as ações à direita, o número leve com os centavos no alto, os fatos lado a lado, a linha com a logo e o valor, a faixa
// fina e as pílulas de ação. Todas as telas usam estas, para saírem iguais. O estilo fica em quadro.css.
import './quadro.css';
import { formatos } from '@nads/core';
import { Icone, type NomeIcone } from '@nads/ui';
import type { ReactNode } from 'react';
import { partesDoValor } from '../dados/painelDoInicio';
import { useNumeroQueRola } from './numeroQueRola';
import { NumeroQueSobe } from './NumeroQueSobe';

/** Os reais já escritos ("R$ 1.284,37") também se partem nos centavos. */
const partes = (v: number | string) => { if (typeof v === 'number') return partesDoValor(v); const m = /^(.*\d)(,\d\d)$/.exec(v); return { inteiro: m?.[1] ?? v, centavos: m?.[2] ?? '' }; };

/** O número do quadro. Um valor em reais leva os centavos pequenos no alto; qualquer outro texto sai como veio. `unidade` diz o que
 *  ele conta ("5 ativos"). `rola`: o nome dele, para rolar do valor de antes até o novo (29/12/2026), também na troca de empresa. */
export function Valor({ rola, ...x }: DoValor & { rola?: string }) { return rola ? <ValorQueRola {...x} nome={rola} /> : <ValorParado {...x} />; }
interface DoValor { v: number | string; grande?: boolean; unidade?: string; /** sobe de zero ao abrir */ conta?: boolean; className?: string }
const ValorQueRola = ({ nome, ...x }: DoValor & { nome: string }) => <ValorParado {...x} v={useNumeroQueRola(x.v, nome)} />;
function ValorParado({ v, grande, unidade, conta, className = '' }: DoValor) {
  const p = partes(v);
  return <strong className={'cli-q-valor' + (grande ? ' grande' : '') + (className ? ' ' + className : '')}>{conta ? <NumeroQueSobe texto={p.inteiro} /> : p.inteiro}{p.centavos && <small>{p.centavos}</small>}{unidade && <span className="cli-q-unidade"> {unidade}</span>}</strong>;
}

/** O quadro. Com `onAbrir`, o nome vira o botão que abre a tela dele (recebe o quadro, para ele crescer até ela). */
export function Quadro({ titulo, onAbrir, acoes, className = '', children }: { titulo?: ReactNode; onAbrir?: (quadro: HTMLElement | null) => void; acoes?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={'card cli-q ' + className}>
      {(titulo || acoes) && (
        <header className="cli-q-topo">
          {titulo && <h2>{onAbrir ? <button type="button" onClick={e => onAbrir(e.currentTarget.closest<HTMLElement>('.cli-q'))}>{titulo}<Icone nome="chevronRight" width={14} height={14} /></button> : titulo}</h2>}
          {acoes && <span className="cli-q-acoes">{acoes}</span>}
        </header>
      )}
      {children}
    </section>
  );
}

export interface Fato { rotulo: string; valor: ReactNode; /** a bolinha da faixa que ele explica */ cor?: string; tom?: 'atencao' | 'ruim' | 'bom' }

/** Os números menores, lado a lado: o rótulo em cima e o valor embaixo. */
export const Fatos = ({ itens, className = '' }: { itens: readonly Fato[]; className?: string }) => (
  <dl className={'cli-q-fatos' + (className ? ' ' + className : '')}>
    {itens.map(x => <div key={x.rotulo}><dt>{x.cor && <i className={'cor-' + x.cor} aria-hidden="true" />}{x.rotulo}</dt><dd className={x.tom ? 't-' + x.tom : undefined}>{x.valor}</dd></div>)}
  </dl>
);

/** O pé do quadro: um fato à esquerda e o "Ver" à direita. */
export const PeDoQuadro = ({ rotulo, valor, ver = 'Ver', onVer }: { rotulo: string; valor: ReactNode; ver?: string; onVer: () => void }) => (
  <footer className="cli-q-pe">
    <span><small>{rotulo}</small><b>{valor}</b></span>
    <button type="button" className="cli-q-ver" onClick={onVer}>{ver}<Icone nome="chevronRight" width={14} height={14} /></button>
  </footer>
);

/** A linha da lista: a logo (ou o rosto), o nome e o valor à direita. Com `onAbrir`, a linha toda é o botão. */
export function LinhaDoQuadro({ marca, nome, sub, meio, valor, tom, onAbrir, dica }: { marca?: ReactNode; nome: ReactNode; sub?: ReactNode; meio?: ReactNode; valor?: ReactNode; tom?: string; onAbrir?: () => void; dica?: string }) {
  const dentro = <>
    {marca && <span className="cli-q-marca" aria-hidden="true">{marca}</span>}
    <span className="cli-q-nome"><b>{nome}</b>{sub && <small>{sub}</small>}</span>
    {meio}
    {valor != null && <span className={'cli-q-num' + (tom ? ' t-' + tom : '')}>{valor}</span>}
  </>;
  return <li>{onAbrir ? <button type="button" className="cli-q-linha" title={dica} onClick={onAbrir}>{dentro}</button> : <div className="cli-q-linha" title={dica}>{dentro}</div>}</li>;
}

export const ListaDoQuadro = ({ children, className = '' }: { children: ReactNode; className?: string }) => <ul className={'cli-q-lista' + (className ? ' ' + className : '')}>{children}</ul>;

/** A faixa fina, inteira ou em pedaços. */
export const Faixa = ({ partes }: { partes: readonly { id: string; parte: number }[] }) => (
  <div className="cli-q-faixa" aria-hidden="true">{partes.map(p => <i key={p.id} className={'cor-' + p.id} style={{ width: p.parte + '%' }} />)}</div>
);

/** Um valor em reais dentro de um fato ou de uma linha: os centavos do mesmo tamanho (29/12/2026: "quando é pequeno não fica legal"); no alto, só no número grande (Valor). */
export const Reais = ({ v }: { v: number | string }) => <>{typeof v === 'number' ? formatos.reais(v) : v}</>;

/** As ações da tela, em pílulas, embaixo do nome dela: só a primeira tem cor. */
export const Pilulas = ({ itens }: { itens: readonly { id: string; rotulo: string; icone: NomeIcone; onClick: () => void; classe?: string }[] }) => (
  <div className="cli-q-pilulas" role="group" aria-label="Ações">
    {itens.map((x, i) => <button key={x.id} type="button" className={'cli-q-pilula' + (i ? '' : ' principal') + (x.classe ? ' ' + x.classe : '')} onClick={x.onClick}><Icone nome={x.icone} width={15} height={15} />{x.rotulo}</button>)}
  </div>
);
