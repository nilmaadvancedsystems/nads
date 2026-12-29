// Solicitar admissão por etapas (29/12/2026: "admissao por etapas tbm"): poucos campos por tela. O Continuar só passa com a etapa certa
// (26/11/2026: "quero verificacao na tela de registro, que nao deixa nem passar") e o liberar fica só na conferência.
import type { NomeIcone } from '@nads/ui';
import { useState } from 'react';
import { ETAPAS_DA_ADMISSAO, erroDaEtapaDaAdmissao, type EtapaDaAdmissao, type PedidoDeAdmissao } from '../dados/regras';
import { CamposDaAdmissao } from './CamposDaAdmissao';
import { JanelaPorEtapas } from './JanelaPorEtapas';

const ICONE: Record<EtapaDaAdmissao, NomeIcone> = { pessoa: 'usuario', mais: 'list', documento: 'fileText', endereco: 'mapaPin', trabalho: 'briefcase' };

export function JanelaDeAdmissao({ inicial, cargos, hoje, enviar, fechar }: {
  inicial: PedidoDeAdmissao; cargos: string[]; hoje: Date;
  enviar: (a: PedidoDeAdmissao) => Promise<string>;
  /** recebe o que estava preenchido, para voltar igual da próxima vez */
  fechar: (a: PedidoDeAdmissao) => void;
}) {
  const [a, setA] = useState(inicial);
  const resumo: Record<EtapaDaAdmissao, string> = {
    pessoa: a.nome, mais: [a.estadoCivil, a.escolaridade].filter(Boolean).join(', '), documento: a.rg ? 'RG ' + a.rg : '',
    endereco: [a.logradouro, a.numero].filter(Boolean).join(', '), trabalho: [a.cargo, a.inicio && 'começa em ' + a.inicio].filter(Boolean).join(', '),
  };
  return (
    <JanelaPorEtapas classe="cli-adm" titulo={a.idNoRhNet ? 'Completar o cadastro' : 'Solicitar admissão'} conferir="Confira antes de liberar"
      rotuloDoEnvio={a.idNoRhNet ? 'Liberar admissão completa' : 'Liberar admissão preliminar'} mexeu={a} enviar={() => enviar(a)} fechar={() => fechar(a)}
      etapas={ETAPAS_DA_ADMISSAO.map(e => ({
        id: e.id, nome: e.nome, icone: ICONE[e.id], erro: erroDaEtapaDaAdmissao(a, e.id), resumo: resumo[e.id],
        campos: <div className="cli-adm-campos"><CamposDaAdmissao etapa={e.id} a={a} mudar={m => setA(antes => ({ ...antes, ...m }))} cargos={cargos} hoje={hoje} /></div>,
      }))} />
  );
}
