import { NextRequest, NextResponse } from 'next/server';
import { fetchPhdsFromAllSources } from '@/services/phd-scraper';
import { storageService } from '@/services/storage';
import { PhdSearchParams, PhdType } from '@/types';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}));
        const userId = body.userId || 'default-user';

        const [profile, settings] = await Promise.all([
            storageService.getProfile(userId),
            storageService.getSettings(userId),
        ]);

        const derivedTopics =
            (Array.isArray(body.topics) && body.topics.length > 0 ? body.topics : null) ||
            (profile?.researchInterests?.length ? profile.researchInterests : null) ||
            (settings?.defaultPhdTopics?.length ? settings.defaultPhdTopics : null) ||
            (profile?.preferences?.roles?.length ? profile.preferences.roles : null) ||
            ['Computer Science', 'Artificial Intelligence'];

        const derivedLocations =
            (Array.isArray(body.locations) && body.locations.length > 0 ? body.locations : null) ||
            (profile?.preferences?.locations?.length ? profile.preferences.locations : null) ||
            (settings?.defaultLocations?.length ? settings.defaultLocations : null) ||
            [];

        const phdTypes = Array.isArray(body.phdTypes)
            ? body.phdTypes.filter((t: string): t is PhdType => t === 'industrial_phd' || t === 'academic_phd')
            : undefined;

        const params: PhdSearchParams = {
            topics: derivedTopics,
            locations: derivedLocations,
            phdTypes,
            maxResults: typeof body.maxResults === 'number' ? body.maxResults : 50,
        };

        const result = await fetchPhdsFromAllSources(params);

        return NextResponse.json({
            success: true,
            data: result,
            message: `Fetched ${result.totalFetched} PhD listings, ${result.newPhds} new`,
        });
    } catch (error) {
        console.error('[API /phd/fetch] error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to fetch PhD positions' },
            { status: 500 }
        );
    }
}
