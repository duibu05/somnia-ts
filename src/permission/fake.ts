import type { Decision, PermissionGate } from '../types.js';

/**
 * Test-only PermissionGate that returns a preset sequence of Decisions.
 * After plan is exhausted, returns deny by default.
 */
export class FakePermissionGate implements PermissionGate {
  plan: Decision[] = [];
  history: Array<{ toolName: string; args: any; decision: Decision }> = [];

  async ask(toolName: string, args: any): Promise<Decision> {
    const decision = this.plan.shift() ?? { kind: 'deny', reason: 'no preset' };
    this.history.push({ toolName, args, decision });
    return decision;
  }
}
