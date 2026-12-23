// O status da equipe no atendimento do WhatsApp (23/12/2026, o dono: "pra poder a Sona avisar para o cliente"): quem está de
// férias, de folga ou afastado sai da frente, e a conversa vai para quem cobre (ou o setor); quem está em reunião ou no almoço
// continua com a conversa, e o cliente fica sabendo que a resposta demora um pouco. O cliente nunca lê "afastado": o motivo é da
// pessoa. Só a lógica: robo/whatsapp.js escuta nadsStatus e manda.
import { ausenciaDe, deAgora, diaCurto, horaCurtaDe, type Ausencia, type DocStatusGravado } from '../usuarios/regras/status';
import { setorDaPessoa } from './whatsappPedidoDePessoa';
import { NOME_DO_SETOR } from './whatsappProtocolo';
import type { PessoaDaEquipe, SetorQueResponde } from './whatsappParaAPessoa';

export type StatusDaEquipe = Readonly<Record<string, DocStatusGravado>>;

const ativa = (p: PessoaDaEquipe) => p.ativo !== false && !!p.nome;
const doSetor = (p: PessoaDaEquipe, s: SetorQueResponde) => p.departamento === s || (Array.isArray(p.roles) && p.roles.includes(s));
const estaFora = (status: StatusDaEquipe, uid: string, agora: number) => !!ausenciaDe(status[uid], agora);

/** A equipe sem quem está fora (se todo mundo estiver fora, a equipe inteira: a conversa nunca fica sem ninguém). */
export function equipePresente<T extends PessoaDaEquipe>(equipe: readonly T[], status: StatusDaEquipe, agora: number): T[] {
  const aqui = equipe.filter(p => !estaFora(status, p.uid, agora));
  return aqui.some(ativa) ? aqui : [...equipe];
}

/** Quem está fora dá lugar a quem cobre; sem ninguém marcado, aos colegas do setor; sem eles, a um Diretor; sem ele, fica como estava. */
export function trocarAusentes(equipe: readonly PessoaDaEquipe[], uids: readonly string[], setor: SetorQueResponde | null | undefined, status: StatusDaEquipe, agora: number): string[] {
  if (!uids.some(u => estaFora(status, u, agora))) return [...uids];
  const ficam = new Set<string>();
  for (const uid of uids) {
    let quem = uid;
    // quem cobre também pode estar fora: segue até achar alguém (vistos: duas pessoas que se cobrem não dão volta)
    const vistos = new Set<string>();
    for (let a = ausenciaDe(status[quem], agora); a; a = ausenciaDe(status[quem], agora)) {
      vistos.add(quem);
      const cobre = a.cobre;
      if (!cobre || vistos.has(cobre) || !equipe.some(p => p.uid === cobre && ativa(p))) { quem = ''; break; }
      quem = cobre;
    }
    if (quem) ficam.add(quem);
  }
  if (ficam.size) return [...ficam];
  const presentes = equipe.filter(p => ativa(p) && !estaFora(status, p.uid, agora));
  const s = setor || setorDaPessoa(equipe.find(p => p.uid === uids[0]));
  const colegas = s ? presentes.filter(p => doSetor(p, s)) : [];
  if (colegas.length) return colegas.map(p => p.uid);
  const diretor = presentes.find(p => p.nivel === 'diretor' || p.nivel === 'dono');
  return diretor ? [diretor.uid] : [...uids];
}

export interface AvisoDoStatus { /** muda quando o status muda: o mesmo aviso não vai duas vezes à mesma conversa */ chave: string; /** só o porquê */ curto: string; /** o porquê e quem atende */ completo: string }

const doisNomes = (n: readonly string[]) => n.map(x => '*' + x + '*').join(' e ');
function fraseDaAusencia(nome: string, a: Ausencia): string {
  const oque = a.tipo === 'ferias' ? 'está de férias' : a.tipo === 'folga' ? 'está de folga' : 'não está no escritório no momento';
  return '*' + nome + '* ' + oque + (a.volta ? ' e volta dia ' + diaCurto(a.volta) : '') + '.';
}

/**
 * O que dizer ao cliente (null = nada). `pedidos`: quem ele chamou ou quem cuida dele, antes da troca; `finais`: quem ficou. O
 * setor inteiro (mais de 2) não tem aviso: o cliente não chamou ninguém em especial.
 */
export function avisoDoStatus(d: { equipe: readonly PessoaDaEquipe[]; pedidos: readonly string[]; finais: readonly string[]; setor?: SetorQueResponde | null; status: StatusDaEquipe; agora: number; /** o Almoço das 11h às 13h sem marcar */ almocoSozinho?: boolean }): AvisoDoStatus | null {
  if (!d.pedidos.length || d.pedidos.length > 2) return null;
  const nome = (uid: string) => String(d.equipe.find(p => p.uid === uid)?.nome || '');
  // com um dos dois no escritório, o cliente já tem quem responda
  const todosFora = d.pedidos.every(u => estaFora(d.status, u, d.agora));
  const fora = todosFora ? d.pedidos.find(u => nome(u)) : undefined;
  if (fora) {
    const a = ausenciaDe(d.status[fora], d.agora)!;
    const curto = fraseDaAusencia(nome(fora), a);
    const outros = d.finais.filter(u => !d.pedidos.includes(u));
    const nomes = outros.length <= 2 ? outros.map(nome).filter(Boolean) : [];
    const s = d.setor || setorDaPessoa(d.equipe.find(p => p.uid === fora));
    const quem = nomes.length ? 'Quem te atende enquanto isso é ' + doisNomes(nomes) + '.'
      : outros.length && s ? 'A equipe do *' + NOME_DO_SETOR[s] + '* te atende enquanto isso.' : 'Sua mensagem já ficou registrada aqui.';
    return { chave: [fora, a.tipo, a.volta].join('|'), curto, completo: curto + ' ' + quem };
  }
  // em reunião ou no almoço: só quando a conversa é de uma pessoa só
  const uid = d.finais.length === 1 ? d.finais[0]! : '';
  const t = uid && d.pedidos.includes(uid) ? deAgora(d.status[uid], d.agora, d.almocoSozinho) : null;
  if (!t || !nome(uid)) return null;
  const curto = '*' + nome(uid) + '* está ' + (t.tipo === 'almoco' ? 'no almoço' : 'em reunião') + ' agora e deve voltar às ' + horaCurtaDe(t.ate) + '.';
  return { chave: [uid, t.tipo, t.ate].join('|'), curto, completo: curto + ' Sua mensagem já ficou aqui, e a resposta vem assim que der.' };
}

const palavras = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2);
/** Para a IA: o status de quem o cliente citou pelo nome ("a Ana volta quando?"); só dos citados, nunca a lista da equipe. */
export function statusDosCitados(texto: string, equipe: readonly PessoaDaEquipe[], status: StatusDaEquipe, agora: number, almocoSozinho = true): string[] {
  const ditas = new Set(palavras(texto));
  return equipe.filter(p => ativa(p) && ditas.has(palavras(p.nome)[0] || '')).slice(0, 3)
    .map(p => avisoDoStatus({ equipe, pedidos: [p.uid], finais: [p.uid], status, agora, almocoSozinho })?.curto.replace(/\*/g, '') || '').filter(Boolean);
}
