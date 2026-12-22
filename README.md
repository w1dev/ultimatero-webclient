# Cliente web de UltimateRO

Código fuente de la versión para celular de UltimateRO, un servidor privado de Ragnarok Online sin fines oficiales.

Es una versión **modificada** de [roBrowserLegacy](https://github.com/MrAntares/roBrowserLegacy), software libre de Vincent
Thibault (roBrowser), MrAntares y colaboradores. Todo el mérito del cliente original es de ellos.

Nuestras modificaciones son de diciembre de 2026. La lista con fechas, archivos y la versión de partida está en
[CAMBIOS.md](CAMBIOS.md), y en el código van marcadas con `UltimateRO:`. Este proyecto no está afiliado a los autores
originales: los problemas de esta versión no se reportan a ellos.

## Qué incluye

- `cliente/`: el código completo de lo que descarga el navegador al jugar.
- `cliente/textos/`: los textos en español de los controles táctiles.

No incluye archivos del juego (GRF, sprites, mapas, música), que no son nuestros ni son software libre, ni nada de la
configuración de nuestro servidor.

## Cómo construirlo

Necesita [Node.js](https://nodejs.org) 22.12 o posterior.

```sh
cd cliente
npm ci
node applications/tools/ur-empaquetar.mjs     # deja la página lista en cliente/dist/Web
```

La configuración está en `cliente/applications/pwa/Config.local.js`: cambia ahí el nombre, la versión y la dirección de tu
servidor. Para jugar hacen falta además los archivos de tu propio cliente de Ragnarok y un servidor que los entregue; la
documentación de roBrowserLegacy explica las opciones.

## Licencia

[GNU GPL v3](LICENSE), la misma del proyecto original. Se entrega sin garantía.
