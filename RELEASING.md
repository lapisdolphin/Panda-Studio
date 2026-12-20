# Panda Studio Mac releases

This kit contains the updater module, offline tests, and a draft release helper. It omits private project content and is not the full application. Keep the existing README.

## Test

Run `node test.cjs` and `node github-test.cjs` from this directory with Node 24. They use local fixtures and publish nothing.

## Prepare a release

1. Build the full app on macOS with a new stable version in package.json and both bundle version fields. Keep the bundle identifier studio.panda.animation. Include the updater under Contents/Resources/app/updates.cjs. Copy the reviewed file from this branch into the build before signing. The draft helper checks for a byte-for-byte match. Make changes before signing.
2. Check distribution rights for artwork, audio, model licenses and bundled examples. Remove private projects. Sign with Developer ID Application, notarize and staple. Never commit keys or credentials. The ad hoc preview is for private testing only.
3. With GitHub CLI authenticated on your Mac, run `bash draft-mac.sh "/path/to/Panda Studio.app"`. This creates an unpublished release in lapisdolphin/Panda-Studio. It requires a signed and stapled app, Xcode tools and repository write access.
4. Review the draft, attach notes, test on another Mac and confirm the filename is Panda-Studio-X.Y.Z-Mac.zip. Publish it as the latest stable release only when ready. GitHub must report a SHA-256 digest for the uploaded ZIP. Keep old assets intact.
5. Validate upgrading a previous signed version using the same Apple team. Test Later, restart, session recovery and rollback. Test on a clean Mac before broad distribution. Versions before 8.2 need one manual replacement to use the GitHub feed.

New installs query the public latest-release endpoint on launch and every four hours. Local-only settings survive upgrades. GitHub will receive standard network metadata. No project files are sent to GitHub during checks.
