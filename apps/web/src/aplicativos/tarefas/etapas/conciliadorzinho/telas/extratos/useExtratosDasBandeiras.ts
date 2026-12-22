// ViewModel dos Extratos das maquininhas (Vitor, 21/12/2026: "deixa formato banco, que aparece mes a mes e que arquiva no drive...
// aquela mesma logica, varias bandeiras na mesma pagina"): uma linha por bandeira do Cadastro, um mês por coluna (o período da
// Tarefa). O extrato sobe no mês (do computador ou arrastado até a célula), é lido aqui e vai para o Drive da empresa (a mesma
// pasta dos bancos: Claudio Secretario/<mês>/<empresa>, que o arquivamento do PC guarda). A conta de cada bandeira vem do Cadastro.
import { conciliadorzinho as cz } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useNovidade } from '../../../../../../comum/novidades';
import { useDrive } from '../../../creditor/dados/repo';
import { aceitarExtrato, lerExtratos, mesDaTransacao, rotuloDoMes, type FalhaArquivo } from '../../casca/lerExtratos';
import type { SituacaoDoMes } from './GradeDeMeses';
import { comExtratosDeTeste } from '../../casca/dadosDeTeste';
import { semConciliacao, useSessao, type ArquivoExtrato } from '../../casca/sessao';
import { useTesteDaTela, useTudoDeTeste } from '../../casca/useTesteDaTela';


export function useExtratosDasBandeiras() {
  const s = useSessao();
  const { toast } = useRetorno();
  const { drive, acesso } = useDrive();
  const comPdf = useNovidade('getnet-em-pdf');
  const [lendo, setLendo] = useState<string | null>(null);
  const [falhas, setFalhas] = useState<FalhaArquivo[]>([]);
  const meses = [...s.meses].sort();

  const arquivosDo = (b: cz.IdBandeira, mes: string) =>
    (s.estado.dados[b]?.arquivos || []).filter(a => (a.mes ? a.mes === mes : a.transacoes.some(t => mesDaTransacao(t) === mes)));

  const mudarArquivo = (b: cz.IdBandeira, id: number, f: (a: ArquivoExtrato) => ArquivoExtrato) =>
    s.mudar(e => {
      const d = e.dados[b];
      return d ? { ...e, dados: { ...e.dados, [b]: { ...d, arquivos: d.arquivos.map(a => (a.id === id ? f(a) : a)) } } } : e;
    });

  /** A cópia no Drive da empresa, no mês da célula (sem o login do Drive, fica só aqui e avisa). */
  async function guardarNoDrive(b: cz.IdBandeira, mes: string, arquivos: { id: number; f: File }[]) {
    if (!drive.enviarAoDrive || drive.exemplos) return;
    if (!drive.acesso().entrou) {
      toast('Os extratos não foram para o Drive: entre no Drive (na Importação) e suba de novo.');
      return;
    }
    for (const { id, f } of arquivos) {
      mudarArquivo(b, id, a => ({ ...a, drive: 'subindo' }));
      try {
        await drive.enviarAoDrive({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, { competencia: mes, codigo: s.empresa.codigo, cliente: s.empresa.nome });
        mudarArquivo(b, id, a => ({ ...a, drive: 'pronto' }));
      } catch (e) {
        mudarArquivo(b, id, a => ({ ...a, drive: 'erro' }));
        toast('Não mandei para o Drive: ' + f.name + (e instanceof Error ? ' (' + e.message + ')' : ''));
      }
    }
  }

  async function subir(b: cz.IdBandeira, mes: string, arquivos: File[]) {
    if (!arquivos.length) return;
    setFalhas([]);
    setLendo(b + '|' + mes);
    const rotulo = cz.bandeira(b).rotulo;
    const andamento = s.acompanhar('Lendo o extrato da ' + rotulo + ' de ' + rotuloDoMes(mes), arquivos[0].name, 5);
    const { lidos: inteiros, erros } = await lerExtratos(arquivos, comPdf, andamento, mes);
    // no mês, só os lançamentos dele (como nas planilhas de vendas): o extrato do período inteiro, solto em dois meses, não conta em dobro
    const lidos: ArquivoExtrato[] = [];
    for (const a of inteiros) {
      const transacoes = a.transacoes.filter(t => mesDaTransacao(t) === mes);
      if (transacoes.length) lidos.push({ ...a, transacoes });
      else erros.push({ nome: a.nome, motivo: 'nenhum lançamento de ' + rotuloDoMes(mes) + ' nesse extrato.' });
    }
    setLendo(null);
    setFalhas(erros);
    if (!lidos.length) { andamento.desistir(); return; }
    s.mudar(e => {
      const d = e.dados[b] || { arquivos: [], conta: '' };
      // troca o que o mês já tinha; do arquivo sem mês (o de teste, de vários meses), saem só os lançamentos deste
      const ficam = d.arquivos.flatMap(a => {
        if (a.mes) return a.mes === mes ? [] : [a];
        const transacoes = a.transacoes.filter(t => mesDaTransacao(t) !== mes);
        return transacoes.length ? [{ ...a, transacoes }] : [];
      });
      return semConciliacao({ ...e, dados: { ...e.dados, [b]: { ...d, arquivos: [...ficam, ...lidos] } } }, s.doCadastro);
    });
    andamento.terminar(lidos.length === 1 ? 'Extrato lido' : lidos.length + ' extratos lidos', lidos.reduce((t, a) => t + a.transacoes.length, 0).toLocaleString('pt-BR') + ' lançamentos');
    const porNome = new Map(arquivos.map(f => [f.name, f]));
    void guardarNoDrive(b, mes, lidos.flatMap(a => { const f = porNome.get(a.nome); return f ? [{ id: a.id, f }] : []; }));
  }

  /** Tira o extrato do mês (só daqui; o do Drive fica lá). */
  function excluir(b: cz.IdBandeira, mes: string) {
    const ids = new Set(arquivosDo(b, mes).map(a => a.id));
    s.mudar(e => {
      const d = e.dados[b];
      return d ? semConciliacao({ ...e, dados: { ...e.dados, [b]: { ...d, arquivos: d.arquivos.filter(a => !ids.has(a.id)) } } }, s.doCadastro) : e;
    });
  }

  // o ⚡ do modo desenvolvedor: os extratos de teste de todas as bandeiras, ou tudo até os Totais
  const tudo = useTudoDeTeste('totais');
  useTesteDaTela([
    { id: 'todos', rotulo: 'Extratos de teste em todas as bandeiras', fazer: () => s.mudar(e => semConciliacao(comExtratosDeTeste(e, s.meses), s.doCadastro)) },
    tudo,
  ]);

  const linhas = s.estado.bandeiras.map(b => ({
    id: b,
    rotulo: cz.bandeira(b).rotulo,
    lancamentos: (s.estado.dados[b]?.arquivos || []).reduce((t, a) => t + a.transacoes.length, 0),
    meses: meses.map(mes => {
      const arqs = arquivosDo(b, mes);
      const situacao: SituacaoDoMes = lendo === b + '|' + mes ? 'lendo'
        : !arqs.length ? 'vazio'
        : arqs.some(a => a.drive === 'subindo') ? 'subindo'
        : arqs.some(a => a.drive === 'pronto') ? 'drive'
        : 'feito';
      const qtd = arqs.reduce((t, a) => t + a.transacoes.filter(x => mesDaTransacao(x) === mes).length, 0);
      return { mes, rotulo: rotuloDoMes(mes), situacao, dica: arqs.map(a => a.nome).join(', ') + (qtd ? ' · ' + qtd + ' lançamentos no mês' : '') };
    }),
  }));
  const comTodos = linhas.length > 0 && linhas.every(l => l.meses.every(m => m.situacao !== 'vazio' && m.situacao !== 'lendo'));

  return {
    meses: meses.map(m => ({ mes: m, rotulo: rotuloDoMes(m) })),
    linhas,
    aceitar: aceitarExtrato(comPdf),
    dicaDoArquivo: (rotulo: string) => 'Extrato da ' + rotulo + ' em PDF ou Excel',
    subir: (b: cz.IdBandeira, mes: string, fs: File[]) => { void subir(b, mes, fs); },
    excluir,
    falhas, fecharFalhas: () => setFalhas([]),
    driveLigado: !!drive.enviarAoDrive && !drive.exemplos && acesso.entrou,
    // segue sem todos os meses (o mês sem venda no cartão), como antes: só não segue sem nenhum extrato
    podeContinuar: !lendo && linhas.some(l => l.lancamentos > 0),
    comTodos,
    continuar: s.proxima,
  };
}
