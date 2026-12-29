'use client';

import { useState, useEffect } from 'react';
import { Header } from '@/components/layout/header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Save, Clock, Info, Loader2, CheckCircle2, Database } from 'lucide-react';

interface SettingsMeta {
    storageBackend: 'firebase' | 'local';
    ollamaReady: boolean;
    ollamaModel: string;
    adapters: Array<{ name: string; available: boolean }>;
}

export default function SettingsPage() {
    const [cronSchedule, setCronSchedule] = useState('0 6 * * *');
    const [defaultTitles, setDefaultTitles] = useState('');
    const [defaultLocations, setDefaultLocations] = useState('');
    const [defaultPhdTopics, setDefaultPhdTopics] = useState('');
    const [meta, setMeta] = useState<SettingsMeta | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [savedMsg, setSavedMsg] = useState('');

    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetch('/api/settings');
                const json = await res.json();
                if (json.success && json.data) {
                    setDefaultTitles((json.data.defaultTitles || []).join(', '));
                    setDefaultLocations((json.data.defaultLocations || []).join(', '));
                    setDefaultPhdTopics((json.data.defaultPhdTopics || []).join(', '));
                    setCronSchedule(json.data.cronSchedule || '0 6 * * *');
                }
                if (json.meta) {
                    setMeta(json.meta);
                }
            } catch (error) {
                console.error('Error loading settings:', error);
            } finally {
                setIsLoading(false);
            }
        };
        load();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        setSavedMsg('');
        try {
            const res = await fetch('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    defaultTitles,
                    defaultLocations,
                    defaultPhdTopics,
                    cronSchedule,
                }),
            });
            const json = await res.json();
            if (json.success) {
                setSavedMsg('Settings saved!');
                setTimeout(() => setSavedMsg(''), 3000);
            } else {
                alert(json.error || 'Failed to save settings');
            }
        } catch (error) {
            console.error('Error saving settings:', error);
            alert('Failed to save settings');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
            </div>
        );
    }

    return (
        <div className="min-h-screen pb-12">
            <Header
                title="Settings"
                subtitle="Configure global search defaults and inspect system status"
                actions={
                    <div className="flex items-center gap-3">
                        {savedMsg && (
                            <span className="flex items-center gap-1 text-sm text-green-600">
                                <CheckCircle2 className="h-4 w-4" /> {savedMsg}
                            </span>
                        )}
                        <Button onClick={handleSave} disabled={isSaving}>
                            {isSaving ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4 mr-2" />
                            )}
                            {isSaving ? 'Saving...' : 'Save Settings'}
                        </Button>
                    </div>
                }
            />

            <div className="p-6 space-y-6 max-w-2xl">
                {/* Search Defaults */}
                <Card>
                    <CardHeader>
                        <CardTitle>Search Defaults</CardTitle>
                        <CardDescription>
                            Fallback search criteria when your profile preferences are empty. Profile preferences always take priority.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Default Job Titles
                            </label>
                            <Input
                                value={defaultTitles}
                                onChange={(e) => setDefaultTitles(e.target.value)}
                                placeholder="e.g., Software Engineer, Data Scientist, Product Manager"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Default Locations (Global)
                            </label>
                            <Input
                                value={defaultLocations}
                                onChange={(e) => setDefaultLocations(e.target.value)}
                                placeholder="e.g., Remote, Germany, United Kingdom, Canada"
                            />
                            <p className="text-xs text-slate-500 mt-1">
                                Leave empty or add any countries/cities worldwide.
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Default PhD Research Topics
                            </label>
                            <Input
                                value={defaultPhdTopics}
                                onChange={(e) => setDefaultPhdTopics(e.target.value)}
                                placeholder="e.g., Machine Learning, Robotics, Computational Biology"
                            />
                            <p className="text-xs text-slate-500 mt-1">
                                Used when fetching Industrial PhD and University PhD positions if your profile has no research interests yet.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                {/* Cron Schedule */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Clock className="h-5 w-5" />
                            Automation Schedule
                        </CardTitle>
                        <CardDescription>
                            Cron expression reference for automated job fetching (Vercel cron uses <code className="bg-slate-100 px-1 rounded">vercel.json</code>)
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Cron Expression
                            </label>
                            <Input
                                value={cronSchedule}
                                onChange={(e) => setCronSchedule(e.target.value)}
                                placeholder="0 6 * * *"
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* System Status */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Database className="h-5 w-5" />
                            Runtime Status
                        </CardTitle>
                        <CardDescription>
                            Detected storage backend and AI service
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                        <div className="flex items-center justify-between py-2 border-b border-slate-100">
                            <span className="font-medium">Storage Backend</span>
                            <Badge variant="success">
                                {meta?.storageBackend === 'firebase' ? 'Firebase Firestore' : 'Local JSON (data/db.json)'}
                            </Badge>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-100">
                            <span className="font-medium">Ollama AI ({meta?.ollamaModel || 'mistral'})</span>
                            <Badge variant={meta?.ollamaReady ? 'success' : 'warning'}>
                                {meta?.ollamaReady ? 'Connected' : 'Not Running'}
                            </Badge>
                        </div>
                    </CardContent>
                </Card>

                {/* Job Sources */}
                <Card>
                    <CardHeader>
                        <CardTitle>Job Portal Adapters</CardTitle>
                        <CardDescription>
                            Live availability of configured job scrapers
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2 text-sm">
                            {(meta?.adapters || []).map((adapter) => (
                                <div
                                    key={adapter.name}
                                    className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"
                                >
                                    <span className="font-medium capitalize text-slate-900">{adapter.name}</span>
                                    <Badge variant={adapter.available ? 'success' : 'secondary'}>
                                        {adapter.available ? 'Active' : 'Needs API Key'}
                                    </Badge>
                                </div>
                            ))}
                        </div>
                        <div className="mt-4 p-4 bg-blue-50 rounded-lg flex items-start gap-2">
                            <Info className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
                            <p className="text-sm text-blue-800">
                                PhD discovery additionally searches <strong>EURAXESS</strong>, <strong>jobs.ac.uk</strong>,{' '}
                                <strong>AcademicPositions</strong>, <strong>FindAPhD</strong>, plus LinkedIn, Arbeitnow, and Remotive for doctoral roles.
                                See <code className="bg-blue-100 px-1 rounded">ENV_SETUP.md</code> for optional keys.
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
