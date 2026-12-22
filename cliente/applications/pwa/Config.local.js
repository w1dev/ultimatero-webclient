/**
 * UltimateRO: prototipo local del cliente web.
 * Servidor rAthena local (PACKETVER 20250604, pre-renewal) a traves del proxy del Remote Client (puerto 3338).
 * Assets y proxy se piden al mismo host con que se abrio la pagina (127.0.0.1 en el PC, IP de la red local en el celular).
 * address sigue en 127.0.0.1: es a donde conecta el proxy, que corre en el mismo PC que rAthena.
 */
var UR_WEB_ORIGIN = location.protocol + '//' + location.host + '/';
var UR_WS_ORIGIN = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/';

/**
 * UltimateRO: registro remoto de errores para depurar en el celular (solo fuera de 127.0.0.1/localhost).
 * Cada error del juego se manda como GET /__urlog?... y el Remote Client (modo desarrollo) lo imprime
 * en su terminal como "Request: GET /__urlog...". No hay endpoint: la respuesta 404 no importa.
 */
(function () {
	// Solo en la red local de pruebas: en el servidor publico no se manda nada del celular del jugador
	if (!/^(192\.168|10)\./.test(location.hostname)) return;
	var sent = 0;
	function send(kind, msg) {
		if (sent++ > 200) return;
		try {
			new Image().src = '/__urlog?k=' + encodeURIComponent(kind) + '&m=' + encodeURIComponent(String(msg).slice(0, 600)) + '&t=' + Date.now();
		} catch (e) {}
	}
	function fmt(args) {
		return Array.prototype.map.call(args, function (a) {
			if (a && a.stack) return a.message + ' @ ' + a.stack.split('\n').slice(0, 3).join(' | ');
			if (typeof a === 'object') { try { return JSON.stringify(a); } catch (e) { return String(a); } }
			return String(a);
		}).join(' ');
	}
	function hook(w, where) {
		if (!w || w.__urHooked) return;
		w.__urHooked = true;
		w.addEventListener('error', function (e) {
			send(where + ':error', (e.message || (e.target && (e.target.src || e.target.href)) || 'error') + ' ' + (e.filename || '') + ':' + (e.lineno || ''));
		}, true);
		w.addEventListener('unhandledrejection', function (e) { send(where + ':reject', fmt([e.reason])); });
		// Teclado en pantalla: como quedan la zona visible, el desplazamiento y el campo
		['focusin', 'focusout'].forEach(function (type) {
			w.addEventListener(type, function (e) {
				var el = e.composedPath()[0];
				if (!el || !(/^(INPUT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable)) return;
				setTimeout(function () {
					var r = el.getBoundingClientRect(), v = window.visualViewport || {}, c = w.document.querySelector('canvas.ro-scene');
					send(where + ':teclado', type + ' ' + (el.id || el.className) + ' campo=' + [r.left, r.top, r.right, r.bottom].map(Math.round) +
						' inner=' + w.innerWidth + 'x' + w.innerHeight + ' top=' + window.innerWidth + 'x' + window.innerHeight +
						' visible=' + Math.round(v.width) + 'x' + Math.round(v.height) + '+' + Math.round(v.offsetTop) + ' scroll=' + window.scrollY + '/' + w.scrollY +
						' canvas=' + (c ? c.style.width + 'x' + c.style.height : '-'));
				}, 1100);
			}, true);
		});
		// Paquetes de cash shop: "[Network] Send:/Recv:" + instancia del paquete
		var origLog = w.console.log;
		w.console.log = function () {
			try {
				var a0 = arguments[0], pkt = arguments[2];
				if (typeof a0 === 'string' && a0.indexOf('[Network]') !== -1 && pkt && pkt.constructor &&
					/CASH|SCHEDULER/i.test(pkt.constructor.name)) {
					var info = { tab: pkt.tab !== undefined ? pkt.tab : pkt.tabNum, items: pkt.items ? pkt.items.length : (pkt.itemList ? pkt.itemList.length : undefined),
						cash: pkt.cashPoints, kafra: pkt.kafraPoints, count: pkt.count };
					send('pkt', (a0.indexOf('Recv') !== -1 ? 'RECV ' : 'SEND ') + pkt.constructor.name + ' ' + JSON.stringify(info) + (arguments[3] || ''));
				}
			} catch (e) {}
			return origLog.apply(this, arguments);
		};
		['error', 'warn'].forEach(function (lvl) {
			var orig = w.console[lvl];
			w.console[lvl] = function () { send(where + ':' + lvl, fmt(arguments)); return orig.apply(this, arguments); };
		});
	}
	send('start', navigator.userAgent + ' | ' + screen.width + 'x' + screen.height + ' dpr ' + devicePixelRatio);
	hook(window, 'top');
	setInterval(function () {
		var f = document.querySelector('#robrowser iframe, iframe');
		if (f) { try { hook(f.contentWindow, 'game'); } catch (e) {} }
	}, 200);
})();
/**
 * UltimateRO: en la beta, avisar las fallas de dibujo para poder arreglarlas. Solo el texto tecnico de la falla (que pieza y
 * en que linea); nada del jugador, del chat ni de su cuenta. Como mucho 10 por visita. La API la define Core/RenderGuard.js.
 */
(function () {
	if (location.protocol !== 'https:') return;
	var enviados = 0;
	window.addEventListener('ur-falla', function (e) {
		if (enviados++ >= 10) return;
		try { fetch('/__falla?d=' + encodeURIComponent(String(e.detail).slice(0, 700)), { credentials: 'same-origin', cache: 'no-store', keepalive: true }).catch(function () {}); } catch (x) {}
	});
})();
window.ROConfigLocal = {
	servers: [
		{
			display: 'UltimateRO',
			desc: 'Version para celular',
			address: '127.0.0.1',
			port: 6900,
			version: 55,
			langtype: 0,
			packetver: 20250604,
			renewal: false,
			worldMapSettings: { episode: 12 },
			packetKeys: false,
			socketProxy: UR_WS_ORIGIN,
			adminList: []
		}
	],
	remoteClient: UR_WEB_ORIGIN,
	grfList: 'DATA.INI',
	loadLua: true,
	// El cliente 2025 usa ROenglishRE: SystemEN/itemInfo.lua carga la tabla traducida + itemInfo_C.lua (customs)
	usingEnglishProject: true,
	enableCashShop: true,
	// UltimateRO: el cliente de PC no tiene ruleta (dueno, 2026-12-22)
	enableRoulette: false,
	// UltimateRO: sin la ventana de consejos al entrar (viene en coreano y tapa la pantalla del celular)
	showTipsAtStartup: false,
	// UltimateRO: rendimiento en celulares (Renderer.js): densidad maxima del canvas y tope de FPS
	mobileMaxPixelRatio: 1.5,
	mobileFpsLimit: 60,
	skipServerList: true,
	skipIntro: true,
	development: true,
	saveFiles: false
};

/**
 * UltimateRO: version web solo para celular.
 * - En PC (puntero fino) no arranca el juego y muestra un aviso con el link al launcher.
 *   Excepcion: 127.0.0.1/localhost, para desarrollar desde el PC.
 * - En celular vertical muestra un aviso para girarlo (iOS no permite bloquear la orientacion).
 */
(function () {
	var isLocal = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
	var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
	var css =
		'.ur-overlay{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;' +
		'background:#0b0f1a;color:#f3f0e8;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;padding:24px}' +
		'.ur-overlay .ur-box{max-width:420px}' +
		'.ur-overlay h1{font-size:22px;margin:0 0 8px}' +
		'.ur-overlay p{margin:0 0 16px;color:#c9c4b8}' +
		'.ur-overlay a{display:inline-block;padding:12px 20px;border-radius:8px;background:#e0a526;color:#1a1204;font-weight:600;text-decoration:none}' +
		'.ur-overlay a.ur-src{background:none;color:#e0a526;font-weight:400;font-size:14px;text-decoration:underline}' +
		'.ur-overlay .ur-phone{font-size:48px;display:inline-block;animation:ur-rotate 2s ease-in-out infinite}' +
		'@keyframes ur-rotate{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(90deg)}}' +
		'@media (prefers-reduced-motion:reduce){.ur-overlay .ur-phone{animation:none}}' +
		'@media (orientation:portrait) and (pointer:coarse){#ur-rotate{display:flex}}';
	// GPL v3: el codigo de esta version web es publico
	var codigo = '<a class="ur-src" href="https://github.com/w1dev/ultimatero-webclient" target="_blank" rel="noopener">Código fuente (GPL v3)</a>';
	function mount() {
		var style = document.createElement('style');
		style.textContent = css;
		document.head.appendChild(style);

		var rotate = document.createElement('div');
		rotate.id = 'ur-rotate';
		rotate.className = 'ur-overlay';
		rotate.innerHTML = '<div class="ur-box"><div class="ur-phone" aria-hidden="true">📱</div>' +
			'<h1>Gira tu celular</h1><p>UltimateRO se juega en horizontal.</p>' + codigo + '</div>';
		document.body.appendChild(rotate);

		if (!isTouch && !isLocal) {
			var desk = document.createElement('div');
			desk.className = 'ur-overlay';
			desk.style.display = 'flex';
			desk.innerHTML = '<div class="ur-box"><h1>Versión para celular</h1>' +
				'<p>Esta versión web de UltimateRO es solo para celulares. En el PC juega con el launcher.</p>' +
				'<a href="https://ultimate-ro.w1dev.cl/">Descargar el launcher</a><br>' + codigo + '</div>';
			document.body.appendChild(desk);
		}
	}
	if (!isTouch && !isLocal && window.ROBrowser) {
		window.ROBrowser.prototype.start = function () {}; // no arrancar el juego en PC
	}
	if (document.body) mount();
	else document.addEventListener('DOMContentLoaded', mount);
})();
