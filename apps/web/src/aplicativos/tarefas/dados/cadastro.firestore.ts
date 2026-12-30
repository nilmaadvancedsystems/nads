// O Cadastro da Tarefas no banco do Entregas (projeto entregas-2e5e2, com o login de lá; 30/09/2026), coleção
// `cadastro` (regra própria no firestore.rules do Entregas: quem é da equipe lê e grava; só admin apaga).
//   cadastro/{slug(nome)}              → { nome, codigo, bancos?, contasPadrao?, historico, atualizadoEm }
//   cadastro/{slug(nome)}/plano/atual  → { contas, origem, arquivo?, importadoEm, por? }
// O Extrator e o Creditor (no Extratudo) leem daqui. A lógica (só a empresa aberta, nada gravado antes de ela
// chegar) está no core (empresas.cadastro.criarRepoCadastro); aqui é só a porta.
// Lê também, sem gravar, quando a pessoa pede o plano "do balancete": o que a Conferência guardou
// (empresas/{slug}, ainda no banco da Conferência) e o de Clientes › Balancetes do Entregas (balancetes/{código}).
// E, só leitura, os bancos de cada cliente que o Entregas já sabe (clientes: bancos e contasBancarias, que o robô
// aprende pelo Drive e pelos extratos). E o interruptor dessa leitura do robô: config/indiceDrive.contas (só o
// admin grava, pela regra do Entregas; a gravação mexe só nesse campo).
import { entregas, formatos, type empresas } from '@nads/core';
import { Bytes, collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc as setDocBruto, where, writeBatch as writeBatchBruto } from 'firebase/firestore';
import { estamosAtualizando } from '@nads/ui';
import { criarCacheDaAtualizacao } from '../../../comum/cacheDaAtualizacao';
import { bancoDoEntregas, contaDoEntregas } from './entregas.firestore';
import { lerPeloEspelho, ouvirPeloEspelho } from './espelhos.firestore';
import { bancoDoContabil, COLECAO_CONFERENCIA } from './bancoDoContabil.firestore';
import { guardar, guardarLote } from '../../../comum/modoDesenvolvedor';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;

// a lista inteira de clientes volta do banco no máximo a cada 30 min nas recargas por versão nova (F5 sempre lê do banco)
const cacheDosClientes = criarCacheDaAtualizacao<Record<string, unknown>[]>('nads-clientes-entregas', 30 * 60 * 1000);

export function portaCadastroFirestore(): empresas.cadastro.PortaCadastro {
  const db = bancoDoEntregas();
  return {
    ouvirCadastro: (id, chegou, falhou) => onSnapshot(doc(db, 'cadastro', id), s => chegou(s.exists() ? s.data() : null), falhou),
    ouvirPlano: (id, chegou, falhou) => onSnapshot(doc(db, 'cadastro', id, 'plano', 'atual'), s => chegou(s.exists() ? s.data() : null), falhou),
    // pelo espelho (espelhos.firestore.ts, 12/11/2026): 1 leitura em vez dos ~230 do cadastro
    ouvirTodos: (chegou, falhou) => ouvirPeloEspelho(db, 'cadastro', docs => chegou(docs.map(d => ({ id: d.id, doc: d.data() }))), falhou),
    async gravarCampos(id, campos, apagar, plano) {
      const b = writeBatch(db);
      // só os campos que mudaram, cada um inteiro (mergeFields: o resto do documento fica como está no banco, até o que
      // esta versão não conhece; 30/10/2026: o set do documento inteiro deixava a aba antiga apagar o `fiscal`)
      const dados: Record<string, unknown> = { ...campos };
      for (const k of apagar) dados[k] = deleteField();
      b.set(doc(db, 'cadastro', id), dados, { mergeFields: Object.keys(dados) });
      if (plano) b.set(doc(db, 'cadastro', id, 'plano', 'atual'), plano);
      await b.commit();
    },
  };
}

/**
 * O CNPJ da empresa no Cadastro (o campo cnpj ou o que a Receita disse), só os números; '' se não tiver. Uma leitura só,
 * no clique do "Baixar para o SCI" (23/11/2026, docs/sci).
 */
export async function cnpjNoCadastro(nome: string): Promise<string> {
  const s = await getDoc(doc(bancoDoEntregas(), 'cadastro', formatos.slug(nome)));
  const d = s.exists() ? (s.data() as { cnpj?: unknown; receita?: { cnpj?: unknown } }) : null;
  return formatos.limparDocumento(d?.cnpj || d?.receita?.cnpj);
}

// ---------- o CCMEI do MEI (Vitor, 01/12/2026: "ter um botão de upar o CCMEI, e deixar ele armazenado no banco") ----------
//   cadastro/{slug}/documentos/ccmei          → { arquivo, tamanho, partes, cnpj, enviadoEm, enviadoPor }
//   cadastro/{slug}/documentos/ccmei/partes/n → { dados } (o PDF em pedaços de 900 KB)
/** o CCMEI guardado (sem os bytes) */
export interface CcmeiNoBanco { arquivo: string; tamanho: number; cnpj: string; enviadoEm: string; enviadoPor: string }
export const LIMITE_DO_CCMEI = 5 * 1024 * 1024;

/** Grava o CCMEI da empresa: os pedaços primeiro, o documento só depois que tudo subiu (o de antes é trocado). */
export async function guardarCcmeiNoBanco(nome: string, a: { nome: string; bytes: Uint8Array }, cnpj: string, por: string): Promise<void> {
  if (a.bytes.length > LIMITE_DO_CCMEI) throw new Error('O CCMEI passa de 5 MB.');
  const db = bancoDoEntregas();
  const ref = doc(db, 'cadastro', formatos.slug(nome), 'documentos', 'ccmei');
  const partes = entregas.partesDoArquivo(a.bytes);
  for (let i = 0; i < partes.length; i++) await setDoc(doc(ref, 'partes', String(i)), { dados: Bytes.fromUint8Array(partes[i]) });
  await setDoc(ref, { arquivo: entregas.nomeParaEnviar(a.nome), tamanho: a.bytes.length, partes: partes.length, cnpj: formatos.limparDocumento(cnpj), enviadoEm: new Date().toISOString(), enviadoPor: por.slice(0, 100) });
}

/** O CCMEI da empresa (sem os bytes); null se não tiver. */
export async function ccmeiNoBanco(nome: string): Promise<CcmeiNoBanco | null> {
  const s = await getDoc(doc(bancoDoEntregas(), 'cadastro', formatos.slug(nome), 'documentos', 'ccmei'));
  if (!s.exists()) return null;
  const d = s.data();
  return { arquivo: String(d.arquivo || 'CCMEI.pdf'), tamanho: Number(d.tamanho) || 0, cnpj: String(d.cnpj || ''), enviadoEm: String(d.enviadoEm || ''), enviadoPor: String(d.enviadoPor || '') };
}

/** Os bytes do PDF do CCMEI, juntando os pedaços. */
export async function bytesDoCcmeiNoBanco(nome: string): Promise<Uint8Array> {
  const ref = doc(bancoDoEntregas(), 'cadastro', formatos.slug(nome), 'documentos', 'ccmei');
  const s = await getDocs(collection(ref, 'partes'));
  const pedacos = s.docs.sort((x, y) => Number(x.id) - Number(y.id)).map(x => (x.data().dados as Bytes).toUint8Array());
  if (!pedacos.length) throw new Error('O CCMEI não está mais no banco.');
  const todo = new Uint8Array(pedacos.reduce((t, p) => t + p.length, 0));
  let k = 0;
  for (const p of pedacos) { todo.set(p, k); k += p.length; }
  return todo;
}

/** O documento da empresa na Conferência (só leitura: de onde sai o plano "do balancete"). */
export async function conferenciaNoBanco(nome: string): Promise<Record<string, unknown> | null> {
  const s = await getDoc(doc(bancoDoContabil(), COLECAO_CONFERENCIA, formatos.slug(nome)));
  return s.exists() ? s.data() : null;
}

/** O balancete que o Entregas guardou em Clientes › Balancetes (balancetes/{código}; só leitura). */
export async function balanceteNoEntregas(codigo: number): Promise<Record<string, unknown> | null> {
  const s = await getDoc(doc(bancoDoEntregas(), 'balancetes', String(codigo)));
  return s.exists() ? s.data() : null;
}

/** Os clientes do Entregas (só leitura), para os bancos que o Entregas já sabe de cada um. */
export async function clientesNoEntregas(): Promise<Record<string, unknown>[]> {
  const uid = contaDoEntregas()?.uid || '';
  if (uid && estamosAtualizando()) {
    const guardados = cacheDosClientes.ler(uid);
    if (guardados) return guardados;
  }
  const docs = (await lerPeloEspelho(bancoDoEntregas(), 'clientes')).map(d => d.data());
  if (uid) cacheDosClientes.guardar(uid, docs);
  return docs;
}

/**
 * Liga ou desliga a empresa no Entregas (clientes/{id}.ativo, pelo código do ERP; 02/12/2026, o Desativar do Cadastro): os
 * robôs, a rota e as listas do Entregas respeitam o "ativo". Num lote só; devolve quantos clientes mudaram.
 */
export async function ativarNoEntregas(codigo: number, ativo: boolean): Promise<number> {
  const db = bancoDoEntregas();
  const docs = (await getDocs(query(collection(db, 'clientes'), where('codigoOrigem', '==', String(codigo))))).docs.filter(d => d.data().ativo !== ativo);
  if (!docs.length) return 0;
  const lote = guardarLote(writeBatchBruto(db));
  for (const d of docs) lote.update(d.ref, { ativo });
  await lote.commit();
  return docs.length;
}

/**
 * A razão social trocada no Cadastro vai para o nome do cliente no Entregas (clientes/{id}.nome, pelo código do ERP;
 * 30/12/2026: "quando atualiza as info do cadastro o entregas e o dp fica atrasado… razao social dela"): é o nome que o
 * Entregas mostra e que os robôs escrevem ao cliente. Devolve quantos clientes mudaram.
 */
export async function nomearNoEntregas(codigo: number, nome: string): Promise<number> {
  const novo = nome.trim();
  if (!novo) return 0;
  const db = bancoDoEntregas();
  const docs = (await getDocs(query(collection(db, 'clientes'), where('codigoOrigem', '==', String(codigo))))).docs.filter(d => d.data().nome !== novo);
  if (!docs.length) return 0;
  const lote = guardarLote(writeBatchBruto(db));
  for (const d of docs) lote.update(d.ref, { nome: novo });
  await lote.commit();
  return docs.length;
}

/** O robô lê a agência e a conta dos extratos? (config/indiceDrive.contas; sem o campo = ligado) */
export function ouvirLeituraDeContas(aoMudar: (ligado: boolean) => void, aoFalhar: (err: Error) => void): () => void {
  return onSnapshot(doc(bancoDoEntregas(), 'config', 'indiceDrive'), s => aoMudar((s.data() || {}).contas !== false), aoFalhar);
}

export async function gravarLeituraDeContas(ligado: boolean): Promise<void> {
  await setDoc(doc(bancoDoEntregas(), 'config', 'indiceDrive'), { contas: ligado }, { merge: true });
}
