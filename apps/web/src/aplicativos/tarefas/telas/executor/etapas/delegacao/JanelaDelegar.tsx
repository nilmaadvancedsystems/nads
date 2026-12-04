// O popup do Delegar (Vitor, 10/11/2026): para quem; todos ou específicos, num grid de colunas iguais; a observação, se
// precisar, pelo lápis.
import { formatos } from '@nads/core';
import { BotaoFechar, Icone, MenuSuspenso, Segmentado, useJanela } from '@nads/ui';
import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FotoDaPessoa } from '../../../cadastro/responsaveis/FotoDaPessoa';
import type { VmDelegacao } from './useDelegacaoDaEtapa';

export function JanelaDelegar({ vm }: { vm: VmDelegacao }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fechar);
  const id = useId();
  const rotulo = vm.pessoa
    ? <span className="pessoa-escolhida"><FotoDaPessoa foto={vm.pessoa.foto} iniciais={vm.pessoa.iniciais} /><span>{vm.pessoa.nome}</span></span>
    : <span className="pessoa-escolhida fraco">Escolha a pessoa</span>;
  return createPortal(
    <div className="modal-overlay pessoal-fundo" onMouseDown={e => { if (e.target === e.currentTarget) vm.fechar(); }}>
      <div ref={janela} className="pessoal-janela" role="dialog" aria-modal="true" aria-label={'Delegar ' + vm.rotulo}
        style={{ flexDirection: 'column', width: 'min(960px, 96vw)', height: 'auto', maxHeight: '88vh' }}>
        <header className="pessoal-topo"><h2>Delegar {vm.rotulo}</h2><BotaoFechar onClick={vm.fechar} /></header>
        <div style={{ padding: 16, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field">
            <span className="field-rotulo" id={id}>Delegar para</span>
            <MenuSuspenso rotulo={rotulo} flutuante className="btn btn-outline pessoa-botao" titulo="Delegar para" dica="Escolher para quem delegar"
              conteudo={fechar => (
                <div className="pessoa-lista" role="listbox" aria-labelledby={id}>
                  {vm.equipe.map(p => (
                    <button key={p.uid} type="button" className="popover-item" role="option" aria-selected={p.uid === vm.pessoa?.uid} onClick={() => { vm.escolher(p.uid); fechar(); }}>
                      <FotoDaPessoa foto={p.foto} iniciais={p.iniciais} />
                      <span className="popover-texto">{p.nome}</span>
                      {p.uid === vm.pessoa?.uid && <Icone nome="check" width={16} height={16} />}
                    </button>
                  ))}
                </div>
              )} />
          </div>
          <div className="tarefas-barra-topo" style={{ margin: 0 }}>
            <Segmentado<'todos' | 'especificos'> valor={vm.modo} onMudar={vm.setModo} opcoes={[{ valor: 'todos', rotulo: 'Todos (' + vm.total + ')' }, { valor: 'especificos', rotulo: 'Específicos' + (vm.qtdEscolhidas ? ' (' + vm.qtdEscolhidas + ')' : '') }]} />
            <span className="tarefas-barra-espaco" />
            {vm.contas.length + (vm.busca ? 1 : 0) > 8 && (
              <label className="busca-curta">
                <Icone nome="search" />
                <input type="text" placeholder="Buscar" aria-label="Buscar" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} />
              </label>
            )}
          </div>
          {/* a lista com o saldo (04/12/2026, Vitor: "tanto cliente quanto fornecedor, deixa listado, bonito, com os saldos pra eu
              saber"): uma linha por conta, o código, o nome inteiro e o saldo (devedor azul, credor vermelho); em Todos, só para ver */}
          {vm.contas.length > 0 && (
            <div className={'delegar-lista' + (vm.modo === 'todos' ? ' so-ver' : '')} role="list">
              {vm.contas.map(c => (
                <label key={c.codigo} role="listitem" className={'delegar-linha' + (c.marcada || vm.modo === 'todos' ? ' marcada' : '')} title={vm.comCodigo ? c.codigo + ' — ' + c.nome : c.nome}>
                  <input type="checkbox" checked={vm.modo === 'todos' || c.marcada} disabled={vm.modo === 'todos'} onChange={() => vm.marcar(c.codigo)} />
                  {vm.comCodigo && <span className="delegar-linha-codigo num">{c.codigo}</span>}
                  <span className="delegar-linha-nome">{c.nome}</span>
                  {c.saldo != null && (
                    <span className={'delegar-linha-saldo num' + (c.dc ? ' dc-' + c.dc.toLowerCase() : '')} title={c.dc === 'D' ? 'Devedor' : c.dc === 'C' ? 'Credor' : undefined}>
                      {formatos.reais(c.saldo)}{c.dc ? ' ' + c.dc : ''}
                    </span>
                  )}
                </label>
              ))}
            </div>
          )}
          <div className="field">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="field-rotulo">Observação</span>
              <button type="button" className="icon-btn icon-btn-sm" aria-expanded={vm.comObservacao} title="Escrever uma observação (se precisar)" aria-label="Escrever uma observação" onClick={vm.alternarObservacao}><Icone nome="lapis" /></button>
            </span>
            {vm.comObservacao && <textarea rows={3} aria-label="Observação" value={vm.observacao} onChange={e => vm.setObservacao(e.target.value)} placeholder="O que a pessoa precisa saber" />}
          </div>
        </div>
        <div className="btn-row" style={{ justifyContent: 'flex-end', padding: 16 }}>
          <button type="button" className="btn btn-outline" onClick={vm.fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!vm.pode} onClick={() => { void vm.delegar(); }}><Icone nome="aviao" />{vm.gravando ? 'Delegando…' : 'Delegar'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
