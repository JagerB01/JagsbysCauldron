Stage 1: private-use server-only integration. No optimizer resource files or profiles included. Cauldron v0.0.49 resource assets retained unchanged. Module toggle applies on restart. BPO configuration uses isolated dynamic properties. Remove standalone BPO to avoid duplicate logic. No AI throttling.

# Bedrock Performance Optimizer — private compatibility patch
Original authors: QuantumBE, AGG dev and Purplekelix (original pack credits retained).

- Mob despawn off by default, including one-time migration of saved settings.
- All non-vanilla entity types and vanilla allays protected from BPO removal.
- No custom dropped-item, falling-block or area-effect-cloud removal timers.
- Vanilla projectile cleanup retained; custom projectile types excluded.
- Deduplicated tracking and invalid-reference cleanup; item merging retained.
- Configure via `/scriptevent perf:cfg`.
- No BPO resource pack assets included.
