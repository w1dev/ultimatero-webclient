/**
 * UltimateRO: recomienda dejar el juego como acceso directo en la pantalla de inicio.
 *
 * Una barra de una linea sobre la pantalla de login; nunca durante el juego ni mientras se escribe. En Android abre el
 * aviso del propio navegador; donde no existe (iPhone, Firefox...) muestra los pasos. Si la cierran no vuelve en 7 dias.
 */
(function () {
	'use strict';
	var KEY = 'ur-acceso-directo', DIAS = 7, ua = navigator.userAgent;
	var instalado = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
	var tactil = matchMedia('(pointer: coarse)').matches;
	if (instalado || !tactil) return;

	function leer() { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } }
	function guardar(hasta) { try { localStorage.setItem(KEY, String(hasta)); } catch (e) {} }
	if (Date.now() < leer()) return;

	var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
	// Navegador dentro de otra app (Discord, Instagram...): no puede crear accesos directos
	var dentroDeApp = /; wv\)|FBAN|FBAV|Instagram|Discord/i.test(ua) || (ios && !/Safari\//.test(ua));

	var COMPARTIR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-4px" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M6 11H5v10h14V11h-1"/></svg>';
	function pasos() {
		if (dentroDeApp) return ['Copia tu enlace de invitación.', 'Ábrelo en <b>' + (ios ? 'Safari' : 'Chrome') + '</b>, no dentro de esta app.', 'Ahí te mostraremos cómo dejarlo en tu inicio.'];
		if (ios) return ['Toca <b>Compartir</b> ' + COMPARTIR + '. Si no lo ves, está en el menú <b>···</b>', 'Elige <b>Agregar a inicio</b> y confirma.', 'Abre UltimateRO desde el ícono nuevo. La primera vez vuelve a cargar todo.'];
		if (/SamsungBrowser/.test(ua)) return ['Toca el menú <b>☰</b>, abajo a la derecha.', 'Elige <b>Agregar página a</b> y luego <b>Pantalla de inicio</b>.', 'Abre UltimateRO desde el ícono nuevo.'];
		return ['Toca el menú <b>⋮</b> del navegador.', 'Elige <b>Agregar a la pantalla principal</b> o <b>Instalar</b>.', 'Abre UltimateRO desde el ícono nuevo.'];
	}

	var css =
		'#ur-acceso{position:fixed;top:max(6px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:99990;display:none;align-items:center;gap:8px;' +
		'box-sizing:border-box;max-width:calc(100vw - 12px);min-height:44px;padding:0 4px 0 14px;border-radius:10px;background:#0b0f1a;color:#f3f0e8;' +
		'font:14px/1.25 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;white-space:nowrap}' +
		'#ur-acceso.ver{display:flex}' +
		'#ur-acceso button,#ur-pasos button{font:inherit;border:0;cursor:pointer;touch-action:manipulation}' +
		'#ur-acceso .si,#ur-pasos .si{min-height:36px;padding:0 14px;border-radius:7px;background:#e0a526;color:#1a1204;font-weight:600}' +
		'#ur-acceso .no{width:44px;height:44px;background:none;color:#c9c4b8;font-size:20px;line-height:1}' +
		'#ur-acceso .corto{display:none}' +
		'@media (max-width:599px){#ur-acceso .largo{display:none}#ur-acceso .corto{display:inline}}' +
		'#ur-pasos{position:fixed;inset:0;z-index:99995;display:none;align-items:center;justify-content:center;box-sizing:border-box;padding:10px;overflow:auto;' +
		'background:rgba(6,8,16,.9);color:#f3f0e8;font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
		'#ur-pasos.ver{display:flex}' +
		'#ur-pasos>div{width:100%;max-width:460px;margin:auto}' +
		'#ur-pasos h2{font-size:18px;line-height:1.25;margin:0 0 8px}' +
		'#ur-pasos ol{margin:0 0 12px;padding-left:22px}#ur-pasos li{margin:0 0 6px}' +
		'#ur-pasos .si{min-height:44px;padding:0 24px}';

	var aviso = null, barra, panel, listo = false;

	// Android: el navegador avisa que se puede instalar; se guarda para abrirlo con nuestro boton
	addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); aviso = e; });
	addEventListener('appinstalled', function () { guardar(Date.now() + 3650 * 864e5); cerrar(); });

	function cerrar() {
		listo = true;
		if (barra) barra.remove();
		if (panel) panel.remove();
	}

	function agregar() {
		if (!aviso) { panel.classList.add('ver'); barra.classList.remove('ver'); panel.querySelector('button').focus(); return; }
		var a = aviso;
		aviso = null; // solo sirve una vez
		a.prompt();
		a.userChoice.then(function (r) { guardar(Date.now() + (r.outcome === 'accepted' ? 3650 : DIAS) * 864e5); cerrar(); });
	}

	function login() {
		var e = document.querySelector('[id^="WinLogin"]');
		return !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none';
	}
	// El login pone el cursor en el campo por su cuenta, sin abrir el teclado: solo cuenta si la persona ya toco la pantalla
	var toco = false;
	addEventListener('touchstart', function () { toco = true; }, { capture: true, passive: true });
	function escribiendo() {
		if (!toco) return false;
		var e = document.activeElement;
		while (e && e.shadowRoot && e.shadowRoot.activeElement) e = e.shadowRoot.activeElement;
		return !!e && /^(INPUT|TEXTAREA)$/.test(e.tagName);
	}

	function montar() {
		var st = document.createElement('style');
		st.textContent = css;
		document.head.appendChild(st);

		barra = document.createElement('div');
		barra.id = 'ur-acceso';
		barra.setAttribute('role', 'region');
		barra.setAttribute('aria-label', 'Acceso directo');
		barra.innerHTML = '<span class="largo">Juega a pantalla completa: deja UltimateRO en tu inicio</span><span class="corto">Juega a pantalla completa</span>' +
			'<button class="si" type="button">Agregar a inicio</button><button class="no" type="button" aria-label="Ahora no">✕</button>';
		panel = document.createElement('div');
		panel.id = 'ur-pasos';
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', 'Agregar UltimateRO a tu inicio');
		panel.innerHTML = '<div><h2>Deja UltimateRO en tu inicio</h2><ol><li>' + pasos().join('</li><li>') + '</li></ol><button class="si" type="button">Entendido</button></div>';
		barra.querySelector('.si').addEventListener('click', agregar);
		barra.querySelector('.no').addEventListener('click', function () { guardar(Date.now() + DIAS * 864e5); cerrar(); });
		panel.querySelector('.si').addEventListener('click', function () { guardar(Date.now() + DIAS * 864e5); cerrar(); });
		// Los toques no deben llegar al juego que esta detras
		[barra, panel].forEach(function (n) { ['touchstart', 'touchend', 'mousedown', 'mouseup', 'pointerdown'].forEach(function (t) { n.addEventListener(t, function (e) { e.stopPropagation(); }); }); document.body.appendChild(n); });

		var visto = false, reloj = setInterval(function () {
			if (listo) return clearInterval(reloj);
			var hay = login();
			if (hay) visto = true;
			else if (visto) { cerrar(); return clearInterval(reloj); } // entro al juego: no molestar mas en esta visita
			if (!panel.classList.contains('ver')) barra.classList.toggle('ver', hay && !escribiendo());
		}, 400);
	}
	if (document.body) montar();
	else document.addEventListener('DOMContentLoaded', montar);
})();
