-- Notifications v2: instructor notices, grouping, no duplicates.
-- Safe to run more than once. Back up first.

alter table notifications add column if not exists kind varchar(40) not null default 'general';
alter table notifications add column if not exists dedupe_key varchar(160);
alter table notifications add column if not exists subject_user_id integer references users(id) on delete set null;
alter table notifications add column if not exists group_count integer not null default 1;

-- One notice per person per key (rows without a key are never blocked).
create unique index if not exists notif_user_dedupe_idx on notifications (user_id, dedupe_key);
