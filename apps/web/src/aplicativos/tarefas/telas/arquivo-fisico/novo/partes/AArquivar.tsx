// Os envelopes impressos que esperam, por fileira de destino: guarda com um clique quando só há uma caixa possível, ou todos
// os marcados de uma vez.
import type { arquivoFisico as af } from '@nads/core';
import { Alerta, BotaoIcone, Esqueleto, MenuSuspenso, Vazio } from '@nads/ui';
import { Fragment } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useAArquivar } from '../useFilas';
import { AcoesDasMarcadas } from './AcoesDasMarcadas';
import { BuscaDaPagina } from './BuscaDaPagina';
import { Empresa } from './pecas';
import { Andamento, FalhasDoLote, MaisLinhas, Marcar, seguirNaFila } from './pecasDoLote';
import '../filas.css';

type Fila = ReturnType<typeof useAArquivar>;
interface DaLinha { vm: ArquivoNovo; f: Fila; x: af.ItemDaFila }

export function AArquivar({ vm, fila }: { vm: ArquivoNovo; fila: af.FilaParaArquivar }) {
  const f = useAArquivar(vm, fila);
  const quantas = f.marcadas.length;
  return (
    <>
      <FalhasDoLote falhas={f.falhas} fechar={f.limparFalhas} />
      <section className="card dp-lista">
        <div className="dp-lista-topo">
          <h3 className="dp-titulo">A arquivar</h3>
          <span className="badge badge-neutral">{fila.total}</span>
          <AcoesDasMarcadas quantas={quantas} texto={quantas === 1 ? '1 marcado' : quantas + ' marcados'} desmarcar={f.desmarcar}>
            <button type="button" className="btn btn-primary btn-sm" disabled={vm.ocupado} onClick={() => void f.guardarMarcados()}>{quantas === 1 ? 'Guardar o marcado' : 'Guardar os ' + quantas + ' marcados'}</button>
          </AcoesDasMarcadas>
          <span className="tarefas-barra-espaco" />
          {quantas < f.marcaveis.length && f.marcaveis.length > 1 && <button type="button" className="link-btn" onClick={() => f.marcar(f.marcaveis, true)}>{'Marcar todos os ' + f.marcaveis.length}</button>}
          <BuscaDaPagina vm={vm} exemplo="Código, nome, mês ou quem imprimiu" nome="Filtrar os envelopes" />
          {!vm.exemplos && <BotaoIcone icone="repeat" titulo="Ler os envelopes de novo" disabled={vm.lendo} onClick={vm.reler} />}
        </div>
        <Andamento vm={vm} />
        {vm.erroDosImpressos && vm.impressos.length > 0 && <Alerta naLinha titulo="Não deu para ler os envelopes de novo" texto={vm.erroDosImpressos} />}
        {vm.erroDosImpressos && !vm.impressos.length ? <Vazio compacto icone="alert" titulo="Não deu para ler os envelopes impressos" texto={vm.erroDosImpressos} onTentarDeNovo={vm.reler} />
          : !vm.impressosCarregados ? <Esqueleto linhas={4} />
            : !fila.total ? <Vazio compacto icone="check" texto="Nenhum envelope esperando: tudo o que foi impresso já está no arquivo." />
              : !fila.mostrados ? <Vazio compacto texto="Nenhum envelope com esse filtro."><button type="button" className="btn btn-outline" onClick={() => vm.mudarTextoDaPagina('')}>Limpar o filtro</button></Vazio>
                : vm.estreita ? <Cartoes vm={vm} f={f} /> : <Tabela vm={vm} f={f} />}
        <MaisLinhas faltam={f.faltam} mostrar={f.mostrarMais} />
      </section>
    </>
  );
}

function MarcarOGrupo({ f, g }: { f: Fila; g: Fila['mostrados'][number] }) {
  const ids = f.marcaveisDe(g.chave);
  if (!ids.length) return null;
  return <Marcar nome={'Marcar todos de ' + g.rotulo} marcado={ids.every(f.estaMarcado)} mudar={sim => f.marcar(ids, sim)} />;
}

const MarcarOItem = ({ f, x }: Omit<DaLinha, 'vm'>) => {
  const semCaixa = !f.destinoDe(x);
  return <Marcar nome={'Marcar o envelope ' + x.envelope + ' de ' + x.ref.codigo + ' ' + x.impresso.nome} marcado={f.estaMarcado(x.id)} desligado={semCaixa}
    dica={semCaixa ? (x.acao === 'criar' ? 'Ainda não há caixa para ele' : 'Escolha a caixa antes') : undefined} mudar={sim => f.marcar([x.id], sim)} />;
};

function Acoes({ vm, f, x }: DaLinha) {
  const destino = f.destinoDe(x);
  const unica = x.opcoes.length === 1 ? x.opcoes[0] : null;
  return (
    <div className="afn-acoes" onClick={e => e.stopPropagation()}>
      {x.acao === 'escolher' && (
        <MenuSuspenso rotulo={destino ? 'Caixa ' + destino.numero : x.botao} titulo={'A caixa do envelope ' + x.envelope} className="btn btn-outline btn-sm" flutuante direita
          itens={x.opcoes.map(o => ({ rotulo: 'Caixa ' + o.numero + ' · ' + o.local, dica: o.aviso || undefined, marcado: o.id === destino?.id, onClick: () => f.escolher(x, o.id) }))} />
      )}
      {destino && <button type="button" data-segue className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={'Guardar o envelope ' + x.envelope + ' de ' + x.ref.codigo + ' na caixa ' + destino.numero} onClick={e => void seguirNaFila(e.currentTarget, () => f.guardar(x))}>Guardar na {destino.numero}</button>}
      {x.acao === 'criar' && <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.abrirEnvelope(x.id)}>{x.botao}</button>}
      <MenuSuspenso rotulo="" icone="mais" semSeta className="icon-btn icon-btn-sm" titulo={'Mais opções do envelope ' + x.envelope + ' de ' + x.ref.codigo} dica="Mais opções" flutuante direita
        itens={[
          ...(unica ? [{ rotulo: 'Abrir a caixa ' + unica.numero, icone: 'arquivo' as const, onClick: () => vm.abrirCaixa(unica.id) }, 'separador' as const] : []),
          { rotulo: 'Remover da fila', icone: 'x', perigo: true, desabilitado: vm.ocupado, onClick: () => void f.remover(x) },
        ]} />
    </div>
  );
}

const rotuloDoGrupo = (g: Fila['mostrados'][number]) => <>{g.rotulo} <span className="fraco">· {g.quantos === 1 ? '1 envelope' : g.quantos + ' envelopes'}</span></>;

function Tabela({ vm, f }: { vm: ArquivoNovo; f: Fila }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela">
        <thead><tr><th className="afn-col-marcar"><span className="sr-only">Marcar</span></th><th>Envelope</th><th>Empresa</th><th>Caixa</th><th>Impresso por</th><th><span className="sr-only">Ações</span></th></tr></thead>
        <tbody>
          {f.mostrados.map(g => (
            <Fragment key={g.chave}>
              <tr className="dp-grupo"><td className="afn-col-marcar"><MarcarOGrupo f={f} g={g} /></td><td colSpan={5}>{rotuloDoGrupo(g)}</td></tr>
              {g.itens.map(x => (
                <tr key={x.id} className="dp-linha-abre" onClick={() => vm.abrirEnvelope(x.id)}>
                  <td className="afn-col-marcar"><MarcarOItem f={f} x={x} /></td>
                  <td><button type="button" className="afn-abre" title="Abrir o envelope" onClick={e => { e.stopPropagation(); vm.abrirEnvelope(x.id); }}><strong>{x.envelope}</strong></button><div className="hint">{x.ref.departamento}</div></td>
                  <td className="wrap"><Empresa codigo={x.ref.codigo} nome={x.impresso.nome} /></td>
                  <td className="wrap">{x.caixa || <span className="fraco">—</span>}{x.aviso && <div className="hint">{x.aviso}</div>}</td>
                  <td className="wrap">{x.impressoPor}</td>
                  <td><Acoes vm={vm} f={f} x={x} /></td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cartoes({ vm, f }: { vm: ArquivoNovo; f: Fila }) {
  return (
    <>
      {f.mostrados.map(g => (
        <Fragment key={g.chave}>
          <div className="afn-grupo"><MarcarOGrupo f={f} g={g} /><h4>{rotuloDoGrupo(g)}</h4></div>
          <ul className="afn-cartoes">
            {g.itens.map(x => (
              <li key={x.id} className="afn-cartao">
                <MarcarOItem f={f} x={x} />
                <div className="afn-cartao-corpo">
                  <button type="button" className="afn-abre" onClick={() => vm.abrirEnvelope(x.id)}>
                    <span><strong>Envelope {x.envelope}</strong></span>
                    <span><Empresa codigo={x.ref.codigo} nome={x.impresso.nome} /></span>
                    <span className="hint">{[x.caixa, x.ref.departamento, 'impresso por ' + x.impressoPor].filter(Boolean).join(' · ')}</span>
                    {x.aviso && <span className="hint">{x.aviso}</span>}
                  </button>
                  <Acoes vm={vm} f={f} x={x} />
                </div>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
    </>
  );
}
