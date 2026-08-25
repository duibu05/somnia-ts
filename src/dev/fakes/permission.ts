import type { Decision, PermissionGate } from '../../types.js';

/** Test/development-only PermissionGate with a deterministic decision plan. */
export class FakePermissionGate implements PermissionGate {
  plan: Decision[] = [];
  history: Array<{ toolName: string; args: unknown; decision: Decision }> = [];

  async ask(toolName: string, args: unknown): Promise<Decision> {
    const decision = this.plan.shift() ?? { kind: 'deny', reason: 'no preset' };
    this.history.push({ toolName, args, decision });
    return decision;
  }
}
