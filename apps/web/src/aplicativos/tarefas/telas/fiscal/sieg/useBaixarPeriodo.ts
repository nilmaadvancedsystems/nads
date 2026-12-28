// O Baixar do SIEG por período (11/12/2026: "quando a pessoa clica em período do download, não disponibiliza"): pede ao robô os
// XMLs de cada mês que o período toca (ele baixa mês a mês), acompanha os pedidos e, com todos prontos, baixa um .zip só, com
// as notas das datas escolhidas (dados/siegZip.ts zipDoPeriodo).
import { tarefas as t } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useSieg } from '../../../dados/repo';
import type { PedidoSieg } from '../../../dados/sieg';
import { FORMATOS_DO_SIEG, nomeDoZip, noPeriodo, rotuloDoBotao, zipDoPeriodo, zipSoTomados, type FormatoDoSieg, type NotasDoZip } from '../../../dados/siegZip';
import { CHAVE_FORMATO, formatoGuardado, useNotasDoZip } from '../../executor/useSiegDaEtapa';
import { avisoDasFalhas, comPdfs } from './pdfsDoZip';

interface Pedido { inicio: string; fim: string; formato: FormatoDoSieg; notas?: NotasDoZip; em: string; meses: { mes: string; id: string }[] }

// o pedido em andamento fica nesta aba do navegador: recarregar a página não perde o download (por 1 hora)
const chaveDo = (codigo: string) => 'nads-sieg-periodo-' + codigo;
function pedidoGuardado(codigo: string): Pedido | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(chaveDo(codigo)) || 'null') as Pedido | null;
    return p && Date.now() - Date.parse(p.em) < 60 * 60 * 1000 ? p : null;
  } catch { return null; }
}
function guardarPedido(codigo: string, p: Pedido | null) {
  try { if (p) sessionStorage.setItem(chaveDo(codigo), JSON.stringify(p)); else sessionStorage.removeItem(chaveDo(codigo)); } catch { /* sem storage: vale só nesta tela */ }
}

/** A situação do mês: o .zip chegou, o mês não tem nota, deu erro ou ainda está vindo. */
function situacaoDoMes(p: PedidoSieg | null): { estado: 'pronto' | 'vazio' | 'erro' | 'vindo'; pct: number; texto: string } {
  if (p?.zip) return { estado: 'pronto', pct: 100, texto: 'pronto' };
  if (p?.status === 'erro') return { estado: 'erro', pct: 100, texto: p.erro || 'o robô não conseguiu' };
  if (p?.status === 'concluido') {
    return p.numeros?.xmls || p.resultado?.arquivos ? { estado: 'erro', pct: 100, texto: 'o arquivo não veio, baixe de novo' } : { estado: 'vazio', pct: 100, texto: 'sem notas' };
  }
  return { estado: 'vindo', pct: p?.pct || 0, texto: !p || p.status === 'pendente' ? 'na fila do robô' : p.andamento || 'baixando' };
}

export function useBaixarPeriodo(codigo: string, meses: string[], inicio: string, fim: string, documento: string) {
  const repo = useSieg();
  const { toast } = useRetorno();
  const [pedido, setPedido] = useState<Pedido | null>(() => pedidoGuardado(codigo));
  const [pedindo, setPedindo] = useState(false);
  const [juntando, setJuntando] = useState(false);
  /** quantos PDFs a tela já fez ('' = não está fazendo) */
  const [fazendoPdfs, setFazendoPdfs] = useState('');
  const [formato, setFormato] = useState<FormatoDoSieg>(formatoGuardado);
  const doZip = useNotasDoZip(documento);
  const baixado = useRef('');

  const linhas = (pedido?.meses || []).map(m => {
    const p = repo.pedido(codigo, m.mes, 'xmls');
    // o pedido deste clique (ou um mais novo, com que o robô junta); o de antes não vale
    const vale = p && pedido && (p.id === m.id || p.em > pedido.em) ? p : null;
    // outra pessoa pediu este mês só com os tomados: o .zip do mês todo foi trocado pelo dela
    const faltaNota = vale?.notas === 'tomados' && pedido?.notas !== 'tomados';
    return { mes: m.mes, rotulo: t.rotuloCompetencia(m.mes), pedido: vale, ...(faltaNota ? { estado: 'erro' as const, pct: 100, texto: 'entrou um pedido só dos tomados no lugar, baixe de novo' } : situacaoDoMes(vale)) };
  });
  const terminou = linhas.length > 0 && linhas.every(l => l.estado !== 'vindo');
  const comErro = linhas.some(l => l.estado === 'erro');
  const comZip = linhas.filter(l => l.estado === 'pronto');

  async function baixarZip() {
    if (!pedido || juntando) return;
    const soTomados = pedido.notas === 'tomados';
    if (soTomados && !documento) { toast('Ainda não sei o CNPJ ou CPF desta empresa para separar os tomados. Tente de novo.'); return; }
    if (!comZip.length) { toast('O SIEG não tem notas de ' + pedido.inicio + ' a ' + pedido.fim + '.'); return; }
    setJuntando(true);
    try {
      const zips = await Promise.all(comZip.map(async l => { const z = await repo.baixarZip(l.pedido!.zip!); return soTomados ? zipSoTomados(z, documento) : z; }));
      const de = t.sieg.dataIsoDoSieg(pedido.inicio)!, ate = t.sieg.dataIsoDoSieg(pedido.fim)!;
      if (pedido.formato !== 'xml') {
        let falhas = 0;
        for (const [i, z] of zips.entries()) {
          const c = await comPdfs(z, (x, n) => setFazendoPdfs('Fazendo os PDFs de ' + comZip[i].rotulo + ' (' + x + ' de ' + n + ')'), xml => noPeriodo(xml, de, ate));
          zips[i] = c.bytes;
          falhas += c.falhas;
        }
        if (falhas) toast(avisoDasFalhas(falhas));
      }
      const r = await zipDoPeriodo(zips, de, ate, pedido.formato, documento);
      if (!r.arquivos) { toast(soTomados ? 'Nenhum ' + (pedido.formato === 'pdf' ? 'PDF de serviço' : 'serviço nem CT-e') + ' tomado de ' + pedido.inicio + ' a ' + pedido.fim + '.' : pedido.formato === 'pdf' ? 'Nenhum PDF de ' + pedido.inicio + ' a ' + pedido.fim + '.' : 'Nenhuma nota de ' + pedido.inicio + ' a ' + pedido.fim + '.'); return; }
      const datas = pedido.inicio.replaceAll('/', '-') + ' a ' + pedido.fim.replaceAll('/', '-');
      const nome = comZip[0].pedido!.zip!.nome.replace(/^SIEG \d{4}-\d{2}/, 'SIEG ' + datas);
      baixarBytes(r.bytes, nomeDoZip(nome, pedido.formato, soTomados ? 'tomados' : 'tudo'), 'application/zip');
      toast('Baixado: ' + r.arquivos + (r.arquivos === 1 ? ' arquivo' : ' arquivos') + ' de ' + pedido.inicio + ' a ' + pedido.fim + '.');
    } catch (err) { toast('Não consegui baixar o .zip: ' + (err instanceof Error ? err.message : String(err))); }
    finally { setJuntando(false); setFazendoPdfs(''); }
  }

  // tudo pronto e sem erro: baixa sozinho, uma vez por pedido (com erro, a pessoa decide)
  // só os tomados: espera o documento da empresa chegar (a página recarregada no meio)
  const daVez = pedido && terminou && !comErro && (pedido.notas !== 'tomados' || documento) ? pedido.em : '';
  useEffect(() => {
    if (!daVez || baixado.current === daVez) return;
    baixado.current = daVez;
    guardarPedido(codigo, null);
    void baixarZip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daVez]);

  return {
    formato, formatos: FORMATOS_DO_SIEG, rotuloDoBotao: rotuloDoBotao(formato),
    escolherFormato(f: FormatoDoSieg) { setFormato(f); try { localStorage.setItem(CHAVE_FORMATO, f); } catch { /* sem storage: vale só agora */ } },
    /** todas as notas ou só os tomados */
    doZip,
    trabalhando: pedindo || juntando || (linhas.length > 0 && !terminou),
    fazendoPdfs,
    linhas,
    pct: linhas.length ? Math.round(linhas.reduce((s, l) => s + l.pct, 0) / linhas.length) : 0,
    terminou, comErro,
    datas: pedido ? pedido.inicio + ' a ' + pedido.fim : '',
    podeBaixarZip: terminou && comZip.length > 0,
    baixarZip,
    async pedir() {
      if (pedindo || (linhas.length > 0 && !terminou)) return;
      setPedindo(true);
      const em = new Date().toISOString();
      const feitos: Pedido['meses'] = [];
      try {
        for (const mes of meses) feitos.push({ mes, id: await repo.pedirXmls(codigo, mes, doZip.notas) });
        const novo = { inicio, fim, formato, notas: doZip.notas, em, meses: feitos };
        guardarPedido(codigo, novo);
        setPedido(novo);
      } catch (err) { toast('Não consegui pedir ao SIEG: ' + (err instanceof Error ? err.message : String(err))); }
      finally { setPedindo(false); }
    },
  };
}
