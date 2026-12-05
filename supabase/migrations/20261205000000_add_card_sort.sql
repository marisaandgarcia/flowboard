-- Manual card ordering (drag a card onto another to place it before it).
-- Nullable and additive: existing cards keep their creation order until reordered.
alter table public.cards add column if not exists sort double precision;
