// Rutas del Creative Studio: /api/creative/*
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { createCreativeStudio } from './studio.js';
import { REPO_EVALUATIONS, evaluationSummary } from './integrations.js';
import { STUDIO_ACTIONS, CEO_ONLY, NEEDS_APPROVAL, QA_DIMENSIONS, agentById } from './agents.js';
import { LEARNING_KINDS } from './learning.js';
import { auditRoots } from './skillAudit.js';

export function registerCreativeStudio(app, { dataDir, rootDir, readDB, knowledge, office, generateStructured, loadBrands, generators, broadcast, log = console }) {
    const cs = createCreativeStudio({ dataDir, rootDir, knowledge, office, generateStructured, loadBrands, generators, broadcast, log });
    const upload = multer({ dest: path.join(dataDir, 'uploads'), limits: { fileSize: Number(process.env.CREATIVE_MAX_UPLOAD_MB || 4096) * 1024 * 1024, files: 30 } });

    // El dashboard actúa como CEO. Un agente se identifica con x-creative-agent y queda limitado a sus permisos.
    const actor = req => {
        const agentId = req.get('x-creative-agent');
        if (!agentId) return { kind: 'ceo' };
        if (!agentById(agentId)) throw Object.assign(new Error(`Agente desconocido: ${agentId}`), { status: 400 });
        return { kind: 'agent', agentId };
    };
    const wrap = fn => async (req, res) => {
        try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out); } catch (err) { if (!res.headersSent) res.status(err.status || 500).json({ error: err.message }); }
    };
    const P = '/api/creative';

    app.get(`${P}/overview`, wrap(async () => ({
        engines: await cs.engines.status(),
        integrations: { summary: evaluationSummary(), repos: REPO_EVALUATIONS },
        agents: cs.agents, actions: STUDIO_ACTIONS, ceoOnly: CEO_ONLY, needsApproval: NEEDS_APPROVAL, qaDimensions: QA_DIMENSIONS,
        stages: cs.stages, categories: cs.library.categories, projectTypes: cs.projectTypes, exportPresets: Object.fromEntries(Object.entries(cs.exportPresets).map(([k, v]) => [k, v.label])),
        brands: loadBrands().map(b => ({ slug: b.slug, name: b.name, accent: b.colors?.find(c => c.role === 'Acento')?.hex || null })),
        budget: { dailyUsd: cs.dailyLimit, spentTodayUsd: +cs.spentToday().toFixed(2) }, learningKinds: LEARNING_KINDS, learningEnabled: cs.learning.enabled(),
        counts: { projects: cs.listProjects().length, library: cs.library.list().length, templates: cs.listTemplates().length, jobsRunning: cs.queue.list({ limit: 300 }).filter(j => j.status === 'running').length },
    })));

    // ─── Proyectos ───
    app.get(`${P}/projects`, wrap(req => ({ projects: cs.listProjects({ includeArchived: req.query.archived === '1' }) })));
    app.post(`${P}/projects`, wrap(async (req, res) => { res.status(201); return cs.createProject(req.body || {}, actor(req)); }));
    app.get(`${P}/projects/:id`, wrap(req => cs.getProject(req.params.id)));
    app.patch(`${P}/projects/:id`, wrap(req => cs.updateProject(req.params.id, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/archive`, wrap(req => cs.archiveProject(req.params.id, req.body?.archived !== false)));
    app.post(`${P}/projects/:id/memory/refresh`, wrap(req => cs.refreshMemory(req.params.id)));
    app.post(`${P}/projects/:id/stages/:key`, wrap(req => cs.updateStage(req.params.id, req.params.key, req.body?.status, { notes: req.body?.notes || '' }, actor(req))));

    // ─── Assets ───
    app.post(`${P}/projects/:id/assets`, upload.array('files', 30), wrap(async req => {
        const out = [];
        try {
            for (const f of req.files || []) out.push(await cs.importAsset(req.params.id, { tmpPath: f.path, name: f.originalname, tags: [].concat(req.body?.tags || []).filter(Boolean) }, actor(req)));
        } finally { for (const f of req.files || []) fs.rmSync(f.path, { force: true }); }
        return { assets: out };
    }));
    app.post(`${P}/projects/:id/assets/import`, wrap(async req => {
        const paths = [].concat(req.body?.sourcePath || req.body?.paths || []);
        const out = [];
        for (const sp of paths) out.push(await cs.importAsset(req.params.id, { sourcePath: sp, tags: req.body?.tags || [], license: req.body?.license || '', origin: req.body?.origin || '' }, actor(req)));
        return { assets: out };
    }));
    app.patch(`${P}/projects/:id/assets/:assetId`, wrap(req => cs.tagAsset(req.params.id, req.params.assetId, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/assets/:assetId/analyze`, wrap(req => cs.analyzeAsset(req.params.id, req.params.assetId, { transcribe: !!req.body?.transcribe }, actor(req))));
    app.get(`${P}/projects/:id/verify`, wrap(req => cs.verifyOriginals(req.params.id)));
    app.get(`${P}/projects/:id/file`, (req, res) => {
        try { res.sendFile(cs.projectFile(req.params.id, req.query.path), { dotfiles: 'deny', headers: { 'Cache-Control': 'private, max-age=60' } }); } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
    });

    // ─── Timeline, render, versiones ───
    app.put(`${P}/projects/:id/timeline`, wrap(req => cs.setTimeline(req.params.id, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/timeline/auto`, wrap(req => cs.autoAssemble(req.params.id, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/timeline/sync-music`, wrap(req => cs.syncToMusic(req.params.id, actor(req))));
    app.post(`${P}/projects/:id/render`, wrap(req => cs.render(req.params.id, { quality: req.body?.quality === 'final' ? 'final' : 'draft' }, actor(req))));
    app.post(`${P}/projects/:id/versions/:vid/qa`, wrap(req => cs.runQa(req.params.id, req.params.vid, actor(req))));
    app.post(`${P}/projects/:id/versions/:vid/review`, wrap(req => cs.reviewVersion(req.params.id, req.params.vid, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/export`, wrap(req => cs.exportProject(req.params.id, req.body || {}, actor(req))));

    // ─── Plantillas, agentes, IA ───
    app.get(`${P}/templates`, wrap(() => ({ templates: cs.listTemplates() })));
    app.post(`${P}/projects/:id/templates`, wrap(req => cs.saveTemplate(req.params.id, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/templates/:tid/apply`, wrap(req => cs.applyTemplate(req.params.id, req.params.tid, actor(req))));
    app.post(`${P}/projects/:id/preproduction`, wrap(req => cs.launchPreproduction(req.params.id, req.body || {})));
    app.post(`${P}/projects/:id/mission/sync`, wrap(req => cs.syncMission(req.params.id, readDB)));
    app.post(`${P}/projects/:id/generate`, wrap(req => cs.requestGeneration(req.params.id, req.body || {}, actor(req))));
    app.post(`${P}/projects/:id/approvals/:aid`, wrap(req => cs.decideApproval(req.params.id, req.params.aid, req.body || {}, actor(req))));

    // ─── Biblioteca ───
    app.get(`${P}/library`, wrap(req => ({ items: cs.library.list({ category: req.query.category || undefined }), categories: cs.library.categories })));
    app.get(`${P}/library/preview/:file`, (req, res) => {
        const file = path.join(cs.library.previewDir, path.basename(req.params.file));
        if (!fs.existsSync(file)) return res.status(404).json({ error: 'Sin preview' });
        res.sendFile(file);
    });
    app.post(`${P}/library/previews`, wrap(req => cs.queue.enqueue('library-preview', { params: { ids: req.body?.ids || [], brandSlug: req.body?.brandSlug || 'the-room' }, label: req.body?.ids?.length ? `Previews (${req.body.ids.length})` : 'Previews de la biblioteca' })));
    app.post(`${P}/library/variants`, wrap(req => cs.library.saveVariant({ ...(req.body || {}), by: 'CEO' })));

    // ─── Cola ───
    app.get(`${P}/jobs`, wrap(req => ({ jobs: cs.queue.list({ projectId: req.query.projectId, limit: Number(req.query.limit) || 60 }) })));
    app.get(`${P}/jobs/:jid`, wrap(req => cs.queue.get(req.params.jid) || Promise.reject(Object.assign(new Error('Trabajo no encontrado'), { status: 404 }))));
    app.post(`${P}/jobs/:jid/cancel`, wrap(req => ({ ok: cs.queue.cancel(req.params.jid) })));

    // ─── Seguridad: auditoría de skills de terceros ───
    app.get(`${P}/skills/audit`, wrap(() => ({
        reports: auditRoots([path.join(rootDir, 'library', 'repos'), path.join(rootDir, '.claude', 'skills'), path.join(dataDir, 'vendor')]),
        at: new Date().toISOString(),
    })));

    return cs;
}
