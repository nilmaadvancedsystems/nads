// A parte Impostos do Faturamento e impostos da Área do Cliente (23/11/2026; o dono: "a planilha da defis so que em dados
// para o cliente"; "impostos entram dentro do faturamento"): o total em guias ao lado do faturado e, embaixo, o mês a mês (o
// faturamento, a folha e cada imposto das guias). O ano e a planilha ficam no alto da tela. Só desenha: useImpostos.ts.
import { LogoExcel } from '@nads/ui';
import { Comparacao, Escolha } from '../partes/Escolha';
import { Fatos, Quadro, Reais } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import type { useImpostos } from './useImpostos';

type Impostos = ReturnType<typeof useImpostos>;
const vazia = <span className="cli-fat-vazia" aria-label="sem valor">·</span>;

/** O ano e a planilha, no lugar do mês e da planilha do faturamento. */
export const ControlesDosImpostos = ({ vm }: { vm: Impostos }) => (
  <>
    <Escolha rotulo="Ano" itens={vm.anos.map(a => ({ id: a, nome: String(a) }))} valor={vm.ano} onEscolher={vm.setAno} />
    {vm.temDado && <button type="button" className="btn cli-botao-excel" onClick={vm.baixar}><LogoExcel />Baixar planilha</button>}
  </>
);

export function ImpostosDoAno({ vm }: { vm: Impostos }) {
  return (
    <Quadro titulo={'Impostos em ' + vm.ano} className="inteiro">
      {!vm.temDado ? <Vazio icone="recibo" titulo={'Nada de ' + vm.ano + ' ainda'} texto="Quando o escritório enviar as guias, a folha e as notas do ano, o quadro aparece aqui." /> : (
        <>
          <div className="cli-fat-alto">
            <Comparacao agora={{ valor: vm.numeros.impostos || '—', rotulo: 'em guias emitidas' }} antes={vm.numeros.faturamento ? { valor: vm.numeros.faturamento, rotulo: 'faturado' } : null} />
            <Fatos itens={[
              { rotulo: 'Parte do faturado' + (vm.parteDe && ' (' + vm.parteDe + ')'), valor: vm.totais.porcento },
              { rotulo: 'Folha' + (vm.folhaDe && ' (' + vm.folhaDe + ')'), valor: vm.numeros.folha ? <Reais v={vm.numeros.folha} /> : '—' },
            ]} />
          </div>

          {/* no celular, um mês por linha: só o total e o %; tocar abre o detalhe (a tabela larga não cabe) */}
          <ul className="cli-fat-meses">
            {vm.linhas.map(l => (
              <li key={l.competencia}>
                <details>
                  <summary>
                    <span>{l.mes}{l.emAndamento && <small>em andamento</small>}</span>
                    <span className="num">{l.porcento && <small>{l.porcento}</small>}{l.total ?? <small>sem guias</small>}</span>
                  </summary>
                  <dl>
                    <div><dt>Faturamento</dt><dd>{l.faturamento ?? '—'}</dd></div>
                    <div><dt>Folha</dt><dd>{l.folha ?? '—'}</dd></div>
                    {vm.colunas.map((c, i) => l.impostos[i] && <div key={c}><dt>{c}</dt><dd>{l.impostos[i]}</dd></div>)}
                  </dl>
                </details>
              </li>
            ))}
            <li className="soma"><span>Total {vm.ano}</span><span className="num"><small>{vm.totais.porcento}</small>{vm.totais.total}</span></li>
          </ul>

          <div className="cli-fat-larga" role="region" aria-label="Impostos mês a mês" tabIndex={0}>
            <table className="cli-fat-tabela cli-fat-impostos">
              <thead>
                <tr>
                  <th>Mês</th><th className="num">Faturamento</th><th className="num">Folha</th>
                  {vm.colunas.map(c => <th key={c} className="num">{c}</th>)}
                  <th className="num">Total</th><th className="num">% do fat.</th>
                </tr>
              </thead>
              <tbody>
                {vm.linhas.map(l => (
                  <tr key={l.competencia}>
                    <td>{l.mes}{l.emAndamento && <small>em andamento</small>}</td>
                    <td className="num">{l.faturamento ?? vazia}</td>
                    <td className="num">{l.folha ?? vazia}</td>
                    {l.impostos.map((v, i) => <td key={vm.colunas[i]} className="num">{v ?? vazia}</td>)}
                    <td className="num total">{l.total ?? vazia}</td>
                    <td className="num parte">{l.porcento ?? vazia}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total {vm.ano}</td><td className="num">{vm.totais.faturamento}</td><td className="num">{vm.totais.folha}</td>
                  {vm.totais.impostos.map((v, i) => <td key={vm.colunas[i]} className="num">{v}</td>)}
                  <td className="num">{vm.totais.total}</td><td className="num">{vm.totais.porcento}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="cli-q-sub cli-fat-nota">As guias que o escritório emitiu, não o que foi pago. A folha é a base do FGTS.{vm.variasEmpresas ? ' As empresas deste acesso somadas.' : ''}</p>
        </>
      )}
    </Quadro>
  );
}
