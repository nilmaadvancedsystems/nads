// O painel da direita do Drive, como o painel de visualização do Explorador do Windows (31/12/2026): o clique no arquivo mostra
// aqui, ao lado da lista, sem abrir janela. Abrir maior (ou o duplo clique na lista) leva para a janela; Baixar pede ao robô.
import { Icone } from '@nads/ui';
import { useState, type RefObject } from 'react';
import { CorpoDoArquivo } from '../../../cliente/partes/JanelaDoArquivo';
import type { VmDrive } from './useExploradorDoDrive';
import { Folha } from './VisualizadorDePlanilha';

function PlanilhaNoPainel({ dados }: { dados: NonNullable<VmDrive['planilha']>['dados'] }) {
  const [ativa, setAtiva] = useState(0);
  return (
    <>
      <div key={ativa} className="planilha-folha" tabIndex={0}><Folha aba={dados.abas[ativa]} /></div>
      {dados.abas.length > 1 && (
        <div className="planilha-abas" role="tablist" aria-label="Abas da planilha">
          {dados.abas.map((a, i) => <button key={a.nome} type="button" role="tab" aria-selected={i === ativa} className="btn btn-ghost btn-sm" onClick={() => setAtiva(i)}>{a.nome}</button>)}
        </div>
      )}
    </>
  );
}

export function PainelDaPrevia({ vm, caixa, altura, abrirMaior, baixar }: { vm: VmDrive; caixa: RefObject<HTMLElement | null>; altura?: number; abrirMaior: () => void; baixar: (id: string) => void }) {
  const nome = vm.planilha?.nome ?? vm.arquivo?.arquivo.nome;
  return (
    <aside ref={caixa} className={'drive-previa' + (vm.abrindo ? ' abrindo' : '')} aria-label="Visualização do arquivo" aria-busy={!!vm.abrindo} style={altura ? { height: altura } : undefined}>
      {nome ? (
        <>
          <header>
            <b title={nome}>{nome}</b>
            <button type="button" className="icon-btn" title="Abrir maior" aria-label="Abrir maior" onClick={abrirMaior}><Icone nome="maximizar" /></button>
            <button type="button" className="icon-btn" title="Baixar" aria-label={'Baixar ' + nome} onClick={() => baixar(vm.abertoId)}><Icone nome="download" /></button>
          </header>
          {vm.planilha ? <PlanilhaNoPainel key={vm.planilha.id} dados={vm.planilha.dados} /> : <CorpoDoArquivo arquivo={vm.arquivo!.arquivo} />}
        </>
      ) : <p className="hint">{vm.abrindo ? 'Abrindo…' : 'Selecione um arquivo para visualizar.'}</p>}
    </aside>
  );
}
