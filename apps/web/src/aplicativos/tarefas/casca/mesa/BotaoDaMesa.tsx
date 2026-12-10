// O botão "Chamar na mesa", só para o júnior (Vitor, 10/12/2026: "no início e no menu lateral vai ter algo para chamar"): na
// gaveta ☰, logo abaixo do Início, e na fileira do alto do Início (contornado: o botão principal da fileira continua o último).
// Com uma chamada aberta, mostra como ela está.
import { tarefas } from '@nads/core';
import { Icone } from '@nads/ui';
import { abrirChamarNaMesa, useMesaDoTreino } from './useMesaDoTreino';

const m = tarefas.mesa;

export function ItemDaMesaNaGaveta({ fechar }: { fechar: () => void }) {
  const vm = useMesaDoTreino();
  if (!vm.souJunior) return null;
  const r = vm.minha ? m.rotuloDoEstado(vm.minha, vm.agora) : null;
  return (
    <button className="drawer-item drawer-mesa" type="button" onClick={() => { fechar(); abrirChamarNaMesa(); }}>
      <span className="drawer-app-icone" aria-hidden="true"><Icone nome="atendimento" /></span>Chamar na mesa
      {r && <span className="menu-contador drawer-contador" title={m.fraseParaOJunior(vm.minha!, vm.agora)}>{r.texto}</span>}
    </button>
  );
}

export function BotaoDaMesaNoInicio() {
  const vm = useMesaDoTreino();
  if (!vm.souJunior) return null;
  const r = vm.minha ? m.rotuloDoEstado(vm.minha, vm.agora) : null;
  return (
    <button type="button" className={'btn btn-outline mesa-botao-inicio' + (r ? ' com-chamada' : '')} onClick={abrirChamarNaMesa}
      title={vm.minha ? m.fraseParaOJunior(vm.minha, vm.agora) : 'Chamar ' + (vm.supervisor?.nome || 'o supervisor') + ' na sua mesa'}>
      <Icone nome="atendimento" />{r ? 'Chamada: ' + r.texto : 'Chamar na mesa'}
    </button>
  );
}
