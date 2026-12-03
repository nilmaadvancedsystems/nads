// ViewModel do Balancete e Razão do módulo Alterdata (02/12/2026; só no modo desenvolvedor). Os dados chegam prontos: do
// que o robô guardou no banco (rodando local com dados de exemplo, o balancete inventado) ou de um arquivo .json do backup
// aberto na tela, que passa na frente (fica só na memória deste navegador; some ao recarregar).
// A tela nova (03/12/2026: "deixar o mais dinâmico e bonito possível"): o resumo no topo, o balancete em árvore que abre e
// fecha (por grupo ou até um nível), o filtro do que mexeu no período e o razão numa janela por cima.
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';
import {
  arvoreDoBalancete, chaveDaConta, dadosDaCompetencia, filtrarContas, juntarMeses, lerArquivoDoBalancete, mesesDoPeriodo, razaoDaConta,
  resumoDoBalancete, totaisDoBalancete, type ContaDoBalancete, type DadosDoBalancete, type GrupoDoBalancete, type Periodo,
} from '../../../dados/alterdataBalancete';
import { emLatin1, nomeDoBalancete, nomeDoRazao, planilhaDoBalancete, textoDoRazao } from '../../../dados/alterdataExportar';
import { tipoDoArquivo } from '../../../dados/alterdata';
import { useAlterdata } from '../../../dados/repo';

// o que já foi aberto nesta visita, por empresa: trocar de página e voltar não perde
const abertos = new Map<number, readonly DadosDoBalancete[]>();

/** o que a tabela mostra: as contas com saldo ou movimento, só as que mexeram no período, ou todas */
export type Mostrar = 'saldo' | 'movimento' | 'todas';
/** "Tudo": todos os grupos abertos */
const TUDO = 99;
/** a árvore começa aberta até o nível 3 (03/12/2026: "tem empresa que tem muita coisa, então vai ficar uma lista infinita") */
const NIVEL_INICIAL = 3;

export function useBalanceteDoAlterdata({ codigo, competencia, onCompetencia }: {
  codigo: number;
  competencia: string;
  onCompetencia: (c: string) => void;
}) {
  const { toast } = useRetorno();
  const [, setVersao] = useState(0);
  const [mostrar, setMostrar] = useState<Mostrar>('saldo');
  const [busca, setBusca] = useState('');
  // a conta do razão (chaveDaConta) e se a janela do razão está aberta
  const [escolhida, setEscolhida] = useState('');
  const [razaoAberto, setRazaoAberto] = useState(false);
  // a busca da lista de contas da janela do razão (03/12/2026: "não tem como pesquisar uma conta")
  const [buscaDoRazao, setBuscaDoRazao] = useState('');
  const [destaqueNoRazao, setDestaqueNoRazao] = useState(0);
  // a árvore: abre os grupos acima do nível escolhido; os grupos trocados à mão (chaveDaConta) ficam ao contrário
  const [nivelEscolhido, setNivel] = useState(NIVEL_INICIAL);
  // o grupo escolhido nos números do topo ('' = todos)
  const [grupo, setGrupo] = useState<GrupoDoBalancete>('');
  const [trocadas, setTrocadas] = useState<ReadonlySet<string>>(new Set());

  const [periodo, setPeriodo] = useState<Periodo>('mes');

  const repo = useAlterdata();
  const meses = mesesDoPeriodo(competencia, periodo);
  const lidos = meses.map(m => {
    // num período, o arquivo do ano inteiro não entra (somaria o ano em cada mês): só o do próprio mês
    const daqui = abertos.get(codigo) || [];
    const aberto = meses.length === 1 ? dadosDaCompetencia(daqui, m) : daqui.find(d => d.competencia === m) || null;
    const noBanco = repo.balancete(codigo, m);
    return { mes: m, dados: aberto || noBanco.dados, carregado: !!aberto || noBanco.carregado, erro: aberto ? '' : noBanco.erro };
  });
  const completos = lidos.every(x => x.dados);
  // faltando um mês, não se junta o resto: o período sairia errado
  const dados = completos ? juntarMeses(lidos.map(x => x.dados!)) : null;
  const carregando = !completos && lidos.some(x => !x.carregado);
  const analiticas = dados ? dados.contas.filter(c => c.tipo === 1) : [];
  const conta = analiticas.find(c => chaveDaConta(c) === escolhida) || null;
  const maisFundo = dados ? Math.max(1, ...dados.contas.map(c => c.nivel)) : 1;
  // o nível que já abre tudo é o Tudo
  const nivel = nivelEscolhido >= maisFundo ? TUDO : nivelEscolhido;
  const contas = dados ? filtrarContas(dados.contas, { todas: mostrar === 'todas', soMovimento: mostrar === 'movimento', busca, grupo }) : [];
  // buscando, tudo aberto: o que achou aparece
  const aberta = (c: ContaDoBalancete) => !!busca.trim() || (c.nivel < nivel) !== trocadas.has(chaveDaConta(c));
  const opcoesDoRazao = filtrarContas(analiticas, { todas: false, busca: buscaDoRazao });
  // o Baixar: sempre o mês inteiro, sem a busca nem o filtro da tela
  const baixar = (gerar: (d: DadosDoBalancete) => { nome: string; bytes: Uint8Array }) => {
    if (!dados) return;
    try { const a = gerar(dados); baixarBytes(a.bytes, a.nome, tipoDoArquivo(a.nome)); }
    catch (e) { toast('Não consegui gerar o arquivo: ' + (e instanceof Error ? e.message : String(e))); }
  };

  return {
    dados,
    carregando,
    erro: lidos.find(x => x.erro)?.erro || '',
    competencia,
    periodo,
    setPeriodo: (p: Periodo) => { setPeriodo(p); setEscolhida(''); setRazaoAberto(false); },
    meses,
    /** os meses do período que o robô ainda não trouxe */
    faltam: carregando ? [] : lidos.filter(x => !x.dados).map(x => x.mes),
    contas,
    /** as linhas da tabela: a árvore com só o que está embaixo de grupos abertos */
    linhas: arvoreDoBalancete(contas, aberta),
    totais: totaisDoBalancete(dados?.contas || []),
    resumo: resumoDoBalancete(dados?.contas || []),
    grupo,
    /** escolher de novo o mesmo grupo mostra todos */
    escolherGrupo: (g: GrupoDoBalancete) => setGrupo(atual => (atual === g ? '' : g)),
    mostrar,
    setMostrar,
    busca,
    setBusca,
    /** até que nível os grupos ficam abertos (TUDO = todos), e as opções: do 1 ao mais fundo do plano, até o 5 */
    nivel,
    niveis: [...Array.from({ length: Math.min(maisFundo - 1, 5) }, (_, i) => i + 1), TUDO],
    TUDO,
    setNivel: (n: number) => { setNivel(n); setTrocadas(new Set()); },
    /** abre ou fecha um grupo */
    alternar: (chave: string) => setTrocadas(t => { const n = new Set(t); if (!n.delete(chave)) n.add(chave); return n; }),
    conta,
    escolher: setEscolhida,
    razaoAberto,
    /** abre a janela do razão (na conta, quando vem do clique na linha) */
    abrirRazao: (chave?: string) => { if (chave != null) setEscolhida(chave); setBuscaDoRazao(''); setRazaoAberto(true); },
    fecharRazao: () => setRazaoAberto(false),
    /** as contas que dá para escolher no razão: as analíticas com saldo ou movimento, pela busca da janela */
    opcoesDoRazao,
    buscaDoRazao,
    setBuscaDoRazao: (v: string) => { setBuscaDoRazao(v); setDestaqueNoRazao(0); },
    /** a conta destacada na lista de achados (↑ ↓) */
    destaqueNoRazao,
    setDestaqueNoRazao,
    moverNoRazao: (d: number) => setDestaqueNoRazao(i => Math.max(0, Math.min(opcoesDoRazao.length - 1, i + d))),
    /** escolhe a conta da lista (a destacada, sem dizer qual) e limpa a busca */
    escolherNoRazao: (chave?: string) => {
      const c = chave ?? (opcoesDoRazao[destaqueNoRazao] ? chaveDaConta(opcoesDoRazao[destaqueNoRazao]) : '');
      if (c) { setEscolhida(c); setBuscaDoRazao(''); setDestaqueNoRazao(0); }
    },
    razao: dados && conta ? razaoDaConta(conta, dados.lancamentos) : [],
    baixarBalancete: () => baixar(d => ({ nome: nomeDoBalancete(d), bytes: planilhaDoBalancete(d.contas) })),
    baixarRazao: () => baixar(d => ({ nome: nomeDoRazao(d), bytes: emLatin1(textoDoRazao(d)) })),
    baixarRazaoDaConta: () => baixar(d => ({ nome: nomeDoRazao(d, conta), bytes: emLatin1(textoDoRazao(d, conta)) })),
    async abrir(arquivo: File) {
      try {
        const novo = lerArquivoDoBalancete(await arquivo.text());
        if (novo.codigo !== codigo) { toast('Esse arquivo é da empresa ' + novo.codigo + (novo.empresa ? ' (' + novo.empresa + ')' : '') + ', não desta.'); return; }
        abertos.set(codigo, [novo, ...(abertos.get(codigo) || []).filter(d => d.competencia !== novo.competencia)]);
        // leva o seletor de mês para o que o arquivo tem (o ano inteiro vale em qualquer mês dele)
        if (novo.competencia.length === 7) onCompetencia(novo.competencia);
        else if (!competencia.startsWith(novo.competencia)) onCompetencia(novo.competencia + '-12');
        setEscolhida('');
        setRazaoAberto(false);
        setVersao(v => v + 1);
      } catch (e) { toast('Não consegui abrir: ' + (e instanceof Error ? e.message : String(e))); }
    },
  };
}
