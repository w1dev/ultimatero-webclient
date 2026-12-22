/**
 * Core/RenderGuard.js
 *
 * UltimateRO: un efecto o un personaje que falla al dibujarse no debe borrar a los demas.
 *
 * El cuadro se dibuja en orden (suelo, modelos, efectos, personajes...) dentro de una sola funcion: una excepcion a la
 * mitad cortaba el resto, y como el efecto roto nunca se retiraba, los personajes quedaban invisibles cuadro tras cuadro.
 */

const _seen = new Set();

/**
 * Anota una falla de dibujo, una vez por cada mensaje distinto.
 *
 * @param {string} where - que se estaba dibujando
 * @param {Error} error
 */
export function reportRenderError(where, error) {
	const key = where + '|' + (error && error.message);
	if (_seen.has(key) || _seen.size > 200) {
		return;
	}
	_seen.add(key);
	console.error('[Renderer] render callback error', error, where);
	notify(where + ': ' + (error && error.message) + ' @ ' + stackTop(error));
}

function stackTop(error) {
	return String((error && error.stack) || '')
		.split('\n')
		.slice(0, 5)
		.map(line => line.trim().replace(/https?:\/\/[^/]+/, ''))
		.join(' < ');
}

/**
 * Avisa a la pagina que hubo una falla de dibujo (Config.local.js decide si la informa al servidor).
 *
 * @param {string} detail - texto tecnico, sin datos del jugador
 */
export function notify(detail) {
	window.dispatchEvent(new CustomEvent('ur-falla', { detail }));
}
