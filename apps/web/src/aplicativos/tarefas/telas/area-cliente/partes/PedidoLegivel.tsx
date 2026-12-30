// O pedido do cliente como se lê (29/12/2026: "A interface e do nads, apenas faca de como as informacoes chegam para o usuario
// da contabilidade"): a Área do Cliente manda o pedido num texto só, e aqui ele volta em campos. O recálculo vira a tabela das
// guias (imposto, competência, valor de hoje e o dia em que o cliente quer pagar); a admissão, as férias e a demissão, a lista
// "rótulo e valor" (a peça ent-dados do nads). O que não segue o formato continua como texto. Só desenha.
import { areaCliente as ac } from '@nads/core';
import type { ReactNode } from 'react';
import type { ChamadoNaEquipe } from '../../../dados/areaCliente';

/** O primeiro texto do cliente em campos; null quando o pedido é texto livre (aí vale o balão de sempre). */
export function pedidoLegivel(c: Pick<ChamadoNaEquipe, 'tipo' | 'titulo' | 'mensagens'>): ReactNode | null {
  const texto = c.mensagens.find(m => m.de === 'cliente')?.texto ?? '';
  if (ac.ehRecalculo(c)) {
    const guias = ac.guiasDoRecalculo(texto);
    if (!guias.length) return null;
    return (
      // o título da janela já diz "Recalcular 3 guias vencidas": aqui só a tabela
      <>
        <div className="table-wrap">
          <table className="table-compact">
            <thead><tr><th>Imposto</th><th>Competência</th><th className="num">Valor vencido</th><th>Pagar em</th></tr></thead>
            <tbody>
              {guias.map((g, i) => <tr key={i}><td className="wrap">{g.imposto}</td><td>{g.competencia}</td><td className="num">{g.valor}</td><td><b>{g.pagarEm}</b></td></tr>)}
            </tbody>
          </table>
        </div>
      </>
    );
  }
  const envio = ac.ehEnvioDeDocumentos(c) ? ac.envioDoTexto(texto) : null;
  if (envio) return <dl className="ent-dados">{envio.documentos.map((d, i) => <div key={i}><dt>{d.documento}</dt><dd>{d.arquivos.toLocaleString('pt-BR')} {d.arquivos === 1 ? 'arquivo' : 'arquivos'}</dd></div>)}</dl>;
  if (!ac.passosDoTipo(c.tipo).length) return null;
  const p = ac.pedidoEmCampos(texto);
  if (!p.campos.length) return null;
  return (
    <>
      <dl className="ent-dados">{p.campos.map(x => <div key={x.rotulo}><dt>{x.rotulo}</dt><dd>{x.valor}</dd></div>)}</dl>
      {p.resto && <p className="area-sol-texto" style={{ marginTop: 8 }}>{p.resto}</p>}
    </>
  );
}
