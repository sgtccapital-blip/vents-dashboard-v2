import React, { useState, useMemo, useRef } from 'react';
import { useApp } from '../context/AppContext';
import {
    FolderOpen,
    FileText,
    FileCode,
    FileSpreadsheet,
    FileQuestion,
    Search,
    Plus,
    Upload,
    RefreshCw,
    Download,
    Copy,
    Trash2,
    Eye,
    Grid,
    List,
    Filter,
    Sparkles,
    Calendar,
    Briefcase,
    Building2,
    Video,
    BrainCircuit,
    Wallet,
    Check,
    X,
    ExternalLink,
    Tag,
    Clock,
    User,
    ArrowUpDown
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';

// Category taxonomy mapping
const CATEGORIES = [
    { id: 'all', label: 'Todos los Archivos', icon: FolderOpen, color: '#6366f1' },
    { id: 'ai_office', label: '🤖 Oficina de IA (Agentes)', icon: Building2, color: '#ec4899', desc: 'BART, Echo, Nexus, Cipher' },
    { id: 'eventos', label: '🎉 Eventos & Operaciones', icon: Calendar, color: '#f59e0b', desc: 'Riders, venues, logística' },
    { id: 'proyectos', label: '🚀 Proyectos & Software', icon: Briefcase, color: '#10b981', desc: 'Specs, backlogs, deliverables' },
    { id: 'content_studio', label: '📱 Content & Redes', icon: Video, color: '#06b6d4', desc: 'Guiones, carruseles, copies' },
    { id: 'knowledge', label: '🧠 BrainVault (RAG)', icon: BrainCircuit, color: '#8b5cf6', desc: 'SOPs, manuales, playbooks' },
    { id: 'finanzas', label: '💼 Finanzas & Legal', icon: Wallet, color: '#14b8a6', desc: 'Presupuestos, contratos' },
    { id: 'uploads', label: '📥 Subidos Directamente', icon: Upload, color: '#3b82f6', desc: 'Archivos subidos por el usuario' }
];

export default function DriveHub() {
    const { documents, addDocument, deleteDocument, uploadDocument, syncVaultDocuments } = useApp();

    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
    const [sortBy, setSortBy] = useState('date_desc'); // 'date_desc' | 'name_asc' | 'type'

    // Modals state
    const [previewDoc, setPreviewDoc] = useState(null);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [copiedId, setCopiedId] = useState(null);

    // Upload form
    const [uploadFile, setUploadFile] = useState(null);
    const [uploadCategory, setUploadCategory] = useState('uploads');
    const [uploadTitle, setUploadTitle] = useState('');
    const [uploadTags, setUploadTags] = useState('');
    const [uploadLoading, setUploadLoading] = useState(false);

    // Create form
    const [newTitle, setNewTitle] = useState('');
    const [newCategory, setNewCategory] = useState('knowledge');
    const [newType, setNewType] = useState('markdown');
    const [newContent, setNewContent] = useState('');
    const [newTags, setNewTags] = useState('');
    const [createLoading, setCreateLoading] = useState(false);

    const fileInputRef = useRef(null);

    // Safe documents list
    const docsList = useMemo(() => Array.isArray(documents) ? documents : [], [documents]);

    // Categories counter
    const categoryCounts = useMemo(() => {
        const counts = { all: docsList.length };
        CATEGORIES.forEach(c => {
            if (c.id !== 'all') {
                counts[c.id] = docsList.filter(d => (d.category || 'general').toLowerCase() === c.id.toLowerCase()).length;
            }
        });
        return counts;
    }, [docsList]);

    // Filter and sort documents
    const filteredDocs = useMemo(() => {
        return docsList.filter(doc => {
            // Category filter
            if (selectedCategory !== 'all') {
                const docCat = (doc.category || 'general').toLowerCase();
                if (docCat !== selectedCategory.toLowerCase()) return false;
            }

            // Type filter
            if (typeFilter !== 'all') {
                const docType = (doc.type || 'text').toLowerCase();
                if (typeFilter === 'markdown' && !docType.includes('markdown') && !docType.includes('md')) return false;
                if (typeFilter === 'pdf' && !docType.includes('pdf')) return false;
                if (typeFilter === 'script' && !docType.includes('script') && !docType.includes('guion')) return false;
                if (typeFilter === 'sop' && !docType.includes('sop') && !docType.includes('manual')) return false;
            }

            // Search query
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const title = (doc.title || '').toLowerCase();
                const content = (doc.content || '').toLowerCase();
                const author = (doc.author || '').toLowerCase();
                const tags = Array.isArray(doc.tags) ? doc.tags.join(' ').toLowerCase() : '';
                return title.includes(q) || content.includes(q) || author.includes(q) || tags.includes(q);
            }

            return true;
        }).sort((a, b) => {
            if (sortBy === 'date_desc') {
                return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
            }
            if (sortBy === 'name_asc') {
                return (a.title || '').localeCompare(b.title || '');
            }
            if (sortBy === 'type') {
                return (a.type || '').localeCompare(b.type || '');
            }
            return 0;
        });
    }, [docsList, selectedCategory, typeFilter, searchQuery, sortBy]);

    // Sync vault handler
    const handleSyncVault = async () => {
        setIsSyncing(true);
        try {
            await syncVaultDocuments();
        } finally {
            setIsSyncing(false);
        }
    };

    // Copy to clipboard
    const handleCopyContent = (doc) => {
        const text = doc.content || doc.title || '';
        navigator.clipboard.writeText(text);
        setCopiedId(doc.id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    // Download document
    const handleDownload = (doc) => {
        if (doc.id) {
            window.open(`/api/documents/${doc.id}/download`, '_blank');
        } else {
            const blob = new Blob([doc.content || ''], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${(doc.title || 'documento').replace(/\s+/g, '_')}.md`;
            a.click();
            URL.revokeObjectURL(url);
        }
    };

    // Upload submit
    const handleUploadSubmit = async (e) => {
        e.preventDefault();
        if (!uploadFile) return;

        setUploadLoading(true);
        try {
            const formData = new FormData();
            formData.append('file', uploadFile);
            formData.append('title', uploadTitle || uploadFile.name);
            formData.append('category', uploadCategory);
            formData.append('tags', uploadTags);

            await uploadDocument(formData);
            setIsUploadModalOpen(false);
            setUploadFile(null);
            setUploadTitle('');
            setUploadTags('');
        } catch (err) {
            console.error('Upload failed:', err);
        } finally {
            setUploadLoading(false);
        }
    };

    // Create submit
    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        if (!newTitle.trim()) return;

        setCreateLoading(true);
        try {
            const tags = newTags.split(',').map(t => t.trim()).filter(Boolean);
            await addDocument({
                title: newTitle,
                category: newCategory,
                type: newType,
                content: newContent,
                author: 'Usuario',
                tags
            });
            setIsCreateModalOpen(false);
            setNewTitle('');
            setNewContent('');
            setNewTags('');
        } finally {
            setCreateLoading(false);
        }
    };

    // File type icon helper
    const getFileIcon = (doc) => {
        const type = (doc.type || '').toLowerCase();
        if (type.includes('pdf')) return <FileSpreadsheet size={22} className="text-red-400" />;
        if (type.includes('code') || type.includes('json')) return <FileCode size={22} className="text-emerald-400" />;
        if (type.includes('markdown') || type.includes('md') || type.includes('script')) return <FileText size={22} className="text-indigo-400" />;
        return <FileText size={22} className="text-blue-400" />;
    };

    // Format relative time
    const formatTime = (isoString) => {
        if (!isoString) return 'Reciente';
        try {
            const date = new Date(isoString);
            return date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
        } catch {
            return 'Reciente';
        }
    };

    return (
        <div className="page-container" style={{ padding: '24px 32px', minHeight: '100vh', background: 'var(--bg-primary, #0b0f17)' }}>
            
            {/* Header & Stats Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ padding: '10px', borderRadius: '12px', background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)', color: '#fff' }}>
                            <FolderOpen size={24} />
                        </div>
                        <div>
                            <h1 style={{ margin: 0, fontSize: '26px', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.5px' }}>
                                Drive Central & Documentos
                            </h1>
                            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#94a3b8' }}>
                                Repositorio unificado de todos los documentos, guiones, reportes y archivos de la agencia.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Main Action Buttons */}
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <button
                        onClick={handleSyncVault}
                        disabled={isSyncing}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '9px 16px',
                            background: '#1e293b',
                            border: '1px solid #334155',
                            borderRadius: '10px',
                            color: '#cbd5e1',
                            fontSize: '13px',
                            fontWeight: 500,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                        }}
                        title="Sincronizar carpetas de BrainVault"
                    >
                        <RefreshCw size={15} className={isSyncing ? 'animate-spin' : ''} />
                        {isSyncing ? 'Sincronizando…' : 'Sincronizar Vault'}
                    </button>

                    <button
                        onClick={() => setIsUploadModalOpen(true)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '9px 16px',
                            background: '#1e293b',
                            border: '1px solid #475569',
                            borderRadius: '10px',
                            color: '#f8fafc',
                            fontSize: '13px',
                            fontWeight: 500,
                            cursor: 'pointer'
                        }}
                    >
                        <Upload size={16} />
                        Subir Archivo
                    </button>

                    <button
                        onClick={() => setIsCreateModalOpen(true)}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '9px 18px',
                            background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                            border: 'none',
                            borderRadius: '10px',
                            color: '#ffffff',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
                        }}
                    >
                        <Plus size={16} />
                        Nuevo Documento
                    </button>
                </div>
            </div>

            {/* Top Quick Stats */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '14px',
                marginBottom: '24px'
            }}>
                <div style={{ background: '#131926', border: '1px solid #1e293b', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Documentos</div>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#f8fafc', marginTop: '6px' }}>{docsList.length}</div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>Unificados en el Drive</div>
                </div>

                <div style={{ background: '#131926', border: '1px solid #1e293b', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ fontSize: '12px', color: '#ec4899', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Generados por IA</div>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#ec4899', marginTop: '6px' }}>
                        {docsList.filter(d => (d.category === 'ai_office' || d.source === 'ai_office' || d.author === 'BART' || d.author === 'Cipher' || d.author === 'Echo')).length}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>BART, Echo, Nexus, Cipher</div>
                </div>

                <div style={{ background: '#131926', border: '1px solid #1e293b', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ fontSize: '12px', color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Eventos & Proyectos</div>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#10b981', marginTop: '6px' }}>
                        {docsList.filter(d => d.category === 'eventos' || d.category === 'proyectos').length}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>Fichas técnicas y planes</div>
                </div>

                <div style={{ background: '#131926', border: '1px solid #1e293b', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ fontSize: '12px', color: '#8b5cf6', textTransform: 'uppercase', letterSpacing: '0.5px' }}>BrainVault & RAG</div>
                    <div style={{ fontSize: '28px', fontWeight: 700, color: '#8b5cf6', marginTop: '6px' }}>
                        {docsList.filter(d => d.category === 'knowledge' || d.source === 'brainvault').length}
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>SOPs y memoria viva</div>
                </div>
            </div>

            {/* Folders Bar (Secciones de uso) */}
            <div style={{ marginBottom: '24px' }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#94a3b8', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Carpetas por Sección de Uso
                </div>
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                    gap: '12px'
                }}>
                    {CATEGORIES.map(cat => {
                        const Icon = cat.icon;
                        const isSelected = selectedCategory === cat.id;
                        const count = categoryCounts[cat.id] || 0;
                        return (
                            <button
                                key={cat.id}
                                onClick={() => setSelectedCategory(cat.id)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '12px 14px',
                                    background: isSelected ? 'rgba(99, 102, 241, 0.15)' : '#131926',
                                    border: `1px solid ${isSelected ? '#6366f1' : '#1e293b'}`,
                                    borderRadius: '12px',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    transition: 'all 0.15s ease'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                                    <div style={{
                                        color: isSelected ? '#a5b4fc' : cat.color,
                                        display: 'flex',
                                        alignItems: 'center',
                                        flexShrink: 0
                                    }}>
                                        <Icon size={18} />
                                    </div>
                                    <div style={{ overflow: 'hidden' }}>
                                        <div style={{
                                            fontSize: '13px',
                                            fontWeight: isSelected ? 600 : 500,
                                            color: isSelected ? '#f8fafc' : '#cbd5e1',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis'
                                        }}>
                                            {cat.label}
                                        </div>
                                    </div>
                                </div>
                                <span style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    padding: '2px 7px',
                                    borderRadius: '10px',
                                    background: isSelected ? '#6366f1' : '#1e293b',
                                    color: isSelected ? '#fff' : '#94a3b8',
                                    flexShrink: 0
                                }}>
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Filter and Search Toolbar */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '20px',
                flexWrap: 'wrap',
                background: '#131926',
                padding: '12px 16px',
                borderRadius: '12px',
                border: '1px solid #1e293b'
            }}>
                {/* Search */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 280px', minWidth: '240px' }}>
                    <Search size={16} style={{ color: '#64748b' }} />
                    <input
                        type="text"
                        placeholder="Buscar por título, contenido, autor o tags…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            outline: 'none',
                            color: '#f8fafc',
                            fontSize: '13px',
                            width: '100%'
                        }}
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery('')}
                            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0 }}
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                {/* Format Filter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Filter size={14} style={{ color: '#64748b' }} />
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        style={{
                            background: '#0f172a',
                            border: '1px solid #334155',
                            color: '#cbd5e1',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            fontSize: '12px',
                            outline: 'none'
                        }}
                    >
                        <option value="all">Todos los formatos</option>
                        <option value="markdown">Markdown / Notas (.md)</option>
                        <option value="pdf">Documentos PDF</option>
                        <option value="script">Guiones & Copy</option>
                        <option value="sop">Manuales & SOPs</option>
                    </select>

                    {/* Sort */}
                    <ArrowUpDown size={14} style={{ color: '#64748b', marginLeft: '6px' }} />
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        style={{
                            background: '#0f172a',
                            border: '1px solid #334155',
                            color: '#cbd5e1',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            fontSize: '12px',
                            outline: 'none'
                        }}
                    >
                        <option value="date_desc">Más recientes primero</option>
                        <option value="name_asc">Nombre (A - Z)</option>
                        <option value="type">Por Tipo</option>
                    </select>

                    {/* View Mode Toggle */}
                    <div style={{ display: 'flex', background: '#0f172a', borderRadius: '8px', border: '1px solid #334155', padding: '2px', marginLeft: '6px' }}>
                        <button
                            onClick={() => setViewMode('grid')}
                            style={{
                                padding: '5px 8px',
                                background: viewMode === 'grid' ? '#334155' : 'transparent',
                                border: 'none',
                                borderRadius: '6px',
                                color: viewMode === 'grid' ? '#fff' : '#64748b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                            title="Vista Cuadrícula"
                        >
                            <Grid size={14} />
                        </button>
                        <button
                            onClick={() => setViewMode('table')}
                            style={{
                                padding: '5px 8px',
                                background: viewMode === 'table' ? '#334155' : 'transparent',
                                border: 'none',
                                borderRadius: '6px',
                                color: viewMode === 'table' ? '#fff' : '#64748b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                            title="Vista Lista"
                        >
                            <List size={14} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Document Content View */}
            {filteredDocs.length === 0 ? (
                <div style={{
                    textAlign: 'center',
                    padding: '64px 20px',
                    background: '#131926',
                    borderRadius: '16px',
                    border: '1px dashed #334155',
                    marginTop: '20px'
                }}>
                    <FolderOpen size={48} style={{ color: '#475569', margin: '0 auto 16px' }} />
                    <h3 style={{ margin: '0 0 8px', color: '#f8fafc', fontSize: '18px' }}>
                        No se encontraron documentos
                    </h3>
                    <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: '13px' }}>
                        {searchQuery ? 'Prueba con otra búsqueda o filtro.' : 'Esta sección no tiene documentos aún. Sube o genera uno nuevo.'}
                    </p>
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                        <button
                            onClick={() => setIsCreateModalOpen(true)}
                            style={{
                                padding: '8px 16px',
                                background: '#6366f1',
                                border: 'none',
                                borderRadius: '8px',
                                color: '#fff',
                                fontSize: '13px',
                                fontWeight: 500,
                                cursor: 'pointer'
                            }}
                        >
                            + Crear Documento
                        </button>
                        <button
                            onClick={handleSyncVault}
                            style={{
                                padding: '8px 16px',
                                background: '#1e293b',
                                border: '1px solid #334155',
                                borderRadius: '8px',
                                color: '#cbd5e1',
                                fontSize: '13px',
                                cursor: 'pointer'
                            }}
                        >
                            Sincronizar BrainVault
                        </button>
                    </div>
                </div>
            ) : viewMode === 'grid' ? (
                /* Grid View */
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                    gap: '16px'
                }}>
                    {filteredDocs.map(doc => {
                        const isCopied = copiedId === doc.id;
                        return (
                            <div
                                key={doc.id}
                                style={{
                                    background: '#131926',
                                    border: '1px solid #1e293b',
                                    borderRadius: '14px',
                                    padding: '16px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    position: 'relative',
                                    transition: 'all 0.2s ease',
                                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                                }}
                                className="group hover:border-indigo-500/50"
                            >
                                {/* Header Card */}
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            <div style={{
                                                padding: '8px',
                                                borderRadius: '10px',
                                                background: '#1e293b',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center'
                                            }}>
                                                {getFileIcon(doc)}
                                            </div>
                                            <div>
                                                <span style={{
                                                    fontSize: '10px',
                                                    textTransform: 'uppercase',
                                                    fontWeight: 700,
                                                    letterSpacing: '0.5px',
                                                    padding: '2px 6px',
                                                    borderRadius: '4px',
                                                    background: '#1e293b',
                                                    color: '#94a3b8'
                                                }}>
                                                    {doc.category || 'General'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Action buttons */}
                                        <div style={{ display: 'flex', gap: '4px' }}>
                                            <button
                                                onClick={() => handleCopyContent(doc)}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: isCopied ? '#10b981' : '#64748b',
                                                    cursor: 'pointer',
                                                    padding: '4px',
                                                    borderRadius: '6px'
                                                }}
                                                title="Copiar contenido"
                                            >
                                                {isCopied ? <Check size={15} /> : <Copy size={15} />}
                                            </button>
                                            <button
                                                onClick={() => handleDownload(doc)}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: '#64748b',
                                                    cursor: 'pointer',
                                                    padding: '4px',
                                                    borderRadius: '6px'
                                                }}
                                                title="Descargar documento"
                                            >
                                                <Download size={15} />
                                            </button>
                                            <button
                                                onClick={() => {
                                                    if (window.confirm(`¿Eliminar documento "${doc.title}"?`)) {
                                                        deleteDocument(doc.id);
                                                    }
                                                }}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: '#ef4444',
                                                    cursor: 'pointer',
                                                    padding: '4px',
                                                    borderRadius: '6px',
                                                    opacity: 0.6
                                                }}
                                                title="Eliminar"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Title */}
                                    <h4
                                        onClick={() => setPreviewDoc(doc)}
                                        style={{
                                            margin: '0 0 8px',
                                            fontSize: '15px',
                                            fontWeight: 600,
                                            color: '#f8fafc',
                                            cursor: 'pointer',
                                            lineHeight: 1.3
                                        }}
                                        title={doc.title}
                                    >
                                        {doc.title}
                                    </h4>

                                    {/* Snippet */}
                                    <p
                                        onClick={() => setPreviewDoc(doc)}
                                        style={{
                                            margin: '0 0 14px',
                                            fontSize: '12px',
                                            color: '#94a3b8',
                                            lineHeight: 1.4,
                                            height: '34px',
                                            overflow: 'hidden',
                                            display: '-webkit-box',
                                            WebkitLineClamp: 2,
                                            WebkitBoxOrient: 'vertical',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {doc.content ? doc.content.replace(/[#*`_\[\]]/g, '') : 'Sin previsualización de texto.'}
                                    </p>
                                </div>

                                {/* Footer Card */}
                                <div>
                                    {/* Tags */}
                                    {Array.isArray(doc.tags) && doc.tags.length > 0 && (
                                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '12px' }}>
                                            {doc.tags.slice(0, 3).map((tag, idx) => (
                                                <span
                                                    key={idx}
                                                    style={{
                                                        fontSize: '10px',
                                                        background: '#0f172a',
                                                        color: '#cbd5e1',
                                                        padding: '2px 6px',
                                                        borderRadius: '4px',
                                                        border: '1px solid #1e293b'
                                                    }}
                                                >
                                                    #{tag}
                                                </span>
                                            ))}
                                            {doc.tags.length > 3 && (
                                                <span style={{ fontSize: '10px', color: '#64748b', alignSelf: 'center' }}>
                                                    +{doc.tags.length - 3}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    <div style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        paddingTop: '10px',
                                        borderTop: '1px solid #1e293b',
                                        fontSize: '11px',
                                        color: '#64748b'
                                    }}>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <User size={12} />
                                            {doc.author || 'Sistema'}
                                        </span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <Clock size={12} />
                                            {formatTime(doc.updatedAt || doc.createdAt)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                /* Table / List View */
                <div style={{
                    background: '#131926',
                    border: '1px solid #1e293b',
                    borderRadius: '14px',
                    overflow: 'hidden'
                }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                        <thead>
                            <tr style={{ background: '#0f172a', borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Documento</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Sección / Carpeta</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Autor</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600 }}>Fecha</th>
                                <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredDocs.map(doc => (
                                <tr
                                    key={doc.id}
                                    style={{ borderBottom: '1px solid #1e293b', transition: 'background 0.15s ease' }}
                                    className="hover:bg-slate-800/40"
                                >
                                    <td style={{ padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                            {getFileIcon(doc)}
                                            <div>
                                                <div
                                                    onClick={() => setPreviewDoc(doc)}
                                                    style={{ fontWeight: 600, color: '#f8fafc', cursor: 'pointer' }}
                                                >
                                                    {doc.title}
                                                </div>
                                                <div style={{ fontSize: '11px', color: '#64748b' }}>
                                                    {doc.type || 'markdown'} {doc.filePath ? `• ${doc.filePath}` : ''}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td style={{ padding: '12px 16px' }}>
                                        <span style={{
                                            fontSize: '11px',
                                            padding: '3px 8px',
                                            borderRadius: '6px',
                                            background: '#1e293b',
                                            color: '#cbd5e1',
                                            fontWeight: 500
                                        }}>
                                            {doc.category || 'General'}
                                        </span>
                                    </td>
                                    <td style={{ padding: '12px 16px', color: '#94a3b8' }}>
                                        {doc.author || 'Sistema'}
                                    </td>
                                    <td style={{ padding: '12px 16px', color: '#64748b' }}>
                                        {formatTime(doc.updatedAt || doc.createdAt)}
                                    </td>
                                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                                            <button
                                                onClick={() => setPreviewDoc(doc)}
                                                style={{ background: '#1e293b', border: 'none', color: '#cbd5e1', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                                                title="Previsualizar"
                                            >
                                                <Eye size={14} />
                                            </button>
                                            <button
                                                onClick={() => handleCopyContent(doc)}
                                                style={{ background: '#1e293b', border: 'none', color: copiedId === doc.id ? '#10b981' : '#cbd5e1', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                                                title="Copiar texto"
                                            >
                                                {copiedId === doc.id ? <Check size={14} /> : <Copy size={14} />}
                                            </button>
                                            <button
                                                onClick={() => handleDownload(doc)}
                                                style={{ background: '#1e293b', border: 'none', color: '#cbd5e1', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                                                title="Descargar"
                                            >
                                                <Download size={14} />
                                            </button>
                                            <button
                                                onClick={() => {
                                                    if (window.confirm(`¿Eliminar documento "${doc.title}"?`)) {
                                                        deleteDocument(doc.id);
                                                    }
                                                }}
                                                style={{ background: '#1e293b', border: 'none', color: '#ef4444', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}
                                                title="Eliminar"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* PREVIEW MODAL */}
            {previewDoc && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0, 0, 0, 0.75)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 9999,
                    padding: '20px'
                }}>
                    <div style={{
                        background: '#131926',
                        border: '1px solid #334155',
                        borderRadius: '16px',
                        width: '100%',
                        maxWidth: '850px',
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)'
                    }}>
                        {/* Modal Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid #1e293b',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            background: '#0f172a'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {getFileIcon(previewDoc)}
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#f8fafc' }}>
                                        {previewDoc.title}
                                    </h3>
                                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                                        {previewDoc.category} • Autor: {previewDoc.author || 'Sistema'} • {formatTime(previewDoc.updatedAt || previewDoc.createdAt)}
                                    </div>
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <button
                                    onClick={() => handleCopyContent(previewDoc)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '6px 12px',
                                        background: '#1e293b',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: copiedId === previewDoc.id ? '#10b981' : '#cbd5e1',
                                        fontSize: '12px',
                                        cursor: 'pointer'
                                    }}
                                >
                                    {copiedId === previewDoc.id ? <Check size={14} /> : <Copy size={14} />}
                                    {copiedId === previewDoc.id ? 'Copiado' : 'Copiar'}
                                </button>
                                <button
                                    onClick={() => handleDownload(previewDoc)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '6px 12px',
                                        background: '#1e293b',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#cbd5e1',
                                        fontSize: '12px',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <Download size={14} />
                                    Descargar
                                </button>
                                <button
                                    onClick={() => setPreviewDoc(null)}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#94a3b8',
                                        cursor: 'pointer',
                                        padding: '6px'
                                    }}
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>

                        {/* Modal Body */}
                        <div style={{
                            padding: '24px',
                            overflowY: 'auto',
                            flex: 1,
                            color: '#e2e8f0',
                            fontSize: '14px',
                            lineHeight: 1.6
                        }}>
                            {previewDoc.content ? (
                                <div className="prose prose-invert max-w-none">
                                    <ReactMarkdown>{previewDoc.content}</ReactMarkdown>
                                </div>
                            ) : (
                                <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                                    <FileQuestion size={40} style={{ margin: '0 auto 12px' }} />
                                    <p>Este archivo no tiene contenido de texto legible o es un binario.</p>
                                    <button
                                        onClick={() => handleDownload(previewDoc)}
                                        style={{
                                            padding: '8px 16px',
                                            background: '#6366f1',
                                            border: 'none',
                                            borderRadius: '8px',
                                            color: '#fff',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Descargar para ver
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* UPLOAD MODAL */}
            {isUploadModalOpen && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0, 0, 0, 0.75)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 9999,
                    padding: '20px'
                }}>
                    <div style={{
                        background: '#131926',
                        border: '1px solid #334155',
                        borderRadius: '16px',
                        width: '100%',
                        maxWidth: '520px',
                        padding: '24px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#f8fafc' }}>
                                Subir Archivo al Drive Central
                            </h3>
                            <button
                                onClick={() => setIsUploadModalOpen(false)}
                                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleUploadSubmit}>
                            {/* Drag and Drop Zone */}
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                    border: '2px dashed #334155',
                                    borderRadius: '12px',
                                    padding: '24px',
                                    textAlign: 'center',
                                    cursor: 'pointer',
                                    marginBottom: '16px',
                                    background: '#0f172a'
                                }}
                            >
                                <Upload size={32} style={{ color: '#6366f1', margin: '0 auto 8px' }} />
                                <div style={{ fontSize: '14px', fontWeight: 500, color: '#f8fafc' }}>
                                    {uploadFile ? uploadFile.name : 'Haz clic para seleccionar o arrastra un archivo'}
                                </div>
                                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                                    PDF, Markdown, DOCX, TXT, CSV, JSON, PNG, JPG (Hasta 30MB)
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                        if (e.target.files?.[0]) {
                                            setUploadFile(e.target.files[0]);
                                            if (!uploadTitle) setUploadTitle(e.target.files[0].name);
                                        }
                                    }}
                                />
                            </div>

                            {/* Title */}
                            <div style={{ marginBottom: '14px' }}>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                    Título / Nombre del documento
                                </label>
                                <input
                                    type="text"
                                    value={uploadTitle}
                                    onChange={(e) => setUploadTitle(e.target.value)}
                                    placeholder="Ej: Presupuesto General Festival 2026"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        background: '#0f172a',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#f8fafc',
                                        fontSize: '13px',
                                        boxSizing: 'border-box'
                                    }}
                                />
                            </div>

                            {/* Section Category */}
                            <div style={{ marginBottom: '14px' }}>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                    Sección de Uso (Carpeta)
                                </label>
                                <select
                                    value={uploadCategory}
                                    onChange={(e) => setUploadCategory(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        background: '#0f172a',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#f8fafc',
                                        fontSize: '13px'
                                    }}
                                >
                                    <option value="uploads">📥 Subidos Directamente (General)</option>
                                    <option value="ai_office">🤖 Oficina de IA (Agentes)</option>
                                    <option value="eventos">🎉 Eventos & Operaciones</option>
                                    <option value="proyectos">🚀 Proyectos & Software</option>
                                    <option value="content_studio">📱 Content Studio & Redes</option>
                                    <option value="knowledge">🧠 Base de Conocimiento (RAG)</option>
                                    <option value="finanzas">💼 Finanzas & Legal</option>
                                </select>
                            </div>

                            {/* Tags */}
                            <div style={{ marginBottom: '20px' }}>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                    Etiquetas (separadas por comas)
                                </label>
                                <input
                                    type="text"
                                    value={uploadTags}
                                    onChange={(e) => setUploadTags(e.target.value)}
                                    placeholder="ej: logística, dj rider, casco antiguo"
                                    style={{
                                        width: '100%',
                                        padding: '9px 12px',
                                        background: '#0f172a',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#f8fafc',
                                        fontSize: '13px',
                                        boxSizing: 'border-box'
                                    }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    onClick={() => setIsUploadModalOpen(false)}
                                    style={{
                                        padding: '9px 16px',
                                        background: '#1e293b',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#94a3b8',
                                        cursor: 'pointer'
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={!uploadFile || uploadLoading}
                                    style={{
                                        padding: '9px 20px',
                                        background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                                        border: 'none',
                                        borderRadius: '8px',
                                        color: '#fff',
                                        fontWeight: 600,
                                        cursor: uploadFile && !uploadLoading ? 'pointer' : 'not-allowed',
                                        opacity: uploadFile && !uploadLoading ? 1 : 0.6
                                    }}
                                >
                                    {uploadLoading ? 'Subiendo…' : 'Subir Archivo'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* CREATE DOCUMENT MODAL */}
            {isCreateModalOpen && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0, 0, 0, 0.75)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 9999,
                    padding: '20px'
                }}>
                    <div style={{
                        background: '#131926',
                        border: '1px solid #334155',
                        borderRadius: '16px',
                        width: '100%',
                        maxWidth: '700px',
                        padding: '24px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#f8fafc' }}>
                                Crear Nuevo Documento en el Drive
                            </h3>
                            <button
                                onClick={() => setIsCreateModalOpen(false)}
                                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleCreateSubmit}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                        Título del documento *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={newTitle}
                                        onChange={(e) => setNewTitle(e.target.value)}
                                        placeholder="Ej: Guión Lanzamiento Nueva Temporada"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            background: '#0f172a',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            color: '#f8fafc',
                                            fontSize: '13px',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                        Sección de Uso (Carpeta)
                                    </label>
                                    <select
                                        value={newCategory}
                                        onChange={(e) => setNewCategory(e.target.value)}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            background: '#0f172a',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            color: '#f8fafc',
                                            fontSize: '13px'
                                        }}
                                    >
                                        <option value="knowledge">🧠 Base de Conocimiento (RAG)</option>
                                        <option value="ai_office">🤖 Oficina de IA (Agentes)</option>
                                        <option value="eventos">🎉 Eventos & Operaciones</option>
                                        <option value="proyectos">🚀 Proyectos & Software</option>
                                        <option value="content_studio">📱 Content Studio & Redes</option>
                                        <option value="finanzas">💼 Finanzas & Legal</option>
                                        <option value="general">📁 General</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                        Tipo de Formato
                                    </label>
                                    <select
                                        value={newType}
                                        onChange={(e) => setNewType(e.target.value)}
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            background: '#0f172a',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            color: '#f8fafc',
                                            fontSize: '13px'
                                        }}
                                    >
                                        <option value="markdown">Markdown (.md)</option>
                                        <option value="script">Guión Audiovisual</option>
                                        <option value="sop">SOP / Manual Operativo</option>
                                        <option value="brief">Creative Brief</option>
                                        <option value="report">Reporte Ejecutivo</option>
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                        Etiquetas (tags)
                                    </label>
                                    <input
                                        type="text"
                                        value={newTags}
                                        onChange={(e) => setNewTags(e.target.value)}
                                        placeholder="reels, viral, casco, 2026"
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            background: '#0f172a',
                                            border: '1px solid #334155',
                                            borderRadius: '8px',
                                            color: '#f8fafc',
                                            fontSize: '13px',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>
                            </div>

                            {/* Content Textarea */}
                            <div style={{ marginBottom: '20px' }}>
                                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#94a3b8', marginBottom: '6px' }}>
                                    Contenido (Markdown soportado)
                                </label>
                                <textarea
                                    rows={10}
                                    value={newContent}
                                    onChange={(e) => setNewContent(e.target.value)}
                                    placeholder="# Título del contenido&#10;&#10;Escribe aquí el contenido del documento, directivas, guión o notas..."
                                    style={{
                                        width: '100%',
                                        padding: '12px',
                                        background: '#0f172a',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#f8fafc',
                                        fontSize: '13px',
                                        fontFamily: 'monospace',
                                        lineHeight: 1.5,
                                        boxSizing: 'border-box'
                                    }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                <button
                                    type="button"
                                    onClick={() => setIsCreateModalOpen(false)}
                                    style={{
                                        padding: '9px 16px',
                                        background: '#1e293b',
                                        border: '1px solid #334155',
                                        borderRadius: '8px',
                                        color: '#94a3b8',
                                        cursor: 'pointer'
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={!newTitle.trim() || createLoading}
                                    style={{
                                        padding: '9px 20px',
                                        background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                                        border: 'none',
                                        borderRadius: '8px',
                                        color: '#fff',
                                        fontWeight: 600,
                                        cursor: newTitle.trim() && !createLoading ? 'pointer' : 'not-allowed'
                                    }}
                                >
                                    {createLoading ? 'Creando…' : 'Crear Documento'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
