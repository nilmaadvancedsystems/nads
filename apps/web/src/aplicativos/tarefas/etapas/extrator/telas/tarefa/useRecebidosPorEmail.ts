// ViewModel dos extratos que chegaram (Vitor, 08/10/2026: "quero que isso aconteça com o contábil, ele já jogue o extrato
// para o nads"; e "extratos prontos de manhã"): o robô do Gmail guarda o extrato do e-mail e o do Drive (a pasta do
// cliente, o mês atual e o anterior) na fila extratosRecebidos, no Entregas. Ao abrir a tarefa de extratos do cliente,
// cada um entra sozinho na linha do banco certo quando ela ainda não tem extrato no mês (sem pergunta: nada a sobrepor),
// com a janela do andamento. O que já veio do Drive antes sai da lista. Os outros (duas contas do mesmo banco sem o
// número, ou a linha que já tem extrato) ficam num aviso: a pessoa escolhe a linha e importa, ou ignora.
import { extrator as x } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { useDrive } from '../../dados/repo';
import type { useImportacao } from '../importacao/useImportacao';
import { chaveDoExtrato, esquecerPuxado, guardarPuxado } from '../../../puxados';
import { tempo, type AndamentoDeExtratos } from './AndamentoDosExtratos';

type Vm = ReturnType<typeof useImportacao>;

const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Lote { total: number; feitos: { texto: string; ok: boolean }[]; atual: string; inicio: number; pronto: boolean; aberto: boolean }

export function useRecebidosPorEmail(vm: Vm, codigo: number | null) {
  const { drive, acesso } = useDrive();
  const [lista, setLista] = useState<x.ExtratoRecebido[]>([]);
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});
  const [importando, setImportando] = useState<string | null>(null);
  const [lote, setLote] = useState<Lote | null>(null);
  const [agora] = useState(() => Date.now());
  const tentados = useRef(new Set<string>());
  const pode = !!drive.extratosRecebidos && acesso.entrou && codigo != null;
  const competencia = vm.competencia;

  // a lista do cliente e do mês (de novo quando entra no Entregas ou troca o mês)
  useEffect(() => {
    if (!pode || !drive.extratosRecebidos) { setLista([]); return; }
    let vivo = true;
    drive.extratosRecebidos(codigo!, competencia).then(l => { if (vivo) setLista(l); }).catch(() => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [pode, codigo, competencia, drive]);

  // o que já foi importado do Drive antes (o mesmo arquivo) sai da lista sem fazer nada
  const doDriveJa = new Set(vm.bancos.flatMap(b => b.extrato.doDrive.map(a => a.id)));
  const repetidos = lista.filter(r => r.fileId && doDriveJa.has(r.fileId));
  useEffect(() => {
    if (!repetidos.length || !drive.marcarRecebido) return;
    for (const r of repetidos) void drive.marcarRecebido(r.id, 'importado', 'ja-importado-do-drive').catch(() => {});
    setLista(l => l.filter(a => !repetidos.some(r => r.id === a.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repetidos.map(r => r.id).join(',')]);

  const linhas = vm.bancos.map(b => ({ id: b.id, nome: b.nome, marca: b.marca, numeroConta: b.numeroConta }));
  const destino = (r: x.ExtratoRecebido) => x.linhaDoRecebido(r, linhas);
  const nomeDaLinha = (id: string) => vm.bancos.find(b => b.id === id)?.nome || id;

  async function importar(r: x.ExtratoRecebido, linha: string, sozinho: boolean) {
    if (!drive.baixarRecebido || !drive.marcarRecebido) return false;
    setImportando(r.id);
    let ok = false;
    try {
      const conteudo = await drive.baixarRecebido(r.id);
      // a cópia para o olhinho do mês (o leitor pode consumir o conteúdo)
      const copia = new Blob([conteudo.slice(0)]);
      ok = await vm.importarRecebido(linha, r.nome, conteudo, sozinho);
      if (ok) {
        esquecerPuxado(chaveDoExtrato(codigo, linha), competencia);
        guardarPuxado(chaveDoExtrato(codigo, linha), r.nome, copia, 'email', [competencia]);
        await drive.marcarRecebido(r.id, 'importado', linha);
        setLista(l => l.filter(a => a.id !== r.id));
      }
      return ok;
    } catch (e) {
      vm.avisarErro('O extrato não entrou', r.nome + ': ' + mensagemDeErro(e));
      return false;
    } finally {
      setImportando(null);
      if (sozinho) setLote(l => (l ? { ...l, feitos: [...l.feitos, { texto: r.nome + ' → ' + nomeDaLinha(linha), ok }] } : l));
    }
  }

  // o que já está todo importado (15/12/2026, a 429: o 11-2026.pdf do Drive lido como "sicredi" e o 11-2026.ofx do Itaú ficavam
  // "esperando o banco" com os extratos do mês já importados por outro nome): baixa, lê e, se nenhum lançamento é novo em
  // nenhum banco da empresa, tira da lista e marca como importado. A pessoa só escolhe o que tem coisa nova
  const [conferidos, setConferidos] = useState<Record<string, boolean>>({});
  const conferindo = useRef(false);
  const proximoAConferir = !vm.ocupado && vm.bancos.length && !conferindo.current
    ? lista.find(r => !(r.id in conferidos) && !(r.fileId && doDriveJa.has(r.fileId)) && !tentados.current.has(r.id)) : undefined;
  useEffect(() => {
    if (!proximoAConferir || !drive.baixarRecebido) return;
    const r = proximoAConferir;
    conferindo.current = true;
    void (async () => {
      let repetido = false;
      try {
        const lido = await x.lerArquivo(r.nome, new Uint8Array(await drive.baixarRecebido!(r.id)), 'banco');
        // sem as linhas "SALDO TOTAL DISPONÍVEL DIA" (o OFX do Itaú traz o saldo do dia como se fosse lançamento; o PDF não): são
        // as únicas que "sobravam" no 11-2026.ofx da 429 e o aviso não saía
        const dele = lido.lancamentos.filter(l => !/^saldo\b/i.test(l.historico));
        if (!lido.erro && dele.length) {
          const meses = [...new Set(dele.map(l => l.data.slice(0, 7)))];
          const velhos = vm.bancos.flatMap(b => meses.flatMap(m => vm.lancamentosImportados(b.id, 'banco', m)));
          repetido = velhos.length > 0 && x.soNovos(velhos, dele, true).length === 0;
        }
      } catch { /* não conseguiu ler: fica na lista para a pessoa */ }
      conferindo.current = false;
      setConferidos(c => ({ ...c, [r.id]: repetido }));
      if (repetido && drive.marcarRecebido) void drive.marcarRecebido(r.id, 'importado', 'ja-importado-do-drive').catch(() => {});
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proximoAConferir?.id, vm.ocupado, vm.bancos.length]);

  // sozinho: um de cada vez, só na linha certa e ainda sem extrato no mês (a empresa precisa ter carregado as linhas)
  const sozinhos = lista.filter(r => !tentados.current.has(r.id) && !(r.fileId && doDriveJa.has(r.fileId))).map(r => ({ r, d: destino(r) }))
    .filter(({ d }) => d.linha && vm.bancos.find(b => b.id === d.linha)?.extrato.qtdArquivos === 0);
  const proximo = !importando && !vm.ocupado && vm.bancos.length ? sozinhos[0] : undefined;
  useEffect(() => {
    if (!proximo) return;
    tentados.current.add(proximo.r.id);
    setLote(l => (!l || l.pronto
      ? { total: sozinhos.length, feitos: [], atual: proximo.r.nome, inicio: Date.now(), pronto: false, aberto: true }
      : { ...l, atual: proximo.r.nome, total: Math.max(l.total, l.feitos.length + sozinhos.length) }));
    // sem cancelar na troca do próximo (a janela atualiza o estado e o próximo muda antes de este começar)
    void importar(proximo.r, proximo.d.linha!, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proximo?.r.id]);
  // acabou o lote: o resumo vai para o aviso, sem janela (Vitor, 09/10/2026: "não gostei dessa popup"; enquanto importa,
  // a linha do banco gira)
  useEffect(() => {
    if (!lote || lote.pronto || proximo || importando || lote.feitos.length < lote.total) return;
    setLote({ ...lote, pronto: true, atual: '', aberto: false });
    const entraram = lote.feitos.filter(f => f.ok).length;
    const faltam = lote.feitos.length - entraram;
    if (entraram) vm.avisar((entraram === 1 ? '1 extrato do e-mail/Drive entrou' : entraram + ' extratos do e-mail/Drive entraram') + (faltam ? ' · ' + faltam + ' não entrou' : ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lote, proximo, importando]);
  // sem o relógio de 1 s (19/10/2026: redesenhava a página dos bancos inteira a cada segundo do lote, para uma janela de
  // andamento que não aparece mais na tela)

  // os que ficam para a pessoa: os que não entram sozinhos (ou que já tentaram e não entraram)
  const pendentes = lista.filter(r => !conferidos[r.id] && !(r.fileId && doDriveJa.has(r.fileId)) && (!sozinhos.some(s => s.r.id === r.id) || tentados.current.has(r.id)) && importando !== r.id).map(r => {
    const d = destino(r);
    return {
      id: r.id, nome: r.nome, em: r.em ? new Date(r.em).toLocaleDateString('pt-BR') : '', remetente: r.remetente, doDrive: r.origem === 'drive',
      candidatas: (d.candidatas.length ? d.candidatas : linhas.map(l => l.id)).map(id => ({ id, nome: nomeDaLinha(id), conta: vm.bancos.find(b => b.id === id)?.conta || '' })),
      escolhida: escolhas[r.id] || d.linha || '',
      jaTemExtrato: !!d.linha && (vm.bancos.find(b => b.id === d.linha)?.extrato.qtdArquivos || 0) > 0,
      importando: importando === r.id,
      recebido: r,
    };
  });

  const andamento: AndamentoDeExtratos | null = lote && lote.aberto ? (() => {
    const feitos = lote.feitos.length;
    const pct = lote.pronto ? 100 : Math.min(99, Math.round(((feitos + 0.5) / Math.max(1, lote.total)) * 100));
    const foi = Math.round((agora - lote.inicio) / 1000);
    const falta = feitos ? Math.round((foi / feitos) * (lote.total - feitos)) : null;
    const entraram = lote.feitos.filter(f => f.ok).length;
    return {
      titulo: lote.pronto ? 'Extratos trazidos' : 'Trazendo os extratos',
      subtitulo: lote.pronto ? 'Concluído' : tempo(foi) + (falta ? ' · falta uns ' + tempo(Math.max(1, falta)) : ''),
      pct, pronto: lote.pronto,
      detalhe: lote.pronto ? 'Os extratos do e-mail e do Drive entraram nos bancos' : 'Importando ' + lote.atual,
      numeros: [
        { rotulo: 'Extratos', valor: lote.total, tom: 'info', icone: 'arquivo' },
        { rotulo: 'Entraram', valor: entraram, tom: 'ok', icone: 'check' },
        { rotulo: 'Para escolher', valor: pendentes.length, tom: 'aviso', icone: 'alert' },
      ],
      passos: [
        ...lote.feitos.map(f => ({ texto: f.texto + (f.ok ? '' : ' (não entrou)'), feito: true, atual: false, falhou: !f.ok })),
        ...(lote.atual ? [{ texto: lote.atual, feito: false, atual: true }] : []),
        ...(!lote.pronto && lote.total - feitos - 1 > 0 ? [{ texto: 'Mais ' + (lote.total - feitos - 1), feito: false, atual: false }] : []),
      ],
    };
  })() : null;

  return {
    pendentes,
    /** as linhas que têm extrato na fila (o "Pedir os que faltam" não conta) */
    linhasComRecebido: new Set(lista.map(r => destino(r).linha).filter((l): l is string => !!l)),
    andamento,
    fecharAndamento: () => setLote(l => (l ? { ...l, aberto: false } : l)),
    escolher: (id: string, linha: string) => setEscolhas(e => ({ ...e, [id]: linha })),
    importar: (id: string) => {
      const p = pendentes.find(a => a.id === id);
      if (p && p.escolhida) void importar(p.recebido, p.escolhida, false);
    },
    async ignorar(id: string) {
      if (!drive.marcarRecebido) return;
      try { await drive.marcarRecebido(id, 'ignorado', ''); setLista(l => l.filter(a => a.id !== id)); }
      catch (e) { vm.avisarErro('Não consegui tirar da lista', mensagemDeErro(e)); }
    },
  };
}
