// Área do Cliente › Atendimentos (21/12/2026, o dono no print dos Comunicados: "queria ter um feedback geral de como tá indo,
// coloca aqui não?"): os protocolos do WhatsApp dos últimos 7 ou 30 dias, com os números (abertos, concluídos, sem concluir, a
// nota dos clientes e os tempos), cada setor, os motivos do sem concluir, o que os clientes disseram e a lista com as notas de
// passagem. Lê as mesmas conversas que a janela do WhatsApp lê ao abrir (as 100 mais recentes, e só as da pessoa, como lá):
// nada novo no banco, e só com a página aberta.
import { robos } from '@nads/core';
import { useEffect, useState } from 'react';
import { abrirWhatsapp } from '../../../../../comum/abrirWhatsapp';
import { useNovidade } from '../../../../../comum/novidades';
import { conversasDoWhatsapp } from '../../../../robos/dados/repo';
import { useOperador } from '../../../casca/operador';
import { useAcesso } from '../../../dados/repo';
import { nomeNaLista } from '../../suporte/nomeNaTela';

export type PeriodoDosAtendimentos = '7' | '30';
export type FiltroDosAtendimentos = 'abertos' | 'notas' | 'todos';
const QUANTAS = 100;
const DIA_MS = 864e5;

const quando = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''; };
/** 45 min, 3 h, 2 dias */
export const duracao = (min: number) => (!min ? '—' : min < 60 ? min + ' min' : min < 48 * 60 ? Math.round(min / 60) + ' h' : Math.round(min / 1440) + ' dias');

export function useAtendimentos() {
  const repo = conversasDoWhatsapp();
  const operador = useOperador().operador;
  const acesso = useAcesso();
  const equipe = acesso.equipe().lista;
  const nomeDe = (uid: string) => equipe.find(u => u.uid === uid)?.nome || '';
  const emTeste = useNovidade('whatsapp');
  const nome = emTeste || robos.usaOWhatsapp(operador?.nome, operador?.nivel) ? operador?.nome || '' : '';
  // como na janela do WhatsApp: todas só para quem responde todos; os outros, as suas
  const so = robos.respondeTodos(nome) ? null : nome;
  const [conversas, setConversas] = useState<robos.ConversaNaTela[] | null>(null);
  const [erro, setErro] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoDosAtendimentos>('30');
  const [filtro, setFiltro] = useState<FiltroDosAtendimentos>('abertos');
  const [busca, setBusca] = useState('');
  const [setor, setSetor] = useState<robos.SetorQueResponde | ''>('');
  useEffect(() => (nome ? repo.ouvirRecentes(so, QUANTAS, l => { setConversas(l); setErro(''); }, e => { setConversas([]); setErro(e); }) : undefined), [repo, nome, so]);

  const desde = new Date(Date.now() - Number(periodo) * DIA_MS).toISOString();
  const todos = (conversas || []).flatMap(c => robos.historicoDosProtocolos([...(c.atendimento ? [c.atendimento] : []), ...c.atendimentos], nomeDe)
    .map(p => ({ ...p, conversa: c.id, empresa: nomeNaLista(c) })));
  const resumo = robos.resumoDosAtendimentos(todos, desde);
  const doPeriodo = todos.filter(p => p.abertoEm >= desde);
  const q = busca.trim().toLowerCase();
  const linhas = doPeriodo
    .filter(p => (filtro === 'abertos' ? p.aberto : filtro === 'notas' ? p.notas.length > 0 : true) && (!setor || p.setor === setor))
    .filter(p => !q || [p.protocolo, p.empresa, p.nome, p.situacao, p.comentario, ...p.pedido, ...p.notas.map(n => n.por + ' ' + n.texto)].join(' ').toLowerCase().includes(q))
    .sort((a, b) => Number(b.aberto) - Number(a.aberto) || b.abertoEm.localeCompare(a.abertoEm))
    .map(p => ({ ...p, chave: p.conversa + p.protocolo, desde: quando(p.abertoEm), notas: p.notas.map(n => ({ ...n, quando: quando(n.em) })), abrir: () => abrirWhatsapp(p.conversa) }));

  return {
    /** quem não usa o WhatsApp não lê nada */
    usa: !!nome,
    soAsMinhas: so !== null,
    carregando: !!nome && conversas === null,
    erro,
    exemplos: repo.exemplos,
    periodo, setPeriodo,
    filtro, setFiltro,
    contas: { abertos: doPeriodo.filter(p => p.aberto).length, notas: doPeriodo.filter(p => p.notas.length > 0).length, todos: doPeriodo.length },
    busca, setBusca,
    setor, setSetor,
    geral: resumo.geral,
    porSetor: resumo.porSetor.map(s => ({ ...s, nomeDoSetor: robos.NOME_DO_SETOR[s.setor] })),
    motivos: resumo.motivos,
    comentarios: resumo.comentarios.slice(0, 8).map(p => ({ chave: p.protocolo, empresa: todos.find(x => x.protocolo === p.protocolo)?.empresa || '', avaliacao: p.avaliacao, comentario: p.comentario, nome: p.nome, quando: quando(p.encerradoEm || p.abertoEm) })),
    linhas,
  };
}
