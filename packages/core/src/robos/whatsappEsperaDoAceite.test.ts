import { describe, expect, it } from 'vitest';
import * as E from './whatsappEsperaDoAceite';
import { errosDaFrase, vozDaSona } from './whatsappJeitoDaSona';
import { prazoDoAceite } from './whatsappPrazoDoAceite';
import { atendimentoAberto, atendimentoAceito, atendimentoChamado, atendimentoEncaminhado, avisosDoProtocolo, lerAtendimento } from './whatsappProtocolo';

const T = Date.UTC(2026, 11, 22, 18), MIN = 60000, NOITE = Date.UTC(2026, 11, 23, 1);
const e = { numero: '5538999990000', protocolo: '2026-000001', nome: 'Vitor', desde: T };
const aberto = atendimentoAberto('2026-000001', 'contabil', ['u1'], new Date(T));

describe('o cliente esperando quem foi chamado', () => {
  it('2 minutos chama de novo, 5 pergunta, uma vez cada; fora do expediente para', () => {
    expect([1.9, 2, 4.9, 5].map(m => E.passoDaEspera(e, T + m * MIN))).toEqual([null, 'chamar', 'chamar', 'perguntar']);
    expect(E.passoDaEspera({ ...e, chamou: true }, T + 3 * MIN)).toBeNull();
    expect(E.passoDaEspera({ ...e, perguntou: true }, T + 9 * MIN)).toBeNull();
    expect([E.passoDaEspera(e, T + E.ESPERA_VALE_MS), E.passoDaEspera({ ...e, desde: NOITE }, NOITE + 5 * MIN)]).toEqual(['parar', 'parar']);
  });
  it('para quando aceitam ou quando alguém da equipe escreve', () => {
    const aceito = atendimentoAceito(aberto, { uid: 'u1', nome: 'Vitor' }, new Date(T));
    expect([E.esperaOAceite(aberto, e, []), E.esperaOAceite(aceito, e, []), E.esperaOAceite(aberto, e, [{ de: 'equipe', em: new Date(T + MIN).toISOString() }])]).toEqual([true, false, false]);
    expect([E.todosOcupados(['u1'], [aceito]), E.todosOcupados(['u1', 'u2'], [aceito]), E.todosOcupados(['u1'], [aberto]), E.todosOcupados([], [aceito])]).toEqual([true, false, false, false]);
  });
  it('as respostas, tocadas ou escritas', () => {
    for (const t of [E.euAguardo('Vitor', 'masculino'), E.euAguardo('Clara', 'feminino'), E.euAguardo('Luiz'), E.AGUARDO_A_EQUIPE, 'sim', 'Pode ser', 'ok, aguardo', 'não, é só com ela']) expect(E.respostaDaEspera(t), t).toBe('aguarda');
    for (const t of [E.ME_ENCAMINHA, E.NAO_POSSO_AGORA, 'não', 'não consigo esperar', 'pode ser qualquer pessoa', 'estou com pressa']) expect(E.respostaDaEspera(t), t).toBe('encaminha');
    for (const t of ['preciso também do balanço de 2025', '👍', '']) expect(E.respostaDaEspera(t), t).toBeNull();
  });
  it('as frases no jeito da Sona, com e sem nome', () => {
    const listas = [E.FRASES_DE_CHAMAR_DE_NOVO, E.FRASES_DA_FILA, E.FRASES_DE_QUEM_AGUARDA, E.FRASES_DE_QUEM_AGUARDA_NA_FILA, E.FRASES_DE_ENCAMINHAR, E.FRASES_SEM_OUTRA_PESSOA, E.FRASES_DE_QUEM_NAO_ESPERA_A_EQUIPE];
    for (const nome of ['Vitor', '']) for (let s = 0; s < 1; s += 0.1) {
      const ditas = [...listas.map(l => E.fraseDaEspera(l, nome, vozDaSona(s))), ...[true, false].map(f => E.enqueteDaEspera({ nome }, f, vozDaSona(s)).pergunta)];
      for (const t of ditas) { expect(errosDaFrase(t), t).toBe(''); expect(t).toMatch(/^\*?\p{Lu}/u); expect(t).not.toMatch(/\.$/); expect(t).not.toMatch(/\b(ele|ela|chamado|ocupado)\b/i); }
    }
    expect(E.fraseDaEspera(E.FRASES_DE_CHAMAR_DE_NOVO, 'Vitor')).toBe('Hmmm, irei chamar *Vitor* novamente');
    expect(E.enqueteDaEspera({ nome: 'Vitor' }, false).pergunta).toBe('Parece que Vitor não está disponível agora, consegue aguardar mais 5 minutos?');
  });
  it('chamar de novo toca na tela, aparece para a equipe e não mexe no prazo do aceite', () => {
    const um = atendimentoChamado(aberto, new Date(T + 2 * MIN)), dois = atendimentoChamado(um, new Date(T + 5 * MIN));
    expect(lerAtendimento(dois)!.passos.map(p => p.tipo)).toEqual(['aberto', 'chamado']);
    expect(avisosDoProtocolo([dois], () => 'Vitor').map(x => x.texto)).toEqual(['15:05 · 🔔 O cliente está esperando: a Sona chamou Vitor de novo']);
    const fila = atendimentoChamado(atendimentoEncaminhado(aberto, 'contabil', ['u1', 'u2'], new Date(T), 'cliente', { nota: 'x' }), new Date(T + 2 * MIN));
    expect([prazoDoAceite(fila, T + 29 * MIN), prazoDoAceite(fila, T + 31 * MIN)]).toEqual([null, 'cobrar']);
    // "Agora não" aos 3 min: aos 5 a Sona chamou de novo, e o cartão volta
    const ate = T + 3 * MIN + E.ADIA_O_PEDIDO_MS;
    expect([E.pedidoAdiado(um, ate, T + 4 * MIN), E.pedidoAdiado(dois, ate, T + 6 * MIN), E.pedidoAdiado(um, 0, T)]).toEqual([true, false, false]);
  });
});
