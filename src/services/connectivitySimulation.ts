import type { Inventory } from '@/types/inventory';
import { getSecuritySummary, validateInventory } from '@/utils/validate';

export type SimulationOutcome = 'pass' | 'fail' | 'unknown';
export type SimulationStage = 'baseline' | 'peering';

export interface ConnectivitySimulation {
  outcome: SimulationOutcome;
  output: string;
  reverseOutput?: string;
  transmitted?: number;
  received?: number;
  loss?: number;
}

const SIMULATION_NOTICE = 'SIMULATION ONLY — no network commands were executed; this is not live evidence.';

function baselineSimulation(inventory: Inventory | null): ConnectivitySimulation {
  if (!inventory) {
    return { outcome: 'unknown', output: `${SIMULATION_NOTICE}\nNo inventory is available to model the baseline topology.` };
  }

  const routeTablesPresent = ['ewb-rt-a-private', 'ewb-rt-b-private'].every((name) =>
    inventory.routeTables.some((table) => table.name === name),
  );
  if (!routeTablesPresent) {
    return { outcome: 'unknown', output: `${SIMULATION_NOTICE}\nThe private route tables were not supplied, so baseline isolation cannot be assessed.` };
  }

  const hasPeeringConfiguration = Boolean(inventory.peering) || inventory.routeTables.some((table) =>
    table.routes.some((route) => route.target.startsWith('pcx-') || route.target === 'ewb-a-b-peer'),
  );
  if (hasPeeringConfiguration) {
    return {
      outcome: 'fail',
      output: `${SIMULATION_NOTICE}\nThe imported inventory already contains peering configuration. A before-peering baseline cannot be established from this state; capture it before enabling peering.`,
    };
  }

  return {
    outcome: 'pass',
    transmitted: 4,
    received: 0,
    loss: 100,
    output: `${SIMULATION_NOTICE}\n$ ping -c 4 10.20.1.10\nSimulated result: 4 packets transmitted, 0 received, 100% packet loss.\nThe imported state has no peering connection or peer route, matching the isolated baseline scenario.`,
  };
}

function peeringSimulation(inventory: Inventory | null, adminCidr: string): ConnectivitySimulation {
  if (!inventory) {
    return { outcome: 'unknown', output: `${SIMULATION_NOTICE}\nNo inventory is available to model peering connectivity.` };
  }

  const checks = validateInventory(inventory, adminCidr);
  const summary = getSecuritySummary(checks);
  if (summary.unknown > 0) {
    const unknownNames = checks.filter((check) => check.result === 'unknown').map((check) => check.name);
    return {
      outcome: 'unknown',
      output: `${SIMULATION_NOTICE}\nConnectivity cannot be modeled because required inventory is missing: ${unknownNames.join('; ')}.`,
    };
  }
  if (summary.fail > 0) {
    const failures = checks.filter((check) => check.result === 'fail').map((check) => check.name);
    return {
      outcome: 'fail',
      output: `${SIMULATION_NOTICE}\nConnectivity is modeled as unavailable because these validation checks fail: ${failures.join('; ')}.`,
    };
  }

  return {
    outcome: 'pass',
    transmitted: 4,
    received: 4,
    loss: 0,
    output: `${SIMULATION_NOTICE}\n$ ping -c 4 10.20.1.10\nSimulated result: 4 packets transmitted, 4 received, 0% packet loss; average RTT 2.4 ms.\nThe imported peering, route, and security checks support the modeled path.`,
    reverseOutput: `${SIMULATION_NOTICE}\n$ ping -c 4 10.10.2.10\nSimulated result: 4 packets transmitted, 4 received, 0% packet loss; average RTT 2.4 ms.\nThe imported return route and security checks support the modeled reverse path.`,
  };
}

export function simulateConnectivity(
  inventory: Inventory | null,
  stage: SimulationStage,
  adminCidr = '',
): ConnectivitySimulation {
  return stage === 'baseline' ? baselineSimulation(inventory) : peeringSimulation(inventory, adminCidr);
}

export function hasSshSuccessEvidence(output: string): boolean {
  if (/permission denied|connection timed out|could not resolve|connection refused|operation timed out/i.test(output)) {
    return false;
  }
  return /\b(?:ec2-user@[\w.-]+|ip-\d{1,3}(?:-\d{1,3}){3}(?:\.[\w.-]+)?|last login:)\b/i.test(output);
}
