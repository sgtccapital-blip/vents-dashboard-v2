// Biblioteca creativa del Creative Studio: cada pieza tiene motor, parámetros editables, licencia,
// versión y preview real (generado por la cola con el motor correspondiente).
//
// Todo lo de esta biblioteca es material propio de ARRIVE: las animaciones están programadas en
// studio/src/library/LibraryPiece.jsx, los LUTs se calculan aquí (.cube), los efectos de sonido se
// sintetizan con ffmpeg y las transiciones/efectos son filtros de ffmpeg. Uso comercial sin restricciones.
import fs from 'fs';
import path from 'path';

export const LIB_VERSION = '1.0.0';
export const OWN_LICENSE = 'Propio ARRIVE — uso comercial libre';

export const CATEGORIES = {
    transition: 'Transiciones', typography: 'Animaciones tipográficas', intro: 'Intros', outro: 'Outros', lowerThird: 'Lower thirds',
    subtitle: 'Subtítulos', logo: 'Animaciones de logo', productReveal: 'Product reveals', appDemo: 'App demos', flyer: 'Animated flyers',
    vfx: 'Efectos visuales', sfx: 'Efectos de sonido', lut: 'LUTs', colorPreset: 'Presets de color', style: 'Estilos cinematográficos',
};

const P = (key, label, type, def, extra = {}) => ({ key, label, type, default: def, ...extra });
const dur = (d, min = 0.5, max = 12) => P('durationSec', 'Duración (s)', 'number', d, { min, max, step: 0.1 });
const text = (d, label = 'Texto') => P('text', label, 'text', d);
const position = d => P('position', 'Posición', 'select', d, { options: ['top', 'center', 'bottom'] });
const size = d => P('size', 'Tamaño', 'number', d, { min: 30, max: 260, step: 2 });
const color = (key = 'color', label = 'Color (vacío = marca)') => P(key, label, 'color', '');

const remotion = (id, category, name, description, params, tags = []) => ({ id, category, name, description, engine: 'remotion', variant: id, usage: 'overlay', params, tags });

// ─── Remotion ─────────────────────────────────────────────────
const REMOTION_ITEMS = [
    remotion('type-mask-rise', 'typography', 'Mask rise', 'Líneas que suben desde una máscara, una tras otra.', [text('MEMBERS\nOF THE NIGHT'), dur(2.5), position('center'), size(120), P('stagger', 'Retardo entre líneas (frames)', 'number', 5, { min: 0, max: 20 }), P('accentLast', 'Última línea en color de acento', 'boolean', true), color()], ['editorial', 'elegante']),
    remotion('type-letter-stagger', 'typography', 'Letter stagger', 'Letras que caen con rebote escalonado.', [text('TILL LATE'), dur(2.5), position('center'), size(130), P('stagger', 'Retardo por letra (frames)', 'number', 2, { min: 0, max: 8 }), color()], ['energía']),
    remotion('type-scale-punch', 'typography', 'Scale punch', 'Golpe de escala con desenfoque, para palabras clave.', [text('SOLD OUT'), dur(1.6), position('center'), size(150), color()], ['impacto', 'hype']),
    remotion('type-kinetic-words', 'typography', 'Kinetic words', 'Una palabra por golpe, alternando blanco y acento.', [text('LA NOCHE ES NUESTRA'), dur(2.4), position('center'), size(120), color()], ['ritmo', 'música']),
    remotion('type-typewriter', 'typography', 'Typewriter', 'Máquina de escribir con cursor de acento.', [text('esta noche, solo invitados'), dur(3), position('bottom'), size(64), P('cps', 'Caracteres por segundo', 'number', 18, { min: 4, max: 60 })], ['narrativo']),
    remotion('type-blur-in', 'typography', 'Blur in', 'Aparece desde desenfoque con tracking que se cierra.', [text('AFTER DARK'), dur(2.5), position('center'), size(130), color()], ['lujo', 'cine']),
    remotion('intro-logo-reveal', 'intro', 'Logo reveal', 'Logo desde desenfoque con barrido de luz de acento.', [dur(3), P('logoSize', 'Ancho del logo', 'number', 640, { min: 200, max: 1000 }), P('tagline', 'Tagline', 'text', '')], ['marca']),
    remotion('intro-title-card', 'intro', 'Title card', 'Barra de acento + kicker + título.', [P('kicker', 'Kicker', 'text', 'VIERNES 04 · DIC'), P('title', 'Título', 'text', 'THE ROOM'), dur(2.8), size(130)], ['evento']),
    remotion('outro-endcard', 'outro', 'End card', 'Cierre de marca: logo, CTA y handle.', [P('cta', 'CTA', 'text', 'Request access'), P('handle', 'Handle', 'text', ''), dur(2.5), P('solid', 'Fondo de marca', 'boolean', true)], ['cierre']),
    remotion('outro-cta-swipe', 'outro', 'CTA swipe up', 'Flecha animada y CTA para historias.', [P('cta', 'CTA', 'text', 'LINK EN BIO'), P('sub', 'Subtexto', 'text', 'tickets limitados'), dur(2.5)], ['historias']),
    remotion('lt-bar-slide', 'lowerThird', 'Bar slide', 'Nombre en barra de acento + descripción en barra oscura.', [P('name', 'Nombre', 'text', 'DJ INVITADO'), P('title', 'Descripción', 'text', 'Live set · 1:00 AM'), dur(3.5), P('bottom', 'Altura desde abajo (%)', 'number', 24, { min: 8, max: 60 })], ['entrevista', 'artistas']),
    remotion('lt-minimal-line', 'lowerThird', 'Minimal line', 'Línea fina de acento que se dibuja y texto limpio.', [P('name', 'Nombre', 'text', 'Ana Pérez'), P('title', 'Descripción', 'text', 'Chef ejecutiva'), dur(3.5), P('bottom', 'Altura desde abajo (%)', 'number', 24, { min: 8, max: 60 })], ['editorial']),
    remotion('lt-tag-pill', 'lowerThird', 'Tag pill', 'Píldoras redondeadas estilo social.', [P('name', 'Etiqueta', 'text', 'LINE UP'), P('title', 'Detalle', 'text', 'Sábado 13 · 11 PM'), dur(3), P('bottom', 'Altura desde abajo (%)', 'number', 24, { min: 8, max: 60 })], ['social']),
    remotion('sub-karaoke', 'subtitle', 'Karaoke', 'Página de 3 palabras; la que suena va en color de acento.', [text('esto es lo que pasa cuando la noche se pone buena'), dur(3.5), size(78), P('wordsPerPage', 'Palabras por página', 'number', 3, { min: 1, max: 6 }), color('highlight', 'Color de la palabra activa')], ['tiktok']),
    remotion('sub-pop-word', 'subtitle', 'Pop word', 'Una palabra gigante por vez con rebote.', [text('esto es lo que pasa cuando la noche se pone buena'), dur(3.5), size(110), color('highlight', 'Color')], ['hype']),
    remotion('sub-boxed', 'subtitle', 'Boxed', 'Subtítulo limpio en caja oscura (accesible).', [text('esto es lo que pasa cuando la noche se pone buena'), dur(3.5), size(50), P('wordsPerPage', 'Palabras por página', 'number', 5, { min: 2, max: 10 })], ['accesible', 'corporativo']),
    { ...remotion('logo-sting', 'logo', 'Logo sting de marca', 'La animación firma de cada marca (composición LogoSting).', [dur(3, 3, 3)], ['marca']), composition: 'LogoSting', variant: null },
    remotion('logo-glitch', 'logo', 'Logo glitch', 'Logo con cortes RGB y glitch de entrada.', [dur(2.5), P('logoSize', 'Ancho del logo', 'number', 620, { min: 200, max: 1000 })], ['electrónica', 'urbano']),
    remotion('logo-draw-scale', 'logo', 'Ring draw', 'Anillo que se dibuja y símbolo que escala.', [dur(2.5), P('logoSize', 'Tamaño del símbolo', 'number', 360, { min: 120, max: 700 })], ['minimal']),
    remotion('product-light-sweep', 'productReveal', 'Light sweep', 'Producto con halo de acento y barrido de luz.', [P('image', 'Imagen del producto (asset)', 'asset', ''), P('title', 'Nombre', 'text', 'Edición limitada'), P('price', 'Precio / dato', 'text', 'US$ 35'), dur(3.5)], ['producto', 'bebidas']),
    remotion('product-orbit-zoom', 'productReveal', 'Orbit zoom', 'Giro en perspectiva con zoom lento.', [P('image', 'Imagen del producto (asset)', 'asset', ''), P('title', 'Nombre', 'text', 'Nuevo'), dur(4)], ['producto']),
    remotion('app-phone-scroll', 'appDemo', 'Phone scroll', 'Teléfono que entra y hace scroll por una captura.', [P('screen', 'Captura de pantalla (asset)', 'asset', ''), P('caption', 'Titular', 'text', 'Reserva en 2 toques'), P('scroll', 'Recorrido del scroll (0–1)', 'number', 0.55, { min: 0, max: 0.9, step: 0.05 }), dur(4.5)], ['app', 'tech']),
    remotion('flyer-event', 'flyer', 'Event flyer', 'Flyer animado: fecha, título, line up, lugar y CTA.', [P('date', 'Fecha', 'text', 'VIERNES 12 · DIC'), P('title', 'Título', 'text', 'NOCHE DE ESTRENO'), P('lineup', 'Line up (una línea por artista)', 'textarea', 'DJ UNO\nDJ DOS\nB2B ESPECIAL'), P('venue', 'Lugar', 'text', 'Casco Antiguo · Panamá'), P('cta', 'CTA', 'text', 'TICKETS'), size(150), dur(5)], ['evento', 'flyer']),
];

// ─── Transiciones (xfade de ffmpeg) ───────────────────────────
const XFADES = [
    ['fade', 'Fundido cruzado', 'clásico'], ['fadeblack', 'Fundido a negro', 'elegante'], ['fadewhite', 'Flash a blanco', 'energía'],
    ['dissolve', 'Disolución de grano', 'textura'], ['wipeleft', 'Barrido a la izquierda', 'dinámico'], ['slideup', 'Deslizar hacia arriba', 'historias'],
    ['smoothleft', 'Barrido suave', 'fluido'], ['circleopen', 'Iris que abre', 'reveal'], ['radial', 'Radial', 'reloj'],
    ['zoomin', 'Zoom in', 'impacto'], ['pixelize', 'Pixelado', 'glitch'], ['hblur', 'Desenfoque horizontal', 'velocidad'],
    ['squeezev', 'Compresión vertical', 'raro'], ['distance', 'Distancia', 'onírico'], ['hlwind', 'Viento', 'rápido'],
];
const TRANSITION_ITEMS = XFADES.map(([x, name, tag]) => ({
    id: `tr-${x}`, category: 'transition', name, description: `Transición xfade "${x}" de ffmpeg entre dos planos.`,
    engine: 'ffmpeg', usage: 'transition', xfade: x, tags: [tag],
    params: [P('duration', 'Duración (s)', 'number', x === 'fadewhite' ? 0.25 : 0.45, { min: 0.1, max: 2, step: 0.05 })],
}));
TRANSITION_ITEMS.unshift({ id: 'tr-cut', category: 'transition', name: 'Corte directo', description: 'Corte seco, sin transición.', engine: 'ffmpeg', usage: 'transition', xfade: null, tags: ['ritmo'], params: [] });

// ─── LUTs (.cube calculados) ──────────────────────────────────
const clamp01 = v => Math.min(1, Math.max(0, v));
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a, b, t) => a + (b - a) * t;
const scurve = (v, k = 1) => clamp01(v + k * 0.5 * Math.sin((v - 0.5) * Math.PI * 2) * -0.08 + k * (v - 0.5) * 0.18);
const sat = ([r, g, b], s) => { const l = luma(r, g, b); return [mix(l, r, s), mix(l, g, s), mix(l, b, s)]; };

export const LUT_FUNCTIONS = {
    'lut-teal-orange': ([r, g, b]) => {
        const l = luma(r, g, b);
        const sh = 1 - l, hi = l;
        return sat([r * 0.92 + hi * 0.08 - sh * 0.03, g * 0.97 + sh * 0.02, b * 0.9 + sh * 0.1 - hi * 0.05], 1.12).map(v => scurve(v));
    },
    'lut-bleach-bypass': ([r, g, b]) => { const l = luma(r, g, b); return sat([r, g, b], 0.45).map(v => scurve(mix(v, l, 0.2), 1.6)); },
    'lut-warm-film': ([r, g, b]) => [0.04 + r * 0.96 * 1.04, 0.035 + g * 0.95, 0.03 + b * 0.86].map(v => clamp01(v - Math.max(0, v - 0.85) * 0.4)),
    'lut-cool-night': ([r, g, b]) => { const l = luma(r, g, b); const [rr, gg, bb] = sat([r, g, b], 0.75); return [rr * 0.88, gg * 0.95, bb * 1.05 + (1 - l) * 0.06].map(v => scurve(v, 1.2)); },
    'lut-mono-contrast': ([r, g, b]) => { const l = scurve(luma(r, g, b), 1.8); return [l, l, l]; },
    'lut-neon-nights': ([r, g, b]) => { const [rr, gg, bb] = sat([r, g, b], 1.45); return [rr * 1.05 + bb * 0.06, gg * 0.9, bb * 1.1 + rr * 0.04].map(v => scurve(v, 1.3)); },
};
const LUT_NAMES = {
    'lut-teal-orange': ['Teal & orange', 'Sombras verde azuladas, pieles cálidas. Look de cine comercial.'],
    'lut-bleach-bypass': ['Bleach bypass', 'Desaturado con contraste alto; editorial y duro.'],
    'lut-warm-film': ['Warm film', 'Negros levantados, tono cálido y luces suaves (película).'],
    'lut-cool-night': ['Cool night', 'Noche fría y elegante, sombras azules.'],
    'lut-mono-contrast': ['Mono contrast', 'Blanco y negro con curva en S.'],
    'lut-neon-nights': ['Neon nights', 'Saturación alta magenta/cian para club.'],
};

/** Texto .cube (Adobe/Resolve) de 33³ para una función de color. */
export function cubeText(id, fn, size = 33) {
    const lines = [`TITLE "ARRIVE ${id}"`, `LUT_3D_SIZE ${size}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0'];
    for (let bi = 0; bi < size; bi++) for (let gi = 0; gi < size; gi++) for (let ri = 0; ri < size; ri++) {
        const out = fn([ri / (size - 1), gi / (size - 1), bi / (size - 1)]).map(v => clamp01(v).toFixed(6));
        lines.push(out.join(' '));
    }
    return `${lines.join('\n')}\n`;
}

const LUT_ITEMS = Object.keys(LUT_FUNCTIONS).map(id => ({
    id, category: 'lut', name: LUT_NAMES[id][0], description: LUT_NAMES[id][1], engine: 'ffmpeg', usage: 'clipFilter', tags: ['color'],
    file: `luts/${id}.cube`, params: [P('intensity', 'Intensidad', 'number', 0.8, { min: 0, max: 1, step: 0.05 })],
}));

// ─── Presets de color (eq/colorbalance/curves) ───────────────
const COLOR_PRESETS = {
    'color-punchy': ['Punchy', 'Más contraste y saturación para redes.', i => `eq=contrast=${(1 + 0.18 * i).toFixed(3)}:saturation=${(1 + 0.35 * i).toFixed(3)}`],
    'color-faded-matte': ['Faded matte', 'Negros lavados y saturación baja.', i => `curves=all='0/${(0.08 * i).toFixed(3)} 1/${(1 - 0.05 * i).toFixed(3)}',eq=saturation=${(1 - 0.25 * i).toFixed(3)}`],
    'color-night-boost': ['Night boost', 'Levanta sombras de material nocturno con poco ruido.', i => `eq=gamma=${(1 + 0.25 * i).toFixed(3)}:contrast=${(1 + 0.08 * i).toFixed(3)},hqdn3d=${(2 * i).toFixed(2)}`],
    'color-skin-warm': ['Skin warm', 'Pieles cálidas, medios tonos dorados.', i => `colorbalance=rm=${(0.06 * i).toFixed(3)}:gm=${(0.01 * i).toFixed(3)}:bm=${(-0.06 * i).toFixed(3)}`],
    'color-clean-neutral': ['Clean neutral', 'Corrección neutra: balance y contraste suave.', i => `eq=contrast=${(1 + 0.06 * i).toFixed(3)},colorbalance=bs=${(-0.02 * i).toFixed(3)}`],
};
const COLOR_ITEMS = Object.entries(COLOR_PRESETS).map(([id, [name, description]]) => ({
    id, category: 'colorPreset', name, description, engine: 'ffmpeg', usage: 'clipFilter', tags: ['color'],
    params: [P('intensity', 'Intensidad', 'number', 1, { min: 0, max: 1.5, step: 0.05 })],
}));

// ─── Efectos visuales (filtros de ffmpeg) ─────────────────────
const VFX = {
    'vfx-film-grain': ['Grano de película', 'Grano temporal fino.', p => `noise=alls=${Math.round(p.amount ?? 14)}:allf=t+u`, [P('amount', 'Cantidad', 'number', 14, { min: 2, max: 40 })]],
    'vfx-vignette': ['Viñeta', 'Oscurece los bordes.', p => `vignette=angle=${(Math.PI / (p.strength ?? 5)).toFixed(4)}`, [P('strength', 'Suavidad (más = suave)', 'number', 5, { min: 2.5, max: 9, step: 0.5 })]],
    'vfx-vhs': ['VHS', 'Desfase de color, ruido y saturación de cinta.', p => `rgbashift=rh=-${p.shift ?? 4}:bh=${p.shift ?? 4},noise=alls=12:allf=t,eq=saturation=1.25`, [P('shift', 'Desfase (px)', 'number', 4, { min: 1, max: 12 })]],
    'vfx-glow': ['Glow', 'Brillo difuso en las luces (luces de club).', p => `split[gl_a][gl_b];[gl_b]gblur=sigma=${p.radius ?? 18}[gl_c];[gl_a][gl_c]blend=all_mode=screen:all_opacity=${p.opacity ?? 0.35}`, [P('radius', 'Radio', 'number', 18, { min: 4, max: 60 }), P('opacity', 'Intensidad', 'number', 0.35, { min: 0.05, max: 0.9, step: 0.05 })]],
    'vfx-rgb-split': ['RGB split', 'Separación de canales para golpes.', p => `rgbashift=rh=${p.shift ?? 6}:gv=-${Math.round((p.shift ?? 6) / 2)}:bh=-${p.shift ?? 6}`, [P('shift', 'Separación (px)', 'number', 6, { min: 1, max: 20 })]],
    'vfx-shake': ['Camera shake', 'Temblor de cámara suave (handheld).', p => { const a = (p.amount ?? 0.015).toFixed(4); return `crop=iw*0.94:ih*0.94:iw*0.03+sin(n*1.7)*iw*${a}:ih*0.03+cos(n*1.3)*ih*${a},scale=ceil(iw/0.94/2)*2:ceil(ih/0.94/2)*2`; }, [P('amount', 'Amplitud', 'number', 0.015, { min: 0.002, max: 0.03, step: 0.001 })]],
    'vfx-letterbox': ['Letterbox', 'Barras negras de cine.', p => { const h = (p.bar ?? 0.08).toFixed(3); return `drawbox=x=0:y=0:w=iw:h=ih*${h}:color=black:t=fill,drawbox=x=0:y=ih*(1-${h}):w=iw:h=ih*${h}:color=black:t=fill`; }, [P('bar', 'Alto de cada barra (0–0.2)', 'number', 0.08, { min: 0.02, max: 0.2, step: 0.01 })]],
};
const VFX_ITEMS = Object.entries(VFX).map(([id, [name, description, , params]]) => ({ id, category: 'vfx', name, description, engine: 'ffmpeg', usage: 'clipFilter', tags: ['vfx'], params }));

// ─── Efectos de sonido (sintetizados con ffmpeg lavfi) ────────
export const SFX = {
    'sfx-whoosh': ['Whoosh', 'Ráfaga de aire para transiciones.', d => `anoisesrc=d=${d}:c=pink:a=0.7,bandpass=f=1400:width_type=h:w=1800,volume=13dB,aphaser=speed=2,afade=t=in:d=${(d * 0.55).toFixed(3)},afade=t=out:st=${(d * 0.55).toFixed(3)}:d=${(d * 0.45).toFixed(3)}`, 0.8],
    'sfx-riser': ['Riser', 'Subida tonal para anticipar el drop.', d => `aevalsrc='0.35*sin(2*PI*(180*t+${(900 / (2 * d)).toFixed(2)}*t*t))+0.08*(random(0)-0.5)':d=${d}:s=48000,afade=t=in:d=${(d * 0.8).toFixed(3)},afade=t=out:st=${(d - 0.05).toFixed(3)}:d=0.05`, 3],
    'sfx-impact': ['Impact', 'Golpe grave para cortes fuertes.', d => `aevalsrc='0.95*sin(2*PI*52*t)*exp(-5*t)+0.4*(random(0)-0.5)*exp(-40*t)':d=${d}:s=48000,lowpass=f=900`, 1.2],
    'sfx-click': ['UI click', 'Clic seco para apps y textos.', d => `aevalsrc='0.8*sin(2*PI*2200*t)*exp(-90*t)':d=${d}:s=48000`, 0.08],
    'sfx-glitch': ['Glitch', 'Ráfaga digital entrecortada.', d => `aevalsrc='0.45*sin(2*PI*(420+320*sin(2*PI*28*t))*t)*mod(floor(t*44),2)':d=${d}:s=48000,acrusher=bits=6:mode=log`, 0.4],
    'sfx-sub-drop': ['Sub drop', 'Caída de sub-grave tras el riser.', d => `aevalsrc='0.95*sin(2*PI*(110*t-${(70 / (2 * d)).toFixed(2)}*t*t))*exp(-1.2*t)':d=${d}:s=48000`, 1.8],
};
const SFX_ITEMS = Object.entries(SFX).map(([id, [name, description, , def]]) => ({
    id, category: 'sfx', name, description, engine: 'ffmpeg', usage: 'audio', tags: ['audio'],
    params: [P('durationSec', 'Duración (s)', 'number', def, { min: 0.05, max: 8, step: 0.05 }), P('gain', 'Volumen (dB)', 'number', -6, { min: -30, max: 6 })],
}));

/** Filtro lavfi del efecto de sonido. */
export function sfxFilter(id, durationSec) {
    const def = SFX[id];
    if (!def) throw new Error(`Efecto de sonido desconocido: ${id}`);
    return def[2](Number(durationSec || def[3]).toFixed(3));
}

// ─── Estilos cinematográficos (combinaciones de la biblioteca) ──
const STYLE_ITEMS = [
    { id: 'style-nightlife-neon', name: 'Nightlife neon', description: 'Club: color neón, glow, grano, cortes al golpe y tipografía cinética.', bundle: { lut: 'lut-neon-nights', vfx: ['vfx-glow', 'vfx-film-grain'], transition: 'tr-cut', accentTransition: 'tr-fadewhite', typography: 'type-kinetic-words', subtitle: 'sub-pop-word', sfx: ['sfx-impact'], cutOnBeat: true } },
    { id: 'style-editorial-luxury', name: 'Editorial luxury', description: 'Lujo sobrio: bleach bypass suave, letterbox, fundidos lentos y mask rise.', bundle: { lut: 'lut-bleach-bypass', lutIntensity: 0.5, vfx: ['vfx-letterbox', 'vfx-vignette'], transition: 'tr-fadeblack', typography: 'type-mask-rise', subtitle: 'sub-boxed', sfx: ['sfx-whoosh'], cutOnBeat: false } },
    { id: 'style-documentary-raw', name: 'Documentary raw', description: 'Documental: color limpio, cámara en mano, typewriter y lower thirds mínimos.', bundle: { colorPreset: 'color-clean-neutral', vfx: ['vfx-shake'], transition: 'tr-cut', typography: 'type-typewriter', lowerThird: 'lt-minimal-line', subtitle: 'sub-boxed', cutOnBeat: false } },
    { id: 'style-high-energy-party', name: 'High energy party', description: 'Fiesta: punchy, RGB split en los golpes, zoom-in y letter stagger.', bundle: { colorPreset: 'color-punchy', vfx: ['vfx-rgb-split'], transition: 'tr-zoomin', typography: 'type-letter-stagger', subtitle: 'sub-karaoke', sfx: ['sfx-riser', 'sfx-sub-drop'], cutOnBeat: true } },
    { id: 'style-warm-dinner', name: 'Warm dinner', description: 'Cenas y gastronomía: warm film, pieles cálidas, fundidos y blur in.', bundle: { lut: 'lut-warm-film', colorPreset: 'color-skin-warm', vfx: ['vfx-film-grain'], transition: 'tr-fade', typography: 'type-blur-in', lowerThird: 'lt-tag-pill', cutOnBeat: false } },
].map(s => ({ ...s, category: 'style', engine: 'bundle', usage: 'style', tags: ['estilo'], params: [] }));

const BUILTIN = [...REMOTION_ITEMS, ...TRANSITION_ITEMS, ...LUT_ITEMS, ...COLOR_ITEMS, ...VFX_ITEMS, ...SFX_ITEMS, ...STYLE_ITEMS]
    .map(it => ({ version: LIB_VERSION, license: OWN_LICENSE, builtin: true, ...it }));

export const defaultsOf = item => Object.fromEntries((item.params || []).map(p => [p.key, p.default]));

/** Filtro de video de una pieza de la biblioteca aplicada a un clip (LUT, preset de color o VFX). */
export function clipFilterFor(item, params = {}, { lutDir } = {}) {
    const p = { ...defaultsOf(item), ...params };
    if (item.category === 'lut') {
        const file = path.join(lutDir, `${item.id}.cube`).replace(/([:\\'])/g, '\\$1');
        const i = Math.max(0, Math.min(1, Number(p.intensity ?? 1)));
        if (i >= 0.999) return `lut3d=file='${file}'`;
        return `split[lt_a][lt_b];[lt_b]lut3d=file='${file}'[lt_c];[lt_c][lt_a]blend=all_mode=normal:all_opacity=${i.toFixed(3)}`;
    }
    if (item.category === 'colorPreset') return COLOR_PRESETS[item.id][2](Number(p.intensity ?? 1));
    if (item.category === 'vfx') return VFX[item.id][2](p);
    throw new Error(`${item.name} no es un filtro de clip`);
}

export function createCreativeLibrary({ dataDir, store }) {
    const libDir = path.join(dataDir, 'library');
    const lutDir = path.join(libDir, 'luts');
    const previewDir = path.join(libDir, 'previews');
    fs.mkdirSync(previewDir, { recursive: true });

    /** Escribe los .cube si faltan (idempotente). */
    function ensureLuts() {
        fs.mkdirSync(lutDir, { recursive: true });
        for (const [id, fn] of Object.entries(LUT_FUNCTIONS)) {
            const f = path.join(lutDir, `${id}.cube`);
            if (!fs.existsSync(f)) fs.writeFileSync(f, cubeText(id, fn));
        }
        return lutDir;
    }

    const previewOf = id => {
        for (const ext of ['mp4', 'png', 'jpg', 'wav']) {
            const f = path.join(previewDir, `${id}.${ext}`);
            if (fs.existsSync(f)) return { file: f, url: `/api/creative/library/preview/${encodeURIComponent(id)}.${ext}`, ext, at: fs.statSync(f).mtime.toISOString() };
        }
        return null;
    };

    function custom() { return store.get().templates.filter(t => t.kind === 'library-item'); }

    function list({ category } = {}) {
        const all = [...BUILTIN, ...custom().map(t => t.item)];
        return all.filter(it => !category || it.category === category).map(it => ({ ...it, preview: previewOf(it.id) }));
    }

    function get(id) {
        const it = BUILTIN.find(x => x.id === id) || custom().find(t => t.item.id === id)?.item;
        if (!it) throw Object.assign(new Error(`No existe la pieza ${id} en la biblioteca`), { status: 404 });
        return it;
    }

    /** Guarda una variante con parámetros propios como pieza nueva (versionada). */
    function saveVariant({ baseId, name, params = {}, by = 'CEO' }) {
        const base = get(baseId);
        if (!String(name || '').trim()) throw Object.assign(new Error('Ponle nombre a la variante'), { status: 400 });
        const id = `${base.id}--${String(name).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
        let saved;
        store.update(s => {
            const existing = s.templates.find(t => t.kind === 'library-item' && t.item.id === id);
            const prevVersion = existing?.item.version || '0.9.0';
            const [M, m] = prevVersion.split('.').map(Number);
            const item = { ...base, id, name: name.trim(), builtin: false, baseId: base.id, version: existing ? `${M}.${m + 1}.0` : '1.0.0', params: base.params.map(p => (p.key in params ? { ...p, default: params[p.key] } : p)), savedBy: by, savedAt: new Date().toISOString() };
            if (existing) { existing.history = [...(existing.history || []), existing.item].slice(-10); existing.item = item; } else s.templates.push({ id: `tpl-${Date.now().toString(36)}`, kind: 'library-item', item, history: [] });
            saved = item;
        });
        return saved;
    }

    return { list, get, saveVariant, ensureLuts, previewOf, lutDir, previewDir, categories: CATEGORIES, clipFilter: (item, params) => clipFilterFor(item, params, { lutDir: ensureLuts() }) };
}
