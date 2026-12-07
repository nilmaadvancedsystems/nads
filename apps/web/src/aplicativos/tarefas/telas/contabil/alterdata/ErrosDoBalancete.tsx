// A Correção geral no módulo Alterdata (07/12/2026): as empresas do mês com o que falta em cada uma; clicar abre a Correção geral
// dela, a mesma da página da empresa.
import { tarefas as t } from '@nads/core';
import { CampoEscolha, Esqueleto, Icone, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { CorrecaoGeral } from './CorrecaoGeral';
import { useErrosDoBalancete, type Filtro } from './useErrosDoBalancete';
import './errosDoBalancete.css';

const NUMEROS: readonly { id: Filtro; rotulo: string; tom: string }[] = [
  { id: 'erro', rotulo: 'Com erro', tom: 'erro' },
  { id: 'nao-fecha', rotulo: 'Não fecham', tom: 'laranja' },
  { id: 'dinheiro', rotulo: 'Caixa ou banco credor', tom: 'aviso' },
  { id: 'certo', rotulo: 'Sem erro', tom: 'ok' },
  { id: 'sem-conferir', rotulo: 'Ainda não conferidas', tom: 'neutro' },
];

export function ErrosDoBalancete() {
  const vm = useErrosDoBalancete();
  useCarregando(vm.carregando);
  const mes = t.rotuloCompetencia(vm.competencia);
  const procurando = !!vm.busca || vm.filtro !== 'erro';
  const e = vm.empresa;
  return (
    <section className="eb">
      <div className="tarefas-barra-topo eb-barra">
        {e && <button type="button" className="btn btn-outline" onClick={vm.fechar}><Icone nome="chevronLeft" width={16} height={16} />Empresas</button>}
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        {e ? <h2 className="cg-empresa"><span className="emp-cod">{e.codigo}</span>{e.empresa}</h2>
          : <div className="eb-responsavel"><CampoEscolha rotulo="Responsável do Contábil" valor={vm.responsavel} onMudar={vm.setResponsavel} opcoes={vm.opcoes} /></div>}
      </div>
      {vm.carregando ? <Esqueleto numeros={5} linhas={6} />
        : vm.erro ? <Vazio icone="alert" titulo="Não consegui ler as correções" texto={vm.erro} onTentarDeNovo={vm.tentarDeNovo} />
          : e ? <CorrecaoGeral key={e.codigo + vm.competencia} codigo={e.codigo} empresa={e.empresa} competencia={vm.competencia} onMes={vm.setCompetencia} />
            : !vm.noMes ? <Vazio icone="fileSearch" titulo={'Nenhum balancete de ' + mes} texto="O robô ainda não trouxe este mês do backup do Alterdata." />
              : (
                <>
                  <div className="stat-grid dp-numeros eb-numeros">
                    {NUMEROS.map(n => (
                      <button key={n.id} type="button" className={'stat stat-filtro painel-numero painel-' + n.tom + (vm.filtro === n.id ? ' ativo' : '')} aria-pressed={vm.filtro === n.id} onClick={() => vm.setFiltro(n.id)}>
                        <p className="stat-label">{n.rotulo}</p>
                        <p className="stat-value">{vm.quantas(n.id)}</p>
                      </button>
                    ))}
                  </div>
                  <nav className="card eb-lista" aria-label="Empresas">
                    <label className="busca-curta eb-busca">
                      <Icone nome="search" />
                      <input type="text" placeholder="Buscar empresa" aria-label="Buscar empresa (nome ou código)" value={vm.busca} onChange={ev => vm.setBusca(ev.target.value)} />
                    </label>
                    <div className="eb-itens">
                      {vm.lista.map(c => (
                        <button key={c.codigo} type="button" className="eb-item" onClick={() => vm.abrir(c.codigo)}>
                          <span className="eb-item-cod num">{c.codigo}</span>
                          <span className="eb-item-texto"><b>{c.empresa}</b><span className={c.naoFecha ? 'eb-grave' : ''}>{c.resumo}</span></span>
                          <span className="eb-item-resp">{c.responsavel || 'Sem responsável'}</span>
                          {c.problemas > 0 && <span className="eb-item-qtd num" title={c.problemas === 1 ? '1 erro' : c.problemas + ' erros'}>{c.problemas}</span>}
                        </button>
                      ))}
                      {!vm.lista.length && (
                        <Vazio compacto icone={procurando ? 'search' : 'checkCircle'} titulo={procurando ? 'Nenhuma empresa' : 'Nenhuma empresa com erro'}
                          texto={!procurando && vm.quantas('sem-conferir') ? 'Entre as que o robô já conferiu.' : undefined} />
                      )}
                    </div>
                  </nav>
                </>
              )}
    </section>
  );
}
