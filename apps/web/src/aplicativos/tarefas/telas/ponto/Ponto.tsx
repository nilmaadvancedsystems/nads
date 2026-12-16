// O Ponto do escritório (07/12/2026), no lugar do Expert Ponto: uma página por item da lateral. Só o Diretor e o Dono.
import { Alerta } from '@nads/ui';
import { BancoDeHoras } from './BancoDeHoras';
import { Configuracoes } from './Configuracoes';
import { Folha } from './Folha';
import { Funcionarios } from './Funcionarios';
import { Historico } from './Historico';
import { Importar } from './Importar';
import { usePonto } from './usePonto';
import './ponto.css';

const PAGINAS: Record<string, () => React.ReactNode> = { banco: BancoDeHoras, funcionarios: Funcionarios, importar: Importar, configuracoes: Configuracoes, historico: Historico };

export function Ponto({ pagina }: { pagina: string }) {
  const vm = usePonto();
  const Pagina = PAGINAS[pagina] ?? Folha;
  return (
    <section className="dp-painel ponto">
      {vm.exemplos && <Alerta naLinha titulo="Dados de exemplo" texto="Nada aqui é do ponto de verdade." />}
      {vm.erro ? <Alerta naLinha titulo="Não deu para ler o ponto" texto={vm.erro} /> : <Pagina />}
    </section>
  );
}
