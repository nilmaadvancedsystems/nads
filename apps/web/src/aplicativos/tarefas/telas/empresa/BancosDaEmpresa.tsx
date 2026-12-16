// Os bancos da empresa na Visão geral (Vitor, 10/12/2026: "na visão geral da empresa, dá a opção de eu configurar os bancos
// daquela empresa"): a mesma lista do Cadastro › Contas bancárias (o cadastro da empresa, que o Extrator, a Conciliação e os
// extratos leem), com incluir, editar, encerrar e excluir. Só para quem mexe no Cadastro e vê as abas do Contábil.
import { empresaDaRota } from '../../../../comum/empresaDaRota';
import { abasDoCadastroDe, podeMexerNoCadastro } from '../../casca/navegacao';
import { useOperador } from '../../casca/operador';
import { ContasBancarias } from '../cadastro/bancos/ContasBancarias';

/** A pessoa configura os bancos: mexe no Cadastro e vê a aba Contas bancárias. */
export function podeConfigurarBancos(op: Parameters<typeof abasDoCadastroDe>[0]): boolean {
  return podeMexerNoCadastro(op) && abasDoCadastroDe(op).some(a => a.id === 'bancos');
}

export function BancosDaEmpresa({ rota }: { rota: string }) {
  const op = useOperador().operador;
  // a lista do Cadastro só abre empresa que ele conhece
  if (!podeConfigurarBancos(op) || !empresaDaRota(rota)) return null;
  return (
    <div className="card empresa-bancos">
      <div className="card-head"><h3>Bancos</h3></div>
      <ContasBancarias rota={rota} />
    </div>
  );
}
