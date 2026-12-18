// Os textos do comprovante de outro mês ou banco (18/12/2026), puros para testar: o nome do lugar, a pergunta do levar e o
// resumo depois de levar.
import type { lancatudo as lt } from '@nads/core';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "março" (ou "março de 2025", de outro ano) */
export const nomeDoMes = (c: string, aberto: string) => MESES[Number(c.slice(5, 7)) - 1] + (c.slice(0, 4) !== aberto.slice(0, 4) ? ' de ' + c.slice(0, 4) : '');

/** Só o banco quando o mês é o aberto, só o mês quando o banco é o aberto; senão "março · Itaú". */
export function rotuloDoLugar(l: lt.Lugar, aqui: lt.Lugar, nomeDoBanco: string): string {
  if (l.competencia === aqui.competencia) return nomeDoBanco;
  if (l.banco === aqui.banco) return nomeDoMes(l.competencia, aqui.competencia);
  return nomeDoMes(l.competencia, aqui.competencia) + ' · ' + nomeDoBanco;
}

const plural = (n: number, um: string, varios: string) => n + ' ' + (n === 1 ? um : varios);

/** os destinos com quantos vão para cada um: "2 para março · Sicoob, 1 para Itaú" */
export const listaDosDestinos = (grupos: readonly { rotulo: string; quantos: number }[]) => grupos.map(g => g.quantos + ' para ' + g.rotulo).join(', ');

/** a pergunta do levar */
export function perguntaParaLevar(grupos: readonly { rotulo: string; quantos: number }[], ligadosAMao = 0): { titulo: string; texto: string } {
  const total = grupos.reduce((s, g) => s + g.quantos, 0);
  return {
    titulo: total === 1 ? 'Levar o comprovante?' : 'Levar ' + total + ' comprovantes?',
    texto: (total === 1 ? 'Vai para ' + grupos[0].rotulo : listaDosDestinos(grupos)) + '. Os arquivos continuam onde estão no Drive; muda só o mês e o banco em que o comprovante é conferido.'
      + (ligadosAMao ? ' ' + (ligadosAMao === 1 ? 'Um deles estava ligado à mão a uma linha daqui: a ligação se perde.' : ligadosAMao + ' estavam ligados à mão a linhas daqui: as ligações se perdem.') : ''),
  };
}

/** O que o levar fez, para a caixa do resumo. */
export interface ResultadoDoLevar { grupos: { rotulo: string; quantos: number }[]; jaEstavam: number; semLinhaLa: number; exportados: string[] }
export function textoDoLevado(r: ResultadoDoLevar): string {
  const total = r.grupos.reduce((s, g) => s + g.quantos, 0);
  return plural(total, 'comprovante levado', 'comprovantes levados') + ' · ' + listaDosDestinos(r.grupos)
    + (r.jaEstavam ? ' · ' + (r.jaEstavam === 1 ? '1 já estava lá' : r.jaEstavam + ' já estavam lá') : '')
    + (r.semLinhaLa ? ' · ' + (r.semLinhaLa === 1 ? '1 chegou sem linha (a linha de lá já tinha comprovante)' : r.semLinhaLa + ' chegaram sem linha (as linhas de lá já tinham comprovante)') : '')
    + r.exportados.map(x => ' · ' + x + ' já foi exportado').join('');
}

/** A dica da linha do comprovante ('' = nada): o que vem depois do botão. */
export function dicaDoOutroLugar(o: lt.OutroLugar, rotulo: (l: lt.Lugar) => string, aberto: string): string {
  if (o.por === 'linha') return 'para ' + rotulo(o.destino) + ' (' + o.linha.data.slice(8, 10) + '/' + o.linha.data.slice(5, 7) + ')';
  if (o.por === 'varios') return 'casa em ' + o.destinos.length + ' lugares';
  return 'é de ' + nomeDoMes(o.competencia, aberto) + (o.semExtrato ? ': o extrato de lá ainda não chegou' : ', mas não achei a linha lá');
}
