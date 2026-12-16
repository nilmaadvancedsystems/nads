// O envio do relatório do PGDAS-D no banco do Entregas (16/12/2026), nas regras de lá (só o Fiscal e o admin; firestore.rules,
// lotesPgdas):
//   - lotesPgdas/{lote}: { status: 'enviando' (a tela) → 'disparar' (a tela, com disparadoPor/disparadoPorUid) → disparando →
//     disparado (o robô, robo/lote-pgdas.js), criadoEm, criadoPor, criadoPorUid, total, resultados.<código>_<AAAA-MM> };
//   - lotesPgdas/{lote}/itens/{k}: { codigo, empresa, cnpj, periodo, nome, rascunho, pdf: Bytes, resumo } (o PDF de uma página, ~50 KB;
//     o resumo são os números do relatório para o corpo do e-mail);
//   - solicitacoesEmail { tipo: 'envioPgdas' }: o registro de cada e-mail que o robô mandou.
import { addDoc as addDocBruto, Bytes, collection, doc, onSnapshot, setDoc as setDocBruto, updateDoc as updateDocBruto } from 'firebase/firestore';
import { entregas as e } from '@nads/core';
import { guardar, guardarPedido } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import type { LotePgdas, RepoEnvioPgdas, ResultadoDoEnvio } from './envioPgdas';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const addDoc = guardarPedido(addDocBruto) as typeof addDocBruto;
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;
const texto = (v: unknown) => (v == null ? '' : String(v));
const textos = (v: unknown) => (Array.isArray(v) ? v.map(texto) : []);

function loteDoBanco(id: string, d: Record<string, unknown>): LotePgdas {
  const r = (d.resultados || {}) as Record<string, Record<string, unknown>>;
  return {
    id, status: texto(d.status), criadoEm: texto(d.criadoEm), total: Number(d.total) || 0, erro: texto(d.erro),
    resultados: Object.entries(r).map(([chave, x]): ResultadoDoEnvio => ({
      chave, codigo: Number(x.codigo) || 0, periodo: texto(x.periodo), empresa: texto(x.empresa), status: x.status === 'enviado' ? 'enviado' : 'erro',
      erro: texto(x.erro), para: textos(x.para), teste: x.teste === true, motivoDoTeste: texto(x.motivoDoTeste), erroNoDrive: texto(x.erroNoDrive),
    })).sort((a, b) => a.codigo - b.codigo),
  };
}

export function criarEnvioPgdasFirestore(quem: () => e.Quem | null): RepoEnvioPgdas {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  return {
    exemplos: false,
    async enviar(itens, andamento) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      if (!itens.length) throw new Error('Nenhum relatório para enviar.');
      const ref = await addDoc(collection(db, 'lotesPgdas'), { status: 'enviando', criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid, total: itens.length });
      for (let k = 0; k < itens.length; k++) {
        const i = itens[k];
        await setDoc(doc(ref, 'itens', String(k)), { codigo: i.codigo, empresa: i.empresa.slice(0, 200), cnpj: i.cnpj, periodo: i.periodo, nome: i.nome.slice(0, 200), rascunho: i.rascunho, pdf: Bytes.fromUint8Array(i.pdf), resumo: i.resumo });
        andamento(k + 1, itens.length);
      }
      await updateDoc(ref, { status: 'disparar', disparadoPor: q.nome, disparadoPorUid: q.uid, pedidoEm: new Date().toISOString() });
      return ref.id;
    },
    acompanhar(lote, chegou) {
      return onSnapshot(doc(db, 'lotesPgdas', lote), s => { chegou(s.exists() ? loteDoBanco(s.id, s.data()) : null); mudou(); }, () => chegou(null));
    },
    async excluir(lote) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await updateDoc(doc(db, 'lotesPgdas', lote), { status: 'cancelado', canceladoPor: q.nome, canceladoPorUid: q.uid, canceladoEm: new Date().toISOString() });
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
