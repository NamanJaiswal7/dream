import { NextRequest, NextResponse } from 'next/server';
import { fetchJobsFromAllSources, getDefaultSearchParams } from '@/services/scraper';
import { storageService } from '@/services/storage';
import { JobSearchParams } from '@/types';

/**
 * POST /api/jobs/fetch
 * Trigger manual job fetching
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}));

        // Pull defaults from saved settings -> user profile -> env/global defaults
        const userId = body.userId || 'default-user';
        const [profile, settings] = await Promise.all([
            storageService.getProfile(userId),
            storageService.getSettings(userId),
        ]);
        const defaultParams = getDefaultSearchParams();
        const profileTitles = profile?.preferences?.roles?.length ? profile.preferences.roles : undefined;
        const profileLocations = profile?.preferences?.locations?.length ? profile.preferences.locations : undefined;
        const settingsTitles = settings?.defaultTitles?.length ? settings.defaultTitles : undefined;
        const settingsLocations = settings?.defaultLocations?.length ? settings.defaultLocations : undefined;

        const params: JobSearchParams = {
            titles: body.titles?.length ? body.titles : (profileTitles || settingsTitles || defaultParams.titles),
            locations: body.locations?.length ? body.locations : (profileLocations || settingsLocations || defaultParams.locations),
            remoteOnly: body.remoteOnly ?? profile?.preferences?.remoteOnly ?? defaultParams.remoteOnly,
            datePosted: body.datePosted || defaultParams.datePosted,
            maxResults: body.maxResults ?? defaultParams.maxResults,
        };

        console.log('Starting job fetch with params:', params);

        const result = await fetchJobsFromAllSources(params);

        return NextResponse.json({
            success: true,
            data: result,
            message: `Fetched ${result.totalFetched} jobs, ${result.newJobs} new`,
        });
    } catch (error) {
        console.error('Error fetching jobs:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to fetch jobs' },
            { status: 500 }
        );
    }
}
