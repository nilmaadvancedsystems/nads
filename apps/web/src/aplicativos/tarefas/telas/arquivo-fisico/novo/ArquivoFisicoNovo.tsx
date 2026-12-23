// O Arquivo físico refeito (23/12/2026): escolhe o que a página mostra e abre as janelas por cima. Tudo o que decide está no
// useArquivoNovo.ts; cada parte fica num arquivo de partes/.
import { Alerta, Esqueleto, Vazio, useCarregando } from '@nads/ui';
import '../arquivoFisico.css';
import './comum.css';
import './arquivoFisicoNovo.css';
import { AArquivar } from './partes/AArquivar';
import { BarraDoArquivo } from './partes/BarraDoArquivo';
import { CadastrarCaixas } from './partes/CadastrarCaixas';
import { Devolucao } from './partes/Devolucao';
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

export function ArquivoFisicoNovo({ pagina }: { pagina: string }) {
  // "encontrar" (o endereço antigo) cai nas prateleiras, onde está a busca
  const p: PaginaNova = pagina === 'arquivar' || pagina === 'retirados' || pagina === 'devolucao' ? pagina : 'caixas';
  const vm = useArquivoNovo(p);
  useCarregando(vm.carregando);
  return (
    <section className="dp-painel af afn">
      {vm.exemplos && <Alerta naLinha titulo="Dados de exemplo" texto="Nada aqui é do arquivo de verdade." />}
      {vm.carregando ? <Esqueleto linhas={6} />
        : vm.semLista ? <Vazio icone="alert" titulo="Não deu para ler as caixas" texto={vm.erro} onTentarDeNovo={vm.reler} />
          : <>
            {vm.erro && <Alerta naLinha titulo="Não deu para ler as caixas de novo" texto={vm.erro} />}
            <Pagina vm={vm} />
            <Janelas vm={vm} />
          </>}
    </section>
  );
}

function Pagina({ vm }: { vm: ArquivoNovo }) {
  if (vm.fila) return <AArquivar vm={vm} fila={vm.fila} />;
  if (vm.retirados) return <Retirados vm={vm} retirados={vm.retirados} />;
  if (vm.devolucao) return <Devolucao vm={vm} devolucao={vm.devolucao} />;
  return (
    <>
      <BarraDoArquivo vm={vm} />
      {vm.vista === 'busca' ? <RespostaDaBusca vm={vm} />
        : vm.vista === 'lista' ? <TodasAsCaixas vm={vm} />
          : vm.vista === 'soltas' ? <CaixasSoltas vm={vm} />
            : vm.lugar ? <Fileira vm={vm} lugar={vm.lugar} /> : <Sala vm={vm} />}
    </>
  );
}

/** Na ordem em que ficam por cima: a câmera embaixo, a caixa ou o envelope que ela abre, e o que se abre de dentro deles. */
function Janelas({ vm }: { vm: ArquivoNovo }) {
  const { hoje, janela } = vm;
  const envelopePorCima = !!hoje.lido || hoje.lidoInvalido;
  return (
    <>
      {vm.cameraAberta && <LerQrCode vm={vm} pausada={envelopePorCima || !!hoje.aberta || vm.caixaNaoAchada || !!janela} />}
      {vm.caixaNaoAchada && <Alerta naLinha titulo="A caixa da etiqueta não está na lista" texto="Ela pode ter sido excluída." onFechar={hoje.fechar} />}
      {hoje.aberta && <JanelaDaCaixa vm={vm} caixa={hoje.aberta} />}
      {envelopePorCima && <JanelaDoEnvelopeLido vm={vm} />}
      {janela?.tipo === 'cadastrar' && <CadastrarCaixas vm={vm} lugar={janela.lugar} empresa={janela.empresa} />}
      {janela?.tipo === 'mover' && <MoverCaixas vm={vm} caixas={janela.caixas} />}
      {janela?.tipo === 'etiquetas' && <EtiquetasDasMarcadas vm={vm} caixas={janela.caixas} />}
      {janela?.tipo === 'placas' && <PlacasDasFileiras vm={vm} />}
    </>
  );
}
