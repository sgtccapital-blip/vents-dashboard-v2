// Cola de procesamiento del Creative Studio: trabajos persistidos (sobreviven reinicios), uno o pocos
// a la vez (los renders usan toda la máquina), con progreso, log, cancelación y registro de tiempos.
const MAX_LOG = 60;
const KEEP_FINISHED = 300;

export function createQueue({ store, concurrency = 1, onChange = () => {}, log = console }) {
    const handlers = new Map();
    const running = new Map(); // jobId → AbortController
    let draining = false;

    const now = () => new Date().toISOString();
    const findJob = (s, id) => s.jobs.find(j => j.id === id);

    function register(type, handler) { handlers.set(type, handler); }

    function enqueue(type, { projectId = null, params = {}, label = '', by = 'CEO', priority = 0 } = {}) {
        if (!handlers.has(type)) throw Object.assign(new Error(`Tipo de trabajo desconocido: ${type}`), { status: 400 });
        const job = { id: `cjob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, type, projectId, params, label: label || type, by, priority, status: 'queued', progress: 0, step: 'En cola', log: [], createdAt: now() };
        store.update(s => {
            s.jobs.unshift(job);
            const done = s.jobs.filter(j => ['done', 'failed', 'cancelled'].includes(j.status));
            if (done.length > KEEP_FINISHED) { const drop = new Set(done.slice(KEEP_FINISHED).map(j => j.id)); s.jobs = s.jobs.filter(j => !drop.has(j.id)); }
        });
        onChange('job_queued', job);
        setImmediate(drain);
        return job;
    }

    function patch(id, fn) {
        let out = null;
        store.update(s => { const j = findJob(s, id); if (j) { fn(j); out = { ...j }; } });
        if (out) onChange('job_updated', out);
        return out;
    }

    async function drain() {
        if (draining) return;
        draining = true;
        try {
            while (running.size < concurrency) {
                const next = store.get().jobs.filter(j => j.status === 'queued').sort((a, b) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt))[0];
                if (!next) break;
                start(next.id);
            }
        } finally { draining = false; }
    }

    function start(id) {
        const ctrl = new AbortController();
        running.set(id, ctrl);
        const job = patch(id, j => { j.status = 'running'; j.startedAt = now(); j.step = 'Empezando'; });
        const handler = handlers.get(job.type);
        const ctx = {
            job, signal: ctrl.signal,
            progress: (p, step) => patch(id, j => { j.progress = Math.max(0, Math.min(1, Number(p) || 0)); if (step) { j.step = step; j.log = [...j.log, `${now().slice(11, 19)} ${step}`].slice(-MAX_LOG); } }),
            log: line => patch(id, j => { j.log = [...j.log, `${now().slice(11, 19)} ${line}`].slice(-MAX_LOG); }),
        };
        Promise.resolve()
            .then(() => handler(ctx))
            .then(result => patch(id, j => { j.status = 'done'; j.progress = 1; j.step = 'Listo'; j.result = result ?? null; j.finishedAt = now(); j.seconds = Math.round((Date.parse(j.finishedAt) - Date.parse(j.startedAt)) / 100) / 10; }))
            .catch(err => patch(id, j => {
                j.status = err.cancelled ? 'cancelled' : 'failed'; j.error = err.message; j.finishedAt = now(); j.step = err.cancelled ? 'Cancelado' : 'Falló';
                j.log = [...j.log, `${now().slice(11, 19)} ✗ ${err.message}`].slice(-MAX_LOG);
                if (!err.cancelled) log.warn?.(`[creative] Trabajo ${j.type} ${id} falló: ${err.message}`);
            }))
            .finally(() => { running.delete(id); setImmediate(drain); });
    }

    function cancel(id) {
        const ctrl = running.get(id);
        if (ctrl) { ctrl.abort(); return true; }
        return !!patch(id, j => { if (j.status === 'queued') { j.status = 'cancelled'; j.step = 'Cancelado'; j.finishedAt = now(); } });
    }

    /** Al arrancar: lo que quedó corriendo se reencola (se interrumpió con el servidor). */
    function recover() {
        store.update(s => { for (const j of s.jobs) if (j.status === 'running') { j.status = 'queued'; j.step = 'Reencolado tras reinicio'; j.progress = 0; } });
        setImmediate(drain);
    }

    function list({ projectId, limit = 50 } = {}) { return store.get().jobs.filter(j => !projectId || j.projectId === projectId).slice(0, limit); }
    const get = id => store.get().jobs.find(j => j.id === id) || null;

    /** Espera a que un trabajo termine (para pruebas y para encadenar desde scripts). */
    function wait(id, { timeoutMs = 30 * 60 * 1000 } = {}) {
        return new Promise((resolve, reject) => {
            const t0 = Date.now();
            const tick = () => {
                const j = get(id);
                if (!j) return reject(new Error('Trabajo no encontrado'));
                if (['done', 'failed', 'cancelled'].includes(j.status)) return resolve(j);
                if (Date.now() - t0 > timeoutMs) return reject(new Error('Tiempo de espera agotado'));
                setTimeout(tick, 500);
            };
            tick();
        });
    }

    return { register, enqueue, cancel, recover, list, get, wait, isRunning: id => running.has(id), types: () => [...handlers.keys()] };
}
