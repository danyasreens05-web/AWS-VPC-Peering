import { parsePingOutput } from '@/utils/validate';

export type PingExpectation = 'baseline-isolation' | 'connectivity';

export function evaluatePingOutput(output: string, expectation: PingExpectation) {
  const parsed = parsePingOutput(output);
  if (!parsed) return { result: 'unknown' as const, parsed: null };

  const passed = expectation === 'baseline-isolation'
    ? parsed.loss === 100 && parsed.received === 0
    : parsed.loss === 0 && parsed.received > 0;
  return { result: passed ? 'pass' as const : 'fail' as const, parsed };
}

export function canConfirmManualResult(output: string): boolean {
  return Boolean(output.trim()) && !/SIMULATION ONLY/i.test(output);
}
