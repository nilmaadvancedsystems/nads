// ViewModel das reuniões nas Notificações do Início novo (Vitor, 13/11/2026). O papel vem do nível: o Sênior pede (e escolhe
// quem vai), o Diretor e o Dono decidem (revisar com prazo, aprovar ou recusar com a observação) e marcam direto, os outros
// participam (comentam quando a reunião é finalizada). Quem vê, o status de agora e o que cada um pode fazer vêm do core
// (tarefas.reunioes). No modo desenvolvedor, o ⚡ simula o nível.
import { tarefas, usuarios } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { encolherAnexo } from '../../dados/encolherAnexo';
import { useAcesso, usePerfisDeTeste, useReunioes, useTarefasDelegadas } from '../../dados/repo';
import type { QualArquivo } from '../../dados/reunioes';
import { useOperador, type Operador } from '../../casca/operador';
import { useSaudacaoSimulada } from './saudacaoSimulada';

const r = tarefas.reunioes;
const quandoTexto = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const agoraLocal = () => { const d = new Date(); return tarefas.delegadas.hojeIso(d) + 'T' + d.toTimeString().slice(0, 5); };
/** os arquivos do Problema e da Solução: texto, Word, Excel ou PDF */
export const ACEITA_NA_REUNIAO = '.txt,.doc,.docx,.xls,.xlsx,.csv,.pdf';

/** O nível que vale no Início novo: no modo desenvolvedor, o simulado pelo ⚡ (o Sênior, o Diretor, o Pleno); fora dele, o da conta. */
export function useNivelDoInicio() {
  const op = useOperador().operador as Operador;
  const [dev] = useModoDesenvolvedor();
  const simulada = useSaudacaoSimulada();
  // no modo convidado (26/11/2026), o nível de quem o Início está sendo: o convidado ou a pessoa do "Agir como"
  const t = usePerfisDeTeste();
  const equipe = useAcesso().equipe().lista;
  const sendo = dev && t.agindo ? equipe.find(u => u.uid === t.agindo?.uid) : undefined;
  return dev && simulada.nivel ? simulada.nivel : sendo ? sendo.nivel : op.nivel;
}

export function useReunioesDoInicio() {
  const { toast, aviso } = useRetorno();
  const nivel = useNivelDoInicio();
  const papel = r.papelPeloNivel(nivel);
  const aprova = papel === 'aprova';
  const repo = useReunioes();
  const eu = useTarefasDelegadas().eu();
  const uid = eu?.uid || '';
  const acesso = useAcesso();
  const agora = agoraLocal();
  const ativos = acesso.equipe().lista.filter(u => u.ativo);
  // o pedido da tela (sem a caixinha): o Diretor ou o Dono participa quando algum convidado é Diretor ou Dono
  type PedidoDaTela = Omit<tarefas.reunioes.PedidoDeReuniao, 'comDiretor'>;
  const comNivel = (p: PedidoDaTela): tarefas.reunioes.PedidoDeReuniao => ({ ...p, comDiretor: r.comDiretorEntre(p.participantes, ativos) });
  const { carregadas, reunioes } = repo.lista();
  const visiveis = r.ordenar(reunioes.filter(x => r.ve(x, uid, aprova)), agora);
  const erro = (titulo: string) => (e: unknown) => aviso({ tom: 'erro', titulo, texto: e instanceof Error ? e.message : String(e) });
  const fazer = (titulo: string, f: () => Promise<void>, ok?: string): Promise<boolean> => f().then(() => { if (ok) toast(ok); return true; }).catch((e: unknown) => { erro(titulo)(e); return false; });
  const item = (x: tarefas.reunioes.Reuniao) => {
    const status = r.statusDaReuniao(x, agora);
    return {
      ...x, statusAgora: status, rotulo: r.ROTULO_DO_STATUS[status], tom: r.TOM_DO_STATUS[status],
      quandoTexto: quandoTexto(x.quando), pedidaEm: quandoTexto(x.em), acoes: r.acoes(x, { uid, aprova }, agora),
      duracaoTexto: r.rotuloDaDuracao(x.duracao), tipoRotulo: r.rotuloDoTipoDaReuniao(x.tipo),
      faltaComentar: r.faltaComentar(x).map(p => p.nome), souResponsavel: r.responsavel(x, uid),
      /** a minha resposta (true vai, false não vai, null ainda não respondi) e quem não respondeu */
      minhaPresenca: x.presencas.find(p => p.uid === uid)?.vai ?? null, semResposta: r.semResposta(x).map(p => p.nome),
      /** quando foi marcada ou mudada pela última vez, e se foi a própria pessoa (as Notificações, 22/12/2026) */
      ultimaMudanca: r.ultimaMudanca(x), mudeiEu: !!eu && r.mudancaDaPessoa(x, eu),
      /** no dia, ainda não iniciada: o card fica vermelho e pisca (24/11/2026) */
      pisca: r.piscaNoDia(x, agora),
      /** remarcada nas últimas 24 h: o card do dia novo aparece mesmo além das 4 primeiras */
      remarcadaAgora: !!x.remarcadaDe && r.recente(x.remarcadaEm, Date.now()),
    };
  };
  return {
    papel, nivel, carregadas,
    lista: visiveis.map(item),
    /** as que esperam a decisão (o Diretor e o Dono) ou os pedidos da pessoa (o Sênior) */
    solicitacoes: visiveis.filter(x => x.origem === 'pedido' && (aprova ? x.status === 'em-analise' || x.status === 'revisando' : x.criadaPor.uid === uid)).map(item),
    pendentes: aprova ? visiveis.filter(x => x.origem === 'pedido' && (x.status === 'em-analise' || x.status === 'revisando')).length : 0,
    /** as próximas, para o Painel e o calendário (aprovadas ou remarcadas, de hoje em diante) */
    proximas: visiveis.filter(x => (x.status === 'aprovada' || x.status === 'remarcada') && x.quando >= agora.slice(0, 10)).map(item),
    /**
     * as mudanças das últimas 24 h, para o Painel (Vitor, 24/11/2026): a cancelada fica com o card "Cancelada"; a remarcada
     * deixa o card do dia de antes (com o ícone trocado) além do card do dia novo
     */
    // a finalizada também fica 24 h (24/11/2026: "fica cancelada ou finalizada"); a fixada aparece só como fixada
    mudancas: visiveis.flatMap(x => {
      type Mudanca = 'cancelada' | 'remarcada' | 'finalizada';
      const agoraMs = Date.now();
      if (x.fixada) return [];
      if (x.status === 'cancelada' && r.recente(x.canceladaEm, agoraMs)) return [{ ...item(x), mudanca: 'cancelada' as Mudanca, diaDoCard: x.quando, quandoNovo: '' }];
      if ((x.status === 'finalizada' || x.status === 'concluida' || x.status === 'encerrada') && r.recente(r.finalizadaEm(x), agoraMs)) return [{ ...item(x), mudanca: 'finalizada' as Mudanca, diaDoCard: x.quando, quandoNovo: '' }];
      if ((x.status === 'remarcada' || x.status === 'aprovada') && x.remarcadaDe && r.recente(x.remarcadaEm, agoraMs)) return [{ ...item(x), mudanca: 'remarcada' as Mudanca, diaDoCard: x.remarcadaDe, quandoNovo: quandoTexto(x.quando) }];
      return [];
    }),
    /** as fixadas no Painel pelo Diretor ou pelo Dono (24/11/2026): quem vê a reunião vê o card e baixa os arquivos */
    fixadas: visiveis.filter(x => x.fixada).map(item),
    /** quem pode ir (a equipe ativa, sem a própria pessoa) */
    equipe: ativos.filter(u => u.uid !== uid && !usuarios.ehContaReservada(u.email)).map(u => ({ uid: u.uid, nome: u.nome })),
    aceita: ACEITA_NA_REUNIAO,
    tipos: r.TIPOS_DA_REUNIAO, duracoes: r.DURACOES.map(m => ({ valor: m, rotulo: r.rotuloDaDuracao(m) })),
    problemaDaRecusa: r.problemaDaRecusa,
    problemaDoPedido: (p: PedidoDaTela) => r.problemaDoPedido(comNivel(p)),
    async pedir(p: PedidoDaTela): Promise<boolean> {
      try { await repo.pedir(comNivel(p), aprova); toast(aprova ? 'Reunião marcada: já aparece para todos.' : 'Reunião pedida: o Diretor vai aprovar ou não.'); return true; }
      catch (e) { erro('A reunião não foi pedida')(e); return false; }
    },
    revisar: (id: string, prazo: string) => fazer('Não deu para revisar', () => repo.revisar(id, prazo), 'Em revisão, com o prazo de resposta.'),
    decidir: (id: string, aprovar: boolean, obs: string) => fazer('Não deu para decidir', () => repo.decidir(id, aprovar, obs), aprovar ? 'Reunião aprovada.' : 'Reunião recusada.'),
    remarcar: (id: string, quando: string) => fazer('Não deu para remarcar', () => repo.remarcar(id, quando), 'Reunião remarcada.'),
    fixar: (id: string, sim: boolean) => fazer(sim ? 'Não deu para fixar' : 'Não deu para tirar do Painel', () => repo.fixar(id, sim), sim ? 'Reunião fixada no Painel.' : 'Reunião tirada do Painel.'),
    cancelar: (id: string) => fazer('Não deu para cancelar', () => repo.cancelar(id), 'Reunião cancelada.'),
    /** editar e excluir (10/12/2026): quem aprova ou quem criou */
    podeMexer: (x: { criadaPor: { uid: string } }) => aprova || x.criadaPor.uid === uid,
    editar: (id: string, titulo: string, pauta: string) => fazer('Não deu para editar', () => repo.editar(id, titulo, pauta), 'Reunião editada.'),
    apagar: (id: string) => fazer('Não deu para excluir', () => repo.apagar(id), 'Reunião excluída.'),
    confirmar: (id: string, vai: boolean) => fazer('A resposta não foi salva', () => repo.confirmar(id, vai), vai ? 'Presença confirmada.' : 'Avisado que você não vai.'),
    iniciar: (id: string) => fazer('Não deu para iniciar', () => repo.iniciar(id), 'Reunião em andamento.'),
    anexar: (id: string, qual: QualArquivo, arquivo: File) => fazer('O arquivo não foi anexado', async () => repo.anexar(id, qual, await encolherAnexo(arquivo)), 'Arquivo anexado.'),
    /** o botão de download do card (24/11/2026): baixa o Problema e a Solução que tiver */
    async baixarArquivos(id: string) {
      const x = reunioes.find(y => y.id === id);
      for (const qual of ['problema', 'solucao'] as const) if (x?.[qual]) await this.baixar(id, qual);
    },
    async baixar(id: string, qual: QualArquivo) {
      const a = reunioes.find(x => x.id === id)?.[qual];
      const bytes = await repo.baixar(id, qual).catch(() => null);
      if (!a || !bytes) { toast('O arquivo não foi encontrado.'); return; }
      baixarBytes(bytes, a.nome, 'application/octet-stream');
    },
    finalizar: (id: string) => fazer('Não deu para finalizar', () => repo.finalizar(id), 'Reunião finalizada.'),
    comentar: (id: string, texto: string) => fazer('O comentário não foi salvo', () => repo.comentar(id, texto), 'Comentário salvo.'),
    encerrar: (id: string) => fazer('Não deu para encerrar', () => repo.encerrar(id), 'Reunião encerrada.'),
  };
}
