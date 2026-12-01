// Almacén del Creative Studio: un JSON con escritura atómica (tmp + rename) y respaldo rotativo
// de las últimas versiones. Vive junto a db.json, fuera de git.
import fs from 'fs';
import path from 'path';

const EMPTY = () => ({ version: 1, projects: [], jobs: [], templates: [], ledger: [] });
const KEEP_BACKUPS = 20;

export function createStore(dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
    const file = path.join(dataDir, 'studio.json');
    const backups = path.join(dataDir, 'backups');
    fs.mkdirSync(backups, { recursive: true });
    let cache = null;
    let lastBackup = 0;

    function load() {
        if (cache) return cache;
        try { cache = { ...EMPTY(), ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (err) {
            if (fs.existsSync(file)) throw new Error(`studio.json ilegible (${err.message}); restaura uno de ${backups}`);
            cache = EMPTY();
        }
        return cache;
    }

    function save() {
        const data = JSON.stringify(cache, null, 2);
        // Respaldo como mucho cada 5 minutos, conservando los últimos KEEP_BACKUPS.
        if (fs.existsSync(file) && Date.now() - lastBackup > 5 * 60 * 1000) {
            fs.copyFileSync(file, path.join(backups, `studio-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
            lastBackup = Date.now();
            const old = fs.readdirSync(backups).filter(f => f.startsWith('studio-')).sort().slice(0, -KEEP_BACKUPS);
            for (const f of old) fs.rmSync(path.join(backups, f), { force: true });
        }
        const tmp = `${file}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, data);
        fs.renameSync(tmp, file);
    }

    return {
        get: load,
        /** Muta el estado dentro de fn y guarda. Devuelve lo que devuelva fn. */
        update(fn) {
            const s = load();
            const out = fn(s);
            save();
            return out;
        },
        file,
    };
}
