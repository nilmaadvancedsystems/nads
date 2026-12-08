// A aba WhatsApp do balão do canto e as peças do módulo WhatsApp (08/12/2026, "esse chatzinho", "deixa mais whatsapp das
// ideias" e "procura todas as funcoes que tem no whatsapp"): a lista das conversas e a conversa, com a cara do WhatsApp. Cada
// mensagem tem o ⌄ com reagir, responder, copiar, encaminhar, editar e apagar. Enter envia e Shift+Enter pula a linha; o
// arquivo também entra colado. E o aviso da mensagem nova, em cima do botão.
import { BotaoFechar, Esqueleto, Icone, LogoWhatsApp, MenuSuspenso } from '@nads/ui';
import { useEffect, useId, useRef, useState } from 'react';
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

/** a foto do perfil no WhatsApp; sem ela, a inicial */
export function FotoDoCliente({ foto, inicial }: { foto: string; inicial: string }) {
  return <span className="zap-foto" aria-hidden="true">{foto ? <img src={foto} alt="" /> : inicial}</span>;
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
          <FotoDoCliente foto={c.foto} inicial={c.inicial} />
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

function Bolha({ m, vm }: { m: Mensagem; vm: VmDosClientes }) {
  const [menu, setMenu] = useState(false);
  const fazer = (f: () => void) => () => { setMenu(false); f(); };
  return (
    <div className="zap-linha">
      {m.dia && <span className="zap-dia">{m.dia}</span>}
      <div className={'zap-bolha' + (m.minha ? ' minha' : '') + (m.apagada ? ' apagada' : '')}>
        {m.wid && !m.apagada && <button type="button" className="zap-seta" aria-expanded={menu} title="Opções da mensagem" aria-label="Opções da mensagem" onClick={() => setMenu(x => !x)}><Icone nome="chevronDown" /></button>}
        {m.quem && <b className="zap-quem">{m.quem}</b>}
        {m.cita && <span className="zap-cita">{m.cita.quem && <b>{m.cita.quem}</b>}{m.cita.texto}</span>}
        <TextoComLinks texto={m.texto} />{m.arquivo && <ArquivoDaMensagem a={m.arquivo} vm={vm} />}
        <span className={'zap-hora' + (m.tique === 'lida' ? ' lida' : '')} title={m.minha ? (m.tique === 'lida' ? 'Lida' : m.tique === 'entregue' ? 'Entregue' : 'Enviada') : undefined}>
          {m.editada && 'editada '}{m.hora}{m.minha && !m.apagada && <><Icone nome="check" />{m.tique && <Icone nome="check" />}</>}
        </span>
      </div>
      {m.reacoes && <span className={'zap-reacoes' + (m.minha ? ' minha' : '')}>{m.reacoes}</span>}
      {menu && (
        <div className={'zap-opcoes' + (m.minha ? ' minha' : '')}>
          <span className="zap-opcoes-reacoes">{REACOES.map(e => <button key={e} type="button" aria-label={'Reagir com ' + e} onClick={fazer(() => vm.reagir(m.wid, e))}>{e}</button>)}</span>
          <button type="button" className="zap-dispensar" onClick={fazer(() => vm.citar(m.wid))}>Responder</button>
          <button type="button" className="zap-dispensar" onClick={fazer(() => vm.copiar(m.texto))}>Copiar</button>
          <button type="button" className="zap-dispensar" onClick={fazer(() => vm.encaminhar(m.wid))}>Encaminhar</button>
          {m.podeEditar && <button type="button" className="zap-dispensar" onClick={fazer(() => vm.editar(m.wid, m.texto))}>Editar</button>}
          {m.minha && <button type="button" className="zap-dispensar zap-perigo" onClick={fazer(() => vm.apagar(m.wid))}>Apagar</button>}
        </div>
      )}
    </div>
  );
}

/** registrar o contato: o nome, o número e, se for de um cliente, a empresa */
export function FormDoContato({ vm }: { vm: VmDosClientes }) {
  const id = useId();
  const c = vm.contato;
  if (!c) return null;
  return (
    <form className="zap-contato" onSubmit={e => { e.preventDefault(); vm.salvarContato(); }}>
      <header className="zap-topo"><button type="button" className="zap-voltar zap-fica" title="Voltar" aria-label="Voltar" onClick={vm.fecharContato}><Icone nome="chevronLeft" /></button><b>{c.fixo ? 'Contato' : 'Novo contato'}</b></header>
      <div className="zap-contato-corpo">
        <div className="field"><label htmlFor={id + 'n'}>Nome</label><input id={id + 'n'} type="text" autoFocus maxLength={80} value={c.nome} onChange={e => vm.mudarContato({ nome: e.target.value })} /></div>
        <div className="field"><label htmlFor={id + 't'}>WhatsApp, com o DDD</label>
          <input id={id + 't'} type="tel" autoComplete="off" disabled={c.fixo} value={c.fixo ? c.formatado : c.numero} onChange={e => vm.mudarContato({ numero: e.target.value })} /></div>
        <div className="field"><label htmlFor={id + 'e'}>Empresa (se for cliente)</label>
          {c.codigo
            ? <span className="zap-contato-empresa">{c.codigo} · {c.empresa}<BotaoFechar onClick={() => vm.mudarContato({ codigo: '', empresa: '', busca: '' })} /></span>
            : <input id={id + 'e'} type="text" autoComplete="off" placeholder="Buscar pelo nome ou código" value={c.busca} onChange={e => vm.mudarContato({ busca: e.target.value })} />}
          {c.empresas.map(e => <button key={e.codigo} type="button" className="zap-contato-opcao" onClick={() => vm.mudarContato({ codigo: e.codigo, empresa: e.nome })}>{e.codigo} · {e.nome}</button>)}
        </div>
        {c.codigo && <p className="zap-dica">Com a empresa, o autoatendimento pode mandar os documentos dela para este número.</p>}
        {c.erro && <p className="zap-arquivo-erro" role="alert">{c.erro}</p>}
        <button type="submit" className="zap-nova" disabled={c.gravando}>{c.gravando ? 'Salvando…' : 'Salvar contato'}</button>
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
          <FotoDoCliente foto={c.foto} inicial={c.inicial} />
          <span className="zap-topo-nome"><b>{c.empresa}</b><span>{c.detalhe}</span></span>
        </button>
        <MenuSuspenso rotulo="Opções" className="zap-dispensar" titulo="Conversa" direita itens={[
          { rotulo: 'Buscar na conversa', onClick: () => vm.setBuscaNaConversa('') },
          ...(c.grupo ? [] : [{ rotulo: c.registrada ? 'Ver contato' : 'Registrar contato', onClick: vm.abrirContato }]),
          { rotulo: c.fixada ? 'Desafixar' : 'Fixar no topo', onClick: vm.fixar },
          { rotulo: c.arquivada ? 'Desarquivar' : 'Arquivar', onClick: vm.arquivar },
          ...(vm.podeExcluir && !c.nova ? [{ rotulo: 'Excluir do nads', onClick: vm.excluir }] : []),
        ]} />
      </header>
      {buscando && <label className="zap-busca zap-busca-dentro"><Icone nome="search" /><input type="text" autoFocus placeholder="Buscar nesta conversa" aria-label="Buscar nesta conversa" value={vm.buscaNaConversa || ''} onChange={e => vm.setBuscaNaConversa(e.target.value)} /><BotaoFechar onClick={() => vm.setBuscaNaConversa(null)} /></label>}
      <div className="zap-papel" ref={papel} aria-live="polite">
        {c.nova && !c.saindo && <span className="zap-dia">Escreva a primeira mensagem. Ela sai pelo número do escritório.</span>}
        {c.mensagens.map(m => <Bolha key={m.id} m={m} vm={vm} />)}
        {vm.iaEscrevendo && <div className="zap-linha"><div className="zap-bolha minha saindo"><b className="zap-quem">IA</b>escrevendo…</div></div>}
        {c.saindo && <div className="zap-linha"><div className="zap-bolha minha saindo">{c.saindo}<span className="zap-hora">enviando<Icone nome="clock" /></span></div></div>}
      </div>
      {vm.erro && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {!c.nova && !c.grupo && <div className="zap-acoes">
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
