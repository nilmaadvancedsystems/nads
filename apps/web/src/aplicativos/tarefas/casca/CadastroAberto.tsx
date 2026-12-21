// Rotas do Cadastro: a lista de empresas (/tarefas/cadastro/empresas) e, por cima dela, a janela de uma empresa
// (/tarefas/cadastro/empresas/:empresa/:aba). As duas usam este mesmo componente, então a lista (com a busca)
// continua montada atrás da janela. Empresa que não está na lista volta para a lista; aba que não existe vai
// para as contas bancárias. Os links antigos (/tarefas/cadastro/:empresa/:aba) levam para os novos.
import { Navigate, useParams } from 'react-router';
import { empresaDaRota } from '../../../comum/empresaDaRota';
import { TopoProvider } from '../../../comum/topo';
import { EscolherEmpresaCadastro } from '../telas/cadastro/escolher/EscolherEmpresaCadastro';
import { JanelaDaEmpresa } from '../telas/cadastro/janela/JanelaDaEmpresa';
import { CascaTarefas } from './CascaTarefas';
import { ABAS_DO_CADASTRO, abasDoCadastroDe, caminhoDaPagina, caminhoDoCadastro, podeMexerNoCadastro } from './navegacao';
import { useOperador } from './operador';

export function CadastroAberto() {
  const { empresa = '', aba = '' } = useParams();
  const op = useOperador().operador;
  const existe = !empresa || !!empresaDaRota(empresa);
  // a aba do Contábil, para quem não é do Contábil, volta para a da empresa (06/11/2026), como a aba que não existe
  const abaExiste = !empresa || abasDoCadastroDe(op).some(a => a.id === aba);
  // quem não mexe no cadastro (o júnior; o pleno desde 21/12/2026 mexe) não abre a lista nem pelo endereço (19/10/2026)
  if (!podeMexerNoCadastro(op)) return <Navigate to={caminhoDaPagina('minhas-empresas', 'empresas')} replace />;
  if (!existe) return <Navigate to={caminhoDoCadastro(null)} replace />;
  // o endereço antigo dos Parâmetros (do Contábil ou do Fiscal) abre as Particularidades, onde eles estão desde 26/11/2026
  if (!abaExiste && (aba === 'contabil' || aba === 'fiscal') && abasDoCadastroDe(op).some(a => a.id === 'particularidades')) return <Navigate to={caminhoDoCadastro(empresa, 'particularidades')} replace />;
  if (!abaExiste) return <Navigate to={caminhoDoCadastro(empresa)} replace />;
  return (
    <TopoProvider>
      <CascaTarefas app="cadastro" pagina="empresas" larga>
        <EscolherEmpresaCadastro />
        {empresa && <JanelaDaEmpresa key={empresa} rota={empresa} aba={aba} />}
      </CascaTarefas>
    </TopoProvider>
  );
}

/** Link antigo (/tarefas/cadastro/292/bancos): leva para a janela da empresa no endereço novo. */
export function CadastroAntigo() {
  const { empresa = '', aba = '' } = useParams();
  return <Navigate to={caminhoDoCadastro(empresa, ABAS_DO_CADASTRO.some(a => a.id === aba) ? aba : 'empresa')} replace />;
}
