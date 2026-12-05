import { describe, expect, it } from 'vitest';
import { canConfirmManualResult, evaluatePingOutput } from '@/services/testEvaluation';

describe('ping result evaluation', () => {
  it('accepts Linux and macOS ping summaries', () => {
    expect(evaluatePingOutput('4 packets transmitted, 4 received, 0% packet loss', 'connectivity').result).toBe('pass');
    expect(evaluatePingOutput('4 packets transmitted, 4 packets received, 0.0% packet loss', 'connectivity').result).toBe('pass');
  });

  it('fails a connected test with 100% packet loss', () => {
    expect(evaluatePingOutput('4 packets transmitted, 0 received, 100% packet loss', 'connectivity').result).toBe('fail');
  });
});

describe('manual result confirmation', () => {
  it('rejects empty or simulated output', () => {
    expect(canConfirmManualResult('')).toBe(false);
    expect(canConfirmManualResult('SIMULATION ONLY: example output')).toBe(false);
  });

  it('allows non-empty real terminal output for explicit manual confirmation', () => {
    expect(canConfirmManualResult('4 packets transmitted, 4 received, 0% packet loss')).toBe(true);
  });
});
