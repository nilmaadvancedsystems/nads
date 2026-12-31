// O botão grande do Drive, acima do Seus envios (30/12/2026: "remove esse arquivador e coloca um botao bem grande, SOLTE O ARQUIVO AQUI"):
// solta ou clica e abre a janela "Enviar para o Claudio Secretário" (30/12/2026, o Vitor: "Sim, abre a janela"). A mesma peça
// recebe os arquivos dentro da janela (tamanho médio) e, com arquivos já escolhidos, vira uma linha.
import { Icone } from '@nads/ui';
import { useRef, useState, type DragEvent } from 'react';

export function SolteAqui({ arrastando, aoReceber, aoClicar, tamanho = 'grande', titulo = 'SOLTE O ARQUIVO AQUI', texto = 'Colocando os arquivos aqui, eles são armazenados automaticamente' }: {
  /** há arquivo sendo arrastado pela página */
  arrastando: boolean;
  aoReceber: (fs: File[]) => void;
  /** o que o clique faz; sem isto, abre a escolha de arquivos */
  aoClicar?: () => void;
  /** faixa: o do Drive, deitado em cima da lista (31/12/2026: "repensa pra esticar" a lista); medio: o da janela; linha: a janela com arquivos já escolhidos */
  tamanho?: 'grande' | 'faixa' | 'medio' | 'linha';
  titulo?: string;
  texto?: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [emCima, setEmCima] = useState(false);
  const temArquivos = (ev: DragEvent) => Array.from(ev.dataTransfer.types).includes('Files');
  return (
    <>
      <button type="button" className={'drive-solte' + (tamanho === 'grande' ? '' : ' ' + tamanho) + (arrastando || emCima ? ' chamando' : '') + (emCima ? ' em-cima' : '')} onClick={() => (aoClicar ? aoClicar() : campo.current?.click())}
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
