// Gestão de documentos › Em bloco (30/12/2026: "faz tbm uma aba que facilita, que ajuda na configuracao em bloco"): de um lado as
// empresas, do outro o que muda nelas. Só desenha: o estado vem de useEmBloco.ts.
import type { areaCliente as ac } from '@nads/core';
import { NovoDocumento, type Vm } from './GestaoDeDocumentos';
import type { LinhaDoBloco, Passo } from './useEmBloco';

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
          <Linha nome="Passo a passo do envio" l={b.passo} opcoes={PASSO} mudar={b.mudarPassoAPasso} />
          {grupos.map(([id, nome]) => (
            <div key={id} role="group" aria-label={nome || undefined}>
              {nome && <span className="gd-grupo">{nome}</span>}
              {b.documentos.filter(d => (d.grupo?.id ?? d.id) === id).map(d => <Linha key={d.id} nome={d.curto ?? d.rotulo} l={b.documento(d.id)} opcoes={PEDIDO} mudar={v => b.escolher(d.id, v)} />)}
            </div>
          ))}
          <div className="gd-linha"><NovoDocumento criar={b.criar} /></div>
        </div>
      </section>
      <footer className="gd-pe">
        <button type="button" className="btn btn-primary" disabled={b.aplicando} onClick={() => { void b.aplicar(); }}>{b.aplicando ? 'Aplicando…' : 'Aplicar'}</button>
        {b.quantasDesfaz > 0 && <button type="button" className="btn btn-outline" disabled={b.aplicando} onClick={() => { void b.voltarAtras(); }}>Desfazer</button>}
        <span className="gd-pe-texto">
          {b.falta || <><b>Muda em {empresas(b.quantasMudam)}</b>. {b.resumoCurto.join('. ')}.</>}
          {b.foraDoFiltro > 0 && <span className="fraco"> {empresas(b.foraDoFiltro)} fora do filtro de agora.</span>}
        </span>
      </footer>
    </div>
  );
}

const PASSO: readonly (readonly [Passo, string])[] = [['nao', 'Desligado'], ['sim', 'Ligado']];
const PEDIDO: readonly (readonly [ac.PedidoNaRelacao, string])[] = [['nao', 'Não pede'], ['opcional', 'Opcional'], ['obrigatorio', 'Obrigatório']];

/** Os botões acendem como as empresas marcadas já estão; com elas diferentes entre si, cada botão diz quantas. O escolhido agora
 *  leva um contorno até o Aplicar. */
function Linha<T extends string>({ nome, l, opcoes, mudar }: { nome: string; l: LinhaDoBloco<T>; opcoes: readonly (readonly [T, string])[]; mudar: (v: T) => void }) {
  return (
    <div className="gd-linha" role="group" aria-label={nome}>
      <span className="gd-linha-nome">{nome}{l.naoTem && <small className="fraco">não existe nessas empresas</small>}</span>
      {opcoes.map(([v, rotulo]) => {
        const aceso = l.aceso === v;
        return (
          <button key={v} type="button" className={'chip-f' + (aceso ? ' on' : '') + (aceso && v === 'obrigatorio' ? ' gd-obrigatorio' : aceso && v === 'nao' ? ' nao' : '') + (aceso && l.nova ? ' novo' : '')} aria-pressed={aceso} disabled={l.naoTem} onClick={() => mudar(v)}>
            {rotulo}{l.varia && !l.nova && !!l.quantas[v] && <small>{l.quantas[v]}</small>}
          </button>
        );
      })}
    </div>
  );
}
