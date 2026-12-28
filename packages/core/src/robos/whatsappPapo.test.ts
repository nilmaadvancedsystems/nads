import { describe, expect, it } from 'vitest';
import { errosDaFrase } from './whatsappJeitoDaSona';
import { FRASES_DO_PAPO, FRASES_DO_QUE_ELE_CONTOU, papoDoCliente, type Papo } from './whatsappPapo';
import { passoSemCadastro, type GuardadoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.UTC(2026, 11, 28, 12, 8);
const E = [{ uid: 'a', nome: 'Ana', departamento: 'fiscal' }, { uid: 'b', nome: 'Bia', departamento: 'contabil' }, { uid: 'c', nome: 'Caio', departamento: 'dp' }];
const no = (semCadastro: 'cumprimentou' | 'perguntou', t: string, sorteio = 0) =>
  passoSemCadastro({ avisoEm: AGORA, semCadastro } as GuardadoSemCadastro, t, AGORA + 30000, E, { afunila: true, sorteio });
const EXEMPLOS: Record<Exclude<Papo, 'pergunta'>, string[]> = {
  animada: ['Animada?', 'ta animada hoje?', 'Sona, animada?', 'e ai, animada pra trabalhar?'],
  comoVai: ['como você está?', 'Como vc tá?', 'como vai?', 'como está o dia aí?', 'dormiu bem?', 'muito trabalho hoje?'],
  riso: ['kkkkk', 'hahaha', 'rsrs', '😂😂'],
  elogio: ['você é um amor', 'te adoro sona', 'linda'],
  saudade: ['saudades', 'sumida hein', 'tava com saudade de vc'],
  festa: ['feliz ano novo!', 'Feliz natal sona', 'boas festas pra vocês'],
  puxado: ['hoje o dia tá puxado demais', 'correria hoje', 'to exausto'],
};

describe('o papo leve com a Sona (28/12/2026)', () => {
  it('reconhece o papo, e responde a ele antes e depois do menu', () => {
    for (const [papo, textos] of Object.entries(EXEMPLOS)) for (const t of textos) {
      expect([t, papoDoCliente(t)]).toEqual([t, papo]);
      const frases = FRASES_DO_PAPO[papo as Papo];
      expect([t, frases.includes(no('cumprimentou', t)!.responder)]).toEqual([t, true]);
      expect(no('cumprimentou', t)!.enquete?.tipo).toBe('assunto');
      expect([t, frases.includes(no('perguntou', t)!.responder)]).toEqual([t, true]);
      expect(no('perguntou', t)!.guardar).toMatchObject({ semCadastro: 'perguntou' });
    }
  });
  it('o pedido de verdade nunca vira papo', () => {
    for (const t of ['preciso da guia do DAS', 'kkk preciso de uma guia', 'como está o meu balancete?', 'feliz ano novo, preciso das notas fiscais', 'quero falar de férias', 'como vai a minha folha de pagamento?', 'minha empresa está puxada de imposto'])
      for (const etapa of ['cumprimentou', 'perguntou'] as const) {
        const p = no(etapa, t);
        expect([t, etapa, Object.values(FRASES_DO_PAPO).flat().includes(p?.responder || '')]).toEqual([t, etapa, false]);
      }
  });
  it('a pergunta que ela não sabe não recebe "Entendi", e segue para quem atende', () => {
    const p = no('cumprimentou', 'vocês atendem produtor rural?')!;
    expect(FRASES_DO_PAPO.pergunta).toContain(p.responder);
    expect(p.guardar.disse).toBe('vocês atendem produtor rural?');
    expect(FRASES_DO_QUE_ELE_CONTOU).toContain(no('cumprimentou', 'meu cachorro fugiu ontem')!.responder);
  });
  it('simpática, sem chavecar o cliente', () => {
    for (const f of Object.values(FRASES_DO_PAPO).flat()) expect(f).not.toMatch(/saudade|sua falta|\bamor\b|sem jeito|toda boba|com você por aqui|apareceu|te esperando|carinho pel/i);
  });
  it('as frases seguem o jeito que o Vitor ensinou', () => {
    for (const f of [...Object.values(FRASES_DO_PAPO).flat(), ...FRASES_DO_QUE_ELE_CONTOU]) expect([f, errosDaFrase(f)]).toEqual([f, '']);
  });
});
