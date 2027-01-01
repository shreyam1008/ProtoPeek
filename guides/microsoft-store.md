# Microsoft Store preparation

## v0.13.0 candidate · 1 January 2027

The [x64 package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/53133696428) produced
`ProtoPeek_0.13.0.0_x64.msix`, SHA-256
`c898474cefb5bfd78ea1a325a48d68afe6980de9fe7ad0d339389a83c2d634ec`.
Both executables, notices and manuals match the public Windows x64 archive.
The last verified Store delivery remains v0.7.0.0. Submission, certification
and a Store-signed runtime check are pending.

## v0.12.1 candidate · 1 January 2027

The [x64 package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/53117164705) produced
`ProtoPeek_0.12.1.0_x64.msix`, SHA-256
`0bcaa39063fa728c88dc3f2fa1115e09ce7b93a07e8901d099cf89b4916a6587`.
Both executables, notices and manuals match the public Windows x64 archive.
The last verified Store delivery remains v0.7.0.0. Submission, certification
and a Store-signed runtime check are pending.

## v0.11.0 candidate · 18 December 2026

The [x64 package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/50323158214) produced
`ProtoPeek_0.11.0.0_x64.msix`, SHA-256
`b818f759393765f5d6df7dc1b5a934b57df93e21ebac465faf58800bc5e0116c`.
Both executables, notices and manuals match the public Windows x64 archive. This
version includes aria2 in the executable. Submission, certification and a Store-signed
runtime check are pending. The last verified Store delivery remains v0.7.0.0.

## v0.10.0 candidate · 15 December 2026

The [x64 package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/49605538370) produced
`ProtoPeek_0.10.0.0_x64.msix`, SHA-256
`f65344a883c74a11e3eca5a725ff80a03ab88614cc862d368548893c901d31d0`.
Both executables, notices and manuals match the public Windows x64 archive. This
version includes aria2 in the executable. Submission, certification and a Store-signed
runtime check are pending. The last verified Store delivery remains v0.7.0.0.

## v0.9.0 candidate · 13 December 2026

The [Store package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/49065365580)
produced `ProtoPeek_0.9.0.0_x64.msix`, SHA-256
`73b4b99ce37d44ec3e79d7ab4a06a5b43a0a0cd29a4a500039740a9948df6dc5`.
The downloaded package has the expected x64 identity, version and aliases. Both executables,
manuals and notices match the public Windows archive byte for byte. The aria2 ZIP matches the
separate public companion. Submission, certification and Store-signed runtime checks are pending.
The last verified Store delivery remains v0.7.0.0.

## v0.8.0 candidate · 6 December 2026

The [Store package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/47682356641)
produced `ProtoPeek_0.8.0.0_x64.msix` from the verified public stable Windows archive and offline
aria2 companion. The package SHA-256 is
`1821b2f01cf421a203793bb27c60aba3a2fa77db582a6819d06c5b2c9d1cd5bf`.
This candidate has been superseded by v0.9.0.0. It was not verified as a Store delivery.

## Public listing checkpoint · 23 October 2026

The anonymous [Microsoft Store listing](https://apps.microsoft.com/detail/9MXQ75XW900Q) is now
public, with ProtoPeek, publisher shreyam1008 and an Install/View in Store action observed.
The public page does not identify its installed package version; old screenshot captions do
not establish that version. The v0.7.0.0 MSIX update was submitted on 23 October; the initial
checkpoint showed Update in certification, Submission complete and Preprocessing, with automatic
publication after approval. Later that day certification passed and Partner Center showed
Publishing. At that checkpoint the public Store/WinGet listing had updated text, but the
delivered package version and Store-signed runtime had not yet been verified. Later that day,
the official WinGet Microsoft Store source delivered 0.7.0.0 and the current-host checks below
passed. Use the official listing to install or update. The September submission and
local-development evidence below are retained as history.

The [v0.7.0 package build](https://github.com/shreyam1008/ProtoPeek/actions/runs/39944225831)
passed. The downloaded 0.7.0.0 x64 MSIX SHA-256 is
`4118fa5bff206e897c765eefb295967fdb39d7feb642aa598c0401ce8ff4e563`.
Its 25 package members, identity, aliases, runFullTrust capability and images were checked;
the retained release payload matches the public Windows archive byte for byte.
Submission 2 (`1152921505702212958`) saved this validated package, updated English copy,
nine features and two additional current screenshots, retaining the older pair.
Pricing, availability, properties and submission options stayed unchanged.

## Store-signed runtime checkpoint · 23 October 2026

A fresh installation through the official WinGet Microsoft Store source delivered
`shreyam1008.ProtoPeek_0.7.0.0_x64__ax0kgekbzfne6` on the current Windows host, with
`SignatureKind: Store` and `Status: Ok`.

- Both registered execution aliases, `protopeek` and `pp`, reported v0.7.0. The installed
  executables matched the public v0.7.0 Windows ZIP byte for byte.
- Launching through each alias served the expected HTTP bootstrap and embedded JavaScript/CSS,
  returned all 20 extension entries, and rejected invalid Host and Origin requests with 403.
- The managed updater identified Microsoft Store, reported direct binary replacement as unavailable, and
  directed updates through Microsoft Store Library.
- With ambient aria2 excluded from PATH, the bundled fallback extracted to a private cache
  and completed an owned 512 KiB loopback download. The output matched SHA-256
  `33bc8aab40703678c3ebe94d2dd8f2afff285dd901f9234e841e4679f8204fd5`.
  The engine child ended and its temporary RPC-secret file was removed.
- After all owned package processes ended, removal targeted only this fresh current-user
  package. The package and both registered execution aliases were confirmed absent afterward.

This is current-host installation/runtime/removal evidence, not clean-machine acceptance.
A real Store v0.6.1→v0.7.0 upgrade and Start-menu/default-browser opening remain unverified.
Installed-provider accounts and physical LAN/VPN acceptance remain separate.

## Identity and package

- Store ID: `9MXQ75XW900Q`
- Package identity: `shreyam1008.ProtoPeek`
- Publisher: `CN=56C87ED7-40E5-4525-B1C3-5F8CD5E02720`
- Publisher display name: `shreyam1008`
- Family: `shreyam1008.ProtoPeek_ax0kgekbzfne6`
- [Owner dashboard](https://partner.microsoft.com/en-US/dashboard/products/9MXQ75XW900Q/overview)
- Submission 1: `1152921505701868198`

Use MSIX, Windows desktop x64, minimum Windows 10 build 19041. A browser UI does not require a PWA rewrite: the package contains the existing console application and opens the locally served UI. `protopeek.exe` and `pp.exe` are execution aliases. The console owns process lifetime. `runFullTrust` is required for the existing local server, files, OS network evidence and optional child tools.

The public Store address above has now been anonymously verified. Do not describe a new package version as available until its separate submission and installed-package evidence are verified. The dashboard warns that names must be submitted within three months of reservation (11 December 2026 for this reservation).

## Build

```powershell
gh release download v0.6.1 --repo shreyam1008/ProtoPeek --pattern protopeek_0.6.1_windows_x86_64.zip --pattern checksums.txt --dir .local/store-input
./packaging/windows/store/build-store.ps1 -Tag v0.6.1 -ReleaseArchive .local/store-input/protopeek_0.6.1_windows_x86_64.zip -Checksums .local/store-input/checksums.txt
```

The script rejects prerelease tags, wrong filenames, absent/duplicate checksums, checksum mismatch, mismatched executable version, version components above 65535, and an existing output package. It retains release notices and resizes the established logo without editing the source. Windows SDK MakeAppx validates the manifest. The fourth MSIX version component stays zero: `v0.6.1` becomes `0.6.1.0`.

## Verified locally

- Official stable archive SHA-256: `b048abd632e62a453c257c053a401d5a2fc0cdebf399850589e710745894e887`.
- MakeAppx SDK 10.0.26100.0: package creation passed, including console manifest and aliases.
- Local package SHA-256: `fd094ed44825ffc71fb1b6a97e3a698cc60836362c11cde0f96a63a163a7a59c`.
- Developer registration through Add-AppxPackage succeeded; package status `Ok` and version `0.6.1.0`.
- Registered `protopeek` alias reports v0.6.1; its local server returns 200, the browser renders Home and Inspect, and a real HTTP request from the workbench returns 200.
- Registered `pp` alias also reports v0.6.1. The development package was removed successfully after the smoke check; the test process was stopped and deliverable files retained.
- Genuine local Home and HTTP screenshots saved in `dist/store/listing/`; no private endpoint or credentials displayed.
- `go test ./internal/selfupdate` passed for the source change directing WindowsApps installations to Microsoft Store updates.

Development registration is not a Store-signed installation test. Still test Start-menu launch/browser opening, clean machine Store installation, upgrade/uninstall, optional tool discovery, download paths and bundled aria2 under the installed WindowsApps location. Do not mark those passed from an unpackaged launch or a development registration.

Those were the September follow-up gates. The October Store-signed runtime checkpoint above
records the later current-host checks; it does not establish clean-machine or prior-version upgrade acceptance.

## Submission progress

- Name reserved and draft created.
- Properties saved and shown Complete: Developer tools / Networking, canonical site, GitHub support, personal-information access declaration and full privacy text. v0.6.1 does not include generative AI. OneDrive backup/recording declarations disabled.
- Owner enabled Chrome extension file-URL access. The CI MSIX was uploaded, validated by Microsoft and saved; Packages is Complete. Windows Desktop is the supported device family.
- English (United States) description, short description, primary feature, developer name and two captioned screenshots saved; Store listings is Complete. Screenshot inputs were converted from JPEG bytes to real PNG without content changes: `protopeek-v0.6.1-home-store.png` and `protopeek-v0.6.1-http-store.png` in `dist/store/listing/`.
- Free USD 0 pricing, public worldwide availability (240 markets) saved; Pricing and availability is Complete.
- Owner completed age ratings; Partner Center shows Complete. The questionnaire preview returned ESRB Everyone and PEGI/Store 3+.
- Store description, features, keywords, captions, release notes and full-trust certification explanation are in [listing copy](../packaging/windows/store/listing.md).
- Privacy text saved in [privacy-policy.txt](../packaging/windows/store/privacy-policy.txt).
- All five required sections showed Complete before submission. Submit for certification succeeded; the overview now shows In certification, Submission complete and Pre-processing in progress. Automatic publishing after certification is selected. At that September checkpoint, Microsoft's result and anonymous publication verification were still pending; the October listing checkpoint above supersedes that publication status.

## Release automation

`.github/workflows/store-package.yml` packages **published stable releases**, or an explicitly selected existing stable tag through workflow_dispatch. Waiting for `release.published` avoids the race where a tag exists but the release workflow is still building its draft. Rolling Nightly/Edge never enter this lane. The package is uploaded as a GitHub Actions artifact with an input/output checksum receipt; published GitHub release assets are not rewritten.

The checked-out packaging recipe comes from master and wraps unchanged release binaries. Record the workflow commit alongside the source release tag. This first lane builds artifacts only; it does not claim that automatic Store upload is configured.

First hosted run [34576442795](https://github.com/shreyam1008/ProtoPeek/actions/runs/34576442795) passed at workflow commit `763af48`. Its retained v0.6.1 MSIX SHA-256 is `a1bda2d48a4b27806ba784d75116d97e06dd3673e8e6b485ba6648db9ef103de`. The CI artifact was downloaded with its receipt. Local and CI package hashes differ because package generation is not claimed reproducible; both wrap the same verified release archive. Local source validation passed all 783 UI tests and `go test ./...`; lint reported existing warnings without errors.

For automated future Store submissions, verify the existing submission state, associate a Microsoft Entra tenant with Partner Center, configure app-scoped API access, and store tenant/client credentials as GitHub environment secrets. Then add an environment-gated `msstore` upload/submission job and poll certification. Never put a client secret or an interactive Microsoft-account password into a workflow or documentation. Account verification alone does not provide this API setup.

References: [MSIX package requirements](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements), [console execution aliases](https://learn.microsoft.com/en-us/uwp/schemas/appxpackage/uapmanifestschema/element-uap5-appexecutionalias), [Microsoft Store Developer CLI](https://learn.microsoft.com/en-us/windows/apps/publish/msstore-dev-cli/overview).
