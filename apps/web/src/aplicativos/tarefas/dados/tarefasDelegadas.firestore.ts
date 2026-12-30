// O delegador de tarefas no banco do Entregas (28/10/2026; regra em firestore.rules, bloco nadsTarefasDelegadas): quem
// está no nads lê; quem cria é o criadaPor (o próprio login); mudam o criador e o responsável; apagam o criador e o
// admin. Cada pessoa ouve só as dela (o campo pessoas: o uid de quem criou, o do responsável e os dos marcados na tarefa em
// conjunto, que só veem; 08/12/2026: a regra no ar ainda não aceita o campo participantes). Os anexos vão em pedaços
// de até 900 KB em nadsTarefasDelegadas/{id}/partes/{anexo}-{n} (como os dos feedbacks), sem Storage; a lista deles fica
// no documento; o arquivo já chega encolhido (a imagem em WebP, o resto em gzip: encolherAnexo.ts). O número da tarefa
// é o maior que existe + 1 (duas criadas no mesmo segundo podem repetir o número: é só o rótulo, o id é o do documento).
// Sem a regra no ar, o banco recusa: a lista fica vazia com o aviso.
// A tela não depende só do ouvinte (29/10/2026: "a tela inteira do minhas tarefas ta bugado não salva nada"; o Gustavo
// salvou às 17:28 vendo ainda o Savio como responsável, que já tinha devolvido a tarefa às 17:27): o que muda parte da
// tarefa como está no banco agora, e depois de cada gravação a lista é relida do banco.
import {
  arrayRemove, arrayUnion, Bytes, collection, deleteDoc as deleteDocBruto, doc, getDoc, getDocFromServer, getDocs, limit, orderBy, query, setDoc as setDocBruto,
  updateDoc as updateDocBruto, where,
} from 'firebase/firestore';
import { entregas, escutasDoBanco, tarefas } from '@nads/core';
import { bancoDoEntregas } from './entregas.firestore';
import { anexoDe, conferirAnexos, type ArquivoParaAnexar, type RepoTarefasDelegadas } from './tarefasDelegadas';
import { bytesDoAnexo } from './encolherAnexo';
import { novidadeLigada } from '../../../comum/novidades';
import { lerAnexoDoDrive, mandarAnexoAoDrive } from './anexoNoDrive.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import { guardar, guardarPedido, modoDesenvolvedor } from '../../../comum/modoDesenvolvedor';

// o erro do banco em português (29/10/2026: a tela mostrava "Missing or insufficient permissions." e parecia que o Salvar
// não fazia nada); o que não está aqui segue com a mensagem que veio
const ERROS_DO_BANCO: Record<string, string> = {
  'permission-denied': 'o banco recusou a gravação (a regra das tarefas no Entregas não deixou)',
  unavailable: 'sem conexão com o banco; confira a internet e tente de novo',
  'not-found': 'a tarefa não existe mais no banco',
  'deadline-exceeded': 'o banco demorou demais para responder; tente de novo',
};
function emPortugues<A extends unknown[], R>(gravar: (...a: A) => Promise<R>): (...a: A) => Promise<R> {
  return (...a: A) => gravar(...a).catch((e: unknown) => {
    const codigo = String((e as { code?: unknown })?.code || '');
    throw new Error(ERROS_DO_BANCO[codigo] || (e instanceof Error ? e.message : String(e)), { cause: e });
  });
}

// a trava do modo desenvolvedor: com o modo ligado, criar é recusado (é mandar para alguém) e o resto finge que gravou
const criarDoc = emPortugues(guardarPedido(setDocBruto)) as typeof setDocBruto;
const setDoc = emPortugues(guardar(setDocBruto)) as typeof setDocBruto;
const updateDoc = emPortugues(guardar(updateDocBruto)) as typeof updateDocBruto;
const deleteDoc = emPortugues(guardar(deleteDocBruto)) as typeof deleteDocBruto;

const d = tarefas.delegadas;
type TarefaDelegada = tarefas.delegadas.TarefaDelegada;
type Pessoa = tarefas.delegadas.Pessoa;
const COLECAO = 'nadsTarefasDelegadas';

export function criarTarefasDelegadasFirestore(quem: () => Pessoa | null): RepoTarefasDelegadas {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let estado: { uid: string; carregadas: boolean; tarefas: TarefaDelegada[]; erro?: string } | null = null;
  let parar: (() => void) | null = null;

  const eu = () => { const q = quem(); if (!q) throw new Error('entre com a conta do Entregas'); return q; };
  const daTarefa = (id: string) => {
    const t = estado?.tarefas.find(x => x.id === id);
    if (!t) throw new Error('a tarefa não está mais na sua lista');
    return t;
  };
  // Outros colaboradores (24/11/2026): as tarefas dos Juniores e Plenos, de 30 em 30 pessoas (o limite do "in" do banco)
  const escutas = escutasDoBanco.criarEscutas(mudou);
  const daEquipe = new Map<string, { carregadas: boolean; tarefas: TarefaDelegada[]; erro?: string }>();
  const daPessoa = (uid: string) => query(collection(db, COLECAO), where('pessoas', 'array-contains', uid), limit(500));
  // a tarefa que a pessoa acabou de mudar vai para a tela na hora (Vitor, 03/12/2026: "cliquei em pausar, ele continua em
  // andamento"): no modo desenvolvedor a gravação só finge, e a lista (que vem do banco) não mudava nunca. Lá, a mudança fica
  // guardada aqui até recarregar, por cima do que o ouvinte trouxer; fora dele, o ouvinte confirma o que já está na tela
  const fingidas = new Map<string, TarefaDelegada>();
  const comAsFingidas = (lista: TarefaDelegada[]) => (fingidas.size ? lista.map(t => fingidas.get(t.id) || t) : lista);
  function naTela(t: TarefaDelegada) {
    if (modoDesenvolvedor()) fingidas.set(t.id, t);
    if (!estado?.tarefas.some(x => x.id === t.id)) return;
    estado = { ...estado, tarefas: estado.tarefas.map(x => (x.id === t.id ? t : x)) };
    mudou();
  }
  /** a tarefa como está no banco agora (sem o banco, a da lista) */
  async function noBanco(id: string): Promise<TarefaDelegada> {
    // no modo desenvolvedor, a que a pessoa já mudou nesta sessão (senão o Retomar depois do Pausar não via mudança nenhuma)
    const fingida = fingidas.get(id);
    if (fingida) return fingida;
    try {
      const s = await getDocFromServer(doc(db, COLECAO, id));
      if (!s.exists()) throw new Error('a tarefa não existe mais');
      return d.lerTarefa(s.id, s.data());
    } catch (e) {
      if (e instanceof Error && e.message === 'a tarefa não existe mais') throw e;
      return daTarefa(id);
    }
  }
  /**
   * relê a tarefa do banco depois de gravar (se o ouvinte parou, a tela não fica com o que era antes). Só ela: até 30/12/2026 relia a
   * lista inteira da pessoa, até 500 leituras a cada comentário, ok ou anexo; o que os outros mudaram vem pelo ouvinte
   */
  async function reler(id: string) {
    const q = quem();
    // no modo desenvolvedor nada foi ao banco: reler apagaria da tela o que a pessoa fez
    if (!q || !estado || estado.uid !== q.uid || modoDesenvolvedor()) return;
    let t: TarefaDelegada | null = null;
    try {
      const s = await getDocFromServer(doc(db, COLECAO, id));
      const dados = s.data();
      if (s.exists() && dados && Array.isArray(dados.pessoas) && dados.pessoas.includes(q.uid)) t = d.lerTarefa(s.id, dados);
    } catch (e) {
      // negada: a tarefa passou para outra pessoa e não é mais desta; sem rede, fica o que o ouvinte trouxer
      if ((e as { code?: string } | null)?.code !== 'permission-denied') return;
    }
    if (estado?.uid === q.uid) trocarNaLista(id, t);
  }
  /** a tarefa como ficou, no lugar da que estava na lista; null = saiu da lista */
  function trocarNaLista(id: string, t: TarefaDelegada | null) {
    if (!estado) return;
    const tem = estado.tarefas.some(x => x.id === id);
    if (!tem && !t) return;
    estado = { ...estado, tarefas: !t ? estado.tarefas.filter(x => x.id !== id) : tem ? estado.tarefas.map(x => (x.id === id ? t : x)) : [...estado.tarefas, t] };
    mudou();
  }
  /** liga o ouvinte da lista da pessoa (negada, tenta de novo: ouvirInsistindo.firestore.ts) */
  function ligar(este: NonNullable<typeof estado>) {
    // sem orderBy (a ordem é a do core): a busca por um campo só não pede índice composto. Negada, tenta de novo: o login
    // recém-liberado ainda não chegou ao banco, e a lista ficava vazia até recarregar
    parar = ouvirInsistindo(daPessoa(este.uid), s => {
      if (estado?.uid !== este.uid) return;
      estado = { uid: este.uid, carregadas: true, tarefas: comAsFingidas(s.docs.map(x => d.lerTarefa(x.id, x.data()))) };
      mudou();
    }, e => {
      if (estado?.uid !== este.uid) return;
      console.warn('As tarefas delegadas não abriram:', e instanceof Error ? e.message : e);
      estado = { uid: este.uid, carregadas: true, tarefas: [], erro: 'Não consegui abrir as tarefas (o banco recusou). Vou tentar de novo sozinho a cada minuto.' };
      mudou();
    });
  }
  // a pessoa que volta para o nads religa o ouvinte (27/11/2026: "a tarefa só aparece se recarregar a tela"; 30/11/2026: "o
  // tarefas não tá atualizando nem notificando"). O ouvinte que fica para trás (a aba que dormiu atrás do Alterdata, a conexão
  // que caiu e não voltou, a outra aba do nads que é quem fala com o banco) não recebe a tarefa nova até recarregar. Ao voltar
  // para a janela (o foco), à aba (visível) ou à rede, no máximo uma vez a cada 3 min: religado em menos de 30 min, o banco
  // cobra só o que mudou (a releitura inteira de antes cobrava uma leitura por tarefa)
  let ultimaReligada = Date.now();
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible' || !estado || !parar || modoDesenvolvedor()) return;
      if (Date.now() - ultimaReligada < 3 * 60 * 1000) return;
      ultimaReligada = Date.now();
      parar();
      ligar(estado);
    };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', aoVoltar);
    window.addEventListener('online', aoVoltar);
  }
  const parte = (id: string, anexoId: string, n: number) => doc(db, COLECAO, id, 'partes', anexoId + '-' + n);

  /** sobe os pedaços de cada arquivo e devolve a lista dos anexos (para o documento); com a novidade 'anexo-no-drive'
   *  (10/12/2026: "Esses anexos sao armazenados no drive e excluidos depois de 30 dias") o anexo entra na lista só com o nome
   *  (noDrive) e o arquivo vai depois, pelo robô (paraODrive, chamado com a lista já no banco) */
  async function subir(id: string, arquivos: readonly ArquivoParaAnexar[], por: string, em: string) {
    const anexos: TarefaDelegada['anexos'] = [];
    if (novidadeLigada('anexo-no-drive')) {
      for (const a of arquivos) {
        const { partes: _p, gzip: _g, ...resto } = anexoDe(a, { id: doc(collection(db, COLECAO)).id, em, por, partes: 0 });
        void _p; void _g;
        anexos.push({ ...resto, partes: 0, noDrive: true });
      }
      return anexos;
    }
    for (const a of arquivos) {
      const anexoId = doc(collection(db, COLECAO)).id;
      const pedacos = entregas.partesDoArquivo(a.bytes);
      for (let n = 0; n < pedacos.length; n++) await setDoc(parte(id, anexoId, n), { dados: Bytes.fromUint8Array(pedacos[n]) });
      anexos.push(anexoDe(a, { id: anexoId, em, por, partes: pedacos.length }));
    }
    return anexos;
  }

  /** os anexos noDrive vão para "Anexos do nads" pelo robô (o arquivo sem o gzip: no Drive fica o arquivo de verdade) */
  async function paraODrive(id: string, arquivos: readonly ArquivoParaAnexar[], anexos: TarefaDelegada['anexos']) {
    const q = quem();
    if (!q) return;
    for (let i = 0; i < anexos.length; i++) {
      if (!anexos[i].noDrive) continue;
      const a = arquivos[i];
      await mandarAnexoAoDrive(db, { uid: q.uid, nome: q.nome }, a.nome, await bytesDoAnexo(a.bytes, a.gzip), { colecao: COLECAO, id, anexo: anexos[i].id });
    }
  }

  /** o histórico: as linhas novas no fim (arrayUnion, sem perder as de quem gravou junto); cheio, a lista já aparada */
  const historicoNovo = (t: TarefaDelegada, linhas: tarefas.delegadas.Nota[]) =>
    (t.historico.length + linhas.length > d.MAIOR_HISTORICO ? d.noHistorico(t.historico, linhas) : arrayUnion(...linhas));

  return {
    exemplos: false,
    eu: quem,
    lista() {
      const q = quem();
      if (!q) return { carregadas: false, tarefas: [] };
      if (!estado || estado.uid !== q.uid) {
        parar?.();
        const este: NonNullable<typeof estado> = { uid: q.uid, carregadas: false, tarefas: [] };
        estado = este;
        // a conferência é pela pessoa (30/11/2026): era "estado !== este", e a primeira foto troca o estado por outro objeto;
        // dali em diante toda foto era jogada fora e a tarefa nova só aparecia recarregando (ou depois de gravar algo)
        ligar(este);
      }
      return estado;
    },
    async criar(r, anexos, idFixo) {
      const por = eu();
      const problema = d.problemaDaTarefa(r);
      if (problema) throw new Error(problema);
      conferirAnexos(null, anexos);
      const ultima = await getDocs(query(collection(db, COLECAO), orderBy('numero', 'desc'), limit(1)));
      const numero = (Number(ultima.docs[0]?.data().numero) || 0) + 1;
      const ref = idFixo ? doc(db, COLECAO, idFixo) : doc(collection(db, COLECAO));
      const em = new Date().toISOString();
      const t = d.novaComParticipantes(r, { id: ref.id, numero, por, em });
      // o id é o do documento: não vai dentro dele
      const campos: Record<string, unknown> = { ...t, pessoas: d.quemVe(t) };
      delete campos.id;
      try { await criarDoc(ref, campos); } catch (e) {
        // com o id fixo, a recusa pode ser a tarefa que outra aba criou antes (o banco vê uma mudança, que a regra não aceita): já existe
        if (idFixo && await getDocFromServer(ref).then(s => s.exists(), () => false)) return ref.id;
        throw e;
      }
      // os anexos depois do documento (a regra dos pedaços confere quem é da tarefa); a lista só entra com todos no banco
      if (anexos.length) {
        const novos = await subir(ref.id, anexos, por.nome, em);
        await updateDoc(ref, { anexos: novos, historico: arrayUnion(...novos.map(a => d.historicoDoAnexo('anexou', a.nome, por.nome, em))), atualizadaEm: em });
        await paraODrive(ref.id, anexos, novos);
      }
      await reler(ref.id);
      return ref.id;
    },
    async salvar(id, mudadas, descricaoDePartida) {
      const por = eu();
      const antes = await noBanco(id);
      const mudancas = d.comDescricaoJunta(antes, mudadas, descricaoDePartida);
      // só os campos que a pessoa mudou, sobre a tarefa como está no banco agora (30/10/2026: regravar o rascunho inteiro
      // desfazia o status e o responsável que outra pessoa tinha mudado com o formulário aberto)
      const problema = d.problemaDaTarefa(d.comMudancas(antes, mudancas));
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      const { campos, linhas, tarefa: t } = d.gravacaoDasMudancas(antes, mudancas, por, em, novidadeLigada('observacao-por-pessoa'));
      if (!linhas.length) return;
      await updateDoc(doc(db, COLECAO, id), {
        // pessoas: quem criou, o responsável e os marcados da tarefa em conjunto (a lista de cada um busca por ele)
        ...campos, ...('responsavel' in campos || 'participantes' in campos ? { pessoas: d.quemVe(t) } : {}), atualizadaEm: em, historico: historicoNovo(antes, linhas),
      });
      naTela(t);
      await reler(id);
    },
    async marcarContaFeita(id, conta, feita) {
      const por = eu();
      const t = await noBanco(id);
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), {
        'etapaDelegada.feitas': feita ? arrayUnion(conta.codigo) : arrayRemove(conta.codigo),
        historico: historicoNovo(t, [d.historicoDaContaFeita(conta, feita, por.nome, em)]), atualizadaEm: em,
      });
      await reler(id);
    },
    async marcarVisualizada(id) {
      // só a hora (sem histórico nem atualizadaEm: abrir não é mudar a tarefa); quem já marcou não grava de novo
      if (daTarefa(id).visualizadaEm) return;
      await updateDoc(doc(db, COLECAO, id), { visualizadaEm: new Date().toISOString() });
    },
    async comentar(id, texto) {
      const por = eu();
      const t = await noBanco(id);
      const problema = d.problemaDoParecer(texto, t);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), {
        pareceres: arrayUnion({ por: por.nome, em, texto: d.limparTexto(texto) }), historico: historicoNovo(t, [d.historicoDoParecer(por.nome, em)]), atualizadaEm: em,
      });
      await reler(id);
    },
    // a cobrança e a resposta (13/11/2026) vão nos pareceres, que a regra do nadsTarefasDelegadas já aceita (sem campo novo)
    async cobrar(id, texto) {
      const por = eu();
      const t = await noBanco(id);
      const problema = d.problemaDaCobranca(t, por.uid, texto);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), {
        pareceres: arrayUnion(d.notaDaCobranca(texto, por.nome, em)), historico: historicoNovo(t, [d.historicoDaCobranca(por.nome, em, t.responsavel.nome)]), atualizadaEm: em,
      });
      await reler(id);
    },
    async responderCobranca(id, texto) {
      const por = eu();
      const t = await noBanco(id);
      const problema = d.problemaDaResposta(t, por.uid, texto);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), {
        pareceres: arrayUnion(d.notaDaResposta(texto, por.nome, em)), historico: historicoNovo(t, [d.historicoDaRespostaDaCobranca(por.nome, em)]), atualizadaEm: em,
      });
      await reler(id);
    },
    // o ok na resposta (24/11/2026) também vai nos pareceres (tipo 'ciente'): a regra não muda
    async darOk(id) {
      const por = eu();
      const t = await noBanco(id);
      if (!d.podeDarOk(t, por.uid)) throw new Error('Não tem resposta esperando o seu ok.');
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), { pareceres: arrayUnion(d.notaDoOk(por.nome, em)), historico: historicoNovo(t, [d.historicoDoOk(por.nome, em)]), atualizadaEm: em });
      await reler(id);
    },
    // o pedido de mais tempo (16/11/2026) também vai nos pareceres: a regra não muda
    async adiarCobranca(id, minutos, justificativa) {
      const por = eu();
      const t = await noBanco(id);
      const problema = d.problemaDoAdiamento(t, por.uid, minutos, justificativa);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), {
        pareceres: arrayUnion(d.notaDoAdiamento(minutos, justificativa, por.nome, em)), historico: historicoNovo(t, [d.historicoDoAdiamento(por.nome, em, minutos)]), atualizadaEm: em,
      });
      await reler(id);
    },
    async anexar(id, arquivos) {
      const por = eu();
      const t = await noBanco(id);
      conferirAnexos(t, arquivos);
      const em = new Date().toISOString();
      const novos = await subir(id, arquivos, por.nome, em);
      await updateDoc(doc(db, COLECAO, id), {
        anexos: arrayUnion(...novos), historico: historicoNovo(t, novos.map(a => d.historicoDoAnexo('anexou', a.nome, por.nome, em))), atualizadaEm: em,
      });
      await paraODrive(id, arquivos, novos);
      await reler(id);
    },
    async fixarLink(id, url) {
      const por = eu();
      const t = await noBanco(id);
      const problema = d.problemaDoLink(url, t.links);
      if (problema) throw new Error(problema);
      const em = new Date().toISOString();
      const nova = d.comLink(t, url, por.nome, em);
      await updateDoc(doc(db, COLECAO, id), { links: nova.links, historico: historicoNovo(t, [d.historicoDoLink('fixou', url.trim(), por.nome, em)]), atualizadaEm: em });
      await reler(id);
    },
    async tirarLink(id, url) {
      const por = eu();
      const t = await noBanco(id);
      if (!(t.links || []).some(l => l.url === url)) return;
      const em = new Date().toISOString();
      await updateDoc(doc(db, COLECAO, id), { links: (t.links || []).filter(l => l.url !== url), historico: historicoNovo(t, [d.historicoDoLink('tirou', url, por.nome, em)]), atualizadaEm: em });
      await reler(id);
    },
    async tirarAnexo(id, anexoId) {
      const por = eu();
      const t = await noBanco(id);
      const a = t.anexos.find(x => x.id === anexoId);
      if (!a) return;
      const em = new Date().toISOString();
      // primeiro sai da lista (ninguém tenta baixar um pela metade), depois os pedaços
      await updateDoc(doc(db, COLECAO, id), {
        anexos: t.anexos.filter(x => x.id !== anexoId), historico: historicoNovo(t, [d.historicoDoAnexo('tirou', a.nome, por.nome, em)]), atualizadaEm: em,
      });
      for (let n = 0; n < a.partes; n++) await deleteDoc(parte(id, anexoId, n));
      await reler(id);
    },
    async baixarAnexo(id, anexoId) {
      const a = daTarefa(id).anexos.find(x => x.id === anexoId);
      if (!a) return null;
      // o anexo no Drive: lido pelo robô; removido (30 dias) ou ainda a caminho, avisa pelo erro
      if (a.noDrive) {
        if (a.removidoEm) throw new Error(entregas.ANEXO_REMOVIDO + '.');
        const fileId = a.fileId || (await noBanco(id)).anexos.find(x => x.id === anexoId)?.fileId;
        if (!fileId) throw new Error('O anexo ainda está indo para o Drive. Tente de novo em instantes.');
        const q = quem();
        if (!q) throw new Error('Entre com a conta do Entregas.');
        return lerAnexoDoDrive(db, { uid: q.uid, nome: q.nome }, fileId, a.nome);
      }
      const docs = await Promise.all(Array.from({ length: a.partes }, (_, n) => getDoc(parte(id, anexoId, n))));
      if (docs.some(x => !x.exists())) return null;
      const pedacos = docs.map(x => (x.data()?.dados as Bytes).toUint8Array());
      const bytes = new Uint8Array(pedacos.reduce((s, p) => s + p.length, 0));
      let k = 0;
      for (const p of pedacos) { bytes.set(p, k); k += p.length; }
      return bytesDoAnexo(bytes, a.gzip);
    },
    async excluir(id) {
      const t = daTarefa(id);
      // os pedaços antes (a regra deles olha a tarefa, que ainda existe), depois a tarefa
      for (const a of t.anexos) for (let n = 0; n < a.partes; n++) await deleteDoc(parte(id, a.id, n));
      await deleteDoc(doc(db, COLECAO, id));
      if (!modoDesenvolvedor()) trocarNaLista(id, null);
    },
    daEquipe(uids) {
      const chave = [...uids].sort().join(',');
      if (!chave) return { carregadas: true, tarefas: [] };
      escutas.usar(chave);
      const ja = daEquipe.get(chave);
      if (ja) return ja;
      const partes: TarefaDelegada[][] = [];
      const lotes: string[][] = [];
      for (let i = 0; i < uids.length; i += 30) lotes.push([...uids].sort().slice(i, i + 30));
      const vieram = new Set<number>();
      daEquipe.set(chave, { carregadas: false, tarefas: [] });
      const paradas = lotes.map((lote, n) => ouvirInsistindo(query(collection(db, COLECAO), where('responsavel.uid', 'in', lote), limit(500)), s => {
        partes[n] = s.docs.map(x => d.lerTarefa(x.id, x.data()));
        vieram.add(n);
        daEquipe.set(chave, { carregadas: vieram.size === lotes.length, tarefas: partes.flat() });
        mudou();
      }, e => {
        console.warn('As tarefas dos colaboradores não abriram:', e instanceof Error ? e.message : e);
        daEquipe.set(chave, { carregadas: true, tarefas: partes.flat(), erro: 'Não consegui abrir as tarefas dos colaboradores (o banco recusou). Vou tentar de novo sozinho.' });
        mudou();
      }));
      escutas.guardar(chave, () => { paradas.forEach(p => p()); daEquipe.delete(chave); });
      return daEquipe.get(chave)!;
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
