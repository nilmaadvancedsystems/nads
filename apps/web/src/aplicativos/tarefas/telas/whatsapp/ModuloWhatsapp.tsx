// O módulo WhatsApp (08/12/2026), no desenho do WhatsApp Web: a lista à esquerda (a busca, os filtros e a nova conversa), a
// conversa no meio e, quando aberto, o painel da direita (os dados do contato e a pesquisa). No celular, uma coluna de cada vez.
// Desde 19/12/2026 mora na janela do canto (JanelaDoWhatsapp), por cima de qualquer tela; o estado vem de lá.
import { robos } from '@nads/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNovidade } from '../../../../comum/novidades';
import { BotaoDoZap, FotoDoCliente, ItemDoMenu, MenuDoZap, MenuNoPonteiro, type Ponto } from '../suporte/BasicosDoZap';
import { ConversaDoZap, ListaDeConversas, PainelDoZap } from '../suporte/ClientesNoWhatsapp';
import { IconeDoZap } from '../suporte/IconeDoZap';
import { classesDoZap, type VmDosClientes } from '../suporte/useClientesNoWhatsapp';
import { ConfiguracoesDoZap, type ParteDaConfig } from './ConfiguracoesDoZap';
import { FavoritasDoZap } from './FavoritasDoZap';
import { ListaDoZap } from './ListaDoZap';
import { MidiaDoZap } from './MidiaDoZap';
import { JANELA_VISIVEL } from './useJanelaDoWhatsapp';
import { useModuloWhatsapp } from './useModuloWhatsapp';
import { CorujaNoNadszap } from './CorujaNoNadszap';

const FILTROS = [{ valor: 'todas', rotulo: 'Tudo' }, { valor: 'nao-lidas', rotulo: 'Não lidas' }, { valor: 'atendimentos', rotulo: 'Atendimentos' }, { valor: 'sem-resposta', rotulo: 'Sem resposta' }, { valor: 'favoritas', rotulo: 'Favoritas' }, { valor: 'grupos', rotulo: 'Grupos' }] as const;

type Vm = ReturnType<typeof useModuloWhatsapp>;
/** o "(3) " das não lidas na frente do título da aba (19/12/2026) */
const PREFIXO_DO_TITULO = /^\(\d+\) /;

/** 19/12/2026: as teclas Esc que chegaram com algo por cima (menu, caixa, foto, emojis), marcadas na captura: quem fecha no Esc
 * redesenha no meio da tecla e já não está na tela quando o atalho olha */
const ESC_DE_QUEM_ESTAVA_POR_CIMA = new WeakSet<Event>();
// 19/12/2026: também os menus e seletores do nads fora da janela (o Esc deles não fecha a conversa) e o áudio sendo gravado (o
// Esc não o perde: cancela-se na lixeira)
const POR_CIMA_DA_CONVERSA = '.zap-visor, .zap-menu.aberto, .zap-veu, .zap-ponteiro, .zap-emojis, .popover:not(.cat-parado), [aria-haspopup][aria-expanded="true"], .zap-janela .zap-gravando.perigo';

/** 19/12/2026: o formulário das Configurações (resposta rápida, Pix) já com algo digitado: o Esc não o joga fora */
function formularioPreenchido(): boolean {
  const f = document.querySelector('.zap-janela .zap-config form');
  return !!f && [...f.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="checkbox"],[type="radio"],[type="hidden"],[type="file"]), textarea')].some(c => c.value.trim() !== '');
}

/** os atalhos do WhatsApp Web (a lista está nas Configurações); o AltGr do teclado brasileiro não conta */
function atalho(e: KeyboardEvent, vm: Vm, buscar: () => void, voltarNaConfig: () => void): (() => void) | undefined {
  if (e.getModifierState('AltGraph') || e.defaultPrevented) return undefined;
  // 19/12/2026: a janela flutua sobre as telas: com um modal da página aberto, nada; fora o Esc, só com o foco nela (ou em
  // lugar nenhum), não nos campos das outras telas
  if ([...document.querySelectorAll(JANELA_VISIVEL)].some(el => !el.closest('.zap-janela'))) return undefined;
  const alvo = e.target instanceof Element ? e.target : null;
  if (e.key !== 'Escape' && alvo && alvo !== document.body && !alvo.closest('.zap-janela')) return undefined;
  const { zap } = vm, id = zap.aberta?.id;
  const ir = (passo: number) => () => { const i = zap.lista.findIndex(c => c.id === id), c = zap.lista[i < 0 ? 0 : i + passo]; if (c) zap.abrir(c.id); };
  const doCliente = (f: (wid: string) => void) => () => { const w = zap.ultimaDoCliente(); if (w) f(w); };
  if (e.ctrlKey && e.altKey && e.shiftKey) return ({ BracketRight: ir(1), BracketLeft: ir(-1), ...(id ? { KeyE: () => zap.arquivar(id), KeyP: () => zap.fixar(id), KeyM: () => zap.silenciar(id), KeyU: () => zap.marcarNaoLida(id) } : {}) } as Record<string, () => void>)[e.code];
  if (e.ctrlKey && e.altKey) {
    if (e.key === '/') return buscar;
    return ({ ...(zap.podeIniciar ? { KeyN: vm.novaConversa } : {}), Comma: () => vm.setConfigurando(true), KeyP: () => vm.setConfigurando(true), ...(id ? { KeyD: doCliente(zap.encaminhar) } : {}) } as Record<string, () => void>)[e.code];
  }
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyF' && id) return () => zap.setPainel('pesquisa');
  if (e.altKey && !e.ctrlKey && !e.shiftKey && id) return ({ KeyI: () => zap.setPainel('dados'), KeyR: doCliente(zap.citar), Digit8: doCliente(zap.estrelar) } as Record<string, () => void>)[e.code];
  if (e.key !== 'Escape' || ESC_DE_QUEM_ESTAVA_POR_CIMA.has(e)) return undefined;
  // 19/12/2026: nas Configurações (sem conversa, ou com o foco nelas) o Esc volta um passo e a janela não fecha; com o formulário
  // preenchido, nada (sai pelo Cancelar). Na Nova conversa, volta à lista.
  if (vm.configurando && (!id || alvo?.closest('.zap-config'))) return formularioPreenchido() ? () => undefined : voltarNaConfig;
  if (vm.escolhendo && !id) return vm.voltar;
  // Esc fecha o que estiver aberto por cima; sem nada, fecha a conversa. 19/12/2026: antes, desfaz um passo da conversa, como no
  // WhatsApp Web: a prévia dos arquivos, o painel, a seleção, a citação ou a edição (fechar a conversa perdia tudo)
  if (!id || zap.visor) return undefined;
  if (zap.anexos.length) return zap.largarAnexos;
  if (zap.painel || zap.contato) return () => zap.setPainel('');
  if (zap.selecao) return zap.largarSelecao;
  if (zap.sobre) return zap.largar;
  return zap.voltar;
  return undefined;
}

export function ModuloWhatsapp({ zap: conversas, busca: buscaDaJanela, setBusca }: { zap: VmDosClientes; busca: string; setBusca: (b: string) => void }) {
  const vm = useModuloWhatsapp(conversas, buscaDaJanela, setBusca);
  const { zap } = vm;
  const comConsultoria = useNovidade('consultoria-pelo-chat');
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
  // a parte aberta das Configurações ('' = o índice; 19/12/2026: aqui, para o Esc voltar um passo)
  const [parteDaConfig, setParteDaConfig] = useState<ParteDaConfig | ''>('');
  const fecharConfig = () => { vm.setConfigurando(false); setParteDaConfig(''); };
  const voltarNaConfig = () => (parteDaConfig ? setParteDaConfig('') : fecharConfig());
  useEffect(() => {
    const antes = (e: KeyboardEvent) => { if (e.key === 'Escape' && document.querySelector(POR_CIMA_DA_CONVERSA)) ESC_DE_QUEM_ESTAVA_POR_CIMA.add(e); };
    window.addEventListener('keydown', antes, true);
    return () => window.removeEventListener('keydown', antes, true);
  }, []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { const f = atalho(e, vm, () => busca.current?.focus(), voltarNaConfig); if (f) { e.preventDefault(); f(); } };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });
  // 19/12/2026: as não lidas no título da aba, "(3) título"; ao sair, volta o de antes
  const naoLidas = zap.quantasNaoLidas;
  useEffect(() => {
    const prefixo = naoLidas > 0 ? '(' + naoLidas + ') ' : '';
    // o título é sempre o de base com a contagem de agora: quem muda o título (o piscarAba da mesa, ao parar) é corrigido na
    // hora, e o "(N)" velho não fica preso; durante a piscada ("🔔 ...") não mexe
    const acertar = () => {
      const t = document.title;
      if (t.startsWith('🔔 ')) return;
      const certo = prefixo + t.replace(PREFIXO_DO_TITULO, '');
      if (t !== certo) document.title = certo;
    };
    acertar();
    const titulo = document.querySelector('title');
    const olho = titulo ? new MutationObserver(acertar) : null;
    if (titulo) olho?.observe(titulo, { childList: true, characterData: true, subtree: true });
    return () => { olho?.disconnect(); document.title = document.title.replace(PREFIXO_DO_TITULO, ''); };
  }, [naoLidas]);
  const comPainel = !!zap.contato || (!!zap.aberta && !!zap.painel);
  return (
    <section className={'zap zap-modulo' + classesDoZap(zap.prefs) + (zap.aberta ? ' com-conversa' : '') + (comPainel ? ' com-painel' : '')} aria-label="WhatsApp">
      <div className="zap-lado">
        {vm.configurando ? <ConfiguracoesDoZap vm={zap} fechar={fecharConfig} parte={parteDaConfig} setParte={setParteDaConfig} /> : <>
        <header className="zap-lado-topo">
          {vm.escolhendo && <BotaoDoZap icone="voltar" rotulo="Voltar às conversas" onClick={vm.voltar} />}
          <h2 className={vm.escolhendo ? 'menor' : ''}>{vm.escolhendo ? 'Nova conversa' : 'Conversas'}</h2>
          {!vm.escolhendo && <>
            <BotaoDoZap icone="midia" rotulo="Mídia de todas as conversas" onClick={() => setMidia(true)} />
            <BotaoDoZap icone="engrenagem" rotulo="Configurações" onClick={() => vm.setConfigurando(true)} />
            <MenuDoZap classe="zap-botao" rotulo="Mais opções" icone="pontos" direita>{fazer => (<>
              {zap.podeIniciar && <ItemDoMenu icone="novoContato" onClick={fazer(zap.novoContato)}>Novo contato</ItemDoMenu>}
              <ItemDoMenu icone="midia" onClick={fazer(() => setMidia(true))}>Mídia de todas as conversas</ItemDoMenu>
              <ItemDoMenu icone="arquivar" onClick={fazer(() => zap.setFiltro('arquivadas'))}>Arquivadas</ItemDoMenu>
              <ItemDoMenu icone="estrela" onClick={fazer(() => setFavoritas(true))}>Mensagens favoritas</ItemDoMenu>
              <ItemDoMenu icone="selecionar" onClick={fazer(zap.selecionarConversas)}>Selecionar conversas</ItemDoMenu>
            </>)}</MenuDoZap>
            {zap.podeIniciar && <BotaoDoZap icone="novaConversa" rotulo="Nova conversa" classe="verde" onClick={vm.novaConversa} />}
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
              {FILTROS.map(f => <button key={f.valor} type="button" className="zap-chip" aria-pressed={zap.filtro === f.valor} onClick={() => zap.setFiltro(f.valor)}>{f.rotulo}{f.valor === 'nao-lidas' && zap.quantasNaoLidas > 0 && ' ' + zap.quantasNaoLidas}{f.valor === 'atendimentos' && zap.quantosAtendimentos > 0 && ' ' + zap.quantosAtendimentos}{f.valor === 'sem-resposta' && zap.quantosSemResposta > 0 && ' ' + zap.quantosSemResposta}</button>)}
              {zap.deTodos && <>
                {robos.SETORES_DO_ATENDIMENTO.map(st => <button key={st} type="button" className="zap-chip" aria-pressed={zap.filtro === 'setor:' + st} onClick={() => zap.setFiltro(`setor:${st}`)}>{robos.NOME_DO_SETOR[st]}{zap.quantosDoSetor(st) > 0 && ' ' + zap.quantosDoSetor(st)}</button>)}
                <button type="button" className="zap-chip" aria-pressed={zap.filtro === 'sem-aceite'} onClick={() => zap.setFiltro('sem-aceite')}>Sem aceite{zap.quantosSemAceite > 0 && ' ' + zap.quantosSemAceite}</button>
              </>}
              {/* 23/12/2026 (novidade consultoria-pelo-chat, só no dev): os atendimentos com a consultoria confirmada pelo cliente */}
              {comConsultoria && <button type="button" className="zap-chip" aria-pressed={zap.filtro === 'consultorias'} onClick={() => zap.setFiltro('consultorias')}>Consultorias{zap.quantasConsultorias > 0 && ' ' + zap.quantasConsultorias}</button>}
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
          <div className="zap-inicio"><CorujaNoNadszap /><b>Cliente mandou Nadszap?</b><span>Responda por aqui.</span></div>
        )}
      </div>
      {midia && <MidiaDoZap vm={zap} fechar={fecharMidia} />}
      {favoritas && <FavoritasDoZap vm={zap} fechar={fecharFavoritas} />}
      {lista !== null && <ListaDoZap vm={zap} id={lista} fechar={fecharLista} />}
      {menuDaLista && <MenuNoPonteiro ponto={menuDaLista} fechar={fecharMenuDaLista}>{fazer => (<>
        <ItemDoMenu icone="lapis" onClick={fazer(() => setLista(menuDaLista.id))}>Editar lista</ItemDoMenu>
        <ItemDoMenu icone="lixeira" onClick={fazer(() => { void zap.apagarLista(menuDaLista.id); })}>Excluir lista</ItemDoMenu>
      </>)}</MenuNoPonteiro>}
      <div className="zap-gaveta">{comPainel && <PainelDoZap vm={zap} />}</div>
    </section>
  );
}
