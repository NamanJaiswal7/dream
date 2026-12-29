import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { fetchJobDescription } from '@/services/job-description-scraper';
import { extractDeadline, extractFunding } from '@/lib/phd-classifier';

export async function POST(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const phd = await storageService.getPhdById(id);
        if (!phd) {
            return NextResponse.json({ success: false, error: 'PhD position not found' }, { status: 404 });
        }
        if (!phd.sourceUrl || phd.sourceUrl === '#') {
            return NextResponse.json({ success: false, error: 'No source URL available' }, { status: 400 });
        }

        const scraped = await fetchJobDescription(phd.sourceUrl);
        const updated = await storageService.updatePhd(id, {
            description: scraped.description,
            deadline: phd.deadline || extractDeadline(scraped.description),
            funding: phd.funding || extractFunding(scraped.description),
        });

        return NextResponse.json({ success: true, data: updated });
    } catch (error) {
        console.error('[API /phd/[id]/description] error:', error);
        return NextResponse.json(
            { success: false, error: error instanceof Error ? error.message : 'Failed to fetch description' },
            { status: 500 }
        );
    }
}
