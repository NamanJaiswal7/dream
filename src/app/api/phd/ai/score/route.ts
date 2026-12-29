import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';
import { scorePhdMatch } from '@/services/ai/phd-ai';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { phdId, userId = 'default-user' } = body;

        if (!phdId) {
            return NextResponse.json({ success: false, error: 'phdId is required' }, { status: 400 });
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

        const result = await scorePhdMatch(profile, phd);

        const existing = await storageService.getUserPhdByPhdId(userId, phdId);
        if (existing) {
            await storageService.updateUserPhd(existing.id, {
                matchScore: result.score,
                matchReasoning: result.reasoning,
                strengths: result.strengths,
                gaps: result.gaps,
            });
        } else {
            await storageService.createUserPhd({
                userId,
                phdId,
                matchScore: result.score,
                matchReasoning: result.reasoning,
                strengths: result.strengths,
                gaps: result.gaps,
                applicationStatus: 'not_applied',
                favorite: false,
                hidden: false,
                documents: {},
            });
        }

        return NextResponse.json({ success: true, data: result });
    } catch (error) {
        console.error('[API /phd/ai/score] error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to score PhD fit. Ensure Ollama is running.' },
            { status: 500 }
        );
    }
}
