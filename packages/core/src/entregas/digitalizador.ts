// O digitalizador rápido do app do Entregas (23/12/2026, o dono: "preciso montar um digitalizador rapido no modulo do
// entregas"; as respostas dele: as guias para entregar, pela câmera do celular, para a pasta do cliente no Drive). O office
// boy fotografa as guias, uma folha por foto; o app lê cada folha (o OCR do navegador), acha o cliente, o documento, o mês e
// o valor, junta as folhas de cada cliente num PDF e manda para a pasta dele no Drive (pelo Claudio Secretario, como todo
// envio do nads); as guias lidas podem também entrar na rota como paradas pendentes. Aqui só a conta (sem tela e sem banco).
//
// Regras (com dúvida, a folha fica "sem cliente": nunca adivinha):
// - o cliente é o do CNPJ/CPF escrito na folha, ou o do nome inteiro; a pessoa pode trocar;
// - a folha sem cliente não herda o da folha anterior (a foto ruim de uma guia de outro cliente iria para a pasta errada);
// - um PDF por cliente e mês; as folhas sem cliente vão juntas, sem cliente, e o arquivamento decide;
// - só a folha com cliente e documento vira item da parada; o código para pagar só entra quando a parada tem uma guia só.
import type { ClienteDaRota, CodigoPagamento, ItemDaEntrega } from './documentos';
import { tipoPelaChave } from './documentos';
import type { EntregaNova } from './confirmacaoDaEntrega';
import type { PastaDeCliente } from './drive';
import { dadosDoPdf } from './guiasDoPdf';
import type { DestinoDoEnvio } from './secretario';

/** O que a leitura de uma folha achou. */
export interface LeituraDaFolha {
  clienteId: string | null;
  /** a chave de TIPOS_DE_DOCUMENTO */
  tipo: string | null;
  /** 'AAAA-MM' */
  competencia: string | null;
  /** 'AAAA-MM-DD' */
  vencimento: string | null;
  codigo: CodigoPagamento | null;
  valor: number | null;
}

/** Uma folha fotografada, como a tela guarda (o que foi lido e o que a pessoa corrigiu). */
export interface FolhaDigitalizada {
  id: string;
  clienteId: string | null;
  tipo: string | null;
  competencia: string;
  vencimento: string | null;
  codigo: CodigoPagamento | null;
  valor: number | null;
}

/** As folhas de um cliente num mês (um PDF, uma parada). */
export interface GrupoDigitalizado {
  chave: string;
  clienteId: string | null;
  competencia: string;
  folhas: FolhaDigitalizada[];
}

/** O valor escrito ("1.234,56", "1234,5", "480.90") em número; null quando não é um valor. */
export function valorDaFolha(texto: string | null | undefined): number | null {
  const t = String(texto || '').trim().replace(/^[.,]+|[.,]+$/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const virgula = t.lastIndexOf(','), ponto = t.lastIndexOf('.');
  const decimal = Math.max(virgula, ponto);
  // o último separador só é o dos centavos com uma ou duas casas depois dele ("1.234" é mil, não um vírgula dois)
  const temCentavos = decimal !== -1 && t.length - decimal - 1 <= 2;
  const inteiro = (temCentavos ? t.slice(0, decimal) : t).replace(/\D/g, '');
  const centavos = temCentavos ? t.slice(decimal + 1) : '';
  const n = Number((inteiro || '0') + '.' + (centavos || '0'));
  return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** Lê uma folha pelo texto dela (o do OCR): o cliente, o documento, o mês, o vencimento, o código para pagar e o valor. */
export function lerFolha(texto: string, clientes: readonly ClienteDaRota[]): LeituraDaFolha {
  const d = dadosDoPdf(texto, clientes);
  const tipo = d.tipo && tipoPelaChave(d.tipo) ? d.tipo : null;
  return {
    clienteId: d.cliente?.id || null,
    tipo,
    competencia: d.competencia,
    vencimento: d.vencimento,
    codigo: d.codigo,
    valor: tipo && !tipoPelaChave(tipo)?.semValor ? valorDaFolha(d.valor) : null,
  };
}

/** A folha nova a partir da leitura; sem o mês lido, fica o mês que a tela está usando. */
export function folhaDaLeitura(id: string, l: LeituraDaFolha, mesPadrao: string): FolhaDigitalizada {
  return { id, clienteId: l.clienteId, tipo: l.tipo, competencia: l.competencia || mesPadrao, vencimento: l.vencimento, codigo: l.codigo, valor: l.valor };
}

/** As folhas por cliente e mês, na ordem em que apareceram; as sem cliente ficam por último. */
export function gruposDasFolhas(folhas: readonly FolhaDigitalizada[]): GrupoDigitalizado[] {
  const mapa = new Map<string, GrupoDigitalizado>();
  for (const f of folhas) {
    const chave = (f.clienteId || '') + '|' + f.competencia;
    const g = mapa.get(chave) || { chave, clienteId: f.clienteId, competencia: f.competencia, folhas: [] };
    g.folhas.push(f);
    mapa.set(chave, g);
  }
  const todos = [...mapa.values()];
  return [...todos.filter(g => g.clienteId), ...todos.filter(g => !g.clienteId)];
}

const rotuloDe = (chave: string | null) => (chave ? tipoPelaChave(chave)?.rotulo || '' : '');
const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** O nome do PDF do grupo: "DAS e FGTS 11-2026 (digitalizado 23-12 14h05).pdf"; sem documento lido, "Guias 11-2026 (…).pdf". */
export function nomeDoPdfDigitalizado(g: Pick<GrupoDigitalizado, 'competencia' | 'folhas'>, agora = new Date()): string {
  const tipos = [...new Set(g.folhas.map(f => rotuloDe(f.tipo)).filter(Boolean))];
  const quais = !tipos.length || tipos.length > 3 ? 'Guias' : tipos.length === 1 ? tipos[0] : tipos.slice(0, -1).join(', ') + ' e ' + tipos[tipos.length - 1];
  const mes = /^(\d{4})-(\d{2})$/.exec(g.competencia);
  const quando = doisDigitos(agora.getDate()) + '-' + doisDigitos(agora.getMonth() + 1) + ' ' + doisDigitos(agora.getHours()) + 'h' + doisDigitos(agora.getMinutes());
  return (quais + (mes ? ' ' + mes[2] + '-' + mes[1] : '') + ' (digitalizado ' + quando + ').pdf').replace(/[\\/:*?"<>|]/g, '-');
}

/** A pasta do cliente no Drive, pelo código do ERP. */
export function pastaDoClienteNoDrive(c: Pick<ClienteDaRota, 'codigoOrigem'>, pastas: readonly PastaDeCliente[]): PastaDeCliente | null {
  const codigo = String(c.codigoOrigem || '').trim();
  return codigo ? pastas.find(p => String(p.codigo || '').trim() === codigo) || null : null;
}

/** Para onde vai o PDF do grupo: a pasta do cliente no mês (sem cliente: "Enviados pelo nads", e o arquivamento decide). */
export function destinoDoGrupo(g: Pick<GrupoDigitalizado, 'competencia'>, cliente: Pick<ClienteDaRota, 'nome' | 'codigoOrigem'> | null, pastas: readonly PastaDeCliente[]): DestinoDoEnvio {
  if (!cliente) return { competencia: g.competencia, cliente: '', codigo: '' };
  const pasta = pastaDoClienteNoDrive(cliente, pastas);
  return { competencia: g.competencia, cliente: pasta?.nomePasta || pasta?.nome || cliente.nome, codigo: String(cliente.codigoOrigem || '').trim() };
}

/** Os itens da parada: uma linha por folha com documento lido (a folha sem documento só vai no PDF). */
export function itensDoGrupo(g: Pick<GrupoDigitalizado, 'folhas'>): ItemDaEntrega[] {
  return g.folhas.filter(f => rotuloDe(f.tipo)).map(f => ({ tipo: rotuloDe(f.tipo), valor: tipoPelaChave(f.tipo || '')?.semValor ? null : f.valor }));
}

/** A parada do grupo na rota; null quando não tem cliente ou nenhuma folha com documento. */
export function entregaDoGrupo(g: GrupoDigitalizado, cliente: ClienteDaRota | null): EntregaNova | null {
  const itens = itensDoGrupo(g);
  if (!cliente || !itens.length) return null;
  const guias = g.folhas.filter(f => rotuloDe(f.tipo));
  const vencimentos = [...new Set(guias.map(f => f.vencimento).filter(Boolean))] as string[];
  return {
    modo: 'rota',
    para: { tipo: 'cliente', cliente },
    competencia: g.competencia,
    // com guias de vencimentos diferentes, nenhum é "o" vencimento da parada
    vencimento: vencimentos.length === 1 ? vencimentos[0] : '',
    itens,
    zona: cliente.zona || '',
    // o código para pagar é um por parada: só vale quando a parada é de uma guia só
    codigoPagamento: guias.length === 1 ? guias[0].codigo : null,
    foto: null,
    fotoEhGuia: false,
  };
}

/** O resumo do grupo na tela: "DAS R$ 480,90 · FGTS" (ou "2 folhas" quando nada foi lido). */
export function resumoDoGrupo(g: Pick<GrupoDigitalizado, 'folhas'>): string {
  const itens = itensDoGrupo(g);
  if (!itens.length) return g.folhas.length + (g.folhas.length === 1 ? ' folha' : ' folhas');
  return itens.map(i => i.tipo + (i.valor != null ? ' ' + i.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '')).join(' · ');
}
