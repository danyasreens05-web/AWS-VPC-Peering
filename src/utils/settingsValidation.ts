import type { DashboardSettings } from '@/types/inventory';

export function validateDashboardSettings(settings: DashboardSettings): string | null {
  const region = settings.region.trim();
  if (!/^[a-z]{2}(?:-gov)?-[a-z]+-\d$/.test(region)) {
    return 'Enter a valid AWS region name, such as ap-south-1.';
  }

  const adminCidr = settings.adminCidr.trim();
  if (adminCidr) {
    const [address, mask, ...extra] = adminCidr.split('/');
    const octets = address?.split('.') || [];
    const validAddress = octets.length === 4
      && octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) >= 0 && Number(octet) <= 255);
    if (!validAddress || mask !== '32' || extra.length > 0) {
      return 'Admin SSH CIDR must be a valid IPv4 host CIDR ending in /32.';
    }
  }

  return null;
}
