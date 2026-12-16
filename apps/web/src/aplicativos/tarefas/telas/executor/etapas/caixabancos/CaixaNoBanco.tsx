// O que saiu do caixa e também saiu do banco, na etapa final (Vitor, 10/11/2026; antes, no Caixa): cada pagamento do caixa com
// o lançamento do banco logo abaixo (o logo, a data, a descrição, o valor e quantos dias de diferença) e o check de conferido.
// O par que não é o mesmo pagamento tem o "Desfazer o par" (Vitor, 09/12/2026).
// Um par em cada fundo, preto e cinza, para separar um do outro (Vitor, 10/11/2026: com a cor do banco, "embolou tudo"; o cinza bem suave).
import { LogoBanco } from '@nads/ui';
import { Fragment } from 'react';
import type { CaixaNoBancoDoRazao } from './useCaixaNoBanco';

const estiloDoPar = (k: number, conferido: boolean) => ({ background: k % 2 ? 'color-mix(in srgb, var(--ink) 4%, var(--surface))' : 'var(--surface)', ...(conferido ? { opacity: 0.45 } : {}) });

export function TabelaCaixaNoBanco({ vm }: { vm: CaixaNoBancoDoRazao }) {
  if (!vm.temRazao) return <p className="hint">Sem o razão do caixa: importe na etapa Caixa.</p>;
  if (!vm.temExtrato) return <p className="hint">Nenhum extrato de banco importado na Importação: não tem onde procurar.</p>;
  const desfeitos = vm.desfeitos > 0 && (
    <p className="hint">
      {vm.desfeitos === 1 ? '1 par desfeito' : vm.desfeitos + ' pares desfeitos'} (não são o mesmo pagamento).{' '}
      <button type="button" className="btn btn-outline btn-sm" onClick={vm.mostrarDesfeitos}>Mostrar de novo</button>
    </p>
  );
  if (!vm.itens.length) return <><p className="hint">Nenhum pagamento do caixa com o mesmo valor saindo do banco.</p>{desfeitos}</>;
  return (
    <>
    <div className="table-wrap" style={{ maxHeight: 'none' }}>
      <table className="table-compact">
        <thead><tr><th aria-label="Conferido" /><th>Data</th><th>Saiu do caixa</th><th>Contrapartida</th><th className="num">Valor</th><th>Saiu do banco</th><th aria-label="Desfazer o par" /></tr></thead>
        <tbody>
          {vm.itens.map((i, k) => (
            <Fragment key={i.id}>
              {/* com o check, o par fica ofuscado (Vitor, 10/11/2026) */}
              <tr style={estiloDoPar(k, i.conferido)}>
                <td style={{ width: 32 }}><input type="checkbox" checked={i.conferido} onChange={() => vm.alternarConferido(i.chave)} aria-label={'Conferido: ' + i.historico} title="Conferido" /></td>
                <td style={{ whiteSpace: 'nowrap' }}>{i.data}</td>
                <td className="wrap">{i.historico}</td>
                <td className="wrap hint">{i.contrapartida || '—'}</td>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>{i.valor}</td>
                <td className="hint">{i.noBanco.length === 1 ? '1 lançamento' : i.noBanco.length + ' lançamentos'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.desfazerPar(i.chave)}
                    title="Não é o mesmo pagamento: tira o par da lista (não mexe no Alterdata)">Desfazer o par</button>
                </td>
              </tr>
              <tr style={estiloDoPar(k, i.conferido)}>
                <td colSpan={7} style={{ padding: 0 }}>
                  <table className="table-compact" aria-label={'No banco: ' + i.historico}>
                    <tbody>
                      {i.noBanco.map((b, j) => (
                        <tr key={j}>
                          <td title={b.banco} style={{ width: 56 }}><span className="drive-candidato-logo" style={{ display: 'inline-flex' }} aria-label={b.banco}><LogoBanco banco={b.marca} cor /></span></td>
                          <td style={{ whiteSpace: 'nowrap', width: 96 }}>{b.data}</td>
                          <td title={b.historico} style={{ fontSize: 12, maxWidth: 0, width: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.curto}</td>
                          <td className="num" style={{ whiteSpace: 'nowrap' }}>{b.valor}</td>
                          <td style={{ whiteSpace: 'nowrap' }}><span className={'badge ' + (b.mesmoDia ? 'badge-ok' : 'badge-neutral')}>{b.dias}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
    {desfeitos}
    </>
  );
}

/** O conciliador das notas em aberto no caixa: a nota (o fornecedor ou o cliente, a NF, quanto falta e como bateu) e, embaixo, os lançamentos do caixa. */
export function TabelaNotasNoCaixa({ vm }: { vm: CaixaNoBancoDoRazao }) {
  if (!vm.qtdNotas) return <p className="hint">Nenhum pagamento do banco passou pelo caixa, e nenhuma nota em aberto para procurar (importe os razões de Fornecedores e de Clientes).</p>;
  if (!vm.notas.length) return <p className="hint">Nenhuma das {vm.qtdNotas} notas em aberto está no caixa, e nenhum pagamento do banco passou pelo caixa.</p>;
  return (
    <div className="table-wrap" style={{ maxHeight: 'none' }}>
      <table className="table-compact">
        <thead><tr><th>Lado</th><th>Conta</th><th>Nome</th><th>NF</th><th className="num">Valor</th><th>Como bateu</th></tr></thead>
        <tbody>
          {vm.notas.map(n => (
            <Fragment key={n.id}>
              <tr>
                <td>{n.lado}</td>
                <td>{n.conta}</td>
                <td className="wrap">{n.nome}</td>
                <td>{n.nf}</td>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>{n.valor}</td>
                <td style={{ whiteSpace: 'nowrap' }}><span className={'badge badge-' + n.tom}>{n.como}</span></td>
              </tr>
              <tr>
                <td colSpan={6} style={{ padding: 0 }}>
                  <table className="table-compact" aria-label={'No caixa: NF ' + n.nf}>
                    <tbody>
                      {n.lancamentos.map(l => (
                        <tr key={l.id} style={{ background: 'var(--surface-2)' }}>
                          <td style={{ whiteSpace: 'nowrap', width: 96 }}>{l.data}</td>
                          <td className="hint" style={{ whiteSpace: 'nowrap' }}>{l.contrapartida || '—'}</td>
                          <td title={l.historico} style={{ fontSize: 12, maxWidth: 0, width: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.historico}</td>
                          <td className="num" style={{ whiteSpace: 'nowrap' }}>{l.valor}</td>
                          <td style={{ whiteSpace: 'nowrap' }}><span className="badge badge-neutral">{l.sentido}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
