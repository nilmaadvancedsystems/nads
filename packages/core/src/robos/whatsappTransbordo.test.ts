import { describe, expect, it } from 'vitest';
import { casoDelicado, lerTransbordo, linhasDoTransbordo } from './whatsappTransbordo';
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
    expect(p).toMatchObject({ responder: 'Sinto muito pelo transtorno.', depois: 'Vou falar com a equipe agora mesmo para te ajudar.', guardar: { semCadastro: 'passou' } });
    expect(p?.enquete).toBeUndefined();
  });
});
