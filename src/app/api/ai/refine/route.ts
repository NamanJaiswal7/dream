import { NextRequest, NextResponse } from 'next/server';
import { generateWithOllama } from '@/services/ai';

/**
 * POST /api/ai/refine
 * Proxy text generation/refinement requests to the configured Ollama instance
 * so browsers never call localhost:11434 directly (works in Docker and remote setups).
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { prompt, numPredict = 2048 } = body as {
            prompt?: string;
            numPredict?: number;
        };

        if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
            return NextResponse.json(
                { success: false, error: 'prompt is required' },
                { status: 400 }
            );
        }

        const safeNumPredict = Math.min(Math.max(Number(numPredict) || 2048, 64), 4096);
        const responseText = await generateWithOllama(prompt, safeNumPredict);

        return NextResponse.json({
            success: true,
            response: responseText,
        });
    } catch (error) {
        console.error('[API /ai/refine] Error:', error);
        return NextResponse.json(
            {
                success: false,
                error: 'Failed to generate content. Ensure Ollama is running and the configured model is pulled.',
            },
            { status: 500 }
        );
    }
}
