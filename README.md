# Estudio Reels

App para Mac que convierte tus videos, textos y captions en reels listos, y los programa en Instagram, TikTok, YouTube, Facebook y otras redes.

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

1. **Buffer.** Crea una cuenta gratis y agrega tus redes. El plan gratis permite 3 por cuenta de Buffer, y la app admite varias cuentas de Buffer a la vez. Para que Buffer ponga la canción de Instagram, ese Instagram tiene que estar unido a **Facebook** (los pasos están en la app). Si no quieres usar Facebook, elige "Buffer me avisa": te llega un aviso al teléfono y agregas la canción tú.
2. **Clave de Buffer.** Créala con todos los permisos marcados y pégala en la app.
3. **Dónde publica cada cuenta.** Marca las redes normales de cada cuenta de trabajo.
4. **Gemini**, para las ideas. Crea una clave gratis con tu cuenta de Google y pégala.
5. **Whisper**, para los subtítulos. Se usa gratis con una cuenta de Groq.

Tus claves quedan cifradas en tu computadora.

## Varias cuentas

Arriba a la izquierda eliges en qué cuenta trabajas. Cada una tiene sus propios videos, textos, captions, canciones, ideas, descripción para la IA y calendario.

## Usarla

1. **Videos:** súbelos sin texto y marca en verde dónde se puede escribir y en rojo dónde no.
2. **Textos y Captions:** ponles un tema. La app solo combina los del mismo tema.
3. **Canciones:** sube todas las que quieras, elige qué parte suena y ponles temas. Los videos también pueden llevar temas. La app las alterna y combina solo lo que va junto.
4. **Fuentes y fondos:** marca tus favoritos con la estrella.
5. **Crear reels:** elige cuántos quieres y quédate con los que te gusten.
6. **Editar:** en cada reel puedes mover, girar y agrandar los textos, cambiarles la letra y los colores, decidir cuándo aparecen y recortar el video.
7. **Subtítulos:** sube un video donde hablas. Whisper escribe lo que dices y tú corriges el texto y el estilo.
8. **Calendario:** pon fecha y hora, elige en qué redes y cuentas sale cada reel, y pulsa Programar.
9. **Ideas:** pide sugerencias y dile qué te gustó y qué no.

## Actualizar

Pulsa **Actualizar**, abajo en la barra lateral. Si hay una versión nueva, la app la descarga, se cierra y se abre sola. Mac puede pedirte permiso o tu contraseña la primera vez.

## Desarrollo

```
npm install
npm start
npm test
```

Código MIT. Fuentes de Google Fonts con licencia SIL OFL. Incluye FFmpeg (GPL) a través de `ffmpeg-static`.
