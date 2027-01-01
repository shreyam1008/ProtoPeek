# IPFS content IDs for peer-to-peer transfers

> Compare a file received directly over a LAN or VPN with a trusted raw CIDv1. Verify up to 2 MiB offline with pp share cid and compare the result with Kubo.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/ipfs-content-ids/)

Overview: [Local transfer: send files over a LAN or VPN](https://protopeek.shreyam1008.com.np/local-transfer/)

**Stable · v0.13.0.** Small transfers have a raw CID and SHA-256. Larger transfers keep the SHA-256 receipt. No content is advertised on IPFS.

[IPFS](https://docs.ipfs.tech/concepts/content-addressing/) names content by its
representation. A content identifier (CID) describes how to interpret and verify a
block of bytes. A URL tells you where to ask for data. A CID lets you check a copy
even when it arrived by another route.

## Where the peers connect

In **Files → Local transfer**, the receiving device starts a temporary HTTPS
listener. The sender uses a nearby announcement or the receiver's connection text,
checks the session fingerprint and sends an offer. The receiver chooses whether to
accept. The file travels between the devices over the available LAN or VPN route.
A VPN can relay traffic. There is no ProtoPeek file server in the middle.

The **session fingerprint** identifies the receiving certificate. The **raw CID**
identifies the transferred bytes. A trusted fingerprint helps avoid sending the
file to the wrong device. A trusted CID helps avoid using the wrong file.

## Check a copy independently

1. Ask the sender to run `pp share cid example.txt` and give you the result over a trusted channel.
2. [Send and accept the file](https://protopeek.shreyam1008.com.np/local-transfer/). Open **SHA-256** on the completed transfer and choose **Copy raw CID**.
3. Compare the whole string. To recheck a saved file, run `pp share cid -expect CID example.txt` with the expected ID. A mismatch exits 1.

For the three bytes `abc`, the result is
`bafkreif2pall7dybz7vecqka3zo24irdwabwdi4wc55jznaq75q7eaavvu`.
A trailing newline changes it. Renaming the file leaves it unchanged.

## Why another IPFS tool may show a different CID

ProtoPeek uses [CIDv1](https://specs.ipfs.tech/cid/), the raw codec, a SHA-256
multihash and lowercase base32. It handles one block up to the
[2 MiB Bitswap interoperability limit](https://specs.ipfs.tech/bitswap-protocol/).
An IPFS importer can split a file into UnixFS blocks and return a root for the tree.
For a single-block comparison, Kubo's `ipfs --offline block put --cid-codec=raw example.txt`
stores the block in your local IPFS repository. Use a disposable offline repository
for private examples. ProtoPeek needs no Kubo installation.

The transfer receipt reuses the completed digest. ProtoPeek never joins an IPFS
swarm, advertises the block, looks up a gateway or requires a wallet. Anyone with
the same data can compute the same ID. Treat IDs for private files as sensitive.
Use [file checksums](https://protopeek.shreyam1008.com.np/file-checksums/) for larger transfers.
