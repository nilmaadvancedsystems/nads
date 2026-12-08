// A janela de uma compra Forestry, no jeito da do LCDPR: à esquerda, a conta de destino (a pesquisa no plano da empresa), a
// conta do fornecedor, para onde ele já foi no ano e o que a planilha do Aegro diz; à direita, como o lançamento vai para o
// Alterdata e o que olhar. Ctrl+Enter confere.
import type { forestry as f } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef } from 'react';
import type { VmComprasForestry } from './useComprasForestry';
import { useJanelaDaCompra } from './useJanelaDaCompra';

export function JanelaDaCompra({ compra, vm: lista }: { compra: f.CompraForestry; vm: VmComprasForestry }) {
  const vm = useJanelaDaCompra(compra, lista);
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, lista.fechar);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); vm.gravar(true); } };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) lista.fechar(); }}>
      <div ref={janela} className="modal registro-novo lcdpr-janela" role="dialog" aria-modal="true" aria-label="Compra">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="recibo" />{vm.empresa}<Icone nome="chevronRight" /><b>{vm.titulo}</b></span>
          <BotaoFechar onClick={lista.fechar} />
        </header>
        <div className="registro-corpo lcdpr-corpo">
          <div className="lcdpr-form forestry-form">
            <div className="lcdpr-campo">
              <label className="lcdpr-rotulo" htmlFor="forestry-busca">Conta de destino (débito)</label>
              <b>{vm.debito ? vm.debito + ' · ' + vm.nomeDoDebito : 'Nenhuma conta escolhida'}</b>
              {!vm.fixa && <>
                <label className="busca-curta forestry-busca"><Icone nome="search" /><input id="forestry-busca" type="text" autoFocus autoComplete="off" placeholder="Pesquisar no plano: código ou nome" value={vm.termo} onChange={e => vm.setTermo(e.target.value)} /></label>
                <div className="lcdpr-pesquisa-lista forestry-contas" role="listbox" aria-label="Contas do plano">
                  {vm.contas.map(c => (
                    <button key={c.codigo} type="button" role="option" aria-selected={c.atual} className={'lcdpr-pesquisa-linha' + (c.atual ? ' atual' : '')} onClick={() => vm.escolher(c.codigo)}>
                      <span className="num">{c.codigo}</span><span className="num">{c.classificacao}</span><span className="lcdpr-pesquisa-nome" title={c.nome}>{c.nome}</span><span>{c.vezes}</span>
                    </button>
                  ))}
                  {!vm.contas.length && <p className="registro-dica">Nada com "{vm.termo}" no plano desta empresa.</p>}
                </div>
              </>}
            </div>
            <div className="lcdpr-campo">
              <label className="lcdpr-rotulo" htmlFor="forestry-credito">Conta do fornecedor (crédito)</label>
              <input id="forestry-credito" type="text" inputMode="numeric" autoComplete="off" disabled={vm.fixa} value={vm.credito} placeholder="Código da conta no Alterdata" onChange={e => vm.setCredito(e.target.value)} />
            </div>
            <div className="lcdpr-campo">
              <span className="lcdpr-rotulo">Na planilha do Aegro</span>
              {vm.daPlanilha.length ? <ul className="forestry-aegro">{vm.daPlanilha.map(l => <li key={l.id}><span>{l.texto}</span><b className="num">{l.valor}</b></li>)}</ul> : <span className="hint">Esta nota não está na planilha.</span>}
            </div>
          </div>
          <aside className="lcdpr-resumo" aria-label="Resumo do lançamento">
            <span className="lcdpr-rotulo">{compra.integracao ? 'A integração do Fiscal lança esta nota' : 'Vai para o Alterdata assim'}</span>
            <b className="lcdpr-resumo-valor num">{vm.valor}</b>
            <span className="lcdpr-resumo-data">{vm.data}</span>
            <div className="lcdpr-partida">
              <div className="lcdpr-partida-linha"><span className="lcdpr-partida-dc debito">D</span><span className={vm.debito ? '' : 'vazio'}>{vm.debito ? vm.debito + ' ' + vm.nomeDoDebito : 'Conta de destino'}</span></div>
              <div className="lcdpr-partida-linha"><span className="lcdpr-partida-dc credito">C</span><span className={vm.credito ? '' : 'vazio'}>{vm.credito ? vm.credito + ' ' + compra.fornecedor : 'Conta do fornecedor'}</span></div>
            </div>
            <p className="lcdpr-resumo-historico">{vm.historico}</p>
            {compra.nota.cf && <div className="lcdpr-resumo-linha"><span>CFOP</span><b>{compra.nota.cf}</b></div>}
            <span className="tarefas-barra-espaco" />
            {compra.situacao === 'revisar' && compra.motivos.map(m => <p key={m} className="lcdpr-resumo-falta"><Icone nome="alert" />{m}</p>)}
            {vm.situacao && <p className="lcdpr-resumo-ok"><Icone nome="checkCircle" />{vm.situacao}</p>}
            {!vm.fixa && vm.irmas > 0 && <label className="forestry-irmas"><input type="checkbox" checked={vm.nasOutras} onChange={e => vm.setNasOutras(e.target.checked)} />Usar também nas outras {vm.irmas} deste fornecedor</label>}
          </aside>
        </div>
        <footer className="registro-pe">
          {compra.situacao === 'saiu' && <button type="button" className="btn btn-ghost" onClick={vm.devolver} title="A nota pode sair em outra planilha. Use só se a primeira não foi importada"><Icone nome="girar" />Não foi importada</button>}
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={lista.fechar}>{vm.fixa ? 'Fechar' : 'Cancelar'}</button>
          {!vm.fixa && <button type="button" className="btn btn-primary" disabled={!vm.pronta} onClick={() => vm.gravar(true)} title="Gravar e marcar como conferida (Ctrl+Enter)"><Icone nome="check" />Conferir</button>}
        </footer>
      </div>
    </div>
  );
}
