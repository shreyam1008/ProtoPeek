# rclone file comparison and local transfers

[rclone](https://rclone.org/) manages files across local folders and storage
providers. Its `check` command compares corresponding paths. Start with two
small local directories to learn what the output means.

## Check two folders without changing either

Install rclone through **Extensions**. With existing `original` and `received`
directories under your current folder, run:

```sh
pp extensions run rclone check ./original ./received
```

Review differences, files missing from either side and any read errors. A
successful comparison depends on the sizes and hashes available to both
backends. A renamed file can appear missing on one side and extra on the other.

## Choose the appropriate evidence

For a single file, use the [SHA-256 check](../file-checksums.md) with a trusted
digest. For an approved delivery between two devices, use [Local transfer](../local-transfer.md).
For a configured cloud remote, check the account and path before invoking rclone.
The [check command](https://rclone.org/commands/rclone_check/) leaves the
directories unchanged. A sync operation can remove files. ProtoPeek manages
the CLI package; provider accounts and configuration stay in rclone.
