import { describe, expect, it } from 'vitest';
import { casoDelicado, casosDelicados, citouUrgencia, falaDoCliente, lerTransbordo, linhasDoTransbordo, palavrasDeUrgencia } from './whatsappTransbordo';
import { avisoDaEquipeAoCliente, conversaParaOClaude, LIMITE_DA_PERGUNTA, respostaDoEscritor } from './whatsappAtendimento';
import { passoSemCadastro } from './whatsappSemCadastro';

describe('o transbordo para a equipe (22/12/2026)', () => {
  it('a ameaça clara é caso delicado; o assunto do dia a dia não', () => {
    for (const t of ['Vou no PROCON', 'vou colocar no Reclame Aqui', 'vou reclamar no reclameaqui', 'vou processar vocês', 'vou entrar na justiça', 'vou acionar meu advogado', 'vou contestar o pagamento', 'vou pedir chargeback'])
      expect(casoDelicado(t), t).not.toBe('');
    for (const t of ['meu advogado pediu o contrato social', 'chegou um processo trabalhista', 'vou processar a folha amanhã', 'como está o processo de abertura?', 'quero contestar a multa do DAS', 'me manda o DAS'])
      expect(casoDelicado(t), t).toBe('');
  });

  it('lê o resumo da IA e monta as linhas de quem assume', () => {
    const t = lerTransbordo({ urgencia: 'Média', motivo: 'pediu desconto', resumo: 'Quer desconto\nnos honorários.', verificado: '', primeiraFrase: '"Oi, vi o seu pedido."' });
    expect(linhasDoTransbordo(t)).toEqual(['Urgência média: pediu desconto', 'Relato: Quer desconto nos honorários.', 'Sugestão para começar: "Oi, vi o seu pedido."']);
    expect(lerTransbordo(undefined)).toBeNull();
    expect(lerTransbordo('x')).toBeNull();
    expect(linhasDoTransbordo(null)).toEqual([]);
    expect(Math.max(...linhasDoTransbordo(lerTransbordo({ motivo: 'a'.repeat(900), resumo: 'b'.repeat(900), verificado: 'c'.repeat(900), primeiraFrase: 'd'.repeat(900) })).map(l => l.length))).toBeLessThanOrEqual(200);
  });

  it('com a ameaça, a urgência é alta mesmo que a IA diga outra coisa ou nada', () => {
    expect(linhasDoTransbordo(lerTransbordo({ urgencia: 'baixa' }, 'vou no procon'))).toEqual(['Urgência ALTA: o cliente falou em Procon']);
    expect(lerTransbordo(null, 'vou no procon')?.urgencia).toBe('alta');
  });

  it('a resposta da IA traz o resumo, e o aviso ao cliente não', () => {
    const r = respostaDoEscritor('{"resposta":"Sinto muito por isso.","equipe":["DAS de novembro que veio errado"],"transbordo":{"urgencia":"alta","motivo":"erro que se repete","primeiraFrase":"Oi!"}}', []);
    expect(r?.transbordo?.urgencia).toBe('alta');
    expect(avisoDaEquipeAoCliente(r!.paraAEquipe)).not.toMatch(/urg[eê]ncia|se repete/i);
    expect(respostaDoEscritor('{"resposta":"Oi"}', [])).not.toHaveProperty('transbordo');
  });

  it('a pergunta leva as regras e cabe no limite', () => {
    const p = conversaParaOClaude({ empresa: 'Padaria Boa', agora: Date.UTC(2026, 11, 22, 17), documentos: [], historico: [], recebido: 'oi', cuidaDeTudo: true });
    expect(p).toContain('ATENDIMENTO HUMANO:');
    expect(p.length).toBeLessThan(LIMITE_DA_PERGUNTA);
  });

  it('sem cadastro, a ameaça não recebe a enquete: reconhece e passa', () => {
    const p = passoSemCadastro(null, 'vou no Procon contra vocês', Date.UTC(2026, 11, 22, 17), []);
    expect(p).toMatchObject({ urgente: 'reclamou', depois: expect.stringContaining('uma pessoa da equipe'), guardar: { semCadastro: 'passou' } });
    expect(p?.enquete).toBeUndefined();
  });

  // as 50 personas (23/12/2026): os textos delas
  it('as ameaças que passavam: advogado, CRC, polícia, dinheiro de volta e rede social', () => {
    const casos: [string, string][] = [
      ['meu advogado vai entrar em contato com vocês sobre o imposto errado', 'falou em advogado'], ['Meu advogado já está ciente.', 'falou em advogado'], ['vou colocar meu advogado nisso', 'falou em advogado'],
      ['vou denunciar vocês no CRC', 'falou em denunciar ao CRC'], ['vou no CRC', 'falou em denunciar ao CRC'], ['vou denunciar no conselho', 'falou em denunciar ao CRC'], ['vou fazer uma reclamação no CRC', 'falou em denunciar ao CRC'],
      ['isso é estelionato, vou chamar a polícia', 'falou em polícia'], ['vou chamar a polícia', 'falou em polícia'], ['vou registrar um B.O.', 'falou em polícia'], ['vou fazer um boletim de ocorrência', 'falou em polícia'],
      ['quero meu dinheiro de volta', 'falou em dinheiro de volta'], ['quero ressarcimento', 'falou em dinheiro de volta'], ['quem vai pagar essa multa?', 'falou em dinheiro de volta'], ['devolvam meu dinheiro', 'falou em dinheiro de volta'],
      ['vou expor vocês no instagram', 'falou em expor o escritório na internet'], ['vou expor nas redes', 'falou em expor o escritório na internet'], ['vou colocar no Google', 'falou em expor o escritório na internet'], ['vou dar uma estrela', 'falou em expor o escritório na internet'],
      ['vou no juizado de pequenas causas', 'falou em ação judicial'], ['vou tomar as medidas judiciais cabíveis', 'falou em ação judicial'], ['vou entrar com processo contra esse escritório', 'falou em ação judicial'],
    ];
    for (const [t, caso] of casos) expect([t, casoDelicado(t)]).toEqual([t, caso]);
    for (const t of ['qual o seu nome completo? e seu CRC?', 'Os documentos devem vir em PDF, com o CRC do contador legível', 'sou advogado e preciso abrir uma sociedade de advogados', 'meu advogado vai pedir o contrato social amanhã', 'fui assaltado e registrei um B.O., preciso dar baixa nas notas',
      'caí num golpe do pix', 'vou colocar a empresa no Google, preciso do CNPJ', 'vou postar a promoção no instagram', 'quero pedir a restituição do imposto pago a mais', 'como lanço o reembolso de despesas?', 'o conselho de administração aprovou as contas', 'a polícia federal pediu os livros',
      'esse numero ta no google como pizzaria do zé, vcs mudaram?', 'quanto fica a multa?', 'me manda a guia'])
      expect([t, casoDelicado(t)]).toEqual([t, '']);
  });

  it('todas as ameaças numa frase só, para o resumo de quem assume', () => {
    expect(casosDelicados('Se não resolverem hoje vou no Procon e abro Reclame Aqui.')).toBe('falou em Procon e em Reclame Aqui');
    expect(casosDelicados('vou denunciar vocês no CRC e chamar a polícia, quero meu dinheiro de volta')).toBe('falou em denunciar ao CRC, em polícia e em dinheiro de volta');
    expect(casosDelicados('vou no procon')).toBe('falou em Procon');
    expect(casosDelicados('me manda a guia')).toBe('');
    expect(linhasDoTransbordo(lerTransbordo(null, 'vou no Procon e no Reclame Aqui'))).toEqual(['Urgência ALTA: o cliente falou em Procon e em Reclame Aqui']);
  });

  it('o texto de outra pessoa colado na mensagem não é a fala do cliente', () => {
    const email = 'Recebi isto do fornecedor hoje cedo:\n\nPrezados, reiteramos pela TERCEIRA VEZ a solicitação do balancete. A ausência dos documentos até 28/12/2026 implicará o bloqueio imediato dos pedidos, o protesto dos títulos e as medidas judiciais cabíveis. Vamos processar vocês e ir ao Procon. É um absurdo.';
    expect(falaDoCliente(email)).toBe('Recebi isto do fornecedor hoje cedo:');
    expect(casoDelicado(email)).toBe('');
    expect(falaDoCliente('Boa tarde. Segue abaixo o e-mail, preciso até sexta.\n\nDe: cadastro@fornecedor.exemplo\nAssunto: Renovação\n\nPrezado Marcos, vamos ao Procon.').trim()).toBe('Boa tarde. Segue abaixo o e-mail, preciso até sexta.');
    expect(casoDelicado('O cliente me escreveu: "isso é um absurdo, vou no procon contra a sua loja"')).toBe('');
    // o que ele mesmo escreve continua valendo, antes ou sem texto colado
    expect(casoDelicado('Vou no Procon. Segue o e-mail que vocês me mandaram:\nPrezado cliente')).toBe('falou em Procon');
    expect(falaDoCliente('Olha o que vocês me mandaram:\nguia vencida. Isso é um absurdo!')).toContain('absurdo');
    expect(falaDoCliente('preciso de 3 coisas para o banco até dia 30/12: balancete, DRE e balanço')).toContain('balancete');
    expect(falaDoCliente('me manda a guia')).toBe('me manda a guia');
    // o prazo e a multa do texto colado continuam chegando a quem atende
    expect(palavrasDeUrgencia(email)).toEqual(['BLOQUEIO', 'PROTESTO', 'ATÉ 28/12']);
  });

  it('as palavras de urgência do cliente, em maiúsculas', () => {
    const casos: [string, string[]][] = [
      ['boa tarde preciso de uma CND federal urgente pra licitação amanhã', ['URGENTE', 'PARA AMANHÃ', 'LICITAÇÃO']], ['preciso do balancete pra licitação pra ontem', ['URGENTE', 'LICITAÇÃO']], ['não posso esperar, a licitação é amanhã', ['PARA AMANHÃ', 'LICITAÇÃO']],
      ['Bom dia, preciso do balancete de 01/2026 a 11/2026 para um fornecedor, com urgência.', ['URGENTE']], ['Felipe, bom dia, consegue me mandar ainda hoje?', ['PARA HOJE']], ['mas imagina, sem pressa nenhuma, o vencimento é só hoje', ['VENCE HOJE']],
      ['a guia vence hoje e vai bloquear meu CNPJ', ['VENCE HOJE', 'BLOQUEIO']], ['o prazo é amanhã', ['VENCE AMANHÃ']], ['QUE PORRA É ESSA DE MULTA DE 800 REAIS????', ['MULTA']], ['preciso de 3 coisas para o banco até dia 30/12', ['ATÉ 30/12']],
      ['caí na malha fina', ['NOTIFICAÇÃO']], ['me desbloqueia pfv é urgente', ['URGENTE']],
      ['me manda a guia', []], ['bom dia, hoje vcs atendem?', []], ['vocês abrem amanhã?', []], ['o balancete de 01/2026 a 11/2026', []], ['quero abrir uma empresa', []],
    ];
    for (const [t, palavras] of casos) expect([t, palavrasDeUrgencia(t)]).toEqual([t, palavras]);
    expect(citouUrgencia('a guia vence hoje, tem multa e vão bloquear')).toBe(', citou VENCE HOJE, MULTA e BLOQUEIO');
    expect(citouUrgencia('me manda a guia')).toBe('');
  });
});
