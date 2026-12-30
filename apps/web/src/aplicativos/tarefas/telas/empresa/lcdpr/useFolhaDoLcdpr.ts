// ViewModel da folha e das guias do LCDPR (07/12/2026): a lista do que o DP pagou e ainda não tem o dia e o banco. A pessoa
// marca um ou vários (os que saíram do mesmo banco no mesmo dia), escolhe o banco e o dia e grava; aí nascem os lançamentos.
// Nenhum banco vem marcado ("varia bastante infelizmente"). Na guia, o valor se confere (o FGTS) ou se digita (o INSS).
import { formatos, lcdpr } from '@nads/core';
import { useState } from 'react';
import { useLcdpr } from '../../../dados/repo';
import type { RepoLcdpr } from '../../../dados/lcdpr';
import { useRegrasDoLcdpr } from './useRegrasDoLcdpr';
import { useSessaoDoLcdpr } from './useSessaoDoLcdpr';

export function hojeIso(): string {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** O que falta marcar da folha (os lançamentos do começo do ano dos itens até hoje dizem o que já foi). */
export function folhaQueFalta(repo: RepoLcdpr, empresa: number): { carregando: boolean; erro: string; itens: lcdpr.ItemDaFolha[] } {
  const f = repo.folha(empresa);
  if (!f.itens.length) return { carregando: !f.carregada, erro: '', itens: [] };
  const hoje = hojeIso();
  const primeiro = f.itens.map(i => i.data.slice(0, 4)).sort()[0] + '-01';
  const meses = lcdpr.mesesAte(hoje.slice(0, 7), 36).filter(m => m >= primeiro).map(m => repo.mes(empresa, m));
  // sem um dos meses não dá para dizer o que já foi lançado: mostra o erro, e não a lista toda como se faltasse
  const semAbrir = meses.filter(m => !m.carregado);
  const erro = semAbrir.find(m => m.erro)?.erro || '';
  return { carregando: !erro && semAbrir.length > 0, erro, itens: semAbrir.length ? [] : lcdpr.folhaParaMarcar(lcdpr.comInss(f.itens), meses.flatMap(m => m.mes.lancamentos), hoje) };
}

export function useFolhaDoLcdpr() {
  const s = useSessaoDoLcdpr();
  const repo = useLcdpr();
  const r = useRegrasDoLcdpr();
  const [marcados, setMarcados] = useState<readonly string[]>([]);
  const [marcando, setMarcando] = useState(false);
  const [conta, setConta] = useState('');
  const [texto, setTexto] = useState('');
  const [valores, setValores] = useState<Readonly<Record<string, string>>>({});
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState('');
  const empresa = s.empresa;
  const { carregando, erro: erroDosMeses, itens } = empresa == null ? { carregando: false, erro: '', itens: [] } : folhaQueFalta(repo, empresa);
  const escolhidos = itens.filter(i => marcados.includes(i.id));
  const hoje = hojeIso();
  const data = lcdpr.dataDoPagamento(texto, '', hoje);
  const completo = lcdpr.soDigitos(texto).length >= 4;
  const valorDe = (i: lcdpr.ItemDaFolha) => (i.id in valores ? lcdpr.valorDigitado(valores[i.id]) : i.valor);
  const fazenda = (i: lcdpr.ItemDaFolha) => (lcdpr.TIPOS_DA_FOLHA[i.tipo].guia && i.tipo !== 'multa' ? 'As quatro fazendas' : r.config.imoveis.find(x => x.codigo === i.imovel)?.descricao || 'Imóvel ' + i.imovel);
  const linha = (i: lcdpr.ItemDaFolha) => {
    const t = lcdpr.TIPOS_DA_FOLHA[i.tipo];
    return {
      id: i.id, nome: t.nome + ' de ' + formatos.rot(i.competencia).split(' ')[0], fazenda: fazenda(i), valor: i.valor ? formatos.reais(i.valor) : 'Digite o valor', semValor: !i.valor,
      quando: (t.guia ? 'vence ' : 'no DP, ') + lcdpr.dataBr(i.data).slice(0, 5), marcado: marcados.includes(i.id),
    };
  };
  const mesesDaLista = [...new Set(itens.map(i => i.data.slice(0, 7)))];
  const grupos = mesesDaLista.map(m => {
    const doMes = itens.filter(i => i.data.slice(0, 7) === m);
    return { mes: m, nome: formatos.rot(m), itens: doMes.map(linha), total: formatos.reais(doMes.reduce((t, i) => t + valorDe(i), 0)), todos: doMes.every(i => marcados.includes(i.id)) };
  });

  return {
    carregando, erroDosMeses, quantos: itens.length, grupos,
    alternar: (id: string) => setMarcados(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id])),
    /** marca o mês todo; com o mês já todo marcado, desmarca */
    alternarMes: (mes: string) => {
      const ids = itens.filter(i => i.data.slice(0, 7) === mes).map(i => i.id);
      setMarcados(x => (ids.every(id => x.includes(id)) ? x.filter(id => !ids.includes(id)) : [...new Set([...x, ...ids])]));
    },
    limpar: () => setMarcados([]),
    escolhidos: escolhidos.length,
    marcando: marcando && escolhidos.length > 0,
    continuar() {
      // a data do DP só vem quando é a mesma de todos, e nunca na guia nem na rescisão
      const datas = new Set(escolhidos.map(i => (lcdpr.TIPOS_DA_FOLHA[i.tipo].sugere ? i.data : '')));
      setTexto(datas.size === 1 ? lcdpr.dataBr([...datas][0]) : '');
      setConta('');
      setErro('');
      setMarcando(true);
    },
    voltar: () => setMarcando(false),
    resumo: escolhidos.map(linha),
    /** os pagamentos escolhidos: o valor para conferir, digitar ou corrigir (16/12/2026: a folha também é corrigível) */
    guias: escolhidos.map(i => ({
      id: i.id, nome: linha(i).nome, fazenda: linha(i).fazenda, quando: linha(i).quando, valor: valores[i.id] ?? (i.valor ? formatos.brl(i.valor) : ''),
      // a dica é só das guias (a folha vem do DP, e a frase de cima já diz para corrigir)
      dica: !lcdpr.TIPOS_DA_FOLHA[i.tipo].guia ? ''
        : i.tipo === 'inss' ? 'O valor da DARF paga.' : i.conferir ? 'Teve rescisão ou ajuste nesse mês: confira na guia.' : 'Só o FGTS, sem o consignado que vem junto na guia.',
    })),
    setValor: (id: string, v: string) => setValores(x => ({ ...x, [id]: v })),
    total: formatos.reais(escolhidos.reduce((t, i) => t + valorDe(i), 0)),
    contas: lcdpr.contasDePagamento(r.config).map(c => ({ codigo: c.codigo, nome: c.nome, marca: lcdpr.marcaDaConta(c.nome) })),
    conta, setConta, texto, setTexto, gravando, erro,
    dica: data ? lcdpr.dataBr(data) : completo ? 'Essa data não existe ou ainda não chegou.' : 'Só o dia e o mês: 0512 é 05/12.',
    atencao: !data && completo,
    pronto: !!data && !!conta && escolhidos.every(i => valorDe(i) > 0),
    async gravar() {
      if (empresa == null || !data || !conta || gravando || !escolhidos.every(i => valorDe(i) > 0)) return;
      setGravando(true);
      setErro('');
      try {
        for (const i of escolhidos) {
          await repo.lancarFolha(empresa, lcdpr.lancamentoDaFolha(i, { data, conta, valor: valorDe(i) }, r.atual()));
          setMarcados(x => x.filter(y => y !== i.id));
        }
        setMarcando(false);
      } catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
      setGravando(false);
    },
  };
}
export type VmDaFolha = ReturnType<typeof useFolhaDoLcdpr>;
