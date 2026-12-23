// A atualização do app do Entregas (23/12/2026, o dono: "coloca uma forma facil de atualizar o apk"): o app instalado confere,
// ao abrir e a cada volta para a frente (no máximo de 10 em 10 minutos), a versão do APK publicado no site da equipe
// (/app/entregas-nilma.json). Com versão mais nova, a aba Mais mostra "Atualizar o app" e um aviso aparece uma vez por versão;
// o toque abre o APK no navegador do celular, que baixa e instala por cima (as contas e a rota continuam). Fora do app (o
// site no navegador), nada disto roda.
import { entregas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useSyncExternalStore } from 'react';
import { VERSAO_SISTEMA } from '../../../versao';
import { abrirFora, aoVoltarParaAFrente, ehApp } from '../dados/aparelho';

const ESPERA = 10 * 60 * 1000;
const CHAVE_DO_AVISO = 'nads-app-entregas|atualizacao-avisada';

let nova = '';
let conferidoEm = 0;
const ouvintes = new Set<() => void>();

async function conferir(): Promise<void> {
  if (!ehApp() || Date.now() - conferidoEm < ESPERA) return;
  conferidoEm = Date.now();
  try {
    const r = await fetch(entregas.ENDERECO_DA_VERSAO_DO_APK + '?t=' + conferidoEm, { cache: 'no-store' });
    const v = r.ok ? entregas.versaoDoApkPublicado(await r.json()) : '';
    const achada = entregas.versaoMaisNova(v, VERSAO_SISTEMA) ? v : '';
    if (achada !== nova) { nova = achada; for (const f of ouvintes) f(); }
  } catch { /* sem sinal, ou o site sem o APK: confere na próxima */ }
}

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

/** A versão nova do app que está publicada ('' = o app está em dia) e o toque que a baixa. */
export function useAtualizacaoDoApp(): { versaoNova: string; atualizar: () => void } {
  const versaoNova = useSyncExternalStore(assinar, () => nova, () => nova);
  return { versaoNova, atualizar: () => abrirFora(entregas.ENDERECO_DO_APK + '?v=' + encodeURIComponent(versaoNova)) };
}

/** Na casca: confere ao abrir e quando o app volta para a frente, e avisa uma vez por versão. */
export function useConferirAtualizacao(): void {
  const { aviso } = useRetorno();
  const { versaoNova } = useAtualizacaoDoApp();
  useEffect(() => {
    void conferir();
    return aoVoltarParaAFrente(() => { void conferir(); });
  }, []);
  useEffect(() => {
    if (!versaoNova) return;
    try {
      if (localStorage.getItem(CHAVE_DO_AVISO) === versaoNova) return;
      localStorage.setItem(CHAVE_DO_AVISO, versaoNova);
    } catch { /* sem armazenamento: avisa a cada abertura */ }
    aviso({ titulo: 'Saiu versão nova do app', texto: 'Abra a aba Mais e toque em Atualizar o app.', tom: 'info' });
  }, [versaoNova, aviso]);
}
