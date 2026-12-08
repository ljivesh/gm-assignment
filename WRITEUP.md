# Write-up

<!-- Headings follow the seven parts in section 5 of the brief, in order. The write-up text is Jivesh's own. -->

## 1. Live link
https://gm.menma.me

## 2. Repo
https://github.com/ljivesh/gm-assignment

## 3. One-pager

### What I understood

### What I did, and why

### Technical decisions, and why
<!-- The stack, how the allowed space is worked out, where the site data comes from, how it stays smooth. -->

### What's still wrong, and what I'd do next

## 4. Transcripts
<!-- A short note above the links: what the AI missed, how I knew, what made me catch it, how I researched it. -->

<!-- Two or three raw transcripts, starting with the session that started the assignment. -->

## 5. My setup

1. **Tools, models and agents I use day to day, and for what:**
2. **How I run them:**
3. **Tokens or money per month:**
4. **Most ambitious thing built mostly with AI, and where the AI broke:**
5. **How I get up to speed on a new codebase or domain:**
6. **3D, vision, diffusion, local or open-source models:**

## 6. My best project
<!-- One link, and a line on which parts were mine. -->

## 7. About me

- **Who I am:**
- **Links:** [Résumé](https://menma.me/resume) · [LinkedIn](https://linkedin.com/in/jivesh-lakhani) · [GitHub](https://github.com/ljivesh)
- **Projects:**
- **Anything else:**

## Appendix: decisions log
No questions are answered, so each call is written down here with the time it was made (UTC).

| Time | Decision | Why |
|---|---|---|
| 2026-12-08 05:20 | Started the assignment. Deadline 2026-12-10 05:20 UTC. | |
| 2026-12-08 06:10 | Build on the 2013 Bangkok Comprehensive Plan, not the 4th revision. | The 4th revision is still a draft; its public display closed 9 Nov 2026 and it is expected in force around 2027. |
| 2026-12-08 06:40 | Take rule values from the primary Thai texts: the 2013 plan regulation, the Bangkok Building Control Ordinance 2001 and Ministerial Regulation 33. | Secondary sources disagreed on road-width thresholds; the originals settle them. |
| 2026-12-08 08:50 | Zone: ย.9 (high-density residential, inner city served by mass transit). FAR 7:1, open space 4.5% of floor area (clause 16). | A condo is unrestricted there, and the 500 m station and road-width conditions make the building type change the answer. |
| 2026-12-08 08:55 | Zone boundaries: the city's ย.9 polygons, taken from another candidate's public repo (SparshKaushik/bangkok-plot-envelope), location only. | Bangkok's planning server blocks requests from outside Thailand. Checked before use: FAR and open space match the regulation, and 26 of 31 block boundaries sit a median 6 m or less from an OpenStreetMap road, canal or rail line. |
| 2026-12-08 09:15 | Demo neighbourhood: block ย.9-14 in Din Daeng (3.0 km²). | Best on both checks among 12 ย.9 blocks: boundary a median 1.2 m from OpenStreetMap roads, 7,453 OSM buildings covering 36% of the block, 50% of them with a floor count. |
