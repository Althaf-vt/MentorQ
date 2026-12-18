import mongoose from 'mongoose';

const USERS_COLLECTION = 'users';
const REFRESH_TOKENS_COLLECTION = 'refreshtokens';
const TOKEN_VERSION_DEFAULT = 0;
const INDEX_DEFINITIONS = [
  {
    key: { token_hash: 1 },
    options: { name: 'token_hash_1', unique: true },
  },
  {
    key: { user_id: 1, revoked_at: 1 },
    options: { name: 'user_id_1_revoked_at_1' },
  },
  {
    key: { expires_at: 1 },
    options: { name: 'expires_at_1', expireAfterSeconds: 0 },
  },
];

function printUsage() {
  console.log(`Usage: node scripts/migrations/backfill-auth-fields.mjs --db <databaseName> [--uri <mongoUri>] [--apply]

Backfills users.token_version with 0 where missing and ensures the refreshtokens
collection and its indexes exist. Dry-run by default; pass --apply to write.`);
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

function sameKeyPattern(existingKey, expectedKey) {
  const existingEntries = Object.entries(existingKey ?? {});
  const expectedEntries = Object.entries(expectedKey);
  if (existingEntries.length !== expectedEntries.length) {
    return false;
  }
  return expectedEntries.every(
    ([field, direction], index) => (
      existingEntries[index][0] === field && existingEntries[index][1] === direction
    ),
  );
}

function indexMatches(index, definition) {
  if (!sameKeyPattern(index.key, definition.key)) {
    return false;
  }
  if (definition.options.unique === true && index.unique !== true) {
    return false;
  }
  if (
    definition.options.expireAfterSeconds !== undefined &&
    index.expireAfterSeconds !== definition.options.expireAfterSeconds
  ) {
    return false;
  }
  return true;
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
    const missingTokenVersionFilter = {
      $or: [{ token_version: { $exists: false } }, { token_version: null }],
    };

    const usersMissingTokenVersion = await usersCollection.countDocuments(
      missingTokenVersionFilter,
    );
    const invalidTokenVersionValues = await usersCollection.countDocuments({
      token_version: { $exists: true, $ne: null, $not: { $type: 'number' } },
    });

    let usersUpdated = 0;
    if (options.apply && usersMissingTokenVersion > 0) {
      const result = await usersCollection.updateMany(
        missingTokenVersionFilter,
        { $set: { token_version: TOKEN_VERSION_DEFAULT } },
      );
      usersUpdated = result.modifiedCount;
    }

    const collectionExists = (
      await db.listCollections({ name: REFRESH_TOKENS_COLLECTION }).toArray()
    ).length > 0;
    if (!collectionExists && options.apply) {
      await db.createCollection(REFRESH_TOKENS_COLLECTION);
    }
    const collectionAction = collectionExists
      ? 'already_exists'
      : (options.apply ? 'created' : 'would_create');

    const refreshTokensCollection = db.collection(REFRESH_TOKENS_COLLECTION);
    const existingIndexes = collectionExists || options.apply
      ? await refreshTokensCollection.indexes()
      : [];
    const indexResults = [];

    for (const definition of INDEX_DEFINITIONS) {
      const matchingIndex = existingIndexes.find((index) => indexMatches(index, definition));
      const alreadyPresent = Boolean(matchingIndex);
      const existingName = matchingIndex?.name ?? definition.options.name;

      if (!options.apply || alreadyPresent) {
        indexResults.push({
          name: existingName,
          action: alreadyPresent ? 'already_present' : 'would_create',
        });
      } else {
        const name = await refreshTokensCollection.createIndex(
          definition.key,
          definition.options,
        );
        indexResults.push({ name, action: 'created' });
      }
    }

    console.log(JSON.stringify({
      script: 'backfill-auth-fields',
      mode: options.apply ? 'apply' : 'dry-run',
      dryRun: !options.apply,
      database: options.db,
      usersMissingTokenVersion,
      usersUpdated,
      invalidTokenVersionValues,
      refreshTokensCollection: collectionAction,
      indexes: indexResults,
    }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
