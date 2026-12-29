import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/services/storage';

export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const phd = await storageService.getPhdById(id);
        if (!phd) {
            return NextResponse.json({ success: false, error: 'PhD position not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true, data: phd });
    } catch (error) {
        console.error('[API /phd/[id]] GET error:', error);
        return NextResponse.json({ success: false, error: 'Failed to fetch PhD position' }, { status: 500 });
    }
}

export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const body = await request.json();
        const updated = await storageService.updatePhd(id, body);
        if (!updated) {
            return NextResponse.json({ success: false, error: 'PhD position not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true, data: updated });
    } catch (error) {
        console.error('[API /phd/[id]] PATCH error:', error);
        return NextResponse.json({ success: false, error: 'Failed to update PhD position' }, { status: 500 });
    }
}

export async function DELETE(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const deleted = await storageService.deletePhd(id);
        if (!deleted) {
            return NextResponse.json({ success: false, error: 'PhD position not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true, message: 'PhD position deleted' });
    } catch (error) {
        console.error('[API /phd/[id]] DELETE error:', error);
        return NextResponse.json({ success: false, error: 'Failed to delete PhD position' }, { status: 500 });
    }
}
