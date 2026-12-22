// Sair da conta tira o código deste celular (sem impedir o sair) e o registro que falha avisa a tela.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const falso = vi.hoisted(() => ({
  updateDoc: vi.fn(),
  conta: { uid: 'u1', email: '' } as { uid: string; email: string } | null,
  ouvintes: {} as Record<string, (x: unknown) => void>,
}));
vi.mock('firebase/firestore', () => ({ doc: (_b: unknown, c: string, id: string) => c + '/' + id, getDoc: vi.fn(), updateDoc: falso.updateDoc, arrayRemove: (t: string) => ({ tira: t }) }));
vi.mock('../../tarefas/dados/entregas.firestore', () => ({ bancoDoEntregas: () => ({}), contaDoEntregas: () => falso.conta }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/app', () => ({ App: {} }));
vi.mock('@capacitor/haptics', () => ({ Haptics: {}, ImpactStyle: {}, NotificationType: {} }));
vi.mock('@capacitor/status-bar', () => ({ StatusBar: {}, Style: {} }));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: {
  createChannel: async () => undefined,
  checkPermissions: async () => ({ receive: 'granted' }),
  addListener: async (nome: string, f: (x: unknown) => void) => { falso.ouvintes[nome] = f; return { remove: async () => undefined }; },
  register: async () => undefined,
} }));

import { codigoDesteAparelho, ligarAvisos } from './aparelho';
import { ESPERA_AO_SAIR_MS, tirarCodigoDoAparelho } from './avisosDoAparelho.firestore';

beforeEach(() => {
  const dados = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => dados.get(k) ?? null, setItem: (k: string, v: string) => { dados.set(k, v); } });
  falso.updateDoc.mockReset();
  falso.conta = { uid: 'u1', email: '' };
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('os avisos do celular', () => {
  it('guarda o código registrado e avisa quando o registro falha', async () => {
    const codigo = vi.fn(), falhou = vi.fn();
    await ligarAvisos(codigo, () => undefined, falhou);
    falso.ouvintes.registration({ value: 'abc' });
    expect(codigo).toHaveBeenCalledWith('abc');
    expect(codigoDesteAparelho()).toBe('abc');
    falso.ouvintes.registrationError({ error: 'x' });
    expect(falhou).toHaveBeenCalled();
  });
  it('ao sair, tira só o código deste aparelho da conta', async () => {
    falso.updateDoc.mockResolvedValue(undefined);
    await tirarCodigoDoAparelho('abc');
    expect(falso.updateDoc).toHaveBeenCalledWith('usuarios/u1', { fcmTokens: { tira: 'abc' } });
  });
  it('sem código ou sem conta não grava', async () => {
    await tirarCodigoDoAparelho('');
    falso.conta = null;
    await tirarCodigoDoAparelho('abc');
    expect(falso.updateDoc).not.toHaveBeenCalled();
  });
  it('erro ou banco sem resposta não impedem o sair', async () => {
    falso.updateDoc.mockRejectedValueOnce(new Error('negado'));
    await expect(tirarCodigoDoAparelho('abc')).resolves.toBeUndefined();
    vi.useFakeTimers();
    falso.updateDoc.mockReturnValue(new Promise(() => undefined));
    const saindo = tirarCodigoDoAparelho('abc');
    await vi.advanceTimersByTimeAsync(ESPERA_AO_SAIR_MS);
    await expect(saindo).resolves.toBeUndefined();
  });
});
