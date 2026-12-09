// Corrigir no Alterdata pelo robô do PC, da etapa do INSS (09/12/2026, Vitor, na 66: "corrige a 66, pode corrigir"; "quero tudo
// atualizado no tarefas, do nads, sempre"): o "Lançar" (um lançamento novo, no lote MOVIMENTO [ano] que já existe) e o "Trocar a
// devedora do pagamento" (o pagamento do banco com a devedora errada; o banco, a credora, nunca muda). Cada um mostra o lançamento
// e pede a confirmação antes de mandar; um pedido de cada vez. Depois, puxar o razão de novo.
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useGuardado } from '../../../../comum/guardado';
import { ouvirRazoesDaConta, pedirLancamentoNovo, pedirTrocaDaDevedora, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
// o que o robô aceita (robo/alterdata-fila.js): fora disso ele recusa, então o botão nem manda
export const CONTA_OK = /^[0-9]{1,10}$/;
export const VALOR_OK = /^[0-9.]{1,15},[0-9]{2}$/;
export const DATA_OK = /^[0-3][0-9]\/[01][0-9]\/20[0-9]{2}$/;
export const HISTORICO_OK = /^[A-Za-zÀ-ú0-9 .,<>/()º°-]{3,200}$/;

export interface LancamentoNovo { data: string; debito: string; credito: string; valor: string; historico: string }
export interface TrocaDaDevedora { banco: string; data: string; valor: string; debitoAntes: string; debito: string }

/** o que falta para o robô aceitar o lançamento ('' = pode mandar) */
export function problemaDoLancamento(l: LancamentoNovo): string {
  if (!DATA_OK.test(l.data)) return 'a data em dd/mm/aaaa';
  if (!CONTA_OK.test(l.debito) || !CONTA_OK.test(l.credito)) return 'o débito e o crédito (só o código)';
  if (l.debito === l.credito) return 'o débito e o crédito diferentes';
  if (!VALOR_OK.test(l.valor) || !/[1-9]/.test(l.valor)) return 'o valor (ex.: 141,20)';
  if (!HISTORICO_OK.test(l.historico)) return 'o histórico (sem símbolos)';
  return '';
}

export function problemaDaTroca(x: TrocaDaDevedora): string {
  if (!CONTA_OK.test(x.banco)) return 'o banco (a credora; só o código)';
  if (!DATA_OK.test(x.data)) return 'a data em dd/mm/aaaa';
  if (!VALOR_OK.test(x.valor) || !/[1-9]/.test(x.valor)) return 'o valor (ex.: 5.062,64)';
  if (!CONTA_OK.test(x.debitoAntes) || !CONTA_OK.test(x.debito)) return 'a devedora de agora e a nova (só o código)';
  if (x.debitoAntes === x.debito) return 'a devedora nova diferente da de agora';
  if (x.debito === x.banco || x.debitoAntes === x.banco) return 'o banco não pode ser a devedora';
  return '';
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linhas = (l: string[]) => l.join('<br>');

interface Enviado { id: string; tipo: 'lancar' | 'trocar'; resumo: string; em: string }

export function useCorrecoesPeloRobo(o: { chave: string; codigo: number | null; empresa: string; nomeDaConta: (codigo: string) => string }) {
  const { modal } = useRetorno();
  const doPc = roboDePcDoUsuario();
  const disponivel = !!doPc && !!o.codigo && !!o.empresa;
  const [enviados, setEnviados] = useGuardado<Enviado[]>('inss-correcoes|' + o.chave, []);
  const [doBanco, setDoBanco] = useState<PedidoDoRazaoDaConta[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  useEffect(() => {
    if (!disponivel || !o.codigo) return;
    return ouvirRazoesDaConta(o.codigo, setDoBanco, e => setFalha(e.message));
  }, [disponivel, o.codigo]);
  const conta = (c: string) => c + (o.nomeDaConta(c) ? ' · ' + o.nomeDaConta(c) : '');
  const itens = enviados.map(e => {
    const p = doBanco.find(x => x.id === e.id) || null;
    return {
      ...e,
      situacao: !p ? 'andando' as const : ANDANDO.includes(p.status) ? 'andando' as const : p.status === 'pronto' ? 'feito' as const : p.status === 'erro' ? 'erro' as const : 'cancelado' as const,
      erro: p?.status === 'erro' ? p.erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '') : '',
    };
  });
  const ocupado = pedindo || itens.some(i => i.situacao === 'andando');

  async function mandar(tipo: Enviado['tipo'], resumo: string, pedir: () => Promise<string>) {
    setFalha(''); setPedindo(true);
    try {
      const id = await pedir();
      setEnviados(a => [{ id, tipo, resumo, em: new Date().toISOString() }, ...a].slice(0, 30));
    } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setPedindo(false); }
  }

  return {
    disponivel, rotulo: doPc?.rotulo || '', itens, erro: falha, ocupado,
    /** o "Lançar": mostra o lançamento, pede o ok e manda o "inserir" (no lote MOVIMENTO do ano da data) */
    lancar: async (l: LancamentoNovo): Promise<boolean> => {
      const falta = problemaDoLancamento(l);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      const resumo = l.data + ' · D ' + l.debito + ' / C ' + l.credito + ' · R$ ' + l.valor + ' · ' + l.historico;
      const ok = await modal<boolean>({
        icone: 'robo', titulo: 'Lançar no Alterdata?',
        html: linhas(['<b>Data</b> ' + esc(l.data), '<b>Débito</b> ' + esc(conta(l.debito)), '<b>Crédito</b> ' + esc(conta(l.credito)), '<b>Valor</b> R$ ' + esc(l.valor),
          '<b>Histórico</b> ' + esc(l.historico), '', esc('O robô do PC' + (doPc?.rotulo ? ' (' + doPc.rotulo + ')' : '') + ' lança no lote MOVIMENTO ' + l.data.slice(6) + ' que já existe.')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Lançar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      await mandar('lancar', resumo, () => pedirLancamentoNovo({ codigo: o.codigo as number, empresa: o.empresa, conta: l.credito, ...l }));
      return true;
    },
    /** o "Trocar a devedora do pagamento": mostra a troca, pede o ok e manda o "editarDebito" (o banco não muda) */
    trocar: async (x: TrocaDaDevedora): Promise<boolean> => {
      const falta = problemaDaTroca(x);
      if (falta) { setFalha('Confira ' + falta + '.'); return false; }
      if (!disponivel || !o.codigo || ocupado) return false;
      const resumo = x.data + ' · R$ ' + x.valor + ' · C ' + x.banco + ' · D ' + x.debitoAntes + ' → ' + x.debito;
      const ok = await modal<boolean>({
        icone: 'trocar', titulo: 'Trocar a devedora do pagamento?',
        html: linhas(['<b>Pagamento</b> ' + esc(x.data) + ', R$ ' + esc(x.valor), '<b>Banco</b> (o crédito, não muda) ' + esc(conta(x.banco)),
          '<b>Débito</b> ' + esc(conta(x.debitoAntes)) + ' → ' + esc(conta(x.debito)), '', esc('O robô do PC' + (doPc?.rotulo ? ' (' + doPc.rotulo + ')' : '') + ' abre o lançamento no razão do banco e troca só a devedora.')]),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Trocar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return false;
      // a trava do nome: um pedaço do nome da devedora nova (o robô confere no Alterdata antes de gravar)
      const nomeDaDevedora = /[A-Za-zÀ-ú]{4,}/.exec(o.nomeDaConta(x.debito))?.[0] || '';
      await mandar('trocar', resumo, () => pedirTrocaDaDevedora({ codigo: o.codigo as number, empresa: o.empresa, nomeDaDevedora, ...x }));
      return true;
    },
    limparErro: () => setFalha(''),
  };
}

export type CorrecoesPeloRobo = ReturnType<typeof useCorrecoesPeloRobo>;
