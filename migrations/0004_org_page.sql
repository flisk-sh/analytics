-- The GitHub org page as a site (src/org.js), for whoever owns chat.flisk.si.
INSERT OR IGNORE INTO sites (domain, owner, created) SELECT 'flisk-sh.github', owner, 1797897600000 FROM sites WHERE domain = 'chat.flisk.si';
