# Phase brief: family-chess, Phase 2e (seeing the whole checkmate)

Status: agreed with the owner on 2026-12-06 (a small follow-up straight after Phase 2d). Builder: a
fresh session on `aibitsandpieces/family-chess`, Opus, high effort.

```
You are the BUILDER in the AI Potential coding build loop. I am the OVERSEER (a separate session that plans and reviews). I say what to build and how we will know it is right. You decide how to build it and you prove it works. Read CLAUDE.md first: its locked decisions and conventions govern this phase (the lesson, guess first, saved lesson facts, practice cards, the templates file, node-limited searches, test hooks).

REPORTING RULE (standing): put your report inside ONE fenced code block, with nothing outside it except one line saying the report is ready.

GIT STARTING POSITION: fetch, check out main, pull (main is at 6e7e020 or later), then create a branch named phase-2e. Never merge. Never push to main. Never force push. The repo is public (GPL-3.0-or-later): never commit anything private, including anything about the owner's health.

STOP FIRST: CLARIFY GATE
Before you build anything, send me a numbered list of every question or decision you would otherwise make silently, with your proposed default for each, including every earlier test, workflow, package script or Playwright config you expect to change and why. Then wait for my answers. Do not create files or commits until I reply.

THE PROBLEM (the owner's words, paraphrased)
A lesson moment for a missed mate in two says, for example: "You moved your pawn from a2 to b3. Moving your pawn from c2 to c4 would have led to checkmate on your next move." He is left unable to see what the next move would have been, so he cannot check it or learn the pattern. The friction: the lesson gives the conclusion but hides the proof (the computer's reply and the mating move), and "would have led to checkmate" is vaguer than what the game actually proves (after that move, whatever the computer replies, there is a checkmate).

WHAT TO BUILD
1. Exact words. For a mate-in-two moment the explanation states what is proved, literally true in every case (including when the first move is itself a check): for example "After {move}, whatever the computer replies, you can give checkmate on your next move." Decide the exact sentences at the clarify gate; all in review-text.js; UK English, plain, no em dashes. Mate-in-one wording stays unless it is not exact.
2. Find the final move yourself. After the first move of a mate in two is found (or shown after two wrong tries or Show me, as now), the board plays it, then plays the computer's defence, then asks "Now give checkmate." with the same guess-first rules: two tries, Show me after a wrong try, any checkmating move accepted (proved by plain code), the played move never involved. A right answer or Show me draws the mating move and says it plainly ("Queen to h7 is checkmate.").
3. The defence shown is the computer's best reply: one node-limited search from a clean memory (the lesson's settings, so the same game always shows the same line), racing the engine failing and a visible-time limit. Plain code must confirm that after that reply a checkmate exists (it always should, since the moment is a proved mate in two); if the engine fails, use a fixed fallback (for example the first reply in a fixed move order) and say nothing false. Never claim it is the only defence.
4. Show the whole line. After the moment is solved or shown, a "Show the checkmate" control plays the line again one step per tap (your first move, their reply, your mate) with arrows and one plain sentence per step, so he can watch it as many times as he likes. Back and Next, or Replay; decide at the clarify gate.
5. Practice cards made from these moments (type c, mate in two) behave the same way, judged by the Phase 2c rules for the first move (the first try of a showing still decides the card's schedule; the second half is practice only and does not move the card). Decide at the clarify gate.
6. Saved data: the saved lesson keeps facts only (version 1, checked field by field). Prefer working out the defence again on opening (the same node-limited search gives the same answer) over a new saved field; if you need a new field, propose a version change at the clarify gate.
7. Nothing changes for other moment types, the coach, puzzles, checkmate practice or how the computer plays.

ACCEPTANCE CRITERIA ("How we will know"; each covered by an automated test where a machine can check it)
1. Every mate-in-two moment's words are literally true (a test runs them over fixture positions, including a first move that is a check and one that is a quiet move).
2. After the first move, the board shows the computer's defence and asks for the mate; any checkmate is accepted, a non-mate is refused, two tries then the answer, Show me after a wrong try.
3. The defence is the node-limited best reply, identical on repeat runs; after it a checkmate always exists (plain code); the engine failing still gives a true line.
4. "Show the checkmate" steps through the whole line with arrows and one sentence per step, as often as wanted.
5. Practice cards of this type behave as agreed, and the card schedule is unchanged by the second half.
6. A truth script (docs/phases/phase-2e-truth.mjs) runs every mate-in-two moment from the nine messy fixture games and the Phase 2c truth games: checks each defence and mate are legal, the mate is checkmate, every reply to the first move allows a mate (plain code), and a 2 s search agrees the first move forces mate. Report its counts and any flags.
7. Layout fits on the agreed sizes (the Phase 2d look tests), touch targets 44 px, all words from the templates, names tests pass.
8. All earlier tests pass, apart from edits agreed at the clarify gate.

OUT OF SCOPE
Longer mates, forks and opening lessons (Phase 3), the offline app (next phase), AI calls, sign-in, sound, timers.

RULES
Same as earlier phases (see CLAUDE.md): small labelled commits ending with the session trailer lines, fail-first proof for every new test saved under docs/phases/, never edit a test to pass, flag every edit to an existing test, workflow, package script or Playwright config (protected), no secrets, record new locked decisions in CLAUDE.md with the date, commit and push after every commit or two (restarts happen), push phase-2e and report; the overseer opens the pull request.

REPORT (inside one fenced code block)
Branch and head; git log; diff stat; raw test output (unit, patterns, coach, browser, legality); fail-first proof; each criterion met or not with test names; truth-script counts; new CLAUDE.md decisions; flagged changes; blocked or not done; screenshots at 390x844 of a mate-in-two moment before, during and after, in docs/phases/phase-2e-screens/.
```
