// As Anotações no banco do Entregas (21/12/2026): usuarios/{uid}/rascunhos/{id} = {titulo, blocos: [{id, tipo, texto,
// feito?}], criadoEm, atualizadoEm}. Só a dona lê e grava (nem o admin), como as Anotações e as finanças da Carteira; a
// regra fica em firebase/entregas/firestore.rules. Uma escuta só, na coleção da pessoa (poucas páginas, pequenas).
import { anotacoes as an } from '@nads/core';
import { collection, deleteDoc as deleteDocBruto, doc, onSnapshot, setDoc as setDocBruto } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import type { ListaDeRascunhos, RepoAnotacoes } from './anotacoes';
import { bancoDoEntregas } from './entregas.firestore';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const deleteDoc = guardar(deleteDocBruto) as typeof deleteDocBruto;

const COLECAO = 'rascunhos';
const erroDe = (err: Error) => (/permission|insufficient/i.test(err.message) ? 'Sem permissão no banco (a regra das Anotações já foi publicada?).' : err.message);

export function criarAnotacoesFirestore(quem: () => { uid: string } | null): RepoAnotacoes {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let estado: ListaDeRascunhos = { carregadas: false, lista: [], erro: '' };
  let ouvindoDe: string | null = null;
  let parar: (() => void) | null = null;

  function ouvir() {
    const uid = quem()?.uid || '';
    if (uid === ouvindoDe) return;
    ouvindoDe = uid;
    parar?.(); parar = null;
    estado = { carregadas: !uid, lista: [], erro: '' };
    if (!uid) return;
    parar = onSnapshot(collection(db, 'usuarios', uid, COLECAO), s => {
      estado = { carregadas: true, lista: an.ordenarPaginas(s.docs.map(d => an.lerPagina(d.id, d.data()))), erro: '' }; mudou();
    }, err => { estado = { carregadas: true, lista: [], erro: erroDe(err) }; mudou(); });
  }

  function precisa() {
    const q = quem();
    if (!q?.uid) throw new Error('Entre com a sua conta para anotar.');
    return q.uid;
  }

  return {
    exemplos: false,
    paginas() { ouvir(); return estado; },
    async salvar(p) { await setDoc(doc(db, 'usuarios', precisa(), COLECAO, p.id), an.paraOBanco(p)); },
    async apagar(id) { await deleteDoc(doc(db, 'usuarios', precisa(), COLECAO, id)); },
    assinar(f) { ouvir(); ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
