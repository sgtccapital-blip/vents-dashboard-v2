// Creative Studio: proyectos audiovisuales de punta a punta sobre la infraestructura existente
// (oficina de agentes, RAG, studio/ con Remotion + ffmpeg + Whisper, generadores de IA).
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createStore } from './store.js';
import { createEngines } from './engines.js';
import { createCreativeLibrary, defaultsOf, sfxFilter } from './library.js';
import { createQueue } from './queue.js';
import { createQa } from './qa.js';
import { createLearning } from './learning.js';
import { STAGES, initialStages, refreshStages, setStage, gate, activeStages } from './workflow.js';
import { emptyTimeline, FORMATS, layout, renderTimeline, syncCutsToBeats, validateTimeline, toEdl, toOtioSpec } from './timeline.js';
import { CREATIVE_AGENTS, assertCan, agentById } from './agents.js';

const KINDS = {
    video: ['.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi', '.mts'],
    image: ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.tif', '.tiff'],
    audio: ['.mp3', '.wav', '.m4a', '.aac', '.flac', '.aiff', '.aif', '.ogg'],
    doc: ['.pdf', '.md', '.txt', '.docx', '.json', '.csv'],
};
export const kindOf = name => Object.entries(KINDS).find(([, exts]) => exts.includes(path.extname(name).toLowerCase()))?.[0] || null;
export const PROJECT_TYPES = ['reel', 'ad', 'aftermovie', 'teaser', 'flyer', 'product', 'app-demo', 'story', 'explainer'];

export const EXPORT_PRESETS = {
    'ig-reel': { label: 'Instagram Reel / TikTok (1080×1920 H.264)', ext: 'mp4', w: 1080, h: 1920, vcodec: ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p'], acodec: ['-c:a', 'aac', '-b:a', '256k'] },
    'feed-4x5': { label: 'Feed 4:5 (1080×1350)', ext: 'mp4', w: 1080, h: 1350, vcodec: ['-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p'], acodec: ['-c:a', 'aac', '-b:a', '256k'] },
    'square-1x1': { label: 'Cuadrado 1:1 (1080×1080)', ext: 'mp4', w: 1080, h: 1080, vcodec: ['-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p'], acodec: ['-c:a', 'aac', '-b:a', '256k'] },
    'youtube-16x9': { label: 'YouTube 16:9 con fondo desenfocado (1920×1080)', ext: 'mp4', w: 1920, h: 1080, blurPad: true, vcodec: ['-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p'], acodec: ['-c:a', 'aac', '-b:a', '256k'] },
    'prores-master': { label: 'Master ProRes 422 HQ (.mov)', ext: 'mov', keep: true, vcodec: ['-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le'], acodec: ['-c:a', 'pcm_s24le'] },
    'webm-vp9': { label: 'Web VP9 (.webm)', ext: 'webm', keep: true, vcodec: ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-row-mt', '1'], acodec: ['-c:a', 'libopus', '-b:a', '128k'] },
    'gif-preview': { label: 'GIF de vista previa (480 px, 12 fps)', ext: 'gif', gif: true },
};

const now = () => new Date().toISOString();
const id = p => `${p}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
const err = (status, message) => Object.assign(new Error(message), { status });
const sha256 = file => new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', d => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
});
const safeName = n => String(n || 'archivo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, '-').slice(0, 120) || 'archivo';

export function createCreativeStudio({ dataDir, rootDir, knowledge = null, office = null, generateStructured = null, loadBrands = () => [], generators = null, budget = {}, broadcast = () => {}, log = console }) {
    const store = createStore(dataDir);
    const engines = createEngines({ rootDir });
    const library = createCreativeLibrary({ dataDir, store });
    const learning = createLearning({ knowledge, log });
    const qa = createQa({ engines, generateStructured });
    const queue = createQueue({ store, concurrency: Number(process.env.CREATIVE_RENDER_CONCURRENCY || 1), onChange: (t, j) => broadcast(t, j), log });
    const projectsDir = path.join(dataDir, 'projects');
    fs.mkdirSync(projectsDir, { recursive: true });
    library.ensureLuts();
    const dailyLimit = Number(budget.dailyUsd ?? process.env.CREATIVE_DAILY_BUDGET_USD ?? 20);

    // Material de muestra para previews de la biblioteca (el demo de The Room si existe; si no, barras de prueba).
    const demoClip = [path.join(rootDir, 'content-dna', '_demo', 'demo-the-room-reel.mp4')].find(f => fs.existsSync(f)) || null;

    // ─── Rutas y vistas ───────────────────────────────────────
    const pdir = (pid, ...rest) => path.join(projectsDir, pid, ...rest);
    function ensureDirs(pid) { for (const d of ['originals', 'proxies', 'analysis', 'renders', 'exports', 'work']) fs.mkdirSync(pdir(pid, d), { recursive: true }); }
    const rel = (pid, abs) => path.relative(pdir(pid), abs);
    const withAbs = (p, a) => ({ ...a, absPath: pdir(p.id, a.original) });

    function findProject(s, pid) {
        const p = s.projects.find(x => x.id === pid);
        if (!p) throw err(404, 'Proyecto no encontrado');
        return p;
    }
    const getProject = pid => findProject(store.get(), pid);

    function view(p) {
        const ver = (p.versions || []).map(v => ({ ...v, url: fileUrl(p.id, v.file), coverUrl: v.cover ? fileUrl(p.id, v.cover) : null, sheetUrl: v.sheet ? fileUrl(p.id, v.sheet) : null }));
        return {
            ...p,
            assets: p.assets.map(a => ({ ...a, url: fileUrl(p.id, a.original), proxyUrl: a.proxy ? fileUrl(p.id, a.proxy) : null, thumbUrl: a.thumb ? fileUrl(p.id, a.thumb) : null, sheetUrl: a.analysis?.sheet ? fileUrl(p.id, a.analysis.sheet) : null })),
            versions: ver,
            exports: (p.exports || []).map(e => ({ ...e, url: fileUrl(p.id, e.file) })),
            timelineInfo: p.timeline.clips.length ? { ...layout(p.timeline, library), problems: validateTimeline(p.timeline, { assets: p.assets.map(a => withAbs(p, a)), library }) } : null,
            activeStages: activeStages(p.stages),
            jobs: queue.list({ projectId: p.id, limit: 20 }),
        };
    }
    const fileUrl = (pid, relPath) => `/api/creative/projects/${pid}/file?path=${encodeURIComponent(relPath)}`;

    /** Ruta de un archivo del proyecto, sin salir de su carpeta. */
    function projectFile(pid, relPath) {
        const base = pdir(pid);
        const abs = path.resolve(base, String(relPath || ''));
        if (!abs.startsWith(base + path.sep)) throw err(400, 'Ruta fuera del proyecto');
        if (!fs.existsSync(abs)) throw err(404, 'Archivo no encontrado');
        return abs;
    }

    function mutate(pid, fn) {
        let out;
        store.update(s => { const p = findProject(s, pid); out = fn(p, s); p.updatedAt = now(); });
        broadcast('project_updated', { projectId: pid });
        return out;
    }

    const brandSummary = slug => {
        try { return fs.readFileSync(path.join(rootDir, 'brands', slug, 'BRAND.md'), 'utf8').slice(0, 3500); } catch { return ''; }
    };

    // ─── Proyectos ────────────────────────────────────────────
    function listProjects({ includeArchived = false } = {}) {
        return store.get().projects.filter(p => includeArchived || !p.archived).map(p => ({
            id: p.id, title: p.title, brandSlug: p.brandSlug, type: p.type, aspect: p.timeline.format.aspect, updatedAt: p.updatedAt, createdAt: p.createdAt,
            assets: p.assets.length, versions: (p.versions || []).length, activeStages: activeStages(p.stages), archived: !!p.archived,
            lastQa: (p.versions || []).at(-1)?.qa?.average ?? null, spentUsd: p.spend?.spentUsd || 0,
            cover: (p.versions || []).at(-1)?.cover ? fileUrl(p.id, p.versions.at(-1).cover) : (p.assets.find(a => a.thumb) ? fileUrl(p.id, p.assets.find(a => a.thumb).thumb) : null),
        }));
    }

    async function createProject({ title, brandSlug = 'arrive', type = 'reel', aspect = '9:16', brief = {} }, actor = { kind: 'ceo' }) {
        assertCan(actor, 'project.write');
        if (!String(title || '').trim()) throw err(400, 'El proyecto necesita título');
        const brands = loadBrands().map(b => b.slug);
        if (brands.length && !brands.includes(brandSlug)) throw err(400, `Marca desconocida "${brandSlug}". Opciones: ${brands.join(', ')}`);
        if (!FORMATS[aspect]) throw err(400, `Formato inválido. Opciones: ${Object.keys(FORMATS).join(', ')}`);
        const p = {
            id: id('cproj'), title: title.trim(), brandSlug, type: PROJECT_TYPES.includes(type) ? type : 'reel',
            brief: { objective: '', audience: '', message: '', deliverables: '', deadline: '', budgetUsd: 0, references: '', ...brief },
            stages: initialStages(), docs: { research: '', concept: '', script: '', storyboard: [], shotList: [] },
            assets: [], timeline: emptyTimeline(aspect), versions: [], exports: [], approvals: [], memory: { context: null, saved: [] },
            spend: { spentUsd: 0, approvedUsd: 0 }, missionId: null, createdAt: now(), updatedAt: now(),
        };
        ensureDirs(p.id);
        store.update(s => { s.projects.unshift(p); });
        // RAG: lo aprendido en proyectos anteriores de la marca/tipo queda visible desde el inicio.
        const context = await learning.recall(p);
        mutate(p.id, x => { x.memory.context = context; });
        return view(getProject(p.id));
    }

    function updateProject(pid, patch = {}, actor = { kind: 'ceo' }) {
        assertCan(actor, 'project.write');
        return view(mutate(pid, p => {
            if (patch.title) p.title = String(patch.title).trim();
            if (patch.brief) p.brief = { ...p.brief, ...patch.brief };
            if (patch.docs) {
                if (patch.docs.script !== undefined) assertCan(actor, 'script.write');
                if (patch.docs.storyboard !== undefined || patch.docs.shotList !== undefined) assertCan(actor, 'storyboard.write');
                p.docs = { ...p.docs, ...patch.docs };
            }
            if (patch.type && PROJECT_TYPES.includes(patch.type)) p.type = patch.type;
            return p;
        }));
    }

    /** Archivar (nunca borrar): los originales y versiones se conservan en disco. */
    function archiveProject(pid, archived = true) { return view(mutate(pid, p => { p.archived = archived; return p; })); }

    async function refreshMemory(pid) {
        const p = getProject(pid);
        const context = await learning.recall(p);
        return mutate(pid, x => { x.memory.context = context; return context; });
    }

    function updateStage(pid, key, status, { notes = '' } = {}, actor = { kind: 'ceo' }) {
        assertCan(actor, 'stage.update');
        const out = mutate(pid, p => { setStage(p.stages, key, status, { actor, notes }); return p; });
        const p = getProject(pid);
        if (status === 'changes_requested' && notes) learning.record('feedback', { project: p, title: `Cambios en ${STAGES.find(s => s.key === key).label}`, content: notes });
        if (status === 'approved' && key === 'creative_direction' && p.docs.concept) learning.record('approved_reference', { project: p, title: `Concepto aprobado: ${p.title}`, content: p.docs.concept });
        return view(out);
    }

    // ─── Assets (importación no destructiva) ──────────────────
    const allowedImportRoots = [path.join(rootDir, 'content-dna'), dataDir, ...(process.env.CREATIVE_IMPORT_ROOTS || '').split(',').map(s => s.trim()).filter(Boolean)].map(r => path.resolve(r));

    /**
     * Importa un archivo: por ruta (solo dentro de content-dna/, del estudio o de CREATIVE_IMPORT_ROOTS) o por subida (tmpPath).
     * El original se copia, se le calcula el hash y queda de solo lectura. Nunca se mueve ni se borra la fuente.
     */
    async function importAsset(pid, { sourcePath, tmpPath, name, tags = [], source = 'upload', license = '', origin = '' }, actor = { kind: 'ceo' }) {
        assertCan(actor, 'asset.import');
        getProject(pid);
        let from = tmpPath;
        if (sourcePath) {
            const abs = path.resolve(sourcePath);
            if (!allowedImportRoots.some(r => abs.startsWith(r + path.sep))) throw err(403, `Solo se importa desde: ${allowedImportRoots.join(', ')} (o define CREATIVE_IMPORT_ROOTS)`);
            if (!fs.existsSync(abs)) throw err(404, `No existe ${sourcePath}`);
            from = abs;
            source = source === 'upload' ? 'path' : source;
        }
        if (!from) throw err(400, 'Falta el archivo');
        const fileName = safeName(name || path.basename(from));
        const kind = kindOf(fileName);
        if (!kind) throw err(400, `Tipo de archivo no soportado: ${path.extname(fileName) || fileName}`);
        ensureDirs(pid);
        const assetId = id('casset');
        const dest = pdir(pid, 'originals', `${assetId}-${fileName}`);
        fs.copyFileSync(from, dest, fs.constants.COPYFILE_EXCL);
        fs.chmodSync(dest, 0o444);
        const hash = await sha256(dest);
        const size = fs.statSync(dest).size;
        let probe = null;
        if (kind === 'video' || kind === 'audio') probe = await engines.probe(dest).catch(e => ({ error: e.message }));
        let thumb = null;
        if (kind === 'video') thumb = await engines.thumbnail(dest, pdir(pid, 'proxies', `${assetId}.jpg`), { at: Math.min(1, (probe?.duration || 2) / 2) }).then(f => rel(pid, f)).catch(() => null);
        if (kind === 'image') thumb = await engines.run('magick', [dest + '[0]', '-auto-orient', '-resize', '480x480', pdir(pid, 'proxies', `${assetId}.jpg`)]).then(() => rel(pid, pdir(pid, 'proxies', `${assetId}.jpg`))).catch(() => null);
        const duplicate = getProject(pid).assets.find(a => a.sha256 === hash);
        const asset = {
            id: assetId, kind, name: fileName, original: rel(pid, dest), sha256: hash, size, readOnly: true, probe, thumb, proxy: null,
            tags, source, license, origin, analysis: null, importedBy: actor.kind === 'ceo' ? 'CEO' : actor.agentId, importedAt: now(), duplicateOf: duplicate?.id || null,
        };
        mutate(pid, p => { p.assets.push(asset); });
        if (kind === 'video') queue.enqueue('proxy', { projectId: pid, params: { assetId }, label: `Proxy de ${fileName}` });
        return asset;
    }

    /** Verifica que ningún original haya cambiado (hash). */
    async function verifyOriginals(pid) {
        const p = getProject(pid);
        const out = [];
        for (const a of p.assets) {
            const abs = pdir(pid, a.original);
            if (!fs.existsSync(abs)) { out.push({ id: a.id, name: a.name, ok: false, problem: 'falta' }); continue; }
            const h = await sha256(abs);
            out.push({ id: a.id, name: a.name, ok: h === a.sha256, problem: h === a.sha256 ? null : 'hash distinto', writable: !!(fs.statSync(abs).mode & 0o222) });
        }
        return { ok: out.every(x => x.ok), assets: out };
    }

    function tagAsset(pid, assetId, { tags, license, origin }, actor = { kind: 'ceo' }) {
        assertCan(actor, 'asset.tag');
        return mutate(pid, p => {
            const a = p.assets.find(x => x.id === assetId);
            if (!a) throw err(404, 'Asset no encontrado');
            if (tags) a.tags = tags;
            if (license !== undefined) a.license = license;
            if (origin !== undefined) a.origin = origin;
            return a;
        });
    }

    function analyzeAsset(pid, assetId, { transcribe = false } = {}, actor = { kind: 'ceo' }) {
        assertCan(actor, 'asset.analyze');
        const a = getProject(pid).assets.find(x => x.id === assetId);
        if (!a) throw err(404, 'Asset no encontrado');
        if (!['video', 'audio'].includes(a.kind)) throw err(400, 'Solo se analizan videos y audios');
        return queue.enqueue('analyze', { projectId: pid, params: { assetId, transcribe }, label: `Analizar ${a.name}` });
    }

    // ─── Timeline ─────────────────────────────────────────────
    function setTimeline(pid, timeline, actor = { kind: 'ceo' }) {
        assertCan(actor, 'timeline.edit');
        return mutate(pid, p => {
            const merged = { ...p.timeline, ...timeline, format: { ...p.timeline.format, ...(timeline.format || {}) }, audio: { ...p.timeline.audio, ...(timeline.audio || {}) } };
            merged.clips = (merged.clips || []).map(c => ({ id: c.id || id('clip'), assetId: c.assetId, in: Number(c.in) || 0, out: Number(c.out) || 0, transition: c.transition || null, color: c.color || null, vfx: c.vfx || [], volume: c.volume ?? 1 }));
            merged.overlays = (merged.overlays || []).map(o => ({ id: o.id || id('ov'), libraryId: o.libraryId, params: o.params || {}, start: Number(o.start) || 0, duration: Number(o.duration) || defaultsOf(library.get(o.libraryId)).durationSec || 3 }));
            p.timeline = merged;
            return { timeline: p.timeline, info: layout(p.timeline, library), problems: validateTimeline(p.timeline, { assets: p.assets.map(a => withAbs(p, a)), library }) };
        });
    }

    /**
     * Montaje automático (Video Editor): toma los planos detectados de los videos del proyecto
     * (o el storyboard si dice qué asset usar), aplica el estilo cinematográfico y, si hay música,
     * sincroniza los cortes al pulso. Es un primer corte para revisar, no un final.
     */
    function autoAssemble(pid, { style = null, musicAssetId = null, targetSec = 15, intro = true, outro = true, headline = '' } = {}, actor = { kind: 'ceo' }) {
        assertCan(actor, 'timeline.edit');
        const p = getProject(pid);
        const videos = p.assets.filter(a => a.kind === 'video' && a.probe?.duration > 0.8 && a.id !== musicAssetId);
        const images = p.assets.filter(a => a.kind === 'image');
        if (!videos.length && !images.length) throw err(400, 'Importa videos o fotos antes de montar');
        const bundle = style ? library.get(style).bundle : null;
        const music = musicAssetId ? p.assets.find(a => a.id === musicAssetId) : null;
        const beat = music?.analysis?.beats;
        const unit = beat?.bpm ? (60 / beat.bpm) * 2 : 1.6; // dos tiempos por plano con música; 1,6 s sin ella
        // Candidatos: cada plano detectado (o tramos regulares si no hay análisis).
        const candidates = [];
        for (const v of videos) {
            const scenes = v.analysis?.scenes?.length ? v.analysis.scenes : Array.from({ length: Math.max(1, Math.floor(v.probe.duration / 2.5)) }, (_, i) => [i * 2.5, Math.min(v.probe.duration, (i + 1) * 2.5)]);
            for (const [a, b] of scenes) if (b - a >= 0.7) candidates.push({ asset: v, a, b });
        }
        for (const im of images) candidates.push({ asset: im, a: 0, b: 4 });
        // Alterna entre assets para variedad.
        candidates.sort((x, y) => (x.a - y.a) || x.asset.id.localeCompare(y.asset.id));
        const clips = [];
        let total = 0, k = 0;
        const transitionId = bundle?.transition || 'tr-cut';
        while (total < targetSec && candidates.length) {
            const c = candidates[k % candidates.length];
            k++;
            const len = Math.min(c.b - c.a, unit * (clips.length === 0 ? 1 : 1 + (clips.length % 3 === 2 ? 1 : 0)));
            const start = c.a + Math.min(0.2, (c.b - c.a - len) / 2);
            const tr = clips.length ? { libraryId: clips.length % 4 === 3 && bundle?.accentTransition ? bundle.accentTransition : transitionId } : null;
            clips.push({ id: id('clip'), assetId: c.asset.id, in: +start.toFixed(3), out: +(start + Math.max(0.6, len)).toFixed(3), transition: tr, color: null, vfx: [], volume: 1 });
            total += len;
            if (k > candidates.length * 3) break;
        }
        const overlays = [];
        const typography = bundle?.typography || 'type-mask-rise';
        if (intro) overlays.push({ id: id('ov'), libraryId: typography, params: { text: headline || p.title.toUpperCase(), position: 'center' }, start: 0.15, duration: Math.min(2.6, total * 0.3) });
        let timeline = {
            ...p.timeline, style, clips, overlays,
            audio: { ...p.timeline.audio, musicAssetId: music?.id || null, musicIn: 0, sfx: (bundle?.sfx || []).slice(0, 1).map((libraryId, i) => ({ libraryId, at: Math.max(0, unit * (2 + i) - 0.1) })) },
        };
        if (outro) {
            const { duration } = layout(timeline, library);
            timeline.overlays.push({ id: id('ov'), libraryId: 'outro-endcard', params: { cta: p.brief.deliverables ? '' : 'Link en bio', solid: false }, start: Math.max(0, duration - 2.2), duration: 2.2 });
        }
        let moved = 0;
        if (beat?.grid?.length) ({ timeline, moved } = syncCutsToBeats(timeline, beat.grid, { assets: p.assets, library }));
        const res = setTimeline(pid, timeline, actor);
        return { ...res, beatSynced: moved, unitSec: +unit.toFixed(3) };
    }

    function syncToMusic(pid, actor = { kind: 'ceo' }) {
        assertCan(actor, 'timeline.edit');
        const p = getProject(pid);
        const music = p.assets.find(a => a.id === p.timeline.audio.musicAssetId);
        if (!music) throw err(400, 'El timeline no tiene música');
        if (!music.analysis?.beats?.grid?.length) throw err(409, 'Analiza la música primero (detecta el tempo)');
        const { timeline, moved } = syncCutsToBeats(p.timeline, music.analysis.beats.grid, { assets: p.assets, library });
        return { ...setTimeline(pid, timeline, actor), moved, bpm: music.analysis.beats.bpm };
    }

    // ─── Render, versiones y QA ───────────────────────────────
    function render(pid, { quality = 'draft' } = {}, actor = { kind: 'ceo' }) {
        const action = quality === 'final' ? 'render.final' : 'render.draft';
        assertCan(actor, action);
        const p = getProject(pid);
        const blocked = gate(p, action);
        if (blocked) throw err(409, blocked);
        const problems = validateTimeline(p.timeline, { assets: p.assets.map(a => withAbs(p, a)), library });
        if (problems.length) throw err(400, problems.join(' '));
        return queue.enqueue('render-timeline', { projectId: pid, params: { quality }, label: `${quality === 'final' ? 'Final' : 'Preview'} de ${p.title}`, priority: quality === 'final' ? 1 : 0, by: actor.kind === 'ceo' ? 'CEO' : actor.agentId });
    }

    function runQa(pid, versionId, actor = { kind: 'ceo' }) {
        assertCan(actor, 'qa.run');
        const v = getProject(pid).versions.find(x => x.id === versionId);
        if (!v) throw err(404, 'Versión no encontrada');
        return queue.enqueue('qa', { projectId: pid, params: { versionId }, label: `QA v${v.n}` });
    }

    /** Revisión del CEO: aprobar o pedir cambios sobre una versión. */
    async function reviewVersion(pid, versionId, { decision, notes = '' }, actor = { kind: 'ceo' }) {
        assertCan(actor, 'approve.version');
        if (!['approve', 'changes'].includes(decision)) throw err(400, 'decision: approve | changes');
        if (decision === 'changes' && !notes.trim()) throw err(400, 'Escribe qué hay que cambiar');
        const res = mutate(pid, p => {
            const v = p.versions.find(x => x.id === versionId);
            if (!v) throw err(404, 'Versión no encontrada');
            v.status = decision === 'approve' ? 'approved' : 'changes_requested';
            v.feedback = [...(v.feedback || []), { at: now(), decision, notes }];
            if (decision === 'approve' && v.kind === 'preview') {
                for (const k of ['qa', 'approval']) if (!['approved', 'skipped'].includes(p.stages[k].status)) {
                    // El CEO aprobó viendo el preview: QA y Approval quedan cerrados aunque alguna etapa previa se haya saltado.
                    p.stages[k].status = 'approved';
                    p.stages[k].updatedAt = now();
                    p.stages[k].history = [...(p.stages[k].history || []), { at: now(), to: 'approved', by: 'CEO', notes: `Preview v${v.n} aprobado` }];
                }
                refreshStages(p.stages);
            }
            if (decision === 'changes') { p.stages.editing.status = 'changes_requested'; refreshStages(p.stages); }
            return { p, v };
        });
        const { p, v } = res;
        if (decision === 'changes') await learning.record('feedback', { project: p, title: `Cambios pedidos en v${v.n}`, content: notes });
        else {
            await learning.record('successful_config', {
                project: p, title: `Versión aprobada v${v.n} (${v.kind}) de ${p.title}`,
                content: [`Estilo: ${p.timeline.style || 'ninguno'}`, `Planos: ${p.timeline.clips.length}, duración ${v.duration?.toFixed?.(1)} s`, `Transiciones: ${[...new Set(p.timeline.clips.map(c => c.transition?.libraryId).filter(Boolean))].join(', ') || 'cortes'}`,
                    `Overlays: ${p.timeline.overlays.map(o => o.libraryId).join(', ') || 'ninguno'}`, `QA: ${v.qa?.average ?? 'sin QA'}`, notes ? `Comentario del CEO: ${notes}` : ''].filter(Boolean).join('\n'),
            });
        }
        return view(getProject(pid));
    }

    // ─── Exportación ──────────────────────────────────────────
    function exportProject(pid, { format, versionId }, actor = { kind: 'ceo' }) {
        const p = getProject(pid);
        if (format === 'otio' || format === 'edl') {
            assertCan(actor, 'export.timeline');
            return queue.enqueue('export-timeline', { projectId: pid, params: { format }, label: `Exportar ${format.toUpperCase()}` });
        }
        const preset = EXPORT_PRESETS[format];
        if (!preset) throw err(400, `Formato desconocido. Opciones: otio, edl, ${Object.keys(EXPORT_PRESETS).join(', ')}`);
        const v = versionId ? p.versions.find(x => x.id === versionId) : p.versions.filter(x => x.kind === 'final').at(-1) || p.versions.at(-1);
        if (!v) throw err(409, 'No hay versiones renderizadas');
        assertCan(actor, v.kind === 'final' ? 'render.final' : 'render.draft');
        return queue.enqueue('export-format', { projectId: pid, params: { format, versionId: v.id }, label: `${preset.label} de v${v.n}` });
    }

    // ─── Plantillas ───────────────────────────────────────────
    function saveTemplate(pid, { name }, actor = { kind: 'ceo' }) {
        assertCan(actor, 'library.save');
        const p = getProject(pid);
        if (!p.timeline.clips.length) throw err(400, 'El timeline está vacío');
        const tpl = {
            id: id('ctpl'), kind: 'project-template', name: String(name || `${p.title} (plantilla)`).trim(), brandSlug: p.brandSlug, type: p.type, version: '1.0.0', createdAt: now(),
            structure: { format: p.timeline.format, style: p.timeline.style, slots: p.timeline.clips.map(c => ({ len: +(c.out - c.in).toFixed(3), transition: c.transition, color: c.color, vfx: c.vfx })), overlays: p.timeline.overlays, audio: { ...p.timeline.audio, musicAssetId: null } },
        };
        store.update(s => { s.templates.push(tpl); });
        learning.record('template', { project: p, title: `Template: ${tpl.name}`, content: `${tpl.structure.slots.length} planos, estilo ${tpl.structure.style || 'ninguno'}, overlays ${tpl.structure.overlays.map(o => o.libraryId).join(', ')}` });
        return tpl;
    }

    function listTemplates() { return store.get().templates.filter(t => t.kind === 'project-template'); }

    function applyTemplate(pid, templateId, actor = { kind: 'ceo' }) {
        const tpl = listTemplates().find(t => t.id === templateId);
        if (!tpl) throw err(404, 'Plantilla no encontrada');
        const p = getProject(pid);
        const videos = p.assets.filter(a => a.kind === 'video' || a.kind === 'image');
        if (!videos.length) throw err(400, 'El proyecto no tiene material para llenar la plantilla');
        const cursor = new Map();
        const clips = tpl.structure.slots.map((s, i) => {
            const a = videos[i % videos.length];
            const dur = a.kind === 'video' ? a.probe?.duration || s.len : 10;
            const start = Math.min(cursor.get(a.id) || 0, Math.max(0, dur - s.len));
            cursor.set(a.id, start + s.len);
            return { assetId: a.id, in: +start.toFixed(3), out: +Math.min(dur, start + s.len).toFixed(3), transition: s.transition, color: s.color, vfx: s.vfx };
        });
        return setTimeline(pid, { ...tpl.structure, clips }, actor);
    }

    // ─── Preproducción con la oficina de agentes ───────────────
    function launchPreproduction(pid, { autoAdvance = false } = {}) {
        if (!office?.createMission) throw err(501, 'La oficina de agentes no está disponible');
        const p = getProject(pid);
        if (p.missionId) throw err(409, 'Este proyecto ya tiene una misión de preproducción');
        const ctx = (p.memory.context?.results || []).slice(0, 5).map(r => `- ${r.title}: ${r.snippet.slice(0, 200)}`).join('\n');
        const brief = `Proyecto «${p.title}» (${p.type}, ${p.timeline.format.aspect}) para la marca ${p.brandSlug}.\nObjetivo: ${p.brief.objective || '—'}\nAudiencia: ${p.brief.audience || '—'}\nMensaje: ${p.brief.message || '—'}\nEntregables: ${p.brief.deliverables || '—'}\nReferencias: ${p.brief.references || '—'}\nFecha límite: ${p.brief.deadline || '—'}\nMaterial disponible: ${p.assets.map(a => `${a.name} (${a.kind}${a.probe?.duration ? `, ${a.probe.duration.toFixed(1)} s` : ''})`).join('; ') || 'ninguno todavía'}\n${ctx ? `Aprendido en proyectos anteriores:\n${ctx}` : ''}\nLee la marca con la herramienta leer_marca antes de proponer nada.`;
        const steps = [
            { agentId: 'agent-cs-creative-director', task: `Research y concepto para «${p.title}»: 2–3 rutas creativas con gancho, tono y referencias; recomienda una`, why: 'Creative Direction' },
            { agentId: 'agent-cs-scriptwriter', task: `Guion con tiempos de «${p.title}» sobre el concepto aprobado`, why: 'Script' },
            { agentId: 'agent-cs-storyboard-artist', task: `Storyboard plano a plano de «${p.title}»: descripción, duración, encuadre, texto en pantalla y qué asset lo cubre`, why: 'Storyboard' },
            { agentId: 'agent-cs-cinematographer', task: `Shot list de «${p.title}»: plano, lente, movimiento, luz, fps y prioridad`, why: 'Shot list' },
        ];
        // Cada agente recibe su forma de trabajar y sus criterios (la oficina no tiene SOPs para ellos).
        const withRole = steps.map(st => { const ag = agentById(st.agentId); return { ...st, task: `${st.task}\n\nCómo trabajas (${ag.role}): ${ag.instructions}\nTe evalúan por: ${ag.evaluation.join('; ')}.` }; });
        const { mission } = office.createMission({ mission: `Preproducción: ${p.title}`, description: brief, steps: withRole, autoAdvance, by: 'Creative Studio' });
        mutate(pid, x => {
            x.missionId = mission.id;
            for (const k of ['brief', 'research']) if (x.stages[k].status !== 'approved') x.stages[k].status = k === 'brief' ? 'approved' : 'in_progress';
            refreshStages(x.stages);
        });
        return { missionId: mission.id };
    }

    /** Trae a los documentos del proyecto lo que entregaron los agentes de la misión. */
    function syncMission(pid, readDB) {
        const p = getProject(pid);
        if (!p.missionId) return view(p);
        const tasks = (readDB().agentTasks || []).filter(t => t.missionId === p.missionId).sort((a, b) => a.missionStep - b.missionStep);
        const docKey = { 1: 'concept', 2: 'script', 3: 'storyboardText', 4: 'shotListText' };
        const stageKey = { 1: 'creative_direction', 2: 'script', 3: 'storyboard', 4: 'storyboard' };
        return view(mutate(pid, x => {
            x.mission = tasks.map(t => ({ step: t.missionStep, agent: t.assignedAgent, status: t.status, taskId: t.id, hasResult: !!t.result }));
            for (const t of tasks) {
                if (!t.result) continue;
                x.docs[docKey[t.missionStep]] = t.result;
                if (t.missionStep === 1 && x.stages.research.status !== 'approved') x.stages.research.status = 'approved';
                const st = x.stages[stageKey[t.missionStep]];
                refreshStages(x.stages);
                if (['ready', 'pending', 'in_progress'].includes(st.status)) st.status = 'review';
            }
            refreshStages(x.stages);
            return x;
        }));
    }

    // ─── Generación con IA (con aprobación de gasto) ───────────
    function spentToday() {
        const day = now().slice(0, 10);
        return store.get().ledger.filter(l => l.at.startsWith(day)).reduce((n, l) => n + l.usd, 0);
    }

    function requestGeneration(pid, req, actor = { kind: 'ceo' }) {
        assertCan(actor, 'ai.generate');
        if (!generators) throw err(501, 'Los generadores de IA no están conectados');
        const p = getProject(pid);
        const blocked = gate(p, 'ai.generate');
        if (blocked) throw err(409, blocked);
        if (!String(req.prompt || '').trim()) throw err(400, 'Falta el prompt');
        const est = generators.estimateCost(req);
        if (typeof est !== 'number' && !(Number(req.estimateUsd) > 0)) throw err(400, 'No hay tarifa conocida para este proveedor: indica estimateUsd (costo estimado en US$) para pedir la aprobación');
        const approval = { id: id('capr'), kind: 'ai.generate', request: req, estimateUsd: typeof est === 'number' ? +est.toFixed(2) : Number(req.estimateUsd), status: 'pending', requestedBy: actor.kind === 'ceo' ? 'CEO' : actor.agentId, at: now() };
        mutate(pid, x => { x.approvals.push(approval); });
        return approval;
    }

    function decideApproval(pid, approvalId, { decision }, actor = { kind: 'ceo' }) {
        if (actor.kind !== 'ceo') throw err(403, 'Solo el CEO aprueba gastos');
        const p = getProject(pid);
        const ap = p.approvals.find(a => a.id === approvalId);
        if (!ap || ap.status !== 'pending') throw err(404, 'Solicitud no encontrada o ya resuelta');
        if (decision === 'approve') {
            const projected = spentToday() + Number(ap.estimateUsd || 0);
            if (projected > dailyLimit) throw err(409, `Supera el límite diario de US$${dailyLimit} (hoy van US$${spentToday().toFixed(2)}). Sube CREATIVE_DAILY_BUDGET_USD si corresponde.`);
            const projectBudget = Number(p.brief.budgetUsd || 0);
            if (projectBudget && p.spend.spentUsd + Number(ap.estimateUsd || 0) > projectBudget) throw err(409, `Supera el presupuesto del proyecto (US$${projectBudget}).`);
        }
        mutate(pid, x => { const a = x.approvals.find(y => y.id === approvalId); a.status = decision === 'approve' ? 'approved' : 'rejected'; a.decidedAt = now(); if (decision === 'approve') x.spend.approvedUsd += Number(a.estimateUsd || 0); });
        if (decision === 'approve') return queue.enqueue('ai-generate', { projectId: pid, params: { approvalId }, label: `Generar con IA (${ap.request.provider || ''} ${ap.request.kind || ''})` });
        return { ok: true };
    }

    // ─── Trabajos de la cola ───────────────────────────────────
    queue.register('proxy', async ({ job, progress }) => {
        const p = getProject(job.projectId);
        const a = p.assets.find(x => x.id === job.params.assetId);
        progress(0.1, 'Creando proxy');
        const out = await engines.proxy(pdir(p.id, a.original), pdir(p.id, 'proxies', `${a.id}.mp4`));
        mutate(p.id, x => { x.assets.find(y => y.id === a.id).proxy = rel(p.id, out); });
        return { proxy: rel(p.id, out) };
    });

    queue.register('analyze', async ({ job, progress }) => {
        const p = getProject(job.projectId);
        const a = p.assets.find(x => x.id === job.params.assetId);
        const src = pdir(p.id, a.original);
        const dir = pdir(p.id, 'analysis', a.id);
        fs.mkdirSync(dir, { recursive: true });
        const result = { at: now() };
        const hasVideo = !!a.probe?.video;
        const hasAudio = !!a.probe?.audio;
        if (hasVideo) {
            progress(0.1, 'Detectando planos');
            const sc = await engines.scenes(src);
            const cuts = sc.cuts;
            const dur = a.probe.duration;
            // Sin cortes detectados = un solo plano de punta a punta.
            const scenes = sc.scenes?.length ? sc.scenes : [0, ...cuts].map((c, i, arr) => [c, arr[i + 1] ?? dur]);
            Object.assign(result, { sceneEngine: sc.engine, cuts, scenes, shots: scenes.length, averageShotSec: +(dur / scenes.length).toFixed(2), cutsPerMinute: +((cuts.length / dur) * 60).toFixed(1) });
            progress(0.35, 'Hoja de contacto y fotograma por plano');
            result.sheet = rel(p.id, await engines.contactSheet(src, path.join(dir, 'sheet.jpg'), { duration: dur }));
            const mids = scenes.slice(0, 24).map(([s, e]) => (s + e) / 2);
            result.sceneFrames = (await engines.frames(src, path.join(dir, 'scenes'), mids, { width: 360 })).map(f => ({ t: +f.t.toFixed(2), file: rel(p.id, f.file) }));
        }
        if (hasAudio) {
            progress(0.55, 'Midiendo audio');
            result.loudness = await engines.loudness(src);
            progress(0.65, 'Detectando tempo y golpes');
            result.beats = await engines.beats(src).catch(e => ({ error: e.message }));
            if (result.beats?.onsets) result.beats.onsets = result.beats.onsets.slice(0, 2000);
            const det = await engines.detectors(src, { hasAudio: true });
            result.silences = det.silence;
            if (hasVideo) { result.black = det.black; result.freeze = det.freeze; }
        }
        if (job.params.transcribe && hasAudio) {
            progress(0.8, 'Transcribiendo con Whisper');
            const captions = await engines.transcribe(src);
            fs.writeFileSync(path.join(dir, 'captions.json'), JSON.stringify(captions));
            result.transcript = captions.map(c => c.text).join('').trim().slice(0, 5000);
            result.captions = rel(p.id, path.join(dir, 'captions.json'));
        }
        fs.writeFileSync(path.join(dir, 'analysis.json'), JSON.stringify(result, null, 2));
        mutate(p.id, x => { x.assets.find(y => y.id === a.id).analysis = result; });
        return { shots: result.shots ?? null, bpm: result.beats?.bpm ?? null, loudness: result.loudness?.integrated ?? null };
    });

    /** Renderiza un overlay de motion (Remotion, alfa) para el timeline. */
    async function renderOverlay(p, o, { width, height, out, quality }, signal) {
        const item = library.get(o.libraryId);
        const params = { ...defaultsOf(item), ...o.params };
        const files = [];
        for (const prm of item.params || []) {
            if (prm.type === 'asset' && params[prm.key]) {
                const a = p.assets.find(x => x.id === params[prm.key]);
                if (a) files.push([prm.key, pdir(p.id, a.original)]); else params[prm.key] = '';
            }
        }
        const jobKey = `ov-${path.basename(out, '.mov')}-${Date.now().toString(36)}`;
        const staged = engines.stageForRemotion(jobKey, files.map(f => f[1]));
        for (const [key, abs] of files) params[key] = staged.map[abs];
        try {
            const composition = item.composition || 'LibraryPiece';
            const props = composition === 'LibraryPiece' ? { brandSlug: p.brandSlug, variant: item.variant, params, transparent: true, durationSec: o.duration, width, height } : { brandSlug: p.brandSlug };
            await engines.remotionRender({ composition, props, out, alpha: true, quality, scale: composition === 'LibraryPiece' ? 1 : width / 1080 }, { signal });
            return out;
        } finally { staged.cleanup(); }
    }

    queue.register('render-timeline', async ({ job, progress, signal }) => {
        const t0 = Date.now();
        const p = getProject(job.projectId);
        const quality = job.params.quality;
        const n = (p.versions || []).length + 1;
        const base = `v${String(n).padStart(2, '0')}-${quality === 'final' ? 'final' : 'preview'}`;
        const out = pdir(p.id, 'renders', `${base}.mp4`);
        const workDir = pdir(p.id, 'work', job.id);
        const assets = p.assets.map(a => withAbs(p, a));
        try {
            const res = await renderTimeline({
                timeline: p.timeline, assets, library, engines, workDir, out, quality, signal,
                renderOverlay: (o, opts) => renderOverlay(p, o, opts, signal),
                onProgress: (x, step) => progress(x * 0.92, step),
            });
            progress(0.94, 'Portada y hoja de contacto');
            const cover = await engines.thumbnail(out, pdir(p.id, 'renders', `${base}.cover.jpg`), { at: Math.min(1.2, res.duration / 3), width: 720 });
            const sheet = await engines.contactSheet(out, pdir(p.id, 'renders', `${base}.sheet.jpg`), { duration: res.duration });
            const seconds = Math.round((Date.now() - t0) / 100) / 10;
            const version = {
                id: id('cver'), n, kind: quality === 'final' ? 'final' : 'preview', file: rel(p.id, out), cover: rel(p.id, cover), sheet: rel(p.id, sheet),
                duration: res.duration, width: res.width, height: res.height, cutTimes: res.cutTimes, status: 'pending_review', qa: null, feedback: [],
                timelineSnapshot: JSON.parse(JSON.stringify(p.timeline)), renderSeconds: seconds, costUsd: 0, createdAt: now(), jobId: job.id,
            };
            mutate(p.id, x => {
                x.versions.push(version);
                for (const k of ['editing', 'motion_graphics', 'sound_design', 'asset_production']) if (['ready', 'in_progress', 'pending', 'changes_requested'].includes(x.stages[k].status)) x.stages[k].status = 'review';
                if (quality === 'final' && ['ready', 'pending', 'in_progress'].includes(x.stages.rendering.status)) x.stages.rendering.status = 'review';
            });
            learning.record('cost_time', { project: p, title: `Render ${version.kind} v${n}: ${seconds}s`, content: `Render ${quality} de ${res.duration.toFixed(1)} s de video en ${seconds} s de máquina (Mac M4). ${p.timeline.clips.length} planos, ${p.timeline.overlays.length} overlays. Costo de API: US$0.` });
            queue.enqueue('qa', { projectId: p.id, params: { versionId: version.id }, label: `QA v${n}` });
            return { versionId: version.id, file: version.file, seconds };
        } catch (e) {
            if (!e.cancelled) learning.record('error_solution', { project: p, title: `Falló un render ${quality}`, content: `Error: ${e.message.slice(0, 800)}\nSolución: pendiente (revisar el timeline o el motor).` });
            throw e;
        } finally { fs.rmSync(workDir, { recursive: true, force: true }); }
    });

    queue.register('qa', async ({ job, progress }) => {
        const p = getProject(job.projectId);
        const v = p.versions.find(x => x.id === job.params.versionId);
        progress(0.1, 'Midiendo y revisando fotogramas');
        const music = p.assets.find(a => a.id === p.timeline.audio?.musicAssetId);
        const grid = music?.analysis?.beats?.grid || [];
        const target = { width: v.width, height: v.height, fps: p.timeline.format.fps, loudness: p.timeline.audio.loudness ?? -14 };
        const result = await qa.review(pdir(p.id, v.file), {
            target, brandSummary: brandSummary(p.brandSlug), cutTimes: v.cutTimes || [], beatGrid: grid,
            brief: [p.brief.objective, p.brief.message, p.docs.concept?.slice?.(0, 1200)].filter(Boolean).join('\n'),
        }, { workDir: pdir(p.id, 'analysis', `qa-${v.id}`) });
        result.sheet = rel(p.id, result.sheet);
        result.frames = result.frames.map(f => rel(p.id, f));
        mutate(p.id, x => {
            const vv = x.versions.find(y => y.id === v.id);
            vv.qa = result;
            if (x.stages.qa.status !== 'approved' && ['ready', 'in_progress', 'pending'].includes(x.stages.qa.status)) x.stages.qa.status = 'review';
        });
        if (result.fixes.length && !result.passed) learning.record('error_solution', { project: p, title: `QA v${v.n}: ${result.average ?? '—'}/10`, content: `Problemas detectados:\n- ${result.fixes.join('\n- ')}` });
        return { average: result.average, passed: result.passed, pending: result.pending };
    });

    queue.register('export-timeline', async ({ job }) => {
        const p = getProject(job.projectId);
        const assets = p.assets.map(a => withAbs(p, a));
        const stamp = now().slice(0, 16).replace(/[:T]/g, '-');
        if (job.params.format === 'edl') {
            const out = pdir(p.id, 'exports', `${stamp}-${safeName(p.title)}.edl`);
            fs.writeFileSync(out, toEdl(p.timeline, { assets, library, title: p.title }));
            mutate(p.id, x => { x.exports.push({ id: id('cexp'), format: 'edl', file: rel(p.id, out), at: now() }); });
            return { file: rel(p.id, out) };
        }
        const out = pdir(p.id, 'exports', `${stamp}-${safeName(p.title)}.otio`);
        const info = await engines.otioExport(toOtioSpec(p.timeline, { assets, library, title: p.title }), out);
        mutate(p.id, x => { x.exports.push({ id: id('cexp'), format: 'otio', file: rel(p.id, out), at: now(), info }); });
        return { file: rel(p.id, out), info };
    });

    queue.register('export-format', async ({ job, progress }) => {
        const p = getProject(job.projectId);
        const v = p.versions.find(x => x.id === job.params.versionId);
        const preset = EXPORT_PRESETS[job.params.format];
        const src = pdir(p.id, v.file);
        const out = pdir(p.id, 'exports', `v${String(v.n).padStart(2, '0')}-${job.params.format}.${preset.ext}`);
        progress(0.1, preset.label);
        let args;
        if (preset.gif) {
            args = ['-y', '-v', 'error', '-i', src, '-vf', 'fps=12,scale=480:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer', out];
        } else if (preset.keep) {
            args = ['-y', '-v', 'error', '-i', src, ...preset.vcodec, ...preset.acodec, out];
        } else if (preset.blurPad) {
            const { w, h } = preset;
            args = ['-y', '-v', 'error', '-i', src, '-filter_complex', `[0:v]split[a][b];[a]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=40,eq=brightness=-0.08[bg];[b]scale=${w}:${h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v]`, '-map', '[v]', '-map', '0:a?', ...preset.vcodec, ...preset.acodec, '-movflags', '+faststart', out];
        } else {
            const { w, h } = preset;
            args = ['-y', '-v', 'error', '-i', src, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`, ...preset.vcodec, ...preset.acodec, '-movflags', '+faststart', out];
        }
        await engines.run('ffmpeg', args);
        const probe = await engines.probe(out).catch(() => null);
        mutate(p.id, x => { x.exports.push({ id: id('cexp'), format: job.params.format, label: preset.label, versionId: v.id, file: rel(p.id, out), at: now(), size: fs.statSync(out).size, probe }); });
        return { file: rel(p.id, out) };
    });

    queue.register('ai-generate', async ({ job, progress }) => {
        const p = getProject(job.projectId);
        const ap = p.approvals.find(a => a.id === job.params.approvalId);
        if (ap?.status !== 'approved') throw new Error('La generación no está aprobada');
        const outDir = pdir(p.id, 'work', `ai-${job.id}`);
        fs.mkdirSync(outDir, { recursive: true });
        const res = await generators.runGeneration({ ...ap.request, outDir, baseName: `ai-${ap.id}`, geminiApiKey: process.env.GEMINI_API_KEY, onProgress: (x, s) => progress(x, s) });
        const files = (Array.isArray(res) ? res : res?.files || res?.outputs || []).map(f => (typeof f === 'string' ? f : f.path || f.file)).filter(Boolean);
        const imported = [];
        for (const f of files) imported.push(await importAsset(p.id, { tmpPath: f, name: path.basename(f), source: 'ai', origin: `${ap.request.provider}/${ap.request.model || ap.request.kind}`, license: 'Generado por IA (revisar términos del proveedor)', tags: ['ia'] }));
        const usd = Number(res?.costUsd ?? ap.estimateUsd ?? 0);
        store.update(s => { s.ledger.push({ at: now(), projectId: p.id, usd, what: `${ap.request.provider} ${ap.request.kind}`, approvalId: ap.id }); });
        mutate(p.id, x => { x.spend.spentUsd += usd; });
        fs.rmSync(outDir, { recursive: true, force: true });
        return { assets: imported.map(a => a.id), usd };
    });

    queue.register('comfy-generate', async ({ job }) => {
        const outDir = pdir(job.projectId, 'work', `comfy-${job.id}`);
        const files = await engines.comfyRun(job.params.workflow, outDir);
        const imported = [];
        for (const f of files) imported.push(await importAsset(job.projectId, { tmpPath: f, name: path.basename(f), source: 'comfyui', origin: process.env.COMFYUI_URL, license: 'Generado localmente (revisar licencia del modelo)', tags: ['ia', 'comfyui'] }));
        fs.rmSync(outDir, { recursive: true, force: true });
        return { assets: imported.map(a => a.id) };
    });

    queue.register('library-preview', async ({ job, progress, signal }) => {
        const ids = job.params.ids?.length ? job.params.ids : library.list().filter(it => !it.preview).map(it => it.id);
        const brand = job.params.brandSlug || 'the-room';
        const work = path.join(dataDir, 'library', 'work', job.id);
        fs.mkdirSync(work, { recursive: true });
        const done = [], failed = [];
        // Dos tramos del demo (o barras de prueba) como material base de transiciones y filtros.
        const base = async (name, at) => {
            const out = path.join(work, `${name}.mkv`);
            const input = demoClip ? ['-ss', String(at), '-t', '2.2', '-i', demoClip] : ['-f', 'lavfi', '-t', '2.2', '-i', `testsrc2=s=540x960:r=30`];
            await engines.run('ffmpeg', ['-y', '-v', 'error', ...input, '-vf', 'scale=540:960:force_original_aspect_ratio=increase,crop=540:960,fps=30,setsar=1,format=yuv420p', '-an', '-c:v', 'libx264', '-crf', '20', out]);
            return out;
        };
        const A = await base('a', 1.5), B = await base('b', 8);
        try {
            // Motion (Remotion) en un solo lote: se empaqueta una vez para todas las piezas.
            const motion = ids.map(x => library.get(x)).filter(it => it.engine === 'remotion');
            if (motion.length) {
                const specs = motion.map(item => {
                    const outBase = path.join(library.previewDir, item.id);
                    for (const ext of ['mp4', 'png', 'wav', 'jpg']) fs.rmSync(`${outBase}.${ext}`, { force: true });
                    const params = defaultsOf(item);
                    const composition = item.composition || 'LibraryPiece';
                    return { composition, props: composition === 'LibraryPiece' ? { brandSlug: brand, variant: item.variant, params, transparent: false, durationSec: params.durationSec || 3 } : { brandSlug: brand }, out: `${outBase}.mp4`, quality: 'draft', scale: 0.5 };
                });
                const share = motion.length / ids.length;
                progress(0, `Motion: ${motion.length} piezas en un lote`);
                const results = await engines.remotionRenderBatch(specs, { signal, onProgress: f => progress(f * share, `Motion: ${Math.round(f * motion.length)}/${motion.length}`) });
                results.forEach((r, i) => (r.ok ? done.push(motion[i].id) : failed.push({ id: motion[i].id, error: r.error })));
            }
            const rest = ids.filter(x => library.get(x).engine !== 'remotion');
            for (const [i, itemId] of rest.entries()) {
                if (signal.aborted) throw Object.assign(new Error('Cancelado'), { cancelled: true });
                const item = library.get(itemId);
                progress((ids.length - rest.length + i) / ids.length, `Preview: ${item.name}`);
                try {
                    const outBase = path.join(library.previewDir, item.id);
                    for (const ext of ['mp4', 'png', 'wav', 'jpg']) fs.rmSync(`${outBase}.${ext}`, { force: true });
                    if (item.category === 'transition') {
                        const d = defaultsOf(item).duration || 0.45;
                        const fc = item.xfade ? `[0:v][1:v]xfade=transition=${item.xfade}:duration=${d}:offset=${(2.2 - d).toFixed(2)}[v]` : '[0:v][1:v]concat=n=2:v=1:a=0[v]';
                        await engines.run('ffmpeg', ['-y', '-v', 'error', '-i', A, '-i', B, '-filter_complex', fc, '-map', '[v]', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${outBase}.mp4`]);
                    } else if (['lut', 'colorPreset', 'vfx'].includes(item.category)) {
                        // Antes / después lado a lado.
                        const f = library.clipFilter(item, {});
                        await engines.run('ffmpeg', ['-y', '-v', 'error', '-i', A, '-filter_complex', `[0:v]split[o][g];[g]${f}[gg];[o]scale=270:480[o2];[gg]scale=270:480[g2];[o2][g2]hstack[v]`, '-map', '[v]', '-c:v', 'libx264', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${outBase}.mp4`]);
                    } else if (item.category === 'sfx') {
                        const p = defaultsOf(item);
                        await engines.run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', sfxFilter(item.id, p.durationSec), '-af', `volume=${p.gain}dB`, '-ar', '48000', '-ac', '2', `${outBase}.wav`]);
                        await engines.run('ffmpeg', ['-y', '-v', 'error', '-i', `${outBase}.wav`, '-filter_complex', 'showwavespic=s=600x160:colors=0xf43f5e', '-frames:v', '1', `${outBase}.png`]);
                    } else if (item.category === 'style') {
                        const b = item.bundle;
                        const filters = [b.lut && library.clipFilter(library.get(b.lut), b.lutIntensity ? { intensity: b.lutIntensity } : {}), b.colorPreset && library.clipFilter(library.get(b.colorPreset), {}), ...(b.vfx || []).map(v => library.clipFilter(library.get(v), {}))].filter(Boolean);
                        const tr = library.get(b.transition);
                        const join = tr.xfade ? `xfade=transition=${tr.xfade}:duration=0.4:offset=1.8` : 'concat=n=2:v=1:a=0';
                        await engines.run('ffmpeg', ['-y', '-v', 'error', '-i', A, '-i', B, '-filter_complex', `[0:v][1:v]${join}[j];[j]${filters.join(',') || 'null'}[v]`, '-map', '[v]', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${outBase}.mp4`]);
                    }
                    done.push(item.id);
                } catch (e) { failed.push({ id: item.id, error: e.message.slice(0, 300) }); }
            }
        } finally { fs.rmSync(work, { recursive: true, force: true }); }
        return { done: done.length, failed };
    });

    // Al arrancar se reencola lo interrumpido.
    queue.recover();

    return {
        store, engines, library, queue, learning, qa,
        listProjects, getProject: pid => view(getProject(pid)), rawProject: getProject, createProject, updateProject, archiveProject, refreshMemory, updateStage,
        importAsset, verifyOriginals, tagAsset, analyzeAsset, setTimeline, autoAssemble, syncToMusic, render, runQa, reviewVersion, exportProject,
        saveTemplate, listTemplates, applyTemplate, launchPreproduction, syncMission, requestGeneration, decideApproval, projectFile, spentToday,
        dailyLimit, agents: CREATIVE_AGENTS, agentById, stages: STAGES, exportPresets: EXPORT_PRESETS, projectTypes: PROJECT_TYPES,
    };
}
