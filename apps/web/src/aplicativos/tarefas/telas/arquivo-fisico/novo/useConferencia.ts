// O estado da conferência de uma fileira: as caixas lidas ficam só na memória, nada é gravado. Por enquanto só o contrato: o
// corpo devolve null.
import type { arquivoFisico as af } from '@nads/core';

export interface VmDaConferencia {
  lugar: af.Lugar;
  /** af.conferirFileira(caixas, lugar, [...lidos]) */
  resultado: af.Conferencia;
  lidos: ReadonlySet<string>;
  temMarcas: boolean;
  /** depois do Terminar: mostra só as que faltaram */
  terminada: boolean;
  /** a frase da última leitura (role="status") */
  ultima: string;
  /** tocar na linha marca ou desmarca */
  marcar(id: string): void;
  /** o QR lido na conferência; false quando não é de uma caixa */
  ler(textoDoQr: string): boolean;
  terminar(): void;
  /** fecha sem perguntar (quem chama já perguntou) */
  fechar(): void;
}

export function useConferencia(_: { lugar: af.Lugar | null; caixas: readonly af.Caixa[]; fechar: () => void }): VmDaConferencia | null {
  return null;
}
