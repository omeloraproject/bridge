import { createHash } from "node:crypto";

export async function fingerprintEvidence(files: File[]): Promise<string[]> {
  return Promise.all(files.map(async file =>
    createHash("sha256")
      .update(Buffer.from(await file.arrayBuffer()))
      .digest("hex")
  ));
}

export function readFingerprints(value: unknown): string[] {
  if (typeof value !== "string") return [];
  // Older records are joined by the two characters \n instead of a line break, so split on anything that isn't part of a hash.
  return value.split(/[^a-f0-9]+/).filter(hash => /^[a-f0-9]{64}$/.test(hash));
}

export function containsDuplicateEvidence(
  fingerprints: string[],
  previous: unknown
): boolean {
  const existing = new Set(readFingerprints(previous));
  return fingerprints.some(hash => existing.has(hash));
}

export class EvidenceConflict extends Error {}
