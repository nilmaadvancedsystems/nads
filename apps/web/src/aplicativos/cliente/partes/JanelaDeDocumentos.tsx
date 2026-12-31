// O checklist de envio de documentos (29/12/2026: "quando ele clica em enviar documentos, aparece para ele upar em cada local os
// respectivos arquivos... um checklist, simples"): a competência em cima e um anexo para cada documento da relação da empresa;
// a distribuição de lucro é um formulário (data, valor e banco, ou "não teve"). Uma etapa por tela (29/12/2026: "coloca por etapa...
// fica menos confuso"): as notas (com a destinação das de entrada, DestinacaoDasNotas), cada banco, a distribuição, as situações especiais e, no fim, a conferência do que foi.
// 30/12/2026 ("deixa opcional... pode deixar vazio se precisar, depois dele upar os arquivos aparece o botao, enviar para
// contabilidade"): nada é obrigatório; com arquivo ainda não registrado, o botão aparece em qualquer etapa e abre a solicitação.
import './caixaDeEnvio.css';
import { areaCliente as ac } from '@nads/core';
import { BotaoFechar, CampoDataComCalendario, CampoEscolha, CampoReais, Icone, IconeDeArquivo, LogoBanco, MenuSuspenso, formatoPeloNome, useJanela, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { arquivosDoArraste } from '../dados/pacotesDeEnvio';
import { repoAreaCliente } from '../dados/repo';
import type { RelacaoDoLink } from '../dados/areaCliente';
import { DestinacaoDasNotas } from './DestinacaoDasNotas';
import { useDestinacao } from './useDestinacao';
import { useSemInternet, useSubida } from './useSubida';
import './janelaDeRecalculo.css';
import './janelaDeDocumentos.css';

const mmAaaa = (c: string) => c.slice(5, 7) + '/' + c.slice(0, 4);
const milhar = (n: number) => n.toLocaleString('pt-BR');
/** o mês de trás em `n` meses, em 'aaaa-mm' */
export function mesAtras(hoje: Date, n: number): string {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - n, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

interface EtapaDoEnvio { id: string; nome: string; /** só nos bancos, para o logo */ marca?: string; /** só manda se aconteceu: não conta na barra nem segura o "Tudo enviado" */ opcional?: boolean; itens: ac.ItemDaRelacao[] }
/** As etapas da janela: cada bloco da relação (as notas, um banco) numa tela, e o que não tem bloco na sua própria. */
export function etapasDoEnvio(itens: readonly ac.ItemDaRelacao[]): EtapaDoEnvio[] {
  const etapas: EtapaDoEnvio[] = [];
  for (const i of itens) {
    const igual = i.grupo && etapas.find(e => e.id === i.grupo!.id);
    if (igual) igual.itens.push(i);
    else etapas.push(i.grupo ? { id: i.grupo.id, nome: i.grupo.nome, marca: i.grupo.id.startsWith('banco') ? i.grupo.marca ?? '' : undefined, itens: [i] } : { id: i.id, nome: i.rotulo, itens: [i] });
  }
  return etapas;
}

export function JanelaDeDocumentos({ token, codigo, relacao, envios, chamados, hoje, competencia, mudarCompetencia, fechar, outro, abrirNo }: {
  token: string;
  /** a empresa do checklist (a primeira do link), para as notas de entrada */
  codigo?: number;
  relacao: RelacaoDoLink; envios: readonly ac.ReciboDeEnvio[]; chamados: readonly ac.ChamadoDoCliente[]; hoje: Date;
  /** 'aaaa-mm' */
  competencia: string; mudarCompetencia: (c: string) => void;
  fechar: () => void;
  /** mandar um arquivo que não está na lista: a janela de sempre */
  outro: () => void;
  /** o documento em que a janela abre (o recusado, em Solicitações); sem ele, na primeira etapa que falta */
  abrirNo?: string;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  const { toast } = useRetorno();
  /** a distribuição de lucro indo */
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);
  /** o documento com o "Apagar todos" esperando o segundo toque */
  const [apagando, setApagando] = useState('');
  const itens = ac.relacaoDaEmpresa(relacao, relacao.desmarcados, competencia);
  const situacao = (id: string) => ac.situacaoDoItem(envios, id, competencia, relacao.conferidos.includes(competencia + ':' + id));
  const { feitos } = ac.andamentoDaRelacao(itens, envios, competencia, relacao.conferidos);
  const meses = Array.from({ length: 12 }, (_, i) => mesAtras(hoje, i));
  const obrigatorias = etapasDoEnvio(itens);
  const etapas = [...obrigatorias, ...etapasDoEnvio(ac.ESPECIAIS_DA_RELACAO).map(e => ({ ...e, opcional: true }))];
  const foi = (i: ac.ItemDaRelacao) => ['enviado', 'conferido'].includes(situacao(i.id));
  const recusada = (e: EtapaDoEnvio) => e.itens.some(i => situacao(i.id) === 'recusado');
  const completa = (e: EtapaDoEnvio) => (e.opcional ? e.itens.some(foi) && !recusada(e) : e.itens.every(foi));
  /** a etapa na tela; a de número etapas.length é a conferência. null = a primeira que falta, até a pessoa andar */
  const [andou, setAndou] = useState<number | null>(null);
  const [inicial, setInicial] = useState({ competencia: '', n: 0 });
  if (inicial.competencia !== competencia) {
    const doItem = inicial.competencia ? -1 : etapas.findIndex(e => e.itens.some(i => i.id === abrirNo));
    const n = doItem >= 0 ? doItem : etapas.findIndex(e => (e.opcional ? recusada(e) : !completa(e)));
    setInicial({ competencia, n: n < 0 ? etapas.length : n });
  }
  const n = Math.min(andou ?? inicial.n, etapas.length);
  const etapa = etapas[n] as EtapaDoEnvio | undefined;
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (andou !== null) titulo.current?.focus(); }, [andou]);
  const irPara = (para: number) => { setErro(null); setAndou(para); };
  const destinacao = useDestinacao(token, itens.some(i => i.id === 'entradas') ? codigo : undefined, competencia);
  const semInternet = useSemInternet();

  /** a distribuição que a pessoa está escrevendo: fica aqui para não se perder ao trocar de etapa */
  const nomesDosBancos = ac.bancosDaRelacao(relacao.bancos, competencia).map(b => b.nome);
  const lancamento = (): LancamentoEscrito => ({ data: '', valor: '', banco: nomesDosBancos.length === 1 ? nomesDosBancos[0] : '' });
  /** null = a pessoa não está preenchendo */
  const [rascunho, setRascunho] = useState<LancamentoEscrito[] | null>(null);

  /** os arquivos do mês, por documento. O recibo demora alguns segundos para voltar: vale o que já estava mais o que subiu agora */
  const [subidos, setSubidos] = useState<Record<string, number>>({});
  const [antes, setAntes] = useState<Record<string, number>>({});
  const nosRecibos = (id: string) => ac.arquivosDoItem(envios, id, competencia).total;
  function subiu(id: string, mes: string, quantos: number) {
    const chave = mes + ':' + id;
    setAntes(a => (chave in a ? a : { ...a, [chave]: ac.arquivosDoItem(envios, id, mes).total }));
    setSubidos(s => ({ ...s, [chave]: (s[chave] ?? 0) + quantos }));
  }
  const subida = useSubida(token, envios, subiu);
  const ocupado = subida.ocupado || (salvando ? 'distribuicao' : '');
  const doMes = etapas.flatMap(e => e.itens).map(i => {
    const chave = competencia + ':' + i.id;
    return { documento: i.rotulo, arquivos: Math.max(nosRecibos(i.id), chave in antes ? antes[chave] + subidos[chave] : 0) };
  });
  // a destinação das notas também se registra no envio, como um documento do mês
  if (destinacao.comDestino) doMes.push({ documento: 'Destino das notas de entrada', arquivos: 1 });
  const quantos = doMes.reduce((s, d) => s + d.arquivos, 0);
  const paraEnviar = quantos > ac.jaRegistrados(chamados, competencia);
  // 30/12/2026: "o enviar para contabilidade e somente se o cliente ja tiver upado os obrigatorios". Vale também o que acabou de
  // subir (o recibo leva alguns segundos) e, nas entradas, todas as notas do SIEG com destino
  const chegou = (i: ac.ItemDaRelacao) => foi(i) || doMes.find(d => d.documento === i.rotulo)!.arquivos > nosRecibos(i.id)
    || (i.id === 'entradas' && destinacao.notas.length > 0 && destinacao.prontas === destinacao.notas.length);
  const obrigatoriosQueFaltam = itens.filter(i => i.obrigatorio && !chegou(i));
  const podeEnviar = paraEnviar && !obrigatoriosQueFaltam.length;
  const [registrando, setRegistrando] = useState(false);
  const [erroDoRegistro, setErroDoRegistro] = useState('');

  /** Enviar para a contabilidade: registra em Solicitações o que o mês tem; a Sona confirma no WhatsApp */
  async function enviarParaContabilidade() {
    if (registrando || ocupado || !podeEnviar) return;
    const dist = etapa?.itens.find(i => i.tipo === 'distribuicao');
    if (dist && rascunho) {
      if (!(await mandarDistribuicao(dist, rascunho))) return;
      doMes.find(d => d.documento === dist.rotulo)!.arquivos++;
    }
    setRegistrando(true); setErroDoRegistro('');
    try {
      await repoAreaCliente.abrirChamado(token, { tipo: 'documento', texto: ac.textoDoEnvio(competencia, doMes) });
      toast('Enviado para a contabilidade. Acompanhe em Solicitações.');
      fechar();
    } catch (e) { setErroDoRegistro(e instanceof Error ? e.message : 'Não deu para enviar agora. Tente de novo.'); setRegistrando(false); }
  }

  /** Continuar: a distribuição que a pessoa está escrevendo é salva aqui, num botão só */
  async function continuar() {
    const dist = etapa?.itens.find(i => i.tipo === 'distribuicao');
    if (dist && rascunho && !(await mandarDistribuicao(dist, rascunho))) return;
    irPara(n + 1);
  }

  const mandar = (item: ac.ItemDaRelacao, arquivos: readonly File[]) => { setErro(null); void subida.mandar(item, competencia, arquivos); };

  /** null = não teve no mês. false = ficou alguma coisa para corrigir */
  async function mandarDistribuicao(item: ac.ItemDaRelacao, escrito: readonly LancamentoEscrito[] | null): Promise<boolean> {
    const linhas = (escrito ?? []).map(l => ({ data: l.data.split('/').reverse().join('-'), valor: numero(l.valor), banco: l.banco }));
    const problema = ac.erroDaDistribuicao(linhas, !escrito, competencia);
    if (problema) { setErro({ id: item.id, texto: problema }); return false; }
    const r = ac.arquivoDaDistribuicao(linhas, !escrito, competencia);
    setSalvando(true); setErro(null);
    try {
      await repoAreaCliente.enviar(token, item.envio, [new File([ac.pdfDaDistribuicao(r.linhas) as BlobPart], r.nome, { type: 'application/pdf' })]);
      subiu(item.id, competencia, 1);
      setRascunho(null);
      setMandada({ competencia, nome: r.nome, lancamentos: linhas.map((l, i) => ({ data: escrito![i].data, valor: escrito![i].valor, banco: l.banco })) });
      toast(escrito ? 'Distribuição de lucro salva.' : 'Anotado, não teve distribuição.');
      return true;
    } catch (e) {
      setErro({ id: item.id, texto: e instanceof Error ? e.message : 'Não deu para enviar agora. Tente de novo.' });
      return false;
    } finally { setSalvando(false); }
  }

  /** a distribuição que acabou de ser mandada, enquanto o recibo não chega */
  const [mandada, setMandada] = useState<{ competencia: string; nome: string; lancamentos: ac.LancamentoLido[] } | null>(null);

  async function remover(item: ac.ItemDaRelacao, ids: readonly string[]) {
    setErro(null); setApagando('');
    const saem = ac.arquivosDoItem(envios.filter(e => ids.includes(e.id)), item.id, competencia).total;
    try { await repoAreaCliente.removerEnvios?.(token, ids); subiu(item.id, competencia, -saem); toast(ids.length === 1 ? 'Arquivo removido.' : 'Arquivos removidos.'); }
    catch (e) { setErro({ id: item.id, texto: e instanceof Error ? e.message : 'Não deu para remover agora. Tente de novo.' }); }
  }

  /** a linha de baixo do item: só o que o círculo e a lista dos arquivos não dizem (29/12/2026: "nao precisa disso... se falta nao ta check") */
  function detalhe(item: ac.ItemDaRelacao): string {
    const s = situacao(item.id);
    if (s === 'recusado') return 'Recusado: ' + (ac.enviosDoItem(envios, item.id, competencia)[0]?.recusa?.motivo ?? '');
    return s === 'conferido' ? 'Conferido pelo escritório' : '';
  }

  /** a linha de um documento, dentro da etapa dele */
  function linha(item: ac.ItemDaRelacao, rotulo: string) {
    const s = situacao(item.id);
    const feito = s === 'enviado' || s === 'conferido';
    const arquivos = ac.arquivosDoItem(envios, item.id, competencia);
    const recusados = new Set(envios.filter(e => e.recusa).map(e => e.id));
    const podeRemover = !!repoAreaCliente.removerEnvios && s !== 'conferido';
    const subindo = subida.linhasDe(competencia + ':' + item.id);
    return (
      <li key={item.id} className={'cli-docs-item ' + s}
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); void arquivosDoArraste(e.dataTransfer).then(a => mandar(item, a)); }}>
        <div className="cli-rec-linha">
          <span className="cli-docs-marca" aria-hidden="true">{feito && <Icone nome="check" width={14} height={14} />}</span>
          <span className="cli-rec-nome"><b>{rotulo}{item.obrigatorio && !feito && <i className="cli-docs-obrigatorio">Obrigatório</i>}</b>{detalhe(item) && <small>{detalhe(item)}</small>}</span>
          <label className="cli-docs-clip" title={feito ? 'Anexar mais um' : 'Anexar'}>
            {ocupado === item.id ? <span className="btn-spinner" role="status" aria-label="Enviando" /> : <Icone nome="clipe" width={20} height={20} />}
            <input type="file" className="sr-only" multiple accept={ac.ACEITAR_NA_RELACAO} disabled={!!ocupado} aria-label={'Anexar ' + item.rotulo}
              onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; mandar(item, f); }} />
          </label>
        </div>
        {/* o que está subindo agora (30/12/2026: "Preciso de um feedback tbm da upagem dos arquivos") */}
        {subindo.length > 0 && (
          <ul className="cli-docs-arquivos cli-docs-subindo" aria-live="polite">
            {subindo.map(l => (
              <li key={l.id} className={l.estado}>
                <IconeDeArquivo formato={formatoPeloNome(l.nome)} tamanho={18} />
                <span>{l.nome}{l.estado === 'erro' && <small>{l.erro}</small>}</span>
                {l.estado === 'erro' ? <>
                  {l.tentar && <button type="button" className="cli-docs-apagar" disabled={!!ocupado} onClick={l.tentar}>Tentar de novo</button>}
                  <button type="button" title="Tirar da lista" aria-label={'Tirar ' + l.nome + ' da lista'} onClick={() => subida.tirar(l.id)}><Icone nome="x" width={16} height={16} /></button>
                </> : <em>{l.estado === 'enviado' ? <><Icone nome="check" width={14} height={14} />Enviado</> : l.estado === 'esperando' ? 'Na fila' : semInternet ? 'Sem internet, esperando' : <><i className="btn-spinner" aria-hidden="true" />{l.passo ?? 'Enviando'}</>}</em>}
                {l.parte !== undefined && <span className="cli-docs-barra" role="progressbar" aria-label={l.nome} aria-valuenow={Math.round(l.parte * 100)}><i style={{ width: Math.max(3, l.parte * 100) + '%' }} /></span>}
              </li>
            ))}
          </ul>
        )}
        {/* os arquivos mandados (29/12/2026: "tem dois arquivos, da a opcao de remover tbm"), no máximo 10 linhas ("deixa no maximo
            10 itens", para o usuário não rolar a página), com o "Apagar todos"; o envio em massa é uma linha só; o conferido não sai */}
        {arquivos.linhas.length > 0 && (
          <ul className="cli-docs-arquivos">
            {arquivos.linhas.length > 1 && (
              <li className="cli-docs-todos">
                <span>{milhar(arquivos.total)} arquivos</span>
                {podeRemover && arquivos.linhas.some(l => !l.fixo) && (
                  <button type="button" className="cli-docs-apagar" onClick={() => (apagando === item.id ? void remover(item, arquivos.linhas.filter(l => !l.fixo).flatMap(l => l.ids)) : setApagando(item.id))}
                    onBlur={() => setApagando('')}>{apagando === item.id ? 'Apagar mesmo?' : 'Apagar todos'}</button>
                )}
              </li>
            )}
            {arquivos.linhas.slice(0, ac.LINHAS_DE_ARQUIVO).map(l => (
              <li key={l.ids[0]}>
                <IconeDeArquivo formato={formatoPeloNome(l.arquivo)} tamanho={18} />
                <span>{l.nome}</span>
                {!recusados.has(l.ids[0]) && <em><Icone nome="check" width={14} height={14} />{l.fixo ? 'Aprovado' : 'Recebido'}</em>}
                {podeRemover && !l.fixo && (
                  <button type="button" title="Remover" aria-label={'Remover ' + l.nome} onClick={() => void remover(item, l.ids)}><Icone nome="x" width={16} height={16} /></button>
                )}
              </li>
            ))}
            {arquivos.linhas.length > ac.LINHAS_DE_ARQUIVO && (
              <li className="cli-docs-mais">e mais {milhar(arquivos.linhas.slice(ac.LINHAS_DE_ARQUIVO).reduce((n, l) => n + l.quantos, 0))}</li>
            )}
          </ul>
        )}
        {erro?.id === item.id && <p className="cli-rec-erro" role="alert">{erro.texto}</p>}
        {item.id === 'entradas' && <DestinacaoDasNotas key={competencia} vm={destinacao} trava={obrigatoriosQueFaltam.includes(item)} />}
      </li>
    );
  }

  /** a distribuição de lucro (30/12/2026: "ficou confuso"): uma pergunta; respondida, só o que foi mandado e o Corrigir, sem o formulário embaixo */
  function distribuicao(item: ac.ItemDaRelacao) {
    const s = situacao(item.id);
    const recibo = ac.enviosDoItem(envios, item.id, competencia)[0] as ac.ReciboDeEnvio | undefined;
    // o recibo leva alguns segundos: até ele chegar, vale o que acabou de ser mandado
    const minha = mandada?.competencia === competencia ? mandada : null;
    const nome = minha && recibo?.nome !== minha.nome ? minha.nome : s === 'recusado' ? '' : recibo?.nome ?? '';
    const d = nome ? ac.distribuicaoDoArquivo(nome, minha?.nome === nome ? minha.lancamentos : recibo?.distribuicao) : null;
    const corrigir = () => { setErro(null); setRascunho(d?.lancamentos.length ? d.lancamentos.map(l => ({ ...l })) : [lancamento()]); };
    const chegou = !!recibo && recibo.nome === nome;
    return (
      <li key={item.id} className={'cli-docs-item cli-docs-dist ' + s}>
        {s === 'recusado' && !d && <p className="cli-rec-erro">Recusado: {recibo?.recusa?.motivo}</p>}
        {rascunho ? (
          <FormularioDaDistribuicao competencia={competencia} bancos={nomesDosBancos} linhas={rascunho} vazio={lancamento}
            mudar={l => { setRascunho(l); setErro(null); }} cancelar={() => { setRascunho(null); setErro(null); }} />
        ) : d ? <>
          <ul className="cli-docs-lucros">
            {d.naoTeve ? <li><span>Não teve distribuição em {mmAaaa(competencia)}</span></li>
              : d.lancamentos.length ? d.lancamentos.map((l, i) => (
                <li key={i}>
                  <span className="cli-docs-logo" aria-hidden="true"><LogoBanco banco={relacao.bancos.find(b => b.nome === l.banco)?.marca ?? ''} cor /></span>
                  <span>{l.data}<small>{l.banco}</small></span><b>R$ {l.valor}</b>
                </li>
              )) : <li><span>{d.resumo}</span></li>}
          </ul>
          <div className="cli-docs-botoes">
            <em>{s === 'conferido' ? <><Icone nome="check" width={14} height={14} />Conferido pelo escritório</> : chegou ? <><Icone nome="check" width={14} height={14} />Recebido pelo escritório</> : <><Icone nome="check" width={14} height={14} />Enviado</>}</em>
            {s !== 'conferido' && <button type="button" className="cli-q-pilula cli-docs-branco" onClick={corrigir}>Corrigir</button>}
          </div>
        </> : <>
          <p>Teve distribuição de lucro em {mmAaaa(competencia)}?{item.obrigatorio && <i className="cli-docs-obrigatorio">Obrigatório</i>}</p>
          <div className="cli-docs-pergunta">
            <button type="button" className="cli-q-pilula cli-docs-branco" disabled={salvando} onClick={() => { setErro(null); setRascunho([lancamento()]); }}>Sim, teve</button>
            <button type="button" className="cli-q-pilula cli-docs-branco" disabled={salvando} onClick={() => void mandarDistribuicao(item, null)}>{salvando ? 'Salvando…' : 'Não teve'}</button>
          </div>
        </>}
        {erro?.id === item.id && <p className="cli-rec-erro" role="alert">{erro.texto}</p>}
      </li>
    );
  }

  /** o logo da etapa: o mapa do Brasil nas notas, a marca do banco, as moedas na distribuição, a maleta nas situações especiais */
  const logo = (e: EtapaDoEnvio) => (
    <span className="cli-docs-logo" aria-hidden="true">
      {e.id === 'notas' ? <Icone nome="brasil" width={26} height={26} /> : e.opcional ? <Icone nome="briefcase" width={26} height={26} /> : e.marca !== undefined ? <LogoBanco banco={e.marca} cor /> : <Icone nome={e.id === 'outros' ? 'fileText' : 'moedas'} width={26} height={26} />}
    </span>
  );
  const conferencia = (
    <ul>
      {etapas.map((e, k) => (
        <li key={e.id} className="cli-docs-grupo">
          <button type="button" className="cli-rec-linha" onClick={() => irPara(k)}>
            {logo(e)}
            <span className="cli-rec-nome"><b>{e.nome}</b>{e.opcional && !completa(e) ? <small>Opcional</small> : e.itens.some(i => obrigatoriosQueFaltam.includes(i)) && <small className="cli-docs-obrigatorio">Obrigatório</small>}
              {e.id === 'notas' && destinacao.comDestino > 0 && destinacao.resumo.abertas.length > 0 && <small>{destinacao.resumo.abertas.length === 1 ? '1 nota de entrada ainda não fechou' : destinacao.resumo.abertas.length + ' notas de entrada ainda não fecharam'}</small>}</span>
            {completa(e) && <span className="cli-docs-marca feita" role="img" aria-label="Tudo enviado"><Icone nome="check" width={14} height={14} /></span>}
            <Icone nome="chevronRight" width={18} height={18} className="cli-docs-seta" />
          </button>
        </li>
      ))}
      <li className="cli-docs-grupo">
        <button type="button" className="cli-rec-linha" onClick={outro}>
          <span className="cli-docs-logo" aria-hidden="true"><Icone nome="plus" width={26} height={26} /></span>
          <span className="cli-rec-nome"><b>Outro documento</b></span>
          <Icone nome="chevronRight" width={18} height={18} className="cli-docs-seta" />
        </button>
      </li>
    </ul>
  );

  return createPortal(
    <div className="modal-overlay cli-rec-fundo" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className="cli-app cli-rec cli-docs" role="dialog" aria-modal="true" aria-labelledby="cli-docs-titulo">
        {/* o topo fica parado e só a lista rola (29/12/2026, sobre o título, o mês, a contagem e a barra: "deixa fixe") */}
        <div className="cli-docs-topo">
          <header>
            <h2 id="cli-docs-titulo">Enviar documentos</h2>
            <BotaoFechar onClick={fechar} />
          </header>
          <div className="cli-docs-comp">
            <MenuSuspenso className="cli-q-pilula" icone="calendar" titulo="Competência" dica="Competência" flutuante
              rotulo={mmAaaa(competencia)}
              itens={meses.map(m => ({ rotulo: mmAaaa(m), marcado: m === competencia, focoInicial: m === competencia, onClick: () => { mudarCompetencia(m); setErro(null); setRascunho(null); setAndou(null); } }))} />
            <span>{etapa ? (etapa.opcional ? 'Opcional' : 'Etapa ' + (n + 1) + ' de ' + obrigatorias.length) : quantos === 1 ? '1 arquivo' : milhar(quantos) + ' arquivos'}</span>
          </div>
          <span className="cli-envio-passos" aria-hidden="true">{obrigatorias.map((e, k) => <i key={e.id} className={(completa(e) ? 'feito' : '') + (k === n ? ' atual' : '')} />)}</span>
        </div>
        <div className="cli-docs-corpo">
          <h3 ref={titulo} tabIndex={-1}>{etapa ? <>{logo(etapa)}{etapa.nome}</> : !quantos ? 'Nenhum arquivo ainda' : feitos === itens.length ? 'Tudo anexado' : 'Confira o que você anexou'}</h3>
          {etapa?.id === 'distribuicao' ? null : etapa ? <p className="cli-docs-opcional">{etapa.opcional ? 'Mande só o que aconteceu em ' + mmAaaa(competencia) : etapa.itens.some(i => obrigatoriosQueFaltam.includes(i)) ? (etapa.itens.every(i => i.obrigatorio) ? 'Precisa mandar para enviar à contabilidade' : 'O obrigatório precisa ir, o resto é só se tiver') : 'Mande só o que tiver, pode deixar vazio'}</p>
            : obrigatoriosQueFaltam.length ? <p className="cli-docs-opcional">Para enviar para a contabilidade, mande antes {lista(obrigatoriosQueFaltam.map(i => i.rotulo))}</p>
            : paraEnviar && <p className="cli-docs-opcional">Falta só enviar para a contabilidade</p>}
          {etapa ? <ul key={etapa.id} className="cli-docs-etapa">{etapa.itens.map(i => (i.tipo === 'distribuicao' ? distribuicao(i) : linha(i, i.curto ?? i.rotulo)))}</ul> : conferencia}
        </div>
        <footer>
          {erroDoRegistro && <p className="cli-rec-erro" role="alert">{erroDoRegistro}</p>}
          {n > 0 && <button type="button" className="cli-q-pilula" onClick={() => irPara(n - 1)}>Voltar</button>}
          {podeEnviar && !rascunho && <button type="button" className={'cli-q-pilula cli-docs-contabilidade' + (etapa ? ' cli-docs-branco' : ' principal')} disabled={!!ocupado || registrando} onClick={() => void enviarParaContabilidade()}>{registrando ? 'Enviando…' : 'Enviar para a contabilidade'}</button>}
          {etapa ? <button type="button" className="cli-q-pilula principal" disabled={!!ocupado} onClick={() => void continuar()}>{salvando ? 'Salvando…' : etapa.id === 'distribuicao' && rascunho ? 'Salvar e continuar' : 'Continuar'}</button>
            : !podeEnviar && <button type="button" className="cli-q-pilula principal" onClick={fechar}>{!quantos ? 'Fechar' : paraEnviar ? 'Continuar depois' : 'Concluir'}</button>}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** 'a, b e c' */
const lista = (n: string[]) => n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n.at(-1) : n[0];

/** "5.000,00" ou "5000.00" → 5000 */
const numero = (t: string) => Number(/,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : /\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, '')) || 0;

interface LancamentoEscrito { data: string; valor: string; banco: string }

function FormularioDaDistribuicao({ competencia, bancos, linhas, vazio, mudar: mudarTudo, cancelar }: {
  competencia: string; bancos: string[]; linhas: LancamentoEscrito[]; vazio: () => LancamentoEscrito;
  mudar: (l: LancamentoEscrito[]) => void; cancelar: () => void;
}) {
  const mudar = (i: number, campo: keyof LancamentoEscrito, v: string) => mudarTudo(linhas.map((x, j) => (j === i ? { ...x, [campo]: v } : x)));
  const total = linhas.reduce((s, l) => s + numero(l.valor), 0);

  return (
    <>
      {linhas.map((l, i) => (
        <div key={i} className="cli-docs-campos">
          <div className="cli-docs-campo"><span aria-hidden="true">Data</span>
            <CampoDataComCalendario rotulo="Data" valor={l.data} onMudar={v => mudar(i, 'data', v)} bloqueado={dia => (dia.startsWith(competencia) ? null : 'Só datas de ' + mmAaaa(competencia))} /></div>
          {/* o R$ pronto e a vírgula sozinha (29/12/2026: "colocar em real direto, com virgula e facil de digitar"): digitar 189900 dá 1.899,00 */}
          <div className="cli-docs-campo"><span aria-hidden="true">Valor</span><CampoReais rotulo="Valor" valor={l.valor} onMudar={v => mudar(i, 'valor', v)} /></div>
          <div className="cli-docs-campo"><span aria-hidden="true">Banco</span>
            {bancos.length
              ? <CampoEscolha rotulo="Banco" valor={l.banco} opcoes={[{ valor: '', rotulo: 'Escolha' }, ...bancos.map(b => ({ valor: b, rotulo: b }))]} onMudar={v => mudar(i, 'banco', v)} />
              : <input type="text" aria-label="Banco" value={l.banco} onChange={e => mudar(i, 'banco', e.target.value)} />}</div>
          {linhas.length > 1 && <button type="button" className="cli-docs-tirar" title="Remover" aria-label={'Remover o lançamento ' + (i + 1)} onClick={() => mudarTudo(linhas.filter((_, j) => j !== i))}><Icone nome="x" width={16} height={16} /></button>}
        </div>
      ))}
      <div className="cli-docs-botoes">
        {linhas.length > 1 && <em>Total R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</em>}
        <button type="button" className="cli-q-pilula cli-docs-branco" onClick={cancelar}>Cancelar</button>
        <button type="button" className="cli-q-pilula cli-docs-branco" onClick={() => mudarTudo([...linhas, vazio()])}><Icone nome="plus" width={14} height={14} />Lançamento</button>
      </div>
    </>
  );
}
