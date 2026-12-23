/**
 * UI/Components/MobileUI/MobileUI.js
 *
 * Mobile/Touchscreen assist UI
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 *
+ */

import Context from 'Core/Context.js';
import UIManager from 'UI/UIManager.js';
import GUIComponent from 'UI/GUIComponent.js';
import Preferences from 'Core/Preferences.js';
import Session from 'Engine/SessionStorage.js';
import MovementController from 'Engine/MapEngine/MovementController.js';
import Renderer from 'Renderer/Renderer.js';
import PACKETVER from 'Network/PacketVerManager.js';
import PACKET from 'Network/PacketStructure.js';
import EntityManager from 'Renderer/EntityManager.js';
import Network from 'Network/NetworkManager.js';
import PathFinding from 'Utils/PathFinding.js';
import { isTouchScreen } from 'Utils/TouchScreen.js'; // UltimateRO
import { isKeyboardOpen } from 'Utils/TouchKeyboard.js'; // UltimateRO
import Altitude from 'Renderer/Map/Altitude.js';
import Events from 'Core/Events.js';
import Client from 'Core/Client.js';
import htmlText from './MobileUI.html?raw';
import cssText from './MobileUI.css?raw';
import defaultTexts from './robrowser_mobileui.txt?raw';
import glMatrix from 'Vendors/gl-matrix.js';
import Camera from 'Renderer/Camera.js';
import BattleMode from 'Controls/BattleMode.js';
import ProcessCommand from 'Controls/ProcessCommand.js';
import StatusIcons from 'UI/Components/StatusIcons/StatusIcons.js';
import ShortCut from 'UI/Components/ShortCut/ShortCut.js'; // UltimateRO
import Inventory from 'UI/Components/Inventory/Inventory.js'; // UltimateRO
import SkillTargetSelection from 'UI/Components/SkillTargetSelection/SkillTargetSelection.js'; // UltimateRO
import TouchTarget from 'Controls/TouchTarget.js'; // UltimateRO
import Mouse from 'Controls/MouseEventHandler.js'; // UltimateRO
import ItemType from 'DB/Items/ItemType.js'; // UltimateRO
import SkillInfo from 'DB/Skills/SkillInfo.js'; // UltimateRO
import DB from 'DB/DBManager.js'; // UltimateRO
import SkillDescription from 'UI/Components/SkillDescription/SkillDescription.js'; // UltimateRO
import ItemInfo from 'UI/Components/ItemInfo/ItemInfo.js'; // UltimateRO
import { setHoldHandler } from 'UI/TouchDrag.js'; // UltimateRO
import SkillId from 'DB/Skills/SkillConst.js'; // UltimateRO

const vec2 = glMatrix.vec2;
const mat2 = glMatrix.mat2;

// Object to initialize
const direction = vec2.create();
const rotate = mat2.create();

//Memory
const targetPos = [0, 0];

let movementTimer = null; // Timer for continuous joystick movement
let lastMoveTick = 0; // UltimateRO

/**
 * Create Component
 */
const MobileUI = new GUIComponent('MobileUI', cssText);

MobileUI.render = () => htmlText;
MobileUI.needFocus = false;

/**
 * @var {Preferences} window preferences
 */
const _preferences = Preferences.get(
	'MobileUI',
	{
		x: 0,
		y: 0,
		zIndex: 1000,
		width: window.innerWidth,
		height: window.innerHeight,
		show: false,
		guideNeverShow: false,
		tapOnlyMarks: false, // UltimateRO
		padSize: 100, // UltimateRO: ajustes de los botones, en %
		padFade: 0,
		padLeft: false,
		potions: {} // UltimateRO: por personaje, { GID: [item, item] }
	},
	1.0
);

/**
 * Language file: bundled English defaults, optionally overridden by
 * data/robrowser_mobileui.txt from the remote client.
 */
const C_LANG_FILE = 'data/robrowser_mobileui.txt';
const _texts = parseTexts(defaultTexts);
let guideShownThisSession = false;

/**
 * Guide layout: sections and the buttons they describe.
 * `key` is the suffix of the TIP_/DESC_ ids in the language file.
 */
const GUIDE_SECTIONS = [
	{
		title: 'GUIDE_SECTION_GENERAL',
		entries: [
			{ button: '#toggleUIButton', key: 'toggleUIButton' },
			{ button: '#fullscreenButton', key: 'fullscreenButton' },
			{ icon: '🕹️', label: 'GUIDE_JOYSTICK_LABEL', desc: 'GUIDE_JOYSTICK' }
		]
	},
	{
		title: 'GUIDE_SECTION_SKILLBAR',
		entries: [
			{ icon: 'F1', label: 'GUIDE_SKILLROWS_LABEL', desc: 'GUIDE_SKILLROWS' },
			{ button: '#switchshorcutButton', key: 'switchshorcutButton' },
			{ icon: '➕', label: 'GUIDE_ASSIGN_LABEL', desc: 'GUIDE_ASSIGN' }, // UltimateRO
			{ icon: '🧪', label: 'GUIDE_POTIONS_LABEL', desc: 'GUIDE_POTIONS' } // UltimateRO
		]
	},
	{
		title: 'GUIDE_SECTION_ACTIONS',
		entries: [
			{ button: '#attackButton', key: 'attackButton' },
			{ button: '#nextTargetButton', key: 'nextTargetButton' }, // UltimateRO
			{ button: '#pickupButton', key: 'pickupButton' },
			{ button: '#talktonpcButton', key: 'talktonpcButton' }
		]
	},
	{
		title: 'GUIDE_SECTION_LEFT',
		entries: [
			{ button: '#padButton', key: 'padButton' }, // UltimateRO
			{ button: '#f10Button', key: 'f10Button' },
			{ button: '#f12Button', key: 'f12Button' },
			{ button: '#insButton', key: 'insButton' }
		]
	},
	{
		title: 'GUIDE_SECTION_RIGHT',
		entries: [
			{ button: '#toggleStatusButton', key: 'toggleStatusButton' },
			{ button: '#toggleTargetingButton', key: 'toggleTargetingButton' },
			{ button: '#toggleAutoFollowButton', key: 'toggleAutoFollowButton' },
			{ button: '#toggleAutoTargetButton', key: 'toggleAutoTargetButton' }
		]
	}
];

/**
 * Parse a "ID = text" language file into an object
 *
 * @param {string} content
 * @param {object} [out]
 * @returns {object}
 */
function parseTexts(content, out = {}) {
	content.split(/\r?\n/).forEach(line => {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('//')) {
			return;
		}

		const separator = trimmed.indexOf('=');
		if (separator < 1) {
			return;
		}

		const id = trimmed.slice(0, separator).trim();
		const text = trimmed
			.slice(separator + 1)
			.trim()
			.replace(/\\n/g, '\n');

		if (id) {
			out[id] = text;
		}
	});

	return out;
}

/**
 * Get a text by id, replacing %s with the given argument
 *
 * @param {string} id
 * @param {string} [arg]
 * @returns {string}
 */
function getText(id, arg) {
	const text = _texts[id] ?? id;
	return arg === undefined ? text : text.replace('%s', arg);
}

/**
 * Load the optional translation from the remote client, then apply the texts
 */
function loadTexts() {
	Client.loadFile(
		C_LANG_FILE,
		buffer => {
			const data = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
			parseTexts(new TextDecoder('utf-8').decode(data), _texts);
			applyTexts();
		},
		() => {}
	);
}

/**
 * Write the language texts into the button tips and the guide window
 */
function applyTexts() {
	const root = MobileUI.getRoot();

	root.querySelectorAll('button[id]').forEach(button => {
		const arg = button.dataset.tipArg;
		const id = arg !== undefined ? 'TIP_skillKey' : `TIP_${button.id}`;

		if (id in _texts) {
			button.dataset.tip = getText(id, arg);
		}
	});

	root.querySelector('#guideTitle').textContent = getText('GUIDE_TITLE');
	root.querySelector('#guideNeverLabel').textContent = getText('GUIDE_NEVER_SHOW');
	root.querySelector('#pickerInfo').textContent = getText('PICKER_INFO');
	root.querySelector('#pickerRemove').textContent = getText('PICKER_REMOVE');
	root.querySelector('#padTitle').textContent = getText('TIP_padButton');
	root.querySelector('#padReset').textContent = getText('PAD_RESET');
	root.querySelector('#padSizeLabel').textContent = getText('PAD_SIZE');
	root.querySelector('#padFadeLabel').textContent = getText('PAD_FADE');
	root.querySelector('#padLeftLabel').textContent = getText('PAD_LEFT');
	drawPad();
	root.querySelector('#guideCloseButton').title = getText('GUIDE_CLOSE');
	buildGuide(root);
}

/**
 * Build the guide body from the GUIDE_SECTIONS layout
 *
 * @param {ShadowRoot} root
 */
function buildGuide(root) {
	const body = root.querySelector('#guideBody');
	body.textContent = '';

	const addParagraph = id => {
		const p = document.createElement('p');
		p.textContent = getText(id);
		body.appendChild(p);
	};

	addParagraph('GUIDE_INTRO');
	addParagraph('GUIDE_COMMAND');

	GUIDE_SECTIONS.forEach(section => {
		const title = document.createElement('div');
		title.className = 'guideSection';
		title.textContent = getText(section.title);
		body.appendChild(title);

		section.entries.forEach(entry => {
			const button = entry.button ? root.querySelector(entry.button) : null;

			const row = document.createElement('div');
			row.className = 'guideEntry';

			const icon = document.createElement('span');
			icon.className = 'guideIcon';
			icon.textContent = button ? button.textContent.trim() : entry.icon;

			const text = document.createElement('div');
			text.className = 'guideText';

			const label = document.createElement('div');
			label.className = 'guideLabel';
			label.textContent = getText(entry.key ? `TIP_${entry.key}` : entry.label);

			const desc = document.createElement('div');
			desc.textContent = getText(entry.key ? `DESC_${entry.key}` : entry.desc);

			text.appendChild(label);
			text.appendChild(desc);
			row.appendChild(icon);
			row.appendChild(text);
			body.appendChild(row);
		});
	});
}

/**
 * Show the guide window
 */
function showGuide() {
	const root = MobileUI.getRoot();
	const guide = root.querySelector('#guideWindow');

	// Desktop (/mobileguide): the host is hidden, expose only the guide
	if (MobileUI._host.style.display === 'none') {
		MobileUI._host.style.display = 'block';
		root.querySelector('#MobileUI').classList.add('guideOnly');
	}

	root.querySelector('#guideNeverShow').checked = _preferences.guideNeverShow;
	root.querySelector('#guideBody').scrollTop = 0;
	guide.classList.remove('disabled');
	guideShownThisSession = true;
}

/**
 * Hide the guide window
 */
function hideGuide() {
	const root = MobileUI.getRoot();
	const container = root.querySelector('#MobileUI');

	root.querySelector('#guideWindow').classList.add('disabled');

	if (container.classList.contains('guideOnly')) {
		container.classList.remove('guideOnly');
		MobileUI._host.style.display = 'none';
	}
}

/**
 * Show the guide on the first MobileUI activation of the session,
 * unless the player asked to never see it again
 *
 * @returns {boolean} guide got opened
 */
function showGuideOnActivate() {
	if (guideShownThisSession || _preferences.guideNeverShow) {
		return false;
	}

	showGuide();
	return true;
}

/**
 * Bind the guide window controls
 *
 * @param {ShadowRoot} root
 */
function setupGuide(root) {
	const guide = root.querySelector('#guideWindow');

	// Keep touches on the guide away from the map controls, but let them
	// scroll the body and toggle the checkbox.
	['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click'].forEach(type => {
		guide.addEventListener(type, event => event.stopPropagation());
	});

	// Drag to scroll the body (native touch scrolling is unreliable inside the overlay)
	const body = root.querySelector('#guideBody');
	let lastY = 0;
	body.addEventListener(
		'touchstart',
		event => {
			lastY = event.touches[0].clientY;
		},
		{ passive: true }
	);
	body.addEventListener(
		'touchmove',
		event => {
			const y = event.touches[0].clientY;
			body.scrollTop += lastY - y;
			lastY = y;
			event.preventDefault();
		},
		{ passive: false }
	);

	root.querySelector('#guideNeverShow').addEventListener('change', event => {
		_preferences.guideNeverShow = event.target.checked;
		_preferences.save();
	});

	bindButton(root, '#guideCloseButton', e => {
		hideGuide();
		stopPropagation(e);
	});

	ProcessCommand.add('mobileguide', getText('GUIDE_TITLE'), showGuide, [], false);
}

let showButtons = false;
let autoTargetTimer;
const C_AUTOTARGET_DELAY = 500;
const C_TOUCH_CLICK_GUARD = 750;
const C_LONG_PRESS_DELAY = 1000;
const C_TOUCH_MOVE_TOLERANCE = 24; // UltimateRO: 10px se pasan con cualquier toque apurado

/**
 * UltimateRO: mantener presionado un boton de skill la repite, como una tecla en el PC. 8 por segundo: el servidor avisa
 * por macro desde 25 y encierra desde 50.
 */
const C_REPEAT_DELAY = 350;
const C_REPEAT = 125;
const C_REPEAT_ACTION = 300; // atacar al siguiente, recoger

/**
 * Skills sin objetivo que se repiten al mantener: ataques en area, combos, esferas y monedas. Las demas no: Hiding,
 * Cloaking o Auto Guard se apagarian solas.
 */
const REPEAT_SELF = new Set([
	SkillId.SM_MAGNUM,
	SkillId.WZ_SIGHTRASHER,
	SkillId.WZ_FROSTNOVA,
	SkillId.RG_RAID,
	SkillId.CR_GRANDCROSS,
	SkillId.MO_CALLSPIRITS,
	SkillId.MO_CHAINCOMBO,
	SkillId.MO_COMBOFINISH,
	318, // Frost Joker
	SkillId.DC_SCREAM,
	SkillId.CH_TIGERFIST,
	SkillId.CH_CHAINCRUSH,
	SkillId.ASC_METEORASSAULT,
	SkillId.TK_STORMKICK,
	SkillId.TK_DOWNKICK,
	SkillId.TK_TURNKICK,
	SkillId.TK_COUNTER,
	SkillId.GS_GLITTERING,
	SkillId.GS_DESPERADO,
	SkillId.NJ_KAENSIN,
	SkillId.NJ_HYOUSYOURAKU,
	SkillId.NJ_RAIGEKISAI,
	SkillId.BS_GREED
]);

let centerX, centerY;
let maxDistance = 0;
let normalizedX = 0;
let normalizedY = 0;

// Joystick element references (captured in init)
let _joystickBase = null;
let _joystickThumb = null;

/**
 * Show the long-press help tip above a button
 *
 * @param {HTMLElement} button
 */
function showTip(button, message) {
	const root = MobileUI.getRoot();
	const tip = root.querySelector('#buttonTip');
	const text = message || button.dataset.tip;

	if (!tip || !text) {
		return;
	}

	tip.textContent = text;
	tip.classList.remove('disabled');

	const rect = button.getBoundingClientRect();
	const width = tip.offsetWidth;
	const height = tip.offsetHeight;
	const margin = 8;

	let left = rect.left + rect.width / 2 - width / 2;
	left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

	let top = rect.top - height - margin;
	if (top < margin) {
		top = rect.bottom + margin;
	}

	tip.style.left = `${left}px`;
	tip.style.top = `${top}px`;
}

/**
 * Hide the long-press help tip
 */
function hideTip() {
	const tip = MobileUI.getRoot().querySelector('#buttonTip');
	if (tip) {
		tip.classList.add('disabled');
	}
}

/**
 * Helper to bind click+touch on an element.
 * A tap runs the handler on release; holding for C_LONG_PRESS_DELAY shows
 * the button's help tip instead and suppresses the handler.
 */
function bindButton(root, selector, handler) {
	const el = root.querySelector(selector);
	if (el) {
		let touchHandled = false;
		let releaseTimer = null;
		let longPressTimer = null;
		let longPressed = false;
		let startX = 0;
		let startY = 0;

		const clearGuard = () => {
			if (releaseTimer !== null) {
				clearTimeout(releaseTimer);
				releaseTimer = null;
			}
		};

		const releaseGuard = () => {
			clearGuard();
			releaseTimer = setTimeout(() => {
				releaseTimer = null;
				touchHandled = false;
			}, C_TOUCH_CLICK_GUARD);
		};

		const clearLongPress = () => {
			if (longPressTimer !== null) {
				clearTimeout(longPressTimer);
				longPressTimer = null;
			}
		};

		const endTouch = event => {
			const pending = longPressTimer !== null;
			clearLongPress();

			if (longPressed) {
				longPressed = false;
				hideTip();
			} else if (pending && event.type === 'touchend') {
				handler(event);
			}

			releaseGuard();
		};

		el.addEventListener('click', event => {
			if (touchHandled) {
				touchHandled = false;
				clearGuard();
				event.preventDefault();
				event.stopImmediatePropagation();
				return;
			}
			handler(event);
		});
		el.addEventListener('touchstart', event => {
			const touch = event.changedTouches[0];
			startX = touch.clientX;
			startY = touch.clientY;
			touchHandled = true;
			longPressed = false;
			clearGuard();
			clearLongPress();
			longPressTimer = setTimeout(() => {
				longPressTimer = null;
				longPressed = true;
				showTip(el);
			}, C_LONG_PRESS_DELAY);
			stopPropagation(event);
		});
		el.addEventListener('touchmove', event => {
			const touch = event.changedTouches[0];
			if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > C_TOUCH_MOVE_TOLERANCE) {
				clearLongPress();
			}
		});
		el.addEventListener('touchend', endTouch);
		el.addEventListener('touchcancel', endTouch);
	}
}

/**
 * UltimateRO: botones de pelea. Actuan al apoyar el dedo, no al soltarlo, aunque el dedo se corra o se quede; asi tambien
 * responden mientras el otro pulgar camina. Al mantener, se repiten si `repeat` devuelve true.
 */
const _heldButtons = new Set();

function bindPress(root, selector, press, repeat, interval = C_REPEAT) {
	const el = root.querySelector(selector);
	if (!el) {
		return;
	}

	let timer = null;
	const release = () => {
		clearTimeout(timer);
		timer = null;
		el.classList.remove('pressed');
		_heldButtons.delete(release);
	};

	el.addEventListener('touchstart', event => {
		stopPropagation(event);
		release();
		el.classList.add('pressed');
		_heldButtons.add(release);

		const tick = () => {
			timer = canAct() && repeat() ? setTimeout(tick, interval) : null;
		};
		timer = setTimeout(tick, C_REPEAT_DELAY);
		press();
	});
	el.addEventListener('touchend', event => {
		stopPropagation(event);
		if (!event.targetTouches.length) {
			release();
		}
	});
	el.addEventListener('touchcancel', release);
	el.addEventListener('click', event => {
		press();
		stopPropagation(event);
	});
}

/**
 * Soltar todo lo que estaba presionado (al salir del juego no llega el touchend)
 */
MobileUI.releaseButtons = function releaseButtons() {
	_heldButtons.forEach(release => release());
};

function canAct() {
	const player = Session.Entity;
	return !!(Session.Playing && player && player.action !== player.ACTION.DIE && MobileUI._host.isConnected);
}

/**
 * Casilla de la barra de skills que corresponde a una tecla
 */
function slotIndexOf(keyCode) {
	const key = BattleMode.match(keyCode);
	const index = key && key.component === 'ShortCut' && /^EXECUTE(\d+)$/.exec(key.cmd);
	return index ? parseInt(index[1], 10) : -1;
}

function slotOf(keyCode) {
	const slot = ShortCut.getSlot(slotIndexOf(keyCode));
	return slot && slot.ID ? slot : null;
}

/**
 * UltimateRO: cuadro para elegir la casilla de lo que se mantuvo presionado (skills, inventario o la propia barra).
 * Arrastrar hasta la barra sigue funcionando, pero sus casillas miden 24px.
 */
const PICKER_SOURCES = ['SkillList', 'SkillListMH', 'Guild', 'Inventory', 'ShortCut'];
const _pickerKeys = []; // { label, keyCode }, en el orden de los botones
let _picked = null;
let _removing = false;
let _potionPick = -1; // boton de pocion que se esta llenando

function openPicker(payload) {
	if (!TouchTarget.enabled() || !PICKER_SOURCES.includes(payload.from) || MobileUI._host.style.display === 'none') {
		return false;
	}

	_picked = payload;
	_potionPick = -1;
	_removing = false;
	MobileUI.getRoot().querySelector('#slotPicker').classList.remove('disabled');
	drawPicker();
	return true;
}

function closePicker() {
	_picked = null;
	_potionPick = -1;
	MobileUI.getRoot().querySelector('#slotPicker').classList.add('disabled');
}

function pickedId() {
	const { from, data } = _picked;
	return from === 'ShortCut' ? data.ID : _picked.type === 'skill' ? data.SKID : data.ITID;
}

function pickedItem() {
	return _picked && _picked.type === 'item' ? Inventory.getItemById(pickedId()) : null;
}

function pickedName() {
	const id = pickedId();
	if (_picked.type === 'skill') {
		return SkillInfo[id] ? SkillInfo[id].SkillName : '';
	}
	const item = Inventory.getItemById(id);
	return item ? DB.getItemName(item) : '';
}

function drawPicker() {
	const root = MobileUI.getRoot();
	const slots = root.querySelector('#pickerSlots');

	root.querySelector('#pickerInfo').hidden = false;
	root.querySelector('#pickerRemove').hidden = false;
	root.querySelector('#pickerTitle').textContent = _removing
		? getText('PICKER_REMOVE_TITLE')
		: getText('PICKER_TITLE', pickedName());
	root.querySelector('#pickerRemove').classList.toggle('on', _removing);
	slots.classList.toggle('removing', _removing);
	slots.textContent = '';

	_pickerKeys.forEach(({ label, keyCode }) => {
		const index = slotIndexOf(keyCode);
		const view = ShortCut.getSlotView(index);

		const button = document.createElement('button');
		button.className = 'pickerSlot';
		button.dataset.slot = index;
		button.classList.toggle('empty', !view);
		button.classList.toggle('current', _picked.from === 'ShortCut' && _picked.index === index);

		const name = document.createElement('span');
		name.textContent = label;
		button.appendChild(name);

		if (view) {
			button.style.backgroundImage = view.image;
			const amount = document.createElement('span');
			amount.className = 'amount';
			amount.textContent = view.amount;
			button.appendChild(amount);
		}
		slots.appendChild(button);
	});

	const withPotions = isPotion(pickedItem());
	slots.classList.toggle('withPotions', withPotions);
	if (withPotions) {
		[0, 1].forEach(which => {
			const item = potionItem(which);
			const button = itemButton(item);
			button.dataset.potion = which;
			button.classList.toggle('empty', !item);
			button.firstChild.textContent = '🧪';
			slots.appendChild(button);
		});
	}
}

/**
 * Casilla del cuadro con un item del inventario
 */
function itemButton(item) {
	const button = document.createElement('button');
	button.className = 'pickerSlot';
	button.appendChild(document.createElement('span'));
	if (item) {
		const amount = document.createElement('span');
		amount.className = 'amount';
		amount.textContent = item.count;
		button.appendChild(amount);
		loadItemIcon(item.ITID, url => {
			button.style.backgroundImage = `url(${url})`;
		});
	}
	return button;
}

/**
 * Tocar un boton de pocion vacio (o que se acabo) muestra las que hay en el inventario
 */
const C_MAX_POTIONS = 27; // tres filas del cuadro

function openPotionPicker(which) {
	const root = MobileUI.getRoot();
	const items = Inventory.list
		.filter(isPotion)
		.sort((a, b) => b.count - a.count)
		.slice(0, C_MAX_POTIONS);

	if (!items.length) {
		flashTip(root.querySelector(`#p${which + 1}Button`), getText('PICKER_NO_POTIONS'));
		return;
	}

	const slots = root.querySelector('#pickerSlots');
	_picked = null;
	_removing = false;
	_potionPick = which;
	root.querySelector('#pickerTitle').textContent = getText('PICKER_POTION');
	root.querySelector('#pickerInfo').hidden = true;
	root.querySelector('#pickerRemove').hidden = true;
	slots.classList.remove('removing', 'withPotions');
	slots.textContent = '';
	items.forEach(item => {
		const button = itemButton(item);
		button.dataset.item = item.ITID;
		slots.appendChild(button);
	});
	root.querySelector('#slotPicker').classList.remove('disabled');
}

function onPickSlot(index) {
	if (index < 0) {
		return;
	}
	if (_removing) {
		ShortCut.clearSlot(index);
		drawPicker();
		return;
	}
	ShortCut.assign(index, _picked);
	closePicker();
}

function showPickedInfo() {
	const id = pickedId();
	const isSkill = _picked.type === 'skill';
	const item = isSkill ? null : Inventory.getItemById(id);
	closePicker();

	if (isSkill) {
		SkillDescription.append();
		SkillDescription.setSkill(id);
	} else if (item) {
		ItemInfo.append();
		ItemInfo.uid = id;
		ItemInfo.setItem(item);
	}
}

function setupPicker(root) {
	const picker = root.querySelector('#slotPicker');

	// Un toque en el cuadro no llega al juego que esta debajo
	['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click'].forEach(type => {
		picker.addEventListener(type, event => event.stopPropagation());
	});
	picker.addEventListener('click', event => {
		const slot = event.target.closest('.pickerSlot');
		if (slot && slot.dataset.item) {
			setPotion(_potionPick, parseInt(slot.dataset.item, 10));
			closePicker();
		} else if (slot && slot.dataset.potion) {
			onPickPotion(parseInt(slot.dataset.potion, 10));
		} else if (slot) {
			onPickSlot(parseInt(slot.dataset.slot, 10));
		} else if (event.target.closest('#pickerRemove')) {
			_removing = !_removing;
			drawPicker();
		} else if (event.target.closest('#pickerInfo')) {
			showPickedInfo();
		} else if (event.target.closest('#pickerClose')) {
			closePicker();
		}
	});
	setHoldHandler(openPicker);
}

/**
 * UltimateRO: ajustes de los botones. Se guardan en el celular, para todos los personajes. Las medidas estan en
 * Common.css: aqui solo se cambian --ur-tam y --ur-opacidad.
 */
const PAD_LIMITS = {
	padSize: { min: 80, max: 150, step: 10 },
	padFade: { min: 0, max: 70, step: 10 }
};

function applyPad() {
	const page = document.documentElement;
	page.style.setProperty('--ur-tam', _preferences.padSize / 100);
	page.style.setProperty('--ur-opacidad', 1 - _preferences.padFade / 100);
	page.toggleAttribute('data-ur-zurdo', _preferences.padLeft);
	MobileUI.getRoot().querySelector('#MobileUI').classList.toggle('zurdo', _preferences.padLeft);
}

function drawPad(note = '') {
	const root = MobileUI.getRoot();
	const toggle = root.querySelector('#padLeft');

	root.querySelector('#padSize').textContent = `${_preferences.padSize}%`;
	root.querySelector('#padFade').textContent = `${_preferences.padFade}%`;
	toggle.textContent = getText(_preferences.padLeft ? 'PAD_ON' : 'PAD_OFF');
	toggle.classList.toggle('on', _preferences.padLeft);
	root.querySelector('#padNote').textContent = note;
	root.querySelectorAll('[data-pad]').forEach(button => {
		const key = button.dataset.pad === 'size' ? 'padSize' : 'padFade';
		const limit = button.dataset.step > 0 ? PAD_LIMITS[key].max : PAD_LIMITS[key].min;
		button.disabled = _preferences[key] === limit;
	});
}

function stepPad(key, step) {
	const { min, max, step: size } = PAD_LIMITS[key];
	const button = MobileUI.getRoot().querySelector('#attackButton');
	const before = button.getBoundingClientRect().width;
	const previous = _preferences[key];

	_preferences[key] = Math.max(min, Math.min(max, previous + step * size));
	applyPad();

	// En esta pantalla ya no caben mas grandes
	if (key === 'padSize' && step > 0 && button.getBoundingClientRect().width - before < 0.5) {
		_preferences[key] = previous;
		applyPad();
		drawPad(getText('PAD_MAX'));
		return;
	}
	drawPad();
	_preferences.save();
}

function setupPad(root) {
	const pad = root.querySelector('#padWindow');

	['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click'].forEach(type => {
		pad.addEventListener(type, event => event.stopPropagation());
	});
	pad.addEventListener('click', event => {
		const button = event.target.closest('button');
		if (!button) {
			return;
		}
		if (button.dataset.pad) {
			stepPad(button.dataset.pad === 'size' ? 'padSize' : 'padFade', parseInt(button.dataset.step, 10));
		} else if (button.id === 'padClose') {
			pad.classList.add('disabled');
		} else {
			if (button.id === 'padLeft') {
				_preferences.padLeft = !_preferences.padLeft;
			} else {
				Object.assign(_preferences, { padSize: 100, padFade: 0, padLeft: false });
			}
			MobileUI.releaseButtons();
			applyPad();
			drawPad();
			_preferences.save();
		}
	});
	bindButton(root, '#padButton', e => {
		drawPad();
		pad.classList.toggle('disabled');
		stopPropagation(e);
	});
	applyPad();
}

/**
 * Un boton sin nada explica como llenarlo
 */
let _emptyTipTimer = null;

function flashTip(button, text) {
	showTip(button, text);
	clearTimeout(_emptyTipTimer);
	_emptyTipTimer = setTimeout(hideTip, 3500);
}

function pressSlot(button, keyCode) {
	if (!slotOf(keyCode)) {
		flashTip(button, getText('PICKER_EMPTY'));
	}
	skillKeyPress(keyCode);
}

/**
 * UltimateRO: botones de pociones. Se guardan en el celular y por personaje, no en la barra del servidor: las dos
 * casillas que le quedan (36 y 37) son la rueda y el clic derecho del mouse en el PC, y alla se tomarian solas.
 */
function isPotion(item) {
	return !!item && item.type === ItemType.HEALING;
}

function potionIds() {
	return (_preferences.potions && _preferences.potions[Session.GID]) || [0, 0];
}

function potionItem(which) {
	const id = potionIds()[which];
	return id ? Inventory.getItemById(id) : null;
}

function setPotion(which, id) {
	const ids = [...potionIds()];
	// La misma en los dos botones no sirve: se cambian de lugar
	if (id && ids[1 - which] === id) {
		ids[1 - which] = ids[which];
	}
	ids[which] = id;
	_preferences.potions = { ..._preferences.potions, [Session.GID]: ids };
	_preferences.save();
	drawButtons();
}

function onPickPotion(which) {
	if (_removing) {
		setPotion(which, 0);
		drawPicker();
		return;
	}
	setPotion(which, pickedId());
	closePicker();
}

function pressPotion(which) {
	const item = potionItem(which);
	if (item && item.count > 0) {
		Inventory.useItem(item);
	} else {
		openPotionPicker(which);
	}
}

/**
 * @returns {boolean} seguir repitiendo; al acabarse no se abre el cuadro con el dedo encima
 */
function repeatPotion(which) {
	const item = potionItem(which);
	if (!item || !(item.count > 0) || _potionPick >= 0) {
		return false;
	}
	Inventory.useItem(item);
	return true;
}

function loadItemIcon(id, callback) {
	Client.loadFile(`${DB.INTERFACE_PATH}item/${DB.getItemInfo(id).identifiedResourceName}.bmp`, callback);
}

/**
 * UltimateRO: los botones muestran el icono, la cantidad y el cooldown de su casilla
 */
const C_COOLDOWN_FRAME = 66; // 15 por segundo bastan y no cargan a un celular lento
const C_COOLDOWN_MIN = 250; // un delay mas corto que esto seria solo un parpadeo
const _skillButtons = []; // { el, keyCode }
let _cooldownTimer = null;

function setupIconButton(button, label) {
	button.textContent = '';
	['icon', 'cooldown', 'key', 'amount', 'seconds'].forEach(name => {
		const part = document.createElement('span');
		part.className = name;
		button.appendChild(part);
	});
	button.querySelector('.key').textContent = label;
}

function drawIconButton(button, image, amount) {
	const icon = button.querySelector('.icon');
	const count = button.querySelector('.amount');
	button.classList.toggle('filled', !!image);
	if (icon.style.backgroundImage !== image) {
		icon.style.backgroundImage = image;
	}
	if (count.textContent !== amount) {
		count.textContent = amount;
	}
}

function drawButtons() {
	_skillButtons.forEach(({ el, keyCode }) => {
		if (el.classList.contains('disabled')) {
			return;
		}
		const slot = slotOf(keyCode);
		const view = slot && ShortCut.getSlotView(slotIndexOf(keyCode));
		// El nivel de la skill ya se ve en la barra; aqui solo importa cuantos items quedan
		drawIconButton(el, view ? view.image : '', view && !slot.isSkill ? view.amount : '');
	});

	[0, 1].forEach(which => {
		const button = MobileUI.getRoot().querySelector(`#p${which + 1}Button`);
		const id = potionIds()[which];
		const item = potionItem(which);
		const count = item ? item.count : 0;

		button.classList.toggle('out', !!id && !count);
		if (button.dataset.item !== String(id)) {
			button.dataset.item = id;
			drawIconButton(button, '', '');
			if (id) {
				loadItemIcon(id, url => {
					if (button.dataset.item === String(id)) {
						button.querySelector('.icon').style.backgroundImage = `url(${url})`;
						button.classList.add('filled');
					}
				});
			}
		}
		button.querySelector('.amount').textContent = id ? count : '';
	});
}

function drawCooldowns() {
	let running = false;
	_cooldownTimer = null;

	_skillButtons.forEach(({ el, keyCode }) => {
		const delay = el.classList.contains('disabled') ? null : ShortCut.getSlotDelay(slotIndexOf(keyCode));
		const shown = !!delay && delay.total >= C_COOLDOWN_MIN;

		running = running || !!delay;
		if (!shown) {
			if (el.classList.contains('cooling')) {
				el.classList.remove('cooling');
				el.querySelector('.seconds').textContent = '';
			}
			return;
		}
		const angle = Math.round((1 - delay.left / delay.total) * 360);
		el.classList.add('cooling');
		el.querySelector('.cooldown').style.background =
			`conic-gradient(transparent ${angle}deg, rgba(0, 0, 0, 0.72) ${angle}deg)`;
		el.querySelector('.seconds').textContent = delay.left >= 1000 ? Math.ceil(delay.left / 1000) : '';
	});

	if (running && MobileUI._host.isConnected) {
		_cooldownTimer = setTimeout(drawCooldowns, C_COOLDOWN_FRAME);
	}
}

function startCooldowns() {
	if (_cooldownTimer === null && showButtons) {
		drawCooldowns();
	}
}

/**
 * Repetir la casilla mientras el dedo sigue en el boton
 *
 * @returns {boolean} seguir repitiendo
 */
function repeatSlot(keyCode) {
	const slot = slotOf(keyCode);
	if (!slot) {
		return false;
	}

	// Solo pociones: repetir un Fly Wing o ponerse y sacarse el equipo seria un accidente
	if (!slot.isSkill) {
		const item = Inventory.getItemById(slot.ID);
		if (!item || item.type !== ItemType.HEALING) {
			return false;
		}
		skillKeyPress(keyCode);
		return true;
	}

	const skill = ShortCut.getSkillById(slot.ID);
	const TYPE = SkillTargetSelection.TYPE;
	if (!skill || !skill.level || !skill.type) {
		return false;
	}

	// Skills de suelo: con un toque se elige el lugar; al mantener, caen sobre el enemigo marcado
	if (skill.type & TYPE.PLACE) {
		const target = TouchTarget.hostile();
		if (skill.SKID === SkillId.AL_WARP) {
			return false;
		}
		if (target) {
			SkillTargetSelection.remove();
			SkillTargetSelection.onUseSkillToPos(
				skill.SKID,
				slot.count || skill.level,
				Math.round(target.position[0]),
				Math.round(target.position[1])
			);
		}
		return true;
	}

	if (!(skill.type & TYPE.TARGET) && !REPEAT_SELF.has(skill.SKID)) {
		return false;
	}

	// Todavia falta elegir a quien: se sigue cuando lo toque con el otro dedo
	if (Mouse.state !== Mouse.MOUSE_STATE.USESKILL) {
		skillKeyPress(keyCode);
	}
	return true;
}

/**
 * Initialize UI
 */
MobileUI.init = function init() {
	const root = MobileUI.getRoot();

	bindButton(root, '#toggleUIButton', e => {
		toggleButtons();
		stopPropagation(e);
	});
	bindButton(root, '#fullscreenButton', e => {
		toggleFullScreen();
		stopPropagation(e);
	});

	// F-key buttons
	const fKeyMap = [
		['#f1Button', 112],
		['#f2Button', 113],
		['#f3Button', 114],
		['#f4Button', 115],
		['#f5Button', 116],
		['#f6Button', 117],
		['#f7Button', 118],
		['#f8Button', 119],
		['#f9Button', 120]
	];

	// Number key buttons
	const nKeyMap = [
		['#n1Button', 49],
		['#n2Button', 50],
		['#n3Button', 51],
		['#n4Button', 52],
		['#n5Button', 53],
		['#n6Button', 54],
		['#n7Button', 55],
		['#n8Button', 56],
		['#n9Button', 57]
	];

	// Letter key buttons
	const letterKeyMap = [
		['#qButton', 81],
		['#wButton', 87],
		['#eButton', 69],
		['#rButton', 82],
		['#tButton', 84],
		['#yButton', 89],
		['#uButton', 85],
		['#iButton', 73],
		['#oButton', 79],
		['#aButton', 65],
		['#sButton', 83],
		['#dButton', 68],
		['#fButton', 70],
		['#gButton', 71],
		['#hButton', 72],
		['#jButton', 74],
		['#kButton', 75],
		['#lButton', 76]
	];

	[...fKeyMap, ...nKeyMap, ...letterKeyMap].forEach(([selector, keyCode]) => {
		// UltimateRO
		const button = root.querySelector(selector);
		const label = button.textContent.trim();
		_pickerKeys.push({ label, keyCode });
		_skillButtons.push({ el: button, keyCode });
		setupIconButton(button, label);
		bindPress(
			root,
			selector,
			() => pressSlot(button, keyCode),
			() => repeatSlot(keyCode)
		);
	});

	// UltimateRO
	[0, 1].forEach(which => {
		const selector = `#p${which + 1}Button`;
		setupIconButton(root.querySelector(selector), '🧪');
		bindPress(
			root,
			selector,
			() => pressPotion(which),
			() => repeatPotion(which)
		);
	});
	ShortCut.onSlotDelay = startCooldowns;

	bindButton(root, '#f10Button', e => {
		logKeyPress(121);
		stopPropagation(e);
	});
	bindButton(root, '#f12Button', e => {
		logKeyPress(123);
		stopPropagation(e);
	});
	bindButton(root, '#insButton', e => {
		ProcessCommand.processCommand('sit');
		stopPropagation(e);
	});

	bindButton(root, '#toggleStatusButton', e => {
		toggleStatus();
		stopPropagation(e);
	});
	bindButton(root, '#toggleTargetingButton', e => {
		toggleTouchTargeting();
		_preferences.tapOnlyMarks = Session.TouchTargeting; // UltimateRO: se recuerda
		_preferences.save();
		stopPropagation(e);
	});
	bindButton(root, '#toggleAutoFollowButton', e => {
		toggleAutoFollow();
		stopPropagation(e);
	});
	bindButton(root, '#toggleAutoTargetButton', e => {
		toggleAutoTargeting();
		stopPropagation(e);
	});

	// UltimateRO: al mantener, atacar al siguiente cuando cae el objetivo, y seguir recogiendo
	bindPress(
		root,
		'#attackButton',
		attackTargeted,
		() => {
			if (!TouchTarget.hostile()) {
				attackTargeted();
			}
			return true;
		},
		C_REPEAT_ACTION
	);

	bindPress(
		root,
		'#nextTargetButton',
		() => {
			if (canAct() && !TouchTarget.next()) {
				flashTip(root.querySelector('#nextTargetButton'), getText('NEXT_NONE'));
			}
		},
		() => false
	);

	bindPress(
		root,
		'#pickupButton',
		pickUpItem,
		() => {
			pickUpItem();
			return true;
		},
		C_REPEAT_ACTION
	);

	bindButton(root, '#targetChip', e => {
		TouchTarget.clear();
		stopPropagation(e);
	});
	TouchTarget.onChange = updateTargetChip;

	bindButton(root, '#switchshorcutButton', e => {
		switchSkillButtons();
		stopPropagation(e);
	});

	// Press effect for .buttons
	root.querySelectorAll('.buttons').forEach(btn => {
		btn.addEventListener('mousedown', e => e.target.classList.add('pressed'));
		btn.addEventListener('touchstart', e => e.target.classList.add('pressed'));
		btn.addEventListener('mouseup', e => e.target.classList.remove('pressed'));
		btn.addEventListener('touchend', e => e.target.classList.remove('pressed'));
	});

	_joystickBase = root.querySelector('#joystickBase');
	_joystickThumb = root.querySelector('#joystickThumb');
	// Initialize the NPC Talk Button - MicromeX
	setupTalkToNpcButton();

	setupGuide(root);
	setupPicker(root); // UltimateRO
	setupPad(root);
	applyTexts();
	loadTexts();
};

/**
 * Logs the key press to the console and performs the key press action.
 * @param {number} keyCode - The key code of the pressed key.
 */
function logKeyPress(keyCode) {
	keyPress(keyCode);
}

/**
 * Skill bar button: run the hotkey directly, the number/letter rows are only
 * hotkeys for the keyboard while Battle Mode is on.
 *
 * @param {number} keyCode
 */
function skillKeyPress(keyCode) {
	if (!BattleMode.process(keyCode)) {
		keyPress(keyCode);
	}
}

/**
 * Toggles full screen display
 */
function toggleFullScreen() {
	if (!Context.isFullScreen()) {
		Context.requestFullScreen();
	} else {
		Context.cancelFullScreen();
	}
}

/**
 * Emulates a keypress event
 *
 * @param {number} keyId
 */
function keyPress(k) {
	const roWindow = window;
	roWindow.document.getElementsByTagName('body')[0].focus();
	roWindow.dispatchEvent(
		new KeyboardEvent('keydown', {
			keyCode: k,
			which: k
		})
	);
}

/**
 * UltimateRO: los controles tactiles van por encima de todo (z-index 1000) y se quedaban con los toques de las
 * ventanas (el joystick tapaba items de la cash shop y del inventario). Mientras una ventana cubre un control,
 * ese control se oculta; al cerrarla o moverla, vuelve.
 */
const COVER_IGNORE =
	/^(MobileUI|Joystick|MiniMap|ShortCut$|QuickSlot|StatusIcons|CashShopIcon|QuestWindow|FPS|Announce|MapName|EntitySignboard|EntityRoom|ChatRoomCreate$|AchievementTracing|NavigationRoadIcon|PvPCount|PvPTimer|PCGoldTimer|SkillDelayInfo|ItemObtain)/;
let _coverTimer = null;
let _autoShown = false;
let _fingerDown = false;

function updateCoveredControls() {
	updateTargetChip();
	drawButtons();

	// Con el teclado abierto la ventana esta corrida a proposito (TouchKeyboard.js)
	if (isKeyboardOpen()) {
		return;
	}
	const windows = [];
	for (const el of document.body.children) {
		if (el.id.startsWith('BasicInfo') && el.shadowRoot) {
			// Solo cuenta el menu desplegado, no la barra del nombre
			const menu = el.shadowRoot.querySelector('.buttons');
			if (menu && menu.offsetHeight) {
				windows.push(menu.getBoundingClientRect());
			}
			continue;
		}
		if (el.id === 'ChatBox' && el.shadowRoot) {
			// El chat plegado no estorba; abierto, en los celulares angostos queda sobre las pociones
			const chat = el.shadowRoot.querySelector('#chatbox');
			if (!chat.classList.contains('folded')) {
				windows.push(chat.getBoundingClientRect());
			}
			continue;
		}
		if (!el.id || COVER_IGNORE.test(el.id)) {
			continue;
		}
		const r = visibleRect(el);
		if (r.width > 60 && r.height > 30 && getComputedStyle(el).visibility !== 'hidden') {
			windows.push(keepInViewport(el, r));
		}
	}

	MobileUI.getRoot()
		.querySelectorAll('.mobileKeys, #toggleUIButton, #leftBar button, #rightBar button, #joystickBase, #targetChip')
		.forEach(el => {
			const r = el.getBoundingClientRect();
			const covered = windows.some(
				w => r.left < w.right && r.right > w.left && r.top < w.bottom && r.bottom > w.top
			);
			el.style.visibility = covered ? 'hidden' : '';
		});
}

/**
 * UltimateRO: en celular muchas ventanas se abrian fuera de la pantalla (stats, skills, inventario): estan pensadas
 * para 1024x768. Se corren hasta caber y, si son mas grandes que la pantalla, se achican. Con un dedo apoyado no se
 * toca nada, para no pelear con quien esta arrastrando la ventana.
 *
 * @param {HTMLElement} el
 * @param {DOMRect} r
 * @returns {DOMRect} rectangulo final
 */
function keepInViewport(el, r) {
	const W = window.innerWidth;
	const H = window.innerHeight;
	if (_fingerDown || (r.width >= W - 1 && r.height >= H - 1)) {
		return r;
	}

	let moved = false;
	if (r.width > W || r.height > H) {
		const prev = parseFloat((el.style.transform.match(/scale\(([\d.]+)/) || [])[1]) || 1;
		const scale = prev * Math.min((W - 4) / r.width, (H - 4) / r.height);
		el.style.transformOrigin = '0 0';
		el.style.transform = `scale(${scale.toFixed(3)})`;
		r = visibleRect(el);
		moved = true;
	}

	const dx = r.right > W ? W - r.right : r.left < 0 ? -r.left : 0;
	const dy = r.bottom > H ? H - r.bottom : r.top < 0 ? -r.top : 0;
	if (dx || dy) {
		// offsetLeft/Top y no el rectangulo: con transform no coinciden
		el.style.left = `${Math.round(el.offsetLeft + dx)}px`;
		el.style.top = `${Math.round(el.offsetTop + dy)}px`;
		moved = true;
	}
	return moved ? visibleRect(el) : r;
}

/**
 * @param {HTMLElement} el
 * @returns {DOMRect} el de su contenido si el host mide 0x0 (lista de skills)
 */
function visibleRect(el) {
	const r = el.getBoundingClientRect();
	const inner = !r.width && el.shadowRoot && el.shadowRoot.getElementById(el.id);
	return inner ? inner.getBoundingClientRect() : r;
}

/**
 * UltimateRO: nombre de lo marcado, con una X para quitarlo
 */
function updateTargetChip() {
	const root = MobileUI.getRoot();
	const target = showButtons && TouchTarget.enabled() ? TouchTarget.current() : null;

	root.querySelector('#targetChip').classList.toggle('disabled', !target);
	if (target) {
		root.querySelector('#targetName').textContent = TouchTarget.name(target);
	}
}

function onFinger(event) {
	_fingerDown = event.touches.length > 0;
}

function startCoverWatch() {
	stopCoverWatch();
	if (isTouchScreen()) {
		_coverTimer = setInterval(updateCoveredControls, 250);
		['touchstart', 'touchend', 'touchcancel'].forEach(type => window.addEventListener(type, onFinger, true));
	}
}

function stopCoverWatch() {
	clearInterval(_coverTimer);
	['touchstart', 'touchend', 'touchcancel'].forEach(type => window.removeEventListener(type, onFinger, true));
	_fingerDown = false;
	_coverTimer = null;
}

/**
 * Toggles MobileUI button bars visibility (and thus buttons)
 */
function toggleButtons() {
	const root = MobileUI.getRoot();

	if (showButtons) {
		// Hide all bars and buttons
		[
			'#topBar',
			'#leftBar',
			'#rightBar',
			'#joystickContainer',
			'#buttonContainer',
			'#attackButton',
			'#nextTargetButton',
			'#pickupButton',
			'#talktonpcButton',
			'#switchshorcutButton',
			'#p1Button',
			'#p2Button'
		].forEach(sel => {
			const el = root.querySelector(sel);
			if (el) {
				el.classList.add('disabled');
			}
		});

		// Hide F-key buttons
		for (let i = 1; i <= 9; i++) {
			const fBtn = root.querySelector(`#f${i}Button`);
			if (fBtn) {
				fBtn.classList.add('disabled');
			}
		}

		// Hide number, letter buttons
		['n', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'].forEach(key => {
			const btn =
				root.querySelector(`#${key}Button`) || root.querySelector(`#${key}${key === 'n' ? '' : 'B'}utton`);
			if (btn) {
				btn.classList.add('disabled');
			}
		});

		// Hide number buttons specifically
		for (let i = 1; i <= 9; i++) {
			const nBtn = root.querySelector(`#n${i}Button`);
			if (nBtn) {
				nBtn.classList.add('disabled');
			}
		}

		// Hide letter buttons
		['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'].forEach(key => {
			const btn = root.querySelector(`#${key}Button`);
			if (btn) {
				btn.classList.add('disabled');
			}
		});

		if (Session.TouchTargeting) {
			toggleTouchTargeting();
		}

		showButtons = false;
	} else {
		[
			'#topBar',
			'#leftBar',
			'#rightBar',
			'#joystickContainer',
			'#buttonContainer',
			'#attackButton',
			'#nextTargetButton',
			'#pickupButton',
			'#talktonpcButton',
			'#switchshorcutButton',
			'#p1Button',
			'#p2Button'
		].forEach(sel => {
			const el = root.querySelector(sel);
			if (el) {
				el.classList.remove('disabled');
			}
		});

		for (let i = 1; i <= 9; i++) {
			const fBtn = root.querySelector(`#f${i}Button`);
			if (fBtn) {
				fBtn.classList.remove('disabled');
			}
		}

		showButtons = true;

		// UltimateRO
		switchSkillButtons.currentSetIndex = 0;
		drawButtons();
		startCooldowns();
		if (_preferences.tapOnlyMarks && !Session.TouchTargeting) {
			toggleTouchTargeting();
		}
	}
}

/**
 * Toggles switch skill
 */
function switchSkillButtons() {
	const root = MobileUI.getRoot();

	const skillSets = [
		[
			'#f1Button',
			'#f2Button',
			'#f3Button',
			'#f4Button',
			'#f5Button',
			'#f6Button',
			'#f7Button',
			'#f8Button',
			'#f9Button'
		],
		[
			'#n1Button',
			'#n2Button',
			'#n3Button',
			'#n4Button',
			'#n5Button',
			'#n6Button',
			'#n7Button',
			'#n8Button',
			'#n9Button'
		],
		['#qButton', '#wButton', '#eButton', '#rButton', '#tButton', '#yButton', '#uButton', '#iButton', '#oButton'],
		['#aButton', '#sButton', '#dButton', '#fButton', '#gButton', '#hButton', '#jButton', '#kButton', '#lButton']
	];

	const currentSetIndex = switchSkillButtons.currentSetIndex || 0;
	const nextSetIndex = (currentSetIndex + 1) % skillSets.length;

	// Hide all skill sets
	skillSets.flat().forEach(selector => {
		const el = root.querySelector(selector);
		if (el) {
			el.classList.add('disabled');
		}
	});

	// Show only the next set
	skillSets[nextSetIndex].forEach(selector => {
		const el = root.querySelector(selector);
		if (el) {
			el.classList.remove('disabled');
		}
	});

	switchSkillButtons.currentSetIndex = nextSetIndex;
	drawButtons(); // UltimateRO
	startCooldowns();
}

/**
 * Toggles status view
 */
function toggleStatus() {
	const button = MobileUI.getRoot().querySelector('#toggleStatusButton');
	const host = StatusIcons.getRoot().host;
	const show = host.style.display === 'none';

	host.style.display = show ? '' : 'none';
	button.classList.toggle('active', show);
}

/**
 * Toggles touch targeting
 */
function toggleTouchTargeting() {
	const root = MobileUI.getRoot();

	if (Session.TouchTargeting) {
		root.querySelector('#toggleTargetingButton').classList.remove('active');
		root.querySelector('#toggleAutoFollowButton').classList.add('disabled');
		root.querySelector('#toggleAutoTargetButton').classList.add('disabled');

		if (Session.AutoTargeting) {
			toggleAutoTargeting();
		}

		Session.TouchTargeting = false;
	} else {
		root.querySelector('#toggleTargetingButton').classList.add('active');
		root.querySelector('#toggleAutoFollowButton').classList.remove('disabled');
		root.querySelector('#toggleAutoTargetButton').classList.remove('disabled');

		Session.TouchTargeting = true;
	}
}

/**
 * Toggles automatic targeting
 */
function toggleAutoTargeting() {
	const root = MobileUI.getRoot();

	if (Session.AutoTargeting) {
		root.querySelector('#toggleAutoTargetButton').classList.remove('active');
		Session.AutoTargeting = false;
	} else {
		root.querySelector('#toggleAutoTargetButton').classList.add('active');
		Session.AutoTargeting = true;
		autoTarget();
	}
}

/**
 * Toggles auto follow
 */
function toggleAutoFollow() {
	const root = MobileUI.getRoot();

	if (Session.autoFollow) {
		root.querySelector('#toggleAutoFollowButton').classList.remove('active');
		Session.autoFollow = false;
	} else {
		const entityFocus = EntityManager.getFocusEntity();
		if (entityFocus) {
			root.querySelector('#toggleAutoFollowButton').classList.add('active');
			Session.autoFollow = true;
			Session.autoFollowTarget = entityFocus;
			onAutoFollow();
		}
	}
}

/**
 * Attacks a targeted enemy (if present)
 */
function attackTargeted() {
	const main = Session.Entity;
	let pkt;

	// UltimateRO: lo marcado puede ser un rival, pero no un aliado ni un NPC
	let entityFocus = TouchTarget.hostile();

	if (!entityFocus) {
		autoTarget();
		entityFocus = TouchTarget.hostile();
	}

	if (entityFocus) {
		const out = [];
		const count = PathFinding.search(
			main.position[0] | 0,
			main.position[1] | 0,
			entityFocus.position[0] | 0,
			entityFocus.position[1] | 0,
			main.attack_range + 1,
			out
		);

		if (!count) {
			return true;
		}

		if (PACKETVER.value >= 20180307) {
			pkt = new PACKET.CZ.REQUEST_ACT2();
		} else {
			pkt = new PACKET.CZ.REQUEST_ACT();
		}
		pkt.action = 7;
		pkt.targetGID = entityFocus.GID;

		if (count < 2) {
			MovementController.clearPlayerMoveAction();
			Network.sendPacket(pkt);
			return true;
		}

		const destX = out[(count - 1) * 2 + 0];
		const destY = out[(count - 1) * 2 + 1];
		MovementController.setMoveAction(pkt, destX, destY);

		if (PACKETVER.value >= 20180307) {
			pkt = new PACKET.CZ.REQUEST_MOVE2();
		} else {
			pkt = new PACKET.CZ.REQUEST_MOVE();
		}
		pkt.dest[0] = destX;
		pkt.dest[1] = destY;
		Network.sendPacket(pkt);
	}
}

/**
 * Automatically targeting the closest enemy
 */
function autoTarget() {
	// UltimateRO: solo marcar; onFocus ademas atacaba, y el boton de ataque mandaba el golpe dos veces
	const closestEntity = TouchTarget.nearestMob();

	if (closestEntity && closestEntity !== EntityManager.getFocusEntity()) {
		TouchTarget.mark(closestEntity);
	}

	if (Session.AutoTargeting && Session.Playing) {
		startAutoTarget();
	}
}

/**
 * Starting automatic targeting cycle
 */
function startAutoTarget() {
	autoTargetTimer = window.setTimeout(autoTarget, C_AUTOTARGET_DELAY);
}

/**
 * Stopping automatic targeting cycle
 * Currently unused, preserved for future development
 */
function _stopAutoTarget() {
	window.clearTimeout(autoTargetTimer);
}

/**
 * Stop event propagation
 */
function stopPropagation(event) {
	if (event && typeof event.preventDefault === 'function') {
		event.preventDefault();
	}
	event.stopImmediatePropagation();
	return false;
}

/**
 * Auto follow logic
 */
function onAutoFollow() {
	const root = MobileUI.getRoot();

	if (Session.autoFollow) {
		const player = Session.Entity;
		const target = Session.autoFollowTarget;

		if (player && target && !MovementController.hasPendingMoveAction(player)) {
			const dx = Math.abs(player.position[0] - target.position[0]);
			const dy = Math.abs(player.position[1] - target.position[1]);

			if (dx > 1 || dy > 1) {
				const dest = [0, 0];

				if (checkFreeCell(Math.round(target.position[0]), Math.round(target.position[1]), 1, dest)) {
					let pkt;
					if (PACKETVER.value >= 20180307) {
						pkt = new PACKET.CZ.REQUEST_MOVE2();
					} else {
						pkt = new PACKET.CZ.REQUEST_MOVE();
					}
					pkt.dest = dest;
					Network.sendPacket(pkt);
				}
			}
		}

		Events.setTimeout(onAutoFollow, 500);
	} else {
		root.querySelector('#toggleAutoFollowButton').classList.remove('active');
	}
}

/**
 * Picks up the nearest item - MicromeX
 */
function pickUpItem() {
	const player = Session.Entity;

	if (!player) {
		return;
	}

	const closestItem = EntityManager.getClosestEntity(player, Session.Entity.constructor.TYPE_ITEM);

	if (!closestItem) {
		return;
	}

	let dx = Math.abs(player.position[0] - closestItem.position[0]);
	let dy = Math.abs(player.position[1] - closestItem.position[1]);
	if (dx < 0) {
		dx = -dx;
	}
	if (dy < 0) {
		dy = -dy;
	}

	if ((dx < dy ? dy : dx) > 2) {
		const dest = [0, 0];

		if (checkFreeCell(Math.round(closestItem.position[0]), Math.round(closestItem.position[1]), 1, dest)) {
			let pkt;
			if (PACKETVER.value >= 20180307) {
				pkt = new PACKET.CZ.REQUEST_MOVE2();
			} else {
				pkt = new PACKET.CZ.REQUEST_MOVE();
			}
			pkt.dest = dest;
			Network.sendPacket(pkt);
		}
	}

	let pickUpPacket;

	if (PACKETVER.value >= 20180307) {
		pickUpPacket = new PACKET.CZ.ITEM_PICKUP2();
	} else {
		pickUpPacket = new PACKET.CZ.ITEM_PICKUP();
	}

	pickUpPacket.ITAID = closestItem.GID;

	Network.sendPacket(pickUpPacket);
}

/**
 * UltimateRO: el joystick aparece donde se apoya el pulgar, en la zona de abajo a la izquierda (a la derecha si es zurdo). Mobile.js reparte los
 * dedos y avisa por aqui: asi una ventana encima se queda con sus toques y el otro dedo queda libre.
 */
const STICK_ZONE = { width: 0.33, top: 0.4 };
const STICK_DEAD_ZONE = 10;

/**
 * @returns {boolean} un dedo que se apoya ahi mueve el joystick
 */
MobileUI.canStick = function canStick(x, y) {
	return (
		showButtons &&
		!Session.FreezeUI &&
		Mouse.state !== Mouse.MOUSE_STATE.USESKILL &&
		this._host.style.display !== 'none' &&
		(_preferences.padLeft ? window.innerWidth - x : x) < window.innerWidth * STICK_ZONE.width &&
		y > window.innerHeight * STICK_ZONE.top
	);
};

MobileUI.stickStart = function stickStart(x, y) {
	const container = _joystickBase.parentNode;
	container.style.transform = '';
	const rect = container.getBoundingClientRect();

	container.style.transform = `translate(${x - rect.left - rect.width / 2}px, ${y - rect.top - rect.height / 2}px)`;
	container.classList.add('inUse');
	centerX = x;
	centerY = y;
	maxDistance = rect.width / 2;
	normalizedX = 0;
	normalizedY = 0;
	targetPos[0] = 0;
	targetPos[1] = 0;
	startMovement();
};

/**
 * @returns {boolean} salio del centro: ya no es un toque
 */
MobileUI.stickMove = function stickMove(x, y) {
	const deltaX = x - centerX;
	const deltaY = y - centerY;
	const length = Math.hypot(deltaX, deltaY);
	const distance = Math.min(length, maxDistance);

	if (length < STICK_DEAD_ZONE) {
		_joystickThumb.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
		normalizedX = 0;
		normalizedY = 0;
		return false;
	}

	const first = !normalizedX && !normalizedY;

	_joystickThumb.style.transform = `translate(${(deltaX / length) * distance}px, ${(deltaY / length) * distance}px)`;
	normalizedX = deltaX / length;
	normalizedY = -deltaY / length;

	// Salir de inmediato, sin esperar al reloj
	if (first) {
		startMovement();
	}
	return true;
};

MobileUI.stickEnd = function stickEnd() {
	const moving = normalizedX || normalizedY;
	const x = normalizedX;
	const y = normalizedY;

	if (_joystickBase) {
		_joystickThumb.style.transform = '';
		_joystickBase.parentNode.style.transform = '';
		_joystickBase.parentNode.classList.remove('inUse');
	}
	normalizedX = 0;
	normalizedY = 0;
	stopMovement();

	// Frenar en la celda siguiente en vez de terminar el tramo de 3 celdas
	if (moving && canAct() && Session.Entity.action === Session.Entity.ACTION.WALK) {
		moveCharacter(x, y, 1);
	}
};

function startMovement() {
	const tileSize = 3;

	if (movementTimer) {
		clearInterval(movementTimer);
	}

	const executeMove = () => {
		if (!canAct()) {
			return;
		}
		if (normalizedX !== 0 || normalizedY !== 0) {
			moveCharacter(normalizedX, normalizedY, tileSize);
		}
	};

	executeMove();

	movementTimer = setInterval(executeMove, 100);
}

function stopMovement() {
	if (movementTimer) {
		clearInterval(movementTimer);
		movementTimer = null;
	}
}

/**
 * Moves the character to a new tile and waits for the movement to complete.
 * @param {number} x - Normalized x-axis input (-1 to 1)
 * @param {number} y - Normalized y-axis input (-1 to 1)
 * @param {number} tileSize - The size of each tile in the game world
 */
function moveCharacter(x, y, tileSize) {
	const player = Session.Entity;

	if (!player) {
		return;
	}

	direction[0] = x;
	direction[1] = y;

	mat2.identity(rotate);
	mat2.rotate(rotate, rotate, ((-Camera.direction * 45) / 180) * Math.PI);

	vec2.transformMat2(direction, direction, rotate);

	const newPos = [
		Math.round(player.position[0] + direction[0] * tileSize),
		Math.round(player.position[1] + direction[1] * tileSize)
	];

	const dest = [0, 0];

	if (checkFreeCell(newPos[0], newPos[1], 5, dest)) {
		// UltimateRO: repetir el pedido si se quedo parado (un casteo lo freno) aunque el destino sea el mismo
		const stuck = player.action !== player.ACTION.WALK && Date.now() - lastMoveTick > 300;
		if (targetPos[0] !== dest[0] || targetPos[1] !== dest[1] || stuck) {
			lastMoveTick = Date.now();
			targetPos[0] = dest[0];
			targetPos[1] = dest[1];

			let movePacket;
			if (PACKETVER.value >= 20180307) {
				movePacket = new PACKET.CZ.REQUEST_MOVE2();
			} else {
				movePacket = new PACKET.CZ.REQUEST_MOVE();
			}

			movePacket.dest[0] = dest[0];
			movePacket.dest[1] = dest[1];

			Session.autoFollow = false; // UltimateRO: mover el joystick deja de seguir
			MovementController.clearPlayerMoveAction();
			Network.sendPacket(movePacket);
		}
	}
}

/**
 * Talk to NPC Button Function - MicromeX
 */
function setupTalkToNpcButton() {
	const root = MobileUI.getRoot();

	function findNearestNpc() {
		const player = Session.Entity;

		if (!player) {
			return null;
		}

		let nearestNpc = null;
		let minDistance = 3;

		EntityManager.forEach(entity => {
			if (entity.objecttype === entity.constructor.TYPE_NPC) {
				const dx = entity.position[0] - player.position[0];
				const dy = entity.position[1] - player.position[1];
				const distance = Math.sqrt(dx ** 2 + dy ** 2);

				if (distance <= minDistance) {
					minDistance = distance;
					nearestNpc = entity;
				}
			}
		});

		return nearestNpc;
	}

	function talkToNearestNpc() {
		const nearestNpc = findNearestNpc();

		if (!nearestNpc) {
			return;
		}

		const talkPacket = new PACKET.CZ.CONTACTNPC();
		talkPacket.NAID = nearestNpc.GID;

		Network.sendPacket(talkPacket);
	}

	bindButton(root, '#talktonpcButton', e => {
		talkToNearestNpc();
		stopPropagation(e);
	});
}

/**
 * Search free cells around a position
 *
 * @param {number} x
 * @param {number} y
 * @param {number} range
 * @param {array} out
 */
function checkFreeCell(x, y, range, out) {
	let _x, _y, r;
	const d_x = Session.Entity.position[0] < x ? -1 : 1;
	const d_y = Session.Entity.position[1] < y ? -1 : 1;

	for (r = 0; r <= range; ++r) {
		for (_x = -r; _x <= r; ++_x) {
			for (_y = -r; _y <= r; ++_y) {
				if (isFreeCell(x + _x * d_x, y + _y * d_y)) {
					out[0] = x + _x * d_x;
					out[1] = y + _y * d_y;
					return true;
				}
			}
		}
	}

	return false;
}

/**
 * Does a cell is free (walkable, and no entity on)
 *
 * @param {number} x
 * @param {number} y
 * @param {returns} is free
 */
function isFreeCell(x, y) {
	if (!(Altitude.getCellType(x, y) & Altitude.TYPE.WALKABLE)) {
		return false;
	}

	let free = true;

	EntityManager.forEach(entity => {
		if (
			entity !== Session.Entity &&
			entity.objecttype !== entity.constructor.TYPE_EFFECT &&
			entity.objecttype !== entity.constructor.TYPE_UNIT &&
			entity.objecttype !== entity.constructor.TYPE_TRAP &&
			entity.objecttype !== entity.constructor.TYPE_CART &&
			entity.objecttype !== entity.constructor.TYPE_FALCON &&
			entity.objecttype !== entity.constructor.TYPE_WUG &&
			Math.round(entity.position[0]) === x &&
			Math.round(entity.position[1]) === y
		) {
			free = false;
			return false;
		}

		return true;
	});

	return free;
}

/**
 * Apply preferences once append to body
 */
MobileUI.onAppend = function onAppend() {
	// UltimateRO: en celular los controles salen al entrar, sin esperar al primer toque
	if (Session.isTouchDevice || isTouchScreen()) {
		this._host.style.display = 'block';
		showGuideOnActivate();
		if (isTouchScreen() && !_autoShown) {
			_autoShown = true;
			if (!showButtons) {
				toggleButtons();
			}
		}
	} else {
		this._host.style.display = 'none';
	}

	this._host.style.top = '0px';
	this._host.style.left = '0px';
	this._host.style.zIndex = '1000';
	startCoverWatch(); // UltimateRO
	// Width/height handled by CSS :host { width:100%; height:100% }
	// so the overlay always matches the viewport on resize/rotate.
};

/**
 * Process shortcut
 *
 * @param {object} key
 */
MobileUI.onShortCut = function onShortCut(key) {
	switch (key.cmd) {
		case 'SHOW':
			Session.isTouchDevice = true;
			this.show();
			break;
		case 'TOGGLE':
			toggleButtons();
			break;
		case 'TG':
			toggleTouchTargeting();
			break;
		case 'AT':
			toggleAutoTargeting();
			break;
		case 'ATK':
			attackTargeted();
			break;
	}
};

/**
 * Removes MobileUI
 */
MobileUI.onRemove = function onRemove() {
	stopCoverWatch(); // UltimateRO
	this.releaseButtons();
	this.stickEnd();
	closePicker();
	this.getRoot().querySelector('#padWindow').classList.add('disabled');
	_preferences.y = 0;
	_preferences.x = 0;
	_preferences.zIndex = 1000;
	_preferences.width = Renderer.width;
	_preferences.height = Renderer.height;
	_preferences.save();

	if (Session.AutoTargeting) {
		toggleAutoTargeting();
	}
};

/**
 * Shows MobileUI
 *
 * @returns {boolean} the guide popup got opened by this activation
 */
MobileUI.show = function show() {
	this.getRoot().querySelector('#MobileUI').classList.remove('guideOnly');
	this._host.style.display = 'block';
	return showGuideOnActivate();
};

/**
 * Create component and export it
 */
export default UIManager.addComponent(MobileUI);
