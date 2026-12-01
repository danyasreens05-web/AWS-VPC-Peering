import { ArchitectureDiagram } from '@/components/ArchitectureDiagram';

export function ArchitecturePage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Network Architecture</h1>
        <p className="mt-1 text-sm text-slate-500">Interactive diagram of the VPC peering topology. Toggle between Phase 1 (base) and Phase 2 (peered) views.</p>
      </div>
      <ArchitectureDiagram />
    </div>
  );
}
