// Navegação do Conciliadorzinho: cada etapa do passo a passo original é uma seção da barra
// lateral (com uma página só). A lista muda com as bandeiras escolhidas.
// Origem: conciliadorZINHO.html STEPS/rebuildSteps/stepNumFor (~L1010-1042).
import { conciliadorzinho as cz } from '@nads/core';
import type { NomeIcone } from '@nads/ui';

export type IdEtapa = 'bandeiras' | `extrato-${cz.IdBandeira}` | 'extratos' | 'notas' | 'contas' | 'totais' | 'arquivos';

export interface Etapa { id: IdEtapa; rotulo: string; titulo: string; icone: NomeIcone; grupo: number; bandeira?: cz.IdBandeira }

/** comEscolha = false: as bandeiras vêm do Cadastro da empresa (a novidade 'bandeiras-no-cadastro'), sem a tela de escolher. */
export function etapas(bandeiras: cz.IdBandeira[], comEscolha = true): Etapa[] {
  return [
    ...(comEscolha ? [{ id: 'bandeiras' as IdEtapa, rotulo: 'Bandeiras', titulo: 'Bandeiras', icone: 'cartao' as NomeIcone, grupo: 1 }] : []),
    // com as bandeiras do Cadastro, os extratos de todas numa página, mês a mês, como os bancos na Importação (Vitor, 21/12/2026:
    // "deixa formato banco, que aparece mes a mes e que arquiva no drive... varias bandeiras na mesma pagina")
    ...(comEscolha
      ? bandeiras.map(b => ({ id: ('extrato-' + b) as IdEtapa, rotulo: cz.bandeira(b).rotulo, titulo: 'Extrato da ' + cz.bandeira(b).rotulo, icone: 'fileText' as NomeIcone, grupo: 2, bandeira: b }))
      : [{ id: 'extratos' as IdEtapa, rotulo: 'Extratos', titulo: 'Extratos das maquininhas', icone: 'fileText' as NomeIcone, grupo: 2 }]),
    { id: 'notas', rotulo: 'Notas fiscais', titulo: 'Notas fiscais', icone: 'fileText', grupo: 3 },
    // com o Cadastro, as contas (vendas, taxas, caixa) vêm de lá: sem a etapa Contas contábeis (Vitor, 21/12/2026: "nessa tela
    // inicial vc ja pede tudo que precisa... o usuario so sai importando e fazendo o fluxo")
    ...(comEscolha ? [{ id: 'contas' as IdEtapa, rotulo: 'Contas contábeis', titulo: 'Contas contábeis', icone: 'hash' as NomeIcone, grupo: 3 }] : []),
    { id: 'totais', rotulo: 'Totais', titulo: 'Conferência dos totais', icone: 'scale', grupo: 4 },
    { id: 'arquivos', rotulo: 'Arquivos', titulo: 'Arquivos', icone: 'download', grupo: 4 },
  ];
}

/** "conciliacao/<etapa>" — o caminho da etapa na URL, depois da empresa. */
export const SECAO = 'conciliacao';
export const idDaPagina = (e: IdEtapa) => SECAO + '/' + e;
