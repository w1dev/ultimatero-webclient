# Versiones originales y cambios

Exportado el 2026-12-25. Los archivos completos con nuestros cambios estan en `cliente/`; aqui, contra que version comparar.

## cliente/

- Original: https://github.com/MrAntares/roBrowserLegacy
- Version de partida: `90f7b49488fa5a31e3811806437462bd6ee95eee`

Cambios de UltimateRO (fecha y resumen):

- 2026-12-22: cambios del prototipo web para celular
- 2026-12-22: carteles que tapaban NPC, consejos apagados, pantallas de personaje y controles bajo ventanas
- 2026-12-22: distribucion de la pantalla para celular (menu plegado, chat central, controles visibles)
- 2026-12-22: distribucion adaptable (568 a 1280 px), ventanas siempre dentro de la pantalla y botones con tamano minimo
- 2026-12-22: script para generar la version empaquetada
- 2026-12-22: crear personaje con un toque y doble toque como doble clic en iPhone
- 2026-12-22: teclado del celular sin pantalla negra y campo del nombre dentro de su marco
- 2026-12-22: el celular no toca las teclas del PC; menu de muerte y confirmaciones mas grandes
- 2026-12-22: enlace al codigo fuente en la pantalla de carga (GPL v3)
- 2026-12-22: aviso para dejar el juego como acceso directo e iconos propios
- 2026-12-22: sin las tareas automaticas de GitHub del proyecto original
- 2026-12-22: menu de otro jugador al mantener presionado, recuperar el mapa si se pierde el contexto grafico y que un efecto roto no borre a los personajes
- 2026-12-22: iconos de estado bajo el nombre y Cash Shop y ruleta bajo la barra de skills, en celular
- 2026-12-22: los comandos aceptan la mayuscula y el espacio que pone el teclado del celular
- 2026-12-23: controles del celular rehechos
- 2026-12-23: botones con icono y cooldown, pociones y chat plegado en celular
- 2026-12-23: siguiente objetivo, tamano, transparencia y modo zurdo en celular
- 2026-12-23: comentario mas claro en ClampToViewport
- 2026-12-25: los trajes se ven y las capas van detras del personaje

Archivos modificados o nuevos:

- `applications/api/api.html`
- `applications/pwa/index.html`
- `applications/pwa/manifest.webmanifest`
- `applications/pwa/ur-instalar.js`
- `applications/tools/ur-empaquetar.mjs`
- `src/Controls/EntityControl.js`
- `src/Controls/MapControl.js`
- `src/Controls/ProcessCommand.js`
- `src/Controls/TouchTarget.js`
- `src/Core/MemoryManager.js`
- `src/Core/Mobile.js`
- `src/Core/RenderGuard.js`
- `src/Network/PacketStructure.js`
- `src/Renderer/EffectManager.js`
- `src/Renderer/Entity/EntityView.js`
- `src/Renderer/EntityManager.js`
- `src/Renderer/GR2/GR2ModelRenderer.js`
- `src/Renderer/Map/AnimatedModels.js`
- `src/Renderer/Map/Ground.js`
- `src/Renderer/MapRenderer.js`
- `src/Renderer/Renderer.js`
- `src/Renderer/SpriteRenderer.js`
- `src/UI/ClampToViewport.js`
- `src/UI/Common.css`
- `src/UI/Components/BasicInfo/BasicInfoCommon.js`
- `src/UI/Components/BasicInfo/BasicInfoV4/BasicInfoV4.css`
- `src/UI/Components/CashShopIcon/CashShopIcon.css`
- `src/UI/Components/CharCreate/CharCreateCommon.js`
- `src/UI/Components/CharCreate/CharCreatev4/CharCreatev4.css`
- `src/UI/Components/CharSelect/CharSelectCommon.js`
- `src/UI/Components/CharSelect/CharSelectV4/CharSelectV4.css`
- `src/UI/Components/ChatBox/ChatBox.css`
- `src/UI/Components/ChatBox/ChatBox.html`
- `src/UI/Components/ChatBox/ChatBox.js`
- `src/UI/Components/ContextMenu/ContextMenu.css`
- `src/UI/Components/ContextMenu/ContextMenu.js`
- `src/UI/Components/EntitySignboard/EntitySignboard.js`
- `src/UI/Components/MiniMap/MiniMapV2/MiniMapV2.css`
- `src/UI/Components/MobileUI/MobileUI.css`
- `src/UI/Components/MobileUI/MobileUI.html`
- `src/UI/Components/MobileUI/MobileUI.js`
- `src/UI/Components/MobileUI/robrowser_mobileui.txt`
- `src/UI/Components/PvPCount/PvPCount.css`
- `src/UI/Components/PvPTimer/PvPTimer.css`
- `src/UI/Components/QuickSlot/QuickSlot.css`
- `src/UI/Components/Roulette/Roulette.js`
- `src/UI/Components/ShortCut/ShortCut.css`
- `src/UI/Components/ShortCut/ShortCut.js`
- `src/UI/Components/SkillTargetSelection/SkillTargetSelection.js`
- `src/UI/Components/StatusIcons/StatusIcons.css`
- `src/UI/Components/TipBox/TipBox.js`
- `src/UI/Components/WinLogin/WinLoginV2/WinLoginV2.css`
- `src/UI/TouchDrag.js`
- `src/Utils/TouchKeyboard.js`
- `src/Utils/TouchScreen.js`
- `src/Vendors/wasmoon-lua5.1.js`

