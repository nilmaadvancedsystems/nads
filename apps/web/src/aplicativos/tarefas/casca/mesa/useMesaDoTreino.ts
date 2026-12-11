// ViewModel do "Chamar na mesa" (10/12/2026): quem é júnior e quem supervisiona, as chamadas abertas de cada lado, o relógio do
// tempo pedido e as ações. Usado pelo botão do Início e da gaveta ☰, pela janela de chamar, pelos cartões flutuantes e pelo popup
// da foto de perfil. A novidade 'chamar-na-mesa' liga tudo (só no modo dev). Na tela o nome é "Chama" e todo colaborador usa, não
// só o júnior (Vitor, 10/12/2026: "coloca o nome como "chama""); no código, "júnior" é quem chama. Ele chama o par
// do cadastro; sem par, os supervisores do departamento dele (Pleno, Sênior e Diretor), e o primeiro que responde atende.
import { tarefas, usuarios } from '@nads/core';
import { useRetorno, type NomeIcone } from '@nads/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useImitacao } from '../../../../comum/imitacao';
import { useNovidade } from '../../../../comum/novidades';
import { PESSOAS_DO_TESTE } from '../../dados/mesa';
import { useAcesso, useAvisos, useMesa, useTarefasDelegadas, useTesteDaMesa } from '../../dados/repo';
import { useOperador } from '../operador';
import { useLidasDaCaixa } from './lidasDaCaixa';
import { imagemDeExemplo, useDuvidasDeExemplo } from './duvidasDeExemplo';

const m = tarefas.mesa;

// ---------- a janela de chamar aberta (uma só, em qualquer tela) ----------
let janela = false;
const ouvintes = new Set<() => void>();
const avisar = () => { for (const f of ouvintes) f(); };
export function abrirChamarNaMesa() { janela = true; avisar(); }
export function fecharChamarNaMesa() { janela = false; avisar(); }
const assinarJanela = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useJanelaDaMesaAberta = () => useSyncExternalStore(assinarJanela, () => janela, () => false);

/** A hora de agora, que anda de segundo em segundo enquanto `andando` (o relógio do "vem em 4:59"). */
export function useAgora(andando: boolean): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    if (!andando) return;
    const r = window.setInterval(() => setAgora(new Date()), 1000);
    return () => window.clearInterval(r);
  }, [andando]);
  return andando ? agora : new Date();
}

export function useMesaDoTreino() {
  const ligada = useNovidade('chamar-na-mesa');
  const repo = useMesa();
  const teste = useTesteDaMesa();
  const acesso = useAcesso();
  const { operador } = useOperador();
  const { aviso, toast } = useRetorno();
  const eu = repo.eu();
  // imitando (só na tela, nada grava), o júnior é a pessoa imitada, não a conta logada
  const imitacao = useImitacao();
  const juniorUid = imitacao?.uid || eu?.uid || '';
  // no teste de duas abas, o lado desta aba diz quem ela é; de verdade, o nível do cadastro
  const noTeste = teste.ligado && repo.exemplos;
  const podeChamar = ligada && (noTeste ? teste.lado === 'junior' : m.podeChamar(operador?.nivel));
  const supervisiona = ligada && (noTeste ? teste.lado === 'supervisor' : m.podeSupervisionar(operador?.nivel));
  const { pares, carregados } = ligada ? repo.pares() : { pares: {}, carregados: false };
  const equipe = acesso.equipe().lista;
  const nomeDe = (uid: string) => Object.values(PESSOAS_DO_TESTE).find(p => p.uid === uid)?.nome || equipe.find(u => u.uid === uid)?.nome || '';
  const candidatos = !podeChamar || !eu ? [] : noTeste
    ? (m.supervisorDe(eu.uid, pares) ? [{ uid: pares[eu.uid], nome: nomeDe(pares[eu.uid]) }] : [])
    : m.quemAtende({ uid: juniorUid, departamento: operador?.departamento }, pares, equipe).map(s => ({ uid: s.uid, nome: s.nome || nomeDe(s.uid) || 'seu supervisor' }));
  const depto = operador?.departamento ? usuarios.DEPARTAMENTOS.find(d => d.id === operador.departamento)?.rotulo || '' : '';
  // sem ninguém no setor, a lista são os Diretores dos outros
  const doSetor = candidatos.some(c => equipe.find(u => u.uid === c.uid)?.departamento === operador?.departamento);
  // quem chamar (Vitor, 10/12/2026: "coloca para quem vai chamar a opcao de quem a pessoa quer chamar e ja deixa pre configurada
  // pela ultima vez"): a última escolha fica neste navegador, por júnior
  const chave = 'nads-mesa-quem:' + juniorUid;
  const [guardada, setGuardada] = useState<string | null>(() => { try { return localStorage.getItem(chave); } catch { return null; } });
  useEffect(() => { try { setGuardada(localStorage.getItem(chave)); } catch { /* fica a de agora */ } }, [chave]);
  const escolha = m.escolhaQueVale(guardada, candidatos, pares, juniorUid);
  const escolher = (e: tarefas.mesa.EscolhaDeQuemChamar) => { setGuardada(e); try { localStorage.setItem(chave, e); } catch { /* vale só agora */ } };
  const supervisores = m.chamadosPelaEscolha(escolha, candidatos);
  // o que a tela mostra: o nome escolhido, ou "os supervisores do Contábil"
  const supervisor = !supervisores.length ? null : supervisores.length === 1
    ? { nome: supervisores[0].nome, curto: supervisores[0].nome.split(' ')[0], todos: supervisores[0].nome }
    : { nome: 'os supervisores' + (depto && doSetor ? ' do ' + depto : ''), curto: 'os supervisores', todos: supervisores.map(s => s.nome.split(' ')[0]).join(', ') };
  const minhas = podeChamar ? repo.minhas() : { carregadas: true, chamadas: [] };
  const paraMim = supervisiona ? repo.paraMim() : { carregadas: true, chamadas: [] };
  const algumaVindo = [...minhas.chamadas, ...paraMim.chamadas].some(c => c.estado === 'vindo');
  const agora = useAgora(ligada && algumaVindo);
  const recebidas = m.ordenarChamadas(paraMim.chamadas, agora);
  // a chamada marcada como lida nas Notificações para de tocar e piscar; se o tempo pedido acaba, avisa de novo
  const lidas = useLidasDaCaixa(useTarefasDelegadas().eu()?.uid || '');
  const pedem = recebidas.filter(c => m.precisaAvisar(c, agora) && !(c.estado === 'chamado' && lidas.has('m' + c.id + 'r')));
  const minha = m.ordenarChamadas(minhas.chamadas, agora)[0] || null;

  const tentar = async (f: () => Promise<unknown>, ok?: string) => {
    try { await f(); if (ok) toast(ok); return true; } catch (e) {
      aviso({ tom: 'erro', titulo: 'Não deu certo', texto: e instanceof Error ? e.message : String(e) });
      return false;
    }
  };

  return {
    ligada,
    exemplos: repo.exemplos,
    noTeste,
    eu,
    podeChamar,
    supervisiona,
    paresCarregados: carregados,
    supervisor,
    /** quem pode ser chamado (o par primeiro) e a escolha, que fica guardada */
    candidatos,
    escolha,
    escolher,
    rotuloDeTodos: 'Todos' + (depto && doSetor ? ' do ' + depto : ''),
    agora,
    /** a chamada aberta do júnior (uma por vez) */
    minha,
    /** as chamadas abertas para o supervisor, as que pedem aviso primeiro */
    recebidas,
    /** quantas pedem resposta agora (o número na foto de perfil) */
    pedemResposta: pedem.length,
    /** as que pedem aviso agora (o som, a aba piscando) */
    pedem,
    // vendo como outra pessoa, nada grava: em vez de fingir que mandou, diz que não foi (Vitor, 10/12/2026: "Entrei no perfil de clara
    // e mandei, cade")
    chamar: (texto: string, imagem: string | null) => imitacao
      ? (aviso({ tom: 'info', titulo: 'Nada foi enviado', texto: 'Vendo como ' + imitacao.perfil.nome.split(' ')[0] + ', a chamada não sai de verdade. Para testar até a ponta: Dados de teste → Chama: teste de duas abas.' }), Promise.resolve(false))
      : supervisor
      ? tentar(() => repo.chamar(supervisores, texto, imagem), texto.trim() || imagem ? 'Dúvida enviada para ' + supervisor.curto + '.' : 'Chamamos ' + supervisor.curto + '.')
      : Promise.resolve(false),
    responder: (id: string, r: tarefas.mesa.RespostaDoSupervisor) => tentar(() => repo.responder(id, r), r === 'agora' ? 'Avisamos que você já vai.' : 'Avisamos que você vai em ' + r + ' min.'),
    encerrar: (id: string, como: 'entendido' | 'cancelada') => tentar(() => repo.encerrar(id, como), como === 'entendido' ? 'Chamada encerrada.' : 'Chamada cancelada.'),
    imagem: (id: string) => repo.imagem(id),
  };
}

export type VmDaMesa = ReturnType<typeof useMesaDoTreino>;

/** O teste de duas abas no ⚡ do Início (ligar, o lado desta aba e apagar). */
export function useTesteDaMesaNoInicio() {
  return useTesteDaMesa();
}

const ICONE_DO_TIPO: Record<string, NomeIcone> = { aviso: 'alert', reuniao: 'calendar', estudo: 'lampada', geral: 'mensagem' };

/** Os comunicados mais novos para a pessoa, no popup da foto (os mesmos das Notificações do Início). */
export function useComunicadosRecentes() {
  const { operador } = useOperador();
  const acesso = useAcesso();
  const mural = useAvisos().lista();
  const uid = acesso.equipe().lista.find(u => u.nome === operador?.nome)?.uid || '';
  const veTodos = !!operador?.admin || operador?.nivel === 'diretor' || operador?.nivel === 'dono';
  const agora = new Date();
  return tarefas.ordenarAvisos(mural.avisos.filter(a => veTodos || tarefas.avisoParaMim(a, { uid, departamento: operador?.departamento })))
    .slice(0, 5)
    .map(a => ({ id: a.id, icone: ICONE_DO_TIPO[a.tipo || 'aviso'] || 'alert', titulo: a.titulo || a.texto.split('\n')[0].slice(0, 80), por: a.por, quando: tarefas.quandoFoi(a.em, agora), fixado: !!a.fixado }));
}

/**
 * O supervisor do júnior em Configurações › Usuários (10/12/2026): quem pode ser (Pleno, Sênior, Diretor e o Dono, ativos), o
 * gravado e o mudar. Pelo uid, nunca pelo nome.
 */
export function useSupervisorDoJunior(p: usuarios.Usuario) {
  const mesa = useMesa();
  const equipe = useAcesso().equipe().lista;
  const { toast, aviso } = useRetorno();
  const { pares, carregados } = mesa.pares();
  const atual = pares[p.uid] || '';
  const opcoes = equipe.filter(u => u.ativo && u.uid !== p.uid && !usuarios.ehPessoaReservada(u) && m.podeSupervisionar(u.nivel)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  // o supervisor gravado que saiu da lista (inativo ou mudou de nível) ainda aparece, para não sumir calado
  const fora = atual && !opcoes.some(u => u.uid === atual) ? equipe.find(u => u.uid === atual) : undefined;
  return {
    atual, carregados,
    opcoes: [...(fora ? [{ uid: fora.uid, nome: fora.nome + ' (fora da lista)' }] : []), ...opcoes.map(u => ({ uid: u.uid, nome: u.nome }))],
    async mudar(uid: string) {
      try {
        await mesa.salvarPar(p.uid, uid || null);
        toast(uid ? 'Supervisor de ' + p.nome + ': ' + (equipe.find(u => u.uid === uid)?.nome || '') + '.' : p.nome + ' ficou sem supervisor.');
      } catch (e) { aviso({ tom: 'erro', titulo: 'Não deu para salvar o supervisor', texto: e instanceof Error ? e.message : String(e) }); }
    },
  };
}

/**
 * O histórico das dúvidas para o filtro Dúvidas das Notificações (Vitor, 10/12/2026: "Coloca filtro duvidas"; "coloca tbm para quem
 * enviou o historico disso"): as que eu mandei e as que recebi, abertas e encerradas. null com a novidade desligada.
 */
export function useHistoricoDaMesa() {
  const ligada = useNovidade('chamar-na-mesa');
  const repo = useMesa();
  const imitacao = useImitacao();
  const exemplo = useDuvidasDeExemplo();
  if (!ligada) return null;
  const imagem = (id: string) => (id.startsWith('exemplo-') ? Promise.resolve(imagemDeExemplo(id)) : repo.imagem(id));
  // vendo como outra pessoa, o banco só deixa ler o que é da conta logada: só os exemplos (não mostra o histórico de quem imita)
  const h = imitacao ? { carregadas: true, enviadas: [], recebidas: [] } : repo.historico();
  return { carregadas: h.carregadas, enviadas: [...exemplo.enviadas, ...h.enviadas], recebidas: [...exemplo.recebidas, ...h.recebidas], imagem };
}
export type HistoricoDaMesa = NonNullable<ReturnType<typeof useHistoricoDaMesa>>;

/**
 * O número do sino ao lado da foto (Vitor, 10/12/2026: "um botao de notificacoes do lado esquerdo do perfil, que se tiver numero
 * x de notificacao, aparece no botao"): o que espera a pessoa — as chamadas na mesa sem resposta e os comunicados que pedem o
 * Recebido e ela ainda não marcou.
 */
export function useNotificacoesPendentes(chamadas: number): number {
  const lidas = useLidasDaCaixa(useTarefasDelegadas().eu()?.uid || '');
  const { operador } = useOperador();
  const acesso = useAcesso();
  const mural = useAvisos().lista();
  const uid = acesso.equipe().lista.find(u => !!operador?.email && (u.email || '').toLowerCase() === operador.email.toLowerCase())?.uid || ''; // pela conta, nunca pelo nome
  if (!uid) return chamadas;
  const receber = mural.avisos.filter(a => !!a.pedeConfirmacao && !lidas.has('a' + a.id) && a.porUid !== uid && !tarefas.recebeu(a, uid) && tarefas.avisoParaMim(a, { uid, departamento: operador?.departamento })).length;
  return chamadas + receber;
}
