// A pré-visualização de um arquivo da Área do Cliente (12/11/2026: "quero que a pessoa tenha uma pré-visualização"): a
// guia (ou o documento do DP) aberta numa janela grande, sem baixar, com o Baixar e o × no alto. PDF em imagens, uma por
// página (o celular não mostra PDF na página), ou no visualizador do navegador se o desenho falhar; imagem como imagem; o resto (a planilha) só com o Baixar. Esc fecha (useJanela). Peça do catálogo (Janelas).
import { BotaoVivo } from './BotaoVivo';
import { Icone, useJanela } from '@nads/ui';
import { formatoPeloNome } from '../dados/biblioteca';
import { abreNaPrevia, tamanhoDito, type ArquivoDoZip } from '../dados/zip';
import { IconeDoArquivo } from './IconeDoArquivo';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ArquivoAberto { nome: string; url: string; tipo: string; /** as páginas do PDF já desenhadas (paginasDoPdf) */ paginas?: string[];
  /** o arquivo de texto (a nota em XML) */ texto?: string;
  /** o .zip ou o .rar: o que tem dentro (28/12/2026) */ zip?: { itens: ArquivoDoZip[]; abrir: (a: ArquivoDoZip) => void; baixar: (a: ArquivoDoZip) => void };
  /** aberto de dentro de um .zip: volta para a lista dele */ voltar?: () => void }

export function JanelaDoArquivo({ arquivo, onBaixar, onFechar, onAnterior, onProximo, posicao, abrindo, sub, acoes, onCompartilhar, onCopiarCodigo, onCopiarPix, falar }: {
  arquivo: ArquivoAberto; /** sem ele, é só para ver (o comprovante) */ onBaixar?: () => void; onFechar: () => void;
  /** o Compartilhar do celular e o código de barras da guia aberta (28/12/2026), quando houver */
  onCompartilhar?: () => void; onCopiarCodigo?: () => void; /** o Pix lido do QR da guia */ onCopiarPix?: () => Promise<boolean>;
  /** falar com a Sona sobre o que está aberto (28/12/2026): abre o WhatsApp já com o assunto; a equipe usa a janela sem ele */
  falar?: { rotulo: string; abrir: () => void };
  /** a linha de apoio embaixo do nome e os botões antes do Baixar (26/11/2026: a equipe usa a mesma janela nos Recebidos,
      com "código · empresa · tipo" e o Recusar) */
  sub?: string; acoes?: ReactNode;
  /** as setas (13/11/2026: "ver sem sair da lista"): o anterior e o próximo da lista; ← e → no teclado */
  onAnterior?: () => void; onProximo?: () => void; /** "3 de 37" */ posicao?: string; /** o próximo ainda carregando */ abrindo?: boolean;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, arquivo.voltar ?? onFechar);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (abrindo) return;
      if (e.key === 'ArrowLeft' && onAnterior) { e.preventDefault(); onAnterior(); }
      if (e.key === 'ArrowRight' && onProximo) { e.preventDefault(); onProximo(); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onAnterior, onProximo, abrindo]);
  const setas = !!(onAnterior || onProximo || posicao);
  // no body (12/11/2026): aberta de dentro de outra janela (a DANFE do relatório do dia), fica por cima dela
  return createPortal(
    <div className="modal-overlay cli-arquivo-fundo" onMouseDown={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={janela} className="cli-arquivo-janela" role="dialog" aria-modal="true" aria-label={'Visualizar ' + arquivo.nome}>
        <header className="cli-arquivo-topo">
          {arquivo.voltar && <button type="button" className="btn cli-arquivo-voltar" onClick={arquivo.voltar} title="Voltar para a lista"><Icone nome="chevronLeft" width={16} height={16} />Voltar</button>}
          {setas && (
            <span className="cli-arquivo-setas">
              <button type="button" className="icon-btn" disabled={!onAnterior || abrindo} onClick={onAnterior} aria-label="Documento anterior" title="Anterior (←)"><Icone nome="chevronLeft" width={16} height={16} /></button>
              {posicao && <span className="cli-arquivo-posicao">{posicao}</span>}
              <button type="button" className="icon-btn" disabled={!onProximo || abrindo} onClick={onProximo} aria-label="Próximo documento" title="Próximo (→)"><Icone nome="chevronRight" width={16} height={16} /></button>
            </span>
          )}
          {sub ? <span className="cli-arquivo-nome"><b title={arquivo.nome}>{arquivo.nome}</b><span className="hint" style={{ display: 'block', margin: 0 }}>{sub}</span></span>
            : <b className="cli-arquivo-nome" title={arquivo.nome}>{arquivo.nome}</b>}
          {acoes}
          {onCopiarPix && <BotaoVivo key={arquivo.nome} className="btn cli-arquivo-pix" fazer={onCopiarPix} title="Copiar o Pix copia e cola" icone="pix" rotulo="Copiar Pix" feito="Copiado" />}
          {onCopiarCodigo && <button type="button" className="btn cli-arquivo-codigo" onClick={onCopiarCodigo} title="Copiar o código de barras" aria-label="Copiar o código de barras"><Icone nome="barras" width={16} height={16} /><span>Copiar código</span></button>}
          {onCompartilhar && <button type="button" className="icon-btn" onClick={onCompartilhar} aria-label="Compartilhar" title="Compartilhar"><Icone nome="aviao" width={16} height={16} /></button>}
          {onBaixar && <button type="button" className="btn btn-primary" onClick={onBaixar}><Icone nome="download" width={16} height={16} />Baixar</button>}
          <button type="button" className="icon-btn cli-arquivo-fechar" onClick={onFechar} aria-label="Fechar" title="Fechar"><Icone nome="x" width={16} height={16} /></button>
        </header>
        <CorpoDoArquivo arquivo={arquivo} abrindo={abrindo} />
        {falar && <footer className="cli-arquivo-pe"><button type="button" onClick={falar.abrir}>{falar.rotulo}</button></footer>}
      </div>
    </div>,
    document.body,
  );
}

/** O arquivo em si, sem a janela: também no painel do Drive da equipe, ao lado da lista (31/12/2026). */
export function CorpoDoArquivo({ arquivo, abrindo }: { arquivo: ArquivoAberto; abrindo?: boolean }) {
  return (
    <div className={'cli-arquivo-corpo' + (abrindo ? ' abrindo' : '')}>
      {arquivo.zip ? <DentroDoZip zip={arquivo.zip} /> : arquivo.texto !== undefined ? <pre className="cli-arquivo-texto" tabIndex={0}>{arquivo.texto}</pre> : arquivo.paginas?.length ? (
        <div className="cli-arquivo-paginas">
          {arquivo.paginas.map((src, i) => <img key={i} src={src} alt={'Página ' + (i + 1) + ' de ' + arquivo.nome} />)}
        </div>
      ) : arquivo.tipo === 'application/pdf' ? <iframe src={arquivo.url + '#toolbar=0&navpanes=0'} title={arquivo.nome} />
        : arquivo.tipo.startsWith('image/') ? <img src={arquivo.url} alt={arquivo.nome} />
        : <p className="hint">Este arquivo não abre aqui. Use o Baixar.</p>}
    </div>
  );
}

const MAXIMO_NA_LISTA = 300;

/** A lista do que tem no .zip ou no .rar: tocar abre a prévia (ou baixa, quando não tem prévia), com o Baixar de cada um. */
function DentroDoZip({ zip }: { zip: NonNullable<ArquivoAberto['zip']> }) {
  if (!zip.itens.length) return <p className="hint">Não tem nenhum arquivo dentro.</p>;
  return (
    <div className="cli-zip">
      <p className="cli-zip-n">{zip.itens.length === 1 ? '1 arquivo' : zip.itens.length + ' arquivos'}</p>
      <ul>
        {zip.itens.slice(0, MAXIMO_NA_LISTA).map((a, i) => (
          <li key={a.id}>
            {a.pasta && a.pasta !== zip.itens[i - 1]?.pasta && <p className="cli-zip-pasta"><Icone nome="pastaAberta" width={15} height={15} />{a.pasta.replaceAll('/', ' › ')}</p>}
            <div>
              <button type="button" className="cli-zip-abre" onClick={() => zip.abrir(a)} title={(abreNaPrevia(a.nome) ? 'Ver ' : 'Baixar ') + a.nome}>
                <IconeDoArquivo formato={formatoPeloNome(a.nome)} tamanho={28} /><b>{a.nome}</b><span>{tamanhoDito(a.tamanho)}</span>
              </button>
              <button type="button" className="icon-btn" onClick={() => zip.baixar(a)} title="Baixar" aria-label={'Baixar ' + a.nome}><Icone nome="download" width={16} height={16} /></button>
            </div>
          </li>
        ))}
      </ul>
      {zip.itens.length > MAXIMO_NA_LISTA && <p className="hint">Mostrando os primeiros {MAXIMO_NA_LISTA}. Para ver todos, use o Baixar.</p>}
    </div>
  );
}
