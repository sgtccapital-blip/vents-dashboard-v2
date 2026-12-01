// Creative Studio: producción audiovisual multiagente (proyectos, assets, timeline, biblioteca,
// cola de render, QA, agentes y motores). Backend: src/services/creativeStudio/.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Film, Library, ListChecks, Bot, Cpu, ShieldCheck, Plus, Upload, Wand2, Music, Play, Check, X, RefreshCw, Download, Sparkles, FolderInput, Scissors } from 'lucide-react';
import { creativeApi as api } from '../lib/creativeApi';
import './CreativeStudio.css';

const TABS = [
    ['projects', 'Proyectos', Clapperboard], ['library', 'Biblioteca', Library], ['queue', 'Cola de render', ListChecks],
    ['agents', 'Agentes', Bot], ['engines', 'Motores', Cpu], ['security', 'Seguridad', ShieldCheck],
];
const STATUS_LABEL = { pending: 'Pendiente', ready: 'Lista', in_progress: 'En curso', review: 'En revisión', approved: 'Aprobada', changes_requested: 'Cambios', skipped: 'Omitida' };
const DECISION = { integrated: 'Integrado', adapter: 'Adaptador', reference: 'Referencia', deferred: 'Diferido', rejected: 'Descartado' };
const fmtSec = s => (s == null ? '—' : `${Number(s).toFixed(1)} s`);

function useOverview() {
    const [ov, setOv] = useState(null);
    const [error, setError] = useState('');
    const load = useCallback(() => api.overview().then(setOv).catch(e => setError(e.message)), []);
    useEffect(() => { load(); }, [load]);
    return { ov, error, reload: load };
}

export default function CreativeStudio() {
    const [tab, setTab] = useState('projects');
    const [openId, setOpenId] = useState(null);
    const { ov, error, reload } = useOverview();
    return (
        <div className="cs">
            <header className="cs-head">
                <div>
                    <h1><Film size={22} /> Creative Studio</h1>
                    <p>Producción audiovisual operada por 15 agentes: brief → concepto → guion → storyboard → edición, motion y sonido en paralelo → QA → aprobación → render → entrega.</p>
                </div>
                {ov && <div className="cs-budget">Gasto IA hoy <b>US${ov.budget.spentTodayUsd}</b> / {ov.budget.dailyUsd}</div>}
            </header>
            <nav className="cs-tabs">
                {TABS.map(t => { const [k, label, TabIcon] = t; return <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k !== 'projects') setOpenId(null); }}><TabIcon size={15} /> {label}</button>; })}
            </nav>
            {error && <div className="cs-error">{error}</div>}
            {!ov ? <div className="cs-empty">Cargando…</div> : (
                <>
                    {tab === 'projects' && (openId ? <ProjectView id={openId} ov={ov} onBack={() => setOpenId(null)} /> : <ProjectList ov={ov} onOpen={setOpenId} />)}
                    {tab === 'library' && <LibraryTab ov={ov} />}
                    {tab === 'queue' && <QueueTab />}
                    {tab === 'agents' && <AgentsTab ov={ov} />}
                    {tab === 'engines' && <EnginesTab ov={ov} reload={reload} />}
                    {tab === 'security' && <SecurityTab />}
                </>
            )}
        </div>
    );
}

// ─── Proyectos ────────────────────────────────────────────────
function ProjectList({ ov, onOpen }) {
    const [list, setList] = useState(null);
    const [form, setForm] = useState({ title: '', brandSlug: ov.brands[0]?.slug || 'arrive', type: 'reel', aspect: '9:16', objective: '' });
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => { api.projects().then(r => setList(r.projects)).catch(e => setErr(e.message)); }, []);
    const create = async () => {
        setBusy(true); setErr('');
        try {
            const p = await api.create({ title: form.title, brandSlug: form.brandSlug, type: form.type, aspect: form.aspect, brief: { objective: form.objective } });
            onOpen(p.id);
        } catch (e) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <div className="cs-col">
            <section className="cs-card">
                <h3><Plus size={16} /> Nuevo proyecto</h3>
                <div className="cs-form">
                    <input placeholder="Título (ej. Teaser Noche de Estreno)" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
                    <select value={form.brandSlug} onChange={e => setForm({ ...form, brandSlug: e.target.value })}>{ov.brands.map(b => <option key={b.slug} value={b.slug}>{b.name || b.slug}</option>)}</select>
                    <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{ov.projectTypes.map(t => <option key={t}>{t}</option>)}</select>
                    <select value={form.aspect} onChange={e => setForm({ ...form, aspect: e.target.value })}>{['9:16', '4:5', '1:1', '16:9'].map(a => <option key={a}>{a}</option>)}</select>
                    <input className="wide" placeholder="Objetivo del brief" value={form.objective} onChange={e => setForm({ ...form, objective: e.target.value })} />
                    <button className="cs-btn primary" disabled={busy || !form.title.trim()} onClick={create}>{busy ? 'Creando…' : 'Crear'}</button>
                </div>
                {err && <div className="cs-error">{err}</div>}
            </section>
            {!list ? <div className="cs-empty">Cargando proyectos…</div> : !list.length ? <div className="cs-empty">Todavía no hay proyectos.</div> : (
                <div className="cs-grid">
                    {list.map(p => (
                        <button key={p.id} className="cs-proj" onClick={() => onOpen(p.id)}>
                            <div className="cs-proj-cover">{p.cover ? <img src={p.cover} alt="" /> : <Film size={28} />}</div>
                            <div className="cs-proj-body">
                                <b>{p.title}</b>
                                <span>{p.brandSlug} · {p.type} · {p.aspect}</span>
                                <span>{p.assets} assets · {p.versions} versiones{p.lastQa != null ? ` · QA ${p.lastQa}` : ''}</span>
                                <span className="cs-faint">{p.activeStages.join(', ') || 'sin etapas activas'}</span>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function ProjectView({ id, ov, onBack }) {
    const [p, setP] = useState(null);
    const [err, setErr] = useState('');
    const [msg, setMsg] = useState('');
    const timer = useRef(null);
    const load = useCallback(() => api.project(id).then(setP).catch(e => setErr(e.message)), [id]);
    useEffect(() => { load(); }, [load]);
    // Mientras haya trabajos en curso, se refresca solo.
    useEffect(() => {
        clearTimeout(timer.current);
        if (p?.jobs?.some(j => ['queued', 'running'].includes(j.status))) timer.current = setTimeout(load, 2500);
        return () => clearTimeout(timer.current);
    }, [p, load]);
    const act = async (fn, ok) => {
        setErr(''); setMsg('');
        try { const r = await fn(); if (ok) setMsg(typeof ok === 'function' ? ok(r) : ok); await load(); return r; } catch (e) { setErr(e.message); return null; }
    };
    if (!p) return <div className="cs-empty">{err || 'Cargando…'}</div>;
    return (
        <div className="cs-col">
            <div className="cs-row between">
                <button className="cs-btn ghost" onClick={onBack}>← Proyectos</button>
                <div className="cs-faint">{p.brandSlug} · {p.type} · {p.timeline.format.aspect} · gastado US${p.spend.spentUsd.toFixed(2)}</div>
            </div>
            <h2 className="cs-title">{p.title}</h2>
            {err && <div className="cs-error" onClick={() => setErr('')}>{err}</div>}
            {msg && <div className="cs-ok" onClick={() => setMsg('')}>{msg}</div>}
            <Stages p={p} ov={ov} act={act} />
            <div className="cs-two">
                <BriefPanel p={p} act={act} />
                <MemoryPanel p={p} act={act} />
            </div>
            <PreproPanel p={p} act={act} />
            <AssetsPanel p={p} act={act} />
            <TimelinePanel p={p} ov={ov} act={act} />
            <VersionsPanel p={p} ov={ov} act={act} />
            <AiPanel p={p} act={act} />
            <JobsMini jobs={p.jobs} />
        </div>
    );
}

function Stages({ p, ov, act }) {
    const [sel, setSel] = useState(null);
    const [notes, setNotes] = useState('');
    return (
        <section className="cs-card">
            <h3>Flujo de producción</h3>
            <div className="cs-stages">
                {ov.stages.map(s => {
                    const st = p.stages[s.key];
                    return <button key={s.key} className={`cs-stage st-${st.status} ${sel === s.key ? 'sel' : ''}`} onClick={() => setSel(sel === s.key ? null : s.key)} title={s.owners.join(', ')}>
                        <b>{s.label}</b><span>{STATUS_LABEL[st.status]}</span>
                    </button>;
                })}
            </div>
            {sel && (
                <div className="cs-row">
                    <input className="wide" placeholder="Notas (obligatorias para pedir cambios)" value={notes} onChange={e => setNotes(e.target.value)} />
                    {['in_progress', 'review', 'approved', 'changes_requested', 'skipped'].map(s => <button key={s} className="cs-btn" onClick={() => act(() => api.stage(p.id, sel, s, notes), `${sel}: ${STATUS_LABEL[s]}`).then(() => setNotes(''))}>{STATUS_LABEL[s]}</button>)}
                </div>
            )}
            <p className="cs-faint">Las etapas sin dependencia corren en paralelo (asset production, motion graphics y sound design después del storyboard). El render final exige concepto y preview aprobados.</p>
        </section>
    );
}

function BriefPanel({ p, act }) {
    const [b, setB] = useState(p.brief);
    const [srcBrief, setSrcBrief] = useState(p.brief);
    if (srcBrief !== p.brief) { setSrcBrief(p.brief); setB(p.brief); }
    const F = (k, label, area) => (
        <label className="cs-field"><span>{label}</span>{area ? <textarea rows={2} value={b[k] || ''} onChange={e => setB({ ...b, [k]: e.target.value })} /> : <input value={b[k] || ''} onChange={e => setB({ ...b, [k]: e.target.value })} />}</label>
    );
    return (
        <section className="cs-card">
            <h3>Brief</h3>
            {F('objective', 'Objetivo', true)}{F('audience', 'Audiencia')}{F('message', 'Mensaje', true)}{F('deliverables', 'Entregables')}{F('references', 'Referencias', true)}
            <div className="cs-row">{F('deadline', 'Fecha límite')}{F('budgetUsd', 'Presupuesto IA (US$)')}</div>
            <button className="cs-btn" onClick={() => act(() => api.update(p.id, { brief: { ...b, budgetUsd: Number(b.budgetUsd) || 0 } }), 'Brief guardado')}>Guardar brief</button>
        </section>
    );
}

function MemoryPanel({ p, act }) {
    const ctx = p.memory?.context;
    return (
        <section className="cs-card">
            <div className="cs-row between"><h3>Memoria (RAG)</h3><button className="cs-btn ghost" onClick={() => act(() => api.refreshMemory(p.id), 'Memoria actualizada')}><RefreshCw size={13} /></button></div>
            {!ctx?.results?.length ? <p className="cs-faint">{ctx?.mode === 'off' ? 'El RAG no está disponible.' : 'Sin aprendizajes previos para esta marca o tipo todavía.'}</p> : (
                <ul className="cs-mem">{ctx.results.map((r, i) => <li key={r.id || i}><b>{r.title}</b><span>{r.snippet}</span></li>)}</ul>
            )}
        </section>
    );
}

function PreproPanel({ p, act }) {
    const docs = [['concept', 'Concepto'], ['script', 'Guion'], ['storyboardText', 'Storyboard'], ['shotListText', 'Shot list']];
    return (
        <section className="cs-card">
            <div className="cs-row between">
                <h3>Preproducción con agentes</h3>
                <div className="cs-row">
                    {!p.missionId ? <button className="cs-btn primary" onClick={() => act(() => api.preproduction(p.id), 'Misión creada en AI Office: Creative Director → Scriptwriter → Storyboard Artist → Cinematographer')}><Bot size={14} /> Lanzar preproducción</button>
                        : <button className="cs-btn" onClick={() => act(() => api.syncMission(p.id), 'Entregas sincronizadas')}><RefreshCw size={14} /> Traer entregas</button>}
                </div>
            </div>
            {p.mission && <div className="cs-row">{p.mission.map(m => <span key={m.taskId} className={`cs-pill st-${m.status}`}>{m.step}. {m.agent} — {m.status}</span>)}</div>}
            <p className="cs-faint">Cada paso se aprueba en AI Office HQ (o avanza solo si lo configuras). Las entregas llenan estos documentos.</p>
            <div className="cs-docs">{docs.map(([k, l]) => p.docs[k] ? <details key={k}><summary>{l}</summary><pre>{p.docs[k]}</pre></details> : null)}</div>
        </section>
    );
}

function AssetsPanel({ p, act }) {
    const [pathIn, setPathIn] = useState('');
    const [verify, setVerify] = useState(null);
    const fileRef = useRef(null);
    return (
        <section className="cs-card">
            <div className="cs-row between">
                <h3>Assets ({p.assets.length})</h3>
                <div className="cs-row">
                    <input ref={fileRef} type="file" multiple hidden onChange={e => e.target.files.length && act(() => api.upload(p.id, e.target.files), r => `${r.assets.length} archivo(s) importados (originales de solo lectura)`)} />
                    <button className="cs-btn" onClick={() => fileRef.current.click()}><Upload size={14} /> Subir</button>
                    <input placeholder="o ruta en content-dna/…" value={pathIn} onChange={e => setPathIn(e.target.value)} />
                    <button className="cs-btn" disabled={!pathIn} onClick={() => act(() => api.importPath(p.id, pathIn), 'Importado').then(() => setPathIn(''))}><FolderInput size={14} /></button>
                    <button className="cs-btn ghost" onClick={async () => setVerify(await act(() => api.verify(p.id)))}>Verificar originales</button>
                </div>
            </div>
            {verify && <div className={verify.ok ? 'cs-ok' : 'cs-error'}>{verify.ok ? `Los ${verify.assets.length} originales están intactos (SHA-256).` : `Problemas: ${verify.assets.filter(a => !a.ok).map(a => `${a.name} (${a.problem})`).join(', ')}`}</div>}
            <div className="cs-assets">
                {p.assets.map(a => (
                    <div key={a.id} className="cs-asset">
                        <div className="cs-asset-thumb">{a.thumbUrl ? <img src={a.thumbUrl} alt="" /> : a.kind === 'audio' ? <Music size={22} /> : <Film size={22} />}<span>{a.kind}</span></div>
                        <b title={a.name}>{a.name}</b>
                        <span>{a.probe?.duration ? fmtSec(a.probe.duration) : ''}{a.probe?.video ? ` · ${a.probe.video.width}×${a.probe.video.height}` : ''}</span>
                        {a.analysis ? <span className="cs-faint">{a.analysis.shots ? `${a.analysis.shots} planos (${a.analysis.sceneEngine}) · ` : ''}{a.analysis.beats?.bpm ? `${a.analysis.beats.bpm} BPM · ` : ''}{a.analysis.loudness?.integrated != null ? `${a.analysis.loudness.integrated} LUFS` : ''}</span> : null}
                        {a.analysis?.transcript && <details><summary>Transcripción</summary><p>{a.analysis.transcript}</p></details>}
                        {a.sheetUrl && <a href={a.sheetUrl} target="_blank" rel="noreferrer">Hoja de contacto</a>}
                        {['video', 'audio'].includes(a.kind) && <div className="cs-row"><button className="cs-btn tiny" onClick={() => act(() => api.analyze(p.id, a.id, false), 'Análisis en cola')}>Analizar</button><button className="cs-btn tiny" onClick={() => act(() => api.analyze(p.id, a.id, true), 'Análisis + transcripción en cola')}>+ Whisper</button></div>}
                    </div>
                ))}
            </div>
        </section>
    );
}

function TimelinePanel({ p, ov, act }) {
    const [lib, setLib] = useState([]);
    const [tl, setTl] = useState(p.timeline);
    const [auto, setAuto] = useState({ style: p.timeline.style || '', musicAssetId: p.timeline.audio.musicAssetId || '', targetSec: 15, headline: '' });
    const [tpls, setTpls] = useState([]);
    useEffect(() => { api.library().then(r => setLib(r.items)); api.templates().then(r => setTpls(r.templates)); }, []);
    const [srcTl, setSrcTl] = useState(p.timeline);
    if (srcTl !== p.timeline) { setSrcTl(p.timeline); setTl(p.timeline); }
    const by = cat => lib.filter(i => i.category === cat);
    const media = p.assets.filter(a => ['video', 'image'].includes(a.kind));
    const audio = p.assets.filter(a => a.kind === 'audio' || (a.kind === 'video' && a.probe?.audio));
    const setClip = (i, patch) => setTl({ ...tl, clips: tl.clips.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
    const setOv = (i, patch) => setTl({ ...tl, overlays: tl.overlays.map((o, k) => (k === i ? { ...o, ...patch } : o)) });
    const motion = lib.filter(i => i.engine === 'remotion');
    const info = p.timelineInfo;
    return (
        <section className="cs-card">
            <h3><Scissors size={16} /> Timeline</h3>
            <div className="cs-row">
                <select value={auto.style} onChange={e => setAuto({ ...auto, style: e.target.value })}><option value="">Sin estilo</option>{by('style').map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <select value={auto.musicAssetId} onChange={e => setAuto({ ...auto, musicAssetId: e.target.value })}><option value="">Sin música</option>{audio.map(a => <option key={a.id} value={a.id}>{a.name}{a.analysis?.beats?.bpm ? ` (${a.analysis.beats.bpm} BPM)` : ''}</option>)}</select>
                <label className="cs-inline">Duración <input type="number" value={auto.targetSec} onChange={e => setAuto({ ...auto, targetSec: Number(e.target.value) })} /> s</label>
                <input placeholder="Titular de entrada" value={auto.headline} onChange={e => setAuto({ ...auto, headline: e.target.value })} />
                <button className="cs-btn primary" onClick={() => act(() => api.autoAssemble(p.id, { ...auto, style: auto.style || null, musicAssetId: auto.musicAssetId || null }), r => `Primer corte: ${r.timeline.clips.length} planos${r.beatSynced ? `, ${r.beatSynced} cortes movidos al pulso` : ''}`)}><Wand2 size={14} /> Montaje automático</button>
                {tl.audio.musicAssetId && <button className="cs-btn" onClick={() => act(() => api.syncMusic(p.id), r => `${r.moved} cortes al pulso (${r.bpm} BPM)`)}><Music size={14} /> Sincronizar a la música</button>}
            </div>
            {info && <p className="cs-faint">Duración {fmtSec(info.duration)} · {tl.clips.length} planos · {tl.overlays.length} motion{info.problems.length ? <span className="cs-warn"> · {info.problems.join(' ')}</span> : ''}</p>}
            {tl.clips.length > 0 && (
                <table className="cs-table">
                    <thead><tr><th>#</th><th>Asset</th><th>In</th><th>Out</th><th>Transición</th><th>Color</th><th>VFX</th><th /></tr></thead>
                    <tbody>{tl.clips.map((c, i) => (
                        <tr key={c.id || i}>
                            <td>{i + 1}</td>
                            <td><select value={c.assetId} onChange={e => setClip(i, { assetId: e.target.value })}>{media.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></td>
                            <td><input type="number" step="0.1" value={c.in} onChange={e => setClip(i, { in: Number(e.target.value) })} /></td>
                            <td><input type="number" step="0.1" value={c.out} onChange={e => setClip(i, { out: Number(e.target.value) })} /></td>
                            <td>{i === 0 ? '—' : <select value={c.transition?.libraryId || 'tr-cut'} onChange={e => setClip(i, { transition: { libraryId: e.target.value } })}>{by('transition').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}</td>
                            <td><select value={c.color?.libraryId || ''} onChange={e => setClip(i, { color: e.target.value ? { libraryId: e.target.value, params: {} } : null })}><option value="">Del estilo</option>{[...by('lut'), ...by('colorPreset')].map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
                            <td><select value={c.vfx?.[0]?.libraryId || ''} onChange={e => setClip(i, { vfx: e.target.value ? [{ libraryId: e.target.value }] : [] })}><option value="">Del estilo</option>{by('vfx').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
                            <td><button className="cs-btn tiny" onClick={() => setTl({ ...tl, clips: tl.clips.filter((_, k) => k !== i) })}><X size={12} /></button></td>
                        </tr>
                    ))}</tbody>
                </table>
            )}
            <div className="cs-row"><button className="cs-btn tiny" disabled={!media.length} onClick={() => setTl({ ...tl, clips: [...tl.clips, { assetId: media[0].id, in: 0, out: 2, transition: tl.clips.length ? { libraryId: 'tr-cut' } : null }] })}><Plus size={12} /> Plano</button></div>
            <h4>Motion graphics</h4>
            {tl.overlays.map((o, i) => {
                const item = lib.find(x => x.id === o.libraryId);
                const textParams = (item?.params || []).filter(prm => ['text', 'textarea'].includes(prm.type));
                return (
                    <div key={o.id || i} className="cs-row">
                        <select value={o.libraryId} onChange={e => setOv(i, { libraryId: e.target.value, params: {} })}>{motion.map(m => <option key={m.id} value={m.id}>{ov.categories[m.category]} · {m.name}</option>)}</select>
                        <label className="cs-inline">desde <input type="number" step="0.1" value={o.start} onChange={e => setOv(i, { start: Number(e.target.value) })} /></label>
                        <label className="cs-inline">dura <input type="number" step="0.1" value={o.duration} onChange={e => setOv(i, { duration: Number(e.target.value) })} /></label>
                        {textParams.map(prm => <input key={prm.key} placeholder={prm.label} value={o.params?.[prm.key] ?? prm.default ?? ''} onChange={e => setOv(i, { params: { ...o.params, [prm.key]: e.target.value } })} />)}
                        <button className="cs-btn tiny" onClick={() => setTl({ ...tl, overlays: tl.overlays.filter((_, k) => k !== i) })}><X size={12} /></button>
                    </div>
                );
            })}
            <div className="cs-row">
                <button className="cs-btn tiny" disabled={!motion.length} onClick={() => setTl({ ...tl, overlays: [...tl.overlays, { libraryId: 'lt-bar-slide', start: 1, duration: 3, params: {} }] })}><Plus size={12} /> Motion</button>
                <button className="cs-btn primary" onClick={() => act(() => api.setTimeline(p.id, tl), r => (r.problems.length ? `Guardado con avisos: ${r.problems.join(' ')}` : 'Timeline guardado'))}>Guardar timeline</button>
                <span className="cs-sep" />
                <button className="cs-btn ghost" disabled={!tl.clips.length} onClick={() => { const n = window.prompt('Nombre de la plantilla'); if (n) act(() => api.saveTemplate(p.id, n), 'Plantilla guardada'); }}>Guardar como plantilla</button>
                {tpls.length > 0 && <select defaultValue="" onChange={e => e.target.value && act(() => api.applyTemplate(p.id, e.target.value), 'Plantilla aplicada')}><option value="">Aplicar plantilla…</option>{tpls.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
            </div>
        </section>
    );
}

function VersionsPanel({ p, ov, act }) {
    const [notes, setNotes] = useState('');
    const [fmt, setFmt] = useState('ig-reel');
    const conceptOk = p.stages.creative_direction.status === 'approved';
    const previewOk = p.versions.some(v => v.kind === 'preview' && v.status === 'approved');
    const finalBlock = !conceptOk ? 'Falta aprobar el concepto' : !previewOk ? 'Falta aprobar un preview' : '';
    return (
        <section className="cs-card">
            <div className="cs-row between">
                <h3><Play size={16} /> Versiones y revisión</h3>
                <div className="cs-row">
                    <button className="cs-btn primary" disabled={!p.timeline.clips.length} onClick={() => act(() => api.render(p.id, 'draft'), 'Preview en cola (media resolución)')}>Renderizar preview</button>
                    <button className="cs-btn" disabled={!!finalBlock} title={finalBlock} onClick={() => act(() => api.render(p.id, 'final'), 'Final en cola')}>Render final</button>
                    <select value={fmt} onChange={e => setFmt(e.target.value)}><option value="otio">OpenTimelineIO (.otio)</option><option value="edl">EDL CMX3600</option>{Object.entries(ov.exportPresets).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                    <button className="cs-btn" onClick={() => act(() => api.exportAs(p.id, fmt), 'Exportación en cola')}><Download size={14} /> Exportar</button>
                </div>
            </div>
            {finalBlock && <p className="cs-faint">Render final bloqueado: {finalBlock.toLowerCase()}.</p>}
            {[...p.versions].reverse().map(v => (
                <div key={v.id} className="cs-version">
                    <video src={v.url} poster={v.coverUrl} controls preload="none" />
                    <div className="cs-version-body">
                        <div className="cs-row between"><b>v{v.n} · {v.kind === 'final' ? 'Final' : 'Preview'} · {v.width}×{v.height} · {fmtSec(v.duration)}</b><span className={`cs-pill st-${v.status}`}>{v.status}</span></div>
                        <span className="cs-faint">Render en {v.renderSeconds} s · {new Date(v.createdAt).toLocaleString('es')}{v.sheetUrl ? ' · ' : ''}{v.sheetUrl && <a href={v.sheetUrl} target="_blank" rel="noreferrer">hoja de contacto</a>}</span>
                        {v.qa ? <QaTable qa={v.qa} ov={ov} /> : <span className="cs-faint">QA en cola…</span>}
                        <div className="cs-row">
                            <input className="wide" placeholder="Feedback (qué cambiar)" value={notes} onChange={e => setNotes(e.target.value)} />
                            <button className="cs-btn primary" onClick={() => act(() => api.review(p.id, v.id, 'approve', notes), `v${v.n} aprobada`).then(() => setNotes(''))}><Check size={14} /> Aprobar</button>
                            <button className="cs-btn" disabled={!notes.trim()} onClick={() => act(() => api.review(p.id, v.id, 'changes', notes), 'Cambios pedidos (quedan en el RAG)').then(() => setNotes(''))}>Pedir cambios</button>
                            <button className="cs-btn ghost" onClick={() => act(() => api.qa(p.id, v.id), 'QA en cola')}>Repetir QA</button>
                        </div>
                        {v.feedback?.length > 0 && <ul className="cs-feedback">{v.feedback.map((f, i) => <li key={i}>{f.decision === 'approve' ? '✅' : '✏️'} {f.notes || '(sin notas)'} <span className="cs-faint">{new Date(f.at).toLocaleString('es')}</span></li>)}</ul>}
                    </div>
                </div>
            ))}
            {p.exports.length > 0 && <div className="cs-row">{p.exports.map(e => <a key={e.id} className="cs-pill" href={e.url} target="_blank" rel="noreferrer"><Download size={11} /> {e.label || e.format.toUpperCase()}</a>)}</div>}
        </section>
    );
}

function QaTable({ qa, ov }) {
    return (
        <div className="cs-qa">
            <div className="cs-row"><b className={qa.passed ? 'cs-good' : 'cs-warn'}>{qa.average ?? '—'}/10 · {qa.passed ? 'Pasa' : qa.pending.length ? `${qa.pending.length} dimensiones pendientes de revisión humana` : 'No pasa'}</b><span className="cs-faint">{qa.model ? `Revisó ${qa.model}` : 'Sin modelo de visión: solo mediciones'}</span></div>
            <div className="cs-qa-grid">
                {ov.qaDimensions.map(([k, label]) => <div key={k} className="cs-qa-cell" title={qa.notes[k]}><span>{label}</span><b className={qa.scores[k] == null ? '' : qa.scores[k] >= 7 ? 'cs-good' : 'cs-warn'}>{qa.scores[k] ?? '—'}</b></div>)}
            </div>
            <span className="cs-faint">{qa.measurements.loudness.integrated} LUFS · pico {qa.measurements.loudness.truePeak} dBFS · {qa.measurements.rhythm.shots} planos (media {qa.measurements.rhythm.averageShotSec} s){qa.measurements.rhythm.cutsOnBeat != null ? ` · ${Math.round(qa.measurements.rhythm.cutsOnBeat * 100)}% cortes en el pulso` : ''}</span>
            {qa.fixes.length > 0 && <ul className="cs-fixes">{qa.fixes.slice(0, 8).map((f, i) => <li key={i}>{f}</li>)}</ul>}
        </div>
    );
}

function AiPanel({ p, act }) {
    const [req, setReq] = useState({ provider: 'google', kind: 'image', model: '', prompt: '', estimateUsd: '' });
    const pending = p.approvals.filter(a => a.status === 'pending');
    return (
        <section className="cs-card">
            <h3><Sparkles size={16} /> Generación con IA (con aprobación de gasto)</h3>
            <div className="cs-row">
                <select value={req.provider} onChange={e => setReq({ ...req, provider: e.target.value })}><option value="google">Google (Nano Banana / Veo)</option><option value="higgsfield">Higgsfield</option></select>
                <select value={req.kind} onChange={e => setReq({ ...req, kind: e.target.value })}><option value="image">Imagen</option><option value="video">Video</option></select>
                <input placeholder="Modelo (id del catálogo)" value={req.model} onChange={e => setReq({ ...req, model: e.target.value })} />
                <input placeholder="Costo estimado US$ (si no hay tarifa)" value={req.estimateUsd} onChange={e => setReq({ ...req, estimateUsd: e.target.value })} />
            </div>
            <textarea className="cs-textarea" rows={2} placeholder="Prompt: sujeto, acción, cámara, luz, color de la marca. Sin texto ni logos." value={req.prompt} onChange={e => setReq({ ...req, prompt: e.target.value })} />
            <button className="cs-btn" disabled={!req.prompt.trim()} onClick={() => act(() => api.generate(p.id, { ...req, estimateUsd: Number(req.estimateUsd) || undefined }), r => `Solicitud creada: US$${r.estimateUsd} — apruébala abajo`)}>Pedir aprobación</button>
            {pending.map(a => (
                <div key={a.id} className="cs-row cs-approval">
                    <span>{a.request.provider} {a.request.kind} {a.request.model} · <b>US${a.estimateUsd}</b> · {a.request.prompt.slice(0, 80)}</span>
                    <button className="cs-btn primary" onClick={() => act(() => api.decide(p.id, a.id, 'approve'), 'Aprobado: generación en cola')}>Aprobar gasto</button>
                    <button className="cs-btn" onClick={() => act(() => api.decide(p.id, a.id, 'reject'), 'Rechazado')}>Rechazar</button>
                </div>
            ))}
        </section>
    );
}

function JobsMini({ jobs }) {
    if (!jobs?.length) return null;
    return (
        <section className="cs-card">
            <h3>Trabajos del proyecto</h3>
            {jobs.slice(0, 8).map(j => <JobRow key={j.id} j={j} />)}
        </section>
    );
}

function JobRow({ j, onCancel }) {
    return (
        <div className={`cs-job st-${j.status}`}>
            <span className="cs-job-label">{j.label}</span>
            <div className="cs-bar"><i style={{ width: `${Math.round((j.progress || 0) * 100)}%` }} /></div>
            <span className="cs-faint">{j.status === 'failed' ? j.error : j.step}{j.seconds ? ` · ${j.seconds} s` : ''}</span>
            {onCancel && ['queued', 'running'].includes(j.status) && <button className="cs-btn tiny" onClick={() => onCancel(j.id)}>Cancelar</button>}
        </div>
    );
}

// ─── Biblioteca ───────────────────────────────────────────────
function LibraryTab({ ov }) {
    const [items, setItems] = useState(null);
    const [cat, setCat] = useState('');
    const [brand, setBrand] = useState('the-room');
    const [msg, setMsg] = useState('');
    const load = useCallback(() => api.library().then(r => setItems(r.items)), []);
    useEffect(() => { load(); }, [load]);
    const shown = useMemo(() => (items || []).filter(i => !cat || i.category === cat), [items, cat]);
    const missing = (items || []).filter(i => !i.preview).length;
    return (
        <div className="cs-col">
            <div className="cs-row">
                <button className={`cs-chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>Todo ({items?.length || 0})</button>
                {Object.entries(ov.categories).map(([k, l]) => <button key={k} className={`cs-chip ${cat === k ? 'on' : ''}`} onClick={() => setCat(k)}>{l}</button>)}
            </div>
            <div className="cs-row">
                <select value={brand} onChange={e => setBrand(e.target.value)}>{ov.brands.map(b => <option key={b.slug} value={b.slug}>{b.name || b.slug}</option>)}</select>
                <button className="cs-btn" onClick={() => api.previews([], brand).then(() => setMsg(`Generando ${missing} previews en la cola…`)).catch(e => setMsg(e.message))}>Generar previews faltantes ({missing})</button>
                <button className="cs-btn ghost" onClick={() => api.previews(shown.map(i => i.id), brand).then(() => setMsg(`Regenerando ${shown.length} previews con ${brand}…`))}>Regenerar los visibles</button>
                <button className="cs-btn ghost" onClick={load}><RefreshCw size={13} /></button>
                {msg && <span className="cs-faint">{msg}</span>}
            </div>
            {!items ? <div className="cs-empty">Cargando…</div> : (
                <div className="cs-lib">
                    {shown.map(it => <LibCard key={it.id} it={it} ov={ov} onSaved={load} />)}
                </div>
            )}
        </div>
    );
}

function LibCard({ it, ov, onSaved }) {
    const [edit, setEdit] = useState(false);
    const [vals, setVals] = useState(() => Object.fromEntries((it.params || []).map(p => [p.key, p.default])));
    const pv = it.preview;
    return (
        <div className="cs-libcard">
            <div className="cs-libprev">
                {!pv ? <span className="cs-faint">Sin preview</span> : pv.ext === 'mp4' ? <video src={pv.url} muted loop autoPlay playsInline /> : pv.ext === 'wav' ? <audio src={pv.url} controls /> : <img src={pv.url} alt="" />}
                {pv?.ext === 'wav' && <img src={pv.url.replace('.wav', '.png')} alt="" />}
            </div>
            <b>{it.name}</b>
            <span className="cs-faint">{ov.categories[it.category]} · {it.engine} · v{it.version}</span>
            <span className="cs-desc">{it.description}</span>
            <span className="cs-faint">{it.license}</span>
            {it.params?.length > 0 && <button className="cs-btn tiny" onClick={() => setEdit(!edit)}>{edit ? 'Cerrar' : `Parámetros (${it.params.length})`}</button>}
            {edit && (
                <div className="cs-params">
                    {it.params.map(p => (
                        <label key={p.key}><span>{p.label}</span>
                            {p.type === 'select' ? <select value={vals[p.key]} onChange={e => setVals({ ...vals, [p.key]: e.target.value })}>{p.options.map(o => <option key={o}>{o}</option>)}</select>
                                : p.type === 'boolean' ? <input type="checkbox" checked={!!vals[p.key]} onChange={e => setVals({ ...vals, [p.key]: e.target.checked })} />
                                    : <input type={p.type === 'number' ? 'number' : 'text'} step={p.step || 'any'} min={p.min} max={p.max} value={vals[p.key] ?? ''} onChange={e => setVals({ ...vals, [p.key]: p.type === 'number' ? Number(e.target.value) : e.target.value })} />}
                        </label>
                    ))}
                    <button className="cs-btn tiny" onClick={() => { const name = window.prompt('Nombre de la variante'); if (name) api.saveVariant({ baseId: it.id, name, params: vals }).then(onSaved).catch(e => window.alert(e.message)); }}>Guardar como variante</button>
                </div>
            )}
        </div>
    );
}

// ─── Cola, agentes, motores, seguridad ────────────────────────
function QueueTab() {
    const [jobs, setJobs] = useState(null);
    const load = useCallback(() => api.jobs().then(r => setJobs(r.jobs)), []);
    useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);
    if (!jobs) return <div className="cs-empty">Cargando…</div>;
    if (!jobs.length) return <div className="cs-empty">La cola está vacía.</div>;
    return <section className="cs-card">{jobs.map(j => <JobRow key={j.id} j={j} onCancel={id => api.cancelJob(id).then(load)} />)}</section>;
}

function AgentsTab({ ov }) {
    return (
        <div className="cs-agents">
            {ov.agents.map(a => (
                <div key={a.id} className="cs-card cs-agent">
                    <div className="cs-row"><span className="cs-avatar">{a.avatar}</span><div><b>{a.name}</b><div className="cs-faint">{a.role}</div></div></div>
                    <div className="cs-faint">Etapas: {a.stages.map(s => ov.stages.find(x => x.key === s)?.label).join(', ')}</div>
                    <div className="cs-tags">{a.skills.map(s => <span key={s}>{s}</span>)}</div>
                    <details><summary>Permisos ({a.permissions.length}) y herramientas</summary>
                        <ul>{a.permissions.map(p => <li key={p}>{ov.actions[p]}{ov.needsApproval.includes(p) ? ' — con aprobación del CEO' : ''}</li>)}</ul>
                        <div className="cs-faint">Herramientas de oficina: {a.tools.join(', ')}</div>
                    </details>
                    <details><summary>Criterios de evaluación</summary><ul>{a.evaluation.map(e => <li key={e}>{e}</li>)}</ul></details>
                    <p className="cs-desc">{a.instructions}</p>
                </div>
            ))}
            <p className="cs-faint">Exclusivo del CEO: {ov.ceoOnly.map(x => ov.actions[x]).join(' · ')}. Los agentes también aparecen en AI Office HQ (departamento Creative Studio) con memoria por proyecto y marca en el RAG.</p>
        </div>
    );
}

function EnginesTab({ ov, reload }) {
    return (
        <div className="cs-col">
            <section className="cs-card">
                <div className="cs-row between"><h3>Motores instalados</h3><button className="cs-btn ghost" onClick={reload}><RefreshCw size={13} /></button></div>
                <table className="cs-table">
                    <thead><tr><th>Motor</th><th>Para qué</th><th>Estado</th><th>Versión</th><th>Licencia</th></tr></thead>
                    <tbody>{ov.engines.map(e => <tr key={e.id}><td><b>{e.name}</b></td><td>{e.role}</td><td className={e.available ? 'cs-good' : 'cs-warn'}>{e.available ? 'Disponible' : (e.detail || 'No disponible')}{!e.available && e.fallback ? ` · usa ${e.fallback}` : ''}</td><td>{e.version || '—'}</td><td>{e.license}</td></tr>)}</tbody>
                </table>
            </section>
            <section className="cs-card">
                <h3>Repositorios evaluados ({ov.integrations.repos.length})</h3>
                <div className="cs-row">{Object.entries(ov.integrations.summary).map(([k, n]) => <span key={k} className={`cs-pill dec-${k}`}>{DECISION[k]}: {n}</span>)}</div>
                <table className="cs-table">
                    <thead><tr><th>Repo</th><th>Decisión</th><th>Licencia</th><th>Uso comercial</th><th>Motivo</th></tr></thead>
                    <tbody>{ov.integrations.repos.map(r => <tr key={r.id}><td><a href={`https://github.com/${r.id}`} target="_blank" rel="noreferrer">{r.id}</a></td><td><span className={`cs-pill dec-${r.decision}`}>{DECISION[r.decision]}</span></td><td>{r.license}</td><td title={r.commercialNote}>{r.commercial}</td><td title={`${r.security} · ${r.compatibility}`}>{r.reason}</td></tr>)}</tbody>
                </table>
            </section>
        </div>
    );
}

function SecurityTab() {
    const [r, setR] = useState(null);
    const [busy, setBusy] = useState(false);
    const run = () => { setBusy(true); api.audit().then(setR).finally(() => setBusy(false)); };
    return (
        <div className="cs-col">
            <section className="cs-card">
                <div className="cs-row between"><h3>Auditoría de skills de terceros</h3><button className="cs-btn primary" disabled={busy} onClick={run}>{busy ? 'Auditando…' : 'Auditar ahora'}</button></div>
                <p className="cs-faint">Análisis estático (sin ejecutar nada) de library/repos, .claude/skills y creative-studio/vendor: descargas que se ejecutan, borrados amplios, lectura de credenciales, envío de datos, sudo, instalaciones sin versión e instrucciones para saltarse permisos.</p>
                {r && r.reports.map(x => (
                    <details key={`${x.root}/${x.name}`} className={`cs-audit risk-${x.risk.replace(' ', '-')}`}>
                        <summary><b>{x.name}</b> · riesgo {x.risk} · {x.skills.length} skills · {x.files} archivos — {x.recommendation}</summary>
                        <ul>{x.findings.slice(0, 40).map((f, i) => <li key={i}><b>[{f.level}]</b> {f.about} — <code>{f.file}:{f.line}</code> <span className="cs-faint">{f.excerpt}</span></li>)}</ul>
                    </details>
                ))}
            </section>
            <section className="cs-card">
                <h3>Garantías del estudio</h3>
                <ul className="cs-list">
                    <li>Los originales se copian al proyecto con SHA-256 y quedan de solo lectura; no existe ninguna ruta para borrarlos (los proyectos solo se archivan).</li>
                    <li>Importar por ruta solo desde content-dna/, el propio estudio o CREATIVE_IMPORT_ROOTS.</li>
                    <li>Gastos de IA: solicitud con costo estimado → aprobación del CEO → límite diario (CREATIVE_DAILY_BUDGET_USD) y presupuesto del proyecto.</li>
                    <li>Render final solo con concepto y preview aprobados; aprobar y publicar es exclusivo del CEO.</li>
                    <li>Herramientas Python en un entorno aislado con versiones fijadas (studio/.venv-tools, studio/tools-requirements.lock.txt).</li>
                    <li>studio.json con escritura atómica y respaldos rotativos (creative-studio/backups/).</li>
                </ul>
            </section>
        </div>
    );
}
