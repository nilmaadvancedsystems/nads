// O Banco de horas: os saldos, o lançamento manual e o acerto.
import { ponto as p } from '@nads/core';
import { useState } from 'react';
import { novoId, usePonto } from './usePonto';

export function useBancoDeHoras() {
  const vm = usePonto();
  const { banco, cadastro, repo, fazer } = vm;
  const [escolhido, abrir] = useState('');
  const [pagos, setPagos] = useState(false);
  const pessoas = cadastro.funcionarios.map(funcionario => ({ funcionario, saldo: p.saldoDoBanco(banco, funcionario.id) }))
    .filter(x => !x.funcionario.rescisao || x.saldo !== 0).sort((a, b) => a.funcionario.nome.localeCompare(b.funcionario.nome));
  const atual = pessoas.find(x => x.funcionario.id === escolhido) ?? pessoas[0];
  const aberto = atual?.funcionario ?? null, saldo = atual?.saldo ?? 0;
  const meus = banco.filter(l => l.funcionario === aberto?.id).sort((a, b) => b.data.localeCompare(a.data));
  const emAberto = meus.filter(l => !l.liquidado);
  const novo = (data: string, minutos: number, origem: 'manual' | 'pagamento', anotacao: string): p.LancamentoDoBanco =>
    ({ id: novoId(), funcionario: aberto?.id ?? '', data, minutos, origem, posicao: 0, justificativa: '', anotacao, liquidado: false, por: repo.meuNome() });
  const sobre = (texto: string) => (aberto?.nome ?? '') + ', banco de horas: ' + texto;
  return {
    ...vm, pessoas, aberto, saldo, abrir, pagos, setPagos, temAberto: emAberto.length > 0, lancamentos: pagos ? meus : emAberto,
    aFavor: pessoas.reduce((s, x) => s + Math.max(0, x.saldo), 0), devido: pessoas.reduce((s, x) => s + Math.min(0, x.saldo), 0),
    lancar: (data: string, minutos: number, motivo: string) => fazer(() => repo.salvarBanco([novo(data, minutos, 'manual', motivo)], [], sobre('lançou ' + p.duracao(minutos) + ' em ' + p.dataBr(data) + ' (' + motivo + ')')), 'Lançado.'),
    pagarParte: (data: string, minutos: number, nota: string) => fazer(() => repo.salvarBanco([novo(data, saldo > 0 ? -minutos : minutos, 'pagamento', nota)], [], sobre('acertou ' + p.duracao(minutos))), 'Acerto registrado.'),
    zerar: (data: string, nota: string) => fazer(() => repo.salvarBanco(
      emAberto.map(l => ({ ...l, liquidado: true, anotacao: [l.anotacao, 'Acertado em ' + p.dataBr(data) + (nota ? ': ' + nota : '')].filter(Boolean).join(' · ') })), [], sobre('zerou o saldo de ' + p.duracao(saldo))), 'Saldo zerado.'),
    async apagar(l: p.LancamentoDoBanco) {
      const daFolha = l.origem === 'extra' || l.origem === 'desconto';
      if (!await vm.confirmar('Excluir o lançamento?', p.duracao(l.minutos) + ' de ' + p.dataBr(l.data) + (daFolha ? ' volta para a folha de ponto.' : ' sai do banco de horas.'), 'Excluir')) return;
      await fazer(() => repo.salvarBanco([], [l.id], sobre('excluiu ' + p.duracao(l.minutos) + ' de ' + p.dataBr(l.data))), 'Lançamento excluído.');
    },
  };
}
export type VmDoBanco = ReturnType<typeof useBancoDeHoras>;
