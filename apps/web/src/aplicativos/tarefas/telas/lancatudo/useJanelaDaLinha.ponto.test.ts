// 28/12/2026: os juros digitados com ponto ("10.50") viravam 1.050,00. Valores inventados.
import { lancatudo as lt } from '@nads/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useJanelaDaLinha } from './useJanelaDaLinha';

function gravado(valorDigitado: string): number {
  const gravarLinha = vi.fn(() => true);
  const vm = { regras: [], linhas: [], linhasDoPlano: [], cnpjDaEmpresa: '', nomeDoBanco: 'Banco', nomeDaConta: () => '', valor: (v: number) => String(v), dataBR: (d: string) => d, gravarLinha, fecharLinha: () => {} };
  const l = { id: 'l1', data: '2026-12-22', valor: -500000, historico: 'PIX', historicoDoBanco: 'PIX', conta: '20001', contaDoBanco: '10501', situacao: 'pendente', origem: '' } as unknown as lt.LinhaDoRegistro;
  let j!: ReturnType<typeof useJanelaDaLinha>;
  function Tela() {
    j = useJanelaDaLinha(vm as never, l);
    if (!j.partidas.length) j.adicionarPartida('juros');
    else if (!j.partidas[0].valor) j.mudarPartida(0, { conta: '30001', valor: valorDigitado });
    return null;
  }
  renderToStaticMarkup(createElement(Tela));
  j.gravar();
  return (gravarLinha.mock.calls[0] as unknown as [unknown, { partidas: lt.PartidaDaLinha[] }])[1].partidas[0].valor;
}

describe('o valor digitado da partida', () => {
  it.each([['10,50', 1050], ['10.50', 1050], ['10.5', 1050], ['1.050', 105000], ['1.050,00', 105000], ['1.050.50', 105050]])('"%s" vale %i centavos', (digitado, centavos) => {
    expect(gravado(digitado)).toBe(centavos);
  });
});
