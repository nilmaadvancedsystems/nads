// ViewModel da casca do app do Entregas (01/12/2026, a 2ª versão: "o app ta hiper simplificado em comparação do html original
// do entregas, queria que fosse mais completo"). As abas de baixo são as do entregas.html — Rota, Nova, Painel, Clientes e
// Mais (o Perfil de lá) —, o topo diz onde a pessoa está, e o Voltar do Android anda para trás: fecha a janela aberta, volta
// para a Rota e, na Rota, põe o app para trás.
import { entregas } from '@nads/core';
import type { NomeIcone } from '@nads/ui';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useEntregasDeDocumentos } from '../../tarefas/dados/repo';
import { useJanelasDasEntregas } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { aoVoltar, vibrar } from '../dados/aparelho';

export type AbaDoApp = 'rota' | 'nova' | 'painel' | 'clientes' | 'mais';

const ABAS: { id: AbaDoApp; rotulo: string; icone: NomeIcone; caminho: string; titulo: string }[] = [
  { id: 'rota', rotulo: 'Rota', icone: 'caminhao', caminho: '/app', titulo: 'Rota de hoje' },
  { id: 'nova', rotulo: 'Nova', icone: 'plus', caminho: '/app/nova', titulo: 'Nova entrega' },
  { id: 'painel', rotulo: 'Painel', icone: 'barChart', caminho: '/app/painel', titulo: 'Painel' },
  { id: 'clientes', rotulo: 'Clientes', icone: 'predio', caminho: '/app/clientes', titulo: 'Clientes' },
  { id: 'mais', rotulo: 'Mais', icone: 'menu', caminho: '/app/mais', titulo: 'Mais' },
];

/** As telas que abrem por uma aba (os Honorários, pela Mais): a aba que fica acesa e o título. */
const DENTRO: Record<string, { aba: AbaDoApp; titulo: string }> = { honorarios: { aba: 'mais', titulo: 'Honorários' }, digitalizar: { aba: 'mais', titulo: 'Digitalizar' } };

const parteDoCaminho = (caminho: string) => caminho.replace(/^\/app\/?/, '').split('/')[0];
export const abaDoCaminho = (caminho: string): AbaDoApp => {
  const parte = parteDoCaminho(caminho);
  return DENTRO[parte]?.aba || (ABAS.find(a => a.id === parte)?.id) || 'rota';
};

/** "terça-feira, 2 de dezembro" */
const hojePorExtenso = () => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export function useCascaDoApp() {
  const repo = useEntregasDeDocumentos();
  const janelas = useJanelasDasEntregas();
  const local = useLocation();
  const navegar = useNavigate();
  const aba = abaDoCaminho(local.pathname);
  const dentro = DENTRO[parteDoCaminho(local.pathname)];
  const naRota = repo.naRota().lista;
  const hoje = repo.hoje().lista;
  const feitas = entregas.confirmadasHoje([hoje]);
  const resumo = entregas.resumoDaRotaDoDia(naRota, feitas);
  const atual = ABAS.find(a => a.id === aba) || ABAS[0];

  // o Voltar do Android
  const aberta = !!janelas.aberta;
  useEffect(() => aoVoltar(() => {
    if (aberta) { janelas.fechar(); return true; }
    if (dentro) { navegar(ABAS.find(a => a.id === dentro.aba)?.caminho || '/app'); return true; }
    if (aba !== 'rota') { navegar('/app'); return true; }
    return false;
  }), [aberta, aba, dentro, janelas, navegar]);

  return {
    aba,
    titulo: dentro?.titulo || atual.titulo,
    voltar: dentro ? () => navegar(ABAS.find(a => a.id === dentro.aba)?.caminho || '/app') : null,
    // na Rota, o dia (o resumo já está no cartão do dia, logo abaixo)
    sub: dentro ? '' : aba === 'rota' ? hojePorExtenso() : aba === 'painel' ? 'As entregas do mês e os números da equipe' : aba === 'clientes' ? 'Todos os clientes do Entregas' : '',
    exemplos: repo.exemplos,
    abas: ABAS.map(a => ({
      ...a,
      ativa: a.id === aba,
      // na Rota, quantas paradas faltam; no resto, nada
      selo: a.id === 'rota' && resumo.faltam ? String(resumo.faltam) : '',
      ir: () => { if (a.id !== aba || dentro) { vibrar('leve'); navegar(a.caminho); } },
    })),
  };
}
