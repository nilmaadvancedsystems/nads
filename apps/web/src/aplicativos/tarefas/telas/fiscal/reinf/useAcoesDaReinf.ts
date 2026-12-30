// As ações da REINF (Fiscal › REINF; Vitor, 05/10/2026), numa peça só para as telas que transmitem. O estado de cada empresa
// começa pelo Notion do Heverton e, desde 22/12/2026 (o dono: "Passar para o banco"), fica no banco: toda a equipe vê o mesmo
// andamento (dados/reinf.ts). Antes ficava no navegador de cada pessoa; o que havia nele vai para o banco uma vez (useLevarDoNavegador).
// Transmitir também marca a REINF do mês no DP (a aba REINF do Painel do DP) e avisa no celular o responsável do DP
// daquele cliente (Vitor, 07/10/2026); Desfazer tira a marca, seja quem for que pôs (29/10/2026: a do Toriba ficava).
import { tarefas as t } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { useOperador, type Operador } from '../../../casca/operador';
import { useExecucoes, useReinfDoFiscal, useRepo } from '../../../dados/repo';
import type { MudancaDaReinf } from '../../../dados/reinf';
import { useClientesDoDp } from '../../dp/useClientesDoDp';
import { useLevarDoNavegador } from './useLevarDoNavegador';

export const quandoDaReinf = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const mmaaaa = (c: string) => c.slice(5) + '/' + c.slice(0, 4);
/** As competências depois desta, até a transmitida (o Desfazer volta todas a pendente; 28/12/2026). */
function mesesDepois(competencia: string, ate: string): string[] {
  const meses: string[] = [];
  let [a, m] = competencia.split('-').map(Number);
  for (;;) {
    if (m === 12) { a++; m = 1; } else m++;
    const c = a + '-' + String(m).padStart(2, '0');
    if (!(c <= ate)) return meses;
    meses.push(c);
  }
}
/** quanto o Desfazer espera o DP de um mês chegar do banco e, chegado sem a marca (a cópia guardada pode ser velha), a mais */
const ESPERA_DO_DP = 10000;
const FOLGA_DO_DP = 3000;
/** O nome do responsável como a tela mostra (a planilha do DP vem em maiúsculas: HEVERTON → Heverton, GUSTAVO.P → Gustavo.P). */
const nomeDaPessoa = (s: string) => s.toLowerCase().replace(/(^|[\s.])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());

/** O estado de cada empresa da REINF na competência e as ações (Transmitir, Desfazer, Retificar). */
export function useAcoesDaReinf(competencia: string) {
  const repo = useRepo();
  const reinf = useReinfDoFiscal();
  const { estados, carregada, falhou } = reinf.andamento();
  const op = useOperador().operador as Operador;
  const { aviso, modal } = useRetorno();
  useLevarDoNavegador();
  // a REINF do DP do mesmo mês (a aba REINF do Painel do DP lê a etapa dp-reinf da execução do DP)
  const dp = useExecucoes(competencia, 'dp');
  const doDp = useClientesDoDp(competencia);
  /** devolve quem é avisado no DP ('' = ninguém); null = não deu, e o aviso de erro já saiu */
  function marcarNoDp(codigo: number, desfazer: boolean): string | null {
    const c = doDp.clientes.find(x => x.codigo === codigo);
    if (!c || !dp.carregada) {
      aviso({ tom: 'erro', titulo: desfazer ? 'A REINF não foi desmarcada no DP' : 'REINF transmitida, mas não marcada no DP', texto: codigo + (c ? ': o DP de ' + mmaaaa(competencia) + ' ainda não carregou; tente de novo.' : ': a empresa não está no DP.') });
      return null;
    }
    const ex = dp.execucoes.find(e => e.empresa === c.nomeNaTela) || t.execucaoNova(c.nomeNaTela, codigo, competencia, 'dp');
    if (desfazer) {
      const r = t.reinfDesfeitaPeloFiscal(ex, op.nome, new Date());
      if (r) repo.gravar(r.execucao, r.evento);
      return '';
    }
    const resp = nomeDaPessoa(c.responsavel || '');
    if (t.reinfJaMarcadaPeloFiscal(ex)) return resp;
    const r = t.reinfPeloFiscal(ex, op.nome, resp, new Date());
    repo.gravar(r.execucao, r.evento);
    return resp;
  }
  /**
   * os meses seguintes que o Desfazer também devolveu a pendente (30/12/2026: no DP continuavam transmitidos, e lá a REINF não se
   * mexe). O DP de cada mês é lido só agora; mês que não chega não é gravado, e o aviso diz qual
   */
  async function desmarcarNoDp(codigo: number, meses: readonly string[]) {
    const nome = doDp.clientes.find(x => x.codigo === codigo)?.nomeNaTela;
    const marcada = (mes: string) => repo.execucoes(mes, 'dp').filter(e => e.etapas['dp-reinf']).find(e => e.empresa === nome || e.codigo === codigo);
    const chegar = (mes: string) => new Promise<void>(pronto => {
      let folga: ReturnType<typeof setTimeout> | undefined;
      let parar = () => {};
      const fim = () => { clearTimeout(prazo); clearTimeout(folga); parar(); pronto(); };
      const prazo = setTimeout(fim, ESPERA_DO_DP);
      const olhar = () => {
        if (!repo.carregada(mes, 'dp')) return;
        if (marcada(mes)) fim(); else folga ??= setTimeout(fim, FOLGA_DO_DP);
      };
      parar = repo.assinar(olhar);
      olhar();
    });
    const faltaram: string[] = [];
    await Promise.all(meses.map(async mes => {
      await chegar(mes);
      if (!repo.carregada(mes, 'dp')) { faltaram.push(mes); return; }
      const ex = marcada(mes);
      const r = ex && t.reinfDesfeitaPeloFiscal(ex, op.nome, new Date());
      // só o que mudou (o terceiro argumento): a cópia deste mês acabou de chegar e pode ser a guardada no navegador
      if (r) repo.gravar(r.execucao, r.evento, ex);
    }));
    if (faltaram.length) aviso({ tom: 'erro', titulo: 'A REINF não foi desmarcada no DP', texto: codigo + ': o DP de ' + faltaram.sort().map(mmaaaa).join(', ') + ' não carregou. Para acertar, transmita e desfaça de novo.' });
  }
  // a trava da gravação em dobro: a empresa que está gravando não aceita outro clique (a ref vale já; o estado apaga os botões)
  const emCurso = useRef(new Set<number>());
  const [gravando, setGravando] = useState<ReadonlySet<number>>(new Set());
  /**
   * grava no banco; null = não gravou (já estava gravando, ou deu erro e o aviso já saiu). O DP só é marcado depois; o que vai no
   * `depois` ainda segura a empresa (transmitir de novo no meio perderia a marca)
   */
  async function mudar(codigo: number, f: (e: t.EstadoReinf) => t.EstadoReinf, depois?: (m: MudancaDaReinf) => Promise<void>) {
    if (emCurso.current.has(codigo)) return null;
    emCurso.current.add(codigo);
    setGravando(new Set(emCurso.current));
    try {
      const r = await reinf.mudar(codigo, f).catch(() => null);
      if (!r) aviso({ tom: 'erro', titulo: 'A REINF não foi salva', texto: codigo + ' · ' + mmaaaa(competencia) + ': confira a internet (ou a permissão do banco) e tente de novo.' });
      else await depois?.(r);
      return r;
    } finally {
      emCurso.current.delete(codigo);
      setGravando(new Set(emCurso.current));
    }
  }
  function transmitida(codigo: number, series = '') {
    const resp = marcarNoDp(codigo, false);
    if (resp === null) return;
    aviso({ tom: 'ok', titulo: 'REINF transmitida' + (series ? ' · ' + series : ''), texto: codigo + ' · ' + mmaaaa(competencia) + (resp ? ' · no DP, ' + resp + ' é avisado' : '') });
  }
  return {
    estados, carregando: !carregada, falhou,
    /** as empresas com a gravação em curso */
    gravando,
    /** transmite com as séries marcadas nas caixinhas (uma ou mais) e marca no DP */
    async transmitirSeries(codigo: number, series: readonly t.SerieReinf[]) {
      if (!series.length) return;
      // se um colega transmitiu a mesma competência neste meio-tempo, as séries dele ficam
      const r = await mudar(codigo, e => t.transmitirSeriesReinf(e, competencia,
        t.situacaoReinf(e, competencia) === 'transmitida' ? [...t.seriesDaReinf(e, competencia), ...series] : series, op.nome, new Date()));
      if (r) transmitida(codigo, t.rotuloDasSeries(t.SERIES_REINF.map(s => s.id).filter(id => series.includes(id))));
    },
    async desfazer(codigo: number) {
      // mês antigo: os mais novos também voltam a pendente, então pergunta antes (28/12/2026)
      const depois = mesesDepois(competencia, estados[codigo]?.transmitidoAte || '');
      if (depois.length && !(await modal<boolean>({
        icone: 'alert', titulo: 'Desfazer ' + mmaaaa(competencia) + '?', texto: 'Os meses seguintes também voltam a ficar pendentes: ' + depois.map(mmaaaa).join(', ') + '.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Desfazer', valor: true, variante: 'btn-danger' }],
      }))) return;
      await mudar(codigo, e => t.desfazerReinf(e, competencia), async ({ antes }) => {
        marcarNoDp(codigo, true);
        // os meses do que estava gravado, e não da pergunta: um colega pode ter transmitido outro nesse meio-tempo
        await desmarcarNoDp(codigo, mesesDepois(competencia, antes.transmitidoAte || ''));
      });
    },
    /** liga ou desliga a retificada conforme a tela mostrava: se um colega já fez o mesmo, nada muda */
    async retificar(codigo: number) {
      const tem = (e: t.EstadoReinf | undefined) => !!e?.retificadas.includes(competencia);
      const quer = !tem(estados[codigo]);
      await mudar(codigo, e => (tem(e) === quer ? e : t.alternarRetificada(e, competencia, op.nome, new Date())));
    },
  };
}
