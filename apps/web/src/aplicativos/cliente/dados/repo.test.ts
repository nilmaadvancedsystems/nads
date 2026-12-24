import { describe, expect, it, vi } from 'vitest';
import type { RepoAreaCliente } from './areaCliente';
import { comGuiasDoSci } from './repo';
import type { RepoSciReport } from './sciReport';

const TOKEN = 'a'.repeat(40);

/** os dois lados de mentira, só com o que o comGuiasDoSci usa: o assinar do espelho e as guias da função */
function montar() {
  const guias = vi.fn(async () => ({ estado: 'sem acesso' as const }));
  const assinar = vi.fn(() => () => { /* nada a parar */ });
  const repo = comGuiasDoSci({ assinar } as unknown as RepoAreaCliente, { guias } as unknown as RepoSciReport);
  return { repo, guias, assinar };
}

describe('Área do Cliente: as guias do SCI Report junto às outras', () => {
  it('sem link aberto (a tela de entrar) não pergunta nada à função', () => {
    const { repo, guias, assinar } = montar();
    repo.assinar('', () => { /* a tela */ });
    expect(assinar).toHaveBeenCalledTimes(1);
    expect(guias).not.toHaveBeenCalled();
  });

  it('com o link aberto pergunta uma vez, com o token dele', () => {
    const { repo, guias } = montar();
    repo.assinar(TOKEN, () => { /* a tela */ });
    expect(guias).toHaveBeenCalledTimes(1);
    expect(guias).toHaveBeenCalledWith(TOKEN);
  });
});
