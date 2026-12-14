// O filtro de responsável de Minhas empresas (Vitor, 14/12/2026: "filtro aqui ta bem lixo para seniores e diretores, donos. Queria um
// filtro de responsavel"): para quem vê a coluna Responsável. "Todos", o atalho "Só as minhas" e cada pessoa com quantas empresas
// tem na aba, marcando uma ou várias (o menu fica aberto); as sem responsável no fim. A escolha vai pelo uid da conta, nunca pelo nome.
import { Icone, MenuSuspenso } from '@nads/ui';
import { useState } from 'react';
import { SEM_RESPONSAVEL, type useMinhasEmpresas } from '../useMinhasEmpresas';

/** Com mais pessoas que isso, o menu ganha uma busca. */
const COM_BUSCA = 8;

export function FiltroDeResponsavel({ vm }: { vm: ReturnType<typeof useMinhasEmpresas> }) {
  const [busca, setBusca] = useState('');
  const marcado = (uid: string) => vm.responsaveis.includes(uid);
  const soAsMinhas = vm.responsaveis.length === 1 && vm.responsaveis[0] === vm.meuUid;
  const termo = busca.trim().toLowerCase();
  const pessoas = vm.pessoasDoFiltro.filter(p => !termo || p.nome.toLowerCase().includes(termo));
  const item = (chave: string, rotulo: string, quantas: number, ligado: boolean, onClick: () => void, extra?: string) => (
    <button key={chave} type="button" className="popover-item" role="menuitemcheckbox" aria-checked={ligado} onClick={onClick}>
      <span className="popover-marca">{ligado && <Icone nome="check" />}</span>
      <span className="popover-texto">{rotulo}{extra && <span className="filtro-resp-voce"> {extra}</span>}</span>
      <span className="popover-dica">{quantas}</span>
    </button>
  );
  return (
    <MenuSuspenso icone="equipe" rotulo={vm.rotuloDoFiltroDeResponsavel} titulo="Filtrar por responsável" direita largura={280}
      dica="Ver as empresas de uma ou mais pessoas"
      className={'btn btn-outline' + (vm.responsaveis.length ? ' ativo' : '')}
      conteudo={fechar => (
        <div className="filtro-resp">
          {item('todos', 'Todos', vm.totalDoFiltro, !vm.responsaveis.length, () => { vm.todosOsResponsaveis(); fechar(); })}
          {vm.meuUid && item('minhas', 'Só as minhas', vm.pessoasDoFiltro.find(p => p.uid === vm.meuUid)?.quantas ?? 0, soAsMinhas, () => { vm.soAsMinhas(); fechar(); })}
          <hr className="popover-sep" />
          {vm.pessoasDoFiltro.length > COM_BUSCA && (
            <label className="busca-curta larga">
              <Icone nome="search" />
              <input type="text" placeholder="Buscar pessoa" aria-label="Buscar pessoa" value={busca} autoFocus onChange={e => setBusca(e.target.value)} />
            </label>
          )}
          <div className="menu-busca-lista">
            {pessoas.map(p => item(p.uid, p.nome, p.quantas, marcado(p.uid), () => vm.alternarResponsavel(p.uid), p.uid === vm.meuUid ? '(você)' : undefined))}
            {!pessoas.length && <p className="hint iniciar-nada">Ninguém com esse nome.</p>}
            {vm.semResponsavel && !termo && item(SEM_RESPONSAVEL, 'Sem responsável', vm.semResponsavel.quantas, marcado(SEM_RESPONSAVEL), () => vm.alternarResponsavel(SEM_RESPONSAVEL))}
          </div>
        </div>
      )} />
  );
}
