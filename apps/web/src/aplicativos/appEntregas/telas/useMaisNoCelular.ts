// ViewModel da aba Mais do app (01/12/2026, o Perfil do entregas.html): quem está no app (o nome, o e-mail e os papéis), os
// avisos deste celular, a meta do mês, a versão e sair da conta.
import { usuarios } from '@nads/core';
import { useNavigate } from 'react-router';
import { useOperador } from '../../tarefas/casca/operador';
import { useSessao } from '../../tarefas/dados/sessao';
import { useJanelasDasEntregas } from '../../tarefas/telas/entregas/contextoDasJanelas';
import { ligadoAoBanco } from '../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../comum/novidades';
import { VERSAO_SISTEMA } from '../../../versao';
import { useAtualizacaoDoApp } from '../casca/useAtualizacaoDoApp';
import { useEstadoDosAvisos } from '../casca/useAvisosDoApp';
import { codigoDesteAparelho, ehApp } from '../dados/aparelho';
import { tirarCodigoDoAparelho } from '../dados/avisosDoAparelho.firestore';

const TEXTO_DOS_AVISOS = {
  sim: 'Ligados: parada nova na rota e tarefa nova chegam neste celular.',
  nao: 'Desligados. Ligue em Configurações › Apps › Entregas Nilma › Notificações.',
  perguntar: 'Ainda não liberados. Abra o app de novo e toque em Permitir.',
  'fora-do-app': 'Só no app do celular.',
  falhou: 'Não ligaram: o registro deste celular falhou. Confira a internet e abra o app de novo.',
} as const;

export function useMaisNoCelular() {
  const sessao = useSessao();
  const { operador, escolher } = useOperador();
  const janelas = useJanelasDasEntregas();
  const avisos = useEstadoDosAvisos();
  const navegar = useNavigate();
  const digitalizador = useNovidade('entregas-digitalizador');
  const atualizacao = useAtualizacaoDoApp();
  const u = sessao?.usuario || null;
  const papeis = (u?.papeis || []).map(p => usuarios.PAPEIS.find(x => x.id === p)?.rotulo || p);
  return {
    nome: operador?.nome || u?.nome || '',
    email: u?.email || operador?.email || '',
    papeis: [...new Set(papeis)].filter(p => p !== 'staff'),
    avisos: avisos.permissao ? TEXTO_DOS_AVISOS[avisos.permissao] : 'Conferindo…',
    avisosLigados: avisos.permissao === 'sim',
    noApp: ehApp(),
    versao: VERSAO_SISTEMA,
    // a versão nova do app publicada no site ('' = em dia): o toque baixa o APK pelo navegador do celular
    versaoNova: atualizacao.versaoNova,
    atualizarApp: atualizacao.atualizar,
    // a meta: só o admin define (a regra do banco, config/metas, e o botão do Painel do site)
    abrirMeta: !!operador?.admin || !!u?.papeis.includes('admin') ? () => janelas.abrir({ tipo: 'meta' }) : null,
    // o digitalizador rápido (23/12/2026): fotografar as guias, que vão para a pasta do cliente no Drive e para a rota
    abrirDigitalizar: digitalizador ? () => navegar('/app/digitalizar') : null,
    // os honorários do mês: como no entregas.html, só o admin e o office boy
    abrirHonorarios: !!operador?.admin || !!u?.papeis.some(p => p === 'admin' || p === 'office_boy') ? () => navegar('/app/honorarios') : null,
    // o código deste celular sai da conta antes do logout (nos exemplos e no modo desenvolvedor, nada foi guardado)
    sair: () => { void tirarCodigoDoAparelho(ehApp() && ligadoAoBanco() ? codigoDesteAparelho() : '').then(() => escolher(null)); },
  };
}
