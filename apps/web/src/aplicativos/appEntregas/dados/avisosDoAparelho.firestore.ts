// O código deste celular para os avisos (01/12/2026, o app do Entregas): fica em usuarios/{uid}.fcmTokens, onde o robô de
// avisos (robo/avisos-push.js) procura a quem mandar "parada nova na rota" e "tarefa nova". A regra do banco já deixa a
// própria pessoa mexer nesse campo (o token de notificação está entre as preferências dela). Uma leitura e, só se mudou,
// uma gravação: o mesmo celular abrindo o app todo dia não grava nada.
import { entregas } from '@nads/core';
import { arrayRemove, doc, getDoc, updateDoc as updateDocBruto } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas, contaDoEntregas } from '../../tarefas/dados/entregas.firestore';

const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;

/** Guarda o código do aparelho na conta de quem entrou. Devolve true se gravou. */
export async function guardarCodigoDoAparelho(token: string): Promise<boolean> {
  const conta = contaDoEntregas();
  if (!conta) return false;
  const ref = doc(bancoDoEntregas(), 'usuarios', conta.uid);
  const atual = await getDoc(ref);
  const novos = entregas.tokensComOAparelho(atual.get('fcmTokens') as unknown[] | undefined, token);
  if (!novos) return false;
  await updateDoc(ref, { fcmTokens: novos });
  return true;
}

/** Quanto o sair espera a remoção: sem internet, a gravação do banco não responde. */
export const ESPERA_AO_SAIR_MS = 4000;

/**
 * Tira o código deste celular da conta, antes de sair (depois, a regra do banco não deixa): sem isso, o celular continuava
 * recebendo os avisos de quem saiu. Nunca impede o sair: com erro ou demora, segue.
 */
export async function tirarCodigoDoAparelho(token: string): Promise<void> {
  try {
    const conta = contaDoEntregas();
    if (!conta || !token) return;
    const tirar = updateDoc(doc(bancoDoEntregas(), 'usuarios', conta.uid), { fcmTokens: arrayRemove(token) });
    await Promise.race([tirar, new Promise<void>(r => setTimeout(r, ESPERA_AO_SAIR_MS))]);
  } catch { /* não deu para tirar: sai do mesmo jeito */ }
}
