# Intercambio de Navidad

Página para revelar las asignaciones de un intercambio familiar. Cada invitación abre un regalo animado y muestra un resultado fijo. El sorteo asigna a cada participante una persona distinta y evita las autoasignaciones.

## Abrir la página

Abre `docs/index.html` en un navegador compatible con Web Crypto o sirve la carpeta `docs` mediante HTTPS. Para usar GitHub Pages, publica esa carpeta desde la rama principal.

## Organizar el intercambio

1. Guarda los nombres, uno por línea, en `privado/participantes.txt`.
2. Genera el sorteo una sola vez con `node tools/sorteo.mjs generar`.
3. Tras publicar la página, ejecuta `node tools/sorteo.mjs invitar https://tu-enlace-publico/`.
4. Envía a cada participante su mensaje de `privado/invitaciones.txt` por separado. También puedes publicar el enlace común en el grupo y enviar cada código por privado.

Guarda la carpeta `privado` en tu equipo. La página usa los sobres cifrados de `docs/sorteo.js` y cada código permite abrir su propio sobre.
