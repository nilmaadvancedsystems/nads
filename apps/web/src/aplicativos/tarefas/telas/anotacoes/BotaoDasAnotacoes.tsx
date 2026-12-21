// O botão das Anotações no topo do nads, à direita do Bater ponto (21/12/2026, o dono: "coloca um botao do lado direito do
// ponto"): abre as páginas de rascunho da pessoa, de qualquer tela. Só com a novidade 'anotacoes' ligada.
import { Icone } from '@nads/ui';
import { useNavigate } from 'react-router';
import { useNovidade } from '../../../../comum/novidades';
import { BASE } from '../../casca/navegacao';

export function BotaoDasAnotacoes({ aberto }: { aberto: boolean }) {
  const ligada = useNovidade('anotacoes');
  const navegar = useNavigate();
  if (!ligada) return null;
  return (
    <button type="button" className={'btn btn-outline btn-sm anot-botao-topo' + (aberto ? ' on' : '')} aria-current={aberto ? 'page' : undefined}
      onClick={() => navegar(BASE + '/anotacoes/rascunho')} title="As suas anotações (só você vê)">
      <Icone nome="lapis" width={16} height={16} />Anotações
    </button>
  );
}
