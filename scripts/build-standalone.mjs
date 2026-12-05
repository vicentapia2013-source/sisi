import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distAssetsDir = path.join(rootDir, 'dist', 'assets');

if (!fs.existsSync(distAssetsDir)) {
  throw new Error('dist/assets not found. Run "vite build" first.');
}

const cssFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.css')).sort();
if (cssFiles.length === 0) {
  throw new Error('No compiled CSS bundle found in dist/assets.');
}

const cssContent = cssFiles
  .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style');

const buildResult = await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [
    {
      name: 'skip-css-imports',
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, () => ({
          contents: '',
          loader: 'js',
        }));
      },
    },
  ],
  write: false,
});

const jsContent = buildResult.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>La Casa de los Muertos · Shooter 16-Bit SNES</title>
    <meta name="description" content="Shooter sobre rieles estilo House of the Dead con gráficos pixel art de 16 bits estilo SNES, puntero con ratón y 4 zonas con jefe final." />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Silkscreen:wght@400;700&display=swap" rel="stylesheet" />
    <style>${cssContent}</style>
  </head>
  <body data-state="title" class="bg-[#090811] text-[#f3efe0] overflow-hidden select-none">
    <div id="root"></div>
    <script>${jsContent}</script>
  </body>
</html>
`;

const rootOut = path.join(rootDir, 'LaCasaDeLosMuertos16Bit.html');
const publicOut = path.join(rootDir, 'public', 'LaCasaDeLosMuertos16Bit.html');
const distOut = path.join(rootDir, 'dist', 'LaCasaDeLosMuertos16Bit.html');

fs.mkdirSync(path.dirname(publicOut), { recursive: true });
fs.writeFileSync(rootOut, html, 'utf8');
fs.writeFileSync(publicOut, html, 'utf8');
fs.writeFileSync(distOut, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Standalone Windows HTML generated: ${rootOut} (${sizeKb} KB)`);
