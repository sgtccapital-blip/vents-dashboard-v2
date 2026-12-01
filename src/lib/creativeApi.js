// Cliente del Creative Studio (/api/creative/*).
async function call(path, { method = 'GET', body, form } = {}) {
    const res = await fetch(`/api/creative${path}`, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: form || (body ? JSON.stringify(body) : undefined),
    });
    if (res.status === 401) window.dispatchEvent(new Event('auth:required'));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
}

export const creativeApi = {
    overview: () => call('/overview'),
    projects: () => call('/projects'),
    project: id => call(`/projects/${id}`),
    create: payload => call('/projects', { method: 'POST', body: payload }),
    update: (id, patch) => call(`/projects/${id}`, { method: 'PATCH', body: patch }),
    archive: id => call(`/projects/${id}/archive`, { method: 'POST', body: {} }),
    refreshMemory: id => call(`/projects/${id}/memory/refresh`, { method: 'POST', body: {} }),
    stage: (id, key, status, notes) => call(`/projects/${id}/stages/${key}`, { method: 'POST', body: { status, notes } }),
    upload: (id, files) => { const f = new FormData(); [...files].forEach(x => f.append('files', x)); return call(`/projects/${id}/assets`, { method: 'POST', form: f }); },
    importPath: (id, sourcePath) => call(`/projects/${id}/assets/import`, { method: 'POST', body: { sourcePath } }),
    analyze: (id, assetId, transcribe) => call(`/projects/${id}/assets/${assetId}/analyze`, { method: 'POST', body: { transcribe } }),
    tagAsset: (id, assetId, patch) => call(`/projects/${id}/assets/${assetId}`, { method: 'PATCH', body: patch }),
    verify: id => call(`/projects/${id}/verify`),
    setTimeline: (id, timeline) => call(`/projects/${id}/timeline`, { method: 'PUT', body: timeline }),
    autoAssemble: (id, opts) => call(`/projects/${id}/timeline/auto`, { method: 'POST', body: opts }),
    syncMusic: id => call(`/projects/${id}/timeline/sync-music`, { method: 'POST', body: {} }),
    render: (id, quality) => call(`/projects/${id}/render`, { method: 'POST', body: { quality } }),
    qa: (id, vid) => call(`/projects/${id}/versions/${vid}/qa`, { method: 'POST', body: {} }),
    review: (id, vid, decision, notes) => call(`/projects/${id}/versions/${vid}/review`, { method: 'POST', body: { decision, notes } }),
    exportAs: (id, format, versionId) => call(`/projects/${id}/export`, { method: 'POST', body: { format, versionId } }),
    templates: () => call('/templates'),
    saveTemplate: (id, name) => call(`/projects/${id}/templates`, { method: 'POST', body: { name } }),
    applyTemplate: (id, tid) => call(`/projects/${id}/templates/${tid}/apply`, { method: 'POST', body: {} }),
    preproduction: id => call(`/projects/${id}/preproduction`, { method: 'POST', body: {} }),
    syncMission: id => call(`/projects/${id}/mission/sync`, { method: 'POST', body: {} }),
    generate: (id, req) => call(`/projects/${id}/generate`, { method: 'POST', body: req }),
    decide: (id, aid, decision) => call(`/projects/${id}/approvals/${aid}`, { method: 'POST', body: { decision } }),
    library: category => call(`/library${category ? `?category=${category}` : ''}`),
    previews: (ids, brandSlug) => call('/library/previews', { method: 'POST', body: { ids, brandSlug } }),
    saveVariant: payload => call('/library/variants', { method: 'POST', body: payload }),
    jobs: projectId => call(`/jobs${projectId ? `?projectId=${projectId}` : ''}`),
    cancelJob: jid => call(`/jobs/${jid}/cancel`, { method: 'POST', body: {} }),
    audit: () => call('/skills/audit'),
};
