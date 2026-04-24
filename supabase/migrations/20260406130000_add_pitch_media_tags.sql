alter table public.pitches
add column if not exists video_tags text[] not null default '{}',
add column if not exists pitch_deck_tags text[] not null default '{}';

comment on column public.pitches.video_tags is 'Normalized tags provided for uploaded pitch video';
comment on column public.pitches.pitch_deck_tags is 'Normalized tags provided for uploaded pitch deck';
