// A conversinha com o escritório no canto da tela (28/12/2026): o assunto no alto, as mensagens e o campo. Enter manda,
// Shift+Enter pula a linha, Esc fecha. Só desenha: o estado vem de useConversinha.ts.
import { Icone } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { MarcaDoEscritorio } from '../partes/MarcaDoEscritorio';
import type { VmDaConversinha } from './useConversinha';
import './conversinha.css';

export function Conversinha({ vm }: { vm: VmDaConversinha }) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const fim = useRef<HTMLDivElement>(null);
  const n = vm.mensagens.length;
  // depois do menu do botão direito devolver o foco, ele vem para o campo
  useEffect(() => {
    if (!vm.sobre) return;
    const antes = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => campo.current?.focus({ preventScroll: true }), 30);
    return () => {
      clearTimeout(t);
      // fechou: o foco volta para onde estava, se ninguém clicou noutro lugar
      setTimeout(() => { if (antes?.isConnected && document.activeElement === document.body) antes.focus({ preventScroll: true }); });
    };
  }, [vm.sobre]);
  useEffect(() => { if (fim.current) fim.current.scrollTop = fim.current.scrollHeight; }, [n, vm.sobre]);
  if (!vm.sobre) return null;
  return (
    <section className="cli-cv" role="dialog" aria-label={'Conversa sobre ' + vm.titulo} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); vm.fechar(); } }}>
      <header className="cli-cv-topo">
        <MarcaDoEscritorio tamanho={34} />
        <span className="cli-cv-quem"><b>Escritório</b><span title={vm.titulo}>{vm.titulo}</span></span>
        <button type="button" className="icon-btn" title="Fechar" aria-label="Fechar a conversa" onClick={vm.fechar}><Icone nome="x" width={16} height={16} /></button>
      </header>
      <div className="cli-cv-lista" ref={fim} aria-live="polite">
        {!n && <p className="cli-cv-vazio">Qual é a sua dúvida?</p>}
        {vm.mensagens.map(m => (
          <div key={m.chave} className={'cli-cv-msg' + (m.minha ? ' minha' : '')}>
            {m.texto && <p>{m.texto}</p>}
            {m.anexo && vm.verTudo && <button type="button" className="cli-cv-anexo" onClick={vm.verTudo} title="Baixar em Solicitações"><Icone nome="clipe" width={14} height={14} />{m.anexo}</button>}
            <span className="cli-cv-hora">{m.autor ? m.autor + ' · ' : ''}{m.quando}</span>
          </div>
        ))}
        {vm.esperando && vm.verTudo && <p className="cli-cv-aviso">Enviado. A resposta aparece aqui e em <button type="button" onClick={vm.verTudo}>Solicitações</button>.</p>}
      </div>
      {vm.erro && <p className="cli-cv-erro" role="alert">{vm.erro}</p>}
      <div className="cli-cv-escrever">
        <textarea ref={campo} rows={1} maxLength={2000} value={vm.texto} placeholder="Escreva sua mensagem…" aria-label="Mensagem" onChange={e => vm.mudarTexto(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); vm.enviar(); } }} />
        <button type="button" className="cli-cv-enviar" disabled={vm.enviando || !vm.texto.trim()} title="Enviar" aria-label="Enviar" onClick={vm.enviar}><Icone nome="arrowUp" width={18} height={18} /></button>
      </div>
    </section>
  );
}
