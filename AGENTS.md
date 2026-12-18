# Trade Logger: directrices para agentes

App de escritorio para Windows (Electron + React + TypeScript) para registrar operaciones de bolsa por
posiciones y lotes. Estas reglas valen para cualquier asistente de código que trabaje en el repo.

## Idioma
- Todo en español: documentos, mensajes de commit, PRs y textos de la app.

## Versionado (SemVer)
- La versión vive en `package.json`.
- **Patch**: súbelo automáticamente en cada cambio (0.1.0 → 0.1.1), con
  `npm version <x.y.z> --no-git-tag-version`.
- **Minor / Major**: solo cuando el propietario lo pida explícitamente.
- Cada cambio se prueba en la Beta como patch. Si al publicar el propietario dice «publica como
  X.Y.0», se hace un PR que solo cambia la versión (y lo anota en el journal), se fusiona y se publica:
  sale el mismo código que se probó.

## Cambios y publicación
- Cada cambio va en una rama con un pull request hacia `main`. Con la CI en verde, se fusiona.
  Fusionar **no publica** nada.
- **Solo se publica cuando el propietario lo pide.** Entonces se lanza a mano el workflow
  `.github/workflows/release.yml` (workflow_dispatch), que publica la versión que haya en
  `package.json` en ese momento: compila en Windows y sube la etiqueta `vX.Y.Z`,
  el instalador, el `.blockmap` y `latest.yml` a GitHub Releases.
- Las etiquetas las crea el workflow, nunca a mano.
- **Beta:** cada cambio que llega a `main` se compila solo como «Trade Logger Beta» (workflow
  `beta.yml`) y se publica en la prerelease `beta`, que se reemplaza cada vez. El propietario lo
  prueba ahí antes de pedir la publicación. Para probar algo antes de fusionarlo, se lanza
  `beta.yml` a mano sobre la rama del PR. La Beta nunca toca los datos de la app normal.
- Las apps instaladas se actualizan solas desde ahí (electron-updater, instalación silenciosa).

## Documentación viva (`docs/`)
El agente mantiene estos documentos al día, en el mismo PR que el cambio que los afecta.

- **`docs/journal.md`: la historia.** Una entrada fechada por cada decisión o cambio acordado, en
  orden cronológico: qué se hizo, por qué y cómo. Breve y concisa, pero con los detalles técnicos
  que importen (versiones, librerías, formatos, servicios, datos que salen del equipo). Las entradas
  pasadas no se reescriben; si algo cambia, se añade una entrada nueva.
- **`docs/especificacion.md`: la foto actual.** Qué es la app y cómo funciona hoy: conceptos, reglas,
  pantallas, datos, servicios externos, arquitectura y publicación. Se actualiza con cada
  funcionalidad que se fusiona, para que siempre describa la versión actual.
- **`docs/modelo-datos.md`: el modelo de datos.** Qué ficheros guarda la app, dónde, sus campos,
  tipos y reglas. Se actualiza en el mismo PR que cambie cualquier dato guardado.
- **`docs/tareas.md`: lo pendiente.** Tareas comentadas y no hechas, en tres apartados: aprobadas,
  propuestas e ideas para más adelante. Lo que surja en la conversación se anota aquí.

Además, **`CHANGELOG.md`: las novedades para usuarios.** Qué cambia en cada versión publicada, en
lenguaje de usuario y sin detalles técnicos. La app lo muestra en la pestaña Novedades. Cada cambio
visible para el usuario se añade en el mismo PR bajo «Próxima versión»; al publicar, ese apartado
pasa a llamarse con la versión y la fecha (`## X.Y.Z · día de mes de año`).

Flujo de trabajo:
1. **Primero se discute.** Una idea nueva se habla con el propietario hasta estar de acuerdo. Mientras
   se discute no se toca código.
2. **Luego se anota.** Cuando hay acuerdo, se añade a tareas con los detalles acordados (propuesta, o
   idea si es para más adelante).
3. **Solo se implementa cuando el propietario lo indica**, con las tareas y el orden que él elija
   («implementa todas en este orden», «solo la primera»…). Una cada vez, en su propio PR.
4. Al terminarla: sale de tareas, se añade al journal y se refleja en la especificación.

## Seguridad y privacidad (el repo es público)
- Nunca subir datos reales del usuario, PDFs, fotos, JSON de datos ni configuración local (ver `.gitignore`).
- Para pruebas, solo datos inventados.
- Cualquier clave de API (por ejemplo, la de Claude) nunca va en el código ni en el repo: se guarda
  en el Administrador de credenciales de Windows.
- **Ningún dato personal en ningún fichero del repo, documentos incluidos:** ni claves, ni contraseñas,
  ni nombres, correos, rutas con nombre de usuario, cuentas o cualquier dato que identifique al
  propietario o a otra persona. Al propietario se le llama «el propietario». Las capturas y ejemplos
  usan datos inventados.
- Antes de cada commit, revisar el diff buscando datos personales.
