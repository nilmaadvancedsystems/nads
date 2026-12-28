// Salários no Caixa (Vitor, 17/12/2026: "vc mesmo cria o lançamento replicando os salários pagos com o caixa"): a lista dos salários
// já pagos que ainda não saíram do Caixa (pessoa, mês, dia do pagamento, valor e de onde veio), para conferir e lançar de uma vez.
import { carteira, formatos } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { dataBr } from './formatosDaNota';
import { useSalariosNoCaixa } from './useSalariosNoCaixa';

export function JanelaDosSalariosNoCaixa({ fechar }: { fechar: () => void }) {
  const vm = useSalariosNoCaixa(fechar);
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, () => { if (!vm.lancando) fechar(); });
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !vm.lancando) fechar(); }}>
      <div ref={janela} className="modal registro-novo cart-holerites-lote" role="dialog" aria-modal="true" aria-label="Salários no Caixa">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="dinheiro" /><b>Salários pagos no Caixa</b></span>
          <BotaoFechar onClick={fechar} disabled={vm.lancando} />
        </header>
        <div className="registro-corpo">
          <p className="registro-dica"><Icone nome="dinheiro" />Os salários já pagos (a conta de salário paga ou o comprovante no Ihul!) que ainda não saíram do Caixa. Cada um entra uma vez só, na data do pagamento.</p>
          {vm.erro && <p className="registro-dica registro-dica-erro"><Icone nome="alert" />{vm.erro}</p>}
          {!vm.carregada ? <p className="fraco"><span className="btn-spinner" aria-hidden="true" />Lendo as contas, o Caixa e os comprovantes…</p>
            : !vm.itens.length ? <p className="fraco">Nenhum salário pago fora do Caixa.</p> : (
              <div className="table-wrap">
                <table className="dp-tabela cart-holerites-tabela">
                  <thead>
                    <tr>
                      <th><input type="checkbox" aria-label="Marcar todos" checked={vm.marcados.length === vm.itens.length} onChange={e => vm.todos(e.target.checked)} disabled={vm.lancando} /></th>
                      <th>Pessoa</th><th>Mês</th><th>Pago em</th><th className="num">Valor</th><th>De onde veio</th><th aria-label="Situação" />
                    </tr>
                  </thead>
                  <tbody>
                    {vm.itens.map(x => (
                      <tr key={x.id} className={vm.feitos[x.id] === 'ok' ? 'cart-lote-enviado' : x.parecido || x.motivo ? 'cart-lote-sem-pessoa' : ''}>
                        <td><input type="checkbox" aria-label={'Lançar o salário de ' + x.nome} checked={vm.marcado(x.id)} onChange={() => vm.alternar(x.id)} disabled={vm.lancando || vm.feitos[x.id] === 'ok'} /></td>
                        <td><b>{x.nome}</b></td>
                        <td className="vc-nw">{carteira.mesPorExtenso(x.competencia)}</td>
                        <td className="num">{dataBr(x.data)}</td>
                        <td className="num">{formatos.reais(x.valor)}</td>
                        <td className="fraco">{x.origem}{vm.contaDe(x) ? <div>{vm.contaDe(x)}</div> : null}</td>
                        <td>
                          {vm.feitos[x.id] === 'ok' ? <span className="cart-lote-ok"><Icone nome="checkCircle" />Lançado</span>
                            : vm.feitos[x.id] ? <span className="cart-lote-erro" title={vm.feitos[x.id]}><Icone nome="alert" />Erro</span>
                              : x.parecido ? <span className="cart-lote-erro" title={x.parecido.descricao}><Icone nome="alert" />Já no Caixa? {dataBr(x.parecido.data)}</span>
                              : x.motivo ? <span className="cart-lote-erro" title={x.motivo}><Icone nome="alert" />{x.motivo}</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          {vm.carregada && vm.itens.length > 0 && !vm.contaDosSalarios && <p className="registro-dica"><Icone nome="alert" />O plano de contas não tem uma conta de despesa de salários: a saída vai sem a conta contábil (a da conta a pagar, quando tem).</p>}
          {vm.itens.some(x => x.motivo) && <p className="registro-dica"><Icone nome="alert" />Há salário desmarcado por parecer repetido (pago no mês seguinte): confira antes de marcar.</p>}
          {vm.itens.some(x => x.parecido) && <p className="registro-dica"><Icone nome="alert" />Os desmarcados têm uma saída do mesmo valor no mesmo mês no Caixa: confira antes de marcar.</p>}
        </div>
        <footer className="registro-pe">
          <span className="fraco">{vm.marcados.length ? vm.marcados.length + (vm.marcados.length === 1 ? ' salário · ' : ' salários · ') + formatos.reais(vm.total) : ''}</span>
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" disabled={vm.lancando} onClick={fechar}>Fechar</button>
          <button type="button" className="btn btn-primary" disabled={vm.lancando || !vm.marcados.length} onClick={() => void vm.lancar()}>
            <Icone nome="dinheiro" />{vm.lancando ? 'Lançando…' : 'Lançar no Caixa'}
          </button>
        </footer>
      </div>
    </div>
  );
}
