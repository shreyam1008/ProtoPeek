# ProtoPeek release process

GitHub Actions is the only publishing path. Local commands validate snapshots;
they do not publish releases.

Microsoft Store packaging follows published stable releases, not rolling builds. See
[Store preparation and automation](../guides/microsoft-store.md) and the
`Microsoft Store package` workflow. Store upload/API setup remains separate.

## Stable release

1. Land a clean, reviewed commit on `master` with generated website and embedded
   app assets committed.
2. Move the changelog entries from `Unreleased` to a dated version heading.
3. Run `make release-snapshot` and inspect every archive for `protopeek`, `pp`,
   documentation, checksums, and SBOMs.
4. Wait for CI on the exact `master` commit, then create and push an exact stable
   SemVer tag such as `v0.2.0`. Release uses that push run as source-test evidence
   and packages the same commit and its committed assets.
5. The release workflow builds the **draft** archives, Snap candidate and Windows
   Store contract in parallel. It attaches the independently tested Snap only
   after the draft and Snap build both pass. Wait for all jobs and attestations,
   and run **Verify release downloads and installation** in draft mode for that
   SHA and the previous stable tag. It installs and upgrades on Linux, macOS,
   and Windows.
6. Publish the draft manually only after the website, installers, changelog, and
   artifacts all describe the same version.

Never replace assets on a published version. Correct a bad release with a new
patch version.

## Edge release

Nightly and Edge are manual and require green push CI on the requested branch
head. Each builds and checks its exact versioned archives once, then publishes
those bytes and verifies the public installation. Neither channel is a
stable-install fallback.
