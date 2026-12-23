import { describe, expect, it } from 'vitest';
import { SELECIONEI_ERRADO } from './whatsappEnquete';
import * as T from './whatsappTrocaDeEscolha';
import { errosDaFrase, semPontoFinal, vozDaSona } from './whatsappJeitoDaSona';
import { mexeNaEspera, passoSemCadastro, SEM_PREFERENCIA, type GuardadoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.UTC(2026, 11, 23, 17), S = 1000;
const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil' }, { uid: 'fer', nome: 'Fernando', departamento: 'contabil' }, { uid: 'gil', nome: 'Gil', departamento: 'fiscal' },
] as Parameters<typeof passoSemCadastro>[3];
const LISTAS = [T.PERGUNTAS_DA_TROCA, T.FRASES_DA_TROCA_DE_PROTOCOLO, T.FRASES_DE_AGUARDAR, T.FRASES_DE_CONTINUAR, T.FRASES_DE_SEGUIR, T.FRASES_DE_ESCREVER];
const chamado: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'passou', setor: 'contabil', assunto: 'Balancete, balanço e extratos', quem: 'Vitor', chamei: { protocolo: '2026-000035', nome: 'Vitor', abertos: 1 } };
const toca = (g: GuardadoSemCadastro, quem: string, em: number) => passoSemCadastro(g, quem, AGORA + em, EQUIPE, { votoDaPessoa: quem });
const escreve = (g: GuardadoSemCadastro, texto: string, em: number) => passoSemCadastro(g, texto, AGORA + em, EQUIPE);

describe('o cliente que fica mudando a escolha (23/12/2026)', () => {
  it('as frases: no jeito da Sona, sem ponto no fim e sem adivinhar ele ou ela', () => {
    for (const nome of ['Fernando', '']) for (const l of LISTAS) for (let s = 0; s < 1; s += 0.15) {
      const f = T.fraseDaTroca(l, nome, vozDaSona(s), '2026-000035');
      expect(errosDaFrase(f), f).toBe('');
      expect(f).not.toMatch(/\.$|ele\(a\)|\b(ele|ela)\b/);
      expect(f).toMatch(/^\*?\p{Lu}/u);
    }
  });
  it('a primeira troca pergunta o assunto; a resposta chama a pessoa nova; a seguinte só pede para aguardar', () => {
    const um = toca(chamado, 'Fernando', 60 * S)!;
    expect([um.alvo, um.responder.includes('*Fernando*'), um.guardar.quem, um.guardar.mudou]).toEqual([null, true, 'Vitor', 1]);
    const g1 = { ...chamado, ...um.guardar };
    const dois = escreve(g1, 'é sobre a licitação', 90 * S)!;
    expect([dois.alvo?.uids, dois.guardar.quem, dois.guardar.disse, dois.guardar.querTrocar]).toEqual([['fer'], 'Fernando', 'é sobre a licitação', undefined]);
    const g2 = { ...g1, ...dois.guardar, chamei: { protocolo: '2026-000036', nome: 'Fernando', abertos: 2 } };
    const tres = toca(g2, 'Vitor', 120 * S)!;
    expect([tres.alvo, tres.responder.includes('*Fernando*'), tres.guardar.quem]).toEqual([null, true, 'Fernando']);
    const g3 = { ...g2, ...tres.guardar };
    expect(toca(g3, 'Vitor', 125 * S)).toBeNull();
    expect(mexeNaEspera(g3, { enquete: 'pessoa', voto: 'Vitor', texto: 'Vitor' }, AGORA + 125 * S, EQUIPE)).toBe('cala');
    expect(toca(g3, 'Vitor', 120 * S + T.AVISA_DE_NOVO_MS)?.alvo).toBeNull();
    for (const t of ['menu', 'quero falar com o Vitor']) expect([t, escreve(g3, t, 120 * S + T.AVISA_DE_NOVO_MS)?.guardar.quem]).toEqual([t, 'Fernando']);
  });
  it('desistiu, ou tocou de novo no lugar de responder: continua com quem estava, e a troca foi gasta', () => {
    const g = { ...chamado, ...toca(chamado, 'Fernando', 60 * S)!.guardar };
    for (const p of [escreve(g, 'não, deixa', 70 * S)!, toca(g, 'Vitor', 70 * S)!]) expect([p.alvo, p.responder.includes('*Vitor*'), p.guardar.quem, p.guardar.mudou, p.guardar.querTrocar]).toEqual([null, true, 'Vitor', 1, undefined]);
    expect(toca(g, 'Fernando', 70 * S)).toBeNull();
    for (const t of ['não', 'deixa pra lá', 'pode ser o mesmo', 'cliquei errado, desculpa', 'prefiro continuar com Vitor']) expect([t, T.desistiuDaTroca(t)]).toEqual([t, true]);
    for (const t of ['não recebi o balancete', 'é sobre a folha', 'nada de mais, só uma dúvida do imposto']) expect([t, T.desistiuDaTroca(t)]).toEqual([t, false]);
  });
  it('"sem preferência" e "selecionei errado" também gastam a troca; o mesmo voto e a mensagem comum, não', () => {
    for (const quem of [SEM_PREFERENCIA, SELECIONEI_ERRADO]) expect([quem, toca(chamado, quem, 60 * S)?.guardar.mudou]).toEqual([quem, 1]);
    expect(toca(chamado, 'Vitor', 60 * S)).toBeNull();
    expect(escreve(chamado, 'segue o documento', 60 * S)).toBeNull();
  });
  it('com alguém da equipe já respondendo, ela não fala', () => {
    expect(mexeNaEspera({ ...chamado, pessoa: { uid: 'vit', em: AGORA + 5 * S } }, { enquete: 'pessoa', voto: 'Fernando', texto: 'Fernando' }, AGORA + 60 * S, EQUIPE)).toBeNull();
  });
  it('o ponto sai só do fim, e só o último', () => {
    expect(['Oi. Tudo certo.', 'Já chamei a Ana. 😊', 'Um instante...', 'Tudo bem?', 'Lista:\n1. um.'].map(semPontoFinal)).toEqual(['Oi. Tudo certo', 'Já chamei a Ana 😊', 'Um instante...', 'Tudo bem?', 'Lista:\n1. um.']);
  });
});
