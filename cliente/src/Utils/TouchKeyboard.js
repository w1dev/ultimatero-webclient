/**
 * Utils/TouchKeyboard.js
 *
 * UltimateRO: teclado en pantalla de los celulares.
 *
 * Al abrirse, el navegador achica la zona visible y (Safari) desplaza la pagina para mostrar el campo. El juego lo tomaba
 * como un cambio de tamano: rehacia el canvas (pantalla negra) y reacomodaba las ventanas. Aqui, mientras se escribe:
 *  - la ventana del campo sube hasta dejarlo arriba de la pantalla, fuera del alcance del teclado;
 *  - Renderer y MobileUI ignoran los cambios de tamano (isKeyboardOpen), salvo que se gire el celular;
 *  - la pagina se mantiene sin desplazar.
 */
import { isTouchScreen } from 'Utils/TouchScreen.js';

const FIELD_TOP = 8;
const RECENT_TOUCH_MS = 1500;
const CLOSE_MS = 600;
const TEXT_TYPES = /^(text|password|search|number|tel|email|url)$/;

let _field = null;
let _host = null;
let _shift = 0;
let _width = 0;
let _lastTouch = -Infinity;
let _closeTimer = null;

/**
 * @returns {boolean} the on-screen keyboard is (or is about to be) open, and the phone was not rotated since
 */
export function isKeyboardOpen() {
	return !!(_field || _closeTimer) && window.innerWidth === _width;
}

function isTextField(el) {
	if (!(el instanceof HTMLElement) || el.readOnly || el.disabled) {
		return false;
	}
	return el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXT_TYPES.test(el.type));
}

/**
 * @param {Element} el
 * @returns {HTMLElement} the window (child of body) an element belongs to, through Shadow DOM
 */
function windowOf(el) {
	let node = el;
	while (node && node.parentNode !== document.body) {
		node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
	}
	return node;
}

function pinPage() {
	window.scrollTo(0, 0);
	document.documentElement.scrollTop = 0;
	document.body.scrollTop = 0;
	try {
		// En desarrollo el juego va dentro de un iframe: la que se desplaza es la pagina de afuera
		if (window.top !== window) {
			window.top.scrollTo(0, 0);
		}
	} catch (_e) {
		// Pagina de otro sitio: no se puede tocar
	}
}

function shiftWindow(px) {
	_shift = px;
	if (_host) {
		_host.style.translate = px ? `0 ${-px}px` : '';
	}
}

/**
 * Deja el campo a FIELD_TOP del borde. Se repite cuando aparece el teclado: la ventana pudo moverse entretanto.
 */
function placeField() {
	if (_field && _field.isConnected) {
		shiftWindow(Math.max(0, Math.round(_shift + _field.getBoundingClientRect().top - FIELD_TOP)));
	}
	pinPage();
}

function open(field) {
	const host = windowOf(field);
	if (!host) {
		return;
	}
	if (_host && _host !== host) {
		shiftWindow(0);
	}
	if (!isKeyboardOpen()) {
		_width = window.innerWidth;
	}
	clearTimeout(_closeTimer);
	_closeTimer = null;
	_field = field;
	_host = host;
	placeField();
	setTimeout(placeField, 350);
}

function close() {
	if (!_field) {
		return;
	}
	_field = null;
	clearTimeout(_closeTimer);
	// Pasar de un campo a otro es blur + focus: si llega otro foco, open() cancela esto
	_closeTimer = setTimeout(() => {
		_closeTimer = null;
		shiftWindow(0);
		_host = null;
		pinPage();
		window.dispatchEvent(new Event('resize'));
	}, CLOSE_MS);
}

function init() {
	if (typeof window === 'undefined' || !isTouchScreen()) {
		return;
	}

	window.addEventListener(
		'touchstart',
		event => {
			_lastTouch = performance.now();
			const target = event.composedPath()[0];
			// Tocar fuera de la ventana cierra el teclado (el mapa anula el toque y Safari no lo cerraria)
			if (_field && target instanceof Element && windowOf(target) !== _host) {
				_field.blur();
			}
		},
		{ capture: true, passive: true }
	);
	window.addEventListener('touchend', () => (_lastTouch = performance.now()), { capture: true, passive: true });

	window.addEventListener(
		'focusin',
		event => {
			const field = event.composedPath()[0];
			// Un foco puesto por el juego al abrir una ventana no saca el teclado
			if (isTextField(field) && performance.now() - _lastTouch < RECENT_TOUCH_MS) {
				open(field);
			}
		},
		true
	);
	window.addEventListener('focusout', close, true);
	// Tocar un campo que ya tenia el foco (login) saca el teclado sin que haya focusin
	window.addEventListener(
		'click',
		event => {
			const field = event.composedPath()[0];
			if (field !== _field && isTextField(field)) {
				open(field);
			}
		},
		true
	);

	const keepPinned = () => {
		if (isKeyboardOpen()) {
			placeField();
		}
	};
	window.addEventListener('resize', keepPinned);
	window.addEventListener('scroll', keepPinned, true);
	let top = window;
	try {
		if (window.top.document) {
			top = window.top;
		}
	} catch (_e) {
		// Pagina de otro sitio
	}
	top.addEventListener('scroll', keepPinned);
	if (top.visualViewport) {
		top.visualViewport.addEventListener('scroll', keepPinned);
		top.visualViewport.addEventListener('resize', keepPinned);
	}
}

init();
