# Queued for the next agent in this worktree (main tab notes)

## 2026-11-11 00:4x — portrait layout for the user's second monitor (1080×1920)
- Trigger: (orientation: portrait) and max-width ≤ 1200px (media query; keep the current 3-column layout otherwise).
- Layout (top → bottom): sticky "다음 미션" bar (big mission text, floor, distance to next stop, [ 완료 ] button; before a route: the "스폰한 위치를 클릭하세요" prompt + quest count) → map (~55% of viewport height, Leaflet invalidateSize on layout change) → bottom tab panel [퀘스트 | 루트 | 준비물] (scrolls; 퀘스트 = current left quest tab, 루트 = route list, 준비물 = kit + calc info).
- Mission card and photo lightbox must still fit (card placement inside the map box; lightbox fits viewport).
- Verify in the Orca browser with `orca viewport --page <id> --width 1080 --height 1920` (re-apply after reloads) and at 1600×1000 (landscape unchanged). Screenshots in data/raw/captures/.
- Pure helpers for any layout logic; PDA style; Korean copy.
- (00:36) Started instead in a parallel child worktree: portrait-layout (branch noveeda/portrait-layout, based on noveeda/phase3-mission-cards). Not for the next agent here.
