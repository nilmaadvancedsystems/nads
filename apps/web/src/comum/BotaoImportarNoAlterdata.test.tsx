// @vitest-environment jsdom
// A importação que falhou depois do Concluir pode ter entrado no Alterdata: o botão pede para conferir antes de mandar de novo, e o
// pedido vai marcado como conferido.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const gravados: Record<string, unknown>[] = [];
const modais: { titulo: string; html: string }[] = [];
let resposta = true;
let ouvir: ((d: Record<string, unknown>) => void) | null = null;
vi.mock('@nads/ui', () => ({
  Icone: () => null, LogoExcel: () => null, LogoSciReport: () => null, MenuSuspenso: () => null,
  useRetorno: () => ({ aviso: () => undefined, modal: async (m: { titulo: string; html: string }) => { modais.push(m); return resposta; } }),
}));
vi.mock('../aplicativos/tarefas/etapas/conferencia/telas/importacao/partes/MarcaAlterdata', () => ({ MarcaAlterdata: () => null }));
vi.mock('../aplicativos/tarefas/dados/notasDoFiscal.firestore', () => ({ roboDePcDoUsuario: () => ({ rotulo: 'Teste', maquina: 'pc-teste' }) }));
vi.mock('../aplicativos/tarefas/dados/useConexaoDoRobo', () => ({ marcarPedidoFeito: () => undefined, useConexaoDoRobo: () => ({ erro: '', limpar: () => undefined }) }));
vi.mock('../aplicativos/tarefas/dados/entregas.firestore', () => ({ contaDoEntregas: () => ({ uid: 'u1', email: 'ana@exemplo.com' }) }));
vi.mock('../aplicativos/tarefas/dados/importarNoAlterdata.firestore', () => ({
  gravarPedidoAlterdata: async (d: Record<string, unknown>) => { gravados.push(d); return 'p' + gravados.length; },
  ouvirPedidoAlterdata: (_id: string, chegou: (d: Record<string, unknown>) => void) => { ouvir = chegou; return () => undefined; },
}));
vi.mock('./modoDesenvolvedor', () => ({ ligadoAoBanco: () => true }));
vi.mock('./useBaixarParaOSci', () => ({ useBaixarParaOSci: () => ({ ligado: false, ocupado: false, baixar: () => undefined }) }));
const { BotaoImportarNoAlterdata } = await import('./BotaoImportarNoAlterdata');

const botao = () => screen.getByRole('button') as HTMLButtonElement;
beforeEach(() => { localStorage.clear(); gravados.length = modais.length = 0; resposta = true; ouvir = null; });
afterEach(cleanup);
async function primeiroPedido(volta: Record<string, unknown>) {
  render(<BotaoImportarNoAlterdata codigo={901} empresa="EMPRESA TESTE" lote="teste 01/2026" origem="teste" planilha={() => ({ bytes: new Uint8Array([1]), linhas: 2 })} />);
  fireEvent.click(botao());
  await waitFor(() => expect(ouvir).not.toBeNull());
  act(() => ouvir!(volta));
}

it('pode ter importado: pede a conferência, e só vai de novo confirmado', async () => {
  await primeiroPedido({ status: 'erro', erro: 'pode ter importado', podeTerImportado: true });
  expect(gravados[0].origem).toBe('teste');
  expect(screen.getByText('Pode ter importado: confira o lote no Alterdata')).toBeTruthy();
  resposta = false;
  fireEvent.click(botao());
  await waitFor(() => expect(modais).toHaveLength(2));
  expect(modais[1].titulo).toBe('Já conferiu no Alterdata?');
  expect(gravados).toHaveLength(1);
  resposta = true;
  fireEvent.click(botao());
  await waitFor(() => expect(gravados).toHaveLength(2));
  expect(gravados[1].origem).toBe('teste · conferido');
});

it('a recusa do Alterdata continua como sempre: importar de novo sem a pergunta', async () => {
  await primeiroPedido({ status: 'erro', erro: 'o Alterdata não importou: data de trava' });
  expect(screen.getByText('Não importou: data de trava')).toBeTruthy();
  fireEvent.click(botao());
  await waitFor(() => expect(gravados).toHaveLength(2));
  expect(modais[1].titulo).toBe('Importar no Alterdata?');
  expect(gravados[1].origem).toBe('teste');
});
