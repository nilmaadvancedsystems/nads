// ViewModel da janela de uma compra Forestry: a pesquisa no plano da empresa (as do fornecedor primeiro), as duas contas e o
// Conferir, que pode levar a conta de destino às outras notas do mesmo fornecedor.
import { forestry as f } from '@nads/core';
import { useState } from 'react';
import { nomeDaEmpresa, type VmComprasForestry } from './useComprasForestry';

const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const procurar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function useJanelaDaCompra(compra: f.CompraForestry, lista: VmComprasForestry) {
  const [debito, setDebito] = useState(compra.debito);
  const [credito, setCredito] = useState(compra.credito);
  const [termo, setTermo] = useState('');
  const [nasOutras, setNasOutras] = useState(false);
  const { nota } = compra;
  const fixa = compra.situacao === 'lancada' || compra.situacao === 'saiu';
  const vezes = new Map(lista.historico(compra).map(h => [h.conta.replace(/^0+/, ''), h.vezes]));
  // as filiais têm contas com o mesmo nome no mesmo plano: as que a própria empresa usa vêm antes
  const daEmpresa = new Set(lista.daEmpresa(compra).map(c => c.replace(/^0+/, '')));
  const irmas = lista.irmas(compra);
  const pronta = /^\d+$/.test(debito) && /^\d+$/.test(credito);
  const busca = procurar(termo.trim());
  const contas = lista.contasDoPlano(nota.e).map(c => ({ codigo: c[1], classificacao: c[2], nome: c[3], propria: daEmpresa.has(c[1].replace(/^0+/, '')), n: vezes.get(c[1].replace(/^0+/, '')) || 0 }))
    .filter(c => (busca ? c.codigo.startsWith(busca) || procurar(c.nome).includes(busca) : c.n || c.propria))
    .sort((a, b) => b.n - a.n || Number(b.propria) - Number(a.propria) || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, 60)
    .map(c => ({ codigo: c.codigo, classificacao: c.classificacao, nome: c.nome, vezes: c.n ? 'fornecedor ' + c.n + '×' : c.propria ? 'desta empresa' : '', atual: c.codigo === debito }));
  return {
    fixa, pronta, debito, credito, termo, setTermo, contas, nasOutras, setNasOutras, irmas: irmas.length,
    setCredito: (v: string) => setCredito(v.replace(/\D/g, '')),
    escolher: setDebito,
    empresa: nota.e + ' ' + nomeDaEmpresa(nota.e),
    titulo: (nota.t === 'NF' ? 'Nota ' : 'Serviço ') + compra.documento + ' · ' + compra.fornecedor,
    nomeDoDebito: lista.descricao(nota.e, debito), valor: reais(nota.v), data: nota.en.split('-').reverse().join('/'), historico: f.lancamentosDe([compra])[0].historico,
    situacao: compra.situacao === 'lancada' ? 'Já lançada no Contábil.' : compra.situacao === 'saiu' ? 'Já saiu numa planilha de importação.' : compra.situacao === 'conferida' ? 'Conferida' + (compra.decisao.por ? ' por ' + compra.decisao.por : '') + '.' : '',
    daPlanilha: compra.linhas.filter(l => l.base === (compra.linhas.some(x => x.base === 'conta') ? 'conta' : 'extrato')).map(l => ({
      id: l.id, valor: reais(l.valor), texto: [l.categorias.map(c => c.nome).join(' + '), l.empresa, l.unidade, l.local, l.item].filter(Boolean).join(' · '),
    })),
    gravar(ok: boolean) {
      if (fixa || !pronta) return;
      void lista.gravar([compra, ...(nasOutras ? irmas : [])], debito, credito, ok).then(foi => { if (foi) lista.fechar(); });
    },
    devolver: () => void lista.devolver(compra.id).then(foi => { if (foi) lista.fechar(); }),
  };
}
