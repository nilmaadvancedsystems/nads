// As notas fiscais do Infinitus (17/12/2026: "vamos fazer tudo" — as notas de verdade, como o Mister puxa do SIEG). As do resumo que
// o robô do SIEG grava (siegNotas) do mês e dos dois anteriores (o pagamento cai depois da emissão), mais as que a pessoa subiu em
// XML. Sem as duplicatas no resumo, cada nota é uma parcela no valor inteiro. As fictícias só no modo de exemplo.
import type { tarefas } from '@nads/core';
import { useSyncExternalStore } from 'react';
import { useSieg } from '../../dados/repo';
import { notasImportadas } from './notasDoXml';
import { notasDeTeste, type NotaDeTeste } from './SecoesDoExtratudo';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type NotaDoSieg = tarefas.sieg.NotaDoSieg;

const centavos = (reais: number) => Math.round((reais || 0) * 100);
/** 'dd/mm/aaaa' → 'aaaa-mm-dd' */
const iso = (br: string) => { const [d, m, a] = br.split('/'); return a && m && d ? a + '-' + m + '-' + d : ''; };
/** o mês 'aaaa-mm' n meses antes */
const mesAntes = (competencia: string, n: number) => { const [a, m] = competencia.split('-').map(Number); const d = new Date(a, m - 1 - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const MODELO: Record<NotaDoSieg['tipo'], NotaDeTeste['modelo']> = { 'NF-e': 'NF-e 55', 'NFC-e': 'NFC-e 65', 'NFS-e': 'NFS-e', 'CT-e': 'CT-e' };

/** A nota do SIEG do ponto de vista da empresa: a emitida é venda (ou serviço prestado), a recebida é compra (ou serviço tomado). */
function daNotaDoSieg(n: NotaDoSieg, emitida: boolean): NotaDeTeste {
  const outro = emitida ? n.destinatario : n.emitente;
  const total = centavos(n.valor);
  const emissao = iso(n.data);
  const servico = n.tipo === 'NFS-e';
  return {
    numero: n.numero, chave: n.chave, modelo: MODELO[n.tipo], empresa: outro.nome || '—', cnpj: (outro.doc || '').replace(/\D/g, ''),
    tipo: servico ? (emitida ? 'Serviço prestado' : 'Serviço tomado') : emitida ? 'Venda' : 'Compra',
    emissao, total, parcelas: [{ n: 1, vencimento: emissao, valor: total, casa: null }],
    ...(n.retencoes?.length ? { retencoes: n.retencoes.map(r => ({ imposto: r.imposto, valor: centavos(r.valor) })) } : {}),
  };
}

export function useNotasDoMes(vm: Vm) {
  const sieg = useSieg();
  useSyncExternalStore(notasImportadas.assinar, notasImportadas.versao);
  const codigo = String(vm.empresa.codigo);
  const meses = [vm.competencia, mesAntes(vm.competencia, 1), mesAntes(vm.competencia, 2)];
  const resumos = meses.map(mes => ({ mes, ...sieg.notas(codigo, mes), pedido: sieg.pedido(codigo, mes, 'xmls') }));
  const doSieg = resumos.flatMap(r => r.dados ? [
    ...r.dados.emitidas.filter(n => !n.cancelada).map(n => daNotaDoSieg(n, true)),
    ...r.dados.recebidas.filter(n => !n.cancelada).map(n => daNotaDoSieg(n, false)),
  ] : []);
  const doXml = meses.flatMap(mes => notasImportadas.de(vm.empresa.codigo, mes));
  const exemplo = sieg.exemplos && !doSieg.length && !doXml.length;
  // a mesma nota não entra duas vezes (a do XML que também veio do SIEG)
  const todas = [...doXml, ...doSieg].filter((n, i, xs) => xs.findIndex(y => (y.chave && y.chave === n.chave) || (y.numero === n.numero && y.cnpj === n.cnpj)) === i);
  const semResumo = resumos.filter(r => r.carregadas && !r.dados).map(r => r.mes);
  const pedindo = resumos.some(r => !!r.pedido && (r.pedido.status === 'pendente' || r.pedido.status === 'processando'));
  return {
    notas: exemplo ? notasDeTeste(vm) : todas,
    origem: exemplo ? 'exemplo' as const : 'sieg' as const,
    carregando: resumos.some(r => !r.carregadas),
    /** os meses sem o resumo do SIEG: o robô ainda não baixou os XMLs */
    semResumo,
    pedindo,
    /** pede ao robô do SIEG os XMLs dos meses que faltam */
    pedirAoSieg: () => { for (const mes of semResumo) void sieg.pedirXmls(codigo, mes).catch(() => undefined); },
  };
}
