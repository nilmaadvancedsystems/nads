// Os Erros do balancete (Vitor, 07/12/2026: "eu quero que esteja la os errados para o supervisor ver e corrigir"; refeita no mesmo
// dia: "quero algo bem feito, extremamente trabalhado"): à esquerda, as empresas com o problema já escrito; à direita, a empresa
// aberta, um problema por vez. O conteúdo de cada problema está em ProblemaDoBalancete.tsx.
import { tarefas as t } from '@nads/core';
import { BotaoIcone, CampoEscolha, Esqueleto, Icone, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { ProblemaDoBalancete } from './ProblemaDoBalancete';
import { useEmpresaComErro, useErrosDoBalancete, type EmpresaNaTela, type Filtro } from './useErrosDoBalancete';
import './errosDoBalancete.css';

const NUMEROS: readonly { id: Filtro; rotulo: string; tom: string }[] = [
  { id: 'erro', rotulo: 'Com erro', tom: 'erro' },
  { id: 'nao-fecha', rotulo: 'Não fecham', tom: 'laranja' },
  { id: 'dinheiro', rotulo: 'Caixa ou banco credor', tom: 'aviso' },
  { id: 'certo', rotulo: 'Sem erro', tom: 'ok' },
  { id: 'sem-conferir', rotulo: 'Ainda não conferidas', tom: 'neutro' },
];
const quando = (iso: string) => {
  const d = new Date(iso);
  return isNaN(+d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

function EmpresaAberta({ empresa, competencia, vm }: { empresa: EmpresaNaTela; competencia: string; vm: ReturnType<typeof useErrosDoBalancete> }) {
  const e = useEmpresaComErro(empresa, competencia);
  const guardados = empresa.erros?.length || 0;
  return (
    <article className="card eb-empresa" aria-label={empresa.empresa}>
      <header className="eb-empresa-topo">
        <button type="button" className="btn btn-outline eb-voltar" onClick={vm.fechar}><Icone nome="chevronLeft" width={16} height={16} />Empresas</button>
        <div className="eb-empresa-nome">
          <h2><span className="emp-cod">{empresa.codigo}</span>{empresa.empresa}</h2>
          <p>{empresa.responsavel || 'Sem responsável'}{empresa.erros && quando(empresa.geradoEm) && ' · Conferido em ' + quando(empresa.geradoEm)}</p>
        </div>
        <div className="eb-empresa-acoes">
          {e.problemas.length > 0 && (
            <button type="button" className="btn btn-outline" onClick={e.copiar} title="Copiar a lista do que corrigir, para mandar a quem vai corrigir"><Icone nome="copiar" width={16} height={16} />Copiar<span className="eb-so-no-pc"> correções</span></button>
          )}
          <BotaoIcone icone="chevronLeft" titulo="Empresa anterior" disabled={vm.posicao <= 0} onClick={() => vm.ir(-1)} />
          <BotaoIcone icone="chevronRight" titulo="Próxima empresa" disabled={Math.max(0, vm.posicao) >= vm.lista.length - 1} onClick={() => vm.ir(1)} />
        </div>
      </header>
      {!empresa.erros ? <Vazio icone="clock" titulo="Ainda não conferida" texto="O robô ainda não conferiu este mês. Pode haver erro." />
        : !e.problemas.length ? <Vazio icone="checkCircle" titulo="Nenhum erro neste mês" texto="Débito e crédito batem, e nenhuma conta está do lado errado." />
          : e.problemas.map(p => (
            <ProblemaDoBalancete key={p.id} p={p} competencia={competencia} aberto={e.aberto === p.id} onAlternar={() => e.alternar(p.id)}
              lendo={e.lendoBalancete} onMes={c => vm.verNoMes(c, empresa)} completo={guardados >= empresa.total} />
          ))}
      {guardados > 0 && empresa.total > guardados && <p className="hint eb-cortado">Mostrando {guardados} de {empresa.total} itens. Corrija estes, e os outros aparecem no dia seguinte.</p>}
    </article>
  );
}

export function ErrosDoBalancete() {
  const vm = useErrosDoBalancete();
  useCarregando(vm.carregando);
  const mes = t.rotuloCompetencia(vm.competencia);
  const procurando = !!vm.busca || vm.filtro !== 'erro';
  return (
    <section className={'eb' + (vm.aberta ? ' eb-com-empresa' : '')}>
      <div className="tarefas-barra-topo eb-barra">
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        <div className="eb-responsavel"><CampoEscolha rotulo="Responsável do Contábil" valor={vm.responsavel} onMudar={vm.setResponsavel} opcoes={vm.opcoes} /></div>
      </div>
      {vm.carregando ? <Esqueleto numeros={5} linhas={6} />
        : vm.erro ? <Vazio icone="alert" titulo="Não consegui ler os erros" texto={vm.erro} onTentarDeNovo={vm.tentarDeNovo} />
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
                <div className="eb-mestre">
                  <nav className="card eb-lista" aria-label="Empresas">
                    <label className="busca-curta eb-busca">
                      <Icone nome="search" />
                      <input type="text" placeholder="Buscar empresa" aria-label="Buscar empresa (nome ou código)" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} />
                    </label>
                    <div className="eb-itens">
                      {vm.lista.map(c => (
                        <button key={c.codigo} type="button" className="eb-item" aria-current={c.codigo === vm.empresa?.codigo || undefined} onClick={() => vm.abrir(c.codigo)}>
                          <span className="eb-item-cod num">{c.codigo}</span>
                          <span className="eb-item-texto"><b>{c.empresa}</b><span className={c.naoFecha ? 'eb-grave' : ''}>{c.resumo}</span></span>
                          {c.problemas > 0 && <span className="eb-item-qtd num" title={c.problemas === 1 ? '1 problema' : c.problemas + ' problemas'}>{c.problemas}</span>}
                        </button>
                      ))}
                      {!vm.lista.length && (
                        <Vazio compacto icone={procurando ? 'search' : 'checkCircle'} titulo={procurando ? 'Nenhuma empresa' : 'Nenhuma empresa com erro'}
                          texto={!procurando && vm.quantas('sem-conferir') ? 'Entre as que o robô já conferiu.' : undefined} />
                      )}
                    </div>
                  </nav>
                  {vm.empresa && <EmpresaAberta key={vm.empresa.codigo + vm.competencia} empresa={vm.empresa} competencia={vm.competencia} vm={vm} />}
                </div>
              </>
            )}
    </section>
  );
}
