// ViewModel do Balancete e Razão da página Alterdata (02/12/2026; só no modo desenvolvedor). Os dados chegam prontos: do
// arquivo .json do backup aberto na tela (fica só na memória deste navegador; some ao recarregar) ou, rodando local com
// dados de exemplo, do balancete inventado.
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import {
  balanceteDeExemplo, dadosDaCompetencia, filtrarContas, lerArquivoDoBalancete, razaoDaConta, totaisDoBalancete, type DadosDoBalancete,
} from '../../../dados/alterdataBalancete';

// o que já foi aberto nesta visita, por empresa: trocar de página e voltar não perde
const abertos = new Map<number, readonly DadosDoBalancete[]>();

export function useBalanceteDoAlterdata({ codigo, competencia, exemplos, onCompetencia }: {
  codigo: number;
  competencia: string;
  exemplos: boolean;
  onCompetencia: (c: string) => void;
}) {
  const { toast } = useRetorno();
  const [, setVersao] = useState(0);
  const [todas, setTodas] = useState(false);
  const [busca, setBusca] = useState('');
  // a conta do razão, pelo classificador (o código reduzido da sintética pode repetir o de uma analítica)
  const [escolhida, setEscolhida] = useState('');

  const lista = [...(abertos.get(codigo) || []), ...(exemplos ? [balanceteDeExemplo(codigo)] : [])];
  const dados = dadosDaCompetencia(lista, competencia);
  const analiticas = dados ? dados.contas.filter(c => c.tipo === 1) : [];
  const conta = analiticas.find(c => c.classificador === escolhida) || null;

  return {
    dados,
    competencia,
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
