import { describe, expect, it } from 'vitest';
import { getDeploymentPhase } from '@/utils/deployment';

describe('getDeploymentPhase', () => {
  it('keeps Phase 1 when no steps are complete or only step 1 is complete', () => {
    expect(getDeploymentPhase({})).toBe('Phase 1: Prerequisites');
    expect(getDeploymentPhase({ 1: true })).toBe('Phase 1: Prerequisites');
  });

  it('maps the highest completed step to the phase with the same number', () => {
    expect(getDeploymentPhase({ 1: true, 4: true, 6: true })).toBe('Phase 6: Peering Active');
    expect(getDeploymentPhase({ 10: true })).toBe('Phase 10: Cleanup');
  });
});
