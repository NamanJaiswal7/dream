import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { generatePhdDocument } from '@/services/ai/phd-ai';
import { PhdDocumentType } from '@/types';

const VALID_TYPES: PhdDocumentType[] = ['sop', 'proposal', 'pi_email', 'resume', 'cover_letter'];

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { phdId, docType, userId = 'default-user' } = body as {
            phdId?: string;
            docType?: PhdDocumentType;
            userId?: string;
        };

        if (!phdId || !docType || !VALID_TYPES.includes(docType)) {
            return NextResponse.json(
                { success: false, error: `phdId and valid docType (${VALID_TYPES.join(', ')}) are required` },
                { status: 400 }
            );
        }

        const [profile, phd] = await Promise.all([
            storageService.getProfile(userId),
            storageService.getPhdById(phdId),
        ]);

        if (!profile) {
            return NextResponse.json(
                { success: false, error: 'Profile not found. Upload your CV or create a profile first.' },
                { status: 400 }
            );
        }
        if (!phd) {
            return NextResponse.json({ success: false, error: 'PhD position not found' }, { status: 404 });
        }

        const content = await generatePhdDocument(profile, phd, docType);

        // Save into userPhd record automatically
        const existing = await storageService.getUserPhdByPhdId(userId, phdId);
        if (existing) {
            await storageService.updateUserPhd(existing.id, {
                documents: { ...(existing.documents || {}), [docType]: content },
            });
        } else {
            await storageService.createUserPhd({
                userId,
                phdId,
                matchScore: 0,
                matchReasoning: '',
                strengths: [],
                gaps: [],
                applicationStatus: 'not_applied',
                favorite: false,
                hidden: false,
                documents: { [docType]: content },
            });
        }

        return NextResponse.json({
            success: true,
            data: { content, docType, generatedAt: new Date().toISOString() },
        });
    } catch (error) {
        console.error('[API /phd/ai/generate] error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to generate document. Ensure Ollama is running.' },
            { status: 500 }
        );
    }
}
