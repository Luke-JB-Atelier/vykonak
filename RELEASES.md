# Live updates and returning to a previous version

Use the existing installed Výkoňák at `https://luke-jb-atelier.github.io/vykonak/` for calibration. Do not send the user to a separate QR/test origin for routine updates. The original home-screen app may launch `index.html?v=920`; all navigation aliases resolve to the installed release shell. Preserve the manifest start URL from the last public app (`index.html?v=938`) so its identity remains stable.

## Normal release

1. Save the current published `main` SHA in a backup branch before updating it.
2. Prepare a monotonically newer build, e.g. `python scripts/prepare-release.py --build 946 --rollback-ref rollback/v9.44-before-next-change`.
3. Run relevant tests, commit, and publish by fast-forward with an expected-head check. Do not force-reset public history.
4. Wait for GitHub Pages deployment, verify `release.json` and the actual installed phone window, including existing local storage.

The updater checks on foreground/focus and every minute while visible. A waiting release is applied automatically when idle. Camera use and text editing defer it; an optional button applies it immediately after closing the counter. Installation requires the complete release assets, including OpenCV for offline startup. Navigation uses the coherent installed shell and versioned assets; the previous cache is retained. A failed asset download cannot replace the working build. User settings, calculations, and calibration are not cleared.

## Rollback

The known public baseline before the camera work is `db23cf3aec269c053249a30277a98a0aca49442e` (9.40), preserved as remote branch `rollback/v9.40-before-camera-20261222`.

From a clean checkout, fetch refs and prepare a newer release restoring that code:

```powershell
git fetch origin
python scripts/prepare-release.py --build 946 --restore-ref origin/rollback/v9.40-before-camera-20261222
```

This prepares older app logic under a new cache/build number, retaining the updater and manifest identity. It does not publish or rewrite Git history. Test the prepared files, commit and publish normally. `--output-dir <directory>` rehearses the restoration in a separate directory without changing the working application.

The regression suite exercises deferred camera updates, a real restoration of 9.40 logic, data preservation, the legacy launch URL, offline CV-worker startup, incomplete deployment, and rejecting a reused build number. Camera recognition itself still has the limitations recorded in `tests/README.md`; live delivery does not mean physical calibration is complete.

9.45 packaging fix: the precache includes only runtime vendor assets. Git dotfiles are not web resources on GitHub Pages. A local deployment fixture also rejects hidden paths, preventing a repeat of the rejected 9.44 offline installation. Existing 9.40 clients remained usable when 9.44 installation failed.
