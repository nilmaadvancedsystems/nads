// ViewModel das Anotações (21/12/2026, o rascunho estilo Notion): a lista de páginas da pessoa, a página aberta e o que se
// faz nos blocos (digitar, Enter, Backspace, marcar a tarefa, trocar o tipo). A página aberta fica num rascunho local e vai
// para o banco sozinha, 600 ms depois da última tecla (e na hora ao trocar de página ou fechar a janela).
// Toda mudança parte da página mais recente (a ref `atual`), não da última renderização: quem digita rápido e já aperta
// Enter não perde letra. Os blocos são achados pelo id.
import { anotacoes as an } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAnotacoes } from '../../dados/repo';
import { janelaDasAnotacoes } from './estadoDaJanela';

export const ESPERA_PARA_SALVAR = 600;

/** onde o cursor vai depois de uma mudança (n muda a cada pedido, para o mesmo lugar valer de novo) */
export interface PedidoDeFoco { id: string; posicao: number; n: number }

export type Salvamento = 'salvo' | 'salvando' | 'erro';

type Lugar = { id: string; posicao: number };

/** o menu do "/" aberto num bloco (como no Notion): onde está o "/", o que veio depois dele e o item marcado (setas) */
export interface BarraAberta { id: string; inicio: number; termo: string; marcado: number }

export function useModuloAnotacoes() {
  const repo = useAnotacoes();
  const { carregadas, lista: doBanco, erro } = repo.paginas();
  // a página apagada sai da lista na hora, sem esperar o banco responder
  const apagadas = useRef(new Set<string>());
  // voltas: a página que não deu para apagar volta para a lista (a ref sozinha não refaz a conta)
  const [voltas, setVoltas] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lista = useMemo(() => doBanco.filter(p => !apagadas.current.has(p.id)), [doBanco, voltas]);
  const { toast } = useRetorno();
  const [busca, setBusca] = useState('');
  // o "Nova nota" do mini popup: a janela já começa na página nova, com o cursor no título
  const [inicial] = useState(() => janelaDasAnotacoes.paginaNova());
  const [rascunho, setRascunhoNaTela] = useState<an.PaginaDeRascunho | null>(inicial);
  const atual = useRef<an.PaginaDeRascunho | null>(inicial);
  const [foco, setFoco] = useState<PedidoDeFoco | null>(inicial ? { id: 'titulo', posicao: 0, n: 0 } : null);
  const [salvamento, setSalvamento] = useState<Salvamento>('salvo');
  const [erroAoSalvar, setErroAoSalvar] = useState('');
  // o que ainda não está no banco, por página (22/12/2026): só sai daqui quando a gravação dá certo; o que o banco recusou é
  // tentado de novo na próxima mudança, ao trocar de página ou ao fechar a janela. `indo`: as versões a caminho do banco
  const fila = useRef(new Map<string, an.PaginaDeRascunho>(inicial ? [[inicial.id, inicial]] : []));
  const indo = useRef(new Set<an.PaginaDeRascunho>());
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nFoco = useRef(0);
  const [barra, setBarra] = useState<BarraAberta | null>(null);

  // o Ctrl+Z e o Ctrl+Shift+Z (como no Notion): as versões de antes e as desfeitas da página aberta; o digitar seguido vira um
  // passo só (até 1 s entre as teclas); trocar de página começa outro histórico
  const passado = useRef<an.PaginaDeRascunho[]>([]);
  const futuro = useRef<an.PaginaDeRascunho[]>([]);
  const ultimoPasso = useRef(0);
  const mostrar = useCallback((p: an.PaginaDeRascunho | null) => {
    if (atual.current?.id !== p?.id) { passado.current = []; futuro.current = []; ultimoPasso.current = 0; }
    atual.current = p; setRascunhoNaTela(p);
  }, []);
  const focar = useCallback((l: Lugar) => setFoco({ ...l, n: ++nFoco.current }), []);

  const gravar = useCallback(async () => {
    if (relogio.current) { clearTimeout(relogio.current); relogio.current = null; }
    const lote = [...fila.current.values()].filter(p => !indo.current.has(p));
    if (!lote.length) return;
    let falha = '';
    await Promise.all(lote.map(async p => {
      indo.current.add(p);
      try {
        await repo.salvar(p);
        if (fila.current.get(p.id) === p) fila.current.delete(p.id);
      } catch (e) {
        // a página apagada, ou a que já tem versão mais nova na fila, não conta como erro
        if (fila.current.get(p.id) === p) falha = e instanceof Error ? e.message : String(e);
      } finally { indo.current.delete(p); }
    }));
    if (falha) { setSalvamento('erro'); setErroAoSalvar(falha); return; }
    setErroAoSalvar('');
    if (!fila.current.size) setSalvamento('salvo');
  }, [repo]);

  /** a página como a pessoa a deixou: a que ainda não foi gravada vale mais que a do banco */
  const paginaGuardada = useCallback((id: string) => fila.current.get(id) || lista.find(p => p.id === id) || null, [lista]);

  // saindo da tela, o que falta vai para o banco
  useEffect(() => () => { void gravar(); }, [gravar]);

  // a página aberta: a da última vez que a janela esteve aberta; sem ela (ou se sumiu), a mexida por último
  const [idAberta, setIdAberta] = useState(() => inicial?.id || janelaDasAnotacoes.ultima());
  useEffect(() => {
    if (!carregadas) return;
    const aberta = atual.current;
    if (idAberta && aberta?.id === idAberta) {
      // o que outro aparelho gravou entra na página aberta, se não há mudança daqui a caminho do banco (só a mais nova: no modo
      // desenvolvedor nada grava, e a do banco é a velha). O desfazer recomeça, para não gravar a de antes por cima
      const nova = lista.find(p => p.id === idAberta);
      const pendente = fila.current.has(idAberta) || [...indo.current].some(p => p.id === idAberta);
      if (!nova || pendente || !(nova.atualizadoEm > aberta.atualizadoEm)) return;
      passado.current = []; futuro.current = []; ultimoPasso.current = 0;
      setBarra(null);
      mostrar(nova);
      return;
    }
    const p = idAberta ? paginaGuardada(idAberta) : null;
    if (p) { void gravar(); mostrar(p); return; }
    const primeira = lista[0]?.id || '';
    if (primeira !== idAberta) setIdAberta(primeira);
    else if (!primeira && atual.current) mostrar(null);
  }, [carregadas, idAberta, lista, paginaGuardada, gravar, mostrar]);
  useEffect(() => { janelaDasAnotacoes.guardarUltima(idAberta); }, [idAberta]);

  const irParaPagina = useCallback((id: string | null) => setIdAberta(id || ''), []);

  const abrir = useCallback((id: string) => {
    void gravar();
    setFoco(null);
    mostrar(paginaGuardada(id));
    irParaPagina(id);
  }, [gravar, paginaGuardada, mostrar, irParaPagina]);

  /** a mudança na página aberta: na tela já, no banco daqui a pouco; f devolve a página nova e, se for o caso, onde fica o cursor */
  const mudar = useCallback((f: (p: an.PaginaDeRascunho) => { pagina: an.PaginaDeRascunho; foco?: Lugar } | null, juntar = false) => {
    const p = atual.current;
    if (!p) return false;
    const r = f(p);
    if (!r) return false;
    const agora = Date.now();
    if (!juntar || agora - ultimoPasso.current > 1000) { passado.current = [...passado.current.slice(-99), p]; }
    ultimoPasso.current = juntar ? agora : 0;
    futuro.current = [];
    const nova = { ...r.pagina, atualizadoEm: new Date().toISOString() };
    fila.current.set(nova.id, nova);
    mostrar(nova);
    setSalvamento('salvando');
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => { void gravar(); }, ESPERA_PARA_SALVAR);
    if (r.foco) focar(r.foco);
    return true;
  }, [gravar, mostrar, focar]);

  /** muda os blocos da página aberta, achando o bloco pelo id */
  const noBloco = useCallback((id: string, f: (blocos: an.Bloco[], i: number) => { blocos: an.Bloco[]; foco?: Lugar } | null, juntar = false) =>
    mudar(p => {
      const i = p.blocos.findIndex(b => b.id === id);
      if (i < 0) return null;
      const r = f(p.blocos, i);
      return r && { pagina: { ...p, blocos: r.blocos.length ? r.blocos : [an.novoBloco()] }, foco: r.foco };
    }, juntar), [mudar]);

  /** volta a página para uma versão do histórico (desfazer e refazer) e grava daqui a pouco */
  const restaurar = (p: an.PaginaDeRascunho) => {
    const nova = { ...p, atualizadoEm: new Date().toISOString() };
    fila.current.set(nova.id, nova);
    mostrar(nova);
    setSalvamento('salvando');
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => { void gravar(); }, ESPERA_PARA_SALVAR);
    return true;
  };

  const novaPagina = useCallback(() => {
    const p = an.novaPagina();
    fila.current.set(p.id, p);
    mostrar(p);
    setSalvamento('salvando');
    void gravar();
    irParaPagina(p.id);
    focar({ id: 'titulo', posicao: 0 });
  }, [gravar, mostrar, irParaPagina, focar]);

  // a página nova do mini popup vai para o banco logo
  useEffect(() => { if (inicial) { janelaDasAnotacoes.esquecerNova(); setSalvamento('salvando'); void gravar(); } }, [inicial, gravar]);

  /** apaga a página aberta, ou outra pelo id (o Apagar do botão direito na lista) */
  const apagarPagina = useCallback(async (id?: string) => {
    const aberta = atual.current;
    const alvo = id || aberta?.id;
    if (!alvo) return;
    apagadas.current.add(alvo);
    const pendente = fila.current.get(alvo);
    fila.current.delete(alvo);
    if (aberta && aberta.id === alvo) {
      if (relogio.current) { clearTimeout(relogio.current); relogio.current = null; }
      const proxima = lista.find(x => x.id !== alvo && !apagadas.current.has(x.id)) || null;
      mostrar(proxima && paginaGuardada(proxima.id));
      irParaPagina(proxima?.id || null);
    }
    try { await repo.apagar(alvo); if (!fila.current.size) setSalvamento('salvo'); } catch (e) {
      // não apagou: a página volta para a lista, com o que ainda não tinha ido para o banco
      apagadas.current.delete(alvo);
      if (pendente) fila.current.set(alvo, pendente);
      setVoltas(v => v + 1);
      toast('Não deu para excluir a página: ' + (e instanceof Error ? e.message : String(e)));
    }
  }, [lista, paginaGuardada, repo, mostrar, irParaPagina, toast]);

  /** a página como está agora (a aberta pode ter mudança ainda não gravada) */
  const paginaPorId = useCallback((id: string) => (atual.current?.id === id ? atual.current : paginaGuardada(id)), [paginaGuardada]);

  /** o Duplicar do botão direito: grava a cópia e abre nela */
  const duplicarPagina = useCallback(async (id: string) => {
    const p = paginaPorId(id);
    if (!p) return;
    const copia = an.duplicarPagina(p);
    fila.current.set(copia.id, copia);
    setFoco(null);
    mostrar(copia);
    irParaPagina(copia.id);
    setSalvamento('salvando');
    await gravar();
  }, [paginaPorId, gravar, mostrar, irParaPagina]);

  /** o Renomear do botão direito: abre a página com o cursor no fim do título */
  const renomear = useCallback((id: string) => {
    const p = paginaPorId(id);
    if (!p) return;
    if (atual.current?.id !== id) abrir(id);
    focar({ id: 'titulo', posicao: p.titulo.length });
  }, [paginaPorId, abrir, focar]);

  /** o Copiar o texto do botão direito: a página em texto, para colar no WhatsApp ou no e-mail */
  const copiarTexto = useCallback(async (id: string) => {
    const p = paginaPorId(id);
    if (!p) return false;
    try { await navigator.clipboard.writeText(an.textoDaPagina(p)); return true; } catch { return false; }
  }, [paginaPorId]);

  // a lista com a página aberta como está na tela (o banco ainda não respondeu) e as que o banco recusou, para voltar a elas
  const todas = useMemo(() => {
    const porId = new Map(lista.map(p => [p.id, p]));
    for (const p of fila.current.values()) porId.set(p.id, p);
    if (rascunho) porId.set(rascunho.id, rascunho);
    return [...porId.values()];
  }, [lista, rascunho]);
  const naLista = useMemo(() => an.buscarPaginas(an.ordenarPaginas(todas), busca), [todas, busca]);

  const blocos = rascunho?.blocos || [];
  const itensDaBarra = barra ? an.filtrarItens(barra.termo) : [];
  /** escolher um tipo no menu do "/" */
  const escolherNaBarra = (tipo: an.TipoDeBloco) => {
    const b = barra;
    setBarra(null);
    if (!b) return;
    noBloco(b.id, (bs, i) => { const r = an.escolherNaBarra(bs, i, b, tipo); return { blocos: r.blocos, foco: { id: r.foco, posicao: r.posicao } }; });
  };
  return {
    exemplos: repo.exemplos,
    carregadas, erro, erroAoSalvar, salvamento,
    busca, setBusca,
    paginas: naLista,
    total: todas.length,
    aberta: rascunho,
    foco,
    abrir, novaPagina, apagarPagina, duplicarPagina, renomear, copiarTexto,
    nome: an.nomeDaPagina,
    tarefas: an.contarTarefas(blocos),
    numero: (i: number) => an.numeroDoItem(blocos, i),
    mudarTitulo: (titulo: string) => { mudar(p => ({ pagina: { ...p, titulo } }), true); },
    /** o ícone da página ('' tira) */
    mudarIcone: (icone: an.IconeDaPagina | '') => { mudar(p => { const n = { ...p }; if (icone) n.icone = icone; else delete n.icone; return { pagina: n }; }); },
    /** Ctrl+Z: volta um passo; false quando não há o que desfazer */
    desfazer: () => {
      const p = atual.current;
      const antes = passado.current[passado.current.length - 1];
      if (!p || !antes) return false;
      passado.current = passado.current.slice(0, -1);
      futuro.current = [...futuro.current, p];
      return restaurar(antes);
    },
    /** Ctrl+Shift+Z ou Ctrl+Y: refaz o desfeito */
    refazer: () => {
      const p = atual.current;
      const depois = futuro.current[futuro.current.length - 1];
      if (!p || !depois) return false;
      futuro.current = futuro.current.slice(0, -1);
      passado.current = [...passado.current, p];
      return restaurar(depois);
    },
    /** os índices dos blocos à vista (os de dentro de um "abre e fecha" fechado somem) */
    visiveis: an.blocosVisiveis(blocos),
    temFilhos: (i: number) => an.temFilhos(blocos, i),
    /** Tab e Shift+Tab */
    recuar: (id: string, direcao: 1 | -1, posicao: number) => noBloco(id, (bs, i) => { const l = an.recuar(bs, i, direcao); return l && { blocos: l, foco: { id, posicao } }; }),
    /** o "abre e fecha" vazio: um texto novo dentro dele, com o cursor */
    novoDentro: (id: string) => {
      noBloco(id, (bs, i) => {
        const n = an.novoBloco('texto', '', Math.min(an.MAX_NIVEL, an.nivelDe(bs[i]) + 1));
        return { blocos: [...bs.slice(0, i + 1), n, ...bs.slice(i + 1)].map((b, j) => (j === i ? { ...b, aberto: true } : b)), foco: { id: n.id, posicao: 0 } };
      });
    },
    /** abre ou fecha o bloco "abre e fecha" */
    alternarAberto: (id: string) => { noBloco(id, (bs, i) => ({ blocos: bs.map((b, j) => (j === i ? { ...b, aberto: b.aberto === false } : b)) })); },
    pintar: (id: string, cor: an.CorDoBloco | null) => { noBloco(id, (bs, i) => ({ blocos: bs.map((b, j) => (j === i ? an.pintar(b, cor) : b)) })); },
    /** o arrastar pela alça ⋮⋮: o bloco vai para antes ou depois do alvo */
    soltar: (de: string, alvo: string, depois: boolean) => { mudar(p => { const l = an.moverPara(p.blocos, de, alvo, depois); return l && { pagina: { ...p, blocos: l } }; }); },
    /** Enter no título: o cursor desce para o primeiro bloco */
    descerDoTitulo: () => { const b = atual.current?.blocos[0]; if (b) focar({ id: b.id, posicao: 0 }); },
    /** cursor: onde o cursor está no campo depois da tecla (para ele não pular quando a marca do atalho sai) */
    digitar: (id: string, texto: string, cursor = texto.length) => {
      // o "/" antes do cursor abre (ou filtra) o menu dos blocos; sem ele, o menu fecha
      const achada = an.barraAntesDoCursor(texto, cursor);
      setBarra(achada ? { id, ...achada, marcado: 0 } : null);
      noBloco(id, (bs, i) => {
        const atalho = an.atalhoDigitado(bs[i], texto);
        if (!atalho) { const novos = bs.slice(); novos[i] = { ...bs[i], texto }; return { blocos: novos }; }
        const novos = bs.slice();
        novos[i] = atalho || { ...bs[i], texto };
        // o divisor digitado ganha um texto embaixo, para continuar escrevendo
        if (atalho?.tipo === 'divisor') {
          if (!novos[i + 1]) novos.push(an.novoBloco());
          return { blocos: novos, foco: { id: novos[i + 1].id, posicao: 0 } };
        }
        return { blocos: novos, foco: atalho ? { id, posicao: Math.max(0, cursor - (texto.length - atalho.texto.length)) } : undefined };
      }, true);
    },
    enter: (id: string, posicao: number) => {
      noBloco(id, (bs, i) => { const r = an.enter(bs, i, posicao); return { blocos: r.blocos, foco: { id: r.foco, posicao: r.posicao } }; });
    },
    /** Backspace com o cursor no começo do bloco; false quando não há o que fazer (o navegador segue normal) */
    backspace: (id: string) => noBloco(id, (bs, i) => {
      const r = an.backspaceNoComeco(bs, i);
      return r && { blocos: r.blocos, foco: { id: r.foco, posicao: r.posicao } };
    }),
    /** o menu do "/": os itens que a busca acha, o marcado, e as teclas (setas, Enter, Tab, Esc) */
    barra: barra && { ...barra, itens: itensDaBarra, marcado: Math.min(barra.marcado, Math.max(0, itensDaBarra.length - 1)) },
    /** a tecla no campo com o menu do "/" aberto; true quando o menu usou a tecla */
    teclaNaBarra: (id: string, tecla: string) => {
      if (!barra || barra.id !== id) return false;
      if (tecla === 'Escape') { setBarra(null); return true; }
      if (!itensDaBarra.length) return false;
      if (tecla === 'ArrowDown' || tecla === 'ArrowUp') {
        const n = itensDaBarra.length;
        setBarra({ ...barra, marcado: (Math.min(barra.marcado, n - 1) + (tecla === 'ArrowDown' ? 1 : n - 1)) % n });
        return true;
      }
      if (tecla === 'Enter' || tecla === 'Tab') { escolherNaBarra(itensDaBarra[Math.min(barra.marcado, itensDaBarra.length - 1)].tipo); return true; }
      return false;
    },
    marcarNaBarra: (i: number) => { if (barra) setBarra({ ...barra, marcado: i }); },
    escolherNaBarra,
    fecharBarra: () => setBarra(null),
    /** o "+" do lado do bloco: um texto novo logo abaixo, já com o menu do "/" aberto */
    novoAbaixo: (id: string) => {
      noBloco(id, (bs, i) => {
        const r = an.blocoAbaixo(bs, i);
        const n = r.blocos[i + 1];
        n.texto = '/';
        setBarra({ id: n.id, inicio: 0, termo: '', marcado: 0 });
        return { blocos: r.blocos, foco: { id: n.id, posicao: 1 } };
      });
    },
    duplicar: (id: string) => { noBloco(id, (bs, i) => { const r = an.duplicarBloco(bs, i); return { blocos: r.blocos, foco: { id: r.foco, posicao: bs[i].texto.length } }; }); },
    /** Ctrl+Shift+↑/↓ (como no Notion) e o Mover do menu; false quando já está na ponta */
    mover: (id: string, direcao: 1 | -1, posicao?: number) => noBloco(id, (bs, i) => {
      const l = an.moverBloco(bs, i, direcao);
      return l && { blocos: l, foco: { id, posicao: posicao ?? bs[i].texto.length } };
    }),
    marcar: (id: string) => { noBloco(id, (bs, i) => ({ blocos: bs.map((b, j) => (j === i ? { ...b, feito: !b.feito } : b)) })); },
    trocarTipo: (id: string, tipo: an.TipoDeBloco) => {
      noBloco(id, (bs, i) => ({ blocos: bs.map((b, j) => (j === i ? an.trocarTipo(b, tipo) : b)), foco: tipo === 'divisor' ? undefined : { id, posicao: bs[i].texto.length } }));
    },
    apagarBloco: (id: string) => {
      noBloco(id, (bs, i) => {
        const vizinho = bs[i - 1] || bs[i + 1];
        return { blocos: bs.filter((_, j) => j !== i), foco: vizinho && vizinho.tipo !== 'divisor' ? { id: vizinho.id, posicao: vizinho.texto.length } : undefined };
      });
    },
    /** um bloco novo de texto no fim (o clique no espaço vazio embaixo da página) */
    escreverNoFim: () => {
      const bs = atual.current?.blocos || [];
      const ultimo = bs[bs.length - 1];
      if (ultimo && ultimo.tipo === 'texto' && !ultimo.texto) { focar({ id: ultimo.id, posicao: 0 }); return; }
      const n = an.novoBloco();
      mudar(p => ({ pagina: { ...p, blocos: [...p.blocos, n] }, foco: { id: n.id, posicao: 0 } }));
    },
    /** as setas para cima e para baixo na primeira/última linha passam para o bloco vizinho (o divisor é pulado) */
    irPara: (id: string, direcao: 1 | -1, posicao: number) => {
      const bs = atual.current?.blocos || [];
      let j = bs.findIndex(b => b.id === id) + direcao;
      while (bs[j] && bs[j].tipo === 'divisor') j += direcao;
      if (j < 0) { focar({ id: 'titulo', posicao }); return true; }
      const b = bs[j];
      if (!b) return false;
      focar({ id: b.id, posicao: Math.min(posicao, b.texto.length) });
      return true;
    },
  };
}

export type VmDasAnotacoes = ReturnType<typeof useModuloAnotacoes>;
