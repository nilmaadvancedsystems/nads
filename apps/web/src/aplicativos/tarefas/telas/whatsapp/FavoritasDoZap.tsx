// As Mensagens favoritas de todas as conversas (09/12/2026, o ⋮ do WhatsApp Web): as estrelinhas da pessoa, da mais nova para a
// mais velha; clicar leva à mensagem na conversa.
import { useEffect } from 'react';
import { BotaoDoZap, FotoDoCliente } from '../suporte/BasicosDoZap';
import type { VmDosClientes } from '../suporte/useClientesNoWhatsapp';

export function FavoritasDoZap({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [fechar]);
  const lista = vm.favoritasGerais();
  return (
    <div className="zap-veu" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="zap-criar zap-galeria zap-favoritas" role="dialog" aria-label="Mensagens favoritas">
        <header className="zap-galeria-topo"><span><b>Mensagens favoritas</b><small>De todas as conversas</small></span><span className="zap-galeria-abas" /><BotaoDoZap icone="fechar" rotulo="Fechar" onClick={fechar} /></header>
        <div className="zap-galeria-corpo">
          {!lista.length && <p className="zap-vazio">Nenhuma mensagem favorita. Use a estrela no menu da mensagem.</p>}
          {lista.map(x => (
            <button key={x.chave} type="button" className="zap-opcao" onClick={() => { fechar(); vm.irPara(x.conversa, x.ancora, false); }}>
              <FotoDoCliente foto={x.foto} /><span>{x.texto}<small>{x.empresa} · {x.dia}</small></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
