// O painel da direita do Drive, como o painel de visualização do Explorador do Windows (31/12/2026): o clique no arquivo mostra
// aqui, ao lado da lista, sem abrir janela. Abrir maior (ou o duplo clique na lista) leva para a janela; Baixar pede ao robô.
// O zoom (31/12/2026: "zoom aqui"): os botões − e + ou o Ctrl com a rodinha; o meio do que se via continua no meio.
import { Icone } from '@nads/ui';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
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

const ZOOMS = [50, 75, 100, 125, 150, 200, 250, 300, 400];

/** O zoom do arquivo aberto; cada arquivo começa em 100% (a largura do painel). */
function useZoom(caixa: RefObject<HTMLElement | null>, id: string) {
  const [estado, setEstado] = useState({ id, zoom: 100 });
  const zoom = estado.id === id ? estado.zoom : 100;
  const meio = useRef<{ x: number; y: number } | null>(null);
  const rolagem = () => caixa.current?.querySelector<HTMLElement>('.cli-arquivo-paginas, .cli-arquivo-texto, .planilha-folha') ?? caixa.current?.querySelector<HTMLElement>('.cli-arquivo-corpo') ?? null;
  const mudar = (novo: number) => {
    const el = rolagem();
    if (el) meio.current = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight };
    setEstado({ id, zoom: novo });
  };
  const passo = (sentido: 1 | -1) => {
    const novo = sentido > 0 ? ZOOMS.find(z => z > zoom) : ZOOMS.filter(z => z < zoom).pop();
    if (novo) mudar(novo);
  };
  useLayoutEffect(() => {
    const el = rolagem(), m = meio.current;
    meio.current = null;
    if (!el || !m) return;
    el.scrollLeft = m.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = m.y * el.scrollHeight - el.clientHeight / 2;
  });
  // o Ctrl com a rodinha é do painel, não da página: precisa do ouvinte que pode impedir o do navegador
  const girar = useRef(passo);
  girar.current = passo;
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    let ultimo = 0;
    const roda = (ev: WheelEvent) => {
      if (!ev.ctrlKey) return;
      ev.preventDefault();
      // o touchpad manda dezenas por gesto: um passo por vez
      if (!ev.deltaY || ev.timeStamp - ultimo < 80) return;
      ultimo = ev.timeStamp;
      girar.current(ev.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', roda, { passive: false });
    return () => el.removeEventListener('wheel', roda);
  }, [caixa]);
  return { zoom, passo, normal: () => mudar(100) };
}

export function PainelDaPrevia({ vm, caixa, altura, abrirMaior, baixar }: { vm: VmDrive; caixa: RefObject<HTMLElement | null>; altura?: number; abrirMaior: () => void; baixar: (id: string) => void }) {
  const { zoom, passo, normal } = useZoom(caixa, vm.abertoId);
  const a = vm.arquivo?.arquivo;
  // o PDF de muitas páginas fica no leitor do navegador, que tem o zoom dele
  const comZoom = !!vm.planilha || !!a && (!!a.paginas?.length || a.texto !== undefined || a.tipo.startsWith('image/'));
  const nome = vm.planilha?.nome ?? vm.arquivo?.arquivo.nome;
  return (
    <aside ref={caixa} className={'drive-previa' + (vm.abrindo ? ' abrindo' : '') + (zoom !== 100 ? ' com-zoom' : '')} aria-label="Visualização do arquivo" aria-busy={!!vm.abrindo} style={{ ...(altura ? { height: altura } : {}), '--zoom': zoom / 100 } as CSSProperties}>
      {nome ? (
        <>
          <header>
            <b title={nome}>{nome}</b>
            {comZoom && (
              <span className="drive-zoom" role="group" aria-label="Zoom">
                <button type="button" title="Diminuir" aria-label="Diminuir o zoom" disabled={zoom <= ZOOMS[0]} onClick={() => passo(-1)}>−</button>
                <button type="button" className="drive-zoom-valor" title="Voltar para 100%" aria-live="polite" onClick={normal}>{zoom}%</button>
                <button type="button" title="Aumentar" aria-label="Aumentar o zoom" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => passo(1)}>+</button>
              </span>
            )}
            <button type="button" className="icon-btn" title="Abrir maior" aria-label="Abrir maior" onClick={abrirMaior}><Icone nome="maximizar" /></button>
            <button type="button" className="icon-btn" title="Baixar" aria-label={'Baixar ' + nome} onClick={() => baixar(vm.abertoId)}><Icone nome="download" /></button>
          </header>
          {vm.planilha ? <PlanilhaNoPainel key={vm.planilha.id} dados={vm.planilha.dados} /> : <CorpoDoArquivo arquivo={vm.arquivo!.arquivo} />}
        </>
      ) : <p className="hint">{vm.abrindo ? 'Abrindo…' : 'Selecione um arquivo para visualizar.'}</p>}
    </aside>
  );
}
