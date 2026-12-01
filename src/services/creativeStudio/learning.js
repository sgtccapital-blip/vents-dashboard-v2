// Aprendizaje del Creative Studio sobre el RAG existente (knowledge engine): registra referencias
// aprobadas, preferencias, feedback, errores y soluciones, configuraciones exitosas, costos y tiempos,
// y lo recupera al crear o abrir un proyecto de la misma marca o tipo.

export const LEARNING_KINDS = {
    approved_reference: 'Referencia creativa aprobada',
    visual_preference: 'Preferencia visual',
    brand_guideline: 'Guía de marca',
    feedback: 'Feedback del CEO',
    error_solution: 'Error y solución',
    skill_used: 'Skill utilizada',
    successful_config: 'Configuración exitosa',
    cost_time: 'Costo y tiempo de producción',
    template: 'Template reutilizable',
};

export function createLearning({ knowledge, log = console }) {
    const enabled = () => Boolean(knowledge?.saveMemory && knowledge?.search);

    /** Guarda una lección. Nunca rompe el flujo del estudio si el RAG falla. */
    async function record(kind, { project, title, content, extraTags = [] }) {
        if (!enabled()) return null;
        if (!LEARNING_KINDS[kind]) throw new Error(`Tipo de aprendizaje desconocido: ${kind}`);
        try {
            const doc = await knowledge.saveMemory({
                title: `[Creative Studio · ${LEARNING_KINDS[kind]}] ${title}`.slice(0, 180),
                content: [
                    project ? `Proyecto: ${project.title} (${project.id})` : '',
                    project?.brandSlug ? `Marca: ${project.brandSlug}` : '',
                    project?.type ? `Tipo de pieza: ${project.type}` : '',
                    `Fecha: ${new Date().toISOString().slice(0, 10)}`, '', content,
                ].filter(x => x !== '').join('\n'),
                source: 'agent', agent: 'Creative Studio',
                tags: ['creative-studio', kind, ...(project?.brandSlug ? [`marca:${project.brandSlug}`] : []), ...(project?.type ? [`tipo:${project.type}`] : []), ...extraTags],
            });
            return doc?.id || null;
        } catch (err) {
            log.warn?.(`[creative] No se pudo guardar el aprendizaje: ${err.message}`);
            return null;
        }
    }

    /** Conocimiento relevante para un proyecto: marca + tipo + objetivo del brief. */
    async function recall(project, { topK = 8 } = {}) {
        if (!enabled()) return { mode: 'off', results: [] };
        const query = ['Creative Studio', project.brandSlug, project.type, project.brief?.objective, project.brief?.message].filter(Boolean).join(' · ');
        try {
            const r = await knowledge.search({ query, topK: topK * 2 });
            const results = (r.results || [])
                .map(x => ({ id: x.id || x.doc?.id, title: x.title || x.doc?.title || x.meta?.title || '', snippet: String(x.text || x.snippet || x.content || x.doc?.content || '').slice(0, 400), score: x.score ?? null, tags: x.tags || x.meta?.tags || x.doc?.tags || [] }))
                // Primero lo aprendido en el estudio para esta marca; luego el resto del RAG.
                .sort((a, b) => rank(b, project) - rank(a, project))
                .slice(0, topK);
            return { mode: r.mode, query, results, at: new Date().toISOString() };
        } catch (err) {
            return { mode: 'error', error: err.message, results: [] };
        }
    }

    return { record, recall, enabled };
}

function rank(hit, project) {
    let s = Number(hit.score || 0);
    const tags = (hit.tags || []).map(String);
    const title = hit.title || '';
    if (tags.includes('creative-studio') || title.includes('[Creative Studio')) s += 1;
    if (project.brandSlug && (tags.includes(`marca:${project.brandSlug}`) || hit.snippet.includes(`Marca: ${project.brandSlug}`))) s += 1;
    return s;
}
