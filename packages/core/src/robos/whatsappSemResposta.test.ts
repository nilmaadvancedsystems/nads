// Ninguém respondeu ao "tudo bem?" (29/12/2026): em 30 segundos a Sona segue sozinha com o menu.
import { describe, expect, it } from 'vitest';
import { ESPERA_O_TUDO_BEM_MS, FRASES_SEM_RESPOSTA, ficouSemResposta, passoSemCadastro } from './whatsappSemCadastro';

const AGORA = Date.parse('2026-12-29T14:00:00-03:00');
const EQUIPE = [{ uid: 'n', nome: 'Nilma', departamento: 'fiscal', nivel: 'dono', ativo: true }];
const oi = () => passoSemCadastro(null, 'oi', AGORA, EQUIPE)!;
const seguir = (g: Parameters<typeof passoSemCadastro>[0], depois: number) => passoSemCadastro(g, '', AGORA + depois, EQUIPE, { semResposta: true });

describe('sem resposta ao tudo bem', () => {
  it('antes dos 30 segundos ela espera', () => {
    expect(oi().guardar.semCadastro).toBe('cumprimentou');
    expect(seguir(oi().guardar, ESPERA_O_TUDO_BEM_MS - 1000)).toBeNull();
  });
  it('aos 30 segundos manda uma frase gentil e o menu', () => {
    const p = seguir(oi().guardar, ESPERA_O_TUDO_BEM_MS)!;
    expect(FRASES_SEM_RESPOSTA).toContain(p.responder);
    expect(p.enquete?.tipo).toBe('assunto');
    expect(p.enquete!.opcoes.map(o => o.rotulo)).toContain('Guias e impostos');
    expect(p.alvo).toBeNull();
    expect(p.guardar.semCadastro).toBe('perguntou');
    // uma vez só
    expect(seguir(p.guardar, 2 * ESPERA_O_TUDO_BEM_MS)).toBeNull();
  });
  it('o que ele já tinha escrito segue para quem atender', () => {
    const g = passoSemCadastro(null, 'queria uma informação', AGORA, EQUIPE)!.guardar;
    expect(seguir(g, ESPERA_O_TUDO_BEM_MS)!.guardar.disse).toBe('queria uma informação');
  });
  it('quieta se a equipe escreveu, se ele está bloqueado ou se já passou muito tempo', () => {
    const g = oi().guardar;
    expect(ficouSemResposta({ ...g, pessoa: { uid: 'n', em: AGORA + 5000 } }, AGORA + ESPERA_O_TUDO_BEM_MS)).toBe(false);
    expect(ficouSemResposta({ ...g, bloqueadoAte: AGORA + 3600000 }, AGORA + ESPERA_O_TUDO_BEM_MS)).toBe(false);
    expect(ficouSemResposta(g, AGORA + 3600000)).toBe(false);
  });
});
