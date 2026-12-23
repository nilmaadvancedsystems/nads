// O app do Entregas no celular do office boy (01/12/2026: "faz um app do módulo de Entregas para Android da melhor maneira
// possível"). É o mesmo nads, num site só do app (VITE_APLICATIVO=app-entregas, src/rotasDoAppEntregas.tsx) que o Capacitor
// põe dentro do app Android (apps/app-entregas). O login é o da Tarefas (a conta do Entregas); a proteção do login (liberar o
// aparelho com o código de um admin) vale aqui também. Depois de entrar: a rota do dia (telas/RotaNoCelular) e os avisos do
// Android (casca/useAvisosDoApp).
import { usuarios } from '@nads/core';
import { useEffect, type ReactNode } from 'react';
import { Outlet } from 'react-router';
import { OperadorProvider, operadorDaConta, useOperador, type Operador } from '../tarefas/casca/operador';
import { useSessao } from '../tarefas/dados/sessao';
import { LiberarComputador } from '../tarefas/telas/acesso/LiberarComputador';
import { useLiberacao } from '../tarefas/telas/acesso/useLiberacao';
import { AberturaDoLogin } from '../tarefas/telas/entrar/aberturaDoLogin';
import { QuemSouEu } from '../tarefas/telas/quem/QuemSouEu';
import { useConferirAtualizacao } from './casca/useAtualizacaoDoApp';
import { AvisosDoAppCtx, useAvisosDoApp } from './casca/useAvisosDoApp';
import { EntrarNoCelular } from './telas/EntrarNoCelular';
import './appEntregas.css';

/** A conta como operador. O office boy não tem departamento no cargo (é do escritório todo): entra assim mesmo. */
function operadorDoApp(u: usuarios.Usuario): Operador {
  return operadorDaConta(u) ?? { nome: u.nome, email: u.email, departamento: 'contabil', nivel: u.nivel, admin: u.papeis.includes('admin'), desenvolvedor: false };
}

function ComOperador({ children }: { children: ReactNode }) {
  const { operador } = useOperador();
  const avisos = useAvisosDoApp(!!operador);
  // a versão nova do app publicada no site: confere ao abrir e avisa uma vez (casca/useAtualizacaoDoApp.ts)
  useConferirAtualizacao();
  if (!operador) return <QuemSouEu />;
  return <AvisosDoAppCtx.Provider value={avisos}>{children}</AvisosDoAppCtx.Provider>;
}

/** O visual do app (appEntregas.css) vale enquanto o app está aberto: liga a classe na página inteira (as telas cheias e as
 * janelas do nads abrem fora da casca). */
function useVisualDoApp() {
  useEffect(() => {
    document.documentElement.classList.add('app-entregas');
    return () => document.documentElement.classList.remove('app-entregas');
  }, []);
}

export function AppEntregas() {
  useVisualDoApp();
  const sessao = useSessao();
  const usuario = sessao?.usuario || null;
  const admin = !!usuario?.papeis.includes('admin');
  const liberacao = useLiberacao(admin);
  return <>{conteudo()}<AberturaDoLogin /></>;

  function conteudo() {
    if (sessao && !usuario) return <EntrarNoCelular sessao={sessao} />;
    if (sessao && usuario && liberacao.carregando) return null;
    if (sessao && usuario && liberacao.precisa) {
      return <LiberarComputador vm={liberacao} nome={usuario.nome} sair={sessao.sair} explicacao="Este celular ainda não foi liberado. Peça o código a um administrador." />;
    }
    return (
      <OperadorProvider daConta={sessao && usuario ? { operador: operadorDoApp(usuario), sair: sessao.sair } : undefined}>
        <ComOperador><Outlet /></ComOperador>
      </OperadorProvider>
    );
  }
}
