// O quadro "SOLTE OS ARQUIVOS AQUI" da janela "Enviar para o Claudio Secretário": solta ou clica e escolhe; com arquivos já
// escolhidos, vira uma linha. Na tela do Drive ele saiu (31/12/2026: "já tem Enviar, remove isso"): lá, arrastar abre a janela.
import { Icone } from '@nads/ui';
import { useRef, useState, type DragEvent } from 'react';

export function SolteAqui({ arrastando, aoReceber, tamanho, titulo, texto }: {
  /** há arquivo sendo arrastado pela página */
  arrastando: boolean;
  aoReceber: (fs: File[]) => void;
  /** medio: a janela vazia; linha: a janela com arquivos já escolhidos */
  tamanho: 'medio' | 'linha';
  titulo: string;
  texto?: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [emCima, setEmCima] = useState(false);
  const temArquivos = (ev: DragEvent) => Array.from(ev.dataTransfer.types).includes('Files');
  return (
    <>
      <button type="button" className={'drive-solte ' + tamanho + (arrastando || emCima ? ' chamando' : '') + (emCima ? ' em-cima' : '')} onClick={() => campo.current?.click()}
        onDragOver={ev => { if (temArquivos(ev)) { ev.preventDefault(); setEmCima(true); } }}
        onDragLeave={ev => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setEmCima(false); }}
        onDrop={ev => { setEmCima(false); if (temArquivos(ev)) { ev.preventDefault(); aoReceber(Array.from(ev.dataTransfer.files)); } }}>
        <Icone nome={tamanho === 'linha' ? 'plus' : 'upload'} />
        <b>{titulo}</b>
        {texto && <span>{texto}</span>}
      </button>
      <input ref={campo} type="file" multiple hidden aria-hidden="true" tabIndex={-1} onChange={ev => { const fs = Array.from(ev.target.files ?? []); ev.target.value = ''; if (fs.length) aoReceber(fs); }} />
    </>
  );
}
