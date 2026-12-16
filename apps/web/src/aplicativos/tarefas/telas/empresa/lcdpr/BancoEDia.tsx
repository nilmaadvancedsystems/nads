// O "Pago com" em botões grandes e o dia do pagamento, iguais na nota, na pilha e na folha (07/12/2026).
import { Icone, LogoBanco } from '@nads/ui';

interface Pagamento { conta: string; setConta: (c: string) => void; texto: string; setTexto: (t: string) => void; dica: string; atencao: boolean }

/** Os bancos em botões e o dia. */
export function BancoEDia({ contas, p }: { contas: readonly { codigo: string; nome: string; marca: string }[]; p: Pagamento }) {
  return (
    <>
      <div role="group" aria-label="Pago com">
        <span className="lcdpr-rotulo">Pago com</span>
        <div className="lcdpr-bipar-bancos">
          {contas.map(c => (
            <button key={c.codigo} type="button" className={'lcdpr-pagar-opcao' + (c.codigo === p.conta ? ' atual' : '')} aria-pressed={c.codigo === p.conta} onClick={() => p.setConta(c.codigo)}>
              <span className="lcdpr-pagar-logo">{c.marca ? <LogoBanco banco={c.marca} cor /> : <Icone nome="dinheiro" />}</span>
              <span className="lcdpr-corta">{c.nome}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="lcdpr-bipar-data">Dia do pagamento</label>
        <input id="lcdpr-bipar-data" type="text" inputMode="numeric" autoComplete="off" placeholder="0512" value={p.texto} onFocus={e => e.target.select()} onChange={e => p.setTexto(e.target.value)} />
        <p className={'hint' + (p.atencao ? ' lcdpr-bipar-atencao' : '')} role="status">{p.dica}</p>
      </div>
    </>
  );
}
