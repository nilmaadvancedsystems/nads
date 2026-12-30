import { describe, expect, it } from 'vitest';
import { checklistDaAtualizacao, checklistEmTexto, dias, dizOQueEscreveu, fraseDaAtualizacao, quandoOCertificadoVence } from './fraseDaNotificacao';

describe('a frase da notificação da tarefa', () => {
  it('diz o verbo de verdade no lugar do "atualizou"', () => {
    expect(fraseDaAtualizacao(['Iniciou a tarefa'])).toEqual({ acao: 'iniciou', depois: '', detalhe: '', outros: [] });
    expect(fraseDaAtualizacao(['Pausou a tarefa']).acao).toBe('pausou');
    expect(fraseDaAtualizacao(['Retomou a tarefa']).acao).toBe('retomou');
    expect(fraseDaAtualizacao(['Concluiu a tarefa']).acao).toBe('concluiu');
    expect(fraseDaAtualizacao(['Mudou o status de Pendente para Concluída']).acao).toBe('concluiu');
    expect(fraseDaAtualizacao(['Mudou o status de Pendente para Em andamento']).acao).toBe('iniciou');
    expect(fraseDaAtualizacao(['Mudou o status de Em andamento para Cancelada']).acao).toBe('cancelou');
  });

  it('o mais importante da leva vira o verbo, o resto vai embaixo sem repetir', () => {
    const f = fraseDaAtualizacao(['Concluiu a tarefa', 'Anexou o arquivo extrato.pdf', 'Iniciou a tarefa']);
    expect(f.acao).toBe('concluiu');
    expect(f.outros).toEqual(['Anexou o arquivo extrato.pdf', 'Iniciou a tarefa']);
  });

  it('junta as iguais: anexou 2 arquivos, com os nomes', () => {
    const f = fraseDaAtualizacao(['Anexou o arquivo a.pdf', 'Anexou o arquivo b.pdf']);
    expect(f).toEqual({ acao: 'anexou 2 arquivos em', depois: '', detalhe: 'a.pdf, b.pdf', outros: [] });
  });

  it('passar para outra pessoa diz para quem', () => {
    expect(fraseDaAtualizacao(['Delegou de Clara para Heverton'])).toMatchObject({ acao: 'passou', depois: 'para Heverton' });
  });

  it('o parecer vem por inteiro, o último comum de quem escreveu', () => {
    const pareceres = [
      { por: 'Clara', em: '1', texto: 'Antigo' },
      { por: 'Savio', em: '2', texto: 'Do Savio' },
      { por: 'Clara', em: '3', texto: 'Falta o  extrato\nde outubro' },
      { por: 'Clara', em: '4', texto: 'Resposta', tipo: 'resposta' as const },
    ];
    expect(fraseDaAtualizacao(['Escreveu um parecer'], pareceres, 'Clara')).toMatchObject({ acao: 'comentou em', detalhe: '“Falta o extrato de outubro”' });
  });

  it('ao concluir, o que a pessoa escreveu vai junto, no lugar do "Escreveu um parecer"', () => {
    const pareceres = [{ por: 'Clara', em: '1', texto: 'Pedir ao cliente\na nota 10' }, { por: 'Clara', em: '2', texto: 'Cobrança', tipo: 'cobranca' as const }];
    expect(fraseDaAtualizacao(['Concluiu a tarefa', 'Escreveu um parecer', 'Iniciou a tarefa'], pareceres, 'Clara'))
      .toEqual({ acao: 'concluiu', depois: '', detalhe: '“Pedir ao cliente a nota 10”', outros: ['Iniciou a tarefa'] });
    // sem ter escrito nada agora, um parecer antigo não aparece
    expect(fraseDaAtualizacao(['Concluiu a tarefa'], pareceres, 'Clara').detalhe).toBe('');
    expect(dizOQueEscreveu(['Concluiu a tarefa'])).toBe(true);
    expect(dizOQueEscreveu(['Iniciou a tarefa', 'Pausou a tarefa'])).toBe(false);
  });

  it('prazo, checklist e cliente', () => {
    expect(fraseDaAtualizacao(['Mudou o prazo de 10/12 para 15/12'])).toMatchObject({ acao: 'mudou o prazo de', detalhe: 'De 10/12 para 15/12' });
    expect(fraseDaAtualizacao(['Marcou 11201 Caixa', 'Marcou 11202 Banco'])).toMatchObject({ acao: 'marcou 2 itens de', detalhe: '11201 Caixa, 11202 Banco' });
    expect(fraseDaAtualizacao(['Marcou Vitor na tarefa em conjunto']).acao).toBe('chamou Vitor para');
    expect(fraseDaAtualizacao(['Tirou o cliente 40 · MADEIREIRA']).acao).toBe('tirou um cliente de');
  });

  it('o que não reconhece fica "atualizou", com o texto embaixo', () => {
    expect(fraseDaAtualizacao(['Fez algo novo'])).toEqual({ acao: 'atualizou', depois: '', detalhe: '', outros: ['Fez algo novo'] });
  });

  it('o plural dos dias e quando o certificado vence', () => {
    expect(dias(1)).toBe('1 dia');
    expect(dias(3)).toBe('3 dias');
    expect(quandoOCertificadoVence(0)).toBe('vence hoje');
    expect(quandoOCertificadoVence(1)).toBe('vence amanhã');
    expect(quandoOCertificadoVence(5)).toBe('vence em 5 dias');
    expect(quandoOCertificadoVence(-1)).toBe('venceu ontem');
    expect(quandoOCertificadoVence(-3)).toBe('venceu há 3 dias');
  });
});

describe('o checklist na notificação (17/12/2026)', () => {
  it('cada conta numa linha, com o check e a observação entre aspas', () => {
    // do mais novo para o mais velho, como vem do histórico
    const textos = [
      'Observou em 21201 Pro-Labore a Pagar: esse saldo credor que ainda ficou é do mes 11',
      'Marcou 21201 Pro-Labore a Pagar',
      'Observou em 23103 Emprestimos de Terceiros: Todos os valores são transferências',
      'Marcou 17004 Depreciacao Acumulada - Veiculos',
      'Marcou 16601 Veiculos',
      'Anexou o arquivo a.pdf',
      'Marcou Vitor na tarefa em conjunto',
    ];
    const r = checklistDaAtualizacao(textos);
    expect(r.itens).toEqual([
      { nome: '16601 Veiculos', marcado: true, obs: '', mudouObs: false },
      { nome: '17004 Depreciacao Acumulada - Veiculos', marcado: true, obs: '', mudouObs: false },
      { nome: '23103 Emprestimos de Terceiros', marcado: null, obs: 'Todos os valores são transferências', mudouObs: false },
      { nome: '21201 Pro-Labore a Pagar', marcado: true, obs: 'esse saldo credor que ainda ficou é do mes 11', mudouObs: false },
    ]);
    expect(r.linhas.has('Anexou o arquivo a.pdf')).toBe(false);
    expect(r.linhas.has('Marcou Vitor na tarefa em conjunto')).toBe(false);
    expect(checklistEmTexto(r.itens.slice(2))).toBe('23103 Emprestimos de Terceiros “Todos os valores são transferências” · ✓ 21201 Pro-Labore a Pagar “esse saldo credor que ainda ficou é do mes 11”');
  });

  it('o estado mais novo vale: marcou e depois desmarcou fica desmarcado', () => {
    expect(checklistDaAtualizacao(['Desmarcou 16601 Veiculos', 'Marcou 16601 Veiculos']).itens[0].marcado).toBe(false);
    expect(checklistDaAtualizacao(['Marcou como feita: 11201 Caixa']).itens[0]).toMatchObject({ nome: '11201 Caixa', marcado: true });
  });
});
