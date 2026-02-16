import { NextRequest, NextResponse } from 'next/server';
import { joinTriad } from '@/server/triads';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { triadId, userId } = body;

    if (!triadId || !userId) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      );
    }

    const result = await joinTriad(triadId, userId);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Join triad API error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
