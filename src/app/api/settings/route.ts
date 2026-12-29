import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { adapterRegistry } from '@/adapters';
import { isOllamaAvailable } from '@/services/ai';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId') || 'default-user';

        const [saved, profile, ollamaReady] = await Promise.all([
            storageService.getSettings(userId),
            storageService.getProfile(userId),
            isOllamaAvailable(),
        ]);

        const adapters = await Promise.all(
            adapterRegistry.getAll().map(async (adapter) => ({
                name: adapter.name,
                available: await adapter.isAvailable().catch(() => false),
            }))
        );

        return NextResponse.json({
            success: true,
            data: saved || {
                userId,
                defaultTitles: profile?.preferences?.roles || [],
                defaultLocations: profile?.preferences?.locations || [],
                defaultPhdTopics: profile?.researchInterests || [],
                cronSchedule: '0 6 * * *',
                updatedAt: new Date().toISOString(),
            },
            meta: {
                storageBackend: storageService.getBackendName(),
                ollamaReady,
                ollamaModel: process.env.OLLAMA_MODEL || 'mistral',
                adapters,
            },
        });
    } catch (error) {
        console.error('[API /settings] GET error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to load settings' },
            { status: 500 }
        );
    }
}

export async function PUT(request: NextRequest) {
    try {
        const body = await request.json();
        const userId = body.userId || 'default-user';

        const normalizeList = (value: unknown): string[] => {
            if (Array.isArray(value)) {
                return value.map(v => String(v).trim()).filter(Boolean);
            }
            if (typeof value === 'string') {
                return value.split(',').map(v => v.trim()).filter(Boolean);
            }
            return [];
        };

        const saved = await storageService.saveSettings({
            userId,
            defaultTitles: normalizeList(body.defaultTitles),
            defaultLocations: normalizeList(body.defaultLocations),
            defaultPhdTopics: normalizeList(body.defaultPhdTopics),
            cronSchedule: typeof body.cronSchedule === 'string' && body.cronSchedule.trim()
                ? body.cronSchedule.trim()
                : '0 6 * * *',
        });

        return NextResponse.json({
            success: true,
            data: saved,
            message: 'Settings saved successfully',
        });
    } catch (error) {
        console.error('[API /settings] PUT error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to save settings' },
            { status: 500 }
        );
    }
}
