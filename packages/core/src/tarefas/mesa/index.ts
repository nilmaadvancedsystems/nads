// O "Chamar na mesa" do treinamento (Vitor, 10/12/2026: "Quem é júnior, no início e no menu lateral vai ter algo para chamar,
// ou seja, chamar na mesa"): o júnior (o trainee) chama o supervisor dele, com ou sem a dúvida escrita e o print marcado; o
// supervisor (Pleno, Sênior, Diretor ou Dono) é avisado e responde "Já vou" ou pede 1, 5 ou 10 minutos. Passado o tempo, se o
// júnior não marcou "Entendido", o aviso dispara de novo sozinho. O par (quem supervisiona quem) fica no cadastro de usuários,
// sempre pelo uid, nunca pelo nome. TypeScript puro: quem grava é a camada de dados do app.
import type { Nivel } from '../../usuarios/tipos';
import { ehPessoaReservada } from '../../usuarios/regras/acesso';

/**
 * chamado: o júnior chamou e o supervisor ainda não respondeu; vindo: o supervisor pediu um tempo (vemAte); atendendo: o
 * supervisor disse "Já vou" (ou o tempo dele foi reconhecido na mesa); entendido: o júnior encerrou; cancelada: o júnior
 * desistiu antes de ser atendido.
 */
export type EstadoDaChamada = 'chamado' | 'vindo' | 'atendendo' | 'entendido' | 'cancelada';

/** Os tempos que o supervisor pode pedir (Vitor: "1 minuto, 5 minutos ou 10 min"). */
export const TEMPOS_DO_SUPERVISOR = [1, 5, 10] as const;
export type TempoDoSupervisor = (typeof TEMPOS_DO_SUPERVISOR)[number];

/** O maior texto da dúvida. */
export const MAIOR_DUVIDA = 2000;

export interface ChamadaNaMesa {
  id: string;
  juniorUid: string;
  juniorNome: string;
  /** quem atende ('' = ninguém respondeu ainda numa chamada para o departamento) */
  supervisorUid: string;
  supervisorNome: string;
  /** quem é chamado (10/12/2026: "pode deixar esse botão para todos os juniores"): o par do cadastro, ou, sem par, os
   *  supervisores do departamento do júnior; o primeiro que responde fica com a chamada */
  supervisorUids: string[];
  /** a dúvida escrita ('' = só chamou) */
  texto: string;
  /** veio com o print marcado (a imagem fica à parte, para a lista ser leve) */
  temImagem: boolean;
  estado: EstadoDaChamada;
  /** ainda aberta (chamado, vindo ou atendendo): é o que as telas escutam */
  aberta: boolean;
  /** ISO */
  criadaEm: string;
  /** a última resposta do supervisor (ISO) */
  respondidaEm?: string;
  /** o tempo que ele pediu, em minutos */
  minutos?: TempoDoSupervisor;
  /** até quando ele disse que vem (ISO); passou disso e o júnior não encerrou, o aviso dispara de novo */
  vemAte?: string;
  /** quantas vezes o supervisor pediu mais tempo nesta chamada */
  adiamentos?: number;
  /** quando o júnior encerrou (ISO) */
  encerradaEm?: string;
  /** o print no Drive em vez do banco (10/12/2026): o robô grava e responde o imagemFileId; 30 dias depois apaga (imagemRemovidaEm) */
  imagemNoDrive?: true;
  imagemFileId?: string;
  imagemRemovidaEm?: string;
}

const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] || nome;

/**
 * Quem chama: todo colaborador com nível no cadastro (Vitor, 10/12/2026: "coloca o nome como "chama" onde nao somente quem e
 * junior pode usar, mas outros colaboradores tbm"). Nos campos da chamada, "júnior" é quem chamou e "supervisor" quem atende.
 */
export function podeChamar(nivel: Nivel | null | undefined): boolean {
  return !!nivel;
}

/** Quem pode supervisionar um júnior: Pleno, Sênior, Diretor ou Dono. */
export function podeSupervisionar(nivel: Nivel | null | undefined): boolean {
  return nivel === 'pleno' || nivel === 'senior' || nivel === 'diretor' || nivel === 'dono';
}

/** Quem atende o júnior sem par: Pleno, Sênior ou Diretor do mesmo departamento. */
export function supervisionaNoDepartamento(nivel: Nivel | null | undefined): boolean {
  return nivel === 'pleno' || nivel === 'senior' || nivel === 'diretor';
}

/** A pessoa da equipe, no que a mesa precisa. */
export interface PessoaDaEquipe { uid: string; nome: string; email?: string; departamento: string | null; nivel: Nivel | null; ativo: boolean }

/**
 * Quem o júnior chama: o par do cadastro (Configurações › Usuários › Cargo › Supervisor), ou, sem par, os supervisores ativos
 * do departamento dele (Pleno, Sênior e Diretor), por nome, sem as contas de teste reservadas. Sempre pelo uid. Sem ninguém no
 * departamento (o único Sênior de um setor, por exemplo), os Diretores dos outros.
 */
export function quemAtende(junior: { uid: string; departamento: string | null | undefined }, pares: ParesDaMesa, equipe: readonly PessoaDaEquipe[]): { uid: string; nome: string }[] {
  const par = supervisorDe(junior.uid, pares);
  const porNome = (l: PessoaDaEquipe[]) => l.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(u => ({ uid: u.uid, nome: u.nome }));
  const outros = equipe.filter(u => u.ativo && u.uid !== junior.uid && u.uid !== par && !ehPessoaReservada(u));
  const doDepartamento = !junior.departamento ? [] : porNome(outros.filter(u => u.departamento === junior.departamento && supervisionaNoDepartamento(u.nivel)));
  if (!par && !doDepartamento.length) return porNome(outros.filter(u => u.nivel === 'diretor'));
  // o par primeiro (é o padrão), depois os do departamento: o júnior escolhe quem chamar (10/12/2026)
  return par ? [{ uid: par, nome: equipe.find(u => u.uid === par)?.nome || '' }, ...doDepartamento] : doDepartamento;
}

/** A escolha do júnior na janela: 'todos' (quem está na lista; o primeiro que responde atende) ou o uid de uma pessoa. */
export type EscolhaDeQuemChamar = 'todos' | string;

/**
 * A escolha que vale (Vitor, 10/12/2026: "ja deixa pre configurada pela ultima vez"): a última que o júnior usou, se a pessoa
 * ainda está na lista; senão o par; senão todos.
 */
export function escolhaQueVale(guardada: string | null | undefined, candidatos: readonly { uid: string }[], pares: ParesDaMesa, juniorUid: string): EscolhaDeQuemChamar {
  if (guardada === 'todos' && candidatos.length) return 'todos';
  if (guardada && candidatos.some(c => c.uid === guardada)) return guardada;
  const par = supervisorDe(juniorUid, pares);
  return par && candidatos.some(c => c.uid === par) ? par : 'todos';
}

/** Quem a chamada vai chamar, pela escolha. */
export function chamadosPelaEscolha<T extends { uid: string }>(escolha: EscolhaDeQuemChamar, candidatos: readonly T[]): T[] {
  return escolha === 'todos' ? [...candidatos] : candidatos.filter(c => c.uid === escolha);
}

/** A chamada é para esta pessoa? Está entre as chamadas e ninguém mais pegou. */
export function paraEstaPessoa(c: ChamadaNaMesa, uid: string): boolean {
  return !!uid && c.supervisorUids.includes(uid) && (!c.supervisorUid || c.supervisorUid === uid);
}

/** O par gravado: o uid do júnior → o uid do supervisor dele. */
export type ParesDaMesa = Readonly<Record<string, string>>;

/** O supervisor deste júnior (o uid), ou null sem par. */
export function supervisorDe(juniorUid: string, pares: ParesDaMesa): string | null {
  return (juniorUid && pares[juniorUid]) || null;
}

/** Os juniores que esta pessoa supervisiona (os uids). */
export function juniorsDe(supervisorUid: string, pares: ParesDaMesa): string[] {
  return Object.keys(pares).filter(j => pares[j] === supervisorUid);
}

/** A dúvida limpa (sem espaços sobrando e no tamanho). */
export function limparDuvida(texto: string): string {
  return texto.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAIOR_DUVIDA);
}

/** A chamada nova, pronta para gravar (sem o id). */
export function novaChamada(p: { junior: { uid: string; nome: string }; supervisores: readonly { uid: string; nome: string }[]; texto: string; temImagem: boolean; agora: Date; imagemNoDrive?: boolean }): Omit<ChamadaNaMesa, 'id'> {
  if (!p.supervisores.length) throw new Error('Não há supervisor para chamar.');
  // um só (o par, ou o único do departamento): já é dele; vários: de quem responder primeiro
  const um = p.supervisores.length === 1 ? p.supervisores[0] : null;
  return {
    juniorUid: p.junior.uid, juniorNome: p.junior.nome,
    supervisorUid: um?.uid || '', supervisorNome: um?.nome || '',
    supervisorUids: p.supervisores.map(s => s.uid),
    texto: limparDuvida(p.texto), temImagem: p.temImagem,
    estado: 'chamado', aberta: true, criadaEm: p.agora.toISOString(),
    ...(p.temImagem && p.imagemNoDrive ? { imagemNoDrive: true as const } : {}),
  };
}

/** O que o supervisor responde: "Já vou" (agora) ou um dos tempos. */
export type RespostaDoSupervisor = 'agora' | TempoDoSupervisor;

/** O que muda na chamada com a resposta do supervisor. */
export function responder(c: ChamadaNaMesa, r: RespostaDoSupervisor, agora: Date, quem: { uid: string; nome: string }): Pick<ChamadaNaMesa, 'estado' | 'respondidaEm'> & Partial<Pick<ChamadaNaMesa, 'minutos' | 'vemAte' | 'adiamentos' | 'supervisorUid' | 'supervisorNome'>> {
  if (!c.aberta) throw new Error('Esta chamada já foi encerrada.');
  if (!paraEstaPessoa(c, quem.uid)) throw new Error(c.supervisorUid ? primeiro(c.supervisorNome) + ' já atendeu esta chamada.' : 'Esta chamada não é para você.');
  const em = agora.toISOString();
  // a chamada do departamento fica de quem respondeu primeiro
  const pega = c.supervisorUid ? {} : { supervisorUid: quem.uid, supervisorNome: quem.nome };
  if (r === 'agora') return { estado: 'atendendo', respondidaEm: em, ...pega };
  return {
    ...pega,
    estado: 'vindo', respondidaEm: em, minutos: r,
    vemAte: new Date(agora.getTime() + r * 60_000).toISOString(),
    adiamentos: (c.adiamentos || 0) + (c.estado === 'vindo' ? 1 : 0),
  };
}

/** O júnior encerra: "Entendido" (já foi atendido ou resolveu) ou cancela antes de alguém vir. */
export function encerrar(c: ChamadaNaMesa, como: 'entendido' | 'cancelada', agora: Date): Pick<ChamadaNaMesa, 'estado' | 'aberta' | 'encerradaEm'> {
  if (!c.aberta) throw new Error('Esta chamada já foi encerrada.');
  return { estado: como, aberta: false, encerradaEm: agora.toISOString() };
}

/** O tempo pedido já passou (e o júnior não encerrou)? */
export function tempoEsgotado(c: ChamadaNaMesa, agora: Date): boolean {
  return c.aberta && c.estado === 'vindo' && !!c.vemAte && agora.getTime() >= new Date(c.vemAte).getTime();
}

/**
 * O supervisor precisa ser avisado agora? A chamada nova (ninguém respondeu) e a que estourou o tempo pedido: as duas tocam
 * até ele responder de novo.
 */
export function precisaAvisar(c: ChamadaNaMesa, agora: Date): boolean {
  return c.aberta && (c.estado === 'chamado' || tempoEsgotado(c, agora));
}

/** Uma marca que muda a cada vez que a chamada volta a pedir aviso (a nova e cada estouro do tempo): o aviso dispara uma vez por marca. */
export function marcaDoAviso(c: ChamadaNaMesa, agora: Date): string | null {
  if (!precisaAvisar(c, agora)) return null;
  return c.id + ':' + (c.estado === 'chamado' ? 'nova' : 'estourou:' + (c.vemAte || ''));
}

/** Os segundos que faltam para o tempo pedido (0 = passou; null = não há tempo pedido). */
export function segundosQueFaltam(c: ChamadaNaMesa, agora: Date): number | null {
  if (c.estado !== 'vindo' || !c.vemAte) return null;
  return Math.max(0, Math.ceil((new Date(c.vemAte).getTime() - agora.getTime()) / 1000));
}

/** "4:05", "0:30" */
export function relogio(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return m + ':' + String(s).padStart(2, '0');
}


/** O selo do estado, para as duas pontas. */
export function rotuloDoEstado(c: ChamadaNaMesa, agora: Date): { texto: string; tom: 'alerta' | 'info' | 'ok' | 'neutro' } {
  if (c.estado === 'entendido') return { texto: 'Entendido', tom: 'ok' };
  if (c.estado === 'cancelada') return { texto: 'Cancelada', tom: 'neutro' };
  if (c.estado === 'atendendo') return { texto: 'Atendendo', tom: 'ok' };
  if (tempoEsgotado(c, agora)) return { texto: 'Tempo esgotado', tom: 'alerta' };
  if (c.estado === 'vindo') return { texto: 'Vem em ' + relogio(segundosQueFaltam(c, agora) || 0), tom: 'info' };
  return { texto: 'Chamado', tom: 'alerta' };
}

/** A frase para o júnior, na solicitação dele. */
export function fraseParaOJunior(c: ChamadaNaMesa, agora: Date): string {
  const s = c.supervisorNome ? primeiro(c.supervisorNome) : 'os supervisores';
  if (c.estado === 'entendido') return 'Você marcou como entendido.';
  if (c.estado === 'cancelada') return 'Você cancelou a chamada.';
  if (c.estado === 'atendendo') return s + ' está vindo até a sua mesa.';
  if (tempoEsgotado(c, agora)) return 'O tempo que ' + s + ' pediu acabou: avisamos de novo.';
  if (c.estado === 'vindo') {
    const f = segundosQueFaltam(c, agora) || 0;
    return s + ' vem em ' + (f >= 60 ? Math.ceil(f / 60) + ' min' : f + ' s') + '.';
  }
  return 'Chamamos ' + s + '. Aguarde a resposta.';
}

/** A frase para o supervisor, no aviso e no popup. */
export function fraseParaOSupervisor(c: ChamadaNaMesa, agora: Date): string {
  const j = primeiro(c.juniorNome);
  if (tempoEsgotado(c, agora)) return 'O tempo acabou: ' + j + ' ainda espera você na mesa.';
  if (c.estado === 'vindo') return 'Você disse que vai em ' + (c.minutos || 0) + ' min.';
  if (c.estado === 'atendendo') return 'Você disse que já vai. Esperando ' + j + ' marcar como entendido.';
  return j + ' está chamando você na mesa' + (c.texto ? '.' : ' (sem detalhar).');
}

/** As abertas primeiro (as que pedem aviso antes), depois as mais novas. */
export function ordenarChamadas(lista: readonly ChamadaNaMesa[], agora: Date): ChamadaNaMesa[] {
  const peso = (c: ChamadaNaMesa) => (precisaAvisar(c, agora) ? 0 : c.aberta ? 1 : 2);
  return [...lista].sort((a, b) => peso(a) - peso(b) || b.criadaEm.localeCompare(a.criadaEm));
}

/** O documento lido do banco vira chamada (null se não for uma). */
export function lerChamada(id: string, x: Record<string, unknown> | undefined): ChamadaNaMesa | null {
  if (!x) return null;
  const s = (v: unknown) => (v == null ? '' : String(v));
  const estado = x.estado;
  if (estado !== 'chamado' && estado !== 'vindo' && estado !== 'atendendo' && estado !== 'entendido' && estado !== 'cancelada') return null;
  // as antigas (antes da lista) tinham só o supervisorUid
  const lista = Array.isArray(x.supervisorUids) ? x.supervisorUids.filter((u): u is string => typeof u === 'string' && !!u) : [];
  const supervisorUids = lista.length ? lista : s(x.supervisorUid) ? [s(x.supervisorUid)] : [];
  if (!s(x.juniorUid) || !supervisorUids.length) return null;
  const minutos = TEMPOS_DO_SUPERVISOR.find(t => t === x.minutos);
  return {
    id, juniorUid: s(x.juniorUid), juniorNome: s(x.juniorNome), supervisorUid: s(x.supervisorUid), supervisorNome: s(x.supervisorNome), supervisorUids,
    texto: s(x.texto), temImagem: x.temImagem === true, estado, aberta: x.aberta === true, criadaEm: s(x.criadaEm),
    ...(x.respondidaEm ? { respondidaEm: s(x.respondidaEm) } : {}),
    ...(minutos ? { minutos } : {}),
    ...(x.vemAte ? { vemAte: s(x.vemAte) } : {}),
    ...(typeof x.adiamentos === 'number' ? { adiamentos: x.adiamentos } : {}),
    ...(x.encerradaEm ? { encerradaEm: s(x.encerradaEm) } : {}),
    ...(x.imagemNoDrive === true ? { imagemNoDrive: true as const } : {}),
    ...(x.imagemFileId ? { imagemFileId: s(x.imagemFileId) } : {}),
    ...(x.imagemRemovidaEm ? { imagemRemovidaEm: s(x.imagemRemovidaEm) } : {}),
  };
}

export * from './regioes';
