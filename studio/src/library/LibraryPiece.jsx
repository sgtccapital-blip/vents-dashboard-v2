// Biblioteca creativa (motor Remotion): piezas parametrizables con la identidad de cada marca.
// Una sola composición, LibraryPiece, con `variant` + `params`. Con transparent=true se renderiza
// con canal alfa (ProRes 4444) para superponerla al timeline; con false lleva fondo de marca (previews).
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { brandTheme, typo } from '../brand.js';
import { useBrandData, moodLogo, logoWidth } from '../data.js';
import { Logo } from '../components.jsx';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const src = p => (!p ? null : /^https?:/.test(p) ? p : staticFile(p));

// Escala todo respecto de 1080 px de ancho para que funcione en 9:16, 4:5, 1:1 y 16:9.
const useUnit = () => {
    const { width } = useVideoConfig();
    return width / 1080;
};

/** Entrada y salida estándar (fade + desplazamiento) para piezas superpuestas. */
const useInOut = (inFrames = 12, outFrames = 10) => {
    const frame = useCurrentFrame();
    const { durationInFrames, fps } = useVideoConfig();
    const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: inFrames });
    const exit = interpolate(frame, [durationInFrames - outFrames, durationInFrames], [1, 0], clamp);
    return { enter, exit, frame, fps, durationInFrames };
};

// ─── Tipografía ──────────────────────────────────────────────
const TypeBlock = ({ b, p, children }) => {
    const u = useUnit();
    const pos = { top: { top: '14%' }, center: { top: '40%' }, bottom: { bottom: '24%' } }[p.position || 'center'];
    return (
        <div style={{ position: 'absolute', left: 72 * u, right: 72 * u, textAlign: p.align || 'center', ...pos }}>
            <div style={{ ...typo(b, p.role || 'display'), fontSize: (p.size || 120) * u, lineHeight: 0.98, fontWeight: 800, color: p.color || '#fff', textShadow: p.shadow === false ? 'none' : '0 6px 40px rgba(0,0,0,0.45)' }}>{children}</div>
        </div>
    );
};

const MaskRise = ({ b, p }) => {
    const { frame, fps, exit } = useInOut();
    const lines = String(p.text || 'MEMBERS OF THE NIGHT').split('\n');
    return (
        <TypeBlock b={b} p={p}>
            {lines.map((line, i) => {
                const s = spring({ frame: frame - i * (p.stagger ?? 5), fps, config: { damping: 200 }, durationInFrames: 18 });
                return (
                    <div key={i} style={{ overflow: 'hidden', opacity: exit }}>
                        <div style={{ transform: `translateY(${interpolate(s, [0, 1], [110, 0])}%)` }}>{i === lines.length - 1 && p.accentLast ? <span style={{ color: b.accent }}>{line}</span> : line}</div>
                    </div>
                );
            })}
        </TypeBlock>
    );
};

const LetterStagger = ({ b, p }) => {
    const { frame, fps, exit } = useInOut();
    const chars = [...String(p.text || 'TILL LATE')];
    return (
        <TypeBlock b={b} p={p}>
            <span style={{ opacity: exit }}>
                {chars.map((c, i) => {
                    const s = spring({ frame: frame - i * (p.stagger ?? 2), fps, config: { damping: 14, stiffness: 160 } });
                    return <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', opacity: s, transform: `translateY(${interpolate(s, [0, 1], [40, 0])}px) rotate(${interpolate(s, [0, 1], [8, 0])}deg)` }}>{c}</span>;
                })}
            </span>
        </TypeBlock>
    );
};

const ScalePunch = ({ b, p }) => {
    const { frame, fps, exit } = useInOut();
    const s = spring({ frame, fps, config: { damping: 9, stiffness: 220, mass: 0.6 } });
    return (
        <TypeBlock b={b} p={{ ...p, color: p.color || b.accent }}>
            <div style={{ opacity: exit, transform: `scale(${interpolate(s, [0, 1], [2.2, 1])})`, filter: `blur(${interpolate(s, [0, 1], [12, 0], clamp)}px)` }}>{p.text || 'SOLD OUT'}</div>
        </TypeBlock>
    );
};

const KineticWords = ({ b, p }) => {
    const { frame, fps, durationInFrames } = useInOut();
    const words = String(p.text || 'LA NOCHE ES NUESTRA').split(/\s+/);
    const per = Math.max(4, Math.floor(durationInFrames / words.length));
    const i = Math.min(words.length - 1, Math.floor(frame / per));
    const local = frame - i * per;
    const s = spring({ frame: local, fps, config: { damping: 12, stiffness: 200 } });
    return (
        <TypeBlock b={b} p={{ ...p, size: (p.size || 120) * 1.4 }}>
            <div style={{ transform: `scale(${interpolate(s, [0, 1], [0.6, 1])})`, color: i % 2 ? b.accent : (p.color || '#fff') }}>{words[i]}</div>
        </TypeBlock>
    );
};

const Typewriter = ({ b, p }) => {
    const { frame, exit } = useInOut();
    const text = String(p.text || 'esta noche, solo invitados');
    const n = Math.floor(interpolate(frame, [0, (p.cps ? text.length / p.cps : text.length / 18) * 30], [0, text.length], clamp));
    return (
        <TypeBlock b={b} p={{ ...p, role: p.role || 'secondary', size: p.size || 64 }}>
            <span style={{ opacity: exit }}>{text.slice(0, n)}<span style={{ opacity: frame % 16 < 8 ? 1 : 0, color: b.accent }}>▍</span></span>
        </TypeBlock>
    );
};

const BlurIn = ({ b, p }) => {
    const { frame, exit } = useInOut();
    const t = interpolate(frame, [0, 24], [0, 1], clamp);
    return (
        <TypeBlock b={b} p={p}>
            <div style={{ opacity: t * exit, filter: `blur(${(1 - t) * 24}px)`, letterSpacing: `${interpolate(t, [0, 1], [0.4, 0.02])}em` }}>{p.text || 'AFTER DARK'}</div>
        </TypeBlock>
    );
};

// ─── Intros y outros ──────────────────────────────────────────
const LogoReveal = ({ b, p, data }) => {
    const { frame, fps, exit } = useInOut(30, 12);
    const u = useUnit();
    const s = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 30 });
    const sweep = interpolate(frame, [8, 34], [-60, 160], clamp);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: exit }}>
            <Logo svg={moodLogo(b.slug, data.logos)} width={logoWidth(b.slug, (p.logoSize || 640) * u)} style={{ opacity: s, transform: `scale(${interpolate(s, [0, 1], [0.9, 1])})`, filter: `blur(${interpolate(s, [0, 1], [14, 0])}px)` }} />
            <AbsoluteFill style={{ background: `linear-gradient(100deg, transparent ${sweep - 25}%, ${b.accent}88 ${sweep}%, transparent ${sweep + 25}%)`, mixBlendMode: 'screen' }} />
            {p.tagline ? <div style={{ position: 'absolute', bottom: '30%', ...typo(b, 'secondary'), fontSize: 34 * u, color: '#fff', opacity: interpolate(frame, [24, 40], [0, 0.85], clamp) }}>{p.tagline}</div> : null}
        </AbsoluteFill>
    );
};

const TitleCard = ({ b, p }) => {
    const { frame, fps, exit } = useInOut(20);
    const u = useUnit();
    const bar = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 16 });
    const title = spring({ frame: frame - 8, fps, config: { damping: 200 }, durationInFrames: 18 });
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: exit }}>
            <div style={{ width: `${bar * 62}%`, height: 6 * u, background: b.accent, marginBottom: 36 * u }} />
            <div style={{ ...typo(b, 'secondary'), fontSize: 30 * u, color: '#fff', opacity: title }}>{p.kicker || 'VIERNES 04 · DIC'}</div>
            <div style={{ ...typo(b, 'display'), fontSize: (p.size || 130) * u, color: '#fff', fontWeight: 800, textAlign: 'center', lineHeight: 0.95, padding: `0 ${60 * u}px`, opacity: title, transform: `translateY(${interpolate(title, [0, 1], [40, 0])}px)` }}>{p.title || 'THE ROOM'}</div>
        </AbsoluteFill>
    );
};

const OutroEndcard = ({ b, p, data }) => {
    const { frame, fps } = useInOut(20);
    const u = useUnit();
    const s = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 20 });
    return (
        <AbsoluteFill style={{ background: p.solid === false ? 'transparent' : b.mood, alignItems: 'center', justifyContent: 'center', gap: 48 * u }}>
            <Logo svg={moodLogo(b.slug, data.logos)} width={logoWidth(b.slug, 620 * u)} style={{ opacity: s, transform: `scale(${interpolate(s, [0, 1], [0.92, 1])})` }} />
            {p.cta ? <div style={{ ...typo(b, 'secondary', { fontSize: 34 * u, fontWeight: 700 }), background: b.accent, color: b.onAccent, padding: `${18 * u}px ${44 * u}px`, borderRadius: 48 * u, opacity: interpolate(frame, [10, 22], [0, 1], clamp) }}>{p.cta}</div> : null}
            {p.handle ? <div style={{ fontFamily: b.fonts.body, fontSize: 32 * u, color: '#fff', opacity: interpolate(frame, [16, 28], [0, 0.8], clamp) }}>{p.handle}</div> : null}
        </AbsoluteFill>
    );
};

const OutroCtaSwipe = ({ b, p }) => {
    const { frame, fps } = useInOut();
    const u = useUnit();
    const s = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 14 });
    const arrow = Math.sin(frame / 5) * 14 * u;
    return (
        <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: '22%' }}>
            <div style={{ transform: `translateY(${interpolate(s, [0, 1], [200, 0])}px)`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 * u }}>
                <div style={{ fontSize: 60 * u, color: b.accent, transform: `translateY(${arrow}px)` }}>↑</div>
                <div style={{ ...typo(b, 'display'), fontSize: 64 * u, fontWeight: 800, color: '#fff' }}>{p.cta || 'LINK EN BIO'}</div>
                {p.sub ? <div style={{ ...typo(b, 'secondary'), fontSize: 28 * u, color: '#fff', opacity: 0.8 }}>{p.sub}</div> : null}
            </div>
        </AbsoluteFill>
    );
};

// ─── Lower thirds ─────────────────────────────────────────────
const LowerThird = ({ b, p, style = 'bar' }) => {
    const { frame, fps, exit } = useInOut(16, 12);
    const u = useUnit();
    const s = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 16 });
    const s2 = spring({ frame: frame - 6, fps, config: { damping: 200 }, durationInFrames: 16 });
    const name = p.name || 'DJ INVITADO';
    const title = p.title || 'Live set · 1:00 AM';
    const bottom = `${p.bottom ?? 24}%`;
    if (style === 'line') {
        return (
            <AbsoluteFill style={{ opacity: exit }}>
                <div style={{ position: 'absolute', left: 72 * u, bottom }}>
                    <div style={{ height: 4 * u, width: s * 380 * u, background: b.accent, marginBottom: 16 * u }} />
                    <div style={{ ...typo(b, 'display'), fontSize: 64 * u, color: '#fff', fontWeight: 800, opacity: s }}>{name}</div>
                    <div style={{ ...typo(b, 'body'), fontSize: 30 * u, color: '#fff', opacity: s2 * 0.85 }}>{title}</div>
                </div>
            </AbsoluteFill>
        );
    }
    if (style === 'pill') {
        return (
            <AbsoluteFill style={{ opacity: exit }}>
                <div style={{ position: 'absolute', left: 72 * u, bottom, display: 'flex', gap: 14 * u, alignItems: 'center', transform: `translateX(${interpolate(s, [0, 1], [-60, 0])}px)`, opacity: s }}>
                    <div style={{ ...typo(b, 'secondary', { fontSize: 30 * u, fontWeight: 700 }), background: b.accent, color: b.onAccent, padding: `${12 * u}px ${28 * u}px`, borderRadius: 40 * u }}>{name}</div>
                    <div style={{ ...typo(b, 'body', { fontSize: 28 * u, textTransform: 'none' }), background: 'rgba(0,0,0,0.6)', color: '#fff', padding: `${12 * u}px ${24 * u}px`, borderRadius: 40 * u, opacity: s2 }}>{title}</div>
                </div>
            </AbsoluteFill>
        );
    }
    return (
        <AbsoluteFill style={{ opacity: exit }}>
            <div style={{ position: 'absolute', left: 0, bottom, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                <div style={{ ...typo(b, 'display'), fontSize: 58 * u, fontWeight: 800, background: b.accent, color: b.onAccent, padding: `${10 * u}px ${36 * u}px ${10 * u}px ${72 * u}px`, transform: `translateX(${interpolate(s, [0, 1], [-100, 0])}%)` }}>{name}</div>
                <div style={{ ...typo(b, 'body'), fontSize: 30 * u, background: '#000000cc', color: '#fff', padding: `${8 * u}px ${36 * u}px ${8 * u}px ${72 * u}px`, transform: `translateX(${interpolate(s2, [0, 1], [-100, 0])}%)` }}>{title}</div>
            </div>
        </AbsoluteFill>
    );
};

// ─── Subtítulos ───────────────────────────────────────────────
/** Captions de Whisper ({text,startMs,endMs}) o texto con tiempos repartidos para el preview. */
function useWords(p) {
    const { durationInFrames, fps } = useVideoConfig();
    if (Array.isArray(p.captions) && p.captions.length) return p.captions;
    const words = String(p.text || 'esto es lo que pasa cuando la noche se pone buena').split(/\s+/);
    const per = (durationInFrames / fps) * 1000 / words.length;
    return words.map((w, i) => ({ text: w, startMs: i * per, endMs: (i + 1) * per }));
}

const Subtitles = ({ b, p, style }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();
    const u = useUnit();
    const words = useWords(p);
    const ms = (frame / fps) * 1000;
    const per = p.wordsPerPage || 3;
    const idx = words.findIndex(w => ms >= w.startMs && ms < w.endMs);
    if (idx < 0) return null;
    const pageStart = Math.floor(idx / per) * per;
    const page = words.slice(pageStart, pageStart + per);
    const hl = p.highlight || b.accent;
    const base = { maxWidth: 940 * u, textAlign: 'center', lineHeight: 1.12 };
    const wrap = children => <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: `${p.bottom ?? 27}%` }}>{children}</AbsoluteFill>;
    if (style === 'pop') {
        const w = words[idx];
        const s = spring({ frame: frame - Math.round((w.startMs / 1000) * fps), fps, config: { damping: 10, stiffness: 260 } });
        return wrap(<div style={{ ...base, ...typo(b, 'display', { fontSize: (p.size || 110) * u, fontWeight: 900 }), color: hl, WebkitTextStroke: `${10 * u}px #000`, paintOrder: 'stroke fill', transform: `scale(${interpolate(s, [0, 1], [0.5, 1])})` }}>{w.text.trim()}</div>);
    }
    if (style === 'boxed') {
        return wrap(<div style={{ ...base, ...typo(b, 'body', { fontSize: (p.size || 50) * u, fontWeight: 700, textTransform: 'none', letterSpacing: 0 }), color: '#fff', background: 'rgba(0,0,0,0.78)', padding: `${12 * u}px ${26 * u}px`, borderRadius: 14 * u }}>{page.map(w => w.text.trim()).join(' ')}</div>);
    }
    return wrap(
        <div style={{ ...base, ...typo(b, 'display', { fontSize: (p.size || 78) * u, fontWeight: 900 }), WebkitTextStroke: `${8 * u}px #000`, paintOrder: 'stroke fill' }}>
            {page.map((w, i) => <span key={i} style={{ color: pageStart + i === idx ? hl : '#fff' }}>{`${w.text.trim()} `}</span>)}
        </div>,
    );
};

// ─── Logos ────────────────────────────────────────────────────
const LogoGlitch = ({ b, data, p }) => {
    const frame = useCurrentFrame();
    const u = useUnit();
    const glitching = frame < 18 || (frame > 40 && frame < 46);
    const dx = glitching ? Math.sin(frame * 7.3) * 18 * u : 0;
    const svg = moodLogo(b.slug, data.logos);
    const w = logoWidth(b.slug, (p.logoSize || 620) * u);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: interpolate(frame, [0, 4], [0, 1], clamp) }}>
            {glitching && <Logo svg={svg} width={w} style={{ position: 'absolute', transform: `translateX(${dx}px)`, filter: 'drop-shadow(0 0 0 #ff0040)', opacity: 0.7, mixBlendMode: 'screen' }} />}
            {glitching && <Logo svg={svg} width={w} style={{ position: 'absolute', transform: `translateX(${-dx}px)`, opacity: 0.7, mixBlendMode: 'screen', filter: 'hue-rotate(180deg)' }} />}
            <Logo svg={svg} width={w} style={{ position: 'relative', clipPath: glitching ? `inset(${(frame * 13) % 60}% 0 ${(frame * 7) % 30}% 0)` : 'none' }} />
        </AbsoluteFill>
    );
};

const LogoDrawScale = ({ b, data, p }) => {
    const { frame, fps } = useInOut(30);
    const u = useUnit();
    const s = spring({ frame, fps, config: { damping: 18, stiffness: 90 } });
    const ring = interpolate(frame, [0, 26], [0, 1], clamp);
    const R = 300 * u;
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
            <svg width={R * 2.4} height={R * 2.4} style={{ position: 'absolute' }}>
                <circle cx={R * 1.2} cy={R * 1.2} r={R} fill="none" stroke={b.accent} strokeWidth={4 * u} strokeDasharray={2 * Math.PI * R} strokeDashoffset={(1 - ring) * 2 * Math.PI * R} transform={`rotate(-90 ${R * 1.2} ${R * 1.2})`} />
            </svg>
            <Logo svg={data.logos.symbol || moodLogo(b.slug, data.logos)} width={(p.logoSize || 360) * u} style={{ transform: `scale(${s})`, opacity: s }} />
        </AbsoluteFill>
    );
};

// ─── Product reveal y app demo ────────────────────────────────
const ProductReveal = ({ b, p, data, mode }) => {
    const frame = useCurrentFrame();
    const { durationInFrames, fps } = useVideoConfig();
    const u = useUnit();
    const s = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 28 });
    const sweep = interpolate(frame, [14, 44], [-50, 150], clamp);
    const rot = mode === 'orbit' ? interpolate(frame, [0, durationInFrames], [-14, 14]) : 0;
    const zoom = mode === 'orbit' ? interpolate(frame, [0, durationInFrames], [0.85, 1.08]) : interpolate(s, [0, 1], [0.8, 1]);
    const image = src(p.image);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ position: 'absolute', width: 760 * u, height: 760 * u, borderRadius: '50%', background: `radial-gradient(circle, ${b.accent}55 0%, transparent 65%)`, opacity: s }} />
            <div style={{ transform: `perspective(1400px) rotateY(${rot}deg) scale(${zoom})`, opacity: s, position: 'relative' }}>
                {image ? <Img src={image} style={{ width: 640 * u, height: 640 * u, objectFit: 'contain' }} />
                    : <Logo svg={data.logos.symbol || moodLogo(b.slug, data.logos)} width={480 * u} />}
                <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(110deg, transparent ${sweep - 18}%, rgba(255,255,255,0.55) ${sweep}%, transparent ${sweep + 18}%)`, mixBlendMode: 'overlay' }} />
            </div>
            {p.title ? <div style={{ position: 'absolute', bottom: '18%', ...typo(b, 'display'), fontSize: 80 * u, color: '#fff', fontWeight: 800, opacity: interpolate(frame, [30, 44], [0, 1], clamp) }}>{p.title}</div> : null}
            {p.price ? <div style={{ position: 'absolute', bottom: '13%', ...typo(b, 'secondary', { fontSize: 36 * u, fontWeight: 700 }), color: b.accent, opacity: interpolate(frame, [38, 50], [0, 1], clamp) }}>{p.price}</div> : null}
        </AbsoluteFill>
    );
};

const AppDemo = ({ b, p }) => {
    const frame = useCurrentFrame();
    const { durationInFrames, fps } = useVideoConfig();
    const u = useUnit();
    const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 22 });
    const W = 560 * u, H = 1140 * u;
    const scroll = interpolate(frame, [20, durationInFrames - 10], [0, p.scroll ?? 0.55], clamp);
    const image = src(p.screen);
    return (
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: W, height: H, borderRadius: 70 * u, background: '#0b0b0b', padding: 18 * u, boxShadow: `0 40px 120px rgba(0,0,0,0.6), 0 0 0 ${3 * u}px #2a2a2a`, transform: `translateY(${interpolate(enter, [0, 1], [400 * u, 0])}px) rotate(${interpolate(enter, [0, 1], [6, 0])}deg)` }}>
                <div style={{ width: '100%', height: '100%', borderRadius: 54 * u, overflow: 'hidden', background: b.bg, position: 'relative' }}>
                    {image ? <Img src={image} style={{ width: '100%', position: 'absolute', top: 0, transform: `translateY(${-scroll * 100}%)` }} />
                        : (
                            <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-scroll * H}px)`, padding: 28 * u, display: 'flex', flexDirection: 'column', gap: 22 * u }}>
                                {Array.from({ length: 10 }).map((_, i) => (
                                    <div key={i} style={{ height: (i % 3 === 0 ? 260 : 110) * u, borderRadius: 26 * u, background: i % 3 === 0 ? b.accent : b.surface || '#1c1c1c', opacity: 0.9 }} />
                                ))}
                            </div>
                        )}
                </div>
            </div>
            {p.caption ? <div style={{ position: 'absolute', top: '6%', ...typo(b, 'display'), fontSize: 64 * u, color: '#fff', fontWeight: 800, opacity: enter, textAlign: 'center', padding: `0 ${60 * u}px` }}>{p.caption}</div> : null}
        </AbsoluteFill>
    );
};

// ─── Flyer animado ────────────────────────────────────────────
const FlyerEvent = ({ b, p, data }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();
    const u = useUnit();
    const at = (d, dur = 16) => spring({ frame: frame - d, fps, config: { damping: 200 }, durationInFrames: dur });
    const lineup = String(p.lineup || 'DJ UNO\nDJ DOS\nB2B ESPECIAL').split('\n');
    return (
        <AbsoluteFill style={{ background: p.solid === false ? 'transparent' : b.mood, padding: 80 * u, justifyContent: 'space-between' }}>
            <AbsoluteFill style={{ background: 'rgba(0,0,0,0.25)' }} />
            <div style={{ position: 'relative', opacity: at(0) }}>
                <Logo svg={moodLogo(b.slug, data.logos)} width={logoWidth(b.slug, 380 * u)} />
            </div>
            <div style={{ position: 'relative' }}>
                <div style={{ ...typo(b, 'secondary'), fontSize: 40 * u, color: b.accent, opacity: at(6) }}>{p.date || 'VIERNES 12 · DIC'}</div>
                <div style={{ ...typo(b, 'display'), fontSize: (p.size || 150) * u, color: '#fff', fontWeight: 800, lineHeight: 0.92, transform: `translateY(${interpolate(at(10), [0, 1], [60, 0])}px)`, opacity: at(10) }}>{p.title || 'NOCHE DE ESTRENO'}</div>
                <div style={{ marginTop: 40 * u }}>
                    {lineup.map((n, i) => <div key={i} style={{ ...typo(b, 'secondary'), fontSize: 44 * u, color: '#fff', opacity: at(20 + i * 5) }}>{n}</div>)}
                </div>
            </div>
            <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity: at(34) }}>
                <div style={{ ...typo(b, 'body'), fontSize: 30 * u, color: '#fff' }}>{p.venue || 'Casco Antiguo · Panamá'}</div>
                <div style={{ ...typo(b, 'secondary', { fontSize: 30 * u, fontWeight: 700 }), background: b.accent, color: b.onAccent, padding: `${14 * u}px ${30 * u}px`, borderRadius: 40 * u }}>{p.cta || 'TICKETS'}</div>
            </div>
        </AbsoluteFill>
    );
};

const VARIANTS = {
    'type-mask-rise': MaskRise,
    'type-letter-stagger': LetterStagger,
    'type-scale-punch': ScalePunch,
    'type-kinetic-words': KineticWords,
    'type-typewriter': Typewriter,
    'type-blur-in': BlurIn,
    'intro-logo-reveal': LogoReveal,
    'intro-title-card': TitleCard,
    'outro-endcard': OutroEndcard,
    'outro-cta-swipe': OutroCtaSwipe,
    'lt-bar-slide': props => <LowerThird {...props} style="bar" />,
    'lt-minimal-line': props => <LowerThird {...props} style="line" />,
    'lt-tag-pill': props => <LowerThird {...props} style="pill" />,
    'sub-karaoke': props => <Subtitles {...props} style="karaoke" />,
    'sub-pop-word': props => <Subtitles {...props} style="pop" />,
    'sub-boxed': props => <Subtitles {...props} style="boxed" />,
    'logo-glitch': LogoGlitch,
    'logo-draw-scale': LogoDrawScale,
    'product-light-sweep': props => <ProductReveal {...props} mode="sweep" />,
    'product-orbit-zoom': props => <ProductReveal {...props} mode="orbit" />,
    'app-phone-scroll': AppDemo,
    'flyer-event': FlyerEvent,
};


export const LibraryPiece = ({ variant, params = {}, brandSlug = 'arrive', transparent = true, backdrop = null }) => {
    const data = useBrandData(brandSlug);
    if (!data) return null;
    const b = brandTheme(data.brand);
    const Piece = VARIANTS[variant];
    if (!Piece) throw new Error(`Variante desconocida de la biblioteca: ${variant}`);
    return (
        <AbsoluteFill style={{ background: transparent ? 'transparent' : '#000' }}>
            {!transparent && (backdrop ? <Img src={src(backdrop)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.55)' }} /> : <AbsoluteFill style={{ background: b.mood }} />)}
            <Piece b={b} p={params} data={data} />
        </AbsoluteFill>
    );
};
