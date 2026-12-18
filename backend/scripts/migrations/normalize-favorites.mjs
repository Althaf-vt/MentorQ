import mongoose from 'mongoose';

const { Types } = mongoose;

const OBJECT_ID_HEX_PATTERN = /^[0-9a-fA-F]{24}$/;
const BULK_BATCH_SIZE = 500;
const MAX_REPORTED_ISSUES = 20;
const USERS_COLLECTION = 'users';

function printUsage() {
  console.log(`Usage: node scripts/migrations/normalize-favorites.mjs --db <databaseName> [--uri <mongoUri>] [--apply]

Converts legacy string entries in users.favorite_mentors to ObjectIds, removes
invalid entries, and deduplicates the arrays. Dry-run by default; pass --apply to write.`);
}

function parseArgs(argv) {
  const options = {
    apply: false,
    db: null,
    uri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--apply') {
      options.apply = true;
    } else if (arg === '--dry-run') {
      options.apply = false;
    } else if (arg === '--db' || arg === '--uri') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      if (arg === '--db') {
        options.db = value;
      } else {
        options.uri = value;
      }
      index += 1;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!options.db || !options.db.trim()) {
    throw new Error('Missing required --db <databaseName> argument');
  }

  return options;
}

function isObjectId(value) {
  return value instanceof Types.ObjectId || value?._bsontype === 'ObjectId';
}

async function bulkWriteInBatches(collection, operations) {
  for (let index = 0; index < operations.length; index += BULK_BATCH_SIZE) {
    await collection.bulkWrite(operations.slice(index, index + BULK_BATCH_SIZE), {
      ordered: false,
    });
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  await mongoose.connect(options.uri, {
    dbName: options.db,
    serverSelectionTimeoutMS: 5000,
  });

  try {
    const db = mongoose.connection.db;
    const usersCollection = db.collection(USERS_COLLECTION);
    const cursor = usersCollection.find({
      favorite_mentors: { $exists: true, $ne: null },
    });

    let scannedUsers = 0;
    let modifiedUsers = 0;
    let convertedEntries = 0;
    let deduplicatedEntries = 0;
    let removedInvalidEntries = 0;
    let invalidFieldUsers = 0;
    const invalidEntrySamples = [];
    const operations = [];

    for await (const user of cursor) {
      scannedUsers += 1;
      if (!Array.isArray(user.favorite_mentors)) {
        invalidFieldUsers += 1;
        if (invalidEntrySamples.length < MAX_REPORTED_ISSUES) {
          invalidEntrySamples.push({
            userId: String(user._id),
            issue: 'favorite_mentors is not an array',
          });
        }
        continue;
      }

      const seen = new Set();
      const normalized = [];
      let changed = false;

      for (const entry of user.favorite_mentors) {
        let objectId = null;
        if (isObjectId(entry)) {
          objectId = entry;
        } else if (typeof entry === 'string' && OBJECT_ID_HEX_PATTERN.test(entry)) {
          objectId = new Types.ObjectId(entry);
          convertedEntries += 1;
          changed = true;
        } else {
          removedInvalidEntries += 1;
          changed = true;
          if (invalidEntrySamples.length < MAX_REPORTED_ISSUES) {
            invalidEntrySamples.push({
              userId: String(user._id),
              issue: 'invalid favorite mentor entry removed',
              valueType: typeof entry,
            });
          }
          continue;
        }

        const hex = objectId.toHexString();
        if (seen.has(hex)) {
          deduplicatedEntries += 1;
          changed = true;
          continue;
        }

        seen.add(hex);
        normalized.push(objectId);
      }

      if (changed) {
        modifiedUsers += 1;
        operations.push({
          updateOne: {
            filter: { _id: user._id },
            update: { $set: { favorite_mentors: normalized } },
          },
        });
      }
    }

    if (options.apply) {
      await bulkWriteInBatches(usersCollection, operations);
    }

    console.log(JSON.stringify({
      script: 'normalize-favorites',
      mode: options.apply ? 'apply' : 'dry-run',
      dryRun: !options.apply,
      database: options.db,
      scannedUsers,
      usersModified: modifiedUsers,
      convertedEntries,
      deduplicatedEntries,
      removedInvalidEntries,
      invalidFieldUsers,
      invalidEntrySamples,
    }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
