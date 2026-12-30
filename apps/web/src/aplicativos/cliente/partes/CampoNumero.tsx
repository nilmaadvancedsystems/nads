// O campo de um número com desenho próprio (CPF, PIS, CEP, celular): formata enquanto digita e o cursor não pula para o fim ao corrigir no
// meio (dados/digitando.ts).
import { useLayoutEffect, useRef, useState } from 'react';
import { cursorDepoisDe } from '../dados/digitando';

export function CampoNumero({ id, valor, formato, onMudar, placeholder, telefone }: {
  id: string; valor: string; formato: (v: string) => string; onMudar: (v: string) => void; placeholder: string; telefone?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const cursor = useRef<number | null>(null);
  const [, desenhar] = useState(0);
  useLayoutEffect(() => {
    if (cursor.current === null || document.activeElement !== ref.current) return;
    ref.current?.setSelectionRange(cursor.current, cursor.current);
    cursor.current = null;
  });
  return (
    <input ref={ref} id={id} type={telefone ? 'tel' : 'text'} inputMode={telefone ? 'tel' : 'numeric'} value={formato(valor)} placeholder={placeholder}
      onChange={e => {
        const novo = formato(e.target.value), ate = e.target.selectionStart ?? e.target.value.length;
        cursor.current = ate >= e.target.value.length ? novo.length : cursorDepoisDe(novo, e.target.value.slice(0, ate).replace(/\D/g, '').length);
        onMudar(novo);
        desenhar(n => n + 1); // o mesmo valor de antes também recoloca o cursor
      }} />
  );
}
