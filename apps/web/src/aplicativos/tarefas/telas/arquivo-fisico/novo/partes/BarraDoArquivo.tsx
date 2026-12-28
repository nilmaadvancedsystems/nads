// A linha de cima da página das prateleiras: a busca (sempre no mesmo lugar, para não perder o cursor quando a tela muda), o
// botão principal e o menu do que se usa pouco. Fora da sala, começa pelo Voltar (28/12/2026: o dono não achou a volta na trilha
// do topo). O nome da fileira fica no topo da casca (ArquivoFisicoNovo.tsx).
import { arquivoFisico as af } from '@nads/core';
import { BotaoIcone, Icone, MenuSuspenso, type ItemMenu } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { MenuDeFiltro, MenuDeFiltroVarios } from '../../../dp/MenuDeFiltro';
import { imprimirEtiquetasDosLugares } from '../imprimirFileiras';
import type { ArquivoNovo } from '../useArquivoNovo';
import { useImpressao } from '../useImpressao';
import { BotaoCadastrar } from './pecas';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SITUACOES = [{ valor: 'no-lugar', rotulo: 'No lugar' }, { valor: 'envelope-fora', rotulo: 'Envelope retirado' }, { valor: 'retirada', rotulo: 'Caixa retirada' }, { valor: 'devolvida', rotulo: 'Com o cliente' }, { valor: 'todas', rotulo: 'Todas' }];

/** A estante da fileira aberta aparece ao lado da lista? (a prateleira escrita no endereço pode não existir na sala) */
export const temEstanteAoLado = (vm: ArquivoNovo): boolean => vm.cabeEstanteAoLado && !!vm.lugar && vm.mapa.prateleiras.includes(vm.lugar.prateleira);

export function BarraDoArquivo({ vm }: { vm: ArquivoNovo }) {
  const { vista, lugar, estreita } = vm;
  const naLista = vista === 'lista';
  const foraDaSala = !!lugar || naLista || vista === 'soltas';
  const local = lugar ? af.rotuloDoLugar(lugar) : '';
  const barra = useRef<HTMLDivElement>(null);
  // o que a pessoa tocou sumiu com a vista de antes (ou, no celular, na ponta da sala): o teclado continua daqui, e não do começo do site
  useEffect(() => {
    if (foraDaSala && (!document.activeElement || document.activeElement === document.body)) barra.current?.focus({ preventScroll: true });
  }, [foraDaSala, vista, local]);

  // no celular a fileira não tem o botão (é uma linha só), com a câmera o lugar principal é do Ler QR code, e na busca ele
  // ficaria entre a pergunta e a resposta: nos três, vai para o ⋯
  const cadastrarNaBarra = !estreita || (!lugar && !vm.temCamera && vista !== 'busca');
  const cadastrar = cadastrarNaBarra && <BotaoCadastrar vm={vm} rotulo={rotuloDeCadastrar(vm)} />;
  const mais = <MaisOpcoes vm={vm} comCadastrar={!cadastrarNaBarra} />;
  return (
    <div ref={barra} tabIndex={-1} className="tarefas-barra-topo dp-filtros-linha afn-barra">
      {foraDaSala && <button type="button" className="btn btn-outline afn-voltar" title="Voltar às prateleiras" onClick={vm.verPrateleiras}><Icone nome="chevronLeft" />Voltar</button>}
      {estreita && lugar ? (
        <>
          <Vizinha vm={vm} para={vm.anterior} />
          <Vizinha vm={vm} para={vm.proxima} depois />
          {mais}
        </>
      ) : (
        <>
          <Busca key="busca" vm={vm} />
          {estreita && mais}
          {lugar && !temEstanteAoLado(vm) && <Setas vm={vm} />}
          {naLista && <Filtros vm={vm} />}
          {estreita ? cadastrar : <div className="afn-barra-acoes">{cadastrar}{mais}</div>}
        </>
      )}
      <span className="sr-only" role="status">{local}</span>
    </div>
  );
}

const rotuloDeCadastrar = (vm: ArquivoNovo) => (vm.lugar ? 'Cadastrar aqui' : 'Cadastrar');

/** escolhido nos menus da lista (o texto tem o × dele) */
const temEscolha = (f: af.FiltroDoArquivo) => !!(f.departamento || f.anos?.length || f.mes != null || f.situacao !== af.FILTRO_VAZIO.situacao);

/** onde o campo encolhe (celular, janela até 1279 px, filtro escolhido) a dica inteira sairia cortada */
function dicaDoCampo({ vista, estreita, media, filtro }: ArquivoNovo): string {
  if (vista === 'lista') return estreita || media || temEscolha(filtro) ? 'Código, nome ou lugar' : 'Código, nome, lugar ou observação';
  return estreita ? 'Ex.: 565 03/2026' : af.DICA_DA_BUSCA;
}

function Busca({ vm }: { vm: ArquivoNovo }) {
  const campo = useRef<HTMLInputElement>(null);
  const naLista = vm.vista === 'lista';
  const limpar = () => { vm.mudarBusca(''); campo.current?.focus(); };
  return (
    <label className="busca-curta afn-busca">
      <Icone nome="search" />
      <input ref={campo} type="text" value={vm.textoDaBusca} onChange={e => vm.mudarBusca(e.target.value)} autoComplete="off" enterKeyHint="search" autoFocus={vm.focarNaBusca}
        placeholder={dicaDoCampo(vm)} aria-label={naLista ? 'Filtrar as caixas por texto' : 'Buscar uma empresa, um envelope ou um lugar'}
        onKeyDown={e => {
          if (e.key === 'Enter') vm.enterNaBusca();
          if (e.key === 'Escape' && vm.textoDaBusca) { e.preventDefault(); vm.mudarBusca(''); }
        }} />
      {vm.textoDaBusca && <button type="button" title="Limpar a busca" aria-label="Limpar a busca" onClick={limpar}><Icone nome="x" /></button>}
    </label>
  );
}

function Setas({ vm }: { vm: ArquivoNovo }) {
  const { anterior, proxima } = vm;
  return (
    <>
      <BotaoIcone icone="chevronLeft" titulo={anterior ? 'Fileira anterior: ' + af.rotuloDoLugar(anterior) : 'Não há fileira anterior'} disabled={!anterior} onClick={() => { if (anterior) vm.verFileira(anterior, true); }} />
      <BotaoIcone icone="chevronRight" titulo={proxima ? 'Próxima fileira: ' + af.rotuloDoLugar(proxima) : 'Não há próxima fileira'} disabled={!proxima} onClick={() => { if (proxima) vm.verFileira(proxima, true); }} />
    </>
  );
}

/** (celular) a fileira do lado, com o nome escrito; na ponta da sala fica o espaço, para o outro botão não sair do lugar. */
function Vizinha({ vm, para, depois }: { vm: ArquivoNovo; para: af.Lugar | null; depois?: boolean }) {
  if (!para) return <span className="afn-vizinha" />;
  const rotulo = para.prateleira === vm.lugar?.prateleira ? 'Fileira ' + para.fileira : 'Prateleira ' + para.prateleira;
  return (
    <button type="button" className="btn btn-outline afn-vizinha" aria-label={(depois ? 'Próxima fileira: ' : 'Fileira anterior: ') + af.rotuloDoLugar(para)} onClick={() => vm.verFileira(para, true)}>
      {!depois && <Icone nome="chevronLeft" />}{rotulo}{depois && <Icone nome="chevronRight" />}
    </button>
  );
}

function Filtros({ vm }: { vm: ArquivoNovo }) {
  const f = vm.filtro;
  // o texto já tem o × dele: este limpa o que foi escolhido nos menus
  const escolhido = temEscolha(f);
  return (
    <>
      <MenuDeFiltro rotulo="Departamento" valor={f.departamento} mudar={v => vm.mudarFiltro({ departamento: v as af.Departamento | '' })} opcoes={af.DEPARTAMENTOS} />
      <MenuDeFiltroVarios rotulo="Ano" valores={(f.anos || []).map(String)} mudar={v => vm.mudarFiltro({ anos: v.map(Number) })} opcoes={vm.anos.map(String)} />
      <MenuDeFiltro rotulo="Mês" valor={f.mes == null ? '' : String(f.mes)} mudar={v => vm.mudarFiltro({ mes: v ? Number(v) : null })} opcoes={MESES.map((m, i) => ({ valor: String(i + 1), rotulo: m }))} />
      <MenuDeFiltro rotulo="Situação" valor={f.situacao === 'ativas' ? '' : f.situacao || 'todas'} todos="No escritório"
        mudar={v => vm.mudarFiltro({ situacao: (v === 'todas' ? '' : v || 'ativas') as af.FiltroDoArquivo['situacao'] })} opcoes={SITUACOES} />
      {escolhido && <button type="button" className="btn btn-outline" onClick={() => vm.mudarFiltro({ ...af.FILTRO_VAZIO, anos: [], texto: f.texto })}>Limpar os filtros</button>}
    </>
  );
}

function MaisOpcoes({ vm, comCadastrar }: { vm: ArquivoNovo; comCadastrar: boolean }) {
  const { gerando, imprimir } = useImpressao();
  const { lugar, vista } = vm;
  // todas mesmo: sem o filtro que ficou da última vez, como no link da sala
  const verTodas = () => { vm.limparFiltro(); vm.verLista(); };
  const comLista = !!lugar || vista === 'lista' || vista === 'soltas';
  const itens: ItemMenu[] = [
    ...(comCadastrar ? [{ rotulo: rotuloDeCadastrar(vm), icone: 'plus' as const, onClick: () => vm.abrirCadastro() }] : []),
    // no celular ele fica preso no pé da página; no tablet, aqui
    ...(vm.temCamera && !vm.estreita ? [{ rotulo: 'Ler QR code', icone: 'qrCode' as const, onClick: vm.abrirLeitor }] : []),
    ...(comLista ? [{ rotulo: 'Selecionar caixas', icone: 'checklist' as const, desabilitado: vm.selecionando || !vm.marcaveis, onClick: vm.comecarSelecao }] : []),
    ...(lugar ? [
      { rotulo: 'Conferir a fileira', icone: 'check' as const, onClick: vm.comecarConferencia },
      { rotulo: 'Imprimir a etiqueta desta fileira', icone: 'impressora' as const, desabilitado: gerando, onClick: () => void imprimir(() => imprimirEtiquetasDosLugares([lugar]), 'a etiqueta') },
      { rotulo: 'Todas as caixas', icone: 'list' as const, onClick: verTodas },
    ] : []),
    { rotulo: 'Placas e etiquetas das fileiras', icone: 'impressora', onClick: vm.abrirPlacas },
    ...(vm.exemplos ? [] : [...(lugar ? ['separador' as const] : []), { rotulo: 'Atualizar', icone: 'repeat' as const, desabilitado: vm.lendo, onClick: vm.reler }]),
  ];
  return <MenuSuspenso rotulo="" icone="mais" semSeta className="icon-btn" titulo="Mais opções do arquivo" dica="Mais opções do arquivo" direita itens={itens} />;
}
