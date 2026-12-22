// ViewModel da caixa do robô do Gmail (como nas Pendências): o robô (online, lendo, fila, andamento), "Verificar o
// Gmail agora", as abas (de clientes, sem cliente, spam), a busca, e as ações de cada e-mail: salvar os anexos no
// Drive, escolher o cliente, ligar o remetente a um cliente, marcar como spam (admin), abrir no Gmail. O e-mail aberto
// (usePainelDoEmail) pede o texto inteiro ao robô e mostra as respostas; responder vai para a fila dele.
// As abas de cima escolhem a caixa (01/10/2026): a da Nilma Contabilidade e a do setor da pessoa (o do Cadastro);
// o admin vê as três. Ler, salvar e responder vão pela caixa escolhida.
import { entregas as e } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOperador } from '../../casca/operador';
import { useGmailDoEntregas } from '../../dados/repo';

// a aba Enviados (Heverton, 20/10/2026: "colocar os enviados no gmail"): o que a caixa mandou aos clientes
export type AbaDaCaixa = 'clientes' | 'sem-cliente' | 'spam' | 'enviados';
/** o período da lista (14/10/2026: "filtros e agrupamento") */
export type PeriodoDaCaixa = 'tudo' | 'hoje' | '7d' | '30d';

/** O nome da empresa sem o tipo societário no fim (LTDA, ME, EPP, EIRELI, S/A), para caber na linha. */
export function nomeCurto(n: string): string {
  let r = n.trim();
  for (let i = 0; i < 3; i++) r = r.replace(/[\s\-–]+(LTDA\.?|ME|EPP|EIRELI|S\/?A|MEI)\s*$/i, '').trim();
  return r || n;
}

/** O grupo do dia: Hoje, Ontem, Esta semana, Este mês ou Mais antigos. */
export function grupoDoDia(iso: string, agora = Date.now()): string {
  const t = Date.parse(iso);
  if (!t) return 'Mais antigos';
  const dia = (x: number) => { const d = new Date(x); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dias = Math.round((dia(agora) - dia(t)) / 86400000);
  return dias <= 0 ? 'Hoje' : dias === 1 ? 'Ontem' : dias < 7 ? 'Esta semana' : dias < 31 ? 'Este mês' : 'Mais antigos';
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function quandoFoi(iso: string, agora = Date.now()): string {
  const t = Date.parse(iso);
  if (!t) return '';
  const min = Math.round((agora - t) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return 'há ' + min + ' min';
  const d = new Date(t);
  const hoje = new Date(agora);
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function useCaixaDoRobo() {
  const repo = useGmailDoEntregas();
  const { toast, modal } = useRetorno();
  const operador = useOperador().operador;
  const admin = !!operador?.admin;
  const caixas = e.caixasDaPessoa({ admin, departamento: operador?.departamento });
  const caixa = repo.caixa();
  // a caixa guardada no repositório tem de ser uma das que a pessoa vê
  useEffect(() => { if (caixas.length && !caixas.includes(caixa)) repo.usarCaixa(caixas[0]); }, [caixas, caixa, repo]);
  const [aba, setAba] = useState<AbaDaCaixa>('clientes');
  const [busca, setBusca] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoDaCaixa>('tudo');
  const [comAnexo, setComAnexo] = useState(false);
  const [foraDoDrive, setForaDoDrive] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const estado = repo.estado();
  const clientes = repo.clientes().lista;
  const ignorados = repo.ignorados();
  const semDono = useMemo(() => e.semCliente(estado, clientes, ignorados), [estado, clientes, ignorados]);

  const listas: Record<AbaDaCaixa, e.EmailDaCaixa[]> = { clientes: estado.caixa, 'sem-cliente': semDono, spam: estado.spam, enviados: estado.enviados };
  const q = semAcento(busca.trim());
  const desde = periodo === 'tudo' ? 0 : periodo === 'hoje' ? new Date().setHours(0, 0, 0, 0) : Date.now() - (periodo === '7d' ? 7 : 30) * 86400000;
  const linhas = listas[aba].filter(x => (!q || semAcento([x.nome, x.remetente, x.assunto, x.trecho, x.clienteNome || '', ...(x.para || [])].join(' ')).includes(q))
    && (!desde || Date.parse(x.em) >= desde)
    && (!comAnexo || x.arquivos.length > 0)
    && (!foraDoDrive || (x.arquivos.length > 0 && !estado.salvos[x.mensagemId])));
  // os grupos do dia, na ordem da lista (a lista já vem do mais novo para o mais antigo)
  const grupos: { rotulo: string; itens: e.EmailDaCaixa[] }[] = [];
  for (const x of linhas) {
    const g = grupoDoDia(x.em);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.rotulo === g) ultimo.itens.push(x); else grupos.push({ rotulo: g, itens: [x] });
  }
  const porId = new Map(clientes.map(c => [c.id, c]));
  // cada e-mail sem cliente compara as palavras com todos os clientes: uma vez só, até a lista de clientes mudar (10/12/2026)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parecidos = useMemo(() => new WeakMap<e.EmailDaCaixa, ReturnType<typeof e.clienteParecido>>(), [clientes]);
  const todos = [...estado.caixa, ...estado.naoReconhecidos, ...estado.spam, ...estado.enviados];

  async function tentar(oque: string, f: () => Promise<void>, ok: string): Promise<boolean> {
    try { await f(); toast(ok); return true; } catch (err) { toast('Não consegui ' + oque + ': ' + (err as Error).message + '.'); return false; }
  }
  // o "Salvar no Drive" a caminho da fila: o segundo clique poria o mesmo pedido de novo
  const pedindoRef = useRef(new Set<string>());
  const [pedindo, setPedindo] = useState<readonly string[]>([]);

  return {
    // as caixas (abas de cima)
    caixas: caixas.map(c => ({ valor: c, rotulo: e.NOMES_DAS_CAIXAS[c] })),
    caixa,
    escolherCaixa: (c: e.CaixaDoGmail) => { setAberto(null); repo.usarCaixa(c); },
    exemplos: repo.exemplos,
    carregando: !estado.carregado,
    erro: estado.erro ? 'Não consegui ler o robô (' + estado.erro + '). Só o admin e o contábil veem a caixa dele.' : '',
    robo: {
      online: estado.online,
      visto: estado.vistoEm ? quandoFoi(estado.vistoEm) : '',
      lendo: estado.status === 'lendo',
      erro: estado.status === 'erro' ? estado.statusMsg : '',
      naFila: estado.naFila,
      ultimaLeitura: estado.ultimaExecucao ? quandoFoi(estado.ultimaExecucao) : '',
      andamento: estado.andamento,
    },
    aba, setAba,
    contagem: { clientes: estado.caixa.length, 'sem-cliente': semDono.length, spam: estado.spam.length, enviados: estado.enviados.length } as Record<AbaDaCaixa, number>,
    busca, setBusca,
    linhas, grupos,
    periodo, setPeriodo, comAnexo, setComAnexo, foraDoDrive, setForaDoDrive,
    filtrando: periodo !== 'tudo' || comAnexo || foraDoDrive,
    limparFiltros: () => { setPeriodo('tudo'); setComAnexo(false); setForaDoDrive(false); },
    /** quem mandou, para a linha: o código do cliente e o nome curto (o fantasia, ou o nome sem LTDA/ME/EPP) */
    quem(x: e.EmailDaCaixa): { codigo: string; nome: string; completo: string } {
      const c = x.clienteId ? porId.get(x.clienteId) : undefined;
      const completo = c?.nome || x.clienteNome || x.nome || x.remetente;
      return { codigo: c?.codigo || '', nome: c?.fantasia || (c || x.clienteNome ? nomeCurto(completo) : completo), completo };
    },
    clientes,
    admin,
    salvo: (x: e.EmailDaCaixa) => estado.salvos[x.mensagemId] || null,
    parecido: (x: e.EmailDaCaixa) => {
      if (!parecidos.has(x)) parecidos.set(x, e.clienteParecido(x, clientes));
      return parecidos.get(x) ?? null;
    },
    /** os clientes que batem com a busca (código ou nome), para escolher o dono do e-mail */
    clientesQueBatem(busca: string): e.ClienteDoEntregas[] {
      const t = semAcento(busca.trim());
      if (!t) return [];
      return clientes.filter(c => c.codigo === t || c.codigo.startsWith(t) || semAcento(c.nome).includes(t)).slice(0, 8);
    },
    linkDoGmail: e.linkDoGmail,
    quandoFoi,
    verificar: () => tentar('pedir a leitura', () => repo.verificar(3), estado.online ? 'Pedido na fila: o robô vai ler os e-mails dos últimos 3 dias.' : 'Pedido na fila: o robô está fora do ar e lê quando voltar.'),
    cancelar: () => tentar('parar', () => repo.cancelar(), 'Pedido para parar na fila do robô.'),
    async salvarNoDrive(x: e.EmailDaCaixa, clienteId?: string | null) {
      const id = x.mensagemId;
      if (pedindoRef.current.has(id)) return;
      pedindoRef.current.add(id); setPedindo([...pedindoRef.current]);
      try { await tentar('pedir', () => repo.salvarNoDrive(id, clienteId ?? x.clienteId), 'O robô vai salvar os anexos no Drive.'); }
      finally { pedindoRef.current.delete(id); setPedindo([...pedindoRef.current]); }
    },
    pedindo: (x: e.EmailDaCaixa) => pedindo.includes(x.mensagemId),
    /** "Não é deste cliente": tira o remetente do cliente e o e-mail volta para "sem cliente" */
    async desligar(x: e.EmailDaCaixa) {
      if (!x.clienteId) return false;
      const ok = await modal({ icone: 'alert', titulo: 'Não é de ' + (x.clienteNome || 'deste cliente') + '?',
        texto: x.remetente + ' sai do cadastro de ' + (x.clienteNome || 'cliente') + ' e este e-mail volta para Sem cliente (o que o robô marcou no mês por causa dele é desfeito). Depois, escolha o cliente certo lá.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Tirar do cliente', valor: true, variante: 'btn-primary' }] });
      if (!ok) return false;
      return tentar('tirar do cliente', () => repo.desligarRemetente(x.mensagemId, x.clienteId as string, x.remetente),
        x.remetente + ' não é mais de ' + (x.clienteNome || 'cliente') + '. O e-mail volta para Sem cliente em instantes.');
    },
    ligar: (x: e.EmailDaCaixa, clienteId: string) => {
      const c = clientes.find(k => k.id === clienteId);
      return tentar('ligar o remetente', () => repo.ligarRemetente(clienteId, x.remetente), x.remetente + ' agora é de ' + (c?.nome || 'cliente') + '.');
    },
    async ignorar(x: e.EmailDaCaixa) {
      if (!admin) { toast('Só um administrador marca remetente como spam.'); return false; }
      const ok = await modal({ icone: 'alert', titulo: 'Marcar como spam?', texto: 'Os e-mails de ' + x.remetente + ' passam a ir para a pasta Spam.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'É spam', valor: true, variante: 'btn-danger' }] });
      if (!ok) return false;
      return tentar('marcar como spam', () => repo.ignorar(x.remetente), x.remetente + ' marcado como spam.');
    },
    abrir: setAberto,
    aberto: aberto ? todos.find(x => x.mensagemId === aberto) || null : null,
    fechar: () => setAberto(null),
  };
}

export type VmCaixa = ReturnType<typeof useCaixaDoRobo>;

/** O e-mail aberto: o texto inteiro (o robô busca), as respostas pedidas e responder. */
export function usePainelDoEmail(email: e.EmailDaCaixa) {
  const repo = useGmailDoEntregas();
  const { toast } = useRetorno();
  const [lido, setLido] = useState<{ carregando: boolean; email: e.EmailLido | null; erro: string }>({ carregando: true, email: null, erro: '' });
  const [respostas, setRespostas] = useState<e.RespostaPedida[]>([]);
  const [texto, setTexto] = useState('');
  const [todos, setTodos] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vale = true;
    repo.ler(email.mensagemId).then(
      m => { if (vale) setLido({ carregando: false, email: m, erro: '' }); },
      (err: Error) => { if (vale) setLido({ carregando: false, email: null, erro: err.message }); },
    );
    const parar = repo.respostas(email.mensagemId, setRespostas);
    return () => { vale = false; parar(); };
  }, [repo, email.mensagemId]);

  return {
    lido, respostas, texto, setTexto, todos, setTodos, enviando,
    /** true = a resposta entrou na fila (só aí o formulário fecha) */
    async responder(): Promise<boolean> {
      if (!texto.trim() || enviando) return false;
      setEnviando(true);
      try {
        await repo.responder({ mensagemId: email.mensagemId, corpo: texto.trim(), todos, para: email.remetente, assunto: email.assunto, clienteId: email.clienteId });
        setTexto('');
        setTodos(false);
        toast('Resposta na fila do robô.');
        return true;
      } catch (err) {
        toast('Não consegui pôr a resposta na fila: ' + (err as Error).message + '.');
        return false;
      } finally { setEnviando(false); }
    },
  };
}
