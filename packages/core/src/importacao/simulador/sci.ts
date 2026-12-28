// O SCI de mentira: Integrações › Importações › Lançamentos contábeis via planilha, com o gerador "nads" (código 13)
// cadastrado pelo escritório (docs/sci/05, fase 0): linha inicial 2, descartar 1 linha no fim, colunas
//
//   A Data · B Débito · C Crédito · D Valor principal · E Histórico · F Complemento · G Documento · H Lote ·
//   I CNPJ da filial · J Participante a débito · K Participante a crédito   (L em diante: sem campo, ignoradas)
//
// Na tela: a empresa, a data inicial e a final, o gerador e o arquivo; F12. O que vem de verdade: o layout, o "descartar
// 1" (sem a linha Total, o último lançamento some) e a conta aceita pelo código curto, pelo apelido ou pela classificação
// (testado na 583 em 23/11/2026). As recusas são SIMULADAS (ver comum.ts): o SCI importa as linhas boas, aponta as
// inconsistências e deixa as outras numa planilha naoimportados_, que aqui sai no mesmo layout com o motivo.
// O SCI não barra a mesma planilha duas vezes: entra em dobro e se corrige pelo balancete (excluirLote).
import * as XLSX from 'xlsx';
import {
  SIMULADO, acharConta, centavosDaCelula, dataDaCelula, lerLivro, linhaVazia, linhasDaPrimeiraAba, somarNosSaldos,
  textoDaCelula, type ContaSimulada, type LancamentoLido, type LinhaRecusada, type Saldos,
} from './comum';

/** As colunas A a K do gerador nads (os nomes dos campos do SCI). */
export const COLUNAS_DO_GERADOR_NADS = [
  'Data', 'Débito', 'Crédito', 'Valor principal', 'Histórico', 'Complemento', 'Documento', 'Lote', 'CNPJ da filial',
  'Participante a débito', 'Participante a crédito',
] as const;

/** A configuração do gerador (o que se cadastra uma vez no SCI). */
export interface GeradorSci {
  linhaInicial: number;
  descartarNoFim: number;
}
export const GERADOR_NADS: GeradorSci = { linhaInicial: 2, descartarNoFim: 1 };
/** O gerador para a planilha que o nads gera hoje, sem a linha Total (docs/sci/02, 26/11/2026): não descarta nada (28/12/2026). */
export const GERADOR_NADS_SEM_TOTAL: GeradorSci = { linhaInicial: 2, descartarNoFim: 0 };

/** O lote cabe em 10 letras no SCI. */
export const TAMANHO_DO_LOTE_SCI = 10;

export interface EmpresaNoSci {
  nome?: string;
  /** o CNPJ da matriz (com ou sem máscara) */
  cnpj: string;
  /** os CNPJs das filiais ligadas, que também valem na coluna I */
  filiais?: readonly string[];
  /** o plano padrão do plano de contabilização da empresa; sem plano, qualquer conta entra */
  plano?: readonly ContaSimulada[];
  /** os códigos do plano de históricos; sem a lista, qualquer código entra */
  historicos?: readonly string[];
}

export interface LancamentoNoSci extends LancamentoLido {
  /** a conta resolvida no plano (o código curto), ou como veio sem plano */
  contaDebito: string;
  contaCredito: string;
  lote: string;
  cnpjFilial: string;
  participanteDebito: string;
  participanteCredito: string;
}

export interface ImportacaoNoSciSimulada {
  /** entrou alguma linha */
  ok: boolean;
  importados: LancamentoNoSci[];
  recusados: LinhaRecusada[];
  /** as inconsistências como a tela mostra (uma por linha recusada) */
  inconsistencias: string[];
  /** a planilha das linhas que não entraram (null se todas entraram) */
  naoImportados: Uint8Array | null;
  /** quantas linhas o gerador descartou no fim (a do Total) e o que tinha nelas */
  descartadas: { linha: number; texto: string }[];
}

const so = (s: string) => s.replace(/\D/g, '');
const br = (iso: string) => iso.slice(8) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
/** O texto da linha como a pessoa vê no Excel (a data em dd/mm/aaaa, não o número de série). */
const textoDaLinha = (l: readonly unknown[]) => l.map((c, i) => (i === 0 && dataDaCelula(c) ? br(dataDaCelula(c)) : textoDaCelula(c))).filter(Boolean).join(' | ');

function documentoValido(doc: string): boolean {
  const d = so(doc);
  if (d.length === 14) {
    if (/^(\d)\1+$/.test(d)) return false;
    const dv = (n: number) => {
      const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const r = pesos.reduce((s, p, i) => s + p * +d[i], 0) % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv(12) === +d[12] && dv(13) === +d[13];
  }
  if (d.length === 11) {
    if (/^(\d)\1+$/.test(d)) return false;
    const dv = (n: number) => {
      const r = (Array.from({ length: n }, (_, i) => +d[i] * (n + 1 - i)).reduce((a, b) => a + b, 0) * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return dv(9) === +d[9] && dv(10) === +d[10];
  }
  return false;
}

/** Lê a planilha pelo gerador e confere cada linha contra a empresa e o período informados na tela. */
export function lerPlanilhaDoSci(
  bytes: Uint8Array,
  tela: { empresa: EmpresaNoSci; dataInicial: string; dataFinal: string; gerador?: GeradorSci },
): { importados: LancamentoNoSci[]; recusados: (LinhaRecusada & { celulas: unknown[] })[]; descartadas: { linha: number; texto: string }[] } {
  const g = tela.gerador ?? GERADOR_NADS;
  const todas = linhasDaPrimeiraAba(lerLivro(bytes));
  let fim = todas.length;
  while (fim > 0 && linhaVazia(todas[fim - 1])) fim--;
  const corte = Math.max(g.linhaInicial - 1, fim - g.descartarNoFim);
  const descartadas = todas.slice(corte, fim).map((l, i) => ({ linha: corte + i + 1, texto: textoDaLinha(l) }));
  const emp = tela.empresa;
  const cnpjs = new Set([emp.cnpj, ...(emp.filiais || [])].map(so));
  const importados: LancamentoNoSci[] = [];
  const recusados: (LinhaRecusada & { celulas: unknown[] })[] = [];
  for (let i = g.linhaInicial - 1; i < corte; i++) {
    const l = todas[i];
    if (linhaVazia(l)) continue;
    const lido: LancamentoLido = {
      linha: i + 1, data: dataDaCelula(l[0]), debito: textoDaCelula(l[1]), credito: textoDaCelula(l[2]),
      valor: centavosDaCelula(l[3]), historico: textoDaCelula(l[4]), complemento: textoDaCelula(l[5]), documento: textoDaCelula(l[6]),
    };
    const lote = textoDaCelula(l[7]);
    const cnpjFilial = textoDaCelula(l[8]);
    const partD = textoDaCelula(l[9]);
    const partC = textoDaCelula(l[10]);
    const motivos: string[] = [];
    if (!lido.data) motivos.push('data inválida (' + (textoDaCelula(l[0]) || 'vazia') + ')');
    else if (lido.data < tela.dataInicial || lido.data > tela.dataFinal) motivos.push('data ' + br(lido.data) + ' fora do período ' + br(tela.dataInicial) + ' a ' + br(tela.dataFinal));
    if (!(lido.valor > 0)) motivos.push('valor inválido (' + (textoDaCelula(l[3]) || 'vazio') + ')');
    if (!lido.debito && !lido.credito) motivos.push('sem conta de débito e de crédito');
    let contaD = lido.debito, contaC = lido.credito;
    if (emp.plano) {
      const resolver = (lado: string, cod: string, part: string): string => {
        if (!cod) return '';
        const c = acharConta(emp.plano!, cod, { classificacao: true, apelido: true });
        if (!c) { motivos.push('a conta de ' + lado + ' ' + cod + ' não existe no plano'); return cod; }
        if (c.analitica === false) motivos.push('a conta de ' + lado + ' ' + cod + ' é sintética');
        if (c.pedeParticipante && !part) motivos.push('a conta de ' + lado + ' ' + cod + ' pede o participante');
        return c.codigo;
      };
      contaD = resolver('débito', lido.debito, partD);
      contaC = resolver('crédito', lido.credito, partC);
    }
    if (contaD && contaD === contaC) motivos.push('débito e crédito na mesma conta');
    if (!lido.historico) motivos.push('sem histórico');
    else if (emp.historicos && !emp.historicos.includes(lido.historico)) motivos.push('o histórico ' + lido.historico + ' não existe no plano de históricos');
    if (lote.length > TAMANHO_DO_LOTE_SCI) motivos.push('o lote "' + lote + '" passa de ' + TAMANHO_DO_LOTE_SCI + ' letras');
    // a coluna I pode vir vazia (o nads não manda o CNPJ desde 27/11/2026); preenchida, tem de ser da empresa (28/12/2026)
    if (cnpjFilial && !cnpjs.has(so(cnpjFilial))) motivos.push('o CNPJ ' + cnpjFilial + ' não é da empresa nem de uma filial dela');
    for (const [lado, p] of [['débito', partD], ['crédito', partC]] as const) {
      if (p && !documentoValido(p)) motivos.push('o participante a ' + lado + ' ' + p + ' não é CNPJ nem CPF válido');
    }
    if (motivos.length) recusados.push({ linha: lido.linha, motivos: motivos.map(m => SIMULADO + m), celulas: l.slice(0, 11) });
    else importados.push({ ...lido, contaDebito: contaD, contaCredito: contaC, lote, cnpjFilial, participanteDebito: partD, participanteCredito: partC });
  }
  return { importados, recusados, descartadas };
}

function planilhaDosNaoImportados(recusados: readonly (LinhaRecusada & { celulas: unknown[] })[]): Uint8Array {
  const aoa: unknown[][] = [[...COLUNAS_DO_GERADOR_NADS, 'Linha', 'Motivo']];
  for (const r of recusados) {
    const c = [...r.celulas];
    while (c.length < 11) c.push('');
    aoa.push([...c, r.linha, r.motivos.join('; ')]);
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'naoimportados');
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer);
}

export class SimuladorSci {
  private readonly empresas: Map<string, EmpresaNoSci>;
  private readonly guardados: (LancamentoNoSci & { empresa: string })[] = [];

  /** As empresas pelo código do SCI. */
  constructor(empresas: Record<string, EmpresaNoSci>) {
    this.empresas = new Map(Object.entries(empresas));
  }

  /** A tela da importação: a empresa, as datas, o gerador (o nads, sem dizer) e o arquivo; F12. */
  importar(p: { empresa: string; dataInicial: string; dataFinal: string; planilha: Uint8Array; gerador?: GeradorSci }): ImportacaoNoSciSimulada {
    const emp = this.empresas.get(p.empresa);
    if (!emp) throw new Error(SIMULADO + 'a empresa ' + p.empresa + ' não existe no SCI');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dataInicial) || !/^\d{4}-\d{2}-\d{2}$/.test(p.dataFinal) || p.dataInicial > p.dataFinal) {
      throw new Error(SIMULADO + 'o período ' + p.dataInicial + ' a ' + p.dataFinal + ' é inválido');
    }
    const { importados, recusados, descartadas } = lerPlanilhaDoSci(p.planilha, { empresa: emp, dataInicial: p.dataInicial, dataFinal: p.dataFinal, gerador: p.gerador });
    for (const l of importados) this.guardados.push({ ...l, empresa: p.empresa });
    return {
      ok: importados.length > 0,
      importados,
      recusados: recusados.map(({ linha, motivos }) => ({ linha, motivos })),
      inconsistencias: recusados.map(r => 'Linha ' + r.linha + ': ' + r.motivos.join('; ')),
      naoImportados: recusados.length ? planilhaDosNaoImportados(recusados) : null,
      descartadas,
    };
  }

  /** Os lançamentos da empresa (a consulta de lançamentos), com o filtro de lote opcional. */
  lancamentos(empresa: string, lote?: string): readonly LancamentoNoSci[] {
    return this.guardados.filter(l => l.empresa === empresa && (lote == null || l.lote === lote));
  }

  /** A consulta de lançamentos filtrada pelo lote › excluir (o jeito de refazer o que o nads mandou). Devolve quantos saíram. */
  excluirLote(empresa: string, lote: string): number {
    let n = 0;
    for (let i = this.guardados.length - 1; i >= 0; i--) {
      if (this.guardados[i].empresa === empresa && this.guardados[i].lote === lote) { this.guardados.splice(i, 1); n++; }
    }
    return n;
  }

  /** O balancete: o saldo de cada conta (débito positivo), pelo código curto. */
  saldos(empresa: string): Saldos {
    const s = new Map<string, number>();
    for (const l of this.lancamentos(empresa)) somarNosSaldos(s, l.contaDebito, l.contaCredito, l.valor);
    return s;
  }
}
