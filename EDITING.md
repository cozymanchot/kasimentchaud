# Editing together with Pinegrow

Repository: https://github.com/cozymanchot/kasimentchaud

Both branches contain the complete plain HTML website. The gallery is `past_pieces/index.html`, and each product has its own `past_pieces/<product-id>/index.html` page.

| Editor | Git branch |
| --- | --- |
| MXUMX | `pinegrow/mx` |
| Other collaborator | `pinegrow/collaborator` |

Each person needs their own local checkout. Open that checkout's folder with **Open project** in Pinegrow. Keep each page's full HTML together, with shared styles in `styles.css` and interactions in `site.js`.

## Your existing folder

The folder already open in Pinegrow is now a Git checkout on `pinegrow/mx`. Save your changes in Pinegrow before committing or publishing them. Unsaved editor changes are not in Git.

## The other person's setup

Run this once on their computer:

```sh
git clone --branch pinegrow/collaborator https://github.com/cozymanchot/kasimentchaud.git cozy-manchot
```

Open the resulting `cozy-manchot` folder as a Pinegrow project.

## Send changes to GitHub

Save the files locally in Pinegrow first (use **Save local** on MXUMX's configured installation). Then use Git in a terminal inside your own checkout. Avoid Pinegrow's GitHub Publish target: its current preview excludes hidden files and proposes deleting `.github/` and `.gitignore` from the remote branch.

```sh
git status
git add --all
git commit -m "Describe the website edits"
git push
```

Review `git status` before adding files. Do not commit passwords, tokens, or other private files.

Before starting another session, if your checkout has no uncommitted changes, run `git pull --ff-only` on your own branch. If it refuses, leave the files as they are and ask for help merging.

## Combine the work

You can edit at the same time on your own computers. Changes appear in GitHub when each person saves, commits, and pushes; this is not a shared live canvas. Ask Codex to review and merge the two branches when ready. Do not merge or publish to `main` until that is intended.

After a merge, both editors should save and commit their local work before updating their checkouts. Shared CSS edits can conflict even when you edited different pages; Git keeps both branches available for review.

## English and French

The header has an FR / EN switch. A saved choice takes priority; otherwise French is always used, regardless of the browser language. Only an explicit FR / EN selection is remembered.

French text stays directly in each HTML page. Its English translation is stored on the same element in `data-en`; translated labels, image descriptions, and metadata use `data-en-aria-label`, `data-en-alt`, and `data-en-content`. Names and product IDs stay unchanged. The feedback form is one-way and does not ask for a visitor email address. No translation service runs automatically; update translations when requested.

Pinegrow (`pgedit`) and the `?edit` authoring view keep the French source visible and disable the language buttons, preventing a saved preview from replacing it with English. The switch remains visible for layout editing. Visitors’ typed messages are never translated when they switch languages.

## Brand and photo gallery

The shared logo is `public/logo-transparent.png` (a deterministic, tightly cropped cutout; the original remains `public/logo.jpeg`); headers, footers, page mascots, and the browser icon use it. Gallery photos live in `public/gallery/` and each figure, caption, and English translation lives directly in `past_pieces/index.html`. Square thumbnails crop the display with CSS; clicking one opens its unmodified original photo.

HTML uses `/public/…` asset paths so Pinegrow can load the files directly. Vite normalizes those paths to `/…` when serving or building the site; production URLs stay unchanged.
