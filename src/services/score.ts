/**
 * Scoring Logic Service
 * Handles score calculation and validation for the scoring system
 */

import { prisma } from '../lib/prisma';
import { invokeWasmFunction } from './wasm-bridge';
import { AuditAction } from '@prisma/client';

// ============================================
// TYPES
// ============================================

export interface ScoreInput {
  projectId: string;
  scoringLogicId: string;
  data: Record<string, unknown>;
}

export interface ScoreOutput {
  score: number;
  breakdown: Record<string, number>;
  metadata: {
    calculationTime: number;
    wasmUsed: boolean;
    scoringLogicName: string;
  };
}

export interface ScoringLogicConfig {
  weights: Record<string, number>;
  thresholds: {
    min: number;
    max: number;
  };
  wasmFunction?: string;
}

// ============================================
// SCORE CALCULATION
// ============================================

/**
 * Main scoring function that orchestrates the scoring process
 */
export async function calculateScore(
  input: ScoreInput,
  userId: string
): Promise<ScoreOutput> {
  const startTime = Date.now();

  // Fetch the scoring logic configuration
  const scoringLogic = await prisma.scoringLogic.findUnique({
    where: { id: input.scoringLogicId },
    include: { project: true },
  });

  if (!scoringLogic) {
    throw new Error(`ScoringLogic not found: ${input.scoringLogicId}`);
  }

  if (scoringLogic.projectId !== input.projectId) {
    throw new Error('ScoringLogic does not belong to the specified project');
  }

  // Parse the input schema
  const config: ScoringLogicConfig = parseConfig(scoringLogic.inputSchema);

  // Determine if we should use WASM or JavaScript calculation
  let score: number;
  let breakdown: Record<string, number>;
  let wasmUsed = false;

  if (config.wasmFunction && scoringLogic.wasmModule) {
    // Use WASM for calculation
    const wasmResult = await invokeWasmFunction(
      scoringLogic.wasmModule,
      config.wasmFunction,
      input.data
    );
    score = wasmResult.score as number;
    breakdown = wasmResult.breakdown as Record<string, number>;
    wasmUsed = true;
  } else {
    // Fall back to JavaScript calculation
    const result = calculateScoreJS(input.data, config);
    score = result.score;
    breakdown = result.breakdown;
  }

  // Clamp score to thresholds
  score = clampScore(score, config.thresholds.min, config.thresholds.max);

  const calculationTime = Date.now() - startTime;

  // Log the scoring event
  await prisma.auditLog.create({
    data: {
      action: 'SCORE_CALCULATE',
      entityType: 'ScoringLogic',
      entityId: input.scoringLogicId,
      details: JSON.stringify({
        inputData: input.data,
        score,
        calculationTime,
        wasmUsed,
      }),
      userId,
      projectId: input.projectId,
      scoringId: input.scoringLogicId,
    },
  });

  return {
    score,
    breakdown,
    metadata: {
      calculationTime,
      wasmUsed,
      scoringLogicName: scoringLogic.name,
    },
  };
}

/**
 * Pure JavaScript scoring calculation
 */
function calculateScoreJS(
  data: Record<string, unknown>,
  config: ScoringLogicConfig
): { score: number; breakdown: Record<string, number> } {
  const breakdown: Record<string, number> = {};
  let totalWeight = 0;
  let weightedSum = 0;

  for (const [key, weight] of Object.entries(config.weights)) {
    const value = data[key];
    
    if (typeof value === 'number') {
      breakdown[key] = value * weight;
      weightedSum += value * weight;
      totalWeight += weight;
    } else if (typeof value === 'boolean') {
      breakdown[key] = value ? weight : 0;
      weightedSum += value ? weight : 0;
      totalWeight += weight;
    } else if (typeof value === 'string') {
      // String values get a normalized score based on length
      const normalizedValue = Math.min(value.length / 100, 1) * weight;
      breakdown[key] = normalizedValue;
      weightedSum += normalizedValue;
      totalWeight += weight;
    }
  }

  const score = totalWeight > 0 ? (weightedSum / totalWeight) * 100 : 0;

  return { score, breakdown };
}

/**
 * Parse configuration from JSON schema string
 */
function parseConfig(inputSchema: string): ScoringLogicConfig {
  try {
    return JSON.parse(inputSchema) as ScoringLogicConfig;
  } catch {
    // Default configuration if parsing fails
    return {
      weights: {},
      thresholds: { min: 0, max: 100 },
    };
  }
}

/**
 * Clamp score to min/max thresholds
 */
function clampScore(score: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, score));
}

// ============================================
// SCORING LOGIC CRUD OPERATIONS
// ============================================

export async function createScoringLogic(
  projectId: string,
  name: string,
  inputSchema: string,
  outputSchema: string,
  description?: string,
  wasmModule?: string
) {
  return prisma.scoringLogic.create({
    data: {
      name,
      description,
      inputSchema,
      outputSchema,
      wasmModule,
      projectId,
    },
  });
}

export async function getScoringLogicsByProject(projectId: string) {
  return prisma.scoringLogic.findMany({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getScoringLogicById(id: string) {
  return prisma.scoringLogic.findUnique({
    where: { id },
    include: { project: true },
  });
}

export async function updateScoringLogic(
  id: string,
  data: Partial<{
    name: string;
    description: string;
    inputSchema: string;
    outputSchema: string;
    wasmModule: string | null;
  }>
) {
  return prisma.scoringLogic.update({
    where: { id },
    data,
  });
}

export async function deleteScoringLogic(id: string) {
  return prisma.scoringLogic.delete({
    where: { id },
  });
}

// ============================================
// VALIDATION HELPERS
// ============================================

/**
 * Validate input data against the scoring logic's input schema
 */
export function validateScoreInput(
  data: Record<string, unknown>,
  inputSchema: string
): { valid: boolean; errors: string[] } {
  const config = parseConfig(inputSchema);
  const errors: string[] = [];

  // Check for required fields based on weights
  for (const key of Object.keys(config.weights)) {
    if (!(key in data)) {
      errors.push(`Missing required field: ${key}`);
    }
  }

  // Validate types
  for (const [key, value] of Object.entries(data)) {
    if (value !== null && value !== undefined) {
      if (typeof value !== 'number' && typeof value !== 'boolean' && typeof value !== 'string') {
        errors.push(`Field '${key}' must be a number, boolean, or string`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
