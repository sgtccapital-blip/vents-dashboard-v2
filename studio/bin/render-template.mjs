// Renderiza cualquier composición registrada en src/Root.jsx a partir de un archivo de trabajo JSON.
// Lo usa la cola del Creative Studio (src/services/creativeStudio/engines.js).
//
// Uso: node bin/render-template.mjs <job.json>
//   { "composition": "LibraryPiece", "props": {...}, "out": "/ruta/salida.mp4",
//     "quality": "draft" | "final", "alpha": false, "still": false, "frame": 0 }
//
// draft  → media resolución, CRF alto: para previews y aprobaciones (barato).
// final  → resolución completa, CRF 16 (o ProRes 4444 con alfa).
// alpha  → ProRes 4444 con canal alfa (.mov) para superponer en el timeline con ffmpeg.
// Imprime "PROGRESS 0.42" mientras renderiza y "DONE <ruta>" al terminar.
// Lote: { "jobs": [job, ...] } → una sola empaquetada; imprime "ITEM i DONE|FAIL ..." por pieza.
import fs from 'fs';
import path from 'path';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { syncBrandsToStudio } from './lib.mjs';
import { getBundle } from './render-brief.mjs';

const file = process.argv[2];
if (!file) {
    console.error('Uso: node bin/render-template.mjs <job.json>');
    process.exit(1);
}

async function renderOne(job, serveUrl, report) {
    if (!job.composition || !job.out) throw new Error('El trabajo necesita "composition" y "out"');
    fs.mkdirSync(path.dirname(job.out), { recursive: true });
    const inputProps = job.props || {};
    const composition = await selectComposition({ serveUrl, id: job.composition, inputProps });
    const scale = job.quality === 'final' ? 1 : (job.scale || 0.5);
    if (job.still) {
        await renderStill({ composition, serveUrl, output: job.out, inputProps, frame: job.frame || 0, imageFormat: job.out.endsWith('.jpg') ? 'jpeg' : 'png', scale });
        return;
    }
    const common = { composition, serveUrl, outputLocation: job.out, inputProps, scale, onProgress: ({ progress }) => report(progress), concurrency: job.concurrency || null };
    if (job.alpha) {
        await renderMedia({ ...common, codec: 'prores', proResProfile: '4444', imageFormat: 'png', pixelFormat: 'yuva444p10le' });
    } else {
        await renderMedia({ ...common, codec: 'h264', crf: job.quality === 'final' ? 16 : 28, ...(job.muted ? { muted: true } : {}) });
    }
}

try {
    const spec = JSON.parse(fs.readFileSync(file, 'utf-8'));
    // Lote: { "jobs": [ ... ] } empaqueta una sola vez y renderiza cada pieza; un fallo no detiene el resto.
    const jobs = Array.isArray(spec.jobs) ? spec.jobs : [spec];
    syncBrandsToStudio();
    const serveUrl = await getBundle();
    let last = -1;
    let failures = 0;
    for (const [i, job] of jobs.entries()) {
        const report = progress => {
            const p = Math.round(((i + progress) / jobs.length) * 100);
            if (p !== last) { last = p; console.log(`PROGRESS ${(p / 100).toFixed(2)}`); }
        };
        try {
            await renderOne(job, serveUrl, report);
            console.log(Array.isArray(spec.jobs) ? `ITEM ${i} DONE ${job.out}` : `DONE ${job.out}`);
        } catch (err) {
            if (!Array.isArray(spec.jobs)) throw err;
            failures++;
            console.log(`ITEM ${i} FAIL ${String(err.message).split('\n')[0].slice(0, 300)}`);
        }
    }
    if (Array.isArray(spec.jobs)) console.log(`DONE ${jobs.length - failures}/${jobs.length}`);
} catch (err) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
}
