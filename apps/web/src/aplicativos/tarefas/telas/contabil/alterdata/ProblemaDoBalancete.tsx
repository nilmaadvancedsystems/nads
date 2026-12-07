// Um erro do balancete aberto, na Correção geral (07/12/2026, "quero bem explicado o que esta errado"):
// o caminho do saldo no mês, o dia em que virou, desde que mês está assim, por que é erro e o passo a passo para corrigir.
import { tarefas as t } from '@nads/core';
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { comLado } from '../../../dados/alterdataBalancete';
import { COMO_CORRIGIR, emReais, ladoDe, porDia, type CaminhoDaConta } from '../../../dados/errosDoBalancete';
import type { ProblemaNaTela } from './useCorrecaoGeral';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dia = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7);
const NA_DICA = { erro: 'com este erro', certo: 'sem este erro', 'sem-dado': 'não conferido' } as const;

export function Saldo({ v }: { v: number }) {
  const { valor, lado } = comLado(v);
  return <>{emReais(valor)}{lado && <abbr className="eb-lado" title={lado === 'D' ? 'Devedor' : 'Credor'}>{lado}</abbr>}</>;
}

/** Saldo anterior, débitos, créditos e saldo final: a conta que leva ao erro. */
function CaminhoDoSaldo({ c }: { c: CaminhoDaConta['conta'] }) {
  return (
    <dl className="eb-caminho">
      <div><dt>Saldo anterior</dt><dd><Saldo v={c.saldoAnterior} /></dd></div>
      <div><dt>Débitos do mês</dt><dd>{emReais(c.debito)}</dd></div>
      <div><dt>Créditos do mês</dt><dd>{emReais(c.credito)}</dd></div>
      <div className="eb-final"><dt>Saldo final</dt><dd><Saldo v={c.saldoAtual} /></dd></div>
    </dl>
  );
}

export function Lancamentos({ caminho, nome }: { caminho: Pick<CaminhoDaConta, 'linhas' | 'virouEm'>; nome: string }) {
  const primeiro = caminho.linhas.findIndex(x => x.l.data === caminho.virouEm);
  return (
    <div className="table-wrap eb-razao">
      <table aria-label={'Lançamentos de ' + nome}>
        <thead><tr><th>Dia</th><th>Contrapartida</th><th>Lote</th><th className="num">Débito</th><th className="num">Crédito</th><th className="num">Saldo</th></tr></thead>
        <tbody>
          {caminho.linhas.map((x, i) => (
            <tr key={x.l.chave} className={x.l.data === caminho.virouEm ? 'eb-virou' : ''}>
              <td>{dia(x.l.data)}</td>
              <td className="eb-contra">{x.contrapartida?.descricao || 'Sem contrapartida única'}{i === primeiro && <span className="badge badge-bad">Virou neste dia</span>}</td>
              <td>{x.l.lote}</td>
              <td className="num">{x.ehDebito && emReais(x.l.valor)}</td>
              <td className="num">{!x.ehDebito && emReais(x.l.valor)}</td>
              <td className="num"><Saldo v={x.saldo} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DiasQueNaoFecham({ p, completo }: { p: ProblemaNaTela; completo: boolean }) {
  return (
    <div className="table-wrap eb-razao">
      <table aria-label="Lançamentos para conferir">
        <thead><tr><th>Lote</th><th>Conta</th><th>Pode faltar</th><th className="num">Valor</th></tr></thead>
        {porDia(p.lancamentos).map(d => (
          <tbody key={d.data}>
            <tr className="eb-dia">
              <td colSpan={2}>Dia {dia(d.data)}</td>
              <td colSpan={2} className="num">{completo && <>Faltam {emReais(d.diferenca)} de {d.diferenca < 0 ? 'crédito' : 'débito'}</>}</td>
            </tr>
            {d.itens.map((l, i) => (
              <tr key={i}>
                <td>{l.lote || '—'}</td>
                <td className="eb-contra">{l.conta != null && l.conta > 0 && <b>{l.conta} </b>}{l.nome}</td>
                <td>{l.saldo < 0 ? 'A conta de crédito' : 'A conta de débito'}</td>
                <td className="num"><Saldo v={l.saldo} /></td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** Os 12 meses: em quais o mesmo erro aparece e por qual começar. Clicar abre a empresa naquele mês. */
function DesdeQuando({ tempo, competencia, onMes }: { tempo: NonNullable<ProblemaNaTela['tempo']>; competencia: string; onMes: (c: string) => void }) {
  const desde = t.rotuloCompetencia(tempo.desde);
  return (
    <div className="eb-tempo">
      <h4>{tempo.podeSerAntes ? 'Pelo menos desde ' + desde : 'Desde ' + desde}</h4>
      {tempo.quantos > 1 && (
        <div className="eb-comece">
          <p>Comece a correção por {desde}: o saldo errado passa de um mês para o outro.</p>
          <button type="button" className="btn btn-outline" onClick={() => onMes(tempo.desde)}>Abrir {desde}</button>
        </div>
      )}
      <div className="eb-meses">
        {tempo.meses.map(m => {
          const nome = t.rotuloCompetencia(m.mes) + ', ' + NA_DICA[m.situacao];
          return <button key={m.mes} type="button" className={'eb-mes ' + m.situacao} aria-current={m.mes === competencia || undefined} title={nome} aria-label={nome} onClick={() => onMes(m.mes)}>{MESES[Number(m.mes.slice(5, 7)) - 1]}</button>;
        })}
      </div>
    </div>
  );
}

export function CorpoDoProblema({ p, competencia, onMes, completo }: {
  p: ProblemaNaTela; competencia: string; onMes: (c: string) => void;
  /** a lista de erros da empresa não foi cortada: dá para somar o dia */
  completo: boolean;
}) {
  const [vendo, setVendo] = useState(false);
  const { erro, caminho, tempo } = p;
  const fecha = p.tipo === 'nao-fecha';
  const como = COMO_CORRIGIR[p.tipo];
  const semLista = fecha && !p.lancamentos.length;
  const lado = ladoDe(erro.saldo), certo = ladoDe(-erro.saldo);
  return (
    <>
      {!fecha && caminho && <CaminhoDoSaldo c={caminho.conta} />}
      <div className="eb-colunas">
        <div>
          <h4>O que está errado</h4>
          {fecha ? <p>O {erro.saldo < 0 ? 'débito' : 'crédito'} do mês está <b>{emReais(erro.saldo)}</b> maior que o {erro.saldo < 0 ? 'crédito' : 'débito'}.</p> : (
            <p>
              A conta terminou o mês com saldo <b>{lado} de {emReais(erro.saldo)}</b>, e devia {p.tipo === 'adiantamento-salarial' ? 'zerar' : 'ser ' + certo + ' ou zero'}.
              {caminho?.virouEm === '' && ' O saldo já veio ' + lado + ' do mês anterior.'}
              {!!caminho?.virouEm && <> O saldo ficou {lado} em <b>{dia(caminho.virouEm)}</b> e não voltou.</>}
            </p>
          )}
          <p className="eb-porque">{como ? como.porque : erro.explica}</p>
        </div>
        {como && !semLista && <div><h4>Como corrigir no Alterdata</h4><ol>{como.passos.map(x => <li key={x}>{x}</li>)}</ol></div>}
      </div>
      {fecha && (!semLista ? <div><h4>Lançamentos para conferir</h4><DiasQueNaoFecham p={p} completo={completo} /></div>
        : <p className="eb-porque">O robô não achou lançamento com um lado só neste mês. Confira os lotes do mês no Alterdata.</p>)}
      {!fecha && tempo && tempo.quantos > 1 && <DesdeQuando tempo={tempo} competencia={competencia} onMes={onMes} />}
      {!!caminho?.linhas.length && (
        <div className="eb-ver">
          <button type="button" className="btn btn-outline" aria-expanded={vendo} onClick={() => setVendo(!vendo)}>
            <Icone nome="list" width={16} height={16} />{vendo ? 'Esconder os lançamentos' : caminho.linhas.length === 1 ? 'Ver o lançamento do mês' : 'Ver os ' + caminho.linhas.length + ' lançamentos do mês'}
          </button>
          {vendo && <Lancamentos caminho={caminho} nome={erro.nome} />}
        </div>
      )}
    </>
  );
}
