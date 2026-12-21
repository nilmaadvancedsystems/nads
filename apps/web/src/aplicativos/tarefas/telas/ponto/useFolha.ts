// A Folha de ponto: o período, a folha de cada pessoa e o que se faz num dia. O período e a pessoa ficam no endereço.
import { ponto as p } from '@nads/core';
import { useCarregando } from '@nads/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { hojeIso, novoId, usePonto } from './usePonto';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
/** o dia que alguém precisa olhar: falta batida, ou sobra */
export const aConferir = (d: p.DiaDaFolha): boolean => d.incompleto || (d.sobrando && !d.ajuste);

export type VerNaFolha = 'dia' | 'conferir' | 'mes';
/** um dia de uma pessoa: a linha das tabelas */
export interface LinhaDoPonto { folha: p.FolhaDePonto; dia: p.DiaDaFolha }
/** as horas que a escala pede no dia */
export const previstoDe = (d: p.DiaDaFolha): number => (d.situacao === 'trabalho' || d.situacao === 'livre' ? d.carga : 0);

export function useFolha() {
  const vm = usePonto();
  const { repo, cadastro, banco, fazer, nomeDe } = vm;
  const [params, setParams] = useSearchParams();
  const [setor, setSetor] = useState('');
  const [ver, setVer] = useState<VerNaFolha>('dia');
  const [busca, setBusca] = useState('');
  const [comFuturos, setComFuturos] = useState(false);
  const [aberto, setAberto] = useState({ pessoa: '', data: '' });
  const [diaEscolhido, setDiaEscolhido] = useState('');
  // o mês que abre: o do endereço; sem ele, o da última importação do relógio, ou o de hoje quando alguém já bateu o ponto pelo
  // nads neste mês e o relógio ainda não chegou nele (21/12/2026: a Folha abria em julho e a batida de hoje "não foi")
  const mesNaUrl = params.get('mes') || '', urlValida = /^\d{4}-(0[1-9]|1[0-2])$/.test(mesNaUrl);
  const mesDoRelogio = (cadastro.importadoAte || hojeIso()).slice(0, 7), mesDeHoje = hojeIso().slice(0, 7);
  const nadsDeHoje = vm.carregado && !urlValida && mesDoRelogio < mesDeHoje ? repo.doNads(mesDeHoje, cadastro.funcionarios) : null;
  const mes = urlValida ? mesNaUrl : nadsDeHoje?.valor.length ? mesDeHoje : mesDoRelogio;
  const de = params.get('de') || '', ate = params.get('ate') || '';
  const livre = DATA.test(de) && DATA.test(ate) && de <= ate && p.diasEntre(de, ate) <= 92;
  const periodo: p.PeriodoDoPonto = livre ? { inicio: de, fim: ate } : { inicio: mes + '-01', fim: p.ultimoDiaDoMes(mes) };
  const lidos = new Map(vm.carregado ? p.mesesDoPeriodo(periodo).map(m => [m, repo.mes(m)] as const) : []);
  // as batidas de quem bate pelo nads (17/12/2026, meio período) entram como se viessem do relógio
  const doNads = vm.carregado ? p.mesesDoPeriodo(periodo).map(m => repo.doNads(m, cadastro.funcionarios)) : [];
  const carregado = vm.carregado && (!nadsDeHoje || nadsDeHoje.carregado) && [...lidos.values(), ...doNads].every(m => m.carregado);
  useCarregando(!carregado);
  const juntos = p.juntarBatidasDoNads(Object.fromEntries([...lidos].map(([m, l]) => [m, l.valor])), cadastro, doNads.flatMap(l => l.valor));
  const doMes = (m: string) => juntos[m];
  const mudar = (novos: Record<string, string>) => setParams(antes => {
    const r = new URLSearchParams(antes);
    for (const [k, v] of Object.entries(novos)) if (v) r.set(k, v); else r.delete(k);
    return r;
  });

  const todas = !carregado ? [] : cadastro.funcionarios
    .filter(f => (!f.admissao || f.admissao <= periodo.fim) && (!f.rescisao || f.rescisao >= periodo.inicio))
    .map(funcionario => p.montarFolha({ cadastro, funcionario, ...periodo, mes: doMes, banco }))
    .sort((a, b) => a.funcionario.nome.localeCompare(b.funcionario.nome));
  const doSetor = todas.filter(f => !setor || f.funcionario.setor === setor);
  const folhas = doSetor.filter(f => f.funcionario.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  // o dia que aparece: o escolhido, ou o último em que alguém bateu o ponto
  const comBatida = todas.flatMap(f => f.dias.filter(d => d.originais.length).map(d => d.data)).sort();
  const diaVisto = p.noPeriodo(diaEscolhido, periodo) ? diaEscolhido : comBatida.at(-1) ?? periodo.inicio;
  const doDia: LinhaDoPonto[] = folhas.flatMap(folha => folha.dias.filter(d => d.data === diaVisto && d.situacao !== 'fora').map(dia => ({ folha, dia })));
  const aVer: LinhaDoPonto[] = folhas.flatMap(folha => folha.dias.filter(aConferir).map(dia => ({ folha, dia }))).sort((a, b) => b.dia.data.localeCompare(a.dia.data));
  const pessoa = params.get('f') || '';
  const folha = todas.find(f => f.funcionario.id === pessoa) ?? null;
  const lugar = folha ? todas.indexOf(folha) : -1;
  // os dias que o relógio ainda não trouxe ficam recolhidos
  const semRelogio = (d: p.DiaDaFolha) => !!cadastro.importadoAte && d.data > cadastro.importadoAte && !d.originais.length && !d.ajuste && !d.banco;
  const futuros = folha?.dias.filter(semRelogio).length ?? 0, dias = folha?.dias.filter(d => comFuturos || !semRelogio(d)) ?? [];
  // a janela do dia abre da folha da pessoa ou da lista da equipe
  const daJanela = todas.find(f => f.funcionario.id === aberto.pessoa) ?? null;
  const dia = daJanela?.dias.find(d => d.data === aberto.data) ?? null;
  const soma = (v: (t: p.TotaisDaFolha) => number) => folhas.reduce((s, f) => s + v(f.totais), 0);

  const id = (daJanela ?? folha)?.funcionario.id ?? '';
  const sobre = (data: string, texto: string) => nomeDe(id) + ', ' + p.dataBr(data) + ': ' + texto;
  const ajustar = (d: p.DiaDaFolha, a: p.AjusteDoDia, texto: string) => fazer(() => repo.salvarAjuste(id, d.data, p.limparAjuste(a), sobre(d.data, texto)), 'Dia atualizado.');
  const doItem = (d: p.DiaDaFolha, i: p.ItemDoDia) => p.lancamentoDoItem(banco, id, d.data, i);
  const livres = (d: p.DiaDaFolha, extra: boolean) => d.itens.filter(i => (i.tipo === 'extra') === extra && !doItem(d, i));

  return {
    ...vm, carregado, erroDoMes: [...lidos.values(), ...doNads].find(m => m.erro)?.erro || '',
    mes, periodo, livre, doMes, folhas, todas, folha, dia, setor, setSetor, ver, setVer, busca, setBusca, daJanela, diaVisto, doDia, aVer, dias, futuros, comFuturos, setComFuturos, doItem, livres,
    mudarMes: (m: string) => mudar({ mes: m, de: '', ate: '' }),
    mudarDia: (d: string) => { setDiaEscolhido(d); if (!p.noPeriodo(d, periodo)) mudar({ mes: d.slice(0, 7), de: '', ate: '' }); },
    mudarPeriodo: (inicio: string, fim: string) => mudar({ de: inicio, ate: fim }),
    abrirPessoa: (f: string) => { setAberto({ pessoa: '', data: '' }); mudar({ f }); },
    anterior: todas[lugar - 1]?.funcionario ?? null, proxima: lugar < 0 ? null : todas[lugar + 1]?.funcionario ?? null,
    abrirDia: (f: string, data: string) => setAberto({ pessoa: f, data }),
    fecharDia: () => setAberto({ pessoa: '', data: '' }),
    /** anda para o dia vizinho, dentro do período */
    andar: (n: number) => { const d = daJanela?.dias[daJanela.dias.findIndex(x => x.data === aberto.data) + n]; if (d) setAberto({ ...aberto, data: d.data }); },
    equipe: { trabalhadas: soma(t => t.trabalhadas), extras: soma(t => t.extras), descontos: soma(t => t.descontos), abonadas: soma(t => t.abonadas) },

    editar: (d: p.DiaDaFolha, marcas: (number | null)[], sigla: string) =>
      ajustar(d, p.editarMarcas(d, marcas, sigla), 'batidas ' + marcas.map(m => (m === null ? '—' : p.horaCerta(m))).join(' ') + (sigla ? ' (' + sigla + ')' : '')),
    abonar: (d: p.DiaDaFolha, itens: readonly p.ItemDoDia[], j: p.JustificativaDoPonto) =>
      ajustar(d, p.abonar(d, itens, j), 'abonou ' + p.duracao(itens.reduce((s, i) => s + i.minutos, 0)) + ' (' + j.nome + ')'),
    alternarExtra: (d: p.DiaDaFolha, posicao: number) => ajustar(d, p.alternarExtra(d, posicao), 'mudou se a hora extra conta'),
    opcoes: (d: p.DiaDaFolha, parte: { [K in keyof p.AjusteDoDia]?: p.AjusteDoDia[K] | undefined }, texto: string) => ajustar(d, { ...d.ajuste, ...parte } as p.AjusteDoDia, texto),
    paraOBanco: (d: p.DiaDaFolha, itens: readonly p.ItemDoDia[]) =>
      fazer(() => repo.salvarBanco(itens.map(i => p.enviarAoBanco(id, d.data, i, novoId(), repo.meuNome())), [], sobre(d.data, 'enviou ' + p.duracao(itens.reduce((s, i) => s + i.minutos, 0)) + ' ao banco de horas')), 'Enviado ao banco de horas.'),
    tirarDoBanco: (l: p.LancamentoDoBanco) => fazer(() => repo.salvarBanco([], [l.id], sobre(l.data, 'tirou ' + p.duracao(l.minutos) + ' do banco de horas')), 'Saiu do banco de horas.'),
    async periodoParaOBanco(extra: boolean) {
      const lista = folha?.dias.flatMap(d => livres(d, extra).map(i => p.enviarAoBanco(id, d.data, i, novoId(), repo.meuNome()))) ?? [];
      const total = p.duracao(Math.abs(lista.reduce((s, l) => s + l.minutos, 0))), oque = extra ? 'horas extras' : 'atrasos e faltas';
      if (!lista.length || !await vm.confirmar('Enviar ao banco de horas?', total + ' de ' + oque + ' de ' + nomeDe(id) + ' saem da folha e vão para o banco de horas.', 'Enviar')) return;
      await fazer(() => repo.salvarBanco(lista, [], nomeDe(id) + ', ' + p.dataBr(periodo.inicio) + ' a ' + p.dataBr(periodo.fim) + ': enviou ' + total + ' de ' + oque + ' ao banco de horas'), 'Enviado ao banco de horas.');
    },
    async desfazer(d: p.DiaDaFolha) {
      const meus = banco.filter(l => l.funcionario === id && l.data === d.data && !l.liquidado && (l.origem === 'extra' || l.origem === 'desconto')).map(l => l.id);
      if (!await vm.confirmar('Desfazer o que foi feito no dia?', 'O dia volta a ser só o que o relógio gravou' + (meus.length ? ', e o que foi para o banco de horas volta para a folha.' : '.'), 'Desfazer')) return;
      await fazer(() => repo.desfazerDia(id, d.data, meus, sobre(d.data, 'desfez as alterações')), 'O dia voltou ao que o relógio gravou.');
    },
  };
}
export type VmDaFolha = ReturnType<typeof useFolha>;
