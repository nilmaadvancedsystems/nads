// O "Chamar na mesa" em toda tela da Tarefas (10/12/2026; a novidade 'chamar-na-mesa', só no modo desenvolvedor): os avisos do
// supervisor (o som, a aba piscando, a notificação do sistema e o número no ícone do app), o cartão no canto com Já vou e os
// tempos (1, 5 e 10 min), o cartão do júnior com o andamento e o Entendido, e a janela de chamar. Passado o tempo que o supervisor
// pediu sem o júnior marcar Entendido, tudo dispara de novo sozinho (tarefas.mesa.precisaAvisar).
import { tarefas, entregas } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { chamarAtencaoDaJanela, fecharNotificacoes, notificar, numeroNoIcone, pararDePiscar, pedirPermissao, piscarAba, prepararSom, tocar } from './alertaDaMesa';
import { JanelaDeChamar, SeloDaChamada } from './JanelaDeChamar';
import { abrirChamarNaMesa, useJanelaDaMesaAberta, useMesaDoTreino, type VmDaMesa } from './useMesaDoTreino';
import { abrirPopupDoPerfil } from './estadoDoPopup';

const m = tarefas.mesa;
type Chamada = tarefas.mesa.ChamadaNaMesa;
const REPETIR_O_SOM_MS = 20_000;
const primeiro = (n: string) => n.trim().split(/\s+/)[0] || n;

/** Os avisos do supervisor: tocam na chamada nova e quando o tempo pedido acaba; param quando ele responde. */
function useAlertaDaMesa(vm: VmDaMesa) {
  const avisadas = useRef(new Set<string>());
  const pendentes = vm.recebidas.filter(c => m.precisaAvisar(c, vm.agora));
  const marcas = pendentes.map(c => m.marcaDoAviso(c, vm.agora)!).join('|');

  // o som e a permissão das notificações ficam prontos no primeiro clique (o navegador só deixa assim)
  useEffect(() => {
    if (!vm.supervisiona) return;
    const parar = prepararSom();
    const pedir = () => pedirPermissao();
    window.addEventListener('pointerdown', pedir, { once: true });
    return () => { parar(); window.removeEventListener('pointerdown', pedir); };
  }, [vm.supervisiona]);

  useEffect(() => {
    const novas = pendentes.filter(c => !avisadas.current.has(m.marcaDoAviso(c, vm.agora)!));
    for (const c of novas) {
      avisadas.current.add(m.marcaDoAviso(c, vm.agora)!);
      const estourou = c.estado === 'vindo';
      notificar(c.id, estourou ? 'O tempo acabou: ' + primeiro(c.juniorNome) + ' ainda espera' : primeiro(c.juniorNome) + ' chamou você na mesa',
        c.texto ? c.texto.slice(0, 160) : 'Sem detalhar a dúvida.', abrirPopupDoPerfil);
    }
    if (novas.length) { tocar(); chamarAtencaoDaJanela(); }
    fecharNotificacoes(new Set(pendentes.map(c => c.id)));
    numeroNoIcone(pendentes.length);
    if (!pendentes.length) { pararDePiscar(); return; }
    piscarAba(pendentes.length === 1 ? primeiro(pendentes[0].juniorNome) + ' chamou na mesa' : pendentes.length + ' chamadas na mesa');
    // repete o som enquanto ninguém responde (para quem saiu de perto ou está com outra janela na frente)
    const r = window.setInterval(tocar, REPETIR_O_SOM_MS);
    return () => window.clearInterval(r);
  // as marcas dizem tudo (a chamada nova e cada estouro do tempo)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marcas]);

  // saiu da tela (desligou a novidade, trocou de conta): devolve a aba como era
  useEffect(() => () => { pararDePiscar(); numeroNoIcone(0); fecharNotificacoes(new Set()); }, []);
}

/** Os botões da resposta do supervisor: Já vou, 1, 5 e 10 min. */
export function RespostaDoSupervisor({ vm, c, compacta }: { vm: VmDaMesa; c: Chamada; compacta?: boolean }) {
  return (
    <div className={'mesa-resposta' + (compacta ? ' compacta' : '')} role="group" aria-label={'Responder a ' + c.juniorNome}>
      <button type="button" className="btn btn-primary" onClick={() => void vm.responder(c.id, 'agora')}><Icone nome="check" />Já vou</button>
      {m.TEMPOS_DO_SUPERVISOR.map(t => (
        <button key={t} type="button" className="btn btn-outline" title={'Vou em ' + t + ' min; se ' + primeiro(c.juniorNome) + ' não marcar Entendido, aviso de novo'}
          onClick={() => void vm.responder(c.id, t)}><Icone nome="clock" />{t} min</button>
      ))}
    </div>
  );
}

/** O print marcado da chamada, grande. */
export function VerOPrint({ vm, c, fechar }: { vm: VmDaMesa; c: Chamada; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fechar);
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  useEffect(() => { let vivo = true; void vm.imagem(c.id).then(x => { if (vivo) setSrc(x); }).catch(() => { if (vivo) setSrc(null); }); return () => { vivo = false; }; }, [vm, c.id]);
  return (
    <div className="modal-overlay">
      <div ref={ref} className="modal mesa-ver-print" role="dialog" aria-modal="true" aria-label={'O print de ' + c.juniorNome}>
        <header className="mesa-janela-topo">
          <div><h3>O print de {primeiro(c.juniorNome)}</h3>{c.texto && <p className="hint">{c.texto}</p>}</div>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="mesa-janela-corpo">
          {src === undefined ? <p className="hint">Abrindo o print…</p> : src ? <img src={src} alt={'Print marcado por ' + c.juniorNome} /> : <p className="hint">{c.imagemRemovidaEm ? entregas.ANEXO_REMOVIDO + '.' : 'O print não chegou.'}</p>}
        </div>
      </div>
    </div>
  );
}

/** Uma chamada para o supervisor: quem, a dúvida, o print e a resposta (no cartão do canto e no popup da foto). */
export function ChamadaRecebida({ vm, c, compacta }: { vm: VmDaMesa; c: Chamada; compacta?: boolean }) {
  const [vendo, setVendo] = useState(false);
  const pede = m.precisaAvisar(c, vm.agora);
  return (
    <div className={'mesa-recebida' + (pede ? ' pede' : '')}>
      <div className="mesa-recebida-topo">
        <span className="mesa-avatar" aria-hidden="true">{primeiro(c.juniorNome).slice(0, 1)}</span>
        <div className="mesa-recebida-quem">
          <b>{c.juniorNome}</b>
          <span className="hint">{m.fraseParaOSupervisor(c, vm.agora)}</span>
        </div>
        <SeloDaChamada c={c} agora={vm.agora} />
      </div>
      {c.texto && <p className="mesa-recebida-texto">{c.texto}</p>}
      {c.temImagem && <button type="button" className="btn btn-sm btn-ghost mesa-ver" onClick={() => setVendo(true)}><Icone nome="imagem" />Ver o print marcado</button>}
      {(pede || c.estado === 'vindo') && <RespostaDoSupervisor vm={vm} c={c} compacta={compacta} />}
      {vendo && <VerOPrint vm={vm} c={c} fechar={() => setVendo(false)} />}
    </div>
  );
}

/** O cartão do júnior no canto: como está a chamada dele e o Entendido. */
function CartaoDoJunior({ vm, c }: { vm: VmDaMesa; c: Chamada }) {
  return (
    <div className="mesa-cartao junior" role="status" aria-live="polite">
      <div className="mesa-cartao-topo">
        <Icone nome="mao" />
        <b>Chamada na mesa</b>
        <SeloDaChamada c={c} agora={vm.agora} />
      </div>
      <p className="mesa-cartao-frase">{m.fraseParaOJunior(c, vm.agora)}</p>
      <div className="mesa-cartao-pe">
        <button type="button" className="btn btn-sm btn-ghost" onClick={abrirChamarNaMesa}>Ver</button>
        <span className="tarefas-barra-espaco" />
        <button type="button" className="btn btn-sm btn-primary" onClick={() => void vm.encerrar(c.id, 'entendido')}><Icone nome="checkCircle" />Entendido</button>
      </div>
    </div>
  );
}

export function MesaDoTreino() {
  const vm = useMesaDoTreino();
  const janela = useJanelaDaMesaAberta();
  useAlertaDaMesa(vm);
  if (!vm.ligada) return null;
  const pedem = vm.recebidas.filter(c => m.precisaAvisar(c, vm.agora));
  return (
    <>
      {(pedem.length > 0 || (vm.minha && !janela)) && (
        <div className="mesa-cartoes">
          {pedem.map(c => (
            <div key={c.id} className="mesa-cartao supervisor" role="alert">
              <ChamadaRecebida vm={vm} c={c} />
            </div>
          ))}
          {vm.minha && !janela && <CartaoDoJunior vm={vm} c={vm.minha} />}
        </div>
      )}
      {janela && vm.souJunior && <JanelaDeChamar vm={vm} />}
    </>
  );
}
