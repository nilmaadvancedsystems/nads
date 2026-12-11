// O que cada pessoa vê no WhatsApp dos clientes (10/12/2026, o dono: "quero que cada pessoa so veja seus protocolos e suas
// mensagens e mensagens recebidas"). Um número só para o escritório: a conversa do cliente é uma só, e nela falam o Fiscal, o
// Contábil e o DP. Cada um vê só a sua parte:
//   - o protocolo com ela: inteiro, desde um pouco antes de abrir (o que o cliente pediu), mesmo o que veio de outro setor;
//   - o protocolo que ela aceitou e passou adiante: até a hora em que passou;
//   - fora de protocolo: o que ela escreveu, e o que o cliente (ou o robô) mandou em volta disso, até 24 h, sem passar pela
//     mensagem de outro colega;
//   - a conversa que espera a resposta dela (esperaDe): as últimas mensagens.
// Quem vê tudo é só quem responde todos (whatsappParaAPessoa.ts, QUEM_RESPONDE_TODOS). A tela mostra por aqui, e o robô
// confere por aqui antes de fazer o que a pessoa pediu.
import { arquivoAntigo, type ConversaNaTela, type MensagemDaConversa } from './whatsappAtendimento';
import { PELO_CELULAR } from './whatsappParaAPessoa';
import type { AtendimentoComProtocolo } from './whatsappProtocolo';

export interface PessoaQueVe { uid: string; nome: string }

/** o que o cliente escreveu antes de o protocolo abrir (o menu, a pergunta) entra junto */
const ANTES_DO_PROTOCOLO_MS = 30 * 60000;
/** fora de protocolo: até quanto tempo em volta do que a pessoa escreveu */
const EM_VOLTA_MS = 24 * 3600000;

const ms = (iso: string | undefined): number => Date.parse(iso || '');
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A mensagem é desta pessoa? (as de antes de 10/12/2026 não têm o uid: vale o nome) */
const escreveu = (m: MensagemDaConversa, p: PessoaQueVe): boolean =>
  m.de === 'equipe' && (m.uid ? m.uid === p.uid : !!m.por && !!p.nome && igual(m.por, p.nome));
/** A mensagem de outro colega pelo nads (a mandada pelo celular não é de ninguém). */
const deOutro = (m: MensagemDaConversa, p: PessoaQueVe): boolean => m.de === 'equipe' && !!m.por && !igual(m.por, PELO_CELULAR) && !escreveu(m, p);

/** A hora em que a pessoa deixou de cuidar (Infinity = ainda cuida, ou cuidou até encerrar; null = nunca foi dela). */
function cuidouAte(a: AtendimentoComProtocolo, uid: string): number | null {
  if (a.responsaveis.includes(uid)) return Infinity;
  // aceitou e depois passou adiante: até o passo seguinte. Só ter recebido o pedido (o setor inteiro) não conta
  let ate: number | null = null;
  a.passos.forEach((p, i) => {
    if (p.tipo !== 'aceito' || !p.para?.includes(uid)) return;
    const saiu = a.passos.slice(i + 1).find(x => x.tipo === 'encaminhado' || x.tipo === 'aceito');
    ate = saiu ? ms(saiu.em) : Infinity;
  });
  return ate;
}

/** O protocolo é (ou foi) desta pessoa? */
export const protocoloDaPessoa = (a: AtendimentoComProtocolo | null | undefined, uid: string): boolean => !!a && !!uid && cuidouAte(a, uid) !== null;

interface Janela { de: number; ate: number; meuAte: number | null }

/** Os protocolos da conversa no tempo, do mais velho ao mais novo: de quando a quando, e até quando foram desta pessoa. */
function janelas(c: ConversaNaTela, uid: string): Janela[] {
  const lista = [...c.atendimentos, ...(c.atendimento ? [c.atendimento] : [])].filter(a => Number.isFinite(ms(a.abertoEm))).sort((a, b) => ms(a.abertoEm) - ms(b.abertoEm));
  let fimDoAnterior = -Infinity;
  return lista.map(a => {
    const fim = a.status === 'encerrado' && Number.isFinite(ms(a.encerradoEm)) ? ms(a.encerradoEm) : Infinity;
    const j = { de: Math.max(ms(a.abertoEm) - ANTES_DO_PROTOCOLO_MS, fimDoAnterior), ate: fim, meuAte: cuidouAte(a, uid) };
    fimDoAnterior = fim;
    return j;
  });
}

/** As mensagens da conversa que são desta pessoa (as que ela escreveu e as que recebeu). */
export function mensagensDaPessoa(c: ConversaNaTela, p: PessoaQueVe): MensagemDaConversa[] {
  if (!p.uid) return [];
  const doTempo = janelas(c, p.uid);
  const lista = c.mensagens;
  const t = lista.map(m => ms(m.em));
  const doProtocolo = lista.map((_, i) => doTempo.filter(j => t[i] >= j.de && t[i] <= j.ate).pop());
  const ve = lista.map((m, i) => {
    if (escreveu(m, p)) return true;
    const j = doProtocolo[i];
    return !!j && j.meuAte !== null && t[i] <= j.meuAte;
  });
  // fora de protocolo: anda a partir do que é dela (o que escreveu, ou o protocolo que encerrou com ela), para frente e para trás
  const solta = (i: number) => !doProtocolo[i] && !deOutro(lista[i], p);
  for (const passo of [1, -1]) {
    /** a hora da última coisa dela (null = o que vem agora não é com ela) */
    let perto: number | null = null;
    for (let i = passo > 0 ? 0 : lista.length - 1; i >= 0 && i < lista.length; i += passo) {
      const j = doProtocolo[i];
      // o protocolo dela que encerrou: o "obrigado" do cliente e a pesquisa, logo depois, ainda são com ela
      if (j) perto = passo > 0 && j.meuAte === Infinity ? j.ate : null;
      else if (escreveu(lista[i], p)) perto = t[i];
      else if (!solta(i)) perto = null;
      else if (perto !== null && Math.abs(t[i] - perto) <= EM_VOLTA_MS) ve[i] = true;
    }
  }
  // o cliente espera a resposta dela: as últimas, desde a última fala da equipe
  if (c.esperaDe.includes(p.uid)) {
    const ultima = t[t.length - 1];
    for (let i = lista.length - 1; i >= 0 && solta(i) && ultima - t[i] <= EM_VOLTA_MS; i--) ve[i] = true;
  }
  return lista.filter((_, i) => ve[i]);
}

/**
 * A conversa como esta pessoa vê: só as mensagens e os protocolos dela (a última mensagem, as não lidas e a espera também).
 * null = não é dela: nem aparece na lista.
 */
export function conversaDaPessoa(c: ConversaNaTela, p: PessoaQueVe): ConversaNaTela | null {
  const mensagens = mensagensDaPessoa(c, p);
  const atendimento = protocoloDaPessoa(c.atendimento, p.uid) ? c.atendimento : null;
  const aberto = atendimento?.status === 'aberto' && atendimento.responsaveis.includes(p.uid);
  if (!p.uid || (!mensagens.length && !aberto && !c.esperaDe.includes(p.uid))) return null;
  const ultima = mensagens[mensagens.length - 1];
  // as não lidas só contam se a última da conversa é dela
  const noFim = !!ultima && ultima === c.mensagens[c.mensagens.length - 1];
  return {
    ...c, mensagens,
    // o protocolo que hoje está com outra pessoa não aparece na faixa; o que foi dela fica nos encerrados
    atendimento: atendimento && (atendimento.status === 'encerrado' || aberto) ? atendimento : null,
    atendimentos: c.atendimentos.filter(a => protocoloDaPessoa(a, p.uid)),
    esperaDe: c.esperaDe.filter(u => u === p.uid), pessoas: c.pessoas.filter(u => u === p.uid),
    naoLidas: noFim ? Math.min(c.naoLidas, mensagens.filter(m => m.de === 'cliente').length) : 0,
    ...(ultima ? { ultimaEm: ultima.em, ultimaDe: ultima.de, ultimaTexto: ultima.texto.slice(0, 200) } : { ultimaDe: 'robo' as const, ultimaTexto: '' }),
  };
}

/**
 * Abrir a conversa marca como lida (para todos, e com o tique azul para o cliente)? Só de quem cuida dela: quem vê tudo
 * espiava a conversa de outro e tirava o "não lida" dele (10/12/2026). A que não é de ninguém, quem abrir marca.
 */
export function marcaComoLida(c: ConversaNaTela, uid: string): boolean {
  const donos = c.atendimento?.status === 'aberto' ? c.atendimento.responsaveis : c.esperaDe;
  return !donos.length || donos.includes(uid);
}

/** A mensagem (pelo id dela ou pelo do arquivo) está entre as que a pessoa vê? */
export const veAMensagem = (c: ConversaNaTela, id: string): boolean => c.mensagens.some(m => m.wid === id || m.midia?.id === id || arquivoAntigo(m)?.id === id);

/** As conversas de uma pessoa (null = quem vê todas), da mais nova para a mais velha. */
export function conversasDaPessoa(lista: readonly ConversaNaTela[], p: PessoaQueVe | null): ConversaNaTela[] {
  if (!p) return [...lista];
  return lista.map(c => conversaDaPessoa(c, p)).filter((c): c is ConversaNaTela => !!c).sort((a, b) => b.ultimaEm.localeCompare(a.ultimaEm));
}
