// Os ajustes da Sona que o dono muda na tela e salva direto (29/12/2026: "faz uma interface para que eu possa configurar e mudar os
// usuarios... entre outras configuracoes que eu consigo fazer e salvar direto"): quem a Sona chama em cada caminho do número sem
// cadastro, e os dois tempos de quem espera o aceite. Fica em config/whatsappAjustes, que o robô ouve ao vivo. Sem escolha, vale o
// de sempre; a escolha de quem não abre a Sona ou saiu da equipe é ignorada (ela só chama quem consegue ver a conversa).
import { abreASona, type PessoaDaEquipe, type SetorQueResponde } from './whatsappParaAPessoa';
import { quemCuidaDoImposto, type Destino } from './whatsappImposto';

export const DOC_DOS_AJUSTES = 'whatsappAjustes';

export type CaminhoDaSona = 'das' | 'icms' | 'fgts' | 'inss' | 'ir' | 'mei' | 'outroImposto' | 'notas' | 'funcionarios' | 'balancete' | 'extratos' | 'empresa';

export interface Caminho {
  id: CaminhoDaSona;
  grupo: string;
  rotulo: string;
  /** 'direto' = ela já passa; 'escolha' = o cliente escolhe entre os nomes; 'uma' = sempre uma pessoa só (ela diz o nome) */
  como: 'direto' | 'escolha' | 'uma';
  setor: SetorQueResponde;
}

const IMPOSTOS = 'Guias e impostos';
const ASSUNTOS = 'Outros assuntos';
export const CAMINHOS_DA_SONA: readonly Caminho[] = [
  { id: 'das', grupo: IMPOSTOS, rotulo: 'DAS', como: 'direto', setor: 'fiscal' },
  { id: 'icms', grupo: IMPOSTOS, rotulo: 'ICMS', como: 'direto', setor: 'fiscal' },
  { id: 'fgts', grupo: IMPOSTOS, rotulo: 'FGTS', como: 'direto', setor: 'dp' },
  { id: 'inss', grupo: IMPOSTOS, rotulo: 'INSS', como: 'direto', setor: 'dp' },
  { id: 'ir', grupo: IMPOSTOS, rotulo: 'Imposto de Renda', como: 'direto', setor: 'fiscal' },
  { id: 'mei', grupo: IMPOSTOS, rotulo: 'Guias do MEI', como: 'direto', setor: 'fiscal' },
  { id: 'outroImposto', grupo: IMPOSTOS, rotulo: 'Outros impostos', como: 'direto', setor: 'fiscal' },
  { id: 'notas', grupo: ASSUNTOS, rotulo: 'Notas fiscais', como: 'escolha', setor: 'fiscal' },
  { id: 'funcionarios', grupo: ASSUNTOS, rotulo: 'Funcionários', como: 'escolha', setor: 'dp' },
  { id: 'balancete', grupo: ASSUNTOS, rotulo: 'Balancete, balanço e DRE', como: 'escolha', setor: 'contabil' },
  { id: 'extratos', grupo: ASSUNTOS, rotulo: 'Extratos e comprovantes', como: 'escolha', setor: 'contabil' },
  { id: 'empresa', grupo: ASSUNTOS, rotulo: 'Falar sobre minha empresa', como: 'uma', setor: 'fiscal' },
];

/** os minutos até ela chamar de novo e até perguntar se o cliente aguarda */
export const TEMPOS_PADRAO = { chamarDeNovoMin: 2, perguntarMin: 5 } as const;
export const LIMITE_DOS_TEMPOS = { chamarDeNovoMin: [1, 30], perguntarMin: [2, 60] } as const;

export interface AjustesDaSona {
  quem: Partial<Record<CaminhoDaSona, string[]>>;
  chamarDeNovoMin: number;
  perguntarMin: number;
}
export const SEM_AJUSTES: AjustesDaSona = { quem: {}, ...TEMPOS_PADRAO };

const minutos = (v: unknown, padrao: number, [min, max]: readonly [number, number]): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : padrao;

/** config/whatsappAjustes como veio do banco (qualquer coisa) → os ajustes; o que não veio fica no de sempre. */
export function lerAjustes(v: unknown): AjustesDaSona {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const q = (d.quem && typeof d.quem === 'object' ? d.quem : {}) as Record<string, unknown>;
  const quem: AjustesDaSona['quem'] = {};
  for (const c of CAMINHOS_DA_SONA) {
    const l = Array.isArray(q[c.id]) ? (q[c.id] as unknown[]).filter((u): u is string => typeof u === 'string' && !!u) : [];
    if (l.length) quem[c.id] = [...new Set(l)].slice(0, c.como === 'uma' ? 1 : 20);
  }
  const chamarDeNovoMin = minutos(d.chamarDeNovoMin, TEMPOS_PADRAO.chamarDeNovoMin, LIMITE_DOS_TEMPOS.chamarDeNovoMin);
  // perguntar vem sempre depois de chamar de novo
  const perguntarMin = Math.max(chamarDeNovoMin + 1, minutos(d.perguntarMin, TEMPOS_PADRAO.perguntarMin, LIMITE_DOS_TEMPOS.perguntarMin));
  return { quem, chamarDeNovoMin, perguntarMin };
}

/** quem pode ser escolhido: está na equipe e abre a Sona */
export const podeSerEscolhido = (p: PessoaDaEquipe): boolean => p.ativo !== false && !!p.nome && abreASona(p);

/** A escolha do dono para o caminho, só com quem ainda pode atender; null = vale o de sempre. */
export function escolhidos(equipe: readonly PessoaDaEquipe[], ajustes: AjustesDaSona | undefined, id: CaminhoDaSona): PessoaDaEquipe[] | null {
  const uids = ajustes?.quem[id];
  if (!uids?.length) return null;
  const l = uids.map(u => equipe.find(p => p.uid === u)).filter((p): p is PessoaDaEquipe => !!p && podeSerEscolhido(p));
  return l.length ? l : null;
}

/** Quem a Sona chama quando o dono não escolheu nada (o que a tela mostra como o de sempre). */
export function deSempre(equipe: readonly PessoaDaEquipe[], id: CaminhoDaSona): string[] {
  const c = CAMINHOS_DA_SONA.find(x => x.id === id)!;
  if (id === 'ir' || id === 'empresa') return quemCuidaDoImposto(equipe, 'dona').uids;
  if (id === 'fgts' || id === 'inss') return quemCuidaDoImposto(equipe, 'dp').uids;
  return equipe.filter(p => p.departamento === c.setor && podeSerEscolhido(p)).map(p => p.uid);
}

/** O setor do protocolo com as pessoas escolhidas: o delas, se for um só; com alguém do Fiscal no meio, o Fiscal; senão, o do caminho. */
export function setorDosEscolhidos(pessoas: readonly PessoaDaEquipe[], padrao: SetorQueResponde): SetorQueResponde {
  const s = new Set(pessoas.map(p => p.departamento)), unico = [...s][0];
  if (s.size === 1 && (unico === 'dp' || unico === 'fiscal' || unico === 'contabil')) return unico;
  return s.has('fiscal') ? 'fiscal' : padrao;
}

/** Quem recebe o que ela passa direto: a escolha do dono para o caminho ou o de sempre. Com mais de um, ela não diz nome. */
export function quemDoCaminho(equipe: readonly PessoaDaEquipe[], ajustes: AjustesDaSona | undefined, id: CaminhoDaSona | null, destino: Destino): { uids: string[]; setor: SetorQueResponde; nome: string; sexo: string } {
  const padrao = quemCuidaDoImposto(equipe, destino);
  const l = id ? escolhidos(equipe, ajustes, id) : null;
  if (!l) return padrao;
  const um = l.length === 1 ? l[0]! : null;
  return { uids: l.map(p => p.uid), setor: setorDosEscolhidos(l, padrao.setor), nome: um ? String(um.nome).trim() : '', sexo: um ? String(um.sexo || '') : '' };
}

/** O caminho do imposto, pelo rótulo tocado; dois de uma vez ("DAS e FGTS") ou todas as guias ficam no de sempre. */
const DO_ROTULO: Record<string, CaminhoDaSona> = { DAS: 'das', ICMS: 'icms', FGTS: 'fgts', INSS: 'inss', 'Imposto de Renda': 'ir', 'Guias do MEI': 'mei', 'Outros impostos': 'outroImposto' };
export const caminhoDoImposto = (qual: string | undefined): CaminhoDaSona | null => (qual && DO_ROTULO[qual]) || null;

/** O caminho em que o cliente escolhe a pessoa, pelo assunto da conversa; null = os outros. */
export function caminhoDaEscolha(assunto: string | undefined, docs?: readonly string[]): CaminhoDaSona | null {
  if (assunto === 'Notas fiscais') return 'notas';
  if (assunto === 'Funcionários') return 'funcionarios';
  if (assunto === 'Extratos e comprovantes' || (!!docs?.length && docs.every(d => d === 'Extratos'))) return 'extratos';
  if (assunto === 'Balancete, balanço e DRE' || docs?.length) return 'balancete';
  return null;
}

/**
 * A equipe como a conversa a vê: escolhidas as pessoas de um caminho em que o cliente escolhe o nome, só elas são "do setor" (a
 * enquete, o "sem preferência" e o nome tocado seguem a escolha, mesmo de alguém de outro setor). Sem escolha, a equipe como está.
 */
export function equipeDoAssunto(equipe: readonly PessoaDaEquipe[], ajustes: AjustesDaSona | undefined, assunto: string | undefined, docs: readonly string[] | undefined, setor: SetorQueResponde | null | undefined): readonly PessoaDaEquipe[] {
  const id = caminhoDaEscolha(assunto, docs);
  const l = id && setor ? escolhidos(equipe, ajustes, id) : null;
  if (!l) return equipe;
  const uids = new Set(l.map(p => p.uid));
  return equipe.map(p => (uids.has(p.uid) ? { ...p, departamento: setor! } : p.departamento === setor ? { ...p, departamento: '' } : p));
}
