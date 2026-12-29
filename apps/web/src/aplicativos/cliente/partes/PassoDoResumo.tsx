import { Icone } from '@nads/ui';

/** uma linha do resumo que a janela monta enquanto preenche (o pagamento, as férias, a volta, o prazo do eSocial) */
export function PassoDoResumo({ icone, rotulo, valor, detalhe }: { icone: 'dinheiro' | 'calendar' | 'checkCircle' | 'clock'; rotulo: string; valor: string; detalhe?: string }) {
  return (
    <li className="cli-pf-passo">
      <span className="cli-pf-passo-ico"><Icone nome={icone} width={16} height={16} /></span>
      <span className="cli-pf-passo-txt"><span className="hint">{rotulo}</span><b>{valor}</b>{detalhe && <span className="hint">{detalhe}</span>}</span>
    </li>
  );
}
