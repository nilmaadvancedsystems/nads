// ViewModel da janela de uma compra Forestry, como a do lançamento do LCDPR (08/12/2026: "puxa o historico automatico e coloca a
// opcao de digitar, assim como lcdpr, bebe bastante dele"): a data, o documento, as duas contas e o histórico padrão com a lupa,
// e o texto do histórico. O histórico vem sozinho (o de costume do fornecedor naquela conta) e acompanha a conta e o documento,
// até a pessoa digitar o dela. O valor é o da nota no Fiscal: não muda aqui. O selo abre a nota por cima.
import { forestry as f, type tarefas, formatos } from '@nads/core';
import { useState } from 'react';
import { useSieg } from '../../../dados/repo';
import { nomeDaEmpresa, type VmComprasForestry } from './useComprasForestry';

const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const procurar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const semZero = (s: string) => s.replace(/^0+/, '');
const br = (iso: string) => iso.split('-').reverse().join('/');
const iso = (v: string) => {
  const m = v.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return '';
  const r = m[3] + '-' + m[2] + '-' + m[1];
  const d = new Date(r + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(r) ? r : '';
};
export type CampoComLupa = 'debito' | 'codHist';
interface Rascunho { data: string; documento: string; debito: string; credito: string; codHist: string; historico: string }

/** A nota no resumo do SIEG do mês da emissão: pelo CNPJ e o número. */
export function notaDaCompra(n: f.NotaDoAlterdata, dados: Pick<tarefas.sieg.NotasSieg, 'recebidas'> | null): tarefas.sieg.NotaDoSieg | null {
  const numeros = f.numerosDaNota(n.n);
  return dados?.recebidas?.find(x => formatos.limparDocumento(x.emitente.doc) === n.f && (x.tipo === 'NFS-e') === (n.t === 'SERV') && f.numerosDaNota(x.numero.replace(/\D/g, '')).some(y => numeros.includes(y))) || null;
}

export function useJanelaDaCompra(compra: f.CompraForestry, lista: VmComprasForestry) {
  const { nota } = compra;
  const fixa = compra.situacao === 'lancada' || compra.situacao === 'saiu';
  const [r, setR] = useState<Rascunho>({ data: br(compra.data), documento: compra.documento, debito: compra.debito, credito: compra.credito, codHist: compra.codHistorico, historico: compra.historico });
  // o que a pessoa mudou à mão não acompanha mais a conta nem o documento
  const [maoNoCodigo, setMaoNoCodigo] = useState(compra.decisao.h !== undefined);
  const [maoNoTexto, setMaoNoTexto] = useState(compra.decisao.x !== undefined);
  const [pesquisa, setPesquisa] = useState<{ campo: CampoComLupa; termo: string } | null>(null);
  const [nasOutras, setNasOutras] = useState(false);
  const [vendo, setVendo] = useState(false);

  const sieg = useSieg().notas(String(nota.e), nota.em.slice(0, 7));
  const daNota = notaDaCompra(nota, sieg.dados);
  const padrao = (codigo: string) => lista.textoDoHistorico(codigo);
  const texto = (x: Rascunho) => f.textoAutomatico(compra, x.documento, !!padrao(x.codHist));
  const trocar = (m: Partial<Rascunho>, codigoAMao = maoNoCodigo, textoAMao = maoNoTexto) => setR(antes => {
    const x = { ...antes, ...m };
    if (m.debito !== undefined && !codigoAMao) x.codHist = lista.historicoDe(compra, x.debito);
    if (!textoAMao) x.historico = texto(x);
    return x;
  });
  const codigoDoHistorico = (codigo: string) => { setMaoNoCodigo(true); trocar({ codHist: codigo }, true); };

  const vezes = new Map(lista.historico(compra).map(h => [semZero(h.conta), h.vezes]));
  // as filiais têm contas com o mesmo nome no mesmo plano: as que a própria empresa usa vêm antes
  const daEmpresa = new Set(lista.daEmpresa(compra).map(semZero));
  const irmas = lista.irmas(compra);
  const data = iso(r.data);
  const faltam = [!data && 'a data (dd/mm/aaaa)', !/^\d+$/.test(r.debito) && 'a conta devedora', !/^\d+$/.test(r.credito) && 'a conta do fornecedor', !/^\d{1,13}$/.test(r.documento) && 'o documento (até 13 números)',
    !!r.codHist && !padrao(r.codHist) && 'um histórico padrão da lista (ou nenhum)', !r.historico.trim() && !r.codHist && 'o histórico'].filter((x): x is string => !!x);

  function itens(campo: CampoComLupa, termo: string) {
    const busca = procurar(termo.trim());
    const acha = (codigo: string, nome: string) => !busca || semZero(codigo).startsWith(semZero(busca) || busca) || procurar(nome).includes(busca);
    if (campo === 'codHist') return lista.historicos(nota.e).filter(h => acha(h.codigo, h.nome)).map(h => ({ codigo: h.codigo, detalhe: '', nome: h.nome, tipo: h.vezes ? h.vezes + '× no ano' : '', atual: h.codigo === r.codHist }));
    return lista.contasDoPlano(nota.e).map(c => ({ codigo: c[1], detalhe: c[2], nome: c[3], propria: daEmpresa.has(semZero(c[1])), n: vezes.get(semZero(c[1])) || 0 }))
      .filter(c => acha(c.codigo, c.nome)).sort((a, b) => b.n - a.n || Number(b.propria) - Number(a.propria) || a.nome.localeCompare(b.nome, 'pt-BR'))
      .map(c => ({ codigo: c.codigo, detalhe: c.detalhe, nome: c.nome, tipo: c.n ? 'fornecedor ' + c.n + '×' : c.propria ? 'desta empresa' : '', atual: c.codigo === r.debito }));
  }
  const achados = pesquisa ? itens(pesquisa.campo, pesquisa.termo) : [];

  return {
    fixa, r, faltam, nasOutras, setNasOutras, irmas: irmas.length,
    mudar(campo: keyof Rascunho, v: string) {
      if (campo === 'historico') { setMaoNoTexto(true); setR(x => ({ ...x, historico: v.slice(0, 200) })); }
      else if (campo === 'codHist') codigoDoHistorico(v.replace(/\D/g, ''));
      else trocar({ [campo]: campo === 'data' ? v : v.replace(/\D/g, '') });
    },
    /** volta ao histórico automático */
    automatico: maoNoCodigo || maoNoTexto ? () => { setMaoNoCodigo(false); setMaoNoTexto(false); trocar({ debito: r.debito }, false, false); } : null,
    empresa: nota.e + ' ' + nomeDaEmpresa(nota.e),
    titulo: (nota.t === 'NF' ? 'Nota ' : 'Serviço ') + compra.documento,
    valor: reais(nota.v), dataValida: data ? r.data : '',
    nomes: { debito: lista.descricao(nota.e, r.debito), codHist: padrao(r.codHist) },
    historicoInteiro: f.historicoInteiro(padrao(r.codHist), r.historico),
    situacao: compra.situacao === 'lancada' ? 'Já lançada no Contábil.' : compra.situacao === 'saiu' ? 'Já saiu numa planilha de importação.' : compra.situacao === 'conferida' ? 'Conferida' + (compra.decisao.por ? ' por ' + compra.decisao.por : '') + '.' : '',
    daPlanilha: compra.linhas.filter(l => l.base === (compra.linhas.some(x => x.base === 'conta') ? 'conta' : 'extrato')).map(l => ({
      id: l.id, valor: reais(l.valor), texto: [l.categorias.map(c => c.nome).join(' + '), l.empresa, l.unidade, l.local, l.item].filter(Boolean).join(' · '),
    })),

    // a nota por cima
    temNota: !!daNota, semNota: daNota ? '' : sieg.carregadas ? 'O XML desta nota não está nas notas do SIEG já baixadas' : 'Procurando a nota…',
    verNota: () => setVendo(true), fecharNota: () => setVendo(false),
    notaAberta: vendo && daNota ? { nota: daNota, codigo: nota.e, competencia: nota.em.slice(0, 7) } : null,

    // a lupa
    pesquisa: pesquisa && { titulo: pesquisa.campo === 'debito' ? 'Pesquisa de conta devedora' : 'Pesquisa de histórico padrão', cabeca: pesquisa.campo === 'debito' ? ['Código', 'Classificação', 'Descrição', 'Uso'] : ['Código', '', 'Histórico', 'Uso'], termo: pesquisa.termo, total: achados.length, itens: achados.slice(0, 200) },
    abrirPesquisa: (campo: CampoComLupa) => { if (!fixa) setPesquisa({ campo, termo: '' }); },
    setTermo: (termo: string) => setPesquisa(p => (p ? { ...p, termo } : p)),
    fecharPesquisa: () => setPesquisa(null),
    escolher(codigo: string) {
      if (pesquisa?.campo === 'codHist') codigoDoHistorico(codigo); else trocar({ debito: codigo });
      setPesquisa(null);
    },

    gravar() {
      if (fixa || faltam.length) return;
      void lista.gravar(compra, {
        d: r.debito, c: r.credito, h: maoNoCodigo ? r.codHist : null, x: maoNoTexto ? r.historico.replace(/\s+/g, ' ').trim() : null,
        n: r.documento === compra.documento && !compra.decisao.n ? null : r.documento, dt: data === nota.en ? null : data,
      }, nasOutras ? irmas : []).then(foi => { if (foi) lista.fechar(); });
    },
    devolver: () => void lista.devolver(compra.id).then(foi => { if (foi) lista.fechar(); }),
  };
}
