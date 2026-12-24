// O catálogo inteiro: os tipos (abas de cima), as telas (menu lateral) e as peças, cada uma com o código dela
// (prefixo do tipo + a ordem dentro do tipo: BT-01, JN-12…). Peça nova entra no fim do tipo, para os códigos não mudarem.
import { PECAS_DO_ARQUIVADOR } from './arquivador';
import { JANELAS } from './janelas';
import { PECAS_BASE } from './pecas';
import { PECAS_DO_SITE_DA_CONTABILIDADE } from './siteContabilidade';
import { PECAS_DAS_TELAS_NOVAS } from './telasNovas';
import { TELAS, TIPOS } from './telas';
import type { Peca } from './tipos';

export { TELAS, TIPOS };

const contagem: Record<string, number> = {};
// As do site da contabilidade vão POR ÚLTIMO (23/12/2026: "coloca na parte de componentes do nads"): o código sai da ordem
// dentro do tipo, então lista nova só pode entrar depois de todas as outras, senão os códigos de antes mudariam.
export const PECAS: Peca[] = [...PECAS_BASE, ...JANELAS, ...PECAS_DO_ARQUIVADOR, ...PECAS_DAS_TELAS_NOVAS, ...PECAS_DO_SITE_DA_CONTABILIDADE].map(p => {
  const t = TIPOS.find(x => x.id === p.tipo);
  const n = (contagem[p.tipo] = (contagem[p.tipo] || 0) + 1);
  return { ...p, cod: (t ? t.prefixo : 'XX') + '-' + String(n).padStart(2, '0') };
}).filter(p => !p.removida?.sumir);
