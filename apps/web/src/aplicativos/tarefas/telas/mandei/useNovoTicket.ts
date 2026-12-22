// ViewModel do Novo ticket (11/11/2026, no padrão do Karbon, do Canopy e do G-Click da Omie): o ticket avulso que a equipe
// manda da Central, a partir de um modelo (os extratos do mês, o faturamento, a admissão ou uma pergunta livre). A
// empresa vem do Cadastro (o e-mail e o WhatsApp dela; sem eles, os do Entregas); os itens do modelo dá para mudar,
// tirar e somar. A regra (o texto do mês, o que impede de mandar) está no @nads/core (mandei.avulsoDoModelo).
import { formatos, mandei as m } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOperador } from '../../casca/operador';
import { criarTicket } from '../../dados/mandei';
import { useContatoDoEntregas, useTodosOsCadastros } from '../../dados/repo';

/**
 * A busca da empresa (11/11/2026: "pesquisa ruim"): pelo código (o que começa com o número digitado vem primeiro) ou pelo
 * nome, sem acento e sem maiúscula, com cada palavra digitada em qualquer parte do nome; até 40.
 */
function buscarEmpresas<T extends { codigo: number | null; nome: string }>(lista: readonly T[], busca: string): T[] {
  const q = formatos.normalizarTexto(busca).trim();
  if (!q) return lista.slice(0, 40);
  const palavras = q.split(/\s+/);
  const peso = (e: T) => {
    const cod = String(e.codigo ?? '');
    const nome = formatos.normalizarTexto(e.nome);
    if (cod === q) return 0;
    if (/^\d+$/.test(q) && cod.startsWith(q)) return 1;
    if (nome.startsWith(q)) return 2;
    return palavras.every(p => nome.includes(p) || cod.includes(p)) ? 3 : -1;
  };
  return lista.map(e => ({ e, p: peso(e) })).filter(x => x.p >= 0).sort((a, b) => a.p - b.p).slice(0, 40).map(x => x.e);
}

/** o mês passado, 'aaaa-mm' (o pedido do mês quase sempre é do mês que fechou) */
function mesPassado(hoje = new Date()): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

export function useNovoTicket(aoCriar: (id: string) => void) {
  const op = useOperador().operador;
  const { aviso } = useRetorno();
  const cadastros = useTodosOsCadastros();
  const empresas = useMemo(() => [...cadastros.porId.values()].sort((a, b) => a.nome.localeCompare(b.nome)), [cadastros]);
  const [nome, setNome] = useState('');
  const [busca, setBusca] = useState('');
  const empresa = empresas.find(e => e.nome === nome) || null;
  const doEntregas = useContatoDoEntregas(empresa?.codigo ?? null);
  const [modeloId, setModeloId] = useState(m.MODELOS_DE_TICKET[0].id);
  const modelo = m.MODELOS_DE_TICKET.find(x => x.id === modeloId) || m.MODELOS_DE_TICKET[0];
  const [competencia, setCompetencia] = useState(mesPassado);
  const [para, setPara] = useState({ email: '', whatsapp: '' });
  const [mandando, setMandando] = useState(false);
  const base = () => ({ empresa: { nome: empresa?.nome || '', codigo: empresa?.codigo ?? null }, para: { nome: '', ...para }, criadoPor: { nome: op?.nome || '' }, competencia });
  const [avulso, setAvulso] = useState<m.TicketAvulso>(() => m.avulsoDoModelo(modelo, base()));

  // a empresa escolhida traz o contato dela (o do Cadastro; sem ele, o do Entregas)
  useEffect(() => {
    setPara({ email: empresa?.contato?.email || doEntregas?.email || '', whatsapp: empresa?.contato?.whatsapp || doEntregas?.whatsapp || '' });
  }, [empresa?.nome, empresa?.contato?.email, empresa?.contato?.whatsapp, doEntregas?.email, doEntregas?.whatsapp]);
  // trocou o modelo: o assunto, a mensagem e os itens recomeçam do modelo novo. Trocou só o mês: o que a pessoa digitou
  // fica; o texto igual ao do modelo passa a ser o do mês novo, e no texto editado o mês antigo (MM/AAAA) vira o novo
  const aplicado = useRef({ modelo, competencia });
  useEffect(() => {
    const antes = aplicado.current;
    if (antes.modelo === modelo && (antes.competencia === competencia || !competencia)) return;
    aplicado.current = { modelo, competencia };
    setAvulso(a => {
      const novo = m.avulsoDoModelo(modelo, { ...a, competencia });
      if (antes.modelo !== modelo) return novo;
      const velho = m.avulsoDoModelo(modelo, { ...a, competencia: antes.competencia });
      const br = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
      const comOMes = (texto: string, doVelho: string, doNovo: string) => (texto === doVelho ? doNovo : antes.competencia ? texto.split(br(antes.competencia)).join(br(competencia)) : texto);
      return { ...a, modelo, competencia, assunto: comOMes(a.assunto, velho.assunto, novo.assunto), mensagem: comOMes(a.mensagem, velho.mensagem, novo.mensagem) };
    });
  }, [modelo, competencia]);

  const completo: m.TicketAvulso = { ...avulso, ...base(), assunto: avulso.assunto, mensagem: avulso.mensagem, itens: avulso.itens };
  const erro = m.erroDoAvulso(completo);
  const mudarItem = (n: number, f: (i: m.ItemDoModelo) => m.ItemDoModelo) => setAvulso(a => ({ ...a, itens: a.itens.map((x, k) => (k === n ? f(x) : x)) }));

  return {
    /** a empresa escolhida, como aparece no botão ('' = nenhuma) */
    empresa: empresa ? (empresa.codigo != null ? empresa.codigo + ' · ' : '') + empresa.nome : '',
    busca, setBusca,
    achadas: buscarEmpresas(empresas, busca).map(e => ({ nome: e.nome, codigo: e.codigo != null ? String(e.codigo) : '' })),
    escolherEmpresa: (n: string) => { setNome(n); setBusca(''); },
    modelos: m.MODELOS_DE_TICKET.map(x => ({ id: x.id, nome: x.nome, descricao: x.descricao })),
    modeloId, setModeloId,
    mensal: modelo.mensal,
    competencia, setCompetencia,
    email: para.email, whatsapp: para.whatsapp,
    setEmail: (email: string) => setPara(p => ({ ...p, email })),
    assunto: avulso.assunto, setAssunto: (assunto: string) => setAvulso(a => ({ ...a, assunto })),
    mensagem: avulso.mensagem, setMensagem: (mensagem: string) => setAvulso(a => ({ ...a, mensagem })),
    itens: avulso.itens.map((i, n) => ({ n, titulo: i.titulo, detalhe: i.detalhe || '', tipo: i.tipo })),
    tipos: (Object.keys(m.ROTULO_DO_TIPO_DO_ITEM) as m.TipoDoItemDoModelo[]).map(t => ({ valor: t, rotulo: m.ROTULO_DO_TIPO_DO_ITEM[t] })),
    mudarTitulo: (n: number, titulo: string) => mudarItem(n, i => ({ ...i, titulo })),
    mudarDetalhe: (n: number, detalhe: string) => mudarItem(n, i => ({ ...i, detalhe })),
    mudarTipo: (n: number, tipo: m.TipoDoItemDoModelo) => mudarItem(n, i => ({ ...i, tipo })),
    tirarItem: (n: number) => setAvulso(a => ({ ...a, itens: a.itens.filter((_, k) => k !== n) })),
    somarItem: () => setAvulso(a => ({ ...a, itens: [...a.itens, { titulo: '', tipo: 'documento' }] })),
    erro, mandando,
    mandar: async () => {
      if (erro || mandando) return;
      setMandando(true);
      try {
        const t = await criarTicket(m.dadosDoAvulso(completo));
        aviso({ tom: 'ok', titulo: 'Ticket ' + m.rotuloDoNumero(t.numero) + ' enviado', texto: [t.para.email, t.para.whatsapp && 'WhatsApp ' + t.para.whatsapp].filter(Boolean).join(' e ') });
        aoCriar(t.id);
      } catch (e) {
        aviso({ tom: 'erro', titulo: 'O ticket não foi enviado', texto: e instanceof Error ? e.message : String(e) });
      } finally { setMandando(false); }
    },
  };
}
