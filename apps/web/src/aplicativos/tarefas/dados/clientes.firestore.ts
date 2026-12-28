// As marcas da etapa Clientes no banco do Contábil (Vitor, 06/10/2026): um documento por empresa e mês, ao lado das
// contas do Creditor (extrator/{empresa}/creditor/clientes-AAAA-MM), que é onde o nads já grava. Só a porta: a regra fica
// no core (clientes.docDoDocumento).
import { clientes as cl } from '@nads/core';
import { doc, setDoc as setDocBruto } from 'firebase/firestore';
import { bancoDoContabil, COLECAO_EXTRATOR, gravarInsistindo } from './bancoDoContabil.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;

const caminho = (slug: string, mes: string) => doc(bancoDoContabil(), COLECAO_EXTRATOR, slug, 'creditor', 'clientes-' + mes);

/** Ouve o mês da empresa (devolve o parar). */
export function ouvirMarcasNoBanco(slug: string, mes: string, chegou: (d: cl.DocClientes) => void, falhou: (m: string) => void): () => void {
  return ouvirInsistindo(caminho(slug, mes), s => chegou(cl.docDoDocumento(s.exists() ? s.data() : null)), e => falhou((e as Error)?.message || String(e)));
}

export function gravarMarcasNoBanco(slug: string, mes: string, d: cl.DocClientes): Promise<void> {
  return gravarInsistindo(() => setDoc(caminho(slug, mes), { ...d, atualizadoEm: new Date().toISOString() }), 'marcas|' + slug + '|' + mes);
}
