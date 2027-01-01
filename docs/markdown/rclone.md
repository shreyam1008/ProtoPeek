# rclone folder comparisons

> Compare two directories with rclone check, interpret missing files and choose when to use a trusted SHA-256 receipt for a single transfer.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/rclone/)

Overview: [Local transfer: send files over a LAN or VPN](https://protopeek.shreyam1008.com.np/local-transfer/)

**Stable · v0.13.0.** The local example needs no provider connection. Remote storage credentials stay in rclone.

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

For a single file, use the [SHA-256 check](https://protopeek.shreyam1008.com.np/file-checksums/) with a trusted
digest. For an approved delivery between two devices, use [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/).
For a configured cloud remote, check the account and path before invoking rclone.
The [check command](https://rclone.org/commands/rclone_check/) leaves the
directories unchanged. A sync operation can remove files. ProtoPeek manages
the CLI package; provider accounts and configuration stay in rclone.
