// A marca do Infinitus, o novo nome do Extratudo (16/12/2026: "o nome vai ser Infinitus"; "pega um ícone"; "deixa em preto e
// branco"; "deixa no estilo do minimum"): como a do minimum, a palavra numa serifada bem pesada, na cor do texto. No ícone das
// abas e do menu de apps, só a letra "i" (o "m" do minimum).
import { Icone } from '@nads/ui';

/** O ícone pequeno (o infinito, na cor do texto), onde cabe só um ícone. */
export function MarcaInfinitus({ tamanho = 18, className }: { tamanho?: number; className?: string }) {
  return <Icone nome="infinito" width={tamanho} height={tamanho} className={'infinitus-marca' + (className ? ' ' + className : '')} />;
}

/** A palavra, como a logo do minimum (a lateral do módulo). */
export function LogoInfinitus({ className }: { tamanho?: number; className?: string }) {
  return <span className={'logo-minimum infinitus-logo' + (className ? ' ' + className : '')} role="img" aria-label="Infinitus">infinitus</span>;
}
