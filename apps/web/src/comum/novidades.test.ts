import { describe, expect, it } from 'vitest';
import { robos } from '@nads/core';
import { NOVIDADES, novidadeLigada } from './novidades';

describe('novidades em teste', () => {
  it('ainda não aprovada: só com o modo desenvolvedor ligado', () => {
    expect(NOVIDADES.administrativo.aprovada).toBe(false);
    expect(novidadeLigada('administrativo', false)).toBe(false);
    expect(novidadeLigada('administrativo', true)).toBe(true);
  });

  it('aprovada: vale para todos, com ou sem o modo desenvolvedor (o Início novo, 13/11/2026)', () => {
    expect(NOVIDADES['inicio-novo'].aprovada).toBe(true);
    expect(novidadeLigada('inicio-novo', false)).toBe(true);
    expect(novidadeLigada('inicio-novo', true)).toBe(true);
  });

  it('a consultoria pelo chat fica só no modo desenvolvedor até o dono aprovar (23/12/2026)', () => {
    expect(NOVIDADES['ajustes-da-sona'].aprovada).toBe(true);
    expect(NOVIDADES['consultoria-pelo-chat'].aprovada).toBe(false);
    expect(novidadeLigada('consultoria-pelo-chat', false)).toBe(false);
    expect(novidadeLigada('consultoria-pelo-chat', true)).toBe(true);
  });

  it('o Nadszap: o site e o robô concordam sobre quem vê (senão a Sona passa a conversa para quem não consegue abrir)', () => {
    expect(NOVIDADES.whatsapp.aprovada).toBe(robos.NADSZAP_PARA_A_EQUIPE);
  });
});
