# PokéBinder

A static Pokémon TCG collection tracker covering Base Set, Jungle, Fossil, Base Set 2, Team Rocket, Gym Heroes, Gym Challenge, and Scarlet & Violet—151.

## Run locally

From the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://localhost:8000/archive/pokebinder/. No build step or package install is required. An internet connection is needed for card checklists, scans, Pokémon facts, and cries.

## Account and binder behavior

- Sign in or create an account before opening, creating, or editing a binder. Firebase Auth explicitly uses persistent IndexedDB/localStorage, so the account is restored on refresh until Sign out. A branded loading screen covers session restoration and initial binder loading; reduced-motion preferences disable its movement. The signed-out screen has no guest-mode bypass.
- Choose a binder on arrival. Refresh restores the last selected binder for that account when it is still available; the All binders route stays on the chooser. The header dropdown switches binders and provides All binders. A cog on each row opens Manage binder; it is always visible.
- The header avatar opens account details and Sign out. Binder tiles use their chosen color in a gradient strip, a bordered Open binder button, and a gear that opens Manage binder directly.
- Binder tiles preview up to four collected cards, ordered by printed rarity (not market value); preview catalogue requests are shared and cached for this visit.
- New binders have a name, color, and icon. Manage binder allows renaming, a ten-color palette, and a Delete binder action tucked into the ellipsis menu. Deletion asks for confirmation, soft-deletes the cloud document, and offers Undo for this visit.
- Each binder tracks separate quantities from 0 to 999. Progress counts distinct owned cards, rather than duplicates. Collect adds the first copy. Collected is a status, and minus removes one copy.
- Type and rarity filters support multiple selections. Rarities run from Common through Uncommon, Rare, and Rare Holo, with No rarity last. Options within a filter match any selected value; different filters combine. Search highlights matching names.
- All cards combines collected cards across binders, with binder/set/type/rarity multiselect filters, search, sorting, and a duplicates switch. Binder links open the same view filtered to that binder. Counts combine copies across selected binders; hover or click a binder count to see its binder links.
- Each binder can track an optional goal across selected sets. Without a goal, the hero shows a breakdown of distinct owned cards. The navigation search finds sets and cards across the catalog.
- The home hero showcases up to five of the current binder’s rarest collected cards.
- The card modal has Card details and Pokédex tabs. Click the enlarged card (or press Enter/Space while focused) to flip between the scan and standard card back; reduced-motion settings skip the rotation animation. Both the explicit cry button and Pokémon artwork play the cry. Other interactions are silent. Mobile modals become bottom sheets. The enlarged scan initially reuses the smaller preview and crossfades to the high-resolution image; Pokémon cries preload when the drilldown data arrives.
- Theme and view preferences are saved in this browser. Existing browser collections are preserved for import after sign-in; new collection changes save to the account only.

## Firebase

Firebase client configuration is in `firebase-config.js`. Enable the intended authentication providers and authorize the local/production domains in Firebase Authentication. Owner-only rules for binder metadata and recoverable deletion are in `firestore.rules`:

```sh
firebase deploy --only firestore:rules --project pokebinder-bddd0
```

Multi-binder data lives at `binders/{uid}/collections/{binderId}`. Rules restrict access to the owning authenticated user and validate names, colors, icons, and document shape. The original single-binder document is preserved and imported as a legacy binder. Existing `pokebinder.library.v2` or `pokebinder.v1` browser data is imported only when its binder ID does not already exist in the account. Old collection keys remain intact as a backup. Cloud booleans are read as copy counts of 1 or 0.

Completed legacy migrations are remembered per account to avoid repeat transactions on every refresh. Editing pauses until the authenticated library loads. A load failure offers sign-out and retry. The Firebase web configuration is public client configuration; Firebase Authentication and Firestore rules control data access. Signed-in UI flows were verified with an isolated fixture, and account migration/session isolation with a mocked SDK; real account sign-in and cross-device sync still need a user session test.

## Asset credits

- Card data, scans, and set logos: [Pokémon TCG Developers](https://github.com/PokemonTCG/pokemon-tcg-data).
- Standard card-back artwork: [Pokémon TCG](https://tcg.pokemon.com/assets/img/global/tcg-card-back-2x.jpg).
- Pokémon artwork, descriptions, stats, and legacy cries: [PokéAPI](https://pokeapi.co/docs/v2).
- Interface icons: [Lucide](https://lucide.dev/), ISC license included in `assets/icons/LICENSE`.
- Type symbols reused from this repository’s Squirtle Wordle project.

Unofficial fan project. Pokémon assets belong to their respective owners. Card history describes the set, release, artist, and printed card text; it does not represent a market price history.
