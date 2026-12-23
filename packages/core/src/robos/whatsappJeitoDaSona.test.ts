import { describe, expect, it } from 'vitest';
import { FRASES_DO_DETALHE } from './whatsappDocumento';
import { dizer, errosDaFrase, FAMILIAS, MENSAGENS_SEM_REPETIR, semAcento, ultimasDitas, vozDaSona } from './whatsappJeitoDaSona';
import { enqueteDaPessoa, escolheuAPessoa, FRASES_DO_AGRADECIMENTO, FRASES_DO_BEM, FRASES_DO_BEM_E_EU, mensagemDoProtocolo, passoSemCadastro, PERGUNTAS_DA_PESSOA, PERGUNTAS_DO_ASSUNTO, type GuardadoSemCadastro, type PassoSemCadastro } from './whatsappSemCadastro';

const EQUIPE = [{ uid: 'vit', nome: 'Vitor', departamento: 'contabil', roles: ['staff'] }, { uid: 'fab', nome: 'Fabiana', departamento: 'contabil', roles: ['staff'] }];
const AGORA = Date.UTC(2026, 11, 23, 13, 15);
/** sorteio que se repete igual, para o teste não falhar às vezes */
const dado = (semente: number) => () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };

/** a conversa inteira do balancete, guardando o que ela disse como o robô guarda (robo/whatsapp.js, atenderSemCadastro) */
function conversar(semente: number, periodo: string, confirma: string): string[] {
  const sorteia = dado(semente), falas: string[] = [];
  let g: GuardadoSemCadastro | null = null, hora = AGORA;
  const vez = (texto: string, voto: 'assunto' | 'documento' | 'finalidade' | 'pessoa' | '' = '') => {
    hora += 20000;
    const p: PassoSemCadastro = passoSemCadastro(g, texto, hora, EQUIPE, { voto: voto === 'assunto' ? texto : '', votoDaPessoa: voto === 'pessoa' ? texto : '', votoDoDetalhe: voto === 'documento' || voto === 'finalidade' ? voto : undefined, afunila: true, sorteio: sorteia() })!;
    const pergunta = p.enquete || (p.escolher ? enqueteDaPessoa(EQUIPE, p.escolher, sorteia()) : null);
    const novas = [p.responder, p.depois, p.alvo ? mensagemDoProtocolo('2026-000001', true) : '', pergunta?.pergunta].filter((x): x is string => !!x);
    falas.push(...novas);
    g = { ...p.guardar, ditas: ultimasDitas(g?.ditas, novas) };
  };
  vez('oi'); vez('Tudo bem, e você?'); vez('Balancete, balanço e extratos', 'assunto'); vez('Balanço e balancete', 'documento'); vez('Fornecedor me pediu', 'finalidade');
  vez(periodo); vez(confirma); vez('Fabiana', 'pessoa');
  return falas;
}

describe('o jeito de falar da Sona (23/12/2026)', () => {
  it('na conversa inteira, nenhuma palavra de confirmação volta em menos de 4 mensagens ("certinho duas vezes, tenta não repetir")', () => {
    const repetiu: string[] = [];
    for (let k = 1; k <= 3000; k++) {
      const falas = conversar(k * 7919, 'Último semestre', 'sim');
      falas.forEach((f, i) => {
        const antes = falas.slice(Math.max(0, i - MENSAGENS_SEM_REPETIR), i).map(semAcento);
        for (const [r, peso] of FAMILIAS) if (peso === 3 && r.test(semAcento(f)) && antes.some(a => r.test(a))) repetiu.push(r.source + ' | ' + f + ' | ' + falas.join(' / '));
      });
    }
    expect([repetiu.length, repetiu.slice(0, 3)]).toEqual([0, []]);
  });
  it('continua variada: não cai sempre nas mesmas frases', () => {
    const conversas = Array.from({ length: 300 }, (_, k) => conversar((k + 1) * 104729, 'Último semestre', 'isso'));
    expect(new Set(conversas.map(f => f.join('|'))).size).toBeGreaterThan(250);
  });
  it('perguntou de volta: ela responde a ele, em 10 variações, e em seguida a enquete', () => {
    const g = { avisoEm: AGORA, semCadastro: 'cumprimentou' as const };
    for (const t of ['Tudo bem, e você?', 'Tudo e vc?', 'bem e com você', 'Sim, e você?', 'e você, tudo bem?', 'Tudo ótimo, e contigo?', 'tudo certo e por aí?']) {
      const saiu = Array.from({ length: 200 }, (_, k) => passoSemCadastro(g, t, AGORA + 9000, EQUIPE, { sorteio: (k * 0.6180339) % 1 })!);
      expect([t, new Set(saiu.map(p => p.responder))]).toEqual([t, new Set(FRASES_DO_BEM_E_EU)]);
      expect([FRASES_DO_BEM_E_EU.length, saiu.every(p => p.enquete?.tipo === 'assunto')]).toEqual([10, true]);
    }
  });
  it('escolhe entre as que não repetem; se todas repetem, a que menos repete', () => {
    expect(dizer(vozDaSona(0, ['Certinho, obrigada.']), ['Então seria isso, está certinho?', 'Seria isso, né?'])).toBe('Seria isso, né?');
    expect(dizer(vozDaSona(0, ['Perfeito, já anotei.']), ['Perfeito, anotei.', 'Anotei aqui.'])).toBe('Anotei aqui.');
    // passou das 4, pode voltar
    expect(dizer(vozDaSona(0, ['Certinho.', 'a', 'b', 'c', 'd']), ['Certinho.', 'Ótimo.'])).toBe('Certinho.');
    expect(ultimasDitas(['1', '2', '3'], ['4', undefined, '', '5'])).toEqual(['2', '3', '4', '5']);
  });
  it('as frases prontas seguem o jeito dele: vírgula e ponto, sem setor, cadastro nem "já avisei a equipe"', () => {
    const todas = [...Object.values(FRASES_DO_DETALHE).flat(), ...FRASES_DO_AGRADECIMENTO, ...FRASES_DO_BEM, ...FRASES_DO_BEM_E_EU, ...PERGUNTAS_DO_ASSUNTO, ...PERGUNTAS_DA_PESSOA];
    expect(todas.map(f => [f, errosDaFrase(f.replace(/\{\w+\}/g, 'x'))]).filter(([, e]) => e)).toEqual([]);
    expect(errosDaFrase('Já avisei a equipe do setor: aguarde!')).toBe('dois-pontos, exclamação (prefira vírgula e ponto), palavra de sistema, "já avisei a equipe"');
  });
});
