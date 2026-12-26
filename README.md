# Estudio Reels

App para Mac que convierte tus videos, textos y captions en reels listos, y los programa en Instagram.

## Instalar

1. Mira qué Mac tienes: menú Apple, "Acerca de esta Mac".
2. Entra a [Descargas](https://github.com/luisToCruz01/estudio-reels/releases/latest) y baja el archivo correcto:
   1. `Estudio-Reels-arm64.dmg` si dice **Chip Apple** (M1, M2, M3 o más nuevo).
   2. `Estudio-Reels-x64.dmg` si dice **Procesador Intel**.
3. Abre el archivo y arrastra Estudio Reels a Aplicaciones.
4. Ábrela. La primera vez Mac mostrará un aviso, porque la app no está registrada con Apple. Pulsa "OK" o "Listo".
5. Ve a Ajustes del Sistema, Privacidad y seguridad, baja hasta el final y pulsa **Abrir igualmente**. Solo se hace una vez.

## Conectar tus cuentas

Todo se hace en la sección **Cuentas** de la app.

1. **Buffer.** Crea una cuenta gratis y agrega tu Instagram profesional. Al conectarlo elige la opción de **Facebook**: es la que permite usar canciones de Instagram.
2. **Clave de Buffer.** Créala con todos los permisos marcados y pégala en la app.
3. **Tu canción.** Búscala por nombre y elige la que dice "Canción oficial". Para decidir qué parte suena, sube también el archivo de la canción y elige el fragmento: se oye el tuyo y la de Instagram queda sin volumen, solo para el enlace.
4. **Gemini.** Crea una clave gratis con tu cuenta de Google y pégala.

Tus claves quedan cifradas en tu computadora.

## Usarla

1. **Videos:** súbelos sin texto y marca en verde dónde se puede escribir y en rojo dónde no.
2. **Textos y Captions:** ponles un tema. La app solo combina los del mismo tema.
3. **Fuentes y fondos:** marca tus favoritos con la estrella.
4. **Crear reels:** elige cuántos quieres y quédate con los que te gusten.
5. **Editar:** en cada reel puedes mover, girar y agrandar los textos, cambiarles la letra y los colores, decidir cuándo aparecen y recortar el video.
6. **Calendario:** pon fecha y hora, y pulsa Programar.
7. **Ideas:** pide sugerencias y dile qué te gustó y qué no.

## Actualizar

Pulsa **Actualizar**, abajo en la barra lateral. Si hay una versión nueva, la app la descarga, se cierra y se abre sola. Mac puede pedirte permiso o tu contraseña la primera vez.

## Desarrollo

```
npm install
npm start
npm test
```

Código MIT. Fuentes de Google Fonts con licencia SIL OFL. Incluye FFmpeg (GPL) a través de `ffmpeg-static`.
