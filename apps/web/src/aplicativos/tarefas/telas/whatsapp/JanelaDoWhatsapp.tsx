// A janela do WhatsApp (19/12/2026: "quero que o whatsapp fique mais integrado, saia de um módulo e vire um popup"): o botão do
// WhatsApp no canto, ao lado do balão do suporte, abre por cima de qualquer tela a mesma tela do módulo de antes (a lista e a
// conversa lado a lado). Minimizada, vira a barra do lado dos botões e a pessoa segue trabalhando. O cartão dos pedidos de
// atendimento e o aviso de mensagem nova, que moravam no balão, ficam aqui.
import { IconeNadsVermelho, LogoNadszap } from '@nads/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePopupSozinho } from '../../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../../comum/novidades';
import { NaEspera, pedaco, preCarregar } from '../../../../comum/pedaco';
import { cartaoDePedidosAparece, PedidosDeAtendimento } from '../suporte/AtendimentoDoZap';
import { pedirPermissaoDoAviso, useAvisoDoComputador } from '../suporte/avisoDoComputador';
import { BotaoDoZap } from '../suporte/BasicosDoZap';
import { AvisoDoCliente } from '../suporte/ClientesNoWhatsapp';
import { JANELA_VISIVEL, useJanelaDoWhatsapp } from './useJanelaDoWhatsapp';

// o miolo num pedaço à parte: quem não usa o WhatsApp não baixa; para quem usa, vem em segundo plano pouco depois de abrir o nads
const carregarModulo = () => import('./ModuloWhatsapp');
const ModuloWhatsapp = pedaco(carregarModulo, 'ModuloWhatsapp');

/** o que está aberto por cima dentro da janela (menu, véu, diálogo): aí o Esc é dele, não da janela; a janela da página só se
 * estiver à vista (19/12/2026: a deixada numa aba escondida travava o Esc). 19/12/2026: também os menus e seletores do nads, fora
 * da janela (o Esc que os fecha não fecha o WhatsApp), e o áudio sendo gravado */
const POR_CIMA = '.zap-visor, .zap-janela .zap-menu.aberto, .zap-janela .zap-veu, .zap-ponteiro, .zap-janela [role="dialog"], .zap-janela [role="menu"], .zap-janela [role="listbox"], .zap-janela .zap-emojis, .zap-janela .zap-gravando.perigo, .popover:not(.cat-parado), [aria-haspopup][aria-expanded="true"], ' + JANELA_VISIVEL;
/** as teclas Esc que chegaram com algo por cima (a foto em tela cheia fica fora da janela, por isso o .zap-visor acima) */
const TECLAS_DE_QUEM_ESTAVA_POR_CIMA = new WeakSet<Event>();
/** 21/12/2026 ("faça o pop up sair da bolinha do whatsapp como se tivesse só expandindo"): o tempo de a janela voltar para a bolinha
 * ao fechar (o mesmo da animação .zap-janela.fechando no nads.css) */
const VOLTAR_PARA_A_BOLINHA_MS = 150;

export function JanelaDoWhatsapp() {
  const j = useJanelaDoWhatsapp();
  const { zap, estado } = j;
  const aberta = estado === 'aberta';
  const { disponivel } = zap;
  // o toque e a notificação do Windows (22/12/2026), com a janela aberta ou não; o pedido de atendimento, nas regras do cartão dele
  const sozinho = usePopupSozinho(), comPedidos = useNovidade('atendimento-do-whatsapp') && sozinho;
  useAvisoDoComputador({ eventos: [...(comPedidos ? zap.eventos.pedidos : []), ...zap.eventos.mensagens], lendo: zap.lendo, olhando: zap.olhando, som: zap.prefs.som, toque: zap.prefs.toque, abrir: j.abrirConversa, aceitar: j.aceitar, responder: zap.responderPeloAviso, paraAIa: zap.deixarComAIa });
  useEffect(() => (disponivel ? preCarregar([carregarModulo]) : undefined), [disponivel]);
  // fechar encolhe a janela de volta para a bolinha antes de sumir (sem animação, quem pediu menos movimento fecha na hora)
  const [fechando, setFechando] = useState(false);
  const relogio = useRef(0);
  const fecharDeVez = j.fechar;
  const fechar = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { fecharDeVez(); return; }
    setFechando(true);
    clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => { setFechando(false); fecharDeVez(); }, VOLTAR_PARA_A_BOLINHA_MS);
  }, [fecharDeVez]);
  useEffect(() => () => clearTimeout(relogio.current), []);
  const abrir = () => { clearTimeout(relogio.current); setFechando(false); j.abrir(); if (zap.prefs.avisos) void pedirPermissaoDoAviso(); };
  // o Esc fecha a janela só sem nada por cima: olhado antes de qualquer um tratar a tecla (quem fecha o menu no Esc o tira da
  // tela antes de a tecla chegar aqui); o Esc que a conversa usou (fechar a conversa, o painel) não conta.
  // 19/12/2026: a marca fica na própria tecla (TECLAS_DE_QUEM_ESTAVA_POR_CIMA), não numa variável do efeito: fechar a foto no Esc
  // redesenha no meio da tecla, e um efeito religado no meio dela esquecia que havia a foto e fechava a janela junto
  useEffect(() => {
    if (!aberta) return;
    const antes = (e: KeyboardEvent) => { if (e.key === 'Escape' && document.querySelector(POR_CIMA)) TECLAS_DE_QUEM_ESTAVA_POR_CIMA.add(e); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !TECLAS_DE_QUEM_ESTAVA_POR_CIMA.has(e) && !e.defaultPrevented) fechar(); };
    window.addEventListener('keydown', antes, true);
    window.addEventListener('keydown', tecla);
    return () => { window.removeEventListener('keydown', antes, true); window.removeEventListener('keydown', tecla); };
  }, [aberta, fechar]);
  // com a janela aberta, a roda do mouse e o dedo não rolam o nads atrás (21/12/2026: travar com overflow tirava a barra de
  // rolar e a página pulava de lado); dentro da janela e do que abre por cima dela (foto, menus), rola normal
  useEffect(() => {
    if (!aberta) return;
    const segurar = (e: Event) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (!alvo || !alvo.closest('.zap-janela, .zap-visor, .zap-menu, .zap-ponteiro, .suporte-balao, .modal-overlay')) e.preventDefault();
    };
    window.addEventListener('wheel', segurar, { passive: false });
    window.addEventListener('touchmove', segurar, { passive: false });
    return () => { window.removeEventListener('wheel', segurar); window.removeEventListener('touchmove', segurar); };
  }, [aberta]);
  if (!zap.disponivel) return null;
  return (
    <>
      <button type="button" className={'btn suporte-botao-mesa zap-bolinha' + (aberta ? ' virou-janela' : '')} aria-expanded={aberta}
        title={aberta ? 'Fechar o WhatsApp' : zap.quantos ? 'Tem cliente esperando resposta no WhatsApp' : 'WhatsApp dos clientes'} aria-label={aberta ? 'Fechar o WhatsApp' : 'Abrir o WhatsApp'}
        onClick={aberta && !fechando ? fechar : abrir}>
        {/* 21/12/2026 ("volta a versão original com o N", depois "troca o N por esse vermelho e branco"): na bolinha, o N branco no quadrado vermelho; o balão do Nadszap fica no alto da janela */}
        <IconeNadsVermelho />
        {!aberta && zap.quantos > 0 && <span className="suporte-botao-qtd responder" aria-hidden="true">{zap.quantos}</span>}
      </button>
      <PedidosDeAtendimento vm={zap} aceitar={j.aceitar} />
      {/* com a janela à vista, a mensagem nova já aparece na lista: sem o aviso */}
      {/* só o cartão que está na tela cobre o aviso: desligado, a mensagem de quem espera o aceite ficaria sem aviso nenhum */}
      {!aberta && !cartaoDePedidosAparece(comPedidos, zap) && <AvisoDoCliente vm={zap} abrir={j.abrirConversa} />}
      {/* 21/12/2026 ("a pessoa não pode mexer na tela do fundo enquanto mexe no popup"): com a janela aberta, um véu cobre o
          nads atrás; clicar nele não faz nada, e a tela do fundo não rola */}
      {aberta && <div className="zap-janela-veu" aria-hidden="true" />}
      {estado !== 'fechada' && (
        <section className={'zap zap-janela' + (fechando ? ' fechando' : '')} role="dialog" aria-label="Nadszap">
          <header className="zap-janela-topo">
            {/* 21/12/2026: "coloca o nome de Nadszap"; o logo é o balão do WhatsApp com o N do nads (LogoNadszap) */}
            <LogoNadszap />
            <b className="zap-janela-titulo zap-nadszap">Nads<span>zap</span></b>
            <BotaoDoZap icone="fechar" rotulo="Fechar" onClick={fechar} />
          </header>
          {aberta && <NaEspera><ModuloWhatsapp zap={zap} busca={j.busca} setBusca={j.setBusca} /></NaEspera>}
        </section>
      )}
    </>
  );
}
