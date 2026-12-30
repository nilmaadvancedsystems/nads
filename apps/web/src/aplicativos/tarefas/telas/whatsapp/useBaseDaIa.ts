// A base de conhecimento da IA (21/12/2026): ler e gravar config/whatsappSaber pela tela (o admin grava; a regra de config).
import { robos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { useOperador } from '../../casca/operador';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useBaseDaIa() {
  const repo = conversasDoWhatsapp();
  const operador = useOperador().operador;
  const { modal, toast } = useRetorno();
  const [itens, setItens] = useState<robos.ItemDoSaber[] | null>(null);
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const [leitura, setLeitura] = useState(0);
  useEffect(() => {
    let vivo = true;
    repo.saber().then(l => { if (vivo) setItens(l); }).catch(e => { if (vivo) setErro('Não li a base: ' + mensagem(e)); }); // itens fica null: salvar por cima do que não foi lido apagava a base
    return () => { vivo = false; };
  }, [repo, leitura]);
  async function gravar(novos: robos.ItemDoSaber[], aviso: string): Promise<boolean> {
    if (!itens) return false;
    setGravando(true);
    setErro('');
    try { await repo.gravarSaber(novos, operador?.nome || ''); setItens(novos); toast(aviso); return true; }
    catch (e) { setErro('Não salvei: ' + mensagem(e)); return false; }
    finally { setGravando(false); }
  }
  const marca = () => ({ por: operador?.nome || '', em: new Date().toISOString() });
  const lista = itens || [];
  return {
    itens, erro, setErro, gravando,
    /** a leitura falhou: tenta outra vez */
    lerDeNovo: () => { setErro(''); setLeitura(n => n + 1); },
    /** o admin grava e aprova (a regra de config só deixa o admin gravar) */
    podeMexer: !!operador?.admin,
    marca,
    /** o novo vai em cima; o alterado volta a ser rascunho (alguém aprova de novo) */
    guardar: (d: robos.ItemDoSaber): Promise<boolean> => {
      const antes = lista.find(i => i.id === d.id);
      const mudou = !antes || antes.pergunta !== d.pergunta.trim() || antes.resposta !== d.resposta.trim() || antes.setor !== d.setor;
      const item = { ...d, pergunta: d.pergunta.trim(), resposta: d.resposta.trim(), ...(mudou ? { ...marca(), aprovado: false } : {}) };
      return gravar(antes ? lista.map(i => (i.id === d.id ? item : i)) : [item, ...lista], !antes ? 'Item salvo como rascunho.' : mudou ? 'Item alterado: volta a ser rascunho até aprovar.' : 'Item salvo.');
    },
    aprovar: (i: robos.ItemDoSaber) => { void gravar(lista.map(x => (x.id === i.id ? { ...x, aprovado: !x.aprovado, ...marca() } : x)), i.aprovado ? 'Voltou a rascunho: a IA não usa mais.' : 'Aprovado: a IA já pode usar.'); },
    /** 21/12/2026 ("vai dar um trabalhão aprovar isso"): aprova de uma vez os rascunhos da lista (a busca filtra, ex. "fiscal") */
    aprovarVarios: async (varios: readonly robos.ItemDoSaber[]) => {
      const ids = new Set(varios.filter(i => !i.aprovado).map(i => i.id));
      if (!ids.size) return;
      const sim = await modal({ icone: 'check', titulo: 'Aprovar ' + ids.size + (ids.size === 1 ? ' item?' : ' itens?'), texto: 'A IA passa a usar esses itens para responder aos clientes. Leia antes: o que estiver errado, edite ou exclua.', botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Aprovar', valor: true, variante: 'btn-primary' }] });
      if (sim) await gravar(lista.map(x => (ids.has(x.id) ? { ...x, aprovado: true, ...marca() } : x)), ids.size + (ids.size === 1 ? ' item aprovado.' : ' itens aprovados.'));
    },
    apagar: async (i: robos.ItemDoSaber) => {
      const sim = await modal({ icone: 'lixeira', titulo: 'Excluir este item?', texto: 'A IA deixa de usar: "' + i.pergunta.slice(0, 80) + '".', botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Excluir', valor: true, variante: 'btn-danger' }] });
      if (sim) await gravar(lista.filter(x => x.id !== i.id), 'Item excluído.');
    },
  };
}
