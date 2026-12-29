'use client';

import { useState, useEffect, useCallback } from 'react';
import { Header } from '@/components/layout/header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PhdTable, PhdDisplay, PHD_STATUS_LABELS } from '@/components/phd/phd-table';
import {
    RefreshCw,
    Plus,
    X,
    GraduationCap,
    Building2,
    Calendar,
    Send,
    Download,
    Save,
    Wand2,
} from 'lucide-react';
import { PhdApplicationStatus, PhdDocumentType, PhdType, UserPhd } from '@/types';
import jsPDF from 'jspdf';

const DOC_LABELS: Record<PhdDocumentType, string> = {
    sop: 'Statement of Purpose',
    proposal: 'Research Proposal Outline',
    pi_email: 'PI Cold Email',
    resume: 'Academic CV / Resume',
    cover_letter: 'Cover Letter',
};

export default function PhdPage() {
    const [phds, setPhds] = useState<PhdDisplay[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isFetching, setIsFetching] = useState(false);
    const [fetchingDescId, setFetchingDescId] = useState<string | null>(null);
    const [fetchNotice, setFetchNotice] = useState('');

    // Filters
    const [search, setSearch] = useState('');
    const [phdTypeFilter, setPhdTypeFilter] = useState<'all' | PhdType>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | PhdApplicationStatus>('all');
    const [locationFilter, setLocationFilter] = useState('');
    const [sortBy, setSortBy] = useState<'date' | 'deadline' | 'institution'>('date');

    // Manual Add modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [newPhd, setNewPhd] = useState({
        title: '',
        institution: '',
        partnerCompany: '',
        phdType: 'academic_phd' as PhdType,
        location: '',
        supervisor: '',
        supervisorEmail: '',
        researchArea: '',
        funding: '',
        duration: '',
        deadline: '',
        sourceUrl: '',
        description: '',
    });

    // AI Document Modal
    const [docModal, setDocModal] = useState<{
        isOpen: boolean;
        phdId: string;
        docType: PhdDocumentType;
        title: string;
        content: string;
    }>({ isOpen: false, phdId: '', docType: 'sop', title: '', content: '' });
    const [refinePrompt, setRefinePrompt] = useState('');
    const [isRefining, setIsRefining] = useState(false);

    const loadPhds = useCallback(async () => {
        setIsLoading(true);
        try {
            const params = new URLSearchParams({ limit: '500', sortBy });
            if (search) params.set('search', search);
            if (phdTypeFilter !== 'all') params.set('phdType', phdTypeFilter);
            if (locationFilter) params.set('location', locationFilter);

            const [listRes, trackRes] = await Promise.all([
                fetch(`/api/phd?${params.toString()}`),
                fetch('/api/phd/user'),
            ]);
            const listJson = await listRes.json();
            const trackJson = await trackRes.json();

            const trackMap = new Map<string, UserPhd>();
            if (trackJson.success && Array.isArray(trackJson.data)) {
                for (const up of trackJson.data as UserPhd[]) {
                    trackMap.set(up.phdId, up);
                }
            }

            if (listJson.success && Array.isArray(listJson.data)) {
                const merged: PhdDisplay[] = listJson.data.map((p: PhdDisplay) => {
                    const tr = trackMap.get(p.id);
                    return {
                        ...p,
                        userPhdId: tr?.id,
                        matchScore: tr?.matchScore || 0,
                        matchReasoning: tr?.matchReasoning || '',
                        strengths: tr?.strengths || [],
                        gaps: tr?.gaps || [],
                        applicationStatus: tr?.applicationStatus || 'not_applied',
                        notes: tr?.notes || '',
                        favorite: Boolean(tr?.favorite),
                        hidden: Boolean(tr?.hidden),
                        documents: tr?.documents || {},
                    };
                });
                setPhds(merged);
            }
        } catch (error) {
            console.error('Error loading PhDs:', error);
        } finally {
            setIsLoading(false);
        }
    }, [search, phdTypeFilter, locationFilter, sortBy]);

    useEffect(() => {
        loadPhds();
    }, [loadPhds]);

    const handleFetchPhds = async () => {
        setIsFetching(true);
        setFetchNotice('');
        try {
            const res = await fetch('/api/phd/fetch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phdTypes: phdTypeFilter === 'all' ? undefined : [phdTypeFilter],
                }),
            });
            const json = await res.json();
            if (json.success) {
                const bySource = json.data?.bySource as Record<string, { fetched: number; new: number }> | undefined;
                const breakdown = bySource
                    ? Object.entries(bySource)
                        .filter(([, s]) => s.fetched > 0)
                        .map(([name, s]) => `${name}: ${s.new} new (${s.fetched} found)`)
                        .join(' · ')
                    : '';
                setFetchNotice(breakdown ? `${json.message} — ${breakdown}` : (json.message || 'Fetch complete.'));
                await loadPhds();
            } else {
                alert(json.error || 'Failed to fetch PhDs');
            }
        } catch (error) {
            console.error('Error fetching PhDs:', error);
            alert('Error fetching PhDs.');
        } finally {
            setIsFetching(false);
        }
    };

    const handleAddPhd = async () => {
        if (!newPhd.title.trim() || !newPhd.institution.trim()) {
            alert('Title and Institution / Company are required.');
            return;
        }
        const res = await fetch('/api/phd', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newPhd),
        });
        const json = await res.json();
        if (json.success) {
            setShowAddModal(false);
            setNewPhd({
                title: '',
                institution: '',
                partnerCompany: '',
                phdType: 'academic_phd',
                location: '',
                supervisor: '',
                supervisorEmail: '',
                researchArea: '',
                funding: '',
                duration: '',
                deadline: '',
                sourceUrl: '',
                description: '',
            });
            await loadPhds();
        } else {
            alert(json.error || 'Failed to add PhD');
        }
    };

    const handleScore = async (phdId: string) => {
        setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, isScoring: true } : p)));
        try {
            const res = await fetch('/api/phd/ai/score', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phdId }),
            });
            const json = await res.json();
            if (json.success && json.data) {
                setPhds(prev => prev.map(p =>
                    p.id === phdId
                        ? {
                            ...p,
                            matchScore: json.data.score,
                            matchReasoning: json.data.reasoning,
                            strengths: json.data.strengths,
                            gaps: json.data.gaps,
                        }
                        : p
                ));
            } else {
                alert(json.error || 'Failed to score PhD.');
            }
        } finally {
            setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, isScoring: false } : p)));
        }
    };

    const handleStatusChange = async (phdId: string, applicationStatus: PhdApplicationStatus) => {
        setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, applicationStatus } : p)));
        await fetch(`/api/phd/user/${phdId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ applicationStatus }),
        });
    };

    const handleToggleFavorite = async (phdId: string, favorite: boolean) => {
        setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, favorite } : p)));
        await fetch(`/api/phd/user/${phdId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ favorite }),
        });
    };

    const handleSaveNotes = async (phdId: string, notes: string) => {
        setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, notes } : p)));
        await fetch(`/api/phd/user/${phdId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notes }),
        });
    };

    const handleFetchDescription = async (phdId: string) => {
        setFetchingDescId(phdId);
        try {
            const res = await fetch(`/api/phd/${phdId}/description`, { method: 'POST' });
            const json = await res.json();
            if (json.success && json.data) {
                setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, ...json.data } : p)));
            } else {
                alert(json.error || 'Could not fetch description');
            }
        } finally {
            setFetchingDescId(null);
        }
    };

    const handleSaveDescription = async (phdId: string, description: string) => {
        const res = await fetch(`/api/phd/${phdId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ description }),
        });
        const json = await res.json();
        if (json.success && json.data) {
            setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, description } : p)));
        }
    };

    const handleDelete = async (phdId: string) => {
        const res = await fetch(`/api/phd/${phdId}`, { method: 'DELETE' });
        const json = await res.json();
        if (json.success) {
            setPhds(prev => prev.filter(p => p.id !== phdId));
        }
    };

    const handleGenerateDoc = async (phdId: string, docType: PhdDocumentType) => {
        const phd = phds.find(p => p.id === phdId);
        if (!phd) return;

        // Open existing saved document immediately if available
        if (phd.documents?.[docType]) {
            setDocModal({
                isOpen: true,
                phdId,
                docType,
                title: `${DOC_LABELS[docType]} — ${phd.institution}`,
                content: phd.documents[docType]!,
            });
            return;
        }

        setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, generatingDocType: docType } : p)));
        try {
            const res = await fetch('/api/phd/ai/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phdId, docType }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
                alert(json.error || 'Failed to generate document.');
                return;
            }
            setPhds(prev => prev.map(p =>
                p.id === phdId
                    ? { ...p, documents: { ...(p.documents || {}), [docType]: json.data.content } }
                    : p
            ));
            setDocModal({
                isOpen: true,
                phdId,
                docType,
                title: `${DOC_LABELS[docType]} — ${phd.institution}`,
                content: json.data.content,
            });
        } finally {
            setPhds(prev => prev.map(p => (p.id === phdId ? { ...p, generatingDocType: null } : p)));
        }
    };

    const handleRefineDoc = async () => {
        if (!refinePrompt.trim()) return;
        setIsRefining(true);
        try {
            const res = await fetch('/api/ai/refine', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: `Refine this ${DOC_LABELS[docModal.docType]}.\n\nCurrent text:\n${docModal.content}\n\nRequest: ${refinePrompt}\n\nOutput only the updated document.`,
                    numPredict: 2500,
                }),
            });
            const json = await res.json();
            if (res.ok && json.response) {
                setDocModal(prev => ({ ...prev, content: json.response }));
                setRefinePrompt('');
            } else {
                alert(json.error || 'Refinement failed.');
            }
        } finally {
            setIsRefining(false);
        }
    };

    const handleSaveDoc = async () => {
        await fetch(`/api/phd/user/${docModal.phdId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                documentType: docModal.docType,
                documentContent: docModal.content,
            }),
        });
        setPhds(prev => prev.map(p =>
            p.id === docModal.phdId
                ? { ...p, documents: { ...(p.documents || {}), [docModal.docType]: docModal.content } }
                : p
        ));
        alert('Saved!');
    };

    const handleDownloadPdf = () => {
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const margin = 18;
        const maxWidth = pdf.internal.pageSize.getWidth() - margin * 2;
        const pageHeight = pdf.internal.pageSize.getHeight();
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10);
        const lines = pdf.splitTextToSize(docModal.content, maxWidth);
        let y = margin;
        for (const line of lines) {
            if (y > pageHeight - margin) {
                pdf.addPage();
                y = margin;
            }
            pdf.text(line, margin, y);
            y += 5.5;
        }
        pdf.save(`${docModal.docType}_${new Date().toISOString().split('T')[0]}.pdf`);
    };

    const visiblePhds = phds.filter(p => !p.hidden && (statusFilter === 'all' || p.applicationStatus === statusFilter));
    const industrialCount = phds.filter(p => p.phdType === 'industrial_phd').length;
    const academicCount = phds.filter(p => p.phdType === 'academic_phd').length;
    const activePipelineCount = phds.filter(p => ['contacted_pi', 'proposal_drafted', 'applied', 'interviewing'].includes(p.applicationStatus)).length;
    const upcomingDeadlineCount = phds.filter(p => {
        if (!p.deadline) return false;
        const d = new Date(p.deadline);
        if (isNaN(d.getTime())) return false;
        const days = (d.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
        return days >= 0 && days <= 30;
    }).length;

    return (
        <div className="min-h-screen pb-12">
            <Header
                title="PhD Tracker"
                subtitle="Discover & track Industrial PhDs and University/College PhDs"
                actions={
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setShowAddModal(true)}>
                            <Plus className="h-4 w-4 mr-1.5" /> Add PhD
                        </Button>
                        <Button onClick={handleFetchPhds} disabled={isFetching}>
                            <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
                            {isFetching ? 'Fetching...' : 'Fetch PhDs'}
                        </Button>
                    </div>
                }
            />

            <div className="p-6 space-y-5">
                {fetchNotice && (
                    <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-sm text-indigo-800">
                        {fetchNotice}
                    </div>
                )}

                {/* Stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card>
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-xs text-slate-500">Industrial PhDs</p>
                                <p className="text-2xl font-bold text-amber-700">{industrialCount}</p>
                            </div>
                            <Building2 className="h-5 w-5 text-amber-600" />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-xs text-slate-500">University / Academic PhDs</p>
                                <p className="text-2xl font-bold text-indigo-700">{academicCount}</p>
                            </div>
                            <GraduationCap className="h-5 w-5 text-indigo-600" />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-xs text-slate-500">Active Pipeline</p>
                                <p className="text-2xl font-bold text-slate-900">{activePipelineCount}</p>
                            </div>
                            <Send className="h-5 w-5 text-slate-500" />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4 flex items-center justify-between">
                            <div>
                                <p className="text-xs text-slate-500">Deadlines (≤30 days)</p>
                                <p className="text-2xl font-bold text-orange-600">{upcomingDeadlineCount}</p>
                            </div>
                            <Calendar className="h-5 w-5 text-orange-500" />
                        </CardContent>
                    </Card>
                </div>

                {/* Filters */}
                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center gap-3">
                    <div className="flex rounded-lg bg-slate-100 p-1">
                        {([
                            { id: 'all', label: 'All' },
                            { id: 'industrial_phd', label: 'Industrial PhD' },
                            { id: 'academic_phd', label: 'Academic PhD' },
                        ] as const).map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setPhdTypeFilter(tab.id)}
                                className={`px-3 py-1 rounded-md text-sm font-medium ${
                                    phdTypeFilter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search title, university, PI, topic..."
                        className="w-64"
                    />
                    <Input
                        value={locationFilter}
                        onChange={(e) => setLocationFilter(e.target.value)}
                        placeholder="Country / city..."
                        className="w-40"
                    />
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as 'all' | PhdApplicationStatus)}
                        className="h-10 px-3 border border-slate-200 rounded-md text-sm bg-white"
                    >
                        <option value="all">All Statuses</option>
                        {Object.entries(PHD_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                        ))}
                    </select>
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as 'date' | 'deadline' | 'institution')}
                        className="h-10 px-3 border border-slate-200 rounded-md text-sm bg-white"
                    >
                        <option value="date">Sort: Newest</option>
                        <option value="deadline">Sort: Deadline Soonest</option>
                        <option value="institution">Sort: Institution</option>
                    </select>
                </div>

                {/* Table */}
                <Card>
                    <CardContent className="p-0">
                        <PhdTable
                            phds={visiblePhds}
                            isLoading={isLoading}
                            onScore={handleScore}
                            onStatusChange={handleStatusChange}
                            onToggleFavorite={handleToggleFavorite}
                            onGenerateDoc={handleGenerateDoc}
                            onSaveNotes={handleSaveNotes}
                            onFetchDescription={handleFetchDescription}
                            onSaveDescription={handleSaveDescription}
                            onDelete={handleDelete}
                            fetchingDescriptionId={fetchingDescId}
                        />
                    </CardContent>
                </Card>
            </div>

            {/* Add PhD Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-semibold">Add PhD Position Manually</h2>
                            <button onClick={() => setShowAddModal(false)}><X className="h-5 w-5" /></button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <Input placeholder="PhD Title *" value={newPhd.title} onChange={e => setNewPhd({ ...newPhd, title: e.target.value })} className="col-span-2" />
                            <Input placeholder="University / Company *" value={newPhd.institution} onChange={e => setNewPhd({ ...newPhd, institution: e.target.value })} />
                            <select
                                value={newPhd.phdType}
                                onChange={e => setNewPhd({ ...newPhd, phdType: e.target.value as PhdType })}
                                className="h-10 px-3 border border-slate-200 rounded-md text-sm bg-white"
                            >
                                <option value="academic_phd">Academic / University PhD</option>
                                <option value="industrial_phd">Industrial PhD</option>
                            </select>
                            <Input placeholder="Partner Company (if joint)" value={newPhd.partnerCompany} onChange={e => setNewPhd({ ...newPhd, partnerCompany: e.target.value })} />
                            <Input placeholder="Location (e.g., Munich, Germany)" value={newPhd.location} onChange={e => setNewPhd({ ...newPhd, location: e.target.value })} />
                            <Input placeholder="Supervisor / PI Name" value={newPhd.supervisor} onChange={e => setNewPhd({ ...newPhd, supervisor: e.target.value })} />
                            <Input placeholder="Supervisor Email" value={newPhd.supervisorEmail} onChange={e => setNewPhd({ ...newPhd, supervisorEmail: e.target.value })} />
                            <Input placeholder="Research Area" value={newPhd.researchArea} onChange={e => setNewPhd({ ...newPhd, researchArea: e.target.value })} />
                            <Input placeholder="Funding / Stipend" value={newPhd.funding} onChange={e => setNewPhd({ ...newPhd, funding: e.target.value })} />
                            <Input placeholder="Duration (e.g., 3 years)" value={newPhd.duration} onChange={e => setNewPhd({ ...newPhd, duration: e.target.value })} />
                            <Input type="date" value={newPhd.deadline} onChange={e => setNewPhd({ ...newPhd, deadline: e.target.value })} />
                            <Input placeholder="Application URL" value={newPhd.sourceUrl} onChange={e => setNewPhd({ ...newPhd, sourceUrl: e.target.value })} className="col-span-2" />
                            <textarea
                                placeholder="Project description / call text..."
                                value={newPhd.description}
                                onChange={e => setNewPhd({ ...newPhd, description: e.target.value })}
                                rows={5}
                                className="col-span-2 p-2.5 border border-slate-200 rounded-md text-sm"
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => setShowAddModal(false)}>Cancel</Button>
                            <Button onClick={handleAddPhd}>Save PhD</Button>
                        </div>
                    </div>
                </div>
            )}

            {/* AI Document Modal */}
            {docModal.isOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between p-4 border-b bg-slate-50">
                            <h2 className="font-semibold text-slate-900">{docModal.title}</h2>
                            <button onClick={() => setDocModal(prev => ({ ...prev, isOpen: false }))}><X className="h-5 w-5" /></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            <textarea
                                value={docModal.content}
                                onChange={e => setDocModal(prev => ({ ...prev, content: e.target.value }))}
                                className="w-full h-[420px] p-3 border border-slate-300 rounded-lg font-mono text-sm resize-none"
                            />
                        </div>
                        <div className="p-3 border-t bg-slate-50 flex gap-2 items-center">
                            <Wand2 className="h-4 w-4 text-purple-600 shrink-0" />
                            <Input
                                value={refinePrompt}
                                onChange={e => setRefinePrompt(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleRefineDoc()}
                                placeholder="Ask AI to refine (e.g., 'Make it more concise', 'Emphasize my publications')..."
                                className="flex-1"
                            />
                            <Button onClick={handleRefineDoc} disabled={isRefining} className="bg-purple-600 hover:bg-purple-700">
                                {isRefining ? <RefreshCw className="h-4 w-4 animate-spin" /> : 'Refine'}
                            </Button>
                        </div>
                        <div className="p-4 border-t flex justify-between">
                            <Button variant="outline" onClick={() => navigator.clipboard.writeText(docModal.content)}>
                                Copy
                            </Button>
                            <div className="flex gap-2">
                                <Button variant="outline" onClick={handleSaveDoc}>
                                    <Save className="h-4 w-4 mr-1.5" /> Save
                                </Button>
                                <Button onClick={handleDownloadPdf} className="bg-green-600 hover:bg-green-700">
                                    <Download className="h-4 w-4 mr-1.5" /> Download PDF
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
