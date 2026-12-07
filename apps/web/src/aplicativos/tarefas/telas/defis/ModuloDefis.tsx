// O módulo DEFIS (07/12/2026; SÓ no modo desenvolvedor): a empresa e o ano na barra; embaixo, a planilha da DEFIS no jeito
// do nads (o resumo, o mês a mês, os lucros e o que falta conferir) e o botão que baixa o Excel. Só as peças do catálogo.
import type { defis } from '@nads/core';
import { Alerta, BotaoAcao, Segmentado, useCarregando, Vazio } from '@nads/ui';
import { EmpresaDaBarra } from '../fiscal/partes/EmpresaDaBarra';
import { MESES_DA_DEFIS, useModuloDefis } from './useModuloDefis';

type Vm = ReturnType<typeof useModuloDefis>;

const real = (n: number) => (n ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');

/** um bloco do resumo: o rótulo e o valor, como os pares da aba DEFIS da planilha */
function Bloco({ titulo, linhas }: { titulo: string; linhas: readonly (readonly [string, number])[] }) {
  return (
    <div className="card fc-cartao">
      <header className="fc-cartao-topo"><h3 className="fc-cartao-titulo">{titulo}</h3></header>
      <div className="table-wrap fc-tabela">
        <table className="table-compact">
          <tbody>{linhas.map(([rotulo, v]) => <tr key={rotulo}><td>{rotulo}</td><td className="num">{real(v)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function Resumo({ q }: { q: defis.QuadroDaDefis }) {
  const colunas = q.linhas.filter(l => l.total);
  return (
    <>
      <Bloco titulo="Saídas" linhas={[['Comércio', q.saidas.venda], ['Serviço', q.saidas.servico], ['Devolução de compra', q.saidas.devolucaoCompra], ['Transferência', q.saidas.transferencia]]} />
      <Bloco titulo="Entradas" linhas={[['Compras', q.entradas.compra], ['Uso e consumo', q.entradas.usoConsumo], ['CT-e', q.entradas.cte], ['Serviço tomado', q.entradas.servico], ['Bem do ativo', q.entradas.ativo], ['Devolução de venda', q.entradas.devolucaoVenda], ['Transferência', q.entradas.transferencia]]} />
      <Bloco titulo="Estoque e resultado" linhas={[['Estoque inicial', q.estoqueInicial], ['Estoque final', q.estoqueFinal], ['CMV', q.cmv], ['Lucro bruto', q.lucroBruto]]} />
      <Bloco titulo="Despesas do ano" linhas={[...colunas.map(l => [l.rotulo + (l.estimativa ? ' (estimativa)' : ''), l.total] as const), ['Total de despesas', q.totalDeDespesas], ['Total geral', q.totalGeral]]} />
      <Bloco titulo="Caixa" linhas={[['Saldo de caixa no começo', q.caixaInicial], ['Bancos no começo', q.bancoInicial], ['Capital que entrou', q.capital], ['Empréstimos que entraram', q.emprestimos], ['Lucro distribuído 8%', q.lucroDistribuido8], ['Lucro distribuído 32%', q.lucroDistribuido32], ['Caixa calculado pela planilha', q.caixa], ['Caixa e bancos no balancete', q.noBalancete ?? 0]]} />
    </>
  );
}

function MesAMes({ q }: { q: defis.QuadroDaDefis }) {
  return (
    <div className="card fc-cartao">
      <div className="table-wrap fc-tabela">
        <table className="table-compact">
          <thead><tr><th>Coluna</th>{MESES_DA_DEFIS.map(m => <th key={m} className="num">{m}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>
            {q.linhas.filter(l => l.total).map(l => (
              <tr key={l.id}>
                <td>{l.rotulo}{l.estimativa && <span className="fraco"> (estimativa)</span>}</td>
                {l.meses.map((v, i) => <td key={i} className="num">{real(v)}</td>)}
                <td className="num"><b>{real(l.total)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Lucros({ q }: { q: defis.QuadroDaDefis }) {
  return (
    <div className="card fc-cartao">
      <div className="table-wrap fc-tabela">
        <table className="table-compact">
          <thead><tr><th>Competência</th><th className="num">Comércio</th><th className="num">Lucro 8%</th><th className="num">Serviço</th><th className="num">Lucro 32%</th></tr></thead>
          <tbody>
            {q.lucros.map(l => (
              <tr key={l.competencia}><td>{MESES_DA_DEFIS[l.competencia]}</td><td className="num">{real(l.comercio)}</td><td className="num">{real(l.lucroComercio)}</td><td className="num">{real(l.servico)}</td><td className="num">{real(l.lucroServico)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="fc-corpo"><p className="fraco">Sem o IRPJ do DAS (sai do extrato do PGDAS-D): digite no Excel.</p></div>
    </div>
  );
}

function Conferir({ vm }: { vm: Vm }) {
  const a = vm.apuracao!;
  return (
    <>
      {a.mesesSemDados.length > 0 && <Alerta naLinha titulo="Faltam meses" texto={'Sem balancete: ' + a.mesesSemDados.map(c => MESES_DA_DEFIS[Number(c.slice(5)) - 1]).join(', ') + '.'} />}
      {a.avisos.map(t => <Alerta naLinha key={t} titulo="Atenção" texto={t} />)}
      <div className="card fc-cartao">
        <header className="fc-cartao-topo"><h3 className="fc-cartao-titulo">Contas pagas sem coluna na planilha</h3></header>
        {vm.semColuna.length === 0 ? <Vazio compacto icone="checklist" titulo="Todas as contas pagas têm coluna" /> : (
          <div className="table-wrap fc-tabela">
            <table className="table-compact">
              <thead><tr><th>Código</th><th>Conta</th><th className="num">No ano</th></tr></thead>
              <tbody>{vm.semColuna.map(c => <tr key={c.reduzida}><td className="fraco">{c.reduzida}</td><td>{c.descricao}</td><td className="num">{real(c.total)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

export function ModuloDefis() {
  const vm = useModuloDefis();
  useCarregando(vm.carregando);
  const q = vm.quadro;
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <EmpresaDaBarra vm={vm} id="defis-empresas" />
        <Segmentado valor={String(vm.ano)} onMudar={vm.setAno} opcoes={vm.anos.map(a => ({ valor: a, rotulo: a }))} />
        {q && <BotaoAcao carregando={vm.gerando} textoCarregando="Gerando" onClick={() => void vm.baixar()}>Baixar em Excel</BotaoAcao>}
      </div>
      {vm.codigo == null ? (
        <div className="card fc-cartao"><Vazio icone="briefcase" titulo="Escolha a empresa" texto="Busque pelo código ou pelo nome: sai a planilha da DEFIS do ano escolhido." /></div>
      ) : vm.erro ? (
        <div className="card fc-cartao"><Vazio icone="fileSearch" titulo="Não deu para ler o balancete" texto={vm.erro} /></div>
      ) : !q ? (
        !vm.carregando && <div className="card fc-cartao"><Vazio icone="fileSearch" titulo={'Sem balancete de ' + vm.ano} texto="O robô ainda não gravou o balancete do Alterdata desta empresa neste ano." /></div>
      ) : (
        <>
          <Alerta naLinha titulo="Em testes (modo desenvolvedor)" texto="Feita pelo contábil do backup do Alterdata. Sem as notas do Fiscal, as compras e vendas vêm do contábil e as duplicatas são estimativa. Confira antes de usar." />
          <Segmentado valor={vm.aba} onMudar={vm.setAba} opcoes={[{ valor: 'resumo', rotulo: 'DEFIS' }, { valor: 'meses', rotulo: 'Mês a mês' }, { valor: 'lucros', rotulo: 'Distribuição de lucro' }, { valor: 'conferir', rotulo: 'Conferir' }]} />
          {vm.aba === 'resumo' ? <Resumo q={q} /> : vm.aba === 'meses' ? <MesAMes q={q} /> : vm.aba === 'lucros' ? <Lucros q={q} /> : <Conferir vm={vm} />}
        </>
      )}
    </section>
  );
}
