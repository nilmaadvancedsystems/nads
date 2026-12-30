// O arquivo que o cliente mandou, aberto na Área do Cliente por setor (30/12/2026): a prévia (o robô traz do Drive), o Aprovar
// e o Recusar com o motivo. O que volta para o cliente: "Aprovado pelo escritório" no arquivo, ou o motivo da recusa e o
// "Falta enviar" de novo. Nos dados de teste não há arquivo de verdade para abrir: fica só a decisão.
import { areaCliente as ac } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import type { RecebidoDoCliente } from '../../../dados/areaCliente';
import { baixarArquivo } from '../../../../cliente/dados/baixar';
import { dataEHora, mensagemDoErro } from '../base/comum';
import { usePreviaDoRecebido } from '../documentos/usePreviaDoRecebido';
import type { FonteDoSetor } from './fonte';

export function useArquivoAberto(fonte: FonteDoSetor, banco: (codigo: number, id: string) => string) {
  const { toast } = useRetorno();
  const previa = usePreviaDoRecebido();
  const [id, setId] = useState<string | null>(null);
  /** os vizinhos na lista de onde o arquivo foi aberto (as setas da janela) */
  const [vizinhos, setVizinhos] = useState<readonly string[]>([]);
  const [aprovando, setAprovando] = useState(false);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const aberto: RecebidoDoCliente | null = id ? fonte.recebidos.find(r => r.id === id) ?? null : null;

  /** o que é o arquivo: o do Enviar documentos diz o documento, o banco e o mês; os outros, o nome */
  function oQueE(r: RecebidoDoCliente) {
    const a = ac.arquivoDaRelacao(r.nome);
    return a ? { titulo: ac.tituloDoArquivoDaRelacao(a, a.banco ? banco(r.codigo, a.banco) || a.banco : ''), detalhe: ac.detalheDoArquivoDaRelacao(a) } : { titulo: r.nome, detalhe: r.guia };
  }
  /** a distribuição de lucro com os lançamentos à mão (ou "não teve"); null: abre o arquivo */
  function emDados(r: RecebidoDoCliente) {
    const d = ac.distribuicaoDoArquivo(r.nome, r.distribuicao);
    return d && (d.naoTeve || d.lancamentos.length) ? d : null;
  }
  function abrir(arquivo: string, lista: readonly string[] = vizinhos) {
    const r = fonte.recebidos.find(x => x.id === arquivo);
    if (!r) return;
    setId(arquivo); setVizinhos(lista); setRecusando(false);
    // a distribuição e a destinação já estão em dados: não há arquivo para buscar
    if (!fonte.teste && !emDados(r) && !r.destinos) previa.ver(r); else previa.fechar();
  }
  const i = id ? vizinhos.indexOf(id) : -1;

  return {
    aberto,
    oQueE,
    /** "9101 · PADARIA · Extrato do banco · 30/12/2026, 09:15" */
    sub: (r: RecebidoDoCliente) => [r.codigo, r.empresa, ...(emDados(r) || r.destinos ? [] : [ac.arquivoDaRelacao(r.nome) ? oQueE(r).detalhe : '', ac.TIPOS_DE_ENVIO.find(t => t.valor === r.tipo)?.rotulo ?? r.tipo]), r.guia, dataEHora(r.recebidoEm)].filter(Boolean).join(' · '),
    previa: fonte.teste ? null : previa.previa,
    teste: fonte.teste,
    distribuicao: aberto ? emDados(aberto) : null,
    destinos: aberto?.destinos ? { linhas: aberto.destinos, notas: aberto.notasDoMes ?? 0, prontas: aberto.notasDestinadas ?? 0 } : null,
    abrir,
    fechar() { setId(null); setRecusando(false); previa.fechar(); },
    anterior: i > 0 ? () => abrir(vizinhos[i - 1]) : undefined,
    proximo: i >= 0 && i < vizinhos.length - 1 ? () => abrir(vizinhos[i + 1]) : undefined,
    posicao: i >= 0 && vizinhos.length > 1 ? (i + 1) + ' de ' + vizinhos.length : undefined,
    baixar() { const p = previa.previa; if (p?.blob) baixarArquivo(p.nome, p.blob); },
    aprovando,
    async aprovar() {
      if (!aberto) return;
      setAprovando(true);
      try { await fonte.aprovar(aberto.id); toast('Aprovado. O cliente vê "Aprovado pelo escritório" no arquivo.'); }
      catch (e) { toast(mensagemDoErro(e, 'Não deu para aprovar agora.')); }
      finally { setAprovando(false); }
    },
    recusa: {
      aberta: recusando, motivo, erro, gravando, prontos: ac.MOTIVOS_DA_RECUSA,
      abrir: () => { setRecusando(true); setMotivo(''); setErro(''); },
      fechar: () => { if (!gravando) setRecusando(false); },
      setMotivo: (m: string) => { setMotivo(m); setErro(''); },
      async confirmar() {
        if (!aberto) return;
        const e = ac.erroDaRecusa(motivo);
        if (e) { setErro(e); return; }
        setGravando(true);
        try { await fonte.recusar(aberto.id, motivo); setRecusando(false); toast('Recusado. O cliente vê o motivo e o "Falta enviar" volta para ele.'); }
        catch (err) { setErro(mensagemDoErro(err, 'Não deu para recusar agora.')); }
        finally { setGravando(false); }
      },
    },
  };
}
