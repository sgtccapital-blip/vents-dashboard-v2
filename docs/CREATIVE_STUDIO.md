# Creative Studio — producción audiovisual multiagente

Dashboard → **Content Studio → Creative Studio** (`/creative-studio`). Código en `src/services/creativeStudio/`, composiciones en `studio/src/library/`, herramientas Python aisladas en `studio/tools/` + `studio/.venv-tools/`. Datos en `creative-studio/` junto a `db.json` (fuera de git).

Extiende lo que ya existía, no lo reemplaza: la máquina de contenido (`studio/`: Remotion + ffmpeg + Whisper), la oficina de agentes (AI Office HQ, misiones de BART), el RAG (`knowledge`), los generadores de IA (`contentStudio/generators.js`) y la línea de marca (`brands/<marca>/`).

## Flujo

```
Brief → Research → Creative Direction (CEO aprueba) → Script → Storyboard
      → Asset Production ∥ Motion Graphics ∥ Sound Design → Editing → QA → Approval (CEO) → Rendering → Delivery
```

- Las etapas sin dependencia corren en paralelo. Pedir cambios en una etapa reabre las que dependen de ella.
- **Compuertas:** generar con IA paga exige concepto aprobado + aprobación del gasto (con costo estimado, límite diario `CREATIVE_DAILY_BUDGET_USD`, por defecto US$20, y presupuesto del proyecto). El render final exige concepto aprobado **y** un preview aprobado. Aprobar y publicar es solo del CEO.
- **Preproducción con agentes:** "Lanzar preproducción" crea una misión en AI Office: Creative Director → Scriptwriter → Storyboard Artist → Cinematographer. "Traer entregas" llena concepto, guion, storyboard y shot list del proyecto.

## Módulos

| Archivo | Qué hace |
|---|---|
| `studio.js` | Proyectos, importación no destructiva, análisis, montaje automático, render, versiones, revisión, plantillas, exportación, misiones y gastos |
| `engines.js` | Adaptadores: ffmpeg, Remotion, whisper.cpp, PySceneDetect, OpenTimelineIO, ComfyUI (HTTP), Blender (CLI), HyperFrames (detección) |
| `timeline.js` | Modelo de timeline, sincronía de cortes al pulso, render con ffmpeg, EDL CMX3600, especificación OTIO |
| `library.js` | Biblioteca parametrizable (68 piezas), LUTs `.cube` calculados, SFX sintetizados, filtros de color y VFX |
| `qa.js` | Mediciones técnicas reales + calificación 1–10 en 10 dimensiones con visión |
| `learning.js` | Aprendizaje en el RAG y recuperación al crear/abrir proyectos |
| `queue.js` | Cola persistente con progreso, cancelación y reencolado tras reinicio |
| `agents.js` | Los 15 agentes, sus permisos y criterios |
| `workflow.js` | Etapas, dependencias y compuertas |
| `skillAudit.js` | Auditoría estática de skills de terceros |
| `integrations.js` | Evaluación de los 21 repositorios |

## Agentes

Creative Director, Art Director, Scriptwriter, Storyboard Artist, Cinematographer, AI Video Artist, Motion Graphics Designer, 3D Artist, Video Editor, Colorist, Sound Designer, Caption Specialist, Asset Manager, Quality Control y Render Manager. Viven en AI Office HQ (departamento **Creative Studio**) con el modelo de la oficina, sus herramientas (memoria, marca, archivos, traspasos, preguntas al CEO) y memoria por proyecto y marca en el RAG. Dentro del estudio cada uno solo puede hacer lo de su lista de permisos (ver pestaña **Agentes**); un agente que llama a la API se identifica con el encabezado `x-creative-agent: agent-cs-<rol>`.

## Biblioteca

Cada pieza tiene preview real, parámetros editables, motor, licencia y versión. Las variantes guardadas suben de versión (1.0.0 → 1.1.0).

| Categoría | Motor | Piezas |
|---|---|---|
| Transiciones | ffmpeg `xfade` | 16 (corte, fundidos, barridos, iris, zoom, pixelado…) |
| Tipografía animada | Remotion | mask rise, letter stagger, scale punch, kinetic words, typewriter, blur in |
| Intros / outros | Remotion | logo reveal, title card, end card, CTA swipe |
| Lower thirds | Remotion | bar slide, minimal line, tag pill |
| Subtítulos | Remotion (Whisper) | karaoke, pop word, boxed |
| Logos | Remotion | sting de marca, glitch, ring draw |
| Product reveals / app demos / flyers | Remotion | light sweep, orbit zoom, phone scroll, event flyer |
| VFX | ffmpeg | grano, viñeta, VHS, glow, RGB split, shake, letterbox |
| SFX | ffmpeg (síntesis) | whoosh, riser, impact, click, glitch, sub drop |
| LUTs | `.cube` 33³ propios | teal & orange, bleach bypass, warm film, cool night, mono, neon nights |
| Presets de color | ffmpeg | punchy, faded matte, night boost, skin warm, clean neutral |
| Estilos cinematográficos | combinación | nightlife neon, editorial luxury, documentary raw, high energy party, warm dinner |

Todo es material propio (uso comercial libre). Las piezas de Remotion usan `brand.json` de la cuenta: nada de colores ni fuentes a mano.

## QA

Cada render se califica solo al terminar:

- **Técnica** (medida): resolución, fps, H.264/yuv420p, volumen integrado (objetivo −14 LUFS), true peak, negro, congelados, bitrate.
- **Audio** (medido): volumen, picos, silencios.
- **Ritmo**: duración media de plano y % de cortes en el pulso de la música (si hay música, menos de 40% en el pulso limita el ritmo a 6).
- **Dirección creativa, composición, tipografía, animación, storytelling, calidad visual, consistencia de marca**: modelo con visión (cadena `studio` de `contentStudio/llm.js`) sobre hoja de contacto + 4 fotogramas + BRAND.md. Si no hay modelo disponible quedan **pendientes de revisión humana**; nunca se inventa una nota.
- Pasa con todo ≥ 7 y técnica ≥ 8.

## Aprendizaje (RAG)

Se guarda con la etiqueta `creative-studio` + tipo + `marca:<slug>` + `tipo:<pieza>`: conceptos aprobados, feedback del CEO, errores (render fallido, QA no aprobado), configuraciones de versiones aprobadas, costo y tiempo de cada render y plantillas. Al crear un proyecto se recupera lo relevante (marca + tipo + objetivo) y se muestra en **Memoria**; también entra en la descripción de la misión de preproducción.

## Exportación

`.otio` (OpenTimelineIO, se abre directo en DaVinci Resolve), EDL CMX3600 (Premiere, Avid, Resolve), Reel 1080×1920, feed 4:5, 1:1, YouTube 16:9 con fondo desenfocado, master ProRes 422 HQ, WebM VP9 y GIF.

## Seguridad

- Originales copiados con SHA-256 y en solo lectura; no hay endpoint para borrarlos (los proyectos se archivan). "Verificar originales" recalcula los hashes.
- Importar por ruta solo desde `content-dna/`, el estudio o `CREATIVE_IMPORT_ROOTS`.
- Archivos servidos solo dentro de la carpeta del proyecto.
- `studio.json` con escritura atómica y 20 respaldos rotativos.
- Python en entorno aislado (`uv`, Python 3.12) con versiones fijadas en `studio/tools-requirements.lock.txt`; los scripts corren con `python -I`.
- Pestaña **Seguridad**: auditoría estática de skills de terceros (`library/repos`, `.claude/skills`, `creative-studio/vendor`).
- Las claves de API siguen solo en `.env`; el estudio no las expone ni las registra.

## Evaluación de los 21 repositorios

| Decisión | Repos |
|---|---|
| **Integrado** | Remotion (motor de motion, ya en producción), PySceneDetect (planos), OpenTimelineIO (intercambio con editores) |
| **Adaptador listo** | ComfyUI (por HTTP a otra máquina con `COMFYUI_URL`; GPL-3 sin enlazar código) |
| **Diferido** | HyperFrames + GSAP (Fase 3), three.js vía `@remotion/three` (Fase 3), Blender MCP (falta Blender y disco), resolve-cut (falta Resolve Studio; mientras, OTIO), WhisperX (PyTorch no cabe; whisper.cpp ya da tiempos por palabra) |
| **Referencia** | Remotion plugin (instalar como plugin de Claude Code), OpenMontage (**AGPL**: no mezclar código), MakeMyClip, ffmpeg-skill, video-use, Motion-graphics-skill, awesome-motion-design, motion-tools-and-skills, video-production-skills |
| **Descartado** | SmashCut (3★, sin madurez), Motion Canvas (solapa con Remotion, mantenimiento bajo) |

Licencias que requieren atención: **Remotion** exige licencia de empresa con más de 3 empleados; **OpenMontage** es AGPL; **Motion-graphics-skill**, **video-production-skills** y el plugin de Remotion no declaran licencia (solo lectura). Detalle completo en la pestaña **Motores** o en `integrations.js`.

## Fases

1. **Hecho — núcleo:** módulo, 15 agentes, flujo con compuertas, biblioteca con previews, cola, render de timeline, QA, RAG, exportación, auditoría de skills, entorno Python aislado (PySceneDetect + OTIO).
2. **Siguiente — operación:** que los agentes del estudio llamen a la API (`x-creative-agent`) desde la oficina como herramienta; subtítulos de Whisper como overlay automático; shot list → generación con IA por plano; previews de piezas con la marca de cada proyecto.
3. **Motores extra (cuando haya disco):** HyperFrames + GSAP en `studio/` con versión exacta, `@remotion/three` para logos y productos 3D, Blender por CLI, ComfyUI en un equipo con GPU, WhisperX si hace falta diarización.
4. **Entrega:** publicación vía el agente de difusión siempre con aprobación del CEO.

## Requisito de la máquina: iCloud

`~/Documents` está en iCloud Drive con "Optimizar almacenamiento". Con poco disco, macOS desaloja archivos (incluido `node_modules`) y Remotion, Vite, ESLint y las pruebas se bloquean leyéndolos.

Solución aplicada: las dependencias se instalaron con `npm ci` (mismas versiones del lockfile) **fuera de iCloud** y se enlazaron:

- `node_modules` → `~/.arrive/dashboard-deps/node_modules`
- `studio/node_modules` → `~/.arrive/studio-deps/node_modules`

Las copias anteriores quedaron al lado como `node_modules.icloud/` (ignoradas por git; se pueden borrar cuando se confirme que todo funciona). Si cambia un `package-lock.json`, repetir: copiar `package.json` + `package-lock.json` a la carpeta de `~/.arrive/…` y correr `npm ci` ahí. Lo ideal sigue siendo liberar espacio o mover el proyecto fuera de iCloud (por ejemplo a `~/Developer/`).

## Variables (`.env`)

| Variable | Para qué |
|---|---|
| `CREATIVE_STUDIO_DIR` | Carpeta de datos (por defecto `creative-studio/` junto a `db.json`) |
| `CREATIVE_DAILY_BUDGET_USD` | Límite diario de gasto en IA (20) |
| `CREATIVE_RENDER_CONCURRENCY` | Trabajos simultáneos en la cola (1) |
| `CREATIVE_IMPORT_ROOTS` | Carpetas extra desde donde se puede importar por ruta |
| `CREATIVE_MAX_UPLOAD_MB` | Tamaño máximo de subida (4096) |
| `COMFYUI_URL` | ComfyUI remoto (opcional) |
| `BLENDER_BIN` | Ruta a Blender (opcional) |
