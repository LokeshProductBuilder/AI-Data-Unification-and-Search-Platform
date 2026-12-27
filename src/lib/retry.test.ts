import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { withRetry } from "@/lib/retry";

describe("withRetry", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("retries temporary failures until one succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("busy"))
      .mockResolvedValue("ok");
    const result = withRetry(fn, { isRetryable: () => true });
    await vi.runAllTimersAsync();
    expect(await result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last attempt and rethrows", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("busy"));
    const result = withRetry(fn, { isRetryable: () => true, attempts: 3 });
    const assertion = expect(result).rejects.toThrow("busy");
    await vi.runAllTimersAsync();
    await assertion;
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("does not retry permanent failures", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("denied"));
    await expect(withRetry(fn, { isRetryable: () => false })).rejects.toThrow(
      "denied",
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("waits as long as the server asks", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("busy"))
      .mockResolvedValue("ok");
    const result = withRetry(fn, {
      isRetryable: () => true,
      retryAfterMs: () => 10_000,
    });
    await vi.advanceTimersByTimeAsync(9_000);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await result).toBe("ok");
  });

  it("fails straight away when the requested wait is too long", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("busy"));
    await expect(
      withRetry(fn, { isRetryable: () => true, retryAfterMs: () => 600_000 }),
    ).rejects.toThrow("busy");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
