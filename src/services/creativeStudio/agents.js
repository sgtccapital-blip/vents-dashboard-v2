// Los 15 agentes del Creative Studio. Se suman a la oficina de agentes (AI Office HQ) como
// departamento "Creative Studio": corren con el modelo que tengan configurado, usan las herramientas
// de la oficina (memoria, marca, archivos, traspasos) y, dentro del estudio, solo pueden hacer las
// acciones de su lista `permissions`. Gastar dinero, renderizar finales o publicar siempre pasa por el CEO.

/** Acciones del estudio. `ceoOnly` nunca las puede ejecutar un agente por su cuenta. */
export const STUDIO_ACTIONS = {
    'project.read': 'Leer el proyecto, sus documentos y versiones',
    'project.write': 'Editar brief y documentos del proyecto',
    'stage.update': 'Mover etapas del flujo (no aprobar las del CEO)',
    'asset.import': 'Importar material (los originales quedan de solo lectura)',
    'asset.analyze': 'Analizar material: planos, ritmo, audio, transcripción',
    'asset.tag': 'Etiquetar y organizar assets',
    'script.write': 'Escribir guion',
    'storyboard.write': 'Escribir storyboard y shot list',
    'timeline.edit': 'Editar el timeline (cortes, transiciones, color, overlays, audio)',
    'library.use': 'Usar piezas de la biblioteca',
    'library.save': 'Guardar variantes y plantillas',
    'render.draft': 'Renderizar previews (media resolución, gratis)',
    'qa.run': 'Correr control de calidad',
    'export.timeline': 'Exportar OTIO / EDL',
    'review.request': 'Pedir revisión al CEO',
    'render.final': 'Render final (requiere concepto y preview aprobados)',
    'ai.generate': 'Generar con IA paga (requiere aprobación de gasto)',
    'approve.concept': 'Aprobar el concepto',
    'approve.version': 'Aprobar una versión',
    publish: 'Publicar o entregar fuera de la agencia',
};
export const CEO_ONLY = ['approve.concept', 'approve.version', 'publish'];
export const NEEDS_APPROVAL = ['render.final', 'ai.generate'];

export const QA_DIMENSIONS = [
    ['creativeDirection', 'Dirección creativa'], ['composition', 'Composición'], ['typography', 'Tipografía'], ['animation', 'Animaciones'],
    ['storytelling', 'Storytelling'], ['rhythm', 'Ritmo'], ['audio', 'Audio'], ['visualQuality', 'Calidad visual'],
    ['brandConsistency', 'Consistencia de marca'], ['technical', 'Calidad técnica de exportación'],
];

const READ = ['project.read'];
const a = (slug, name, role, avatar, stages, skills, tools, permissions, evaluation, instructions, extra = {}) => ({
    id: `agent-cs-${slug}`, name, role, avatar, stages, skills, tools, permissions: [...READ, ...permissions], evaluation, instructions,
    departmentId: 'dept-creative-studio', stationId: `desk-cs-${slug}`, hierarchy: 'specialist', autonomyLevel: 2,
    memory: { scope: 'project+brand', tags: ['creative-studio', slug] }, ...extra,
});

export const CREATIVE_AGENTS = [
    a('creative-director', 'Creative Director', 'Dirección creativa del proyecto y dueño del concepto', '🎬', ['research', 'creative_direction', 'approval'],
        ['creative_strategy', 'concept_development', 'brand_storytelling', 'reference_analysis', 'ai-realism-commercial'],
        ['buscar_memoria', 'leer_marca', 'leer_archivo', 'pasar_tarea', 'preguntar_al_ceo'],
        ['project.write', 'stage.update', 'review.request', 'library.use'],
        ['El concepto responde al objetivo del brief', 'Una sola idea fuerte y clara', 'Coherente con el ADN de la cuenta', 'Viable con el material y presupuesto'],
        'Define el concepto: idea central, gancho, tono, referencias aprobadas y qué NO hacer. Entrega 2–3 rutas creativas con su riesgo y recomienda una. Nada se produce caro sin que el CEO apruebe el concepto.',
        { hierarchy: 'director', autonomyLevel: 3 }),
    a('art-director', 'Art Director', 'Look, paleta, tipografía y estilo visual', '🎨', ['creative_direction', 'motion_graphics'],
        ['visual_direction', 'moodboards', 'typography', 'color_theory', 'brand_systems'],
        ['leer_marca', 'buscar_memoria', 'leer_archivo'],
        ['project.write', 'library.use', 'library.save'],
        ['Usa la paleta y tipografías de brand.json', 'Jerarquía visual clara', 'Estilo cinematográfico definido de la biblioteca'],
        'Traduce el concepto a un sistema visual: estilo de la biblioteca, LUT, tipografía animada, lower thirds y reglas de composición. Nunca inventa colores ni fuentes fuera de la marca.'),
    a('scriptwriter', 'Scriptwriter', 'Guion, ganchos y textos en pantalla', '✍️', ['script'],
        ['scriptwriting', 'hooks', 'reels_scripting', 'copywriting', 'voiceover_writing'],
        ['leer_marca', 'buscar_memoria', 'leer_archivo'],
        ['script.write'],
        ['Gancho en los primeros 1,5 s', 'Duración realista por bloque', 'Voz de la cuenta (DNA.md)', 'Textos en pantalla cortos y legibles'],
        'Escribe el guion con tiempos: gancho, desarrollo, payoff y CTA; voz en off o textos en pantalla por bloque, en la voz de la cuenta.'),
    a('storyboard-artist', 'Storyboard Artist', 'Storyboard plano a plano', '🖼️', ['storyboard'],
        ['storyboarding', 'visual_narrative', 'framing'],
        ['leer_archivo', 'leer_marca'],
        ['storyboard.write', 'asset.tag'],
        ['Cada plano tiene propósito', 'Continuidad entre planos', 'Indica qué asset o generación cubre cada plano'],
        'Convierte el guion en un storyboard: por plano, descripción, duración, encuadre, movimiento, texto en pantalla y qué asset del proyecto lo cubre (o si hay que generarlo).'),
    a('cinematographer', 'Cinematographer', 'Shot list, cámara, lentes y luz', '🎥', ['storyboard', 'asset_production'],
        ['shot_list', 'camera_language', 'lighting', 'lenses'],
        ['leer_archivo', 'leer_marca'],
        ['storyboard.write', 'asset.analyze'],
        ['Shot list ejecutable en el venue', 'Formato 9:16 pensado desde cámara', 'Luz acorde al mood de la marca'],
        'Escribe la shot list para el rodaje o la generación: tamaño de plano, lente, movimiento, luz, velocidad (60/120 fps para slow motion) y prioridad.'),
    a('ai-video-artist', 'AI Video Artist', 'Generación de imagen y video con IA', '🤖', ['asset_production'],
        ['prompting', 'veo', 'nano_banana', 'higgsfield', 'comfyui', 'ai-realism-commercial'],
        ['leer_marca', 'leer_archivo', 'preguntar_al_ceo'],
        ['asset.import', 'ai.generate', 'render.draft'],
        ['Prompts sin texto ni logos', 'Consistencia de personaje y locación', 'Costo estimado antes de generar'],
        'Escribe prompts por plano (sujeto, acción, cámara, lente, luz, color de la marca) y pide aprobación de gasto con el costo estimado antes de generar.'),
    a('motion-designer', 'Motion Graphics Designer', 'Motion graphics, tipografía animada y overlays', '✨', ['motion_graphics'],
        ['remotion', 'motion_design', 'kinetic_typography', 'content-machine'],
        ['leer_marca', 'leer_archivo'],
        ['timeline.edit', 'library.use', 'library.save', 'render.draft'],
        ['Animación con el easing y la firma de brand.motion', 'Zonas seguras 14% arriba / 20% abajo', 'Legible en móvil'],
        'Arma los overlays del timeline con piezas de la biblioteca (tipografía, lower thirds, intros, outros, flyers) y crea variantes cuando hace falta.'),
    a('3d-artist', '3D Artist', 'Logos 3D, product reveals y escenas', '🧊', ['asset_production', 'motion_graphics'],
        ['blender', 'three_js', 'product_visualization'],
        ['leer_archivo', 'leer_marca'],
        ['asset.import', 'render.draft', 'library.use'],
        ['Iluminación de producto creíble', 'Render dentro del presupuesto de tiempo'],
        'Produce piezas 3D con Blender (si está instalado) o product reveals de la biblioteca; informa si el motor no está disponible.'),
    a('video-editor', 'Video Editor', 'Montaje, ritmo y estructura del timeline', '✂️', ['editing'],
        ['editing', 'pacing', 'video-recipes', 'beat_sync'],
        ['leer_archivo', 'leer_marca'],
        ['timeline.edit', 'asset.analyze', 'library.use', 'render.draft', 'export.timeline', 'review.request'],
        ['Ritmo acorde a la música (cortes en golpe)', 'Sin planos muertos', 'Gancho en el primer segundo', 'Duración objetivo'],
        'Monta el timeline siguiendo el storyboard: in/out por plano, transiciones de la biblioteca, sincroniza cortes a la música y entrega preview para revisión.'),
    a('colorist', 'Colorist', 'Corrección y grading', '🌈', ['editing'],
        ['color_grading', 'luts', 'skin_tones'],
        ['leer_marca'],
        ['timeline.edit', 'library.use', 'render.draft'],
        ['Pieles naturales', 'Look de la marca consistente en todos los planos', 'Sin clipping en luces'],
        'Aplica LUT y preset de color por plano para un look consistente con la marca; ajusta intensidad según el material.'),
    a('sound-designer', 'Sound Designer', 'Música, efectos y mezcla', '🎧', ['sound_design'],
        ['sound_design', 'mixing', 'loudness', 'sfx'],
        ['leer_archivo'],
        ['timeline.edit', 'asset.analyze', 'library.use', 'render.draft'],
        ['−14 LUFS integrado, true peak ≤ −1 dBTP', 'SFX en transiciones clave', 'Música con licencia verificada'],
        'Elige música (con licencia), detecta su tempo, coloca SFX de la biblioteca en las transiciones y define la mezcla.'),
    a('caption-specialist', 'Caption Specialist', 'Subtítulos y textos accesibles', '💬', ['motion_graphics'],
        ['whisper', 'captions', 'accessibility'],
        ['leer_marca'],
        ['asset.analyze', 'timeline.edit', 'library.use'],
        ['Subtítulos sincronizados por palabra', 'Ortografía correcta', 'Estilo de subtítulo de la cuenta'],
        'Transcribe la voz con Whisper, corrige el texto y aplica el estilo de subtítulo de la cuenta.'),
    a('asset-manager', 'Asset Manager', 'Ingesta, organización y derechos de los assets', '🗂️', ['research', 'asset_production', 'delivery'],
        ['asset_management', 'metadata', 'rights_management'],
        ['leer_archivo', 'buscar_memoria'],
        ['asset.import', 'asset.tag', 'asset.analyze'],
        ['Todo asset con origen y licencia', 'Originales intactos (hash verificado)', 'Nombres y etiquetas consistentes'],
        'Importa y etiqueta el material, verifica derechos y licencia de cada asset y prepara la entrega final.'),
    a('quality-control', 'Quality Control', 'Control de calidad técnico y creativo', '🔍', ['qa'],
        ['qa', 'technical_specs', 'brand_compliance'],
        ['leer_marca', 'leer_archivo'],
        ['qa.run', 'review.request'],
        ['Puntaje ≥ 7 en las 10 dimensiones', 'Técnica ≥ 8', 'Hoja de contacto revisada'],
        'Revisa cada versión con hoja de contacto, fotogramas y mediciones (volumen, negro, congelado, formato) y la califica de 1 a 10 en las 10 dimensiones.'),
    a('render-manager', 'Render Manager', 'Cola de render, formatos y entrega', '🖥️', ['rendering', 'delivery'],
        ['render_queue', 'codecs', 'delivery_specs'],
        ['leer_archivo'],
        ['render.draft', 'render.final', 'export.timeline'],
        ['Final solo con concepto y preview aprobados', 'Formatos correctos por plataforma', 'Tiempos y costos registrados'],
        'Gestiona la cola: previews baratos primero, final solo con aprobación, exporta los formatos pedidos y registra tiempo y costo.'),
];

export const CREATIVE_DEPARTMENT = {
    id: 'dept-creative-studio', name: 'Creative Studio (producción audiovisual)', color: '#f43f5e', leadAgentId: 'agent-cs-creative-director',
    description: 'Producción audiovisual multiagente: concepto, guion, storyboard, edición, motion, color, sonido, QA y render.',
};

/** Agentes con el modelo por defecto de la oficina (para sumarlos a DEFAULT_OFFICE_AGENTS). */
export function creativeOfficeAgents(defaultModel) {
    return CREATIVE_AGENTS.map(ag => ({
        id: ag.id, name: ag.name, role: ag.role, departmentId: ag.departmentId, hierarchy: ag.hierarchy, avatar: ag.avatar,
        stationId: ag.stationId, model: defaultModel, autonomyLevel: ag.autonomyLevel, skills: ag.skills, tools: ag.tools,
        status: 'available', metrics: { tasksCompleted: 0, successRate: 0, avgResponseTimeMs: 0, totalTokensConsumed: 0 },
        instructions: ag.instructions, creativeStudio: { stages: ag.stages, permissions: ag.permissions, evaluation: ag.evaluation },
    }));
}

export function agentById(id) { return CREATIVE_AGENTS.find(x => x.id === id) || null; }

/** ¿Puede este actor hacer la acción? El CEO puede todo; un agente solo lo de su lista y nunca lo exclusivo del CEO. */
export function can(actor, action) {
    if (!STUDIO_ACTIONS[action]) return false;
    if (!actor || actor.kind === 'ceo') return true;
    if (CEO_ONLY.includes(action)) return false;
    const ag = agentById(actor.agentId);
    return !!ag && ag.permissions.includes(action);
}

export function assertCan(actor, action) {
    if (!can(actor, action)) {
        const who = actor?.agentId ? (agentById(actor.agentId)?.name || actor.agentId) : 'este actor';
        throw Object.assign(new Error(`${who} no tiene permiso para "${STUDIO_ACTIONS[action] || action}"`), { status: 403 });
    }
}
