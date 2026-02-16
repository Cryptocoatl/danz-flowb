import { NextRequest, NextResponse } from 'next/server';
import { redeemReward } from '@/server/rewards';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, rewardId } = body;

    if (!userId || !rewardId) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields' },
        { status: 400 }
      );
    }

    const result = await redeemReward(userId, rewardId);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Redeem reward API error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal server error' },
      { status: 500 }
    );
  }
}
