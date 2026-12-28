// O link da empresa que não abre (23/12/2026, na moldura das telas de entrar): foi trocado ou não existe, ou o banco não
// respondeu agora. Quem tem senha entra por ela; as empresas já abertas neste aparelho ficam a um toque (13/11/2026).
import { EmpresasDaEntrada, MolduraDaEntrada } from '../partes/MolduraDaEntrada';

export function LinkQueNaoAbre({ erro, empresas, abrir, entrar, tentar, noApp }: {
  /** assina de novo, sem recarregar */ tentar: () => void; /** no app do Android a entrada é colar o link */ noApp: boolean;
  /** o que o banco respondeu, quando o problema não é o link */ erro?: string;
  empresas: readonly { token: string; nome: string; documento?: string; logo?: string }[]; abrir: (token: string) => void;
  /** leva à entrada (no app, à de colar o link) */ entrar: () => void;
}) {
  return (
    <MolduraDaEntrada titulo={erro ? 'Não deu para' : 'Este link'} destaque={erro ? 'abrir agora' : 'não vale mais'}>
      <p className="porta-texto">{erro || (!noApp ? 'Ele foi trocado ou não existe. Entre com o seu e-mail e a sua senha, ou peça um link novo ao escritório.' : 'Ele foi trocado ou não existe. Peça um novo ao escritório.')}</p>
      {erro && <button type="button" className="porta-bt" onClick={tentar}>Tentar de novo</button>}
      {(!erro || noApp) && <button type="button" className="porta-bt" onClick={entrar}>{noApp ? 'Colar outro link' : 'Entrar com e-mail e senha'}</button>}
      {empresas.length > 0 && (
        <>
          <p className="porta-texto">Ou abra uma empresa já usada neste aparelho:</p>
          <EmpresasDaEntrada empresas={empresas} abrir={abrir} />
        </>
      )}
    </MolduraDaEntrada>
  );
}
