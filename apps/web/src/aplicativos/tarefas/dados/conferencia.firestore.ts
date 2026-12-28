// Repositório da Conferência no banco do Entregas, com o login da equipe (bancoDoContabil.firestore.ts; até 25/12/2026, no
// conferencia-nilma, coleção `empresas`). Faz exatamente o que o original faz (conferencia.html):
// - lê a coleção inteira `conferencia` ao vivo (onSnapshot, ~L4757), cada documento pelo norm();
// - na primeira carga, cria as empresas do SEED que ainda não existem (~L4764);
// - salva a empresa inteira em conferencia/{slug(nome)} com set(), sem os campos undefined
//   (save(), ~L1494); se falhar, avisa 'Não deu para salvar "…" na nuvem: …';
// - a lista da entrada é CLIENTES + as empresas do banco (candidatosBusca, ~L1620).
// A mais que o original: nada é gravado antes da primeira carga chegar (senão uma empresa aberta
// cedo demais seria regravada vazia). E a empresa grande (Vitor, 27/10/2026: "as saídas da 237 não estão ficando
// armazenadas" — 24 mil cupons, o documento passava de 1 MB e a gravação falhava): as listas grandes vão em pedaços em
// conferencia/{slug}/notas (core conferencia/regras/partes.ts), o documento principal guarda onde estão (notasEmPartes); os
// pedaços só são regravados quando as notas mudam, e a empresa só aparece na tela com todos os pedaços lidos. Enquanto
// eles sobem, `gravacao` conta quantos já chegaram (a janela do andamento) e o navegador pede confirmação para sair da página.
import { conferencia as c, formatos } from '@nads/core';
import { collection, deleteDoc as deleteDocBruto, doc, getDocFromServer, getDocs, setDoc as setDocBruto } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDoContabil, COLECAO_CONFERENCIA, gravarInsistindo } from './bancoDoContabil.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const deleteDoc = guardar(deleteDocBruto) as typeof deleteDocBruto;

type Aviso = (mensagem: string) => void;

export interface RepoConferenciaFirestore extends c.RepoConferencia {
  /** Quem mostra os avisos de erro (o toast da tela). */
  definirAviso(fn: Aviso): void;
}

/** Tira os campos undefined do topo, como o save() original. */
function paraGravar(e: c.Empresa): Record<string, unknown> {
  const d: Record<string, unknown> = { ...e, nome: e.nome };
  for (const k of Object.keys(d)) if (d[k] === undefined) delete d[k];
  return d;
}

export function criarRepoConferenciaFirestore(): RepoConferenciaFirestore {
  // campo undefined dentro de nota/cadastro não derruba a gravação (ignoreUndefinedProperties, em conexaoEntregas.firestore.ts)
  const db = bancoDoContabil();
  const colecao = collection(db, COLECAO_CONFERENCIA);

  let dados: Record<string, c.Empresa> = {};
  let carregou = false;
  // na primeira carga: o banco já respondeu; as empresas cujas notas ainda estão descendo; as que a tela pediu
  let chegou = false;
  const lendo = new Set<string>();
  const pedidas = new Set<string>();
  /** as empresas que estão no banco mas não deu para ler (os pedaços não vieram): não se grava por cima delas */
  const naoLidas = new Set<string>();
  let ver = 0;
  let avisar: Aviso = () => {};
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };

  // o que já está nos pedaços de cada lista ('slug|lista'): o JSON (para não regravar o que não mudou) e onde está
  const nosPedacos = new Map<string, { json: string; versao: string; partes: number; qtd: number }>();
  // uma gravação de cada vez por empresa (a de agora espera a anterior)
  const filaDeGravar = new Map<string, Promise<void>>();

  // o andamento da gravação grande (a tela ouve à parte: não redesenha as notas a cada pedaço)
  let andamento: c.GravacaoNaNuvem | null = null;
  // o número de cada gravação com janela: o pedaço de uma gravação de antes que chega depois não conta na de agora (30/11/2026:
  // "44 notas … 19 de 2 partes", várias gravações uma em cima da outra)
  let gravacoes = 0;
  let pendentes = 0;
  const ouvintesDaGravacao = new Set<() => void>();
  const mudouGravacao = () => { for (const f of ouvintesDaGravacao) f(); };
  // fechar ou atualizar a página com gravação pendente perde o que não chegou: o navegador pergunta antes
  window.addEventListener('beforeunload', ev => { if (pendentes > 0) { ev.preventDefault(); ev.returnValue = ''; } });
  // e a atualização sozinha, por inatividade (versaoNova.tsx), espera a gravação terminar
  window.addEventListener('nads-atualizar-sozinho', ev => { if (pendentes > 0) ev.preventDefault(); });

  async function gravarAgora(e: c.Empresa) {
    const slug = formatos.slug(e.nome);
    const ref = doc(db, COLECAO_CONFERENCIA, slug);
    if (!c.precisaDePartes(e)) {
      await gravarInsistindo(() => setDoc(ref, paraGravar(e)));
      if (c.LISTAS_GRANDES.some(l => nosPedacos.has(slug + '|' + l))) { for (const l of c.LISTAS_GRANDES) nosPedacos.delete(slug + '|' + l); await apagarPedacosVelhos(slug, {}); }
      return;
    }
    const emPartes: c.NotasEmPartes = {};
    // primeiro o que mudou (para saber de quantos pedaços é a gravação), depois a subida
    const novas: { lista: c.ListaGrande; json: string; versao: string; pedacos: unknown[][]; qtd: number }[] = [];
    const nova = (lista: c.ListaGrande, itens: unknown[], json = JSON.stringify(itens)) => ({ lista, json, versao: c.novaVersao(Date.now()), pedacos: c.dividirEmPartes(itens), qtd: itens.length });
    // o pedaço que esta aba lembra só vale se o documento que está no banco ainda aponta para ele: outra pessoa pode ter trocado
    // as notas, e o pedaço já ter sido apagado (28/12/2026)
    const noBanco = c.LISTAS_GRANDES.some(l => nosPedacos.has(slug + '|' + l)) ? await partesNoBanco(slug).catch(() => ({}) as c.NotasEmPartes) : {};
    for (const lista of c.LISTAS_GRANDES) {
      const itens = (e[lista] || []) as unknown[];
      if (!itens.length) continue;
      const json = JSON.stringify(itens);
      const antes = nosPedacos.get(slug + '|' + lista);
      if (antes && antes.json === json && noBanco[lista]?.versao === antes.versao) { emPartes[lista] = { versao: antes.versao, partes: antes.partes, qtd: antes.qtd }; continue; }
      novas.push(nova(lista, itens, json));
    }
    // a janela do andamento: os pedaços novos + o documento principal
    // a janela só na gravação grande, a de mais de um pedaço (as milhares de notas de uma importação, que levam segundos); a
    // pequena (mexer numa conta da Configuração regrava as notas) grava calada (30/11/2026, o Vitor: "Ta aparecendo isso toda hora,
    // mesmo depois de eu entender e ja fechar"); o navegador continua perguntando antes de sair enquanto grava
    const pecas = novas.reduce((s, n) => s + n.pedacos.length, 0);
    const total = pecas > 1 ? pecas : 0;
    const id = total ? ++gravacoes : 0;
    if (total) { andamento = { id, empresa: e.nome, notas: novas.reduce((s, n) => s + n.qtd, 0), feitos: 0, total: total + 1 }; mudouGravacao(); }
    const chegou = () => { if (andamento && andamento.id === id) { andamento = { ...andamento, feitos: Math.min(andamento.total, andamento.feitos + 1) }; mudouGravacao(); } };
    try {
      // os pedaços antes do documento principal: quem lê o principal novo já acha todos
      const subir = async (n: (typeof novas)[number]) => {
        await Promise.all(n.pedacos.map((itensDoPedaco, i) => gravarInsistindo(() => setDoc(doc(db, COLECAO_CONFERENCIA, slug, 'notas', c.idDoPedaco(n.lista, n.versao, i)), { itens: itensDoPedaco })).then(chegou)));
        nosPedacos.set(slug + '|' + n.lista, { json: n.json, versao: n.versao, partes: n.pedacos.length, qtd: n.qtd });
        emPartes[n.lista] = { versao: n.versao, partes: n.pedacos.length, qtd: n.qtd };
      };
      const reaproveitadas = (Object.keys(emPartes) as c.ListaGrande[]);
      for (const n of novas) await subir(n);
      // enquanto os pedaços subiam, outra pessoa pode ter trocado uma lista reaproveitada (e apagado os pedaços dela): essa sobe de
      // novo. As versões que o banco aponta agora são poupadas da limpeza: outra gravação pode estar contando com elas
      const trocadas = novas.length ? await partesNoBanco(slug).catch(() => ({}) as c.NotasEmPartes) : noBanco;
      for (const lista of reaproveitadas) {
        if (trocadas[lista]?.versao === emPartes[lista]!.versao) continue;
        await subir(nova(lista, (e[lista] || []) as unknown[]));
      }
      const principal = paraGravar(e);
      for (const lista of Object.keys(emPartes)) principal[lista] = [];
      principal.notasEmPartes = emPartes;
      await gravarInsistindo(() => setDoc(ref, principal));
      chegou();
      await apagarPedacosVelhos(slug, trocadas);
      if (total && andamento && andamento.id === id) { andamento = { ...andamento, feitos: andamento.total, pronto: true }; mudouGravacao(); }
    } catch (err) {
      // o erro vai para o aviso de sempre (gravar); a janela sai
      if (total && andamento?.id === id) { andamento = null; mudouGravacao(); }
      throw err;
    }
  }

  /** onde o documento que está no banco agora diz que as notas estão */
  async function partesNoBanco(slug: string): Promise<c.NotasEmPartes> {
    return ((await getDocFromServer(doc(db, COLECAO_CONFERENCIA, slug))).data()?.notasEmPartes as c.NotasEmPartes | undefined) || {};
  }

  /** apaga os pedaços de antes de mudar as notas, menos os que uma gravação de outra pessoa pode estar subindo (partes.ts) */
  async function apagarPedacosVelhos(slug: string, poupar: c.NotasEmPartes) {
    try {
      const s = await getDocs(collection(db, COLECAO_CONFERENCIA, slug, 'notas'));
      const saem = new Set(c.pedacosParaApagar(s.docs.map(d => d.id), [await partesNoBanco(slug), poupar], Date.now()));
      await Promise.all(s.docs.filter(d => saem.has(d.id)).map(d => gravarInsistindo(() => deleteDoc(d.ref))));
    } catch (err) { console.warn('A limpeza dos pedaços velhos fica para a próxima gravação', err); } // as notas já foram salvas
  }

  function gravar(e: c.Empresa) {
    const slug = formatos.slug(e.nome);
    const anterior = filaDeGravar.get(slug) || Promise.resolve();
    pendentes++;
    const esta = anterior.then(() => gravarAgora(e))
      .catch(err => avisar('Não deu para salvar "' + e.nome + '" na nuvem: ' + (err?.message || err)))
      .finally(() => { pendentes--; });
    filaDeGravar.set(slug, esta);
  }

  /**
   * O documento lido com as listas que estão em pedaços (reaproveita as que esta aba já tem na mesma versão);
   * null = falta pedaço (o principal chegou antes deles): fica a versão que já estava na tela.
   */
  async function comAsNotas(id: string, bruto: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    const emPartes = bruto.notasEmPartes as c.NotasEmPartes | undefined;
    const resto: Record<string, unknown> = { ...bruto };
    delete resto.notasEmPartes;
    if (!emPartes || !Object.keys(emPartes).length) return resto;
    const nome = String(bruto.nome || id);
    const atual = dados[nome] as unknown as Record<string, unknown[]> | undefined;
    const faltam = (Object.keys(emPartes) as c.ListaGrande[]).filter(l => {
      const info = emPartes[l]!;
      const ja = nosPedacos.get(id + '|' + l);
      return !(ja && ja.versao === info.versao && atual && Array.isArray(atual[l]) && atual[l].length === info.qtd);
    });
    let docs: { id: string; itens: unknown[] }[] = [];
    if (faltam.length) docs = (await getDocs(collection(db, COLECAO_CONFERENCIA, id, 'notas'))).docs.map(d => ({ id: d.id, itens: ((d.data() || {}).itens || []) as unknown[] }));
    const com: Record<string, unknown> = { ...resto };
    for (const lista of Object.keys(emPartes) as c.ListaGrande[]) {
      const info = emPartes[lista]!;
      if (!faltam.includes(lista)) { com[lista] = atual![lista]; continue; }
      const itens = c.juntarPartes(docs, lista, info);
      if (!itens) return null;
      com[lista] = itens;
      nosPedacos.set(id + '|' + lista, { json: JSON.stringify(itens), versao: info.versao, partes: info.partes, qtd: itens.length });
    }
    return com;
  }

  // os eventos do banco, um de cada vez (ler os pedaços é assíncrono: a ordem dos eventos fica)
  let filaDeLer = Promise.resolve();

  type Mudanca = { tipo: string; id: string; bruto: Record<string, unknown>; pendente: boolean };
  const nomeDe = (m: Mudanca) => String(m.bruto.nome || m.id);

  // a primeira foto traz todas (docs), não só as mudanças: o que já estava guardado neste navegador não conta como mudança
  // (ouvirSemDadoVelho.firestore.ts segura a foto do cache e entrega a do servidor), e a empresa sumiria da tela
  let primeiraFoto = true;
  ouvirInsistindo(colecao, snap => {
    const fotos = primeiraFoto ? snap.docs.map(d => ({ type: 'added', doc: d })) : snap.docChanges();
    primeiraFoto = false;
    const mudancas = fotos.map(ch => ({ tipo: ch.type, id: ch.doc.id, bruto: ch.doc.data() as Record<string, unknown>, pendente: ch.doc.metadata.hasPendingWrites }));
    filaDeLer = filaDeLer.then(() => (carregou ? aplicar(mudancas) : primeiraCarga(mudancas))).catch(err => avisar('Não consegui ler da nuvem: ' + (err?.message || err)));
  }, err => avisar('Não consegui conectar com a nuvem: ' + ((err as Error)?.message || err)));

  /** A empresa do documento, com as notas; null = os pedaços não vieram (fica a versão que já estava). */
  async function lida(m: Mudanca): Promise<c.Empresa | null> {
    const nome = nomeDe(m);
    // a empresa cujos pedaços não deu para ler (faltou pedaço, ou a leitura falhou) não derruba as outras do lote: antes, o
    // erro de uma descartava o lote inteiro da primeira carga, e a tela abria sem as empresas (31/10/2026)
    let bruto: Record<string, unknown> | null = null;
    try { bruto = await comAsNotas(m.id, m.bruto); } catch (err) { avisar('Não consegui ler "' + nome + '" da nuvem: ' + ((err as Error)?.message || err)); }
    if (!bruto) { if (!dados[nome]) naoLidas.add(nome); return null; }
    naoLidas.delete(nome);
    return c.normalizarEmpresa({ ...(bruto as Partial<c.Empresa>), nome });
  }

  /**
   * A primeira carga (16/12/2026: a aba Balancete da Importação ficava em branco): antes ela baixava as notas de todas as
   * empresas, uma de cada vez, antes de mostrar qualquer uma. Quem não tem notas em pedaços entra na hora; as outras são
   * lidas ao mesmo tempo, a que a tela pediu primeiro, e cada uma entra quando chega.
   */
  async function primeiraCarga(mudancas: Mudanca[]) {
    const docs = mudancas.filter(m => m.tipo !== 'removed');
    const grande = (m: Mudanca) => Object.keys((m.bruto.notasEmPartes || {}) as object).length > 0;
    const grandes = docs.filter(grande);
    for (const m of grandes) lendo.add(nomeDe(m));
    const simples = await Promise.all(docs.filter(m => !grande(m)).map(lida));
    dados = { ...dados, ...Object.fromEntries(simples.filter((e): e is c.Empresa => !!e).map(e => [e.nome, e])) };
    chegou = true;
    mudou();
    const entrar = async (m: Mudanca) => {
      const e = await lida(m);
      if (e) dados = { ...dados, [e.nome]: e };
      lendo.delete(nomeDe(m));
      mudou();
    };
    await Promise.all(grandes.filter(m => pedidas.has(nomeDe(m))).map(entrar));
    await Promise.all(grandes.filter(m => lendo.has(nomeDe(m))).map(entrar));
    carregou = true;
    for (const nome of Object.keys(c.SEED)) {
      if (dados[nome] || naoLidas.has(nome)) continue;
      const e = c.normalizarEmpresa({ ...structuredClone(c.SEED[nome]), nome });
      dados[nome] = e;
      gravar(e);
    }
    mudou();
  }

  async function aplicar(mudancas: Mudanca[]) {
    // só as empresas que mudaram (Vitor, 19/10/2026: "o nads está lerdo em outras máquinas"): antes, cada evento — até o
    // eco do próprio clique — recopiava e normalizava TODAS as empresas, com todas as notas; as outras ficam como estavam
    // (lendo os pedaços, a tela pode ter salvo outra coisa: no fim, só as que mudaram vão por cima do que está em `dados` agora)
    const atualizadas: Record<string, c.Empresa> = {};
    const removidas: string[] = [];
    let mexeu = false;
    for (const m of mudancas) {
      const nome = nomeDe(m);
      if (m.tipo === 'removed') { removidas.push(nome); naoLidas.delete(nome); mexeu = true; continue; }
      // o eco do que esta aba acabou de salvar: o salvar() já pôs a empresa em `dados`
      if (m.pendente && dados[nome]) continue;
      const e = await lida(m);
      if (!e) continue;
      atualizadas[nome] = e;
      mexeu = true;
    }
    if (!mexeu) return;
    const novo: Record<string, c.Empresa> = { ...dados, ...atualizadas };
    for (const nome of removidas) delete novo[nome];
    dados = novo;
    mudou();
  }

  /** Já dá para abrir e gravar a empresa: tudo carregado, ou o banco já respondeu e as notas dela chegaram. */
  function pronta(nome: string): boolean {
    if (carregou) return true;
    pedidas.add(nome);
    return chegou && !lendo.has(nome);
  }

  return {
    exemplos: false,
    pronto: () => carregou,
    pronta,
    listarEmpresas: () => c.montarListaEmpresas(c.CLIENTES, Object.keys(dados)),
    obter: nome => dados[nome] || null,
    empresaPelaRota: rota => c.empresaPelaRota(c.CLIENTES, Object.keys(dados), rota),
    salvar(e) {
      if (!pronta(e.nome)) return; // antes de a empresa ter carregado, nunca grava
      // a empresa que está no banco mas não foi lida (os pedaços não vieram): gravar seria pôr uma empresa vazia por cima
      // da de verdade (o useAplicar começa da empresaNova quando o obter não acha)
      if (naoLidas.has(e.nome) && !dados[e.nome]) { avisar('"' + e.nome + '" ainda não foi lida da nuvem: nada foi salvo. Atualize a página e tente de novo.'); return; }
      dados = { ...dados, [e.nome]: e };
      mudou();
      gravar(e);
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => { ouvintes.delete(fn); };
    },
    versao: () => ver,
    restaurarExemplos() { /* só existe no modo exemplos */ },
    definirAviso(fn) { avisar = fn; },
    gravacao: {
      atual: () => andamento,
      pendente: () => pendentes > 0,
      assinar(fn) { ouvintesDaGravacao.add(fn); return () => { ouvintesDaGravacao.delete(fn); }; },
    },
  };
}
