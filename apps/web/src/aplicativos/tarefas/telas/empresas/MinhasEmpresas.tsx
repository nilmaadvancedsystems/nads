// Minhas empresas, uma tela só (27/10/2026), sem a barra lateral: a barra de cima, no jeito da do GitHub (competência no
// lugar do "main ▾"; à direita a busca curta com atalho "/" e Situação ▾), as empresas por situação, a lista (clicar no
// título da coluna ordena; clicar na linha abre a página da empresa), as etapas paradas e, no Contábil, os históricos do
// Creditor. O "Iniciar", o Progresso do mês e os Insights saíram (27/10/2026).
import { Icone, MenuSuspenso, Segmentado, useCarregando, useEntradaAnimada, useLinhasQueSeMovem, Vazio } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { EmDesenvolvimento } from '../em-desenvolvimento/EmDesenvolvimento';
import { LIMITE, useMinhasEmpresas, type Coluna, type SistemaContabil } from './useMinhasEmpresas';
import { JanelaDaCompetencia } from './partes/JanelaDaCompetencia';
import { TransferenciasPendentes } from '../cadastro/responsaveis/TransferenciasPendentes';
import { JanelaDeMinhasEmpresas } from './partes/JanelaDeMinhasEmpresas';
import { ConfiguracoesContabil } from '../contabil/configuracoes/ConfiguracoesContabil';
import { BotaoDeTeste } from '../../../../comum/BotaoDeTeste';
import { FiltroDeResponsavel } from './partes/FiltroDeResponsavel';


/** A cor e o ícone de cada situação no número (os tons do painel do DP). */
// os números sem ícone (Vitor, 28/10/2026: "não gostei desses ícones, remove eles"): só a cor da situação
const TOM_DA_SITUACAO: Record<string, { tom: string }> = {
  parada: { tom: 'laranja' },
  'em-andamento': { tom: 'aviso' },
  'nao-iniciada': { tom: 'neutro' },
  concluida: { tom: 'ok' },
};

/** Título de coluna que ordena: clicar ordena por ela (crescente), clicar de novo inverte; a setinha cinza só aparece depois do clique. */
function Titulo({ vm, coluna, rotulo }: { vm: ReturnType<typeof useMinhasEmpresas>; coluna: Coluna; rotulo: string }) {
  const ativo = vm.ordem?.coluna === coluna;
  return (
    <th className="th-sort" onClick={() => vm.ordenar(coluna)} aria-sort={ativo ? (vm.ordem?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
      title="Ordenar por esta coluna">
      {rotulo}{ativo && <Icone nome="caretDown" className={'th-seta' + (vm.ordem?.dir === 'asc' ? ' cima' : '')} />}
    </th>
  );
}

export function MinhasEmpresas() {
  const vm = useMinhasEmpresas();
  const campoBusca = useRef<HTMLInputElement>(null);
  // as Configurações em janela, pelo botão da barra (28/10/2026); as Justificativas foram para a Visão geral da empresa
  const [janela, setJanela] = useState<'configuracoes' | null>(null);
  useCarregando(vm.carregando);
  // as linhas chegam em cascata quando o banco responde
  // tela com muitas caixas (Vitor, 01/10/2026: "tudo que tiver muita box pode reduzir"): a lista inteira só acende rápido
  const tabela = useEntradaAnimada<HTMLDivElement>(null, [vm.carregando], 'repetida');
  // ordenou, filtrou, chegou ou saiu uma: as linhas deslizam até o lugar novo (a busca é teclado: vai sem animar)
  const linhasQueSeMovem = useLinhasQueSeMovem<HTMLTableElement>(vm.carregando ? '' : vm.linhas.map(l => l.chave).join('|'), vm.busca);

  // "/" leva para a busca (como o "T" do "Go to file" do GitHub)
  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      const alvo = e.target;
      if (e.key !== '/' || (alvo instanceof Element && alvo.closest('input, textarea, select, [contenteditable]'))) return;
      e.preventDefault();
      campoBusca.current?.focus();
    };
    document.addEventListener('keydown', atalho);
    return () => document.removeEventListener('keydown', atalho);
  }, []);

  const campoDeBusca = (
    <label className="busca-curta">
      <Icone nome="search" />
      <input ref={campoBusca} type="text" placeholder="Buscar empresa" aria-label="Buscar empresa (nome ou código)"
        value={vm.busca} onChange={e => vm.setBusca(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') { vm.setBusca(''); e.currentTarget.blur(); } }} />
      {!vm.busca && <kbd>/</kbd>}
    </label>
  );

  // na barra nova, o que o filtro tem vai numa segunda linha, embaixo do nome (14/12/2026: "a box ta toda bugada": a descrição
  // comprida, ao lado, espremia o "Fixar este filtro" em três linhas)
  const comDetalhe = (rotulo: string, detalhe: string) => vm.novaBarra
    ? { rotulo: <span className="item-com-detalhe">{rotulo}<small>{detalhe}</small></span> }
    : { rotulo, dica: detalhe };

  const menuDaSituacao = (
    <MenuSuspenso icone={vm.novaBarra ? 'checkCircle' : undefined} rotulo={vm.situacao ? vm.rotuloSituacao : 'Situação'} titulo="Situação" direita
      className={'btn btn-outline' + (vm.situacao ? ' ativo' : '')}
      itens={[{ rotulo: 'Todas', marcado: !vm.situacao, onClick: () => vm.setSituacao('') },
        ...vm.situacoes.map(s => ({ rotulo: s.rotulo, marcado: s.valor === vm.situacao, onClick: () => vm.setSituacao(s.valor) }))]} />
  );

  if (!vm.temRotina) return <EmDesenvolvimento nome={'A rotina do ' + (vm.departamento === 'fiscal' ? 'Fiscal' : 'Departamento Pessoal')} />;
  return (
    <section>
      {/* as transferências de empresa em que a pessoa é o emitente ou o destinatário (Vitor, 07/10/2026) */}
      <TransferenciasPendentes />
      <div className={'tarefas-barra-topo' + (vm.novaBarra ? ' barra-empresas' : '')}>
        {vm.perguntarCompetencia && <JanelaDaCompetencia competencias={vm.competencias} competencia={vm.competencia} onSeguir={vm.setCompetencia} />}
        <MenuSuspenso icone="calendar" className="btn btn-primary" rotulo={vm.rotuloCompetencia} titulo="Competência" dica="Trocar a competência"
          itens={vm.competencias.map(c => ({ rotulo: c.rotulo, marcado: c.valor === vm.competencia, onClick: () => vm.setCompetencia(c.valor) }))} />
        {/* as abas do Contábil: as empresas do Alterdata e as do SCI (25/11/2026), sem o número ("Remove 58 e 14") */}
        {vm.abasDoSistema && (
          <Segmentado<SistemaContabil> valor={vm.sistema} onMudar={vm.setSistema} opcoes={vm.abasDoSistema.map(x => ({ valor: x.valor, rotulo: x.rotulo }))} />
        )}
        {/* o número de empresas e os Insights saíram daqui por enquanto (Vitor, 05/10/2026) */}
        {vm.novaBarra && campoDeBusca}

        <span className="tarefas-barra-espaco" />

        {/* os botões da direita juntos (14/12/2026): sem espaço, descem os quatro, alinhados à direita (na barra antiga, soltos) */}
        <div className={vm.novaBarra ? 'barra-acoes' : 'barra-acoes-solta'}>
        <BotaoDeTeste itens={vm.testeApenasMinhas} />
        {/* "Mostrar apenas as minhas" (26/11/2026): esconde as empresas de outra pessoa (a novidade 'apenas-as-minhas') */}
        {/* o filtro de responsável (14/12/2026), no lugar do "Mostrar apenas as minhas" para quem vê a coluna Responsável */}
        {vm.comFiltroDeResponsavel && <FiltroDeResponsavel vm={vm} />}
        {/* na barra nova, só os dois filtros: o Responsável e a Situação (Vitor, 14/12/2026: "Deixa so o filtro de responsavel e situacao") */}
        {vm.novaBarra && menuDaSituacao}
        {vm.temOpcaoApenasMinhas && (
          <button type="button" className={'btn btn-outline' + (vm.apenasMinhas ? ' ativo' : '')} aria-pressed={vm.apenasMinhas} onClick={vm.alternarApenasMinhas}
            title={vm.apenasMinhas ? 'Mostrando só as empresas em que você é o responsável. Clique para ver todas.' : 'Mostrar só as empresas em que você é o responsável'}>
            <Icone nome="usuario" />Mostrar apenas as minhas
          </button>
        )}
        {/* ocultar empresas e o filtro fixo (Vitor, 10/12/2026): o sênior, o diretor e o dono, no Contábil; guardado na conta */}
        {vm.comFiltroSalvo && (
          <MenuSuspenso icone="funil" rotulo={vm.filtroEhOFixo ? 'Filtro fixo' : 'Filtro'} titulo="Filtro fixo e empresas ocultas" direita largura={340}
            className={'btn btn-outline' + (vm.filtroEhOFixo ? ' ativo' : '')}
            itens={[
              { ...comDetalhe('Fixar este filtro', vm.temFiltroNaTela ? vm.descricaoDaTela : 'escolha a situação antes'), icone: 'mapaPin', desabilitado: !vm.temFiltroNaTela || vm.filtroEhOFixo, onClick: vm.fixarFiltro },
              ...(vm.temFiltroFixo && !vm.filtroEhOFixo ? [{ ...comDetalhe('Voltar ao filtro fixo', vm.descricaoDoFixo), icone: 'funil' as const, onClick: vm.aplicarFiltroFixo }] : []),
              ...(vm.temFiltroFixo ? [{ ...comDetalhe('Tirar o filtro fixo', vm.descricaoDoFixo), icone: 'x' as const, perigo: true, onClick: vm.tirarFiltroFixo }] : []),
              'separador' as const,
              { rotulo: 'Mostrar as ocultas', icone: 'olho', marcado: vm.verOcultas && vm.quantasOcultas > 0, desabilitado: !vm.quantasOcultas, dica: vm.quantasOcultas ? String(vm.quantasOcultas) : 'nenhuma', onClick: vm.alternarVerOcultas },
              ...(vm.quantasOcultas ? [{ rotulo: 'Mostrar de novo todas as ocultas', icone: 'repeat' as const, onClick: vm.mostrarTodasAsOcultas }] : []),
            ]} />
        )}
        {vm.departamento === 'contabil' && <button type="button" className="icon-btn" title="Configurações: os históricos do Creditor" aria-label="Configurações" onClick={() => setJanela('configuracoes')}><Icone nome="settings" /></button>}
        </div>

        {/* na barra nova a busca fica à esquerda e a Situação vai junto do Responsável (14/12/2026) */}
        {!vm.novaBarra && campoDeBusca}
        {!vm.novaBarra && menuDaSituacao}
      </div>

      {/* as empresas por situação; clicar numa situação filtra a lista (o Progresso do mês saiu; 27/10/2026) */}
      {/* coloridos como os do Departamento Pessoal (Vitor, 28/10/2026: "dá um feedback visual melhor de paradas, em andamento") */}
      <div className="stat-grid dp-numeros empresa-numeros">
        {vm.situacoes.map(s => (
          <button key={s.valor} type="button" className={'stat stat-filtro painel-numero painel-' + TOM_DA_SITUACAO[s.valor].tom + (vm.situacao === s.valor ? ' ativo' : '')} aria-pressed={vm.situacao === s.valor}
            title={vm.situacao === s.valor ? 'Mostrar todas' : 'Mostrar só as ' + s.rotulo.toLowerCase()} onClick={() => vm.setSituacao(vm.situacao === s.valor ? '' : s.valor)}>
            <p className="stat-label">{s.rotulo}</p>
            <p className="stat-value">{vm.carregando ? '—' : vm.resumo.porSituacao[s.valor]}</p>
          </button>
        ))}
      </div>

      {/* a tabela aparece na hora; as linhas entram quando o banco responde (a barra do topo termina) */}
      {!vm.carregando && vm.total === 0 ? <Vazio icone="briefcase" titulo={vm.busca ? 'Nenhuma empresa com isso' : vm.filtrandoPorResponsavel && !vm.situacao ? 'Nenhuma empresa no seu nome' : 'Nenhuma empresa nesta situação'}
        texto={vm.filtrandoPorResponsavel && !vm.busca && !vm.situacao ? 'Aqui aparecem só as empresas em que você é o responsável no seu setor. Quem distribui as empresas é o Cadastro › Empresas por responsável.' : undefined}>
        {/* a saída do vazio (revisão da UI, 18/10/2026) */}
        {(vm.busca || vm.situacao) && <button type="button" className="btn btn-outline" onClick={vm.limparFiltros}>Limpar a busca e a situação</button>}
        {vm.comFiltroSalvo && vm.quantasOcultas > 0 && !vm.verOcultas && <button type="button" className="btn btn-outline" onClick={vm.alternarVerOcultas}>Mostrar as ocultas ({vm.quantasOcultas})</button>}
      </Vazio> : (
        <div ref={tabela} className="table-wrap">
          <table ref={linhasQueSeMovem} className="tabela-empresas">
            <thead><tr>
              <Titulo vm={vm} coluna="codigo" rotulo="Código" />
              <Titulo vm={vm} coluna="nome" rotulo="Empresa" />
              {vm.verResponsavel && <Titulo vm={vm} coluna="responsavel" rotulo="Responsável" />}
              <Titulo vm={vm} coluna="progresso" rotulo="Progresso" />
              <Titulo vm={vm} coluna="etapa" rotulo="Etapa" />
              <Titulo vm={vm} coluna="quando" rotulo="Última vez" />
              {vm.comFiltroSalvo && <th aria-label="Ocultar" />}
            </tr></thead>
            <tbody>
              {!vm.carregando && vm.linhas.map(l => (
                <tr key={l.chave} data-linha={l.chave} className={'linha-abre' + (l.deOutro ? ' linha-de-outro' : '') + (l.oculta ? ' linha-oculta' : '')} tabIndex={0} title={'Ver ' + l.nomeNaTela}
                  onClick={() => vm.abrirEmpresa(l.rota)} onKeyDown={e => { if (e.key === 'Enter') vm.abrirEmpresa(l.rota); }}>
                  <td className="num">
                    {/* a situação em cor: laranja parada, amarelo em andamento, cinza não iniciada, verde concluída */}
                    <span className="codigo-sit">
                      <span className={'bolinha-sit ' + l.situacao} title={l.rotuloSituacao} role="img" aria-label={l.rotuloSituacao} />
                      <span className="codigo-num">{l.codigo ?? '—'}</span>
                    </span>
                  </td>
                  <td>{l.nomeNaTela}</td>
                  {/* o responsável: em branco quando é a própria pessoa; a linha de outro fica apagada (25/11/2026) */}
                  {vm.verResponsavel && <td className="fraco">{l.responsavel}</td>}
                  <td className="num" title={l.concluidas + ' de ' + l.total + ' etapas'}>
                    <span className="progresso-linha">
                      <span className="tarefas-barra"><span className={l.situacao === 'parada' ? 'parada' : undefined} style={{ width: l.porcentagem + '%' }} /></span>
                      <span className="fraco">{l.concluidas}/{l.total}</span>
                    </span>
                  </td>
                  <td className="fraco">{l.etapaAtual}</td>
                  <td className="fraco num" title={l.quandoCompleto || undefined}>{l.quando}</td>
                  {vm.comFiltroSalvo && (
                    <td className="td-ocultar">
                      <button type="button" className="icon-btn icon-btn-sm" aria-pressed={l.oculta}
                        title={l.oculta ? 'Mostrar de novo esta empresa' : 'Ocultar esta empresa (só para você)'} aria-label={(l.oculta ? 'Mostrar ' : 'Ocultar ') + l.nomeNaTela}
                        onClick={e => { e.stopPropagation(); vm.alternarOculta(l.chave); }} onKeyDown={e => e.stopPropagation()}>
                        <Icone nome={l.oculta ? 'repeat' : 'olho'} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {/* o jeito simples de ver de novo as ocultas */}
          {vm.comFiltroSalvo && vm.quantasOcultas > 0 && (
            <p className="hint ocultas-aviso">
              {vm.quantasOcultas === 1 ? '1 empresa oculta' : vm.quantasOcultas + ' empresas ocultas'}.
              <button type="button" className="btn btn-ghost" onClick={vm.alternarVerOcultas}>{vm.verOcultas ? 'Esconder as ocultas' : 'Mostrar as ocultas'}</button>
            </p>
          )}
          {vm.total > LIMITE && <p className="hint" style={{ padding: '8px 16px' }}>Mostrando {LIMITE} de {vm.total}. Use a busca ou a situação.</p>}
        </div>
      )}
      {janela === 'configuracoes' && <JanelaDeMinhasEmpresas titulo="Configurações" icone="settings" fechar={() => setJanela(null)}><ConfiguracoesContabil /></JanelaDeMinhasEmpresas>}
    </section>
  );
}
