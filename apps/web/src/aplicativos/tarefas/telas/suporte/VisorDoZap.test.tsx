// @vitest-environment jsdom
// O Esc na foto em tela cheia (19/12/2026): fecha só a foto e volta ao WhatsApp; a conversa, a janela e a tela de trás não veem.
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { VmDosClientes } from './useClientesNoWhatsapp';
import { VisorDoZap } from './VisorDoZap';

afterEach(cleanup);

const foto = { ancora: '1|w1', wid: 'w1', minha: false, quem: 'Cliente', diaInteiro: '19/12/2026', hora: '10:00', texto: '', estrela: false, arquivo: { id: 'a1', tipo: 'image', nome: 'foto.jpg', url: 'blob:x' } };
const c = { empresa: 'Empresa', foto: '', mensagens: [foto] } as unknown as NonNullable<VmDosClientes['aberta']>;

it('o Esc fecha só a foto e não chega aos outros ouvintes', () => {
  const fecharVisor = vi.fn();
  const vm = { visor: '1|w1', fecharVisor, abrirVisor: vi.fn(), ver: vi.fn() } as unknown as VmDosClientes;
  const deTras = vi.fn();
  document.addEventListener('keydown', deTras);
  window.addEventListener('keydown', deTras);
  render(<VisorDoZap vm={vm} c={c} />);
  const botao = document.querySelector('.zap-visor button')!;
  fireEvent.keyDown(botao, { key: 'Escape' });
  expect(fecharVisor).toHaveBeenCalledTimes(1);
  expect(deTras).not.toHaveBeenCalled();
  document.removeEventListener('keydown', deTras);
  window.removeEventListener('keydown', deTras);
});

it('a foto que saiu da conversa (apagada) fecha o visor em vez de mostrar outra, e o Esc seguinte não é engolido', () => {
  const fecharVisor = vi.fn();
  const vm = { visor: '9|w9', fecharVisor, abrirVisor: vi.fn(), ver: vi.fn() } as unknown as VmDosClientes;
  const deTras = vi.fn();
  window.addEventListener('keydown', deTras);
  render(<VisorDoZap vm={vm} c={c} />);
  expect(document.querySelector('.zap-visor')).toBeNull();
  expect(fecharVisor).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(deTras).toHaveBeenCalledTimes(1);
  expect(fecharVisor).toHaveBeenCalledTimes(1);
  window.removeEventListener('keydown', deTras);
});

it('a foto com miniatura que não baixou mostra o erro e deixa tentar de novo (19/12/2026)', () => {
  const abrirVisor = vi.fn();
  const comErro = { ...foto, arquivo: { id: 'a1', tipo: 'image', nome: 'foto.jpg', miniatura: 'data:x', erro: 'Não baixou: robô fora' } };
  const vm = { visor: '1|w1', fecharVisor: vi.fn(), abrirVisor, ver: vi.fn() } as unknown as VmDosClientes;
  render(<VisorDoZap vm={vm} c={{ ...c, mensagens: [comErro] } as typeof c} />);
  expect(document.querySelector('.zap-visor-borrada')).not.toBeNull();
  expect(document.querySelector('.zap-visor-espera')?.textContent).toContain('Não baixou: robô fora');
  fireEvent.click(Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Tentar de novo')!);
  expect(abrirVisor).toHaveBeenCalledWith('1|w1');
});
