/**
 * UI/clampToViewport.js
 *
 * Shared viewport clamp + magnet math for UI components.
 * Used by both UIManager.fixResizeOverflow() (batch, on resize)
 * and GUIComponent._fixPositionOverflow() (single, on append).
 *
 * Pure: takes a resolved element + dimensions + magnet, mutates style only.
 */
/**
 * Keep an element inside the viewport and apply magnet constraints.
 *
 * @param {HTMLElement} el      - The element to reposition (host / ui[0]).
 * @param {number} WIDTH        - Viewport width.
 * @param {number} HEIGHT       - Viewport height.
 * @param {{TOP?:boolean,BOTTOM?:boolean,LEFT?:boolean,RIGHT?:boolean}} [magnet]
 */
export default function UIClamp(el, WIDTH, HEIGHT, magnet) {
	if (!el) return;
	fitToViewportOnTouch(el, WIDTH, HEIGHT);
	const rect = el.getBoundingClientRect();
	const x = rect.left;
	const y = rect.top;
	const width = rect.width;
	const height = rect.height;
	// Overflow bottom
	if (y + height > HEIGHT) {
		el.style.top = HEIGHT - Math.min(height, HEIGHT) + 'px';
	}
	// Overflow top
	if (y < 0) {
		el.style.top = '0px';
	}
	// Overflow right
	if (x + width > WIDTH) {
		el.style.left = WIDTH - Math.min(width, WIDTH) + 'px';
	}
	// Overflow left
	if (x < 0) {
		el.style.left = '0px';
	}
	// Magnet constraints (TOP/LEFT already at 0, no adjustment needed)
	if (magnet) {
		if (magnet.BOTTOM) {
			el.style.top = HEIGHT - height + 'px';
		}
		if (magnet.RIGHT) {
			el.style.left = WIDTH - width + 'px';
		}
	}
}

/**
 * UltimateRO: en pantallas tactiles (celular), una ventana mas grande que la pantalla se achica con
 * transform: scale() hasta caber (la cash shop es 723x540 y un iPhone horizontal mide ~440 de alto).
 * transform no cambia left/top ni el layout, y el navegador traduce los toques a la ventana escalada.
 * Las ventanas que caben quedan a tamano normal.
 *
 * @param {HTMLElement} el
 * @param {number} WIDTH
 * @param {number} HEIGHT
 */
function fitToViewportOnTouch(el, WIDTH, HEIGHT) {
	if (!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) return;
	// Los controles tactiles son una capa del tamano exacto de la pantalla: con la escala quedaban separados del borde derecho
	if (el.id === 'MobileUI') return;
	const w = el.offsetWidth;
	const h = el.offsetHeight;
	if (!w || !h) return;
	const margin = 4;
	const scale = Math.min(1, (WIDTH - margin) / w, (HEIGHT - margin) / h);
	el.style.transformOrigin = '0 0';
	el.style.transform = scale < 1 ? 'scale(' + scale.toFixed(3) + ')' : '';
}
