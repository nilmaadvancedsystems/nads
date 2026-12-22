// As férias do DP (10/12/2026, o "PUXAR RELATORIO DE FERIAS" que o Vitor gravou: "puxar as férias"): em Salários e INSS, o período e o
// botão que pede ao robô do PC os recibos de férias (DP › Férias › Relatórios de Férias › Recibo, as férias iniciadas no período, de
// todos os funcionários). A planilha volta pelo pedido e o core (tarefas/regras/feriasDoDp.ts) lê de cada funcionário o gozo, o bruto,
// o INSS (por linha: pode vir um por mês), o IRRF e o líquido. O campo do nome filtra (o Ailton da 49).
import { tarefas as t } from '@nads/core';
import { Icone } from '@nads/ui';
import { useEffect, useState } from 'react';
import { ouvirFeriasDoDp, pedirFeriasDoDp, planilhaDasFerias, roboDePcDoUsuario, type PedidoDasFerias } from '../../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
const brl = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const mesBR = (am: string) => am.slice(5, 7) + '/' + am.slice(0, 4);
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function FeriasDoDp({ codigo, empresa, meses }: { codigo: number | null; empresa: string; meses: string[] }) {
  const doPc = roboDePcDoUsuario();
  const [de, setDe] = useState(meses[0] || '');
  const [ate, setAte] = useState(meses[meses.length - 1] || '');
  const [nome, setNome] = useState('');
  const [pedidos, setPedidos] = useState<PedidoDasFerias[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  const [lido, setLido] = useState<{ id: string; r: t.FeriasDoDp } | null>(null);
  useEffect(() => {
    if (!codigo || !doPc) return;
    return ouvirFeriasDoDp(codigo, setPedidos, e => setFalha(e.message));
  }, [codigo, doPc]);
  const doPeriodo = pedidos.filter(p => p.competencia === de && p.ate === ate);
  const ultimo = doPeriodo[0] || null;
  const pronto = doPeriodo.find(p => p.status === 'pronto' && p.arquivo) || null;
  useEffect(() => {
    if (!pronto || lido?.id === pronto.id) return;
    let vivo = true;
    planilhaDasFerias(pronto).then(buf => { if (vivo) setLido({ id: pronto.id, r: t.lerFeriasDoDpDoArquivo(buf) }); }, e => { if (vivo) setFalha(String(e?.message || e)); });
    return () => { vivo = false; };
  }, [pronto, lido?.id]);
  if (!doPc || !codigo) return null;
  const andando = !!ultimo && ANDANDO.includes(ultimo.status);
  const r = pronto && lido?.id === pronto.id ? lido.r : null;
  const filtro = sem(nome.trim());
  const funcs = r ? r.funcionarios.filter(f => !filtro || sem(f.funcionario).includes(filtro)) : [];
  const crua = r ? r.crua.filter((l, i) => !filtro || i === 0 || sem(l.join(' ')).includes(filtro)) : [];

  async function pedir() {
    if (!codigo || !de || !ate) return;
    setPedindo(true);
    setFalha('');
    try { await pedirFeriasDoDp({ codigo, empresa, competencia: de, ate }); }
    catch (e) { setFalha(String((e as Error)?.message || e)); }
    finally { setPedindo(false); }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="card-head"><h3>Férias (DP)</h3></div>
      <div className="btn-row" style={{ marginTop: 0, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 8 }}>
        <select className="input input-sm" style={{ width: 'auto' }} value={de} onChange={e => { const v = e.target.value; setDe(v); if (ate < v) setAte(v); }} aria-label="Início">
          {meses.map(m => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
        <span className="hint">a</span>
        <select className="input input-sm" style={{ width: 'auto' }} value={ate} onChange={e => setAte(e.target.value)} aria-label="Fim">
          {meses.filter(m => m >= de).map(m => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
        <button type="button" className="btn btn-outline btn-sm" disabled={pedindo || andando || !de || !ate || ate < de} onClick={() => { void pedir(); }}
          title="O robô do seu PC abre o DP, Férias › Relatórios de Férias › Recibo, as férias iniciadas no período, e manda a planilha">
          {pedindo || andando ? <span className="btn-spinner" /> : <Icone nome="robo" />}Puxar pelo robô
        </button>
        <input className="input input-sm" style={{ width: 180 }} placeholder="Funcionário" value={nome} onChange={e => setNome(e.target.value)} aria-label="Funcionário" />
        <span className="hint">
          {andando ? 'Com o robô: ' + (ultimo?.etapa || 'na fila') : ultimo?.status === 'erro' ? 'O robô parou: ' + ultimo.erro : pronto ? 'Puxado em ' + new Date(pronto.criadoEm).toLocaleString('pt-BR') : 'Os recibos de férias iniciadas no período, de todos os funcionários.'}
        </span>
      </div>
      {falha && <p className="ext-neg">{falha}</p>}
      {r && r.lida && (
        <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
          {!funcs.length && <p className="hint">Nenhuma férias {filtro ? 'de "' + nome + '" ' : ''}iniciada no período.</p>}
          {funcs.map((f, i) => (
            <div key={f.funcionario + i}>
              <p style={{ margin: '0 0 4px' }}><strong>{f.funcionario}</strong>{f.gozo ? ' · gozo de ' + f.gozo.de + ' a ' + f.gozo.ate : ''}</p>
              <table className="table-compact">
                <tbody>
                  <tr><td>Bruto</td><td style={{ textAlign: 'right' }}>{brl(f.bruto)}</td></tr>
                  {f.inss.length ? f.inss.map((x, j) => <tr key={j}><td>{x.evento}</td><td style={{ textAlign: 'right' }}>{brl(x.valor)}</td></tr>) : <tr><td>INSS</td><td style={{ textAlign: 'right' }}>—</td></tr>}
                  {f.inss.length > 1 && <tr><td>INSS (soma)</td><td style={{ textAlign: 'right' }}>{brl(Math.round(f.inss.reduce((a, x) => a + x.valor, 0) * 100) / 100)}</td></tr>}
                  <tr><td>IRRF</td><td style={{ textAlign: 'right' }}>{brl(f.irrf)}</td></tr>
                  <tr><td><strong>Líquido</strong></td><td style={{ textAlign: 'right' }}><strong>{brl(f.liquido)}</strong></td></tr>
                </tbody>
              </table>
              <details style={{ marginTop: 4 }}>
                <summary className="hint">Todos os eventos ({f.eventos.length})</summary>
                <table className="table-compact"><tbody>{f.eventos.map((e, j) => <tr key={j}><td>{e.evento}</td><td style={{ textAlign: 'right' }}>{brl(e.valor)}</td></tr>)}</tbody></table>
              </details>
            </div>
          ))}
        </div>
      )}
      {r && !r.lida && (
        <div style={{ marginTop: 10, overflowX: 'auto' }}>
          <p className="hint">Não reconheci o jeito desta planilha: ela vai como veio{filtro ? ' (só as linhas com "' + nome + '")' : ''}.</p>
          <table className="table-compact"><tbody>{crua.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}
