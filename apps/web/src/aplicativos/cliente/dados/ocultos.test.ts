import { describe, expect, it } from 'vitest';
import { oculto, OCULTOS } from './ocultos';

describe('ocultos (29/12/2026)', () => {
  it('os três quadros pequenos do Início estão fora da tela', () => {
    expect(['inicio.dp', 'inicio.chamados', 'inicio.documentos'].every(oculto)).toBe(true);
  });
  it('a pesquisa do alto saiu (e com ela o Ctrl+K)', () => { expect(oculto('topo.busca')).toBe(true); });
  it('Pedidos e Solicitações saíram', () => { expect(oculto('chamados.tela')).toBe(true); });
  it('o que não está na lista aparece', () => { expect(oculto('inicio.vendas')).toBe(false); });
  it('sem nome repetido', () => { expect(new Set(OCULTOS.map(o => o.id)).size).toBe(OCULTOS.length); });
});
