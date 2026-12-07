// O módulo DEFIS (07/12/2026: "quero igual uma planilha so que bonito"; SÓ no modo desenvolvedor): a empresa e o ano na
// barra; embaixo, a própria planilha que se baixa, desenhada como no Excel (a mesma peça do visualizador do Drive), com as
// abas embaixo. Só as peças do catálogo.
import { BotaoAcao, Icone, Segmentado, useCarregando, Vazio } from '@nads/ui';
import { Folha } from '../drive/VisualizadorDePlanilha';
import { EmpresaDaBarra } from '../fiscal/partes/EmpresaDaBarra';
import { useModuloDefis } from './useModuloDefis';

export function ModuloDefis() {
  const vm = useModuloDefis();
  useCarregando(vm.carregando);
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <EmpresaDaBarra vm={vm} id="defis-empresas" />
        <Segmentado valor={String(vm.ano)} onMudar={vm.setAno} opcoes={vm.anos.map(a => ({ valor: a, rotulo: a }))} />
        <span className="tarefas-barra-espaco" />
        {vm.aba && <BotaoAcao onClick={vm.baixar}><Icone nome="download" width={14} height={14} />Baixar em Excel</BotaoAcao>}
      </div>
      {vm.codigo == null ? (
        <div className="card fc-cartao"><Vazio icone="briefcase" titulo="Escolha a empresa" texto="Busque pelo código ou pelo nome: sai a planilha da DEFIS do ano escolhido." /></div>
      ) : vm.erro ? (
        <div className="card fc-cartao"><Vazio icone="fileSearch" titulo="Não deu para montar a planilha" texto={vm.erro} /></div>
      ) : !vm.aba ? (
        !vm.carregando && <div className="card fc-cartao"><Vazio icone="fileSearch" titulo={'Sem balancete de ' + vm.ano} texto="O robô ainda não gravou o balancete do Alterdata desta empresa neste ano." /></div>
      ) : (
        <div className="card fc-cartao" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 190px)', overflow: 'hidden', padding: 0 }}>
          <div key={vm.aba.nome} className="planilha-folha" tabIndex={0}><Folha aba={vm.aba} /></div>
          <div className="planilha-abas" role="tablist" aria-label="Abas da planilha">
            {vm.abas.map(a => (
              <button key={a.nome} type="button" role="tab" aria-selected={a.nome === vm.aba!.nome} className="btn btn-ghost btn-sm" onClick={() => vm.setAba(a.nome)}>{a.nome}</button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
