// A pasta que guarda o que o cliente mandou (29/12/2026), dentro da caixa de soltar arquivos: a folha encolhe de onde foi
// solta até ficar em cima da pasta, entra quando o arquivo foi, e a pasta fecha com o sinal de certo. Só o desenho: cada
// peça tem um lugar por fase e vai de onde estiver até ele (pastaDoEnvio.css). O tempo está no usePastaDoEnvio.ts.
import type { CSSProperties } from 'react';
import { formatoPeloNome } from '../dados/biblioteca';
import { IconeDoArquivo } from './IconeDoArquivo';
import type { CenaDoEnvio } from './usePastaDoEnvio';
import './pastaDoEnvio.css';

/** quantas folhas aparecem esperando a vez */
const NA_FILA = 3;

export function PastaDoEnvio({ cena }: { cena: CenaDoEnvio }) {
  const { fase, nomes, dentro, de } = cena;
  const total = nomes.length;
  const agora = nomes[Math.min(dentro, total - 1)];
  const recado = fase === 'guardou' || (fase === 'saindo' && dentro >= total) ? (total === 1 ? 'Recebemos o arquivo' : 'Recebemos os ' + total + ' arquivos')
    : fase === 'falhou' || fase === 'saindo' ? 'Não foi' : total === 1 ? 'Enviando ' + agora : 'Enviando ' + Math.min(dentro + 1, total) + ' de ' + total;
  return (
    <div className={'cli-guardar ' + fase + (dentro >= total ? ' cheia' : '')} style={{ '--de-x': de.x + 'px', '--de-y': de.y + 'px' } as CSSProperties}>
      <div className="pasta-cena" aria-hidden="true">
        <svg className="pasta-fundo" viewBox="0 0 96 76" width="96" height="76"><path d="M4 14a9 9 0 0 1 9-9h19a9 9 0 0 1 7 3.3l3.6 4.4a9 9 0 0 0 7 3.3H83a9 9 0 0 1 9 9v38a9 9 0 0 1-9 9H13a9 9 0 0 1-9-9Z" /></svg>
        {nomes.map((n, i) => (
          <span key={i} className={'pasta-folha' + (i < dentro ? ' dentro' : i - dentro >= NA_FILA ? ' longe' : '')} style={{ '--vez': Math.max(0, Math.min(i - dentro, NA_FILA)), '--i': Math.min(i, NA_FILA), zIndex: i < dentro ? 1 : 1 + Math.max(1, NA_FILA + 1 - (i - dentro)) } as CSSProperties}>
            <span className="pasta-boia"><IconeDoArquivo formato={formatoPeloNome(n)} tamanho={46} /></span>
          </span>
        ))}
        <svg className="pasta-frente" viewBox="0 0 96 76" width="96" height="76"><path d="M4 33a9 9 0 0 1 9-9h70a9 9 0 0 1 9 9v30a9 9 0 0 1-9 9H13a9 9 0 0 1-9-9Z" /></svg>
        <svg className="pasta-certo" viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="11" /><path pathLength="1" d="m7 12.4 3.4 3.4 6.8-7.4" /></svg>
      </div>
      <p className="pasta-recado" role="status">{recado}</p>
    </div>
  );
}
