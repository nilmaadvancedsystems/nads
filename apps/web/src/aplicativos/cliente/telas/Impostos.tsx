// A parte Impostos do Faturamento e impostos da Área do Cliente (23/11/2026; o dono: "a planilha da defis so que em dados
// para o cliente"; "impostos entram dentro do faturamento"), num quadro só desde 28/12/2026: os números do ano no alto e, embaixo,
// o mês a mês (o faturamento, a folha e cada imposto das guias). Só desenha: useImpostos.ts.
import { LogoExcel } from '@nads/ui';
import { Escolha } from '../partes/Escolha';
import { Fatos, Quadro, Reais, Valor } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import type { DaCasca } from './useAreaCliente';
import { useImpostos } from './useImpostos';

const vazia = <span className="cli-fat-vazia" aria-label="sem valor">·</span>;
const emReais = (v: number | null) => (v ? <Reais v={v} /> : '—');

export function ImpostosDoAno(props: DaCasca) {
  const vm = useImpostos(props);
  return (
    <Quadro titulo={'Impostos em ' + vm.ano} className="cli-fat-quebra" acoes={<>
      <Escolha rotulo="Ano" itens={vm.anos.map(a => ({ id: a, nome: String(a) }))} valor={vm.ano} onEscolher={vm.setAno} />
      {vm.temDado && <button type="button" className="cli-q-pilula pequena cli-botao-excel" onClick={vm.baixar}><LogoExcel />Baixar impostos do ano</button>}
    </>}>
      {!vm.temDado ? <Vazio icone="recibo" titulo={'Nada de ' + vm.ano + ' ainda'} texto="Quando o escritório enviar as guias, a folha e as notas do ano, o quadro aparece aqui." /> : (
        <>
          <div className="cli-fat-numeros">
            <div><Valor v={vm.numeros.impostos || '—'} grande /><p className="cli-q-sub">em guias emitidas</p></div>
            <Fatos itens={[
              { rotulo: 'Parte do faturado' + (vm.parteDe && ' (' + vm.parteDe + ')'), valor: vm.totais.porcento },
              { rotulo: 'Faturamento', valor: emReais(vm.numeros.faturamento) },
              { rotulo: 'Folha' + (vm.folhaDe && ' (' + vm.folhaDe + ')'), valor: emReais(vm.numeros.folha) },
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
          <p className="cli-q-sub cli-fat-nota">O valor das guias que o escritório emitiu (pela competência), não o que foi pago. O faturamento é o das notas emitidas e a folha, a base do FGTS.{vm.variasEmpresas ? ' As empresas deste acesso somadas.' : ''}</p>
        </>
      )}
    </Quadro>
  );
}
