# Merge checklist

Every time a pull request is merged into `main`, Claude also updates the version and the change log, so both show in Settings.

On each merge:

1. **Change log.** In `sketch/app/changelog.js`, add a line at the top of `CHANGES` with today's date and one plain sentence per change a user would notice. Skip internal-only changes.
2. **Version.** Every merge is a version bump: the next small number, so `v6.1` is followed by `v6.2`, then `v6.3`, and on to `v6.50`. In `sketch/app/changelog.js`, add one new entry at the top of `VERSIONS` with that number, label `· current`, and text describing the current app. Change the previous current entry's label to `· archived` and leave its text as it is. A new major version (`v7`) happens only when you say so, and that entry gets `major: true`. The Version panel shows every major entry and the five newest small bumps (`visibleVersions` in the same file). `tests/version-log.js` checks the order and the labels.
3. **Cache version.** In `index.html`, change every `?v=` value to the next letter or date, so browsers load the new scripts and styles.
4. **Code map.** Run `node tools/codemap.js`.
5. **Tests.** Run `node tools/test-all.js`. It writes `docs/test-report/index.html`. All must pass before the merge; a skipped test counts as a failure.
6. **Commit and push** to a branch, then open a draft pull request. Do not mark it ready or merge it without your say-so.

Nothing in this checklist runs by itself. Claude does these steps when you ask for a merge.
