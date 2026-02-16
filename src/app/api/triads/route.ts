import { NextRequest, NextResponse } from 'next/server';
import { createTriad, getOpenTriads } from '@/server/triads';

export async function GET() {
  try {
    const triads = await getOpenTriads();
    return NextResponse.json({ success: true, triads });
  } catch (error) {
    console.error('Get triads API error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, creatorId, missionId } = body;

    if (!name || !creatorId) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      );
    }

    const result = await createTriad({ name, creatorId, missionId });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Create triad API error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
