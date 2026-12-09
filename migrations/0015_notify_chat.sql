-- Meldingen bij nieuwe chatberichten (privé, clan en iedereen), per toestel aan/uit (push_subs), standaard aan.
ALTER TABLE push_subs ADD COLUMN n_chat INTEGER NOT NULL DEFAULT 1;
-- Wat nog gemeld moet worden (notifyChats in push.js verstuurt in kleine porties):
--   chat_at = tijdstip van het eerste bericht dat nog niet gemeld werd (NULL = niets)
--   chat_ch = in welke kanalen: 1 = iedereen, 2 = clan, 4 = privé
ALTER TABLE push_subs ADD COLUMN chat_at INTEGER;
ALTER TABLE push_subs ADD COLUMN chat_ch INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS push_subs_chat ON push_subs (chat_at) WHERE chat_at IS NOT NULL;
