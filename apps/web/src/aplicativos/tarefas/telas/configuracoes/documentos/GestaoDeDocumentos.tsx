// Configurações › Desenvolvedor › Gestão de documentos (30/12/2026): cada empresa numa linha; o toque abre o que o cliente dela manda
// por mês, em botões de marcar que já salvam. Só desenha: o estado vem de useGestaoDeDocumentos.ts.
import { Esqueleto, Icone, Interruptor, LogoBanco, Vazio, useCarregando, type NomeIcone } from '@nads/ui';
import { MenuDeFiltro } from '../../dp/MenuDeFiltro';
import { useGestaoDeDocumentos, type SituacaoDoChecklist } from './useGestaoDeDocumentos';
import './gestaoDeDocumentos.css';

type Vm = ReturnType<typeof useGestaoDeDocumentos>;
const ICONES: Record<string, NomeIcone> = { notas: 'fileText', distribuicao: 'moedas', despesas: 'recibo', banco: 'landmark' };

export function GestaoDeDocumentos() {
  const vm = useGestaoDeDocumentos();
  useCarregando(vm.carregando);
  return (
    <section className="gd">
      <div className="tarefas-barra-topo">
        <span className="tarefas-contador"><Icone nome="briefcase" /><b>{vm.total}</b> empresas</span>
        <span className="tarefas-contador"><Icone nome="checkCircle" /><b>{vm.ligadas}</b> com o checklist ligado</span>
        <span className="tarefas-barra-espaco" />
        <label className="busca-curta">
          <Icone nome="search" />
          <input type="text" placeholder="Buscar empresa" aria-label="Buscar empresa (nome ou código)" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <MenuDeFiltro rotulo="Responsável" todos="Todos" valor={vm.responsavel} mudar={vm.setResponsavel} opcoes={vm.responsaveis} />
        <MenuDeFiltro rotulo="Situação" todos="Todas" valor={vm.situacao} mudar={v => vm.setSituacao(v as SituacaoDoChecklist)}
          opcoes={[{ valor: 'ligado', rotulo: 'Checklist ligado' }, { valor: 'desligado', rotulo: 'Checklist desligado' }, { valor: 'sem-banco', rotulo: 'Sem banco' }, { valor: 'sem-segmento', rotulo: 'Sem segmento' }]} />
      </div>
      {vm.carregando ? <Esqueleto linhas={8} /> : !vm.linhas.length ? (
        <Vazio icone="search" titulo="Nenhuma empresa com isso"><button type="button" className="btn btn-outline" onClick={vm.limpar}>Limpar os filtros</button></Vazio>
      ) : (
        <div className="fat-grupos gd-lista">
          {vm.linhas.map(l => {
            const aberta = vm.aberta === l.nome;
            return (
              <div key={l.nome} className={'fat-grupo' + (aberta ? ' aberto' : '')}>
                <button type="button" className="fat-grupo-linha" aria-expanded={aberta} onClick={() => vm.abrir(l)}>
                  <Icone nome={aberta ? 'chevronDown' : 'chevronRight'} />
                  <span className="fat-grupo-nome"><b className="num">{l.codigo}</b> · {l.nomeNaTela}</span>
                  <span className="fraco gd-resumo">{l.resumo}</span>
                  <span className={'badge ' + (l.ligado ? 'badge-ok' : 'badge-neutral')}>{l.ligado ? 'Ligado' : 'Desligado'}</span>
                </button>
                {aberta && <Empresa vm={vm} l={l} />}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Empresa({ vm, l }: { vm: Vm; l: Vm['linhas'][number] }) {
  return (
    <div className="gd-empresa">
      <div className="gd-bloco">
        <span className="gd-nome"><Icone nome="checkCircle" />Checklist na Área do Cliente</span>
        <Interruptor ligado={l.ligado} rotulo={'Checklist na Área do Cliente: ' + l.nomeNaTela} onMudar={() => vm.ligar(l)} />
      </div>
      <div className="gd-bloco">
        <span className="gd-nome"><Icone nome="briefcase" />Segmento</span>
        <span className="gd-opcoes" role="group" aria-label="Segmento">
          {vm.segmentos.map(s => <Marca key={s.id} on={l.segmentos.includes(s.id)} rotulo={s.rotulo} onClick={() => vm.alternarSegmento(l, s.id)} />)}
        </span>
      </div>
      {l.blocos.map(b => (
        <div key={b.id} className="gd-bloco">
          <span className="gd-nome">{b.id.startsWith('banco-') ? <LogoBanco banco={b.marca ?? ''} cor /> : <Icone nome={ICONES[b.id] ?? 'fileText'} />}{b.nome}</span>
          <span className="gd-opcoes" role="group" aria-label={b.nome}>
            {b.opcoes.map(o => <Marca key={o.id} on={o.marcado} rotulo={b.opcoes.length === 1 ? 'Pedir todo mês' : o.curto ?? o.rotulo} onClick={() => vm.marcar(l, o)} />)}
            {b.id === 'banco' && <button type="button" className="btn btn-link" onClick={() => vm.abrirCadastro(l)}>Cadastrar o banco</button>}
          </span>
        </div>
      ))}
    </div>
  );
}

const Marca = ({ on, rotulo, onClick }: { on: boolean; rotulo: string; onClick: () => void }) => (
  <button type="button" className={'chip-f' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>{rotulo}</button>
);
