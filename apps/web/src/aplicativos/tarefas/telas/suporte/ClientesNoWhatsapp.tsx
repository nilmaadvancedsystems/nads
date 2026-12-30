// As peças do WhatsApp no nads, na aba do balão do canto e no módulo (08/12/2026: "usa literalmente o whatsapp como base"), no
// desenho do WhatsApp Web: a lista, a conversa com o menu da setinha em cada mensagem, os três pontinhos, e o painel da direita
// com os dados do contato e a pesquisa. Enter envia e Shift+Enter pula a linha; o arquivo também entra colado.
import { BotaoFechar, Esqueleto, Interruptor, LogoWhatsApp } from '@nads/ui';
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BotaoAnexar, CaixaDeCriar, Emojis, EspecialDaBolha, IconeDoArquivo, PreviaDosAnexos, type CriarNoZap } from './AnexosDoZap';
import { AudioDoZap } from './AudioDoZap';
import { FaixaDoProtocolo, JanelaDoAtendimento, NotaDePassagem, PedidoDoCliente, podeIa } from './AtendimentoDoZap';
import { VisorDoZap } from './VisorDoZap';
import { BotaoDoZap, FotoDoCliente, ItemDoMenu, MenuDoZap, MenuNoPonteiro, type Ponto } from './BasicosDoZap';
import { useGravador } from './gravador';
import { IconeDoZap, Tiques } from './IconeDoZap';
import { formatoDoZap, type PedacoDoZap } from './formatoDoZap';
import { ComEmojis } from './EmojiDoZap';
import { soEmojis } from './emojiFluent';
import { aplicarResposta, filtrarRespostas, MAX_DO_CAMPO, porBarra, termoAtivo } from './respostasRapidas';
import { useTextoDoCampo } from './textoDoCampo';
import { REACOES, type VmDosClientes } from './useClientesNoWhatsapp';

type Aberta = NonNullable<VmDosClientes['aberta']>;
type Mensagem = Aberta['mensagens'][number];
type Arquivo = NonNullable<Mensagem['arquivo']>;
const ABRIR: Record<Arquivo['tipo'], string> = { document: '', image: 'Ver foto', audio: 'Ouvir', video: 'Ver vídeo', sticker: 'Ver figurinha' };
/** leva à mensagem na conversa e pisca */
function irAte(ancora: string) {
  const e = document.querySelector('[data-zap="' + CSS.escape(ancora) + '"]');
  e?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  e?.animate([{ background: 'rgba(33,192,99,.3)' }, { background: 'transparent' }], 1600);
}

export function AvisoDoCliente({ vm, abrir }: { vm: VmDosClientes; abrir: (id: string) => void }) {
  const a = vm.aviso;   // o toque: avisoDoComputador.ts
  if (!a) return null;
  return (
    <div className="card suporte-aviso" role="status">
      <button type="button" className="suporte-aviso-abrir" onClick={() => abrir(a.id)}>
        <span className="suporte-aviso-quem"><LogoWhatsApp />{a.empresa}</span>
        <span className="suporte-aviso-texto"><ComEmojis texto={a.texto} /></span>
      </button>
      <BotaoFechar onClick={vm.fecharAviso} />
    </div>
  );
}

/** a conversa que recebeu mensagem desliza até o lugar novo na lista, como no WhatsApp */
function useListaQueDesliza(lista: RefObject<HTMLDivElement | null>) {
  const antes = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const agora = new Map<string, number>(), anda = !matchMedia('(prefers-reduced-motion:reduce)').matches;
    for (const e of lista.current?.querySelectorAll<HTMLElement>('[data-conversa]') || []) {
      const id = e.dataset.conversa || '', de = antes.current.get(id);
      agora.set(id, e.offsetTop);
      if (anda && de !== undefined && de !== e.offsetTop) e.animate([{ transform: 'translateY(' + (de - e.offsetTop) + 'px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,0,0,1)' });
    }
    antes.current = agora;
  });
}

/** busca: só as que têm o texto no nome, no código ou no número (com 3 letras, as mensagens já carregadas das conversas vêm embaixo; clicar vai até ela); escolher: para quem encaminhar */
export function ListaDeConversas({ vm, busca = '', escolher }: { vm: VmDosClientes; busca?: string; escolher?: (id: string) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<(Ponto & { id: string }) | null>(null);
  const fecharMenu = useCallback(() => setMenu(null), []);
  useListaQueDesliza(caixa);
  // 18/12/2026: a busca nas mensagens espera a digitação parar (250 ms) e só refaz quando a busca, o filtro ou as mensagens mudam
  const [buscaAtrasada, setBuscaAtrasada] = useState(busca);
  useEffect(() => { const t = setTimeout(() => setBuscaAtrasada(busca), 250); return () => clearTimeout(t); }, [busca]);
  const buscar = useRef(vm.buscarMensagens);
  buscar.current = vm.buscarMensagens;
  const semMensagens = !!escolher || !busca.trim();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a chave da busca já diz quando as mensagens mudaram
  const mensagens = useMemo(() => (semMensagens ? [] : buscar.current(buscaAtrasada)), [semMensagens, buscaAtrasada, vm.chaveDaBusca]);
  if (vm.carregando) return <Esqueleto linhas={4} />;
  const q = busca.trim().toLowerCase();
  // o Encaminhar (19/12/2026) escolhe entre todas, não só as do filtro da lista
  const base = escolher ? vm.paraEncaminhar : vm.lista;
  const lista = q ? base.filter(c => c.procura.includes(q)) : base;
  const doMenu = menu && vm.lista.find(c => c.id === menu.id);
  return (
    <div className="zap-lista" ref={caixa}>
      {vm.erro && !vm.aberta && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {!q && !escolher && vm.filtro === 'todas' && vm.quantasArquivadas > 0 && <button type="button" className="zap-arquivadas" onClick={() => vm.setFiltro('arquivadas')}><IconeDoZap nome="arquivar" /><span>Arquivadas</span><small>{vm.quantasArquivadas}</small></button>}
      {!escolher && vm.filtro === 'arquivadas' && <button type="button" className="zap-arquivadas" onClick={() => vm.setFiltro('todas')}><IconeDoZap nome="voltar" /><span>Arquivadas</span></button>}
      {!lista.length && !mensagens.length && <p className="zap-vazio">{q || (!escolher && vm.filtro !== 'todas') ? 'Nenhuma conversa aqui.' : 'Nenhuma conversa ainda. Quando alguém escrever, ela aparece aqui.'}</p>}
      {lista.map(c => (
        <button key={c.id} data-conversa={c.id} type="button" aria-current={!escolher && vm.aberta?.id === c.id ? 'true' : undefined} className={'zap-item' + (c.nova ? ' nova' : '')} aria-pressed={!escolher && vm.selConversas ? vm.selConversas.includes(c.id) : undefined} onClick={() => (escolher || (vm.selConversas ? vm.marcarConversa : vm.abrir))(c.id)} onContextMenu={e => { if (!escolher && !vm.selConversas) { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, id: c.id }); } }}>
          {!escolher && vm.selConversas && <span className="zap-marca zap-item-marca">{vm.selConversas.includes(c.id) && <IconeDoZap nome="tique" />}</span>}
          <FotoDoCliente foto={c.foto} grupo={c.grupo} />
          <span className="zap-item-nome"><ComEmojis texto={c.empresa} /></span>
          <span className="zap-item-hora">{c.esperaHa || c.quando}</span>
          <span className="zap-item-texto">{c.nossa && <Tiques tique={c.tique} />}<span><ComEmojis texto={c.texto} /></span></span>
          <span className="zap-item-sinais">{c.setor && <i className="zap-item-setor" title="Atendimento aberto">{c.setor}</i>}{c.frequente && <i className="zap-item-setor" title="Atendimento frequente, sem protocolo">Frequente</i>}{c.silenciada && <IconeDoZap nome="mudo" />}{c.fixada && <IconeDoZap nome="fixar" />}{c.nova && <b key={c.naoLidas} title={c.espera ? 'Esperando resposta' : 'Não lidas'}>{c.naoLidas || ''}</b>}</span>
        </button>
      ))}
      {mensagens.length > 0 && <small className="zap-config-titulo">Mensagens</small>}
      {mensagens.map((a, i) => <button key={a.conversa + a.ancora + i} type="button" className="zap-achado" onClick={() => vm.irPara(a.conversa, a.ancora, false)}><small>{a.empresa} · {a.dia}</small><span>{a.antes}<b>{a.achado}</b>{a.depois}</span></button>)}
      {menu && doMenu && (
        <MenuNoPonteiro ponto={menu} fechar={fecharMenu}>{fazer => (<>
          <ItemDoMenu icone="arquivar" onClick={fazer(() => vm.arquivar(menu.id))}>{doMenu.arquivada ? 'Desarquivar conversa' : 'Arquivar conversa'}</ItemDoMenu>
          <ItemDoMenu icone={doMenu.silenciada ? 'sino' : 'mudo'} onClick={fazer(() => vm.silenciar(menu.id))}>{doMenu.silenciada ? 'Ativar notificações' : 'Silenciar notificações'}</ItemDoMenu>
          <ItemDoMenu icone="fixar" onClick={fazer(() => vm.fixar(menu.id))}>{doMenu.fixada ? 'Desafixar conversa' : 'Fixar conversa'}</ItemDoMenu>
          {doMenu.nova ? <ItemDoMenu icone="tique" onClick={fazer(() => vm.abrir(menu.id))}>Abrir e marcar como lida</ItemDoMenu> : <ItemDoMenu icone="naoLida" onClick={fazer(() => vm.marcarNaoLida(menu.id))}>Marcar como não lida</ItemDoMenu>}
          <ItemDoMenu icone="coracao" onClick={fazer(() => vm.favoritar(menu.id))}>{doMenu.favorita ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}</ItemDoMenu>
          {vm.listas.map(l => <ItemDoMenu key={l.id} icone="enquete" onClick={fazer(() => vm.naLista(l.id, menu.id))}>{(l.conversas.includes(menu.id) ? 'Tirar de ' : 'Adicionar a ') + l.nome}</ItemDoMenu>)}
          {vm.podeExcluir && <><hr /><ItemDoMenu icone="lixeira" onClick={fazer(() => vm.excluir(menu.id))}>Excluir conversa</ItemDoMenu></>}
        </>)}</MenuNoPonteiro>
      )}
      {vm.temMais && !q && !escolher && <button type="button" className="zap-mais" onClick={vm.verMais}>Ver conversas mais antigas</button>}
    </div>
  );
}

/** o arquivo da mensagem, mandado ou recebido: o cartão do documento; a foto, o áudio e o vídeo abrem ali mesmo */
function ArquivoDaMensagem({ a, vm, ancora, m }: { a: Arquivo; vm: VmDosClientes; ancora: string; m?: Mensagem }) {
  return (
    <span className="zap-arquivo">
      {(a.url || a.miniatura) && (a.tipo === 'image' || a.tipo === 'sticker' || (a.tipo === 'video' && !a.url)) ? <button type="button" className={'zap-abrir-foto' + (a.url ? '' : ' miniatura') + (a.tipo === 'video' ? ' video' : '') + (a.tipo === 'sticker' ? ' figurinha' : '')} title="Ver em tela cheia" onClick={() => vm.abrirVisor(ancora)}><img src={a.url && a.tipo !== 'video' ? a.url : a.miniatura} alt={a.nome} />{a.tipo === 'video' && <IconeDoZap nome="tocar" cheio />}</button>
        : a.tipo === 'audio' ? <AudioDoZap a={a} vm={vm} minha={m?.minha} autor={m?.autor} />
          : a.url && a.tipo === 'video' ? <video src={a.url} controls /> : (
            <button type="button" className="zap-documento" disabled={a.buscando} title={ABRIR[a.tipo] || 'Baixar ' + a.nome} onClick={() => (a.tipo === 'image' || a.tipo === 'video' || a.tipo === 'sticker' ? vm.abrirVisor(ancora) : vm.baixar(a))}>
              {a.miniatura && a.tipo === 'document' && <img className="zap-documento-capa" src={a.miniatura} alt="" />}{ABRIR[a.tipo] ? <IconeDoZap nome="midia" /> : <IconeDoArquivo nome={a.nome} />}<span><b>{ABRIR[a.tipo] || a.nome}</b><small>{a.buscando ? 'Baixando…' : a.detalhe}</small></span>{a.buscando ? <i className="zap-baixando" role="status" aria-label="Baixando" /> : <IconeDoZap nome={ABRIR[a.tipo] ? 'seta' : 'baixar'} />}
            </button>
          )}
      {a.erro && <span className="zap-arquivo-erro" role="alert">{a.erro}</span>}
    </span>
  );
}

/** os pedaços formatados na tela */
function Pedacos({ p }: { p: PedacoDoZap[] }) {
  return <>{p.map((x, i) => (typeof x === 'string' ? <ComEmojis key={i} texto={x} />
    : x.tipo === 'link' ? <a key={i} href={x.url} target="_blank" rel="noopener noreferrer">{x.url}</a>
    : x.tipo === 'mono' ? <code key={i}>{x.texto}</code>
    : x.tipo === 'negrito' ? <b key={i}><Pedacos p={x.filhos} /></b>
    : x.tipo === 'italico' ? <i key={i}><Pedacos p={x.filhos} /></i>
    : <s key={i}><Pedacos p={x.filhos} /></s>))}</>;
}

/** o texto com os links clicáveis e a formatação do WhatsApp (19/12/2026: _itálico_, *negrito*, ~riscado~ e ```mono```) */
function TextoComLinks({ texto }: { texto: string }) {
  const pedacos = useMemo(() => formatoDoZap(texto), [texto]);
  // 21/12/2026: só 1 a 3 emojis na mensagem saem maiores, como no WhatsApp
  const n = useMemo(() => soEmojis(texto), [texto]);
  return n > 0 && n <= 3 ? <span className="zap-so-emoji"><Pedacos p={pedacos} /></span> : <Pedacos p={pedacos} />;
}

type Fazer = (f: () => void) => () => void;
/** o menu da mensagem, na setinha e no botão direito */
function ItensDaMensagem({ m, vm, fazer }: { m: Mensagem; vm: VmDosClientes; fazer: Fazer }) {
  return (
    <>
      <span className="zap-reagir">{REACOES.map(e => <button key={e} type="button" aria-label={'Reagir com ' + e} onClick={fazer(() => vm.reagir(m.wid, e))}><ComEmojis texto={e} /></button>)}</span>
      {m.minha && <ItemDoMenu icone="info" onClick={fazer(() => vm.verDados(m.ancora))}>Dados da mensagem</ItemDoMenu>}
      <ItemDoMenu icone="responder" onClick={fazer(() => vm.citar(m.wid))}>Responder</ItemDoMenu>
      {m.texto && <ItemDoMenu icone="copiar" onClick={fazer(() => vm.copiar(m.texto))}>Copiar</ItemDoMenu>}
      {m.arquivo && <ItemDoMenu icone="baixar" onClick={fazer(() => { if (m.arquivo) vm.baixar(m.arquivo); })}>Baixar</ItemDoMenu>}
      <ItemDoMenu icone="encaminhar" onClick={fazer(() => vm.encaminhar(m.wid))}>Encaminhar</ItemDoMenu>
      <ItemDoMenu icone="fixar" onClick={fazer(() => vm.fixarMensagem(m.wid, !m.fixada))}>{m.fixada ? 'Desafixar' : 'Fixar'}</ItemDoMenu>
      <ItemDoMenu icone="estrela" onClick={fazer(() => vm.estrelar(m.wid))}>{m.estrela ? 'Desfavoritar' : 'Favoritar'}</ItemDoMenu>
      {m.podeEditar && <ItemDoMenu icone="lapis" onClick={fazer(() => vm.editar(m.wid, m.texto))}>Editar</ItemDoMenu>}
      {m.minha && <><hr /><ItemDoMenu icone="lixeira" onClick={fazer(() => vm.apagar(m.wid))}>Excluir</ItemDoMenu></>}
    </>
  );
}

function Bolha({ m, vm }: { m: Mensagem; vm: VmDosClientes }) {
  // chegou agora, com a conversa aberta: surge; a minha já surgiu enquanto saía
  const [chegou] = useState(() => !m.minha && Date.now() - Date.parse(m.ancora.split('|')[0]) < 15000);
  const [menu, setMenu] = useState<Ponto | null>(null);
  const fecharMenu = useCallback(() => setMenu(null), []);
  const comMenu = !!m.wid && !m.apagada && !vm.selecao;
  const escolhendo = !!vm.selecao && !!m.wid && !m.apagada;
  const escolhida = escolhendo && !!vm.selecao?.includes(m.wid);
  return (
    <div className={'zap-linha' + (m.primeira ? ' primeira' : '') + (escolhida ? ' escolhida' : '') + (chegou ? ' chegou' : '')} data-zap={m.ancora} data-dia={m.diaInteiro}>
      {m.dia && <span className="zap-dia">{m.dia}</span>}
      {m.avisos.map(t => <span key={t} className="zap-dia" role="note">{t}</span>)}
      {escolhendo && <button type="button" className="zap-escolher" aria-pressed={escolhida} aria-label={'Selecionar: ' + (m.texto || m.arquivo?.nome)} onClick={() => vm.marcar(m.wid)}><span>{escolhida && <IconeDoZap nome="tique" />}</span></button>}
      <div className={'zap-bolha' + (m.minha ? ' minha' : '') + (m.apagada ? ' apagada' : '') + (m.arquivo?.tipo === 'audio' && !m.texto && !m.especial ? ' com-audio' : '')} onContextMenu={e => { if (comMenu) { e.preventDefault(); e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY }); } }}>
        {comMenu && (
          <MenuDoZap classe="zap-seta" rotulo="Opções da mensagem" icone="seta" direita={m.minha}>{fazer => (<>
            <ItensDaMensagem m={m} vm={vm} fazer={fazer} />
          </>)}</MenuDoZap>
        )}
        {comMenu && (
          <MenuDoZap lugar="zap-rapido" classe="zap-botao" rotulo="Reagir" icone="sorriso" direita={!m.minha}>{fazer => (
            <span className="zap-reagir">{REACOES.map(e => <button key={e} type="button" aria-label={'Reagir com ' + e} onClick={fazer(() => vm.reagir(m.wid, e))}><ComEmojis texto={e} /></button>)}</span>
          )}</MenuDoZap>
        )}
        {m.quem && <b className="zap-quem">{m.quem}</b>}
        {m.encaminhada && <span className="zap-encaminhada"><IconeDoZap nome="encaminhar" />Encaminhada</span>}
        {m.cita && <span className="zap-cita">{m.cita.quem && <b>{m.cita.quem}</b>}<ComEmojis texto={m.cita.texto} /></span>}
        {m.arquivo && <ArquivoDaMensagem a={m.arquivo} vm={vm} ancora={m.ancora} m={m} />}{m.link && <a className="zap-link" href={m.link.url} target="_blank" rel="noopener noreferrer">{m.link.foto && <img src={m.link.foto} alt="" />}<span><b>{m.link.titulo}</b>{m.link.descricao && <small>{m.link.descricao}</small>}<small className="zap-link-site">{(/^https?:\/\/([^/]+)/.exec(m.link.url)?.[1] || '').replace(/^www\./, '')}</small></span></a>}
        {m.especial ? <EspecialDaBolha e={m.especial} copiar={vm.copiar} /> : <TextoComLinks texto={m.texto} />}
        <span className="zap-hora" title={m.minha ? (m.tique === 'lida' ? 'Lida' : m.tique === 'entregue' ? 'Entregue' : 'Enviada') : undefined}>
          {m.estrela && <IconeDoZap nome="estrela" cheio />}{m.editada && 'Editada '}{m.hora}{m.minha && !m.apagada && <Tiques tique={m.tique} />}
        </span>
      </div>
      {menu && comMenu && <MenuNoPonteiro ponto={menu} fechar={fecharMenu}>{fazer => <ItensDaMensagem m={m} vm={vm} fazer={fazer} />}</MenuNoPonteiro>}
      {m.reacoes && <span key={m.reacoes} className={'zap-reacoes' + (m.minha ? ' minha' : '')}><ComEmojis texto={m.reacoes} /></span>}
    </div>
  );
}

/** registrar ou editar o contato: o nome, o número e as empresas dele */
export function FormDoContato({ vm }: { vm: VmDosClientes }) {
  const id = useId();
  const c = vm.contato;
  if (!c) return null;
  return (
    <form className="zap-painel" onSubmit={e => { e.preventDefault(); vm.salvarContato(); }}>
      <header className="zap-topo"><BotaoDoZap icone="voltar" rotulo="Voltar" onClick={vm.fecharContato} /><span className="zap-painel-titulo">{c.fixo ? 'Editar contato' : 'Novo contato'}</span></header>
      <div className="zap-painel-corpo">
        <FotoDoCliente foto={c.fixo ? vm.aberta?.foto || '' : ''} />
        <label htmlFor={id + 'n'} className="zap-campo"><IconeDoZap nome="pessoa" /><span><small>Nome</small>
          <input id={id + 'n'} type="text" autoFocus maxLength={80} value={c.nome} onChange={e => vm.mudarContato({ nome: e.target.value })} /></span></label>
        <label htmlFor={id + 't'} className="zap-campo"><LogoWhatsApp /><span><small>Telefone com o DDD</small>
          <input id={id + 't'} type="tel" autoComplete="off" disabled={c.fixo} value={c.fixo ? c.formatado : c.numero} onChange={e => vm.mudarContato({ numero: e.target.value })} /></span></label>
        {c.empresas.map(x => (
          <div key={x.codigo} className="zap-campo"><IconeDoZap nome="empresa" /><span><small>Empresa · {x.codigo}</small>{x.nome}</span>
            <BotaoDoZap icone="fechar" rotulo={'Tirar ' + x.nome} onClick={() => vm.mudarContato({ empresas: c.empresas.filter(y => y.codigo !== x.codigo) })} /></div>
        ))}
        <label htmlFor={id + 'e'} className="zap-campo"><IconeDoZap nome="empresa" /><span><small>{c.empresas.length ? 'Adicionar outra empresa' : 'Empresa (se for cliente)'}</small>
          <input id={id + 'e'} type="text" autoComplete="off" placeholder="Nome ou código" value={c.busca} onChange={e => vm.mudarContato({ busca: e.target.value })} /></span></label>
        {c.achadas.map(e => <button key={e.codigo} type="button" className="zap-achada" onClick={() => vm.mudarContato({ empresas: [...c.empresas, e], busca: '' })}><span>{e.nome}</span><small>{e.codigo}</small></button>)}
        {c.empresas.length > 0 && <p className="zap-dica">{c.empresas.length > 1 ? 'O autoatendimento pergunta de qual empresa é e pode enviar os documentos dela para este número.' : 'O autoatendimento pode enviar os documentos desta empresa para este número.'}</p>}
        {c.erro && <p className="zap-arquivo-erro" role="alert">{c.erro}</p>}
        <button type="submit" className="zap-salvar" disabled={c.gravando}>{c.gravando ? 'Salvando…' : 'Salvar contato'}</button>
      </div>
    </form>
  );
}

/** os dados do contato, no painel da direita */
function DadosDoContato({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  const [parte, setParte] = useState<'' | 'midia' | 'estrelas'>('');
  const titulo = parte === 'midia' ? 'Mídia, links e docs' : parte === 'estrelas' ? 'Mensagens favoritas' : c.grupo ? 'Dados do grupo' : 'Dados do contato';
  return (
    <div className="zap-painel">
      <header className="zap-topo"><BotaoDoZap icone={parte ? 'voltar' : 'fechar'} rotulo={parte ? 'Voltar' : 'Fechar'} onClick={() => (parte ? setParte('') : vm.setPainel(''))} /><span className="zap-painel-titulo">{titulo}</span>
        {!parte && !c.grupo && <BotaoDoZap icone="lapis" rotulo={c.registrada ? 'Editar contato' : 'Registrar contato'} onClick={vm.abrirContato} />}</header>
      {parte === 'midia' ? (
        <div className="zap-painel-corpo">
          {!c.midias.length && !c.links.length && <p className="zap-vazio">Nada por aqui ainda.</p>}
          {c.midias.map(m => <button key={m.id} type="button" className="zap-opcao" disabled={m.buscando} onClick={() => vm.baixar(m)}><IconeDoZap nome={m.tipo === 'document' ? 'documento' : 'midia'} /><span>{m.nome}<small>{m.erro || (m.buscando ? 'Buscando…' : m.dia)}</small></span><IconeDoZap nome="baixar" /></button>)}
          {c.links.map(l => <a key={l} className="zap-opcao" href={l} target="_blank" rel="noopener noreferrer"><IconeDoZap nome="encaminhar" /><span>{l}</span></a>)}
        </div>
      ) : parte === 'estrelas' ? (
        <div className="zap-painel-corpo">
          {!c.estrelas.length && <p className="zap-vazio">Nenhuma mensagem favorita nesta conversa.</p>}
          {c.estrelas.map(m => <button key={m.id} type="button" className="zap-achado" onClick={() => irAte(m.id)}><small>{m.dia}</small><span>{m.texto}</span></button>)}
        </div>
      ) : (
        <div className="zap-painel-corpo">
          <FotoDoCliente foto={c.foto} grupo={c.grupo} />
          <b className="zap-dados-nome">{c.empresa}</b>
          <span className="zap-dados-numero">{c.numero}</span>
          <div className="zap-dados-botoes">
            {!c.grupo && <span><BotaoDoZap icone="copiar" rotulo="Copiar o número" onClick={() => vm.copiar(c.numero)} />Copiar</span>}
            {!c.grupo && <span><BotaoDoZap icone="novoContato" rotulo={c.registrada ? 'Editar' : 'Registrar'} onClick={vm.abrirContato} />{c.registrada ? 'Editar' : 'Registrar'}</span>}
            <span><BotaoDoZap icone="lupa" rotulo="Pesquisar" onClick={() => vm.setPainel('pesquisa')} />Pesquisar</span>
            {vm.reiniciarTeste && <span><BotaoDoZap icone="reiniciar" rotulo="Reiniciar o teste (apaga esta conversa)" onClick={vm.reiniciarTeste} />{vm.reiniciando ? 'Reiniciando…' : 'Reiniciar'}</span>}
          </div>
          {c.empresas.length > 0 && <><hr />{c.empresas.map(e => e.cadastro
            ? <a key={e.codigo} className="zap-opcao" href={e.cadastro} target="_blank" rel="noopener noreferrer"><IconeDoZap nome="empresa" /><span>{e.nome}<small>Código {e.codigo}</small></span></a>
            : <div key={e.codigo} className="zap-opcao"><IconeDoZap nome="empresa" /><span>{e.nome}<small>Código {e.codigo}</small></span></div>)}</>}
          <hr />
          <button type="button" className="zap-opcao" onClick={() => setParte('midia')}><IconeDoZap nome="midia" /><span>Mídia, links e docs</span><small>{c.midias.length + c.links.length}</small></button>
          {!c.grupo && <button type="button" className="zap-opcao" onClick={() => vm.setPainel('protocolos')}><IconeDoZap nome="documento" /><span>Protocolos e notas</span><small>{c.protocolos.length || ''}</small></button>}
          <button type="button" className="zap-opcao" onClick={() => setParte('estrelas')}><IconeDoZap nome="estrela" /><span>Mensagens favoritas</span><small>{c.estrelas.length || ''}</small></button>
          <div className="zap-opcao"><IconeDoZap nome="sino" /><span>Silenciar notificações</span><Interruptor ligado={c.silenciada} onMudar={() => vm.silenciar()} rotulo="Silenciar notificações" /></div>
          <hr />
          <button type="button" className="zap-opcao" onClick={() => vm.favoritar()}><IconeDoZap nome="coracao" cheio={c.favorita} /><span>{c.favorita ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}</span></button>
          <button type="button" className="zap-opcao" onClick={vm.exportar}><IconeDoZap nome="baixar" /><span>Baixar conversa</span></button>
          {vm.podeExcluir && <button type="button" className="zap-opcao zap-perigo" onClick={() => vm.excluir()}><IconeDoZap nome="lixeira" /><span>Excluir conversa</span></button>}
        </div>
      )}
    </div>
  );
}

function ComDestaque({ texto, q }: { texto: string; q: string }) {
  const i = texto.toLowerCase().indexOf(q.trim().toLowerCase());
  const de = Math.max(0, i - 30);
  return i < 0 ? <>{texto}</> : <>{de > 0 && '…'}{texto.slice(de, i)}<b>{texto.slice(i, i + q.trim().length)}</b>{texto.slice(i + q.trim().length, i + 120)}</>;
}

/** o painel "Pesquisar mensagens": cada achada leva à mensagem na conversa */
function PesquisaNaConversa({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  return (
    <div className="zap-painel">
      <header className="zap-topo"><BotaoDoZap icone="fechar" rotulo="Fechar" onClick={() => vm.setPainel('')} /><span className="zap-painel-titulo">Pesquisar mensagens</span></header>
      <label className="zap-busca"><IconeDoZap nome="lupa" /><input type="text" autoFocus placeholder="Pesquisar" aria-label="Pesquisar mensagens" value={vm.buscaNaConversa} onChange={e => vm.setBuscaNaConversa(e.target.value)} />
        {vm.buscaNaConversa && <BotaoDoZap icone="fechar" rotulo="Limpar" onClick={() => vm.setBuscaNaConversa('')} />}</label>
      <div className="zap-achados">
        {!c.achadas.length && <p className="zap-vazio">{vm.buscaNaConversa.trim() ? 'Nenhuma mensagem encontrada.' : 'Pesquisar mensagens com ' + c.empresa + '.'}</p>}
        {c.achadas.map(m => <button key={m.id} type="button" className="zap-achado" onClick={() => irAte(m.id)}><small>{m.dia}</small><span>{m.minha && <Tiques tique={m.tique} />}<ComDestaque texto={m.texto} q={vm.buscaNaConversa} /></span></button>)}
      </div>
    </div>
  );
}

/**
 * Os protocolos da conversa e as notas de passagem (21/12/2026, o dono: "não tem onde ficar salvo as notas nem os protocolos de
 * fácil acesso"): o aberto primeiro, depois os encerrados; o clique no número leva à mensagem de quando abriu.
 */
function ProtocolosDaConversa({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  return (
    <div className="zap-painel">
      <header className="zap-topo"><BotaoDoZap icone="fechar" rotulo="Fechar" onClick={() => vm.setPainel('')} /><span className="zap-painel-titulo">Protocolos e notas</span></header>
      <div className="zap-painel-corpo zap-hist">
        {!c.protocolos.length && <p className="zap-vazio">Nenhum protocolo com {c.empresa} ainda.</p>}
        {c.protocolos.map(p => (
          <section key={p.protocolo} className={'zap-hist-item' + (p.aberto ? ' aberto' : '')}>
            <button type="button" className="zap-hist-topo" disabled={!p.ancora} title="Ir para a conversa de quando abriu" onClick={() => irAte(p.ancora)}>
              <b>nº {p.protocolo}</b><small>{p.nome} · {p.desde}{p.ate && ' → ' + p.ate}</small>
              <span className="zap-hist-situacao">{p.situacao}{p.avaliacao > 0 && ' · ' + '★'.repeat(p.avaliacao)}</span>
            </button>
            {p.pedido.length > 0 && <ul className="zap-hist-pedido">{p.pedido.map(i => <li key={i}>{i}</li>)}</ul>}
            {p.notas.map(n => <p key={n.em + n.texto} className="zap-hist-nota"><small>{n.devolvido ? 'Devolvido por ' : 'Nota de '}{n.por} · {n.dia}</small>{n.texto}</p>)}
            {p.comentario && <p className="zap-hist-nota"><small>Comentário do cliente</small>{p.comentario}</p>}
          </section>
        ))}
      </div>
    </div>
  );
}

/** os Dados da mensagem: quando chegou ao cliente e quando ele leu */
function DadosDaMensagem({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  const m = c.mensagens.find(x => x.ancora === vm.daMensagem);
  return (
    <div className="zap-painel">
      <header className="zap-topo"><BotaoDoZap icone="fechar" rotulo="Fechar" onClick={() => vm.setPainel('')} /><span className="zap-painel-titulo">Dados da mensagem</span></header>
      {m ? (
        <div className="zap-painel-corpo zap-dados-msg">
          <div className="zap-papel-caixa"><div className="zap-linha primeira"><div className="zap-bolha minha">{m.arquivo ? m.arquivo.nome : m.texto}<span className="zap-hora">{m.hora}<Tiques tique={m.tique} /></span></div></div></div>
          <div className="zap-opcao"><Tiques tique="lida" /><span>Lida<small>{m.lidaEm || (m.tique === 'lida' ? 'Lida (sem a hora: antes de 09/12)' : '—')}</small></span></div>
          <div className="zap-opcao"><Tiques tique="entregue" /><span>Entregue<small>{m.entregueEm || (m.tique ? 'Entregue (sem a hora: antes de 09/12)' : '—')}</small></span></div>
        </div>
      ) : <p className="zap-vazio">A mensagem não está mais na conversa.</p>}
    </div>
  );
}

/** o painel da direita aberto (null = fechado) */
export function PainelDoZap({ vm }: { vm: VmDosClientes }) {
  if (vm.contato) return <FormDoContato vm={vm} />;
  if (!vm.aberta || !vm.painel) return null;
  if (vm.painel === 'mensagem') return <DadosDaMensagem vm={vm} c={vm.aberta} />;
  if (vm.painel === 'protocolos') return <ProtocolosDaConversa vm={vm} c={vm.aberta} />;
  return vm.painel === 'pesquisa' ? <PesquisaNaConversa vm={vm} c={vm.aberta} /> : <DadosDoContato key={vm.aberta.id} vm={vm} c={vm.aberta} />;
}

function Escrever({ vm, criar }: { vm: VmDosClientes; criar: (c: CriarNoZap) => void }) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const texto = useTextoDoCampo(vm.campo);
  const [emojis, setEmojis] = useState(false);
  const som = useGravador(vm.mandarDireto, vm.setErro);
  const foco = (vm.aberta?.id || '') + (vm.sobre?.titulo || '');
  // as respostas rápidas (18/12/2026): o "/termo" no cursor abre a lista em cima do campo; o cursor volta depois da troca
  const [cursor, setCursor] = useState(0), [escolhida, setEscolhida] = useState(0), [fechadaEm, setFechadaEm] = useState('');
  const cursorDepois = useRef<number | null>(null);
  const ativo = termoAtivo(texto, cursor);
  const chaveDoTermo = ativo ? ativo.inicio + '|' + ativo.termo : '';
  const opcoes = ativo ? filtrarRespostas(vm.rapidas, ativo.termo) : [];
  // sem nenhuma cadastrada a lista avisa; cadastradas mas sem casar, não atrapalha: o Enter envia como sempre
  const listaAberta = !!ativo && chaveDoTermo !== fechadaEm && (!vm.rapidas.length || opcoes.length > 0);
  const marcada = Math.min(escolhida, Math.max(0, opcoes.length - 1));
  const listaRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setEscolhida(0); }, [chaveDoTermo]);
  // a lista fechada com Esc reabre quando o termo some ou a conversa muda
  useEffect(() => { if (!ativo) setFechadaEm(''); }, [ativo]);
  useEffect(() => { setFechadaEm(''); }, [vm.aberta?.id]);
  useEffect(() => { listaRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [marcada, listaAberta]);
  // o texto mudou: se foi a troca de uma resposta, o cursor vai para o fim dela; se veio de fora (emoji, rascunho, editar), o cursor é lido do campo
  useLayoutEffect(() => { const c = cursorDepois.current; cursorDepois.current = null; if (!campo.current) return; if (c !== null) campo.current.setSelectionRange(c, c); setCursor(c ?? campo.current.selectionStart); }, [texto]);
  const porNoCampo = (novo: { texto: string; cursor: number }) => {
    if (novo.texto === texto) { campo.current?.setSelectionRange(novo.cursor, novo.cursor); setCursor(novo.cursor); } else { cursorDepois.current = novo.cursor; vm.setTexto(novo.texto); }
    campo.current?.focus();
  };
  const usarResposta = (i: number) => {
    const r = opcoes[i];
    if (!r || !ativo) return;
    porNoCampo(aplicarResposta(texto,ativo, r, vm.contextoDaResposta));
  };
  const abrirRespostas = () => {
    porNoCampo(porBarra(texto, campo.current?.selectionStart ?? texto.length));
  };
  // 19/12/2026: com a foto em tela cheia o campo não pega o foco (o Enter mandaria o rascunho sem a pessoa ver); pega ao fechá-la
  const comFoto = !!vm.visor;
  useEffect(() => { if (!comFoto) campo.current?.focus(); }, [foco, comFoto]);
  // os atalhos da caixa de escrever, como no WhatsApp: Ctrl+Alt+E os emojis, Alt+A o clipe, Esc fecha os emojis
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.getModifierState('AltGraph')) return;
      if (e.ctrlKey && e.altKey && !e.shiftKey && e.code === 'KeyE') { e.preventDefault(); setEmojis(x => !x); }
      // 19/12/2026: o Esc fecha os emojis (o atalho da conversa e a janela sabem que eles estavam abertos)
      else if (e.key === 'Escape') setEmojis(false);
      else if (e.altKey && !e.ctrlKey && !e.shiftKey && e.code === 'KeyA') { e.preventDefault(); campo.current?.closest('.zap')?.querySelector<HTMLButtonElement>('.zap-pe .zap-menu > button')?.click(); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);
  if (vm.selecao) {
    return (
      <div className="zap-envio"><BotaoDoZap icone="fechar" rotulo="Cancelar" onClick={vm.largarSelecao} /><span className="zap-gravando">{vm.selecao.length} {vm.selecao.length === 1 ? 'selecionada' : 'selecionadas'}</span>
        {vm.selecao.length > 0 && <><BotaoDoZap icone="copiar" rotulo="Copiar" onClick={vm.copiarSelecao} /><BotaoDoZap icone="estrela" rotulo="Favoritar" onClick={vm.estrelarSelecao} /><BotaoDoZap icone="encaminhar" rotulo="Encaminhar" onClick={vm.encaminharSelecao} /></>}</div>
    );
  }
  if (som.gravando) {
    return (
      <div className="zap-envio"><BotaoDoZap icone="lixeira" rotulo="Cancelar o áudio" onClick={som.cancelar} /><span className="zap-gravando perigo" role="status">Gravando {som.tempo}{/* 19/12/2026: perto dos 5 MB (uns 5 minutos) */}{parseInt(som.tempo, 10) >= 4 ? ' · termine logo: passa de 5 MB perto dos 5 min' : ''}</span>
        <BotaoDoZap icone="enviar" rotulo="Enviar o áudio" classe="verde" onClick={som.mandar} /></div>
    );
  }
  return (
    <>
      {/* 19/12/2026: o emoji entra onde está o cursor (antes ia sempre para o fim) */}
      {emojis && <Emojis por={e => { const c = campo.current, i = c?.selectionStart ?? texto.length, f = c?.selectionEnd ?? i; porNoCampo({ texto: texto.slice(0, i) + e + texto.slice(f), cursor: i + e.length }); }} />}
      {listaAberta && (
        <div ref={listaRef} className="zap-rapidas" role="listbox" aria-label="Respostas rápidas">
          {!opcoes.length && <p className="zap-dica">Nenhuma resposta rápida: cadastre em Configurações.</p>}
          {opcoes.map((r, i) => (
            <button key={r.atalho} type="button" role="option" aria-selected={i === marcada} className="zap-menu-item" onMouseDown={e => e.preventDefault()} onClick={() => usarResposta(i)}><b>/{r.atalho}</b><span>{r.texto}</span></button>
          ))}
        </div>
      )}
      {vm.sobre && <div className="zap-anexo"><span className="zap-cita"><b>{vm.sobre.titulo}</b>{vm.sobre.texto}</span><BotaoDoZap icone="fechar" rotulo="Cancelar" onClick={vm.largar} /></div>}
      <form className="zap-envio" onSubmit={e => { e.preventDefault(); setEmojis(false); vm.enviar(); }}>
        <BotaoAnexar vm={vm} criar={criar} rapidas={abrirRespostas} />
        <BotaoDoZap icone="sorriso" rotulo="Emojis" onClick={() => setEmojis(x => !x)} />
        <textarea ref={campo} rows={1} placeholder="Digite uma mensagem" aria-label="Digite uma mensagem" maxLength={MAX_DO_CAMPO} value={texto} onChange={e => { vm.setTexto(e.target.value); setCursor(e.target.selectionStart); }} onSelect={e => setCursor(e.currentTarget.selectionStart)}
          onPaste={e => { const f = Array.from(e.clipboardData.files); if (f.length && !e.clipboardData.getData('text/plain').trim()) { e.preventDefault(); vm.anexar(f); } }}
          onKeyDown={e => {
            if (listaAberta && opcoes.length && !e.nativeEvent.isComposing) {
              const passo = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' && !e.ctrlKey ? -1 : 0;
              if (passo) { e.preventDefault(); setEscolhida((marcada + passo + opcoes.length) % opcoes.length); return; }
              if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) { e.preventDefault(); usarResposta(marcada); return; }
            }
            if (listaAberta && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFechadaEm(chaveDoTermo); return; }
            if (e.key === 'ArrowUp' && e.ctrlKey && !texto) { e.preventDefault(); vm.editarUltima(); return; } if (e.key === 'Enter' && vm.prefs.enter && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); setEmojis(false); vm.enviar(); } }} />
        {/* 19/12/2026: o contador só aparece perto do limite de 3000 letras (o campo corta o que passa) */}
        {texto.length > 2500 && <small>{texto.length}/{MAX_DO_CAMPO}</small>}
        {vm.podeEnviar(texto) ? <button type="submit" className="zap-botao verde" title="Enviar" aria-label="Enviar"><IconeDoZap nome="enviar" /></button>
          : som.pode && !vm.aberta?.saindo && <BotaoDoZap icone="microfone" rotulo="Gravar áudio" onClick={som.comecar} />}
      </form>
    </>
  );
}

/** o menu da conversa, nos três pontinhos e no botão direito */
function ItensDaConversa({ vm, c, fazer }: { vm: VmDosClientes; c: Aberta; fazer: Fazer }) {
  return (
    <>
      <ItemDoMenu icone="info" onClick={fazer(() => vm.setPainel('dados'))}>{c.grupo ? 'Dados do grupo' : 'Dados do contato'}</ItemDoMenu>
      <ItemDoMenu icone="lupa" onClick={fazer(() => vm.setPainel('pesquisa'))}>Pesquisar</ItemDoMenu>
      {!c.grupo && <ItemDoMenu icone="documento" onClick={fazer(() => vm.setPainel('protocolos'))}>Protocolos e notas</ItemDoMenu>}
      <ItemDoMenu icone="selecionar" onClick={fazer(vm.selecionar)}>Selecionar mensagens</ItemDoMenu>
      <ItemDoMenu icone={c.silenciada ? 'sino' : 'mudo'} onClick={fazer(vm.silenciar)}>{c.silenciada ? 'Ativar notificações' : 'Silenciar notificações'}</ItemDoMenu>
      <ItemDoMenu icone="fixar" onClick={fazer(vm.fixar)}>{c.fixada ? 'Desafixar conversa' : 'Fixar conversa'}</ItemDoMenu>
      <ItemDoMenu icone="arquivar" onClick={fazer(vm.arquivar)}>{c.arquivada ? 'Desarquivar conversa' : 'Arquivar conversa'}</ItemDoMenu>
      <ItemDoMenu icone="coracao" onClick={fazer(vm.favoritar)}>{c.favorita ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}</ItemDoMenu>
      <ItemDoMenu icone="baixar" onClick={fazer(vm.exportar)}>Baixar conversa</ItemDoMenu>
      <ItemDoMenu icone="sair" onClick={fazer(vm.voltar)}>Fechar conversa</ItemDoMenu>
      {!c.grupo && !c.nova && <><hr />
        {c.registrada ? <ItemDoMenu icone="ia" onClick={fazer(vm.passarParaAIa)}>Passar para a IA</ItemDoMenu> : <ItemDoMenu icone="novoContato" onClick={fazer(vm.abrirContato)}>Registrar contato</ItemDoMenu>}
        {c.espera && <ItemDoMenu icone="tique" onClick={fazer(vm.dispensar)}>Não precisa responder</ItemDoMenu>}</>}
      {vm.podeExcluir && !c.nova && <><hr /><ItemDoMenu icone="lixeira" onClick={fazer(vm.excluir)}>Excluir conversa</ItemDoMenu></>}
    </>
  );
}

export function ConversaDoZap({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  const papel = useRef<HTMLDivElement>(null);
  const [criando, setCriando] = useState<CriarNoZap>('');
  // a janela do protocolo (10/12/2026): transferir ou encerrar
  const [janela, setJanela] = useState<JanelaDoAtendimento>('');
  const fecharCriar = useCallback(() => setCriando(''), []);
  const [menu, setMenu] = useState<Ponto | null>(null);
  const fecharMenu = useCallback(() => setMenu(null), []);
  const comPrevia = vm.anexos.length > 0;
  const fixadas = c.mensagens.filter(m => m.fixada && m.wid);
  // as últimas fotos da conversa aberta carregam sozinhas, como no WhatsApp (6, uma vez cada)
  const pedidas = useRef(new Set<string>());
  // 19/12/2026: as 6 últimas fotos da conversa (buscadas ou não); antes o corte vinha depois do filtro e a busca descia em cascata
  const carregar = c.mensagens.flatMap(m => (m.arquivo && (m.arquivo.tipo === 'image' || m.arquivo.tipo === 'sticker') && !m.arquivo.id.startsWith('antiga|') ? [m.arquivo] : [])).slice(-6)
    .filter(a => !a.url && !a.buscando && !a.erro);
  const chaveDasFotos = carregar.map(a => a.id).join(',');
  useEffect(() => {
    // 18/12/2026: quem já foi buscado (ou deu erro) sai de "pedidas"; se o link vencer, volta a ser buscado
    for (const id of [...pedidas.current]) if (!carregar.some(a => a.id === id)) pedidas.current.delete(id);
    for (const a of carregar) if (!pedidas.current.has(a.id)) { pedidas.current.add(a.id); vm.ver(a); }
  }, [chaveDasFotos]); // eslint-disable-line react-hooks/exhaustive-deps
  // veio da Mídia de todas as conversas: rola até a mensagem e pisca
  const { destaque, limparDestaque } = vm;
  useEffect(() => { if (!destaque) return; const t = setTimeout(() => { irAte(destaque); limparDestaque(); }, 350); return () => clearTimeout(t); }, [destaque, limparDestaque]);
  // longe do fim, o botãozinho que desce, como no WhatsApp
  const [longe, setLonge] = useState(false);
  const descer = () => papel.current?.scrollTo({ top: papel.current.scrollHeight, behavior: 'smooth' });
  // 19/12/2026: o dia fica fixo no topo ao rolar; a faixa das não lidas guarda a conta de quando a conversa abriu
  const [fixo, setFixo] = useState({ id: '', dia: '' });
  // o id da primeira não lida fica fixo desde o primeiro desenho com mensagens (as que chegam depois não mexem na faixa)
  const clientes = c.mensagens.filter(m => !m.minha);
  const daFaixa = (n: number) => (n > 0 && n <= clientes.length ? clientes[clientes.length - n].id : '');
  const [aoAbrir, setAoAbrir] = useState({ id: c.id, n: c.naoLidasAoChegar, primeira: daFaixa(c.naoLidasAoChegar), visto: c.mensagens.length > 0 });
  if (aoAbrir.id !== c.id) {
    setAoAbrir({ id: c.id, n: c.naoLidasAoChegar, primeira: daFaixa(c.naoLidasAoChegar), visto: c.mensagens.length > 0 });
    // a caixa aberta (encerrar, transferir, enquete...) era da outra conversa: confirmada aqui, agia no cliente errado
    setJanela(''); setCriando(''); setMenu(null);
  } else if (!aoAbrir.visto && c.mensagens.length) setAoAbrir({ ...aoAbrir, primeira: daFaixa(aoAbrir.n), visto: true });
  const primeiraNaoLida = aoAbrir.id === c.id ? aoAbrir.primeira : '';
  const rolou = (p: HTMLDivElement) => {
    setLonge(p.scrollHeight - p.scrollTop - p.clientHeight > 160);
    const acima = Array.from(p.querySelectorAll<HTMLElement>('.zap-linha[data-dia]')).filter(l => l.offsetTop <= p.scrollTop + 8).pop();
    setFixo({ id: c.id, dia: p.scrollTop > 40 && acima?.dataset.dia || '' });
  };
  const ultima = useRef(''), longeRef = useRef(false);
  longeRef.current = longe;
  // 18/12/2026: mensagem nova só puxa para o fim quem já estava perto do fim (ou na troca de conversa e no que a própria pessoa manda)
  useEffect(() => { const p = papel.current; if (p && (ultima.current !== c.id || !longeRef.current || c.saindo)) p.scrollTo({ top: p.scrollHeight, behavior: ultima.current === c.id ? 'smooth' : 'instant' }); ultima.current = p ? c.id : ''; }, [comPrevia, vm.encaminhando, c.id, c.mensagens.length, c.saindo, vm.iaEscrevendo]);
  if (vm.encaminhando) {
    return (<><header className="zap-topo"><BotaoDoZap icone="voltar" rotulo="Voltar" onClick={() => vm.encaminhar('')} /><span className="zap-painel-titulo">Encaminhar para</span></header>
      <ListaDeConversas vm={vm} escolher={vm.encaminharPara} /></>);
  }
  if (comPrevia) return <PreviaDosAnexos vm={vm} />;
  return (
    <>
      <header className="zap-topo">
        <BotaoDoZap icone="voltar" rotulo="Voltar às conversas" classe="zap-so-estreito" onClick={vm.voltar} />
        <button type="button" className="zap-topo-contato" title={c.grupo ? 'Dados do grupo' : 'Dados do contato'} onClick={() => vm.setPainel('dados')}>
          <FotoDoCliente foto={c.foto} grupo={c.grupo} />
          <span><b><ComEmojis texto={c.empresa} /></b><small>{c.detalhe}</small></span>
        </button>
        {/* sem protocolo aberto, o Passar para a IA fica aqui; com ele, na faixa do protocolo (21/12/2026) */}
        {!c.atendimento && podeIa(c) && <BotaoDoZap icone="ia" rotulo="Passar para a IA" onClick={vm.passarParaAIa} />}
        {vm.reiniciarTeste && <BotaoDoZap icone="reiniciar" rotulo={vm.reiniciando ? 'Reiniciando…' : 'Reiniciar o teste (apaga esta conversa)'} onClick={vm.reiniciarTeste} />}
        <BotaoDoZap icone="lupa" rotulo="Pesquisar" onClick={() => vm.setPainel('pesquisa')} />
        <MenuDoZap classe="zap-botao" rotulo="Mais opções" icone="pontos" direita>{fazer => (<>
          <ItensDaConversa vm={vm} c={c} fazer={fazer} />
          {c.atendimento && <><hr />
            <ItemDoMenu icone="encaminhar" onClick={fazer(() => setJanela('transferir'))}>Transferir atendimento</ItemDoMenu>
            <ItemDoMenu icone="tique" onClick={fazer(() => setJanela('encerrar'))}>Encerrar atendimento</ItemDoMenu></>}
          {/* 22/12/2026, o dono: "coloca a opção de redirecionar sem protocolo" */}
          {!c.atendimento && !c.nova && <><hr /><ItemDoMenu icone="encaminhar" onClick={fazer(() => setJanela('redirecionar'))}>Redirecionar conversa (sem protocolo)</ItemDoMenu></>}
          {!c.grupo && !c.nova && <><hr /><ItemDoMenu icone="relogio" onClick={fazer(() => setJanela('frequente'))}>{c.frequente ? 'Atendimento frequente: desligar' : 'Atendimento frequente (sem protocolo)'}</ItemDoMenu></>}
        </>)}</MenuDoZap>
      </header>
      <FaixaDoProtocolo c={c} vm={vm} abrir={setJanela} />
      <NotaDePassagem c={c} vm={vm} />
      <PedidoDoCliente c={c} />
      {fixadas.length > 0 && (
        <div className="zap-fixada">
          <button type="button" className="zap-fixada-ir" onClick={() => irAte(fixadas[fixadas.length - 1].ancora)}><IconeDoZap nome="fixar" /><span><ComEmojis texto={fixadas[fixadas.length - 1].arquivo?.nome || fixadas[fixadas.length - 1].texto} /></span>{fixadas.length > 1 && <small>+{fixadas.length - 1}</small>}</button>
          <BotaoDoZap icone="fechar" rotulo="Desafixar" onClick={() => vm.fixarMensagem(fixadas[fixadas.length - 1].wid, false)} />
        </div>
      )}
      <div className="zap-papel-caixa" onContextMenu={e => { if (!(e.target as Element).closest('.zap-menu')) { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); } }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); vm.anexar(Array.from(e.dataTransfer.files)); }}>
        <div key={c.id} className="zap-papel" ref={papel} aria-live="polite" onScroll={e => rolou(e.currentTarget)}>
          {c.nova && !c.saindo && <span className="zap-dia">Escreva a primeira mensagem. Ela sai pelo número do escritório.</span>}
          {c.mensagens.map(m => m.id === primeiraNaoLida ? <Fragment key={m.id}><span className="zap-dia">{aoAbrir.n === 1 ? '1 mensagem não lida' : aoAbrir.n + ' mensagens não lidas'}</span><Bolha m={m} vm={vm} /></Fragment> : <Bolha key={m.id} m={m} vm={vm} />)}
          {c.avisosNoFim.map(t => <span key={t} className="zap-dia" role="note">{t}</span>)}
          {vm.iaEscrevendo && <div className="zap-linha primeira chegou"><div className="zap-bolha minha"><b className="zap-quem">IA</b><span className="zap-escrevendo"><i /><i /><i /><span className="sr-only">escrevendo…</span></span></div></div>}
          {c.saindo && <div className="zap-linha primeira chegou"><div className="zap-bolha minha saindo">{c.saindo}<span className="zap-hora"><IconeDoZap nome="relogio" /></span></div></div>}
        </div>
        {fixo.id === c.id && fixo.dia && <span className="zap-dia zap-dia-fixo">{fixo.dia}</span>}
        {longe && <BotaoDoZap icone="seta" rotulo="Ir para o fim" classe="zap-descer" onClick={descer} />}
      </div>
      {vm.erro && <p className="zap-erro" role="alert">{vm.erro}</p>}
      <div className="zap-pe"><Escrever key={c.id} vm={vm} criar={setCriando} /></div>
      {menu && <MenuNoPonteiro ponto={menu} fechar={fecharMenu}>{fazer => <ItensDaConversa vm={vm} c={c} fazer={fazer} />}</MenuNoPonteiro>}
      {vm.visor && <VisorDoZap vm={vm} c={c} />}
      {criando && <CaixaDeCriar key={c.id} qual={criando} vm={vm} fechar={fecharCriar} />}
      {janela && <JanelaDoAtendimento key={c.id} qual={janela} vm={vm} c={c} fechar={() => setJanela('')} />}
    </>
  );
}
