// O lote de boletos no banco do Entregas (10/11/2026), nas regras de lá (só quem pode no Financeiro; o disparo, só o Diretor):
//   - financeiroBoletos/{id}: { competencia, arquivo, contratoId, achadoPor, linha, valor, vencimento, destinatarios, fora?, tamanho,
//     partes, criadoEm, criadoPor, criadoPorUid, atualizadoEm?, atualizadoPor?, envio?: { status, para, em, por, porUid, erro? } };
//     a tela cria, revisa (cliente, destinatários, fora), exclui o que não saiu e pede o disparo (envio.status = 'fila'); o robô manda e grava o resto;
//   - financeiroBoletos/{id}/partes/{n}: { dados: Bytes }, o PDF em pedaços (como o lotesDp).
import { Bytes, collection, doc, getDoc, getDocs, onSnapshot, query, setDoc as setDocBruto, updateDoc as updateDocBruto, where, writeBatch as writeBatchBruto, type CollectionReference, type DocumentReference, type WriteBatch } from 'firebase/firestore';
import { entregas as e, financeiro } from '@nads/core';
import { guardar, guardarLote, guardarPedido } from '../../../comum/modoDesenvolvedor';
import type { ListaAoVivo } from './agentes';
import type { RepoBoletos, WhatsappDosBoletos } from './boletos';
import { bancoDoEntregas } from './entregas.firestore';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;
const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;
/** quantos boletos vão para a fila em cada gravação do disparo */
const POR_LOTE = 50;
/** quantos boletos sobem em cada gravação (os pedaços vão logo depois: poucos por vez, para nenhum ficar muito tempo sem o PDF) */
const POR_SUBIDA = 5;
/** quantos boletos saem em cada gravação: a regra dos pedaços lê cada boleto, e um lote só pode ler 20 documentos */
const POR_EXCLUSAO = 10;
/** os boletos novos num lote, com a trava do addDoc: conta 1 na coleção e, no modo desenvolvedor, é recusado */
const criarVarios = guardarPedido((_onde: CollectionReference, lote: WriteBatch) => lote.commit());
const mensagemDe = (err: unknown) => (err instanceof Error ? err.message : String(err));
const texto = (v: unknown) => (v == null ? '' : String(v));
const textos = (v: unknown) => (Array.isArray(v) ? v.map(texto).filter(Boolean) : []);
const STATUS: financeiro.StatusDoEnvio[] = ['fila', 'enviando', 'enviado', 'erro'];

function envioDoBanco(v: unknown): financeiro.EnvioDoBoleto | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Record<string, unknown>;
  if (!STATUS.includes(d.status as financeiro.StatusDoEnvio)) return undefined;
  const via = financeiro.VIAS_DO_BOLETO.find(v => v === d.via);
  const w = d.whatsapp && typeof d.whatsapp === 'object' ? (d.whatsapp as Record<string, unknown>) : null;
  return {
    status: d.status as financeiro.StatusDoEnvio, para: textos(d.para), em: texto(d.em), por: texto(d.por), ...(d.erro ? { erro: texto(d.erro) } : {}),
    ...(via ? { via } : {}),
    ...(w ? { whatsapp: { ...(w.para ? { para: texto(w.para) } : {}), ...(w.teste === true ? { teste: true } : {}), ...(w.semEnvio ? { semEnvio: texto(w.semEnvio) } : {}) } } : {}),
  };
}

export function boletoDoBanco(id: string, d: Record<string, unknown>): financeiro.BoletoDoLote {
  const achadoPor = ['documento', 'nome', 'mao'].includes(texto(d.achadoPor)) ? (d.achadoPor as financeiro.BoletoDoLote['achadoPor']) : '';
  return {
    id, competencia: texto(d.competencia), arquivo: texto(d.arquivo), contratoId: texto(d.contratoId), achadoPor, linha: texto(d.linha).replace(/\D/g, ''),
    valor: typeof d.valor === 'number' && Number.isFinite(d.valor) ? d.valor : null, vencimento: /^\d{4}-\d{2}-\d{2}$/.test(texto(d.vencimento)) ? texto(d.vencimento) : null,
    destinatarios: textos(d.destinatarios), ...(d.fora === true ? { fora: true } : {}), envio: envioDoBanco(d.envio),
  };
}

const erroDe = (err: Error) => (/permission|insufficient/i.test(err.message) ? 'Só quem tem acesso ao Financeiro vê os boletos.' : err.message);

export function criarBoletosFirestore(quem: () => e.Quem | null, emails: RepoBoletos['emailsDoContrato'], whatsappDe: RepoBoletos['whatsappDoContrato']): RepoBoletos {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const porCompetencia = new Map<string, ListaAoVivo<financeiro.BoletoDoLote>>();
  // a chave boletos de config/whatsapp (Central dos robôs › Ajustes › WhatsApp): desligada, o robô não manda pelo WhatsApp
  let ouvindoWhatsapp = false;
  let whatsapp: WhatsappDosBoletos = { carregado: false, ligado: false, liberado: false };
  const quemE = () => { const q = quem(); if (!q) throw new Error('Sem login.'); return q; };

  /** o boleto pelo estado de agora (a lista ao vivo), não pelo do clique */
  const naFila = (b: financeiro.BoletoDoLote) => {
    const agora = porCompetencia.get(b.competencia)?.lista.find(x => x.id === b.id) ?? b;
    return agora.envio?.status === 'fila' || agora.envio?.status === 'enviando';
  };
  /** apaga os boletos e os PDFs numa gravação só: ou sai tudo, ou nada (o boleto nunca fica sem o PDF) */
  async function apagar(ids: readonly string[]) {
    const pedacos = await Promise.all(ids.map(id => getDocs(collection(db, 'financeiroBoletos', id, 'partes'))));
    const lote = writeBatch(db);
    for (const s of pedacos) for (const p of s.docs) lote.delete(p.ref);
    for (const id of ids) lote.delete(doc(db, 'financeiroBoletos', id));
    await lote.commit();
  }

  return {
    exemplos: false,
    boletos(competencia) {
      let l = porCompetencia.get(competencia);
      if (!l) {
        l = { carregada: false, lista: [], erro: '' };
        porCompetencia.set(competencia, l);
        // só igualdade (sem orderBy, que pediria um índice): a ordem é feita na tela
        onSnapshot(query(collection(db, 'financeiroBoletos'), where('competencia', '==', competencia)), s => {
          porCompetencia.set(competencia, { carregada: true, lista: s.docs.map(x => boletoDoBanco(x.id, x.data())), erro: '' });
          mudou();
        }, err => { porCompetencia.set(competencia, { carregada: true, lista: [], erro: erroDe(err) }); mudou(); });
      }
      return l;
    },
    emailsDoContrato: emails,
    whatsappDoContrato: whatsappDe,
    async adicionar(novos, andamento) {
      const q = quemE();
      const onde = collection(db, 'financeiroBoletos');
      let feitos = 0;
      // em lotes: um addDoc por boleto, passando de 60 em 1 min, o disjuntor de gravação parava a subida no meio
      for (let i = 0; i < novos.length; i += POR_SUBIDA) {
        const lote = writeBatchBruto(db);
        const subindo: { ref: DocumentReference; partes: Uint8Array[] }[] = [];
        for (const { bytes, ...n } of novos.slice(i, i + POR_SUBIDA)) {
          const partes = e.partesDoArquivo(bytes);
          const ref = doc(onde);
          lote.set(ref, {
            competencia: n.competencia, arquivo: e.nomeParaEnviar(n.arquivo), contratoId: n.contratoId, achadoPor: n.achadoPor, linha: n.linha,
            valor: n.valor, vencimento: n.vencimento, destinatarios: n.destinatarios.slice(0, 10), tamanho: bytes.length, partes: partes.length,
            criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid,
          });
          subindo.push({ ref, partes });
        }
        await criarVarios(onde, lote);
        // os pedaços depois do lote: a regra deles olha o boleto, que já precisa existir
        let prontos = 0;
        try {
          for (const { ref, partes } of subindo) {
            for (let p = 0; p < partes.length; p++) await setDoc(doc(ref, 'partes', String(p)), { dados: Bytes.fromUint8Array(partes[p]) });
            prontos++;
            andamento?.(++feitos, novos.length);
          }
        } catch (err) {
          // os que ficaram sem o PDF inteiro saem: não podem parecer prontos para disparar
          const incompletos = subindo.slice(prontos);
          try { await apagar(incompletos.map(x => x.ref.id)); } catch {
            throw new Error(`${incompletos.length} ${incompletos.length === 1 ? 'ficou' : 'ficaram'} na lista sem o PDF: exclua. ` + mensagemDe(err), { cause: err });
          }
          throw err;
        }
      }
    },
    async alterar(id, mudar) {
      const q = quemE();
      const campos: Record<string, unknown> = { ...mudar, atualizadoEm: new Date().toISOString(), atualizadoPor: q.nome };
      if (mudar.destinatarios) campos.destinatarios = mudar.destinatarios.slice(0, 10);
      await updateDoc(doc(db, 'financeiroBoletos', id), campos);
    },
    async excluir(id) {
      quemE();
      await apagar([id]);
    },
    async excluirVarios(lista) {
      quemE();
      // o que entrou na fila nesse meio-tempo fica: a regra recusaria o lote inteiro por causa dele
      const vao = lista.filter(b => !naFila(b));
      let feitos = 0, erro = '';
      for (let i = 0; i < vao.length; i += POR_EXCLUSAO) {
        const ids = vao.slice(i, i + POR_EXCLUSAO).map(b => b.id);
        try { await apagar(ids); feitos += ids.length; } catch (err) {
          erro ||= mensagemDe(err);
          // com o disjuntor desarmado os outros também seriam recusados (e cada um esperaria à toa)
          if (err instanceof Error && err.name === 'DisjuntorDeGravacao') break;
        }
      }
      return { feitos, erro };
    },
    async disparar(lista, via) {
      const q = quemE();
      const em = new Date().toISOString();
      // em lotes: um updateDoc por boleto demorava e, passando de 60 em 1 min, o disjuntor de gravação parava o disparo no meio.
      // O lote é tudo ou nada, e a regra recusa o que já está na fila ou saindo: esses ficam de fora, pelo estado de agora
      const vao = lista.filter(b => !naFila(b));
      for (let i = 0; i < vao.length; i += POR_LOTE) {
        const lote = writeBatch(db);
        for (const b of vao.slice(i, i + POR_LOTE)) lote.update(doc(db, 'financeiroBoletos', b.id), { envio: { status: 'fila', para: b.destinatarios, em, por: q.nome, porUid: q.uid, via } });
        try { await lote.commit(); } catch (err) {
          if (!i) throw err;
          throw new Error(`${i} de ${vao.length} já foram para a fila; os outros, não. ` + mensagemDe(err), { cause: err });
        }
      }
    },
    whatsappLigado() {
      if (!ouvindoWhatsapp) {
        ouvindoWhatsapp = true;
        onSnapshot(doc(db, 'config', 'whatsapp'), s => { const d = s.data() || {}; whatsapp = { carregado: true, ligado: d.boletos === true, liberado: d.liberado === true }; mudou(); },
          () => { whatsapp = { carregado: true, ligado: false, liberado: false }; mudou(); });
      }
      return whatsapp;
    },
    async pdfInteiro(id) {
      const [b, s] = await Promise.all([getDoc(doc(db, 'financeiroBoletos', id)), getDocs(collection(db, 'financeiroBoletos', id, 'partes'))]);
      return s.size > 0 && s.size >= Number(b.data()?.partes ?? 1);
    },
    async pdf(id) {
      const s = await getDocs(collection(db, 'financeiroBoletos', id, 'partes'));
      if (s.empty) return null;
      const partes = s.docs.sort((a, b) => Number(a.id) - Number(b.id)).map(x => (x.data().dados as Bytes).toUint8Array());
      const tudo = new Uint8Array(partes.reduce((t, p) => t + p.length, 0));
      let i = 0;
      for (const p of partes) { tudo.set(p, i); i += p.length; }
      return tudo;
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
