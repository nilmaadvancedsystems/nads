#!/usr/bin/env node
// Monta o app da Área do Cliente para Android (02/12/2026; o mesmo caminho do app do Entregas, apps/app-entregas/montar.mjs): o
// site do app (VITE_APLICATIVO=app-cliente, ligado ao banco) vai para www/, o Capacitor copia para o projeto Android e o Gradle
// gera o APK em apps/app-cliente/saida/.
//
//   npm run app:cliente                  APK de teste (debug), para instalar direto no celular
//   npm run app:cliente -- --play        pacote da Play Store (.aab), assinado com a chave do android/assinatura.properties
//   npm run app:cliente -- --exemplos    APK de teste com os dados de exemplo (nada vai para o banco)
//
// Precisa do Java 21 e do Android SDK: JAVA_HOME e ANDROID_HOME, ou as pastas em ~/android-ferramentas (jdk-21*, sdk).
// Ainda sem os avisos do Android (a etapa 2): sem o google-services.json.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const aqui = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const web = path.resolve(aqui, '..', 'web');
const android = path.join(aqui, 'android');
const argumentos = process.argv.slice(2);
const play = argumentos.includes('--play');
const exemplos = argumentos.includes('--exemplos');

const rodar = (cmd, cwd, env = {}) => execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

function ferramentas() {
  const pasta = path.join(os.homedir(), 'android-ferramentas');
  let java = process.env.JAVA_HOME || '';
  if (!java && fs.existsSync(pasta)) {
    const jdk = fs.readdirSync(pasta).find(n => /^jdk-21/.test(n));
    if (jdk) java = path.join(pasta, jdk);
  }
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (fs.existsSync(path.join(pasta, 'sdk')) ? path.join(pasta, 'sdk') : '');
  if (!java || !sdk) throw new Error('Falta o Java 21 ou o Android SDK (JAVA_HOME e ANDROID_HOME, ou a pasta ' + pasta + ').');
  return { java, sdk };
}

/** A versão do nads (0.1.95) e o código do Android (1095): sobe a cada publicação, como a Play Store pede. */
function versao() {
  const texto = fs.readFileSync(path.join(web, 'src', 'versao.ts'), 'utf8');
  const nome = /VERSAO_SISTEMA = '([^']+)'/.exec(texto)?.[1] || '0.0.1';
  const [a, b, c] = nome.split('.').map(n => parseInt(n, 10) || 0);
  return { nome, codigo: a * 1_000_000 + b * 1000 + c };
}


const { java, sdk } = ferramentas();
const v = versao();
console.log('App da Área do Cliente ' + v.nome + ' (código ' + v.codigo + ')' + (exemplos ? ', com dados de exemplo' : '') + (play ? ', para a Play Store' : ', APK de teste'));

// 1. o site do app
rodar('npx vite build --mode ' + (exemplos ? 'exemplos' : 'banco') + ' --outDir ' + JSON.stringify(path.join(aqui, 'www')) + ' --emptyOutDir', web, { VITE_APLICATIVO: 'app-cliente' });
// 2. o projeto Android com o site novo
rodar('npx cap sync android', aqui);
fs.writeFileSync(path.join(android, 'local.properties'), 'sdk.dir=' + sdk.replace(/\\/g, '/') + '\n');
// 3. o APK (ou o .aab da Play Store)
const gradle = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';
const tarefa = play ? 'bundleRelease' : 'assembleDebug';
rodar(gradle + ' ' + tarefa + ' --no-daemon -PcodigoDaVersao=' + v.codigo + ' -PnomeDaVersao=' + v.nome, android, { JAVA_HOME: java, ANDROID_HOME: sdk });

const saida = path.join(aqui, 'saida');
fs.mkdirSync(saida, { recursive: true });
const origem = play
  ? path.join(android, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
  : path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const final = path.join(saida, 'nilma-cliente-' + v.nome + (exemplos ? '-exemplos' : '') + (play ? '.aab' : '-teste.apk'));
fs.copyFileSync(origem, final);
console.log('Pronto: ' + final);
