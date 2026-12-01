// Flujo de producción: Brief → Research → Creative Direction → Script → Storyboard →
// {Asset Production ∥ Motion Graphics ∥ Sound Design} → Editing → QA → Approval → Rendering → Delivery.
// Las etapas sin dependencia entre sí corren en paralelo. Las compuertas impiden gastar o
// renderizar finales antes de aprobar concepto y preview.

export const STAGES = [
    { key: 'brief', label: 'Brief', owners: ['ceo'], deps: [] },
    { key: 'research', label: 'Research', owners: ['agent-cs-creative-director', 'agent-cs-asset-manager'], deps: ['brief'] },
    { key: 'creative_direction', label: 'Creative Direction', owners: ['agent-cs-creative-director', 'agent-cs-art-director'], deps: ['research'], ceoApproves: true },
    { key: 'script', label: 'Script', owners: ['agent-cs-scriptwriter'], deps: ['creative_direction'] },
    { key: 'storyboard', label: 'Storyboard', owners: ['agent-cs-storyboard-artist', 'agent-cs-cinematographer'], deps: ['script'] },
    { key: 'asset_production', label: 'Asset Production', owners: ['agent-cs-asset-manager', 'agent-cs-ai-video-artist', 'agent-cs-3d-artist', 'agent-cs-cinematographer'], deps: ['storyboard'] },
    { key: 'motion_graphics', label: 'Motion Graphics', owners: ['agent-cs-motion-designer', 'agent-cs-caption-specialist', 'agent-cs-art-director'], deps: ['storyboard'] },
    { key: 'sound_design', label: 'Sound Design', owners: ['agent-cs-sound-designer'], deps: ['storyboard'] },
    { key: 'editing', label: 'Editing', owners: ['agent-cs-video-editor', 'agent-cs-colorist'], deps: ['asset_production'] },
    { key: 'qa', label: 'QA', owners: ['agent-cs-quality-control'], deps: ['editing', 'motion_graphics', 'sound_design'] },
    { key: 'approval', label: 'Approval', owners: ['ceo'], deps: ['qa'], ceoApproves: true },
    { key: 'rendering', label: 'Rendering', owners: ['agent-cs-render-manager'], deps: ['approval'] },
    { key: 'delivery', label: 'Delivery', owners: ['agent-cs-render-manager', 'agent-cs-asset-manager'], deps: ['rendering'] },
];
export const STAGE_STATUS = ['pending', 'ready', 'in_progress', 'review', 'approved', 'changes_requested', 'skipped'];
const DONE = new Set(['approved', 'skipped']);

export function initialStages() {
    const now = new Date().toISOString();
    return Object.fromEntries(STAGES.map(s => [s.key, { status: s.deps.length ? 'pending' : 'in_progress', notes: '', updatedAt: now, history: [] }]));
}

/** Recalcula qué etapas quedaron listas (todas sus dependencias aprobadas). */
export function refreshStages(stages) {
    for (const s of STAGES) {
        const st = stages[s.key];
        const depsDone = s.deps.every(d => DONE.has(stages[d]?.status));
        if (st.status === 'pending' && depsDone) st.status = 'ready';
        if (st.status === 'ready' && !depsDone) st.status = 'pending';
    }
    return stages;
}

/** Etapas que pueden trabajarse ahora mismo (en paralelo). */
export const activeStages = stages => STAGES.filter(s => ['ready', 'in_progress', 'review', 'changes_requested'].includes(stages[s.key]?.status)).map(s => s.key);

/** Cambia el estado de una etapa validando dependencias y quién puede aprobar. */
export function setStage(stages, key, status, { actor = { kind: 'ceo' }, notes = '' } = {}) {
    const def = STAGES.find(s => s.key === key);
    if (!def) throw Object.assign(new Error(`Etapa desconocida: ${key}`), { status: 400 });
    if (!STAGE_STATUS.includes(status)) throw Object.assign(new Error(`Estado inválido: ${status}`), { status: 400 });
    const st = stages[key];
    const depsDone = def.deps.every(d => DONE.has(stages[d]?.status));
    if (['in_progress', 'review', 'approved'].includes(status) && !depsDone) {
        const missing = def.deps.filter(d => !DONE.has(stages[d]?.status)).map(d => STAGES.find(x => x.key === d).label);
        throw Object.assign(new Error(`${def.label} espera a: ${missing.join(', ')}`), { status: 409 });
    }
    if (status === 'approved' && def.ceoApproves && actor.kind !== 'ceo') {
        throw Object.assign(new Error(`Solo el CEO aprueba ${def.label}`), { status: 403 });
    }
    st.history = [...(st.history || []), { at: new Date().toISOString(), from: st.status, to: status, by: actor.kind === 'ceo' ? 'CEO' : actor.agentId, notes }].slice(-30);
    st.status = status;
    if (notes) st.notes = notes;
    st.updatedAt = new Date().toISOString();
    // Pedir cambios en una etapa reabre las que dependen de ella.
    if (status === 'changes_requested' || status === 'in_progress') {
        const reopen = k => STAGES.filter(s => s.deps.includes(k)).forEach(s => {
            if (DONE.has(stages[s.key].status) || stages[s.key].status === 'ready') { stages[s.key].status = 'pending'; reopen(s.key); }
        });
        reopen(key);
    }
    return refreshStages(stages);
}

/** Compuertas de gasto y render final. Devuelve null si se puede, o el motivo. */
export function gate(project, action) {
    const st = project.stages;
    if (action === 'ai.generate' && st.creative_direction.status !== 'approved') return 'Primero el CEO debe aprobar el concepto (Creative Direction).';
    if (action === 'render.final') {
        if (st.creative_direction.status !== 'approved') return 'El concepto no está aprobado.';
        const approvedPreview = (project.versions || []).some(v => v.kind === 'preview' && v.status === 'approved');
        if (!approvedPreview) return 'Falta un preview aprobado por el CEO: renderiza un preview y apruébalo antes del final.';
    }
    return null;
}
