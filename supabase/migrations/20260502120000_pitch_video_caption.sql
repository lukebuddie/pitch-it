-- Short elevator-style line shown with pitch video (founder explore + profile).
alter table public.pitches
  add column if not exists video_caption text;

comment on column public.pitches.video_caption is 'One-line elevator pitch / caption for the pitch video (founder explore feed).';
