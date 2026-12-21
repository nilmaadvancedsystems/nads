// O botão das Anotações no topo do nads, à direita do Bater ponto (21/12/2026, o dono: "coloca um botao do lado direito do
// ponto"): abre e fecha a janela das Anotações (JanelaDasAnotacoes; "deixa no estilo popup"), de qualquer tela. Só com a
// novidade 'anotacoes' ligada.
import { Icone } from '@nads/ui';
import { useNovidade } from '../../../../comum/novidades';
import { janelaDasAnotacoes, useJanelaDasAnotacoesAberta } from './estadoDaJanela';

export function BotaoDasAnotacoes() {
  const ligada = useNovidade('anotacoes');
  const aberta = useJanelaDasAnotacoesAberta();
  if (!ligada) return null;
  return (
    <button type="button" className="btn btn-outline btn-sm anot-botao-topo" aria-expanded={aberta} aria-haspopup="dialog"
      onClick={janelaDasAnotacoes.alternar} title={aberta ? 'Fechar as anotações' : 'As suas anotações (só você vê)'}>
      <Icone nome="lapis" width={16} height={16} />Anotações
    </button>
  );
}
