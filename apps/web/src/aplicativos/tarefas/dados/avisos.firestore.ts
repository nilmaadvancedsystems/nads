// O mural de avisos no banco do Entregas (coleção nadsAvisos; regra em firestore.rules): toda a equipe no nads lê; só o
// admin e o diretor criam, fixam e apagam. Sem a regra no ar, o banco recusa: o mural fica vazio e publicar avisa o erro.
import { arrayUnion, Bytes, collection, deleteDoc as deleteDocBruto, doc, getDoc, limit, orderBy, query, setDoc as setDocBruto, updateDoc as updateDocBruto, where, type QuerySnapshot } from 'firebase/firestore';
import { entregas, tarefas as t } from '@nads/core';
import { bytesDoAnexo } from './encolherAnexo';
import { anexoDe, idNovo } from './tarefasDelegadas';
import { bancoDoEntregas, contaDoEntregas } from './entregas.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import type { RepoAvisos } from './avisos';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { novidadeLigada } from '../../../comum/novidades';
import { lerAnexoDoDrive, mandarAnexoAoDrive } from './anexoNoDrive.firestore';

// a trava do modo desenvolvedor: com o modo ligado, nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;
const deleteDoc = guardar(deleteDocBruto) as typeof deleteDocBruto;

const texto = (v: unknown) => (v == null ? '' : String(v));
// o comunicado do Início novo (13/11/2026): o tipo, o título, o link e o dia da reunião só entram quando o documento tem
const avisosDe = (s: QuerySnapshot): t.AvisoDoEscritorio[] => s.docs.map(d => {
  const x = d.data();
  return {
    id: d.id, texto: texto(x.texto), por: texto(x.por), em: texto(x.em), fixado: x.fixado === true,
    ...(t.ehTipoDeComunicado(x.tipo) ? { tipo: x.tipo } : {}),
    ...(x.titulo ? { titulo: texto(x.titulo) } : {}),
    ...(x.link && t.linkValido(texto(x.link)) ? { link: texto(x.link) } : {}),
    ...(x.quando ? { quando: texto(x.quando) } : {}),
    // quem escreveu, o pedido de confirmação, os Recebidos e para quem é (13/11/2026)
    ...(x.porUid ? { porUid: texto(x.porUid) } : {}),
    ...(x.pedeConfirmacao === true ? { pedeConfirmacao: true } : {}),
    ...(Array.isArray(x.recebidos) ? { recebidos: (x.recebidos as Record<string, unknown>[]).map(r => ({ uid: texto(r.uid), nome: texto(r.nome), em: texto(r.em) })).filter(r => r.uid) } : {}),
    ...(destino(x.para) ? { para: destino(x.para)! } : {}),
    // o jeito do aviso e o PDF da norma (13/11/2026)
    ...(t.ehJeitoDoAviso(x.jeito) ? { jeito: x.jeito } : {}),
    // até quando fica (10/12/2026)
    // sem o modelo gravado (a regra antiga), a corujinha sai pelo título do aviso pronto
    ...(modeloLido(x) ? { modelo: modeloLido(x) } : {}),
    ...(typeof x.ate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.ate) ? { ate: x.ate } : {}),
    ...(x.anexo && (x.anexo as Record<string, unknown>).id ? { anexo: anexoLido(x.anexo as Record<string, unknown>) } : {}),
  };
});

const modeloLido = (x: Record<string, unknown>): t.ModeloDeAviso | undefined =>
  t.ehModeloDeAviso(x.modelo) ? x.modelo : x.tipo ? undefined : t.modeloPeloTitulo(x.titulo);

const anexoLido = (a: Record<string, unknown>) => ({ id: texto(a.id), nome: texto(a.nome), extensao: texto(a.extensao), tamanho: Number(a.tamanho) || 0, em: texto(a.em), por: texto(a.por), partes: Number(a.partes) || 0, ...(a.gzip === true ? { gzip: true as const } : {}),
  // o PDF no Drive (10/12/2026): o fileId que o robô respondeu e quando ele apagou (30 dias)
  ...(a.noDrive === true ? { noDrive: true as const } : {}), ...(a.fileId ? { fileId: texto(a.fileId) } : {}), ...(a.removidoEm ? { removidoEm: texto(a.removidoEm) } : {}) });

/** o destino lido do banco (um formato que não conhece fica para todos) */
function destino(v: unknown): t.DestinoDoAviso | null {
  const p = v as Record<string, unknown> | undefined;
  if (p?.tipo === 'setor' && Array.isArray(p.setores)) return { tipo: 'setor', setores: p.setores.map(texto) };
  if (p?.tipo === 'pessoas' && Array.isArray(p.pessoas)) return { tipo: 'pessoas', pessoas: (p.pessoas as Record<string, unknown>[]).map(x => ({ uid: texto(x.uid), nome: texto(x.nome) })) };
  return null;
}

export function criarAvisosFirestore(): RepoAvisos {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let estado: { carregados: boolean; avisos: t.AvisoDoEscritorio[] } | null = null;
  return {
    exemplos: false,
    lista() {
      if (!estado) {
        estado = { carregados: false, avisos: [] };
        // os 50 mais novos e, à parte, os fixados (30/10/2026: o fixado antigo saía dos 50 e sumia do mural); só igualdade
        // nos fixados, sem orderBy, que pediria um índice. O mural abre quando as duas leituras chegam (ou falham).
        const lidas: { recentes: t.AvisoDoEscritorio[] | null; fixados: t.AvisoDoEscritorio[] | null } = { recentes: null, fixados: null };
        const juntar = () => {
          estado = { carregados: lidas.recentes != null && lidas.fixados != null, avisos: t.juntarAvisos(lidas.recentes || [], lidas.fixados || []) };
          mudou();
        };
        const falhou = (qual: 'recentes' | 'fixados') => (e: unknown) => {
          console.warn('O mural de avisos não abriu:', e instanceof Error ? e.message : e);
          lidas[qual] = [];
          juntar();
        };
        // negada, tenta de novo (ouvirInsistindo.firestore.ts): o login recém-liberado ainda não chegou ao banco
        ouvirInsistindo(query(collection(db, 'nadsAvisos'), orderBy('em', 'desc'), limit(50)), s => { lidas.recentes = avisosDe(s); juntar(); }, falhou('recentes'));
        ouvirInsistindo(query(collection(db, 'nadsAvisos'), where('fixado', '==', true)), s => { lidas.fixados = avisosDe(s); juntar(); }, falhou('fixados'));
      }
      return estado;
    },
    // os campos do comunicado (extras) só passam no banco quando a regra do nadsAvisos aceitar (ainda não publicada: 13/11/2026)
    // o PDF da norma vai em pedaços em nadsAvisos/{id}/partes/{arquivo}-{n} (como os arquivos das reuniões), antes do aviso
    async publicar(textoDoAviso, por, extras, porUid, pdf) {
      const problema = extras ? t.problemaDoComunicado(textoDoAviso, { ...extras, comPdf: !!pdf }) : t.problemaDoAviso(textoDoAviso);
      if (problema) throw new Error(problema);
      const ref = doc(collection(db, 'nadsAvisos'));
      const em = new Date().toISOString();
      let anexo: ReturnType<typeof anexoDe> | null = null;
      // o PDF no Drive, não no banco (a novidade 'anexo-no-drive', 10/12/2026): o aviso leva só o nome e o tamanho; o robô
      // grava em "Anexos do nads" e responde o fileId no anexo; 30 dias depois apaga e marca removidoEm
      const noDrive = !!pdf && !!porUid && novidadeLigada('anexo-no-drive');
      if (pdf && noDrive) {
        const { partes: _semPartes, gzip: _semGzip, ...resto } = anexoDe(pdf, { id: idNovo(), em, por, partes: 0 });
        void _semPartes; void _semGzip;
        anexo = { ...resto, noDrive: true } as ReturnType<typeof anexoDe>;
      } else if (pdf) {
        const arquivoId = idNovo();
        const pedacos = entregas.partesDoArquivo(pdf.bytes);
        for (let n = 0; n < pedacos.length; n++) await setDoc(doc(db, 'nadsAvisos', ref.id, 'partes', arquivoId + '-' + n), { dados: Bytes.fromUint8Array(pedacos[n]) });
        anexo = anexoDe(pdf, { id: arquivoId, em, por, partes: pedacos.length });
      }
      const campos = extras ? t.camposDoComunicado(extras) : {};
      const base = { texto: t.limparAviso(textoDoAviso), por, em, fixado: false, ...(porUid ? { porUid } : {}), ...(anexo ? { anexo } : {}) };
      try {
        await setDoc(ref, { ...base, ...campos });
      } catch (e) {
        // a regra no ar pode ainda não conhecer o modelo e o "fica até" (10/12/2026): o banco recusa o aviso inteiro. Sem o modelo,
        // o aviso entra e a corujinha sai pelo título; a data não dá para largar calado, o aviso ficaria para sempre
        const negado = (e as { code?: string }).code === 'permission-denied';
        if (!negado || (!campos.modelo && !campos.ate)) throw e;
        const { modelo: _semModelo, ...semModelo } = campos;
        void _semModelo;
        // primeiro só sem o modelo, com a data (11/12/2026: o modelo novo recusado dizia que a culpa era do "Fica até")
        try {
          if (!campos.modelo) throw e;
          await setDoc(ref, { ...base, ...semModelo });
        } catch (e2) {
          if (campos.ate && (e2 as { code?: string }).code === 'permission-denied') throw new Error('O banco ainda não aceita o "Fica até": falta publicar a regra. Tire a data e publique de novo.', { cause: e2 });
          throw e2;
        }
      }
      if (pdf && noDrive && porUid) await mandarAnexoAoDrive(db, { uid: porUid, nome: por }, pdf.nome, await bytesDoAnexo(pdf.bytes, pdf.gzip), { colecao: 'nadsAvisos', id: ref.id });
      return ref.id;
    },
    async fixar(id, fixado) { await updateDoc(doc(db, 'nadsAvisos', id), { fixado }); },
    async marcarRecebido(id, quem) { await updateDoc(doc(db, 'nadsAvisos', id), { recebidos: arrayUnion({ uid: quem.uid, nome: quem.nome, em: new Date().toISOString() }) }); },
    async apagar(id) { await deleteDoc(doc(db, 'nadsAvisos', id)); },
    async editar(id, titulo, texto) { await updateDoc(doc(db, 'nadsAvisos', id), { titulo: titulo.trim(), texto: t.limparAviso(texto) }); },
    async baixar(id) {
      const a = (estado?.avisos || []).find(x => x.id === id)?.anexo;
      if (!a) return null;
      // o PDF no Drive: lido pelo robô; removido (30 dias) ou ainda a caminho, avisa
      if (a.noDrive) {
        if (a.removidoEm) throw new Error(entregas.ANEXO_REMOVIDO + '.');
        if (!a.fileId) throw new Error('O PDF ainda está indo para o Drive. Tente de novo em instantes.');
        const q = contaDoEntregas();
        if (!q) throw new Error('Entre com a conta do Entregas.');
        return lerAnexoDoDrive(db, { uid: q.uid, nome: q.email }, a.fileId, a.nome);
      }
      const docs = await Promise.all(Array.from({ length: a.partes }, (_, n) => getDoc(doc(db, 'nadsAvisos', id, 'partes', a.id + '-' + n))));
      if (docs.some(x => !x.exists())) return null;
      const pedacos = docs.map(x => (x.data()?.dados as Bytes).toUint8Array());
      const bytes = new Uint8Array(pedacos.reduce((s, p) => s + p.length, 0));
      let k = 0;
      for (const p of pedacos) { bytes.set(p, k); k += p.length; }
      return bytesDoAnexo(bytes, a.gzip);
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
