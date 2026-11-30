// Fiscal › Faturamento (Heverton, 20/10/2026: "relação de faturamento dos clientes"). Desde 30/11/2026 ("a pessoa seleciona a
// empresa e vê só da empresa, assim como na área do cliente"; "remove isso, deixa que nem aqui", a Projeção do Fator R): na
// barra, a empresa (EmpresaDaBarra, pelo código ou pelo nome) e o mês (os 12 meses até ele; o Mês/Ano/12 meses saiu no
// mesmo dia: "qual a lógica de ter seleção de mês e seleção de mês, 12 meses e ano"), a fonte numa dica e o Exportar e o
// Imprimir de todas no Mais; sem empresa, o cartão de início com os passos; com ela, o faturamento só dela, no visual da
// Área do Cliente (PainelDaEmpresa). Só as peças do catálogo (EmpresaDaBarra, SeletorMes, MenuSuspenso, Dica,
// Esqueleto).
import { baixarBytes, Dica, Esqueleto, Icone, MenuSuspenso, SeletorMes, useCarregando } from '@nads/ui';
import { EmpresaDaBarra } from '../partes/EmpresaDaBarra';
import { PainelDaEmpresa } from './PainelDaEmpresa';
import { useFaturamentoDosClientes } from './useFaturamentoDosClientes';

export function FaturamentoDosClientes() {
  const vm = useFaturamentoDosClientes();
  useCarregando(vm.carregando);
  return (
    <section className="faturamento">
      <div className="tarefas-barra-topo">
        <EmpresaDaBarra vm={vm} id="faturamento-empresas" />
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        <span className="tarefas-barra-espaco" />
        {/* a fonte numa dica (23/10/2026: sem o parágrafo de explicação) */}
        <Dica texto={(vm.receitaConsultada ? 'Fonte: Receita (PGDAS-D), a receita declarada, nos meses que o robô do e-CAC já trouxe (' + vm.receitaConsultada + '). No Simples com o PGDAS-D, só ela: o mês sem a declaração fica vazio. Nos outros: ' : 'Fonte: ') + vm.fonte + ' (a soma das notas do mês, sem as canceladas; a NFS-e ainda não entra). Mês sem dado fica vazio.'} />
        <MenuSuspenso rotulo="Mais" titulo="Exportar e imprimir todas as empresas" direita largura={220}
          itens={[
            { rotulo: 'Exportar Excel (todas)', icone: 'download', desabilitado: !vm.linhas.length, onClick: () => { const x = vm.exportar(); baixarBytes(x.bytes, x.nome, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); } },
            { rotulo: 'Imprimir (todas)', icone: 'printer', desabilitado: !vm.linhas.length, onClick: vm.imprimir },
          ]} />
      </div>
      {vm.exemplos && <p className="fs-aviso"><Icone nome="ajuda" width={14} height={14} />Dados de exemplo: só umas empresas têm saídas do SIEG, com valores inventados.</p>}
      {vm.aberto ? (
        // a chave com o mês: trocar o mês volta o destaque para ele
        <PainelDaEmpresa key={vm.aberto.codigo + '|' + vm.competencia} cliente={vm.aberto} competencias={vm.competenciasDoPeriodo} rotuloDoPeriodo={vm.rotuloDoPeriodo} mesEscolhido={vm.competencia} />
      ) : vm.carregando ? <Esqueleto linhas={6} numeros={3} /> : <Inicio />}
    </section>
  );
}

/** sem empresa: o que a tela faz e os passos (o mesmo cartão da Projeção do Fator R) */
function Inicio() {
  const passos: [string, string][] = [
    ['Escolha a empresa', 'pelo código ou pelo nome, na barra de cima'],
    ['Escolha o mês', 'o gráfico mostra os 12 meses até ele, com o mês em destaque e as notas dele'],
    ['Veja outro mês', 'clique num mês do gráfico para ver as notas dele, por comprador ou por CFOP'],
  ];
  return (
    <div className="fsf-inicio">
      <div className="fsf-inicio-titulo">
        <span className="fsf-inicio-icone"><Icone nome="dinheiro" width={22} height={22} /></span>
        <div><h2>Faturamento da empresa</h2><p>O faturado mês a mês, as notas emitidas, a receita declarada no PGDAS-D e as despesas do mês, como o cliente vê na Área do Cliente.</p></div>
      </div>
      <ol className="fsf-passos">
        {passos.map(([t, d], i) => <li key={t}><b>{i + 1}</b><span><strong>{t}</strong>{d}</span></li>)}
      </ol>
    </div>
  );
}
