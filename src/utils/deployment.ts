const PHASE_LABELS = [
  'Phase 1: Prerequisites',
  'Phase 2: AWS Configured',
  'Phase 3: Terraform Initialized',
  'Phase 4: Base Infrastructure',
  'Phase 5: Baseline Tested',
  'Phase 6: Peering Active',
  'Phase 7: Routes Validated',
  'Phase 8: Connectivity Tested',
  'Phase 9: Evidence Captured',
  'Phase 10: Cleanup',
];

export function getDeploymentPhase(completedSteps: Record<number, boolean>): string {
  const highestCompletedStep = Math.max(
    0,
    ...Object.entries(completedSteps)
      .filter(([, completed]) => completed)
      .map(([id]) => Number(id)),
  );
  const phaseIndex = Math.min(Math.max(highestCompletedStep - 1, 0), PHASE_LABELS.length - 1);
  return PHASE_LABELS[phaseIndex];
}
