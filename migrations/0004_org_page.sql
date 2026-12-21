-- The two GitHub org pages as sites (src/org.js), for whoever owns chat.flisk.si.
INSERT OR IGNORE INTO sites (domain, owner, created) SELECT 'flisk-sh.github', owner, 1797897600000 FROM sites WHERE domain = 'chat.flisk.si';
INSERT OR IGNORE INTO sites (domain, owner, created) SELECT 'flisk-sh.github-private', owner, 1797897600000 FROM sites WHERE domain = 'chat.flisk.si';
