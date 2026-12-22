// A janela das Anotações (21/12/2026, o dono: "deixa no estilo popup"): o botão do topo, à direita do ponto, abre por cima de
// qualquer tela as páginas da pessoa e a página aberta, lado a lado, como a janela do WhatsApp. Um véu cobre o nads atrás; o X,
// o Esc e o próprio botão fecham. O que não foi salvo vai para o banco ao fechar, e a página volta aberta da próxima vez.
// Montada uma vez na casca (AppTarefas); o miolo (ModuloAnotacoes) só existe com a janela aberta.
import { BotaoFechar, Esqueleto, Icone } from '@nads/ui';
import { useEffect } from 'react';
import { useNovidade } from '../../../../comum/novidades';
import { NaEspera, pedaco, preCarregar } from '../../../../comum/pedaco';
import { janelaDasAnotacoes, useJanelaDasAnotacoesAberta } from './estadoDaJanela';
import './anotacoes.css';

// o miolo num pedaço à parte, fora do pacote inicial; vem em segundo plano pouco depois de abrir o nads
const carregarModulo = () => import('./ModuloAnotacoes');
const ModuloAnotacoes = pedaco(carregarModulo, 'ModuloAnotacoes');

/** o que está aberto por cima dentro da janela (o menu do bloco, o da página): aí o Esc é dele, não da janela */
const POR_CIMA = '.anot-janela [aria-expanded="true"], .anot-janela .popover';

export function JanelaDasAnotacoes() {
  const ligada = useNovidade('anotacoes');
  const aberta = useJanelaDasAnotacoesAberta() && ligada;
  useEffect(() => (ligada ? preCarregar([carregarModulo]) : undefined), [ligada]);
  // o Esc fecha só sem menu aberto (olhado antes de o menu tratar a tecla e sumir)
  useEffect(() => {
    if (!aberta) return;
    let deMenu = false;
    const antes = (e: KeyboardEvent) => { if (e.key === 'Escape') deMenu = !!document.querySelector(POR_CIMA); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !deMenu && !e.defaultPrevented) janelaDasAnotacoes.fechar(); };
    window.addEventListener('keydown', antes, true);
    window.addEventListener('keydown', tecla);
    return () => { window.removeEventListener('keydown', antes, true); window.removeEventListener('keydown', tecla); };
  }, [aberta]);
  // com a janela aberta, a roda do mouse não rola o nads atrás (dentro da janela e dos menus dela, rola normal)
  useEffect(() => {
    if (!aberta) return;
    const segurar = (e: Event) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (!alvo || !alvo.closest('.anot-janela, .popover, .modal-overlay')) e.preventDefault();
    };
    window.addEventListener('wheel', segurar, { passive: false });
    window.addEventListener('touchmove', segurar, { passive: false });
    return () => { window.removeEventListener('wheel', segurar); window.removeEventListener('touchmove', segurar); };
  }, [aberta]);
  if (!aberta) return null;
  return (
    <>
      <div className="anot-janela-veu" aria-hidden="true" onClick={janelaDasAnotacoes.fechar} />
      <section className="anot-janela" role="dialog" aria-label="Anotações">
        <header className="anot-janela-topo">
          <Icone nome="lapis" width={18} height={18} />
          <b className="anot-janela-titulo">Anotações</b>
          <span className="anot-janela-sub">Só você vê</span>
          <BotaoFechar onClick={janelaDasAnotacoes.fechar} />
        </header>
        <NaEspera espera={<div className="anot-carregando"><Esqueleto linhas={6} /></div>}><ModuloAnotacoes /></NaEspera>
      </section>
    </>
  );
}
