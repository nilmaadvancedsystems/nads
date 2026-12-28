import { expect, it } from 'vitest';
import type { AtendimentoComProtocolo } from '../robos/whatsappProtocolo';
import { atendimentoNaArea, comAtendimento, lerAtendimentosNaArea } from './atendimentosDoWhatsapp';

const A: AtendimentoComProtocolo = {
  protocolo: '2026-000123', setor: 'fiscal', status: 'aberto', abertoEm: '2026-12-28T12:00:00.000Z', responsaveis: ['u1'], passos: [], codigo: '123', empresa: 'Padaria Boa',
  pedido: ['segredo do resumo'], disse: 'segredo do cliente', passagem: { nota: 'segredo da nota', por: 'Ana', em: '' }, explicacao: 'segredo da explicação',
};
it('só sai a lista branca, e só com a empresa certa', () => {
  const x = atendimentoNaArea({ ...A, aceitoPor: { uid: 'u1', nome: 'ANA PAULA', em: '2026-12-28T12:05:00.000Z' } })!;
  expect(x).toEqual({ protocolo: '2026-000123', codigo: 123, empresa: 'Padaria Boa', setor: 'fiscal', quem: 'Ana', situacao: 'em andamento', abertoEm: A.abertoEm, atualizadoEm: A.abertoEm });
  expect(JSON.stringify(x)).not.toContain('segredo');
  expect(atendimentoNaArea({ ...A, codigo: undefined })).toBeNull();
});
it('as situações do encerrado', () => {
  const fim = (x: Partial<AtendimentoComProtocolo>) => atendimentoNaArea({ ...A, status: 'encerrado', encerradoEm: '2026-12-29T12:00:00.000Z', ...x })!.situacao;
  expect([fim({ motivo: 'equipe' }), fim({ motivo: 'sem-resposta' }), fim({ motivo: 'troca' }), fim({ motivo: 'equipe', resultado: 'nao-concluido' })]).toEqual(['concluido', 'sem resposta', 'trocado', 'nao concluido']);
});
it('troca pelo protocolo, tira e ignora o que não é atendimento', () => {
  const x = atendimentoNaArea(A)!;
  const lista = comAtendimento([{ lixo: 1 }, { ...x, situacao: 'recebido' }], { ...x, situacao: 'concluido' });
  expect(lista.map(i => i.situacao)).toEqual(['concluido']);
  expect(comAtendimento(lista, x, true)).toEqual([]);
  expect(lerAtendimentosNaArea([{ ...x, telefone: '38999' }])[0]).not.toHaveProperty('telefone');
});
