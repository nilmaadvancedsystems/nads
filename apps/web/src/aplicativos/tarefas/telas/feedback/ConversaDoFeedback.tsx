// A conversa de um feedback (16/11/2026): as mensagens em balões (as minhas à direita, com o nome e a hora) e, embaixo, o
// campo e o botão. A mesma peça na janela do feedback do admin ("Perguntar") e na janela grande de quem mandou
// ("Responder"). Ctrl+Enter envia. O print (30/12/2026) entra colado no campo, solto em cima ou
// pelos botões; na mensagem, clicar amplia.
import { BotaoIcone, Esqueleto, Icone, useJanela } from '@nads/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ConversaDoFeedbackVM } from './useConversaDoFeedback';

export function ConversaDoFeedback({ vm, vazia, rotulo, campo, fechada, grande = false, focar = false }: {
  vm: ConversaDoFeedbackVM;
  /** o que aparece sem mensagem nenhuma */
  vazia: string;
  /** o botão de enviar ("Perguntar", "Responder") */
  rotulo: string;
  /** o texto de dentro do campo */
  campo: string;
  /** o aviso no lugar do campo quando não dá para escrever */
  fechada: string;
  /** a janela grande: a lista ocupa a altura que sobra */
  grande?: boolean;
  /** já abre com o cursor no campo */
  focar?: boolean;
}) {
  const lista = useRef<HTMLDivElement>(null);
  const caixa = useRef<HTMLTextAreaElement>(null);
  const idCampo = useId();
  const arquivo = useRef<HTMLInputElement>(null);
  const [ampliada, setAmpliada] = useState('');
  // a última mensagem sempre à vista, como num chat
  useEffect(() => { const l = lista.current; if (l) l.scrollTop = l.scrollHeight; }, [vm.mensagens.length]);
  useEffect(() => { if (focar && vm.podeEscrever) caixa.current?.focus(); }, [focar, vm.podeEscrever]);
  return (
    <div className={'conversa' + (grande ? ' conversa-grande' : '')}>
      <div className="conversa-lista" ref={lista} aria-live="polite">
        {vm.carregando ? <Esqueleto linhas={2} />
          : vm.erroAoLer && !vm.mensagens.length ? <p className="hint ext-neg conversa-vazia" role="alert">{vm.erroAoLer}</p>
          : !vm.mensagens.length ? <p className="hint conversa-vazia">{vazia}</p>
            : vm.mensagens.map(m => (
              <div key={m.id} className={'conversa-item' + (m.minha ? ' minha' : '')}>
                <span className="conversa-quem">{m.nome}{m.quando && <span className="fraco"> · {m.quando}</span>}</span>
                {m.imagem && (
                  <button type="button" className="conversa-print" title="Ampliar" onClick={() => setAmpliada(m.imagem)}>
                    <img src={m.imagem} alt={'Print de ' + m.nome} onLoad={() => { const l = lista.current; if (l && m.id === vm.mensagens[vm.mensagens.length - 1]?.id) l.scrollTop = l.scrollHeight; }} />
                  </button>
                )}
                {m.texto && <div className={'suporte-msg conversa-msg' + (m.minha ? ' suporte-eu' : '')}>{m.texto}</div>}
              </div>
            ))}
      </div>
      {vm.podeEscrever ? (
        <div className="conversa-envio"
          onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
          onDrop={e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); vm.anexarPrint(Array.from(e.dataTransfer.files)); }}>
          <label htmlFor={idCampo} className="sr-only">{campo}</label>
          <textarea id={idCampo} ref={caixa} rows={grande ? 3 : 2} placeholder={campo} value={vm.texto} maxLength={vm.limite} disabled={vm.enviando}
            onChange={e => vm.setTexto(e.target.value)}
            onPaste={e => {
              // o que vem com texto (o Excel manda texto e imagem) cola como texto
              const imagens = Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'));
              if (!imagens.length || e.clipboardData.getData('text/plain').trim()) return;
              e.preventDefault();
              vm.anexarPrint(imagens);
            }}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); vm.enviar(); } }} />
          {vm.print && (
            <div className="conversa-anexo">
              <button type="button" className="conversa-print" title="Ampliar" onClick={() => setAmpliada(vm.print)}><img src={vm.print} alt="O print que vai junto" /></button>
              <BotaoIcone icone="x" titulo="Tirar o print" onClick={vm.tirarPrint} disabled={vm.enviando} />
            </div>
          )}
          <div className="conversa-envio-linha">
            {vm.erro ? <p className="hint ext-neg conversa-erro" role="alert">{vm.erro}</p> : <span className="hint">Ctrl+Enter envia</span>}
            <span className="conversa-envio-botoes">
              <input ref={arquivo} type="file" accept="image/*" hidden onChange={e => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) vm.anexarPrint(f); }} />
              <button type="button" className="btn btn-outline" title="Escolher uma imagem do computador" disabled={vm.enviando} onClick={() => arquivo.current?.click()}><Icone nome="clipe" />Imagem</button>
              <button type="button" className="btn btn-outline" title="Colar o print copiado (ou aperte Ctrl+V no campo)" disabled={vm.enviando} onClick={vm.colarPrint}><Icone nome="imagem" />Colar print</button>
            <button type="button" className="btn btn-primary" disabled={vm.enviando || (!vm.texto.trim() && !vm.print)} onClick={vm.enviar}>
              <Icone nome="mensagem" />{vm.enviando ? 'Enviando…' : rotulo}
            </button>
            </span>
          </div>
        </div>
      ) : <p className="hint conversa-fechada">{fechada}</p>}
      {ampliada && <PrintAmpliado imagem={ampliada} fechar={() => setAmpliada('')} />}
    </div>
  );
}

/** O print em tamanho grande, por cima da janela: o clique ou o Esc fecha só ele. */
function PrintAmpliado({ imagem, fechar }: { imagem: string; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  useJanela(caixa, fechar);
  return createPortal(
    <div ref={caixa} className="modal-overlay pessoal-fundo feedback-zoom" role="dialog" aria-modal="true" aria-label="O print ampliado" onMouseDown={e => { e.stopPropagation(); fechar(); }}>
      <img src={imagem} alt="O print ampliado" />
    </div>, document.body,
  );
}
