# Merge checklist

Every time a pull request is merged into `main`, Claude also updates the version and the change log, so both show in Settings.

On each merge:

1. **Change log.** In `sketch/app/changelog.js`, add a line at the top of `CHANGES` with today's date and one plain sentence per change a user would notice. Skip internal-only changes.
2. **Version.** In the same file, bump the number of the top `VERSIONS` entry, for example `v5.1 · current` becomes `v5.2 · current`, and rewrite its text to describe the current app. The previous entry stays as it is. A new major version (`v6`) happens only when you say so.
3. **Cache version.** In `index.html`, change every `?v=` value to the next letter or date, so browsers load the new scripts and styles.
4. **Code map.** Run `node tools/codemap.js`.
5. **Tests.** Run `for f in tests/*.js; do node "$f"; done`. All must pass before the merge.
6. **Commit and push** to a branch, then open a draft pull request. Do not mark it ready or merge it without your say-so.

Nothing in this checklist runs by itself. Claude does these steps when you ask for a merge.
