// O Alterdata Contábil de mentira: Lançamentos › Importação financeira › a empresa › Criar novo Lote › a planilha ›
// "Importação Personalizada - Excel" › Concluir, como o robô do servidor faz (robo/alterdata_importar.py), e depois o
// Liberar do lote. A planilha é o .xls de 10 colunas do nads (creditor/arquivos/gerar.ts), sem cabeçalho:
//
//   linhas 1 a 4 vazias · A (vazia) · B Débito · C Crédito · D Data · E Valor · F Cód. histórico · G Complemento ·
//   H e I (vazias) · J Nota
//
// O que vem de verdade: a trava contábil (qualquer linha com data menor ou igual à trava e nada entra: "Não teve
// importação de lançamentos"), a pergunta da diferença ao liberar, e as travas do robô (empresa, lote, planilha vazia, a
// mesma planilha duas vezes na mesma empresa). O resto é SIMULADO (ver comum.ts).
import {
  SIMULADO, acharConta, centavosDaCelula, dataDaCelula, lerLivro, linhaVazia, linhasDaPrimeiraAba, somarNosSaldos,
  textoDaCelula, type ContaSimulada, type LancamentoLido, type LinhaRecusada, type Saldos,
} from './comum';

/** As 4 linhas vazias antes dos lançamentos. */
export const LINHAS_ANTES_NO_ALTERDATA = 4;

/** O texto que o Alterdata mostrou na 292 (06/11/2026) quando havia lançamento na trava. */
export const MENSAGEM_DA_TRAVA = (n: number) =>
  'Linhas do arquivo que apresentaram lançamentos com data menor ou igual a data de trava contábil: ' + n + '.';
export const NAO_TEVE_IMPORTACAO = 'Não teve importação de lançamentos.';
/** A pergunta do Liberar (vista na 429 em 16/12/2026). */
export const PERGUNTA_DA_DIFERENCA = 'Valor a débito difere do valor a crédito. Deseja continuar?';

/** O tamanho mínimo que o robô aceita (robo/alterdata-fila.js: menos que isso é "a planilha veio vazia"). */
const MINIMO_DE_BYTES = 512;

export interface EmpresaNoAlterdata {
  nome?: string;
  /** sem plano, qualquer conta entra */
  plano?: readonly ContaSimulada[];
  /** aaaa-mm-dd: lançamento com data menor ou igual não entra (e derruba a importação inteira) */
  trava?: string;
}

export interface LeituraDoAlterdata {
  lancamentos: LancamentoLido[];
  recusados: LinhaRecusada[];
}

/** Lê a planilha como o layout "Importação Personalizada - Excel" e confere cada linha (sem trava; ela vale no todo). */
export function lerPlanilhaDoAlterdata(bytes: Uint8Array, plano?: readonly ContaSimulada[]): LeituraDoAlterdata {
  const linhas = linhasDaPrimeiraAba(lerLivro(bytes));
  const lancamentos: LancamentoLido[] = [];
  const recusados: LinhaRecusada[] = [];
  for (let i = LINHAS_ANTES_NO_ALTERDATA; i < linhas.length; i++) {
    const l = linhas[i];
    if (linhaVazia(l)) continue;
    const lido: LancamentoLido = {
      linha: i + 1, data: dataDaCelula(l[3]), debito: textoDaCelula(l[1]), credito: textoDaCelula(l[2]),
      valor: centavosDaCelula(l[4]), historico: textoDaCelula(l[5]), complemento: textoDaCelula(l[6]), documento: textoDaCelula(l[9]),
    };
    const motivos: string[] = [];
    if (textoDaCelula(l[0])) motivos.push('a coluna A não é lida (o débito vai na B)');
    if (!lido.data) motivos.push('data inválida (' + (textoDaCelula(l[3]) || 'vazia') + ')');
    if (!(lido.valor > 0)) motivos.push('valor inválido (' + (textoDaCelula(l[4]) || 'vazio') + ')');
    if (!lido.debito && !lido.credito) motivos.push('sem conta de débito e de crédito');
    if (lido.debito && lido.debito === lido.credito) motivos.push('débito e crédito na mesma conta');
    if (plano) {
      for (const [lado, cod] of [['débito', lido.debito], ['crédito', lido.credito]] as const) {
        if (!cod) continue;
        const c = acharConta(plano, cod, { classificacao: false, apelido: false });
        if (!c) motivos.push('a conta de ' + lado + ' ' + cod + ' não existe no plano');
        else if (c.analitica === false) motivos.push('a conta de ' + lado + ' ' + cod + ' é sintética');
      }
    }
    if (motivos.length) recusados.push({ linha: lido.linha, motivos: motivos.map(m => SIMULADO + m) });
    else lancamentos.push(lido);
  }
  return { lancamentos, recusados };
}

/** O que o robô devolve (o RESULTADO do alterdata_importar.py, mais o que o simulador sabe a mais). */
export interface ImportacaoNoAlterdataSimulada {
  ok: boolean;
  erro: string;
  /** o que o Alterdata mostrou (a janela "Resultado da operação" e as mensagens com OK) */
  mensagens: string[];
  importados: LancamentoLido[];
  recusados: LinhaRecusada[];
  /** a importação igual que já estava lá (o robô não importa de novo) */
  mesmoQue: string;
  /** o id do lote criado ('' se nada entrou) */
  lote: string;
}

export interface LoteNoAlterdata {
  id: string;
  codigo: number;
  descricao: string;
  lancamentos: LancamentoLido[];
  liberado: boolean;
  /** centavos */
  debito: number;
  credito: number;
}

export interface LiberacaoSimulada {
  liberado: boolean;
  /** a pergunta que o Alterdata fez ('' se não perguntou) */
  pergunta: string;
  /** débito − crédito, em centavos */
  diferenca: number;
}

/** Um impressão digital curta da planilha (o robô usa sha256; aqui basta saber se é a mesma). */
function digital(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  return (h >>> 0).toString(16) + '-' + bytes.length;
}

export class SimuladorAlterdata {
  private readonly empresas: Map<number, EmpresaNoAlterdata>;
  private readonly lotesGuardados: LoteNoAlterdata[] = [];
  private readonly importadas = new Map<string, string>();
  private seq = 0;

  constructor(empresas: Record<number, EmpresaNoAlterdata>) {
    this.empresas = new Map(Object.entries(empresas).map(([k, v]) => [Number(k), v]));
  }

  /** O pedido de importação ({codigo, lote, planilha}), do jeito que o robô do servidor recebe. */
  importar(p: { codigo: number; lote: string; planilha: Uint8Array }): ImportacaoNoAlterdataSimulada {
    const base: ImportacaoNoAlterdataSimulada = { ok: false, erro: '', mensagens: [], importados: [], recusados: [], mesmoQue: '', lote: '' };
    const falhar = (erro: string, extra: Partial<ImportacaoNoAlterdataSimulada> = {}) => ({ ...base, ...extra, erro });
    if (!Number.isInteger(p.codigo) || p.codigo <= 0) return falhar('código da empresa inválido');
    const lote = String(p.lote || '').trim();
    if (!lote) return falhar('sem o nome do lote');
    if (p.planilha.length < MINIMO_DE_BYTES) return falhar('a planilha veio vazia');
    const emp = this.empresas.get(p.codigo);
    if (!emp) return falhar(SIMULADO + 'o Alterdata mostrou uma mensagem ao escolher a empresa ' + p.codigo + ': empresa não cadastrada');
    const dig = p.codigo + ':' + digital(p.planilha);
    const ja = this.importadas.get(dig);
    if (ja) {
      const l = this.lotesGuardados.find(x => x.id === ja);
      return { ...base, ok: true, mesmoQue: ja, mensagens: ['esta mesma planilha já foi importada nesta empresa (lote "' + (l?.descricao || '') + '"); não importei de novo'] };
    }
    let leitura: LeituraDoAlterdata;
    try {
      leitura = lerPlanilhaDoAlterdata(p.planilha, emp.plano);
    } catch (e) {
      return falhar(SIMULADO + 'o Alterdata não abriu a planilha: ' + (e instanceof Error ? e.message : String(e)));
    }
    const { lancamentos, recusados } = leitura;
    const naTrava = emp.trava ? lancamentos.filter(l => l.data <= emp.trava!).length : 0;
    if (naTrava) {
      const mensagens = [MENSAGEM_DA_TRAVA(naTrava), NAO_TEVE_IMPORTACAO];
      return falhar('o Alterdata não importou: ' + mensagens.join(' '), { mensagens, recusados });
    }
    if (!lancamentos.length) {
      const mensagens = [...(recusados.length ? [SIMULADO + 'Linhas recusadas: ' + recusados.length + '.'] : []), NAO_TEVE_IMPORTACAO];
      return falhar('o Alterdata não importou: ' + mensagens.join(' '), { mensagens, recusados });
    }
    const id = 'lote-' + ++this.seq;
    const debito = lancamentos.filter(l => l.debito).reduce((s, l) => s + l.valor, 0);
    const credito = lancamentos.filter(l => l.credito).reduce((s, l) => s + l.valor, 0);
    this.lotesGuardados.push({ id, codigo: p.codigo, descricao: lote.slice(0, 60), lancamentos, liberado: false, debito, credito });
    this.importadas.set(dig, id);
    const mensagens = [SIMULADO + 'Lançamentos importados: ' + lancamentos.length + '.'];
    if (recusados.length) mensagens.push(SIMULADO + 'Linhas recusadas: ' + recusados.length + '.');
    return { ...base, ok: true, mensagens, importados: lancamentos, recusados, lote: id };
  }

  /** O Liberar do lote. Com diferença, o Alterdata pergunta; `responderSim` é a resposta (o robô responde Sim). */
  liberar(id: string, responderSim = true): LiberacaoSimulada {
    const l = this.lotesGuardados.find(x => x.id === id);
    if (!l) throw new Error('o lote ' + id + ' não existe');
    const diferenca = l.debito - l.credito;
    const pergunta = diferenca ? PERGUNTA_DA_DIFERENCA : '';
    if (!pergunta || responderSim) l.liberado = true;
    return { liberado: l.liberado, pergunta, diferenca };
  }

  lotes(codigo?: number): readonly LoteNoAlterdata[] {
    return this.lotesGuardados.filter(l => codigo == null || l.codigo === codigo);
  }

  /** Apaga o lote inteiro (o que se faz no Alterdata para refazer uma importação). */
  excluirLote(id: string): void {
    const i = this.lotesGuardados.findIndex(x => x.id === id);
    if (i < 0) throw new Error('o lote ' + id + ' não existe');
    this.lotesGuardados.splice(i, 1);
    for (const [k, v] of this.importadas) if (v === id) this.importadas.delete(k);
  }

  /** O saldo de cada conta da empresa (débito positivo), de todos os lotes ou só dos liberados. */
  saldos(codigo: number, soLiberados = false): Saldos {
    const s = new Map<string, number>();
    for (const l of this.lotes(codigo)) {
      if (soLiberados && !l.liberado) continue;
      for (const x of l.lancamentos) somarNosSaldos(s, x.debito, x.credito, x.valor);
    }
    return s;
  }
}
