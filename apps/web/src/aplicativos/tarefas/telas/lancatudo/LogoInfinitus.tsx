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

// o infinito do cabeçalho: duas voltas iguais, que se cruzam no meio sem quina
const VOLTA = 'M60 30C48 14 38 8 26 8C13 8 6 18 6 30S13 52 26 52C38 52 48 46 60 30C72 14 82 8 94 8C107 8 114 18 114 30S107 52 94 52C82 52 72 46 60 30Z';

/**
 * A marca do Infinitus no lugar do N (16/12/2026: "coloca no lugar no N um simbolo do infinito animado, bem premium"): o
 * traço apagado do infinito e uma luz correndo por ele, com a cauda, na cor do texto (preto e branco, como a marca). Quem pede
 * menos movimento no computador vê o infinito inteiro, parado.
 */
export function InfinitoAnimado() {
  return (
    <svg className="infinito-animado" viewBox="0 0 120 60" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="ia-trilho" d={VOLTA} />
      <path className="ia-luz ia-cauda" d={VOLTA} pathLength={100} />
      <path className="ia-luz ia-meio" d={VOLTA} pathLength={100} />
      <path className="ia-luz ia-ponta" d={VOLTA} pathLength={100} />
    </svg>
  );
}
