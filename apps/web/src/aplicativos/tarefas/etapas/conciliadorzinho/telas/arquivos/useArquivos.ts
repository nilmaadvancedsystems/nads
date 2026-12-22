// ViewModel da etapa Arquivos: números da conciliação, um arquivo por bandeira e um de saídas por
// mês (vendas sem cartão), cada um em .xls (Excel 97-2003) e .csv, e a prévia por bandeira.
// Origem: conciliadorZINHO.html buildFinalOutputs (~L1817), renderBrandTabs/renderPreviewForBrand
// (~L1918-1946), renderBrandDownloads (~L1947), buildSaidaOutputs (~L2077), renderSaidaDownloads (~L2149).
// O download é direto (as reservas .xls.txt/.html/.txt do original eram só para o visualizador do claude.ai).
import { conciliadorzinho as cz } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import { roboDePcDoUsuario } from '../../../../dados/notasDoFiscal.firestore';
import { useSessao } from '../../casca/sessao';
import { useTesteDaTela, useTudoDeTeste } from '../../casca/useTesteDaTela';

export interface ArquivoPronto { nome: string; bytes?: Uint8Array; texto?: string; tipo: string }

/** Quantas linhas a prévia mostra (10/12/2026, #T59NLK: as 7.920 da 66 travavam a tela). O arquivo baixado leva todas. */
const LINHAS_DA_PREVIA = 200;

const XLS = 'application/vnd.ms-excel';
const CSV = 'text/csv';

export function useArquivos() {
  const s = useSessao();
  const { modal } = useRetorno();
  // o ⚡ do modo desenvolvedor (21/12/2026): refaz tudo com os dados de teste
  useTesteDaTela([useTudoDeTeste('arquivos')]);
  const r = s.estado.resultado;
  const c = s.estado.contas;
  const contas: cz.Contas = { vendas: c.vendas, taxas: c.taxas, caixaPadrao: !!c.caixaPadrao, caixa: c.caixa };

  const bandeiras = useMemo(() => {
    if (!r) return [];
    return r.ordem.flatMap(id => {
      const res = r.conciliacao.porBandeira[id];
      if (!res) return [];
      const linhas = cz.linhasDaBandeira(res, (s.estado.dados[id]?.conta || '').trim(), contas);
      return [{ id, rotulo: cz.bandeira(id).rotulo, res, linhas, nomeBase: cz.nomeBaseBandeira(id, res.meses) }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, s.estado.dados, c]);

  const saidas = useMemo(() => (r ? cz.saidasPorMes(r.conciliacao.sobras, c.vendas.trim()) : []), [r, c.vendas]);
  const [aba, setAba] = useState<cz.IdBandeira | null>(null);
  const previa = bandeiras.find(b => b.id === aba) || bandeiras[0];

  const soma = (f: (x: cz.ResultadoBandeira) => number) => bandeiras.reduce((t, b) => t + f(b.res), 0);
  const centavos = (n: number) => Math.round(n * 100) / 100;

  const nota = s.estado.excluidos.length ? 'Os lançamentos de ' + s.estado.excluidos.map(cz.rotuloMes).join(', ') + ' ficaram de fora porque a planilha de vendas enviada não cobre esse período.' : '';

  // descarta os arquivos e a conciliação: pergunta antes, como o Cancelar do topo
  async function novoProcesso() {
    const ok = await modal<boolean>({ icone: 'alert', titulo: 'Começar um novo processo?', texto: 'Os arquivos enviados e a conciliação feita serão descartados.', botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Novo processo', valor: true, variante: 'btn-primary' }] });
    if (ok) s.recomecar();
  }

  return {
    numeros: {
      aprovadas: soma(x => x.aprovadas),
      casadas: soma(x => x.casadas),
      semNota: soma(x => x.semNota),
      bandeiras: bandeiras.length,
      bruto: centavos(soma(x => x.totalBruto)),
      taxas: centavos(soma(x => x.totalTaxa)),
    },
    paridade: s.estado.excluidos.length ? 'dentro dos meses conciliados' : 'com os extratos originais',
    bandeiras: bandeiras.map(b => ({
      id: b.id, rotulo: b.rotulo,
      resumo: b.res.aprovadas + ' lançamentos · ' + b.res.casadas + ' com nota · ' + b.res.semNota + ' sem nota',
      // o bruto e as taxas de cada bandeira (Vitor, 04/11/2026: "coloca o bruto e taxas separados em cada um")
      bruto: centavos(b.res.totalBruto), taxas: centavos(b.res.totalTaxa),
      xls: (): ArquivoPronto => ({ nome: b.nomeBase + '.xls', bytes: cz.planilhaXls(b.linhas, 'Conciliacao'), tipo: XLS }),
      csv: (): ArquivoPronto => ({ nome: b.nomeBase + '.csv', texto: cz.textoCsv(b.linhas), tipo: CSV }),
    })),
    // o botão Vitor (11/12/2026, a 66): o robô do PC importa, um mês por vez, com as vendas que já estão no caixa do Alterdata
    // no fluxo novo vai para todos (Vitor, 21/12/2026: "as vezes a pessoa nao tem o robo e tem que importar no layout alterdata"):
    // quem não tem o robô baixa a planilha do mês no layout do Alterdata
    importacoes: (roboDePcDoUsuario() && s.empresa.codigo) || s.doCadastro ? bandeiras.flatMap(b => cz.linhasComAsVendasNoCaixa(b.res, (s.estado.dados[b.id]?.conta || '').trim(), contas).map(x => ({
      chave: b.id + x.mes, bandeira: b.id, mes: mesPorExtenso(x.mes), titulo: b.rotulo + ' · ' + x.mes.slice(5) + '/' + x.mes.slice(0, 4),
      vendas: x.linhas.filter(l => l.tipo === 'Bruto').length,
      bruto: centavos(x.linhas.reduce((t, l) => t + (l.tipo === 'Bruto' ? l.valor : 0), 0)), taxas: centavos(x.linhas.reduce((t, l) => t + (l.tipo === 'Taxa' ? l.valor : 0), 0)),
      excel: (): ArquivoPronto => ({ nome: b.nomeBase + '-' + x.mes + '.xls', bytes: cz.planilhaXls(x.linhas, 'Conciliacao'), tipo: XLS }),
      importar: { codigo: s.empresa.codigo, empresa: s.empresa.nome, lote: 'MOVIMENTO ' + x.mes.slice(0, 4), origem: 'cartao-' + b.id + '-' + x.mes, planilha: () => ({ bytes: cz.planilhaXls(x.linhas, 'Conciliacao'), linhas: x.linhas.length }) },
    }))) : [],
    saidas: saidas.map(sd => ({
      chave: sd.chave, rotulo: sd.rotulo, resumo: sd.linhas.length + ' nota(s)',
      xls: (): ArquivoPronto => ({ nome: sd.nomeBase + '.xls', bytes: cz.planilhaXls(sd.linhas, 'Saidas'), tipo: XLS }),
      csv: (): ArquivoPronto => ({ nome: sd.nomeBase + '.csv', texto: cz.textoCsv(sd.linhas), tipo: CSV }),
    })),
    abas: bandeiras.map(b => ({ valor: b.id, rotulo: b.rotulo })),
    aba: previa?.id || null,
    setAba,
    previa: previa ? {
      contagem: previa.linhas.length + ' linhas geradas (' + previa.res.aprovadas + ' transações × 2) — ' + previa.rotulo,
      linhas: previa.linhas.slice(0, LINHAS_DA_PREVIA),
      corte: previa.linhas.length > LINHAS_DA_PREVIA ? 'Mostrando ' + LINHAS_DA_PREVIA + ' de ' + previa.linhas.length.toLocaleString('pt-BR') + ' linhas. O arquivo baixado vem completo.' : '',
    } : null,
    nota,
    novoProcesso: () => { void novoProcesso(); },
    /** o fluxo novo (as bandeiras no Cadastro, só no modo dev): os Arquivos no padrão dos bancos */
    doCadastro: s.doCadastro,
  };
}

/** 'AAAA-MM' → 'Setembro/2026' (como as vendas sem cartão). */
function mesPorExtenso(m: string): string {
  const nome = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleString('pt-BR', { month: 'long' });
  return nome.charAt(0).toUpperCase() + nome.slice(1) + '/' + m.slice(0, 4);
}
