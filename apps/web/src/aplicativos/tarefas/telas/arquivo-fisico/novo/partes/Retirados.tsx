// O que está fora do arquivo, por pessoa, o mais antigo primeiro: devolver na linha ou vários de uma vez.
import type { arquivoFisico as af } from '@nads/core';
import { Vazio } from '@nads/ui';
import { Fragment } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useRetirados } from '../useFilas';
import { AcoesDasMarcadas } from './AcoesDasMarcadas';
import { BuscaDaPagina } from './BuscaDaPagina';
import { Empresa } from './pecas';
import { Andamento, FalhasDoLote, MaisLinhas, Marcar, seguirNaFila } from './pecasDoLote';
import '../filas.css';

type Fora = ReturnType<typeof useRetirados>;

export function Retirados({ vm, retirados }: { vm: ArquivoNovo; retirados: af.Retirados }) {
  const f = useRetirados(vm, retirados);
  const quantas = f.marcadas.length;
  return (
    <>
      <FalhasDoLote falhas={f.falhas} fechar={f.limparFalhas} />
      <section className="card dp-lista">
        <div className="dp-lista-topo">
          <h3 className="dp-titulo">Retirados</h3>
          <span className="badge badge-neutral">{retirados.total}</span>
          <AcoesDasMarcadas quantas={quantas} texto={quantas === 1 ? '1 marcado' : quantas + ' marcados'} desmarcar={f.desmarcar}>
            <button type="button" className="btn btn-primary btn-sm" disabled={vm.ocupado} onClick={() => void f.devolverMarcados()}>{quantas === 1 ? 'Devolver o marcado' : 'Devolver os ' + quantas + ' marcados'}</button>
          </AcoesDasMarcadas>
          <span className="tarefas-barra-espaco" />
          {quantas < f.marcaveis.length && f.marcaveis.length > 1 && <button type="button" className="link-btn" onClick={() => f.marcar(f.marcaveis, true)}>{'Marcar todos os ' + f.marcaveis.length}</button>}
          <BuscaDaPagina vm={vm} exemplo="Pessoa, código ou empresa" nome="Filtrar por pessoa ou empresa" />
        </div>
        <Andamento vm={vm} />
        {!retirados.total ? <Vazio compacto icone="check" texto="Nada fora: todas as caixas e envelopes estão no arquivo." />
          : !retirados.mostrados ? <Vazio compacto texto="Nada fora com esse filtro."><button type="button" className="btn btn-outline" onClick={() => vm.mudarTextoDaPagina('')}>Limpar o filtro</button></Vazio>
            : vm.estreita ? <Cartoes vm={vm} f={f} /> : <Tabela vm={vm} f={f} />}
        <MaisLinhas faltam={f.faltam} mostrar={f.mostrarMais} />
      </section>
    </>
  );
}

function MarcarOGrupo({ f, g }: { f: Fora; g: Fora['mostrados'][number] }) {
  const ids = f.marcaveisDe(g.chave);
  return <Marcar nome={'Marcar tudo o que está com ' + g.quem} marcado={ids.every(f.estaMarcado)} mudar={sim => f.marcar(ids, sim)} />;
}
const MarcarOItem = ({ f, x }: { f: Fora; x: af.ItemRetirado }) => <Marcar nome={'Marcar: ' + x.daCaixa.codigo + ', ' + x.texto} marcado={f.estaMarcado(x.chave)} mudar={sim => f.marcar([x.chave], sim)} />;

const Devolvido = ({ vm, x }: { vm: ArquivoNovo; x: af.ItemRetirado }) => (
  <button type="button" data-segue className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={'Devolvido: ' + x.texto} onClick={e => { e.stopPropagation(); void seguirNaFila(e.currentTarget, () => vm.devolver(x)); }}>Devolvido</button>
);

const abrir = (vm: ArquivoNovo, x: af.ItemRetirado) => vm.abrirCaixa(x.caixa, x.alvo.envelope ?? undefined);

function Tabela({ vm, f }: { vm: ArquivoNovo; f: Fora }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela">
        <thead><tr><th className="afn-col-marcar"><span className="sr-only">Marcar</span></th><th>O quê</th><th>Empresa</th><th>Volta para</th><th>Fora</th><th>Para quê</th><th><span className="sr-only">Ações</span></th></tr></thead>
        <tbody>
          {f.mostrados.map(g => (
            <Fragment key={g.chave}>
              <tr className="dp-grupo"><td className="afn-col-marcar"><MarcarOGrupo f={f} g={g} /></td><td colSpan={6}>{g.rotulo}</td></tr>
              {g.itens.map(x => (
                <tr key={x.chave} className="dp-linha-abre" onClick={() => abrir(vm, x)}>
                  <td className="afn-col-marcar"><MarcarOItem f={f} x={x} /></td>
                  <td className="wrap"><button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); abrir(vm, x); }}>{x.oQue}</button><div className="hint">{x.rotuloDaCaixa}</div></td>
                  <td className="wrap"><Empresa codigo={x.daCaixa.codigo} nome={x.daCaixa.nome} /></td>
                  <td className="wrap">{x.paraOnde}</td>
                  <td className={x.atrasada ? 'afn-perigo' : undefined}>{x.haQuanto}</td>
                  <td className="wrap">{x.motivo || <span className="fraco">—</span>}</td>
                  <td><div className="afn-acoes"><Devolvido vm={vm} x={x} /></div></td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cartoes({ vm, f }: { vm: ArquivoNovo; f: Fora }) {
  return (
    <>
      {f.mostrados.map(g => (
        <Fragment key={g.chave}>
          <div className="afn-grupo"><MarcarOGrupo f={f} g={g} /><h4>{g.rotulo}</h4></div>
          <ul className="afn-cartoes">
            {g.itens.map(x => (
              <li key={x.chave} className="afn-cartao">
                <MarcarOItem f={f} x={x} />
                <div className="afn-cartao-corpo">
                  <button type="button" className="afn-abre" onClick={() => abrir(vm, x)}>
                    <span><strong>{x.oQue}</strong> · <span className={x.atrasada ? 'afn-perigo' : undefined}>{x.haQuanto}</span></span>
                    <span><Empresa codigo={x.daCaixa.codigo} nome={x.daCaixa.nome} /></span>
                    <span className="hint">{x.rotuloDaCaixa} · volta para {x.paraOnde}</span>
                    {x.motivo && <span className="hint">{x.motivo}</span>}
                  </button>
                  <div className="afn-acoes"><Devolvido vm={vm} x={x} /></div>
                </div>
              </li>
            ))}
          </ul>
        </Fragment>
      ))}
    </>
  );
}
