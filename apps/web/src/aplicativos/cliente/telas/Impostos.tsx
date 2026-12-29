// A parte Impostos do Faturamento e impostos da Área do Cliente (23/11/2026; o dono: "a planilha da defis so que em dados
// para o cliente"; "impostos entram dentro do faturamento"): o total em guias e, embaixo, os meses que têm guia, mês a mês
// no ano inteiro, com o faturamento, a folha, cada imposto e a parte que o total deu (29/12/2026: "o outro tava bem melhor"; o dono escolheu a do ano inteiro). O ano e a planilha ficam no alto da tela. Só desenha: useImpostos.ts.
import { LogoExcel } from '@nads/ui';
import { Escolha } from '../partes/Escolha';
import { Quadro, Valor } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import type { useImpostos } from './useImpostos';

type Impostos = ReturnType<typeof useImpostos>;
const vazia = <span className="cli-fat-vazia" aria-label="sem valor">–</span>;

/** O ano e a planilha, no lugar do mês e da planilha do faturamento. */
export const ControlesDosImpostos = ({ vm }: { vm: Impostos }) => (
  <>
    <Escolha rotulo="Ano" itens={vm.anos.map(a => ({ id: a, nome: String(a) }))} valor={vm.ano} onEscolher={vm.setAno} />
    {vm.temDado && <button type="button" className="btn cli-botao-excel" onClick={vm.baixar}><LogoExcel />Baixar planilha</button>}
  </>
);

export function ImpostosDoAno({ vm }: { vm: Impostos }) {
  return (
    <Quadro titulo={'Impostos em ' + vm.ano} className="inteiro cli-fat-medicao">
      {!vm.linhas.length ? <Vazio icone="recibo" titulo={'Nenhuma guia de ' + vm.ano + ' ainda'} texto="Quando o escritório emitir as guias do ano, elas aparecem aqui mês a mês." /> : (
        <>
          <Valor v={vm.numeros.impostos} grande />
          <p className="cli-q-sub">{vm.leitura}</p>

          {/* no celular, um mês por linha: só o total; tocar abre as guias dele (a tabela larga não cabe) */}
          <ul className="cli-fat-meses">
            {vm.linhas.map(l => (
              <li key={l.competencia}>
                <details>
                  <summary><span>{l.mes}</span><span className="num">{l.total ?? <small>sem guia</small>}</span></summary>
                  <dl>{l.faturamento && <div><dt>Faturamento</dt><dd>{l.faturamento}</dd></div>}{l.folha && <div><dt>Folha</dt><dd>{l.folha}</dd></div>}{vm.colunas.map((c, i) => l.impostos[i] && <div key={c}><dt>{c}</dt><dd>{l.impostos[i]}</dd></div>)}</dl>
                </details>
              </li>
            ))}
          </ul>

          <div className="cli-fat-larga" role="region" aria-label="Impostos mês a mês" tabIndex={0} style={{ ['--meses' as string]: vm.linhas.length }}>
            <table className="cli-fat-tabela cli-fat-impostos">
              <thead><tr><th>Mês</th>{vm.temFaturamento && <th className="num">Faturamento</th>}{vm.temFolha && <th className="num">Folha</th>}{vm.colunas.map(c => <th key={c} className="num">{c}</th>)}<th className="num">Total</th>{vm.temFaturamento && <th className="num">% do fat.</th>}</tr></thead>
              <tbody>
                {vm.linhas.map(l => (
                  <tr key={l.competencia}>
                    <td>{l.mes}</td>
                    {vm.temFaturamento && <td className="num fraco">{l.faturamento ?? vazia}</td>}
                    {vm.temFolha && <td className="num fraco">{l.folha ?? vazia}</td>}
                    {l.impostos.map((v, i) => <td key={vm.colunas[i]} className="num">{v ?? vazia}</td>)}
                    <td className="num total">{l.total ?? vazia}</td>
                    {vm.temFaturamento && <td className="num">{l.parte ?? vazia}</td>}
                  </tr>
                ))}
              </tbody>
              {vm.linhas.length > 1 && <tfoot><tr><td>Total</td>{vm.temFaturamento && <td className="num">{vm.totais.faturamento}</td>}{vm.temFolha && <td className="num">{vm.totais.folha}</td>}{vm.totais.impostos.map((v, i) => <td key={vm.colunas[i]} className="num">{v}</td>)}<td className="num">{vm.totais.total}</td>{vm.temFaturamento && <td className="num">{vm.totais.parte}</td>}</tr></tfoot>}
            </table>
          </div>
          <p className="cli-q-sub cli-fat-nota">É o valor das guias emitidas pelo escritório, não o que já foi pago.{vm.temFolha ? ' A folha é a base do FGTS.' : ''}{vm.variasEmpresas ? ' As empresas deste acesso estão somadas.' : ''}</p>
        </>
      )}
    </Quadro>
  );
}
