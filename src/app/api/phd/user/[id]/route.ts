import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { PhdApplicationStatus, PhdDocumentType } from '@/types';

export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await request.json();
        const userId = body.userId || 'default-user';

        const updates: Record<string, unknown> = {};
        if ('applicationStatus' in body) updates.applicationStatus = body.applicationStatus as PhdApplicationStatus;
        if ('notes' in body) updates.notes = String(body.notes ?? '');
        if ('favorite' in body) updates.favorite = Boolean(body.favorite);
        if ('hidden' in body) updates.hidden = Boolean(body.hidden);

        if (body.applicationStatus === 'applied' && !body.appliedAt) {
            updates.appliedAt = new Date();
        }
        if (body.applicationStatus === 'contacted_pi' && !body.contactedPiAt) {
            updates.contactedPiAt = new Date();
        }

        // Look up by userPhdId or phdId
        let existing = await storageService.getUserPhdById(id);
        if (!existing) {
            existing = await storageService.getUserPhdByPhdId(userId, id);
        }

        if (existing) {
            if (body.documentType && typeof body.documentContent === 'string') {
                updates.documents = {
                    ...(existing.documents || {}),
                    [body.documentType as PhdDocumentType]: body.documentContent,
                };
            }
            const updated = await storageService.updateUserPhd(existing.id, updates);
            return NextResponse.json({ success: true, data: updated });
        }

        const docs: Partial<Record<PhdDocumentType, string>> = {};
        if (body.documentType && typeof body.documentContent === 'string') {
            docs[body.documentType as PhdDocumentType] = body.documentContent;
        }

        const created = await storageService.createUserPhd({
            userId,
            phdId: id,
            matchScore: 0,
            matchReasoning: '',
            strengths: [],
            gaps: [],
            applicationStatus: (updates.applicationStatus as PhdApplicationStatus) || 'not_applied',
            appliedAt: updates.appliedAt as Date | undefined,
            contactedPiAt: updates.contactedPiAt as Date | undefined,
            notes: (updates.notes as string) || '',
            favorite: Boolean(updates.favorite),
            hidden: Boolean(updates.hidden),
            documents: docs,
        });

        return NextResponse.json({ success: true, data: created });
    } catch (error) {
        console.error('[API /phd/user/[id]] PATCH error:', error);
        return NextResponse.json({ success: false, error: 'Failed to update PhD tracker' }, { status: 500 });
    }
}
