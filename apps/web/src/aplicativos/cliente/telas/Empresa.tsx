// Os Dados cadastrais (28/12/2026, pelas páginas de conta da Mercury): as ações em pílulas, o quadro da empresa e, na grade, o
// registro, o endereço e os sócios. O que a empresa não tem não aparece. Só desenha: os dados vêm de useEmpresa.
import { Icone } from '@nads/ui';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { Avatar } from '../partes/Avatar';
import { LogoDaEmpresa } from '../partes/LogoDaEmpresa';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import { Faixa, Fatos, LinhaDoQuadro, ListaDoQuadro, Pilulas, Quadro } from '../partes/Quadro';
import { Vazio } from '../partes/Vazio';
import { useEmpresa } from './useAdministrativo';
import type { DaCasca } from './useAreaCliente';
import './empresa.css';

export function Empresa(props: DaCasca) {
  const vm = useEmpresa(props);
  if (!vm.tem) return <Vazio icone="predio" titulo="Os dados da empresa ainda não chegaram" texto="Quando o escritório completar o cadastro, eles aparecem aqui." />;
  const copiar = (rotulo: string, valor: string) => {
    const nome = 'Copiar ' + (rotulo === 'CNPJ' ? rotulo : rotulo.toLowerCase());
    return <button type="button" className="cli-emp-copiar" title={nome} aria-label={nome} onClick={() => vm.copiar(valor, rotulo)}><Icone nome="copiar" width={14} height={14} /></button>;
  };
  const registro = [
    { rotulo: 'CNPJ', valor: vm.cnpj },
    { rotulo: 'Inscrição estadual', valor: vm.inscricaoEstadual },
    { rotulo: 'Inscrição municipal', valor: vm.inscricaoMunicipal },
    { rotulo: 'Atividade principal', valor: [vm.cnaeCodigo, vm.cnaeTexto].filter(Boolean).join(' · ') },
  ].filter(x => x.valor);
  const fatos = [
    { rotulo: 'Regime', valor: vm.regime },
    { rotulo: 'Aberta em', valor: vm.abertura },
    { rotulo: 'Tempo', valor: vm.tempo },
  ].filter(x => x.valor);
  // o quadro que sobraria sozinho na linha ocupa ela toda
  const metades = 1 + (vm.endereco ? 1 : 0) + (vm.socios.length ? 1 : 0);
  const sozinho = (posicao: number) => (posicao === metades && metades % 2 ? 'largo' : '');
  return (
    <>
      <div className="cli-titulo"><div><MarcaDaTela /><h1 className="page-title">Dados cadastrais</h1><AjudaDaTela /></div></div>
      <Pilulas itens={[
        { id: 'copiar', rotulo: 'Copiar todos os dados', icone: 'copiar', onClick: vm.copiarTudo },
        { id: 'avisar', rotulo: 'Avisar uma mudança', icone: 'mensagem', onClick: () => props.irPara('chamados'), classe: 'cli-emp-avisar' },
      ]} />

      <div className="cli-q-grade cli-fl">
        <Quadro className="cli-emp-ficha largo">
          <span className="cli-emp-marca">{vm.logo ? <LogoDaEmpresa src={vm.logo} alt={'Logo de ' + vm.razaoSocial} /> : vm.iniciais}</span>
          <div className="cli-emp-nome">
            <h2>{vm.razaoSocial}</h2>
            {vm.nomeFantasia && <p>{vm.nomeFantasia}</p>}
          </div>
          {fatos.length > 0 && <Fatos itens={fatos} />}
        </Quadro>

        <Quadro titulo="Registro" className={sozinho(1)}>
          <ListaDoQuadro className="cli-fl-lista cli-emp-reg">
            {registro.map(x => <LinhaDoQuadro key={x.rotulo} nome={x.rotulo} valor={<>{x.valor}{copiar(x.rotulo, x.valor)}</>} />)}
          </ListaDoQuadro>
        </Quadro>

        {vm.endereco && (
          <Quadro titulo="Endereço" className={sozinho(2)}>
            <p className="cli-emp-endereco">{vm.endereco}{copiar('Endereço', vm.endereco)}</p>
            <footer className="cli-q-pe cli-emp-pe">
              <a className="cli-q-ver" href={vm.mapa} target="_blank" rel="noreferrer">Ver no mapa<Icone nome="chevronRight" width={14} height={14} /></a>
            </footer>
          </Quadro>
        )}

        {vm.socios.length > 0 && (
          <Quadro titulo={vm.socios.length === 1 ? 'Sócio' : 'Sócios'} className={sozinho(metades)}>
            <ListaDoQuadro className="cli-emp-socios">
              {vm.socios.map(s => (
                <LinhaDoQuadro key={s.nome} marca={<Avatar nome={s.nome} tamanho={30} />} nome={s.nome}
                  meio={s.largura > 0 && <Faixa partes={[{ id: 'principal', parte: s.largura }]} />} valor={s.participacao || undefined} />
              ))}
            </ListaDoQuadro>
          </Quadro>
        )}
      </div>
    </>
  );
}
