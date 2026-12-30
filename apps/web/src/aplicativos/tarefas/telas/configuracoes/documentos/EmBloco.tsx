// Gestão de documentos › Em bloco (30/12/2026: "faz tbm uma aba que facilita, que ajuda na configuracao em bloco"): de um lado as
// empresas, do outro o que muda nelas. Só desenha: o estado vem de useEmBloco.ts.
import { NovoDocumento, type Vm } from './GestaoDeDocumentos';
import type { Escolha } from './useEmBloco';

const empresas = (n: number) => n + (n === 1 ? ' empresa' : ' empresas');

export function EmBloco({ vm }: { vm: Vm }) {
  const b = vm.bloco;
  const grupos = [...new Map(b.documentos.map(d => [d.grupo?.id ?? d.id, d.grupo?.nome ?? '']))];
  return (
    <div className="gd-bloco-tela">
      <section className="gd-lado" aria-label="Empresas">
        <label className="gd-todas">
          <input type="checkbox" checked={b.todasMarcadas} onChange={b.marcarTodas} />
          <b>1. Empresas</b>
          <span className="fraco num">{b.quantasMarcadas} de {vm.total}</span>
        </label>
        <div className="gd-rola">
          {vm.linhas.map(l => (
            <label key={l.nome} className={'gd-escolha' + (b.marcadas.has(l.nome) ? ' on' : '')}>
              <input type="checkbox" checked={b.marcadas.has(l.nome)} onChange={() => b.marcar(l.nome)} />
              <span className="fat-grupo-nome"><b className="num">{l.codigo}</b> · {l.nomeNaTela}</span>
              <span className="fraco">{l.ligado ? l.resumo : 'Desligado'}</span>
            </label>
          ))}
        </div>
      </section>
      <section className="gd-lado" aria-label="O que muda">
        <div className="gd-todas"><b>2. O que muda</b><span className="fraco">o resto fica como está</span><span className="tarefas-barra-espaco" />{(b.temEscolha || b.quantasMarcadas > 0) && <button type="button" className="btn btn-link" onClick={b.limpar}>Limpar</button>}</div>
        <div className="gd-rola">
          <Linha nome="Passo a passo do envio" sim="Ligar" nao="Desligar" valor={b.passoAPasso} mudar={b.mudarPassoAPasso} />
          {grupos.map(([id, nome]) => (
            <div key={id} role="group" aria-label={nome || undefined}>
              {nome && <span className="gd-grupo">{nome}</span>}
              {b.documentos.filter(d => (d.grupo?.id ?? d.id) === id).map(d => <Linha key={d.id} nome={d.curto ?? d.rotulo} sim="Pedir" nao="Não pedir" valor={b.escolha(d.id)} mudar={v => b.escolher(d.id, v)} />)}
            </div>
          ))}
          <div className="gd-linha"><NovoDocumento criar={b.criar} /></div>
        </div>
      </section>
      <footer className="gd-pe">
        <button type="button" className="btn btn-primary" disabled={!b.quantasMudam || b.aplicando} onClick={() => { void b.aplicar(); }}>{b.aplicando ? 'Aplicando…' : 'Aplicar'}</button>
        {b.quantasDesfaz > 0 && <button type="button" className="btn btn-outline" disabled={b.aplicando} onClick={() => { void b.voltarAtras(); }}>Desfazer</button>}
        <span className="gd-pe-texto">
          {!b.quantasMarcadas ? 'Marque as empresas e o que muda nelas.' : !b.temEscolha ? 'Agora escolha o que muda.'
            : !b.quantasMudam ? 'Elas já estão assim.' : <><b>Muda em {empresas(b.quantasMudam)}</b>. {b.resumoCurto.join('. ')}.</>}
          {b.foraDoFiltro > 0 && <span className="fraco"> {empresas(b.foraDoFiltro)} fora do filtro de agora.</span>}
        </span>
      </footer>
    </div>
  );
}

/** Os dois botões; sem nenhum marcado, a empresa fica como está. */
const Linha = ({ nome, sim, nao, valor, mudar }: { nome: string; sim: string; nao: string; valor: Escolha; mudar: (v: Escolha) => void }) => (
  <div className="gd-linha" role="group" aria-label={nome}>
    <span className="gd-linha-nome">{nome}</span>
    {([['sim', sim], ['nao', nao]] as const).map(([v, rotulo]) => (
      <button key={v} type="button" className={'chip-f' + (valor === v ? ' on' : '')} aria-pressed={valor === v} onClick={() => mudar(valor === v ? '' : v)}>{rotulo}</button>
    ))}
  </div>
);
