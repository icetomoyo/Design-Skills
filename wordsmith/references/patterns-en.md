# Patterns (EN) — Full 26 English Patterns with Keep Boundaries

Always protect direct quotes, numbers, dates, attributions, and author conclusions first. For rules marked *weak alone*, intervene only when multiple signals cluster in the same passage.

## A. Staging Instead of Stating
1. **Not X but Y**: Cut phantom contrasts ("not just a faster tool, but a workflow upgrade" → "runs faster and saves hours"). **Keep** real corrections ("We didn't lose the backups. We lost the encryption keys.").
2. **One-line closers & dramatic fragments**: Drop "That is the real win", "Let that sink in", "Overall...", and generic morals tacked onto a concrete scene or metric. **Keep** an unexpected consequence or deliberate interruption.
3. **Pseudo-profound sayings**: Replace "at its core / the currency of / the architecture of" with what actually happens. **Keep** metaphors that genuinely explain an unfamiliar technical concept.
4. **Staged run-up**: Cut "Here's the thing", "Let's dive in", "I'm thrilled to announce", "The part nobody tells you". **Keep** genuine warnings or literal parts of a whole.
5. **Arguing with no one**: Remove phantom strawmen ("I'm not saying docs don't matter", "Some might argue"). **Keep** real engineering tradeoffs ("Restarting drops active sessions, so we rotate tokens in place.").

## B. Rhythm by Rule
6. **Forced triads**: Cut filler third items added only for symmetry ("connection, collaboration, and community"). **Keep** three distinct, ordered real items.
7. **Repeated sentence openings**: Combine mechanical runs ("We checked logs. We checked config. We restarted."). **Keep** deliberate rhetorical cadence.
8. **Em-dash overload** *(weak alone)*: Replace chained `—` clauses with commas, periods, or conjunctions. **Keep** a single deliberate pause and numeric ranges (`20–25 °C`).
9. **Stacked qualifiers** *(weak alone)*: Collapse "could potentially" / "might arguably" into one honest hedge ("may" / "suggests"). **Keep** exact uncertainty, legal limits, and safety notices.
10. **Hyphenated modifier stacks** *(weak alone)*: Prefer plain predication when natural; keep standard compounds.
11. **Missing actor / passive dodge** *(weak alone)*: Name who acted when responsibility matters ("An error was made" → "We charged you twice and refunded the extra charge today."). **Keep** passive when actor is unknown or UI labels are terse.

## C. Inflation & Borrowed Authority
12. **Stock AI word clusters** *(weak alone)*: Watch dense clusters of *delve, tapestry, testament, pivotal, landscape, robust, seamless, crucial, additionally, enduring, intricate, foster, leverage*. Replace with specifics; **keep** single literal uses ("turned the key quietly").
13. **Inflated significance**: End on the concrete change ("Export dropped from 14 to 11 minutes."), cutting invented reactions ("changes how teams think about work"). **Keep** real personal reactions.
14. **Vague association**: Name the exact link ("was associated with Acme, which he co-founded" → "co-founded Acme"). **Keep** "associated with" when a study only proves correlation.
15. **Shallow `-ing` commentary**: Cut tacked-on `, underscoring strong execution and reflecting growing demand`. **Keep** verified causal effects.
16. **Sales hype**: Replace "breathtaking / nestled in the heart of / groundbreaking" with concrete facts. **Keep** genuine offer and call to action in a real pitch.
17. **Borrowed authority**: Cut "Industry experts say..." when no source is named; lead with actual test data. **Keep** real publication credits in bios.
18. **Avoiding is/are/has**: Replace inflated "serves as / stands as / boasts" with "is / has" unless describing a temporary role.

## D. Formatting by Rule
19. **Bold-label bullet spam**: Convert `- **Speed:** Speed is now 2x faster` into plain prose. **Keep** definitions, steps, warnings, and real comparison keys.
20. **Decorative headings**: Prefer sentence case and clear navigation; cut ornamental emoji spam in docs. **Keep** status markers that fit the voice.
21. **Quote delimiters** *(weak alone)*: Match target format in new prose; never alter quote marks inside direct quotations.

## E. Chat & Draft Leftovers
22. **Chatbot residue**: Strip "Great question!", "You're absolutely right", "I hope this helps", "Want me to go deeper?". **Keep** real correspondence requests ("Let me know by noon if you can cover.").
23. **Knowledge-cutoff guesses**: Cut model disclaimers and speculation from absence ("no public info, suggesting a low profile" → "Sources say nothing about her early life.").
24. **Heading repeated in first sentence**: Under `## Uptime`, skip `Uptime is critical.` and open directly with `We promise 99.9% uptime`.
25. **Meta-narration about the document** *(weak alone)*: Cut redundant "The table below compares..." when the table already speaks for itself. **Keep** methods/provenance needed to reproduce results.

## F. Wrong Reader
26. **Re-explaining known context**: In replies, lead with the decision/answer first ("Yes, we can ship today. 99.4% finished under 400 ms."). **Keep** essential context in standalone articles.
