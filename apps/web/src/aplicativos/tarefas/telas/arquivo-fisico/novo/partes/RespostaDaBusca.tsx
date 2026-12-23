// A resposta da busca: onde está, de quem é, e a frase que responde, com o que dá para fazer na própria linha.
import { arquivoFisico as af } from '@nads/core';
import { MenuSuspenso, Vazio } from '@nads/ui';
import { Fragment } from 'react';
import type { ArquivoNovo } from '../useArquivoNovo';
import { CoisasFora, Empresa, MostrarMais } from './pecas';
import '../resposta.css';

export function RespostaDaBusca({ vm }: { vm: ArquivoNovo }) {
  const r = vm.resposta;
  if (!r) return null;
  return (
    <>
      {r.dica && <p className="hint afn-dica" role="status">{r.dica}</p>}
      <section className="card dp-lista" aria-label="Resposta da busca">
        {!r.linhas.length ? <Vazio compacto texto={r.vazio} /> : vm.estreita ? <Cartoes vm={vm} /> : <Tabela vm={vm} />}
        <MostrarMais vm={vm} />
      </section>
    </>
  );
}

const abrir = (vm: ArquivoNovo, l: af.LinhaDaBusca) => { if (l.caixa) vm.abrirCaixa(l.caixa.id, l.envelope?.id); };

/** A frase; quando a pergunta é pela caixa, o que está fora dela vem embaixo (com mês, a frase já diz com quem). */
function Resposta({ vm, l }: { vm: ArquivoNovo; l: af.LinhaDaBusca }) {
  const atrasada = l.caso === 'envelope-fora' && l.fora.some(x => x.atrasada);
  return (
    <>
      <span className={atrasada ? 'afn-perigo' : l.caso === 'saiu' || l.caso === 'sem-caixa' ? 'fraco' : undefined}>{l.resposta}</span>
      {l.caso === 'caixa' && <CoisasFora vm={vm} fora={l.fora} />}
    </>
  );
}

function Acoes({ vm, l }: { vm: ArquivoNovo; l: af.LinhaDaBusca }) {
  const { ref, criar, guardarEm } = l;
  const unica = guardarEm.length === 1 && guardarEm[0].noLugar ? guardarEm[0] : null;
  return (
    <div className="afn-acoes">
      {l.caso === 'envelope-fora' && <CoisasFora vm={vm} fora={l.fora} soBotao />}
      {ref && unica && <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} onClick={() => void vm.guardarNaCaixa(ref, unica)}>Guardar na {unica.numero}</button>}
      {ref && !unica && guardarEm.length > 0 && (
        <MenuSuspenso rotulo="Guardar" className="btn btn-outline btn-sm" flutuante direita
          itens={guardarEm.map(o => ({ rotulo: 'Caixa ' + o.numero + ' · ' + o.local, dica: o.aviso || undefined, desabilitado: vm.ocupado, onClick: () => void vm.guardarNaCaixa(ref, o) }))} />
      )}
      {/* o impresso sem caixa cria a dele já com o envelope dentro, na janela do envelope */}
      {criar && <button type="button" className="btn btn-outline btn-sm" onClick={() => (ref && l.caso === 'envelope-impresso' ? vm.abrirEnvelope(af.codigoDoEnvelope(ref)) : vm.abrirCadastro({ lugar: null, empresa: criar }))}>Criar a caixa</button>}
      {l.retirar && l.caixa && vm.retirada?.chave !== l.chave && <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} onClick={() => vm.comecarRetirada(l)}>{l.retirar.envelope ? 'Retirar' : 'Retirar a caixa'}</button>}
    </div>
  );
}

function FormDaRetirada({ vm }: { vm: ArquivoNovo }) {
  const r = vm.retirada;
  if (!r) return null;
  return (
    <form className="afn-retirada" onSubmit={e => { e.preventDefault(); void vm.confirmarRetirada(); }} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); vm.cancelarRetirada(); } }}>
      <input type="text" value={r.quem} onChange={e => vm.mudarRetirada({ quem: e.target.value })} placeholder="Quem leva" aria-label="Quem leva" maxLength={80} autoFocus onFocus={e => e.target.select()} />
      <input type="text" value={r.motivo} onChange={e => vm.mudarRetirada({ motivo: e.target.value })} placeholder="Para quê (opcional)" aria-label="Para quê" maxLength={120} />
      <button type="submit" className="btn btn-primary btn-sm" disabled={!r.quem.trim() || vm.ocupado}>Registrar</button>
      <button type="button" className="btn btn-outline btn-sm" onClick={vm.cancelarRetirada}>Cancelar</button>
    </form>
  );
}

function Tabela({ vm }: { vm: ArquivoNovo }) {
  return (
    <div className="table-wrap">
      <table className="dp-tabela">
        <thead><tr><th>Onde está</th><th>Empresa e caixa</th><th>Resposta</th><th><span className="sr-only">Ações</span></th></tr></thead>
        <tbody>
          {vm.respostasMostradas.map(l => (
            <Fragment key={l.chave}>
              <tr className={l.caixa ? 'dp-linha-abre' : undefined} onClick={() => abrir(vm, l)}>
                <td><strong>{l.onde || '—'}</strong></td>
                <td className="wrap">
                  {l.caixa ? <button type="button" className="afn-abre" title="Abrir a caixa" onClick={e => { e.stopPropagation(); abrir(vm, l); }}><Empresa codigo={l.codigo} nome={l.nome} /></button> : <Empresa codigo={l.codigo} nome={l.nome} />}
                  {l.rotuloDaCaixa && <div className="hint">{l.rotuloDaCaixa}</div>}
                </td>
                <td className="wrap"><Resposta vm={vm} l={l} /></td>
                <td onClick={e => e.stopPropagation()}><Acoes vm={vm} l={l} /></td>
              </tr>
              {vm.retirada?.chave === l.chave && <tr><td colSpan={4}><FormDaRetirada vm={vm} /></td></tr>}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cartoes({ vm }: { vm: ArquivoNovo }) {
  return (
    <ul className="afn-cartoes">
      {vm.respostasMostradas.map(l => {
        const texto = (
          <>
            {l.onde && <strong>{l.onde}</strong>}
            <span><Empresa codigo={l.codigo} nome={l.nome} /></span>
            {l.rotuloDaCaixa && <span className="hint">{l.rotuloDaCaixa}</span>}
          </>
        );
        return (
          <li key={l.chave} className="afn-cartao">
            <div className="afn-cartao-corpo">
              {l.caixa ? <button type="button" className="afn-abre" onClick={() => abrir(vm, l)}>{texto}</button> : <div className="afn-abre">{texto}</div>}
              <div><Resposta vm={vm} l={l} /></div>
              <Acoes vm={vm} l={l} />
              {vm.retirada?.chave === l.chave && <FormDaRetirada vm={vm} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
