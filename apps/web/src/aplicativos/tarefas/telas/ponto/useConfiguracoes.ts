// As Configurações do ponto: gravar e apagar os itens das listas (o que está em uso não se apaga) e os feriados.
import { ponto as p, tarefas as t } from '@nads/core';
import { proximoId, usePonto } from './usePonto';

type Lista = 'definicoes' | 'horarios' | 'escalas' | 'justificativas' | 'setores' | 'cargos';
const NOMES: Record<Lista, string> = { definicoes: 'as regras', horarios: 'o horário', escalas: 'a escala', justificativas: 'a justificativa', setores: 'o setor', cargos: 'o cargo' };

function emUso(c: p.CadastroDoPonto, lista: Lista, id: string): boolean {
  const usa = (d: p.DiaDaEscala) => d.tipo === 'horario' && d.horario === id;
  switch (lista) {
    case 'horarios': return c.escalas.some(e => e.semana.some(usa) || e.ciclo.some(x => usa(x.dia)));
    case 'escalas': return c.funcionarios.some(f => f.escala === id || f.trocasDeEscala.some(x => x.escala === id));
    case 'definicoes': return c.funcionarios.some(f => f.definicao === id || f.definicoesPorPeriodo.some(x => x.definicao === id));
    case 'setores': return c.funcionarios.some(f => f.setor === id);
    case 'cargos': return c.funcionarios.some(f => f.cargo === id);
    case 'justificativas': return c.funcionarios.some(f => f.afastamentos.some(x => x.justificativa === id));
  }
}

function problema(lista: Lista, x: p.ItemDoPonto): string {
  if (!x.nome.trim()) return 'Preencha o nome.';
  if (lista === 'justificativas' && !(x as p.JustificativaDoPonto).sigla) return 'Preencha a sigla.';
  if (lista === 'horarios' && (x as p.HorarioDoPonto).pontos.some((h, i, l) => i > 0 && h <= (l[i - 1] ?? 0))) return 'Cada hora precisa ser depois da anterior.';
  if (lista === 'escalas' && (x as p.EscalaDoPonto).tipo === 'ciclica' && (!(x as p.EscalaDoPonto).inicio || !(x as p.EscalaDoPonto).ciclo.length)) return 'A escala cíclica precisa do primeiro dia e de pelo menos uma parte.';
  return '';
}

export function useConfiguracoes() {
  const vm = usePonto();
  const c = vm.cadastro;
  const gravar = async (lista: Lista, itens: p.ItemDoPonto[], texto: string) => (await vm.salvarCadastro({ [lista]: itens }, texto) ? 'ok' : 'Não deu para salvar.');
  const faltamFeriados = t.feriados.FERIADOS.filter(f => f.tipo === 'feriado' && !c.feriados.some(x => x.data === f.data));
  const emOrdem = (l: p.FeriadoDoPonto[]) => l.sort((a, b) => a.data.localeCompare(b.data));
  return {
    ...vm, faltamFeriados,
    proximo: (lista: Lista) => proximoId(c[lista]),
    /** 'ok' ou o que falta */
    async salvarItem(lista: Lista, item: p.ItemDoPonto): Promise<string> {
      const x = { ...item, nome: item.nome.trim() }, atuais: p.ItemDoPonto[] = c[lista];
      return problema(lista, x) || gravar(lista, atuais.some(i => i.id === x.id) ? atuais.map(i => (i.id === x.id ? x : i)) : [...atuais, x], 'Salvou ' + NOMES[lista] + ' ' + x.nome);
    },
    async apagarItem(lista: Lista, x: p.ItemDoPonto): Promise<string> {
      if (emUso(c, lista, x.id)) return 'Está em uso, não dá para excluir.';
      if (!await vm.confirmar('Excluir ' + x.nome + '?', 'Os dias que usaram este item podem mudar.', 'Excluir')) return '';
      return gravar(lista, (c[lista] as p.ItemDoPonto[]).filter(i => i.id !== x.id), 'Excluiu ' + NOMES[lista] + ' ' + x.nome);
    },
    /** troca o feriado do dia `antes` (vazio = novo); nulo apaga */
    salvarFeriado: (antes: string, f: p.FeriadoDoPonto | null) =>
      vm.salvarCadastro({ feriados: emOrdem([...c.feriados.filter(x => x.data !== antes && x.data !== f?.data), ...(f ? [f] : [])]) }, (f ? 'Salvou o feriado ' + f.nome + ' em ' : 'Excluiu o feriado de ') + p.dataBr(f?.data ?? antes)),
    async incluirFeriados() {
      const texto = faltamFeriados.map(f => p.dataBr(f.data) + ' ' + f.nome).join(', ');
      if (!await vm.confirmar('Incluir os feriados?', texto + '. A folha desses dias passa a contar como feriado.', 'Incluir')) return;
      await vm.salvarCadastro({ feriados: emOrdem([...c.feriados, ...faltamFeriados.map(f => ({ data: f.data, nome: f.nome }))]) }, 'Incluiu ' + faltamFeriados.length + ' feriados do calendário de Taiobeiras');
    },
  };
}
export type VmDasConfiguracoes = ReturnType<typeof useConfiguracoes>;
