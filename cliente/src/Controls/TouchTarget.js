/**
 * Controls/TouchTarget.js
 *
 * UltimateRO: objetivo marcado en pantallas tactiles. En PC se aprieta la tecla y se hace clic en el enemigo; en celular
 * eso eran dos toques por skill. Lo que se toca queda marcado y las skills salen directo hacia ahi: las de ataque al
 * enemigo marcado, las de apoyo al aliado marcado o a uno mismo.
 */

import DB from 'DB/DBManager.js';
import Session from 'Engine/SessionStorage.js';
import EntityManager from 'Renderer/EntityManager.js';
import PACKETVER from 'Network/PacketVerManager.js';
import PACKET from 'Network/PacketStructure.js';
import Network from 'Network/NetworkManager.js';
import Cursor from 'UI/CursorManager.js';
import PartyFriends from 'UI/Components/PartyFriends/PartyFriends.js';
import SkillId from 'DB/Skills/SkillConst.js';
import StatusState from 'DB/Status/StatusState.js';
import { isTouchScreen } from 'Utils/TouchScreen.js';

/**
 * Apoyo que no se puede lanzar sobre uno mismo: sin aliado marcado se elige a mano, como siempre.
 */
const NOT_ON_SELF = new Set([
	SkillId.ALL_RESURRECTION,
	SkillId.PR_SUFFRAGIUM,
	SkillId.CR_DEVOTION,
	SkillId.CG_MARIONETTE,
	SkillId.SL_ALCHEMIST,
	SkillId.SL_MONK,
	SkillId.SL_STAR,
	SkillId.SL_SAGE,
	SkillId.SL_CRUSADER,
	SkillId.SL_SUPERNOVICE,
	SkillId.SL_KNIGHT,
	SkillId.SL_WIZARD,
	SkillId.SL_PRIEST,
	SkillId.SL_BARDDANCER,
	SkillId.SL_ROGUE,
	SkillId.SL_ASSASIN,
	SkillId.SL_BLACKSMITH,
	SkillId.SL_HUNTER,
	SkillId.SL_SOULLINKER,
	SkillId.SL_HIGH,
	1015 // MO_KITRANSLATION
]);

/**
 * Apoyo que contra un rival tambien sirve (quitarle las esferas).
 */
const ALSO_ON_RIVAL = new Set([SkillId.MO_ABSORBSPIRITS]);

const lockOn = () => ({
	uid: 'lockon',
	spr: 'data/sprite/cursors.spr',
	act: 'data/sprite/cursors.act',
	frame: Cursor.ACTION.LOCK,
	repeat: true,
	depth: 10.0
});

/**
 * Distancia maxima (celdas) para elegir solo al monstruo mas cercano al lanzar una skill sin objetivo marcado
 */
const AUTO_RANGE = 12;

/**
 * Siguiente objetivo: hasta donde busca (celdas, lo que se ve en pantalla) y cuanto recuerda a los que ya paso (ms)
 */
const NEXT_RANGE = 14;
const NEXT_MEMORY = 4000;

const _passed = new Set();
let _passedTick = 0;

function distanceTo(entity) {
	const [x, y] = Session.Entity.position;
	return Math.max(Math.abs(entity.position[0] - x), Math.abs(entity.position[1] - y));
}

class TouchTarget {
	/**
	 * Aviso de cambio, lo define MobileUI para mostrar el nombre
	 */
	static onChange() {}

	static enabled() {
		return Session.isTouchDevice || isTouchScreen();
	}

	static isMob(entity) {
		const { TYPE_MOB, TYPE_UNIT, TYPE_NPC_ABR, TYPE_NPC_BIONIC } = entity.constructor;
		return [TYPE_MOB, TYPE_UNIT, TYPE_NPC_ABR, TYPE_NPC_BIONIC].includes(entity.objecttype);
	}

	static isPlayerLike(entity) {
		const { TYPE_PC, TYPE_HOM, TYPE_MERC, TYPE_ELEM } = entity.constructor;
		return [TYPE_PC, TYPE_HOM, TYPE_MERC, TYPE_ELEM].includes(entity.objecttype);
	}

	/**
	 * Se puede quedar marcado (NPC, items y portales no)
	 */
	static isTarget(entity) {
		return !!entity && entity !== Session.Entity && (this.isMob(entity) || this.isPlayerLike(entity));
	}

	static isHostile(entity) {
		return this.isTarget(entity) && (this.isMob(entity) || entity.canAttackEntity());
	}

	/**
	 * De la party o de la guild
	 */
	static isAlly(entity) {
		return (
			!!entity &&
			entity.objecttype === entity.constructor.TYPE_PC &&
			((Session.hasParty && PartyFriends.isGroupMember(entity.display.name)) ||
				(Session.Entity.GUID > 0 && entity.GUID === Session.Entity.GUID))
		);
	}

	static isVersusMap() {
		const map = Session.mapState;
		return !!(map && (map.isPVP || map.isGVG || map.isBattleField || map.showBFCounter));
	}

	/**
	 * Un rival escondido (Hiding, Cloaking) sigue en la lista del cliente: marcarlo o seguirlo lo delataria. Con Maya
	 * Purple se ve, salvo a un GM oculto.
	 */
	static isSeen(entity) {
		return (
			this.isMob(entity) ||
			entity.isVisible() ||
			(!!Session.Entity.intravision && !(entity._effectState & StatusState.EffectState.INVISIBLE))
		);
	}

	/**
	 * @returns {object|null} lo marcado, si sigue a la vista
	 */
	static current() {
		const entity = EntityManager.getFocusEntity();
		return this.isTarget(entity) && !entity.remove_tick && this.isSeen(entity) ? entity : null;
	}

	/**
	 * @returns {object|null} enemigo marcado y vivo
	 */
	static hostile() {
		const entity = this.current();
		return entity && entity.action !== entity.ACTION.DIE && this.isHostile(entity) ? entity : null;
	}

	/**
	 * Marcar sin atacar ni caminar
	 */
	static mark(entity) {
		const previous = EntityManager.getFocusEntity();
		if (previous && previous !== entity) {
			previous.onFocusEnd();
		}
		EntityManager.setFocusEntity(entity);
		this.show(entity);
	}

	/**
	 * Flecha sobre lo marcado, y pedir su nombre si todavia no se sabe
	 */
	static show(entity) {
		entity.attachments.add(lockOn());

		const display = entity.display;
		if (display.load === display.TYPE.NONE) {
			display.load = display.TYPE.LOADING;
			const pkt = PACKETVER.value >= 20180307 ? new PACKET.CZ.REQNAME2() : new PACKET.CZ.REQNAME();
			pkt.AID = entity.GID;
			Network.sendPacket(pkt);
		}
		this.onChange();
	}

	/**
	 * Marca al siguiente enemigo a la vista, del mas cercano al mas lejano, y vuelve a empezar al terminar. En PvP y WoE
	 * van primero los jugadores; los monstruos (Emperium, guardianes) solo si no hay ninguno. No ataca.
	 *
	 * @returns {object|null} el marcado
	 */
	static next() {
		const players = [];
		const mobs = [];
		EntityManager.forEach(entity => {
			if (
				this.isHostile(entity) &&
				entity.action !== entity.ACTION.DIE &&
				!entity.remove_tick &&
				this.isSeen(entity) &&
				distanceTo(entity) <= NEXT_RANGE
			) {
				if (entity.objecttype === entity.constructor.TYPE_PC) {
					players.push(entity);
				} else if (entity.objecttype === entity.constructor.TYPE_MOB) {
					mobs.push(entity);
				}
			}
		});

		const list = players.length ? players : mobs;
		if (!list.length) {
			return null;
		}
		list.sort((a, b) => distanceTo(a) - distanceTo(b));

		const now = Date.now();
		if (now - _passedTick > NEXT_MEMORY) {
			_passed.clear();
		}
		_passedTick = now;

		const marked = this.current();
		if (marked) {
			_passed.add(marked.GID);
		}
		let target = list.find(entity => !_passed.has(entity.GID));
		if (!target) {
			_passed.clear();
			target = list.find(entity => entity !== marked) || list[0];
		}
		_passed.add(target.GID);
		if (target !== marked) {
			this.mark(target);
		}
		return target;
	}

	static clear() {
		const entity = EntityManager.getFocusEntity();
		if (entity) {
			entity.onFocusEnd();
			EntityManager.setFocusEntity(null);
		}
		this.onChange();
	}

	static name(entity) {
		return entity.display.name || (this.isMob(entity) && DB.getMonsterName?.(entity._job)) || '...';
	}

	/**
	 * Monstruo mas cercano. En PvP y WoE no se elige solo: las torres y el Emperium tambien cuentan como monstruos.
	 */
	static nearestMob(range = Infinity) {
		const player = Session.Entity;
		const mob = EntityManager.getClosestEntity(player, player.constructor.TYPE_MOB);
		if (!mob) {
			return null;
		}
		const distance = Math.max(
			Math.abs(mob.position[0] - player.position[0]),
			Math.abs(mob.position[1] - player.position[1])
		);
		return distance <= range ? mob : null;
	}

	/**
	 * A quien va una skill que pide objetivo, sin preguntar.
	 *
	 * @param {number} flag tipo de objetivo (SkillTargetSelection.TYPE)
	 * @param {object} TYPE SkillTargetSelection.TYPE
	 * @param {number} skillId
	 * @returns {object|null} null: elegirlo a mano
	 */
	static resolve(flag, TYPE, skillId) {
		if (flag & (TYPE.PLACE | TYPE.PET | TYPE.TRAP)) {
			return null;
		}

		if (flag & TYPE.ENEMY) {
			const hostile = this.hostile();
			if (hostile || this.isVersusMap()) {
				return hostile;
			}
			const mob = this.nearestMob(AUTO_RANGE);
			if (mob) {
				this.mark(mob);
			}
			return mob;
		}

		if (flag & TYPE.FRIEND) {
			const marked = this.current();
			if (marked && this.isPlayerLike(marked)) {
				if (!this.isHostile(marked) || ALSO_ON_RIVAL.has(skillId)) {
					return marked;
				}
			}
			return NOT_ON_SELF.has(skillId) ? null : Session.Entity;
		}

		return null;
	}
}

export default TouchTarget;
