-- Corrects the spelling of the event name. Run once, in the Supabase SQL editor. Safe to run again.
update app.settings set event_name = 'CELENCIA 2.0' where only_row;
