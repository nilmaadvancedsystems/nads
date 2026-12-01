// O robô do PC do Vitor no ⬆ do razão do banco (Vitor, 17/11/2026: "ao clicar nesse botao, desce as opcoes, importar do
// computador e o botao vitor"; "em todas as telas que tem esse botao, apos aprovarmos o robo de cada coisa"). O ComRoboDoRazao
// liga o pedido do razão da conta (useRazaoDaContaPeloRobo) e entrega ao botão de importar o item "Vitor" do menu; o
// MenuDeImportar é o ⬆ com as duas opções, para qualquer tela que ganhar o robô. Só para o dono do robô; os outros veem o ⬆ de sempre.
import { Icone, MenuSuspenso } from '@nads/ui';
import { useRef, type ReactNode } from 'react';
import { MarcaAlterdata } from '../../../conferencia/telas/importacao/partes/MarcaAlterdata';
import { useRazaoDaContaPeloRobo } from './useRazaoDaContaPeloRobo';
import { useDinamicoPeloRobo } from './useDinamicoPeloRobo';

/** O robô para o menu do ⬆: o nome no item, se está puxando e o pedir. */
export interface RoboDoImportar { rotulo: string; andando: boolean; pedir: () => void; titulo?: string; /** a barra (0 a 100) e o Cancelar */ pct?: number; cancelar?: () => void; /** clicado, o robô ainda não conectou: a barra carregando (19/11/2026) */ conectando?: boolean;
  /** quantos pedidos o robô faz antes deste (01/12/2026): a barra amarela e "Na fila" até ele começar */ fila?: number }

export function ComRoboDoRazao(p: { codigo: number | null; empresa: string; conta: string; meses: readonly string[]; importar: (f: File) => unknown; retomar?: boolean; children: (robo: RoboDoImportar | undefined) => ReactNode }) {
  const r = useRazaoDaContaPeloRobo(p);
  const robo = r.disponivel ? { rotulo: r.rotulo, andando: r.andando, pct: r.pct, conectando: r.conectando, fila: r.fila, cancelar: r.cancelar, pedir: () => { void r.pedir(); }, titulo: 'Puxar o razão da conta ' + p.conta + ' do Alterdata' } : undefined;
  return (
    <>
      {p.children(robo)}
      {r.disponivel && r.erro && <span className="ext-neg imp-robo-erro-curto" title={r.erro}>{r.erro}</span>}
    </>
  );
}

/** O ⬆ com o menu: importar do computador ou pelo robô (a marca do Alterdata e o nome). Puxando: só a rodinha. */
export function MenuDeImportar({ titulo, aceitar, travado, onArquivos, robo, grande }: { titulo: string; aceitar: string; travado: boolean; onArquivos: (fs: File[]) => void; robo: RoboDoImportar; grande?: boolean }) {
  const arquivo = useRef<HTMLInputElement>(null);
  // puxando (17/11/2026, Vitor: "coloca a opção de cancelar... coloca uma barra de progresso tbm"): a barra e o ×
  if (robo.andando) {
    // na fila (01/12/2026, Vitor: "se eu estiver esperando deixa a barra amarela, assim que liberar ele deixa verde, mas coloca a
    // descrição de fila também"): a barra amarela e quantos estão na frente; quando o robô começa este, volta a verde
    const naFila = !robo.conectando && (robo.fila || 0) > 0;
    const textoDaFila = naFila ? 'Na fila · ' + robo.fila + (robo.fila === 1 ? ' na frente' : ' na frente') : '';
    return (
      <span className={'imp-robo-mini' + (naFila ? ' na-fila' : '')} role="status"
        title={robo.conectando ? 'Conectando ao robô de ' + robo.rotulo + '…' : naFila ? 'Na fila do robô de ' + robo.rotulo + ': ' + robo.fila + (robo.fila === 1 ? ' pedido' : ' pedidos') + ' antes de ' + titulo : 'O robô de ' + robo.rotulo + ' está puxando ' + titulo}>
        {/* clicado e o robô ainda não conectou: a barra carregando, de um lado ao outro (19/11/2026) */}
        <span className={'imp-robo-barra' + (robo.conectando ? ' conectando' : '') + (naFila ? ' fila' : '')}><span style={robo.conectando || naFila ? undefined : { width: Math.max(6, robo.pct || 0) + '%' }} /></span>
        {naFila && <span className="imp-robo-fila">{textoDaFila}</span>}
        {robo.cancelar && <button type="button" className="icon-btn icon-btn-sm imp-btn" onClick={robo.cancelar} title="Cancelar: o robô para e volta o Alterdata ao ponto de antes" aria-label="Cancelar o robô"><Icone nome="x" /></button>}
      </span>
    );
  }
  return (
    <>
      <MenuSuspenso rotulo="" icone="upload" className={'icon-btn imp-btn' + (grande ? '' : ' icon-btn-sm') + (travado ? ' is-locked' : '')} semSeta direita dica={'Importar ' + titulo}
        conteudo={fechar => (
          <>
            <button type="button" className="popover-item" role="menuitem" disabled={travado} onClick={() => { fechar(); arquivo.current?.click(); }}>
              <Icone nome="upload" /><span className="popover-texto">Importar do computador</span>
            </button>
            <button type="button" className="popover-item" role="menuitem" disabled={travado} title={robo.titulo} onClick={() => { fechar(); robo.pedir(); }}>
              <MarcaAlterdata /><span className="popover-texto">{robo.rotulo}</span>
            </button>
          </>
        )} />
      <input ref={arquivo} type="file" multiple accept={aceitar} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; onArquivos(fs); }} />
    </>
  );
}

/** O mesmo para o Balancete dinâmico do período (17/11/2026). */
export function ComRoboDoDinamico(p: { codigo: number | null; empresa: string; meses: readonly string[]; importar: (f: File) => unknown; children: (robo: RoboDoImportar | undefined) => ReactNode }) {
  const r = useDinamicoPeloRobo(p);
  const robo = r.disponivel ? { rotulo: r.rotulo, andando: r.andando, pct: r.pct, conectando: r.conectando, fila: r.fila, cancelar: r.cancelar, pedir: () => { void r.pedir(); }, titulo: 'Puxar o Balancete Dinâmico do período do Alterdata' } : undefined;
  return (
    <>
      {p.children(robo)}
      {r.disponivel && r.erro && <span className="ext-neg imp-robo-erro-curto" title={r.erro}>{r.erro}</span>}
    </>
  );
}
