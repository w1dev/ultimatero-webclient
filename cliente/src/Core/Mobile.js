/**
 * Core/Mobile.js
 *
 * Help to handle touch devices
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 *
 * @author Vincent Thibault
 */
// TODO: resize event on mobile keyboard bug
// TODO: body overflow
// TODO: responsive design

/**
 * Import dependencies
 */
import Context from 'Core/Context.js';
import Events from 'Core/Events.js';
import Camera from 'Renderer/Camera.js';
import Session from 'Engine/SessionStorage.js';
import Mouse from 'Controls/MouseEventHandler.js';
import KEYS from 'Controls/KeyEventHandler.js';
import MobileUI from 'UI/Components/MobileUI/MobileUI.js';
import { deepElementFromPoint } from 'UI/TouchDrag.js'; // UltimateRO
import EntityManager from 'Renderer/EntityManager.js'; // UltimateRO

/**
 * @var {boolean} is doing a gesture ?
 */
let _processGesture = false;

/**
 * @var {number} save angle and scale value
 */
let _scale, _angle, _touches, _intersect;

/**
 * Timer to detect delayed click
 */
let _timer = -1;

/**
 * UltimateRO: cada dedo se sigue por separado. Antes se contaban los que hubiera en la pantalla: caminar con el joystick
 * y tocar un enemigo a la vez era un gesto de camara, y el joystick se iba detras del ultimo dedo.
 * Los botones del celular (MobileUI) atienden sus propios dedos y no pasan por aqui.
 */
const _uiFingers = new Set();
const _mapFingers = new Set();

/**
 * @var {object|null} dedo del joystick: { id, x, y, time, moved }
 */
let _stick = null;

/**
 * @var {boolean} el personaje camina hacia el dedo apoyado en el mapa
 */
let _pressed = false;

/**
 * Dos dedos casi juntos son un gesto de camara; toque: el joystick no se movio; espera: que el juego vea que hay bajo el dedo
 */
const STICK = { gestureMs: 150, tapMs: 300, waitMs: 100 };

/**
 * @var {boolean} the page itself is zoomed in (browser pinch or input focus zoom):
 * touches are left to the browser so the user can pinch the page back out
 */
let _pageZoomed = false;

/**
 * Viewport meta applied when the host page doesn't define one: `width=device-width` keeps
 * mobile browsers from laying the page out at desktop width (and zooming into focused
 * inputs to compensate), `maximum-scale=1` suppresses the input focus zoom on iOS WebKit.
 */
const VIEWPORT_META = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';

/**
 * Elements that must receive the tap themselves (as synthesized mouse
 * events) instead of being treated as a click on the map.
 */
const UI_TOUCH_SELECTOR =
	'input, textarea, select, button, a, label, [contenteditable], ui-button, [data-background], [data-hover], [data-down], .event_add_cursor, td.tab, .draggable, #ContextMenu';

/**
 * Does the touch land on an interactive UI element (walking through Shadow DOM) ?
 *
 * @param {TouchEvent} event
 * @return {boolean}
 */
function isUITouch(event) {
	const path = event.composedPath ? event.composedPath() : [event.target];

	for (const node of path) {
		if (!(node instanceof Element)) {
			continue;
		}

		if (node instanceof HTMLCanvasElement) {
			return false;
		}

		if (node.matches(UI_TOUCH_SELECTOR)) {
			return true;
		}
	}

	return false;
}

/**
 * Make sure the document has a viewport meta (see VIEWPORT_META).
 */
function ensureViewportMeta() {
	if (!document.head || document.head.querySelector('meta[name="viewport"]')) {
		return;
	}

	const meta = document.createElement('meta');
	meta.name = 'viewport';
	meta.content = VIEWPORT_META;
	document.head.appendChild(meta);
}

/**
 * Track the browser page zoom (visual viewport smaller than the layout viewport).
 * While zoomed, the canvas gets back its native touch handling (see `body.ro-page-zoomed`
 * in UI/Common.css) and our touch controls step aside.
 */
function onVisualViewportResize() {
	_pageZoomed = window.visualViewport.scale > 1.01;
	document.body.classList.toggle('ro-page-zoomed', _pageZoomed);
}

/**
 * @namespace Mobile
 */
class Mobile {
	/**
	 * Initialize
	 */
	static init() {}
}

/**
 * Return distance between touches
 *
 * @param {TouchList} touches
 * @return {number} distance
 */
function touchDistance(touches) {
	const x = touches[0].pageX - touches[1].pageX;
	const y = touches[0].pageY - touches[1].pageY;

	return Math.sqrt(x * x + y * y);
}

/**
 * Get angle from touches
 *
 * @param {TouchList} touches
 * @return {number} rotation angle
 */
function touchAngle(touches) {
	const x = touches[0].pageX - touches[1].pageX;
	const y = touches[0].pageY - touches[1].pageY;

	return (Math.atan2(y, x) * 180) / Math.PI;
}

/**
 * Get translation size (width)
 *
 * @param {TouchList} old touches
 * @param {TouchList} new touches
 */
function touchTranslationX(oldTouches, touches) {
	const x1 = touches[0].pageX - oldTouches[0].pageX;
	const x2 = touches[1].pageX - oldTouches[1].pageX;

	if (
		x1 &&
		x2 && // need a direction
		x1 < 0 === x2 < 0 && // same direction
		Math.abs(1 - x1 / x2) < 0.25 // need a coordinate movement
	) {
		return (x1 + x2) >> 1;
	}

	return 0;
}

/**
 * Get translation size (height)
 *
 * @param {TouchList} old touches
 * @param {TouchList} new touches
 */
function touchTranslationY(oldTouches, touches) {
	const y1 = touches[0].pageY - oldTouches[0].pageY;
	const y2 = touches[1].pageY - oldTouches[1].pageY;

	if (
		y1 &&
		y2 && // need a direction
		y1 < 0 === y2 < 0 && // same direction
		Math.abs(1 - y1 / y2) < 0.25 // need a coordinate movement
	) {
		return (y1 + y2) >> 1;
	}

	return 0;
}

/**
 * UltimateRO: mantener presionado = clic derecho. En celular no habia forma de abrir el menu de otro jugador (invitar a la
 * guild o a la party, chat, comercio, ver equipo) ni el de la mascota u homunculo. Un toque corto hace lo de siempre.
 */
const HOLD = { ms: 300, distance: 14 }; // ademas de los 200 ms del toque
let _holdTimer = -1;
let _holdStart = null;

function holdTarget() {
	const entity = EntityManager.getOverEntity();
	if (!entity || entity === Session.Entity || Mouse.state === Mouse.MOUSE_STATE.USESKILL) {
		return null;
	}
	const { TYPE_PC, TYPE_PET, TYPE_HOM, TYPE_MERC } = entity.constructor;
	return [TYPE_PC, TYPE_PET, TYPE_HOM, TYPE_MERC].includes(entity.objecttype) ? entity : null;
}

function cancelHold() {
	if (_holdTimer > -1) {
		Events.clearTimeout(_holdTimer);
		_holdTimer = -1;
		return true;
	}
	return false;
}

function startHold(entity) {
	_holdStart = { x: Mouse.screen.x, y: Mouse.screen.y };
	_holdTimer = Events.setTimeout(() => {
		_holdTimer = -1;
		Mouse.intersect = false;
		_intersect = false;
		_held = true;
		if (navigator.vibrate) {
			navigator.vibrate(15);
		}
		Mouse.screen.x = _holdStart.x;
		Mouse.screen.y = _holdStart.y;
		entity.onContextMenu();
	}, HOLD.ms);
}

/**
 * @var {boolean} este toque ya abrio el menu: al levantar el dedo no se hace nada mas
 */
let _held = false;

/**
 * Delayed tap on the map: only dispatched when no gesture started meanwhile
 */
const delayedClick = () => {
	if (_processGesture) {
		return;
	}

	_timer = -1;

	// UltimateRO: dedo todavia apoyado sobre otro personaje: esperar para saber si es toque o mantener
	const target = _intersect && holdTarget();
	if (target) {
		startHold(target);
		return;
	}

	pressMap();
};

function pressMap() {
	_pressed = true;

	if (Mobile.onTouchStart) {
		Mobile.onTouchStart();
	}

	if (!_intersect) {
		releaseMap();
	}

	Mouse.intersect = _intersect;
}

function releaseMap() {
	_pressed = false;

	if (Mobile.onTouchEnd) {
		Mobile.onTouchEnd();
	}
}

function cancelTap() {
	if (_timer > -1) {
		Events.clearTimeout(_timer);
		_timer = -1;
	}
	cancelHold();
	_held = false;
}

/**
 * Toque en el mapa. Espera un poco antes de actuar, por si resulta ser un gesto.
 *
 * @param {number} x
 * @param {number} y
 * @param {boolean} fingerDown el dedo sigue apoyado
 * @param {number} delay
 */
function startTap(x, y, fingerDown, delay) {
	Mouse.screen.x = x;
	Mouse.screen.y = y;

	if (!Session.FreezeUI) {
		Mouse.intersect = true;
	}
	_intersect = fingerDown && !Session.FreezeUI;
	_timer = Events.setTimeout(delayedClick, delay);
}

/**
 * Dedos apoyados en el mapa, en orden
 */
function mapTouches(event) {
	return [...event.touches].filter(touch => _mapFingers.has(touch.identifier));
}

function endStick() {
	_stick = null;
	MobileUI.stickEnd();
}

function endGesture() {
	_processGesture = false;
	KEYS.SHIFT = false;
	Camera.rotate(false);
	// El otro dedo del gesto, si sigue apoyado, ya no cuenta
	_mapFingers.clear();
}

/**
 * Olvidar los dedos que se levantaron sin avisar (su ventana se cerro con el dedo encima)
 */
function forgetLostFingers(event) {
	const down = new Set([...event.touches].map(touch => touch.identifier));

	for (const fingers of [_uiFingers, _mapFingers]) {
		for (const id of fingers) {
			if (!down.has(id)) {
				fingers.delete(id);
			}
		}
	}
	if (_stick && !down.has(_stick.id)) {
		endStick();
	}
	if (_processGesture && !_mapFingers.size) {
		endGesture();
	}
}

/**
 * Start touching the screen
 * Process gesture, or action
 */
const onTouchStart = event => {
	forgetLostFingers(event);

	// Let the browser deliver the tap to the UI element as mouse events
	// (mouseenter/mousedown/click), exactly like a mouse would do.
	// Extra fingers landing during a UI touch stay with the UI too.
	if (_pageZoomed || _uiFingers.size || isUITouch(event)) {
		for (const touch of event.changedTouches) {
			_uiFingers.add(touch.identifier);
		}
		if (_timer > -1) {
			Events.clearTimeout(_timer);
			_timer = -1;
		}
		return;
	}

	event.preventDefault();
	event.stopImmediatePropagation();

	for (const touch of event.changedTouches) {
		startMapFinger(event, touch);
	}
};

function startMapFinger(event, touch) {
	const { identifier: id, clientX: x, clientY: y } = touch;

	if (!_stick && !_mapFingers.size && MobileUI.canStick(x, y)) {
		_stick = { id, x, y, time: performance.now(), moved: false };
		MobileUI.stickStart(x, y);
		return;
	}

	// Pellizcar la pantalla con un dedo en la zona del joystick
	if (_stick && !_stick.moved && !_mapFingers.size && performance.now() - _stick.time < STICK.gestureMs) {
		_mapFingers.add(_stick.id);
		endStick();
	}

	_mapFingers.add(id);
	cancelTap();

	// Gesture
	if (_mapFingers.size > 1) {
		if (_pressed) {
			releaseMap();
		}
		_touches = mapTouches(event);
		if (_touches.length > 1) {
			_scale = touchDistance(_touches);
			_angle = touchAngle(_touches);
			_processGesture = true;
		}
		return;
	}

	// Delayed click (to detect gesture)
	startTap(touch.pageX, touch.pageY, true, 200);
}

/**
 * Hook touch end to know when a gesture end
 * process OnMouseUp if no gesture detected
 */
function onTouchEnd(event) {
	for (const touch of event.changedTouches) {
		const id = touch.identifier;

		if (_stick && _stick.id === id) {
			const { x, y, time, moved } = _stick;
			endStick();
			// Sin mover el joystick era un toque en el mapa: atacar, caminar o recoger lo que hay ahi
			if (!moved && !_mapFingers.size && performance.now() - time < STICK.tapMs) {
				cancelTap();
				startTap(x, y, false, STICK.waitMs);
			}
		} else if (!_uiFingers.delete(id) && _mapFingers.has(id)) {
			endMapFinger(id);
		}
	}
}

function endMapFinger(id) {
	_mapFingers.delete(id);

	if (_processGesture) {
		endGesture();
		return;
	}

	if (_timer > -1) {
		_intersect = false;
		return;
	}

	// UltimateRO: ya se abrio el menu, o se solto antes de tiempo (era un toque normal)
	if (_held) {
		_held = false;
		return;
	}
	if (cancelHold()) {
		_intersect = false;
		pressMap();
		return;
	}

	releaseMap();
	Mouse.intersect = false;
}

/**
 * The browser aborted the touch sequence: drop any pending tap or gesture
 * without acting on the map.
 */
function onTouchCancel(event) {
	for (const touch of event.changedTouches) {
		const id = touch.identifier;

		if (_stick && _stick.id === id) {
			endStick();
		} else if (!_uiFingers.delete(id) && _mapFingers.delete(id)) {
			cancelTap();
			if (_processGesture) {
				endGesture();
			} else if (_pressed) {
				// Map press already dispatched: release it so walking stops
				releaseMap();
			}
			_intersect = false;
			Mouse.intersect = false;
		}
	}
}

/**
 * Process gesture (scale, rotate)
 * Else move.
 */
function onTouchMove(event) {
	event.stopImmediatePropagation();

	if (_stick) {
		for (const touch of event.changedTouches) {
			if (touch.identifier === _stick.id && MobileUI.stickMove(touch.clientX, touch.clientY)) {
				_stick.moved = true;
			}
		}
	}

	const touches = mapTouches(event);
	if (!touches.length) {
		return;
	}

	Mouse.screen.x = touches[0].pageX;
	Mouse.screen.y = touches[0].pageY;

	// UltimateRO: si el dedo se mueve no es "mantener": sigue como un toque normal (caminar)
	if (
		_holdTimer > -1 &&
		Math.hypot(Mouse.screen.x - _holdStart.x, Mouse.screen.y - _holdStart.y) > HOLD.distance &&
		cancelHold()
	) {
		pressMap();
		return;
	}

	// Not in gesture, just process
	if (!_processGesture || touches.length < 2) {
		return;
	}

	const scale = touchDistance(touches) - _scale;
	//var angle = touchAngle(touches) / _angle;
	const x = Math.abs(touchTranslationX(_touches, touches));
	const y = Math.abs(touchTranslationY(_touches, touches));

	if (!Camera.action.active && (x > 10 || y > 10)) {
		KEYS.SHIFT = y > x;
		Camera.rotate(true);
		return;
	}

	// Process zoom
	if (Math.abs(scale) > 10) {
		Camera.zoomFinal -= scale * 0.1;
		Camera.zoomFinal = Math.min(
			Camera.zoomFinal,
			Math.abs(Camera.altitudeTo - Camera.altitudeFrom) * Camera.MAX_ZOOM
		);
		Camera.zoomFinal = Math.max(Camera.zoomFinal, 2.0);
	}
}

/**
 * Al salir del juego con dedos apoyados (llamada, cambio de aplicacion) el celular no avisa que se levantaron
 */
function onLeave() {
	if (_stick) {
		endStick();
	}
	MobileUI.releaseButtons();
}
window.addEventListener('blur', onLeave);
document.addEventListener('visibilitychange', () => document.hidden && onLeave());

// Add full screen on mobile (sux to have the browser title bar)
if (Math.max(screen.availHeight, screen.availWidth) <= 800) {
	// Fullscreen on action
	window.addEventListener('touchstart', () => {
		if (!Context.isFullScreen()) {
			Context.requestFullScreen();
		}
	});
}

/**
 * UltimateRO: doble toque = doble clic. Safari de iOS no convierte dos toques en `dblclick`, y sin eso no se podian usar
 * items del inventario, elegir en listas ni crear personaje. Si el navegador si lo manda (Android), no se repite.
 */
const DOUBLE_TAP = { tapMs: 350, gapMs: 400, distance: 25, nativeWaitMs: 120 };
let _tapStart = null;
let _lastTap = null;
let _nativeDblClick = 0;

window.addEventListener(
	'dblclick',
	event => {
		if (event.isTrusted) {
			_nativeDblClick = performance.now();
		}
	},
	true
);

window.addEventListener(
	'touchstart',
	event => {
		if (event.touches.length !== 1) {
			_tapStart = null;
			_lastTap = null;
			return;
		}
		const { clientX: x, clientY: y } = event.touches[0];
		_tapStart = { x, y, time: performance.now(), target: event.composedPath()[0] };
	},
	{ capture: true, passive: true }
);

window.addEventListener(
	'touchend',
	event => {
		const start = _tapStart;
		const touch = event.changedTouches[0];
		_tapStart = null;
		if (!start || !touch || event.touches.length > 0) {
			return;
		}

		const now = performance.now();
		const still = Math.hypot(touch.clientX - start.x, touch.clientY - start.y) < DOUBLE_TAP.distance;
		if (!still || now - start.time > DOUBLE_TAP.tapMs || start.target.className === 'ro-scene') {
			_lastTap = null;
			return;
		}

		const last = _lastTap;
		if (
			!last ||
			start.time - last.time > DOUBLE_TAP.gapMs ||
			Math.hypot(start.x - last.x, start.y - last.y) > DOUBLE_TAP.distance
		) {
			_lastTap = { x: start.x, y: start.y, time: now, target: start.target };
			return;
		}

		_lastTap = null;
		setTimeout(() => {
			if (_nativeDblClick >= start.time) {
				return;
			}
			// La lista pudo redibujarse o cerrarse con el primer toque: solo vale lo que hay ahora bajo el dedo,
			// y solo si es de la misma ventana
			const target = deepElementFromPoint(start.x, start.y);
			if (!target || target.className === 'ro-scene' || target.getRootNode() !== last.target.getRootNode()) {
				return;
			}
			target.dispatchEvent(
				new MouseEvent('dblclick', {
					bubbles: true,
					composed: true,
					cancelable: true,
					view: window,
					detail: 2,
					clientX: start.x,
					clientY: start.y
				})
			);
		}, DOUBLE_TAP.nativeWaitMs);
	},
	{ capture: true, passive: true }
);

/**
 * UltimateRO: sin mayuscula ni correccion automatica al escribir. Convertian "/fog" en un comando que no existe y cambiaban
 * el nombre de la cuenta. Se pone al tocar el campo, antes de que se abra el teclado; los textos largos quedan como estan.
 */
window.addEventListener(
	'touchstart',
	event => {
		const field = event.composedPath()[0];
		if (field instanceof HTMLElement && (field.tagName === 'INPUT' || field.isContentEditable)) {
			field.setAttribute('autocapitalize', 'none');
			field.setAttribute('autocorrect', 'off');
			field.spellcheck = false;
		}
	},
	{ capture: true, passive: true }
);

//Add mobile UI on touch
function touchDevice(event) {
	Session.isTouchDevice = true;

	if (Session.Playing) {
		//Already playing, don't wait for map change, just show it
		//If the guide popup opened, the activating touch must not reach the map
		if (MobileUI.show()) {
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	}
}
window.addEventListener('touchstart', touchDevice, { once: true, passive: false });

ensureViewportMeta();

if (window.visualViewport) {
	window.visualViewport.addEventListener('resize', onVisualViewportResize);
	onVisualViewportResize();
}

// Touch controls
window.addEventListener('touchstart', onTouchStart, { passive: false });
window.addEventListener('touchend', onTouchEnd);
window.addEventListener('touchcancel', onTouchCancel);
window.addEventListener('touchmove', onTouchMove);
window.addEventListener(
	'touchstart',
	() => {
		document.body.classList.add('ro-touch-input');
	},
	{ capture: true }
);

const onPointerInput = event => {
	if (event.pointerType === 'mouse') {
		document.body.classList.remove('ro-touch-input');
	}
};
window.addEventListener('pointermove', onPointerInput);
window.addEventListener('pointerdown', onPointerInput);

/**
 * Export
 */
export default Mobile;
