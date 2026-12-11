// O seletor (<select>) das listas grandes (10/12/2026, o nads travando): fechado, leva só a opção escolhida; as outras entram
// quando a pessoa vai abrir (o mouse aperta, ou o foco chega pelo Tab), antes de o navegador mostrar o menu. Numa lista de 500
// linhas com 20 opções, são 10 mil elementos a menos na página.
import { useState, type ReactNode, type SelectHTMLAttributes } from 'react';
import { flushSync } from 'react-dom';

export function SeletorLeve({ value, rotulo, opcoes, ...resto }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'children' | 'onPointerDown' | 'onFocus' | 'onKeyDown'> & {
  value: string;
  /** o texto da opção escolhida */
  rotulo: string;
  /** todas as opções (os <option>) */
  opcoes: () => ReactNode;
}) {
  const [cheio, setCheio] = useState(false);
  // na hora (flushSync): o navegador abre o menu logo depois do clique, com o que já estiver no <select>
  const encher = () => { if (!cheio) flushSync(() => setCheio(true)); };
  return <select {...resto} value={value} onPointerDown={encher} onFocus={encher} onKeyDown={encher}>{cheio ? opcoes() : <option value={value}>{rotulo}</option>}</select>;
}
