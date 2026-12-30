// O que perguntar ao cliente no mês (11/11/2026), o mesmo em Clientes e em Fornecedores: o que foi marcado no "+" dos dois lados
// (Vitor, 16/10/2026: "um envio só"). A regra está no @nads/core (clientes.questoesDoMes). O envio pelo Mandei saiu em
// 30/12/2026, até existir a tela que mostra a resposta do cliente e o erro.
import { clientes as cl, formatos } from '@nads/core';
import { useMemo } from 'react';
import { useContabilDaEmpresa } from '../../../../../../comum/contabilDaEmpresa';
import { useMarcasDoMes } from '../../../../dados/clientes';
import { useEtapaAberta } from '../contexto';

const mesAntes = (m: string) => { const [a, mm] = m.split('-').map(Number); return mm === 1 ? (a - 1) + '-12' : a + '-' + String(mm - 1).padStart(2, '0'); };

export function useEnvioDoMes() {
  const s = useEtapaAberta();
  const mes = s.meses[s.meses.length - 1] || s.competencia;
  const mc = useMarcasDoMes(s.nome, mes, undefined, 'clientes');
  const ac = useMarcasDoMes(s.nome, mes ? mesAntes(mes) : '', undefined, 'clientes');
  const mf = useMarcasDoMes(s.nome, mes, undefined, 'fornecedores');
  const af = useMarcasDoMes(s.nome, mes ? mesAntes(mes) : '', undefined, 'fornecedores');
  // quem zerou no dinâmico do mês sai do que veio do mês anterior (28/12/2026)
  const dinamico = useContabilDaEmpresa(s.nome, s.codigo).dinamico?.d;
  const questoes = useMemo(() => cl.questoesDoMes([
    { lado: 'clientes', doc: mc.doc, anterior: ac.doc, zeradas: cl.zeradasNoDinamico(dinamico, mes, 'clientes') },
    { lado: 'fornecedores', doc: mf.doc, anterior: af.doc, zeradas: cl.zeradasNoDinamico(dinamico, mes, 'fornecedores') },
  ]), [mc.doc, ac.doc, mf.doc, af.doc, dinamico, mes]);

  return {
    /** as contas que vão ser questionadas, dos dois lados */
    questoes: questoes.map(q => ({
      id: q.lado + '-' + q.codigo, lado: q.lado === 'clientes' ? 'Cliente' : 'Fornecedor', codigo: q.codigo, nome: q.marca.nome,
      valor: formatos.reais(Math.abs(q.marca.saldo)), perguntar: cl.perguntasDaQuestao(q), notas: cl.textoDasNotas(q.marca.razao?.notas),
    })),
  };
}

export type EnvioDoMesVM = ReturnType<typeof useEnvioDoMes>;
