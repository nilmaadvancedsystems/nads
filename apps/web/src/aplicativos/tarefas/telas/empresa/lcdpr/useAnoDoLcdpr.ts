// ViewModel do painel do ano do LCDPR (07/12/2026, no lugar do quadro "LCDPR no Alterdata"): uma linha por mês do ano
// aberto, com o que já está no Alterdata, as notas pagas e a folha. Tocar na linha mostra o que falta no mês.
import { formatos, lcdpr } from '@nads/core';
import { useMemo, useState } from 'react';
import { useGuardado } from '../../../../../comum/guardado';
import { useLcdpr } from '../../../dados/repo';
import { folhaQueFalta } from './useFolhaDoLcdpr';
import { useSessaoDoLcdpr } from './useSessaoDoLcdpr';

type Tom = 'ok' | 'falta' | 'nada';
export interface CelulaDoAno { texto: string; tom: Tom }

export function useAnoDoLcdpr() {
  const s = useSessaoDoLcdpr();
  const repo = useLcdpr();
  const [escondido, setEscondido] = useGuardado<boolean>('lcdpr-ano|escondido', false);
  const [aberto, setAberto] = useState('');
  const empresa = s.empresa;
  const ano = (s.meses[s.meses.length - 1] || '').slice(0, 4);
  const versao = repo.versao();
  const dados = useMemo(() => {
    // escondido, não lê o ano nem confere (10/12/2026: "o lcdpr trava toda vez que abro ele")
    if (empresa == null || !ano || escondido) return { meses: [], carregando: true, erro: '' };
    const d = new Date();
    const hoje = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const meses = lcdpr.mesesDoAno(ano + '-12').filter(m => m <= hoje);
    // com os 3 meses antes (a nota do fim de um ano paga no começo do outro)
    const doNads = [...lcdpr.mesesAte(ano + '-01', 4).slice(1), ...meses].map(m => [m, repo.mes(empresa, m)] as const);
    const alterdata = repo.alterdata(empresa), folha = folhaQueFalta(repo, empresa);
    // a conferência do ano só com tudo lido: antes ela rodava de novo a cada mês que chegava, com a tela ainda em "Carregando"
    // o mês que não abriu apareceria como "Puxar do SIEG": no lugar do ano, o erro
    const erro = doNads.find(([, x]) => !x.carregado && x.erro)?.[1].erro || folha.erro;
    if (erro) return { meses: [], carregando: false, erro };
    if (!alterdata.carregado || doNads.some(([, x]) => !x.carregado)) return { meses: [], carregando: true, erro: '' };
    return { meses: lcdpr.anoDoLcdpr(meses, new Map(doNads.map(([m, x]) => [m, x.mes.lancamentos])), alterdata.anos, folha.itens), carregando: false, erro: '' };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a versão muda quando qualquer mês ou o Alterdata muda
  }, [repo, empresa, ano, versao, escondido]);

  const valor = (v: number) => formatos.brl(Number(v) || 0);
  return {
    ano, carregando: dados.carregando, erro: dados.erro, escondido,
    alternar: () => setEscondido(!escondido),
    linhas: dados.meses.map(m => {
      const lancado = m.lancados.length > 0;
      const pagas = m.notas - m.semPagamento.length;
      const alterdata: CelulaDoAno = lancado ? { texto: m.lancados.length + ' lançados', tom: 'ok' } : { texto: 'Falta', tom: 'falta' };
      const notas: CelulaDoAno = lancado
        ? (m.conferir.length ? { texto: m.conferir.length + ' para conferir', tom: 'falta' } : m.notas ? { texto: 'Tudo lançado', tom: 'ok' } : { texto: 'Não precisa', tom: 'nada' })
        : m.notas ? { texto: pagas + ' de ' + m.notas + ' pagas', tom: m.semPagamento.length ? 'falta' : 'ok' } : { texto: 'Puxar do SIEG', tom: 'falta' };
      const folha: CelulaDoAno = m.folhaParaMarcar ? { texto: m.folhaParaMarcar + ' para marcar', tom: 'falta' } : m.faltaDaFolha.length ? { texto: m.faltaDaFolha.length === lcdpr.FOLHA_E_GUIAS.length ? 'Falta' : 'Falta ' + m.faltaDaFolha.join(' e '), tom: 'falta' } : { texto: 'Lançada', tom: 'ok' };
      return {
        mes: m.mes, nome: formatos.rot(m.mes).split(' ')[0], alterdata, notas, folha,
        aberta: aberto === m.mes,
        /** o que aparece ao tocar (só da linha aberta) */
        detalhe: aberto !== m.mes ? null : {
          titulo: lancado ? (m.conferir.length ? 'Notas que não achei no Alterdata, ou com outro valor' : '') : m.semPagamento.length ? 'Notas sem o pagamento marcado' : '',
          itens: lancado
            ? m.conferir.map(i => ({ quem: i.nads?.fornecedor || '', documento: i.nads?.documento || '', valor: valor(i.nads?.valor || 0) + (i.alterdata ? ' (no Alterdata, ' + valor(i.alterdata.valor) + ')' : '') }))
            : m.semPagamento.map(l => ({ quem: l.fornecedor, documento: l.documento, valor: valor(l.valor) })),
          lancados: m.lancados.map(l => ({ data: lcdpr.dataBr(l.data), texto: l.historico || l.contaNome, conta: l.conta + ' ' + l.contaNome, valor: valor(l.valor) })),
        },
      };
    }),
    tocar: (mes: string) => setAberto(x => (x === mes ? '' : mes)),
  };
}
