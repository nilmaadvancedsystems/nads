// O arquivo físico no banco do Entregas: arquivoFisico/{id} — uma caixa por documento, com os envelopes e as retiradas
// dentro (core arquivoFisico.lerCaixa / paraOBanco). Leituras econômicas (o projeto passa da cota grátis): a lista é lida
// uma vez quando a tela pede (getDocs, sem ficar ouvindo) e de novo só no botão de atualizar; cada mudança relê só a sua
// caixa, numa transação (dois mexendo na mesma caixa não apagam o envelope um do outro).
// A regra (lê e grava quem é da equipe; apagar, só a caixa sem envelopes) fica em firestore.rules do Entregas, e só vale
// depois de publicada. No modo desenvolvedor nada é gravado: a mudança fica só na tela.
import { arquivoFisico as af } from '@nads/core';
import { collection, doc, getDocs, query, runTransaction as runTransactionBruto, setDoc as setDocBruto, where, writeBatch as writeBatchBruto } from 'firebase/firestore';
import { guardar, guardarLote, modoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import { listaDeCaixas, problemaParaExcluir, type CaixasCarregadas, type RepoArquivoFisico } from './arquivoFisico';
import { bancoDoEntregas } from './entregas.firestore';
import { travarPedido } from '../../../comum/disjuntorDeGravacao';
// o "Imitar…" do modo teste (30/11/2026): esta gravação passava por fora da trava; enquanto imita, nada grava (travaDoModoDev.ts)
const runTransaction = travarPedido(runTransactionBruto) as typeof runTransactionBruto;

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;
const COLECAO = 'arquivoFisico';
/** os envelopes impressos que aguardam arquivamento (arquivoFisicoImpressos/{código do envelope}; 19/11/2026) */
const IMPRESSOS = 'arquivoFisicoImpressos';

// sem rede o getDocs não falha: responde com o que há no aparelho, que pode ser nada ou velho. A lista fica na tela, mas com o
// aviso, para não dizer que o arquivo está vazio nem que a caixa foi excluída (23/12/2026)
const avisoDoCache = (s: { metadata: { fromCache: boolean } }) => (s.metadata.fromCache ? 'Sem conexão: a lista pode estar incompleta.' : '');
const NAO_ENTENDI = 'Não deu para ler esta caixa no banco (os dados dela estão incompletos).';

const mensagem = (e: unknown) => {
  const codigo = (e as { code?: string })?.code || '';
  return codigo === 'permission-denied' ? 'Sem permissão para o arquivo físico no banco (a regra ainda não foi publicada?).' : e instanceof Error ? e.message : String(e);
};

export function criarArquivoFisicoFirestore(quem: () => string): RepoArquivoFisico {
  const db = bancoDoEntregas();
  const l = listaDeCaixas();
  let pediu = false;
  let leitura: Promise<CaixasCarregadas> | null = null;
  const ler = (avisar = true): Promise<CaixasCarregadas> => {
    if (leitura) return leitura;
    pediu = true;
    l.comecouALer(avisar);
    leitura = getDocs(collection(db, COLECAO))
      .then(s => l.definir({ carregada: true, erro: avisoDoCache(s), lendo: false, lista: s.docs.map(d => af.lerCaixa(d.id, d.data())).filter((c): c is af.Caixa => !!c) }))
      .catch(e => l.definir({ carregada: true, erro: mensagem(e), lendo: false, lista: l.estado().lista }))
      .then(() => l.estado())
      .finally(() => { leitura = null; });
    return leitura;
  };
  let pediuImpressos = false;
  let lendoImpressos = false;
  // só os que ainda aguardam (o arquivado fica no banco, mas a tela não precisa dele): uma leitura por envelope esperando
  const lerImpressos = (avisar = true) => {
    if (lendoImpressos) return;
    pediuImpressos = true;
    lendoImpressos = true;
    l.comecouALerImpressos(avisar);
    getDocs(query(collection(db, IMPRESSOS), where('arquivadoEm', '==', '')))
      .then(r => l.definirImpressos({ carregada: true, erro: avisoDoCache(r), lendo: false, lista: r.docs.map(d => af.lerImpresso(d.id, d.data())).filter((x): x is af.EnvelopeImpresso => !!x) }))
      .catch(e => l.definirImpressos({ carregada: true, erro: mensagem(e), lendo: false, lista: l.impressos().lista }))
      .finally(() => { lendoImpressos = false; });
  };
  return {
    exemplos: false,
    // a tela pede enquanto desenha: a primeira leitura começa sem avisar (o estado devolvido já diz que está lendo)
    caixas() { if (!pediu) void ler(false); return l.estado(); },
    async carregar() { const e = l.estado(); return !leitura && e.carregada && !e.erro ? e : ler(); },
    // a fila "A arquivar" também: quem arquiva precisa ver o que outra pessoa imprimiu depois (23/12/2026)
    recarregar() { void ler(); if (pediuImpressos) lerImpressos(); },
    async criar(c) {
      const nova = { ...c, atualizadaPor: c.atualizadaPor || quem() };
      if (modoDesenvolvedor()) {
        if (l.achar(c.id)) return 'Essa caixa já existe.';
        l.por(nova);
        return '';
      }
      const ref = doc(db, COLECAO, c.id);
      try {
        const r = await runTransaction(db, async t => {
          const s = await t.get(ref);
          if (s.exists()) return { fica: af.lerCaixa(c.id, s.data()), problema: 'Essa caixa já existe (alguém acabou de criar).' };
          t.set(ref, af.paraOBanco(nova));
          return { fica: nova, problema: '' };
        });
        // já existia: a do banco entra na lista, e o próximo código livre já sai certo (23/12/2026)
        if (r.fica) l.por(r.fica);
        return r.problema;
      } catch (e) { return mensagem(e); }
    },
    async mudar(id, mudanca) {
      if (modoDesenvolvedor()) {
        const atual = l.achar(id);
        if (!atual) return 'A caixa não existe mais.';
        const r = mudanca(atual);
        if (!r.problema) l.por(r.caixa);
        return r.problema;
      }
      const ref = doc(db, COLECAO, id);
      try {
        const r = await runTransaction(db, async t => {
          const s = await t.get(ref);
          if (!s.exists()) return { sumiu: true, fica: null, problema: 'A caixa não existe mais (alguém excluiu).' };
          const atual = af.lerCaixa(id, s.data());
          if (!atual) return { sumiu: false, fica: null, problema: NAO_ENTENDI };
          const feito = mudanca(atual);
          if (feito.problema) return { sumiu: false, fica: atual, problema: feito.problema };
          t.set(ref, af.paraOBanco(feito.caixa));
          return { sumiu: false, fica: feito.caixa, problema: '' };
        });
        // recusada, a lista fica com a caixa como está no banco: a tela mostrava o estado velho e o erro se repetia (23/12/2026).
        // Fora da transação, que pode rodar mais de uma vez
        if (r.sumiu) l.tirar(id); else if (r.fica) l.por(r.fica);
        return r.problema;
      } catch (e) { return mensagem(e); }
    },
    async excluir(id) {
      // a transação não passa pela trava do modo desenvolvedor: nele, só a lista da tela muda
      if (modoDesenvolvedor()) {
        const p = problemaParaExcluir(l.achar(id));
        if (!p) l.tirar(id);
        return p;
      }
      const ref = doc(db, COLECAO, id);
      try {
        // confere a caixa como está no banco agora, não a da lista: outra pessoa pode ter guardado um envelope ou retirado a caixa
        const r = await runTransaction(db, async t => {
          const s = await t.get(ref);
          const atual = s.exists() ? af.lerCaixa(id, s.data()) : null;
          const problema = s.exists() && !atual ? NAO_ENTENDI : problemaParaExcluir(atual);
          if (!problema) t.delete(ref);
          return { saiu: !problema || !s.exists(), atual, problema };
        });
        if (r.saiu) l.tirar(id); else if (r.atual) l.por(r.atual);
        return r.problema;
      } catch (e) { return mensagem(e); }
    },
    impressos() {
      if (!pediuImpressos) lerImpressos(false);
      return l.impressos();
    },
    async registrarImpressos(lista) {
      try {
        // em lote (23/12/2026): uma por vez, fechar a página ou um erro no meio deixava o resto das empresas fora da fila.
        // No modo desenvolvedor o lote finge que gravou: a fila fica só na tela
        for (let i = 0; i < lista.length; i += 400) {
          const pedaco = lista.slice(i, i + 400);
          const b = writeBatch(db);
          for (const x of pedaco) b.set(doc(db, IMPRESSOS, x.id), af.impressoParaOBanco(x));
          await b.commit();
          l.porImpressos(pedaco);
        }
        return '';
      } catch (e) { return mensagem(e); }
    },
    async confirmarArquivamento(id, caixa, quem, agora) {
      const x = l.achaImpresso(id);
      if (!x) return '';
      try {
        const feito = af.arquivarImpresso(x, caixa, quem, agora);
        await setDoc(doc(db, IMPRESSOS, id), af.impressoParaOBanco(feito));
        l.porImpressos([feito]);
        return '';
      } catch (e) { return mensagem(e); }
    },
    assinar: l.assinar,
    versao: l.versao,
  };
}
