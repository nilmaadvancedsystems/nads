// O INSS por funcionário do DP (10/12/2026, o "PESQUISAR INSS POR FUNCIONARIO" que o Vitor gravou; "mete bala"): na aba INSS de
// Salários e INSS, o mês e o botão que pede ao robô do PC a Conferência INSS por Funcionário (DP › eSocial › Conferências eSocial
// (Pré-fechamento) › Relatórios). A planilha volta pelo pedido e o core (tarefas/regras/inssPorFuncionario.ts) lê o INSS de cada
// funcionário e de cada verba: para achar a diferença entre a guia e a provisão (os 10,52 de 05/2026 da 49).
import { tarefas as t } from '@nads/core';
import { Icone } from '@nads/ui';
import { useEffect, useState } from 'react';
import { ouvirInssPorFuncionario, pedirInssPorFuncionario, planilhaDoInssPorFuncionario, roboDePcDoUsuario, type PedidoDoInssPorFuncionario } from '../../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
const brl = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mesBR = (am: string) => am.slice(5, 7) + '/' + am.slice(0, 4);

export function InssPorFuncionarioDoDp({ codigo, empresa, meses }: { codigo: number | null; empresa: string; meses: string[] }) {
  const doPc = roboDePcDoUsuario();
  const [mes, setMes] = useState(meses[meses.length - 1] || '');
  const [pedidos, setPedidos] = useState<PedidoDoInssPorFuncionario[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  const [lido, setLido] = useState<{ id: string; r: t.InssPorFuncionario } | null>(null);
  const [aberto, setAberto] = useState('');
  useEffect(() => {
    if (!codigo || !doPc) return;
    return ouvirInssPorFuncionario(codigo, setPedidos, e => setFalha(e.message));
  }, [codigo, doPc]);
  const doMes = pedidos.filter(p => p.competencia === mes);
  const ultimo = doMes[0] || null;
  const pronto = doMes.find(p => p.status === 'pronto' && p.arquivo) || null;
  useEffect(() => {
    if (!pronto || lido?.id === pronto.id) return;
    let vivo = true;
    planilhaDoInssPorFuncionario(pronto).then(buf => { if (vivo) setLido({ id: pronto.id, r: t.lerInssPorFuncionarioDoArquivo(buf) }); }, e => { if (vivo) setFalha(String(e?.message || e)); });
    return () => { vivo = false; };
  }, [pronto, lido?.id]);
  if (!doPc || !codigo) return null;
  const andando = !!ultimo && ANDANDO.includes(ultimo.status);
  const r = pronto && lido?.id === pronto.id ? lido.r : null;

  async function pedir() {
    if (!codigo || !mes) return;
    setPedindo(true);
    setFalha('');
    try { await pedirInssPorFuncionario({ codigo, empresa, competencia: mes }); }
    catch (e) { setFalha(String((e as Error)?.message || e)); }
    finally { setPedindo(false); }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="card-head"><h3>INSS por funcionário (DP)</h3></div>
      <div className="btn-row" style={{ marginTop: 0, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 8 }}>
        <select className="input input-sm" style={{ width: 'auto' }} value={mes} onChange={e => setMes(e.target.value)} aria-label="Mês">
          {meses.map(m => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
        <button type="button" className="btn btn-outline btn-sm" disabled={pedindo || andando || !mes} onClick={() => { void pedir(); }}
          title="O robô do seu PC abre o DP, eSocial › Conferências eSocial (Pré-fechamento) › Relatórios › Conferência INSS por Funcionário, e manda a planilha">
          {pedindo || andando ? <span className="btn-spinner" /> : <Icone nome="robo" />}Puxar pelo robô
        </button>
        <span className="hint">
          {andando ? 'Com o robô: ' + (ultimo?.etapa || 'na fila') : ultimo?.status === 'erro' ? 'O robô parou: ' + ultimo.erro : pronto ? 'Puxado em ' + new Date(pronto.criadoEm).toLocaleString('pt-BR') : 'A Conferência INSS por Funcionário do DP, do mês escolhido.'}
        </span>
      </div>
      {falha && <p className="ext-neg">{falha}</p>}
      {r && r.lida && (
        <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
          <p className="hint">
            Total {brl(r.total)}{r.totalDaPlanilha != null && Math.abs(r.totalDaPlanilha - r.total) > 0.004 ? ' · a planilha diz ' + brl(r.totalDaPlanilha) + ' (diferença ' + brl(r.total - r.totalDaPlanilha) + ')' : ''} · {r.porFuncionario.length} funcionário(s)
          </p>
          <table className="table-compact">
            <thead><tr><th>Funcionário</th><th style={{ textAlign: 'right' }}>INSS</th></tr></thead>
            <tbody>
              {r.porFuncionario.flatMap(f => {
                const k = f.codigo + '|' + f.funcionario;
                return [
                  <tr key={k} onClick={() => setAberto(aberto === k ? '' : k)} style={{ cursor: 'pointer' }}>
                    <td>{aberto === k ? '▾ ' : '▸ '}{f.codigo ? f.codigo + ' · ' : ''}{f.funcionario}</td><td style={{ textAlign: 'right' }}>{brl(f.total)}</td>
                  </tr>,
                  ...(aberto === k ? f.verbas.map((v, i) => <tr key={k + i} className="sub"><td style={{ paddingLeft: 24 }}>{v.verba}</td><td style={{ textAlign: 'right' }}>{brl(v.valor)}</td></tr>) : []),
                ];
              })}
            </tbody>
          </table>
          <table className="table-compact">
            <thead><tr><th>Verba</th><th style={{ textAlign: 'right' }}>INSS</th></tr></thead>
            <tbody>{r.porVerba.map(v => <tr key={v.verba}><td>{v.verba}</td><td style={{ textAlign: 'right' }}>{brl(v.total)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {r && !r.lida && (
        <div style={{ marginTop: 10, overflowX: 'auto' }}>
          <p className="hint">Não reconheci as colunas desta planilha: ela vai como veio.</p>
          <table className="table-compact"><tbody>{r.crua.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}
