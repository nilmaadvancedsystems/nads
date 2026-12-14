// O Cobrar da REINF no Painel do DP (Vitor, 14/12/2026: "pessoal do fiscal ta esquecendo de transmitir reinf, e o cara do dp
// quer cobrar isso"; só no dev, a novidade 'cobrar-reinf'): na REINF que falta transmitir, o sino cobra o responsável fiscal
// da empresa, que recebe nas Notificações do nads com a empresa, a competência e o prazo. O responsável é o do Cadastro (o
// mesmo das Minhas empresas do Fiscal), achado na equipe ativa pelo login (uid): sem login ativo, não há a quem cobrar.
// A cobrança fica na execução do DP do mês (core: tarefas/reinf/cobrancaDaReinf.ts); a mesma REINF, uma vez por dia.
import { tarefas as t, type usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useNovidade } from '../../../../comum/novidades';
import { useAcesso, useRepo, useTarefasDelegadas } from '../../dados/repo';
import { useEmpresasDaPessoa } from '../empresas/andamento';

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * A pessoa ativa da equipe que tem esse nome de responsável (o Cadastro guarda o nome): o nome inteiro ("Gustavo.S") ou, se
 * só uma pessoa começa assim, o nome sem o sufixo. Só quem é do Fiscal. null = ninguém (ou mais de um, sem saber qual).
 */
export function pessoaDoResponsavel(nome: string, equipe: readonly usuarios.Usuario[]): { uid: string; nome: string } | null {
  const n = sem(nome);
  if (!n) return null;
  // só quem é do Fiscal (o departamento ou o papel): o Sávio, do DP, não recebe a cobrança da REINF
  const ativos = equipe.filter(u => u.ativo && u.uid && (u.departamento === 'fiscal' || (u.papeis as string[]).includes('fiscal')));
  const doFiscalPrimeiro = (l: usuarios.Usuario[]) => l;
  const inteiro = doFiscalPrimeiro(ativos.filter(u => sem(u.nome) === n));
  if (inteiro.length === 1) return { uid: inteiro[0].uid, nome: inteiro[0].nome };
  if (inteiro.length > 1) return null;
  const base = n.split('.')[0];
  const pelaBase = doFiscalPrimeiro(ativos.filter(u => sem(u.nome).split('.')[0] === base));
  return pelaBase.length === 1 ? { uid: pelaBase[0].uid, nome: pelaBase[0].nome } : null;
}

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Um cliente do DP com a REINF do mês (o que o Painel tem na linha). */
export interface ClienteDaCobranca { codigo: number; nomeNaTela: string; ex: t.Execucao | null; reinfPendente: boolean }

export function useCobrancaDaReinf(competencia: string, prontos: boolean) {
  const ligada = useNovidade('cobrar-reinf');
  const repo = useRepo();
  const eu = useTarefasDelegadas().eu();
  const equipe = useAcesso().equipe();
  const daPessoa = useEmpresasDaPessoa();
  const { aviso, modal } = useRetorno();
  const prazo = t.prazoDaReinfNaTela(competencia);

  /** quem cobrar desta empresa (o login do responsável fiscal) e o nome que o Cadastro diz */
  const paraQuem = (c: ClienteDaCobranca) => {
    const nome = daPessoa.responsavel({ nome: c.nomeNaTela, codigo: c.codigo }, 'fiscal', competencia);
    return { nome, pessoa: equipe.carregada ? pessoaDoResponsavel(nome, equipe.lista) : null };
  };

  /** o que a linha mostra: a última cobrança e se dá para cobrar agora */
  function daLinha(c: ClienteDaCobranca) {
    if (!ligada || !c.reinfPendente) return null;
    const ultima = t.ultimaCobrancaDaReinf(c.ex);
    const { nome, pessoa } = paraQuem(c);
    const porque = !eu ? 'Entre com a sua conta para cobrar.' : t.porqueNaoCobrarReinf(c.ex, pessoa?.uid || '', new Date())
      || (!prontos ? 'Esperando o DP do mês carregar.' : '');
    return {
      /** "REINF cobrada de Gustavo.S por Savio em 14/12 10:30" (vazio = ninguém cobrou) */
      ultima: ultima ? 'REINF cobrada de ' + ultima.para + ' por ' + ultima.por + ' em ' + quando(ultima.em) : '',
      vezes: t.cobrancasDaReinf(c.ex).length,
      para: pessoa?.nome || nome || '',
      pode: !porque,
      dica: porque || 'Cobrar de ' + pessoa!.nome + ' a REINF de ' + t.rotuloCompetencia(competencia) + ' (prazo ' + prazo + ')',
    };
  }

  /** grava a cobrança de um cliente; devolve o nome cobrado ('' = não deu) */
  function gravar(c: ClienteDaCobranca): string {
    if (!eu || !prontos) return '';
    const { pessoa } = paraQuem(c);
    if (!pessoa) return '';
    const ex = c.ex || t.execucaoNova(c.nomeNaTela, c.codigo, competencia, 'dp');
    const r = t.cobrarReinf(ex, { porUid: eu.uid, por: eu.nome, paraUid: pessoa.uid, para: pessoa.nome }, new Date());
    if (!r) return '';
    repo.gravar(r.execucao, r.evento, c.ex || undefined);
    return pessoa.nome;
  }

  return {
    ligada,
    prazo,
    daLinha,
    cobrar(c: ClienteDaCobranca) {
      const para = gravar(c);
      if (para) aviso({ tom: 'ok', icone: 'sino', titulo: 'REINF cobrada', texto: para + ' recebe nas Notificações: ' + c.codigo + ' · ' + t.rotuloCompetencia(competencia) + ' · prazo ' + prazo });
      else aviso({ tom: 'erro', titulo: 'Não deu para cobrar', texto: daLinha(c)?.dica || 'Tente de novo.' });
    },
    /** as pendentes que dá para cobrar agora (para o botão "Cobrar todas") */
    cobraveis: (lista: readonly ClienteDaCobranca[]) => lista.filter(c => daLinha(c)?.pode),
    /** cobra todas as pendentes da lista (pergunta antes: cada responsável recebe uma notificação por empresa) */
    async cobrarTodas(lista: readonly ClienteDaCobranca[]) {
      const pendentes = lista.filter(c => ligada && c.reinfPendente);
      const vao = pendentes.filter(c => daLinha(c)?.pode);
      if (!vao.length) { aviso({ tom: 'info', titulo: 'Nada a cobrar agora', texto: 'As REINF pendentes já foram cobradas hoje ou não têm responsável fiscal com login.' }); return; }
      const porPessoa = new Map<string, number>();
      for (const c of vao) { const p = paraQuem(c).pessoa?.nome || ''; porPessoa.set(p, (porPessoa.get(p) || 0) + 1); }
      const quem = [...porPessoa.entries()].sort((a, b) => b[1] - a[1]).map(([n, q]) => n + ' (' + q + ')').join(', ');
      const ok = await modal<boolean>({ icone: 'sino', titulo: 'Cobrar ' + vao.length + (vao.length === 1 ? ' REINF pendente' : ' REINF pendentes'),
        texto: 'Competência ' + t.rotuloCompetencia(competencia) + ', prazo ' + prazo + '. Vai para: ' + quem + '.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Cobrar', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      let feitas = 0;
      for (const c of vao) if (gravar(c)) feitas++;
      const fora = pendentes.length - vao.length;
      aviso({ tom: 'ok', icone: 'sino', titulo: feitas + (feitas === 1 ? ' REINF cobrada' : ' REINF cobradas'),
        texto: 'Os responsáveis recebem nas Notificações.' + (fora ? ' ' + fora + ' ficaram de fora (já cobradas hoje ou sem responsável fiscal com login).' : '') });
    },
  };
}
