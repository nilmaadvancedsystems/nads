// ViewModel da página do cliente no app (02/12/2026). Por baixo é a página do cliente do nads (useJanelaDoCliente: quem é e os
// selos, o Resumo — os números, os avisos, os lembretes, o contato, a empresa, as últimas entregas —, as Entregas mês a mês,
// o Cadastro, a Receita, os Contatos, os Documentos e as Ações). O que o app põe: Navegar e Ligar no topo, o tom dos selos
// no desenho do app e, no app, sem o que imprime ou baixa arquivo (Protocolo, Extrato, Exportar histórico, Levar os dados):
// o Android não imprime nem guarda arquivo do mesmo jeito do navegador.
import { entregas } from '@nads/core';
import { useJanelaDoCliente } from '../../tarefas/telas/entregas/useJanelaDoCliente';
import { abrirFora, ehApp, vibrar } from '../dados/aparelho';

const TOM: Record<string, string> = { ok: 'ok', warn: 'atencao', danger: 'perigo', bad: 'perigo' };
export const tomDoApp = (tom: string) => TOM[tom] || '';

export function useClienteNoCelular(clienteId: string, consulta: boolean, aba?: string) {
  const vm = useJanelaDoCliente(clienteId, consulta, aba);
  const c = vm.cliente;
  const mapa = c ? entregas.linkDoMapa(c) : null;
  const ligar = c ? entregas.linkDaLigacao(c.telefone) : null;
  return {
    vm,
    noApp: ehApp(),
    navegar: mapa ? () => { vibrar('leve'); abrirFora(mapa); } : null,
    ligar: ligar && !consulta ? () => { vibrar('leve'); abrirFora(ligar); } : null,
  };
}
