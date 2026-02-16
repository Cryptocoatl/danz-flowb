import { NextRequest, NextResponse } from 'next/server';
import { processCheckin } from '@/server/checkin';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, missionId, nonce } = body;

    if (!userId || !missionId || !nonce) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      );
    }

    const result = await processCheckin(userId, missionId, nonce);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Check-in API error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
