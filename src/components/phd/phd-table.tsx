'use client';

import { Fragment, useState } from 'react';
import {
    ExternalLink,
    Star,
    Sparkles,
    Loader2,
    ChevronDown,
    ChevronUp,
    Trash2,
    FileText,
    Mail,
    BookOpen,
    ScrollText,
    Send,
    Calendar,
    Building2,
    GraduationCap,
    Save,
    StickyNote,
    FileSearch,
    ClipboardPaste,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { PhdApplicationStatus, PhdDocumentType, PhdPosition } from '@/types';
import { cn } from '@/lib/utils';

export interface PhdDisplay extends PhdPosition {
    userPhdId?: string;
    matchScore?: number;
    matchReasoning?: string;
    strengths?: string[];
    gaps?: string[];
    applicationStatus: PhdApplicationStatus;
    notes?: string;
    favorite: boolean;
    hidden: boolean;
    documents?: Partial<Record<PhdDocumentType, string>>;
    isScoring?: boolean;
    generatingDocType?: PhdDocumentType | null;
}

interface PhdTableProps {
    phds: PhdDisplay[];
    isLoading: boolean;
    onScore: (phdId: string) => void;
    onStatusChange: (phdId: string, status: PhdApplicationStatus) => void;
    onToggleFavorite: (phdId: string, favorite: boolean) => void;
    onGenerateDoc: (phdId: string, docType: PhdDocumentType) => void;
    onSaveNotes: (phdId: string, notes: string) => Promise<void>;
    onFetchDescription: (phdId: string) => Promise<void>;
    onSaveDescription: (phdId: string, description: string) => Promise<void>;
    onDelete: (phdId: string) => Promise<void>;
    fetchingDescriptionId: string | null;
}

export const PHD_STATUS_LABELS: Record<PhdApplicationStatus, string> = {
    not_applied: 'Not Applied',
    shortlisted: 'Shortlisted',
    contacted_pi: 'Contacted PI',
    proposal_drafted: 'Proposal Drafted',
    applied: 'Applied',
    interviewing: 'Interviewing',
    offer: 'Offer',
    rejected: 'Rejected',
};

const STATUS_STYLES: Record<PhdApplicationStatus, string> = {
    not_applied: 'bg-slate-100 text-slate-800',
    shortlisted: 'bg-blue-100 text-blue-800',
    contacted_pi: 'bg-indigo-100 text-indigo-800',
    proposal_drafted: 'bg-purple-100 text-purple-800',
    applied: 'bg-slate-900 text-white',
    interviewing: 'bg-yellow-100 text-yellow-800',
    offer: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
};

function getDeadlineBadge(deadline?: string) {
    if (!deadline) return null;
    const d = new Date(deadline);
    if (isNaN(d.getTime())) {
        return { label: deadline, urgent: false, expired: false };
    }
    const diffDays = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const formatted = d.toISOString().split('T')[0];
    if (diffDays < 0) return { label: `Closed (${formatted})`, urgent: false, expired: true };
    if (diffDays <= 14) return { label: `${formatted} (${diffDays}d left)`, urgent: true, expired: false };
    return { label: formatted, urgent: false, expired: false };
}

export function PhdTable({
    phds,
    isLoading,
    onScore,
    onStatusChange,
    onToggleFavorite,
    onGenerateDoc,
    onSaveNotes,
    onFetchDescription,
    onSaveDescription,
    onDelete,
    fetchingDescriptionId,
}: PhdTableProps) {
    const [expandedAnalysis, setExpandedAnalysis] = useState<string | null>(null);
    const [expandedDetails, setExpandedDetails] = useState<string | null>(null);
    const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
    const [pasteMode, setPasteMode] = useState<string | null>(null);
    const [pasteText, setPasteText] = useState('');

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="h-8 w-8 animate-spin text-slate-600" />
            </div>
        );
    }

    if (phds.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-64 text-slate-500">
                <GraduationCap className="h-12 w-12 mb-3 text-slate-400" />
                <p className="text-lg font-medium">No PhD positions found</p>
                <p className="text-sm">Click &quot;Fetch PhDs&quot; or &quot;Add PhD&quot; to start tracking Industrial and University PhDs.</p>
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse">
                <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                        <th className="py-3 px-4 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Position &amp; Institution</th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Type / Funding</th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Deadline</th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Fit Score</th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">AI Documents</th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Pipeline</th>
                        <th className="py-3 px-4 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                    {phds.map((phd) => {
                        const deadlineInfo = getDeadlineBadge(phd.deadline);
                        const locText = phd.location?.type === 'remote'
                            ? 'Remote'
                            : [phd.location?.city, phd.location?.country].filter(Boolean).join(', ') || 'Global';
                        const isDetailsOpen = expandedDetails === phd.id;
                        const isAnalysisOpen = expandedAnalysis === phd.id;
                        const draftNote = notesDraft[phd.id] ?? phd.notes ?? '';

                        return (
                            <Fragment key={phd.id}>
                                <tr className="hover:bg-slate-50 transition-colors">
                                    {/* Position & Institution */}
                                    <td className="py-4 px-4 align-top max-w-[320px]">
                                        <div className="flex items-start gap-2.5">
                                            <button
                                                onClick={() => onToggleFavorite(phd.id, !phd.favorite)}
                                                className={cn(
                                                    'mt-1 shrink-0',
                                                    phd.favorite ? 'text-yellow-500' : 'text-slate-300 hover:text-yellow-500'
                                                )}
                                                title="Toggle favorite"
                                            >
                                                <Star className={cn('h-4 w-4', phd.favorite && 'fill-current')} />
                                            </button>
                                            <div className="min-w-0">
                                                <a
                                                    href={phd.sourceUrl || '#'}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="font-medium text-slate-900 hover:text-indigo-600 inline-flex items-center gap-1"
                                                >
                                                    <span className="break-words">{phd.title}</span>
                                                    <ExternalLink className="h-3 w-3 shrink-0" />
                                                </a>
                                                <p className="text-sm text-slate-600 mt-0.5">{phd.institution}</p>
                                                {phd.partnerCompany && (
                                                    <p className="text-xs text-slate-500">Partner: {phd.partnerCompany}</p>
                                                )}
                                                {phd.supervisor && (
                                                    <p className="text-xs text-indigo-700 mt-0.5">PI: {phd.supervisor}</p>
                                                )}
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                    <Badge variant="outline" className="text-xs">{locText}</Badge>
                                                    <Badge variant="outline" className="text-xs">{phd.source}</Badge>
                                                    {phd.researchArea && (
                                                        <Badge variant="secondary" className="text-xs">{phd.researchArea}</Badge>
                                                    )}
                                                </div>
                                                <button
                                                    onClick={() => setExpandedDetails(isDetailsOpen ? null : phd.id)}
                                                    className="mt-1.5 text-xs text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                                                >
                                                    <FileSearch className="h-3 w-3" />
                                                    {isDetailsOpen ? 'Hide' : 'Details & Notes'}
                                                    {isDetailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                                </button>
                                            </div>
                                        </div>
                                    </td>

                                    {/* Type & Funding */}
                                    <td className="py-4 px-4 align-top">
                                        {phd.phdType === 'industrial_phd' ? (
                                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200 inline-flex items-center gap-1">
                                                <Building2 className="h-3 w-3" /> Industrial PhD
                                            </Badge>
                                        ) : (
                                            <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 border-indigo-200 inline-flex items-center gap-1">
                                                <GraduationCap className="h-3 w-3" /> Academic PhD
                                            </Badge>
                                        )}
                                        {phd.funding && (
                                            <p className="text-xs text-green-700 mt-1.5 max-w-[160px]">{phd.funding}</p>
                                        )}
                                        {phd.duration && (
                                            <p className="text-xs text-slate-500 mt-0.5">{phd.duration}</p>
                                        )}
                                    </td>

                                    {/* Deadline */}
                                    <td className="py-4 px-4 align-top text-xs">
                                        {deadlineInfo ? (
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 px-2 py-1 rounded-full font-medium',
                                                    deadlineInfo.expired && 'bg-red-100 text-red-700',
                                                    deadlineInfo.urgent && 'bg-orange-100 text-orange-800',
                                                    !deadlineInfo.expired && !deadlineInfo.urgent && 'bg-slate-100 text-slate-700'
                                                )}
                                            >
                                                <Calendar className="h-3 w-3" />
                                                {deadlineInfo.label}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400">Rolling / N/A</span>
                                        )}
                                    </td>

                                    {/* Match Score */}
                                    <td className="py-4 px-4 align-top min-w-[140px]">
                                        {phd.isScoring ? (
                                            <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                                <Loader2 className="h-4 w-4 animate-spin" /> Scoring...
                                            </div>
                                        ) : phd.matchScore !== undefined && phd.matchScore > 0 ? (
                                            <div>
                                                <Progress value={phd.matchScore} showLabel />
                                                <button
                                                    onClick={() => setExpandedAnalysis(isAnalysisOpen ? null : phd.id)}
                                                    className="text-xs text-indigo-600 hover:underline mt-1"
                                                >
                                                    View Analysis
                                                </button>
                                            </div>
                                        ) : (
                                            <Button variant="outline" size="sm" onClick={() => onScore(phd.id)}>
                                                <Sparkles className="h-3 w-3 mr-1" /> Score
                                            </Button>
                                        )}
                                    </td>

                                    {/* AI Docs */}
                                    <td className="py-4 px-4 align-top">
                                        <div className="flex flex-wrap gap-1.5 max-w-[230px]">
                                            {([
                                                { key: 'sop', label: 'SOP', icon: ScrollText },
                                                { key: 'proposal', label: 'Proposal', icon: BookOpen },
                                                { key: 'pi_email', label: 'PI Email', icon: Send },
                                                { key: 'resume', label: 'CV', icon: FileText },
                                                { key: 'cover_letter', label: 'Letter', icon: Mail },
                                            ] as const).map(({ key, label, icon: Icon }) => {
                                                const hasSaved = Boolean(phd.documents?.[key]);
                                                const isBusy = phd.generatingDocType === key;
                                                return (
                                                    <Button
                                                        key={key}
                                                        variant={hasSaved ? 'secondary' : 'outline'}
                                                        size="sm"
                                                        className="h-7 px-2 text-xs"
                                                        disabled={Boolean(phd.generatingDocType)}
                                                        onClick={() => onGenerateDoc(phd.id, key)}
                                                        title={hasSaved ? `Open saved ${label}` : `Generate ${label} with AI`}
                                                    >
                                                        {isBusy ? (
                                                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                                        ) : (
                                                            <Icon className="h-3 w-3 mr-1" />
                                                        )}
                                                        {label}
                                                    </Button>
                                                );
                                            })}
                                        </div>
                                    </td>

                                    {/* Pipeline Status */}
                                    <td className="py-4 px-4 align-top">
                                        <select
                                            value={phd.applicationStatus}
                                            onChange={(e) => onStatusChange(phd.id, e.target.value as PhdApplicationStatus)}
                                            className={cn(
                                                'px-2.5 py-1 text-xs rounded-full border-0 font-medium cursor-pointer',
                                                STATUS_STYLES[phd.applicationStatus]
                                            )}
                                        >
                                            {Object.entries(PHD_STATUS_LABELS).map(([val, label]) => (
                                                <option key={val} value={val} className="bg-white text-slate-900">
                                                    {label}
                                                </option>
                                            ))}
                                        </select>
                                    </td>

                                    {/* Actions */}
                                    <td className="py-4 px-4 align-top text-right">
                                        <div className="flex items-center justify-end gap-1.5">
                                            {phd.sourceUrl && phd.sourceUrl !== '#' && (
                                                <a href={phd.sourceUrl} target="_blank" rel="noopener noreferrer">
                                                    <Button variant="outline" size="sm">
                                                        Apply
                                                    </Button>
                                                </a>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => {
                                                    if (confirm('Delete this PhD entry?')) onDelete(phd.id);
                                                }}
                                                className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                                title="Delete PhD"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </td>
                                </tr>

                                {/* AI Match Analysis */}
                                {isAnalysisOpen && (
                                    <tr>
                                        <td colSpan={7} className="bg-indigo-50/40 px-8 py-5">
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
                                                <div>
                                                    <h4 className="font-semibold text-slate-900 mb-1">Assessment ({phd.matchScore}%)</h4>
                                                    <p className="text-slate-600">{phd.matchReasoning}</p>
                                                </div>
                                                <div>
                                                    <h5 className="font-semibold text-green-700 mb-1">Strengths</h5>
                                                    <ul className="space-y-1 text-slate-600">
                                                        {(phd.strengths || []).map((s, i) => <li key={i}>• {s}</li>)}
                                                    </ul>
                                                </div>
                                                <div>
                                                    <h5 className="font-semibold text-orange-700 mb-1">Gaps to Address</h5>
                                                    <ul className="space-y-1 text-slate-600">
                                                        {(phd.gaps || []).map((g, i) => <li key={i}>• {g}</li>)}
                                                    </ul>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                )}

                                {/* Details, Description & Notes */}
                                {isDetailsOpen && (
                                    <tr>
                                        <td colSpan={7} className="bg-slate-50 px-8 py-5 border-l-4 border-indigo-400">
                                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                                <div>
                                                    <h4 className="font-semibold text-slate-900 mb-2 flex items-center gap-2 text-sm">
                                                        <FileSearch className="h-4 w-4 text-indigo-600" />
                                                        Project Description
                                                    </h4>
                                                    {pasteMode === phd.id ? (
                                                        <div className="space-y-2">
                                                            <textarea
                                                                value={pasteText}
                                                                onChange={(e) => setPasteText(e.target.value)}
                                                                rows={6}
                                                                className="w-full p-2.5 text-sm border border-slate-300 rounded-md"
                                                                placeholder="Paste the full PhD project description here..."
                                                            />
                                                            <div className="flex gap-2">
                                                                <Button
                                                                    size="sm"
                                                                    onClick={async () => {
                                                                        await onSaveDescription(phd.id, pasteText);
                                                                        setPasteMode(null);
                                                                        setPasteText('');
                                                                    }}
                                                                >
                                                                    <Save className="h-3.5 w-3.5 mr-1" /> Save
                                                                </Button>
                                                                <Button size="sm" variant="ghost" onClick={() => setPasteMode(null)}>
                                                                    Cancel
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div>
                                                            <p className="text-sm text-slate-600 whitespace-pre-wrap max-h-56 overflow-y-auto bg-white p-3 rounded border border-slate-200">
                                                                {phd.description || 'No description fetched yet.'}
                                                            </p>
                                                            <div className="flex gap-2 mt-2">
                                                                {phd.sourceUrl && phd.sourceUrl !== '#' && (
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        disabled={fetchingDescriptionId === phd.id}
                                                                        onClick={() => onFetchDescription(phd.id)}
                                                                    >
                                                                        {fetchingDescriptionId === phd.id ? (
                                                                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                                                        ) : (
                                                                            <Sparkles className="h-3.5 w-3.5 mr-1" />
                                                                        )}
                                                                        Fetch from URL
                                                                    </Button>
                                                                )}
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => {
                                                                        setPasteText(phd.description || '');
                                                                        setPasteMode(phd.id);
                                                                    }}
                                                                >
                                                                    <ClipboardPaste className="h-3.5 w-3.5 mr-1" />
                                                                    {phd.description ? 'Edit' : 'Paste'} Description
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                <div>
                                                    <h4 className="font-semibold text-slate-900 mb-2 flex items-center gap-2 text-sm">
                                                        <StickyNote className="h-4 w-4 text-amber-600" />
                                                        Application Notes &amp; PI Outreach Log
                                                    </h4>
                                                    <textarea
                                                        value={draftNote}
                                                        onChange={(e) => setNotesDraft(prev => ({ ...prev, [phd.id]: e.target.value }))}
                                                        rows={6}
                                                        className="w-full p-2.5 text-sm border border-slate-300 rounded-md bg-white"
                                                        placeholder="Track supervisor replies, reading list, required transcripts, recommendation letters, interview prep..."
                                                    />
                                                    <Button
                                                        size="sm"
                                                        className="mt-2"
                                                        onClick={() => onSaveNotes(phd.id, draftNote)}
                                                    >
                                                        <Save className="h-3.5 w-3.5 mr-1" /> Save Notes
                                                    </Button>
                                                </div>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
