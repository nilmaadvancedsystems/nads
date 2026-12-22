// DP › Legislação (Vitor, 14/10/2026: "importa as legislações em uma aba no DP"): os textos de consulta que vieram do Toriba
// (core empresas/legislacaoDp.ts) e os cadastrados no nads (Vitor, 14/10/2026: "coloque o botão de cadastro de legislação";
// banco legislacaoDp/{id}: as novas e as do Toriba editadas, por cima do texto do core). A busca procura no assunto e no
// texto; clicar abre a janela do assunto, numa tela só (Vitor, 28/10/2026: o texto e o editar juntos, o lápis no alto e o ✓ e o ✕
// só enquanto edita); o DP e o admin cadastram, editam e excluem (Vitor, 04/11/2026: a lixeira ao lado do lápis; a excluída some
// da lista, a do Toriba também, e fica no banco marcada com quem e quando).
import { empresas } from '@nads/core';
import { useMemo, useState } from 'react';
import { useRetorno } from '@nads/ui';
import { useOperador } from '../../casca/operador';
import { useLegislacaoDp } from '../../dados/repo';

/** Uma legislação na tela: a do Toriba (id 'toriba-<n>', editada ou não) ou a cadastrada no nads. */
export interface LegislacaoNaTela {
  id: string;
  assunto: string;
  texto: string;
  observacoes: string;
  data: string;
  origem: 'Toriba' | 'nads';
  /** quem mexeu por último no nads (vazio = o texto do Toriba como veio) */
  atualizadoPor: string;
}

interface Rascunho { id: string | null; assunto: string; texto: string; observacoes: string }

/** sem acento e minúsculo, para a busca achar "ferias" em "Férias" */
const simples = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function useLegislacaoDoDp() {
  const repo = useLegislacaoDp();
  const { toast, modal } = useRetorno();
  const op = useOperador().operador;
  const podeEditar = !!op && (op.admin || op.departamento === 'dp');
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [salvando, setSalvando] = useState(false);
  const doBanco = repo.lista();

  const todas = useMemo<LegislacaoNaTela[]>(() => {
    const porId = new Map(doBanco.lista.map(l => [l.id, l]));
    const doToriba = empresas.LEGISLACAO_DP.filter(b => !porId.get('toriba-' + b.id)?.excluida).map(b => {
      const id = 'toriba-' + b.id;
      const m = porId.get(id);
      return { id, assunto: m?.assunto || b.assunto, texto: m?.texto || b.texto, observacoes: m ? m.observacoes : b.observacoes, data: b.data, origem: 'Toriba' as const, atualizadoPor: m?.atualizadoPor || '' };
    });
    const novas = doBanco.lista.filter(l => !l.id.startsWith('toriba-') && !l.excluida)
      .map(l => ({ id: l.id, assunto: l.assunto, texto: l.texto, observacoes: l.observacoes, data: l.data, origem: 'nads' as const, atualizadoPor: l.atualizadoPor }));
    return [...doToriba, ...novas].sort((a, b) => a.assunto.localeCompare(b.assunto, 'pt-BR'));
  }, [doBanco.lista]);

  const itens = useMemo(() => {
    const q = simples(busca.trim());
    if (!q) return todas;
    // o assunto primeiro, depois o que só tem a palavra no texto
    const noAssunto = todas.filter(l => simples(l.assunto).includes(q));
    const noTexto = todas.filter(l => !noAssunto.includes(l) && simples(l.texto + ' ' + l.observacoes).includes(q));
    return [...noAssunto, ...noTexto];
  }, [busca, todas]);

  const item = aberta == null ? null : todas.find(l => l.id === aberta) || null;
  const valido = !!rascunho && rascunho.assunto.trim().length > 0 && rascunho.texto.trim().length > 0;
  const mudou = !!rascunho && (rascunho.id
    ? !item || rascunho.assunto !== item.assunto || rascunho.texto !== item.texto || rascunho.observacoes !== item.observacoes
    : !!(rascunho.assunto.trim() || rascunho.texto.trim() || rascunho.observacoes.trim()));

  return {
    busca, setBusca, itens, total: todas.length, item, podeEditar,
    /** editando: o lápis foi clicado (ou é uma nova) */
    editando: !!rascunho,
    abrir(id: string) { setAberta(id); setRascunho(null); },
    /** o fundo, o Esc e o ✕ da janela: com texto não salvo, pergunta antes */
    async fechar() {
      if (salvando) return;
      if (mudou) {
        const ok = await modal<boolean>({
          icone: 'alert', titulo: 'Descartar as mudanças?', texto: 'O que você escreveu nesta legislação não foi salvo.',
          botoes: [{ rotulo: 'Continuar editando', valor: false, variante: 'btn-outline' }, { rotulo: 'Descartar', valor: true, variante: 'btn-primary' }],
        });
        if (!ok) return;
      }
      setAberta(null); setRascunho(null);
    },
    /** o botão "Nova legislação": a janela já editando */
    nova() { setAberta('nova'); setRascunho({ id: null, assunto: '', texto: '', observacoes: '' }); },
    /** o lápis: os campos no lugar do texto */
    editar() { if (item) setRascunho({ id: item.id, assunto: item.assunto, texto: item.texto, observacoes: item.observacoes }); },
    /** o ✕: a nova fecha; a editada volta ao texto */
    cancelar() { if (rascunho && !rascunho.id) setAberta(null); setRascunho(null); },
    rascunho, valido, salvando,
    mudar(campo: 'assunto' | 'texto' | 'observacoes', valor: string) { setRascunho(r => (r ? { ...r, [campo]: valor } : r)); },
    async salvar() {
      if (!rascunho || !valido || salvando) return;
      setSalvando(true);
      try {
        const id = await repo.salvar({ id: rascunho.id || undefined, assunto: rascunho.assunto.trim(), texto: rascunho.texto.trim(), observacoes: rascunho.observacoes.trim(), data: item?.data || undefined });
        toast(rascunho.id ? 'Legislação salva.' : 'Legislação cadastrada.');
        setAberta(id); setRascunho(null);
      } catch (e) {
        toast('Não deu para salvar: ' + (e instanceof Error ? e.message : String(e)));
      } finally { setSalvando(false); }
    },
    /** a lixeira: pergunta antes; a excluída some da lista (fica no banco, marcada) */
    async excluir() {
      const l = item;
      if (!l || salvando) return;
      const ok = await modal<boolean>({
        icone: 'alert', titulo: 'Excluir esta legislação?', texto: '"' + l.assunto + '" sai da lista do DP para todos.',
        botoes: [{ rotulo: 'Voltar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }],
      });
      if (!ok) return;
      setSalvando(true);
      try {
        await repo.excluir({ id: l.id, assunto: l.assunto, texto: l.texto, observacoes: l.observacoes, data: l.data || undefined });
        toast('Legislação excluída.');
        setAberta(null); setRascunho(null);
      } catch (e) {
        toast('Não deu para excluir: ' + (e instanceof Error ? e.message : String(e)));
      } finally { setSalvando(false); }
    },
    /** 'aaaa-mm-dd' → 'dd/mm/aaaa' */
    data: (iso: string) => (iso ? iso.split('-').reverse().join('/') : ''),  };
}
