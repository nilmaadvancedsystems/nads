// As notificações na foto de perfil, em popup (Vitor, 10/12/2026: "essa aba de notificações eu quero trocar para a foto de perfil
// e em formato de popup"). Clicando na foto, no alto: as notificações de hoje e o que já ficava no menu da foto (Minha conta,
// Minhas tarefas, o modo desenvolvedor e sair). O número vermelho no sino: os comunicados que esperam o Recebido.
import { usuarios } from '@nads/core';
import { Icone, type NomeIcone } from '@nads/ui';
import { useState, useEffect, useRef } from 'react';
import { useNovidade } from '../../../../comum/novidades';
import { NotificacoesDeHoje } from '../../telas/inicio/NotificacoesDeHoje';
import { ContadorDaCaixa } from '../../telas/inicio/ContadorDaCaixa';
import { pararDePiscar, pedirPermissao, piscarAba, tocar } from './alertaDaMesa';
import { abrirCentralDeNotificacoes, mudarPopupDoPerfil, usePopupDoPerfilAberto } from './estadoDoPopup';
import { AtalhoDoStatus, BolinhaDoStatus, MeuStatus } from '../../telas/status/StatusDaPessoa';
import { useMeuStatus } from '../../telas/status/useStatus';
import { useNotificacoesPendentes } from './useNotificacoesPendentes';

/** numero: ao lado do rótulo (os pedidos do Suporte em aberto, 21/12/2026) */
export interface ItemDoPerfil { rotulo: string; icone: NomeIcone; marcado?: boolean; numero?: number; onClick: () => void }

export function PopupDoPerfil({ nome, foto, itens }: { nome: string; foto: string | null; itens: (ItemDoPerfil | 'separador')[] }) {
  const aberto = usePopupDoPerfilAberto();
  const comHoje = useNovidade('hoje-no-perfil');
  const caixa = useRef<HTMLDivElement>(null);
  const comStatus = useNovidade('status-da-equipe');
  const meu = useMeuStatus(comStatus);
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
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-overlay') && !caixa.current?.querySelector('.status-meu .popover')) fechar(); };
    window.addEventListener('pointerdown', fora, { capture: true });
    window.addEventListener('keydown', tecla);
    return () => { window.removeEventListener('pointerdown', fora, { capture: true }); window.removeEventListener('keydown', tecla); };
  }, [aberto]);

  const maior = useNovidade('foto-e-sino-maiores');
  // o sino à esquerda da foto, com o número do que espera a pessoa; abre as Notificações do Início
  const daCaixa = useNovidade('sino-da-caixa');
  const pendentes = useNotificacoesPendentes();
  const [naCaixa, setNaCaixa] = useState(0);
  const noSino = daCaixa ? naCaixa : pendentes;
  const abertoEm = useRef(Date.now());
  // com notificação esperando, a aba pisca (o título e o ícone), para quem está sem som no PC (Vitor, 10/12/2026: "se tiver
  // notificacoes o icone do navegador pisca, caso ele nao tenha som no pc"); chegou uma nova, toca o som escolhido na central
  const antes = useRef(noSino);
  useEffect(() => {
    // a caixa carrega aos poucos: nos primeiros segundos o número sobe sem ser notificação nova
    if (noSino > antes.current && (!daCaixa || Date.now() - abertoEm.current > 8000)) tocar();
    antes.current = noSino;
    if (noSino > 0) piscarAba(noSino === 1 ? '1 notificação' : noSino + ' notificações', 'notificacoes');
    else pararDePiscar('notificacoes');
  }, [noSino]);
  useEffect(() => () => pararDePiscar('notificacoes'), []);
  const fotoGrande = (
    <span className="gh-avatar perfil-popup-foto" aria-hidden="true">{foto ? <img className="gh-avatar-foto" src={foto} alt="" /> : usuarios.iniciais(nome)}
      {comStatus && meu.uid && <BolinhaDoStatus status={meu.status} />}
    </span>
  );
  return (
    <div ref={caixa} className={'perfil-popup-lugar' + (maior ? ' maior' : '')}>
      {daCaixa && <ContadorDaCaixa contar={setNaCaixa} />}
      <button type="button" className={'icon-btn perfil-sino' + (daCaixa ? ' da-caixa' : '')} title={noSino ? noSino + ' notificaç' + (noSino > 1 ? 'ões' : 'ão') + (daCaixa ? ' não lida' + (noSino > 1 ? 's' : '') : ' esperando você') : 'Notificações'}
        aria-label={'Notificações' + (noSino ? ', ' + noSino + (daCaixa ? ' não lida' + (noSino > 1 ? 's' : '') : ' esperando você') : '')} onClick={() => { pedirPermissao(); abrirCentralDeNotificacoes(); }}>
        <Icone nome="sino" />
        {noSino > 0 && <span className="perfil-popup-numero" aria-hidden="true">{noSino > 9 ? '9+' : noSino}</span>}
      </button>
      <span className="perfil-com-status">
      <button type="button" className={'gh-avatar perfil-popup-botao' + (aberto ? ' ativo' : '')} aria-haspopup="dialog" aria-expanded={aberto}
        title={nome + (comStatus && meu.uid ? ' · ' + meu.status.rotulo : ' · notificações')}
        onClick={() => mudarPopupDoPerfil(!aberto)}>
        {foto ? <img className="gh-avatar-foto" src={foto} alt="" /> : usuarios.iniciais(nome)}
      </button>
      {comStatus && meu.uid && <AtalhoDoStatus vm={meu} abrir={() => mudarPopupDoPerfil(true)} />}
      </span>
      {aberto && (
        <div className={'perfil-popup' + (comStatus && meu.uid ? ' cartao' : '')} role="dialog" aria-label="Conta">
          {/* a foto com o selo; ao lado, o nome e o status embaixo dele (23/12/2026, o dono: "tira esse banner vermelho") */}
          {comStatus && meu.uid ? <MeuStatus vm={meu} nome={nome} foto={fotoGrande} /> : <header className="perfil-popup-topo">{fotoGrande}<div><b>{nome}</b></div></header>}
          {/* as notificações saíram do popup da foto (Vitor, 10/12/2026: "notificacoes da foto de perfil pode remover"): ficam no sino */}
          {/* só as de hoje voltaram (Vitor, 11/12/2026: "deixa as notificacoes de hoje"); todas, no sino */}
          {comHoje && <div className="perfil-popup-corpo"><NotificacoesDeHoje /></div>}
          <nav className="perfil-popup-menu" aria-label="Conta">
            {itens.map((i, k) => i === 'separador' ? <hr key={k} /> : (
              <button key={i.rotulo} type="button" className="perfil-popup-menu-item" aria-pressed={i.marcado} onClick={() => { fechar(); i.onClick(); }}>
                <Icone nome={i.icone} />{i.rotulo}{!!i.numero && <span className="perfil-popup-item-numero">{i.numero}</span>}{i.marcado && <Icone nome="check" className="perfil-popup-marcado" />}
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
