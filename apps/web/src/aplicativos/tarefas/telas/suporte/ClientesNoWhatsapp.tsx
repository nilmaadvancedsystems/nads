// Os clientes do WhatsApp no balão do canto (08/12/2026, "esse chatzinho"): a lista de quem espera resposta, em cima do chat;
// o aviso da mensagem nova, em cima do botão; e a janela grande com a conversa, para responder pelo chip do robô.
import { BotaoFechar, Icone, LogoWhatsApp, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { ConversaDoFeedback } from '../feedback/ConversaDoFeedback';
import { useConversaDoCliente, type useClientesNoWhatsapp } from './useClientesNoWhatsapp';

type Vm = ReturnType<typeof useClientesNoWhatsapp>;

export function ListaDeClientes({ vm }: { vm: Vm }) {
  if (!vm.itens.length && !vm.erro) return null;
  return (
    <div className="suporte-clientes">
      <span className="suporte-clientes-titulo"><LogoWhatsApp />Clientes esperando resposta</span>
      {vm.itens.map(i => (
        <div key={i.id} className="suporte-conversa esperando">
          <span className="suporte-conversa-quem">{i.empresa} · {i.quando}</span>
          <span className="suporte-conversa-texto suporte-clientes-texto">{i.texto}</span>
          <div className="suporte-capsulas">
            <button type="button" className="badge badge-ok" onClick={() => vm.abrir(i.id)}><Icone nome="mensagem" />Responder</button>
            <button type="button" className="badge badge-neutral" title="Tira daqui sem responder" onClick={() => vm.dispensar(i.id)}>Não precisa</button>
          </div>
        </div>
      ))}
      {vm.erro && <p className="hint ext-neg" role="alert">{vm.erro}</p>}
    </div>
  );
}

export function AvisoDoCliente({ vm }: { vm: Vm }) {
  const a = vm.aviso;
  if (!a) return null;
  return (
    <div className="card suporte-aviso" role="status">
      <button type="button" className="suporte-aviso-abrir" onClick={() => vm.abrir(a.id)}>
        <span className="suporte-conversa-quem"><LogoWhatsApp />{a.empresa}</span>
        <span className="suporte-clientes-texto">{a.texto}</span>
      </button>
      <BotaoFechar onClick={vm.fecharAviso} />
    </div>
  );
}

export function JanelaDoCliente({ id, fechar }: { id: string; fechar: () => void }) {
  const c = useConversaDoCliente(id);
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay pessoal-fundo" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className="pessoal-janela conversa-janela" role="dialog" aria-modal="true" aria-label="Conversa com o cliente">
        <header className="pessoal-topo">
          <h2>{c.empresa || 'Cliente'}</h2>
          <span className="fraco">{c.numero}</span>
          <span className="tarefas-barra-espaco" />
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="conversa-janela-corpo">
          <ConversaDoFeedback vm={c.vm} grande focar rotulo="Responder" campo="Escreva para o cliente (vai pelo WhatsApp do robô)" vazia="Ainda sem mensagens." fechada="Não achei essa conversa." />
        </div>
      </div>
    </div>
  );
}
