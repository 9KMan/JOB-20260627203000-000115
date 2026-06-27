/**
 * Scoring Logic API Route
 * POST /api/v1/scoring - Calculate score
 * GET /api/v1/scoring - List scoring logics
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth';
import { 
  calculateScore, 
  createScoringLogic, 
  getScoringLogicsByProject,
  validateScoreInput 
} from '@/services/score';

export const POST = withAuth(async (request: NextRequest) => {
  try {
    const { user } = request;
    const body = await request.json();
    const { projectId, scoringLogicId, data } = body;

    // Validate input
    if (!projectId || !scoringLogicId || !data) {
      return NextResponse.json(
        { error: 'projectId, scoringLogicId, and data are required', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    // Calculate score
    const result = await calculateScore(
      { projectId, scoringLogicId, data },
      user.userId
    );

    return NextResponse.json({
      message: 'Score calculated successfully',
      ...result,
    });
  } catch (error) {
    console.error('Error calculating score:', error);
    
    if (error instanceof Error) {
      if (error.message.includes('not found')) {
        return NextResponse.json(
          { error: error.message, code: 'NOT_FOUND' },
          { status: 404 }
        );
      }
      if (error.message.includes('does not belong')) {
        return NextResponse.json(
          { error: error.message, code: 'VALIDATION_ERROR' },
          { status: 400 }
        );
      }
    }
    
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
});

export const GET = withAuth(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    if (!projectId) {
      return NextResponse.json(
        { error: 'projectId query parameter is required', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const scoringLogics = await getScoringLogicsByProject(projectId);

    return NextResponse.json({
      scoringLogics,
    });
  } catch (error) {
    console.error('Error fetching scoring logics:', error);
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
});
