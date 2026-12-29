// ViewModel da Central de documentos como biblioteca (12/11/2026: "retrabalhe completamente a central de documentos"; a
// escolhida: "biblioteca com pastas"; 13/11/2026: "preciso de mais melhoras", "tudo isso"). As pastas em cartões no alto
// (Tudo, Guias, Folha e DP, Notas, Do escritório, Enviados por você) com a contagem; a busca e o mês; a lista por mês de
// referência; ver (a janela de visualização, com as setas para o anterior e o próximo) e baixar; marcar vários (ou o mês
// inteiro) e baixar num .zip. As regras (o que entra, a pasta, o mês, o filtro, os nomes do .zip) estão em
// dados/biblioteca.ts; aqui só o estado da tela e as ações. 16/11/2026 ("muita informação"): a linha de baixo enxuta
// (detalheCurto) e o selo da pasta só no "Tudo" (numa pasta escolhida o selo repetia a mesma pasta em toda linha).
import { formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { baixarArquivo } from '../dados/baixar';
import { bibliotecaDoCliente, contagemDasPastas, daTela, detalheCurto, filtrarBiblioteca, juntarIguais, nomeDoZip, PASTAS_DA_BIBLIOTECA, porMesDaBiblioteca, porPastaDaBiblioteca, type ItemDaBiblioteca, type PastaDaBiblioteca } from '../dados/biblioteca';
import { assuntoDaGuia, empresaDaMensagem, mensagemParaSona, assuntoDoDocumento } from '../dados/regras';
import { repoAreaCliente } from '../dados/repo';
import { useBaixarVarios } from './useBaixarVarios';
import { usePixDaGuia } from './usePixDaGuia';
import { useVisualizar } from './useVisualizar';
import type { DaCasca, PedidoDaTela } from './useAreaCliente';

const PASTA = new Map(PASTAS_DA_BIBLIOTECA.map(p => [p.id, p]));

/** a linha de baixo na Central: sem o valor (tem a coluna dele) e sem o que o bloco já diz (a área da nota e da declaração, o "Enviado por e-mail") */
const linhaDeBaixo = (i: ItemDaBiblioteca) => (i.origem.tipo === 'escritorio' && (i.pasta === 'notas' || i.pasta === 'declaracoes') ? '' : detalheCurto(i).split(' · ').filter(s => !s.startsWith('R$') && s !== 'Enviado por e-mail').join(' · '));

/** `tela` (28/12/2026: "o que aparece em guias nao aparece em documentos"): os documentos, ou só as guias guardadas (Guias › Todas). */
export function useDocumentos({ token, area, todasAsGuias, hoje }: DaCasca, tela: 'documentos' | 'guias' = 'documentos') {
  const { toast } = useRetorno();
  // nenhuma = tudo; dá para juntar mais de uma (28/12/2026)
  const [pastas, setPastas] = useState<readonly PastaDaBiblioteca[]>([]);
  // a busca geral abre esta tela com a busca já preenchida (13/11/2026)
  const { state } = useLocation();
  const [busca, setBusca] = useState(() => ((state ?? {}) as PedidoDaTela).busca ?? '');
  const [mes, setMes] = useState('');
  const [baixando, setBaixando] = useState('');
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  // os grupos de documentos iguais que a pessoa abriu
  const [gruposAbertos, setGruposAbertos] = useState<ReadonlySet<string>>(new Set());
  // o mês e a categoria abrem e fecham (29/12/2026: "coloca em dropdown"); aqui só o que a pessoa mudou
  const [mexidos, setMexidos] = useState<Readonly<Record<string, boolean>>>({});
  const vista = useVisualizar();
  // Enviados (o que o cliente mandou) ou Recebidos (o que o escritório mandou) (29/12/2026: "separe em outro menu superior")
  const [ladoEscolhido, setLado] = useState<'recebidos' | 'enviados' | null>(null);

  const tudo = daTela(bibliotecaDoCliente({
    guias: todasAsGuias ?? area.guias, documentosDp: area.documentosDp, danfes: area.danfes,
    documentos: area.secoes.documentos ? area.documentos : [], envios: area.envios, pagas: tela === 'guias' ? area.pagas : [],
  }), tela);
  const doLado = (l: 'recebidos' | 'enviados') => tudo.filter(i => (i.pasta === 'enviados') === (l === 'enviados'));
  // começa em Enviados (o primeiro do menu); quem chega pela busca geral procurando o que recebeu cai em Recebidos
  const lado = ladoEscolhido ?? (busca && !filtrarBiblioteca(doLado('enviados'), { pastas, mes, busca }).length && filtrarBiblioteca(doLado('recebidos'), { pastas, mes, busca }).length
    // quem ainda não enviou nada abre no que o escritório mandou, e não numa lista vazia
    || !doLado('enviados').length && doLado('recebidos').length ? 'recebidos' : 'enviados');
  const itens = tela === 'documentos' ? doLado(lado) : tudo;
  const n = contagemDasPastas(itens);
  const filtrados = filtrarBiblioteca(itens, { pastas, mes, busca });

  /** o arquivo do item, pelo repositório da origem (a guia, o documento do DP, a DANFE, o do escritório) */
  function pegar(i: ItemDaBiblioteca): Promise<{ nome: string; arquivo: Blob } | { erro: string } | null> {
    switch (i.origem.tipo) {
      case 'guia': return repoAreaCliente.baixarGuia(token, i.origem.id);
      case 'dp': return repoAreaCliente.baixarDocumentoDp(token, i.origem.id);
      case 'danfe': return repoAreaCliente.pedirDanfe(token, i.origem.chave ?? '');
      case 'escritorio': return repoAreaCliente.baixarDocumento(token, i.origem.id);
      case 'envio': return repoAreaCliente.baixarEnviado(token, i.origem.id);
    }
  }
  async function baixar(i: ItemDaBiblioteca): Promise<boolean> {
    setBaixando(i.chave);
    try {
      const r = await pegar(i);
      if (!r) toast('Não achamos este arquivo agora. Fale com o escritório.');
      else if ('erro' in r) toast(r.erro);
      else { baixarArquivo(r.nome, r.arquivo); return true; }
      return false;
    } finally { setBaixando(''); }
  }

  // a ordem da lista na tela: as setas da janela de visualização andam por ela (só os que abrem)
  const grupos = porMesDaBiblioteca(filtrados).map(g => ({ ...g, blocos: porPastaDaBiblioteca(g.itens).map(b => {
    const partes = juntarIguais(b.itens);
    return { ...b, partes, itens: partes.flatMap(p => ('itens' in p ? p.itens : [p])) };
  }) }));
  const naOrdem = grupos.flatMap(g => g.blocos.flatMap(b => b.itens)).filter(i => i.abre);
  const porChave = new Map(naOrdem.map(i => [i.chave, i]));
  const setas = vista.setas(naOrdem.map(i => i.chave), chave => pegar(porChave.get(chave)!));
  const naJanela = porChave.get(vista.aberto?.id ?? '')?.origem;
  const pix = usePixDaGuia({ token, hoje, aberta: naJanela?.tipo === 'guia' ? area.guias.find(g => g.id === naJanela.id) : undefined, arquivo: vista.aberto?.arquivo });
  /** a conversa com a Sona sobre o que está aberto (28/12/2026) */
  const itemNaJanela = porChave.get(vista.aberto?.id ?? '');
  const guiaDaJanela = naJanela?.tipo === 'guia' ? area.guias.find(g => g.id === naJanela.id) : undefined;
  const doRh = naJanela?.tipo === 'dp' || (naJanela?.tipo === 'escritorio' && area.documentos.find(d => d.id === naJanela.id)?.area === 'dp');
  const mensagemDaAberta = guiaDaJanela ? mensagemParaSona(assuntoDaGuia(guiaDaJanela), empresaDaMensagem(area.resumo?.empresas, guiaDaJanela.id))
    : itemNaJanela ? mensagemParaSona(assuntoDoDocumento({ nome: itemNaJanela.nome, doRh, mes: itemNaJanela.mes }), empresaDaMensagem(area.resumo?.empresas)) : '';
  const marcadosNaTela = naOrdem.filter(i => marcados.has(i.chave));
  const zip = useBaixarVarios();
  const baixarVarios = async (lista: readonly ItemDaBiblioteca[], mes?: string, oQue?: string) => {
    if (await zip.baixarVarios(lista.filter(i => i.abre), pegar, nomeDoZip(area.resumo?.empresas?.[0]?.nome ?? '', mes, oQue ?? (tela === 'guias' ? 'Guias' : undefined)))) setMarcados(new Set());
  };

  const linhaDe = (i: ItemDaBiblioteca) => ({ ...i, linha: linhaDeBaixo(i) + (i.origem.tipo === 'envio' && !i.recusado && !i.detalhe.includes('aprovado pelo') ? ' · recebido' : ''), valorNaTela: i.valor ? formatos.reais(i.valor) : '', quando: i.data ? i.data.slice(8, 10) + '/' + i.data.slice(5, 7) + '/' + i.data.slice(0, 4) : '', marcado: marcados.has(i.chave) });
  const trocar = (s: ReadonlySet<string>, chave: string) => { const n2 = new Set(s); if (n2.has(chave)) n2.delete(chave); else n2.add(chave); return n2; };
  const abre = tela === 'documentos';
  /** de começo, só o mês mais novo e a primeira categoria dele; com a busca, tudo aberto (senão o achado ficaria escondido) */
  const dobra = (chave: string, deComeco: boolean) => {
    const aberto = !abre || !!busca.trim() || (mexidos[chave] ?? deComeco);
    return { aberto, abrir: () => setMexidos(m => ({ ...m, [chave]: !aberto })) };
  };
  const meses = [...new Set(itens.map(i => i.mes))];
  return {
    mensagemDaAberta, guiaAberta: !!guiaDaJanela,
    total: itens.length,
    lado, mudarLado: (l: 'recebidos' | 'enviados') => { setLado(l); setMes(''); setMarcados(new Set()); setMexidos({}); },
    // só as pastas com algum documento (28/12/2026)
    pastas: [{ id: '' as const, rotulo: 'Tudo', icone: 'pastaAberta' as const, tom: 'neutro' as const, n: n.tudo },
      ...PASTAS_DA_BIBLIOTECA.filter(p => n[p.id] > 0 || pastas.includes(p.id)).map(p => ({ id: p.id, rotulo: p.curto ?? p.rotulo, icone: p.icone, tom: p.tom, n: n[p.id] }))]
      .map(p => ({ ...p, ativa: p.id === '' ? !pastas.length : pastas.includes(p.id) })),
    escolherPasta: (p: PastaDaBiblioteca | '') => setPastas(a => (p === '' ? [] : a.includes(p) ? a.filter(x => x !== p) : [...a, p])),
    busca, mudarBusca: setBusca, mes, mudarMes: setMes,
    /** no "Tudo", cada mês em blocos por pasta, com o nome dela ao lado (28/12/2026); com uma pasta só, apenas a lista */
    comPasta: tela === 'documentos' && lado === 'recebidos' && pastas.length !== 1,
    meses: meses.map(m => ({ valor: m, rotulo: formatos.capital(formatos.rot(m).toLowerCase()) })),
    /** o mês e a categoria abrem ao tocar (as guias, não: a lista fica sempre à vista) */
    abre,
    grupos: grupos.map((g, k) => ({
      mes: g.mes, ...dobra(g.mes, k === 0), n: g.itens.length, novo: g.itens.some(i => i.novo), titulo: formatos.capital(formatos.rot(g.mes).toLowerCase()),
      // o mês inteiro num .zip (os que abrem)
      abrem: g.itens.filter(i => i.abre).length,
      baixarMes: () => { void baixarVarios(g.itens, g.mes); },
      blocos: g.blocos.map((b, j) => ({
        ...dobra(g.mes + '|' + b.pasta, k === 0 && j === 0), n: b.itens.length, novo: b.itens.some(i => i.novo),
        pasta: b.pasta, rotulo: PASTA.get(b.pasta)?.rotulo ?? '', tom: PASTA.get(b.pasta)?.tom ?? 'neutro', icone: PASTA.get(b.pasta)?.icone ?? ('arquivo' as const),
        // a categoria do mês num .zip (28/12/2026: "opcao de baixar a categoria")
        abrem: b.itens.filter(i => i.abre).length,
        baixarBloco: () => { void baixarVarios(b.itens, g.mes, PASTA.get(b.pasta)?.rotulo); },
        // os iguais numa linha só, que abre ao tocar; com a busca, já abertos (senão o achado ficaria escondido)
        partes: b.partes.map(p => {
          if (!('itens' in p)) return { grupo: null, itens: [linhaDe(p)] };
          const todos = p.itens.every(i => marcados.has(i.chave)), aberto = !!busca.trim() || gruposAbertos.has(p.chave);
          return {
            grupo: {
              chave: p.chave, nome: p.nome, n: p.itens.length, chaves: p.itens.map(i => i.chave), formato: p.itens[0].formato, novo: p.itens.some(i => i.novo), aberto, marcado: todos,
              abrir: () => setGruposAbertos(s => trocar(s, p.chave)),
              marcar: () => setMarcados(m => { const n2 = new Set(m); for (const i of p.itens) if (todos) n2.delete(i.chave); else n2.add(i.chave); return n2; }),
              baixar: () => { void baixarVarios(p.itens, g.mes, p.nome); },
            },
            itens: aberto ? p.itens.map(linhaDe) : [],
          };
        }),
      })),
    })),
    // marcar vários e baixar num .zip
    marcar: (chave: string) => setMarcados(m => trocar(m, chave)),
    /** arrastando o mouse (Laco): fica marcado o que o quadro pegou */
    marcados, marcarSo: setMarcados as (chaves: ReadonlySet<string>) => void,
    marcadosN: marcadosNaTela.length,
    desmarcar: () => setMarcados(new Set()),
    baixarMarcados: () => { void baixarVarios(marcadosNaTela); },
    juntando: zip.juntando,
    /** no celular, cada arquivo separado (sem .zip) */
    separados: zip.separados,
    // as setas da janela de visualização
    ...setas,
    copiarPixDaAberta: pix.copiarDaAberta,
    limpar: () => { setPastas([]); setMes(''); setBusca(''); },
    vista, baixando,
    ver: (i: ItemDaBiblioteca) => vista.ver(i.chave, () => pegar(i)),
    baixar,
  };
}
