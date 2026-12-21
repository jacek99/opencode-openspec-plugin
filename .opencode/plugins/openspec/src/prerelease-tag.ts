// Release guard: a GitHub Release's prerelease flag must agree with its tag's
// prerelease suffix, or publishing stops before anything reaches npm. Release
// tooling called by the Publish workflow — not part of any plugin runtime
// capability.
/** The flag exactly as GitHub renders `release.prerelease` in argv. Anything
 * else (or missing) → null, which the CLI treats as fail-closed. */
export function parsePrereleaseFlag(raw: string | undefined): boolean | null {
  if (raw === "true") return true
  if (raw === "false") return false
  return null
}

/** null = the tag/flag pair agrees and publishing may proceed; a message = the
 * violation that blocks it. The suffix is judged after stripping one leading
 * `v`, the same strip the stamp step's `${TAG#v}` does. */
export function prereleaseTagViolation(tag: string, prerelease: boolean): string | null {
  const hasSuffix = (tag.startsWith("v") ? tag.slice(1) : tag).includes("-")
  if (hasSuffix === prerelease) return null
  return prerelease
    ? `release is marked pre-release but tag ${tag} has no prerelease suffix; a stable-looking version would be immutably burned under the prerelease dist-tag`
    : `tag ${tag} carries a prerelease suffix but the release is not marked pre-release; the prerelease version would publish to latest`
}

if (import.meta.main) {
  const [tag, flag] = process.argv.slice(2)
  const prerelease = parsePrereleaseFlag(flag)
  if (tag === undefined || prerelease === null) {
    console.error("usage: bun run src/prerelease-tag.ts <tag> <true|false>")
    process.exit(1)
  }
  const violation = prereleaseTagViolation(tag, prerelease)
  if (violation) {
    console.error(violation)
    process.exit(1)
  }
}
