# Verify SHA-256 when sharing files

> Check an archive against its published SHA-256, send it over a LAN or existing VPN, then compare the receiver’s digest with the original checksum.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/file-checksums/)

Overview: [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/)

**Stable · v0.8.0.** The transfer receipt compares streamed bytes. Authenticating the original release requires a separately trusted digest.

A download checksum and a transfer receipt answer different questions. **Downloader** can
compare an archive with a digest you already trust. **Local transfer** compares what the
sender streamed with what the receiver got. Use both when moving a verified release from
a connected computer to a second development machine.

## Verify the download first

1. Get the SHA-256 value for the exact filename, build, OS and architecture from the
   publisher's trusted release record. An archive and the file extracted from it normally
   have different digests.
2. In **Files → Downloader**, enter one HTTP(S) URL. Under **Advanced per-job options**,
   paste just the 64 hexadecimal characters into **Expected SHA-256**. Name and checksum
   controls are disabled for batches.
3. Start the job and select it. Read **Integrity** and the destination path. A completed
   download with verification marked as not requested has not been compared to your expected
   value. A saved completion is historical; it does not recheck today's file.

## Send the verified bytes to another device

On both machines, open **Files → Local transfer** in the local console. Set the receive
folder and enable sharing. Choose the receiver, compare its full session fingerprint with
**Connection details for LAN or VPN** on the other machine, then select the verified archive.
The fingerprint identifies a session certificate, not the contents of your file.

In current source, you can also use **Choose file for local transfer…** next to **Copy path**
on a completed, verified download. Select the file at that path in your browser. Check the
name and size in Local transfer before sending. This shortcut opens a draft and leaves the
recipient choice and approval to you and the other device.

Choose **Send** and have the receiver select **Accept file**. Keep both views open.
After completion, expand **SHA-256 matched receiver** on the sender and **SHA-256 of received
file** on the receiver. Compare the receiver's digest with the original publisher value.
This last comparison is manual. A successful receipt by itself cannot tell whether you
selected the right archive.

## Check a small known example

For a reproducible fixture, a file containing exactly the three bytes `abc` with no trailing
newline has this SHA-256:

```text
ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
```

A text editor that adds a line ending changes the digest. If the two devices agree with
each other but not this value, check the original file size and encoding first. For a real
archive, stop before using a mismatch and compare the filename, source and trusted digest.

## Recover from an interruption

Use the actual saved path: the receiver avoids overwriting an existing file and can add a
suffix. Interrupted direct transfers restart from the beginning. For a missing peer, use the
[existing VPN or LAN connection details](https://protopeek.shreyam1008.com.np/local-transfer/#lan-discovery-and-private-networks).
For HTTP partial files, see [download resume rules](https://protopeek.shreyam1008.com.np/aria2-downloads/).
