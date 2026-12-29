import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { PhdFilters, PhdType } from '@/types';
import { normalizeLocation } from '@/lib/utils';
import { generateJobHash } from '@/lib/server-utils';
import { classifyPhdType } from '@/lib/phd-classifier';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const typeParam = searchParams.get('phdType');
        const parsedPage = parseInt(searchParams.get('page') || '1', 10);
        const parsedLimit = parseInt(searchParams.get('limit') || '50', 10);

        const filters: PhdFilters = {
            search: searchParams.get('search') || undefined,
            phdType: typeParam && ['industrial_phd', 'academic_phd', 'all'].includes(typeParam)
                ? (typeParam as PhdFilters['phdType'])
                : undefined,
            location: searchParams.get('location') || undefined,
            researchArea: searchParams.get('researchArea') || undefined,
            source: searchParams.get('source') || undefined,
            sortBy: (searchParams.get('sortBy') as PhdFilters['sortBy']) || 'date',
            sortOrder: (searchParams.get('sortOrder') as PhdFilters['sortOrder']) || 'desc',
            page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
            limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 2000) : 50,
        };

        const result = await storageService.getPhdPositions(filters);
        return NextResponse.json({ success: true, ...result });
    } catch (error) {
        console.error('[API /phd] GET error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to fetch PhD positions' },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const title = String(body.title || '').trim();
        const institution = String(body.institution || '').trim();
        const description = String(body.description || '').trim();
        const sourceUrl = String(body.sourceUrl || '').trim();

        if (!title || !institution) {
            return NextResponse.json(
                { success: false, error: 'Title and institution/company are required' },
                { status: 400 }
            );
        }

        const phdType: PhdType =
            body.phdType === 'industrial_phd' || body.phdType === 'academic_phd'
                ? body.phdType
                : classifyPhdType(title, institution, description);

        const location = typeof body.location === 'string'
            ? normalizeLocation(body.location || 'Global')
            : (body.location || { type: 'onsite' });

        const hash = generateJobHash(title, institution, description || sourceUrl);
        const created = await storageService.createPhd({
            externalId: `manual-${Date.now()}`,
            title,
            institution,
            partnerCompany: body.partnerCompany ? String(body.partnerCompany).trim() : undefined,
            phdType,
            description,
            location,
            source: 'manual',
            sourceUrl: sourceUrl || '#',
            supervisor: body.supervisor ? String(body.supervisor).trim() : undefined,
            supervisorEmail: body.supervisorEmail ? String(body.supervisorEmail).trim() : undefined,
            researchArea: body.researchArea ? String(body.researchArea).trim() : undefined,
            funding: body.funding ? String(body.funding).trim() : undefined,
            duration: body.duration ? String(body.duration).trim() : undefined,
            deadline: body.deadline ? String(body.deadline).trim() : undefined,
            postedAt: new Date(),
            fetchedAt: new Date(),
            deduplicationHash: hash,
            status: 'active',
        });

        return NextResponse.json({
            success: true,
            data: created,
            message: 'PhD position added',
        });
    } catch (error) {
        console.error('[API /phd] POST error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to create PhD position' },
            { status: 500 }
        );
    }
}
