// A janela de uma compra Forestry, no desenho da do lançamento do LCDPR: à esquerda, o valor, a data e o documento; a conta
// devedora e o histórico padrão com a lupa (F2); a conta do fornecedor; o histórico, que vem pronto e se digita por cima; e o que a
// planilha do Aegro diz. À direita, como o lançamento vai para o Alterdata e o que olhar. O selo abre a nota por cima.
// Ctrl+Enter confere.
import type { forestry as f } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { VerANota } from '../../fiscal/partes/VerANota';
import type { VmComprasForestry } from './useComprasForestry';
import { useJanelaDaCompra, type CampoComLupa } from './useJanelaDaCompra';

export function JanelaDaCompra({ compra, vm: lista }: { compra: f.CompraForestry; vm: VmComprasForestry }) {
  const vm = useJanelaDaCompra(compra, lista);
  const janela = useRef<HTMLDivElement>(null);
  // o Esc da pesquisa volta para a nota (o da janela fecha)
  useJanela(janela, vm.pesquisa ? vm.fecharPesquisa : lista.fechar);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !vm.notaAberta) { e.preventDefault(); vm.gravar(); } };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });
  const r = vm.r;
  const comLupa = (campo: CampoComLupa, rotulo: string, vazio: string) => (
    <span className="lcdpr-codigo">
      <input id={'forestry-' + campo} type="text" className="lcdpr-cod" inputMode="numeric" autoComplete="off" disabled={vm.fixa} value={r[campo]} aria-label={rotulo}
        onChange={e => vm.mudar(campo, e.target.value)} onKeyDown={e => { if (e.key === 'F2' || (e.key === 'Enter' && !e.ctrlKey && !r[campo])) { e.preventDefault(); vm.abrirPesquisa(campo); } }} />
      <button type="button" className="lcdpr-lupa" disabled={vm.fixa} title={'Pesquisar ' + rotulo.toLowerCase() + ' (F2)'} aria-label={'Pesquisar ' + rotulo.toLowerCase()} onClick={() => vm.abrirPesquisa(campo)}><Icone nome="search" /></button>
      <span className={'lcdpr-cod-nome' + (vm.nomes[campo] ? '' : ' vazio')} title={vm.nomes[campo]}>{vm.nomes[campo] || (r[campo] ? 'Não está na lista' : vazio)}</span>
    </span>
  );
  return (<>
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) lista.fechar(); }}>
      <div ref={janela} className="modal registro-novo lcdpr-janela" role="dialog" aria-modal="true" aria-label="Compra">
        <header className="registro-topo">
          <span className="registro-caminho">
            <Icone nome="recibo" />{vm.empresa}<Icone nome="chevronRight" />
            {vm.pesquisa ? <><button type="button" className="btn btn-ghost lcdpr-volta" onClick={vm.fecharPesquisa}>{vm.titulo}</button><Icone nome="chevronRight" /><b>{vm.pesquisa.titulo}</b></> : <b>{vm.titulo}</b>}
          </span>
          <span className="lcdpr-janela-origem">
            {compra.situacao === 'revisar' && <span className="badge badge-warn">REVISAR</span>}
            <button type="button" className={'lcdpr-selo-nota' + (vm.temNota ? '' : ' sem')} disabled={!vm.temNota} onClick={vm.verNota} aria-haspopup="dialog" title={vm.semNota || 'Ver a nota sem sair daqui'}>
              <Icone nome="recibo" />{compra.nota.t === 'NF' ? 'Nota fiscal' : 'Serviço'}<span className="lcdpr-selo-ver"><Icone nome="olho" />{vm.temNota ? 'Ver' : 'Sem XML'}</span>
            </button>
          </span>
          <BotaoFechar onClick={lista.fechar} />
        </header>

        {vm.pesquisa ? (
          <div className="registro-corpo lcdpr-pesquisa">
            <label className="busca-curta lcdpr-pesquisa-busca">
              <Icone nome="search" />
              <input type="text" autoFocus placeholder="Digite o código ou parte do nome…" aria-label="Pesquisar" value={vm.pesquisa.termo} onChange={e => vm.setTermo(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.ctrlKey && vm.pesquisa?.itens[0]) { e.preventDefault(); vm.escolher(vm.pesquisa.itens[0].codigo); } }} />
            </label>
            <div className="lcdpr-pesquisa-lista" role="listbox" aria-label={vm.pesquisa.titulo}>
              <div className="lcdpr-pesquisa-cabeca" aria-hidden="true">{vm.pesquisa.cabeca.map((c, k) => <span key={k}>{c}</span>)}</div>
              {vm.pesquisa.itens.map(i => (
                <button key={i.codigo} type="button" role="option" aria-selected={i.atual} className={'lcdpr-pesquisa-linha' + (i.atual ? ' atual' : '')} onClick={() => vm.escolher(i.codigo)}>
                  <span className="num">{i.codigo}</span><span className="num">{i.detalhe}</span><span className="lcdpr-pesquisa-nome" title={i.nome}>{i.nome}</span><span title={i.tipo}>{i.tipo}</span>
                </button>
              ))}
              {!vm.pesquisa.itens.length && <p className="registro-dica">Nada com "{vm.pesquisa.termo}".</p>}
            </div>
            <p className="registro-dica">{vm.pesquisa.total} registro(s){vm.pesquisa.total > vm.pesquisa.itens.length ? ' · digite para achar os outros' : ''}</p>
          </div>
        ) : (
          <div className="registro-corpo lcdpr-corpo">
            <div className="lcdpr-form">
              <div className="lcdpr-grade">
                <div className="lcdpr-campo c-5">
                  <label className="lcdpr-rotulo" htmlFor="forestry-valor">Valor da nota</label>
                  <input id="forestry-valor" type="text" className="num" disabled value={vm.valor} title="O valor vem do Fiscal do Alterdata" />
                </div>
                <div className="lcdpr-campo c-4">
                  <label className="lcdpr-rotulo" htmlFor="forestry-data">Data</label>
                  <span className="lcdpr-adorno"><Icone nome="calendar" /><input id="forestry-data" type="text" inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" disabled={vm.fixa} value={r.data} onChange={e => vm.mudar('data', e.target.value)} /></span>
                </div>
                <div className="lcdpr-campo c-3">
                  <label className="lcdpr-rotulo" htmlFor="forestry-documento">Documento</label>
                  <input id="forestry-documento" type="text" inputMode="numeric" autoComplete="off" disabled={vm.fixa} value={r.documento} onChange={e => vm.mudar('documento', e.target.value)} />
                </div>
                <div className="lcdpr-campo c-7"><label className="lcdpr-rotulo" htmlFor="forestry-debito">Conta devedora · destino</label>{comLupa('debito', 'Conta devedora', 'Pesquise pela lupa (F2)')}</div>
                <div className="lcdpr-campo c-5">
                  <label className="lcdpr-rotulo" htmlFor="forestry-credito">Conta credora · fornecedor</label>
                  <span className="lcdpr-codigo">
                    <input id="forestry-credito" type="text" className="lcdpr-cod forestry-cod" inputMode="numeric" autoComplete="off" disabled={vm.fixa} value={r.credito} placeholder="Código" onChange={e => vm.mudar('credito', e.target.value)} />
                    <span className="lcdpr-cod-nome" title={compra.fornecedor}>{compra.fornecedor}</span>
                  </span>
                </div>
                <div className="lcdpr-campo c-12"><label className="lcdpr-rotulo" htmlFor="forestry-codHist">Histórico padrão</label>{comLupa('codHist', 'Histórico padrão', 'Nenhum: vai só o texto abaixo')}</div>
                <div className="lcdpr-campo c-12">
                  <span className="forestry-historico-topo">
                    <label className="lcdpr-rotulo" htmlFor="forestry-historico">{r.codHist ? 'Complemento do histórico' : 'Histórico'}</label>
                    {vm.automatico && !vm.fixa && <button type="button" className="btn btn-ghost" onClick={vm.automatico}><Icone nome="girar" />Voltar ao automático</button>}
                  </span>
                  <input id="forestry-historico" type="text" autoComplete="off" disabled={vm.fixa} value={r.historico} onChange={e => vm.mudar('historico', e.target.value)} />
                </div>
                <div className="lcdpr-campo c-12">
                  <span className="lcdpr-rotulo">Na planilha do Aegro</span>
                  {vm.daPlanilha.length ? <ul className="forestry-aegro">{vm.daPlanilha.map(l => <li key={l.id}><span>{l.texto}</span><b className="num">{l.valor}</b></li>)}</ul> : <span className="hint">Esta nota não está na planilha.</span>}
                </div>
              </div>
            </div>
            <aside className="lcdpr-resumo" aria-label="Resumo do lançamento">
              <span className="lcdpr-rotulo">{compra.integracao ? 'A integração do Fiscal lança esta nota' : 'Vai para o Alterdata assim'}</span>
              <b className="lcdpr-resumo-valor num">{vm.valor}</b>
              <span className="lcdpr-resumo-data">{vm.dataValida || 'sem data'}</span>
              <div className="lcdpr-partida">
                <div className="lcdpr-partida-linha"><span className="lcdpr-partida-dc debito">D</span><span className={r.debito ? '' : 'vazio'}>{r.debito ? r.debito + ' ' + vm.nomes.debito : 'Conta devedora'}</span></div>
                <div className="lcdpr-partida-linha"><span className="lcdpr-partida-dc credito">C</span><span className={r.credito ? '' : 'vazio'}>{r.credito ? r.credito + ' ' + compra.fornecedor : 'Conta do fornecedor'}</span></div>
              </div>
              <p className={'lcdpr-resumo-historico' + (vm.historicoInteiro ? '' : ' vazio')} title={vm.historicoInteiro}>{vm.historicoInteiro || 'O histórico aparece aqui.'}</p>
              {compra.nota.cf && <div className="lcdpr-resumo-linha"><span>CFOP</span><b>{compra.nota.cf}</b></div>}
              <span className="tarefas-barra-espaco" />
              {compra.situacao === 'revisar' && compra.motivos.map(m => <p key={m} className="lcdpr-resumo-falta"><Icone nome="alert" />{m}</p>)}
              {!vm.fixa && vm.faltam.length > 0 && <p className="lcdpr-resumo-falta erro"><Icone nome="alert" />Falta {vm.faltam.join(', ')}.</p>}
              {vm.situacao && <p className="lcdpr-resumo-ok"><Icone nome="checkCircle" />{vm.situacao}</p>}
              {!vm.fixa && vm.irmas > 0 && <label className="forestry-irmas"><input type="checkbox" checked={vm.nasOutras} onChange={e => vm.setNasOutras(e.target.checked)} />Usar as contas também nas outras {vm.irmas} deste fornecedor</label>}
            </aside>
          </div>
        )}
        <footer className="registro-pe">
          {compra.situacao === 'saiu' && <button type="button" className="btn btn-ghost" onClick={vm.devolver} title="A nota volta para as conferidas, para corrigir ou sair em outra planilha. Use só se a primeira não foi importada"><Icone nome="girar" />Não foi importada</button>}
          <span className="tarefas-barra-espaco" />
          {vm.pesquisa ? <button type="button" className="btn btn-outline" onClick={vm.fecharPesquisa}>Voltar</button> : <>
            <button type="button" className="btn btn-outline" onClick={lista.fechar}>{vm.fixa ? 'Fechar' : 'Cancelar'}</button>
            {!vm.fixa && <button type="button" className="btn btn-primary" disabled={!!vm.faltam.length} onClick={vm.gravar} title="Gravar e marcar como conferida (Ctrl+Enter)"><Icone nome="check" />Conferir</button>}
          </>}
        </footer>
      </div>
    </div>
    {vm.notaAberta && <VerANota nota={vm.notaAberta.nota} codigo={vm.notaAberta.codigo} competencia={vm.notaAberta.competencia} fechar={vm.fecharNota} />}
  </>);
}
