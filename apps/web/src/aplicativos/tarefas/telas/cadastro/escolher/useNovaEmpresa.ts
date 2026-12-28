// ViewModel da Nova empresa (Vitor, 07/10/2026: "um cadastro de empresas sem o botão de cadastrar empresa"): o código do
// ERP, o nome e o regime. Grava o cadastro da empresa (marcada como cadastrada pelo nads) e abre a janela dela.
// Pelo CNPJ (13/10/2026: "coloca o cadastro por CNPJ via Receita"): a consulta preenche o nome e, no Simples ou no
// MEI, o regime; fora do Simples, a pessoa escolhe Presumido ou Real. O CNPJ fica no cadastro.
import { empresas, extrator, formatos, tarefas as t } from '@nads/core';
import workerDoPdf from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { caminhoDoCadastro } from '../../../casca/navegacao';
import { useOperador } from '../../../casca/operador';
import { empresasNovas, guardarCcmei } from '../../../dados/fonte';
import { consultarCnpj } from '../../../dados/receita';
import { useGravarCadastro } from '../../../dados/repo';

export const REGIMES = empresas.cadastro.REGIMES;

extrator.definirWorkerDoPdf(workerDoPdf);

export function useNovaEmpresa(fechar: () => void) {
  const gravar = useGravarCadastro();
  const navegar = useNavigate();
  const por = useOperador().operador?.nome || '';
  const [codigo, setCodigo] = useState('');
  const [nome, setNome] = useState('');
  const [regime, setRegime] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [receita, setReceita] = useState<empresas.cadastro.DadosDaReceita | null>(null);
  const [consultando, setConsultando] = useState(false);
  const [avisoReceita, setAvisoReceita] = useState('');
  const [erros, setErros] = useState<string[]>([]);

  async function buscar() {
    if (consultando) return;
    setConsultando(true);
    setAvisoReceita('');
    try {
      const d = await consultarCnpj(cnpj);
      setReceita(d);
      setCnpj(empresas.cadastro.cnpjFormatado(d.cnpj));
      setNome(d.razaoSocial);
      if (d.regime) setRegime(d.regime);
    } catch (err) {
      setReceita(null);
      setAvisoReceita(err instanceof Error ? err.message : String(err));
    } finally {
      setConsultando(false);
    }
  }
  // o cartão CNPJ em PDF (Vitor, 18/11/2026: "upar o cartao do cnpj em pdf da empresa para realizar o cadastro, (nao e para
  // armazenar) apenas pegue os dados e deixe digitado"): lido aqui no navegador, nada sobe; preenche o CNPJ e o nome, e o cartão
  // aparece no lugar do que a Receita diria (o regime não está no cartão: a pessoa escolhe, ou busca na Receita)
  const [lendoCartao, setLendoCartao] = useState(false);
  async function lerCartao(f: File | null) {
    if (!f || lendoCartao) return;
    setLendoCartao(true);
    setAvisoReceita('');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (!extrator.ehPdf(bytes)) throw new Error('Esse arquivo não é um PDF. Use o cartão CNPJ (comprovante de inscrição) em PDF.');
      const paginas = t.linhasDasPaginas(await extrator.itensDoPdf(bytes));
      const d = empresas.cadastro.lerCartaoCnpj(paginas.map(l => l.join('\n')).join('\n'));
      if (!d) throw new Error('Não reconheci o cartão CNPJ nesse PDF. Use o "Comprovante de Inscrição e de Situação Cadastral" da Receita.');
      setReceita(d);
      setCnpj(empresas.cadastro.cnpjFormatado(d.cnpj));
      setNome(d.razaoSocial);
      setCcmei(null);
    } catch (err) {
      setAvisoReceita(err instanceof Error ? err.message : String(err));
    } finally {
      setLendoCartao(false);
    }
  }
  // o CCMEI do MEI (Vitor, 01/12/2026: "ter um botão de upar o CCMEI, e deixar ele armazenado no banco"): lido aqui como o
  // cartão (o CNPJ, o nome empresarial e o regime MEI) e, diferente dele, guardado no Cadastrar (cadastro/{empresa}/documentos/ccmei)
  const [ccmei, setCcmei] = useState<{ nome: string; bytes: Uint8Array } | null>(null);
  const [lendoCcmei, setLendoCcmei] = useState(false);
  async function lerCcmei(f: File | null) {
    if (!f || lendoCcmei) return;
    setLendoCcmei(true);
    setAvisoReceita('');
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (!extrator.ehPdf(bytes)) throw new Error('Esse arquivo não é um PDF. Use o CCMEI (Certificado da Condição de Microempreendedor Individual) em PDF.');
      const paginas = t.linhasDasPaginas(await extrator.itensDoPdf(bytes.slice()));
      const d = empresas.cadastro.lerCcmei(paginas.map(l => l.join('\n')).join('\n'));
      if (!d) throw new Error('Não reconheci o CCMEI nesse PDF. Use o "Certificado da Condição de Microempreendedor Individual" do Portal do Empreendedor.');
      setReceita(d);
      setCnpj(empresas.cadastro.cnpjFormatado(d.cnpj));
      setNome(d.razaoSocial);
      setRegime('MEI');
      setCcmei({ nome: f.name, bytes });
    } catch (err) {
      setCcmei(null);
      setAvisoReceita(err instanceof Error ? err.message : String(err));
    } finally {
      setLendoCcmei(false);
    }
  }
  /** o que a Receita disse, numa linha (a situação, o regime, a atividade e a cidade) */
  const resumoDaReceita = receita ? [
    receita.situacao && receita.situacao !== 'ATIVA' ? 'Atenção: ' + receita.situacao : receita.situacao,
    receita.regime || 'Fora do Simples: escolha Presumido ou Real',
    receita.cnae ? receita.cnae + ' ' + receita.cnaeDescricao : '',
    receita.municipio ? receita.municipio + '/' + receita.uf : '',
  ].filter(Boolean).join(' · ') : '';
  const [salvando, setSalvando] = useState(false);
  // "Cadastrar outra" (14/10/2026, no jeito do "Create more" do Attio): grava, limpa e fica para a próxima
  const [outra, setOutra] = useState(false);
  const [feita, setFeita] = useState('');

  async function cadastrar() {
    if (salvando) return;
    const n = nome.trim().toUpperCase();
    const cod = codigo.trim() ? Number(codigo.trim()) : null;
    const lista = [...empresas.EMPRESAS_COM_DP, ...empresasNovas()];
    // sem a Receita (fora do ar, CNPJ novo ou sem clicar em Buscar), vale o CNPJ digitado, se os dígitos conferem (28/12/2026)
    const documento = receita?.cnpj || (empresas.cadastro.cnpjValido(cnpj) ? cnpj : '');
    const problemas = [
      !n ? 'Falta o nome.' : '',
      cod != null && lista.some(e => e.codigo === cod) ? 'Já tem empresa com o código ' + cod + '.' : '',
      // o nome da lista e a razão social trocada no Cadastro › Empresa (13/11/2026)
      n && lista.some(e => formatos.slug(e.nome) === formatos.slug(n) || formatos.slug(empresas.nomeParaMostrar(e)) === formatos.slug(n)) ? 'Já tem empresa com esse nome.' : '',
      !regime ? 'Escolha o regime.' : '',
      cnpj.trim() && !documento ? 'O CNPJ digitado não confere. Corrija ou apague o campo.' : '',
    ].filter(Boolean);
    setErros(problemas);
    if (problemas.length) return;
    setSalvando(true);
    try {
      await gravar(n, cod, () => empresas.cadastro.cadastrarEmpresa(n, cod, regime, por, new Date(), documento));
      // o CCMEI fica guardado com o cadastro; se não subir, a empresa já está cadastrada e o aviso diz o que faltou
      if (ccmei) {
        try { await guardarCcmei(n, ccmei, receita?.cnpj || '', por); }
        catch (err) { setErros(['A empresa foi cadastrada, mas o CCMEI não foi salvo: ' + (err instanceof Error ? err.message : String(err))]); return; }
      }
      if (outra) {
        setFeita(n);
        setCodigo(''); setNome(''); setRegime(''); setCnpj(''); setReceita(null); setAvisoReceita(''); setCcmei(null);
        return;
      }
      fechar();
      navegar(caminhoDoCadastro(empresas.rotaDaEmpresa({ codigo: cod, nome: n, regime })));
    } finally {
      setSalvando(false);
    }
  }

  return {
    codigo, setCodigo, nome, setNome, regime, setRegime, erros, salvando, cadastrar, regimes: REGIMES,
    cnpj, setCnpj: (v: string) => { setCnpj(v); setReceita(null); setAvisoReceita(''); setCcmei(null); },
    lerCcmei, lendoCcmei, ccmei: ccmei ? ccmei.nome : '',
    buscar, consultando, avisoReceita, lerCartao, lendoCartao, resumoDaReceita, receitaAtiva: !receita || receita.situacao === 'ATIVA',
    receita, outra, setOutra, feita,
    /** o regime veio da Receita (Simples ou MEI) e ninguém trocou */
    regimeDaReceita: !!receita?.regime && receita.regime === regime,
  };
}
