// O anexo das notificações no Drive (10/12/2026, a novidade 'anexo-no-drive'; Vitor: "notificacoes que possuem anexo, sao
// armazenadas no drive e a cada 30 dias, e excluida"; "fica so o texto"). O navegador não fala com o Drive:
//   - mandar: o mesmo envio do Claudio Secretario (enviosSecretario + partes), com anexoDe { colecao, id }; o robô da nuvem
//     (robo/anexos-de-notificacao.js) grava em "Anexos do nads/AAAA-MM", apaga os pedaços e responde o fileId no documento
//     da notificação (anexo.fileId no comunicado, imagemFileId na dúvida);
//   - ler: o pedido 'ler' do aberturasDrive (o robô só aceita arquivo da pasta dos anexos, pelo registro anexosDoNads);
//   - 30 dias depois, o robô manda o arquivo para a lixeira do Drive e marca a remoção: a tela mostra só o texto.
import { entregas as e } from '@nads/core';
import { addDoc as addDocBruto, Bytes, collection, doc, getDoc, onSnapshot, setDoc as setDocBruto, updateDoc as updateDocBruto, type Firestore } from 'firebase/firestore';
import { guardar, guardarPedido } from '../../../comum/modoDesenvolvedor';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;
const addDoc = guardarPedido(addDocBruto) as typeof addDocBruto;

export interface QuemManda { uid: string; nome: string }

/** Sobe o arquivo em pedaços e passa para o robô; não espera o Drive (o robô responde no documento da notificação). */
export async function mandarAnexoAoDrive(db: Firestore, quem: QuemManda, nome: string, bytes: Uint8Array, anexoDe: e.AnexoDe): Promise<void> {
  const partes = e.partesDoArquivo(bytes);
  const ref = doc(collection(db, 'enviosSecretario'));
  const agora = new Date();
  await setDoc(ref, {
    status: 'enviando', nome: e.nomeParaEnviar(nome), tamanho: bytes.length, partes: partes.length,
    competencia: e.competenciaDe(agora), cliente: '', codigo: '',
    criadoEm: agora.toISOString(), criadoPor: quem.nome, criadoPorUid: quem.uid,
    anexoDe: { colecao: anexoDe.colecao, id: anexoDe.id, ...(anexoDe.anexo ? { anexo: anexoDe.anexo } : {}) },
  });
  for (let i = 0; i < partes.length; i++) await setDoc(doc(ref, 'partes', String(i)), { dados: Bytes.fromUint8Array(partes[i]) });
  await updateDoc(ref, { status: 'pendente' });
}

/** Lê o arquivo do Drive pelo robô (o modo 'ler': o conteúdo volta pelo banco, em pedaços). */
export async function lerAnexoDoDrive(db: Firestore, quem: QuemManda, fileId: string, nome: string): Promise<Uint8Array> {
  const ref = await addDoc(collection(db, 'aberturasDrive'), { status: 'pendente', fileId, nome, modo: 'ler', criadoEm: new Date().toISOString(), criadoPor: quem.nome, criadoPorUid: quem.uid });
  const partes = await new Promise<number>((ok, falha) => {
    const fim = setTimeout(() => { parar(); falha(new Error('o robô não respondeu a tempo. Confira se ele está online e tente de novo')); }, 120000);
    const parar = onSnapshot(ref, s => {
      const p = s.data() || {};
      if (p.status === 'erro') { clearTimeout(fim); parar(); falha(new Error(String(p.erro || 'erro do robô'))); }
      if (p.status === 'pronto') { clearTimeout(fim); parar(); if (p.partes) ok(Number(p.partes)); else falha(new Error('o robô não entregou o arquivo')); }
    }, err => { clearTimeout(fim); falha(err); });
  });
  const ps = await Promise.all(Array.from({ length: partes }, (_, i) => getDoc(doc(ref, 'partes', String(i)))));
  const bin = atob(ps.map(x => String((x.data() || {}).dados || '')).join(''));
  const bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return bytes;
}

/** O print (data URL) em bytes, para ir ao Drive como .jpg. */
export function bytesDoDataUrl(dataUrl: string): { bytes: Uint8Array; tipo: string } {
  const [cabeca, corpo = ''] = dataUrl.split(',');
  const tipo = /data:([^;]+)/.exec(cabeca)?.[1] || 'image/jpeg';
  const bin = atob(corpo);
  const bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return { bytes, tipo };
}

/** Os bytes de volta em data URL (o print lido do Drive, na tela). */
export function dataUrlDosBytes(bytes: Uint8Array, tipo = 'image/jpeg'): string {
  let bin = '';
  for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return 'data:' + tipo + ';base64,' + btoa(bin);
}
