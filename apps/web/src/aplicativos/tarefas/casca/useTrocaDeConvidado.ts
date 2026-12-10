// ViewModel do modo convidado (26/11/2026): os dois convidados (nome, setor e hierarquia), quem o nads está sendo e as ações.
// O "Imitar…" (30/11/2026: "imitar o perfil de um usuário de verdade da equipe"; "Serve para testar permissões"): o admin ou o
// dono escolhe alguém da equipe e a tela passa a ser a dela (o operador troca no OperadorProvider); nada grava enquanto imita.
import { usuarios } from '@nads/core';
import { imitar, novidadesNaImitacao, useImitacao } from '../../../comum/imitacao';
import { useModoDesenvolvedor } from '../../../comum/modoDesenvolvedor';
import { useAcesso, usePerfisDeTeste } from '../dados/repo';
import { useSessao } from '../dados/sessao';
import { useOperador } from './operador';

const rotuloDe = <T extends string>(lista: readonly { id: T; rotulo: string }[], id: T) => lista.find(x => x.id === id)?.rotulo || id;

export function useTrocaDeConvidado() {
  const [dev] = useModoDesenvolvedor();
  const t = usePerfisDeTeste();
  const { eu } = useOperador();
  const uid = useSessao()?.usuario?.uid ?? null;
  const equipe = useAcesso().equipe();
  const imitacao = useImitacao();
  const podeImitar = usuarios.podeImitar(eu);
  const convidados = t.perfis.map(p => p.uid);
  return {
    /** só no modo desenvolvedor */
    ligado: dev,
    eu: eu?.nome.split(/[ .]/)[0] || 'Eu',
    sendoEu: !t.agindo && !imitacao,
    convidados: t.perfis.map(p => ({
      ...p, ativo: !imitacao && t.agindo?.uid === p.uid,
      resumo: rotuloDe(usuarios.DEPARTAMENTOS, p.departamento) + ' · ' + rotuloDe(usuarios.NIVEIS, p.nivel),
    })),
    setores: usuarios.DEPARTAMENTOS,
    niveis: usuarios.NIVEIS,
    voltarAEu: () => { imitar(null); t.agirComo(null); },
    ser: (p: { uid: string; nome: string }) => { imitar(null); t.agirComo({ uid: p.uid, nome: p.nome }); },
    mudar: t.mudar,

    /** o "Imitar…": só o admin ou o dono (o de verdade) */
    podeImitar,
    /** a equipe ainda está chegando do banco */
    equipeCarregada: equipe.carregada,
    pessoas: podeImitar ? usuarios.pessoasParaImitar(equipe.lista, { uid, email: eu?.email }, convidados) : [],
    /** quem está sendo imitado (null = ninguém) */
    imitando: imitacao && podeImitar ? { uid: imitacao.uid, nome: imitacao.perfil.nome, resumo: imitacao.resumo, novidades: imitacao.novidades } : null,
    imitar: (p: usuarios.PessoaParaImitar) => {
      if (!podeImitar) return;
      const u = equipe.lista.find(x => x.uid === p.uid);
      const perfil = u ? usuarios.perfilDeOperador(u) : null;
      if (!perfil) return;
      t.agirComo(null);
      // começa com as novidades do modo dev (Vitor, 10/12/2026: sem elas, o Chamar na mesa "sumiu dnv"); a opção do menu desliga
      imitar({ uid: p.uid, perfil, resumo: p.resumo, novidades: imitacao?.novidades ?? true });
    },
    novidades: novidadesNaImitacao,
  };
}
