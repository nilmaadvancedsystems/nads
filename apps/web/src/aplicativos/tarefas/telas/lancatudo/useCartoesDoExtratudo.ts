// ViewModel dos Cartões do Extratudo: a fatura do cartão (a lógica da etapa Cartões da Tarefa, useCompras) e o envio de cada PDF
// ao Claudio Secretário (enviosSecretario, a fila do Drive) com a janela de andamento da Importação do Contábil.
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { useCompras, type VmCompras } from '../../etapas/cartoes/telas/compras/useCompras';
import { useDrive } from '../../etapas/extrator/dados/repo';
import { tempo, type AndamentoDeExtratos } from '../../etapas/extrator/telas/tarefa/AndamentoDosExtratos';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;

/** a fase do envio: lendo as faturas → mandando ao Claudio Secretário → esperando o arquivamento → pronto */
type Fase = { teste?: boolean; arquivos: File[]; inicio: number; etapa: 'lendo' | 'enviando' | 'arquivando' | 'pronto'; envios: string[]; arquivados: number; erro: string; pasta: string };

export function useCartoesDoExtratudo(vm: Vm): { c: VmCompras; importar: (fs: File[]) => void; dadosDeTeste: () => void; andamento: AndamentoDeExtratos | null; fecharAndamento: () => void } {
  const c = useCompras({ nome: vm.empresa.nome, codigo: vm.empresa.codigo, regime: '' });
  const { drive, acesso } = useDrive();
  const { aviso } = useRetorno();
  const [fase, setFase] = useState<Fase | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  // o relógio da janela de andamento
  useEffect(() => {
    if (!fase || fase.etapa === 'pronto') return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [fase]);

  const importar = (fs: File[]) => {
    const pdfs = fs.filter(f => /\.pdf$/i.test(f.name));
    if (!pdfs.length) { aviso({ tom: 'erro', titulo: 'Só PDF', texto: 'A fatura do cartão vem em PDF.' }); return; }
    setAgora(Date.now());
    setFase({ arquivos: pdfs, inicio: Date.now(), etapa: 'lendo', envios: [], arquivados: 0, erro: '', pasta: '' });
    c.importar(pdfs);
  };

  // 1. lidas as faturas, manda cada PDF ao Claudio Secretário (a pasta do cliente, no mês)
  useEffect(() => {
    if (!fase || fase.etapa !== 'lendo' || c.lendo) return;
    const atual = fase;
    setFase({ ...atual, etapa: 'enviando' });
    void (async () => {
      // nos exemplos (o localhost) não há o robô: finge o envio e o arquivamento
      if (atual.teste || drive.exemplos || !drive.enviarAoDrive) {
        setTimeout(() => setFase(f => (f ? { ...f, etapa: 'arquivando', envios: atual.arquivos.map((_, i) => 'exemplo-' + i) } : f)), 900);
        setTimeout(() => setFase(f => (f ? { ...f, etapa: 'pronto', arquivados: atual.arquivos.length, pasta: 'Claudio Secretario/' + vm.competencia + '/' + vm.empresa.nome } : f)), 2600);
        return;
      }
      if (!acesso.entrou) { setFase(f => (f ? { ...f, etapa: 'pronto', erro: 'Entre na conta do Entregas (o Drive) para arquivar: as faturas foram lidas, mas não foram para o Drive.' } : f)); return; }
      try {
        const envios: string[] = [];
        for (const f of atual.arquivos) {
          const id = await drive.enviarAoDrive!({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }, { competencia: vm.competencia, codigo: vm.empresa.codigo, cliente: vm.empresa.nome });
          if (id) envios.push(id);
        }
        setFase(f => (f ? { ...f, etapa: 'arquivando', envios } : f));
      } catch (e) {
        setFase(f => (f ? { ...f, etapa: 'pronto', erro: 'Não mandei ao Drive: ' + (e instanceof Error ? e.message : String(e)) } : f));
      }
    })();
  }, [fase, c.lendo, drive, acesso.entrou, vm.competencia, vm.empresa.codigo, vm.empresa.nome]);

  // 2. espera o robô arquivar cada um (a situação dos envios, de 4 em 4 segundos; até 10 min)
  useEffect(() => {
    if (!fase || fase.etapa !== 'arquivando' || !fase.envios.length || !drive.situacaoDosEnvios || drive.exemplos) return;
    let vivo = true;
    const conferir = async () => {
      const sit = await drive.situacaoDosEnvios!(fase.envios);
      if (!vivo) return;
      const prontos = fase.envios.filter(id => sit[id]?.status === 'pronto');
      const erro = fase.envios.find(id => sit[id]?.status === 'erro');
      const pasta = prontos.map(id => sit[id]?.pasta || '').find(Boolean) || '';
      if (erro || prontos.length === fase.envios.length || Date.now() - fase.inicio > 10 * 60e3) {
        setFase(f => (f ? { ...f, etapa: 'pronto', arquivados: prontos.length, pasta, erro: erro ? 'O robô não conseguiu arquivar um dos arquivos.' : prontos.length < f.envios.length ? 'O robô ainda não terminou: confira mais tarde no Drive.' : '' } : f));
      } else setFase(f => (f ? { ...f, arquivados: prontos.length } : f));
    };
    const t = setInterval(() => { void conferir(); }, 4000);
    void conferir();
    return () => { vivo = false; clearInterval(t); };
  }, [fase, drive]);

  // a janela de andamento, a mesma da Importação do Contábil
  const andamento: AndamentoDeExtratos | null = fase ? (() => {
    const n = fase.arquivos.length;
    const ordem = ['lendo', 'enviando', 'arquivando', 'pronto'] as const;
    const i = ordem.indexOf(fase.etapa);
    const pct = fase.etapa === 'pronto' ? 100 : Math.round(((i + (fase.etapa === 'arquivando' && n ? fase.arquivados / n : 0.4)) / 3) * 100);
    return {
      titulo: fase.etapa === 'pronto' ? (fase.erro ? 'Faturas lidas, arquivamento com aviso' : 'Faturas lidas e arquivadas') : 'Importando ' + (n === 1 ? 'a fatura' : n + ' faturas'),
      subtitulo: fase.etapa === 'pronto' ? 'Concluído em ' + tempo(Math.round((agora - fase.inicio) / 1000)) : tempo(Math.round((agora - fase.inicio) / 1000)),
      pct, pronto: fase.etapa === 'pronto',
      detalhe: fase.erro || (fase.etapa === 'lendo' ? 'Lendo as compras de cada fatura…' : fase.etapa === 'enviando' ? 'Mandando ao Claudio Secretário…'
        : fase.etapa === 'arquivando' ? 'O Claudio Secretário está arquivando na pasta da empresa (' + fase.arquivados + ' de ' + n + ')' : fase.pasta ? 'Arquivado em ' + fase.pasta : 'Pronto'),
      numeros: [
        { rotulo: 'Faturas', valor: n, tom: 'info', icone: 'cartao' },
        { rotulo: 'Lidas', valor: fase.etapa === 'lendo' ? 0 : c.faturas.length, tom: 'roxo', icone: 'fileText' },
        { rotulo: 'Arquivadas', valor: fase.arquivados, tom: 'ok', icone: 'arquivo' },
      ],
      passos: [
        { texto: 'Ler as compras da fatura', feito: i > 0, atual: i === 0 },
        { texto: 'Achar o pagamento no extrato do banco', feito: i > 0, atual: false },
        { texto: 'Mandar ao Claudio Secretário', feito: i > 1 && !(fase.erro && !fase.envios.length), atual: i === 1, falhou: !!fase.erro && !fase.envios.length },
        { texto: 'Arquivar na pasta da empresa no Drive', feito: fase.etapa === 'pronto' && !fase.erro, atual: i === 2, falhou: fase.etapa === 'pronto' && !!fase.erro && fase.envios.length > 0 },
      ],
    };
  })() : null;

  /**
   * Os dados de teste (16/12/2026: "cadê os dados de teste"): uma fatura fictícia que vence no mês, com o total igual à maior saída
   * do extrato (assim o pagamento é achado no banco), quebrada em compras de dois portadores. O arquivamento é sempre de mentira.
   */
  const dadosDeTeste = () => {
    const saidas = vm.linhas.filter(l => l.valor < 0).sort((a, b) => a.valor - b.valor);
    const pago = saidas[0];
    const total = pago ? -pago.valor : 384750;
    const venc = pago ? pago.data : vm.competencia + '-10';
    const mesAntes = (() => { const d = new Date(venc + 'T12:00:00'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
    const lojas = ['POSTO SHELL BR 116', 'MERCADO LIVRE', 'AMAZON SERVICOS', 'RESTAURANTE SABOR', 'KALUNGA PAPELARIA', 'LOCALIZA RENT A CAR'];
    const partes = [0.31, 0.22, 0.17, 0.13, 0.1];
    const itens = partes.map((p, i) => ({ data: mesAntes + '-' + String(5 + i * 4).padStart(2, '0'), descricao: lojas[i], valor: Math.round(total * p) / 100, portador: i % 2 ? 'ANA SOUZA (4103)' : 'JOAO LIMA (8821)' }));
    const resto = Math.round(total - itens.reduce((s, x) => s + Math.round(x.valor * 100), 0)) / 100;
    itens.push({ data: mesAntes + '-28', descricao: lojas[5], valor: resto, portador: 'JOAO LIMA (8821)' });
    c.adicionarLida({ contaCartao: '7563144207668', cliente: vm.empresa.nome, vencimento: venc, total: total / 100, itens }, 'fatura-teste-' + venc.slice(0, 7) + '.pdf');
    setAgora(Date.now());
    setFase({ teste: true, arquivos: [new File([new Uint8Array()], 'fatura-teste.pdf')], inicio: Date.now(), etapa: 'lendo', envios: [], arquivados: 0, erro: '', pasta: '' });
  };

  return { c, importar, dadosDeTeste, andamento, fecharAndamento: () => setFase(null) };
}
