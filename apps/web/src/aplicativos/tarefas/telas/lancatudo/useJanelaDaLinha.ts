// ViewModel da janela da linha, o "Lançamentos (Cadastramento)" do Alterdata (17/11/2026: "essa tela de lançamento pode ser a
// mesma do lcdpr, só que no estilo do alterdata normal"; 18/11: "expande essa tela, vai ter que melhorar ela"): a data e o
// valor do extrato; o lançamento automático (as regras do banco: escolher uma preenche a conta, o histórico padrão e o
// histórico); a conta devedora e a credora (uma é o banco, fixa; a outra é a contrapartida, com a lupa do plano); o histórico
// padrão, o histórico e o documento. Ao lado, como vai para o Alterdata e a regra para os próximos meses (18/11: "quando eu
// clicar em uma opção de gravar uma regra quando não bater, para que não ocorra mais"). Nada vai para o banco antes do Gravar
// (Ctrl+Enter); a sugerida pelo razão, gravada como está, fica confirmada. A lupa (F2) troca o corpo pelo plano em árvore.
import { lancatudo as lt } from '@nads/core';
import { useState } from 'react';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;

export const ROTULO_DA_PARTIDA: Record<lt.TipoDaPartida, string> = { juros: 'Juros', multa: 'Multa', desconto: 'Desconto', tarifa: 'Tarifa' };
/** a partida no formulário: o valor como a pessoa digita ("140,00") */
export interface PartidaNoFormulario { tipo: lt.TipoDaPartida; conta: string; valor: string }
// sem vírgula, o ponto seguido de 1 ou 2 números no fim é o decimal: "10.50" virava 1.050,00 (28/12/2026)
const centavos = (v: string) => Math.round((Number((v.includes(',') ? v : v.trim().replace(/\.(\d{1,2})$/, ',$1')).replace(/\./g, '').replace(',', '.')) || 0) * 100);
const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * A regra deste banco que já pega a linha, olhando o mesmo texto do Registro (histórico do banco + nome e CPF/CNPJ do
 * comprovante). As regras já vêm só do banco aberto (e as de todos), então o banco é o das próprias regras (17/12/2026).
 */
export function regraQueJaPega(regras: readonly lt.RegraDoLancatudo[], l: Pick<lt.LinhaDoRegistro, 'historicoDoBanco' | 'comprovante' | 'valor'>): lt.RegraDoLancatudo | null {
  const banco = regras.find(x => x.banco)?.banco || '';
  return lt.regraDaLinha(regras, { historico: lt.textoParaAsRegras(l.historicoDoBanco, l.comprovante), valor: l.valor }, banco);
}

/**
 * O histórico que vai na regra nova. O digitado só para esta linha NÃO vai (viraria o histórico de todas as próximas, com o
 * nome e o número desta, sem a pessoa ver, 17/12/2026); só vai o da regra escolhida no Lançamento automático, se a pessoa
 * não mexeu nele depois. Nos outros casos a regra usa o do extrato.
 */
export function historicoDaNovaRegra(escolhida: lt.RegraDoLancatudo | undefined, historicoDigitado: string, historicoDoBanco: string): Pick<lt.DadosDaRegra, 'historico' | 'comHistoricoDoExtrato'> {
  if (escolhida && historicoDigitado.trim() === lt.historicoPelaRegra(escolhida, historicoDoBanco)) {
    return { historico: escolhida.historico || '', comHistoricoDoExtrato: !!escolhida.comHistoricoDoExtrato };
  }
  return { historico: '', comHistoricoDoExtrato: false };
}

export function useJanelaDaLinha(vm: Vm, l: lt.LinhaDoRegistro) {
  const [r, setR] = useState<lt.RascunhoDaLinha>({ conta: l.conta || '', historico: l.historico, codHistorico: l.codHistorico || '', documento: l.documento || '' });
  const [regra, setRegra] = useState<string>(l.regra || '');
  const [pesquisando, setPesquisando] = useState(false);
  // juros, multa, desconto e tarifa (16/12/2026, o Mister Contador): a conta da linha fica com o principal
  const [partidas, setPartidas] = useState<PartidaNoFormulario[]>((l.partidas || []).map(x => ({ tipo: x.tipo, conta: x.conta, valor: reais(x.valor) })));
  const partidasEmCentavos: lt.PartidaDaLinha[] = partidas.map(x => ({ tipo: x.tipo, conta: x.conta.trim(), valor: centavos(x.valor) }));
  const principal = lt.valorDoPrincipal(l.valor, partidasEmCentavos);
  const adicionarPartida = (tipo: lt.TipoDaPartida) => setPartidas(ps => [...ps, { tipo, conta: '', valor: '' }]);
  const mudarPartida = (i: number, p: Partial<PartidaNoFormulario>) => setPartidas(ps => ps.map((x, j) => (j === i ? { ...x, ...p, ...(p.conta !== undefined ? { conta: p.conta.replace(/\D/g, '') } : {}) } : x)));
  const tirarPartida = (i: number) => setPartidas(ps => ps.filter((_, j) => j !== i));
  const entrada = l.valor > 0;
  const fora = l.situacao === 'ignorada' || l.situacao === 'no-razao';
  const soNumeros = (campo: keyof lt.RascunhoDaLinha) => campo === 'conta' || campo === 'codHistorico';
  const mudar = (campo: keyof lt.RascunhoDaLinha, v: string) => setR(x => ({ ...x, [campo]: soNumeros(campo) ? v.replace(/\D/g, '') : v }));

  const conta = r.conta.trim();
  const nomeDaConta = conta ? vm.nomeDaConta(conta) : '';
  // entrou no banco: D banco / C contrapartida; saiu: D contrapartida / C banco
  const devedora = entrada ? { codigo: l.contaDoBanco, nome: vm.nomeDoBanco, editavel: false } : { codigo: conta, nome: nomeDaConta, editavel: true };
  const credora = entrada ? { codigo: conta, nome: nomeDaConta, editavel: true } : { codigo: l.contaDoBanco, nome: vm.nomeDoBanco, editavel: false };
  const semPlano = !vm.linhasDoPlano.length;

  // o lançamento automático: as regras deste banco que valem neste sentido (a que pegou a linha vem marcada)
  const regras = vm.regras.filter(x => x.sentido === 'ambos' || (x.sentido === 'entrada') === entrada)
    .map(x => ({ id: x.id, rotulo: (x.descricao || x.expressao) + ' → ' + x.conta + (vm.nomeDaConta(x.conta) ? ' ' + vm.nomeDaConta(x.conta) : '') }));
  const semRegras = vm.regras.length ? 'nenhuma regra de ' + (entrada ? 'entrada' : 'saída') + ' neste banco' : 'este banco ainda não tem regra';
  function aplicarRegra(id: string) {
    setRegra(id);
    const x = vm.regras.find(y => y.id === id);
    if (!x) return;
    setR(atual => ({ ...atual, conta: x.conta, codHistorico: x.codHistorico || '', historico: lt.historicoPelaRegra(x, l.historicoDoBanco) }));
  }

  // a regra para os próximos meses: oferecida quando a conta não veio de uma regra; já vem marcada (16/12/2026: "deixa quando
  // clicar para gravar, regra automático"; antes, de 18/11, vinha desmarcada). Quem não quiser a regra desmarca.
  // sem o CNPJ da própria empresa como favorecido da regra (17/12/2026), nem o nome dela no texto (30/12/2026)
  // com comprovante, o texto é o mesmo de onde sai a conta aprendida (traz o CPF/CNPJ do favorecido): sem ele a regra saía
  // com "PIX EMITIDO OUTRA IF", igual para qualquer fornecedor, e ganhava da conta aprendida (17/12/2026)
  const sugestao = lt.regraSugerida({ historico: l.textoParaAprender || l.historicoDoBanco, valor: l.valor }, vm.cnpjDaEmpresa, vm.razaoDaEmpresa);
  // a regra que já pega esta linha: reabrir e gravar não cria a mesma regra de novo (17/12/2026)
  const jaPega = regraQueJaPega(vm.regras, l);
  // também na linha que já está no razão: a regra vale para os próximos meses (16/12/2026: "cadê o gravar regra?")
  const podeCriarRegra = l.origem !== 'regra' && !jaPega;
  // a linha que já veio de uma regra, ou que uma regra já pega (a conta foi gravada à mão), mostra qual (no lugar do Vira regra)
  const idDaRegra = l.origem === 'regra' ? l.regra || '' : jaPega?.id || '';
  const regraDaLinha = l.origem === 'regra' || jaPega ? regras.find(x => x.id === idDaRegra)?.rotulo || 'uma regra deste banco' : '';
  const [criarRegra, setCriarRegra] = useState(true);
  const [expressao, setExpressao] = useState(sugestao.expressao);
  // as linhas do mês que a regra pegaria (a janela mostra as primeiras, 16/12/2026)
  const linhasDaRegra = expressao.trim() ? vm.linhas.filter(x => lt.expressaoCasa({ tipo: sugestao.tipo, expressao }, lt.textoParaAsRegras(x.historicoDoBanco, x.comprovante)) && (x.valor > 0) === entrada) : [];
  const casam = linhasDaRegra.length;

  const faltam: string[] = [];
  if (!conta) faltam.push(entrada ? 'a conta credora' : 'a conta devedora');
  if (!l.contaDoBanco) faltam.push('o código contábil do banco (no Cadastro)');
  if (!r.historico.trim()) faltam.push('o histórico');
  const linhaDoPlano = vm.linhasDoPlano.find(x => x.codigo === conta);
  const problema = conta && !semPlano && !linhaDoPlano ? 'A conta ' + conta + ' não está no plano de contas'
    : linhaDoPlano?.sintetica ? 'A conta ' + conta + ' é de título (sintética)'
    : partidas.length ? (lt.problemaDasPartidas(l.valor, partidasEmCentavos) || '').replace(/\.$/, '')
      || (semPlano ? '' : partidasEmCentavos.filter(x => !vm.linhasDoPlano.some(y => y.codigo === x.conta && !y.sintetica)).map(x => 'A conta ' + x.conta + ' (' + ROTULO_DA_PARTIDA[x.tipo].toLowerCase() + ') não está no plano de contas')[0] || '')
    : '';
  const confirmaSugerida = l.situacao === 'sugerida' && conta === (l.conta || '');
  const mudou = conta !== (l.conta || '') || r.historico.trim() !== l.historico || r.codHistorico.trim() !== (l.codHistorico || '') || r.documento.trim() !== (l.documento || '')
    || JSON.stringify(partidasEmCentavos) !== JSON.stringify(l.partidas || []);
  const vaiCriarRegra = podeCriarRegra && criarRegra && !!conta && !!expressao.trim();

  const novaRegraDaLinha = (): lt.DadosDaRegra => ({
    tipo: sugestao.tipo, expressao: expressao.trim(), sentido: sugestao.sentido, conta,
    ...historicoDaNovaRegra(vm.regras.find(x => x.id === regra), r.historico, l.historicoDoBanco),
    codHistorico: r.codHistorico.trim(),
  });
  function gravar() {
    if (problema) return;
    // a linha que já está no razão não muda; só a regra para os próximos meses (16/12/2026)
    if (fora) { if (vaiCriarRegra && vm.gravarLinha(l, { ...r, conta: l.conta || conta }, novaRegraDaLinha())) vm.fecharLinha(); return; }
    if (!mudou && !confirmaSugerida && !vaiCriarRegra) { vm.fecharLinha(); return; }
    const novaRegra = vaiCriarRegra ? novaRegraDaLinha() : undefined;
    if (vm.gravarLinha(l, { ...r, partidas: partidasEmCentavos }, novaRegra)) vm.fecharLinha();
  }

  return {
    partidas, adicionarPartida, mudarPartida, tirarPartida, principal: vm.valor(principal), nomeDaContaDaPartida: (c: string) => (c ? vm.nomeDaConta(c) : ''),
    r, mudar, entrada, fora, devedora, credora, faltam, problema, mudou, gravar, semPlano,
    regras, regra, aplicarRegra, semRegras,
    podeCriarRegra, regraDaLinha, criarRegra, setCriarRegra, expressao, setExpressao, tipoDaRegra: sugestao.tipo, casam, linhasDaRegra, vaiCriarRegra, confirmaSugerida,
    pesquisando, abrirPesquisa: () => setPesquisando(true), fecharPesquisa: () => setPesquisando(false),
    escolherNaPesquisa: (codigo: string) => { setR(x => ({ ...x, conta: codigo })); setPesquisando(false); },
    data: vm.dataBR(l.data), valor: vm.valor(l.valor),
  };
}
