import { describe, expect, test } from "bun:test";
import type { BackfillInfo, Job } from "../../data/types";
import { retryable } from "./jobFormat";

const job = (over: Partial<Job> = {}): Job => ({
  id: "j1",
  type: "script",
  status: "failed",
  input: {},
  progress: {},
  result: null,
  error: "boom",
  createdBy: "",
  attempt: 1,
  createdAt: "2026-12-01T00:00:00Z",
  startedAt: null,
  completedAt: null,
  ...over,
});

describe("retrying a job", () => {
  test("only a failed job that isn't a backfill or a hand-off", () => {
    expect(retryable(job())).toBe(true);
    expect(retryable(job({ status: "completed" }))).toBe(false);
    expect(retryable(job({ status: "cancelled" }))).toBe(false);
    expect(retryable(job({ backfill: {} as BackfillInfo }))).toBe(false);
    expect(retryable(job({ type: "happyview.handoff-space-did" }))).toBe(false);
  });
});
