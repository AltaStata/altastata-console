import { beforeEach, describe, expect, it, vi } from "vitest";
import { STREAM_UPLOAD_THRESHOLD_BYTES } from "./transport";

const grpcUnary = vi.fn();
const maybeBootstrap = vi.fn(async () => undefined);
const withBootstrapRetry = vi.fn(async <T>(fn: () => Promise<T>) => fn());

vi.mock("./transport", async () => {
  const actual = await vi.importActual<typeof import("./transport")>("./transport");
  return {
    ...actual,
    grpcUnary: (...args: unknown[]) => grpcUnary(...(args as Parameters<typeof grpcUnary>)),
  };
});

vi.mock("./auth", () => ({
  authHint: (error: unknown) => (error instanceof Error ? error : new Error(String(error))),
  maybeBootstrap: (...args: unknown[]) =>
    maybeBootstrap(...(args as Parameters<typeof maybeBootstrap>)),
  withBootstrapRetry: <T>(fn: () => Promise<T>) => withBootstrapRetry(fn),
  getAccount: vi.fn(),
}));

import { uploadBrowserFile } from "./files";

describe("uploadBrowserFile", () => {
  beforeEach(() => {
    grpcUnary.mockReset();
    maybeBootstrap.mockClear();
    withBootstrapRetry.mockClear();
  });

  it("uses CreateFile for files at or below the inline threshold", async () => {
    grpcUnary.mockResolvedValueOnce({ status: {} });
    const file = new File([new Uint8Array(16)], "small.bin");
    await uploadBrowserFile("/inbox/small.bin", file);
    expect(grpcUnary).toHaveBeenCalledTimes(1);
    expect(grpcUnary.mock.calls[0][0]).toContain("CreateFile");
  });

  it("streams BeginUpload/UploadChunk/CompleteUpload without bootstrap-retry on chunks", async () => {
    const total = STREAM_UPLOAD_THRESHOLD_BYTES + 4;
    const body = new Uint8Array(total);
    body.fill(7);
    const file = new File([body], "big.bin");

    grpcUnary
      .mockResolvedValueOnce({ uploadId: "upl-1", chunkSize: 8 * 1024 * 1024 })
      .mockResolvedValueOnce({ bytesReceived: 8 * 1024 * 1024 })
      .mockResolvedValueOnce({ bytesReceived: total })
      .mockResolvedValueOnce({ status: {} });

    await uploadBrowserFile("/inbox/big.bin", file);

    const methods = grpcUnary.mock.calls.map((c) => c[0] as string);
    expect(methods[0]).toContain("BeginUpload");
    expect(methods.some((m) => m.includes("UploadChunk"))).toBe(true);
    expect(methods.at(-1)).toContain("CompleteUpload");
    // Begin may use withBootstrapRetry; UploadChunk/Complete must not.
    expect(withBootstrapRetry).toHaveBeenCalledTimes(1);
  });
});
