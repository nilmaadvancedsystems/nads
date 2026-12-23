// Os envelopes impressos que esperam, por fileira de destino: guarda com um clique quando só há uma caixa possível, escolhe a
// caixa no menu quando há mais de uma, ou guarda todos os marcados de uma vez.
import { arquivoFisico as af } from '@nads/core';
import { Alerta, Esqueleto, MenuSuspenso, Vazio } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useAArquivar } from '../useFilas';
import { AcoesDasMarcadas } from './AcoesDasMarcadas';
import { BuscaDaPagina, MarcarOGrupo, TopoDaFila } from './BuscaDaPagina';
import { Empresa } from './pecas';
import { Andamento, FalhasDoLote, MaisLinhas, Marcar, MarcarTodas, seguirNaFila } from './pecasDoLote';
import '../filas.css';

type Fila = ReturnType<typeof useAArquivar>;
interface DaLinha { vm: ArquivoNovo; f: Fila; x: af.ItemDaFila }

export function AArquivar({ vm, fila }: { vm: ArquivoNovo; fila: af.FilaParaArquivar }) {
  const f = useAArquivar(vm, fila);
  const quantas = f.marcadas.length;
  const semLista = !!vm.erroDosImpressos && !vm.impressos.length;
  return (
    <>
      {vm.erroDosImpressos && !semLista && (
        <Alerta naLinha className="afn-falhas" titulo="Não deu para atualizar os envelopes" texto={vm.erroDosImpressos}>
          <button type="button" className="btn btn-outline btn-sm" disabled={vm.lendo} onClick={vm.reler}>Tentar de novo</button>
        </Alerta>
      )}
      <FalhasDoLote falhas={f.falhas} fechar={f.limparFalhas} />
      <section className="card dp-lista">
        <TopoDaFila vm={vm} contagem={!fila.total ? '' : fila.total === 1 ? '1 envelope' : fila.total + ' envelopes'}
          todas={vm.estreita && f.marcaveis.length > 1 && <MarcarOsEnvelopes f={f} />}
          busca={<BuscaDaPagina vm={vm} exemplo="Código, nome, mês ou quem imprimiu" nome="Filtrar os envelopes" linhas={fila.total} />}>
          <AcoesDasMarcadas quantas={quantas} texto={quantas === 1 ? '1 marcado' : quantas + ' marcados'} desmarcar={f.desmarcar}>
            <button type="button" className="btn btn-primary btn-sm" disabled={vm.ocupado} onClick={() => void f.guardarMarcados()}>{quantas === 1 ? 'Guardar o marcado' : 'Guardar os ' + quantas}</button>
          </AcoesDasMarcadas>
        </TopoDaFila>
        <Andamento vm={vm} />
        {semLista ? <Vazio compacto icone="alert" titulo="Não deu para ler os envelopes impressos" texto={vm.erroDosImpressos} onTentarDeNovo={vm.reler} />
          : !vm.impressosCarregados ? <Esqueleto linhas={4} />
            : !fila.total ? <Vazio compacto icone="check" texto="Nenhum envelope esperando." />
              : !fila.mostrados ? <Vazio compacto texto="Nenhum envelope com esse filtro."><button type="button" className="btn btn-outline" onClick={() => vm.mudarTextoDaPagina('')}>Limpar o filtro</button></Vazio>
                : vm.estreita ? <Cartoes vm={vm} f={f} /> : <Tabela vm={vm} f={f} />}
        <MaisLinhas faltam={f.faltam} mostrar={f.mostrarMais} artigo="os" />
      </section>
    </>
  );
}

const MarcarOsEnvelopes = ({ f }: { f: Fila }) => (
  <MarcarTodas nome={f.marcaveis.length > 1 ? 'Marcar todos os ' + f.marcaveis.length + ' envelopes' : 'Marcar o envelope'} quantas={f.marcadas.length} marcaveis={f.marcaveis.length}
    marcarTodas={() => f.marcar(f.marcaveis, true)} desmarcar={f.desmarcar} />
);

function MarcarOItem({ f, x }: Omit<DaLinha, 'vm'>) {
  const porque = x.destino ? '' : x.acao === 'criar' ? 'Ainda não há caixa para ele' : 'Escolha a caixa no botão Guardar';
  // o motivo vai também no nome: a dica não aparece no toque
  return <Marcar nome={'Marcar o envelope ' + x.envelope + ' de ' + x.ref.codigo + ' ' + x.impresso.nome + ', ' + x.ref.departamento + (porque && '. ' + porque)}
    marcado={f.estaMarcado(x.id)} desligado={!x.destino} dica={porque || undefined} mudar={sim => f.marcar([x.id], sim)} />;
}

const DoGrupo = ({ f, g }: { f: Fila; g: af.GrupoDaFila }) => <MarcarOGrupo ids={f.marcaveisDe(g.chave)} artigo="os" nome={g.rotulo} estaMarcado={f.estaMarcado} marcar={f.marcar} />;

/** "Fileira 1" não se parte na coluna estreita */
export const fileiraInteira = (lugar: string) => lugar.replace('Fileira ', 'Fileira\u00a0');
const nomeDoGrupo = (g: af.GrupoDaFila) => fileiraInteira(g.rotulo);

/** a caixa fora das prateleiras com o lugar escrito à mão ("Sala dos fundos"): o grupo diz só "Sem prateleira" */
const lugarEscrito = ({ destino }: af.ItemDaFila) => (destino && !destino.lugar && destino.local !== 'Sem prateleira' ? destino.local : '');

/** "impresso por Clara há 3 dias" */
const quemImprimiu = (x: af.ItemDaFila) => ['impresso', x.impresso.impressoPor && 'por ' + x.impresso.impressoPor, af.haQuantosDias(x.dias)].filter(Boolean).join(' ');

function Acoes({ vm, f, x }: DaLinha) {
  const { destino } = x;
  const qual = ' o envelope ' + x.envelope + ' de ' + x.ref.codigo + ', ' + x.ref.departamento;
  return (
    <div className="afn-acoes" onClick={e => e.stopPropagation()}>
      {destino && <button type="button" data-segue className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={x.botao + ':' + qual} onClick={e => void seguirNaFila(e.currentTarget, () => vm.guardarNaCaixa(x.ref, destino))}>{x.botao}</button>}
      {x.acao === 'escolher' && (
        <MenuSuspenso rotulo={<span>{'Guardar '}<span className="sr-only">{qual.trim()}</span></span>} titulo={'Em qual caixa guardar' + qual} className="btn btn-outline btn-sm" flutuante direita
          itens={x.opcoes.map(o => ({ rotulo: 'Caixa ' + o.numero + ' · ' + o.local, dica: o.aviso || undefined, desabilitado: vm.ocupado, onClick: () => void vm.guardarNaCaixa(x.ref, o) }))} />
      )}
      {x.acao === 'criar' && <button type="button" className="btn btn-outline btn-sm" aria-label={x.botao + ' para' + qual} onClick={() => vm.abrirEnvelope(x.id)}>{x.botao}</button>}
      <MenuSuspenso rotulo="" icone="mais" semSeta className="icon-btn icon-btn-sm" titulo={'Mais opções:' + qual} dica="Mais opções" flutuante direita
        itens={[{ rotulo: 'Remover da fila', icone: 'x', perigo: true, desabilitado: vm.ocupado, onClick: () => void f.remover(x) }]} />
    </div>
  );
}

function Tabela({ vm, f }: { vm: ArquivoNovo; f: Fila }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela afn-fila">
        <thead><tr><th className="afn-col-marcar"><MarcarOsEnvelopes f={f} /></th><th>Guardar em</th><th>Envelope</th><th>Empresa</th><th><span className="sr-only">Ações</span></th></tr></thead>
        {f.mostrados.map(g => (
          <tbody key={g.chave}>
            {g.itens.map((x, i) => (
              <tr key={x.id} className="dp-linha-abre" onClick={() => vm.abrirEnvelope(x.id)}>
                <td className="afn-col-marcar"><MarcarOItem f={f} x={x} /></td>
                <td className="wrap">
                  {i ? <span className="sr-only">{g.rotulo}</span> : <div className="afn-fila-nome">{nomeDoGrupo(g)}</div>}
                  {lugarEscrito(x) && <div className="hint">{lugarEscrito(x)}</div>}
                  {!i && <DoGrupo f={f} g={g} />}
                </td>
                <td><button type="button" className="afn-abre" title="Abrir o envelope" onClick={e => { e.stopPropagation(); vm.abrirEnvelope(x.id); }}>{x.envelope}</button><div className="hint">{x.ref.departamento}</div></td>
                <td className="wrap"><Empresa codigo={x.ref.codigo} nome={x.impresso.nome} /><div className="hint">{quemImprimiu(x)}</div>{x.aviso && <div className="hint">{x.aviso}</div>}</td>
                <td><Acoes vm={vm} f={f} x={x} /></td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Cartoes({ vm, f }: { vm: ArquivoNovo; f: Fila }) {
  return f.mostrados.map(g => (
    <div key={g.chave} className="afn-fila-grupo">
      <div className="afn-fila-grupo-topo"><h4 className="afn-fila-nome">{nomeDoGrupo(g)}</h4><DoGrupo f={f} g={g} /></div>
      <ul className="afn-cartoes">
        {g.itens.map(x => (
          <li key={x.id} className="afn-cartao">
            <MarcarOItem f={f} x={x} />
            <div className="afn-cartao-corpo">
              <button type="button" className="afn-abre" onClick={() => vm.abrirEnvelope(x.id)}>
                <span>{x.envelope} · {x.ref.departamento}</span>
                <span><Empresa codigo={x.ref.codigo} nome={x.impresso.nome} /></span>
                {lugarEscrito(x) && <span className="hint">Guardar em: {lugarEscrito(x)}</span>}
                <span className="hint">{quemImprimiu(x)}</span>
                {x.aviso && <span className="hint">{x.aviso}</span>}
              </button>
              <Acoes vm={vm} f={f} x={x} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  ));
}
