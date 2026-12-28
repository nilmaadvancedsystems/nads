// Os Dados cadastrais (28/12/2026, pela ficha de empresa da Attio): uma ficha só. No alto a logo, o nome e o regime; embaixo os dados
// em linhas (tocar copia) e, depois do fio, os sócios. O que a empresa não tem não aparece. Só desenha: os dados vêm de useEmpresa.
import { Icone } from '@nads/ui';
import { useEffect, useState, type CSSProperties } from 'react';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { Avatar } from '../partes/Avatar';
import { LogoDaEmpresa } from '../partes/LogoDaEmpresa';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { LinhaDoQuadro, ListaDoQuadro, Quadro } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { useEmpresa } from './useAdministrativo';
import type { DaCasca } from './useAreaCliente';
import './empresa.css';

/** Copia e marca a linha por um instante. Se o navegador não deixar, o aviso de sempre (`avisar`) mostra o texto para copiar à mão. */
function useCopiaNaLinha(avisar: (valor: string, rotulo: string) => unknown) {
  const [copiado, setCopiado] = useState('');
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(''), 1600);
    return () => clearTimeout(t);
  }, [copiado]);
  const copiar = async (rotulo: string, valor: string) => {
    try { await navigator.clipboard.writeText(valor); setCopiado(rotulo); } catch { avisar(valor, rotulo); }
  };
  return { copiado, copiar };
}

export function Empresa(props: DaCasca) {
  const vm = useEmpresa(props);
  const { copiado, copiar } = useCopiaNaLinha(vm.copiar);
  if (!vm.tem) return <Vazio icone="predio" titulo="Os dados da empresa ainda não chegaram" texto="Quando o escritório completar o cadastro, eles aparecem aqui." />;
  const dados: { rotulo: string; valor: string; /** o que vai para a área de transferência, quando não é o valor inteiro */ copia?: string; mapa?: string }[] = [
    { rotulo: 'CNPJ', valor: vm.cnpj },
    { rotulo: 'Inscrição estadual', valor: vm.inscricaoEstadual },
    { rotulo: 'Inscrição municipal', valor: vm.inscricaoMunicipal },
    { rotulo: 'Atividade principal', valor: [vm.cnaeCodigo, vm.cnaeTexto].filter(Boolean).join(' · ') },
    { rotulo: 'Endereço', valor: vm.endereco, mapa: vm.mapa },
    { rotulo: 'Aberta em', valor: [vm.abertura, vm.tempo].filter(Boolean).join(' · '), copia: vm.abertura },
  ].filter(x => x.valor);
  const sub = [vm.nomeFantasia === vm.razaoSocial ? '' : vm.nomeFantasia, vm.regime].filter(Boolean).join(' · ');
  return (
    <>
      <div className="cli-emp-cabeca">
        <div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">Dados cadastrais</h1><AjudaDaTela /></div></div>
        <div className="cli-q-pilulas" role="group" aria-label="Ações">
          <button type="button" className="cli-q-pilula" onClick={vm.copiarTudo}><Icone nome="copiar" width={15} height={15} />Copiar tudo</button>
          <button type="button" className="cli-q-pilula cli-emp-avisar" onClick={() => props.irPara('chamados')}><Icone nome="mensagem" width={15} height={15} />Avisar uma mudança</button>
        </div>
      </div>

      <div className="cli-emp cli-fl">
        <Quadro className="cli-emp-ficha">
          <header className="cli-emp-alto">
            <span className="cli-emp-marca">{vm.logo ? <LogoDaEmpresa src={vm.logo} alt={'Logo de ' + vm.razaoSocial} /> : vm.iniciais}</span>
            <div className="cli-emp-nome"><h2>{vm.razaoSocial}</h2>{sub && <p>{sub}</p>}</div>
          </header>
          <div className="cli-emp-corpo">
            <ul className="cli-fl-lista" style={{ '--linhas': dados.length } as CSSProperties}>
              {dados.map(x => {
                const feito = copiado === x.rotulo;
                return (
                  <li key={x.rotulo}>
                    <button type="button" className="cli-emp-dado" title={'Copiar ' + x.rotulo} onClick={() => void copiar(x.rotulo, x.copia || x.valor)}>
                      <span className="cli-emp-rotulo">{x.rotulo}</span>
                      <span className="cli-emp-valor">
                        <span>{x.valor}</span>
                        <span className={'cli-emp-copia' + (feito ? ' feito' : '')} aria-hidden="true"><Icone nome={feito ? 'check' : 'copiar'} width={16} height={16} />{feito && <b>Copiado</b>}</span>
                      </span>
                    </button>
                    {x.mapa && <a className="cli-emp-mapa" href={x.mapa} target="_blank" rel="noreferrer">Ver no mapa<Icone nome="chevronRight" width={14} height={14} /></a>}
                  </li>
                );
              })}
            </ul>
            {vm.socios.length > 0 && (
              <section className="cli-emp-socios">
                <h3>{vm.socios.length === 1 ? 'Sócio' : 'Sócios'}</h3>
                <ListaDoQuadro>
                  {vm.socios.map(s => <LinhaDoQuadro key={s.nome} marca={<Avatar nome={s.nome} tamanho={44} />} nome={s.nome} valor={s.participacao || undefined} />)}
                </ListaDoQuadro>
              </section>
            )}
          </div>
          <span className="sr-only" role="status">{copiado && copiado + ': copiado'}</span>
        </Quadro>
      </div>
    </>
  );
}
