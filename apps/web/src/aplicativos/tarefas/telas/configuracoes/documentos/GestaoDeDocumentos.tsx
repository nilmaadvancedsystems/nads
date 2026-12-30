// Configurações › Desenvolvedor › Gestão de documentos (30/12/2026): cada empresa numa linha; o toque abre o que o cliente dela manda
// por mês, em botões de marcar que já salvam, com documento próprio, outro nome e banco novo ("deixa ela configuravel"). A aba
// "Em bloco" faz o mesmo em várias empresas de uma vez. Só desenha: o estado vem de useGestaoDeDocumentos.ts.
import { areaCliente as ac } from '@nads/core';
import { Esqueleto, Icone, Interruptor, LogoBanco, MenuSuspenso, Vazio, useCarregando, type NomeIcone } from '@nads/ui';
import { useState } from 'react';
import { MenuDeFiltro } from '../../dp/MenuDeFiltro';
import { EmBloco } from './EmBloco';
import { useGestaoDeDocumentos, type SituacaoDoChecklist } from './useGestaoDeDocumentos';
import './gestaoDeDocumentos.css';

export type Vm = ReturnType<typeof useGestaoDeDocumentos>;
const ICONES: Record<string, NomeIcone> = { notas: 'fileText', distribuicao: 'moedas', despesas: 'recibo', banco: 'landmark', outros: 'checklist' };

export function GestaoDeDocumentos() {
  const vm = useGestaoDeDocumentos();
  useCarregando(vm.carregando);
  return (
    <section className="gd">
      <nav className="menu area-menu" aria-label="Gestão de documentos">
        <button type="button" className={'menu-item' + (vm.aba === 'empresa' ? ' active' : '')} onClick={() => vm.setAba('empresa')}><Icone nome="briefcase" width={16} height={16} /><span>Por empresa</span></button>
        <button type="button" className={'menu-item' + (vm.aba === 'bloco' ? ' active' : '')} onClick={() => vm.setAba('bloco')}><Icone nome="checkCircle" width={16} height={16} /><span>Em bloco</span></button>
      </nav>
      <div className="tarefas-barra-topo gd-barra">
        <span className="tarefas-contador"><Icone nome="briefcase" /><b>{vm.total}</b> empresas</span>
        <span className="tarefas-contador"><Icone nome="checkCircle" /><b>{vm.ligadas}</b> com o passo a passo ligado</span>
        <span className="tarefas-barra-espaco" />
        <label className="busca-curta">
          <Icone nome="search" />
          <input type="text" placeholder="Buscar empresa" aria-label="Buscar empresa (nome ou código)" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <MenuDeFiltro rotulo="Responsável" todos="Todos" valor={vm.responsavel} mudar={vm.setResponsavel} opcoes={vm.responsaveis} />
        <MenuDeFiltro rotulo="Segmento" todos="Todos" valor={vm.segmento} mudar={vm.setSegmento} opcoes={vm.segmentos.map(s => ({ valor: s.id, rotulo: s.rotulo }))} />
        <MenuDeFiltro rotulo="Situação" todos="Todas" valor={vm.situacao} mudar={v => vm.setSituacao(v as SituacaoDoChecklist)}
          opcoes={[{ valor: 'ligado', rotulo: 'Passo a passo ligado' }, { valor: 'desligado', rotulo: 'Passo a passo desligado' }, { valor: 'sem-banco', rotulo: 'Sem banco' }, { valor: 'sem-segmento', rotulo: 'Sem segmento' }]} />
      </div>
      {vm.carregando ? <Esqueleto linhas={8} /> : !vm.linhas.length ? (
        <Vazio icone="search" titulo="Nenhuma empresa com isso"><button type="button" className="btn btn-outline" onClick={vm.limpar}>Limpar os filtros</button></Vazio>
      ) : vm.aba === 'bloco' ? <EmBloco vm={vm} /> : (
        <div className="fat-grupos gd-lista">
          {vm.linhas.map(l => {
            const aberta = vm.aberta === l.nome;
            return (
              <div key={l.nome} className={'fat-grupo' + (aberta ? ' aberto' : '')}>
                <button type="button" className="fat-grupo-linha" aria-expanded={aberta} onClick={() => vm.abrir(l)}>
                  <Icone nome={aberta ? 'chevronDown' : 'chevronRight'} />
                  <span className="fat-grupo-nome"><b className="num">{l.codigo}</b> · {l.nomeNaTela}</span>
                  <span className="fraco gd-resumo">{l.resumo}</span>
                  <span className={'badge ' + (l.ligado ? 'badge-ok' : 'badge-neutral')}>{l.ligado ? 'Ligado' : 'Desligado'}</span>
                </button>
                {aberta && <Empresa vm={vm} l={l} />}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Empresa({ vm, l }: { vm: Vm; l: Vm['linhas'][number] }) {
  const [nomes, setNomes] = useState(false);
  return (
    <div className="gd-empresa">
      <div className="gd-bloco">
        <span className="gd-nome"><Icone nome="checkCircle" />Passo a passo do envio</span>
        <span className="gd-acoes">
          <Interruptor ligado={l.ligado} rotulo={'Passo a passo do envio: ' + l.nomeNaTela} onMudar={() => vm.ligar(l)} />
          <span className="tarefas-barra-espaco" />
          <button type="button" className={'btn btn-outline' + (nomes ? ' ativo' : '')} aria-pressed={nomes} onClick={() => setNomes(n => !n)}>{nomes ? 'Pronto' : 'Trocar nomes'}</button>
          <button type="button" className="btn btn-outline" onClick={() => vm.usarEmOutras(l)}>Usar em outras empresas</button>
        </span>
      </div>
      <div className="gd-bloco">
        <span className="gd-nome"><Icone nome="briefcase" />Segmento</span>
        <span className="gd-opcoes" role="group" aria-label="Segmento">
          {vm.segmentos.map(s => <Marca key={s.id} on={l.segmentos.includes(s.id)} rotulo={s.rotulo} onClick={() => vm.alternarSegmento(l, s.id)} />)}
        </span>
      </div>
      <Legenda />
      {l.blocos.filter(b => b.id !== 'outros').map(b => (
        <div key={b.id} className="gd-bloco">
          <span className="gd-nome">{b.id.startsWith('banco-') ? <LogoBanco banco={b.marca ?? ''} cor /> : <Icone nome={ICONES[b.id] ?? 'fileText'} />}{b.nome}</span>
          <span className="gd-opcoes" role="group" aria-label={b.nome}>
            {b.opcoes.map(o => (nomes && o.marcado && ac.podeRenomearNaRelacao(o)
              ? <Nome key={o.id} atual={o.curto ?? o.rotulo} salvar={n => vm.renomear(l, o, n)} />
              : <Documento key={o.id} pedido={ac.pedidoDoItem(o)} rotulo={b.opcoes.length === 1 ? 'Pedir todo mês' : o.curto ?? o.rotulo} mudar={p => vm.pedir(l, o, p)} />))}
          </span>
        </div>
      ))}
      <div className="gd-bloco">
        <span className="gd-nome"><Icone nome="landmark" />Incluir banco</span>
        <span className="gd-opcoes">
          <MenuSuspenso rotulo="Escolher o banco" titulo="Incluir banco" className="btn btn-outline" flutuante
            itens={vm.bancosParaIncluir.map(b => ({ rotulo: b.nome, onClick: () => { void vm.incluirBanco(l, b.id); } }))} />
          <button type="button" className="btn btn-link" onClick={() => vm.abrirCadastro(l)}>Editar no cadastro</button>
        </span>
      </div>
      <div className="gd-bloco">
        <span className="gd-nome"><Icone nome="checklist" />Outros documentos</span>
        <span className="gd-opcoes" role="group" aria-label="Outros documentos">
          {l.blocos.find(b => b.id === 'outros')?.opcoes.map(o => (nomes
            ? <Nome key={o.id} atual={o.rotulo} salvar={n => vm.renomear(l, o, n)} />
            : <span key={o.id} className="gd-proprio">
              {/* o próprio some da lista quando sai: o clique só troca opcional e obrigatório, e o x tira */}
              <Documento pedido={ac.pedidoDoItem(o)} rotulo={o.rotulo} mudar={p => vm.pedir(l, o, p === 'nao' ? 'opcional' : p)} />
              <button type="button" className="gd-tirar" title={'Tirar ' + o.rotulo} aria-label={'Tirar ' + o.rotulo} onClick={() => { void vm.pedir(l, o, 'nao'); }}><Icone nome="x" /></button>
            </span>))}
          <NovoDocumento criar={n => vm.criar(l, n)} />
        </span>
      </div>
    </div>
  );
}

const Marca = ({ on, rotulo, onClick }: { on: boolean; rotulo: string; onClick: () => void }) => (
  <button type="button" className={'chip-f' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>{rotulo}</button>
);

const PEDIDO: Record<ac.PedidoNaRelacao, string> = { nao: 'não pede', opcional: 'opcional', obrigatorio: 'obrigatório' };
/** Cada clique muda o pedido: branco, opcional e obrigatório, este todo em vermelho (30/12/2026: "deixa clicar 3 vezes"). */
const Documento = ({ pedido, rotulo, mudar }: { pedido: ac.PedidoNaRelacao; rotulo: string; mudar: (p: ac.PedidoNaRelacao) => unknown }) => (
  <button type="button" className={'chip-f' + (pedido === 'nao' ? '' : ' on') + (pedido === 'obrigatorio' ? ' gd-obrigatorio' : '')} title={rotulo + ': ' + PEDIDO[pedido]} aria-label={rotulo + ': ' + PEDIDO[pedido]}
    onClick={() => { void mudar(ac.proximoPedido(pedido)); }}>{rotulo}</button>
);
/** O que cada cor quer dizer, em cima dos documentos. */
const Legenda = () => (
  <p className="gd-legenda" aria-hidden="true">Clique para trocar<span className="chip-f">Não pede</span><span className="chip-f on">Opcional</span><span className="chip-f on gd-obrigatorio">Obrigatório</span></p>
);

/** O nome do documento virado campo: salva ao sair ou no Enter; vazio volta ao nome de sempre. */
function Nome({ atual, salvar }: { atual: string; salvar: (nome: string) => unknown }) {
  const [texto, setTexto] = useState(atual);
  return (
    <input type="text" className="campo-texto gd-campo" aria-label={'Nome de ' + atual} maxLength={ac.MAX_NOME_NA_RELACAO} value={texto}
      onChange={e => setTexto(e.target.value)} onBlur={() => { if (texto.trim() !== atual) salvar(texto); }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

/** Escrever o nome e incluir um documento que não está na lista. */
export function NovoDocumento({ criar }: { criar: (nome: string) => boolean }) {
  const [nome, setNome] = useState('');
  return (
    <form className="gd-novo" onSubmit={e => { e.preventDefault(); if (criar(nome)) setNome(''); }}>
      <input type="text" className="campo-texto gd-campo" placeholder="Nome do documento" aria-label="Nome do documento novo" maxLength={ac.MAX_NOME_NA_RELACAO} value={nome} onChange={e => setNome(e.target.value)} />
      <button type="submit" className="btn btn-outline" disabled={!nome.trim()}>Incluir</button>
    </form>
  );
}
