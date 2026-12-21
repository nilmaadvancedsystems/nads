// ViewModel das Anotações (21/12/2026, o rascunho estilo Notion): a lista de páginas da pessoa, a página aberta e o que se
// faz nos blocos (digitar, Enter, Backspace, marcar a tarefa, trocar o tipo). A página aberta fica num rascunho local e vai
// para o banco sozinha, 600 ms depois da última tecla (e na hora ao trocar de página ou fechar a janela).
// Toda mudança parte da página mais recente (a ref `atual`), não da última renderização: quem digita rápido e já aperta
// Enter não perde letra. Os blocos são achados pelo id.
import { anotacoes as an } from '@nads/core';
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
  const lista = useMemo(() => doBanco.filter(p => !apagadas.current.has(p.id)), [doBanco]);
  const [busca, setBusca] = useState('');
  // o "Nova nota" do mini popup: a janela já começa na página nova, com o cursor no título
  const [inicial] = useState(() => janelaDasAnotacoes.paginaNova());
  const [rascunho, setRascunhoNaTela] = useState<an.PaginaDeRascunho | null>(inicial);
  const atual = useRef<an.PaginaDeRascunho | null>(inicial);
  const [foco, setFoco] = useState<PedidoDeFoco | null>(inicial ? { id: 'titulo', posicao: 0, n: 0 } : null);
  const [salvamento, setSalvamento] = useState<Salvamento>('salvo');
  const [erroAoSalvar, setErroAoSalvar] = useState('');
  const pendente = useRef<an.PaginaDeRascunho | null>(inicial);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nFoco = useRef(0);
  const [barra, setBarra] = useState<BarraAberta | null>(null);

  const mostrar = useCallback((p: an.PaginaDeRascunho | null) => { atual.current = p; setRascunhoNaTela(p); }, []);
  const focar = useCallback((l: Lugar) => setFoco({ ...l, n: ++nFoco.current }), []);

  const gravar = useCallback(async () => {
    if (relogio.current) { clearTimeout(relogio.current); relogio.current = null; }
    const p = pendente.current;
    if (!p) return;
    pendente.current = null;
    try {
      await repo.salvar(p);
      if (!pendente.current) setSalvamento('salvo');
      setErroAoSalvar('');
    } catch (e) {
      setSalvamento('erro');
      setErroAoSalvar(e instanceof Error ? e.message : String(e));
    }
  }, [repo]);

  // saindo da tela, o que falta vai para o banco
  useEffect(() => () => { void gravar(); }, [gravar]);

  // a página aberta: a da última vez que a janela esteve aberta; sem ela (ou se sumiu), a mexida por último
  const [idAberta, setIdAberta] = useState(() => inicial?.id || janelaDasAnotacoes.ultima());
  useEffect(() => {
    if (!carregadas) return;
    if (idAberta && atual.current?.id === idAberta) return;
    const p = idAberta ? lista.find(x => x.id === idAberta) : undefined;
    if (p) { void gravar(); mostrar(p); return; }
    const primeira = lista[0]?.id || '';
    if (primeira !== idAberta) setIdAberta(primeira);
    else if (!primeira && atual.current) mostrar(null);
  }, [carregadas, idAberta, lista, gravar, mostrar]);
  useEffect(() => { janelaDasAnotacoes.guardarUltima(idAberta); }, [idAberta]);

  const irParaPagina = useCallback((id: string | null) => setIdAberta(id || ''), []);

  const abrir = useCallback((id: string) => {
    void gravar();
    setFoco(null);
    mostrar(lista.find(p => p.id === id) || null);
    irParaPagina(id);
  }, [gravar, lista, mostrar, irParaPagina]);

  /** a mudança na página aberta: na tela já, no banco daqui a pouco; f devolve a página nova e, se for o caso, onde fica o cursor */
  const mudar = useCallback((f: (p: an.PaginaDeRascunho) => { pagina: an.PaginaDeRascunho; foco?: Lugar } | null) => {
    const p = atual.current;
    if (!p) return false;
    const r = f(p);
    if (!r) return false;
    const nova = { ...r.pagina, atualizadoEm: new Date().toISOString() };
    pendente.current = nova;
    mostrar(nova);
    setSalvamento('salvando');
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => { void gravar(); }, ESPERA_PARA_SALVAR);
    if (r.foco) focar(r.foco);
    return true;
  }, [gravar, mostrar, focar]);

  /** muda os blocos da página aberta, achando o bloco pelo id */
  const noBloco = useCallback((id: string, f: (blocos: an.Bloco[], i: number) => { blocos: an.Bloco[]; foco?: Lugar } | null) =>
    mudar(p => {
      const i = p.blocos.findIndex(b => b.id === id);
      if (i < 0) return null;
      const r = f(p.blocos, i);
      return r && { pagina: { ...p, blocos: r.blocos.length ? r.blocos : [an.novoBloco()] }, foco: r.foco };
    }), [mudar]);

  const novaPagina = useCallback(() => {
    void gravar();
    const p = an.novaPagina();
    pendente.current = p;
    mostrar(p);
    setSalvamento('salvando');
    void gravar();
    irParaPagina(p.id);
    focar({ id: 'titulo', posicao: 0 });
  }, [gravar, mostrar, irParaPagina, focar]);

  // a página nova do mini popup vai para o banco logo
  useEffect(() => { if (inicial) { janelaDasAnotacoes.esquecerNova(); setSalvamento('salvando'); void gravar(); } }, [inicial, gravar]);

  const apagarPagina = useCallback(async () => {
    const p = atual.current;
    if (!p) return;
    if (relogio.current) { clearTimeout(relogio.current); relogio.current = null; }
    pendente.current = null;
    apagadas.current.add(p.id);
    const proxima = lista.find(x => x.id !== p.id) || null;
    mostrar(proxima);
    irParaPagina(proxima?.id || null);
    try { await repo.apagar(p.id); setSalvamento('salvo'); } catch (e) { setSalvamento('erro'); setErroAoSalvar(e instanceof Error ? e.message : String(e)); }
  }, [lista, repo, mostrar, irParaPagina]);

  // a lista com a página aberta como está na tela (o banco ainda não respondeu)
  const naLista = useMemo(() => {
    const comRascunho = rascunho ? [rascunho, ...lista.filter(p => p.id !== rascunho.id)] : lista;
    return an.buscarPaginas(an.ordenarPaginas(comRascunho), busca);
  }, [lista, rascunho, busca]);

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
    total: lista.length + (rascunho && !lista.some(p => p.id === rascunho.id) ? 1 : 0),
    aberta: rascunho,
    foco,
    abrir, novaPagina, apagarPagina,
    nome: an.nomeDaPagina,
    tarefas: an.contarTarefas(blocos),
    numero: (i: number) => an.numeroDoItem(blocos, i),
    mudarTitulo: (titulo: string) => { mudar(p => ({ pagina: { ...p, titulo } })); },
    /** Enter no título: o cursor desce para o primeiro bloco */
    descerDoTitulo: () => { const b = atual.current?.blocos[0]; if (b) focar({ id: b.id, posicao: 0 }); },
    /** cursor: onde o cursor está no campo depois da tecla (para ele não pular quando a marca do atalho sai) */
    digitar: (id: string, texto: string, cursor = texto.length) => {
      // o "/" antes do cursor abre (ou filtra) o menu dos blocos; sem ele, o menu fecha
      const achada = an.barraAntesDoCursor(texto, cursor);
      setBarra(achada ? { id, ...achada, marcado: 0 } : null);
      noBloco(id, (bs, i) => {
        const atalho = an.atalhoDigitado(bs[i], texto);
        const novos = bs.slice();
        novos[i] = atalho || { ...bs[i], texto };
        // o divisor digitado ganha um texto embaixo, para continuar escrevendo
        if (atalho?.tipo === 'divisor') {
          if (!novos[i + 1]) novos.push(an.novoBloco());
          return { blocos: novos, foco: { id: novos[i + 1].id, posicao: 0 } };
        }
        return { blocos: novos, foco: atalho ? { id, posicao: Math.max(0, cursor - (texto.length - atalho.texto.length)) } : undefined };
      });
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
