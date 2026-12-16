// A faixa da auto-conferência de saldos no executor (Vitor, 03/12/2026): pelo balancete do Alterdata já gravado, mostra
// ✅ limpo ou ⚠️ com as contas fora do lugar (código, nome, saldo). SÓ no modo desenvolvedor. É auxílio: não marca a etapa —
// quem conclui é o operador. Os dados vêm prontos do useExecutor (autoConferencia); aqui só desenha.
import { formatos, tarefas as t } from '@nads/core';
import { Alerta, Icone } from '@nads/ui';
import type { useExecutor } from './useExecutor';

type AutoConferencia = NonNullable<ReturnType<typeof useExecutor>['autoConferencia']>;

const rotuloCurto = (c: string) => t.rotuloCurtoCompetencia(c);

export function AutoConferenciaDoBalancete({ c }: { c: AutoConferencia }) {
  if (c.carregando) {
    return (
      <div className="card auto-conferencia" aria-busy="true">
        <div className="auto-conferencia-topo"><span className="btn-spinner" /><b>Conferindo pelo balancete do Alterdata…</b></div>
      </div>
    );
  }
  // sem balancete gravado para a competência, ou sem acesso: diz o que é, sem travar nada (é auxílio)
  if (c.erro || c.semDados) {
    return (
      <div className="card auto-conferencia">
        <Alerta naLinha titulo="Auto-conferência pelo balancete do Alterdata"
          texto={c.erro
            ? 'Não consegui conferir pelo balancete agora: ' + c.erro
            : 'O balancete do Alterdata desta competência ainda não foi gravado (o robô noturno grava às 03:30). Confira manualmente.'} />
      </div>
    );
  }
  if (c.ok) {
    return (
      <div className="card auto-conferencia auto-conferencia-ok">
        <div className="auto-conferencia-topo"><Icone nome="checkCircle" /><b>{c.limpo}</b></div>
        <p className="hint">Conferido pelo balancete do Alterdata{c.varios ? ' (' + c.meses.map(rotuloCurto).join(', ') + ')' : ''}. Mesmo assim, quem marca a etapa como feita é você.</p>
      </div>
    );
  }
  return (
    <div className="card auto-conferencia auto-conferencia-alerta">
      <div className="auto-conferencia-topo"><Icone nome="alert" /><b>{c.coluna}: {c.foraDoLugar.length}</b></div>
      <p className="hint">{c.regra} Estas contas ficaram do lado errado no balancete do Alterdata — confira antes de marcar a etapa.</p>
      <table className="auto-conferencia-tabela">
        <thead>
          <tr>
            <th>Conta</th>
            <th>Descrição</th>
            {c.varios && <th>Mês</th>}
            <th className="num">Saldo</th>
            <th>Lado</th>
          </tr>
        </thead>
        <tbody>
          {c.foraDoLugar.map((f, i) => (
            <tr key={f.reduzida + '|' + (f.competencia || '') + '|' + i}>
              <td className="num">{f.reduzida < 0 ? '—' : f.reduzida}</td>
              <td>{f.descricao}</td>
              {c.varios && <td>{f.competencia ? rotuloCurto(f.competencia) : '—'}</td>}
              <td className="num">{formatos.reais(f.saldo)}</td>
              <td>{f.lado === 'credor' ? 'credor' : 'devedor'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
