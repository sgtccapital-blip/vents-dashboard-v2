// Timeline del Creative Studio y su render con ffmpeg.
//
// timeline = {
//   format: { width, height, fps },
//   clips:    [{ id, assetId, in, out, transition: { libraryId, duration }, color: { libraryId, params }, vfx: [{ libraryId, params }], volume }],
//   overlays: [{ id, libraryId, params, start, duration }],          // piezas Remotion con alfa
//   audio:    { musicAssetId, musicIn, musicGain, sourceGain, duck, sfx: [{ libraryId, at, params }], loudness }
//   style:    libraryId de un estilo cinematográfico (opcional; sus valores son el default por clip)
// }
import fs from 'fs';
import path from 'path';
import { defaultsOf, sfxFilter } from './library.js';

export const FORMATS = {
    '9:16': { width: 1080, height: 1920 }, '4:5': { width: 1080, height: 1350 }, '1:1': { width: 1080, height: 1080 }, '16:9': { width: 1920, height: 1080 },
};

export function emptyTimeline(aspect = '9:16') {
    return { format: { ...(FORMATS[aspect] || FORMATS['9:16']), fps: 30, aspect }, clips: [], overlays: [], audio: { musicAssetId: null, musicIn: 0, musicGain: -8, sourceGain: 0, duck: true, sfx: [], loudness: -14 }, style: null };
}

const r3 = n => Math.round(n * 1000) / 1000;
const clipLen = c => Math.max(0.1, (c.out ?? 0) - (c.in ?? 0));

/** Duración total y tiempo de inicio de cada clip contando el solape de las transiciones. */
export function layout(timeline, library) {
    let t = 0;
    const starts = [];
    timeline.clips.forEach((c, i) => {
        const d = i > 0 ? transitionDuration(c, library) : 0;
        t -= d;
        starts.push(r3(Math.max(0, t)));
        t += clipLen(c);
    });
    return { starts, duration: r3(Math.max(0, t)) };
}

/** Momento percibido de cada corte: el punto medio de la transición (o el corte seco). */
export function cutPoints(timeline, library) {
    const { starts } = layout(timeline, library);
    return starts.slice(1).map((s, i) => r3(s + transitionDuration(timeline.clips[i + 1], library) / 2));
}

function transitionDuration(clip, library) {
    const id = clip.transition?.libraryId;
    if (!id || id === 'tr-cut') return 0;
    const item = library.get(id);
    if (!item.xfade) return 0;
    return Number(clip.transition.duration ?? defaultsOf(item).duration ?? 0.4);
}

/** Valida referencias y rangos; devuelve la lista de problemas (vacía si está bien). */
export function validateTimeline(timeline, { assets, library }) {
    const problems = [];
    const byId = new Map(assets.map(a => [a.id, a]));
    if (!timeline.clips.length) problems.push('El timeline no tiene clips.');
    timeline.clips.forEach((c, i) => {
        const a = byId.get(c.assetId);
        if (!a) return problems.push(`Clip ${i + 1}: el asset ${c.assetId} no existe.`);
        if (!['video', 'image'].includes(a.kind)) problems.push(`Clip ${i + 1}: ${a.name} no es video ni imagen.`);
        if (a.kind === 'video' && a.probe?.duration && c.out > a.probe.duration + 0.05) problems.push(`Clip ${i + 1}: sale en ${c.out}s pero ${a.name} dura ${a.probe.duration.toFixed(2)}s.`);
        if (!(c.out > c.in)) problems.push(`Clip ${i + 1}: el punto de salida debe ser mayor que el de entrada.`);
        const d = i > 0 ? transitionDuration(c, library) : 0;
        if (d && (d >= clipLen(c) || d >= clipLen(timeline.clips[i - 1]))) problems.push(`Clip ${i + 1}: la transición (${d}s) es más larga que uno de los planos.`);
        for (const ref of [c.color?.libraryId, ...(c.vfx || []).map(v => v.libraryId)].filter(Boolean)) {
            try { library.get(ref); } catch { problems.push(`Clip ${i + 1}: no existe la pieza ${ref}.`); }
        }
    });
    for (const o of timeline.overlays || []) {
        try { const it = library.get(o.libraryId); if (it.engine !== 'remotion') problems.push(`Overlay ${o.libraryId}: no es una pieza de motion.`); } catch { problems.push(`Overlay: no existe ${o.libraryId}.`); }
    }
    if (timeline.audio?.musicAssetId && byId.get(timeline.audio.musicAssetId)?.kind !== 'audio' && byId.get(timeline.audio.musicAssetId)?.kind !== 'video') problems.push('La música elegida no es un archivo de audio.');
    return problems;
}

/**
 * Ajusta los puntos de salida para que cada corte caiga en el pulso más cercano de la música
 * (respetando duración mínima y lo que dura cada asset). Devuelve el timeline nuevo y cuántos cortes movió.
 */
export function syncCutsToBeats(timeline, beatTimes, { assets, library, minClip = 0.6, maxShift = 0.6 } = {}) {
    const beats = [...beatTimes].sort((x, y) => x - y);
    if (!beats.length) return { timeline, moved: 0 };
    const byId = new Map((assets || []).map(a => [a.id, a]));
    const out = JSON.parse(JSON.stringify(timeline));
    let moved = 0;
    for (let i = 0; i < out.clips.length - 1; i++) {
        const { starts } = layout(out, library);
        const c = out.clips[i];
        const cutAt = starts[i] + clipLen(c) - (i + 1 < out.clips.length ? transitionDuration(out.clips[i + 1], library) / 2 : 0);
        const nearest = beats.reduce((best, b) => (Math.abs(b - cutAt) < Math.abs(best - cutAt) ? b : best), beats[0]);
        const shift = nearest - cutAt;
        if (Math.abs(shift) < 0.02 || Math.abs(shift) > maxShift) continue;
        const asset = byId.get(c.assetId);
        const maxOut = asset?.kind === 'video' ? (asset.probe?.duration ?? Infinity) : Infinity;
        const newOut = Math.min(maxOut, c.out + shift);
        if (newOut - c.in < minClip) continue;
        c.out = r3(newOut);
        moved++;
    }
    return { timeline: out, moved };
}

/** Porcentaje de cortes que caen a ±tol s de un pulso (lo usa QA para el ritmo). */
export function cutsOnBeat(cutTimes, beatTimes, tol = 0.09) {
    if (!cutTimes.length || !beatTimes.length) return null;
    const hits = cutTimes.filter(t => beatTimes.some(b => Math.abs(b - t) <= tol)).length;
    return hits / cutTimes.length;
}

/** Cadena de filtros de video de un clip (estilo → color → VFX). */
function clipVideoFilters(clip, timeline, library) {
    const filters = [];
    const style = timeline.style ? library.get(timeline.style).bundle : null;
    const colorRef = clip.color?.libraryId || style?.lut || style?.colorPreset;
    if (colorRef) {
        const item = library.get(colorRef);
        const params = clip.color?.libraryId ? clip.color.params : (style?.lutIntensity ? { intensity: style.lutIntensity } : {});
        filters.push(library.clipFilter(item, params || {}));
    }
    if (!clip.color?.libraryId && style?.lut && style?.colorPreset) filters.push(library.clipFilter(library.get(style.colorPreset), {}));
    const vfx = clip.vfx?.length ? clip.vfx : (style?.vfx || []).map(libraryId => ({ libraryId }));
    for (const v of vfx) filters.push(library.clipFilter(library.get(v.libraryId), v.params || {}));
    return filters;
}

/**
 * Renderiza el timeline. quality: 'draft' (media resolución, rápido) | 'final' (completo, CRF 17).
 * renderOverlay(o, { width, height, out }) → ruta .mov con alfa (lo hace Remotion vía la cola).
 */
export async function renderTimeline({ timeline, assets, library, engines, workDir, out, quality = 'draft', renderOverlay, onProgress = () => {}, signal }) {
    const problems = validateTimeline(timeline, { assets, library });
    if (problems.length) throw Object.assign(new Error(problems.join(' ')), { status: 400 });
    fs.mkdirSync(workDir, { recursive: true });
    const scale = quality === 'final' ? 1 : 0.5;
    const W = Math.round((timeline.format.width * scale) / 2) * 2;
    const H = Math.round((timeline.format.height * scale) / 2) * 2;
    const fps = timeline.format.fps || 30;
    const byId = new Map(assets.map(a => [a.id, a]));
    const check = () => { if (signal?.aborted) throw Object.assign(new Error('Cancelado'), { cancelled: true }); };

    // 1. Cada clip normalizado: recorte, encuadre cover, fps, color/VFX, audio estéreo 48 kHz (o silencio).
    const segs = [];
    for (const [i, c] of timeline.clips.entries()) {
        check();
        const a = byId.get(c.assetId);
        const src = a.absPath;
        const len = clipLen(c);
        const seg = path.join(workDir, `seg-${String(i).padStart(3, '0')}.mkv`);
        const vf = [`scale=${W}:${H}:force_original_aspect_ratio=increase`, `crop=${W}:${H}`, `fps=${fps}`, 'setsar=1', ...clipVideoFilters(c, timeline, library), `scale=${W}:${H}`, 'setsar=1', 'format=yuv420p'].join(',');
        const hasAudio = a.kind === 'video' && !!a.probe?.audio;
        const vol = Number(c.volume ?? 1);
        const input = a.kind === 'image' ? ['-loop', '1', '-t', String(len), '-i', src] : ['-ss', String(c.in), '-t', String(len), '-i', src];
        const audioIn = hasAudio ? [] : ['-f', 'lavfi', '-t', String(len), '-i', 'anullsrc=r=48000:cl=stereo'];
        const amap = hasAudio ? ['-map', '0:a:0', '-af', `aresample=48000,aformat=channel_layouts=stereo,volume=${vol}`] : ['-map', '1:a:0'];
        await engines.run('ffmpeg', ['-y', '-v', 'error', ...input, ...audioIn, '-map', '0:v:0', ...amap, '-vf', vf, '-t', String(len),
            '-c:v', 'libx264', '-preset', quality === 'final' ? 'medium' : 'veryfast', '-crf', quality === 'final' ? '16' : '24', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', seg]);
        segs.push({ file: seg, len });
        onProgress(0.05 + 0.45 * ((i + 1) / timeline.clips.length), `Plano ${i + 1} de ${timeline.clips.length}`);
    }

    // 2. Overlays de motion (Remotion, alfa).
    const ovs = [];
    for (const [i, o] of (timeline.overlays || []).entries()) {
        check();
        const file = await renderOverlay(o, { width: W, height: H, out: path.join(workDir, `overlay-${i}.mov`), quality });
        ovs.push({ file, start: Number(o.start || 0), duration: Number(o.duration || defaultsOf(library.get(o.libraryId)).durationSec || 3) });
        onProgress(0.5 + 0.2 * ((i + 1) / timeline.overlays.length), `Motion ${i + 1} de ${timeline.overlays.length}`);
    }

    // 3. Montaje: xfade/acrossfade o concat, overlays, música, SFX, mezcla.
    const { duration: total } = layout(timeline, library);
    const args = ['-y', '-v', 'error'];
    segs.forEach(s => args.push('-i', s.file));
    let idx = segs.length;
    const ovIdx = ovs.map(o => { args.push('-i', o.file); return idx++; });
    const musicAsset = timeline.audio?.musicAssetId ? byId.get(timeline.audio.musicAssetId) : null;
    const musicIdx = musicAsset ? (args.push('-ss', String(timeline.audio.musicIn || 0), '-i', musicAsset.absPath), idx++) : null;
    const sfxList = [...(timeline.audio?.sfx || [])];
    const sfxIdx = sfxList.map(s => {
        const item = library.get(s.libraryId);
        const p = { ...defaultsOf(item), ...(s.params || {}) };
        args.push('-f', 'lavfi', '-i', sfxFilter(item.id, p.durationSec));
        return { i: idx++, at: Number(s.at || 0), gain: Number(p.gain ?? -6) };
    });

    const f = [];
    let v = '[0:v]', a = '[0:a]', L = segs[0].len;
    for (let i = 1; i < segs.length; i++) {
        const c = timeline.clips[i];
        const d = transitionDuration(c, library);
        const nv = `[v${i}]`, na = `[a${i}]`;
        if (d > 0) {
            const xf = library.get(c.transition.libraryId).xfade;
            f.push(`${v}[${i}:v]xfade=transition=${xf}:duration=${d}:offset=${r3(L - d)}${nv}`);
            f.push(`${a}[${i}:a]acrossfade=d=${d}${na}`);
            L += segs[i].len - d;
        } else {
            f.push(`${v}${a}[${i}:v][${i}:a]concat=n=2:v=1:a=1${nv}${na}`);
            L += segs[i].len;
        }
        v = nv; a = na;
    }
    ovs.forEach((o, k) => {
        const ov = `[ov${k}]`, nv = `[vo${k}]`;
        f.push(`[${ovIdx[k]}:v]format=yuva420p,setpts=PTS-STARTPTS+${o.start}/TB${ov}`);
        f.push(`${v}${ov}overlay=0:0:eof_action=pass:enable='between(t,${o.start},${r3(o.start + o.duration)})'${nv}`);
        v = nv;
    });
    // Audio: fuente (voz/ambiente) + música con ducking + SFX.
    const srcGain = Number(timeline.audio?.sourceGain ?? 0);
    f.push(`${a}volume=${srcGain}dB[src]`);
    const mixIns = ['[src]'];
    if (musicIdx !== null) {
        const mg = Number(timeline.audio.musicGain ?? -8);
        f.push(`[${musicIdx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${total},asetpts=PTS-STARTPTS,volume=${mg}dB,afade=t=out:st=${Math.max(0, total - 1.5)}:d=1.5[mus0]`);
        if (timeline.audio.duck !== false && srcGain > -30) {
            f.push('[src]asplit=2[srcmix][srckey]');
            mixIns[0] = '[srcmix]';
            f.push('[mus0][srckey]sidechaincompress=threshold=0.05:ratio=6:attack=20:release=400[mus]');
        } else f.push('[mus0]anull[mus]');
        mixIns.push('[mus]');
    }
    sfxIdx.forEach((s, k) => {
        f.push(`[${s.i}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${s.gain}dB,adelay=${Math.round(s.at * 1000)}|${Math.round(s.at * 1000)}[sfx${k}]`);
        mixIns.push(`[sfx${k}]`);
    });
    f.push(`${mixIns.join('')}amix=inputs=${mixIns.length}:duration=first:normalize=0,atrim=0:${total}[mix]`);
    const pre = path.join(workDir, 'premaster.mkv');
    check();
    onProgress(0.75, 'Montando');
    await engines.run('ffmpeg', [...args, '-filter_complex', f.join(';'), '-map', v, '-map', '[mix]', '-t', String(total),
        '-c:v', 'libx264', '-preset', quality === 'final' ? 'medium' : 'veryfast', '-crf', quality === 'final' ? '17' : '26', '-pix_fmt', 'yuv420p', '-r', String(fps),
        '-c:a', 'pcm_s16le', pre]);

    // 4. Masterización a −14 LUFS (dos pasadas en final; una en borrador).
    check();
    onProgress(0.9, 'Masterizando audio');
    const target = Number(timeline.audio?.loudness ?? -14);
    let af = `loudnorm=I=${target}:TP=-1.5:LRA=11`;
    if (quality === 'final') {
        const m = await engines.run('ffmpeg', ['-hide_banner', '-i', pre, '-af', `${af}:print_format=json`, '-vn', '-f', 'null', '-']).catch(e => e);
        const block = String(m.stderr).match(/\{[^{}]*"target_offset"[^{}]*\}/);
        if (block) {
            const j = JSON.parse(block[0]);
            af = `loudnorm=I=${target}:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
        }
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await engines.run('ffmpeg', ['-y', '-v', 'error', '-i', pre, '-c:v', 'copy', '-af', `${af},aresample=48000`, '-c:a', 'aac', '-b:a', quality === 'final' ? '320k' : '160k', '-movflags', '+faststart', out]);
    // Los intermedios pesan; se borran (los originales nunca se tocan).
    for (const s of segs) fs.rmSync(s.file, { force: true });
    fs.rmSync(pre, { force: true });
    for (const o of ovs) fs.rmSync(o.file, { force: true });
    onProgress(1, 'Listo');
    return { out, duration: total, width: W, height: H, cutTimes: cutPoints(timeline, library) };
}

// ─── Intercambio con editores ─────────────────────────────────
const tc = (sec, fps) => {
    const f = Math.round(sec * fps);
    const hh = Math.floor(f / (3600 * fps)), mm = Math.floor(f / (60 * fps)) % 60, ss = Math.floor(f / fps) % 60, ff = f % fps;
    return [hh, mm, ss, ff].map(n => String(n).padStart(2, '0')).join(':');
};

/** EDL CMX3600 (Premiere, Final Cut vía conversión, Resolve, Avid). */
export function toEdl(timeline, { assets, library, title = 'ARRIVE' }) {
    const fps = timeline.format.fps || 30;
    const byId = new Map(assets.map(a => [a.id, a]));
    const { starts } = layout(timeline, library);
    const lines = [`TITLE: ${title.replace(/[^\w .-]/g, '').slice(0, 60)}`, 'FCM: NON-DROP FRAME', ''];
    timeline.clips.forEach((c, i) => {
        const a = byId.get(c.assetId);
        const reel = `AX${String(i + 1).padStart(3, '0')}`.slice(0, 8);
        const d = i > 0 ? transitionDuration(c, library) : 0;
        const recIn = starts[i], recOut = starts[i] + clipLen(c);
        const ev = String(i + 1).padStart(3, '0');
        if (d > 0) lines.push(`${ev}  ${reel.padEnd(8)} V     D    ${String(Math.round(d * fps)).padStart(3, '0')} ${tc(c.in, fps)} ${tc(c.out, fps)} ${tc(recIn, fps)} ${tc(recOut, fps)}`);
        else lines.push(`${ev}  ${reel.padEnd(8)} AA/V  C        ${tc(c.in, fps)} ${tc(c.out, fps)} ${tc(recIn, fps)} ${tc(recOut, fps)}`);
        lines.push(`* FROM CLIP NAME: ${a?.name || c.assetId}`);
        if (a?.absPath) lines.push(`* SOURCE FILE: ${a.absPath}`);
        lines.push('');
    });
    return lines.join('\n');
}

/** Especificación para tools/otio_export.py (OpenTimelineIO la convierte en .otio). */
export function toOtioSpec(timeline, { assets, library, title = 'ARRIVE', overlayFiles = [] }) {
    const byId = new Map(assets.map(a => [a.id, a]));
    const music = timeline.audio?.musicAssetId ? byId.get(timeline.audio.musicAssetId) : null;
    const { duration } = layout(timeline, library);
    return {
        name: title, fps: timeline.format.fps || 30, width: timeline.format.width, height: timeline.format.height,
        video: timeline.clips.map((c, i) => ({
            name: byId.get(c.assetId)?.name || c.assetId, path: byId.get(c.assetId)?.absPath || '', in: c.in, out: c.out,
            transition: i > 0 && transitionDuration(c, library) ? { name: library.get(c.transition.libraryId).xfade, duration: transitionDuration(c, library) } : null,
            metadata: { color: c.color?.libraryId || null, vfx: (c.vfx || []).map(x => x.libraryId) },
        })),
        overlays: overlayFiles,
        audio: music ? [{ name: music.name, path: music.absPath, start: 0, in: timeline.audio.musicIn || 0, out: (timeline.audio.musicIn || 0) + duration }] : [],
    };
}
