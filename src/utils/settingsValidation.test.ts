import { describe, expect, it } from 'vitest';
import type { DashboardSettings } from '@/types/inventory';
import { validateDashboardSettings } from '@/utils/settingsValidation';

const settings: DashboardSettings = {
  region: 'ap-south-1',
  profile: 'default',
  terraformPath: 'infrastructure/terraform',
  adminCidr: '',
  mode: 'demo',
};

describe('validateDashboardSettings', () => {
  it('accepts a valid AWS region and optional admin CIDR', () => {
    expect(validateDashboardSettings(settings)).toBeNull();
    expect(validateDashboardSettings({ ...settings, adminCidr: '203.0.113.8/32' })).toBeNull();
  });

  it('rejects malformed regions and non-host admin CIDRs', () => {
    expect(validateDashboardSettings({ ...settings, region: 'Mumbai' })).toContain('AWS region');
    expect(validateDashboardSettings({ ...settings, adminCidr: '0.0.0.0/0' })).toContain('/32');
    expect(validateDashboardSettings({ ...settings, adminCidr: '300.1.1.1/32' })).toContain('/32');
  });
});
