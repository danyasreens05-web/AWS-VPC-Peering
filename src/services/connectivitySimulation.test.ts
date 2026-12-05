import { describe, expect, it } from 'vitest';
import { createSampleTerraformStateJson, parseInfrastructureJson } from '@/services/stateParser';
import { hasSshSuccessEvidence, simulateConnectivity } from '@/services/connectivitySimulation';

describe('connectivity simulations', () => {
  it('does not present missing inventory as a baseline or connectivity pass', () => {
    expect(simulateConnectivity(null, 'baseline').outcome).toBe('unknown');
    expect(simulateConnectivity(null, 'peering').outcome).toBe('unknown');
  });

  it('does not claim a before-peering baseline from a state that already has peering', () => {
    const activeInventory = parseInfrastructureJson(createSampleTerraformStateJson());
    const result = simulateConnectivity(activeInventory, 'baseline');

    expect(result.outcome).toBe('fail');
    expect(result.output).toContain('SIMULATION ONLY');
    expect(result.output).toContain('cannot be established');
  });

  it('models successful post-peering connectivity only when current checks pass', () => {
    const inventory = parseInfrastructureJson(createSampleTerraformStateJson());
    const result = simulateConnectivity(inventory, 'peering');

    expect(result.outcome).toBe('pass');
    expect(result.loss).toBe(0);
    expect(result.output).toContain('SIMULATION ONLY');
    expect(result.reverseOutput).toContain('SIMULATION ONLY');
  });

  it('models a failed post-peering run when a simulated return-route fault exists', () => {
    const inventory = parseInfrastructureJson(createSampleTerraformStateJson());
    const misconfigured = {
      ...inventory,
      routeTables: inventory.routeTables.map((table) => table.name === 'ewb-rt-b-private'
        ? { ...table, routes: table.routes.filter((route) => route.destination !== '10.10.0.0/16') }
        : table),
    };

    expect(simulateConnectivity(misconfigured, 'peering').outcome).toBe('fail');
  });
});

describe('SSH success evidence', () => {
  it('rejects a shell prompt and connection errors', () => {
    expect(hasSshSuccessEvidence('$ ssh ewb-app-b')).toBe(false);
    expect(hasSshSuccessEvidence('Permission denied (publickey).')).toBe(false);
  });

  it('accepts remote-host output from a successful session', () => {
    expect(hasSshSuccessEvidence('ip-10-20-1-10.ap-south-1.compute.internal')).toBe(true);
    expect(hasSshSuccessEvidence('[ec2-user@ip-10-20-1-10 ~]$')).toBe(true);
  });
});
