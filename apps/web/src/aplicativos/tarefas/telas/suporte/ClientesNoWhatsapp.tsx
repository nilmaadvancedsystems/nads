// A aba WhatsApp do balão do canto (08/12/2026, "esse chatzinho" e "deixa mais whatsapp das ideias"): a lista das conversas e
// a conversa, com a cara do WhatsApp (o papel de parede, as bolhas verdes, o clipe e o botão redondo). Enter envia e
// Shift+Enter pula a linha; o arquivo também entra colado. E o aviso da mensagem nova, em cima do botão.
import { BotaoFechar, Esqueleto, Icone, LogoWhatsApp } from '@nads/ui';
import { useEffect, useId, useRef } from 'react';
import type { VmDosClientes } from './useClientesNoWhatsapp';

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

/** busca: só as que têm o texto no nome (o módulo WhatsApp) */
export function ListaDeConversas({ vm, busca = '' }: { vm: VmDosClientes; busca?: string }) {
  if (vm.carregando) return <Esqueleto linhas={4} />;
  const q = busca.trim().toLowerCase();
  const lista = q ? vm.lista.filter(c => c.empresa.toLowerCase().includes(q)) : vm.lista;
  return (
    <div className="zap-lista">
      {vm.erro && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {!lista.length && <p className="zap-vazio">{q ? 'Nenhuma conversa com essa busca.' : 'Nenhuma conversa ainda. Quando um cliente seu responder, ela aparece aqui.'}</p>}
      {lista.map(c => (
        <button key={c.id} type="button" aria-current={vm.aberta?.id === c.id ? 'true' : undefined} className={'zap-item' + (c.espera ? ' espera' : '')} onClick={() => vm.abrir(c.id)}>
          <span className="zap-foto" aria-hidden="true">{c.inicial}</span>
          <span className="zap-item-nome">{c.empresa}</span>
          <span className="zap-item-hora">{c.quando}</span>
          <span className="zap-item-texto">{c.texto}</span>
          {c.espera && <span className="zap-item-novo" title="Esperando a sua resposta" aria-label="Esperando a sua resposta" />}
        </button>
      ))}
    </div>
  );
}

export function ConversaDoZap({ vm, c }: { vm: VmDosClientes; c: NonNullable<VmDosClientes['aberta']> }) {
  const idArquivo = useId();
  const papel = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const p = papel.current; if (p) p.scrollTop = p.scrollHeight; }, [c.mensagens.length, c.saindo, vm.iaEscrevendo]);
  useEffect(() => { campo.current?.focus(); }, [c.id]);
  return (
    <>
      <header className="zap-topo">
        <button type="button" className="zap-voltar" title="Voltar às conversas" aria-label="Voltar às conversas" onClick={vm.voltar}><Icone nome="chevronLeft" /></button>
        <span className="zap-foto" aria-hidden="true">{c.inicial}</span>
        <span className="zap-topo-nome"><b>{c.empresa}</b><span>{c.numero}</span></span>
      </header>
      <div className="zap-papel" ref={papel} aria-live="polite">
        {c.nova && !c.saindo && <span className="zap-dia">Escreva a primeira mensagem. Ela sai pelo número do escritório.</span>}
        {c.mensagens.map(m => (
          <div key={m.id} className="zap-linha">
            {m.dia && <span className="zap-dia">{m.dia}</span>}
            <div className={'zap-bolha' + (m.minha ? ' minha' : '')}>
              {m.quem && <b className="zap-quem">{m.quem}</b>}
              {m.texto}<span className="zap-hora">{m.hora}{m.minha && <Icone nome="check" />}</span>
            </div>
          </div>
        ))}
        {vm.iaEscrevendo && <div className="zap-linha"><div className="zap-bolha minha saindo"><b className="zap-quem">IA</b>escrevendo…</div></div>}
        {c.saindo && <div className="zap-linha"><div className="zap-bolha minha saindo">{c.saindo}<span className="zap-hora">enviando<Icone nome="clock" /></span></div></div>}
      </div>
      {vm.erro && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {!c.nova && <div className="zap-acoes">
        <button type="button" className="zap-dispensar" disabled={vm.iaOcupada} title="A IA responde a última pergunta do cliente, e a conversa volta para o robô" onClick={vm.passarParaAIa}>Passar para a IA</button>
        {c.espera && <button type="button" className="zap-dispensar" title="Tira da espera sem responder" onClick={vm.dispensar}>Não precisa</button>}
        {vm.podeExcluir && <button type="button" className="zap-dispensar zap-excluir" title="Apaga a conversa do nads" onClick={vm.excluir}>Excluir</button>}
      </div>}
      {vm.arquivo && (
        <div className="zap-anexo"><Icone nome="clipe" /><span>{vm.arquivo}</span><BotaoFechar onClick={vm.tirarArquivo} /></div>
      )}
      <form className="zap-envio" onSubmit={e => { e.preventDefault(); vm.enviar(); }}>
        <label htmlFor={idArquivo} className="zap-clipe" title="Mandar arquivo (PDF, foto, Word ou Excel)"><Icone nome="clipe" /><span className="sr-only">Mandar arquivo</span></label>
        <input id={idArquivo} type="file" accept={vm.aceita} className="sr-only" onChange={e => { vm.anexar(e.target.files?.[0]); e.target.value = ''; }} />
        <textarea ref={campo} rows={1} placeholder="Mensagem" aria-label="Mensagem para o cliente" maxLength={3000} value={vm.texto} onChange={e => vm.setTexto(e.target.value)}
          onPaste={e => { const f = e.clipboardData.files[0]; if (f && !e.clipboardData.getData('text/plain').trim()) { e.preventDefault(); vm.anexar(f); } }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); vm.enviar(); } }} />
        <button type="submit" className="zap-enviar" disabled={!vm.podeEnviar} title="Enviar" aria-label="Enviar"><Icone nome="aviao" /></button>
      </form>
    </>
  );
}

export function AbaDoWhatsapp({ vm }: { vm: VmDosClientes }) {
  return <div className="zap">{vm.aberta ? <ConversaDoZap vm={vm} c={vm.aberta} /> : <ListaDeConversas vm={vm} />}</div>;
}
