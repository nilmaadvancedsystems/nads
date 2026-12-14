// O Cobrar da REINF no Painel do DP (Vitor, 14/12/2026: "pessoal do fiscal ta esquecendo de transmitir reinf, e o cara do dp
// quer cobrar isso"; só no dev, a novidade 'cobrar-reinf'): na REINF que falta transmitir, o sino cobra o responsável fiscal
// da empresa, que recebe nas Notificações do nads com a empresa, a competência e o prazo. O responsável é o do Cadastro (o
// mesmo das Minhas empresas do Fiscal), achado na equipe ativa pelo login (uid): sem login ativo, não há a quem cobrar.
// A cobrança fica na execução do DP do mês (core: tarefas/reinf/cobrancaDaReinf.ts); a mesma REINF, uma vez por dia.
import { tarefas as t, usuarios } from '@nads/core';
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
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const mesmoDia = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();
/** "vista às 10:12" (no mesmo dia da cobrança) ou "vista em 15/12, 10:12"; "não vista" */
const textoDoVisto = (c: { em: string; vistaEm?: string }) => (!c.vistaEm ? 'não vista' : mesmoDia(c.em, c.vistaEm) ? 'vista às ' + hora(c.vistaEm) : 'vista em ' + quando(c.vistaEm));

/** Uma cobrança no histórico da empresa (Vitor, 14/12/2026: "deixa um historico de cobranca tbm, se foi visualizada a notificacao"). */
export interface CobrancaNoHistorico { id: string; em: string; quando: string; por: string; para: string; vista: string; vistaEm: string | null }

/** O responsável fiscal no filtro: a chave (o uid, ou "sem:nome" sem login) e o nome que aparece. */
export interface FiscalDaEmpresa { chave: string; rotulo: string }

/** As opções do filtro de responsável fiscal, com quantas REINF não transmitidas cada um tem; os sem login no fim. */
export function opcoesDoFiscal(lista: readonly { fiscal: FiscalDaEmpresa | null; pendente: boolean }[]) {
  const m = new Map<string, { rotulo: string; qtd: number }>();
  for (const x of lista) {
    if (!x.fiscal) continue;
    const o = m.get(x.fiscal.chave) || { rotulo: x.fiscal.rotulo, qtd: 0 };
    if (x.pendente) o.qtd++;
    m.set(x.fiscal.chave, o);
  }
  return [...m.entries()]
    .sort(([a, x], [b, y]) => Number(a.startsWith('sem')) - Number(b.startsWith('sem')) || x.rotulo.localeCompare(y.rotulo, 'pt-BR'))
    .map(([valor, o]) => ({ valor, rotulo: o.rotulo + ' (' + o.qtd + ')' }));
}

/** Um cliente do DP com a REINF do mês (o que o Painel tem na linha). */
export interface ClienteDaCobranca { codigo: number; nomeNaTela: string; ex: t.Execucao | null; reinfPendente: boolean }

export function useCobrancaDaReinf(competencia: string, prontos: boolean) {
  const ligada = useNovidade('cobrar-reinf');
  const repo = useRepo();
  const eu = useTarefasDelegadas().eu();
  const equipe = useAcesso().equipe();
  const daPessoa = useEmpresasDaPessoa();
  const { aviso } = useRetorno();
  const prazo = t.prazoDaReinfNaTela(competencia);

  /** quem cobrar desta empresa (o login do responsável fiscal) e o nome que o Cadastro diz */
  const paraQuem = (c: { codigo: number; nomeNaTela: string }) => {
    const nome = daPessoa.responsavel({ nome: c.nomeNaTela, codigo: c.codigo }, 'fiscal', competencia);
    return { nome, pessoa: equipe.carregada ? pessoaDoResponsavel(nome, equipe.lista) : null };
  };

  /** o que a linha mostra: a última cobrança e se dá para cobrar agora */
  function daLinha(c: ClienteDaCobranca) {
    // transmitida, a linha ainda mostra a última cobrança e o histórico (sem o cobrar)
    if (!ligada || (!c.reinfPendente && !t.cobrancasDaReinf(c.ex).length)) return null;
    const ultima = t.ultimaCobrancaDaReinf(c.ex);
    const { nome, pessoa } = paraQuem(c);
    const porque = !eu ? 'Entre com a sua conta para cobrar.' : t.porqueNaoCobrarReinf(c.ex, pessoa?.uid || '', new Date())
      || (!prontos ? 'Esperando o DP do mês carregar.' : '');
    return {
      /** "REINF cobrada de Gustavo.S por Savio em 14/12 10:30" (vazio = ninguém cobrou) */
      ultima: ultima ? 'REINF cobrada de ' + ultima.para + ' por ' + ultima.por + ' em ' + quando(ultima.em) : '',
      /** "vista às 10:12" / "não vista" (da última) */
      vista: ultima ? textoDoVisto(ultima) : '',
      vistaOk: !!ultima?.vistaEm,
      /** todas as cobranças da REINF do mês, a mais nova primeiro */
      historico: historicoDe(c.ex),
      vezes: t.cobrancasDaReinf(c.ex).length,
      para: pessoa?.nome || nome || '',
      pode: !porque,
      dica: porque || 'Cobrar de ' + pessoa!.nome + ' a REINF de ' + t.rotuloCompetencia(competencia) + ' (prazo ' + prazo + ')',
    };
  }

  function historicoDe(ex: t.Execucao | null): CobrancaNoHistorico[] {
    return t.cobrancasDaReinf(ex).reverse().map(x => ({ id: x.id, em: x.em, quando: quando(x.em), por: x.por, para: x.para, vista: textoDoVisto(x), vistaEm: x.vistaEm || null }));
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

  /**
   * O responsável fiscal da empresa para os filtros (Vitor, 14/12/2026: "deixa ele filtrar por responsavel e nao transmitidas"):
   * a chave é o login (uid); sem login, o nome do Cadastro; sem nenhum, "sem"
   */
  function fiscalDe(c: { codigo: number; nomeNaTela: string }): FiscalDaEmpresa {
    const { nome, pessoa } = paraQuem(c);
    if (pessoa) return { chave: pessoa.uid, rotulo: pessoa.nome };
    return nome ? { chave: 'sem:' + sem(nome), rotulo: t.nomeDoResponsavelDoDp(nome) + ' (sem login)' } : { chave: 'sem', rotulo: 'Sem responsável fiscal' };
  }

  return {
    ligada,
    prazo,
    daLinha,
    fiscalDe,
    /**
     * As linhas da janela Lembrar REINF (Vitor, 14/12/2026: "aparece uma popup com todas as linhas selecionadas de empresas que nao
     * foram transmitidas e seus respectivos responsaveis"): cada empresa com o responsável fiscal (o login, o nome e a foto), se dá
     * para cobrar agora e por quê não (cobrada hoje: a hora)
     */
    linhasDoLembrete(lista: readonly ClienteDaCobranca[]) {
      return lista.filter(c => ligada && c.reinfPendente).map(c => {
        const l = daLinha(c)!;
        const { nome, pessoa } = paraQuem(c);
        const hoje = t.reinfCobradaHoje(c.ex, new Date()) ? t.ultimaCobrancaDaReinf(c.ex) : null;
        const foto = pessoa ? String(equipe.docs[pessoa.uid]?.fotoPerfil || '') || null : null;
        return {
          codigo: c.codigo, nome: c.nomeNaTela, pode: l.pode, fiscal: fiscalDe(c),
          para: pessoa ? { uid: pessoa.uid, nome: pessoa.nome, foto, iniciais: usuarios.iniciais(pessoa.nome) } : null,
          /** o nome do Cadastro, quando não há login para ele */
          nomeNoCadastro: nome ? t.nomeDoResponsavelDoDp(nome) : '',
          /** "cobrado hoje às 09:51 por Sávio" ('' = não foi cobrada hoje) */
          hoje: hoje ? 'Cobrado hoje às ' + hora(hoje.em) + ' por ' + hoje.por + ' · ' + textoDoVisto(hoje) : '',
          hojeVista: !!hoje?.vistaEm,
          porque: l.pode ? '' : l.dica,
        };
      }).sort((a, b) => Number(b.pode) - Number(a.pode) || a.codigo - b.codigo);
    },
    /** o "Cobrar atualização" da janela: cobra as marcadas, cada uma do seu responsável, e diz quantas foram */
    cobrarEstas(lista: readonly ClienteDaCobranca[]): number {
      let feitas = 0;
      const pessoas = new Set<string>();
      for (const c of lista) { const p = gravar(c); if (p) { feitas++; pessoas.add(p); } }
      if (feitas) aviso({ tom: 'ok', icone: 'sino', titulo: feitas + (feitas === 1 ? ' REINF cobrada' : ' REINF cobradas'),
        texto: [...pessoas].join(', ') + ' ' + (pessoas.size === 1 ? 'recebe' : 'recebem') + ' nas Notificações · ' + t.rotuloCompetencia(competencia) + ' · prazo ' + prazo });
      else aviso({ tom: 'erro', titulo: 'Nenhuma REINF cobrada', texto: 'As marcadas já foram cobradas hoje ou não têm responsável fiscal com login.' });
      return feitas;
    },
  };
}
