// O registro de alterações no banco (22/11/2026, ficha E20): as últimas 300 linhas da auditoria, uma leitura ao abrir.
import { usuarios as u } from '@nads/core';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { bancoDoEntregas } from '../../tarefas/dados/entregas.firestore';
import { soOGuardado } from '../../tarefas/dados/ouvirSemDadoVelho.firestore';
import type { RepoDoRegistro } from './registro';

const consulta = () => query(collection(bancoDoEntregas(), 'auditoria'), orderBy('quando', 'desc'), limit(300));
const linhas = (s: { docs: readonly { id: string; data(): Record<string, unknown> }[] }) => s.docs.map(d => u.linhaDaAuditoria(d.id, d.data())).filter((x): x is u.LinhaDaAuditoria => !!x);

export function criarRegistroFirestore(): RepoDoRegistro {
  return {
    async guardadas() { const s = await soOGuardado(consulta()); return s ? linhas(s) : []; },
    async ultimas() {
      try {
        return linhas(await getDocs(consulta()));
      } catch (e) {
        throw new Error(/permission/i.test(String((e as { code?: string }).code ?? e)) ? 'O banco não deixou ler o registro (só o admin e os diretores leem).' : 'Não deu para ler o registro agora. Tente de novo.', { cause: e });
      }
    },
  };
}
