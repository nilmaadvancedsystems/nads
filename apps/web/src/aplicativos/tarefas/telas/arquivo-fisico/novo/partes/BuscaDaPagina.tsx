import { Icone } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';

/** O filtro de texto da página. */
export function BuscaDaPagina({ vm, exemplo, nome }: { vm: ArquivoNovo; exemplo: string; nome: string }) {
  return (
    <label className="busca-curta dp-busca-larga">
      <Icone nome="search" />
      <input type="text" value={vm.textoDaPagina} onChange={e => vm.mudarTextoDaPagina(e.target.value)} placeholder={exemplo} aria-label={nome} autoComplete="off"
        onKeyDown={e => { if (e.key === 'Escape' && vm.textoDaPagina) { e.preventDefault(); vm.mudarTextoDaPagina(''); } }} />
    </label>
  );
}
