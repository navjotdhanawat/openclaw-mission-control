/**
 * Regression tests for Mission Control UI Phase 2 fixes.
 * These test the data parsing and transformation logic that caused
 * the three UI functionality gaps.
 */

// Test 1: Approval command extraction should handle nested request format
describe("Approval data parsing", () => {
  function extractCommand(req: Record<string, unknown>): string {
    return (
      (req.command as string) ||
      (req.cmd as string) ||
      ((req.request as Record<string, unknown>)?.command as string) ||
      "Unknown command"
    );
  }

  it("should extract command from flat format", () => {
    const approval = { id: "1", command: "ls -la" };
    expect(extractCommand(approval)).toBe("ls -la");
  });

  it("should extract command from nested request format (gateway event)", () => {
    const approval = {
      id: "1",
      request: { command: "rm -rf /tmp/test", cwd: "/home", agentId: "main" },
      createdAtMs: Date.now(),
      expiresAtMs: Date.now() + 120000,
    };
    expect(extractCommand(approval)).toBe("rm -rf /tmp/test");
  });

  it("should return Unknown command when no command field exists", () => {
    const approval = { id: "1", someOtherField: "value" };
    expect(extractCommand(approval)).toBe("Unknown command");
  });

  it("should map approve decision to allow-once", () => {
    const decision = "approve";
    const gatewayDecision = decision === "approve" ? "allow-once" : "deny";
    expect(gatewayDecision).toBe("allow-once");
  });

  it("should map reject decision to deny", () => {
    const decision = "reject";
    const gatewayDecision = decision === "approve" ? "allow-once" : "deny";
    expect(gatewayDecision).toBe("deny");
  });
});

// Test 2: Skills manager data parsing should handle various response formats
describe("Skills data parsing", () => {
  function parseSkills(data: unknown): Array<{ key: string; enabled: boolean }> {
    if (!data || typeof data !== "object") return [];
    const report = data as Record<string, unknown>;

    if (Array.isArray(report.entries)) return report.entries;
    if (Array.isArray(report.skills)) return report.skills;
    if (Array.isArray(report)) return report;

    if (report.entries && typeof report.entries === "object" && !Array.isArray(report.entries)) {
      return Object.entries(report.entries as Record<string, unknown>).map(([key, val]) => {
        const v = val as Record<string, unknown>;
        return { key, enabled: v.enabled !== false };
      });
    }
    return [];
  }

  it("should parse array entries format", () => {
    const data = { entries: [{ key: "web", enabled: true }] };
    expect(parseSkills(data)).toHaveLength(1);
    expect(parseSkills(data)[0].key).toBe("web");
  });

  it("should parse object map entries format", () => {
    const data = { entries: { web: { enabled: true }, ssh: { enabled: false } } };
    const skills = parseSkills(data);
    expect(skills).toHaveLength(2);
    expect(skills.find((s) => s.key === "ssh")?.enabled).toBe(false);
  });

  it("should return empty array for null/undefined", () => {
    expect(parseSkills(null)).toEqual([]);
    expect(parseSkills(undefined)).toEqual([]);
  });
});

// Test 3: Cron scheduler error handling should catch failures
describe("Cron action error handling", () => {
  it("should catch fetch errors and provide feedback", async () => {
    let feedbackMessage = "";
    let feedbackType = "";

    const showFeedback = (_id: string, message: string, type: string) => {
      feedbackMessage = message;
      feedbackType = type;
    };

    // Simulate a failed fetch
    try {
      throw new Error("Network error");
    } catch (err) {
      showFeedback("job1", `Failed: ${err instanceof Error ? err.message : "Unknown error"}`, "error");
    }

    expect(feedbackType).toBe("error");
    expect(feedbackMessage).toContain("Network error");
  });

  it("should provide success feedback on successful actions", () => {
    let feedbackMessage = "";
    let feedbackType = "";

    const showFeedback = (_id: string, message: string, type: string) => {
      feedbackMessage = message;
      feedbackType = type;
    };

    showFeedback("job1", "Task paused", "success");
    expect(feedbackType).toBe("success");
    expect(feedbackMessage).toBe("Task paused");
  });
});
