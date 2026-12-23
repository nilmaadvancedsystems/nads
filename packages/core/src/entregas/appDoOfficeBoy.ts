// O app do Entregas no celular do office boy (01/12/2026: "faz um app do módulo de Entregas para Android"): o caminho até o
// cliente (abre o Google Maps ou o Waze já com o destino), a ligação, o resumo do dia no topo e os códigos do aparelho para os
// avisos (usuarios/{uid}.fcmTokens, que o robô de avisos lê). Tudo puro: o app só chama.
import { diaEmBrasilia } from '../formatos';
import { honorarioPrecisaVisita, tiposQueContamComoHonorario } from './clienteDaEntrega';
import { rotuloDoCliente, type ClienteDaRota, type Entrega } from './documentos';

type LugarDoCliente = Pick<ClienteDaRota, 'geo' | 'endereco' | 'bairro' | 'cidade' | 'cep'>;

/** Para onde o mapa leva: o ponto marcado (lat,lng) ou, sem ele, o endereço escrito. Sem nenhum dos dois, null. */
export function destinoDoMapa(c: LugarDoCliente | null | undefined): string | null {
  if (!c) return null;
  const g = c.geo;
  if (g && Number.isFinite(g.lat) && Number.isFinite(g.lng) && !(g.lat === 0 && g.lng === 0)) return g.lat.toFixed(6) + ',' + g.lng.toFixed(6);
  const partes = [c.endereco, c.bairro, c.cidade, c.cep].map(p => (p || '').trim()).filter(Boolean);
  return partes.length ? partes.join(', ') : null;
}

/** O link do caminho até o cliente: no Android abre o app do Google Maps (ou pergunta qual app de mapa usar). */
export function linkDoMapa(c: LugarDoCliente | null | undefined): string | null {
  const d = destinoDoMapa(c);
  return d ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(d) + '&travelmode=driving' : null;
}

/**
 * O "ligar" do cliente: o primeiro número do cadastro (o campo às vezes tem dois: "(64) 3431-0000 / (64) 99999-0000"), com
 * o +55. Fixo ou celular com DDD (10 ou 11 dígitos) ou já com o 55 na frente; o que não for número de telefone, null.
 */
export function linkDaLigacao(telefone: string | null | undefined): string | null {
  const primeiro = String(telefone || '').split(/[/;,|]|\s+e\s+|\s+ou\s+/i).map(p => p.replace(/\D/g, '')).find(p => p.length >= 10);
  if (!primeiro) return null;
  const n = primeiro.replace(/^0+/, '');
  if (n.length === 10 || n.length === 11) return 'tel:+55' + n;
  if ((n.length === 12 || n.length === 13) && n.startsWith('55')) return 'tel:+' + n;
  return null;
}

/** Quantos aparelhos de uma pessoa recebem os avisos (o celular novo entra, o mais antigo sai). */
export const LIMITE_DE_APARELHOS = 5;

/**
 * Os códigos dos aparelhos depois de o app guardar o deste celular: sem repetir, o deste por último (o mais novo) e no máximo
 * LIMITE_DE_APARELHOS (os mais antigos saem). Devolve null quando nada muda (o app não grava de novo).
 */
export function tokensComOAparelho(atuais: readonly unknown[] | null | undefined, token: string): string[] | null {
  const t = token.trim();
  if (!t) return null;
  const validos = (atuais || []).filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  if (validos[validos.length - 1] === t && validos.length <= LIMITE_DE_APARELHOS && new Set(validos).size === validos.length) return null;
  const sem = [...new Set(validos.filter(x => x !== t))];
  return [...sem, t].slice(-LIMITE_DE_APARELHOS);
}

export interface ResumoDaRotaDoDia { faltam: number; entregues: number; naoRealizadas: number; texto: string }

/** O topo do app: quantas faltam na rota e o que já foi feito hoje ("12 entregas na rota · 5 entregues hoje · 1 não realizada"). */
export function resumoDaRotaDoDia(naRota: readonly Pick<Entrega, 'status'>[], feitasHoje: readonly Pick<Entrega, 'status'>[]): ResumoDaRotaDoDia {
  const faltam = naRota.filter(e => e.status === 'pendente' || e.status === 'link').length;
  const entregues = feitasHoje.filter(e => e.status === 'confirmada').length;
  const naoRealizadas = feitasHoje.filter(e => e.status === 'falha').length;
  const partes = [
    faltam ? faltam + (faltam === 1 ? ' entrega' : ' entregas') + ' na rota' : 'Rota vazia',
    entregues ? entregues + (entregues === 1 ? ' entregue' : ' entregues') + ' hoje' : '',
    naoRealizadas ? naoRealizadas + (naoRealizadas === 1 ? ' não realizada' : ' não realizadas') : '',
  ].filter(Boolean);
  return { faltam, entregues, naoRealizadas, texto: partes.join(' · ') };
}

// ---------------------------------------------------------------------------------------------------------------------
// os honorários do mês (a aba Honorários do entregas.html, para o admin e o office boy)
// ---------------------------------------------------------------------------------------------------------------------
export type SituacaoDoHonorario = 'pendente' | 'na-rota' | 'entregue' | 'sem-visita';

export interface HonorarioDoMes {
  clienteId: string;
  nome: string;
  forma: string;
  /** o dia do mês em que o cliente paga ('' = sem dia) */
  dia: string;
  situacao: SituacaoDoHonorario;
  /** quando foi entregue (ISO), na situação 'entregue' */
  em: string;
}

const ORDEM_DA_SITUACAO: Record<SituacaoDoHonorario, number> = { pendente: 0, 'na-rota': 1, entregue: 2, 'sem-visita': 3 };

/**
 * O honorário de cada cliente no mês (statusHonorarioNoMes_ do entregas.html): "entregue" quando uma entrega confirmada no mês
 * (em Brasília) leva Honorário, Notas ou, para quem paga por boleto, Boleto; "na rota" quando uma dessas está pendente; "sem
 * visita" quando a forma não pede ir até lá ("Paga aqui", "Email"); senão, pendente. Só clientes ativos com forma de honorário.
 * Em ordem: pendentes primeiro (pelo dia), depois na rota, entregues e sem visita.
 */
export function honorariosDoMes(
  clientes: readonly ClienteDaRota[],
  confirmadasNoMes: readonly Pick<Entrega, 'clienteId' | 'status' | 'itens' | 'confirmadoEm'>[],
  naRota: readonly Pick<Entrega, 'clienteId' | 'status' | 'itens'>[],
  mes: string,
): HonorarioDoMes[] {
  const leva = (e: Pick<Entrega, 'itens'>, tipos: readonly string[]) => e.itens.some(i => tipos.includes(i.tipo));
  return clientes
    .filter(c => c.ativo && c.honorarioForma.trim())
    .map(c => {
      const tipos = tiposQueContamComoHonorario(c.honorarioForma);
      const base = { clienteId: c.id, nome: rotuloDoCliente(c), forma: c.honorarioForma.trim(), dia: c.honorarioDia.trim() };
      if (!honorarioPrecisaVisita(c.honorarioForma)) return { ...base, situacao: 'sem-visita' as const, em: '' };
      const feita = confirmadasNoMes.find(e => e.clienteId === c.id && e.status === 'confirmada' && !!e.confirmadoEm
        && diaEmBrasilia(String(e.confirmadoEm)).slice(0, 7) === mes && leva(e, tipos));
      if (feita) return { ...base, situacao: 'entregue' as const, em: String(feita.confirmadoEm) };
      const pendente = naRota.some(e => e.clienteId === c.id && (e.status === 'pendente' || e.status === 'link') && leva(e, tipos));
      return { ...base, situacao: pendente ? 'na-rota' as const : 'pendente' as const, em: '' };
    })
    .sort((a, b) => ORDEM_DA_SITUACAO[a.situacao] - ORDEM_DA_SITUACAO[b.situacao]
      || (parseInt(a.dia, 10) || 99) - (parseInt(b.dia, 10) || 99)
      || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
}

/** O rótulo da situação do honorário ("Pendente", "Na rota", "Entregue", "Sem visita"). */
export const rotuloDoHonorario = (s: SituacaoDoHonorario) => ({ pendente: 'Pendente', 'na-rota': 'Na rota', entregue: 'Entregue', 'sem-visita': 'Sem visita' })[s];

// ---------- a atualização do app (23/12/2026, o dono: "coloca uma forma facil de atualizar o apk") ----------
// O app instalado não muda com a publicação do site (as telas vão dentro do APK). Cada APK montado vai junto na publicação
// do site da equipe (/app/entregas-nilma.apk, com a versão em /app/entregas-nilma.json); o app confere ao abrir e, com
// versão mais nova, mostra "Atualizar o app" na aba Mais: um toque baixa o APK pelo navegador do celular.
export const ENDERECO_DO_APK = 'https://nilma-nads.web.app/app/entregas-nilma.apk';
export const ENDERECO_DA_VERSAO_DO_APK = 'https://nilma-nads.web.app/app/entregas-nilma.json';

const numerosDaVersao = (v: string) => (/^\d+(\.\d+)*$/.test(v.trim()) ? v.trim().split('.').map(Number) : null);

/** A versão `nova` é maior que a `atual`? ("0.1.510" × "0.1.99"); o que não é versão nunca é mais novo. */
export function versaoMaisNova(nova: string | null | undefined, atual: string | null | undefined): boolean {
  const a = numerosDaVersao(String(nova || '')), b = numerosDaVersao(String(atual || ''));
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

/** A versão do APK publicado, do documento /app/entregas-nilma.json ({ versao }); '' quando não é o documento. */
export function versaoDoApkPublicado(doc: unknown): string {
  const v = doc && typeof doc === 'object' ? (doc as { versao?: unknown }).versao : null;
  return typeof v === 'string' && numerosDaVersao(v) ? v.trim() : '';
}
