// ViewModel do Balancete e Razão do módulo Alterdata (02/12/2026; só no modo desenvolvedor). Os dados chegam prontos: do
// que o robô guardou no banco (rodando local com dados de exemplo, o balancete inventado) ou de um arquivo .json do backup
// aberto na tela, que passa na frente (fica só na memória deste navegador; some ao recarregar).
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';
import {
  chaveDaConta, dadosDaCompetencia, filtrarContas, juntarMeses, lerArquivoDoBalancete, mesesDoPeriodo, razaoDaConta, totaisDoBalancete,
  type DadosDoBalancete, type Periodo,
} from '../../../dados/alterdataBalancete';
import { emLatin1, nomeDoBalancete, nomeDoRazao, planilhaDoBalancete, textoDoRazao } from '../../../dados/alterdataExportar';
import { tipoDoArquivo } from '../../../dados/alterdata';
import { useAlterdata } from '../../../dados/repo';

// o que já foi aberto nesta visita, por empresa: trocar de página e voltar não perde
const abertos = new Map<number, readonly DadosDoBalancete[]>();

export function useBalanceteDoAlterdata({ codigo, competencia, onCompetencia }: {
  codigo: number;
  competencia: string;
  onCompetencia: (c: string) => void;
}) {
  const { toast } = useRetorno();
  const [, setVersao] = useState(0);
  const [todas, setTodas] = useState(false);
  const [busca, setBusca] = useState('');
  // a conta do razão (chaveDaConta)
  const [escolhida, setEscolhida] = useState('');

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
    setPeriodo: (p: Periodo) => { setPeriodo(p); setEscolhida(''); },
    meses,
    /** os meses do período que o robô ainda não trouxe */
    faltam: carregando ? [] : lidos.filter(x => !x.dados).map(x => x.mes),
    contas: dados ? filtrarContas(dados.contas, { todas, busca }) : [],
    totais: totaisDoBalancete(dados?.contas || []),
    todas,
    setTodas,
    busca,
    setBusca,
    conta,
    escolher: setEscolhida,
    /** as contas que dá para escolher no razão: as analíticas com saldo ou movimento */
    opcoesDoRazao: filtrarContas(analiticas, { todas: false, busca: '' }),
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
        setVersao(v => v + 1);
      } catch (e) { toast('Não consegui abrir: ' + (e instanceof Error ? e.message : String(e))); }
    },
  };
}
