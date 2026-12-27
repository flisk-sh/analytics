-- Flisk Ads moved from ads.flisk.si to partners.flisk.si on 2026-12-27 (flisk-sh/ads docs/adr/0014). Visits of a domain that is not
-- in the list are dropped, so the new address is added for whoever owns the old one. Records of the old address stay under it.
INSERT OR IGNORE INTO sites (domain, owner, created, project_id) SELECT 'partners.flisk.si', owner, 1798401600000, project_id FROM sites WHERE domain = 'ads.flisk.si';
