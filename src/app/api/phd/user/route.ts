import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const userId = searchParams.get('userId') || 'default-user';
        const data = await storageService.getUserPhds(userId);
        return NextResponse.json({ success: true, data });
    } catch (error) {
        console.error('[API /phd/user] GET error:', error);
        return NextResponse.json({ success: false, error: 'Failed to load PhD tracking data' }, { status: 500 });
    }
}
