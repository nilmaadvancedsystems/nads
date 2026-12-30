// O checklist de envio de documentos (29/12/2026: "quando ele clica em enviar documentos, aparece para ele upar em cada local os
// respectivos arquivos... um checklist, simples"): a competência em cima e um anexo para cada documento da relação da empresa;
// a distribuição de lucro é um formulário (data, valor e banco, ou "não teve"). Uma etapa por tela (29/12/2026: "coloca por etapa...
// fica menos confuso"): as notas, cada banco, a distribuição, as situações especiais e, no fim, a conferência do que foi.
// 30/12/2026 ("deixa opcional... pode deixar vazio se precisar, depois dele upar os arquivos aparece o botao, enviar para
// contabilidade"): nada é obrigatório; com arquivo ainda não registrado, o botão aparece em qualquer etapa e abre a solicitação.
import './caixaDeEnvio.css';
import { areaCliente as ac } from '@nads/core';
import { BotaoFechar, CampoDataComCalendario, CampoEscolha, CampoReais, Icone, IconeDeArquivo, LogoBanco, MenuSuspenso, formatoPeloNome, useJanela, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { arquivosDoArraste, emPacotes, entradasDosArquivos } from '../dados/pacotesDeEnvio';
import { repoAreaCliente } from '../dados/repo';
import type { RelacaoDoLink } from '../dados/areaCliente';
import { comMime } from '../telas/useEnviar';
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

export function JanelaDeDocumentos({ token, relacao, envios, chamados, hoje, competencia, mudarCompetencia, fechar, outro, abrirNo }: {
  token: string; relacao: RelacaoDoLink; envios: readonly ac.ReciboDeEnvio[]; chamados: readonly ac.ChamadoDoCliente[]; hoje: Date;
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
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);
  const [formulario, setFormulario] = useState(false);
  /** o passo do envio em massa: 'Juntando 3.200 de 10.000', 'Enviando 3 de 12' */
  const [andando, setAndando] = useState('');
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
  const irPara = (para: number) => { setErro(null); setFormulario(false); setAndou(para); };

  /** a distribuição que a pessoa está escrevendo: fica aqui para não se perder ao trocar de etapa */
  const nomesDosBancos = ac.bancosDaRelacao(relacao.bancos, competencia).map(b => b.nome);
  const lancamento = (): LancamentoEscrito => ({ data: '', valor: '', banco: nomesDosBancos.length === 1 ? nomesDosBancos[0] : '' });
  const [rascunho, setRascunho] = useState<{ linhas: LancamentoEscrito[]; naoTeve: boolean } | null>(null);
  const escrito = rascunho ?? { linhas: [lancamento()], naoTeve: false };

  /** os arquivos do mês, por documento. O recibo demora alguns segundos para voltar: vale o que já estava mais o que subiu agora */
  const [subidos, setSubidos] = useState<Record<string, number>>({});
  const [antes, setAntes] = useState<Record<string, number>>({});
  const nosRecibos = (id: string) => ac.arquivosDoItem(envios, id, competencia).total;
  function subiu(id: string, quantos: number) {
    const chave = competencia + ':' + id;
    if (!(chave in antes)) setAntes(a => ({ ...a, [chave]: nosRecibos(id) }));
    setSubidos(s => ({ ...s, [chave]: (s[chave] ?? 0) + quantos }));
  }
  const doMes = etapas.flatMap(e => e.itens).map(i => {
    const chave = competencia + ':' + i.id;
    return { documento: i.rotulo, arquivos: Math.max(nosRecibos(i.id), chave in antes ? antes[chave] + subidos[chave] : 0) };
  });
  const quantos = doMes.reduce((s, d) => s + d.arquivos, 0);
  const paraEnviar = quantos > ac.jaRegistrados(chamados, competencia);
  const [registrando, setRegistrando] = useState(false);
  const [erroDoRegistro, setErroDoRegistro] = useState('');

  /** Enviar para a contabilidade: registra em Solicitações o que o mês tem; a Sona confirma no WhatsApp */
  async function enviarParaContabilidade() {
    if (registrando || ocupado) return;
    const dist = etapa?.itens.find(i => i.tipo === 'distribuicao');
    if (dist && (escrito.naoTeve || escrito.linhas.some(l => l.data || l.valor))) {
      if (!(await mandarDistribuicao(dist))) return;
      doMes.find(d => d.documento === dist.rotulo)!.arquivos++;
    }
    setRegistrando(true); setErroDoRegistro('');
    try {
      await repoAreaCliente.abrirChamado(token, { tipo: 'documento', texto: ac.textoDoEnvio(competencia, doMes) });
      toast('Enviado para a contabilidade. Acompanhe em Solicitações.');
      fechar();
    } catch (e) { setErroDoRegistro(e instanceof Error ? e.message : 'Não deu para enviar agora. Tente de novo.'); setRegistrando(false); }
  }

  /** Continuar: a distribuição já escrita vai junto, sem a pessoa ter de lembrar do Enviar */
  async function continuar() {
    const dist = etapa?.itens.find(i => i.tipo === 'distribuicao');
    if (dist && (escrito.naoTeve || escrito.linhas.some(l => l.data || l.valor)) && !(await mandarDistribuicao(dist))) return;
    irPara(n + 1);
  }

  async function mandar(item: ac.ItemDaRelacao, arquivos: readonly File[]) {
    if (ocupado || !arquivos.length) return;
    setOcupado(item.id); setErro(null); setAndando('');
    const prefixo = ac.prefixoDaRelacao(item.id, competencia);
    try {
      // poucos e pequenos: cada um vai solto, com o nome dele
      if (arquivos.length <= ac.SOLTOS_NA_RELACAO && arquivos.every(a => a.size <= ac.MAIOR_ENVIO)) {
        for (const a of arquivos) {
          const problema = ac.foraDaRelacao(a.name) || ac.erroDoEnvio({ nome: a.name, tamanho: a.size });
          if (problema) { setErro({ id: item.id, texto: problema }); return; }
          await repoAreaCliente.enviar(token, item.envio, [comMime(new File([a], ac.nomeComPrefixo(prefixo, a.name), { type: a.type, lastModified: a.lastModified }))]);
          subiu(item.id, 1);
        }
        toast(arquivos.length === 1 ? 'Recebemos o arquivo.' : 'Recebemos os ' + arquivos.length + ' arquivos.');
        return;
      }
      // muitos, ou um que passa do limite (29/12/2026: "se o cliente tiver 10k de xmls? o programa tem que suportar isso"):
      // tudo junto em pacotes .zip que cabem no envio
      setAndando('Lendo os arquivos');
      const { entradas, fora } = await entradasDosArquivos(arquivos, n => !ac.foraDaRelacao(n));
      if (!entradas.length) { setErro({ id: item.id, texto: 'Só aceitamos PDF, XML e ZIP.' }); return; }
      const { pacotes, grandes } = await emPacotes(entradas, ac.MAIOR_ENVIO, (feitos, total) => setAndando('Juntando ' + milhar(feitos) + ' de ' + milhar(total)));
      if (grandes.length) {
        setErro({ id: item.id, texto: grandes[0] + (grandes.length > 1 ? ' e mais ' + (grandes.length - 1) : '') + ': passa de ' + ac.LIMITE_DO_ENVIO + ' mesmo compactado. Mande um arquivo menor.' });
        return;
      }
      for (const [n, pacote] of pacotes.entries()) {
        setAndando('Enviando ' + (n + 1) + ' de ' + pacotes.length);
        const nome = entradas.length === 1 ? entradas[0].nome.replace(/^.*\//, '') + '.zip' : ac.nomeDoPacote(entradas.length, n + 1, pacotes.length);
        await repoAreaCliente.enviar(token, item.envio, [new File([pacote.bytes as BlobPart], ac.nomeComPrefixo(prefixo, nome), { type: 'application/zip' })]);
      }
      subiu(item.id, entradas.length);
      toast((entradas.length === 1 ? 'Recebemos o arquivo.' : 'Recebemos os ' + milhar(entradas.length) + ' arquivos.') + (fora ? ' ' + milhar(fora) + ' de outro tipo ' + (fora === 1 ? 'ficou' : 'ficaram') + ' de fora.' : ''));
    } catch (e) {
      setErro({ id: item.id, texto: e instanceof Error ? e.message : 'Não deu para enviar agora. Tente de novo.' });
    } finally { setOcupado(''); setAndando(''); }
  }

  /** false = ficou alguma coisa para corrigir */
  async function mandarDistribuicao(item: ac.ItemDaRelacao): Promise<boolean> {
    const linhas = escrito.linhas.map(l => ({ data: l.data.split('/').reverse().join('-'), valor: numero(l.valor), banco: l.banco }));
    const problema = ac.erroDaDistribuicao(linhas, escrito.naoTeve, competencia);
    if (problema) { setErro({ id: item.id, texto: problema }); return false; }
    const r = ac.arquivoDaDistribuicao(linhas, escrito.naoTeve, competencia);
    setOcupado(item.id); setErro(null);
    try {
      await repoAreaCliente.enviar(token, item.envio, [new File([ac.pdfDaDistribuicao(r.linhas) as BlobPart], r.nome, { type: 'application/pdf' })]);
      subiu(item.id, 1);
      setFormulario(false); setRascunho(null);
      toast('Recebemos a distribuição de lucro.');
      return true;
    } catch (e) {
      setErro({ id: item.id, texto: e instanceof Error ? e.message : 'Não deu para enviar agora. Tente de novo.' });
      return false;
    } finally { setOcupado(''); }
  }

  async function remover(item: ac.ItemDaRelacao, ids: readonly string[]) {
    setErro(null); setApagando('');
    const saem = ac.arquivosDoItem(envios.filter(e => ids.includes(e.id)), item.id, competencia).total;
    try { await repoAreaCliente.removerEnvios?.(token, ids); subiu(item.id, -saem); toast(ids.length === 1 ? 'Arquivo removido.' : 'Arquivos removidos.'); }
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
    const podeRemover = !!repoAreaCliente.removerEnvios && s !== 'conferido';
    // na etapa da distribuição o formulário já vem aberto; enviada, ele só volta pelo Corrigir
    const comFormulario = item.tipo === 'distribuicao' && (!feito || formulario);
    return (
      <li key={item.id} className={'cli-docs-item ' + s}
        onDragOver={item.tipo === 'arquivo' ? e => e.preventDefault() : undefined}
        onDrop={item.tipo === 'arquivo' ? e => { e.preventDefault(); void arquivosDoArraste(e.dataTransfer).then(a => mandar(item, a)); } : undefined}>
        {(item.tipo === 'arquivo' || feito || s === 'recusado') && <div className="cli-rec-linha">
          <span className="cli-docs-marca" aria-hidden="true">{feito && <Icone nome="check" width={14} height={14} />}</span>
          <span className="cli-rec-nome"><b>{rotulo}</b>{ocupado === item.id && andando ? <small role="status">{andando}</small> : detalhe(item) && <small>{detalhe(item)}</small>}</span>
          {item.tipo === 'arquivo' ? (
            <label className="cli-docs-clip" title={feito ? 'Anexar mais um' : 'Anexar'}>
              {ocupado === item.id ? <span className="btn-spinner" role="status" aria-label="Enviando" /> : <Icone nome="clipe" width={20} height={20} />}
              <input type="file" className="sr-only" multiple accept={ac.ACEITAR_NA_RELACAO} disabled={!!ocupado} aria-label={'Anexar ' + item.rotulo}
                onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void mandar(item, f); }} />
            </label>
          ) : feito && (
            <button type="button" className="cli-q-pilula" aria-expanded={formulario} onClick={() => setFormulario(!formulario)}>Corrigir</button>
          )}
        </div>}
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
                {/* a distribuição leva o logo do banco no lugar do PDF (29/12/2026: "icone do banco") */}
                {l.banco ? <span className="cli-docs-logo" role="img" aria-label={l.banco} title={l.banco}><LogoBanco banco={relacao.bancos.find(b => b.nome === l.banco)?.marca ?? ''} cor /></span>
                  : <IconeDeArquivo formato={formatoPeloNome(l.arquivo)} tamanho={18} />}
                <span>{l.nome}</span>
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
        {comFormulario && (
          <FormularioDaDistribuicao competencia={competencia} bancos={nomesDosBancos} escrito={escrito} vazio={lancamento}
            mudar={e => { setRascunho(e); setErro(null); }} enviando={ocupado === item.id} enviar={() => void mandarDistribuicao(item)} />
        )}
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
            <span className="cli-rec-nome"><b>{e.nome}</b>{e.opcional && !completa(e) && <small>Opcional</small>}</span>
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
              itens={meses.map(m => ({ rotulo: mmAaaa(m), marcado: m === competencia, focoInicial: m === competencia, onClick: () => { mudarCompetencia(m); setFormulario(false); setErro(null); setRascunho(null); setAndou(null); } }))} />
            <span>{etapa ? (etapa.opcional ? 'Opcional' : 'Etapa ' + (n + 1) + ' de ' + obrigatorias.length) : quantos === 1 ? '1 arquivo' : milhar(quantos) + ' arquivos'}</span>
          </div>
          <span className="cli-envio-passos" aria-hidden="true">{obrigatorias.map((e, k) => <i key={e.id} className={(completa(e) ? 'feito' : '') + (k === n ? ' atual' : '')} />)}</span>
        </div>
        <div className="cli-docs-corpo">
          <h3 ref={titulo} tabIndex={-1}>{etapa ? <>{logo(etapa)}{etapa.nome}</> : !quantos ? 'Nenhum arquivo ainda' : feitos === itens.length ? 'Tudo anexado' : 'Confira o que você anexou'}</h3>
          {etapa ? <p className="cli-docs-opcional">{etapa.opcional ? 'Mande só o que aconteceu em ' + mmAaaa(competencia) : 'Mande só o que tiver, pode deixar vazio'}</p>
            : paraEnviar && <p className="cli-docs-opcional">Falta só enviar para a contabilidade</p>}
          {etapa ? <ul key={etapa.id} className="cli-docs-etapa">{etapa.itens.map(i => linha(i, i.curto ?? i.rotulo))}</ul> : conferencia}
        </div>
        <footer>
          {erroDoRegistro && <p className="cli-rec-erro" role="alert">{erroDoRegistro}</p>}
          {n > 0 && <button type="button" className="cli-q-pilula" onClick={() => irPara(n - 1)}>Voltar</button>}
          {paraEnviar && <button type="button" className={'cli-q-pilula cli-docs-contabilidade' + (etapa ? ' cli-docs-branco' : ' principal')} disabled={!!ocupado || registrando} onClick={() => void enviarParaContabilidade()}>{registrando ? 'Enviando…' : 'Enviar para a contabilidade'}</button>}
          {etapa ? <button type="button" className="cli-q-pilula principal" disabled={!!ocupado} onClick={() => void continuar()}>Continuar</button>
            : !paraEnviar && <button type="button" className="cli-q-pilula principal" onClick={fechar}>{quantos ? 'Concluir' : 'Fechar'}</button>}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** "5.000,00" ou "5000.00" → 5000 */
const numero = (t: string) => Number(/,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : /\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, '')) || 0;

interface LancamentoEscrito { data: string; valor: string; banco: string }

function FormularioDaDistribuicao({ competencia, bancos, escrito, vazio, mudar: mudarTudo, enviando, enviar }: {
  competencia: string; bancos: string[]; escrito: { linhas: LancamentoEscrito[]; naoTeve: boolean }; vazio: () => LancamentoEscrito;
  mudar: (e: { linhas: LancamentoEscrito[]; naoTeve: boolean }) => void; enviando: boolean; enviar: () => void;
}) {
  const { linhas, naoTeve } = escrito;
  const mudar = (i: number, campo: keyof LancamentoEscrito, v: string) => mudarTudo({ naoTeve, linhas: linhas.map((x, j) => (j === i ? { ...x, [campo]: v } : x)) });

  return (
    <div className="cli-docs-dist">
      <label className="cli-docs-nao"><input type="checkbox" checked={naoTeve} onChange={e => mudarTudo({ linhas, naoTeve: e.target.checked })} />Não teve distribuição em {mmAaaa(competencia)}</label>
      {!naoTeve && linhas.map((l, i) => (
        <div key={i} className="cli-docs-campos">
          <CampoDataComCalendario rotulo="Data" valor={l.data} onMudar={v => mudar(i, 'data', v)} bloqueado={dia => (dia.startsWith(competencia) ? null : 'Só datas de ' + mmAaaa(competencia))} />
          {/* o R$ pronto e a vírgula sozinha (29/12/2026: "colocar em real direto, com virgula e facil de digitar"): digitar 189900 dá 1.899,00 */}
          <CampoReais rotulo="Valor" valor={l.valor} onMudar={v => mudar(i, 'valor', v)} />
          {bancos.length
            ? <CampoEscolha rotulo="Banco" valor={l.banco} opcoes={[{ valor: '', rotulo: 'Banco' }, ...bancos.map(b => ({ valor: b, rotulo: b }))]} onMudar={v => mudar(i, 'banco', v)} />
            : <input type="text" aria-label="Banco" placeholder="Banco" value={l.banco} onChange={e => mudar(i, 'banco', e.target.value)} />}
        </div>
      ))}
      <div className="cli-docs-botoes">
        {!naoTeve && <button type="button" className="cli-q-pilula" onClick={() => mudarTudo({ naoTeve, linhas: [...linhas, vazio()] })}><Icone nome="plus" width={14} height={14} />Lançamento</button>}
        <button type="button" className="cli-q-pilula cli-docs-branco" disabled={enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </div>
  );
}
