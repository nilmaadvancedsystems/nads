// O estado e as fábricas dos vi.mock dos testes da tela nova (o cabeçalho para copiar está no ajuda.tsx). Fica à parte do
// ajudante de propósito: a fábrica roda no meio do import da tela, e não pode importar quem importa a tela.
import type { arquivoFisico as af } from '@nads/core';
import { useEffect, useSyncExternalStore } from 'react';
import type { Mock } from 'vitest';
import type { RepoArquivoFisico } from '../../../../dados/arquivoFisico';

interface EstadoDoTeste {
  /** o repositório de agora; para um que falha: estado.repo = { ...estado.repo, criar: async () => 'Sem internet.' }, antes de montar */
  repo: RepoArquivoFisico;
  admin: boolean;
  toast: Mock<(mensagem: string) => void>;
  /** a pergunta do sistema: sem mais nada, a pessoa confirma (true); para desistir, estado.modal.mockResolvedValueOnce(false) */
  modal: Mock<(o: { titulo: string; texto?: string }) => Promise<unknown>>;
  aviso: Mock<(o: unknown) => void>;
  /** o HTML de cada documento mandado para a impressora (só com o mock do imprimirHtml) */
  impresso: Mock<(html: string) => void>;
  /** a câmera montada na tela (só com o mock do leitorDeCodigo); `ativo` false: pausada */
  leitor: { ativo: boolean; achou: (codigos: string[]) => void } | null;
}

/** O que os mocks leem. Quem enche é o prepararTeste(), do zero a cada teste. */
export const estado = {} as EstadoDoTeste;

const CADASTROS = {};

/** dados/repo */
export const mockDoRepo = () => ({
  useArquivoFisico: () => { useSyncExternalStore(estado.repo.assinar, estado.repo.versao, estado.repo.versao); return estado.repo; },
  useTodosOsCadastros: () => CADASTROS,
});

/** dados/fonte */
export const mockDaFonte = () => ({ empresasNovas: (): af.EmpresaDoArquivo[] => [] });

/** casca/operador */
export const mockDoOperador = () => ({ useOperador: () => ({ operador: { nome: 'Savio', admin: estado.admin } }) });

/** @nads/ui: tudo de verdade, menos o useRetorno */
export const mockDaUi = async (original: () => Promise<unknown>) => ({
  ...(await original() as object),
  useRetorno: () => ({ toast: estado.toast, modal: estado.modal, aviso: estado.aviso }),
});

/** comum/leitorDeCodigo (só para quem testa a câmera): a detecção continua a de verdade; o que ela lê vem do lerQr() */
export const mockDoLeitor = async (original: () => Promise<unknown>) => ({
  ...(await original() as object),
  useLeitorDeCodigo: (_: unknown, o: { ativo: boolean; achou: (codigos: string[]) => void }) => {
    useEffect(() => { estado.leitor = { ativo: o.ativo, achou: o.achou }; });
    useEffect(() => () => { estado.leitor = null; }, []);
    return { erro: '', aberta: true, lanterna: null, alternarLanterna: () => undefined, podeTrocar: false, trocar: () => undefined };
  },
});

/** telas/dp/imprimirHtml (só para quem imprime): nada vai para a impressora, e o HTML fica em estado.impresso */
export const mockDoImprimirHtml = () => ({ imprimirHtml: (html: string) => { estado.impresso(html); } });
