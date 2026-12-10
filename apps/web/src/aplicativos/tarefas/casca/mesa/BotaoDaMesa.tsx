// O botão "Chama" (o Chamar na mesa; desde 10/12/2026 para todo colaborador, não só o júnior; antes, Vitor, 10/12/2026: "no início e no menu lateral vai ter algo para chamar"): na
// gaveta ☰, logo abaixo do Início, e na fileira do alto do Início (contornado: o botão principal da fileira continua o último).
// Com uma chamada aberta, mostra como ela está. E ao lado do X do suporte aberto (Vitor, 10/12/2026: "quando ele abre o suporte,
// aparece outro botão do lado do X; apertando o X, fecha os dois e fica só o botão do suporte"). O ícone é a mão levantada.
import { tarefas } from '@nads/core';
import { Icone } from '@nads/ui';
import { abrirChamarNaMesa, useMesaDoTreino } from './useMesaDoTreino';

const m = tarefas.mesa;

export function ItemDaMesaNaGaveta({ fechar }: { fechar: () => void }) {
  const vm = useMesaDoTreino();
  if (!vm.podeChamar) return null;
  const r = vm.minha ? m.rotuloDoEstado(vm.minha, vm.agora) : null;
  return (
    <button className="drawer-item drawer-mesa" type="button" onClick={() => { fechar(); abrirChamarNaMesa(); }}>
      <span className="drawer-app-icone" aria-hidden="true"><Icone nome="mao" /></span>Chama
      {r && <span className="menu-contador drawer-contador" title={m.fraseParaOJunior(vm.minha!, vm.agora)}>{r.texto}</span>}
    </button>
  );
}

/** O botão redondo ao lado do X do suporte aberto (o balão do suporte só o mostra aberto). */
export function BotaoDaMesaNoSuporte() {
  const vm = useMesaDoTreino();
  if (!vm.podeChamar) return null;
  const r = vm.minha ? m.rotuloDoEstado(vm.minha, vm.agora) : null;
  const dica = vm.minha ? 'Chamada: ' + m.fraseParaOJunior(vm.minha, vm.agora) : 'Chama: chamar ' + (vm.supervisor?.nome || 'o supervisor') + ' até a sua mesa';
  return (
    <button type="button" className={'btn suporte-botao-mesa' + (r ? ' com-chamada' : '')} onClick={abrirChamarNaMesa} title={dica} aria-label={dica}>
      <Icone nome="mao" />
      {r && <span className="suporte-botao-mesa-estado" aria-hidden="true" />}
    </button>
  );
}

export function BotaoDaMesaNoInicio() {
  const vm = useMesaDoTreino();
  if (!vm.podeChamar) return null;
  const r = vm.minha ? m.rotuloDoEstado(vm.minha, vm.agora) : null;
  return (
    <button type="button" className={'btn btn-outline mesa-botao-inicio' + (r ? ' com-chamada' : '')} onClick={abrirChamarNaMesa}
      title={vm.minha ? m.fraseParaOJunior(vm.minha, vm.agora) : 'Chamar ' + (vm.supervisor?.nome || 'o supervisor') + ' na sua mesa'}>
      <Icone nome="mao" />{r ? 'Chamada: ' + r.texto : 'Chama'}
    </button>
  );
}
