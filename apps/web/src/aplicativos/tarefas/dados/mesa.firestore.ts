// O "Chamar na mesa" no banco do Entregas (10/12/2026; regra em firebase/entregas/firestore.rules):
//   nadsMesa/{id}                 a chamada: o júnior cria; o supervisor responde (Já vou, 1, 5 ou 10 min); o júnior encerra.
//                                 Chama o par do júnior ou, sem par, os supervisores do departamento (supervisorUids); o
//                                 primeiro que responde fica com ela. Só o júnior, os chamados e o admin leem.
//   nadsMesa/{id}/partes/imagem   o print marcado (data URL em JPEG, até ~900 KB), à parte para a lista ficar leve.
//   nadsMesaPares/{juniorUid}     quem supervisiona o júnior (o uid); só quem administra a equipe grava; todos do nads leem.
// A escuta é a simples (sem o ouvirInsistindo): sem a regra no ar, a recusa não pode ficar renovando o login de quem está no
// nads; fica a lista vazia e o aviso no console. Sem a regra no ar, o banco recusa: a lista
// fica vazia e o Chamar avisa o erro.
import { tarefas } from '@nads/core';
import { collection, deleteDoc as deleteDocBruto, doc, getDoc, limit, onSnapshot, query, setDoc as setDocBruto, updateDoc as updateDocBruto, where } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { entregas } from '@nads/core';
import { bancoDoEntregas } from './entregas.firestore';
import { novidadeLigada } from '../../../comum/novidades';
import { bytesDoDataUrl, dataUrlDosBytes, lerAnexoDoDrive, mandarAnexoAoDrive } from './anexoNoDrive.firestore';
import { MAIOR_IMAGEM, type PessoaDaMesa, type RepoMesa } from './mesa';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;
const deleteDoc = guardar(deleteDocBruto) as typeof deleteDocBruto;

type Chamada = tarefas.mesa.ChamadaNaMesa;
type Lista = { carregadas: boolean; chamadas: Chamada[] };

export function criarMesaFirestore(quem: () => PessoaDaMesa | null): RepoMesa {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let pares: { carregados: boolean; pares: Record<string, string> } | null = null;
  // as escutas de cada lado, pelo uid de quem estava (trocou de conta, ouve de novo)
  const lados: Record<'minhas' | 'paraMim', { uid: string; lista: Lista } | null> = { minhas: null, paraMim: null };
  const conhecidas = new Map<string, Chamada>();

  function ouvirLado(lado: 'minhas' | 'paraMim'): Lista {
    const q = quem();
    if (!q) return { carregadas: false, chamadas: [] };
    const atual = lados[lado];
    if (atual && atual.uid === q.uid) return atual.lista;
    const estado = { uid: q.uid, lista: { carregadas: false, chamadas: [] as Chamada[] } };
    lados[lado] = estado;
    // o júnior ouve as que fez; o supervisor, as em que foi chamado (e que ninguém mais pegou); só as abertas (igualdade e
    // array-contains: sem índice composto)
    const filtro = lado === 'minhas' ? where('juniorUid', '==', q.uid) : where('supervisorUids', 'array-contains', q.uid);
    onSnapshot(query(collection(db, 'nadsMesa'), filtro, where('aberta', '==', true)), s => {
      const lidas = s.docs.map(d => tarefas.mesa.lerChamada(d.id, d.data())).filter((c): c is Chamada => !!c);
      for (const c of lidas) conhecidas.set(c.id, c);
      const chamadas = lado === 'minhas' ? lidas : lidas.filter(c => tarefas.mesa.paraEstaPessoa(c, q.uid));
      estado.lista = { carregadas: true, chamadas };
      mudou();
    }, e => {
      console.warn('As chamadas na mesa não abriram:', e instanceof Error ? e.message : e);
      estado.lista = { carregadas: true, chamadas: [] };
      mudou();
    });
    return estado.lista;
  }

  // o histórico: as mesmas duas consultas, sem o "aberta" (abertas e encerradas), lidas uma vez por conta
  let historico: { uid: string; lista: { carregadas: boolean; enviadas: Chamada[]; recebidas: Chamada[] } } | null = null;
  function ouvirHistorico() {
    const q = quem();
    if (!q) return { carregadas: false, enviadas: [], recebidas: [] };
    if (historico && historico.uid === q.uid) return historico.lista;
    const h = { uid: q.uid, lista: { carregadas: false, enviadas: [] as Chamada[], recebidas: [] as Chamada[] } };
    historico = h;
    const lidos = { enviadas: false, recebidas: false };
    const novasPrimeiro = (a: Chamada, b: Chamada) => b.criadaEm.localeCompare(a.criadaEm);
    for (const lado of ['enviadas', 'recebidas'] as const) {
      const filtro = lado === 'enviadas' ? where('juniorUid', '==', q.uid) : where('supervisorUids', 'array-contains', q.uid);
      onSnapshot(query(collection(db, 'nadsMesa'), filtro, limit(200)), s => {
        const lidas = s.docs.map(d => tarefas.mesa.lerChamada(d.id, d.data())).filter((c): c is Chamada => !!c);
        for (const c of lidas) conhecidas.set(c.id, c);
        lidos[lado] = true;
        h.lista = { ...h.lista, [lado]: (lado === 'enviadas' ? lidas : lidas.filter(c => tarefas.mesa.paraEstaPessoa(c, q.uid))).sort(novasPrimeiro), carregadas: lidos.enviadas && lidos.recebidas };
        mudou();
      }, e => {
        console.warn('O histórico da mesa não abriu:', e instanceof Error ? e.message : e);
        lidos[lado] = true;
        h.lista = { ...h.lista, carregadas: lidos.enviadas && lidos.recebidas };
        mudou();
      });
    }
    return h.lista;
  }

  const chamada = async (id: string): Promise<Chamada> => {
    const c = conhecidas.get(id) ?? tarefas.mesa.lerChamada(id, (await getDoc(doc(db, 'nadsMesa', id))).data());
    if (!c) throw new Error('Chamada não encontrada.');
    return c;
  };

  return {
    exemplos: false,
    eu: quem,
    pares() {
      if (!pares) {
        pares = { carregados: false, pares: {} };
        onSnapshot(collection(db, 'nadsMesaPares'), s => {
          const p: Record<string, string> = {};
          for (const d of s.docs) { const sup = d.data().supervisorUid; if (typeof sup === 'string' && sup) p[d.id] = sup; }
          pares = { carregados: true, pares: p };
          mudou();
        }, e => {
          console.warn('Os pares do treino não abriram:', e instanceof Error ? e.message : e);
          pares = { carregados: true, pares: pares?.pares || {} };
          mudou();
        });
      }
      return pares;
    },
    async salvarPar(juniorUid, supervisorUid) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      if (!supervisorUid) { await deleteDoc(doc(db, 'nadsMesaPares', juniorUid)); return; }
      await setDoc(doc(db, 'nadsMesaPares', juniorUid), { supervisorUid, por: q.uid, em: new Date().toISOString() });
    },
    minhas: () => ouvirLado('minhas'),
    paraMim: () => ouvirLado('paraMim'),
    historico: ouvirHistorico,
    async chamar(supervisores, texto, imagem) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      if (imagem && imagem.length > MAIOR_IMAGEM) throw new Error('O print ficou grande demais. Corte um pedaço menor da tela.');
      const ref = doc(collection(db, 'nadsMesa'));
      // o print no Drive, não no banco (a novidade 'anexo-no-drive', 10/12/2026): o robô grava em "Anexos do nads" e responde o
      // imagemFileId na chamada; 30 dias depois apaga e marca imagemRemovidaEm
      const noDrive = !!imagem && novidadeLigada('anexo-no-drive');
      await setDoc(ref, tarefas.mesa.novaChamada({ junior: q, supervisores, texto, temImagem: !!imagem, agora: new Date(), imagemNoDrive: noDrive }));
      if (imagem && noDrive) {
        const { bytes } = bytesDoDataUrl(imagem);
        await mandarAnexoAoDrive(db, q, 'Print da dúvida ' + ref.id + '.jpg', bytes, { colecao: 'nadsMesa', id: ref.id });
      }
      // o print depois da chamada (a regra confere que a chamada é de quem manda o print)
      else if (imagem) await setDoc(doc(db, 'nadsMesa', ref.id, 'partes', 'imagem'), { dados: imagem });
      return ref.id;
    },
    async responder(id, r) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      // lida de novo do banco: numa chamada do departamento, outro supervisor pode ter pegado agora há pouco
      const c = tarefas.mesa.lerChamada(id, (await getDoc(doc(db, 'nadsMesa', id))).data());
      if (!c) throw new Error('Chamada não encontrada.');
      await updateDoc(doc(db, 'nadsMesa', id), tarefas.mesa.responder(c, r, new Date(), q));
    },
    async encerrar(id, como) { await updateDoc(doc(db, 'nadsMesa', id), tarefas.mesa.encerrar(await chamada(id), como, new Date())); },
    async imagem(id) {
      // o print no Drive: lido pelo robô (removido depois de 30 dias: a tela mostra o aviso pela chamada)
      const c = tarefas.mesa.lerChamada(id, (await getDoc(doc(db, 'nadsMesa', id))).data());
      if (c?.imagemNoDrive) {
        if (c.imagemRemovidaEm) throw new Error(entregas.ANEXO_REMOVIDO + '.');
        // o robô ainda está gravando: espera um pouco pelo fileId
        let fileId = c.imagemFileId || '';
        for (let i = 0; !fileId && i < 20; i++) {
          await new Promise(r => setTimeout(r, 3000));
          fileId = tarefas.mesa.lerChamada(id, (await getDoc(doc(db, 'nadsMesa', id))).data())?.imagemFileId || '';
        }
        const q = quem();
        if (!fileId || !q) return null;
        return dataUrlDosBytes(await lerAnexoDoDrive(db, q, fileId, 'print.jpg'));
      }
      // a chamada chega antes do print: tenta de novo uma vez
      for (let i = 0; i < 2; i++) {
        const d = await getDoc(doc(db, 'nadsMesa', id, 'partes', 'imagem'));
        const dados = d.data()?.dados;
        if (typeof dados === 'string' && dados) return dados;
        await new Promise(r => setTimeout(r, 1500));
      }
      return null;
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
