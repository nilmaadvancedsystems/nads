// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { acharParte, capitulosDoTutorial, passosComDados, passosDaTela, passosDoTutorial, passosQueExistem, telasComTutorial, todosOsPassos } from './tutorial';

const TODAS = ['inicio', 'documentos', 'dp', 'chamados', 'faturamento', 'empresa', 'contato'];

describe('o tutorial guiado (13/11/2026)', () => {
  // 15/11/2026: "procura exemplos de tutorias em sites famosos, e use como base"
  it('o tour de boas-vindas é curto: 5 passos com parte, entre o cartão do começo e o do fim', () => {
    for (const modo of ['pc', 'celular'] as const) {
      const p = passosDoTutorial(modo, TODAS);
      expect([p[0].id, p[p.length - 1].id]).toEqual(['oi', 'pronto']);
      expect([p[0].alvo, p[p.length - 1].alvo]).toEqual([undefined, undefined]);
      expect(p.filter(x => x.alvo)).toHaveLength(5);
    }
    expect(passosDoTutorial('pc', TODAS).map(p => p.id)).toEqual(['oi', 'menu', 'precisa', 'a-pagar', 'lista', 'sol-nova', 'pronto']);
    expect(passosDoTutorial('celular', TODAS).map(p => p.id)).toEqual(['oi', 'abas', 'precisa', 'a-pagar', 'lista', 'sol-nova', 'pronto']);
  });
  it('sem os Documentos, o passo deles sai do tour; as guias ficam no Início (29/12/2026)', () => {
    expect(passosDoTutorial('pc', ['inicio', 'chamados']).map(p => p.id)).toEqual(['oi', 'menu', 'precisa', 'a-pagar', 'sol-nova', 'pronto']);
  });
  it('a parte que não está na tela sai dos passos (28/12/2026: sem guia vencida, sai o passo dela)', () => {
    const guias = passosDaTela('pc', TODAS, 'inicio').filter(p => p.capitulo === 'Guias' || p.id === 'direito');
    expect(passosQueExistem(guias, s2 => s2 !== '.cli-ini-recalcular').map(p => p.id)).toEqual(['guias-numeros', 'a-pagar', 'guias-todas', 'direito']);
    expect(passosQueExistem(guias, () => true)).toHaveLength(guias.length);
    expect(passosQueExistem(guias, () => false)).toHaveLength(guias.length);
    // o passo de uma aba de dentro vale pela aba
    expect(passosQueExistem(passosDaTela('pc', TODAS, 'dp'), s2 => s2.includes('data-aba')).map(p => p.id)).toEqual(['equipe', 'admissao', 'ferias', 'custo', 'folha', 'datas']);
  });
  it('o que é só do PC ou só do celular fica no jeito certo; as telas que dá para escolher', () => {
    expect(passosDaTela('pc', TODAS, 'inicio').some(p => p.id === 'direito')).toBe(true);
    expect(passosDaTela('celular', TODAS, 'inicio').some(p => p.id === 'direito')).toBe(false);
    const lista = (modo: 'pc' | 'celular') => passosDaTela(modo, TODAS, 'documentos').find(p => p.id === 'lista')!.marcas!.map(m => m.texto).join(' ');
    expect(lista('pc')).toContain('Arraste o mouse');
    expect(lista('celular')).not.toContain('mouse');
    for (const p of todosOsPassos('celular', TODAS)) expect(p.texto).not.toMatch(/Ctrl|botão direito/);
    expect(telasComTutorial('pc', TODAS.map(id => ({ id }))).map(t => t.id)).toEqual(TODAS);
  });
  it('sem a folha, sai o custo; sem o faturamento, sai a tela dele', () => {
    const dp = passosDaTela('pc', TODAS, 'dp'), fat = passosDaTela('pc', TODAS, 'faturamento');
    expect(passosComDados(dp, { folha: false, faturamento: true }).map(p => p.id)).toEqual(['equipe', 'admissao', 'ferias', 'folha', 'datas']);
    expect(passosComDados(fat, { folha: true, faturamento: false })).toEqual([]);
    expect(passosComDados(fat, { folha: false, faturamento: true })).toHaveLength(fat.length);
  });
  it('das opções do alvo, vale a primeira que existe na tela', () => {
    document.body.innerHTML = '<p class="b"></p><p class="a"></p>';
    expect(acharParte('.x || .a || .b')?.className).toBe('a');
    expect(acharParte('.x')).toBeNull();
  });
  it('cada passo tem título e texto', () => {
    for (const p of todosOsPassos('pc', TODAS)) expect(p.titulo && p.texto).toBeTruthy();
  });
  it('os capítulos do tour, na ordem, sem o começo e o fim', () => {
    expect(capitulosDoTutorial(passosDoTutorial('pc', TODAS))).toEqual(['Menu', 'Início', 'Guias', 'Documentos', 'Solicitações']);
  });
  it('o "?" de cada tela: só os passos dela, sem os cartões e o menu', () => {
    expect(passosDaTela('pc', TODAS, 'dp').map(p => p.id)).toEqual(['equipe', 'admissao', 'ferias', 'custo', 'folha', 'datas']);
    expect(passosDaTela('celular', TODAS, 'inicio').map(p => p.id)).toEqual(['precisa', 'guias-numeros', 'a-pagar', 'vencida', 'guias-todas', 'busca', 'sino']);
    expect(passosDaTela('pc', TODAS, 'empresa').map(p => p.id)).toEqual(['cadastro', 'empresa']);
    for (const aba of TODAS) expect(passosDaTela('pc', TODAS, aba).length).toBeGreaterThan(0);
    expect(passosDaTela('pc', ['inicio'], 'dp')).toEqual([]);
  });
  it('as abas de dentro do Registro se abrem sozinhas no passo', () => {
    expect(passosDaTela('pc', TODAS, 'dp').every(p => p.clicar?.includes('data-aba'))).toBe(true);
  });
  it('o balão curto: o texto em até 140 letras e até 3 tópicos', () => {
    for (const p of todosOsPassos('pc', TODAS)) {
      if (p.marcas?.length) expect(p.texto.length).toBeLessThanOrEqual(140);
      expect(p.marcas?.length ?? 0).toBeLessThanOrEqual(3);
    }
  });
});
