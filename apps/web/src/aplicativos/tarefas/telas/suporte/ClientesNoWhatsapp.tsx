// A aba WhatsApp do balão do canto e as peças do módulo WhatsApp (08/12/2026, "esse chatzinho", "deixa mais whatsapp das
// ideias" e "procura todas as funcoes que tem no whatsapp"): a lista das conversas e a conversa, com a cara do WhatsApp. Cada
// mensagem tem o ⌄ com reagir, responder, copiar, encaminhar, editar e apagar. Enter envia e Shift+Enter pula a linha; o
// arquivo também entra colado. E o aviso da mensagem nova, em cima do botão.
import { BotaoFechar, Esqueleto, Icone, LogoWhatsApp, type NomeIcone } from '@nads/ui';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useGravador } from './gravador';
import { REACOES, type VmDosClientes } from './useClientesNoWhatsapp';

type Aberta = NonNullable<VmDosClientes['aberta']>;
type Mensagem = Aberta['mensagens'][number];
type Arquivo = NonNullable<Mensagem['arquivo']>;
const ABRIR: Record<Arquivo['tipo'], string> = { document: '', image: 'Ver foto', audio: 'Ouvir', video: 'Ver vídeo', sticker: 'Ver figurinha' };
const EMOJIS = '😀 😂 😊 😉 😍 🤔 😅 😎 😢 😡 👍 👎 👏 🙏 🤝 💪 👋 👌 ✌️ ❤️ 💚 ✅ ❌ ⚠️ ❗ ❓ ⭐ 🎉 🔥 💰 💵 🧾 📄 📎 📅 ⏰ 📌 📍 📞 📱 💻 🏦 🏢 🚚 ☕ 🎂 🌞 🌙'.split(' ');

export function AvisoDoCliente({ vm, abrir }: { vm: VmDosClientes; abrir: (id: string) => void }) {
  const a = vm.aviso;
  if (!a) return null;
  return (
    <div className="card suporte-aviso" role="status">
      <button type="button" className="suporte-aviso-abrir" onClick={() => abrir(a.id)}>
        <span className="suporte-aviso-quem"><LogoWhatsApp />{a.empresa}</span>
        <span className="suporte-aviso-texto">{a.texto}</span>
      </button>
      <BotaoFechar onClick={vm.fecharAviso} />
    </div>
  );
}

/** a foto do perfil no WhatsApp; sem ela, a silhueta cinza de lá */
export function FotoDoCliente({ foto, grupo }: { foto: string; grupo?: boolean }) {
  return <span className="zap-foto" aria-hidden="true">{foto ? <img src={foto} alt="" /> : <Icone nome={grupo ? 'equipe' : 'usuario'} />}</span>;
}

/** busca: só as que têm o texto no nome, no código ou no número; escolher: para quem encaminhar */
export function ListaDeConversas({ vm, busca = '', escolher }: { vm: VmDosClientes; busca?: string; escolher?: (id: string) => void }) {
  if (vm.carregando) return <Esqueleto linhas={4} />;
  const q = busca.trim().toLowerCase();
  const lista = q ? vm.lista.filter(c => c.procura.includes(q)) : vm.lista;
  return (
    <div className="zap-lista">
      {vm.erro && !vm.aberta && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {!lista.length && <p className="zap-vazio">{q || vm.filtro !== 'todas' ? 'Nenhuma conversa aqui.' : 'Nenhuma conversa ainda. Quando alguém escrever, ela aparece aqui.'}</p>}
      {lista.map(c => (
        <button key={c.id} type="button" aria-current={!escolher && vm.aberta?.id === c.id ? 'true' : undefined} className={'zap-item' + (c.espera || c.naoLidas ? ' espera' : '')} onClick={() => (escolher || vm.abrir)(c.id)}>
          <FotoDoCliente foto={c.foto} grupo={c.grupo} />
          <span className="zap-item-nome">{c.empresa}</span>
          <span className="zap-item-hora">{c.fixada && '📌 '}{c.quando}</span>
          <span className="zap-item-texto">{c.texto}</span>
          {(c.espera || c.naoLidas > 0) && <span className="zap-item-novo" title={c.espera ? 'Esperando resposta' : 'Não lidas'}>{c.naoLidas || ''}</span>}
        </button>
      ))}
      {vm.temMais && !q && !escolher && <button type="button" className="zap-mais" onClick={vm.verMais}>Ver conversas mais antigas</button>}
    </div>
  );
}

/** o arquivo da mensagem, mandado ou recebido: abrir ali mesmo (foto, áudio e vídeo) e baixar */
function ArquivoDaMensagem({ a, vm }: { a: Arquivo; vm: VmDosClientes }) {
  return (
    <span className="zap-arquivo">
      {a.url && (a.tipo === 'image' || a.tipo === 'sticker') && <img src={a.url} alt={a.nome} />}
      {a.url && a.tipo === 'audio' && <audio src={a.url} controls />}
      {a.url && a.tipo === 'video' && <video src={a.url} controls />}
      <span className="zap-arquivo-botoes">
        {ABRIR[a.tipo] && !a.url && <button type="button" className="zap-dispensar" disabled={a.buscando} onClick={() => vm.ver(a)}>{ABRIR[a.tipo]}</button>}
        <button type="button" className="zap-dispensar" disabled={a.buscando} title={'Baixar ' + a.nome} onClick={() => vm.baixar(a)}><Icone nome="download" />{a.buscando ? 'Buscando…' : 'Baixar'}</button>
      </span>
      {a.erro && <span className="zap-arquivo-erro" role="alert">{a.erro}</span>}
    </span>
  );
}

/** o texto com os links clicáveis */
function TextoComLinks({ texto }: { texto: string }) {
  return <>{texto.split(/(https?:\/\/[^\s]+)/).map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a> : p))}</>;
}

/** O menu que abre embaixo do botão (ou em cima, se não couber), como no WhatsApp; fecha fora dele e no Esc. */
function MenuDoZap({ classe, rotulo, icone, direita, children }: { classe: string; rotulo: string; icone: ReactNode; direita?: boolean; children: (fazer: (f: () => void) => () => void) => ReactNode }) {
  const [aberto, setAberto] = useState<'' | 'baixo' | 'cima'>('');
  const lugar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!lugar.current?.contains(e.target as Node)) setAberto(''); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(''); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const abrir = () => {
    const b = lugar.current?.getBoundingClientRect(), area = lugar.current?.closest('.zap')?.getBoundingClientRect();
    setAberto(aberto ? '' : b && area && b.bottom > area.top + area.height * 0.55 ? 'cima' : 'baixo');
  };
  return (
    <span ref={lugar} className={'zap-menu' + (aberto ? ' aberto' : '')}>
      <button type="button" className={classe} aria-haspopup="menu" aria-expanded={!!aberto} title={rotulo} aria-label={rotulo} onClick={abrir}>{icone}</button>
      {aberto && <span className={'zap-menu-caixa ' + aberto + (direita ? ' direita' : '')} role="menu">{children(g => () => { setAberto(''); g(); })}</span>}
    </span>
  );
}
function ItemDoMenu({ icone, perigo, onClick, children }: { icone?: NomeIcone; perigo?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" role="menuitem" className={'zap-menu-item' + (perigo ? ' zap-perigo' : '')} onClick={onClick}>{icone && <Icone nome={icone} />}{children}</button>;
}

function Bolha({ m, vm }: { m: Mensagem; vm: VmDosClientes }) {
  return (
    <div className="zap-linha">
      {m.dia && <span className="zap-dia">{m.dia}</span>}
      <div className={'zap-bolha' + (m.minha ? ' minha' : '') + (m.apagada ? ' apagada' : '')}>
        {m.wid && !m.apagada && (
          <MenuDoZap classe="zap-seta" rotulo="Opções da mensagem" icone={<Icone nome="chevronDown" />} direita={m.minha}>{fazer => (<>
            <span className="zap-opcoes-reacoes">{REACOES.map(e => <button key={e} type="button" aria-label={'Reagir com ' + e} onClick={fazer(() => vm.reagir(m.wid, e))}>{e}</button>)}</span>
            <ItemDoMenu icone="seta" onClick={fazer(() => vm.citar(m.wid))}>Responder</ItemDoMenu>
            <ItemDoMenu icone="copiar" onClick={fazer(() => vm.copiar(m.texto))}>Copiar</ItemDoMenu>
            <ItemDoMenu icone="aviao" onClick={fazer(() => vm.encaminhar(m.wid))}>Encaminhar</ItemDoMenu>
            {m.arquivo && <ItemDoMenu icone="download" onClick={fazer(() => { if (m.arquivo) vm.baixar(m.arquivo); })}>Baixar</ItemDoMenu>}
            {m.podeEditar && <ItemDoMenu icone="lapis" onClick={fazer(() => vm.editar(m.wid, m.texto))}>Editar</ItemDoMenu>}
            {m.minha && <ItemDoMenu icone="lixeira" perigo onClick={fazer(() => vm.apagar(m.wid))}>Apagar</ItemDoMenu>}
          </>)}</MenuDoZap>
        )}
        {m.quem && <b className="zap-quem">{m.quem}</b>}
        {m.cita && <span className="zap-cita">{m.cita.quem && <b>{m.cita.quem}</b>}{m.cita.texto}</span>}
        <TextoComLinks texto={m.texto} />{m.arquivo && <ArquivoDaMensagem a={m.arquivo} vm={vm} />}
        <span className={'zap-hora' + (m.tique === 'lida' ? ' lida' : '')} title={m.minha ? (m.tique === 'lida' ? 'Lida' : m.tique === 'entregue' ? 'Entregue' : 'Enviada') : undefined}>
          {m.editada && 'editada '}{m.hora}{m.minha && !m.apagada && <><Icone nome="check" />{m.tique && <Icone nome="check" />}</>}
        </span>
      </div>
      {m.reacoes && <span className={'zap-reacoes' + (m.minha ? ' minha' : '')}>{m.reacoes}</span>}
    </div>
  );
}

/** registrar o contato, como os dados do contato no WhatsApp: a foto, o nome e o número em cima; os campos em cartões */
export function FormDoContato({ vm }: { vm: VmDosClientes }) {
  const id = useId();
  const c = vm.contato;
  if (!c) return null;
  const titulo = c.nome.trim() || c.empresas[0]?.nome || (c.fixo ? 'Sem nome' : 'Novo contato');
  return (
    <form className="zap-contato" onSubmit={e => { e.preventDefault(); vm.salvarContato(); }}>
      <header className="zap-topo"><button type="button" className="zap-voltar zap-fica" title="Voltar" aria-label="Voltar" onClick={vm.fecharContato}><Icone nome="chevronLeft" /></button><b>{c.fixo ? 'Dados do contato' : 'Novo contato'}</b></header>
      <div className="zap-contato-corpo">
        <div className="zap-contato-quem">
          <FotoDoCliente foto={c.fixo ? vm.aberta?.foto || '' : ''} />
          <b>{titulo}</b>
          <span>{c.formatado || 'Número com o DDD'}</span>
        </div>
        <div className="zap-contato-cartao">
          <label htmlFor={id + 'n'} className="zap-campo"><Icone nome="usuario" /><span><small>Nome</small>
            <input id={id + 'n'} type="text" autoFocus maxLength={80} placeholder="Como você quer chamar" value={c.nome} onChange={e => vm.mudarContato({ nome: e.target.value })} /></span></label>
          <label htmlFor={id + 't'} className="zap-campo"><LogoWhatsApp /><span><small>WhatsApp</small>
            <input id={id + 't'} type="tel" autoComplete="off" disabled={c.fixo} placeholder="(38) 9 0000-0000" value={c.fixo ? c.formatado : c.numero} onChange={e => vm.mudarContato({ numero: e.target.value })} /></span></label>
        </div>
        <div className="zap-contato-cartao">
          {c.empresas.map(x => (
            <div key={x.codigo} className="zap-campo"><Icone nome="briefcase" /><span><small>Empresa · {x.codigo}</small><b>{x.nome}</b></span>
              <button type="button" className="zap-voltar" title={'Tirar ' + x.nome} aria-label={'Tirar ' + x.nome} onClick={() => vm.mudarContato({ empresas: c.empresas.filter(y => y.codigo !== x.codigo) })}><Icone nome="x" /></button></div>
          ))}
          <label htmlFor={id + 'e'} className="zap-campo"><Icone nome="plus" /><span><small>{c.empresas.length ? 'Outra empresa do mesmo número' : 'Empresa (se for cliente)'}</small>
            <input id={id + 'e'} type="text" autoComplete="off" placeholder="Buscar pelo nome ou código" value={c.busca} onChange={e => vm.mudarContato({ busca: e.target.value })} /></span></label>
          {c.achadas.map(e => <button key={e.codigo} type="button" className="zap-contato-opcao" onClick={() => vm.mudarContato({ empresas: [...c.empresas, e], busca: '' })}><span>{e.nome}</span><small>{e.codigo}</small></button>)}
        </div>
        {c.empresas.length > 0 && <p className="zap-contato-aviso"><Icone nome="alert" />{c.empresas.length > 1 ? 'O autoatendimento pergunta de qual empresa é e pode mandar os documentos dela para este número.' : 'O autoatendimento pode mandar os documentos desta empresa para este número.'}</p>}
        {c.erro && <p className="zap-arquivo-erro" role="alert">{c.erro}</p>}
        <button type="submit" className="zap-nova zap-contato-salvar" disabled={c.gravando}><Icone nome="check" />{c.gravando ? 'Salvando…' : 'Salvar contato'}</button>
      </div>
    </form>
  );
}

function Escrever({ vm }: { vm: VmDosClientes }) {
  const idArquivo = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const [emojis, setEmojis] = useState(false);
  const som = useGravador(vm.mandarAudio, vm.setErro);
  const foco = (vm.aberta?.id || '') + (vm.sobre?.titulo || '');
  useEffect(() => { campo.current?.focus(); }, [foco]);
  if (som.gravando) {
    return (
      <div className="zap-envio"><button type="button" className="zap-clipe" title="Cancelar o áudio" aria-label="Cancelar o áudio" onClick={som.cancelar}><Icone nome="lixeira" /></button>
        <span className="zap-gravando" role="status">Gravando {som.tempo}</span>
        <button type="button" className="zap-enviar" title="Enviar o áudio" aria-label="Enviar o áudio" onClick={som.mandar}><Icone nome="aviao" /></button></div>
    );
  }
  return (
    <>
      {vm.sobre && <div className="zap-anexo"><span className="zap-cita"><b>{vm.sobre.titulo}</b>{vm.sobre.texto}</span><BotaoFechar onClick={vm.largar} /></div>}
      {vm.anexos.map((n, i) => <div key={n + i} className="zap-anexo"><Icone nome="clipe" /><span>{n}</span><BotaoFechar onClick={() => vm.tirarAnexo(i)} /></div>)}
      {emojis && <div className="zap-emojis">{EMOJIS.map(e => <button key={e} type="button" aria-label={'Emoji ' + e} onClick={() => { vm.setTexto(vm.texto + e); campo.current?.focus(); }}>{e}</button>)}</div>}
      <form className="zap-envio" onSubmit={e => { e.preventDefault(); setEmojis(false); vm.enviar(); }}>
        <button type="button" className="zap-clipe" aria-expanded={emojis} title="Emoji" aria-label="Emoji" onClick={() => setEmojis(x => !x)}>😊</button>
        <label htmlFor={idArquivo} className="zap-clipe" title="Mandar arquivos (PDF, foto, áudio, Word ou Excel)"><Icone nome="clipe" /><span className="sr-only">Mandar arquivos</span></label>
        <input id={idArquivo} type="file" multiple accept={vm.aceita} className="sr-only" onChange={e => { vm.anexar(Array.from(e.target.files || [])); e.target.value = ''; }} />
        <textarea ref={campo} rows={1} placeholder="Mensagem" aria-label="Mensagem" maxLength={3000} value={vm.texto} onChange={e => vm.setTexto(e.target.value)}
          onPaste={e => { const f = Array.from(e.clipboardData.files); if (f.length && !e.clipboardData.getData('text/plain').trim()) { e.preventDefault(); vm.anexar(f); } }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); setEmojis(false); vm.enviar(); } }} />
        {vm.podeEnviar || !som.pode
          ? <button type="submit" className="zap-enviar" disabled={!vm.podeEnviar} title="Enviar" aria-label="Enviar"><Icone nome="aviao" /></button>
          : <button type="button" className="zap-enviar" disabled={!!vm.aberta?.saindo} title="Gravar áudio" aria-label="Gravar áudio" onClick={som.comecar}>🎤</button>}
      </form>
    </>
  );
}

export function ConversaDoZap({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  const papel = useRef<HTMLDivElement>(null);
  const buscando = vm.buscaNaConversa !== null;
  // longe do fim, o botãozinho que desce, como no WhatsApp
  const [longe, setLonge] = useState(false);
  const descer = () => papel.current?.scrollTo({ top: papel.current.scrollHeight, behavior: 'smooth' });
  useEffect(() => { const p = papel.current; if (p) p.scrollTop = p.scrollHeight; }, [c.id, c.mensagens.length, c.saindo, vm.iaEscrevendo]);
  if (vm.encaminhando) {
    return (<><header className="zap-topo"><button type="button" className="zap-voltar zap-fica" title="Voltar" aria-label="Voltar" onClick={() => vm.encaminhar('')}><Icone nome="chevronLeft" /></button><b>Encaminhar para</b></header>
      <ListaDeConversas vm={vm} escolher={vm.encaminharPara} /></>);
  }
  return (
    <>
      <header className="zap-topo">
        <button type="button" className="zap-voltar" title="Voltar às conversas" aria-label="Voltar às conversas" onClick={vm.voltar}><Icone nome="chevronLeft" /></button>
        <button type="button" className="zap-topo-contato" disabled={c.grupo} title={c.grupo ? undefined : 'Ver o contato'} onClick={vm.abrirContato}>
          <FotoDoCliente foto={c.foto} grupo={c.grupo} />
          <span className="zap-topo-nome"><b>{c.empresa}</b><span>{c.detalhe}</span></span>
        </button>
        <button type="button" className="zap-voltar zap-fica" title="Buscar na conversa" aria-label="Buscar na conversa" onClick={() => vm.setBuscaNaConversa(buscando ? null : '')}><Icone nome="search" /></button>
        <MenuDoZap classe="zap-voltar zap-fica" rotulo="Mais opções" icone={<span className="zap-pontos" />} direita>{fazer => (<>
          {!c.grupo && <ItemDoMenu onClick={fazer(vm.abrirContato)}>{c.registrada ? 'Dados do contato' : 'Registrar contato'}</ItemDoMenu>}
          {c.registrada && !c.nova && <ItemDoMenu onClick={fazer(vm.passarParaAIa)}>Passar para a IA</ItemDoMenu>}
          <ItemDoMenu onClick={fazer(vm.fixar)}>{c.fixada ? 'Desafixar conversa' : 'Fixar conversa'}</ItemDoMenu>
          <ItemDoMenu onClick={fazer(vm.arquivar)}>{c.arquivada ? 'Desarquivar conversa' : 'Arquivar conversa'}</ItemDoMenu>
          {vm.podeExcluir && !c.nova && <ItemDoMenu perigo onClick={fazer(vm.excluir)}>Excluir do nads</ItemDoMenu>}
        </>)}</MenuDoZap>
      </header>
      {buscando && <label className="zap-busca zap-busca-dentro"><Icone nome="search" /><input type="text" autoFocus placeholder="Buscar nesta conversa" aria-label="Buscar nesta conversa" value={vm.buscaNaConversa || ''} onChange={e => vm.setBuscaNaConversa(e.target.value)} /><BotaoFechar onClick={() => vm.setBuscaNaConversa(null)} /></label>}
      <div className="zap-papel-caixa"><div className="zap-papel" ref={papel} aria-live="polite" onScroll={e => setLonge(e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight > 160)}>
        {c.nova && !c.saindo && <span className="zap-dia">Escreva a primeira mensagem. Ela sai pelo número do escritório.</span>}
        {c.mensagens.map(m => <Bolha key={m.id} m={m} vm={vm} />)}
        {vm.iaEscrevendo && <div className="zap-linha"><div className="zap-bolha minha saindo"><b className="zap-quem">IA</b>escrevendo…</div></div>}
        {c.saindo && <div className="zap-linha"><div className="zap-bolha minha saindo">{c.saindo}<span className="zap-hora">enviando<Icone nome="clock" /></span></div></div>}
      </div>
        {longe && <button type="button" className="zap-descer" title="Ir para o fim" aria-label="Ir para o fim" onClick={descer}><Icone nome="chevronDown" /></button>}
      </div>
      {vm.erro && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {!c.nova && !c.grupo && (c.espera || !c.registrada) && <div className="zap-acoes">
        {c.registrada
          ? <button type="button" className="zap-dispensar" disabled={vm.iaOcupada} title="A IA responde a última pergunta do cliente, e a conversa volta para o robô" onClick={vm.passarParaAIa}>Passar para a IA</button>
          : <button type="button" className="zap-dispensar" onClick={vm.abrirContato}>Registrar contato</button>}
        {c.espera && <button type="button" className="zap-dispensar" title="Tira da espera sem responder" onClick={vm.dispensar}>Não precisa</button>}
      </div>}
      <Escrever key={c.id} vm={vm} />
    </>
  );
}

export function AbaDoWhatsapp({ vm }: { vm: VmDosClientes }) {
  return <div className="zap">{vm.contato ? <FormDoContato vm={vm} /> : vm.aberta ? <ConversaDoZap vm={vm} c={vm.aberta} /> : <ListaDeConversas vm={vm} />}</div>;
}
