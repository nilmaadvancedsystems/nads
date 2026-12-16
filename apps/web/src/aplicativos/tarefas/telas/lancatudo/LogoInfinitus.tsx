// A marca do Infinitus, o novo nome do Extratudo (16/12/2026: "o nome vai ser Infinitus"; "pega um ícone"; "deixa em preto e
// branco"; "deixa no estilo do minimum"): como a do minimum, a palavra numa serifada bem pesada, na cor do texto. No ícone das
// abas e do menu de apps, só a letra "i" (o "m" do minimum).
import { Icone } from '@nads/ui';

/** O ícone pequeno (o infinito, na cor do texto), onde cabe só um ícone. */
export function MarcaInfinitus({ tamanho = 18, className }: { tamanho?: number; className?: string }) {
  return <Icone nome="infinito" width={tamanho} height={tamanho} className={'infinitus-marca' + (className ? ' ' + className : '')} />;
}

/** A palavra na serifada pesada, como a do minimum (16/12/2026: "deixa na fonte antiga"); a aba e o menu usam a mesma fonte. */
export function LogoInfinitus({ className }: { tamanho?: number; className?: string }) {
  return <span className={'logo-minimum infinitus-logo' + (className ? ' ' + className : '')} role="img" aria-label="Infinitus">infinitus</span>;
}

// o infinito do cabeçalho: a lemniscata de verdade (simétrica, as voltas redondas e o cruzamento suave no meio), 16/12/2026: "dá uma
// melhorada nesse símbolo do infinito"
const VOLTA = 'M112.0 30.0L111.7 34.6L110.7 38.9L109.1 42.9L107.1 46.4L104.6 49.4L101.9 51.6L99.0 53.3L96.0 54.3L93.0 54.8L90.1 54.7L87.2 54.3L84.5 53.4L81.9 52.2L79.4 50.8L77.1 49.2L74.9 47.4L72.7 45.4L70.7 43.4L68.8 41.3L67.0 39.1L65.2 36.8L63.4 34.6L61.7 32.3L60.0 30.0L58.3 27.7L56.6 25.4L54.8 23.2L53.0 20.9L51.2 18.7L49.3 16.6L47.3 14.6L45.1 12.6L42.9 10.8L40.6 9.2L38.1 7.8L35.5 6.6L32.8 5.7L29.9 5.3L27.0 5.2L24.0 5.7L21.0 6.7L18.1 8.4L15.4 10.6L12.9 13.6L10.9 17.1L9.3 21.1L8.3 25.4L8.0 30.0L8.3 34.6L9.3 38.9L10.9 42.9L12.9 46.4L15.4 49.4L18.1 51.6L21.0 53.3L24.0 54.3L27.0 54.8L29.9 54.7L32.8 54.3L35.5 53.4L38.1 52.2L40.6 50.8L42.9 49.2L45.1 47.4L47.3 45.4L49.3 43.4L51.2 41.3L53.0 39.1L54.8 36.8L56.6 34.6L58.3 32.3L60.0 30.0L61.7 27.7L63.4 25.4L65.2 23.2L67.0 20.9L68.8 18.7L70.7 16.6L72.7 14.6L74.9 12.6L77.1 10.8L79.4 9.2L81.9 7.8L84.5 6.6L87.2 5.7L90.1 5.3L93.0 5.2L96.0 5.7L99.0 6.7L101.9 8.4L104.6 10.6L107.1 13.6L109.1 17.1L110.7 21.1L111.7 25.4Z';

/**
 * A marca do Infinitus no lugar do N (16/12/2026: "coloca no lugar no N um simbolo do infinito animado, bem premium"): o
 * traço apagado do infinito e uma luz correndo por ele, com a cauda, na cor do texto (preto e branco, como a marca). Quem pede
 * menos movimento no computador vê o infinito inteiro, parado.
 */
export function InfinitoAnimado() {
  return (
    <svg className="infinito-animado" viewBox="0 0 120 60" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="ia-trilho" d={VOLTA} />
      {/* a luz: quatro pedaços que somem aos poucos (a cauda) e a ponta, que brilha */}
      <path className="ia-luz ia-c1" d={VOLTA} pathLength={100} />
      <path className="ia-luz ia-c2" d={VOLTA} pathLength={100} />
      <path className="ia-luz ia-c3" d={VOLTA} pathLength={100} />
      <path className="ia-luz ia-ponta" d={VOLTA} pathLength={100} />
    </svg>
  );
}
