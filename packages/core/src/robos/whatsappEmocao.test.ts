import { describe, expect, it } from 'vitest';
import { avisoDaEmocao, emocaoDoCliente, FRASES_DA_EMOCAO, FRASES_DO_ATENDENTE, FRASES_DO_ATENDENTE_DEPOIS } from './whatsappEmocao';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { passoSemCadastro, type GuardadoSemCadastro } from './whatsappSemCadastro';

const EQUIPE = [{ uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] }, { uid: 'ana', nome: 'Ana', departamento: 'fiscal', roles: ['staff'] }, { uid: 'bia', nome: 'Bia', departamento: 'fiscal', roles: ['staff'] }];
const AGORA = Date.UTC(2026, 11, 23, 14);   // quarta, 11h em Brasília
const NOITE = Date.UTC(2026, 11, 24, 1);

describe('a emoção do cliente (23/12/2026)', () => {
  it.each(['vai se foder', 'que merda de atendimento', 'porra, cadê minha guia', 'vocês são uns incompetentes', 'seus idiotas', 'vtnc', 'PQP', 'robô burro', 'bando de palhaços', 'isso é uma palhaçada', 'vocês são um lixo', 'puta que pariu', 'caralhooo', 'vai tomar no cu', 'fdp', '🖕', 'que inferno'])('xingou: %s', t => expect(emocaoDoCliente(t)).toBe('xingou'));
  it.each(['que demora', 'Que demora!!', 'vocês demoram demais', 'até agora nada', 'ninguém me responde', 'tô esperando há 3 dias', 'já pedi 3 vezes', 'já falei mil vezes isso', 'é a terceira vez que peço', 'vocês nunca respondem', 'CADÊ MINHA GUIA???', 'faz dias que eu espero essa guia', 'ninguém resolve nada', 'demora pra responder'])('reclama da demora: %s', t => expect(emocaoDoCliente(t)).toBe('demora'));
  it.each(['isso é um absurdo', 'péssimo atendimento', 'que falta de respeito', 'tô muito irritado', 'estou estressada com isso', 'não aguento mais', 'cansei disso', 'vocês não resolvem nada', 'vocês só erram', 'vocês não fazem nada direito', 'erraram de novo', 'não gostei do atendimento', 'o atendimento de vocês é muito ruim', 'vou trocar de contador', 'quero mudar de contabilidade', '😡', 'vou no Procon', 'vou processar vocês', 'você não entende nada', 'não quero falar com robô', 'fiquei decepcionado', 'atendimento ruim', 'perdi a paciência'])('reclamou: %s', t => expect(emocaoDoCliente(t)).toBe('reclamou'));
  it.each(['oi', 'Bom dia', 'tudo bem, e você?', 'BOM DIA', 'PRECISO DA GUIA DO DAS', 'preciso da guia do das', 'cadê minha guia?', 'oi??', 'Alguém?', 'uma reclamação trabalhista', 'recebi uma reclamatória trabalhista', 'taxa de lixo', 'coleta de lixo hospitalar', 'demora quanto tempo?', 'vai demorar?', 'quanto tempo demora', 'quero cancelar o contrato de trabalho', 'cancelar uma nota', 'emiti uma nota errada', 'a nota saiu com o valor errado', 'multa por atraso', 'não foi ruim', 'nem achei ruim', 'comprei um burro e duas vacas', 'preciso para uma licitação', 'Auditoria está me cobrando', 'o fornecedor está me cobrando', 'não', 'não, é 2024', 'tá errado', 'errado', 'sem problema', 'não tem problema', 'mais ou menos', 'não sei explicar direito', 'último semestre', 'estou esperando o boleto', 'fico aguardando', 'tô aguardando, obrigada', 'quero abrir uma empresa', 'fechar a empresa', 'meu funcionário faltou de novo', 'o funcionário pediu demissão', 'meu advogado pediu o contrato social', 'estou bem', 'tudo ótimo', 'obrigado', 'vocês trabalham amanhã?', 'vocês fazem imposto de renda?', 'vocês sabem o prazo da DEFIS?', 'vocês sempre fazem a folha no dia 5?', 'não recebi a guia', 'não consegui abrir o arquivo', 'o sistema da prefeitura está fora do ar', 'aqui é a Ana da padaria', 'queria falar com o Vitor', 'preciso trocar o sócio', 'mudar de endereço', 'mudar de regime tributário', 'vocês podem me ajudar?', 'isso', 'nada não', 'já pedi a guia ontem', 'já mandei os extratos', 'erro na nota', 'não preciso de nada', 'o preço está bom', 'demissão por justa causa', 'raça de gado', 'inutilizar uma nota', 'dá para fazer hoje?', 'nossa que rápido', 'vocês são ótimos', 'não deu certo', '👍', '😊'])('segue o fluxo: %s', t => expect([t, emocaoDoCliente(t)]).toEqual([t, null]));

  const irritado = (g: GuardadoSemCadastro | null, t = 'que demora, ninguém resolve', agora = AGORA + 5000) => passoSemCadastro(g, t, agora, EQUIPE, { afunila: true });
  it('em qualquer ponto da conversa: reconhece, passa a uma pessoa e não pergunta mais nada', () => {
    const pontos: GuardadoSemCadastro[] = [{}, { avisoEm: AGORA, semCadastro: 'cumprimentou' }, { avisoEm: AGORA, semCadastro: 'perguntou' },
      { avisoEm: AGORA, semCadastro: 'detalhando', setor: 'contabil', detalhe: { etapa: 'periodo', docs: ['Balancete'], finalidade: 'o fornecedor' } }, { avisoEm: AGORA, semCadastro: 'escolhendo', setor: 'fiscal' }];
    for (const g of pontos) {
      const p = irritado(g)!;
      expect(FRASES_DA_EMOCAO.demora).toContain(p.responder);
      expect([p.enquete, p.escolher, p.urgente, p.guardar.semCadastro, p.guardar.irritado]).toEqual([undefined, undefined, 'demora', 'passou', true]);
      expect(p.alvo?.setor).toBe(g.setor);
      expect(p.depois).toContain('uma pessoa da equipe');
    }
  });
  it('vai para quem já cuida dele, para quem ele escolheu ou para quem ele pede; xingar a Ana não chama a Ana', () => {
    expect(irritado({ pessoa: { uid: 'bia', em: AGORA - 86400000 } })).toMatchObject({ alvo: { uids: ['bia'] }, depois: expect.stringContaining('*Bia*') });
    expect(irritado({ avisoEm: AGORA, semCadastro: 'passou', setor: 'fiscal', quem: 'Ana', pessoa: { uid: 'ana', em: AGORA } })).toMatchObject({ alvo: { uids: ['ana'] } });
    expect(irritado({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'que absurdo, quero falar com o Vitor')).toMatchObject({ alvo: { uids: ['vit'] } });
    expect(irritado({ avisoEm: AGORA, semCadastro: 'perguntou' }, 'a Ana é uma incompetente')?.alvo).toBeNull();
  });
  it('acolhe uma vez só, e não fala por cima de quem já respondeu', () => {
    const p = irritado({ avisoEm: AGORA, semCadastro: 'perguntou' })!;
    expect(irritado(p.guardar, 'que merda', AGORA + 60000)).toBeNull();
    expect(irritado({ avisoEm: AGORA, semCadastro: 'passou', setor: 'fiscal', pessoa: { uid: 'ana', em: AGORA + 3000 } })).toBeNull();
  });
  it('com o escritório fechado não promete "agora"', () => {
    const p = irritado({ avisoEm: NOITE - 9000, semCadastro: 'perguntou' }, 'que demora', NOITE)!;
    expect(FRASES_DO_ATENDENTE_DEPOIS.map(f => f.replace('{nome}', 'uma pessoa da equipe'))).toContain(p.depois);
  });
  it('as frases são gentis: sem carinha, sem rebater, sem setor, vírgula e ponto', () => {
    for (const f of [...Object.values(FRASES_DA_EMOCAO).flat(), ...FRASES_DO_ATENDENTE, ...FRASES_DO_ATENDENTE_DEPOIS]) {
      expect([f, errosDaFrase(f.replace('{nome}', 'x'))]).toEqual([f, '']);
      expect(f).not.toMatch(/😊|calma|você está errad|mas você/i);
    }
    expect(avisoDaEmocao('reclamou', 'vou no Procon')).toBe('Urgência ALTA: o cliente falou em Procon');
    expect(avisoDaEmocao('xingou', 'porra')).toBe('Urgência ALTA: o cliente está com raiva');
  });
});
