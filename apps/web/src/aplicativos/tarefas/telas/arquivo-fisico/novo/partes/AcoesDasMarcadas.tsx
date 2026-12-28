import type { ReactNode } from 'react';

/** Com alguma marcada: quantas são, os botões de quem usa (children) e o de desmarcar. */
export function AcoesDasMarcadas({ quantas, texto, desmarcar, rotuloDeDesmarcar = 'Desmarcar', children }: {
  quantas: number;
  /** "3 marcadas", "3 marcados" */
  texto: string;
  desmarcar: () => void;
  rotuloDeDesmarcar?: string;
  children: ReactNode;
}) {
  if (!quantas) return null;
  return (
    <div className="afn-marcadas" role="group" aria-label={texto}>
      <span role="status">{texto}</span>
      {children}
      <button type="button" className="btn btn-ghost btn-sm" onClick={desmarcar}>{rotuloDeDesmarcar}</button>
    </div>
  );
}
