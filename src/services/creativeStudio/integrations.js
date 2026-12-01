// Evaluación de los repositorios candidatos para el Creative Studio (auditoría del 2026-11-26).
// Es la fuente de verdad de qué se integró, cómo y por qué; el dashboard la muestra en Motores.
//
// decision:
//   integrated — en uso por un adaptador del estudio (probado con renders reales)
//   adapter    — adaptador escrito; se activa solo cuando el motor está disponible en la máquina
//   reference  — se usa como referencia de técnica o se instala como skill tras auditarla; no se ejecuta su código
//   deferred   — útil, pero no cabe hoy (disco, hardware, licencia o madurez); queda el plan para activarlo
//   rejected   — no se integra

export const REPO_EVALUATIONS = [
    {
        id: 'remotion-dev/remotion', name: 'Remotion', category: 'motor-motion', decision: 'integrated', adapter: 'remotion',
        license: 'Remotion License (propia)', commercial: 'condicionada',
        commercialNote: 'Gratis para personas y empresas de hasta 3 empleados; con más se necesita licencia de empresa (remotion.pro). Verificar el tamaño de ARRIVE antes de facturar trabajos hechos con Remotion.',
        security: 'Paquetes oficiales de npm, versión fijada (4.0.533) en studio/package-lock.json.',
        maintenance: 'Muy activo (75k★, commits diarios).', dependencies: 'Node 22, Chrome headless (lo baja @remotion/renderer).',
        compatibility: 'Ya instalado en studio/ y en producción para BriefReel, historias y stings.',
        reason: 'Motor principal de motion graphics, tipografía animada, lower thirds, intros/outros y overlays con alfa.',
    },
    {
        id: 'remotion-dev/claude-code-plugin', name: 'Remotion skills para Claude Code', category: 'skills', decision: 'reference',
        license: 'Sin licencia declarada', commercial: 'no-redistribuir',
        commercialNote: 'Plugin oficial de Remotion; sin LICENSE en el repo. Se instala como plugin de Claude Code (no se copia su código al proyecto).',
        security: 'Solo documentación de API (SKILL.md); auditar con /api/creative/skills/audit antes de instalar.',
        maintenance: 'Activo, mantenido por Remotion.', dependencies: 'Ninguna.',
        compatibility: 'Compatible: el skill content-machine ya lo referencia (remotion-best-practices).',
        reason: 'Referencia de API para que Claude Code escriba composiciones correctas.',
    },
    {
        id: 'heygen-com/hyperframes', name: 'HyperFrames', category: 'motor-motion', decision: 'deferred', adapter: 'hyperframes',
        license: 'Apache-2.0', commercial: 'si',
        commercialNote: 'Apache-2.0: uso comercial libre con atribución.',
        security: 'Paquete npm "hyperframes" (0.9.x, pre-1.0). Fijar versión exacta; correr en studio/ aislado.',
        maintenance: 'Muy activo (90k★) pero API todavía pre-1.0.', dependencies: 'Node + Chrome headless; composiciones HTML + GSAP.',
        compatibility: 'Funciona en Mac. Duplica gran parte de lo que ya hace Remotion.',
        reason: 'Segundo motor para piezas HTML/GSAP. Se activa en la Fase 3 cuando una plantilla lo necesite; mientras tanto el adaptador informa que no está instalado.',
    },
    {
        id: 'OpenMontageInc/OpenMontage', name: 'OpenMontage', category: 'pipeline-agentes', decision: 'reference',
        license: 'AGPL-3.0', commercial: 'riesgo',
        commercialNote: 'AGPL: si se integra en el dashboard (servicio en red) obliga a publicar el código del dashboard. No se mezcla su código.',
        security: 'Pipeline Python grande con muchas llamadas a APIs pagas.',
        maintenance: 'Activo (83k★).', dependencies: 'Python, múltiples proveedores de IA.',
        compatibility: 'Solapa con la oficina de agentes existente.',
        reason: 'Se toma como referencia de diseño (pipelines por etapa); el estudio implementa su propio flujo sobre la oficina de agentes.',
    },
    {
        id: 'ahujasid/mcp-for-blender', name: 'Blender MCP', category: '3d', decision: 'deferred', adapter: 'blender',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT. Blender es GPL pero sus renders no quedan afectados.',
        security: 'El addon ejecuta Python arbitrario dentro de Blender: usar solo con la herramienta de código desactivada o en un usuario aparte.',
        maintenance: 'Activo (35k★).', dependencies: 'Blender 4.x (~1 GB) + uv.',
        compatibility: 'Blender no está instalado y el disco tiene ~4 GB libres.',
        reason: 'El artista 3D lo usará cuando haya espacio: el adaptador detecta Blender y lanza renders por línea de comandos (blender -b).',
    },
    {
        id: 'MakeMyClip/editor', name: 'MakeMyClip editor', category: 'editor', decision: 'reference',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.',
        security: 'Proyecto chico (44★), revisar antes de ejecutar.', maintenance: 'Reciente, poco probado.',
        dependencies: 'Node, ffmpeg.', compatibility: 'Compatible, pero su recorte de silencios ya lo hace ffmpeg silencedetect en el estudio.',
        reason: 'Su técnica de quitar silencios y repeticiones se implementó con ffmpeg en el analizador.',
    },
    {
        id: 'Developh/resolve-cut', name: 'resolve-cut', category: 'nle', decision: 'deferred', adapter: 'resolve',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT; requiere DaVinci Resolve Studio (pago).',
        security: 'Muy nuevo (6★).', maintenance: 'Experimental.', dependencies: 'DaVinci Resolve Studio + su API de scripting.',
        compatibility: 'Resolve no está instalado. El estudio exporta OpenTimelineIO, que Resolve importa directo.',
        reason: 'Puente a Resolve vía OTIO ya disponible; el control directo espera a que se instale Resolve Studio.',
    },
    {
        id: 'legostin/smashcut', name: 'SmashCut', category: 'pipeline-agentes', decision: 'rejected',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.',
        security: 'Proyecto de 3★ sin historial.', maintenance: 'Experimental.', dependencies: 'Node, Claude Code/Codex.',
        compatibility: 'Duplica el estudio que se está construyendo.', reason: 'Sin madurez suficiente y sin capacidades nuevas.',
    },
    {
        id: 'kajisho5/ffmpeg-skill', name: 'ffmpeg-skill', category: 'skills', decision: 'reference',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.',
        security: '42 herramientas Python que ejecutan ffmpeg; auditar antes de instalar como skill.',
        maintenance: 'Activo (11k★).', dependencies: 'Python, ffmpeg.',
        compatibility: 'El estudio ya tiene video-recipes y un adaptador ffmpeg propio.',
        reason: 'Referencia de recetas; se puede instalar como skill de Claude Code tras la auditoría.',
    },
    {
        id: 'browser-use/video-use', name: 'video-use', category: 'skills', decision: 'reference',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.',
        security: 'Skill + helpers Python; auditar antes de instalar.', maintenance: 'Activo (31k★).',
        dependencies: 'Python, ffmpeg.', compatibility: 'Compatible.',
        reason: 'Patrón de edición guiada por transcripción; el estudio lo cubre con Whisper + timeline.',
    },
    {
        id: 'mattypark/Motion-graphics-skill', name: 'Motion-graphics-skill', category: 'skills', decision: 'reference',
        license: 'Sin licencia declarada', commercial: 'no-redistribuir', commercialNote: 'Sin LICENSE: todos los derechos reservados; no copiar código.',
        security: 'Solo leer.', maintenance: 'Poco activo.', dependencies: '—', compatibility: '—',
        reason: 'Lectura de técnicas de planificación de motion; nada se copia.',
    },
    {
        id: 'frankxai/awesome-motion-design-agent-skills', name: 'awesome-motion-design-agent-skills', category: 'skills', decision: 'reference',
        license: 'CC0-1.0', commercial: 'si', commercialNote: 'Dominio público.',
        security: 'Índice curado; cada skill enlazada tiene su propia licencia.', maintenance: 'Activo.', dependencies: '—', compatibility: '—',
        reason: 'Catálogo para descubrir skills de GSAP, Lottie y Rive.',
    },
    {
        id: 'VisualxIntelligence/motion-tools-and-skills', name: 'motion-tools-and-skills', category: 'skills', decision: 'reference',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.', security: 'Auditar antes de instalar.', maintenance: 'Reciente (22★).',
        dependencies: 'Node.', compatibility: 'Compatible.', reason: 'Guías de launch films y explainers para el Motion Graphics Designer.',
    },
    {
        id: 'Jakeschincariol/video-production-skills', name: 'video-production-skills', category: 'skills', decision: 'reference',
        license: 'Sin licencia declarada', commercial: 'no-redistribuir', commercialNote: 'Sin LICENSE; no copiar.',
        security: 'Solo leer.', maintenance: 'Sin cambios desde 2026-09.', dependencies: 'HyperFrames.', compatibility: '—',
        reason: 'Referencia de cómo dividir un brief en skills; el estudio tiene sus propios 15 agentes.',
    },
    {
        id: 'motion-canvas/motion-canvas', name: 'Motion Canvas', category: 'motor-motion', decision: 'rejected',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.', security: 'OK.', maintenance: 'Bajo: último commit 2026-07.',
        dependencies: 'Vite, Node.', compatibility: 'Compatible, pero solapa con Remotion y su render es más lento de automatizar.',
        reason: 'Un tercer motor 2D no suma capacidades; Remotion cubre lo mismo y ya está en producción.',
    },
    {
        id: 'mrdoob/three.js', name: 'three.js', category: '3d', decision: 'deferred', adapter: 'remotion',
        license: 'MIT', commercial: 'si', commercialNote: 'MIT.', security: 'OK, paquete npm oficial.',
        maintenance: 'Muy activo.', dependencies: '@remotion/three + three (~30 MB).',
        compatibility: 'Funciona dentro de Remotion con @remotion/three.',
        reason: 'Fase 3: logo 3D y product reveals 3D dentro de Remotion, sin Blender.',
    },
    {
        id: 'greensock/GSAP', name: 'GSAP', category: 'animacion', decision: 'deferred', adapter: 'hyperframes',
        license: 'GreenSock Standard License', commercial: 'si',
        commercialNote: 'Gratis también para uso comercial desde 2025; prohíbe usarlo para construir una herramienta visual que compita con Webflow.',
        security: 'Paquete npm oficial.', maintenance: 'Activo.', dependencies: '—',
        compatibility: 'Es el motor de animación de HyperFrames; en Remotion se anima con interpolate/spring.',
        reason: 'Llega junto con el adaptador de HyperFrames.',
    },
    {
        id: 'm-bain/whisperX', name: 'WhisperX', category: 'audio', decision: 'deferred', adapter: 'whisper',
        license: 'BSD-2-Clause', commercial: 'si', commercialNote: 'BSD-2; el modelo de diarización de pyannote requiere aceptar sus términos en Hugging Face.',
        security: 'PyTorch + modelos de Hugging Face.', maintenance: 'Activo.', dependencies: 'PyTorch (~2 GB) + modelos.',
        compatibility: 'No cabe en el disco actual. whisper.cpp ya da timestamps por palabra en el M4 con Metal.',
        reason: 'Se queda whisper.cpp (instalado, probado). WhisperX entra solo si se necesita diarización (quién habla).',
    },
    {
        id: 'Breakthrough/PySceneDetect', name: 'PySceneDetect', category: 'analisis', decision: 'integrated', adapter: 'scenedetect',
        license: 'BSD-3-Clause', commercial: 'si', commercialNote: 'BSD-3.', security: 'PyPI oficial, versión fijada en studio/tools-requirements.lock.txt.',
        maintenance: 'Activo.', dependencies: 'OpenCV headless (~60 MB) en studio/.venv-tools.',
        compatibility: 'Instalado en un entorno aislado (uv, Python 3.12).',
        reason: 'Detección de planos precisa (ContentDetector) para analizar referencias y material raw; si falta, el estudio cae a ffmpeg.',
    },
    {
        id: 'AcademySoftwareFoundation/OpenTimelineIO', name: 'OpenTimelineIO', category: 'intercambio', decision: 'integrated', adapter: 'otio',
        license: 'Apache-2.0', commercial: 'si', commercialNote: 'Apache-2.0.', security: 'PyPI oficial (ASWF), versión fijada.',
        maintenance: 'Activo.', dependencies: 'opentimelineio en studio/.venv-tools.',
        compatibility: 'Resolve importa .otio directo; Premiere y Final Cut vía EDL CMX3600 que también se exporta.',
        reason: 'Exportar el timeline del estudio a los editores del Mac (Premiere, Final Cut, Resolve) para terminar a mano.',
    },
    {
        id: 'Comfy-Org/ComfyUI', name: 'ComfyUI', category: 'ia-generativa', decision: 'adapter', adapter: 'comfyui',
        license: 'GPL-3.0', commercial: 'si', commercialNote: 'GPL-3: se usa como servicio aparte por HTTP (no se enlaza su código), así que no contagia la licencia. Cada modelo tiene su propia licencia.',
        security: 'Los nodos custom ejecutan código arbitrario: solo nodos auditados.', maintenance: 'Muy activo.',
        dependencies: 'PyTorch + modelos (5–20 GB cada uno).',
        compatibility: 'No cabe en este disco; el adaptador habla con un ComfyUI en otra máquina (COMFYUI_URL).',
        reason: 'Generación local de imágenes y video sin costo por uso cuando haya un equipo con GPU/espacio.',
    },
];

export function evaluationSummary() {
    const by = {};
    for (const r of REPO_EVALUATIONS) by[r.decision] = (by[r.decision] || 0) + 1;
    return by;
}
