import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { tituloDoAplicativo } from './src/nomesDosAplicativos';

// versao.json ao lado do site: a página aberta confere de tempos em tempos e, se saiu versão nova,
// avisa para atualizar (AvisoDeVersaoNova, no @nads/ui). Assim uma aba aberta antes da publicação
// não fica rodando o código velho sem ninguém saber.
function versaoDoSite(): Plugin {
  return {
    name: 'nads-versao',
    apply: 'build',
    generateBundle() {
      const texto = fs.readFileSync(path.resolve(__dirname, 'src/versao.ts'), 'utf8');
      const versao = /VERSAO_SISTEMA = '([^']+)'/.exec(texto)?.[1] || '';
      this.emitFile({ type: 'asset', fileName: 'versao.json', source: JSON.stringify({ versao }) });
    },
  };
}

// A Área do Cliente instalável como app (13/11/2026: "cara de app no celular"): só no site do cliente, o manifesto e os
// ícones com o N da Nilma (src/aplicativos/cliente/app). O app instalado abre pela /cliente, que vai para a última empresa
// aberta no aparelho (useAreaCliente); a barra do celular e a tela inicial pegam a cor do fundo escuro.
const PASTA_DO_APP = path.resolve(__dirname, 'src/aplicativos/cliente/app');
const ICONES_DO_APP = [
  { src: '/app/icone-192.png', sizes: '192x192', type: 'image/png' },
  { src: '/app/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
];
// A Tarefas instalável como app no Mac (Vitor, 10/12/2026: "instala o nads web app no meu Mac", "que fica com o ícone
// bonitinho"): o mesmo N da Nilma no Dock (Safari: Arquivo › Adicionar ao Dock; Chrome: Instalar página como app).
const APPS_INSTALAVEIS: Record<string, { manifesto: object; titulo: string }> = {
  cliente: {
    titulo: 'Nilma',
    manifesto: { name: 'Área do Cliente — Nilma', short_name: 'Nilma', lang: 'pt-BR', start_url: '/cliente', scope: '/', display: 'standalone', background_color: '#111114', theme_color: '#111114', icons: ICONES_DO_APP },
  },
  tarefas: {
    titulo: 'NADS',
    manifesto: { name: 'NADS', short_name: 'NADS', lang: 'pt-BR', start_url: '/tarefas/inicio', scope: '/', display: 'standalone', background_color: '#111114', theme_color: '#111114', icons: ICONES_DO_APP },
  },
};
function appInstalavel(app: { manifesto: object; titulo: string }): Plugin {
  return {
    name: 'nads-app-instalavel',
    apply: 'build',
    transformIndexHtml: html => html.replace('</head>', [
      '<link rel="manifest" href="/manifest.webmanifest" />',
      '<meta name="theme-color" content="#111114" />',
      '<link rel="apple-touch-icon" href="/app/icone-180.png" />',
      '<meta name="apple-mobile-web-app-capable" content="yes" />',
      '<meta name="apple-mobile-web-app-title" content="' + app.titulo + '" />',
      '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    ].join('\n    ') + '\n  </head>'),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(app.manifesto, null, 2) });
      // o assetlinks.json (02/12/2026, o app Android da Área, apps/app-cliente): diz ao Android que o app é dono dos links da
      // Área, e o link do WhatsApp abre o app sem perguntar. Servido em /.well-known/assetlinks.json (firebase.json, rewrites)
      for (const nome of ['icone-180.png', 'icone-192.png', 'icone-512.png', 'assetlinks.json']) this.emitFile({ type: 'asset', fileName: 'app/' + nome, source: fs.readFileSync(path.join(PASTA_DO_APP, nome)) });
    },
  };
}
const APP_DO_SITE = APPS_INSTALAVEIS[process.env.VITE_APLICATIVO || ''];

// O título da aba já no index.html de cada site (Vitor, 28/10/2026): antes, todos saíam com "Concilia aí — Nilma" e só
// trocavam quando o app abria; sem aplicativo (o npm run dev com todos), só "Nilma".
function tituloDoSite(): Plugin {
  const titulo = tituloDoAplicativo(process.env.VITE_APLICATIVO || '');
  return { name: 'nads-titulo', transformIndexHtml: html => html.replace(/<title>[^<]*<\/title>/, '<title>' + titulo + '</title>') };
}

// O OCR (Tesseract, src/comum/ocr.ts): o worker, o motor e o português servidos pelo próprio site em /ocr/ (nada vem
// de fora). No build, os arquivos vão para dist/ocr; no npm run dev, saem direto do node_modules.
const ARQUIVOS_DO_OCR: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'por.traineddata.gz': '@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz',
};
const caminhoDoOcr = (rel: string) => path.resolve(__dirname, '../../node_modules', rel);
function arquivosDoOcr(): Plugin {
  return {
    name: 'nads-ocr',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/ocr\/([\w.-]+)$/.exec((req.url || '').split('?')[0]);
        const rel = m && ARQUIVOS_DO_OCR[m[1]];
        if (!rel) { next(); return; }
        res.setHeader('Content-Type', m[1].endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        fs.createReadStream(caminhoDoOcr(rel)).pipe(res);
      });
    },
    generateBundle() {
      for (const [nome, rel] of Object.entries(ARQUIVOS_DO_OCR)) this.emitFile({ type: 'asset', fileName: 'ocr/' + nome, source: fs.readFileSync(caminhoDoOcr(rel)) });
    },
  };
}

// O ajudante das notificações do Nadszap (22/12/2026; telas/suporte/nadszap-avisos.js): um arquivo na raiz do site da equipe
const AVISOS_DO_ZAP = path.resolve(__dirname, 'src/aplicativos/tarefas/telas/suporte/nadszap-avisos.js');
function avisosDoNadszap(): Plugin {
  return {
    name: 'nads-avisos-do-zap',
    configureServer(server) {
      server.middlewares.use('/nadszap-avisos.js', (_req, res) => { res.setHeader('Content-Type', 'text/javascript'); fs.createReadStream(AVISOS_DO_ZAP).pipe(res); });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'nadszap-avisos.js', source: fs.readFileSync(AVISOS_DO_ZAP) }); },
  };
}

// O site da Área do Cliente (VITE_APLICATIVO=cliente, 17/10/2026) é aberto por quem não é da equipe: o main.tsx recebe
// src/rotasDoCliente.tsx no lugar do src/rotas.tsx, que importa todos os aplicativos. Assim nenhuma tela, rota ou dado
// interno entra no pacote desse site (o rotas.tsx de sempre continua igual para os outros). O OCR também fica de fora.
// E o @nads/core entra como "sem efeito colateral": o site importa o core pelo índice, e os módulos com conta no topo
// (a lista de empresas, a planilha do DP, as rotinas, a equipe de exemplo) entrariam inteiros mesmo sem uso. Com isso,
// só o que a Área do Cliente usa vai junto (o core é TypeScript puro: nenhum módulo dele depende de ser importado à toa).
// O site do admin (VITE_APLICATIVO=admin, 21/10/2026) faz o mesmo com src/rotasDoAdmin.tsx: leva só o site do admin e as
// telas da Tarefas que ele reaproveita (sem o OCR, que nenhuma tela dele usa).
// A Central dos robôs (VITE_APLICATIVO=robos, 07/11/2026) também: src/rotasDosRobos.tsx, só a central e o login.
// O app do Entregas para Android (VITE_APLICATIVO=app-entregas, 01/12/2026; apps/app-entregas): src/rotasDoAppEntregas.tsx, só a
// rota no celular, as janelas da entrega e o login. O app da Área do Cliente (VITE_APLICATIVO=app-cliente, 02/12/2026;
// apps/app-cliente): src/rotasDoAppCliente.tsx, a Área do Cliente com a camada do Android.
const ROTAS_PROPRIAS: Record<string, string> = { cliente: 'src/rotasDoCliente.tsx', admin: 'src/rotasDoAdmin.tsx', robos: 'src/rotasDosRobos.tsx', 'app-entregas': 'src/rotasDoAppEntregas.tsx', 'app-cliente': 'src/rotasDoAppCliente.tsx' };
const ROTAS_DO_SITE = ROTAS_PROPRIAS[process.env.VITE_APLICATIVO || ''] || '';
function rotasProprias(): Plugin {
  return {
    name: 'nads-rotas-proprias',
    enforce: 'pre',
    resolveId(fonte, quem) {
      if (ROTAS_DO_SITE && fonte === './rotas' && quem && /[\\/]src[\\/]main\.tsx$/.test(quem)) return path.resolve(__dirname, ROTAS_DO_SITE);
      return null;
    },
  };
}

// Os pedaços do site (revisão da UI, 18/10/2026: o pacote inicial era um arquivo só de 4 MB). As telas grandes já vêm à
// parte pelo lazy (comum/pedaco.tsx); aqui:
// - "sem efeito colateral" em todos os sites (antes só no da Área do Cliente, acima): o @nads/core, o xlsx e os logos das
//   bandeiras de cartão do @nads/ui (só dados; o resto do @nads/ui tem efeito no topo e fica como está). Sem isso, o que
//   uma tela importa do índice do core arrasta o core inteiro, e um módulo que só importa o xlsx traz os 470 KB dele;
// - as bibliotecas em arquivos próprios, com nome fixo: mudam pouco, então o navegador guarda de uma publicação para a
//   outra e só baixa de novo o código do nads. O xlsx, o pdf-lib e o node-forge só baixam com a tela que os usa.
const SEM_EFEITO = /[\\/]packages[\\/]core[\\/]src[\\/].*\.ts$|[\\/]packages[\\/]ui[\\/]src[\\/]logosBandeiras\.ts$|[\\/]node_modules[\\/]xlsx[\\/]/;
const SEM_EFEITO_NO_CORE = { moduleSideEffects: (id: string) => !SEM_EFEITO.test(id) };
const npm = (...pacotes: string[]) => new RegExp('[\\\\/]node_modules[\\\\/](' + pacotes.join('|') + ')[\\\\/]');
const BIBLIOTECAS = [
  { name: 'react', test: npm('react', 'react-dom', 'react-router', 'scheduler', 'cookie', 'set-cookie-parser') },
  // o Firestore à parte do resto do Firebase (login, app): juntos passavam de 500 KB
  { name: 'firestore', test: npm('@firebase[\\\\/]firestore', '@firebase[\\\\/]webchannel-wrapper', 're2js', '@grpc') },
  { name: 'firebase', test: npm('firebase', '@firebase', 'idb', 'tslib') },
  { name: 'xlsx', test: npm('xlsx') },
  { name: 'animejs', test: npm('animejs') },
  { name: 'pdf-lib', test: npm('pdf-lib', '@pdf-lib', 'pako') },
  { name: 'node-forge', test: npm('node-forge') },
];

// base '/': as rotas são caminhos de verdade (ex.: /901/movimento/relatorio), então os
// arquivos precisam ser referenciados a partir da raiz do site, não do caminho da página.
export default defineConfig({
  // o banco do Entregas com cache local, sem dado velho na tela: todo onSnapshot passa pelo filtro (ver o arquivo)
  resolve: { alias: [{ find: /^firebase\/firestore$/, replacement: path.resolve(__dirname, 'src/aplicativos/tarefas/dados/ouvirSemDadoVelho.firestore.ts') }] },
  plugins: [react(), versaoDoSite(), tituloDoSite(), ...(APP_DO_SITE ? [appInstalavel(APP_DO_SITE)] : []), ...(ROTAS_DO_SITE ? [rotasProprias()] : [arquivosDoOcr(), avisosDoNadszap()])],
  // o cssTarget (29/12/2026: as Guias saíam em colunas no localhost e tortas no ar): com o alvo de sempre (Firefox 114, sem o :has), o
  // compactador junta "a, b:has(c)" num :is(...), e o seletor mais fraco passa a valer tanto quanto o mais forte. Com navegadores que
  // já têm o :has, a lista fica como foi escrita e o ar sai igual ao localhost
  build: { cssTarget: ['chrome111', 'edge111', 'firefox121', 'safari16.4'], rolldownOptions: { treeshake: SEM_EFEITO_NO_CORE, output: { codeSplitting: { groups: BIBLIOTECAS } } } },
  base: '/',
  // o nads no localhost (01/12/2026, Vitor, na 66: "Failed to fetch" ao trazer o extrato do Drive): o armazenamento do Entregas só
  // libera os sites publicados (CORS); aqui o servidor de desenvolvimento repassa a cópia do Drive (só no dev; o site não usa)
  server: { port: 5178, proxy: { '/__copia-do-drive': { target: 'https://firebasestorage.googleapis.com', changeOrigin: true, rewrite: p => p.replace(/^\/__copia-do-drive/, '') } } },
});
