// OS PAPÉIS DA GTA QUE CAÍRAM EM OUTROS DOCUMENTOS (22/12/2026). A leva dos NÃO IDENTIFICADOS não reconheceu a guia de trânsito animal
// digitalizada (a leitura da imagem perde o título) e a mandou para CONTÁBIL\OUTROS DOCUMENTOS\ANO. A regra foi corrigida
// (arquivador-regras.js, papelDaGta); isto acha o que ficou para trás e monta o PLANO para o MESMO executor (arquivador-correcao.js, etapa
// "pasta": só rename no G:, nunca sobrescreve, confere cada lote, diário com o --desfazer).
//   a guia e o requerimento   → <mesmo cliente>\SOCIETÁRIO\RURAL\GTA\ANO
//   a taxa (DAE) da GTA       → <mesmo cliente>\FISCAL\<regime>\03. DAE\MM (o mês lido no documento; sem ele, fica onde está: ficam.csv)
//
// SÓ LEITURA: lista CONTÁBIL\OUTROS DOCUMENTOS\ANO de cada cliente e decide pelo NOME do arquivo; só a taxa é aberta. O cliente e o nome não mudam.
//
//   node arquivador-gta-outros.js [--drive "G:\Meu Drive"] [--saida <pasta>]
//   node arquivador-correcao.js --plano <saida>\plano-gta-outros.jsonl --etapas pasta [--producao --confirmo]
// Ou sozinho, uma vez, na madrugada (criarMudancaDaMadrugada, ligada no arquivador.js).
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('./arquivador-regras');

const W = path.win32;
const listarDoDisco = p => fs.promises.readdir(p, { withFileTypes: true }).then(l => l.map(e => ({ nome: e.name, pasta: e.isDirectory() })), e => { if (e.code === 'ENOENT') return []; throw e; });
/** O texto da taxa (com a leitura da imagem, quando é digitalizada). */
async function textoDoDisco(p) {
  const e = await require('./arquivador-novo').montarEntrada(W.basename(p), p, await fs.promises.readFile(p));
  return [].concat(e.texto || []).join('\n');
}
const raizesDoDrive = drive => fs.readdirSync(drive).filter(n => /^20\d{2}$/.test(n)).map(n => ({ ano: +n, raiz: path.join(drive, n) }));

/** O plano das raízes [{ ano, raiz }]. o: { cadastro, listar(p), texto(p) }. → { plano, ficam, erros, pastas } */
async function planejar(raizes, o = {}) {
  const listar = o.listar || listarDoDisco, texto = o.texto || textoDoDisco;
  const cadastro = o.cadastro || require('./arquivador-novo').carregarCadastro({});
  const plano = [], ficam = [], erros = [];
  let pastas = 0;
  for (const { ano, raiz } of raizes) {
    const clientes = (await listar(raiz)).filter(x => x.pasta && /^\d+ - /.test(x.nome)).map(x => x.nome);
    let i = 0;
    const umCliente = async cliente => {
      const base = W.join(raiz, cliente, 'CONTÁBIL', 'OUTROS DOCUMENTOS');
      pastas++;
      for (const dir of (await listar(base)).filter(x => x.pasta && /^20\d{2}$/.test(x.nome))) for (const x of await listar(W.join(base, dir.nome))) {
        const papel = !x.pasta && R.papelDaGtaPeloNome(x.nome);
        if (!papel) continue;
        const de = W.join(base, dir.nome, x.nome), fica = porque => ficam.push({ de, nome: x.nome, porque });
        let comp = { ano: +dir.nome };
        if (papel === 'DAE') {
          let t = '';
          try { t = R.norm(await texto(de)); } catch (e) { fica('a taxa não abriu: ' + e.message); continue; }
          comp = R.mesDoDaeDaGta(t);
          if (!comp) { fica('o mês da taxa não foi lido'); continue; }
          if (comp.ano !== +dir.nome) { fica('o mês lido (' + comp.mes + '/' + comp.ano + ') não é do ano da pasta'); continue; }
        }
        const d = R.finalizar({ acao: 'ARQUIVAR', cliente: parseInt(cliente, 10), comoCliente: 'pastaConferida', confianca: 1, competencia: comp, nomeFinal: x.nome, evidencias: [],
          ...(papel === 'DAE' ? { tipo: 'DAE', setor: 'FISCAL', fiscal: ['DAE'] } : { tipo: 'GTA', setor: 'FOLHA_SOCIETARIO', caminho: ['SOCIETÁRIO', 'RURAL', 'GTA', dir.nome] }) }, { cadastro });
        if (d.acao !== 'ARQUIVAR' || d.pastaCliente !== cliente || d.anoRaiz !== ano) { fica('sem destino certo no mesmo cliente e ano (' + (d.motivo || d.destinoRelativo) + ')'); continue; }
        plano.push({ ordem: 3, etapa: 'pasta', gravidade: 'ERRADO-PASTA', acao: 'MOVER', automatico: true, confianca: 1, ano, cliente, papel, de, para: W.join(raiz, d.destinoRelativo, x.nome),
          porque: (papel === 'DAE' ? 'a taxa da GTA' : papel === 'GTA' ? 'a guia de trânsito animal' : 'o requerimento de GTA') + ' estava em OUTROS DOCUMENTOS (22/12/2026)' });
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, clientes.length) }, async () => { while (i < clientes.length) { const c = clientes[i++]; try { await umCliente(c); } catch (e) { erros.push({ p: W.join(raiz, c), erro: e.message }); } } }));
  }
  plano.sort((a, b) => a.de.localeCompare(b.de));
  return { plano, ficam, erros, pastas };
}
const conta = (r, p) => r.plano.filter(x => x.papel === p).length;
const resumir = r => ({ clientesOlhados: r.pastas, mover: r.plano.length, guias: conta(r, 'GTA'), requerimentos: conta(r, 'REQUERIMENTO'), taxas: conta(r, 'DAE'), clientes: new Set(r.plano.map(p => p.ano + '\\' + p.cliente)).size, ficam: r.ficam.length, naoAbriram: r.erros.length });

function gravarPlano(saida, r) {
  fs.mkdirSync(saida, { recursive: true });
  const arq = path.join(saida, 'plano-gta-outros.jsonl'), csv = s => '"' + String(s).replace(/"/g, '""') + '"';
  fs.writeFileSync(arq, r.plano.map(p => JSON.stringify(p)).join('\n') + (r.plano.length ? '\n' : ''));
  fs.writeFileSync(path.join(saida, 'ficam.csv'), '\uFEFFcaminho;por que\n' + r.ficam.map(f => csv(f.de) + ';' + csv(f.porque)).join('\n') + '\n');
  fs.writeFileSync(path.join(saida, 'resumo.json'), JSON.stringify(Object.assign({}, resumir(r), { erros: r.erros.slice(0, 50) }), null, 1));
  return arq;
}

/** Sozinho, uma vez só, entre 1h e 5h: o mesmo relógio e as mesmas travas da limpeza dos repetidos. */
const criarMudancaDaMadrugada = o => require('./arquivador-repetidos').criarLimpezaDaMadrugada(Object.assign({ planejar, resumir, gravarPlano, raizes: () => raizesDoDrive(o.drive), pasta: 'gta-outros', textos: {
  fazendo: 'Mudando as guias de trânsito animal para SOCIETÁRIO\\RURAL', feito: 'Mudou as guias de trânsito animal para SOCIETÁRIO\\RURAL', erro: 'A mudança das guias de trânsito animal parou',
  resumo: r => { const s = resumir(r); return s.mover + ' arquivo(s) saíram de OUTROS DOCUMENTOS: ' + s.guias + ' guia(s), ' + s.requerimentos + ' requerimento(s) e ' + s.taxas + ' taxa(s)' + (s.ficam ? '; ' + s.ficam + ' ficaram' : ''); },
} }, o));

module.exports = { planejar, resumir, gravarPlano, raizesDoDrive, criarMudancaDaMadrugada };

if (require.main === module) {
  const a = process.argv.slice(2), valor = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  (async () => {
    const r = await planejar(raizesDoDrive(valor('--drive') || W.dirname(R.RAIZ_CLIENTES)));
    const saida = valor('--saida') || path.join(process.env.ARQ_NOVO_CONTROLE || require('./pastas-locais').CONTROLE, 'gta-outros', new Date().toISOString().replace(/\D/g, '').slice(0, 14));
    const arq = gravarPlano(saida, r);
    console.log(JSON.stringify(resumir(r), null, 1) + '\n\nnada foi mexido. Simulação do executor:\n  node arquivador-correcao.js --plano "' + arq + '" --etapas pasta');
    await require('./arquivador-novo').encerrarOcr();
  })().catch(e => { console.error('PAREI: ' + e.message); process.exitCode = 1; });
}
