// Importar o balancete ao delegar (Vitor, 03/12/2026; só para quem é do Contábil e Sênior, Diretor ou Dono): o Excel do balancete do Alterdata (o normal ou
// o dinâmico, o mesmo leitor da Importação da Conferência), a lista das contas analíticas com o saldo, e quem delega marca as que
// a pessoa vai revisar e escreve uma observação em cada uma. Cada uma, no OK, vira item do checklist da tarefa ("Revisar 21303
// Rescisões a pagar (483,29 D): não zera, conferir o TRCT"). Nada vai para o banco além da descrição da tarefa.
// O botão Vitor (03/12/2026: "Coloca o botão Vitor lá... também"): para quem tem o robô do Alterdata no PC, o mesmo pedido do
// balancete do período da Importação (pedidosAlterdata, tipo balancetePeriodo) para o cliente da tarefa, no período que a pessoa
// escolhe ao clicar; a planilha que o robô devolve entra na mesma lista. Quem não tem o robô segue com o arquivo (qualquer período).
import { conferencia, formatos, tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { roboDePcDoUsuario } from '../../../dados/notasDoFiscal.firestore';
import { useNotasDoRobo } from '../../../etapas/conferencia/telas/importacao/useNotasDoRobo';
import { useNovidade } from '../../../../../comum/novidades';
import { useModoDesenvolvedor } from '../../../../../comum/modoDesenvolvedor';
import { useOperador } from '../../../casca/operador';
import { useAcesso, usePerfisDeTeste, useTarefasDelegadas } from '../../../dados/repo';

const ch = tarefas.checklist;
type Conta = conferencia.Conta;
export const ACEITAR_BALANCETE = '.xls,.xlsx,.xlsm,.xlsb,.csv,.ods';
const MAIOR_OBSERVACAO = 200;

const semAcento = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** os níveis do Contábil que veem a importação (Vitor, 03/12/2026: "os seniores, diretores, e donos que tem contabil") */
const NIVEIS_DO_BALANCETE: readonly (string | null)[] = ['senior', 'diretor', 'dono'];

/**
 * Só para quem é do Contábil e Sênior, Diretor ou Dono: o setor e o nível da conta de quem está delegando (o operador, que
 * vem do uid; no "Imitar…", o da pessoa imitada; no modo convidado, os do convidado, como o nível do Início).
 */
function useVeOBalancete(): boolean {
  const op = useOperador().operador;
  const [dev] = useModoDesenvolvedor();
  const teste = usePerfisDeTeste();
  const equipe = useAcesso().equipe().lista;
  const sendo = dev && teste.agindo ? equipe.find(u => u.uid === teste.agindo?.uid) : undefined;
  const quem = sendo ?? op;
  return !!quem && quem.departamento === 'contabil' && NIVEIS_DO_BALANCETE.includes(quem.nivel);
}

/** o mês anterior ao de hoje (no horário de Brasília), 'aaaa-mm': o do fechamento que se revisa */
function mesPassado(): string {
  const [a, m] = formatos.diaEmBrasilia().split('-').map(Number);
  return m === 1 ? a - 1 + '-12' : a + '-' + String(m - 1).padStart(2, '0');
}
const mesNaTela = (mes: string) => mes.slice(5) + '/' + mes.slice(0, 4);

/** cliente: o primeiro cliente da tarefa com código (o do pedido ao robô) */
export function useBalanceteNoChecklist(descricao: string, onMudar: (descricao: string) => void, maior: number, cliente: { codigo: number | null; nome: string } | null) {
  const disponivel = useVeOBalancete();
  const eu = useTarefasDelegadas().eu();
  const [contas, setContas] = useState<Conta[] | null>(null);
  const { modal } = useRetorno();
  // reimportar (a novidade 'reimportar-balancete'): com contas no checklist, o balancete novo tira os checks, e avisa antes
  const podeReimportar = useNovidade('reimportar-balancete');
  const atual = useRef(descricao);
  useEffect(() => { atual.current = descricao; }, [descricao]);
  // em árvore, com as sintéticas (a novidade 'balancete-em-arvore'; 11/12/2026): todas as linhas do arquivo e as abertas
  const emArvore = useNovidade('balancete-em-arvore');
  const [arvore, setArvore] = useState<conferencia.LinhaDaArvore[]>([]);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set());
  const [origem, setOrigem] = useState('');
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  // as contas marcadas (pelo código) e a observação de cada uma
  const [marcadas, setMarcadas] = useState<Record<string, string>>({});
  const [busca, setBusca] = useState('');
  const [soComSaldo, setSoComSaldo] = useState(true);
  // as contas que a pessoa tirou da lista (Vitor, 04/12/2026: "deixa eu remover também algumas coisas do balancete"): só some da
  // caixa; reimportar ou fechar volta com todas
  const [removidas, setRemovidas] = useState<ReadonlySet<string>>(() => new Set());

  async function abrir(f: File | null | undefined, rotulo?: string) {
    if (!f) return;
    setLendo(true); setErro('');
    try {
      const lido = conferencia.lerBalanceteDoArquivo(conferencia.lerPlanilha(await f.arrayBuffer()));
      // as analíticas, na ordem do plano de contas (as sintéticas só somam as de baixo)
      const lista = Object.values(lido.contas).filter(x => !x.sintetica).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
      if (!lista.length) {
        setErro('Não achei contas nesse arquivo. Use o balancete do Alterdata em Excel: o normal (com o código da conta entre colchetes) ou o dinâmico (uma coluna por mês).');
        return;
      }
      const mes = lido.dinamico ? ', saldo de ' + lido.dinamico.mes.slice(5) + '/' + lido.dinamico.mes.slice(0, 4) : '';
      const linhas = conferencia.arvoreDoBalancete(Object.values(lido.contas));
      setArvore(linhas);
      // todas as sintéticas abertas (Vitor, 17/12/2026: "abra com tudo aberto, os dropdowns, estou clicando manualmente")
      setAbertas(new Set(linhas.filter(x => x.conta.sintetica).map(x => x.conta.codigo)));
      if (podeReimportar) {
        const d = ch.comBalanceteNovo(atual.current, lista);
        if (d !== atual.current && d.length <= maior) {
          // a importação mexe no checklist (Vitor, 17/12/2026: "desfazer ao adicionar conta no checklist, na hora que importo o balancete")
          setAdicoes(a => [...a, { codigos: [], obs: {}, antes: atual.current }]);
          onMudar(d);
        }
      }
      setContas(lista); setOrigem(rotulo || f.name + mes); setMarcadas({}); setBusca(''); setSoComSaldo(true); setRemovidas(new Set());
    } catch (e) {
      setErro('Não deu para ler o arquivo' + (e instanceof Error && e.message ? ': ' + e.message : '.'));
    } finally {
      setLendo(false);
    }
  }

  // o botão Vitor: o balancete do período pelo robô do PC (só quem tem o robô; o cliente da tarefa com código). Clicar pergunta o
  // período (Vitor, 03/12/2026: "Quando clicar em Vitor, você pergunta o período do balancete que eu quero"); o Puxar pede.
  const temRobo = disponivel && !!roboDePcDoUsuario();
  const [periodo, setPeriodo] = useState<[string, string]>(() => [mesPassado(), mesPassado()]);
  const [perguntando, setPerguntando] = useState<[string, string] | null>(null);
  const empresa = cliente?.codigo != null ? cliente : null;
  const textoDoPeriodo = (p: readonly string[]) => (p[0] === p[1] ? mesNaTela(p[0]) : mesNaTela(p[0]) + ' a ' + mesNaTela(p[1]));
  const robo = useNotasDoRobo({
    tipo: 'balancete', codigo: temRobo && empresa ? empresa.codigo : null, empresa: empresa?.nome || '', meses: periodo,
    importar: f => abrir(f, textoDoPeriodo(periodo)),
  });
  // o pedir do robô usa o período da tela: troca o período e pede quando a tela já está com ele
  const [pedirAgora, setPedirAgora] = useState(false);
  useEffect(() => {
    if (!pedirAgora || !robo.disponivel) return;
    setPedirAgora(false);
    void robo.pedir();
  }, [pedirAgora, periodo, robo.disponivel]); // eslint-disable-line react-hooks/exhaustive-deps
  function puxarPeriodo() {
    if (!perguntando) return;
    const [a, b] = perguntando;
    setPeriodo(a <= b ? [a, b] : [b, a]); setPerguntando(null); setErro(''); setPedirAgora(true);
  }

  // as contas que já estão no checklist (o item "Revisar <código> …"): a linha delas fica marcada e travada
  const noChecklist = useMemo(() => {
    const ja = new Set<string>();
    for (const it of ch.separar(descricao).itens) { const m = /^Revisar (\S+) /.exec(it.texto); if (m) ja.add(m[1]); }
    return ja;
  }, [descricao]);

  // as que já foram marcadas como feitas: essas não saem pelo Desfazer
  const feitasNoChecklist = useMemo(() => {
    const feitas = new Set<string>();
    for (const it of ch.separar(descricao).itens) { const m = /^Revisar (\S+) /.exec(it.texto); if (m && it.feito) feitas.add(m[1]); }
    return feitas;
  }, [descricao]);
  // o que se pôs no checklist, para desfazer (Vitor, 17/12/2026: "da uma funcao tb de desfazer ao adicionar no checklist, fica
  // permanente quando eu adiciono a conta"): cada vez, as contas e a observação que estava escrita
  const [adicoes, setAdicoes] = useState<{ codigos: string[]; obs: Record<string, string>; antes?: string }[]>([]);

  const reimporta = podeReimportar && noChecklist.size > 0;
  /** importar de novo avisa antes; a ação roda no próprio clique (o navegador só abre a escolha do arquivo no clique) */
  function antesDeImportar(acao: () => void) {
    if (!reimporta) { acao(); return; }
    void modal<boolean>({
      icone: 'alert', titulo: 'Reimportar o balancete?',
      texto: 'Os checks das contas serão perdidos: elas voltam para pendentes, com o saldo novo. Os comentários ficam.',
      botoes: [{ rotulo: 'Reimportar', valor: true, variante: 'btn-primary', aoClicar: acao }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
  }

  const visiveis = useMemo(() => {
    if (!contas) return [];
    const q = semAcento(busca.trim());
    return contas.filter(x => (x.codigo in marcadas) || (!removidas.has(x.codigo) && (!soComSaldo || Math.abs(x.valor) >= 0.005) && (!q || x.codigo.includes(q) || semAcento(x.nome).includes(q))));
  }, [contas, busca, soComSaldo, marcadas, removidas]);

  // as linhas da árvore: as sintéticas que têm alguma conta para mostrar; a fechada esconde as de baixo (buscando, tudo aberto)
  const linhasDaArvore = useMemo(() => {
    if (!emArvore) return [];
    const mostra = new Set(visiveis.map(x => x.codigo));
    const comFilha = new Map<string, number>();
    for (const l of arvore) if (mostra.has(l.conta.codigo)) for (const p of l.pais) comFilha.set(p, (comFilha.get(p) ?? 0) + 1);
    const buscando = !!busca.trim();
    return arvore.filter(l => (l.conta.sintetica ? comFilha.has(l.conta.codigo) : mostra.has(l.conta.codigo)) && (buscando || l.pais.every(p => abertas.has(p))))
      .map(l => ({ ...l, quantas: comFilha.get(l.conta.codigo) ?? 0, aberta: buscando || abertas.has(l.conta.codigo) }));
  }, [emArvore, arvore, visiveis, abertas, busca]);
  const sinteticas = arvore.filter(l => l.conta.sintetica).map(l => l.conta.codigo);
  const tudoAberto = sinteticas.length > 0 && sinteticas.every(c => abertas.has(c));

  // o check da sintética (a novidade 'grupo-no-checklist'): as contas dela que estão na lista, cada uma com a mãe de título
  const podeGrupo = useNovidade('grupo-no-checklist');
  const daSintetica = (codigo: string) => {
    const mostra = new Set(visiveis.map(x => x.codigo));
    const nome = new Map(arvore.map(l => [l.conta.codigo, (l.conta.codigo + ' ' + l.conta.nome).replace(/\s+/g, ' ').trim()]));
    return arvore.filter(l => !l.conta.sintetica && l.pais.includes(codigo) && mostra.has(l.conta.codigo))
      .map(l => ({ conta: l.conta, grupo: nome.get(l.pais[l.pais.length - 1]) ?? codigo }));
  };
  /** todas, algumas ou nenhuma das contas da sintética no checklist */
  function situacaoDaSintetica(codigo: string): 'todas' | 'algumas' | 'nenhuma' {
    const cs = daSintetica(codigo), n = cs.filter(x => noChecklist.has(x.conta.codigo)).length;
    return !n ? 'nenhuma' : n === cs.length ? 'todas' : 'algumas';
  }
  function alternarSintetica(codigo: string) {
    const cs = daSintetica(codigo);
    const { texto, itens } = ch.separar(descricao);
    const limpos = itens.filter(i => i.texto.trim());
    // desmarcar tira as contas que ninguém marcou nem comentou
    const tirar = new Set(cs.map(x => x.conta.codigo));
    const novos = situacaoDaSintetica(codigo) === 'todas'
      ? limpos.filter(i => { const x = ch.contaDoItem(i.texto); return !x || !tirar.has(x.codigo) || i.feito || !!x.observacao; })
      : ch.comContasEmGrupo(limpos, cs);
    const d = ch.juntar(texto, novos);
    if (d.length > maior && d.length > descricao.length) {
      setErro('Não cabe na tarefa (até ' + maior.toLocaleString('pt-BR') + ' letras): são ' + cs.length + ' contas. Marque um grupo menor.');
      return;
    }
    setErro('');
    const novas = situacaoDaSintetica(codigo) === 'todas' ? [] : cs.map(x => x.conta.codigo).filter(k => !noChecklist.has(k));
    if (novas.length) setAdicoes(a => [...a, { codigos: novas, obs: {} }]);
    onMudar(d);
    setMarcadas(m => Object.fromEntries(Object.entries(m).filter(([k]) => !tirar.has(k))));
  }

  /** tira do checklist as contas que ainda ninguém marcou como feitas; devolve as que ficaram */
  function tirarDoChecklist(codigos: readonly string[]): string[] {
    const sair = new Set(codigos), ficaram: string[] = [];
    const { texto, itens } = ch.separar(descricao);
    const novos = itens.filter(i => {
      const m = /^Revisar (\S+) /.exec(i.texto);
      if (!m || !sair.has(m[1])) return true;
      if (i.feito) { ficaram.push(m[1]); return true; }
      return false;
    });
    onMudar(ch.juntar(texto, novos));
    return ficaram;
  }
  function desfazer() {
    // as que a pessoa já tirou à mão (o Tirar ou o lixo do item) não contam
    let i = adicoes.length - 1;
    while (i >= 0 && adicoes[i].antes === undefined && !adicoes[i].codigos.some(k => noChecklist.has(k))) i--;
    if (i < 0) { setAdicoes([]); return; }
    const ultima = adicoes[i];
    setAdicoes(a => a.slice(0, i));
    // a importação: o checklist volta como estava antes dela
    if (ultima.antes !== undefined) { onMudar(ultima.antes); setErro(''); return; }
    const ficaram = tirarDoChecklist(ultima.codigos);
    setMarcadas(m => ({ ...m, ...Object.fromEntries(Object.entries(ultima.obs).filter(([k]) => !ficaram.includes(k))) }));
    setErro(ficaram.length ? 'Já marcada como feita, ficou no checklist: ' + ficaram.join(', ') : '');
  }
  /** a conta que acabou de entrar sai do checklist (a marcada como feita não sai) */
  function tirar(codigo: string) {
    const ficaram = tirarDoChecklist([codigo]);
    setErro(ficaram.length ? 'A conta ' + codigo + ' já foi marcada como feita: desmarque antes de tirar.' : '');
  }

  const alternar = (codigo: string) => setMarcadas(m => {
    const novo = { ...m };
    if (codigo in novo) delete novo[codigo]; else novo[codigo] = '';
    return novo;
  });
  const setObservacao = (codigo: string, texto: string) => setMarcadas(m => ({ ...m, [codigo]: texto.slice(0, MAIOR_OBSERVACAO) }));
  const fechar = () => { setContas(null); setMarcadas({}); setErro(''); setBusca(''); setRemovidas(new Set()); };

  /**
   * A conta marcada, com a observação, entra na hora no fim do checklist (Vitor, 03/12/2026: "dando um ok, ele lá em cima faz
   * tipo uma fila em cima do checklist"); o item em branco do botão do checklist sai.
   */
  function confirmar(codigo: string) {
    const conta = contas?.find(x => x.codigo === codigo);
    if (!conta) return;
    // o comentário vai com a marca de quem o escreveu (Vitor, 17/12/2026: "eu fazer comentario e aparecer ela"): sem a marca, o
    // comentário virava o de quem criou a tarefa
    const escrito = (marcadas[codigo] || '').replace(/\s+/g, ' ').trim();
    const observacao = escrito && eu ? ch.comComentario('', eu.uid, escrito, ch.horaDaObservacao()) : escrito;
    const { texto, itens } = ch.separar(descricao);
    const existentes = itens.filter(i => i.texto.trim());
    const d = ch.juntar(texto, [...existentes, { feito: false, texto: ch.itemDaConta(conta, observacao) }]);
    if (d.length > maior) {
      setErro('Não cabe na tarefa (até ' + maior.toLocaleString('pt-BR') + ' letras): encurte as observações ou tire itens do checklist.');
      return;
    }
    setErro('');
    setAdicoes(a => [...a, { codigos: [codigo], obs: { [codigo]: marcadas[codigo] || '' } }]);
    onMudar(d);
    setMarcadas(m => { const novo = { ...m }; delete novo[codigo]; return novo; });
  }

  return {
    /** o botão e a caixa só aparecem para o Contábil (Sênior, Diretor ou Dono) */
    disponivel, reimporta, antesDeImportar,
    aberto: !!contas, lendo, erro, origem, total: contas?.length ?? 0, visiveis, marcadas, noChecklist, feitasNoChecklist,
    /** desfaz a última vez que se pôs conta no checklist (null = nada para desfazer) e tira uma conta de lá */
    desfazer: adicoes.some(a => a.antes !== undefined || a.codigos.some(k => noChecklist.has(k))) ? desfazer : null, tirar,
    quantasNoChecklist: contas ? contas.filter(x => noChecklist.has(x.codigo)).length : 0,
    /** a árvore do balancete (null: a lista solta de antes) */
    arvore: emArvore ? linhasDaArvore : null,
    podeGrupo, situacaoDaSintetica, alternarSintetica,
    abrirOuFechar: (codigo: string) => setAbertas(s => { const n = new Set(s); if (!n.delete(codigo)) n.add(codigo); return n; }),
    tudoAberto, abrirTudo: () => setAbertas(tudoAberto ? new Set() : new Set(sinteticas)),
    removidas: removidas.size,
    remover: (codigo: string) => setRemovidas(s => new Set(s).add(codigo)),
    voltarRemovidas: () => setRemovidas(new Set()),
    busca, setBusca, soComSaldo, setSoComSaldo, abrir, alternar, setObservacao, fechar, confirmar, maiorObservacao: MAIOR_OBSERVACAO,
    /** o botão Vitor: aparece para quem tem o robô no PC; sem cliente com código, desligado com o porquê */
    vitor: temRobo ? {
      robo, rotulo: robo.rotulo || (roboDePcDoUsuario()?.rotulo ?? ''), semCliente: !empresa, empresa: empresa?.nome || '',
      /** o período sendo escolhido (null = a pergunta fechada) */
      perguntando, maxMes: formatos.diaEmBrasilia().slice(0, 7),
      perguntar: () => { setErro(''); setPerguntando(periodo); },
      setInicio: (m: string) => setPerguntando(p => (p ? [m, p[1]] : p)),
      setFim: (m: string) => setPerguntando(p => (p ? [p[0], m] : p)),
      cancelarPergunta: () => setPerguntando(null),
      puxar: puxarPeriodo,
    } : null,
  };
}

export type BalanceteNoChecklistVm = ReturnType<typeof useBalanceteNoChecklist>;
