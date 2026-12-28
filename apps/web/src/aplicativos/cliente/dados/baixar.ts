// Entrega um arquivo ao navegador (o clique do "Baixar guia"). Fica fora dos hooks porque mexe no DOM.
// No app Android (02/12/2026, apps/app-cliente) o navegador não baixa: o arquivo abre no próprio Android (o PDF no leitor, o
// resto no Compartilhar), pelo aparelhoDoCliente — que só é carregado dentro do app.
import { Capacitor } from '@capacitor/core';

export function baixarArquivo(nome: string, arquivo: Blob): void {
  if (Capacitor.isNativePlatform()) {
    void import('../../appCliente/dados/aparelhoDoCliente').then(m => m.abrirArquivoNoAparelho(nome, arquivo)).catch(e => { if (!/cancel/i.test(String((e as Error)?.message))) window.dispatchEvent(new CustomEvent('cli-falhou-abrir')); });
    return;
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
