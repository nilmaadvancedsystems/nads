// ViewModel da etapa Extrato de uma bandeira: um ou vários arquivos (Data, Valor Bruto, Taxa),
// as competências achadas, a conta contábil da bandeira e a confirmação.
// Origem: conciliadorZINHO.html wireBrandStep (~L1300), renderBrandFileList (~L1265),
// renderBrandMonthsSummary (~L1287), checkBrandContinue (~L1295).
import { conciliadorzinho as cz } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { lerExtratoForaDaTela } from '../../casca/leitorForaDaTela';
import workerPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useNovidade } from '../../../../../../comum/novidades';
import { comExtratosDeTeste, extratoDeTeste } from '../../casca/dadosDeTeste';
import { transacoesDa, useSessao, type ArquivoExtrato } from '../../casca/sessao';
import { useTesteDaTela, useTudoDeTeste } from '../../casca/useTesteDaTela';

export interface FalhaArquivo { nome: string; motivo: string }

let proximoId = 1;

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

  async function adicionar(arquivos: File[]) {
    setFalhas([]);
    const lidos: ArquivoExtrato[] = [];
    const erros: FalhaArquivo[] = [];
    setLendo(true);
    const total = arquivos.length;
    const andamento = s.acompanhar(total === 1 ? 'Lendo o extrato' : 'Lendo os extratos', arquivos[0]?.name || '', 5);
    for (const [n, f] of arquivos.entries()) {
      andamento.passo((total > 1 ? (n + 1) + ' de ' + total + ' · ' : '') + f.name, 5 + Math.round((n / total) * 90));
      if (comPdf && cz.extensaoValida(f.name, ['.pdf'])) {
        try {
          const lido = cz.montarExtrato(await cz.lerGetnetPdf(await f.arrayBuffer(), workerPdf, (p, de) => {
            if (p % 50 === 0 || p === de) andamento.passo(f.name + ' · página ' + p + ' de ' + de, 5 + Math.round(((n + p / de) / total) * 90));
          }));
          if (!lido) throw new Error('nenhuma venda aprovada no arquivo.');
          lidos.push({ id: proximoId++, nome: f.name, tamanho: f.size, transacoes: lido.transacoes });
        } catch (e) { erros.push({ nome: f.name, motivo: e instanceof Error ? e.message : String(e) }); }
        continue;
      }
      if (!cz.extensaoValida(f.name, cz.EXTENSOES_EXTRATO)) { erros.push({ nome: f.name, motivo: 'formato não suportado.' }); continue; }
      const r = await lerExtratoForaDaTela(f);
      if (!r) { erros.push({ nome: f.name, motivo: 'confira se segue o padrão coluna A = Data, coluna B = Valor Bruto, coluna C = Valor da Taxa.' }); continue; }
      lidos.push({ id: proximoId++, nome: f.name, tamanho: f.size, transacoes: r.transacoes });
    }
    if (lidos.length) mudarDados(d => ({ ...d, arquivos: [...d.arquivos, ...lidos] }));
    setFalhas(erros);
    setLendo(false);
    if (lidos.length) andamento.terminar(lidos.length === 1 ? 'Extrato lido' : lidos.length + ' extratos lidos', lidos.reduce((t, a) => t + a.transacoes.length, 0).toLocaleString('pt-BR') + ' lançamentos');
    else andamento.desistir();
  }

  // o ⚡ do modo desenvolvedor (21/12/2026): o extrato desta bandeira, o de todas, ou tudo até os Totais
  const tudo = useTudoDeTeste('totais');
  useTesteDaTela([
    { id: 'extrato', rotulo: 'Extrato de teste da ' + rotulo, fazer: () => mudarDados(d => ({ arquivos: [extratoDeTeste(b, s.meses)], conta: d.conta || '11301' })) },
    ...(s.estado.bandeiras.length > 1 ? [{ id: 'todos', rotulo: 'Extratos de teste em todas as bandeiras', fazer: () => s.mudar(e => comExtratosDeTeste(e, s.meses)) }] : []),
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
    aceitar: [...cz.EXTENSOES_EXTRATO, ...(comPdf ? ['.pdf'] : [])].join(','),
    comPdf,
    arquivos: dados.arquivos.map(a => ({ id: a.id, nome: a.nome, info: tamanho(a.tamanho) + ' · ' + a.transacoes.length + ' lançamentos' })),
    adicionar,
    remover: (id: number) => mudarDados(d => ({ ...d, arquivos: d.arquivos.filter(a => a.id !== id) })),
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
