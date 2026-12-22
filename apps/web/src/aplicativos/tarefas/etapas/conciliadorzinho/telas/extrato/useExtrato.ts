// ViewModel da etapa Extrato de uma bandeira: um ou vários arquivos (Data, Valor Bruto, Taxa),
// as competências achadas, a conta contábil da bandeira e a confirmação.
// Origem: conciliadorZINHO.html wireBrandStep (~L1300), renderBrandFileList (~L1265),
// renderBrandMonthsSummary (~L1287), checkBrandContinue (~L1295).
import { conciliadorzinho as cz } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { aceitarExtrato, lerExtratos, type FalhaArquivo } from '../../casca/lerExtratos';
import { useNovidade } from '../../../../../../comum/novidades';
import { comExtratosDeTeste, extratoDeTeste } from '../../casca/dadosDeTeste';
import { semConciliacao, transacoesDa, useSessao } from '../../casca/sessao';
import { useTesteDaTela, useTudoDeTeste } from '../../casca/useTesteDaTela';

export type { FalhaArquivo };

function tamanho(n: number): string {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

export function useExtrato(b: cz.IdBandeira) {
  const s = useSessao();
  const { modal, toast } = useRetorno();
  const [lendo, setLendo] = useState(false);
  const [falhas, setFalhas] = useState<FalhaArquivo[]>([]);
  const rotulo = cz.bandeira(b).rotulo;
  const dados = s.estado.dados[b] || { arquivos: [], conta: '' };
  const transacoes = transacoesDa(s.estado, b);
  const meses = cz.contarMeses(transacoes);
  // o PDF do extrato detalhado da Getnet (a novidade 'getnet-em-pdf'; Vitor, 16/12/2026)
  const comPdf = useNovidade('getnet-em-pdf');
  const i = s.estado.bandeiras.indexOf(b);
  const proxima = s.estado.bandeiras[i + 1];

  const mudarDados = (f: (d: typeof dados) => typeof dados) =>
    s.mudar(e => ({ ...e, dados: { ...e.dados, [b]: f(e.dados[b] || { arquivos: [], conta: '' }) } }));

  /** Mudou um arquivo (não só a conta): a conciliação feita não vale mais. */
  const mudarArquivos = (f: (d: typeof dados) => typeof dados) => {
    mudarDados(f);
    s.mudar(e => semConciliacao(e, s.doCadastro));
  };

  async function adicionar(arquivos: File[]) {
    setFalhas([]);
    setLendo(true);
    const andamento = s.acompanhar(arquivos.length === 1 ? 'Lendo o extrato' : 'Lendo os extratos', arquivos[0]?.name || '', 5);
    const { lidos, erros } = await lerExtratos(arquivos, comPdf, andamento);
    if (lidos.length) mudarArquivos(d => ({ ...d, arquivos: [...d.arquivos, ...lidos] }));
    setFalhas(erros);
    setLendo(false);
    if (lidos.length) andamento.terminar(lidos.length === 1 ? 'Extrato lido' : lidos.length + ' extratos lidos', lidos.reduce((t, a) => t + a.transacoes.length, 0).toLocaleString('pt-BR') + ' lançamentos');
    else andamento.desistir();
  }

  // o ⚡ do modo desenvolvedor (21/12/2026): o extrato desta bandeira, o de todas, ou tudo até os Totais
  const tudo = useTudoDeTeste('totais');
  useTesteDaTela([
    { id: 'extrato', rotulo: 'Extrato de teste da ' + rotulo, fazer: () => mudarArquivos(d => ({ arquivos: [extratoDeTeste(b, s.meses)], conta: d.conta || '11301' })) },
    ...(s.estado.bandeiras.length > 1 ? [{ id: 'todos', rotulo: 'Extratos de teste em todas as bandeiras', fazer: () => s.mudar(e => semConciliacao(comExtratosDeTeste(e, s.meses), s.doCadastro)) }] : []),
    tudo,
  ]);

  async function continuar() {
    const conta = dados.conta.trim();
    const ok = await modal<boolean>({
      icone: 'landmark', titulo: 'Confirmar extrato da ' + rotulo,
      html: 'Foram lidos <b>' + transacoes.length + ' lançamentos</b> em ' + dados.arquivos.length + ' arquivo(s), referentes a: <b>' + meses.map(cz.rotuloMes).join(', ') + '</b>, na conta <b>' + escapar(conta) + '</b>. Confirma?',
      botoes: [{ rotulo: 'Revisar', valor: false, variante: 'btn-outline' }, { rotulo: 'Sim, confirmar', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    toast(rotulo + ' confirmada — ' + meses.length + (meses.length === 1 ? ' competência' : ' competências') + ', ' + transacoes.length + ' lançamentos');
    s.proxima();
  }

  return {
    rotulo,
    aceitar: aceitarExtrato(comPdf),
    comPdf,
    arquivos: dados.arquivos.map(a => ({ id: a.id, nome: a.nome, info: tamanho(a.tamanho) + ' · ' + a.transacoes.length + ' lançamentos' })),
    adicionar,
    remover: (id: number) => mudarArquivos(d => ({ ...d, arquivos: d.arquivos.filter(a => a.id !== id) })),
    falhas, fecharFalhas: () => setFalhas([]),
    meses: meses.map(m => ({ rotulo: cz.rotuloMes(m), qtd: m.qtd })),
    conta: dados.conta,
    setConta: (v: string) => mudarDados(d => ({ ...d, conta: v })),
    podeContinuar: !lendo && transacoes.length > 0 && !!dados.conta.trim(),
    textoContinuar: proxima ? 'Continuar para ' + cz.bandeira(proxima).rotulo : 'Continuar para notas fiscais',
    continuar,
    voltar: s.anterior,
  };
}

function escapar(t: string): string {
  return t.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
}
