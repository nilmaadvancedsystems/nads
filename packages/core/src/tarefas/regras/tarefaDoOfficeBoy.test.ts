import { describe, expect, it } from 'vitest';
import { MAIOR_HISTORICO } from './delegadas';
import { avisoDaTarefaNova, idDaTarefaDoRecado, mudancaPelaParada, officeBoyDaEquipe, recadoVaiParaARota, tarefaDoRecado } from './tarefaDoOfficeBoy';

const VITOR = { uid: 'v', nome: 'Vitor' };
const OB = { uid: 'ob', nome: 'Joaquim' };

describe('o aviso no celular da tarefa nova', () => {
  const t = { titulo: 'Buscar a procuração', criadaPor: VITOR, responsavel: OB, clientes: [{ codigo: 501, nome: 'ME ATACADO' }], status: 'pendente' as const };
  it('para o responsável, com quem delegou e a empresa', () => {
    expect(avisoDaTarefaNova(t)).toEqual({ uid: 'ob', titulo: 'Tarefa nova de Vitor', corpo: 'Buscar a procuração · ME ATACADO' });
    expect(avisoDaTarefaNova({ ...t, clientes: [] })?.corpo).toBe('Buscar a procuração');
  });
  it('sem aviso: a do próprio, a do robô (já avisa sozinho) e a que já nasce fechada', () => {
    expect(avisoDaTarefaNova({ ...t, criadaPor: OB })).toBeNull();
    expect(avisoDaTarefaNova({ ...t, criadaPor: { uid: 'robo', nome: 'Robô' } })).toBeNull();
    expect(avisoDaTarefaNova({ ...t, status: 'concluida' })).toBeNull();
    expect(avisoDaTarefaNova({ ...t, responsavel: { uid: '', nome: '' } })).toBeNull();
  });
});

describe('a parada da Rota fecha a tarefa', () => {
  const t = { status: 'pendente' as const, historico: [{ por: 'Vitor', em: 'a', texto: 'Criou' }] };
  it('confirmada: a tarefa se conclui, com quem entregou e quem recebeu', () => {
    expect(mudancaPelaParada(t, { status: 'confirmada', recebedor: ' Joana ', entregadoPorNome: 'Joaquim' }, 'agora')).toEqual({
      status: 'concluida', concluidaEm: 'agora', atualizadaEm: 'agora',
      historico: [...t.historico, { por: 'Joaquim', em: 'agora', texto: 'Concluiu pela Rota: parada confirmada (recebeu Joana)' }],
    });
  });
  it('não realizada: o motivo no histórico, a tarefa segue aberta', () => {
    const m = mudancaPelaParada(t, { status: 'falha', motivoFalha: 'Cliente fechado' }, 'agora');
    expect(m).toEqual({ atualizadaEm: 'agora', historico: [...t.historico, { por: 'Rota', em: 'agora', texto: 'Entrega não realizada na Rota: Cliente fechado' }] });
  });
  it('nada: a tarefa já fechada, ou a parada ainda na rota; o histórico cheio fica no teto', () => {
    expect(mudancaPelaParada({ ...t, status: 'concluida' }, { status: 'confirmada' }, 'agora')).toBeNull();
    expect(mudancaPelaParada({ ...t, status: 'cancelada' }, { status: 'confirmada' }, 'agora')).toBeNull();
    expect(mudancaPelaParada(t, { status: 'pendente' }, 'agora')).toBeNull();
    const cheio = Array.from({ length: MAIOR_HISTORICO }, (_, i) => ({ por: 'x', em: String(i), texto: 'y' }));
    expect(mudancaPelaParada({ ...t, historico: cheio }, { status: 'confirmada' }, 'agora')?.historico).toHaveLength(MAIOR_HISTORICO);
  });
});

describe('quem é o office boy e o recado do cliente que vira tarefa', () => {
  it('o primeiro ativo com o papel, pelo nome', () => {
    expect(officeBoyDaEquipe([
      { uid: 'a', nome: 'Zeca', roles: ['office_boy'] }, { uid: 'b', nome: 'Ana', roles: ['contabil'] },
      { uid: 'c', nome: 'Bruno', roles: ['office_boy'], ativo: false }, { uid: 'd', nome: 'Caio', roles: ['staff', 'office_boy'] },
    ])).toEqual({ uid: 'd', nome: 'Caio' });
    expect(officeBoyDaEquipe([{ uid: 'b', nome: 'Ana', roles: ['contabil'] }])).toBeNull();
  });
  it('a tarefa do recado: do robô para o office boy, com a empresa e o texto do cliente', () => {
    const t = tarefaDoRecado({ id: 'p/1', assunto: 'buscar-documento', texto: '  Pode buscar o contrato? ' }, { codigo: 501, nome: 'ME ATACADO' }, OB, { numero: 90, em: '2026-11-30T12:00:00Z' });
    expect([t.id, t.numero, t.titulo, t.status, t.responsavel, t.criadaPor.uid, t.prazo]).toEqual(['recado-p1', 90, 'Buscar documento no cliente — ME ATACADO', 'pendente', OB, 'robo', '']);
    expect(t.descricao).toBe('O cliente escreveu pela página dele: "Pode buscar o contrato?"');
    expect(t.clientes).toEqual([{ codigo: 501, nome: 'ME ATACADO' }]);
    expect(tarefaDoRecado({ id: 'x', assunto: '???' }, { codigo: null, nome: 'Cliente' }, OB, { numero: 1, em: 'e' }).titulo).toBe('Recado do cliente — Cliente');
    expect(idDaTarefaDoRecado('abc')).toBe('recado-abc');
  });
  it('só o Buscar documento vai também para a Rota', () => {
    expect(recadoVaiParaARota('buscar-documento')).toBe(true);
    expect(recadoVaiParaARota('segunda-via')).toBe(false);
    expect(recadoVaiParaARota(undefined)).toBe(false);
  });
});
