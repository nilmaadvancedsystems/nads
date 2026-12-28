// O Arquivo físico refeito (23/12/2026): escolhe o que a página mostra e abre as janelas por cima. Tudo o que decide está no
// useArquivoNovo.ts; cada parte fica num arquivo de partes/.
import { arquivoFisico as af } from '@nads/core';
import { Alerta, Esqueleto, Icone, Vazio, useCarregando } from '@nads/ui';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { TituloDoTopo, TrilhaDoTopo } from '../../../../../comum/topo';
import '../arquivoFisico.css';
import './comum.css';
import './arquivoFisicoNovo.css';
import { AArquivar } from './partes/AArquivar';
import { BarraDoArquivo, temEstanteAoLado } from './partes/BarraDoArquivo';
import { CadastrarCaixas } from './partes/CadastrarCaixas';
import { Devolucao } from './partes/Devolucao';
import { Estantes } from './partes/Estantes';
import { EtiquetasDasMarcadas } from './partes/EtiquetasDasMarcadas';
import { CaixasSoltas, Fileira } from './partes/Fileira';
import { JanelaDaCaixa } from './partes/JanelaDaCaixa';
import { JanelaDoEnvelopeLido } from './partes/JanelaDoEnvelopeLido';
import { LerQrCode } from './partes/LerQrCode';
import { MoverCaixas } from './partes/MoverCaixas';
import { PlacasDasFileiras } from './partes/PlacasDasFileiras';
import { Sala } from './partes/Prateleiras';
import { RespostaDaBusca } from './partes/RespostaDaBusca';
import { Retirados } from './partes/Retirados';
import { TodasAsCaixas } from './partes/TodasAsCaixas';
import { useArquivoNovo, type ArquivoNovo, type PaginaNova } from './useArquivoNovo';

/** O nome da página no topo da casca: o do menu, ou o da vista aberta. */
function tituloDaPagina(vm: ArquivoNovo): string {
  if (vm.pagina === 'arquivar') return 'A arquivar';
  if (vm.pagina === 'retirados') return 'Retirados';
  if (vm.pagina === 'devolucao') return 'Entrega ao cliente';
  if (vm.lugar) return (vm.conferencia ? 'Conferir a ' : '') + af.rotuloDoLugar(vm.lugar);
  return vm.vista === 'lista' ? 'Todas as caixas' : vm.vista === 'soltas' ? 'Sem prateleira' : 'Prateleiras';
}

/** "Prateleiras" no caminho do topo: a volta da fileira e das listas. */
function VoltaAsPrateleiras({ vm }: { vm: ArquivoNovo }) {
  // a trilha guarda a função do primeiro desenho; a de agora é que sabe se há uma conferência para perguntar antes de sair
  const agora = useRef(vm.verPrateleiras);
  useEffect(() => { agora.current = vm.verPrateleiras; });
  return <TrilhaDoTopo itens={[{ rotulo: 'Prateleiras', titulo: 'Voltar para as prateleiras', onClick: () => agora.current() }]} />;
}

export function ArquivoFisicoNovo({ pagina }: { pagina: string }) {
  // "encontrar" (o endereço antigo) cai nas prateleiras, onde está a busca
  const p: PaginaNova = pagina === 'arquivar' || pagina === 'retirados' || pagina === 'devolucao' ? pagina : 'caixas';
  const vm = useArquivoNovo(p);
  useCarregando(vm.carregando);
  const pronta = !vm.carregando && !vm.semLista;
  // o polegar alcança o pé da tela: ler o QR é o que mais se faz no celular em frente à estante
  const comLerQr = pronta && vm.estreita && vm.temCamera && !vm.conferencia && (vm.pagina === 'caixas' ? vm.vista === 'prateleiras' || vm.vista === 'fileira' : vm.pagina !== 'devolucao');
  const lerQr = () => {
    // a caixa que não apareceu ficaria no endereço, e a câmera abriria pausada
    if (vm.caixaNaoAchada) vm.hoje.fechar();
    vm.abrirLeitor();
  };
  return (
    <section className={'dp-painel af afn' + (comLerQr ? ' afn-com-pe' : '')}>
      <TituloDoTopo titulo={tituloDaPagina(vm)} />
      {(vm.lugar || vm.vista === 'lista' || vm.vista === 'soltas') && <VoltaAsPrateleiras vm={vm} />}
      {vm.carregando ? <Esqueleto linhas={6} />
        : vm.semLista ? <Vazio icone="alert" titulo="Não deu para ler as caixas" texto={vm.erro} onTentarDeNovo={vm.reler} />
          : <>
            <Avisos vm={vm} />
            <Pagina vm={vm} />
          </>}
      {vm.exemplos && <p className="hint afn-exemplos">Dados de exemplo: nada aqui é do arquivo de verdade.</p>}
      {comLerQr && !temAlgoPorCima(vm) && (
        <div className="afn-pe"><button type="button" className="btn btn-primary afn-ler" onClick={lerQr}><Icone nome="qrCode" />Ler QR code</button></div>
      )}
      {pronta && <Janelas vm={vm} />}
    </section>
  );
}

const temEnvelopePorCima = ({ hoje }: ArquivoNovo) => !!(hoje.lido || hoje.lidoInvalido || hoje.lidoSemResposta);
const temJanelaPorCima = (vm: ArquivoNovo) => temEnvelopePorCima(vm) || !!vm.hoje.aberta || !!vm.janela;
/** a caixa que não apareceu não conta: sem a câmera ela é só um aviso na página */
const temAlgoPorCima = (vm: ArquivoNovo) => vm.cameraAberta || temJanelaPorCima(vm);

/** O que a pessoa precisa saber antes da página: a leitura que falhou, a caixa que não apareceu e o que acabou de mudar de lugar. */
function Avisos({ vm }: { vm: ArquivoNovo }) {
  // durante a conferência a página é só dela; a linha volta quando ela fecha
  const movimento = vm.conferencia ? null : vm.movimento;
  const naFileiraDele = !!movimento && !!vm.lugar && af.rotuloDoLugar(movimento.lugar) === af.rotuloDoLugar(vm.lugar);
  const tentar = <button type="button" className="btn btn-outline btn-sm" disabled={vm.lendo} onClick={vm.reler}>Tentar de novo</button>;
  // com a câmera aberta, quem diz que não achou é ela
  const semCaixa = vm.caixaNaoAchada && !vm.cameraAberta;
  return (
    <>
      {semCaixa && vm.erro ? <div className="alerta-linha afn-aviso"><Alerta naLinha titulo="A leitura das caixas falhou." texto="Tente de novo para procurar esta caixa." onFechar={vm.hoje.fechar}>{tentar}</Alerta></div>
        : vm.erro ? <div className="alerta-linha afn-aviso"><Alerta naLinha titulo="Não deu para atualizar as caixas" texto={vm.erro}>{tentar}</Alerta></div>
          : semCaixa && <div className="alerta-linha afn-aviso"><Alerta naLinha titulo="A caixa da etiqueta não está na lista" texto="Ela pode ter sido excluída." onFechar={vm.hoje.fechar} /></div>}
      {movimento && (
        <div className="alerta-linha afn-aviso">
          <Alerta naLinha tom="ok" titulo="" texto={movimento.frase} onFechar={vm.fecharMovimento}>
            {!naFileiraDele && <button type="button" className="btn btn-outline btn-sm" onClick={() => vm.verFileira(movimento.lugar)}>Ver a fileira</button>}
            {movimento.podeDesfazer && <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} onClick={() => void vm.desfazerMovimento()}>Desfazer</button>}
          </Alerta>
        </div>
      )}
    </>
  );
}

/**
 * A vista nova começa do alto, e não no meio, onde a outra estava. De uma fileira para outra a vista é a mesma: não rola.
 * No useLayoutEffect para vir antes de a lista pôr à vista a caixa apontada.
 */
function useVistaDoAlto(vista: ArquivoNovo['vista']) {
  const antes = useRef(vista);
  useLayoutEffect(() => {
    if (antes.current === vista) return;
    antes.current = vista;
    window.scrollTo(0, 0);
  }, [vista]);
}

function Pagina({ vm }: { vm: ArquivoNovo }) {
  useVistaDoAlto(vm.vista);
  const conferindo = !!vm.conferencia;
  const vista = useRef<HTMLDivElement>(null);
  // a barra sai da tela com o ⋯ em que se clicou: o teclado continua na conferência, e não do começo do site
  useEffect(() => {
    if (conferindo && (!document.activeElement || document.activeElement === document.body)) vista.current?.focus({ preventScroll: true });
  }, [conferindo]);
  if (vm.fila) return <AArquivar vm={vm} fila={vm.fila} />;
  if (vm.retirados) return <Retirados vm={vm} retirados={vm.retirados} />;
  if (vm.devolucao) return <Devolucao vm={vm} devolucao={vm.devolucao} />;
  return (
    <>
      {!vm.conferencia && <BarraDoArquivo vm={vm} />}
      <div ref={vista} tabIndex={conferindo ? -1 : undefined} className="afn-vista"><Vista vm={vm} /></div>
    </>
  );
}

function Vista({ vm }: { vm: ArquivoNovo }) {
  if (vm.vista === 'busca') return <><RespostaDaBusca vm={vm} />{vm.acesas && !vm.estreita && <Sala vm={vm} />}</>;
  if (vm.vista === 'lista') return <TodasAsCaixas vm={vm} />;
  if (vm.vista === 'soltas') return <CaixasSoltas vm={vm} />;
  if (!vm.lugar) return <Sala vm={vm} />;
  const fileira = <Fileira vm={vm} lugar={vm.lugar} />;
  return temEstanteAoLado(vm) ? <div className="afn-lado"><Estantes vm={vm} quais={[vm.lugar.prateleira]} />{fileira}</div> : fileira;
}

/** Na ordem em que ficam por cima: a câmera embaixo, a caixa ou o envelope que ela abre, e o que se abre de dentro deles. */
function Janelas({ vm }: { vm: ArquivoNovo }) {
  const { hoje, janela } = vm;
  return (
    <>
      {vm.cameraAberta && <LerQrCode vm={vm} pausada={vm.caixaNaoAchada || temJanelaPorCima(vm)} />}
      {hoje.aberta && <JanelaDaCaixa vm={vm} caixa={hoje.aberta} />}
      {temEnvelopePorCima(vm) && <JanelaDoEnvelopeLido vm={vm} />}
      {janela?.tipo === 'cadastrar' && <CadastrarCaixas vm={vm} lugar={janela.lugar} empresa={janela.empresa} />}
      {janela?.tipo === 'mover' && <MoverCaixas vm={vm} caixas={janela.caixas} />}
      {janela?.tipo === 'etiquetas' && <EtiquetasDasMarcadas vm={vm} caixas={janela.caixas} />}
      {janela?.tipo === 'placas' && <PlacasDasFileiras vm={vm} />}
    </>
  );
}
