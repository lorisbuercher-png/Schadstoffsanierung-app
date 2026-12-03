-- Dateiablage fuer Fotos, PDFs und Unterschriften des digitalen Baustellenordners.
-- Pfad: <organisation_id>/<baustelle>/<datei-id>-<name>. Dateien koennen hochgeladen und gelesen,
-- aber nicht ueberschrieben oder geloescht werden (Nachweis fuer die Suva).
insert into storage.buckets (id, name, public, file_size_limit)
values ('baustellenordner', 'baustellenordner', false, 26214400)
on conflict (id) do nothing;

create policy "Ordner lesen" on storage.objects for select to authenticated using (
  bucket_id = 'baustellenordner'
  and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  and exists(select 1 from public.profile where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter'))
);
create policy "Ordner hochladen" on storage.objects for insert to authenticated with check (
  bucket_id = 'baustellenordner'
  and (storage.foldername(name))[1] = public.meine_organisation_id()::text
  and exists(select 1 from public.profile where id=auth.uid() and aktiv and rolle in ('admin','vorarbeiter'))
);
