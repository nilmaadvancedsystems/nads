// Onde moram os dados do Contábil (a Conferência, o Extrator, o Creditor, o Lançatudo e os históricos): o banco do Entregas,
// com o login da equipe. Até 25/12/2026 ficavam num banco separado, o conferencia-nilma, que não tinha login.
//   conferencia/{slug(nome)}          → a empresa da Conferência (no banco antigo, `empresas`: aqui esse nome já é do Entregas)
//   conferencia/{slug(nome)}/notas    → as listas grandes, em pedaços
//   extrator/{slug(nome)}             → a empresa do Extrator, com arquivos/, creditor/, lancatudo/ e contabil/
// Com o login, o banco pode negar por um instante (o login chegando, a liberação do computador, o token vencido depois de o PC
// dormir): a leitura insiste (ouvirInsistindo) e a gravação também (gravarInsistindo), como nas Tarefas.
import type { Firestore } from 'firebase/firestore';
import { bancoDoEntregas, renovarLogin } from './entregas.firestore';

export const COLECAO_CONFERENCIA = 'conferencia';
export const COLECAO_EXTRATOR = 'extrator';

export function bancoDoContabil(): Firestore {
  return bancoDoEntregas();
}

const ESPERAS = [1000, 2000, 4000, 8000];
const negada = (e: unknown) => /permission|insufficient|unauthenticated/i.test(e instanceof Error ? e.message : String(e));

const ultimaDaChave = new Map<string, number>();
let contador = 0;

/**
 * Grava; negada, renova o login e tenta de novo (1, 2, 4 e 8 s). `gravar` monta a gravação a cada vez (um lote não se reenvia).
 * `chave`: a gravação que troca o documento inteiro diz qual é; se outra mais nova do mesmo documento já saiu, a velha negada
 * não tenta de novo (senão ela passaria por cima da nova).
 */
export async function gravarInsistindo(gravar: () => Promise<unknown>, chave = ''): Promise<void> {
  const eu = ++contador;
  if (chave) ultimaDaChave.set(chave, eu);
  for (let tentativa = 0; ; tentativa++) {
    try { await gravar(); return; } catch (e) {
      if (!negada(e) || tentativa >= ESPERAS.length) throw e;
      await new Promise(r => setTimeout(r, ESPERAS[tentativa]));
      await renovarLogin();
      if (chave && ultimaDaChave.get(chave) !== eu) return;
    }
  }
}
