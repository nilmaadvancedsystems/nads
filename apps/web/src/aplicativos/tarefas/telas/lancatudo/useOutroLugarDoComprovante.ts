// O comprovante de outro mês ou banco (18/12/2026), na tela: onde cada "sem linha" casaria (só com o que já está em memória:
// o Extrator da empresa, o Cadastro e os meses já abertos; nenhuma leitura a mais), o levar (com confirmação, todos de uma vez)
// e o devolver (o Desfazer). Grava primeiro o lugar que passa a ter o comprovante e depois o outro: se a 2ª gravação falhar,
// o comprovante fica nos dois lugares, nunca em nenhum. O core (lancatudo.outrosLugares, levarComprovantes) decide; aqui só lê e grava.
import { empresas, extrator, lancatudo as lt } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import type { RepoLancatudo } from '../../dados/lancatudo';
import { dicaDoOutroLugar, perguntaParaLevar, rotuloDoLugar, textoDoLevado, type ResultadoDoLevar } from './outroLugarDaTela';

/** quanto o levar espera o mês de lá chegar do banco */
const ESPERA_DO_MES_MS = 15_000;

interface Entrada {
  repo: RepoLancatudo; nome: string; competencia: string; codigo: number | null;
  e: extrator.EmpresaExtrator; cadastro: empresas.cadastro.CadastroDaEmpresa | null;
  banco: { id: string; nome: string; conta?: string };
  mes: lt.MesDoLancatudo; comprovantes: readonly lt.ComprovanteDoLancatudo[]; linhas: readonly lt.LinhaDoRegistro[];
  pronto: boolean; quem: string; versaoDoRepo: number;
}

type Grupo = { destino: lt.Lugar; ids: string[] };

export function useOutroLugarDoComprovante({ repo, nome, competencia, codigo, e, cadastro, banco, mes, comprovantes, linhas, pronto, quem, versaoDoRepo }: Entrada) {
  const { aviso, modal } = useRetorno();
  const aqui: lt.Lugar = { competencia, banco: banco.id };

  // os bancos de cada mês e o extrato de cada banco no mês, do Extrator em memória
  const bancosNa = useMemo(() => {
    const feitos = new Map<string, ReturnType<typeof extrator.bancosDaEmpresaNa>>();
    return (comp: string) => { let r = feitos.get(comp); if (!r) { r = extrator.bancosDaEmpresaNa(e, cadastro, codigo, comp); feitos.set(comp, r); } return r; };
  }, [e, cadastro, codigo]);
  const linhasDe = useMemo(() => (bancoId: string, primeiro: string, comp: string): lt.LinhaParaCasar[] => {
    const l = e.arquivos.filter(a => a.lado === 'banco' && extrator.bancoDoArquivo(a, primeiro) === bancoId).flatMap(a => a.lancamentos.filter(x => x.data.startsWith(comp)));
    const chaves = lt.chavesDasLinhas(l);
    return l.map((x, i) => ({ chave: chaves[i], data: x.data, valor: x.valor, historico: x.historico }));
  }, [e]);
  const nomeDoBanco = (l: lt.Lugar) => bancosNa(l.competencia).bancos.find(b => b.id === l.banco)?.nome || bancosNa(competencia).bancos.find(b => b.id === l.banco)?.nome || l.banco;
  const rotulo = (l: lt.Lugar) => rotuloDoLugar(l, aqui, nomeDoBanco(l));
  /** os comprovantes de lá: do mês aberto, ou de um mês que já está em memória (sem abrir escuta) */
  const comprovantesLa = (l: lt.Lugar) => (l.competencia === competencia ? mes : repo.mesSeAberto(nome, l.competencia)?.mes)?.comprovantes?.[l.banco];

  const lugares = useMemo((): Map<string, lt.OutroLugar> => {
    if (!pronto || !comprovantes.length) return new Map();
    const casou = new Set(linhas.flatMap(l => [l.comprovante?.id, ...(l.lote || []).map(c => c.id)]).filter((x): x is string => !!x));
    const repetidos = lt.comprovantesRepetidos(comprovantes, id => casou.has(id));
    const semLinha = comprovantes.filter(c => !casou.has(c.id) && !repetidos.has(c.id));
    if (!semLinha.length) return new Map();
    const deOutraConta = new Set(lt.comprovantesDeOutraConta(comprovantes, banco.conta, id => casou.has(id)).keys());
    const meses = new Set([competencia, ...semLinha.flatMap(c => lt.mesesParaProcurar(c, competencia))]);
    const extratos: lt.ExtratoDeUmLugar[] = [];
    for (const comp of meses) {
      const { bancos, primeiro } = bancosNa(comp);
      for (const b of bancos) {
        const la = comprovantesLa({ competencia: comp, banco: b.id });
        extratos.push({ competencia: comp, banco: b.id, linhas: linhasDe(b.id, primeiro, comp), ...(b.conta ? { contaDoExtrato: b.conta } : {}), ...(la ? { comprovantesLa: la } : {}) });
      }
    }
    const daqui = linhas.map(l => ({ chave: l.chave, data: l.data, valor: l.valor, historico: l.historicoDoBanco }));
    return lt.outrosLugares(semLinha, extratos, { ...aqui, contaDoExtrato: banco.conta }, daqui, deOutraConta);
  }, [pronto, comprovantes, linhas, competencia, banco.id, banco.conta, bancosNa, linhasDe, mes, versaoDoRepo]); // eslint-disable-line react-hooks/exhaustive-deps

  /** o mês do banco, esperando chegar (1 leitura se ainda não estava aberto); erro ou 15 s: rejeita */
  const esperarMes = (comp: string) => new Promise<lt.MesDoLancatudo>((ok, falha) => {
    const ver = () => { const m = repo.mes(nome, comp); return m.carregado ? m.mes : m.erro ? new Error(m.erro) : null; };
    const ja = ver();
    if (ja instanceof Error) { falha(ja); return; }
    if (ja) { ok(ja); return; }
    let parar = () => {};
    const tempo = setTimeout(() => { parar(); falha(new Error('O mês de lá não chegou do banco a tempo. Tente de novo.')); }, ESPERA_DO_MES_MS);
    parar = repo.assinar(() => {
      const m = ver();
      if (!m) return;
      clearTimeout(tempo); parar();
      if (m instanceof Error) falha(m); else ok(m);
    });
  });

  // o resumo do último levar, com o Desfazer, só no mês e na conta em que foi feito
  const onde = nome + '|' + competencia + '|' + banco.id;
  const [guardado, setFeito] = useState<{ texto: string; grupos: Grupo[]; onde: string } | null>(null);
  const feito = guardado?.onde === onde ? guardado : null;
  const falhou = (err: unknown) => aviso({ tom: 'erro', titulo: 'Não deu para salvar', texto: (err as Error).message });

  /** Leva os grupos (cada um para um lugar): grava os outros meses primeiro e depois este. */
  async function levar(grupos: Grupo[]) {
    const outros = [...new Set(grupos.map(g => g.destino.competencia).filter(c => c !== competencia))];
    try {
      const destinos = new Map<string, lt.MesDoLancatudo>();
      for (const c of outros) destinos.set(c, await esperarMes(c));
      let origem = repo.mes(nome, competencia).mes;
      const r: ResultadoDoLevar = { grupos: [], jaEstavam: 0, semLinhaLa: 0, exportados: [] };
      const feitos: Grupo[] = [];
      for (const g of grupos) {
        const mesmo = g.destino.competencia === competencia;
        const x = lt.levarComprovantes(origem, banco.id, mesmo ? origem : destinos.get(g.destino.competencia)!, g.destino.banco, g.ids, quem, new Date());
        origem = x.origem;
        if (!mesmo) destinos.set(g.destino.competencia, x.destino);
        r.jaEstavam += x.jaEstavam.length;
        const foram = [...x.levados, ...x.jaEstavam];
        if (!foram.length) continue;
        feitos.push({ destino: g.destino, ids: foram });
        r.grupos.push({ rotulo: rotulo(g.destino), quantos: foram.length });
        // lá, com os comprovantes de lá: quantos chegaram sem linha
        const { primeiro } = bancosNa(g.destino.competencia);
        const conta = bancosNa(g.destino.competencia).bancos.find(b => b.id === g.destino.banco)?.conta || '';
        const casados = lt.idsCasados(lt.casarComprovantes(linhasDe(g.destino.banco, primeiro, g.destino.competencia), lt.comprovantesDoMes(x.destino, g.destino.banco), conta));
        r.semLinhaLa += x.levados.filter(id => !casados.has(id)).length;
        if (x.destino.exportacoes.some(ex => ex.banco === g.destino.banco && ex.destino !== 'conferencia')) r.exportados.push(rotulo(g.destino));
      }
      if (!feitos.length) { aviso({ tom: 'info', titulo: 'Nada foi levado', texto: 'Os comprovantes já não estavam aqui.' }); return; }
      for (const c of outros) await repo.salvarMes(nome, destinos.get(c)!);
      await repo.salvarMes(nome, origem);
      setFeito({ texto: textoDoLevado(r), grupos: feitos, onde });
    } catch (err) { falhou(err); }
  }

  /** O Desfazer: volta tudo o que o último levar levou (grava primeiro este mês, que volta a ter os comprovantes). */
  async function desfazer() {
    const f = feito;
    if (!f || !pronto) return;
    try {
      const outros = [...new Set(f.grupos.map(g => g.destino.competencia).filter(c => c !== competencia))];
      const destinos = new Map<string, lt.MesDoLancatudo>();
      for (const c of outros) destinos.set(c, await esperarMes(c));
      let origem = repo.mes(nome, competencia).mes;
      for (const g of f.grupos) {
        const mesmo = g.destino.competencia === competencia;
        const x = lt.devolverComprovantes(mesmo ? origem : destinos.get(g.destino.competencia)!, g.destino.banco, origem, banco.id, g.ids);
        origem = x.origem;
        if (!mesmo) destinos.set(g.destino.competencia, x.destino);
      }
      await repo.salvarMes(nome, origem);
      for (const c of outros) await repo.salvarMes(nome, destinos.get(c)!);
      setFeito(null);
    } catch (err) { falhou(err); }
  }

  /** Pergunta e leva: um comprovante (o da linha) ou todos os que casam num lugar só. */
  async function perguntarELevar(grupos: Grupo[]) {
    if (!pronto || !grupos.length) return;
    const ligados = grupos.flatMap(g => g.ids).filter(id => comprovantes.find(c => c.id === id)?.linha).length;
    const p = perguntaParaLevar(grupos.map(g => ({ rotulo: rotulo(g.destino), quantos: g.ids.length })), ligados);
    if (!(await modal<boolean>({ icone: 'alert', titulo: p.titulo, texto: p.texto, botoes: [{ rotulo: 'Levar', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }] }))) return;
    await levar(grupos);
  }

  const paraLevar = [...lugares].filter((x): x is [string, Extract<lt.OutroLugar, { por: 'linha' }>] => x[1].por === 'linha');

  return {
    /** onde o comprovante casaria (null = em lugar nenhum) */
    outroLugar: (id: string) => lugares.get(id) ?? null,
    rotuloDoLugar: rotulo,
    /** o texto da dica depois do botão */
    dicaDoOutroLugar: (o: lt.OutroLugar) => dicaDoOutroLugar(o, rotulo, competencia),
    /** quantos dá para levar com um clique (os que casam num lugar só) */
    quantosParaLevar: paraLevar.length,
    levarUm: (id: string) => {
      const o = lugares.get(id);
      if (o?.por === 'linha') void perguntarELevar([{ destino: o.destino, ids: [id] }]);
    },
    /** o comprovante que casa em vários lugares: um botão por lugar */
    escolherLugar: async (id: string) => {
      const o = lugares.get(id);
      if (!pronto || o?.por !== 'varios') return;
      const escolha = await modal<lt.Lugar | null>({
        icone: 'alert', titulo: 'Para onde levar?',
        texto: 'O comprovante casa em ' + o.destinos.length + ' lugares: ' + o.destinos.map(d => rotulo(d.destino) + ' (' + d.linha.data.slice(8, 10) + '/' + d.linha.data.slice(5, 7) + ', ' + d.linha.historico.slice(0, 40) + ')').join('; ') + '. Os arquivos continuam onde estão no Drive.',
        botoes: [...o.destinos.map(d => ({ rotulo: rotulo(d.destino), valor: d.destino as lt.Lugar | null, variante: 'btn-primary' as const })), { rotulo: 'Cancelar', valor: null, variante: 'btn-outline' as const }],
      });
      if (escolha) await levar([{ destino: escolha, ids: [id] }]);
    },
    levarTodos: () => {
      const grupos = new Map<string, Grupo>();
      for (const [id, o] of paraLevar) {
        const k = o.destino.competencia + '|' + o.destino.banco;
        const g = grupos.get(k);
        if (g) g.ids.push(id); else grupos.set(k, { destino: o.destino, ids: [id] });
      }
      void perguntarELevar([...grupos.values()]);
    },
    /** o resumo do último levar e o Desfazer */
    levado: feito?.texto ?? '', desfazerLevar: () => { void desfazer(); }, fecharLevado: () => setFeito(null),
    /** o comprovante que veio de outro lugar volta para lá (o painel de detalhes), com confirmação */
    devolver: async (id: string) => {
      const c = comprovantes.find(x => x.id === id);
      if (!pronto || !c?.veioDe) return;
      const de: lt.Lugar = { competencia: c.veioDe.competencia, banco: c.veioDe.banco };
      if (!(await modal<boolean>({ icone: 'alert', titulo: 'Devolver o comprovante?', texto: 'Volta para ' + rotulo(de) + '.' + (c.linha ? ' A ligação à linha daqui se perde.' : ''),
        botoes: [{ rotulo: 'Devolver', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }] }))) return;
      try {
        const mesmo = de.competencia === competencia;
        const origem = mesmo ? repo.mes(nome, competencia).mes : await esperarMes(de.competencia);
        const x = lt.devolverComprovantes(repo.mes(nome, competencia).mes, banco.id, origem, de.banco, [id]);
        await repo.salvarMes(nome, x.origem);
        if (!mesmo) await repo.salvarMes(nome, x.destino);
      } catch (err) { falhou(err); }
    },
    /** o lugar de onde veio, para o painel */
    deOnde: (c: lt.ComprovanteDoLancatudo) => (c.veioDe ? rotulo({ competencia: c.veioDe.competencia, banco: c.veioDe.banco }) : ''),
    /** o importado que já foi levado daqui: não entra de novo (o rótulo de para onde foi; '' = não foi) */
    levadoDaqui: (c: Pick<lt.ComprovanteDoLancatudo, 'pagina' | 'parte' | 'driveId' | 'nome' | 'valor' | 'data'>) => {
      const x = lt.jaLevado(repo.mes(nome, competencia).mes, banco.id, c);
      return x ? rotulo(x.para) : '';
    },
    arquivoLevado: (driveId: string) => { const x = lt.arquivoLevado(mes, banco.id, driveId); return x ? rotulo(x.para) : ''; },
  };
}
