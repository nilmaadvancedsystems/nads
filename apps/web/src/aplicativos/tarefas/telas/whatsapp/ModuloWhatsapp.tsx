// O módulo WhatsApp (08/12/2026), no desenho do WhatsApp Web: a lista à esquerda (a busca, os filtros e a nova conversa), a
// conversa no meio e, quando aberto, o painel da direita (os dados do contato e a pesquisa). No celular, uma coluna de cada vez.
import { LogoWhatsApp } from '@nads/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BotaoDoZap, FotoDoCliente, ItemDoMenu, MenuDoZap, MenuNoPonteiro, type Ponto } from '../suporte/BasicosDoZap';
import { ConversaDoZap, ListaDeConversas, PainelDoZap } from '../suporte/ClientesNoWhatsapp';
import { IconeDoZap } from '../suporte/IconeDoZap';
import { classesDoZap } from '../suporte/useClientesNoWhatsapp';
import { ConfiguracoesDoZap } from './ConfiguracoesDoZap';
import { FavoritasDoZap } from './FavoritasDoZap';
import { ListaDoZap } from './ListaDoZap';
import { MidiaDoZap } from './MidiaDoZap';
import { useModuloWhatsapp } from './useModuloWhatsapp';

const FILTROS = [{ valor: 'todas', rotulo: 'Tudo' }, { valor: 'nao-lidas', rotulo: 'Não lidas' }, { valor: 'atendimentos', rotulo: 'Atendimentos' }, { valor: 'favoritas', rotulo: 'Favoritas' }, { valor: 'grupos', rotulo: 'Grupos' }] as const;

type Vm = ReturnType<typeof useModuloWhatsapp>;
/** os atalhos do WhatsApp Web (a lista está nas Configurações); o AltGr do teclado brasileiro não conta */
function atalho(e: KeyboardEvent, vm: Vm, buscar: () => void): (() => void) | undefined {
  if (e.getModifierState('AltGraph')) return undefined;
  const { zap } = vm, id = zap.aberta?.id;
  const ir = (passo: number) => () => { const i = zap.lista.findIndex(c => c.id === id), c = zap.lista[i < 0 ? 0 : i + passo]; if (c) zap.abrir(c.id); };
  const doCliente = (f: (wid: string) => void) => () => { const w = zap.ultimaDoCliente(); if (w) f(w); };
  if (e.ctrlKey && e.altKey && e.shiftKey) return ({ BracketRight: ir(1), BracketLeft: ir(-1), ...(id ? { KeyE: () => zap.arquivar(id), KeyP: () => zap.fixar(id), KeyM: () => zap.silenciar(id), KeyU: () => zap.marcarNaoLida(id) } : {}) } as Record<string, () => void>)[e.code];
  if (e.ctrlKey && e.altKey) {
    if (e.key === '/') return buscar;
    return ({ KeyN: vm.novaConversa, Comma: () => vm.setConfigurando(true), KeyP: () => vm.setConfigurando(true), ...(id ? { KeyD: doCliente(zap.encaminhar) } : {}) } as Record<string, () => void>)[e.code];
  }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyF' && id) return () => zap.setPainel('pesquisa');
  if (e.altKey && !e.ctrlKey && !e.shiftKey && id) return ({ KeyI: () => zap.setPainel('dados'), KeyR: doCliente(zap.citar), Digit8: doCliente(zap.estrelar) } as Record<string, () => void>)[e.code];
  // Esc fecha o que estiver aberto por cima; sem nada, fecha a conversa
  if (e.key === 'Escape' && id && !zap.visor && !document.querySelector('.zap-menu.aberto, .zap-veu, .zap-ponteiro')) return () => (zap.painel || zap.contato ? zap.setPainel('') : zap.voltar());
  return undefined;
}

export function ModuloWhatsapp() {
  const vm = useModuloWhatsapp();
  const { zap } = vm;
  const busca = useRef<HTMLInputElement>(null);
  const [midia, setMidia] = useState(false);
  const fecharMidia = useCallback(() => setMidia(false), []);
  // a lista aberta para criar ('') ou editar (o id); null = fechada
  const [favoritas, setFavoritas] = useState(false);
  const fecharFavoritas = useCallback(() => setFavoritas(false), []);
  const [lista, setLista] = useState<string | null>(null);
  const fecharLista = useCallback(() => setLista(null), []);
  const [menuDaLista, setMenuDaLista] = useState<(Ponto & { id: string }) | null>(null);
  const fecharMenuDaLista = useCallback(() => setMenuDaLista(null), []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { const f = atalho(e, vm, () => busca.current?.focus()); if (f) { e.preventDefault(); f(); } };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });
  const comPainel = !!zap.contato || (!!zap.aberta && !!zap.painel);
  return (
    <section className={'zap zap-modulo' + classesDoZap(zap.prefs) + (zap.aberta ? ' com-conversa' : '') + (comPainel ? ' com-painel' : '')} aria-label="WhatsApp">
      <div className="zap-lado">
        {vm.configurando ? <ConfiguracoesDoZap vm={zap} fechar={() => vm.setConfigurando(false)} /> : <>
        <header className="zap-lado-topo">
          {vm.escolhendo && <BotaoDoZap icone="voltar" rotulo="Voltar às conversas" onClick={vm.voltar} />}
          <h2 className={vm.escolhendo ? 'menor' : ''}>{vm.escolhendo ? 'Nova conversa' : 'WhatsApp'}</h2>
          {!vm.escolhendo && <>
            <BotaoDoZap icone="midia" rotulo="Mídia de todas as conversas" onClick={() => setMidia(true)} />
            <BotaoDoZap icone="engrenagem" rotulo="Configurações" onClick={() => vm.setConfigurando(true)} />
            <MenuDoZap classe="zap-botao" rotulo="Mais opções" icone="pontos" direita>{fazer => (<>
              <ItemDoMenu icone="novoContato" onClick={fazer(zap.novoContato)}>Novo contato</ItemDoMenu>
              <ItemDoMenu icone="midia" onClick={fazer(() => setMidia(true))}>Mídia de todas as conversas</ItemDoMenu>
              <ItemDoMenu icone="arquivar" onClick={fazer(() => zap.setFiltro('arquivadas'))}>Arquivadas</ItemDoMenu>
              <ItemDoMenu icone="estrela" onClick={fazer(() => setFavoritas(true))}>Mensagens favoritas</ItemDoMenu>
              <ItemDoMenu icone="selecionar" onClick={fazer(zap.selecionarConversas)}>Selecionar conversas</ItemDoMenu>
            </>)}</MenuDoZap>
            <BotaoDoZap icone="novaConversa" rotulo="Nova conversa" classe="verde" onClick={vm.novaConversa} />
          </>}
        </header>
        {!vm.escolhendo && vm.avisoDoRobo && <p className="zap-dica" role="status">{vm.avisoDoRobo}</p>}
        <label className="zap-busca"><IconeDoZap nome="lupa" />
          <input ref={busca} type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder={vm.escolhendo ? 'Pesquisar nome ou código' : 'Pesquisar conversa'} aria-label={vm.escolhendo ? 'Pesquisar nome ou código' : 'Pesquisar conversa'} />
          {vm.busca && <BotaoDoZap icone="fechar" rotulo="Limpar" onClick={() => vm.setBusca('')} />}
        </label>
        {!vm.escolhendo ? (<>
          {zap.selConversas ? (
            <div className="zap-selecao">
              <BotaoDoZap icone="fechar" rotulo="Cancelar" onClick={zap.largarConversas} /><span>{zap.selConversas.length} {zap.selConversas.length === 1 ? 'selecionada' : 'selecionadas'}</span>
              {zap.selConversas.length > 0 && <>
                <BotaoDoZap icone="tique" rotulo="Marcar como lidas" onClick={() => zap.emTodas('lidas')} />
                <BotaoDoZap icone="arquivar" rotulo="Arquivar" onClick={() => zap.emTodas('arquivar')} />
                <BotaoDoZap icone="fixar" rotulo="Fixar" onClick={() => zap.emTodas('fixar')} />
                <BotaoDoZap icone="coracao" rotulo="Adicionar aos favoritos" onClick={() => zap.emTodas('favoritar')} />
                <BotaoDoZap icone="mudo" rotulo="Silenciar" onClick={() => zap.emTodas('silenciar')} />
              </>}
            </div>
          ) : (
            <div className="zap-filtro">
              {FILTROS.map(f => <button key={f.valor} type="button" className="zap-chip" aria-pressed={zap.filtro === f.valor} onClick={() => zap.setFiltro(f.valor)}>{f.rotulo}{f.valor === 'nao-lidas' && zap.quantasNaoLidas > 0 && ' ' + zap.quantasNaoLidas}{f.valor === 'atendimentos' && zap.quantosAtendimentos > 0 && ' ' + zap.quantosAtendimentos}</button>)}
              {zap.listas.map(l => <button key={l.id} type="button" className="zap-chip" aria-pressed={zap.filtro === 'lista:' + l.id} onClick={() => zap.setFiltro(`lista:${l.id}`)} onContextMenu={e => { e.preventDefault(); setMenuDaLista({ x: e.clientX, y: e.clientY, id: l.id }); }}>{l.nome}</button>)}
              <button type="button" className="zap-chip zap-chip-mais" title="Nova lista" aria-label="Nova lista" onClick={() => setLista('')}><IconeDoZap nome="mais" /></button>
            </div>
          )}
          <ListaDeConversas vm={zap} busca={vm.busca} />
        </>) : (<>
          <div className="zap-filtro">
            <button type="button" className="zap-chip" aria-pressed={vm.filtro === 'com'} onClick={() => vm.setFiltro('com')}>Com número {vm.com}</button>
            <button type="button" className="zap-chip" aria-pressed={vm.filtro === 'sem'} onClick={() => vm.setFiltro('sem')}>Sem número {vm.sem}</button>
          </div>
          <div className="zap-lista zap-lista-nova">
            <button type="button" className="zap-arquivadas zap-novo-contato" onClick={zap.novoContato}><span className="zap-foto"><IconeDoZap nome="novoContato" /></span><span>Novo contato</span></button>
            {vm.filtro === 'sem' && <p className="zap-dica">Para conversar, ponha o telefone com DDD no cliente, no Entregas, ou registre um contato.</p>}
            {!vm.clientes.length && <p className="zap-vazio">Nenhum cliente aqui.</p>}
            {vm.clientes.map(c => (
              <button key={c.codigo + c.numero + c.nome} type="button" className="zap-item" disabled={!c.numero} onClick={() => vm.conversarCom(c)}>
                <FotoDoCliente foto="" />
                <span className="zap-item-nome">{c.nome}</span>
                <span className="zap-item-hora">{c.codigo}</span>
                <span className="zap-item-texto"><span>{[c.formatado || 'Sem número no Entregas', c.contato].filter(Boolean).join(' · ')}</span></span>
              </button>
            ))}
          </div>
        </>)}
        </>}
      </div>
      <div className="zap-direita">
        {zap.aberta ? <ConversaDoZap vm={zap} c={zap.aberta} /> : (
          <div className="zap-inicio"><LogoWhatsApp /><b>WhatsApp dos clientes</b><span>Escolha uma conversa ou comece uma nova.</span></div>
        )}
      </div>
      {midia && <MidiaDoZap vm={zap} fechar={fecharMidia} />}
      {favoritas && <FavoritasDoZap vm={zap} fechar={fecharFavoritas} />}
      {lista !== null && <ListaDoZap vm={zap} id={lista} fechar={fecharLista} />}
      {menuDaLista && <MenuNoPonteiro ponto={menuDaLista} fechar={fecharMenuDaLista}>{fazer => (<>
        <ItemDoMenu icone="lapis" onClick={fazer(() => setLista(menuDaLista.id))}>Editar lista</ItemDoMenu>
        <ItemDoMenu icone="lixeira" onClick={fazer(() => zap.apagarLista(menuDaLista.id))}>Apagar lista</ItemDoMenu>
      </>)}</MenuNoPonteiro>}
      <div className="zap-gaveta">{comPainel && <PainelDoZap vm={zap} />}</div>
    </section>
  );
}
