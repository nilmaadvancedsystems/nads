// Os papéis do mês na aba Relatórios do Fiscal (02/12/2026: "coloca um modulo so de relatorios, bem estruturado, ai essa aba
// de papeis do mes vai ir pra la"; no mesmo dia, "preciso que fique na aba do fiscal, apenas eles utilizam"): cada papel é
// uma página da barra lateral (Etiquetas do mês, Protocolo de tributos, de extratos e da REINF; /tarefas/fiscal/papel-<papel>),
// no lugar da janela "Papéis do mês" do Cadastro › Empresas. Em cima, o que o papel é; depois, as opções numa grade
// (rótulo e escolha), as empresas (a busca filtra; todas marcadas, a caixa do topo marca e desmarca todas) e, no pé, o
// total e Imprimir. As regras e a impressão são as de sempre (usePapeisDoMes).
import { Icone, Interruptor, Segmentado, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { useListaDoCadastro } from '../cadastro/escolher/useListaDoCadastro';
import { usePapeisDoMes, type PapelDoMes } from './usePapeisDoMes';

/** As páginas do Relatórios, na ordem da barra lateral (o id da página é o do papel). */
export const PAPEIS_DO_MES: readonly PapelDoMes[] = ['etiquetas', 'protocolo', 'extratos', 'reinf'];

const TITULOS: Record<PapelDoMes, string> = {
  etiquetas: 'Etiquetas do mês', protocolo: 'Protocolo de entrega de tributos', extratos: 'Protocolo de extratos', reinf: 'Protocolo da REINF',
};
const DESCRICOES: Record<PapelDoMes, string> = {
  etiquetas: 'A etiqueta do envelope de cada empresa no mês, com o QR do Arquivo físico. Uma por folha A4 deitada.',
  protocolo: 'A folha de entrega das guias do mês, por grupo de regime, para o cliente assinar o recebimento.',
  extratos: 'O ano inteiro, mês a mês: os extratos que cada empresa com banco já mandou.',
  reinf: 'O ano inteiro, mês a mês: a REINF de cada empresa, transmitida pelo Fiscal ou feita pelo DP.',
};
const ICONES: Record<PapelDoMes, 'fileText' | 'list' | 'landmark' | 'fileUp'> = { etiquetas: 'fileText', protocolo: 'list', extratos: 'landmark', reinf: 'fileUp' };
const PREENCHER: Record<PapelDoMes, string> = {
  etiquetas: '', protocolo: 'com as guias já entregues', extratos: 'com os extratos já recebidos', reinf: 'com as REINF já transmitidas',
};
const VAZIOS: Record<PapelDoMes, string> = {
  etiquetas: 'Nenhuma empresa com essa busca.', protocolo: 'Nenhuma empresa neste grupo com essa busca.',
  extratos: 'Nenhuma empresa com banco no cadastro com essa busca.', reinf: 'Nenhuma empresa com REINF no Fiscal ou no DP com essa busca.',
};

export function Relatorios({ pagina }: { pagina: string }) {
  const papel: PapelDoMes = PAPEIS_DO_MES.includes(pagina as PapelDoMes) ? (pagina as PapelDoMes) : 'etiquetas';
  const lista = useListaDoCadastro();
  const vm = usePapeisDoMes(lista.linhas, papel);
  useCarregando(lista.carregando);
  const etiquetas = papel === 'etiquetas';
  const reinf = papel === 'reinf';
  // o que já veio para preencher, ao lado do interruptor
  const jaVeio = vm.doAno
    ? (vm.lendoDoAno ? '(lendo…)' : reinf ? '(' + vm.reinfNoAno + ' feitas no DP no ano)' : '(' + vm.extratosNoAno + ' no ano)')
    : vm.carregandoEntregas ? '(lendo…)' : '(' + vm.guiasNoMes + ' no mês)';
  // imprimir antes de a leitura chegar sairia sem o preenchimento
  const lendo = !etiquetas && vm.preencher && (vm.doAno ? vm.lendoDoAno : vm.carregandoEntregas);
  return (
    <section className="card relatorio-papel">
      <header className="relatorio-topo">
        <span className="relatorio-icone"><Icone nome={ICONES[papel]} /></span>
        {/* o título já está no alto da página: aqui, o que o papel é */}
        <p className="relatorio-descricao" aria-label={TITULOS[papel]}>{DESCRICOES[papel]}</p>
      </header>

      <form className="relatorio-corpo" onSubmit={ev => { ev.preventDefault(); void vm.imprimir(); }}>
        <div className="papeis-opcoes">
          {vm.doAno ? (
            <><span>Ano</span><Segmentado valor={String(vm.ano)} opcoes={vm.anos} onMudar={vm.setAno} /></>
          ) : (
            <><span>Competência</span><SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" /></>
          )}
          {etiquetas ? (
            <>
              <span>Departamento</span><Segmentado valor={vm.departamento} opcoes={vm.departamentos} onMudar={vm.setDepartamento} />
              <span>Na caixa</span><Segmentado valor={vm.caixa} opcoes={vm.textosDaCaixa} onMudar={vm.setCaixa} />
            </>
          ) : (
            <>
              {papel === 'protocolo' && <><span>Grupo</span><Segmentado valor={vm.grupo.id} opcoes={vm.grupos} onMudar={vm.setGrupo} /></>}
              <span>Preencher</span>
              <span className="papeis-linha">
                <Interruptor ligado={vm.preencher} onMudar={vm.alternarPreencher} rotulo={'Preencher ' + PREENCHER[papel]} />
                <span>{PREENCHER[papel]} {vm.preencher && jaVeio}</span>
              </span>
            </>
          )}
        </div>

        <div className="papeis-empresas">
          <div className="relatorio-empresas-topo">
            <label className="papeis-empresas-topo">
              <input type="checkbox" checked={!!vm.empresas.length && vm.quantas === vm.empresas.length}
                ref={el => { if (el) el.indeterminate = vm.quantas > 0 && vm.quantas < vm.empresas.length; }}
                onChange={() => (vm.quantas === vm.empresas.length ? vm.desmarcarTodas() : vm.marcarTodas())} />
              <b>Empresas</b><span className="fraco">{vm.quantas} de {vm.empresas.length} marcadas</span>
            </label>
            <span className="tarefas-barra-espaco" />
            <label className="busca-curta">
              <Icone nome="search" />
              <input type="text" placeholder="Buscar empresa" aria-label="Buscar empresa (nome ou código)" value={lista.busca}
                onChange={e => lista.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') lista.setBusca(''); }} />
            </label>
          </div>
          {lista.carregando ? <p className="fraco">Lendo as empresas…</p> : vm.empresas.length ? (
            <ul className="papeis-lista">
              {vm.empresas.map(e => (
                <li key={e.chave}>
                  <label className="papeis-item">
                    <input type="checkbox" checked={e.marcada} onChange={() => vm.alternar(e.chave)} />
                    <span className="num fraco">{e.codigo ?? '—'}</span>
                    <span className="papeis-nome" title={e.nome}>{e.nome}</span>
                    {etiquetas && e.caixa && <span className="badge badge-neutral">{e.caixa}</span>}
                  </label>
                </li>
              ))}
            </ul>
          ) : <Vazio compacto icone="search" titulo={VAZIOS[papel]} />}
        </div>

        <div className="relatorio-pe">
          <span className="papeis-total fraco">{etiquetas
            ? vm.quantas + (vm.quantas === 1 ? ' etiqueta' : ' etiquetas') + ' · uma por folha A4 deitada'
            : vm.quantas + (vm.quantas === 1 ? ' empresa' : ' empresas') + (papel === 'extratos' ? ' · A4 em pé' : ' · A4 deitado')}</span>
          <button type="submit" className="btn btn-primary" disabled={!vm.quantas || lendo} title={lendo ? 'Lendo o que já veio para preencher' : undefined}><Icone nome="printer" />Imprimir</button>
        </div>
      </form>
    </section>
  );
}
