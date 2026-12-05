import { describe, expect, it } from 'vitest';
import { createSampleTerraformStateJson, parseInfrastructureJson } from '@/services/stateParser';

describe('parseInfrastructureJson', () => {
  it('parses the complete sample Terraform state with the expected resource IDs', () => {
    const inventory = parseInfrastructureJson(createSampleTerraformStateJson());

    expect(inventory.vpcs.map(({ id }) => id)).toEqual([
      'vpc-0a1b2c3d4e5f00001',
      'vpc-0a1b2c3d4e5f00002',
    ]);
    expect(inventory.instances.map(({ id }) => id)).toEqual([
      'i-01111111111111111',
      'i-02222222222222222',
      'i-03333333333333333',
    ]);
    expect(inventory.peering?.id).toBe('pcx-09999999999999999');
    expect(inventory.peering?.statusCode).toBe('active');
    expect(inventory.routeTables).toHaveLength(3);
    expect(inventory.routeTables.every((table) => table.associatedSubnetIds.length === 1)).toBe(true);
  });

  it('does not invent values terraform output JSON did not supply', () => {
    const inventory = parseInfrastructureJson(JSON.stringify({
      outputs: {
        vpc_a_id: { value: 'vpc-00000000000000001' },
        peering_enabled: { value: true },
        peering_id: { value: 'pcx-00000000000000001' },
      },
    }));

    expect(inventory.vpcs).toHaveLength(1);
    expect(inventory.source).toBe('terraform-output');
    expect(inventory.vpcs[0].cidr).toBe('');
    expect(inventory.vpcs[0].state).toBe('unknown');
    expect(inventory.peering?.statusCode).toBe('unknown');
    expect(inventory.routeTables).toHaveLength(0);
    expect(inventory.securityGroups).toHaveLength(0);
    expect(inventory.instances).toHaveLength(0);
  });

  it('keeps unspecified instance fields unknown when only an instance ID is exported', () => {
    const inventory = parseInfrastructureJson(JSON.stringify({
      outputs: { bastion_instance_id: { value: 'i-00000000000000001' } },
    }));

    expect(inventory.instances[0]).toMatchObject({
      state: 'unknown',
      privateIp: '',
      publicIp: undefined,
      instanceType: '',
    });
  });
});
