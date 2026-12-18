import mongoose from 'mongoose';

const { Types } = mongoose;

const OBJECT_ID_HEX_PATTERN = /^[0-9a-fA-F]{24}$/;
const TIME_24H_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const TIME_12H_PATTERN = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i;
const BULK_BATCH_SIZE = 500;
const MAX_REPORTED_ISSUES = 20;
const MENTOR_PROFILES_COLLECTION = 'mentorprofiles';
const MENTOR_PROFILES_ARCHIVE_COLLECTION = 'mentorprofiles_archive';
const UNIQUE_USER_ID_INDEX_NAME = 'user_id_1';

function printUsage() {
  console.log(`Usage: node scripts/migrations/normalize-mentor-profiles.mjs --db <databaseName> [--uri <mongoUri>] [--apply]

Normalizes mentor profile user_id values to ObjectId, resolves duplicate profiles,
normalizes 12-hour operating hours to HH:mm, and ensures the unique user_id index.
Dry-run by default; pass --apply to write changes.`);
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

function normalizeUserId(rawUserId) {
  if (isObjectId(rawUserId)) {
    return rawUserId;
  }
  if (typeof rawUserId === 'string' && OBJECT_ID_HEX_PATTERN.test(rawUserId)) {
    return new Types.ObjectId(rawUserId);
  }
  return null;
}

function to24Hour(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (TIME_24H_PATTERN.test(trimmed)) {
    return trimmed;
  }

  const match = TIME_12H_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }

  const hour = Number(match[1]);
  const minute = Number(match[2] ?? '0');
  const meridiem = match[3].toUpperCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    return null;
  }

  let normalizedHour = hour % 12;
  if (meridiem === 'PM') {
    normalizedHour += 12;
  }

  return `${String(normalizedHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function getUpdatedTimestamp(doc) {
  const candidate = doc.updated_at ?? doc.updatedAt ?? doc.created_at ?? doc.createdAt;
  const timestamp = candidate instanceof Date
    ? candidate.getTime()
    : Date.parse(String(candidate ?? ''));
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function chooseKeeper(profiles) {
  return [...profiles].sort((left, right) => {
    const timestampDelta = getUpdatedTimestamp(right) - getUpdatedTimestamp(left);
    if (timestampDelta !== 0) {
      return timestampDelta;
    }
    return String(right._id).localeCompare(String(left._id));
  })[0];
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
    const collection = db.collection(MENTOR_PROFILES_COLLECTION);
    const archiveCollection = db.collection(MENTOR_PROFILES_ARCHIVE_COLLECTION);
    const collectionExists = (
      await db.listCollections({ name: MENTOR_PROFILES_COLLECTION }).toArray()
    ).length > 0;
    const profiles = await collection.find({}).toArray();

    const invalidUserIds = [];
    let invalidUserIdCount = 0;
    const invalidOperatingHours = [];
    let invalidOperatingHoursCount = 0;
    const duplicateEntries = [];
    const groups = new Map();

    for (const profile of profiles) {
      const normalizedUserId = normalizeUserId(profile.user_id);
      if (!normalizedUserId) {
        invalidUserIdCount += 1;
        if (invalidUserIds.length < MAX_REPORTED_ISSUES) {
          invalidUserIds.push({
            id: String(profile._id),
            userIdType: typeof profile.user_id,
          });
        }
        continue;
      }

      const key = normalizedUserId.toHexString();
      const group = groups.get(key);
      if (group) {
        group.push(profile);
      } else {
        groups.set(key, [profile]);
      }
    }

    if (invalidUserIdCount > 0) {
      console.log(JSON.stringify({
        script: 'normalize-mentor-profiles',
        mode: options.apply ? 'apply' : 'dry-run',
        dryRun: !options.apply,
        database: options.db,
        scannedProfiles: profiles.length,
        blocked: true,
        reason: 'Invalid or missing user_id values must be resolved before migration can continue.',
        invalidUserIds,
      }, null, 2));
      throw new Error(
        `Found ${invalidUserIdCount} mentor profile(s) with invalid or missing user_id values.`,
      );
    }

    const updateOperations = [];
    let userIdsNormalized = 0;
    let operatingHoursNormalized = 0;

    for (const [userIdHex, group] of groups.entries()) {
      const keeper = chooseKeeper(group);
      const duplicates = group.filter((profile) => String(profile._id) !== String(keeper._id));

      for (const duplicate of duplicates) {
        duplicateEntries.push({
          document: duplicate,
          keptProfileId: keeper._id,
          userId: userIdHex,
        });
      }

      const updateFields = {};
      if (!isObjectId(keeper.user_id)) {
        updateFields.user_id = new Types.ObjectId(userIdHex);
        userIdsNormalized += 1;
      }

      const operatingHours = keeper.operating_hours;
      if (operatingHours && typeof operatingHours === 'object') {
        const normalizedStart = to24Hour(operatingHours.start);
        if (normalizedStart === null) {
          invalidOperatingHoursCount += 1;
          if (invalidOperatingHours.length < MAX_REPORTED_ISSUES) {
            invalidOperatingHours.push({
              id: String(keeper._id),
              field: 'start',
              value: operatingHours.start,
            });
          }
        } else if (normalizedStart !== operatingHours.start) {
          updateFields['operating_hours.start'] = normalizedStart;
          operatingHoursNormalized += 1;
        }

        const normalizedEnd = to24Hour(operatingHours.end);
        if (normalizedEnd === null) {
          invalidOperatingHoursCount += 1;
          if (invalidOperatingHours.length < MAX_REPORTED_ISSUES) {
            invalidOperatingHours.push({
              id: String(keeper._id),
              field: 'end',
              value: operatingHours.end,
            });
          }
        } else if (normalizedEnd !== operatingHours.end) {
          updateFields['operating_hours.end'] = normalizedEnd;
          operatingHoursNormalized += 1;
        }
      }

      if (Object.keys(updateFields).length > 0) {
        updateOperations.push({
          updateOne: {
            filter: { _id: keeper._id },
            update: { $set: updateFields },
          },
        });
      }
    }

    const existingIndexes = collectionExists ? await collection.indexes() : [];
    const hasUniqueUserIdIndex = existingIndexes.some((index) => (
      index.unique === true &&
      index.key?.user_id === 1 &&
      Object.keys(index.key).length === 1
    ));
    let indexAction = hasUniqueUserIdIndex ? 'already_present' : 'would_create';

    if (options.apply) {
      if (duplicateEntries.length > 0) {
        const archiveOperations = duplicateEntries.map((entry) => ({
          replaceOne: {
            filter: { _id: entry.document._id },
            replacement: {
              ...entry.document,
              archived_at: new Date(),
              archive_reason: 'duplicate_user_id',
              kept_profile_id: entry.keptProfileId,
            },
            upsert: true,
          },
        }));
        await bulkWriteInBatches(archiveCollection, archiveOperations);
        await collection.deleteMany({
          _id: { $in: duplicateEntries.map((entry) => entry.document._id) },
        });
      }

      await bulkWriteInBatches(collection, updateOperations);

      if (!hasUniqueUserIdIndex) {
        await collection.createIndex(
          { user_id: 1 },
          { unique: true, name: UNIQUE_USER_ID_INDEX_NAME },
        );
        indexAction = 'created';
      }
    }

    console.log(JSON.stringify({
      script: 'normalize-mentor-profiles',
      mode: options.apply ? 'apply' : 'dry-run',
      dryRun: !options.apply,
      database: options.db,
      scannedProfiles: profiles.length,
      userIdsNormalized,
      operatingHoursNormalized,
      duplicateProfilesArchived: duplicateEntries.length,
      invalidUserIds: invalidUserIdCount,
      invalidOperatingHours: invalidOperatingHoursCount,
      uniqueUserIdIndex: indexAction,
      duplicateSamples: duplicateEntries.slice(0, MAX_REPORTED_ISSUES).map((entry) => ({
        id: String(entry.document._id),
        keptProfileId: String(entry.keptProfileId),
        userId: entry.userId,
      })),
      invalidOperatingHoursSamples: invalidOperatingHours,
    }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
