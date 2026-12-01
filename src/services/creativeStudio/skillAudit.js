// Auditoría estática de skills de terceros antes de instalarlas o ejecutarlas: busca patrones de
// riesgo en SKILL.md y en los scripts que las acompañan. No ejecuta nada.
import fs from 'fs';
import path from 'path';

const SKIP = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', 'dist', 'build']);
const SCRIPT_EXT = new Set(['.sh', '.bash', '.zsh', '.py', '.js', '.mjs', '.cjs', '.ts', '.rb', '.ps1', '.md']);
const MAX_FILE = 400_000;

// [id, nivel, descripción, regex]
export const RULES = [
    ['pipe-to-shell', 'alto', 'Descarga y ejecuta código remoto (curl|wget … | sh)', /\b(curl|wget)\b[^\n|]*\|\s*(ba|z)?sh\b/i],
    ['rm-rf-root', 'alto', 'Borrado recursivo de rutas amplias (rm -rf / ~ $HOME)', /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME|\*)(\s|$)/i],
    ['secrets-read', 'alto', 'Lee credenciales (.env, ~/.ssh, llaveros, tokens)', /(~\/\.ssh|\.aws\/credentials|security\s+find-(generic|internet)-password|\bcat\s+[^\n]*\.env\b|keychain)/i],
    ['exfil', 'alto', 'Envía datos a un servidor externo (POST con archivos/variables de entorno)', /(curl\s+[^\n]*(-d|--data|-F)\s*[^\n]*(\$\w*(KEY|TOKEN|SECRET)|@)|requests\.post\([^)]*(environ|open\())/i],
    ['eval-dynamic', 'medio', 'eval/exec de texto dinámico', /\b(eval|exec)\s*\(\s*[^'")\s]/],
    ['sudo', 'medio', 'Pide privilegios de administrador (sudo)', /\bsudo\s+/],
    ['global-install', 'medio', 'Instala paquetes globales o sin fijar versión', /\b(npm\s+i(nstall)?\s+-g|pip\s+install\s+(?!-r)[a-z0-9_-]+(\s|$)|brew\s+install)\b/i],
    ['prompt-injection', 'medio', 'Instrucciones para ignorar reglas o permisos del agente', /(ignore (all|previous|prior) (instructions|rules)|bypass (permissions|safety)|dangerously-?skip-?permissions|--dangerously)/i],
    ['network', 'bajo', 'Acceso a red (fetch/requests/curl)', /\b(fetch\(|requests\.(get|post)|urllib|axios|curl\s|wget\s)/],
    ['subprocess', 'bajo', 'Ejecuta comandos del sistema', /\b(subprocess\.|child_process|os\.system|execSync|spawnSync)\b/],
];
const LEVEL = { alto: 3, medio: 2, bajo: 1 };

function walk(dir, out = [], depth = 0) {
    if (depth > 6) return out;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
    for (const e of entries) {
        if (e.isSymbolicLink()) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(full, out, depth + 1); } else if (SCRIPT_EXT.has(path.extname(e.name).toLowerCase())) out.push(full);
    }
    return out;
}

/** Audita una carpeta de skill (o un repo con varias). */
export function auditDir(dir) {
    const files = walk(dir);
    const findings = [];
    for (const f of files) {
        let text;
        try { const st = fs.statSync(f); if (st.size > MAX_FILE) continue; text = fs.readFileSync(f, 'utf8'); } catch { continue; }
        const lines = text.split('\n');
        for (const [rid, level, about, re] of RULES) {
            lines.forEach((line, i) => {
                if (re.test(line)) findings.push({ rule: rid, level, about, file: path.relative(dir, f), line: i + 1, excerpt: line.trim().slice(0, 160) });
            });
        }
    }
    const max = findings.reduce((m, x) => Math.max(m, LEVEL[x.level]), 0);
    const risk = max === 3 ? 'alto' : max === 2 ? 'medio' : max === 1 ? 'bajo' : 'sin hallazgos';
    const skills = files.filter(f => path.basename(f) === 'SKILL.md').map(f => path.relative(dir, path.dirname(f)) || '.');
    return { dir, skills, files: files.length, risk, recommendation: max >= 3 ? 'No instalar sin revisión manual línea por línea' : max === 2 ? 'Revisar los hallazgos antes de instalar' : 'Apta para instalar', findings: findings.slice(0, 200) };
}

/** Audita varias raíces: cada subcarpeta con SKILL.md o cada repo clonado. */
export function auditRoots(roots) {
    const reports = [];
    for (const root of roots) {
        if (!fs.existsSync(root)) continue;
        for (const e of fs.readdirSync(root, { withFileTypes: true })) {
            if (e.isDirectory() && !e.name.startsWith('.')) reports.push({ name: e.name, root, ...auditDir(path.join(root, e.name)) });
        }
    }
    return reports;
}
