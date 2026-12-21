// Aplicativo Tarefas: liga o repositório (no site, o Firestore da Conferência, coleção `tarefas`) e
// pede quem está trabalhando antes de mostrar qualquer tela: no banco, o login com a conta do Entregas
// (30/09/2026); nos exemplos, a escolha do nome na lista da equipe. Com a proteção do login ligada
// (Cadastro › Configurações), quem não é admin precisa liberar o computador com o código de um admin.
import { usuarios } from '@nads/core';
import { aplicarTabelasCompactas, useRetorno } from '@nads/ui';
import { useEffect, type ReactNode } from 'react';
import { ColetaDeUso } from './casca/ColetaDeUso';
import { MapaNaTela } from './casca/MapaNaTela';
import { TelasAbertas } from './casca/TelasAbertas';
import { useCofreSozinho } from './casca/useCofreSozinho';
import { OperadorProvider, operadorDaConta, useOperador } from './casca/operador';
import { avisarErrosDoBanco, repoDaTarefas, repoDeAcesso, repoDosPlanosSci } from './dados/fonte';
import { RepoProvider } from './dados/repo';
import { useSessao } from './dados/sessao';
import { AvisosDeLiberacao } from './telas/acesso/AvisosDeLiberacao';
import { BalaoDoSuporte } from './telas/suporte/BalaoDoSuporte';
import { JanelaDoWhatsapp } from './telas/whatsapp/JanelaDoWhatsapp';
import { JanelaDasAnotacoes } from './telas/anotacoes/JanelaDasAnotacoes';
import { TrocaDeConvidado } from './casca/TrocaDeConvidado';
import { LiberarComputador } from './telas/acesso/LiberarComputador';
import { useLiberacao } from './telas/acesso/useLiberacao';
import { AberturaDoLogin } from './telas/entrar/aberturaDoLogin';
import { Entrar } from './telas/entrar/Entrar';
import { PessoalProvider } from './telas/pessoal/contexto';
import { QuemSouEu } from './telas/quem/QuemSouEu';

/**
 * Quem está online (Cadastro › Usuários): enquanto o nads está aberto e a aba visível, bate o ponto a cada 10 minutos
 * (usuarios/{uid}.nadsVistoEm); voltou para a aba depois de 5 min ou mais, bate na hora. Aba escondida não bate (economiza:
 * cada ponto é uma leitura em toda aba aberta do escritório, presenca.ts).
 */
function usePresenca(ligada: boolean) {
  useEffect(() => {
    if (!ligada) return;
    let ultimo = 0;
    const bater = () => {
      if (document.visibilityState !== 'visible' || !usuarios.ehHoraDoPonto(ultimo, Date.now())) return;
      ultimo = Date.now();
      void repoDeAcesso().marcarPresenca().catch(() => undefined);
    };
    bater();
    const relogio = setInterval(bater, usuarios.PONTO_DA_PRESENCA_MS);
    document.addEventListener('visibilitychange', bater);
    return () => { clearInterval(relogio); document.removeEventListener('visibilitychange', bater); };
  }, [ligada]);
}

function PrecisaDeOperador({ children }: { children: ReactNode }) {
  const { operador } = useOperador();
  usePresenca(!!operador);
  // o cofre liberado sozinho para a equipe (19/11/2026)
  useCofreSozinho();
  return operador ? <>{children}</> : <QuemSouEu />;
}

export function AppTarefas() {
  const repo = repoDaTarefas();
  const sessao = useSessao();
  const { toast } = useRetorno();
  useEffect(() => { avisarErrosDoBanco(repo, toast); }, [repo, toast]);
  // as tabelas compactas (Minha página › Aparência e telas), se a pessoa escolheu neste navegador
  useEffect(() => { aplicarTabelasCompactas(); }, []);
  // os planos de contas do SCI gravados pelo escritório (26/11/2026) entram no core logo na abertura: o minimum, o Cadastro e a
  // planilha do SCI já usam o plano atualizado
  useEffect(() => { repoDosPlanosSci().atual(); }, []);

  // no banco: sem conta (ou conta sem departamento), só a entrada
  const operador = sessao?.usuario ? operadorDaConta(sessao.usuario) : null;
  const admin = !!sessao?.usuario?.papeis.includes('admin');
  const liberacao = useLiberacao(admin);
  // a abertura do login fica sempre no mesmo lugar: a tela troca por baixo (entrada → app) sem ela recomeçar
  return <>{conteudo()}<AberturaDoLogin /></>;

  function conteudo() {
  if (sessao && !operador) return <Entrar sessao={sessao} />;
  // proteção do login: este computador ainda não foi liberado por um admin
  if (sessao && operador && liberacao.carregando) return null;
  if (sessao && operador && liberacao.precisa) return <LiberarComputador vm={liberacao} nome={operador.nome} sair={sessao.sair} />;

  return (
    <RepoProvider repo={repo}>
      <OperadorProvider daConta={sessao && operador ? { operador, sair: sessao.sair } : undefined}>
        <PrecisaDeOperador>
          <PessoalProvider>
            <TelasAbertas />
            <AvisosDeLiberacao admin={admin} />
            {/* o suporte de leitura (20/10/2026): o balão no canto de baixo, à direita, em toda tela */}
            <BalaoDoSuporte />
            {/* o WhatsApp dos clientes (19/12/2026: saiu do menu e virou popup): o botão do lado do balão e a janela por cima */}
            <JanelaDoWhatsapp />
            {/* as Anotações (21/12/2026: "deixa no estilo popup"): a janela que o botão do topo abre, por cima de qualquer tela */}
            <JanelaDasAnotacoes />
            {/* o modo convidado no centro do topo, só no modo desenvolvedor (26/11/2026) */}
            <TrocaDeConvidado />
            {/* o mapa de uso do sistema (Gustavo, 20/10/2026): conta as visitas e os cliques, só com o interruptor ligado */}
            <ColetaDeUso />
            {/* o mapa na tela (21/10/2026: "a tela com os botões coloridos"): o admin liga no Uso do sistema */}
            <MapaNaTela />
          </PessoalProvider>
        </PrecisaDeOperador>
      </OperadorProvider>
    </RepoProvider>
  );
  }
}
