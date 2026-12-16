// A folha de pagamento do DP (10/12/2026, o "PUXAR FOLHA DE PAGAMENTO DO DP" que o Vitor gravou): em Salários e INSS, o mês e o botão
// que pede ao robô do PC a folha (DP › Folha › Relatórios da Folha e Adiantamento › Folha de Pagamento › Folha, todos os funcionários).
// A planilha volta pelo pedido e o core (tarefas/regras/folhaDoDp.ts) lê de cada funcionário os proventos, a base do INSS, o INSS
// descontado, o IRRF e o líquido. O campo do nome filtra; sem reconhecer o desenho, mostra a planilha como veio.
import { tarefas as t } from '@nads/core';
import { Icone } from '@nads/ui';
import { useEffect, useState } from 'react';
import { ouvirFolhaDoDp, pedirFolhaDoDp, planilhaDaFolha, roboDePcDoUsuario, type PedidoDaFolha } from '../../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
const brl = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const mesBR = (am: string) => am.slice(5, 7) + '/' + am.slice(0, 4);
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function FolhaDoDp({ codigo, empresa, meses }: { codigo: number | null; empresa: string; meses: string[] }) {
  const doPc = roboDePcDoUsuario();
  const [mes, setMes] = useState(meses[meses.length - 1] || '');
  const [nome, setNome] = useState('');
  const [pedidos, setPedidos] = useState<PedidoDaFolha[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  const [lido, setLido] = useState<{ id: string; r: t.FolhaDoDp } | null>(null);
  useEffect(() => {
    if (!codigo || !doPc) return;
    return ouvirFolhaDoDp(codigo, setPedidos, e => setFalha(e.message));
  }, [codigo, doPc]);
  const doMes = pedidos.filter(p => p.competencia === mes);
  const ultimo = doMes[0] || null;
  const pronto = doMes.find(p => p.status === 'pronto' && p.arquivo) || null;
  useEffect(() => {
    if (!pronto || lido?.id === pronto.id) return;
    let vivo = true;
    planilhaDaFolha(pronto).then(buf => { if (vivo) setLido({ id: pronto.id, r: t.lerFolhaDoDpDoArquivo(buf) }); }, e => { if (vivo) setFalha(String(e?.message || e)); });
    return () => { vivo = false; };
  }, [pronto, lido?.id]);
  if (!doPc || !codigo) return null;
  const andando = !!ultimo && ANDANDO.includes(ultimo.status);
  const r = pronto && lido?.id === pronto.id ? lido.r : null;
  const filtro = sem(nome.trim());
  const funcs = r ? r.funcionarios.filter(f => !filtro || sem(f.funcionario).includes(filtro)) : [];
  const crua = r ? r.crua.filter((l, i) => !filtro || i === 0 || sem(l.join(' ')).includes(filtro)) : [];

  async function pedir() {
    if (!codigo || !mes) return;
    setPedindo(true);
    setFalha('');
    try { await pedirFolhaDoDp({ codigo, empresa, competencia: mes }); }
    catch (e) { setFalha(String((e as Error)?.message || e).includes('permission') ? 'O banco ainda não aceita o pedido da folha: falta publicar a regra.' : String((e as Error)?.message || e)); }
    finally { setPedindo(false); }
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <div className="card-head"><h3>Folha de pagamento (DP)</h3></div>
      <div className="btn-row" style={{ marginTop: 0, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start', gap: 8 }}>
        <select className="input input-sm" style={{ width: 'auto' }} value={mes} onChange={e => setMes(e.target.value)} aria-label="Mês">
          {meses.map(m => <option key={m} value={m}>{mesBR(m)}</option>)}
        </select>
        <button type="button" className="btn btn-outline btn-sm" disabled={pedindo || andando || !mes} onClick={() => { void pedir(); }}
          title="O robô do seu PC abre o DP, Folha › Relatórios da Folha e Adiantamento › Folha de Pagamento › Folha do mês, e manda a planilha">
          {pedindo || andando ? <span className="btn-spinner" /> : <Icone nome="robo" />}Puxar pelo robô
        </button>
        <input className="input input-sm" style={{ width: 180 }} placeholder="Funcionário" value={nome} onChange={e => setNome(e.target.value)} aria-label="Funcionário" />
        <span className="hint">
          {andando ? 'Com o robô: ' + (ultimo?.etapa || 'na fila') : ultimo?.status === 'erro' ? 'O robô parou: ' + ultimo.erro : pronto ? 'Puxada em ' + new Date(pronto.criadoEm).toLocaleString('pt-BR') : 'A folha do mês, de todos os funcionários.'}
        </span>
      </div>
      {falha && <p className="ext-neg">{falha}</p>}
      {r && r.referencia && r.referencia.de.slice(3) !== mesBR(mes) && (
        <p className="ext-neg">Atenção: a folha que voltou é de {r.referencia.de} a {r.referencia.ate}, não de {mesBR(mes)}. Puxe de novo.</p>
      )}
      {r && r.lida && (
        <div style={{ marginTop: 10, overflowX: 'auto' }}>
          {!funcs.length && <p className="hint">Ninguém {filtro ? 'com "' + nome + '" ' : ''}na folha.</p>}
          {funcs.length > 0 && (
            <table className="table-compact">
              <thead><tr><th>Funcionário</th><th style={{ textAlign: 'right' }}>Proventos</th><th style={{ textAlign: 'right' }}>Base INSS</th><th style={{ textAlign: 'right' }}>INSS</th><th style={{ textAlign: 'right' }}>IRRF</th><th style={{ textAlign: 'right' }}>Líquido</th></tr></thead>
              <tbody>
                {funcs.map((f, i) => (
                  <tr key={f.funcionario + i}>
                    <td>
                      <details>
                        <summary>{f.funcionario}</summary>
                        <table className="table-compact"><tbody>{f.eventos.map((e, j) => <tr key={j}><td>{e.codigo} {e.evento}</td><td style={{ textAlign: 'right' }}>{e.desconto ? '−' : ''}{brl(e.valor)}</td></tr>)}</tbody></table>
                      </details>
                      {f.avisos.map(a => <div key={a} className="ext-sub" style={{ fontSize: 12 }}>{a}</div>)}
                    </td>
                    <td style={{ textAlign: 'right' }}>{brl(f.proventos)}</td>
                    <td style={{ textAlign: 'right' }}>{brl(f.baseInss)}</td>
                    <td style={{ textAlign: 'right' }}>{brl(f.inss)}</td>
                    <td style={{ textAlign: 'right' }}>{brl(f.irrf)}</td>
                    <td style={{ textAlign: 'right' }}><strong>{brl(f.liquido)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
