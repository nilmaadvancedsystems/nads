// O lote aberto parou? (Fiscal › Enviar guias e DP › Envios › Lote; 03/12/2026, chamado UHRKH7). Conta há quanto tempo o lote
// e os arquivos não mudam, com o relógio andando sozinho enquanto o envio ou o robô ainda devem mexer nele.
import { useEffect, useRef, useState } from 'react';
import type { ArquivoDoLote, LoteDp } from '../../dados/loteDp';
import { emAndamento, faseParada, fraseDoLoteParado } from '../../dados/loteParado';

export function useLoteParado(
  lote: Omit<LoteDp, 'resultados'> & { resultados: readonly unknown[] } | null,
  arquivos: readonly Pick<ArquivoDoLote, 'status'>[],
  enviandoAqui: boolean,
  de: 'guias' | 'arquivos',
) {
  const andando = !!lote && emAndamento(lote.status);
  const retrato = lote ? [lote.id, lote.status, lote.lidos, lote.resultados.length, arquivos.map(a => a.status).join()].join('|') : '';
  const [agora, setAgora] = useState(() => Date.now());
  const mudanca = useRef({ retrato: '', em: 0 });
  if (mudanca.current.retrato !== retrato) mudanca.current = { retrato, em: Date.now() };
  useEffect(() => {
    if (!andando) return;
    setAgora(Date.now());
    const relogio = setInterval(() => setAgora(Date.now()), 20 * 1000);
    return () => clearInterval(relogio);
  }, [andando, retrato]);
  const semMudancaMs = Math.max(0, agora - mudanca.current.em);
  const fase = lote && andando ? faseParada(lote, { agora, semMudancaMs, enviandoAqui }) : null;
  const chegaram = arquivos.filter(a => a.status !== 'enviando').length;
  const nome = de === 'guias' ? 'as guias' : 'os arquivos';
  return {
    /** o lote parou no meio (o envio, a fila, a leitura ou o disparo): o que dizer e o que dá para fazer; null andando */
    parado: lote && fase ? { fase, texto: fraseDoLoteParado(fase, chegaram, lote.total, de), chegaram: fase === 'envio' ? chegaram : 0 } : null,
    /** o lote ainda está subindo: por esta página (não feche) ou por outra; '' fora do envio */
    envio: !lote || lote.status !== 'enviando' || fase ? '' : enviandoAqui
      ? 'Mandando ' + nome + ' deste computador. Não feche nem recarregue a página' + (semMudancaMs >= 60 * 1000 ? ': a conexão com o banco está demorando, e ' + nome + ' ainda estão só aqui.' : ' até terminar.')
      : (de === 'guias' ? 'As guias ainda estão subindo' : 'Os arquivos ainda estão subindo') + ' (por outra aba ou computador). O robô só começa quando ' + (de === 'guias' ? 'todas' : 'todos') + ' chegarem.',
    /** só a leitura que deu erro; depois de um disparo, reler poderia mandar de novo a quem já recebeu */
    podeLerDeNovo: !!lote && lote.status === 'erro' && !lote.disparadoPor && chegaram > 0,
    chegaram,
  };
}
