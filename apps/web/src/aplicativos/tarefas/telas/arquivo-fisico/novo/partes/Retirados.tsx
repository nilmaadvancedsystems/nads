// O que foi retirado do arquivo, por pessoa, o mais antigo primeiro: devolver na linha ou vários de uma vez.
import type { arquivoFisico as af } from '@nads/core';
import { Vazio } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';
import { oQueLevou, useRetirados } from '../useFilas';
import { AcoesDasMarcadas } from './AcoesDasMarcadas';
import { BuscaDaPagina, MarcarOGrupo, TopoDaFila } from './BuscaDaPagina';
import { Empresa } from './pecas';
import { Andamento, FalhasDoLote, MaisLinhas, Marcar, MarcarTodas, seguirNaFila } from './pecasDoLote';
import '../filas.css';

type Levados = ReturnType<typeof useRetirados>;

export function Retirados({ vm, retirados }: { vm: ArquivoNovo; retirados: af.Retirados }) {
  const f = useRetirados(vm, retirados);
  const quantas = f.marcadas.length;
  return (
    <>
      <FalhasDoLote falhas={f.falhas} fechar={f.limparFalhas} />
      <section className="card dp-lista">
        <TopoDaFila vm={vm} contagem={!retirados.total ? '' : retirados.total === 1 ? '1 retirado' : retirados.total + ' retirados'}
          todas={f.marcaveis.length > 1 && <MarcarOsRetirados f={f} />}
          busca={<BuscaDaPagina vm={vm} exemplo="Pessoa, código ou empresa" nome="Filtrar por pessoa ou empresa" linhas={retirados.total} />}>
          <AcoesDasMarcadas quantas={quantas} texto={quantas === 1 ? '1 marcado' : quantas + ' marcados'} desmarcar={f.desmarcar}>
            <button type="button" className="btn btn-primary btn-sm" disabled={vm.ocupado} onClick={() => void f.devolverMarcados()}>{quantas === 1 ? 'Devolver o marcado' : 'Devolver os ' + quantas}</button>
          </AcoesDasMarcadas>
        </TopoDaFila>
        <Andamento vm={vm} />
        {!retirados.total ? <Vazio compacto icone="check" texto="Nada retirado." />
          : !retirados.mostrados ? <Vazio compacto texto="Nada retirado com esse filtro."><button type="button" className="btn btn-outline" onClick={() => vm.mudarTextoDaPagina('')}>Limpar o filtro</button></Vazio>
            : vm.estreita ? <Cartoes vm={vm} f={f} /> : <Tabela vm={vm} f={f} />}
        <MaisLinhas faltam={f.faltam} mostrar={f.mostrarMais} artigo="os" />
      </section>
    </>
  );
}

const MarcarOsRetirados = ({ f }: { f: Levados }) => (
  <MarcarTodas nome={'Marcar todos os ' + f.marcaveis.length + ' retirados'} quantas={f.marcadas.length} marcaveis={f.marcaveis.length}
    marcarTodas={() => f.marcar(f.marcaveis, true)} desmarcar={f.desmarcar} />
);

/** o nome da linha para o leitor de tela; com a caixa, porque a mesma pessoa pode levar duas da mesma empresa */
const qual = (x: af.ItemRetirado) => x.daCaixa.codigo + ', ' + x.texto + ', ' + x.rotuloDaCaixa;

const MarcarOItem = ({ f, x }: { f: Levados; x: af.ItemRetirado }) => <Marcar nome={'Marcar: ' + qual(x)} marcado={f.estaMarcado(x.chave)} mudar={sim => f.marcar([x.chave], sim)} />;

const DoGrupo = ({ f, g }: { f: Levados; g: af.GrupoDeRetirados }) => <MarcarOGrupo ids={f.marcaveisDe(g.chave)} artigo="os" nome={g.quem} estaMarcado={f.estaMarcado} marcar={f.marcar} />;

const Devolver = ({ vm, x }: { vm: ArquivoNovo; x: af.ItemRetirado }) => (
  <button type="button" data-segue className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={'Devolver: ' + qual(x)} onClick={e => { e.stopPropagation(); void seguirNaFila(e.currentTarget, () => vm.devolver(x)); }}>Devolver</button>
);

/** o vermelho é só de quem passou do prazo de cobrar: aqui tudo já está retirado */
const corDoTempo = (x: af.ItemRetirado) => (x.atrasada ? 'afn-perigo' : undefined);
const abrir = (vm: ArquivoNovo, x: af.ItemRetirado) => vm.abrirCaixa(x.caixa, x.alvo.envelope ?? undefined);

/** Com quem está, numa linha só dele; embaixo, uma linha por coisa. Os títulos das colunas, só para o leitor de tela. */
function Tabela({ vm, f }: { vm: ArquivoNovo; f: Levados }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela afn-fila afn-fila-sem-titulos">
        <thead><tr>{['Marcar', 'Há quanto tempo', 'O quê', 'Volta para', 'Ações'].map(t => <th key={t}><span className="sr-only">{t}</span></th>)}</tr></thead>
        {f.mostrados.map(g => (
          <tbody key={g.chave}>
            <tr className="afn-fila-cabeca"><td colSpan={5}><div className="afn-fila-pessoa"><h4 className="afn-fila-nome">{g.quem}</h4><DoGrupo f={f} g={g} /></div></td></tr>
            {g.itens.map(x => (
              <tr key={x.chave} className="dp-linha-abre" onClick={() => abrir(vm, x)}>
                <td className="afn-col-marcar"><MarcarOItem f={f} x={x} /></td>
                <td className="afn-fila-tempo"><span className="sr-only">{g.quem}</span> <span className={corDoTempo(x)}>{x.haQuanto}</span></td>
                <td className="wrap">
                  <button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); abrir(vm, x); }}><Empresa codigo={x.daCaixa.codigo} nome={x.daCaixa.nome} /></button>
                  <div>{oQueLevou(x)}</div>
                  {x.motivo && <div className="hint">{x.motivo}</div>}
                </td>
                <td className="wrap"><span className="fraco" aria-hidden="true">Volta para: </span>{x.paraOnde}</td>
                <td><div className="afn-acoes"><Devolver vm={vm} x={x} /></div></td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Cartoes({ vm, f }: { vm: ArquivoNovo; f: Levados }) {
  return f.mostrados.map(g => (
    <div key={g.chave} className="afn-fila-grupo">
      <div className="afn-fila-grupo-topo"><h4 className="afn-fila-nome">{g.quem}</h4><DoGrupo f={f} g={g} /></div>
      <ul className="afn-cartoes">
        {g.itens.map(x => (
          <li key={x.chave} className="afn-cartao">
            <MarcarOItem f={f} x={x} />
            <div className="afn-cartao-corpo">
              <button type="button" className="afn-abre" onClick={() => abrir(vm, x)}>
                <span><Empresa codigo={x.daCaixa.codigo} nome={x.daCaixa.nome} /></span>
                <span>{oQueLevou(x)}</span>
                <span className={corDoTempo(x)}>{x.haQuanto}</span>
                <span className="hint">Volta para: {x.paraOnde}</span>
                {x.motivo && <span className="hint">{x.motivo}</span>}
              </button>
              <div className="afn-acoes"><Devolver vm={vm} x={x} /></div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  ));
}
