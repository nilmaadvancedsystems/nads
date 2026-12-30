// ViewModel do módulo DEFIS (07/12/2026: "coloca como modulo"; "a pessoa vai pesquisar a empresa e vai ter la a planilha no
// formato nads e vai poder baixar em excel"): a empresa (a busca da barra) e o ano; os balancetes
// e o razão que o robô guardou do backup do Alterdata viram a planilha. A tela mostra a própria planilha que se baixa.
// Só o aluguel e o parcelamento se digitam aqui, e ficam gravados (useJanelaDoDigitado.ts).
import { defis, entregas, formatos, tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { baixarBytes } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { tipoDoArquivo } from '../../dados/alterdata';
import { useAlterdata, useRegimesDoEntregas, useRepo } from '../../dados/repo';
import { useModuloAlterdata } from '../contabil/alterdata/useModuloAlterdata';
import { letraDaColuna } from '../drive/VisualizadorDePlanilha';
import { valorDigitado } from '../financeiro/formatosDaNota';

/** o que a pessoa precisa saber antes de usar os números, numa linha só */
export function notaDaDefis(comProblema: readonly string[], comFiscal: boolean, empregados: { inicio: number; fim: number } | null = null): string {
  return (empregados ? 'Empregados: ' + empregados.inicio + ' no começo do ano, ' + empregados.fim + ' no fim. ' : '')
    + (comFiscal ? 'Compras, vendas e duplicatas pelo Fiscal; o resto pelo contábil do Alterdata.' : 'Pelo contábil do Alterdata.')
    + ' Em laranja, o que não tem pagamento lançado (valor apurado ou estimado). Para preencher ou corrigir, clique na célula e digite; o que for digitado fica em azul, e apagar volta o valor calculado.'
    + (comProblema.length ? ' Atenção: o Alterdata tem diferença em ' + comProblema.map(c => c.slice(5) + '/' + c.slice(0, 4)).join(', ') + '.' : '');
}

const MESES = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

type Celulas = defis.DigitadoDaDefis['celulas'];

/** `celulas`: o que estava digitado quando a planilha foi montada */
interface Aberta { chave: string; codigo: number | null; ano: number; celulas: Celulas; bytes: Uint8Array<ArrayBuffer> | null; abas: entregas.AbaDaPlanilha[]; erro: string; doAlterdata: Record<defis.ColunaDigitada, number[]> }

/** um valor só: o sinal ou os parênteses, o R$ e o %, sem conta nem texto */
const UM_VALOR = /^[-(]?\s*(R\$)?\s*-?\s*(\d[\d.]*(,\d*)?|,\d+)\s*%?\s*\)?$/i;

/** O que a pessoa digitou numa célula, como a planilha guarda; null = apagou (volta o valor calculado); undefined = não é um valor. */
export function valorDaCelula(celula: string, texto: string): number | string | null | undefined {
  const t = texto.trim();
  if (!t) return null;
  const tipo = defis.tipoDaCelula(celula);
  if (tipo === 'texto') return t.slice(0, 120);
  if (!UM_VALOR.test(t)) return undefined;
  // "50" ou "50%" é 50%; "0,5" também vale como 50%. Com o sinal %, sempre divide por 100: "1%" é 1% (28/12/2026)
  if (tipo === 'percentual') { const n = valorDigitado(t); return n >= 1 || t.includes('%') ? Math.round(n * 1e4) / 1e6 : n; }
  return (/^\(|-/.test(t) ? -1 : 1) * valorDigitado(t);
}

const textoDaCelula = (celula: string, valor: number | string | undefined) =>
  valor == null ? '' : typeof valor === 'string' ? valor : defis.tipoDaCelula(celula) === 'percentual' ? formatos.brl(valor * 100) + '%' : formatos.brl(valor);

/** A planilha anterior com o que foi digitado depois dela, para a célula não voltar ao valor antigo enquanto remonta. */
export function comODigitadoDepois(abas: entregas.AbaDaPlanilha[], antes: Celulas, agora: Celulas): entregas.AbaDaPlanilha[] {
  const mudou = new Set([...Object.keys(antes), ...Object.keys(agora)].filter(c => antes[c] !== agora[c]));
  if (!mudou.size) return abas;
  return abas.map(a => ({
    ...a,
    linhas: a.linhas.map(l => ({
      ...l,
      celulas: l.celulas.map(c => {
        const celula = a.nome + '!' + letraDaColuna(c.coluna) + l.numero;
        return mudou.has(celula) ? { ...c, texto: textoDaCelula(celula, agora[celula]) } : c;
      }),
    })),
  }));
}

const SEM_VALORES: Aberta['doAlterdata'] = { aluguel: [], parcelamento: [] };

/** a empresa que entrega a DEFIS (07/12/2026: "Sim, só Simples"); sem regime no cadastro, aparece, para não sumir por engano */
export const entregaDefis = (regime: string) => !regime || regime === 'Simples';

/** A empresa aparece se é do Simples hoje ou foi em algum mês do ano passado: quem saiu em janeiro ainda entrega a dele. */
export const apareceNaDefis = (regimeEm: (competencia?: string) => string, esteAno: number) =>
  entregaDefis(regimeEm()) || MESES.some(m => regimeEm(esteAno - 1 + '-' + m) === 'Simples');

/** O ano em que a tela abre: até março, o ano passado, que é o que se entrega; o do endereço, se vier, vale. */
export function anoDeAbertura(hoje: Date, doEndereco: string | null): number {
  const este = hoje.getFullYear(), pedido = Number(/^(\d{4})-\d{2}$/.exec(doEndereco ?? '')?.[1]);
  return pedido === este || pedido === este - 1 ? pedido : hoje.getMonth() < 3 ? este - 1 : este;
}

export function useModuloDefis() {
  useRegimesDoEntregas(); // o regime do Entregas, quando chega
  const esteAno = new Date().getFullYear();
  const [params] = useSearchParams();
  const base = useModuloAlterdata(e => apareceNaDefis(c => tarefas.regimeDaEmpresa(e.codigo, c) || e.regime, esteAno));
  const repo = useRepo();
  const { aviso } = useRetorno();
  const alterdata = useAlterdata();
  const [ano, setAno] = useState(() => anoDeAbertura(new Date(), params.get('c')));
  const [aba, setAba] = useState('DEFIS');
  // a planilha por cima de tudo (07/12/2026: "coloca um botao de tela cheia")
  const [cheia, setCheia] = useState(false);
  const [digitando, setDigitando] = useState(false);
  const [aberta, setAberta] = useState<Aberta | null>(null);

  const lidos = base.codigo == null ? [] : MESES.map(m => alterdata.balancete(base.codigo!, ano + '-' + m));
  const totais = base.codigo == null ? null : alterdata.totaisDoFiscal(base.codigo, ano);
  const dp = base.codigo == null ? null : alterdata.totaisDoDp(base.codigo, ano);
  const digitado = base.codigo == null ? null : alterdata.digitadoDaDefis(base.codigo, ano);
  const carregando = lidos.some(l => !l.carregado) || (!!digitado && !digitado.carregado) || (!!totais && !totais.carregado) || (!!dp && !dp.carregado);
  const dados = lidos.flatMap(l => (l.dados ? [l.dados] : []));
  const nome = base.codigo == null ? '' : repo.listarEmpresas().find(e => Number(e.codigo) === base.codigo)?.nome ?? '';
  // a planilha é montada de novo quando muda a empresa, o ano ou o que o robô gravou
  const semLer = totais?.erro || dp?.erro || '';
  const chave = !carregando && !semLer && (dados.length || totais?.dados || dp?.dados) && nome ? [base.codigo, ano, nome, totais?.versao, dp?.versao, digitado?.versao, ...dados.map(d => d.competencia + d.geradoEm)].join('|') : '';

  useEffect(() => {
    if (!chave) return;
    let valendo = true;
    const desta = { chave, codigo: base.codigo, ano, celulas: digitado?.dados.celulas ?? {} };
    (async () => {
      const contabil = defis.apurarDefis(ano, dados);
      const comFolha = dp?.dados ? defis.comODp(contabil, dp.dados) : contabil;
      const comServicos = totais?.dados?.tomados ? defis.comOsTomados(comFolha, totais.dados.tomados) : comFolha;
      const comDas = totais?.dados?.das ? defis.comODas(comServicos, totais.dados.das) : comServicos;
      const comConsumo = totais?.dados ? defis.comAsContasDeConsumo(comDas, totais.dados.entradas) : comDas;
      const apuracao = digitado ? defis.comODigitado(comConsumo, digitado.dados) : comConsumo;
      const bytes = await defis.preencherPlanilhaDaDefis(await defis.modeloDaDefis(ano), apuracao, { empresa: nome, manterSocios: false, celulas: digitado?.dados.celulas, ...(totais?.dados ? defis.fiscalDosTotais(ano, totais.dados) : {}) });
      const { abas } = await entregas.lerPlanilhaNoNavegador('defis.xlsx', bytes);
      if (valendo) setAberta({ ...desta, bytes, abas, erro: '', doAlterdata: { aluguel: comDas.meses.map(m => m.aluguel), parcelamento: comDas.meses.map(m => m.parcelamento) } });
    })().catch(e => { if (valendo) setAberta({ ...desta, bytes: null, abas: [], erro: e instanceof Error ? e.message : String(e), doAlterdata: SEM_VALORES }); });
    return () => { valendo = false; };
    // a chave resume o ano, o nome e os dados; eles mudam de objeto a cada desenho
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const pronta = aberta && aberta.chave === chave ? aberta : null;
  // enquanto remonta (cada célula digitada muda a chave), segue na tela a última desta empresa e deste ano: sem isso a
  // planilha sumia e a rolagem voltava ao começo. Sem dados (chave vazia já carregada), não fica planilha velha.
  const mostrada = pronta ?? (aberta && aberta.codigo === base.codigo && aberta.ano === ano && (chave || carregando) ? aberta : null);
  const abas = !mostrada ? [] : mostrada === pronta || !digitado?.carregado ? mostrada.abas : comODigitadoDepois(mostrada.abas, mostrada.celulas, digitado.dados.celulas);

  return {
    ...base,
    carregando: base.carregando || carregando || (!!chave && !pronta),
    erro: lidos.find(l => l.erro)?.erro || semLer || pronta?.erro || '',
    ano,
    anos: [esteAno, esteAno - 1].map(String),
    setAno: (a: string) => setAno(Number(a)),
    abas,
    aba: abas.find(a => a.nome === aba) ?? abas[0] ?? null,
    setAba,
    nota: notaDaDefis(dados.filter(d => d.alertaDados).map(d => d.competencia), !!totais?.dados, dp?.dados?.empregados),
    nomeDaEmpresa: nome,
    /** a célula se digita: a regra do banco deixa e a gravação já foi lida (sem isso, gravaria por cima do que não leu) */
    digitavel: (aba: string, endereco: string) => !!digitado?.carregado && !digitado.erro && defis.CELULAS_DIGITAVEIS.has(aba + '!' + endereco),
    async editarCelula(aba: string, endereco: string, texto: string) {
      if (base.codigo == null || !digitado) return;
      const celula = aba + '!' + endereco;
      const valor = valorDaCelula(celula, texto);
      if (valor === undefined) { aviso({ titulo: 'Não salvou', texto: 'Digite só o valor, sem conta nem texto. Exemplo: 150,00', tom: 'erro' }); return; }
      const celulas = { ...digitado.dados.celulas };
      if (valor == null) delete celulas[celula]; else celulas[celula] = valor;
      if (Object.keys(celulas).length > defis.MAXIMO_DE_CELULAS) { aviso({ titulo: 'Não salvou', texto: 'Já há células demais digitadas nesta empresa.', tom: 'erro' }); return; }
      try { await alterdata.guardarDigitado(base.codigo, ano, { ...digitado.dados, celulas }); }
      catch (e) { aviso({ titulo: 'Não salvou', texto: e instanceof Error ? e.message : String(e), tom: 'erro' }); }
    },
    /** o que o Alterdata tem de aluguel e parcelamento, por mês: aparece apagado na janela de digitar */
    doAlterdata: mostrada?.doAlterdata ?? SEM_VALORES,
    digitando,
    abrirDigitar: () => setDigitando(true),
    fecharDigitar: () => setDigitando(false),
    cheia,
    alternarCheia: () => setCheia(x => !x),
    sairDaCheia: () => setCheia(false),
    /** só a planilha já remontada: o Excel não sai sem a última digitação */
    podeBaixar: !!pronta?.bytes,
    baixar() {
      if (!pronta?.bytes) return;
      const arquivo = 'DEFIS ' + ano + ' - ' + base.codigo + '.xlsx';
      baixarBytes(pronta.bytes, arquivo, tipoDoArquivo(arquivo));
    },
    /** o PDF do cliente, em duas páginas (30/12/2026) */
    async baixarParaOCliente() {
      if (!pronta?.bytes) return;
      try {
        const { desenharResumoDoAno } = await import('./resumoDoAnoPdf');
        baixarBytes(new Uint8Array(await desenharResumoDoAno(await defis.numerosDoCliente(pronta.bytes, ano, nome))), 'Resumo do ano ' + ano + ' - ' + base.codigo + '.pdf', 'application/pdf');
      } catch (e) { aviso({ titulo: 'Não baixou', texto: e instanceof Error ? e.message : String(e), tom: 'erro' }); }
    },
  };
}
