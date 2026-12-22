-- Wanneer een speler zijn leger onderweg terugriep (turnBack in functions/lib/game.js), of 0. Zo weten de verdediger en zijn clan
-- dat een aanval afgeblazen werd (melding in het spel, zie applyState in main.js), en niet dat ze gewoon voorbij is.
ALTER TABLE marches ADD COLUMN recalled INTEGER NOT NULL DEFAULT 0;
