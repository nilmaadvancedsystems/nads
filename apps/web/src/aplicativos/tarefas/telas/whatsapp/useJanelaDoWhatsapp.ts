// ViewModel da janela do WhatsApp (19/12/2026: "quero que o whatsapp fique mais integrado, saia de um módulo e vire um popup pra
// pessoa que for usar"): montado uma vez na casca, do lado do balão do suporte. As conversas (useClientesNoWhatsapp) e a busca
// vivem aqui enquanto o nads está aberto: fechar só esconde a janela (de volta para a bolinha), e ao reabrir a conversa, o rascunho e a busca
// continuam. As recentes só são lidas com a janela à vista; fechada, fica só o que o balão já ouvia (as que esperam a pessoa),
// para o número no botão, o aviso e os pedidos de atendimento.
import { robos } from '@nads/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ABRIR_A_CONVERSA, pegarPedidoDoWhatsapp, type PedidoDoWhatsapp } from '../../../../comum/abrirWhatsapp';
import { useClientesNoWhatsapp } from '../suporte/useClientesNoWhatsapp';

/** a janela da página que conta: a deixada aberta numa aba escondida do nads não (como no nads.css; 19/12/2026) */
export const JANELA_VISIVEL = '.modal-overlay:not([data-janela-escondida],[data-aba-escondida] *), [aria-modal="true"]:not([data-janela-escondida] *,[data-aba-escondida] *)';

// 21/12/2026: sem o minimizar ("tem um botao pra que minimizar assim?"): fechar já volta para a bolinha e guarda tudo
export type EstadoDaJanela = 'fechada' | 'aberta';

export function useJanelaDoWhatsapp() {
  const [estado, setEstado] = useState<EstadoDaJanela>('fechada');
  // quem usa o WhatsApp e não desligou na Minha página (o noBalao = true obedece ao liga e desliga)
  const zap = useClientesNoWhatsapp(estado === 'aberta', true);
  const [busca, setBusca] = useState('');
  const zapAgora = useRef(zap);
  zapAgora.current = zap;
  const { disponivel } = zap;
  // o abrirWhatsapp (e o Aceitar): abre a janela e, com o id da conversa ou um número, já nela
  useEffect(() => {
    if (!disponivel) return;
    const atender = ({ pedido, empresa = '', codigo = '', nome = '' }: PedidoDoWhatsapp) => {
      const z = zapAgora.current;
      setEstado('aberta');
      if (!pedido) return;
      if (pedido.startsWith('whatsapp-conversa-')) { z.abrir(pedido); return; }
      const numero = robos.numeroDoWhatsapp(pedido);
      if (!numero) return;
      // 19/12/2026: a conversa já carregada abre pelo abrir (como na lista); a que não está (de outra pessoa, de mais de 30 dias)
      // abre com a empresa que quem chamou mandou, sem ler o banco de novo; se as recentes chegarem com ela, ela entra no lugar
      const id = robos.idDaConversa(numero);
      if (z.pessoas.some(p => p.id === id)) z.abrir(id);
      else z.conversarCom({ numero, empresa, codigo, nome });
    };
    const ouvir = (e: Event) => { pegarPedidoDoWhatsapp(); atender((e as CustomEvent<PedidoDoWhatsapp>).detail || { pedido: '' }); };
    window.addEventListener(ABRIR_A_CONVERSA, ouvir);
    // o pedido de antes de a janela existir (o link antigo /tarefas/whatsapp, aberto direto)
    const antes = pegarPedidoDoWhatsapp();
    if (antes !== null) atender(antes);
    return () => window.removeEventListener(ABRIR_A_CONVERSA, ouvir);
  }, [disponivel]);
  return {
    zap, busca, setBusca, estado,
    // estáveis: o Esc da janela se liga uma vez enquanto ela está aberta
    abrir: useCallback(() => setEstado('aberta'), []),
    fechar: useCallback(() => setEstado('fechada'), []),
    /** o aviso de mensagem nova: abre a janela na conversa */
    abrirConversa: (id: string) => { zap.abrir(id); setEstado('aberta'); },
    /** o Aceitar do pedido de atendimento (10/12/2026): assume e abre a conversa na janela */
    aceitar: (id: string) => { zap.aceitarAtendimento(id); zap.abrir(id); setEstado('aberta'); },
  };
}
