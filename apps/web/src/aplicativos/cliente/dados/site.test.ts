import { describe, expect, it } from 'vitest';
import { enderecoDoSite, SITE_NO_AR } from './site';

describe('enderecoDoSite', () => {
  it('com a marca do site, fica no mesmo endereço', () => {
    expect(enderecoDoSite('/')).toBe('/');
  });

  it('sem a marca, vai para o site no ar', () => {
    expect(enderecoDoSite(null)).toBe(SITE_NO_AR);
    expect(enderecoDoSite(undefined)).toBe(SITE_NO_AR);
    expect(enderecoDoSite('')).toBe(SITE_NO_AR);
  });

  it('a marca não leva para outro lugar: só "/" vale', () => {
    expect(enderecoDoSite('https://outro.exemplo/')).toBe(SITE_NO_AR);
    expect(enderecoDoSite('//outro.exemplo')).toBe(SITE_NO_AR);
    expect(enderecoDoSite('/outra')).toBe(SITE_NO_AR);
  });
});
