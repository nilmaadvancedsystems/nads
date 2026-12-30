// O que perguntar ao cliente no mês, o mesmo em Clientes e em Fornecedores: as contas dos dois lados com linha no "+". O botão do
// Mandei saiu (30/12/2026, o dono: até existir a tela que mostra a resposta e o erro). Só desenha: a lista vem do useEnvioDoMes.
import type { EnvioDoMesVM } from './useEnvioDoMes';

export function EnvioDoMes({ envio }: { envio: EnvioDoMesVM }) {
  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>As linhas marcadas no + em Clientes e em Fornecedores, para perguntar ao cliente.</p>
      <div className="table-wrap">
        <table className="table-compact">
          <thead><tr><th>Lado</th><th>Conta</th><th>Nome</th><th className="num">Saldo</th><th>Notas em aberto</th><th>O que perguntar</th></tr></thead>
          <tbody>
            {envio.questoes.map(q => (
              <tr key={q.id}>
                <td>{q.lado}</td><td>{q.codigo}</td><td className="wrap">{q.nome}</td><td className="num">{q.valor}</td>
                <td className="wrap">{q.notas || '—'}</td><td className="wrap">{q.perguntar || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
