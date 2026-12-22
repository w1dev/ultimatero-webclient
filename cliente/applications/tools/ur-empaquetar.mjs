// UltimateRO: genera dist/Web listo para servir (un solo Online.js minificado + nuestra configuracion).
// Uso: node applications/tools/ur-empaquetar.mjs     Se abre en /dist/Web/index.html
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// GPL v3: quien usa el cliente debe poder encontrar el codigo. Va en la pantalla de carga y en los avisos de Config.local.js
const CODIGO = 'https://github.com/w1dev/ultimatero-webclient';

const root = path.resolve(import.meta.dirname, '../..');
const out = path.join(root, 'dist/Web');
execFileSync(process.execPath, ['applications/tools/builder-web.mjs', '--O', '--PWA', '--m'], { cwd: root, stdio: 'inherit' });
if (!fs.existsSync(path.join(out, 'Online.js'))) throw new Error('No se genero Online.js');

// La misma configuracion que en desarrollo, sin el modo development
const cfg = fs.readFileSync(path.join(root, 'applications/pwa/Config.local.js'), 'utf8');
if (!/development: true/.test(cfg)) throw new Error('Config.local.js: no encontre "development: true"');
fs.writeFileSync(path.join(out, 'Config.local.js'), cfg.replace('development: true', 'development: false'));

// El empaquetador escribe su propio Config.js, con otras funciones encendidas y apagadas: usar el de desarrollo
fs.copyFileSync(path.join(root, 'applications/pwa/Config.js'), path.join(out, 'Config.js'));

const html = path.join(out, 'index.html');
const pagina = fs.readFileSync(html, 'utf8');
const conEnlace = pagina.replace(
	/(<div id="ro-preloader">[\s\S]*?<\/p>)/,
	`$1
            <p style="position:absolute;bottom:12px;left:0;right:0;margin:0;text-align:center;font:13px/1.4 system-ui,sans-serif;color:#c9c4b8">
                Basado en roBrowser, software libre (GPL v3).
                <a href="${CODIGO}" target="_blank" rel="noopener" style="color:#e8b84b;display:inline-block;padding:8px">Código fuente</a>
            </p>`
);
// Acceso directo: aviso en el login e iconos propios (sin ur-iconos/ queda el icono de roBrowser)
fs.copyFileSync(path.join(root, 'applications/pwa/ur-instalar.js'), path.join(out, 'ur-instalar.js'));
const ICONOS = path.join(root, 'applications/pwa/ur-iconos');
const hayIconos = fs.existsSync(ICONOS);
if (hayIconos) for (const f of fs.readdirSync(ICONOS)) fs.copyFileSync(path.join(ICONOS, f), path.join(out, f));
if (conEnlace === pagina) throw new Error('index.html: no encontre la pantalla de carga para poner el enlace al codigo');
fs.writeFileSync(
	html,
	conEnlace
		.replace('user-scalable=no"', 'user-scalable=no, interactive-widget=overlays-content"')
		.replace(/<title>.*?<\/title>/, '<title>UltimateRO</title>')
		.replace(/(name="apple-mobile-web-app-title" content=")[^"]*/, '$1UltimateRO')
		.replace(/(name="description" content=")[^"]*/, '$1UltimateRO desde el celular')
		.replace(/(name="theme-color" content=")[^"]*/, '$1#0b0f1a')
		// Con credenciales: el servidor pone en el manifiesto la direccion de entrada de cada persona
		.replace(/<link rel="manifest"[^>]*>/, '<link rel="manifest" href="./manifest.webmanifest" crossorigin="use-credentials">\n        <script src="ur-instalar.js"></script>')
		.replace(/(rel="apple-touch-icon" href=")[^"]*/, hayIconos ? '$1./icono-iphone-180.png' : '$1./icon.png')
		.replace(/(rel="icon" type="image\/png" href=")[^"]*/, hayIconos ? '$1./icono-192.png' : '$1./icon.png')
);
// Capturas de 6 MB para la instalacion como app que no usamos
for (const f of ['screenshotwide.png', 'screenshotnarrow.png']) fs.rmSync(path.join(out, f), { force: true });
const man = path.join(out, 'manifest.webmanifest');
const m = JSON.parse(fs.readFileSync(man, 'utf8'));
delete m.screenshots;
delete m.protocol_handlers;
delete m.display_override;
Object.assign(m, { id: '/', start_url: './', scope: './', lang: 'es', orientation: 'landscape', theme_color: '#0b0f1a', background_color: '#0b0f1a' });
if (hayIconos) {
	m.icons = [
		{ src: './icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
		{ src: './icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
		{ src: './icono-recortable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
	];
}
fs.writeFileSync(man, JSON.stringify(m, null, '\t'));
console.log('Listo:', out);
