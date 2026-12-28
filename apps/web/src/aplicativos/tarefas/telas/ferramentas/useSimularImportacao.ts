// O ViewModel do Simular importação (17/12/2026, "uma tela no nads"): a pessoa escolhe a planilha (a de 10 colunas do
// Alterdata ou a do gerador nads do SCI), o plano de contas se quiser, e vê o que entraria, o que seria recusado e por
// quê, antes de importar de verdade. Roda no navegador com o simulador do core: nada vai ao banco nem ao robô.
import { empresas, importacao } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';

export type SistemaContabil = 'alterdata' | 'sci';

export const SISTEMAS: { valor: SistemaContabil; rotulo: string }[] = [
  { valor: 'alterdata', rotulo: 'Alterdata' },
  { valor: 'sci', rotulo: 'SCI' },
];

export interface LinhaSimulada {
  linha: number;
  data: string;
  debito: string;
  credito: string;
  /** centavos */
  valor: number;
  complemento: string;
}

export interface ResultadoDaSimulacao {
  sistema: SistemaContabil;
  ok: boolean;
  /** o que o sistema mostrou no fim (a trava, "Não teve importação…") */
  mensagens: string[];
  importados: LinhaSimulada[];
  recusados: { linha: number; motivos: string[] }[];
  /** centavos dos importados, por lado */
  debito: number;
  credito: number;
  /** SCI: as linhas que o gerador descartou no fim (a do Total) */
  descartadas: { linha: number; texto: string }[];
  /** Alterdata: a pergunta do Liberar ('' se não perguntaria) */
  perguntaAoLiberar: string;
  /** SCI: a planilha das linhas que não entraram */
  naoImportados: Uint8Array | null;
  /** SCI: o CNPJ que veio da primeira linha (quando a pessoa não escreveu) */
  cnpjDaPlanilha: string;
}

const bytesDo = async (f: File) => new Uint8Array(await f.arrayBuffer());
const semExtensao = (nome: string) => nome.replace(/\.[^.]+$/, '');
const linhaSimulada = (l: importacao.LancamentoLido): LinhaSimulada =>
  ({ linha: l.linha, data: l.data, debito: l.debito, credito: l.credito, valor: l.valor, complemento: l.complemento });

/** O CNPJ da coluna I da primeira linha de lançamento (linha 2), para quando a pessoa não escreve o da empresa. */
function cnpjDaPrimeiraLinha(bytes: Uint8Array): string {
  const linhas = importacao.linhasDaPrimeiraAba(importacao.lerLivro(bytes));
  return importacao.textoDaCelula(linhas[1]?.[8]);
}

export function useSimularImportacao() {
  const { aviso } = useRetorno();
  const [sistema, setSistemaBruto] = useState<SistemaContabil>('alterdata');
  const [planilha, setPlanilhaBruta] = useState<File | null>(null);
  const [planoArquivo, setPlanoArquivo] = useState<File | null>(null);
  const [plano, setPlano] = useState<importacao.ContaSimulada[] | null>(null);
  const [trava, setTrava] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [dataInicial, setDataInicial] = useState('');
  const [dataFinal, setDataFinal] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoDaSimulacao | null>(null);

  function setSistema(s: SistemaContabil) {
    setSistemaBruto(s);
    setResultado(null);
  }

  function setPlanilha(f: File | null) {
    setPlanilhaBruta(f);
    setResultado(null);
  }

  async function escolherPlano(f: File | null) {
    setPlanoArquivo(f);
    setResultado(null);
    if (!f) return setPlano(null);
    try {
      const lido = empresas.cadastro.lerPlanoDeContas(empresas.cadastro.lerPlanilhaDoPlano(await f.arrayBuffer(), f.name));
      if (lido.erro) {
        setPlanoArquivo(null);
        setPlano(null);
        return aviso({ tom: 'erro', titulo: 'Não entendi esse plano de contas', texto: lido.erro });
      }
      setPlano(lido.contas.map(c => ({ codigo: c.codigo, classificacao: c.classificacao, nome: c.nome, analitica: !c.sintetica })));
    } catch (e) {
      // arquivo corrompido: a leitura da planilha lança erro
      setPlanoArquivo(null);
      setPlano(null);
      aviso({ tom: 'erro', titulo: 'Não entendi esse plano de contas', texto: e instanceof Error ? e.message : undefined });
    }
  }

  function simularAlterdata(bytes: Uint8Array): ResultadoDaSimulacao {
    const alt = new importacao.SimuladorAlterdata({ 1: { plano: plano ?? undefined, trava: trava || undefined } });
    const r = alt.importar({ codigo: 1, lote: 'simulação', planilha: bytes });
    const lote = alt.lotes(1)[0];
    return {
      sistema: 'alterdata', ok: r.ok, mensagens: r.ok ? [] : r.mensagens.length ? r.mensagens : [r.erro],
      importados: r.importados.map(linhaSimulada), recusados: r.recusados,
      debito: lote?.debito ?? 0, credito: lote?.credito ?? 0, descartadas: [],
      perguntaAoLiberar: r.lote ? alt.liberar(r.lote, false).pergunta : '', naoImportados: null, cnpjDaPlanilha: '',
    };
  }

  function simularSci(bytes: Uint8Array): ResultadoDaSimulacao {
    const daPlanilha = cnpj.trim() ? '' : cnpjDaPrimeiraLinha(bytes);
    const sci = new importacao.SimuladorSci({ '1': { cnpj: cnpj.trim() || daPlanilha, plano: plano ?? undefined } });
    const r = sci.importar({ empresa: '1', dataInicial: dataInicial || '1900-01-01', dataFinal: dataFinal || '2100-12-31', planilha: bytes,
      // a planilha de hoje vai sem a linha Total (28/12/2026)
      gerador: importacao.GERADOR_NADS_SEM_TOTAL });
    return {
      sistema: 'sci', ok: r.ok, mensagens: r.ok ? [] : ['Nenhuma linha entraria.'],
      importados: r.importados.map(linhaSimulada), recusados: r.recusados,
      debito: r.importados.filter(l => l.debito).reduce((s, l) => s + l.valor, 0),
      credito: r.importados.filter(l => l.credito).reduce((s, l) => s + l.valor, 0),
      descartadas: r.descartadas, perguntaAoLiberar: '', naoImportados: r.naoImportados, cnpjDaPlanilha: daPlanilha,
    };
  }

  async function simular() {
    if (!planilha) return;
    if (sistema === 'sci' && dataInicial && dataFinal && dataInicial > dataFinal) {
      return aviso({ tom: 'info', titulo: 'O período está trocado', texto: 'A data inicial vem antes da final.' });
    }
    setOcupado(true);
    try {
      const bytes = await bytesDo(planilha);
      setResultado(sistema === 'alterdata' ? simularAlterdata(bytes) : simularSci(bytes));
    } catch (e) {
      setResultado(null);
      aviso({ tom: 'erro', titulo: 'Não consegui ler a planilha.', texto: e instanceof Error ? e.message : undefined });
    } finally {
      setOcupado(false);
    }
  }

  function baixarNaoImportados() {
    if (!resultado?.naoImportados || !planilha) return;
    baixarBytes(resultado.naoImportados, 'naoimportados_' + semExtensao(planilha.name) + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  return {
    sistema, setSistema, planilha, setPlanilha, planoArquivo, plano, escolherPlano: (f: File | null) => void escolherPlano(f),
    // mudou um valor da simulação: o resultado de antes não vale mais
    trava, setTrava: (v: string) => { setTrava(v); setResultado(null); },
    cnpj, setCnpj: (v: string) => { setCnpj(v); setResultado(null); },
    dataInicial, setDataInicial: (v: string) => { setDataInicial(v); setResultado(null); },
    dataFinal, setDataFinal: (v: string) => { setDataFinal(v); setResultado(null); },
    ocupado, simular: () => void simular(), resultado, baixarNaoImportados,
  };
}
