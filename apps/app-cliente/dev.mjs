#!/usr/bin/env node
// O site do app da Área do Cliente no navegador, para ver e testar (02/12/2026): o vite com VITE_APLICATIVO=app-cliente e os
// dados de exemplo (abra /cliente/exemplo). No navegador, a camada do Android não faz nada (o PDF baixa como no site).
//   node apps/app-cliente/dev.mjs [porta]
import { spawn } from 'node:child_process';
import path from 'node:path';

const aqui = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const porta = process.argv[2] || '5462';
const vite = spawn('npx vite --port ' + porta + ' --strictPort', { cwd: path.resolve(aqui, '..', 'web'), stdio: 'inherit', shell: true, env: { ...process.env, VITE_APLICATIVO: 'app-cliente' } });
vite.on('exit', codigo => process.exit(codigo ?? 0));
