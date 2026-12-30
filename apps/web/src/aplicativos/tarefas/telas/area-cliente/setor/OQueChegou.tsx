// O arquivo com o ícone do formato; a distribuição de lucro, que o cliente preenche em campos, com o logo do banco. Só desenha.
import { areaCliente as ac, lcdpr } from '@nads/core';
import { IconeDeArquivo, LogoBanco, formatoPeloNome } from '@nads/ui';

export function OQueChegou({ nome, rotulo }: { nome: string; rotulo: string }) {
  const d = ac.distribuicaoDoArquivo(nome);
  if (!d) return <><IconeDeArquivo formato={formatoPeloNome(nome)} tamanho={18} />{rotulo}</>;
  return <>{d.banco && <LogoBanco banco={lcdpr.marcaDaConta(d.banco)} cor />}{d.resumo}</>;
}
