/**
 * Utils/TouchScreen.js
 *
 * UltimateRO: distribucion de la pantalla para celular (menu plegado, chat entre el joystick y los
 * botones de skills, controles visibles al entrar).
 */

/**
 * @returns {boolean} the main pointer is a finger (phone, tablet)
 */
export function isTouchScreen() {
	return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

/**
 * Preferences key of a window: on a phone the position is stored apart, so the
 * mobile layout does not inherit the desktop one (nor the other way round).
 *
 * @param {string} key
 * @returns {string}
 */
export function layoutKey(key) {
	return isTouchScreen() ? `${key}.touch` : key;
}
