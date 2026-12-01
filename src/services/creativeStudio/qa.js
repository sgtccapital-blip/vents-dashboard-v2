// Control de calidad de una versión: mediciones técnicas reales (ffprobe, ebur128, negro, congelado,
// silencio, ritmo vs música) + calificación creativa 1–10 con un modelo con visión sobre la hoja de
// contacto y fotogramas. Si no hay modelo, esas dimensiones quedan "pendiente de revisión humana":
// nunca se inventa un puntaje.
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { QA_DIMENSIONS } from './agents.js';
import { cutsOnBeat } from './timeline.js';

export const PASS_MIN = 7;
export const TECH_MIN = 8;
const clampScore = n => Math.max(1, Math.min(10, Math.round(n * 10) / 10));

/** Puntaje técnico a partir de las mediciones; devuelve { score, issues }. */
export function technicalScore(m, target) {
    const issues = [];
    let s = 10;
    const v = m.probe.video;
    if (!v) return { score: 1, issues: ['El archivo no tiene video'] };
    if (target && (v.width !== target.width || v.height !== target.height)) { s -= 2; issues.push(`Resolución ${v.width}×${v.height}; se esperaba ${target.width}×${target.height}`); }
    if (target?.fps && Math.abs((v.fps || 0) - target.fps) > 0.05) { s -= 1; issues.push(`${v.fps} fps; se esperaba ${target.fps}`); }
    if (v.codec !== 'h264') { s -= 1; issues.push(`Códec ${v.codec}; las redes esperan H.264`); }
    if (v.pixFmt !== 'yuv420p') { s -= 1; issues.push(`Formato de píxel ${v.pixFmt}; usar yuv420p`); }
    if (!m.probe.audio) { s -= 1.5; issues.push('Sin pista de audio'); }
    const L = m.loudness;
    if (L.integrated !== null && Math.abs(L.integrated - (target?.loudness ?? -14)) > 1.5) { s -= 1.5; issues.push(`Volumen integrado ${L.integrated} LUFS (objetivo ${target?.loudness ?? -14})`); }
    if (L.truePeak !== null && L.truePeak > -0.5) { s -= 1; issues.push(`True peak ${L.truePeak} dBFS: riesgo de saturación`); }
    const blackTotal = m.detectors.black.reduce((n, [a, b]) => n + ((b ?? a) - a), 0);
    if (blackTotal > 0.6) { s -= 1; issues.push(`${blackTotal.toFixed(1)} s de negro`); }
    if (m.detectors.freeze.length) { s -= 1; issues.push(`${m.detectors.freeze.length} tramo(s) congelado(s) desde ${m.detectors.freeze[0][0].toFixed(1)} s`); }
    const bpp = m.probe.video.bitrate && v.fps ? m.probe.video.bitrate / (v.width * v.height * v.fps) : null;
    if (bpp !== null && bpp < 0.04) { s -= 1; issues.push(`Bitrate bajo (${(m.probe.video.bitrate / 1e6).toFixed(1)} Mb/s) para la resolución`); }
    return { score: clampScore(s), issues };
}

export function audioMeasuredScore(m, target) {
    const L = m.loudness;
    if (!m.probe.audio || L.integrated === null) return { score: 2, issues: ['Sin audio medible'] };
    let s = 9;
    const issues = [];
    const off = Math.abs(L.integrated - (target?.loudness ?? -14));
    if (off > 1) { s -= Math.min(4, off); issues.push(`Volumen fuera de objetivo por ${off.toFixed(1)} LU`); }
    if (L.truePeak > -1) { s -= 1; issues.push('Picos sobre −1 dBTP'); }
    const silent = m.detectors.silence.reduce((n, [a, b]) => n + ((b ?? m.probe.duration) - a), 0);
    if (silent > m.probe.duration * 0.3) { s -= 2; issues.push(`${Math.round((silent / m.probe.duration) * 100)}% del video en silencio`); }
    return { score: clampScore(s), issues };
}

/** Ritmo medido: duración media de plano y cortes en el pulso de la música. */
export function rhythmMeasured({ cutTimes = [], beatGrid = [], duration }) {
    const shots = cutTimes.length + 1;
    const asl = duration / shots;
    const onBeat = cutsOnBeat(cutTimes, beatGrid);
    return { averageShotSec: +asl.toFixed(2), cutsOnBeat: onBeat === null ? null : +onBeat.toFixed(2), shots };
}

const CreativeSchema = z.object({
    scores: z.object(Object.fromEntries(QA_DIMENSIONS.filter(([k]) => !['technical', 'audio'].includes(k)).map(([k]) => [k, z.number().min(1).max(10)]))),
    notes: z.object(Object.fromEntries(QA_DIMENSIONS.filter(([k]) => !['technical', 'audio'].includes(k)).map(([k]) => [k, z.string()]))),
    strengths: z.array(z.string()).max(5),
    fixes: z.array(z.string()).max(8),
    verdict: z.string(),
});

const QA_SYSTEM = `Eres Quality Control del Creative Studio de ARRIVE Agency (Panamá). Calificas videos cortos verticales para redes con criterio de director creativo exigente.
Ves una hoja de contacto (fotogramas en orden de izquierda a derecha y de arriba abajo) y fotogramas sueltos de la versión. Califica de 1 a 10 con honestidad: 7 = publicable, 9–10 = excepcional. No regales notas.
Considera las zonas seguras de Instagram (nada importante en el 14% superior ni el 20% inferior), legibilidad en móvil, jerarquía, contraste, que el gancho exista en el primer fotograma y la línea de la marca que se te da.
Responde SOLO con el JSON pedido.`;

export function createQa({ engines, generateStructured, geminiKey = () => process.env.GEMINI_API_KEY }) {
    async function measure(file) {
        const probe = await engines.probe(file);
        const [loudness, detectors] = await Promise.all([engines.loudness(file), engines.detectors(file, { hasAudio: !!probe.audio })]);
        return { probe, loudness, detectors };
    }

    /**
     * @param version  { file }
     * @param context  { target: {width,height,fps,loudness}, brandSummary, brief, cutTimes, beatGrid }
     */
    async function review(file, context, { workDir }) {
        fs.mkdirSync(workDir, { recursive: true });
        const m = await measure(file);
        const tech = technicalScore(m, context.target);
        const aud = audioMeasuredScore(m, context.target);
        const rhythm = rhythmMeasured({ cutTimes: context.cutTimes, beatGrid: context.beatGrid, duration: m.probe.duration });
        const sheet = await engines.contactSheet(file, path.join(workDir, 'qa-sheet.jpg'), { cols: 4, rows: 3, width: 300, duration: m.probe.duration });
        const d = m.probe.duration;
        const frames = await engines.frames(file, path.join(workDir, 'qa-frames'), [0.3, d * 0.33, d * 0.66, Math.max(0, d - 0.4)], { width: 540 });

        const scores = Object.fromEntries(QA_DIMENSIONS.map(([k]) => [k, null]));
        const notes = Object.fromEntries(QA_DIMENSIONS.map(([k]) => [k, '']));
        scores.technical = tech.score;
        notes.technical = tech.issues.join(' · ') || 'Formato, volumen y señal correctos.';
        scores.audio = aud.score;
        notes.audio = aud.issues.join(' · ') || `Volumen ${m.loudness.integrated} LUFS, pico ${m.loudness.truePeak} dBFS.`;

        let creative = null, model = null, creativeError = null;
        if (generateStructured) {
            try {
                const images = [sheet, ...frames.map(f => f.file)].map(f => ({ mediaType: 'image/jpeg', data: fs.readFileSync(f).toString('base64') }));
                const out = await generateStructured({
                    system: QA_SYSTEM, schema: CreativeSchema, images, task: 'studio', geminiApiKey: geminiKey(),
                    prompt: [
                        `MARCA:\n${context.brandSummary || '(sin datos de marca)'}`,
                        `BRIEF:\n${context.brief || '(sin brief)'}`,
                        `MEDICIONES: duración ${d.toFixed(1)} s, ${rhythm.shots} planos, plano medio ${rhythm.averageShotSec} s${rhythm.cutsOnBeat !== null ? `, ${Math.round(rhythm.cutsOnBeat * 100)}% de cortes en el pulso de la música` : ''}.`,
                        'Imagen 1: hoja de contacto. Imágenes 2–5: fotogramas al inicio, 1/3, 2/3 y final.',
                        `Califica: ${QA_DIMENSIONS.filter(([k]) => !['technical', 'audio'].includes(k)).map(([k, l]) => `${k} (${l})`).join(', ')}.`,
                    ].join('\n\n'),
                });
                creative = out.data;
                model = out.model || out.provider;
                for (const [k, v] of Object.entries(creative.scores)) { scores[k] = clampScore(v); notes[k] = creative.notes[k] || ''; }
            } catch (err) { creativeError = err.message.slice(0, 300); }
        }
        // El ritmo medido corrige al modelo: con música y cortes fuera del pulso no puede pasar de 6.
        if (rhythm.cutsOnBeat !== null && rhythm.cutsOnBeat < 0.4 && scores.rhythm !== null) {
            scores.rhythm = Math.min(scores.rhythm, 6);
            notes.rhythm = `${notes.rhythm} Solo ${Math.round(rhythm.cutsOnBeat * 100)}% de los cortes caen en el pulso.`.trim();
        }
        for (const [k] of QA_DIMENSIONS) if (scores[k] === null) notes[k] = creativeError ? `Pendiente de revisión humana (modelo no disponible: ${creativeError.slice(0, 120)})` : 'Pendiente de revisión humana';

        const given = Object.values(scores).filter(v => v !== null);
        const average = given.length ? +(given.reduce((n, v) => n + v, 0) / given.length).toFixed(1) : null;
        const pending = QA_DIMENSIONS.filter(([k]) => scores[k] === null).map(([k]) => k);
        const passed = !pending.length && given.every(v => v >= PASS_MIN) && scores.technical >= TECH_MIN;
        return {
            at: new Date().toISOString(), scores, notes, average, passed, pending,
            measurements: { duration: d, video: m.probe.video, audio: m.probe.audio, loudness: m.loudness, detectors: m.detectors, rhythm, size: m.probe.size },
            strengths: creative?.strengths || [], fixes: [...tech.issues, ...aud.issues, ...(creative?.fixes || [])],
            verdict: creative?.verdict || (passed ? 'Aprobado técnicamente' : 'Requiere revisión'),
            model, creativeError, sheet, frames: frames.map(f => f.file),
        };
    }

    return { measure, review };
}
