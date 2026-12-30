# Backup and recovery

The database holds everything: records, uploaded files, messages waiting to go out. Back it up and you have the business.

**Daily backup with a restore check**

```bash
npm --prefix server run backup -- --verify
```

It writes a compressed dump to `BACKUP_DIR`, restores it into a scratch database, compares row counts, keeps the last `BACKUP_KEEP` (14), and records the result, which staff see in Platform, Backups. Run it daily from the host's scheduler, and copy the files to another provider. A copy on the same machine isn't a backup. Keep `DATA_ENCRYPTION_KEY` somewhere separate and safe: without it, two-step verification secrets can't be read.

**Restore**

1. Stop the server.
2. Create an empty database.
3. `pg_restore --no-owner --dbname "$NEW_DATABASE_URL" backup-file.dump`
4. Point `DATABASE_URL` at it and start the server.
5. Compare payments since the backup with the provider's dashboard. Orders paid after the backup exist there and not here.

**Practise it** every three months, and write down how long it took. This was tested on a development database, not yet at production size.
