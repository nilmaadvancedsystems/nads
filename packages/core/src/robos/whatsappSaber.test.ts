import { describe, expect, it } from 'vitest';
import { conversaParaOClaude, INSTRUCOES_DO_ESCRITOR, JEITO_NA_PERGUNTA } from './whatsappAtendimento';
import * as S from './whatsappSaber';

describe('a base de conhecimento da IA (21/12/2026)', () => {
  const aprovados = S.SABER_INICIAL.filter(i => i.aprovado);
  const JA = S.SABER_SUGERIDO.map(i => i.id);

  it('o rascunho: 25 a 70 itens, ids únicos, só a carta de balanço aprovada; lido de novo igual', () => {
    expect(S.SABER_INICIAL.length).toBeGreaterThanOrEqual(25);
    expect(S.SABER_INICIAL.length).toBeLessThanOrEqual(70);
    expect(new Set(S.SABER_INICIAL.map(i => i.id)).size).toBe(S.SABER_INICIAL.length);
    expect(aprovados.map(i => i.id)).toEqual(['carta-de-balanco']);
    // sem nada gravado: o rascunho e as sugestões de depois (a reforma), nenhuma aprovada
    expect(S.lerSaber(null)).toEqual([...S.SABER_INICIAL, ...S.SABER_SUGERIDO.map(i => ({ ...i, aprovado: false }))]);
    expect(S.lerSaber(S.saberParaGravar(S.SABER_INICIAL, 'Nilma', '2026-12-21T12:00:00Z'))).toEqual(S.SABER_INICIAL);
  });

  it('ler: sem pergunta ou resposta fica fora; setor estranho vira geral; aprovado só com true; ids repetidos ficam com o primeiro', () => {
    const itens = S.lerSaber({ itens: [
      { id: 'a', pergunta: ' x ', resposta: ' y ', setor: 'rh', aprovado: 'sim' },
      { id: 'b', pergunta: '', resposta: 'y' },
      { id: 'a', pergunta: 'z', resposta: 'w', aprovado: true },
      'lixo',
    ], sugeridos: JA });
    expect(itens).toEqual([{ id: 'a', pergunta: 'x', resposta: 'y', setor: '', aprovado: false, por: '', em: '' }]);
    expect(S.lerSaber({ itens: [], sugeridos: JA })).toEqual([]);
  });

  it('a reforma tributária (23/12/2026): os rascunhos aparecem uma vez na base já gravada, sem aprovação; salva, a lista gravada manda', () => {
    const lida = S.lerSaber({ itens: [{ id: 'a', pergunta: 'x', resposta: 'y' }] });
    expect(lida.map(i => i.id)).toEqual(['a', ...S.SABER_DA_REFORMA.map(i => i.id)]);
    expect(lida.filter(i => i.aprovado)).toEqual([]);
    // ele apagou dois e salvou: não voltam
    const salvo = S.saberParaGravar(lida.filter(i => i.id !== 'reforma-mei' && i.id !== 'reforma-preco'), 'Vitor', '2026-12-23T20:00:00.000Z');
    expect(S.lerSaber(salvo).map(i => i.id)).toEqual(lida.map(i => i.id).filter(id => id !== 'reforma-mei' && id !== 'reforma-preco'));
    // o que ele já aprovou ou reescreveu não é trocado pelo rascunho
    expect(S.lerSaber({ itens: [{ id: 'reforma-quando', pergunta: 'quando', resposta: 'a dele', aprovado: true }] }).find(i => i.id === 'reforma-quando')).toMatchObject({ resposta: 'a dele', aprovado: true });
  });

  it('a busca acha a carta de balanço do caso real; o rascunho não entra', () => {
    const achou = S.saberParecido('o que preciso para lancar a carta de balanco 2026?', S.SABER_INICIAL);
    expect(achou[0]).toMatchObject({ fonte: 'base', id: 'carta-de-balanco', setor: 'fiscal' });
    expect(achou[0].texto).toContain('até 10/01');
    // o balanço anual (rascunho) também fala de balanço, mas não vai
    expect(achou.map(t => t.id)).not.toContain('balanco-anual');
    expect(S.saberParecido('cadê o boleto dos honorários?', S.SABER_INICIAL)).toEqual([]);
    const aprovado = S.SABER_INICIAL.map(i => (i.id === 'honorarios' ? { ...i, aprovado: true } : i));
    expect(S.saberParecido('cadê o boleto dos honorários?', aprovado).map(t => t.id)).toEqual(['honorarios']);
    expect(S.saberParecido('bom dia, tudo bem?', aprovado)).toEqual([]);
  });

  it('a Legislação do DP: a do core, a editada por cima, a excluída fora; só o pedaço parecido', () => {
    const lei = S.legislacaoDoDp([{ id: 'toriba-21', assunto: 'Abono Salarial PIS/PASEP', texto: 'Texto novo do abono.' }, { id: 'toriba-16', assunto: 'Aborto', texto: 'x', excluida: true }, { id: 'nova1', assunto: 'Vale-transporte', texto: 'O vale-transporte é descontado até o limite.' }]);
    expect(lei.find(l => l.id === 'toriba-21')?.texto).toBe('Texto novo do abono.');
    expect(lei.some(l => l.id === 'toriba-16')).toBe(false);
    expect(lei.some(l => l.id === 'nova1')).toBe(true);
    const ferias = S.saberParecido('quantos dias de férias o funcionário tem?', [], lei);
    expect(ferias.length).toBeGreaterThan(0);
    expect(ferias[0]).toMatchObject({ fonte: 'legislacao', setor: 'dp' });
    expect(ferias[0].titulo.toLowerCase()).toContain('férias');
    expect(ferias.every(t => t.texto.length <= S.MAX_LETRAS_DA_LEGISLACAO)).toBe(true);
    const soma = S.saberParecido('atestado médico falta férias fgts seguro desemprego licença', [], lei).reduce((n, t) => n + t.titulo.length + t.texto.length, 0);
    expect(soma).toBeLessThanOrEqual(S.MAX_LETRAS_DO_SABER);
  });

  it('a pergunta ao Claude leva o saber e a regra dura; sem saber, diz que não há nada aprovado', () => {
    const saber = S.saberParecido('carta de balanço', S.SABER_INICIAL);
    const p = conversaParaOClaude({ empresa: 'X', agora: 0, documentos: [], historico: [], recebido: 'carta de balanço', saber });
    expect(p).toContain('SABER DO ESCRITÓRIO');
    expect(p).toContain('[Fiscal] Quando perguntam: carta de balanço');
    expect(p).toContain(S.REGRA_DO_SABER);
    const sem = conversaParaOClaude({ empresa: 'X', agora: 0, documentos: [], historico: [], recebido: 'oi' });
    expect(sem).toContain('(nada aprovado sobre este assunto)');
    expect(sem).toContain('NÃO explique "em geral"');
    // o jeito de escrever (21/12/2026): na pergunta (vale já) e nas instruções do PC, antes do formato
    expect(sem).toContain(JEITO_NA_PERGUNTA);
    expect(INSTRUCOES_DO_ESCRITOR.split('\n').pop()).toMatch(/^Responda SÓ com uma linha de JSON/);
    expect(INSTRUCOES_DO_ESCRITOR).toContain('Nunca peça senha, código do gov.br ou dados de banco por aqui.');
    expect(S.podeAprovarOSaber({ admin: true })).toBe(true);
    expect(S.podeAprovarOSaber({ nivel: 'diretor' })).toBe(true);
    expect(S.podeAprovarOSaber({ nivel: 'pleno' })).toBe(false);
  });
});

describe('o assunto que já vinha na conversa (22/12/2026)', () => {
  const carta = { id: 'carta', pergunta: 'carta de balanço, inventário de estoque', resposta: 'Até 10/01, em txt ou Excel.', setor: 'fiscal' as const, aprovado: true, por: '', em: '' };
  const antes = [{ de: 'cliente', texto: 'Minha loja não tem sistema de estoque. Posso mandar foto?' }, { de: 'robo', texto: 'Não: é até 10/01.' }];
  it('a pergunta sem as palavras do item traz o item da fala anterior; o rascunho, não', () => {
    const p = 'Meu amigo contador disse que esse prazo é só pra empresa grande. Posso deixar pra março?';
    expect(S.saberDaConversa(p, [], [carta])).toEqual([]);
    expect(S.saberDaConversa(p, antes, [carta]).map(t => t.id)).toEqual(['carta']);
    expect(S.saberDaConversa('e o estoque?', antes, [carta]).map(t => t.id)).toEqual(['carta']);
    expect(S.saberDaConversa(p, antes, [{ ...carta, aprovado: false }])).toEqual([]);
  });
});
