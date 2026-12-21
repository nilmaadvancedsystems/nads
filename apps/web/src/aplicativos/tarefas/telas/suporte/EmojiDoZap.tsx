// O emoji Fluent 3D na tela do WhatsApp (21/12/2026): a imagem do tamanho da letra, com o caractere no alt; se a imagem não vier,
// volta o caractere do sistema sem quebrar. O campo de digitar fica texto puro. Copiar o texto selecionado leva o caractere: o
// Selection.toString() do Chrome deixa a imagem de fora, então o "copy" troca cada imagem pelo alt.
import { useMemo, useState } from 'react';
import { emojisDoTexto, enderecoDoEmoji } from './emojiFluent';

/** os arquivos que já falharam não são pedidos de novo */
const falharam = new Set<string>();

function copiarComEmojis(e: ClipboardEvent) {
  const sel = getSelection();
  if (!e.clipboardData || !sel || sel.isCollapsed || !sel.rangeCount) return;
  const caixa = document.createElement('div');
  for (let i = 0; i < sel.rangeCount; i++) caixa.append(sel.getRangeAt(i).cloneContents());
  const imgs = caixa.querySelectorAll<HTMLImageElement>('img.zap-emoji');
  if (!imgs.length) return;
  imgs.forEach(img => img.replaceWith(img.alt));
  // fora da tela, só para o innerText manter as quebras de linha
  caixa.style.cssText = 'position:fixed;left:-9999px;top:0;white-space:pre-wrap;';
  document.body.append(caixa);
  const texto = caixa.innerText;
  caixa.remove();
  e.clipboardData.setData('text/plain', texto);
  e.clipboardData.setData('text/html', caixa.innerHTML);
  e.preventDefault();
}
if (typeof document !== 'undefined') document.addEventListener('copy', copiarComEmojis);

export function EmojiFluent({ emoji, arquivo }: { emoji: string; arquivo: string }) {
  const [falhou, setFalhou] = useState(() => falharam.has(arquivo));
  if (falhou) return <>{emoji}</>;
  return <img className="zap-emoji" src={enderecoDoEmoji(arquivo)} alt={emoji} draggable={false} loading="lazy" onError={() => { falharam.add(arquivo); setFalhou(true); }} />;
}

/** o texto com os emojis trocados pelas imagens */
export function ComEmojis({ texto }: { texto: string }) {
  const pedacos = useMemo(() => emojisDoTexto(texto), [texto]);
  return <>{pedacos.map((p, i) => (typeof p === 'string' ? p : <EmojiFluent key={i} emoji={p.emoji} arquivo={p.arquivo} />))}</>;
}
