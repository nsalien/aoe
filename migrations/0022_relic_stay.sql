-- Een relikwie die in een monument aankomt (verplaatst, verdiend of gestolen), blijft daar eerst HILL.relicStayMs (24 uur)
-- voor ze opnieuw verplaatst kan worden. stored_at = wanneer ze in het monument aankwam.
ALTER TABLE relics ADD COLUMN stored_at INTEGER;
-- relikwieën die er al liggen: vanaf hun laatste aankomst (wie net verplaatst werd, wacht dus ook)
UPDATE relics SET stored_at = arrive_at WHERE status IN ('stored', 'prep') AND arrive_at IS NOT NULL;
