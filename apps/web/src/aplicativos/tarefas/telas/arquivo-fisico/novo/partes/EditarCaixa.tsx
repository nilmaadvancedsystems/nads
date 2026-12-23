// Editar a caixa: o tipo, a data, o lugar e as observações (o código, o ano, o departamento e o número são quem ela é e não
// mudam). Fechar com alguma coisa mudada pergunta antes.
import { CampoDataComCalendario, useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import type { FormDaCaixa } from '../../useArquivoFisico';
import type { ArquivoNovo } from '../useArquivoNovo';
import { Janela, nomeNaEtiqueta } from './pecasDasJanelas';

const CAMPOS = ['tipo', 'arquivadaTexto', 'local', 'observacoes'] as const;

export function EditarCaixa({ vm, form: f }: { vm: ArquivoNovo; form: FormDaCaixa }) {
  const { hoje } = vm;
  const { modal, toast } = useRetorno();
  const [aoAbrir] = useState(f);
  const perguntando = useRef(false);
  const fechar = async () => {
    if (perguntando.current) return;
    // o que está sendo gravado não se descarta mais
    if (vm.ocupado) { toast('Espere terminar a gravação.'); return; }
    if (CAMPOS.some(k => f[k] !== aoAbrir[k])) {
      perguntando.current = true;
      const sim = await modal<boolean>({
        icone: 'alert', titulo: 'Descartar as mudanças?', texto: 'O que você mudou nesta caixa não foi salvo.',
        botoes: [{ rotulo: 'Continuar editando', valor: false, variante: 'btn-outline' }, { rotulo: 'Descartar', valor: true, variante: 'btn-primary' }],
      });
      perguntando.current = false;
      if (!sim) return;
    }
    hoje.fecharForm();
  };
  return (
    <Janela nome="Editar a caixa" baixa titulo="Editar a caixa" sub={f.codigo + ' ' + f.nome + ' · ' + nomeNaEtiqueta({ numero: f.numero ?? 0, ano: f.ano ?? 0, tipo: aoAbrir.tipo, departamento: f.departamento })} fechar={() => void fechar()}>
      <form onSubmit={e => { e.preventDefault(); if (!vm.ocupado) void hoje.salvarForm(); }}>
        <div className="af-form-linha">
          <div className="field">
            <label htmlFor="afn-ed-tipo">Tipo</label>
            <input id="afn-ed-tipo" type="text" value={f.tipo} onChange={e => hoje.mudarForm({ tipo: e.target.value })} placeholder="PJ-F" maxLength={12} />
          </div>
          <div className="field">
            <label htmlFor="afn-ed-data">Data do arquivamento</label>
            <CampoDataComCalendario id="afn-ed-data" rotulo="Data do arquivamento" valor={f.arquivadaTexto} onMudar={v => hoje.mudarForm({ arquivadaTexto: v })} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="afn-ed-local">Lugar</label>
          <input id="afn-ed-local" type="text" value={f.local} onChange={e => hoje.mudarForm({ local: e.target.value })} placeholder="Prateleira 3 · Fileira 1, ou onde ela está" maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="afn-ed-obs">Observações</label>
          <textarea id="afn-ed-obs" rows={3} value={f.observacoes} onChange={e => hoje.mudarForm({ observacoes: e.target.value })} maxLength={300} />
        </div>
        {hoje.problemaDoForm && <p className="afn-perigo" role="alert">{hoje.problemaDoForm}</p>}
        <div className="afn-acoes">
          <button type="button" className="btn btn-outline" disabled={vm.ocupado} onClick={() => void fechar()}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={!!hoje.problemaDoForm || vm.ocupado}>Salvar</button>
        </div>
      </form>
    </Janela>
  );
}
