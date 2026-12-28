// A lista completa; os filtros e o Cadastrar ficam na barra.
import { Vazio } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';
import { ListaDeCaixas } from './ListaDeCaixas';

export function TodasAsCaixas({ vm }: { vm: ArquivoNovo }) {
  return (
    <ListaDeCaixas vm={vm} titulo="Todas as caixas" comLocal vazio={vm.filtrando
      ? <Vazio compacto texto="Nenhuma caixa com esses filtros."><button type="button" className="btn btn-outline" onClick={vm.limparFiltro}>Limpar os filtros</button></Vazio>
      : <Vazio compacto icone="arquivo" texto="Nenhuma caixa cadastrada." />} />
  );
}
