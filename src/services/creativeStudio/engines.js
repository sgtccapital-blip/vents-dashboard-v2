// Adaptadores de motores del Creative Studio. Cada motor es independiente: detecta si está disponible,
// informa versión y licencia, y expone solo las operaciones que el estudio usa. Si un motor no está,
// el estudio cae a otro (PySceneDetect → ffmpeg) o lo informa; nunca finge un resultado.
import fs from 'fs';
import path from 'path';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';

const execFileP = promisify(execFile);
export const run = (cmd, args, opts = {}) => execFileP(cmd, args, { maxBuffer: 256 * 1024 * 1024, timeout: opts.timeout ?? 20 * 60 * 1000, ...opts });
const num = v => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

/** Corre un proceso largo con progreso por línea ("PROGRESS 0.4") y posibilidad de cancelar. */
export function spawnTracked(cmd, args, { cwd, env, onLine, signal } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
        let tail = '';
        const feed = chunk => {
            const text = chunk.toString();
            tail = (tail + text).slice(-6000);
            for (const line of text.split('\n')) if (line.trim()) onLine?.(line.trim());
        };
        child.stdout.on('data', feed);
        child.stderr.on('data', feed);
        const abort = () => child.kill('SIGTERM');
        signal?.addEventListener('abort', abort, { once: true });
        child.on('error', reject);
        child.on('close', code => {
            signal?.removeEventListener('abort', abort);
            if (signal?.aborted) return reject(Object.assign(new Error('Cancelado'), { cancelled: true }));
            if (code === 0) resolve(tail);
            else reject(new Error(tail.split('\n').filter(Boolean).slice(-4).join(' · ') || `${cmd} salió con código ${code}`));
        });
    });
}

export function createEngines({ rootDir, studioDir = path.join(rootDir, 'studio'), env = process.env } = {}) {
    const venvPython = path.join(studioDir, '.venv-tools', 'bin', 'python');
    const toolsDir = path.join(studioDir, 'tools');
    const whisperModel = env.WHISPER_MODEL || path.join(studioDir, 'models', 'ggml-small.bin');
    const comfyUrl = (env.COMFYUI_URL || '').replace(/\/$/, '');
    const blenderBins = [env.BLENDER_BIN, '/Applications/Blender.app/Contents/MacOS/Blender', 'blender'].filter(Boolean);

    // ─── ffmpeg ──────────────────────────────────────────────
    async function probe(file) {
        const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { timeout: 60000 });
        const j = JSON.parse(stdout);
        const v = j.streams.find(s => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
        const a = j.streams.find(s => s.codec_type === 'audio');
        const [fn, fd] = String(v?.avg_frame_rate || v?.r_frame_rate || '0/1').split('/').map(Number);
        const rotation = Number(v?.side_data_list?.find(d => d.rotation !== undefined)?.rotation || v?.tags?.rotate || 0);
        const swap = Math.abs(rotation) === 90 || Math.abs(rotation) === 270;
        return {
            duration: num(j.format.duration) || num(v?.duration) || 0,
            size: num(j.format.size), bitrate: num(j.format.bit_rate), container: j.format.format_name,
            video: v ? { codec: v.codec_name, profile: v.profile, width: swap ? v.height : v.width, height: swap ? v.width : v.height, fps: fd ? +(fn / fd).toFixed(3) : null, pixFmt: v.pix_fmt, bitrate: num(v.bit_rate), rotation } : null,
            audio: a ? { codec: a.codec_name, sampleRate: num(a.sample_rate), channels: a.channels, bitrate: num(a.bit_rate) } : null,
        };
    }

    /** Proxy liviano para previsualizar y editar (540 px de ancho, H.264 por hardware). */
    async function proxy(input, out, { width = 540 } = {}) {
        await run('ffmpeg', ['-y', '-v', 'error', '-i', input, '-vf', `scale=${width}:-2`, '-c:v', 'h264_videotoolbox', '-b:v', '1500k', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out]);
        return out;
    }

    async function thumbnail(input, out, { at = 1, width = 480 } = {}) {
        await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(at), '-i', input, '-frames:v', '1', '-vf', `scale=${width}:-2`, '-q:v', '3', out]);
        return out;
    }

    /** Hoja de contacto: N fotogramas repartidos en todo el video, en grilla. */
    async function contactSheet(input, out, { cols = 4, rows = 3, width = 320, duration } = {}) {
        const dur = duration || (await probe(input)).duration || 1;
        const n = cols * rows;
        const rate = n / Math.max(0.5, dur);
        await run('ffmpeg', ['-y', '-v', 'error', '-i', input, '-vf', `fps=${rate.toFixed(5)},scale=${width}:-2,tile=${cols}x${rows}:padding=6:margin=6:color=0x111111`, '-frames:v', '1', '-q:v', '3', out]);
        return out;
    }

    /** Fotogramas sueltos en tiempos dados (para revisión con visión o storyboard). */
    async function frames(input, outDir, times, { width = 540 } = {}) {
        fs.mkdirSync(outDir, { recursive: true });
        const outs = [];
        for (const [i, t] of times.entries()) {
            const out = path.join(outDir, `frame-${String(i + 1).padStart(2, '0')}.jpg`);
            await run('ffmpeg', ['-y', '-v', 'error', '-ss', Math.max(0, t).toFixed(3), '-i', input, '-frames:v', '1', '-vf', `scale=${width}:-2`, '-q:v', '3', out]);
            outs.push({ t, file: out });
        }
        return outs;
    }

    async function ffmpegScenes(input, { threshold = 0.32 } = {}) {
        const r = await run('ffmpeg', ['-hide_banner', '-i', input, '-filter:v', `select='gt(scene,${threshold})',showinfo`, '-an', '-f', 'null', '-']).catch(e => e);
        const cuts = [...String(r.stderr).matchAll(/pts_time:([\d.]+)/g)].map(m => Number(m[1]));
        return cuts;
    }

    /** Volumen integrado (LUFS), rango y true peak con el filtro ebur128. */
    async function loudness(input) {
        const r = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', input, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']).catch(e => e);
        const s = String(r.stderr);
        const summary = s.slice(s.lastIndexOf('Summary:'));
        const pick = re => num(summary.match(re)?.[1]);
        return { integrated: pick(/I:\s+(-?[\d.]+) LUFS/), lra: pick(/LRA:\s+(-?[\d.]+) LU/), truePeak: pick(/Peak:\s+(-?[\d.]+) dBFS/) };
    }

    /** Detectores técnicos: negro, congelado y silencio (intervalos en segundos). */
    async function detectors(input, { hasAudio = true } = {}) {
        const vr = await run('ffmpeg', ['-hide_banner', '-i', input, '-vf', 'blackdetect=d=0.25:pix_th=0.10,freezedetect=n=-60dB:d=1.2', '-an', '-f', 'null', '-']).catch(e => e);
        const v = String(vr.stderr);
        const black = [...v.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
        const fs0 = [...v.matchAll(/freeze_start: ([\d.]+)/g)].map(m => Number(m[1]));
        const fe = [...v.matchAll(/freeze_end: ([\d.]+)/g)].map(m => Number(m[1]));
        const freeze = fs0.map((s, i) => [s, fe[i] ?? null]);
        let silence = [];
        if (hasAudio) {
            const ar = await run('ffmpeg', ['-hide_banner', '-i', input, '-af', 'silencedetect=n=-45dB:d=0.6', '-vn', '-f', 'null', '-']).catch(e => e);
            const a = String(ar.stderr);
            const ss = [...a.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => Math.max(0, Number(m[1])));
            const se = [...a.matchAll(/silence_end: ([\d.]+)/g)].map(m => Number(m[1]));
            silence = ss.map((s, i) => [s, se[i] ?? null]);
        }
        return { black, freeze, silence };
    }

    /**
     * Golpes de la música (onsets) y tempo: envolvente de energía con flujo positivo,
     * umbral adaptativo y elección de picos. Devuelve tiempos en segundos.
     */
    async function beats(input, { sampleRate = 11025, maxSeconds = 600 } = {}) {
        const { stdout } = await execFileP('ffmpeg', ['-v', 'error', '-t', String(maxSeconds), '-i', input, '-vn', '-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 });
        const pcm = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4));
        return detectOnsets(pcm, sampleRate);
    }

    // ─── PySceneDetect / OpenTimelineIO (entorno aislado studio/.venv-tools) ───
    const hasVenv = () => fs.existsSync(venvPython);

    async function scenes(input, { threshold = 27 } = {}) {
        if (hasVenv()) {
            try {
                const { stdout } = await run(venvPython, ['-I', path.join(toolsDir, 'scenes.py'), input, String(threshold)], { timeout: 15 * 60 * 1000 });
                const j = JSON.parse(stdout.trim().split('\n').pop());
                return { engine: 'pyscenedetect', cuts: j.cuts, scenes: j.scenes };
            } catch (err) {
                console.warn('[creative] PySceneDetect falló, uso ffmpeg:', err.message.slice(0, 200));
            }
        }
        const cuts = await ffmpegScenes(input);
        return { engine: 'ffmpeg', cuts, scenes: null };
    }

    async function otioExport(timelineJson, out) {
        if (!hasVenv()) throw new Error('OpenTimelineIO no está instalado (studio/.venv-tools)');
        const tmp = `${out}.input.json`;
        fs.writeFileSync(tmp, JSON.stringify(timelineJson));
        try {
            const { stdout } = await run(venvPython, ['-I', path.join(toolsDir, 'otio_export.py'), tmp, out], { timeout: 120000 });
            return JSON.parse(stdout.trim().split('\n').pop());
        } finally { fs.rmSync(tmp, { force: true }); }
    }

    // ─── Whisper (whisper.cpp local) ───────────────────────────
    async function transcribe(input, { lang = 'es' } = {}) {
        const mod = await import(path.join(studioDir, 'bin', 'transcribe.mjs'));
        return mod.transcribe(input, { lang });
    }

    // ─── Remotion ─────────────────────────────────────────────
    /** Copia los archivos que usa la pieza a studio/public/jobs/<id>/ (Remotion solo lee de public/). */
    function stageForRemotion(jobId, files) {
        const dir = path.join(studioDir, 'public', 'jobs', jobId);
        fs.mkdirSync(dir, { recursive: true });
        const map = {};
        for (const f of files) {
            const name = `${Object.keys(map).length}-${path.basename(f)}`;
            fs.copyFileSync(f, path.join(dir, name));
            map[f] = `jobs/${jobId}/${name}`;
        }
        return { map, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
    }

    async function remotionRender(spec, { onProgress, signal } = {}) {
        const jobFile = `${spec.out}.job.json`;
        fs.mkdirSync(path.dirname(spec.out), { recursive: true });
        fs.writeFileSync(jobFile, JSON.stringify(spec));
        try {
            await spawnTracked(process.execPath, ['bin/render-template.mjs', jobFile], {
                cwd: studioDir, signal,
                onLine: line => { const m = line.match(/^PROGRESS ([\d.]+)/); if (m) onProgress?.(Number(m[1])); },
            });
            return spec.out;
        } finally { fs.rmSync(jobFile, { force: true }); }
    }

    /** Varias piezas con una sola empaquetada de Remotion. Devuelve [{ out, ok, error }] en el mismo orden. */
    async function remotionRenderBatch(specs, { onProgress, signal } = {}) {
        if (!specs.length) return [];
        const jobFile = path.join(path.dirname(specs[0].out), `batch-${Date.now()}.job.json`);
        fs.mkdirSync(path.dirname(jobFile), { recursive: true });
        fs.writeFileSync(jobFile, JSON.stringify({ jobs: specs }));
        const results = specs.map(s => ({ out: s.out, ok: false, error: 'Sin resultado' }));
        try {
            await spawnTracked(process.execPath, ['bin/render-template.mjs', jobFile], {
                cwd: studioDir, signal,
                onLine: line => {
                    const m = line.match(/^PROGRESS ([\d.]+)/);
                    if (m) return onProgress?.(Number(m[1]));
                    const it = line.match(/^ITEM (\d+) (DONE|FAIL) ?(.*)$/);
                    if (it) results[Number(it[1])] = { out: specs[Number(it[1])].out, ok: it[2] === 'DONE', error: it[2] === 'FAIL' ? it[3] : null };
                },
            });
            return results;
        } finally { fs.rmSync(jobFile, { force: true }); }
    }

    // ─── ComfyUI (servicio HTTP en otra máquina) ─────────────────
    async function comfyStatus() {
        if (!comfyUrl) return { available: false, detail: 'Define COMFYUI_URL (ComfyUI corriendo en otra máquina)' };
        try {
            const r = await fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(4000) });
            if (!r.ok) return { available: false, detail: `ComfyUI respondió ${r.status}` };
            const j = await r.json();
            return { available: true, version: j.system?.comfyui_version || '?', detail: `${j.devices?.[0]?.name || 'dispositivo'} en ${comfyUrl}` };
        } catch (err) { return { available: false, detail: `Sin conexión con ${comfyUrl}: ${err.message}` }; }
    }

    /** Ejecuta un workflow (formato API de ComfyUI) y descarga las salidas a outDir. */
    async function comfyRun(workflow, outDir, { signal, timeoutMs = 20 * 60 * 1000 } = {}) {
        if (!comfyUrl) throw new Error('ComfyUI no está configurado (COMFYUI_URL)');
        const r = await fetch(`${comfyUrl}/prompt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: workflow }), signal });
        if (!r.ok) throw new Error(`ComfyUI rechazó el workflow: ${r.status} ${(await r.text()).slice(0, 200)}`);
        const { prompt_id: id } = await r.json();
        const t0 = Date.now();
        while (Date.now() - t0 < timeoutMs) {
            if (signal?.aborted) throw Object.assign(new Error('Cancelado'), { cancelled: true });
            await new Promise(res => setTimeout(res, 2000));
            const h = await (await fetch(`${comfyUrl}/history/${id}`, { signal })).json();
            const entry = h[id];
            if (!entry) continue;
            if (entry.status?.status_str === 'error') throw new Error('ComfyUI terminó con error');
            fs.mkdirSync(outDir, { recursive: true });
            const outs = [];
            for (const node of Object.values(entry.outputs || {})) {
                for (const f of [...(node.images || []), ...(node.gifs || []), ...(node.videos || [])]) {
                    const q = new URLSearchParams({ filename: f.filename, subfolder: f.subfolder || '', type: f.type || 'output' });
                    const buf = Buffer.from(await (await fetch(`${comfyUrl}/view?${q}`, { signal })).arrayBuffer());
                    const dest = path.join(outDir, path.basename(f.filename));
                    fs.writeFileSync(dest, buf);
                    outs.push(dest);
                }
            }
            return outs;
        }
        throw new Error('ComfyUI tardó demasiado');
    }

    // ─── Blender (línea de comandos) ────────────────────────────
    async function blenderBin() {
        for (const b of blenderBins) {
            try { const { stdout } = await run(b, ['--version'], { timeout: 15000 }); return { bin: b, version: stdout.split('\n')[0] }; } catch { /* siguiente */ }
        }
        return null;
    }

    async function blenderRender({ blendFile, script, out, frame = null }, { signal } = {}) {
        const b = await blenderBin();
        if (!b) throw new Error('Blender no está instalado');
        const args = ['-b', ...(blendFile ? [blendFile] : []), ...(script ? ['--python', script] : []), '-o', out, ...(frame !== null ? ['-f', String(frame)] : ['-a'])];
        await spawnTracked(b.bin, args, { signal });
        return out;
    }

    // ─── Estado de todos los motores ───────────────────────────
    async function version(cmd, args, pick = s => s.split('\n')[0]) {
        try { const { stdout, stderr } = await run(cmd, args, { timeout: 15000 }); return pick(stdout || stderr); } catch { return null; }
    }

    async function status() {
        const pkg = p => { try { return JSON.parse(fs.readFileSync(path.join(studioDir, 'node_modules', p, 'package.json'), 'utf8')).version; } catch { return null; } };
        const [ff, magick, venvInfo, blender, comfy] = await Promise.all([
            version('ffmpeg', ['-version'], s => s.match(/ffmpeg version (\S+)/)?.[1]),
            version('magick', ['-version'], s => s.match(/ImageMagick (\S+)/)?.[1]),
            hasVenv() ? version(venvPython, ['-I', '-c', 'import scenedetect, opentimelineio; print(scenedetect.__version__, opentimelineio.__version__)']) : null,
            blenderBin(),
            comfyStatus(),
        ]);
        const [sd, otio] = venvInfo ? venvInfo.trim().split(' ') : [null, null];
        const whisperOk = fs.existsSync(whisperModel) && Boolean(await version('/usr/bin/which', ['whisper-cli']));
        return [
            { id: 'ffmpeg', name: 'FFmpeg', role: 'Corte, color, LUTs, transiciones, mezcla, QA técnico', available: !!ff, version: ff, license: 'LGPL/GPL (binario de Homebrew)' },
            { id: 'remotion', name: 'Remotion', role: 'Motion graphics, tipografía, overlays con alfa', available: !!pkg('remotion'), version: pkg('remotion'), license: 'Remotion License' },
            { id: 'whisper', name: 'whisper.cpp', role: 'Transcripción y subtítulos por palabra', available: whisperOk, version: whisperOk ? path.basename(whisperModel) : null, license: 'MIT' },
            { id: 'scenedetect', name: 'PySceneDetect', role: 'Detección de planos', available: !!sd, version: sd, license: 'BSD-3-Clause', fallback: 'ffmpeg (filtro scene)' },
            { id: 'otio', name: 'OpenTimelineIO', role: 'Exportar timeline a Resolve / editores', available: !!otio, version: otio, license: 'Apache-2.0', fallback: 'EDL CMX3600' },
            { id: 'imagemagick', name: 'ImageMagick', role: 'Imágenes y miniaturas', available: !!magick, version: magick, license: 'ImageMagick License' },
            { id: 'hyperframes', name: 'HyperFrames', role: 'Composiciones HTML + GSAP', available: !!pkg('hyperframes'), version: pkg('hyperframes'), license: 'Apache-2.0', detail: pkg('hyperframes') ? null : 'Diferido (Fase 3): cd studio && npm i -E hyperframes' },
            { id: 'blender', name: 'Blender', role: '3D y renders de producto', available: !!blender, version: blender?.version || null, license: 'GPL (renders libres)', detail: blender ? null : 'No instalado (requiere ~1 GB libre)' },
            { id: 'comfyui', name: 'ComfyUI', role: 'Generación local de imagen/video', available: comfy.available, version: comfy.version || null, license: 'GPL-3.0 (servicio aparte)', detail: comfy.detail },
        ];
    }

    return { run, probe, proxy, thumbnail, contactSheet, frames, ffmpegScenes, scenes, loudness, detectors, beats, otioExport, transcribe, stageForRemotion, remotionRender, remotionRenderBatch, comfyStatus, comfyRun, blenderBin, blenderRender, status, hasVenv };
}

/** Onsets por flujo de energía (puro JS, probado en tests). */
export function detectOnsets(pcm, sampleRate, { hop = 256, win = 1024 } = {}) {
    const frames = Math.max(0, Math.floor((pcm.length - win) / hop));
    const energy = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
        let e = 0;
        const o = i * hop;
        for (let j = 0; j < win; j++) e += pcm[o + j] * pcm[o + j];
        energy[i] = Math.log1p(e);
    }
    const flux = new Float32Array(frames);
    for (let i = 1; i < frames; i++) flux[i] = Math.max(0, energy[i] - energy[i - 1]);
    const fps = sampleRate / hop;
    // El flujo sube cuando la ventana empieza a cubrir el golpe: el golpe está al final de la ventana.
    const timeOf = i => (i * hop + win - hop / 2) / sampleRate;
    const W = Math.round(fps * 0.5);
    const minGap = Math.round(fps * 0.12);
    const onsets = [];
    let last = -Infinity;
    for (let i = 1; i < frames - 1; i++) {
        let sum = 0, n = 0;
        for (let k = Math.max(0, i - W); k < Math.min(frames, i + W); k++) { sum += flux[k]; n++; }
        const thr = (sum / n) * 1.5 + 0.02;
        if (flux[i] > thr && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && i - last >= minGap) {
            onsets.push(+timeOf(i).toFixed(3));
            last = i;
        }
    }
    // Tempo: histograma de intervalos entre onsets cercanos, doblado al rango 70–180 BPM.
    const votes = new Map();
    for (let i = 0; i < onsets.length; i++) {
        for (let j = i + 1; j < Math.min(onsets.length, i + 6); j++) {
            let bpm = 60 / (onsets[j] - onsets[i]);
            if (!Number.isFinite(bpm) || bpm <= 0) continue;
            while (bpm < 70) bpm *= 2;
            while (bpm > 180) bpm /= 2;
            const key = Math.round(bpm);
            votes.set(key, (votes.get(key) || 0) + 1);
        }
    }
    let bpm = null, best = 0;
    for (const [k, v] of votes) {
        const score = v + (votes.get(k - 1) || 0) * 0.5 + (votes.get(k + 1) || 0) * 0.5;
        if (score > best) { best = score; bpm = k; }
    }
    // Afinado: promedio de los intervalos (y sus múltiplos) que caen a ±6% del período elegido.
    if (bpm) {
        const period = 60 / bpm;
        const fits = [];
        for (let i = 0; i < onsets.length; i++) {
            for (let j = i + 1; j < Math.min(onsets.length, i + 6); j++) {
                const d = onsets[j] - onsets[i];
                const n = Math.max(1, Math.round(d / period));
                if (Math.abs(d / n - period) / period < 0.06) fits.push(d / n);
            }
        }
        if (fits.length) bpm = +(60 / (fits.reduce((x, y) => x + y, 0) / fits.length)).toFixed(1);
    }
    // Rejilla de pulsos alineada al onset más fuerte del primer tramo.
    const grid = [];
    if (bpm && onsets.length) {
        const period = 60 / bpm;
        const duration = pcm.length / sampleRate;
        let t0 = onsets[0] - Math.round(onsets[0] / period) * period;
        if (t0 < 0) t0 = t0 > -0.03 ? 0 : t0 + period;
        for (let t = t0; t < duration; t += period) grid.push(+t.toFixed(3));
    }
    return { onsets, bpm, grid };
}
