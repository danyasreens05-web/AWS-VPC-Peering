import { describe, expect, it } from 'vitest';
import { createSampleTerraformStateJson, parseInfrastructureJson } from '@/services/stateParser';
import { evaluatePingOutput } from '@/services/testEvaluation';
import { getSecuritySummary, parsePingOutput, validateInventory } from '@/utils/validate';

describe('validateInventory', () => {
  it('passes all 12 checks for the sample Terraform state', () => {
    const inventory = parseInfrastructureJson(createSampleTerraformStateJson());
    const summary = getSecuritySummary(validateInventory(inventory));

    expect(summary).toEqual({ pass: 12, fail: 0, unknown: 0 });
  });

  it('fails the private route check when the b-private return route is absent', () => {
    const inventory = parseInfrastructureJson(createSampleTerraformStateJson());
    const broken = {
      ...inventory,
      routeTables: inventory.routeTables.map((table) => table.name === 'ewb-rt-b-private'
        ? { ...table, routes: table.routes.filter((route) => route.destination !== '10.10.0.0/16') }
        : table),
    };

    expect(validateInventory(broken).find((check) => check.id === 'private-peer-routes')?.result).toBe('fail');
  });

  it('fails the bastion SSH check when a public SSH rule is added', () => {
    const inventory = parseInfrastructureJson(createSampleTerraformStateJson());
    const broken = {
      ...inventory,
      securityGroups: inventory.securityGroups.map((group) => group.name === 'ewb-sg-bastion'
        ? { ...group, rules: [...group.rules, { direction: 'inbound' as const, protocol: 'tcp', fromPort: 22, toPort: 22, source: '0.0.0.0/0', description: 'Open SSH' }] }
        : group),
    };

    expect(validateInventory(broken).find((check) => check.id === 'bastion-ssh-admin-cidr')?.result).toBe('fail');
  });

  it('keeps checks unknown when terraform outputs omit the evidence they need', () => {
    const inventory = parseInfrastructureJson(JSON.stringify({
      outputs: {
        vpc_a_id: { value: 'vpc-00000000000000001' },
        vpc_b_id: { value: 'vpc-00000000000000002' },
        peering_enabled: { value: true },
        peering_id: { value: 'pcx-00000000000000001' },
      },
    }));

    expect(getSecuritySummary(validateInventory(inventory))).toEqual({ pass: 0, fail: 0, unknown: 12 });
  });
});

describe('ping output evaluation', () => {
  it('parses Linux and macOS output, including decimal loss percentages', () => {
    expect(parsePingOutput('4 packets transmitted, 4 received, 0% packet loss')).toEqual({
      transmitted: 4, received: 4, loss: 0,
    });
    expect(parsePingOutput('4 packets transmitted, 0 packets received, 100.0% packet loss')).toEqual({
      transmitted: 4, received: 0, loss: 100,
    });
  });

  it('passes a 100% loss baseline but fails it as a connectivity test', () => {
    const output = '4 packets transmitted, 0 packets received, 100% packet loss';

    expect(evaluatePingOutput(output, 'baseline-isolation').result).toBe('pass');
    expect(evaluatePingOutput(output, 'connectivity').result).toBe('fail');
  });

  it('does not pass the baseline when packets reached the target', () => {
    expect(evaluatePingOutput('4 packets transmitted, 4 received, 0% packet loss', 'baseline-isolation').result).toBe('fail');
  });
});
