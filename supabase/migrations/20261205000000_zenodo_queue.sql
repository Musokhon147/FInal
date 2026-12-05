-- Bulk imports put articles "queued" for a Zenodo DOI; one background run at a time works through
-- them. doi_queue_until is that run's lock: set while a run is busy, cleared when it ends, and it
-- simply runs out if a run is cut off, so the next run can take over.
alter table public.journals add column if not exists doi_queue_until timestamptz;
