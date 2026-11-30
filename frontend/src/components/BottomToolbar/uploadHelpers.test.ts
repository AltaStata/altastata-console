import { describe, expect, it } from "vitest";
import { STREAM_UPLOAD_THRESHOLD_BYTES } from "@/api/altastata/transport";
import { chooseFolderUploadConcurrency } from "./uploadHelpers";

function fakeFile(size: number, name = "f.bin"): File {
  return { name, size } as File;
}

describe("chooseFolderUploadConcurrency", () => {
  it("serializes when any file exceeds the chunked-upload threshold", () => {
    expect(
      chooseFolderUploadConcurrency([
        fakeFile(1024),
        fakeFile(STREAM_UPLOAD_THRESHOLD_BYTES + 1),
      ]),
    ).toBe(1);
  });

  it("keeps default concurrency for medium small-file batches", () => {
    const files = Array.from({ length: 10 }, (_, i) => fakeFile(4096, `f${i}.txt`));
    expect(chooseFolderUploadConcurrency(files)).toBeGreaterThan(1);
  });
});
