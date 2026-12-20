# Panda Studio • Mac releases

## First setup

1. Review the release branch and merge it into main. The workflow only appears in Actions after it is on the default branch.
2. In Actions → Panda Studio Mac release → Run workflow, select main and **test**. No Apple credentials or editor source are required for tests.
3. Review the separate release source kit before putting its app folder at the repo root. All files committed here will be public. The editor includes images. Confirm redistribution rights for art, runtime, models and third-party notices. Keep personal projects, narration, credentials and the private preview out of the repository. Automated checks only catch some forms of embedded demo content.
4. Select **build** on main to check unsigned packaging. This does not upload a release or provide an installable build. Confirm the packaged version matches app/VERSION.
5. Under Settings → Environments create **mac-release**, restrict deployments to main and trusted version tags, and require approval where available. Protect main and v* tags. Store the following only in environment secrets. Never send credentials in chat, commit them or print them in logs.

| Secret | Value |
| --- | --- |
| CSC_LINK | Base64 of an exported Developer ID Application certificate with its private key in a password-protected .p12 |
| CSC_KEY_PASSWORD | Password for that export |
| APPLE_ID | Apple account used for notarization |
| APPLE_APP_SPECIFIC_PASSWORD | App-specific password for notarization |
| APPLE_TEAM_ID | Ten-character Apple developer team identifier |

## Release controls

- **test** runs local updater checks and staging tests. It is the default.
- **build** packages an unsigned Apple Silicon app on a Mac runner for validation only.
- **draft** signs, notarizes, verifies and uploads a draft for review. Test the attached ZIP on a clean Apple Silicon Mac and test an upgrade before publishing the draft from Releases. Do not run publish again for the same version.
- **publish** performs the same checks and immediately creates a public latest release. Pushing a new vX.Y.Z tag for a reviewed commit on main also selects publish. The tag must match app/VERSION. Only use this path once draft testing is complete and for later versions. Use a new higher version each time.

The desktop updater looks for Panda-Studio-X.Y.Z-Mac.zip with GitHub's SHA-256 digest. Drafts and prereleases stay out of the latest stable feed. Use the same signing team for every version. Avoid replacing released files. Ship a newer patch to correct problems.

## Local verification

Run node test.cjs, node github-test.cjs, and node ci/stage.cjs --test from this directory. For a packaging rehearsal in a clean checkout, supply app/, run MODE=build node ci/stage.cjs, npm ci --prefix ci --ignore-scripts and MODE=build bash ci/build.sh. Use a fresh checkout for the next run.

The source kit includes app/VERSION, Panda.icns, Editor.html, engine.py, main.cjs, preload.cjs, requirements.txt, setup.sh and studio.py. The updater comes from src/updates.cjs. Staging copies only these files, and generates package.json and the builder configuration. The updater sends no project files to GitHub.
