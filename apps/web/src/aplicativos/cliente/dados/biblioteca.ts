// A Central de documentos como biblioteca (12/11/2026: "retrabalhe completamente a central de documentos"; a escolhida
// entre as propostas: "biblioteca com pastas"). Junta o que a área já tem, em vez de ficar vazia até o robô mandar os
// documentos do escritório: as guias (o PDF), os documentos do DP (a folha, os recibos, as férias…), as DANFEs que o
// cliente pediu, os documentos do escritório (quando houver) e o que o cliente enviou (o recibo: o arquivo fica no
// Drive do escritório, e uma cópia volta para ele abrir). Cada item com a pasta, o mês de referência (o agrupamento da lista) e se abre.
import { areaCliente as ac, formatos } from '@nads/core';
import type { NomeIcone } from '@nads/ui';
import { ROTULO_DA_AREA, type DocumentoDoCliente, type FormatoDoArquivo, type GuiaPaga } from './areaCliente';

export type PastaDaBiblioteca = 'guias' | 'declaracoes' | 'dp' | 'notas' | 'escritorio' | 'certidoes' | 'enviados';

/** As pastas, com o ícone e o tom do cartão e do selo da linha (13/11/2026: as pastas em cartões no alto). */
export const PASTAS_DA_BIBLIOTECA: { id: PastaDaBiblioteca; rotulo: string; icone: NomeIcone; tom: 'ambar' | 'azul' | 'verde' | 'roxo' | 'carmim' | 'neutro'; /** no cartão, quando o rótulo não cabe */ curto?: string }[] = [
  { id: 'guias', rotulo: 'Guias', icone: 'recibo', tom: 'ambar' },
  // o extrato e a declaração do Simples (28/12/2026: "isso podia ficar mais bem separado")
  { id: 'declaracoes', rotulo: 'Declarações', icone: 'relatorio', tom: 'roxo' },
  { id: 'dp', rotulo: 'Folha e DP', icone: 'usuario', tom: 'azul' },
  { id: 'notas', rotulo: 'Notas fiscais', icone: 'arquivo', tom: 'verde' },
  { id: 'escritorio', rotulo: 'Do escritório', icone: 'pastaAberta', tom: 'carmim' },
  // as certidões da empresa (plano do Acessórias, 18/11/2026, ficha certidoes): a pasta só aparece com certidão
  { id: 'certidoes', rotulo: 'Certidões', icone: 'escudo', tom: 'verde' },
  { id: 'enviados', rotulo: 'Enviados por você', icone: 'upload', tom: 'neutro', curto: 'Enviados' },
];

/** Uma DANFE que já está no espelho (documentos/danfe-<chave>, sem erro). */
export interface DanfeNoEspelho { id: string; nome: string; chave: string; atualizadoEm: string }

export interface ItemDaBiblioteca {
  /** único na lista: a origem e o id */
  chave: string;
  pasta: PastaDaBiblioteca;
  nome: string;
  /** o nome do arquivo como veio (a busca acha por ele também) */
  arquivo?: string;
  /** o valor da guia, para a coluna da direita */
  valor?: number;
  /** a linha de baixo, em português simples */
  detalhe: string;
  /** 'aaaa-mm': o mês de referência (o agrupamento) */
  mes: string;
  /** 'aaaa-mm-dd': para ordenar dentro do mês e mostrar a data */
  data: string;
  formato: FormatoDoArquivo;
  /** o cliente ainda não baixou (só os do escritório sabem) */
  novo: boolean;
  /** dá para ver e baixar (o enviado pelo cliente não volta) */
  abre: boolean;
  /** a guia já paga: leva a cápsula */ paga?: boolean;
  /** o cliente mandou e o escritório recusou: o motivo fica à vista, fora do grupo dos iguais */ recusado?: boolean;
  origem: { tipo: 'guia' | 'dp' | 'danfe' | 'escritorio' | 'envio'; id: string; chave?: string };
}

const EXTENSOES: Record<string, FormatoDoArquivo> = { pdf: 'PDF', xlsx: 'XLSX', xls: 'XLSX', csv: 'XLSX', xml: 'XML', zip: 'ZIP', doc: 'DOCX', docx: 'DOCX', jpg: 'JPG', jpeg: 'JPG', png: 'PNG', webp: 'JPG', txt: 'TXT', ofx: 'OFX' };
/** O formato pelo nome do arquivo (o ícone); sem extensão conhecida, PDF. */
export function formatoPeloNome(nome: string): FormatoDoArquivo {
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(nome)?.[1] || '').toLowerCase();
  return EXTENSOES[ext] ?? 'PDF';
}

const isoDaData = (br: string) => (/^\d{2}\/\d{2}\/\d{4}$/.test(br) ? br.slice(6, 10) + '-' + br.slice(3, 5) + '-' + br.slice(0, 2) : '');
const mesBr = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
const ROTULO_DO_ENVIO = new Map(ac.TIPOS_DE_ENVIO.map(t => [t.valor as string, t.rotulo]));

const DECLARACAO = /pgdas|\bdefis\b|\bdasn\b|extrato do simples|declara[cç][aã]o do simples/i;
/** A pasta do documento que o escritório mandou, pelo que ele é (antes, tudo caía em "Do escritório"): o extrato do Simples,
 *  a guia (a que tem valor lido ou o nome de guia) e a nota de honorários vão para as pastas delas. */
export function pastaDoDocumento(d: Pick<DocumentoDoCliente, 'nome' | 'pasta' | 'valor'>): PastaDaBiblioteca {
  if (d.pasta) return d.pasta;
  if (DECLARACAO.test(d.nome)) return 'declaracoes';
  if (d.valor || /^(guia|das|dae|darf|dam|gps|gnre)\b.*\d/i.test(d.nome)) return 'guias';
  if (/^(nfs-?e|nf-?e|nfc-?e|danfe)\b/i.test(d.nome)) return 'notas';
  return 'escritorio';
}

/** Cada coisa num lugar só (28/12/2026: "o que aparece em guias nao aparece em documentos"): a guia fica em Guias, o resto em Documentos. */
export const daTela = (itens: readonly ItemDaBiblioteca[], tela: 'guias' | 'documentos') => itens.filter(i => (i.pasta === 'guias') === (tela === 'guias'));

/** O nome do arquivo para ler: sem a extensão, sem o nome da empresa no fim, o mês como "11/2026", e o do portal do Simples
 *  ("PGDASD-EXTRATO-0720…") em português. */
export function nomeParaLer(nome: string): string {
  const base = nome.replace(/\.(pdf|xlsx?|csv|xml|zip|rar|docx?|jpe?g|png|txt|ofx)$/i, '').trim();
  if (/^PGDASD-EXTRATO-\d+$/i.test(base)) return 'Extrato do Simples Nacional';
  const dec = /^PGDASD-DECLARACAO-[A-Z\d]{8}(\d{4})(\d{2})\d{3}$/i.exec(base);
  if (dec) return 'Declaração do Simples Nacional ' + dec[2] + '/' + dec[1];
  const limpo = base.replace(/ - [^-]*\b(LTDA|EIRELI|EPP|ME|S\/?A)\.?$/i, '').replace(/^PGDAS-?D\b/i, 'Extrato do Simples Nacional')
    .replace(/(?<![\d-])(0[1-9]|1[0-2])[-.](20\d{2})(?!\d)/g, '$1/$2').trim();
  return limpo || base || nome;
}

/** Tudo o que a Central mostra, do mais novo ao mais antigo (pelo mês de referência e, dentro dele, pela data). */
export function bibliotecaDoCliente(e: {
  guias: readonly ac.GuiaDoCliente[]; documentosDp: readonly ac.DocumentoDoDp[]; danfes: readonly DanfeNoEspelho[];
  documentos: readonly DocumentoDoCliente[]; envios: readonly ac.ReciboDeEnvio[]; /** as já pagas, para as guias de todos os meses (29/12/2026) */ pagas?: readonly GuiaPaga[];
}): ItemDaBiblioteca[] {
  const itens: ItemDaBiblioteca[] = [
    ...e.guias.filter(g => g.temPdf).map(g => ({
      chave: 'guia-' + g.id, pasta: 'guias' as const, nome: 'Guia ' + (g.tipo === 'outra' ? '' : g.tipo + ' ') + mesBr(g.competencia),
      valor: g.valor, detalhe: ac.rotuloDaGuia(g) + ' · vence em ' + g.vencimento.slice(0, 5) + ' · ' + formatos.reais(g.valor),
      mes: g.competencia, data: isoDaData(g.vencimento) || g.competencia + '-01', formato: 'PDF' as const, novo: false, abre: true,
      origem: { tipo: 'guia' as const, id: g.id },
    })),
    ...(e.pagas ?? []).filter(p => !e.guias.some(g => g.id === p.id)).map(p => ({
      chave: 'guia-' + p.id, pasta: 'guias' as const, nome: p.nome.split(' (')[0] + ' ' + mesBr(p.competencia), valor: p.valor, detalhe: 'paga em ' + p.pagoEm,
      mes: p.competencia, data: isoDaData(p.pagoEm) || p.competencia + '-01', formato: 'PDF' as const, novo: false, abre: !!p.temPdf, paga: true,
      origem: { tipo: 'guia' as const, id: p.id },
    })),
    ...e.documentosDp.map(d => ({
      chave: 'dp-' + d.id, pasta: d.categoria === 'fgts' || d.categoria === 'inss' ? 'guias' as const : 'dp' as const, nome: d.nome.replace(/\.[a-z0-9]{2,5}$/i, ''),
      ...(d.valor ? { valor: d.valor } : {}), detalhe: ac.ROTULO_DA_CATEGORIA_DP[d.categoria] + (d.funcionario ? ' · ' + d.funcionario : '') + ' · referente a ' + mesBr(d.competencia)
        + (d.vencimento ? ' · vence em ' + d.vencimento.slice(0, 5) : '') + (d.valor ? ' · ' + formatos.reais(d.valor) : ''),
      mes: d.competencia, data: isoDaData(d.vencimento ?? '') || d.competencia + '-01', formato: formatoPeloNome(d.nome), novo: false, abre: d.partes > 0,
      origem: { tipo: 'dp' as const, id: d.id },
    })),
    ...e.danfes.map(d => {
      const mes = '20' + d.chave.slice(2, 4) + '-' + d.chave.slice(4, 6);
      return {
        chave: 'danfe-' + d.id, pasta: 'notas' as const, nome: d.nome.replace(/\.pdf$/i, ''),
        detalhe: (d.chave.slice(20, 22) === '65' ? 'NFC-e' : 'NF-e') + ' nº ' + Number(d.chave.slice(25, 34)) + ' · série ' + Number(d.chave.slice(22, 25)),
        mes, data: (d.atualizadoEm || mes + '-01').slice(0, 10), formato: 'PDF' as const, novo: false, abre: true,
        origem: { tipo: 'danfe' as const, id: d.id, chave: d.chave },
      };
    }),
    ...e.documentos.map(d => ({
      chave: 'esc-' + d.id, pasta: pastaDoDocumento(d), nome: d.pasta === 'enviados' ? nomeDoEnviado(d.nome) : nomeParaLer(d.nome), arquivo: d.nome, ...(d.valor ? { valor: d.valor } : {}), detalhe: (d.pasta === 'enviados' ? (d.canal === 'whatsapp' ? 'Enviado pelo WhatsApp' : 'Enviado por e-mail') : ROTULO_DA_AREA[d.area]) + (d.descricao ? ' · ' + d.descricao : '') + (d.valor ? ' · ' + formatos.reais(d.valor) : ''),
      mes: d.competencia || d.enviadoEm.slice(0, 7), data: d.enviadoEm.slice(0, 10), formato: d.formato, novo: d.novo, abre: true,
      origem: { tipo: 'escritorio' as const, id: d.id },
    })),
    ...e.envios.map(x => ({
      chave: 'env-' + x.id, pasta: 'enviados' as const, nome: ac.nomeNaListaDaRelacao(x.nome).replace(/\.[a-z0-9]{2,5}$/i, ''),
      // recusado pelo escritório: o motivo no lugar do "recebido" (22/11/2026, Documentos do cliente)
      // aprovado pelo escritório (27/11/2026: "Conferido e cliente vê")
      detalhe: (ROTULO_DO_ENVIO.get(x.tipo) ?? 'Documento') + (x.recusa ? ' · recusado pelo escritório: ' + x.recusa.motivo
        : x.aprovado ? ' · aprovado pelo escritório em ' + new Date(x.aprovado.em).toLocaleDateString('pt-BR')
        : ' · recebido pelo escritório em ' + new Date(x.recebidoEm).toLocaleDateString('pt-BR')),
      mes: formatos.diaEmBrasilia(x.recebidoEm).slice(0, 7), data: formatos.diaEmBrasilia(x.recebidoEm), formato: formatoPeloNome(x.nome), novo: false, abre: true, ...(x.recusa ? { recusado: true } : {}),
      origem: { tipo: 'envio' as const, id: x.id },
    })),
  ];
  return itens.filter(i => /^\d{4}-\d{2}$/.test(i.mes)).sort((a, b) => b.mes.localeCompare(a.mes) || b.data.localeCompare(a.data) || a.nome.localeCompare(b.nome));
}

/** Quantos em cada pasta (e no "Tudo"). */
export function contagemDasPastas(itens: readonly ItemDaBiblioteca[]): Record<PastaDaBiblioteca | 'tudo', number> {
  const n = { tudo: itens.length, guias: 0, declaracoes: 0, dp: 0, notas: 0, escritorio: 0, certidoes: 0, enviados: 0 };
  for (const i of itens) n[i.pasta]++;
  return n;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O filtro da Central: as pastas (nenhuma = todas; 28/12/2026: "filtrar mais de uma ao mesmo tempo"), o mês de referência e a busca (no nome e no detalhe, sem acento). */
export function filtrarBiblioteca(itens: readonly ItemDaBiblioteca[], f: { pastas: readonly PastaDaBiblioteca[]; mes: string; busca: string }): ItemDaBiblioteca[] {
  const b = semAcento(f.busca.trim());
  return itens.filter(i => (!f.pastas.length || f.pastas.includes(i.pasta)) && (!f.mes || i.mes === f.mes) && (!b || semAcento(i.nome + ' ' + (i.arquivo ?? '') + ' ' + i.detalhe).includes(b)));
}

/** A lista em grupos por mês (a ordem dos itens é mantida). */
export function porMesDaBiblioteca(itens: readonly ItemDaBiblioteca[]): { mes: string; itens: ItemDaBiblioteca[] }[] {
  const grupos: { mes: string; itens: ItemDaBiblioteca[] }[] = [];
  for (const i of itens) {
    const g = grupos[grupos.length - 1];
    if (g && g.mes === i.mes) g.itens.push(i); else grupos.push({ mes: i.mes, itens: [i] });
  }
  return grupos;
}

/** Os itens de um mês em blocos por pasta, na ordem das pastas do alto (a ordem dentro do bloco é mantida). */
export function porPastaDaBiblioteca(itens: readonly ItemDaBiblioteca[]): { pasta: PastaDaBiblioteca; itens: ItemDaBiblioteca[] }[] {
  return PASTAS_DA_BIBLIOTECA.map(p => ({ pasta: p.id, itens: itens.filter(i => i.pasta === p.id) })).filter(b => b.itens.length);
}

/** O que o cliente mandou, com a data do nome legível: "Fatura_20260101" → "Fatura 01/01/2026". */
export const nomeDoEnviado = (nome: string) => nome.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/(?<!\d)(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g, '$3/$2/$1').replace(/_+/g, ' ').trim();

/** a partir de quantos iguais a lista junta */
const IGUAIS_PARA_JUNTAR = 3;
/** O nome sem os números, as datas e a pontuação do fim: "Fatura 01/01/2026" → "Fatura", "DANFE 1842" → "DANFE". */
const semNumeros = (nome: string) => nome.replace(/\(\d+\)/g, ' ').replace(/\d+([\s./-]*\d+)*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–.,nº°]+(?=\s)|[\s\-–.,/]+(nº|n°)?$/gi, '').trim();

/**
 * Os documentos iguais de um bloco numa linha só (28/12/2026: "docs iguais se juntam"): três ou mais do mesmo formato em que só muda
 * o número ou a data. O grupo fica no lugar do primeiro. As guias nunca se juntam: cada uma tem o seu valor para pagar.
 */
export function juntarIguais(itens: readonly ItemDaBiblioteca[]): ({ nome: string; chave: string; itens: ItemDaBiblioteca[] } | ItemDaBiblioteca)[] {
  const por = new Map<string, ItemDaBiblioteca[]>();
  const chaveDe = (i: ItemDaBiblioteca) => {
    const base = semNumeros(i.nome);
    return i.pasta === 'guias' || !i.abre || i.recusado || base === i.nome || base.replace(/[^\p{L}]/gu, '').length < 3 ? '' : semAcento(base) + '|' + i.formato;
  };
  for (const i of itens) { const k = chaveDe(i); if (k) por.set(k, [...(por.get(k) ?? []), i]); }
  const saida: ReturnType<typeof juntarIguais> = [];
  const feitos = new Set<string>();
  for (const i of itens) {
    const k = chaveDe(i), g = por.get(k);
    if (!g || g.length < IGUAIS_PARA_JUNTAR) { saida.push(i); continue; }
    if (feitos.has(k)) continue;
    feitos.add(k);
    saida.push({ nome: semNumeros(i.nome), chave: 'iguais-' + i.pasta + '-' + i.mes + '-' + k, itens: [...g].sort((a, b) => (a.arquivo ?? a.nome).localeCompare(b.arquivo ?? b.nome, 'pt-BR', { numeric: true })) });
  }
  return saida;
}

/**
 * Os nomes dos arquivos dentro do .zip (13/11/2026: "baixar vários de uma vez"): sem barra nem caractere que o Windows
 * recusa, e sem repetir (o segundo "Recibo.pdf" vira "Recibo (2).pdf"; a comparação ignora maiúsculas).
 */
export function nomesParaOZip(nomes: readonly string[]): string[] {
  const usados = new Set<string>();
  return nomes.map(bruto => {
    // eslint-disable-next-line no-control-regex -- os caracteres de controle também saem do nome (o Windows recusa)
    const limpo = (bruto.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()) || 'arquivo';
    const ponto = limpo.lastIndexOf('.');
    const base = ponto > 0 ? limpo.slice(0, ponto) : limpo;
    const ext = ponto > 0 ? limpo.slice(ponto) : '';
    let nome = limpo;
    for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = base + ' (' + n + ')' + ext;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

/** O nome do .zip: "Documentos <empresa> <mês>.zip" (o mês por extenso quando é de um mês só; "Guias", "Folha"…). */
export function nomeDoZip(empresa: string, mes?: string, oQue = 'Documentos'): string {
  const quem = empresa.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const quando = mes ? ' ' + formatos.capital(formatos.rot(mes).toLowerCase()) : '';
  return (oQue + ' ' + quem + quando).replace(/\s+/g, ' ').trim() + '.zip';
}

/**
 * A linha de baixo enxuta da Central (16/11/2026: o dono apresentou a área e ouviu "muita informação"). Tira da linha
 * de baixo o que já está na mesma linha ou no título do mês: o vencimento ("vence em 24/11" — a data já está na coluna),
 * o "referente a 10/2026" (é o mês do grupo), o "recebido pelo escritório em …" (a Central põe só "recebido"), o número e a
 * série da nota (o número já está no nome), o código interno do funcionário no DP ("f2") e o que repete o nome
 * ("Folha de pagamento" em "Folha de pagamento 10-2026"). Da guia fica só o valor. O detalhe completo continua no item (a busca usa ele); vazio = sem linha de baixo.
 */
export function detalheCurto(i: Pick<ItemDaBiblioteca, 'pasta' | 'nome' | 'detalhe'>): string {
  const nome = semAcento(i.nome);
  return i.detalhe.split(' · ')
    .map(s => s.replace(/ nº \d+$/, '').trim())
    // do DP só a categoria e o valor da guia: o segundo pedaço é o id interno do funcionário ("f2"), não o nome
    .filter((s, n) => s && (i.pasta !== 'dp' || n === 0 || s.startsWith('R$'))
      && !/^(vence em|referente a|recebido pelo escritório em|série) /.test(s)
      && !nome.includes(semAcento(s))
      && (i.pasta !== 'guias' || s.startsWith('R$')))
    .join(' · ');
}
