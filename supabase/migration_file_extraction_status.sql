-- Migration: separate file transfer from document extraction
-- Run this in the Supabase SQL editor.
--
-- Uploading a file and turning it into study text used to be one operation:
-- the upload request ran PDF/DOCX/spreadsheet parsing before the file was
-- even stored, so a slow or failing parser made a valid file look like a
-- failed upload. This migration records the extraction stage separately, so
-- the file is saved immediately and its text is prepared afterwards.
--
-- Existing rows were extracted inline, so they default to 'ready'.

alter table public.study_files
  add column if not exists extraction_status text not null default 'ready',
  add column if not exists extraction_error text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'study_files_extraction_status_check'
  ) then
    alter table public.study_files
      add constraint study_files_extraction_status_check
      check (extraction_status in ('pending', 'processing', 'ready', 'failed'));
  end if;
end;
$$;

create index if not exists study_files_extraction_status_idx
  on public.study_files (user_id, extraction_status);
