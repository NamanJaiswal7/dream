import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { JobFilters, VisaSponsorshipStatus } from '@/types';

/**
 * GET /api/jobs
 * Fetch jobs with optional filters
 */
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);

        const visaParam = searchParams.get('visaSponsorship') as VisaSponsorshipStatus | null;

        const parsedPage = parseInt(searchParams.get('page') || '1', 10);
        const parsedLimit = parseInt(searchParams.get('limit') || '20', 10);

        const filters: JobFilters = {
            search: searchParams.get('search') || undefined,
            location: searchParams.get('location') || undefined,
            remote: searchParams.get('remote') === 'true' ? true :
                searchParams.get('remote') === 'false' ? false : undefined,
            source: searchParams.get('source') || undefined,
            visaSponsorship: visaParam && ['yes', 'no', 'unknown'].includes(visaParam) ? visaParam : undefined,
            sortBy: (searchParams.get('sortBy') as JobFilters['sortBy']) || 'date',
            sortOrder: (searchParams.get('sortOrder') as JobFilters['sortOrder']) || 'desc',
            page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
            limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 2000) : 20,
        };

        const result = await storageService.getJobs(filters);

        return NextResponse.json({
            success: true,
            ...result,
        });
    } catch (error) {
        console.error('Error fetching jobs:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to fetch jobs' },
            { status: 500 }
        );
    }
}
