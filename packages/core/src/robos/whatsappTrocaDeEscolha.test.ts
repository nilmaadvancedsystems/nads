import { describe, expect, it } from 'vitest';
import { SELECIONEI_ERRADO } from './whatsappEnquete';
import * as T from './whatsappTrocaDeEscolha';
import { errosDaFrase, semPontoFinal, vozDaSona } from './whatsappJeitoDaSona';
import { mexeNaEspera, passoSemCadastro, SEM_PREFERENCIA, type GuardadoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.UTC(2026, 11, 23, 17), S = 1000;
const EQUIPE = [
  { uid: 'vit', nome: 'Vitor', departamento: 'contabil' }, { uid: 'fer', nome: 'Fernando', departamento: 'contabil' }, { uid: 'gil', nome: 'Gil', departamento: 'fiscal' },
] as Parameters<typeof passoSemCadastro>[3];
const LISTAS = [T.FRASES_DE_AGUARDAR, T.FRASES_DE_ESCREVER, T.FRASES_DE_ALERTA, T.FRASES_DO_BLOQUEIO, T.FRASES_DE_CALMA, T.FRASES_DA_NOTA_ANOTADA, T.FRASES_DO_PROTOCOLO, T.FRASES_DE_VOLTA];
const chamado: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'passou', setor: 'contabil', assunto: 'Balancete, balanço e extratos', quem: 'Vitor', chamei: { protocolo: '2026-000035', nome: 'Vitor' } };
const toca = (g: GuardadoSemCadastro, quem: string, em: number) => passoSemCadastro(g, quem, AGORA + em, EQUIPE, { votoDaPessoa: quem });
const escreve = (g: GuardadoSemCadastro, texto: string, em: number) => passoSemCadastro(g, texto, AGORA + em, EQUIPE);

describe('o cliente que fica mudando a escolha (23/12/2026)', () => {
  it('as frases: no jeito da Sona, sem ponto no fim e sem adivinhar ele ou ela', () => {
    for (const l of LISTAS) for (let s = 0; s < 1; s += 0.15) {
      const f = T.fraseDoProtocolo(l, '2026-000035', vozDaSona(s)).replace('{nome}', '*Fernando*');
      expect(errosDaFrase(f), f).toBe('');
      expect(f).not.toMatch(/\.$|ele\(a\)|\{|\b(tranquilo|tranquila)\b/);
      expect(f).toMatch(/^\*?\p{Lu}/u);
    }
    expect(T.fraseDoProtocolo(T.FRASES_DO_PROTOCOLO, '')).toMatch(/a equipe/i);
  });
  it('com o protocolo gerado, nenhuma enquete muda: aguardar o encerramento, o aviso e o bloqueio', () => {
    for (const [quem, o] of [['Fernando', { votoDaPessoa: 'Fernando' }], [SEM_PREFERENCIA, { votoDaPessoa: SEM_PREFERENCIA }], [SELECIONEI_ERRADO, { votoDaPessoa: SELECIONEI_ERRADO }],
      ['Impostos, guias e notas fiscais', { voto: 'Impostos, guias e notas fiscais' }], ['Extratos', { votoDoDetalhe: 'documento' as const }]] as [string, Parameters<typeof passoSemCadastro>[4]][]) {
      let g: GuardadoSemCadastro = { ...chamado, detalhe: { etapa: 'pronto', docs: ['Balanço'] } as unknown as GuardadoSemCadastro['detalhe'] };
      const vai = (em: number) => { const p = passoSemCadastro(g, quem, AGORA + em, EQUIPE, o); if (p) g = { ...g, ...p.guardar }; return p; };
      const um = vai(60 * S)!;
      expect([quem, um.alvo, /encerramento.*\*2026-000035\*|\*2026-000035\*.*encerramento/.test(um.responder), g.quem]).toEqual([quem, null, true, 'Vitor']);
      expect(vai(65 * S)).toBeNull();
      const dois = vai(80 * S)!;
      expect([dois.alvo, /30 minutos/.test(dois.responder), g.quem, g.avisos]).toEqual([null, true, 'Vitor', 2]);
      const tres = vai(100 * S)!;
      expect([tres.bloqueou, tres.alvo, g.bloqueadoAte]).toEqual([true, { uids: [], setor: 'contabil', nome: '' }, AGORA + 100 * S + T.BLOQUEIO_MS]);
      expect(tres.depois).toMatch(/água com açúcar/);
      expect(vai(300 * S)).toBeNull();
    }
  });
  it('escrito, ela pede para aguardar uma vez e nunca bloqueia; a mesma escolha e a mensagem comum não são nada', () => {
    for (const t of ['menu', 'quero falar com o Fernando']) {
      const p = escreve(chamado, t, 60 * S)!;
      expect([t, p.alvo, p.guardar.avisos, /2026-000035/.test(p.responder)]).toEqual([t, null, 1, true]);
      for (const em of [90, 200, 400]) expect(escreve({ ...chamado, ...p.guardar }, t, em * S)).toBeNull();
    }
    expect(toca(chamado, 'Vitor', 60 * S)).toBeNull();
    expect(escreve(chamado, 'segue o documento', 60 * S)).toBeNull();
  });
  it('antes de chamar alguém: 1ª e 2ª seguem, a 3ª volta para a 2ª com a pergunta dela, insistiu avisa e bloqueia (23/12/2026)', () => {
    const passo = (g: GuardadoSemCadastro, t: string, em: number, o: Parameters<typeof passoSemCadastro>[4]) => passoSemCadastro(g, t, AGORA + em, EQUIPE, { afunila: true, ...o });
    let g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'perguntou' };
    const documento = (t: string, em: number) => { const p = passo(g, t, em, { votoDoDetalhe: 'documento' }); if (p) g = { ...g, ...p.guardar }; return p; };
    const p0 = passo(g, 'Balancete, balanço e extratos', 0, { voto: 'Balancete, balanço e extratos' })!;
    g = { ...g, ...p0.guardar };
    expect(p0.enquete?.tipo).toBe('documento');
    expect(documento('Extratos', 5 * S)?.escolher).toBe('contabil');
    expect(documento('Balanço e balancete', 20 * S)?.enquete?.tipo).toBe('finalidade');
    const tres = documento('Extratos', 40 * S)!;
    expect(tres.responder).toMatch(/3 (vezes|escolhas).*vamos voltar a falar de balanço e balancete/);
    expect(errosDaFrase(tres.responder), tres.responder).toBe('');
    expect([tres.enquete?.tipo, g.detalhe?.docs, tres.alvo]).toEqual(['finalidade', ['Balanço', 'Balancete'], null]);
    expect(documento('Extratos', 43 * S)).toBeNull();
    // a conversa segue da segunda
    expect(passo(g, 'Auditoria está me cobrando', 60 * S, { votoDoDetalhe: 'finalidade' })?.guardar.detalhe?.finalidade).toBeTruthy();
    const quatro = documento('Extratos', 60 * S)!;
    expect([quatro.alvo, /30 minutos/.test(quatro.responder), g.semCadastro, g.detalhe?.docs, g.avisos]).toEqual([null, true, 'detalhando', ['Balanço', 'Balancete'], 2]);
    const cinco = documento('Extratos', 80 * S)!;
    expect([cinco.bloqueou, cinco.alvo, g.semCadastro, g.avisos]).toEqual([true, { uids: [], setor: 'contabil', nome: '' }, 'passou', 3]);
    expect(documento('Extratos', 300 * S)).toBeNull();
  });
  it('"selecionei errado" e "menu" sem parar: ajuda, avisa e bloqueia', () => {
    for (const [t, o] of [['menu', {}], [SELECIONEI_ERRADO, { votoDoDetalhe: 'documento' }]] as [string, Parameters<typeof passoSemCadastro>[4]][]) {
      let g: GuardadoSemCadastro = { avisoEm: AGORA, semCadastro: 'detalhando', setor: 'contabil', assunto: 'Balancete, balanço e extratos', detalhe: { etapa: 'documento' } as GuardadoSemCadastro['detalhe'] };
      // ele escolhe o assunto de novo e volta a tocar em "selecionei errado"
      const noDocumento = { semCadastro: 'detalhando' as const, setor: 'contabil' as const, assunto: 'Balancete, balanço e extratos', detalhe: { etapa: 'documento' } as GuardadoSemCadastro['detalhe'] };
      const r = [1, 2, 3, 4, 5].map(n => { if (t === SELECIONEI_ERRADO) g = { ...g, ...noDocumento }; const p = passoSemCadastro(g, t, AGORA + n * 20 * S, EQUIPE, { afunila: true, ...o }); if (p) g = { ...g, ...p.guardar }; return p?.bloqueou ? 'bloqueia' : /30 minutos/.test(p?.responder || '') ? 'alerta' : p ? 'segue' : null; });
      expect([t, r]).toEqual([t, ['segue', 'segue', 'segue', 'alerta', 'bloqueia']]);
    }
  });
  it('contarToque e quandoInsiste: o menu, a nota e a espera', () => {
    let t: T.Toques | null = null;
    const toque = (rotulo: string, em: number, trocas?: number) => { const r = T.contarToque(t, rotulo, AGORA + em, trocas); t = r.toques; return r.passa; };
    expect([toque('1️⃣ Guias do mês', 0), toque('2️⃣ Boleto de honorários', S), toque('1️⃣ Guias do mês', 2 * S), toque('0️⃣ Encerrar', 3 * S)]).toEqual([true, true, false, true]);
    expect(t!.ultima).toBe('2️⃣ Boleto de honorários');
    expect(toque('1️⃣ Guias do mês', 3 * S + T.TOQUES_VALEM_MS)).toBe(true);
    t = null;
    expect([toque('a', 0, 0), toque('b', S, 0)]).toEqual([true, false]);
    t = null;
    expect(toque('a', 0, -1)).toBe(false);
    expect([[{}, 0], [{ avisos: 1, avisouEm: AGORA }, 5], [{ avisos: 1, avisouEm: AGORA }, 20], [{ avisos: 2, avisouEm: AGORA }, 20], [{ avisos: 3, avisouEm: AGORA }, 20], [{ avisos: 3, avisouEm: AGORA }, 1801]].map(([a, em]) => T.quandoInsiste(a as T.Trocas, AGORA + (em as number) * S)))
      .toEqual(['avisa', 'cala', 'alerta', 'bloqueia', 'cala', 'avisa']);
    expect(['5️⃣ Falar sobre balancete (balanço, extratos, contabilidade)', '2️⃣ Boleto de honorários'].map(T.assuntoDoRotulo)).toEqual(['balancete', 'boleto de honorários']);
  });
  it('com alguém da equipe já respondendo, ela não fala', () => {
    expect(mexeNaEspera({ ...chamado, pessoa: { uid: 'vit', em: AGORA + 5 * S } }, { enquete: 'pessoa', voto: 'Fernando', texto: 'Fernando' }, AGORA + 60 * S, EQUIPE)).toBeNull();
  });
  it('o ponto sai só do fim, e só o último', () => {
    expect(['Oi. Tudo certo.', 'Já chamei a Ana. 😊', 'Um instante...', 'Tudo bem?', 'Lista:\n1. um.'].map(semPontoFinal)).toEqual(['Oi. Tudo certo', 'Já chamei a Ana 😊', 'Um instante...', 'Tudo bem?', 'Lista:\n1. um.']);
  });
});
