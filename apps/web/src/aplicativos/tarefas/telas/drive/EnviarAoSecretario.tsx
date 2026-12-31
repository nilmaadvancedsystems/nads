// A janela "Enviar arquivos" do Drive (30/12/2026, Vitor: "bem ituitivo para uma crianca de 12 anos usar"), refeita em
// 31/12/2026 ("aumenta isso pros lados e coloca a função de enviar junto", "retrabalha o visual disso"): larga, com o envio à
// esquerda (soltar os arquivos e, se souber, o cliente e o mês) e o histórico à direita. Enviou: a janela continua aberta e o
// arquivo aparece no histórico, subindo. O robô grava, e a próxima rodada do Claudio Secretário põe cada um na pasta certa.
import { Icone, useJanela } from '@nads/ui';
import { useRef, useState, type DragEvent } from 'react';
import { Historico } from './SeusEnvios';
import { SolteAqui } from './SolteAqui';
import type { VmEnvio } from './useEnvioAoSecretario';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** O cliente pela busca (Vitor, 30/11/2026: o <select> do navegador fora do padrão): o código ou o nome; a lista só aparece ao digitar. */
function BuscaDeCliente({ vm }: { vm: VmEnvio }) {
  const [q, setQ] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const achadas = q.trim() ? vm.achadasPara(q).slice(0, 8) : [];
  const escolher = (id: string) => { vm.adicionarCliente(id); setQ(''); campo.current?.focus(); };
  return (
    <div className="envio-busca">
      <label className="busca-curta larga">
        <Icone nome="search" width={16} height={16} />
        <input ref={campo} type="text" value={q} onChange={ev => setQ(ev.target.value)} placeholder="Digite o código ou o nome do cliente" aria-label="Buscar o cliente por código ou nome" autoComplete="off"
          onKeyDown={ev => { if (ev.key === 'Enter' && achadas[0]) { ev.preventDefault(); escolher(achadas[0].id); } }} />
      </label>
      {q.trim() !== '' && (
        <div className="envio-busca-lista" role="listbox" aria-label="Clientes encontrados">
          {achadas.map(c => (
            <button key={c.id} type="button" className="popover-item" role="option" aria-selected={false} onClick={() => escolher(c.id)}>
              <span className="popover-texto">{c.rotulo}</span>
            </button>
          ))}
          {!achadas.length && <p className="hint">Nenhum cliente com esse nome ou código.</p>}
        </div>
      )}
      {vm.clientesEscolhidos.length > 0 && (
        <ul className="envio-escolhidos">
          {vm.clientesEscolhidos.map(c => (
            <li key={c.id}>
              <Icone nome="check" />
              <span className="envio-nome" title={c.rotulo}>{c.rotulo}</span>
              <button type="button" className="explorador-btn" aria-label={'Tirar ' + c.rotulo} title="Tirar" onClick={() => vm.tirarCliente(c.id)}><Icone nome="x" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Os meses (Vitor, 30/11/2026: "um selecionar meses multiplos de uma vez só"): o ano e os 12 meses à vista, cada toque marca ou desmarca. */
function GradeDeMeses({ vm }: { vm: VmEnvio }) {
  const [ano, setAno] = useState(() => Number((vm.meses[0] || String(new Date().getFullYear())).slice(0, 4)));
  return (
    <div className="envio-campo">
      <div className="envio-rotulo">
        <span>Mês <small>opcional</small></span>
        <span className="envio-ano">
          <button type="button" className="explorador-btn" aria-label="Ano anterior" onClick={() => setAno(a => a - 1)}><Icone nome="chevronLeft" /></button>
          <b aria-live="polite">{ano}</b>
          <button type="button" className="explorador-btn" aria-label="Próximo ano" onClick={() => setAno(a => a + 1)}><Icone nome="chevronRight" /></button>
        </span>
      </div>
      <div className="seletor-mes-grade">
        {MESES.map((nome, i) => {
          const v = ano + '-' + String(i + 1).padStart(2, '0');
          const marcado = vm.meses.includes(v);
          return (
            <button key={nome} type="button" className={'seletor-mes-item' + (marcado ? ' active' : '')} aria-pressed={marcado} onClick={() => vm.alternarMes(v)}>{nome}</button>
          );
        })}
      </div>
    </div>
  );
}

export function EnviarAoSecretario({ vm, abrirDestino }: { vm: VmEnvio; abrirDestino: (codigo: string, subpasta: string) => boolean }) {
  const [arrastando, setArrastando] = useState(false);
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela)
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fechar, vm.aberto);
  if (!vm.aberto) return null;
  const temArquivos = (ev: DragEvent) => Array.from(ev.dataTransfer.types).includes('Files');
  const tem = vm.arquivos.length > 0;

  return (
    // soltar em qualquer ponto da janela vale (fora do botão o navegador abriria o arquivo no lugar do nads)
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) vm.fechar(); }}
      onDragOver={ev => { if (temArquivos(ev)) { ev.preventDefault(); setArrastando(true); } }}
      onDragLeave={ev => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setArrastando(false); }}
      onDrop={ev => {
        setArrastando(false);
        // o botão já recebeu
        if (ev.defaultPrevented || !temArquivos(ev)) return;
        ev.preventDefault();
        vm.adicionar(Array.from(ev.dataTransfer.files));
      }}>
      <div ref={janela} className="modal envio-janela" role="dialog" aria-modal="true" aria-labelledby="envioTitulo">
        <h3 id="envioTitulo">Enviar arquivos</h3>
        <div className="envio-corpo">
          <div className="envio-novo">
            <div className="envio-campo">
              <SolteAqui arrastando={arrastando} aoReceber={vm.adicionar} tamanho={tem ? 'linha' : 'medio'}
                titulo={tem ? 'Colocar mais arquivos' : arrastando ? 'Pode soltar' : 'Solte os arquivos aqui'} texto={tem ? '' : 'ou clique para escolher. Até ' + vm.maxArquivos + ' por vez, ' + vm.limite + ' cada.'} />
              {tem && (
                <ul className="envio-lista">
                  {vm.arquivos.map((a, i) => (
                    <li key={a.nome + i} className={a.problema ? 'com-problema' : undefined}>
                      <Icone nome="arquivo" className="drive-ico" />
                      <span className="envio-nome" title={a.nome}>{a.nome}</span>
                      <span className="fraco">{a.problema ? 'não vai: ' + a.problema : a.tamanho}</span>
                      <button type="button" className="explorador-btn" aria-label={'Tirar ' + a.nome} title="Tirar" onClick={() => vm.tirarArquivo(i)}><Icone nome="x" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="envio-campo">
              <div className="envio-rotulo"><span>Cliente <small>opcional</small></span></div>
              <BuscaDeCliente vm={vm} />
            </div>
            <GradeDeMeses vm={vm} />
            <p className="envio-onde">
              <Icone nome={vm.automatico ? 'robo' : 'pasta'} className={'drive-ico' + (vm.automatico ? '' : ' pasta')} />
              <span>{vm.automatico ? 'Em branco, o Claudio Secretário descobre o cliente e o mês sozinho.' : vm.ondeEmPalavras + '.'}</span>
            </p>
            {vm.temGrande && <p className="hint">Arquivo grande leva alguns minutos para subir. Deixe esta aba aberta até terminar.</p>}
          </div>
          <Historico vm={vm} abrirDestino={abrirDestino} />
        </div>
        <div className="modal-actions">
          <span className="envio-resumo">{vm.resumo || (vm.exemplos ? 'Dados de exemplo: nada vai para o Drive.' : '')}</span>
          <button type="button" className="btn btn-outline" onClick={vm.fechar}>Fechar</button>
          <button type="button" className="btn btn-primary envio-enviar" disabled={!vm.podeEnviar} onClick={() => void vm.enviar()}>
            <Icone nome="upload" />{vm.subindo ? 'Enviando…' : tem && !vm.quantos ? 'Nenhum arquivo pode ir' : 'Enviar' + (vm.quantos > 1 ? ' ' + vm.quantos + ' arquivos' : '')}
          </button>
        </div>
      </div>
    </div>
  );
}
