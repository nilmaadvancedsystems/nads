// As cores e as medidas do site da contabilidade no catálogo (23/12/2026: "coloca na parte de componentes do nads").
// Não há lista de cores escrita aqui: elas saem do começo do estilo.css do site (o bloco :root), lidas na hora. Cor nova
// ou valor trocado lá aparece aqui sozinho. Como é só o quadradinho da cor com o nome, vai na grade de cores do próprio
// catálogo (a mesma de "As cores do sistema"), sem quadro à parte.
import { useMemo } from 'react';
import { arquivoDoSite } from './arquivosDoSite';
import { FaltaNoSite } from './QuadroDoSite';
import { variaveisDoSite } from './recorte';

export function CoresDoSite() {
  const css = arquivoDoSite('estilo.css');
  const variaveis = useMemo(() => variaveisDoSite(css), [css]);
  if (!css) return <FaltaNoSite falta="pagina" seletor="estilo.css" />;
  if (!variaveis.length) return <FaltaNoSite falta="seletor" seletor=":root" arquivo="estilo.css" onde="catalogo/site/recorte.ts" />;
  const outras = variaveis.filter(v => !v.cor);
  return (
    <div className="cat-site-cores">
      <div className="cat-cores">
        {variaveis.filter(v => v.cor).map(v => <span key={v.nome} className="cat-cor"><i style={{ background: v.valor }} /><span>{v.nome}<small>{v.valor}</small></span></span>)}
      </div>
      {/* a letra, as margens e as sombras: sem quadradinho, só o nome e o valor */}
      {outras.length > 0 && <div className="cat-site-medidas">{outras.map(v => <code key={v.nome} className="cat-codigo-chip">{v.nome}: {v.valor}</code>)}</div>}
    </div>
  );
}
