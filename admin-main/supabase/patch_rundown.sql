-- PATCH: kolom rundown per event (jadwal per jam). Aman dijalankan ulang.
-- Format isi, satu baris per slot:  Hari | Jam | Acara   contoh:  5 Des | 14:00 | Open gate
alter table public.events add column if not exists rundown text
  check (rundown is null or char_length(rundown) <= 4000);
comment on column public.events.rundown is 'Rundown per jam, satu baris per slot: Hari | Jam | Acara. Hanya dari info resmi penyelenggara.';
