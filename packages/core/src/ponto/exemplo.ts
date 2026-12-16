// Dados inventados, para os testes e para a versão de exemplo.
import { diaDaSemana, diasDoPeriodo, ultimoDiaDoMes } from './horas';
import { mesVazio, type CadastroDoPonto, type DefinicaoDoPonto, type DiaDaEscala, type EscalaDoPonto, type FuncionarioDoPonto, type HorarioDoPonto, type LancamentoDoBanco, type MesDoPonto } from './tipos';

const faixa = (per1: number) => ({ ate: null, per1, per2: per1 });

export const novaDefinicao = (id: string, nome = ''): DefinicaoDoPonto => ({
  id, nome, tolEntrada: [10, 10, 10, 10], tolSaida: [10, 10, 10, 10], tolExtra: 10, tolClt: false, atrasoDiario: false, extraDiario: false,
  faixas: { util: faixa(50), sabado: faixa(50), domingo: faixa(100), feriado: faixa(100), folga: faixa(100) },
  mensal: null, noturno: { inicio: 1320, fim: 300, hora: 52.5 }, dsr: { sabado: 0, domingo: 440, feriado: 440, folga: 440 }, tolDsr: 0, descontaDsr: true, pausas: 'posicao',
});

export const novoHorario = (id: string, nome = '', pontos: number[] = [480, 720, 780, 1080]): HorarioDoPonto => ({ id, nome, pontos, virada: 0, intervaloPago: [false, false, false] });

export const novaEscala = (id: string, nome = '', semana: DiaDaEscala[] = Array.from({ length: 7 }, () => ({ tipo: 'folga' }))): EscalaDoPonto => ({
  id, nome, tipo: 'fixa', semana, ciclo: [], inicio: '', pagaDsr: true, livre: { sabado: false, domingo: true, feriado: true, noturno: true }, virada: 0,
});

export const novoFuncionario = (id: string, nome = ''): FuncionarioDoPonto => ({
  id, nome, cpf: '', ctps: '', admissao: '', rescisao: '', setor: '', cargo: '', definicao: '1', escala: '1', intervalo: 'manual', intervaloFlexivel: true,
  folgaNoFeriado: true, feriadoComoDsr: true, observacao: '', anotacao: '', ferias: [], afastamentos: [], trocasDeEscala: [], definicoesPorPeriodo: [],
});

export const cadastroVazio = (): CadastroDoPonto => ({
  empresa: { nome: '', cnpj: '', endereco: '' }, definicoes: [], horarios: [], escalas: [], justificativas: [], feriados: [], setores: [], cargos: [], funcionarios: [], importadoAte: '',
});

export function cadastroDeExemplo(importadoAte: string): CadastroDoPonto {
  const h = (horario: string): DiaDaEscala => ({ tipo: 'horario', horario });
  const gente: [string, string, string, string][] = [['1', 'Ana Exemplo', '1', '1'], ['2', 'Bruno Exemplo', '1', '2'], ['3', 'Carla Exemplo', '2', '1'], ['4', 'Diego Exemplo', '2', '2'], ['5', 'Elisa Exemplo', '3', '1']];
  return {
    ...cadastroVazio(), importadoAte,
    empresa: { nome: 'Escritório de Exemplo', cnpj: '00.000.000/0000-00', endereco: 'Rua de Exemplo, 100, Centro' },
    definicoes: [novaDefinicao('1', 'Padrão')],
    horarios: [novoHorario('1', 'Segunda a quinta', [420, 660, 780, 1080]), novoHorario('2', 'Sexta', [420, 660, 780, 1020])],
    escalas: [novaEscala('1', 'Comercial 44 h', [h('1'), h('1'), h('1'), h('1'), h('2'), { tipo: 'folga' }, { tipo: 'folga' }])],
    justificativas: [{ id: '1', nome: 'Atestado médico', sigla: 'ATM', conta: 'abonada' }, { id: '2', nome: 'Esqueceu de bater', sigla: 'ESQ', conta: 'trabalhada' }, { id: '3', nome: 'Serviço externo', sigla: 'EXT', conta: 'trabalhada' }],
    setores: [{ id: '1', nome: 'Contábil' }, { id: '2', nome: 'Fiscal' }, { id: '3', nome: 'Pessoal' }], cargos: [{ id: '1', nome: 'Analista' }, { id: '2', nome: 'Auxiliar' }],
    funcionarios: gente.map(([id, nome, setor, cargo]) => ({ ...novoFuncionario(id, nome), setor, cargo, admissao: '2024-01-02' })),
  };
}

/** Um mês com atrasos, extras, um almoço esquecido, uma falta e uma pausa a mais. */
export function mesDeExemplo(mes: string, ate: string): MesDoPonto {
  const r = mesVazio();
  for (const data of diasDoPeriodo(`${mes}-01`, ultimoDiaDoMes(mes))) {
    const d = Number(data.slice(8)), semana = diaDaSemana(data);
    if (semana > 4 || data > ate) continue;
    for (let f = 1; f <= 5; f++) {
      const n = (d * 7 + f * 13) % 23, fim = semana === 4 ? 1020 : 1080;
      if (n === 5) continue;
      const b = [420 + (n === 3 ? 25 : (n % 9) - 4), 660 + (n % 6), 780 + (n % 6), fim + (n === 8 ? 45 : n % 8)];
      (r.batidas[String(f)] ??= {})[data] = n === 11 ? b.slice(0, 3) : n === 14 ? [b[0] ?? 0, 560, 568, ...b.slice(1)] : b;
    }
  }
  return r;
}

export const bancoDeExemplo = (mes: string): LancamentoDoBanco[] => [['1', 95], ['2', -40], ['3', 180]].map(([f, minutos], i) => ({
  id: `ex-${i}`, funcionario: String(f), data: `${mes}-01`, minutos: Number(minutos), origem: 'manual', posicao: 0, justificativa: '', anotacao: 'Saldo de exemplo', liquidado: false, por: 'Exemplo',
}));
