// Importar o balancete ao delegar (Vitor, 03/12/2026; só para quem é do Contábil e Sênior, Diretor ou Dono): o Excel do balancete do Alterdata (o normal ou
// o dinâmico, o mesmo leitor da Importação da Conferência), a lista das contas analíticas com o saldo, e quem delega marca as que
// a pessoa vai revisar e escreve uma observação em cada uma. As marcadas viram itens do checklist dos Detalhes ("Revisar 21303
// Rescisões a pagar (483,29 D): não zera, conferir o TRCT"). Nada vai para o banco além da descrição da tarefa.
import { conferencia, tarefas } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';
import { useModoDesenvolvedor } from '../../../../../comum/modoDesenvolvedor';
import { useOperador } from '../../../casca/operador';
import { useAcesso, usePerfisDeTeste } from '../../../dados/repo';

const ch = tarefas.checklist;
type Conta = conferencia.Conta;
export const ACEITAR_BALANCETE = '.xls,.xlsx,.xlsm,.xlsb,.csv,.ods';
const MAIOR_OBSERVACAO = 200;

const semAcento = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** os níveis do Contábil que veem a importação (Vitor, 03/12/2026: "os seniores, diretores, e donos que tem contabil") */
const NIVEIS_DO_BALANCETE: readonly (string | null)[] = ['senior', 'diretor', 'dono'];

/**
 * Só para quem é do Contábil e Sênior, Diretor ou Dono: o setor e o nível da conta de quem está delegando (o operador, que
 * vem do uid; no "Imitar…", o da pessoa imitada; no modo convidado, os do convidado, como o nível do Início).
 */
function useVeOBalancete(): boolean {
  const op = useOperador().operador;
  const [dev] = useModoDesenvolvedor();
  const teste = usePerfisDeTeste();
  const equipe = useAcesso().equipe().lista;
  const sendo = dev && teste.agindo ? equipe.find(u => u.uid === teste.agindo?.uid) : undefined;
  const quem = sendo ?? op;
  return !!quem && quem.departamento === 'contabil' && NIVEIS_DO_BALANCETE.includes(quem.nivel);
}

export function useBalanceteNoChecklist(descricao: string, onMudar: (descricao: string) => void, maior: number) {
  const { toast } = useRetorno();
  const disponivel = useVeOBalancete();
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [origem, setOrigem] = useState('');
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  // as contas marcadas (pelo código) e a observação de cada uma
  const [marcadas, setMarcadas] = useState<Record<string, string>>({});
  const [busca, setBusca] = useState('');
  const [soComSaldo, setSoComSaldo] = useState(true);

  async function abrir(f: File | null | undefined) {
    if (!f) return;
    setLendo(true); setErro('');
    try {
      const lido = conferencia.lerBalanceteDoArquivo(conferencia.lerPlanilha(await f.arrayBuffer()));
      // as analíticas, na ordem do plano de contas (as sintéticas só somam as de baixo)
      const lista = Object.values(lido.contas).filter(x => !x.sintetica).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
      if (!lista.length) {
        setErro('Não achei contas nesse arquivo. Use o balancete do Alterdata em Excel: o normal (com o código da conta entre colchetes) ou o dinâmico (uma coluna por mês).');
        return;
      }
      const mes = lido.dinamico ? ', saldo de ' + lido.dinamico.mes.slice(5) + '/' + lido.dinamico.mes.slice(0, 4) : '';
      setContas(lista); setOrigem(f.name + mes); setMarcadas({}); setBusca(''); setSoComSaldo(true);
    } catch (e) {
      setErro('Não deu para ler o arquivo' + (e instanceof Error && e.message ? ': ' + e.message : '.'));
    } finally {
      setLendo(false);
    }
  }

  const visiveis = useMemo(() => {
    if (!contas) return [];
    const q = semAcento(busca.trim());
    return contas.filter(x => (x.codigo in marcadas) || ((!soComSaldo || Math.abs(x.valor) >= 0.005) && (!q || x.codigo.includes(q) || semAcento(x.nome).includes(q))));
  }, [contas, busca, soComSaldo, marcadas]);

  const alternar = (codigo: string) => setMarcadas(m => {
    const novo = { ...m };
    if (codigo in novo) delete novo[codigo]; else novo[codigo] = '';
    return novo;
  });
  const setObservacao = (codigo: string, texto: string) => setMarcadas(m => ({ ...m, [codigo]: texto.slice(0, MAIOR_OBSERVACAO) }));
  const fechar = () => { setContas(null); setMarcadas({}); setErro(''); setBusca(''); };

  /** as marcadas viram itens no fim do checklist (o item em branco do botão Checklist sai; a conta que já está lá não repete) */
  function porNoChecklist() {
    if (!contas) return;
    const { texto, itens } = ch.separar(descricao);
    const existentes = itens.filter(i => i.texto.trim());
    const ja = new Set(existentes.map(i => i.texto.trim()));
    const novos = contas.filter(x => x.codigo in marcadas).map(x => ch.itemDaConta(x, marcadas[x.codigo]))
      .filter(t => !ja.has(t)).map(t => ({ feito: false, texto: t }));
    if (!novos.length) { fechar(); return; }
    const d = ch.juntar(texto, [...existentes, ...novos]);
    if (d.length > maior) {
      setErro('Não cabe nos Detalhes (até ' + maior.toLocaleString('pt-BR') + ' letras): desmarque algumas contas ou encurte as observações.');
      return;
    }
    onMudar(d);
    toast(novos.length === 1 ? '1 conta no checklist.' : novos.length + ' contas no checklist.');
    fechar();
  }

  return {
    /** o botão e a caixa só aparecem para o Contábil (Sênior, Diretor ou Dono) */
    disponivel,
    aberto: !!contas, lendo, erro, origem, total: contas?.length ?? 0, visiveis, marcadas, quantas: Object.keys(marcadas).length,
    busca, setBusca, soComSaldo, setSoComSaldo, abrir, alternar, setObservacao, fechar, porNoChecklist, maiorObservacao: MAIOR_OBSERVACAO,
    limparErro: () => setErro(''),
  };
}

export type BalanceteNoChecklistVm = ReturnType<typeof useBalanceteNoChecklist>;
