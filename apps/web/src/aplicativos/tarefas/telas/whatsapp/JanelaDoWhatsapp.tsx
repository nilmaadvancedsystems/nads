// A janela do WhatsApp (19/12/2026: "quero que o whatsapp fique mais integrado, saia de um módulo e vire um popup"): o botão do
// WhatsApp no canto, ao lado do balão do suporte, abre por cima de qualquer tela a mesma tela do módulo de antes (a lista e a
// conversa lado a lado). Minimizada, vira a barra do lado dos botões e a pessoa segue trabalhando. O cartão dos pedidos de
// atendimento e o aviso de mensagem nova, que moravam no balão, ficam aqui.
import { LogoWhatsApp } from '@nads/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PedidosDeAtendimento } from '../suporte/AtendimentoDoZap';
import { BotaoDoZap } from '../suporte/BasicosDoZap';
import { AvisoDoCliente } from '../suporte/ClientesNoWhatsapp';
import { ModuloWhatsapp } from './ModuloWhatsapp';
import { JANELA_VISIVEL, useJanelaDoWhatsapp } from './useJanelaDoWhatsapp';

/** o que está aberto por cima dentro da janela (menu, véu, diálogo): aí o Esc é dele, não da janela; a janela da página só se
 * estiver à vista (19/12/2026: a deixada numa aba escondida travava o Esc). 19/12/2026: também os menus e seletores do nads, fora
 * da janela (o Esc que os fecha não fecha o WhatsApp), e o áudio sendo gravado */
const POR_CIMA = '.zap-visor, .zap-janela .zap-menu.aberto, .zap-janela .zap-veu, .zap-ponteiro, .zap-janela [role="dialog"], .zap-janela [role="menu"], .zap-janela [role="listbox"], .zap-janela .zap-emojis, .zap-janela .zap-gravando.perigo, .popover:not(.cat-parado), [aria-haspopup][aria-expanded="true"], ' + JANELA_VISIVEL;
/** as teclas Esc que chegaram com algo por cima (a foto em tela cheia fica fora da janela, por isso o .zap-visor acima) */
const TECLAS_DE_QUEM_ESTAVA_POR_CIMA = new WeakSet<Event>();
/** 21/12/2026 ("faça o pop up sair da bolinha do whatsapp como se tivesse só expandindo"): o tempo de a janela voltar para a bolinha
 * ao fechar (o mesmo da animação .zap-janela.fechando no nads.css) */
const VOLTAR_PARA_A_BOLINHA_MS = 180;

export function JanelaDoWhatsapp() {
  const j = useJanelaDoWhatsapp();
  const { zap, estado } = j;
  const aberta = estado === 'aberta';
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
  const abrir = () => { clearTimeout(relogio.current); setFechando(false); j.abrir(); };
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
  if (!zap.disponivel) return null;
  return (
    <>
      <button type="button" className={'btn suporte-botao-mesa zap-bolinha' + (aberta ? ' virou-janela' : '')} aria-expanded={aberta}
        title={aberta ? 'Fechar o WhatsApp' : zap.quantos ? 'Tem cliente esperando resposta no WhatsApp' : 'WhatsApp dos clientes'} aria-label={aberta ? 'Fechar o WhatsApp' : 'Abrir o WhatsApp'}
        onClick={aberta && !fechando ? fechar : abrir}>
        <LogoWhatsApp />
        {!aberta && zap.quantos > 0 && <span className="suporte-botao-qtd responder" aria-hidden="true">{zap.quantos}</span>}
      </button>
      <PedidosDeAtendimento vm={zap} aceitar={j.aceitar} />
      {/* com a janela à vista, a mensagem nova já aparece na lista: sem o aviso */}
      {!aberta && !zap.pedidos.length && <AvisoDoCliente vm={zap} abrir={j.abrirConversa} />}
      {estado !== 'fechada' && (
        <section className={'zap zap-janela' + (fechando ? ' fechando' : '')} role="dialog" aria-label="WhatsApp">
          <header className="zap-janela-topo">
            <LogoWhatsApp />
            <b className="zap-janela-titulo">WhatsApp</b>
            <BotaoDoZap icone="fechar" rotulo="Fechar" onClick={fechar} />
          </header>
          {aberta && <ModuloWhatsapp zap={zap} busca={j.busca} setBusca={j.setBusca} />}
        </section>
      )}
    </>
  );
}
