// As notificações na foto de perfil, em popup (Vitor, 10/12/2026: "essa aba de notificações eu quero trocar para a foto de perfil
// e em formato de popup"; a novidade 'chamar-na-mesa'). Clicando na foto, no alto: as chamadas na mesa (o supervisor responde
// ali mesmo; o júnior vê a dele e chama), os comunicados mais novos do escritório com o "Ver todas", e o que já ficava no menu
// da foto (Minha conta, Minhas tarefas, o modo desenvolvedor e sair). O número vermelho na foto: as chamadas esperando resposta.
import { tarefas, usuarios } from '@nads/core';
import { Icone, type NomeIcone } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { ChamadaRecebida } from './MesaDoTreino';
import { pararDePiscar, piscarAba, tocar } from './alertaDaMesa';
import { SeloDaChamada } from './JanelaDeChamar';
import { abrirCentralDeNotificacoes, mudarPopupDoPerfil, usePopupDoPerfilAberto } from './estadoDoPopup';
import { abrirChamarNaMesa, useComunicadosRecentes, useMesaDoTreino, useNotificacoesPendentes } from './useMesaDoTreino';

const m = tarefas.mesa;
export interface ItemDoPerfil { rotulo: string; icone: NomeIcone; marcado?: boolean; onClick: () => void }

export function PopupDoPerfil({ nome, foto, itens }: { nome: string; foto: string | null; itens: (ItemDoPerfil | 'separador')[] }) {
  const aberto = usePopupDoPerfilAberto();
  const vm = useMesaDoTreino();
  const comunicados = useComunicadosRecentes();
  const caixa = useRef<HTMLDivElement>(null);
  const fechar = () => mudarPopupDoPerfil(false);

  // fecha clicando fora ou no Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      // as janelas que o popup abre (o print) ficam por cima: clicar nelas não fecha
      if (caixa.current?.contains(alvo) || alvo?.closest?.('.modal-overlay')) return;
      fechar();
    };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-overlay')) fechar(); };
    window.addEventListener('pointerdown', fora, { capture: true });
    window.addEventListener('keydown', tecla);
    return () => { window.removeEventListener('pointerdown', fora, { capture: true }); window.removeEventListener('keydown', tecla); };
  }, [aberto]);

  const pendentes = vm.pedemResposta;
  // o sino à esquerda da foto, com o número do que espera a pessoa; abre as Notificações do Início
  const noSino = useNotificacoesPendentes(pendentes);
  // com notificação esperando, a aba pisca (o título e o ícone), para quem está sem som no PC (Vitor, 10/12/2026: "se tiver
  // notificacoes o icone do navegador pisca, caso ele nao tenha som no pc"); chegou uma nova, toca o som escolhido na central
  const antes = useRef(noSino);
  useEffect(() => {
    if (noSino > antes.current) tocar();
    antes.current = noSino;
    if (noSino > 0) piscarAba(noSino === 1 ? '1 notificação' : noSino + ' notificações', 'notificacoes');
    else pararDePiscar('notificacoes');
  }, [noSino]);
  useEffect(() => () => pararDePiscar('notificacoes'), []);
  const temChamadas = vm.recebidas.length > 0 || !!vm.minha || vm.souJunior;
  return (
    <div ref={caixa} className="perfil-popup-lugar">
      <button type="button" className="perfil-sino" title={noSino ? noSino + ' notificaç' + (noSino > 1 ? 'ões' : 'ão') + ' esperando você' : 'Notificações'}
        aria-label={'Notificações' + (noSino ? ', ' + noSino + ' esperando você' : '')} onClick={() => { abrirCentralDeNotificacoes(); }}>
        <Icone nome="sino" />
        {noSino > 0 && <span className="perfil-popup-numero" aria-hidden="true">{noSino > 99 ? '99+' : noSino}</span>}
      </button>
      <button type="button" className={'gh-avatar perfil-popup-botao' + (aberto ? ' ativo' : '')} aria-haspopup="dialog" aria-expanded={aberto}
        title={nome + (pendentes ? ' · ' + pendentes + ' chamada' + (pendentes > 1 ? 's' : '') + ' esperando você' : ' · notificações')}
        onClick={() => mudarPopupDoPerfil(!aberto)}>
        {foto ? <img className="gh-avatar-foto" src={foto} alt="" /> : usuarios.iniciais(nome)}
      </button>
      {aberto && (
        <div className="perfil-popup" role="dialog" aria-label="Notificações">
          <header className="perfil-popup-topo">
            <span className="gh-avatar perfil-popup-foto" aria-hidden="true">{foto ? <img className="gh-avatar-foto" src={foto} alt="" /> : usuarios.iniciais(nome)}</span>
            <div><b>{nome}</b><span className="hint">Notificações</span></div>
          </header>
          <div className="perfil-popup-corpo">
            {temChamadas && (
              <section className="perfil-popup-secao">
                <h4><Icone nome="mao" width={14} height={14} />Chamadas na mesa</h4>
                {vm.recebidas.map(c => <ChamadaRecebida key={c.id} vm={vm} c={c} compacta />)}
                {vm.minha && (
                  <button type="button" className="perfil-popup-item" onClick={() => { fechar(); abrirChamarNaMesa(); }}>
                    <Icone nome="mao" />
                    <span className="perfil-popup-item-texto"><b>Sua chamada</b><span className="hint">{m.fraseParaOJunior(vm.minha, vm.agora)}</span></span>
                    <SeloDaChamada c={vm.minha} agora={vm.agora} />
                  </button>
                )}
                {vm.souJunior && !vm.minha && (
                  <button type="button" className="btn btn-outline perfil-popup-chamar" onClick={() => { fechar(); abrirChamarNaMesa(); }}><Icone nome="mao" />Chamar na mesa</button>
                )}
                {vm.supervisiona && !vm.recebidas.length && <p className="hint perfil-popup-vazio">Nenhuma chamada esperando você.</p>}
              </section>
            )}
            <section className="perfil-popup-secao">
              <h4><Icone nome="sino" width={14} height={14} />Notificações</h4>
              {comunicados.length ? comunicados.map(a => (
                <button key={a.id} type="button" className="perfil-popup-item" onClick={() => { abrirCentralDeNotificacoes(); }}>
                  <Icone nome={a.icone} />
                  <span className="perfil-popup-item-texto"><b>{a.titulo}</b><span className="hint">{a.fixado ? 'Fixado · ' : ''}{a.por} · {a.quando}</span></span>
                </button>
              )) : <p className="hint perfil-popup-vazio">Nada novo.</p>}
              <button type="button" className="btn btn-ghost perfil-popup-todas" onClick={() => { abrirCentralDeNotificacoes(); }}>Ver todas as notificações<Icone nome="chevronRight" /></button>
            </section>
          </div>
          <nav className="perfil-popup-menu" aria-label="Conta">
            {itens.map((i, k) => i === 'separador' ? <hr key={k} /> : (
              <button key={i.rotulo} type="button" className="perfil-popup-menu-item" aria-pressed={i.marcado} onClick={() => { fechar(); i.onClick(); }}>
                <Icone nome={i.icone} />{i.rotulo}{i.marcado && <Icone nome="check" className="perfil-popup-marcado" />}
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
