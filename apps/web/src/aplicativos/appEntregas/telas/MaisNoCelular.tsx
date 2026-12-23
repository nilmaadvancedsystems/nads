// A aba Mais do app (01/12/2026, o Perfil do entregas.html): o cartão de quem está no app, os avisos do celular, a meta do mês,
// a versão e sair.
import { Icone } from '@nads/ui';
import { useMaisNoCelular } from './useMaisNoCelular';

export function MaisNoCelular() {
  const vm = useMaisNoCelular();
  return (
    <div className="appx-pagina">
      <section className="appx-cartao appx-perfil">
        <span className="appx-avatar grande" aria-hidden="true">{vm.nome.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()}</span>
        <div className="appx-linha-texto">
          <b>{vm.nome}</b>
          {vm.email && <small>{vm.email}</small>}
          {vm.papeis.length > 0 && <span className="appx-chips">{vm.papeis.map(p => <span key={p} className="appx-selo">{p}</span>)}</span>}
        </div>
      </section>

      {vm.versaoNova && (
        <ul className="appx-cartao appx-lista-cartao">
          <li><button type="button" onClick={vm.atualizarApp}>
            <span className="appx-feita-icone"><Icone nome="download" /></span>
            <span className="appx-linha-texto"><b>Atualizar o app</b><small>versão {vm.versaoNova} disponível (este é o {vm.versao}). Toque, baixe e instale por cima.</small></span>
            <Icone nome="chevronRight" />
          </button></li>
        </ul>
      )}

      <ul className="appx-cartao appx-lista-cartao">
        <li><div className="appx-linha-estatica">
          <span className={'appx-feita-icone' + (vm.avisosLigados ? '' : ' falha')}><Icone nome="sino" /></span>
          <span className="appx-linha-texto"><b>Avisos no celular</b><small>{vm.avisos}</small></span>
        </div></li>
        {vm.abrirDigitalizar && <li><button type="button" onClick={vm.abrirDigitalizar}>
          <span className="appx-feita-icone neutro"><Icone nome="camera" /></span>
          <span className="appx-linha-texto"><b>Digitalizar guias</b><small>fotografe as guias: vão para a pasta do cliente no Drive e para a rota</small></span>
          <Icone nome="chevronRight" />
        </button></li>}
        {vm.abrirHonorarios && <li><button type="button" onClick={vm.abrirHonorarios}>
          <span className="appx-feita-icone neutro"><Icone nome="dinheiro" /></span>
          <span className="appx-linha-texto"><b>Honorários</b><small>quem já recebeu o honorário do mês e quem falta</small></span>
          <Icone nome="chevronRight" />
        </button></li>}
        {vm.abrirMeta && <li><button type="button" onClick={vm.abrirMeta}>
          <span className="appx-feita-icone neutro"><Icone nome="alvo" /></span>
          <span className="appx-linha-texto"><b>Meta do mês</b><small>quantas entregas cada pessoa deve fazer no mês</small></span>
          <Icone nome="chevronRight" />
        </button></li>}
      </ul>

      <ul className="appx-cartao appx-lista-cartao">
        <li><button type="button" className="appx-sair" onClick={vm.sair}>
          <span className="appx-feita-icone falha"><Icone nome="logOut" /></span>
          <span className="appx-linha-texto"><b>Sair da conta</b><small>o próximo a abrir o app entra com o login dele</small></span>
        </button></li>
      </ul>

      <p className="appx-rodape">Entregas Nilma · versão {vm.versao}{vm.noApp ? '' : ' · no navegador'}</p>
    </div>
  );
}
