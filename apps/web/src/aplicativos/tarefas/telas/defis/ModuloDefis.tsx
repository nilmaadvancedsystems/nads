// O módulo DEFIS (07/12/2026: "pode fazer no estilo normal da planilha da defis mesmo"): a empresa,
// o ano e as abas na barra; embaixo, a própria planilha que se baixa, como uma folha de papel: sem as réguas do Excel (as
// letras e os números; "ficou meio estranho com as barras") e encaixada na largura da tela. Só as peças do catálogo.
import { BotaoAcao, BotaoIcone, Icone, Segmentado, useCarregando, Vazio } from '@nads/ui';
import type { entregas } from '@nads/core';
import { useEffect, useRef, useState } from 'react';
import { Folha } from '../drive/VisualizadorDePlanilha';
import { EmpresaDaBarra } from '../fiscal/partes/EmpresaDaBarra';
import { ListaDasEmpresas } from '../fiscal/partes/ListaDasEmpresas';
import { JanelaDoDigitado } from './JanelaDoDigitado';
import { useModuloDefis } from './useModuloDefis';
import './defis.css';

/** menor que isso não dá para ler: a aba larga (a DRE) fica no tamanho normal e rola para o lado */
const MENOR_ZOOM = 0.55;
/** em volta da folha, dos dois lados */
const MARGEM = 32;

function Papel({ aba, editavel, noCampo, aoEditar }: { aba: entregas.AbaDaPlanilha; editavel: (endereco: string) => boolean; noCampo: (endereco: string) => string | undefined; aoEditar: (endereco: string, texto: string) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    if (!caixa.current) return;
    const olho = new ResizeObserver(([x]) => setLargura(x.contentRect.width));
    olho.observe(caixa.current);
    return () => olho.disconnect();
  }, []);
  const cabe = largura ? (largura - MARGEM) / aba.colunas.reduce((t, c) => t + c.largura, 0) : 1;
  const zoom = cabe < MENOR_ZOOM ? 1 : Math.min(1.25, cabe);
  return (
    <div ref={caixa} className="planilha-folha defis-mesa" tabIndex={0} aria-label={'Planilha: ' + aba.nome}>
      <div className="defis-folha" style={{ zoom }}><Folha aba={aba} semReguas editavel={editavel} noCampo={noCampo} aoEditar={aoEditar} /></div>
    </div>
  );
}

export function ModuloDefis() {
  const vm = useModuloDefis();
  useCarregando(vm.carregando);
  // na tela cheia: Esc sai e a página de trás não rola
  const { cheia, sairDaCheia, digitando } = vm;
  useEffect(() => {
    if (!cheia) return;
    // com a janela de digitar aberta, o Esc é dela
    const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !digitando) sairDaCheia(); };
    window.addEventListener('keydown', tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = antes; };
    // sairDaCheia muda a cada desenho, mas faz sempre o mesmo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cheia, digitando]);

  // as abas e os botões: na barra da página e, na tela cheia, no alto da folha
  const controles = vm.aba && (
    <>
      <Segmentado valor={vm.aba.nome} onMudar={vm.setAba} opcoes={vm.abas.map(a => ({ valor: a.nome, rotulo: a.nome }))} />
      <span className="tarefas-barra-espaco" />
      <button type="button" className="btn btn-outline" onClick={vm.abrirDigitar}><Icone nome="lapis" width={14} height={14} />Aluguel e parcelamento</button>
      <BotaoIcone icone={cheia ? 'minimizar' : 'maximizar'} titulo={cheia ? 'Sair da tela cheia (Esc)' : 'Ver a planilha em tela cheia'} onClick={vm.alternarCheia} />
      <button type="button" className="btn btn-outline" disabled={!vm.podeBaixar} onClick={vm.baixar}><Icone nome="download" width={14} height={14} />Baixar em Excel</button>
      <BotaoAcao disabled={!vm.podeBaixar} onClick={() => void vm.baixarParaOCliente()}><Icone nome="download" width={14} height={14} />PDF para o cliente</BotaoAcao>
    </>
  );
  return (
    <section className="fc">
      <div className="tarefas-barra-topo fc-topo">
        <EmpresaDaBarra vm={vm} id="defis-empresas" comLista />
        <Segmentado valor={String(vm.ano)} onMudar={vm.setAno} opcoes={vm.anos.map(a => ({ valor: a, rotulo: a }))} />
        {!cheia && controles}
      </div>
      {vm.aba && <p className="hint defis-nota">{vm.nota}</p>}
      {vm.codigo == null ? (
        <ListaDasEmpresas empresas={vm.paraEscolher} busca={vm.busca} escolher={vm.escolher} titulo="Empresas do Simples" dica={'clique para abrir a DEFIS de ' + vm.ano} />
      ) : vm.erro ? (
        <div className="card fc-cartao"><Vazio icone="fileSearch" titulo="Não deu para montar a planilha" texto={vm.erro} /></div>
      ) : !vm.aba ? (
        !vm.carregando && <div className="card fc-cartao"><Vazio icone="fileSearch" titulo={'Sem balancete de ' + vm.ano} texto="O robô ainda não salvou o balancete do Alterdata desta empresa neste ano." /></div>
      ) : (
        <div className={'defis-papel' + (cheia ? ' cheia' : '')}>
          {cheia && <div className="tarefas-barra-topo defis-barra">{controles}</div>}
          <Papel key={vm.aba.nome} aba={vm.aba} editavel={endereco => vm.digitavel(vm.aba!.nome, endereco)} noCampo={endereco => vm.noCampo(vm.aba!.nome, endereco)} aoEditar={(endereco, texto) => void vm.editarCelula(vm.aba!.nome, endereco, texto)} />
        </div>
      )}
      {vm.digitando && vm.codigo != null && <JanelaDoDigitado key={vm.codigo + '_' + vm.ano} codigo={vm.codigo} ano={vm.ano} empresa={vm.nomeDaEmpresa} doAlterdata={vm.doAlterdata} fechar={vm.fecharDigitar} />}
    </section>
  );
}
