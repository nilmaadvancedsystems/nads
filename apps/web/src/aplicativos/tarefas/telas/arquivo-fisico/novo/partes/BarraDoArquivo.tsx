// A linha de cima da página das prateleiras: a busca (sempre no mesmo lugar, para não perder o cursor quando a tela muda), o
// que é próprio de cada vista e o menu do que se usa pouco.
import { arquivoFisico as af } from '@nads/core';
import { BotaoIcone, Icone, MenuSuspenso, type ItemMenu } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { MenuDeFiltro, MenuDeFiltroVarios } from '../../../dp/MenuDeFiltro';
import { imprimirEtiquetasDosLugares } from '../imprimirFileiras';
import type { ArquivoNovo } from '../useArquivoNovo';
import { BotaoCadastrar } from './pecas';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SITUACOES = [{ valor: 'no-lugar', rotulo: 'No lugar' }, { valor: 'envelope-fora', rotulo: 'Envelope fora' }, { valor: 'retirada', rotulo: 'Retirada' }, { valor: 'devolvida', rotulo: 'Com o cliente' }, { valor: 'todas', rotulo: 'Todas' }];

export function BarraDoArquivo({ vm }: { vm: ArquivoNovo }) {
  const { vista, lugar, anterior, proxima } = vm;
  const naLista = vista === 'lista';
  const voltavel = vista === 'fileira' || naLista || vista === 'soltas';
  const voltar = useRef<HTMLButtonElement>(null);
  // o botão tocado sumiu com a vista de antes: o foco do teclado vai para o Voltar (quem está digitando não perde o cursor)
  useEffect(() => {
    if (voltavel && (!document.activeElement || document.activeElement === document.body)) voltar.current?.focus({ preventScroll: true });
  }, [voltavel, vista]);
  return (
    <div className={'tarefas-barra-topo dp-filtros-linha afn-barra' + (voltavel ? ' afn-barra-voltar' : '')}>
      {voltavel && <button ref={voltar} type="button" className="btn btn-outline" onClick={vm.verPrateleiras}><Icone nome="chevronLeft" width={16} height={16} />Prateleiras</button>}
      {lugar && (
        <div className="afn-lugar">
          <h3 className="dp-titulo" aria-live="polite">{af.rotuloDoLugar(lugar)}</h3>
          <BotaoIcone icone="chevronLeft" titulo={anterior ? 'Fileira anterior: ' + af.rotuloDoLugar(anterior) : 'Não há fileira anterior'} disabled={!anterior} onClick={() => { if (anterior) vm.verFileira(anterior, true); }} />
          <BotaoIcone icone="chevronRight" titulo={proxima ? 'Próxima fileira: ' + af.rotuloDoLugar(proxima) : 'Não há próxima fileira'} disabled={!proxima} onClick={() => { if (proxima) vm.verFileira(proxima, true); }} />
        </div>
      )}
      <label className="busca-curta dp-busca-larga">
        <Icone nome="search" />
        <input type="text" value={vm.textoDaBusca} onChange={e => vm.mudarBusca(e.target.value)} autoComplete="off" enterKeyHint="search"
          placeholder={naLista ? 'Código, nome, local ou observação' : 'Código ou nome, 565 03/2026, P4-F2'} aria-label={naLista ? 'Filtrar as caixas por texto' : 'Buscar uma empresa, um envelope ou um lugar'}
          onKeyDown={e => {
            if (e.key === 'Enter') vm.enterNaBusca();
            if (e.key === 'Escape' && vm.textoDaBusca) { e.preventDefault(); vm.mudarBusca(''); }
          }} />
      </label>
      {vista === 'busca' && <button type="button" className="btn btn-ghost dp-limpar" onClick={() => vm.mudarBusca('')}>Limpar</button>}
      {naLista && <Filtros vm={vm} />}
      <span className="tarefas-barra-espaco" />
      <div className="afn-barra-acoes">
        {!voltavel && <BotaoCadastrar vm={vm} />}
        <MenuSuspenso rotulo="" icone="mais" semSeta className="icon-btn" titulo="Mais opções do arquivo" dica="Mais opções do arquivo" direita itens={itensDoMenu(vm)} />
      </div>
    </div>
  );
}

function Filtros({ vm }: { vm: ArquivoNovo }) {
  const f = vm.filtro;
  return (
    <>
      <MenuDeFiltro rotulo="Departamento" valor={f.departamento} mudar={v => vm.mudarFiltro({ departamento: v as af.Departamento | '' })} opcoes={af.DEPARTAMENTOS} />
      <MenuDeFiltroVarios rotulo="Ano" valores={(f.anos || []).map(String)} mudar={v => vm.mudarFiltro({ anos: v.map(Number) })} opcoes={vm.anos.map(String)} />
      <MenuDeFiltro rotulo="Mês" valor={f.mes == null ? '' : String(f.mes)} mudar={v => vm.mudarFiltro({ mes: v ? Number(v) : null })} opcoes={MESES.map((m, i) => ({ valor: String(i + 1), rotulo: m }))} />
      <MenuDeFiltro rotulo="Situação" valor={f.situacao === 'ativas' ? '' : f.situacao || 'todas'} todos="No escritório"
        mudar={v => vm.mudarFiltro({ situacao: (v === 'todas' ? '' : v || 'ativas') as af.FiltroDoArquivo['situacao'] })} opcoes={SITUACOES} />
      {vm.filtrando && <button type="button" className="btn btn-ghost dp-limpar" onClick={vm.limparFiltro}>Limpar</button>}
    </>
  );
}

function itensDoMenu(vm: ArquivoNovo): ItemMenu[] {
  const { lugar } = vm;
  return [
    ...(vm.temCamera ? [{ rotulo: 'Ler QR code', icone: 'qrCode' as const, onClick: vm.abrirLeitor }] : []),
    ...(vm.vista === 'lista' ? [] : [{ rotulo: 'Todas as caixas', icone: 'list' as const, onClick: vm.verLista }]),
    ...(lugar ? [{ rotulo: 'Imprimir a etiqueta desta fileira', icone: 'impressora' as const, onClick: () => void imprimirEtiquetasDosLugares([lugar]) }] : []),
    { rotulo: 'Placas e etiquetas das fileiras', icone: 'impressora', onClick: vm.abrirPlacas },
    ...(vm.exemplos ? [] : ['separador' as const, { rotulo: 'Ler as caixas de novo', icone: 'repeat' as const, desabilitado: vm.lendo, onClick: vm.reler }]),
  ];
}
