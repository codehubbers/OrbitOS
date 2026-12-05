/**
 * @fileoverview A small in-memory stand-in for a mongoose model, for API
 * route tests that should not need a database.
 *
 * It supports only what the routes use: equality, null and $in filters,
 * find/findOne with sort/limit/select/lean, create, countDocuments, exists,
 * findOneAndDelete, deleteMany and bulkWrite(updateOne + $set). Any other
 * operator throws, so a filter built from untrusted input (such as
 * {"$ne": null}) fails the test instead of silently matching.
 *
 * Known gaps compared with real mongoose: save() does not run schema
 * validation (the model tests cover the schema), ids stay plain strings
 * (no ObjectId casting) and select() returns whole documents.
 */

const isPlainObject = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !(value instanceof Date) &&
  !Array.isArray(value);

function matchesCondition(value, condition) {
  if (condition === null) return value === null || value === undefined;
  if (isPlainObject(condition)) {
    const keys = Object.keys(condition);
    if (keys.length === 1 && Array.isArray(condition.$in)) {
      return condition.$in.map(String).includes(String(value));
    }
    throw new Error(
      `memoryModel: unsupported condition ${JSON.stringify(condition)}`,
    );
  }
  return (
    value !== null && value !== undefined && String(value) === String(condition)
  );
}

const matches = (doc, filter = {}) =>
  Object.entries(filter).every(([key, condition]) =>
    matchesCondition(doc[key], condition),
  );

const sortKey = (value) => {
  if (value === null || value === undefined) return -Infinity;
  return value instanceof Date ? value.getTime() : value;
};

function sortDocs(docs, spec) {
  const fields = Object.entries(spec);
  return [...docs].sort((a, b) => {
    for (const [field, direction] of fields) {
      const x = sortKey(a[field]);
      const y = sortKey(b[field]);
      if (x < y) return -direction;
      if (x > y) return direction;
    }
    return 0;
  });
}

const plain = (doc) => {
  if (!doc) return null;
  const { save, ...fields } = doc;
  return { ...fields };
};

/** A thenable query that supports .sort(), .limit(), .select(), .lean(). */
function makeQuery(run) {
  const state = { sort: null, limit: null, lean: false };
  const query = {
    sort(spec) {
      state.sort = spec;
      return query;
    },
    limit(count) {
      state.limit = count;
      return query;
    },
    select() {
      return query;
    },
    lean() {
      state.lean = true;
      return query;
    },
    then(resolve, reject) {
      return Promise.resolve()
        .then(() => run(state))
        .then(resolve, reject);
    },
  };
  return query;
}

/**
 * @param {object} [options]
 * @param {object} [options.defaults] - field defaults applied on insert.
 * @param {string} [options.idPrefix] - one hex digit that keeps the ids of
 *   different models apart.
 */
function createMemoryModel({ defaults = {}, idPrefix = '0' } = {}) {
  const store = [];
  let nextId = 1;

  const pick = (filter, state) => {
    let docs = store.filter((doc) => matches(doc, filter));
    if (state.sort) docs = sortDocs(docs, state.sort);
    if (state.limit) docs = docs.slice(0, state.limit);
    return docs.map((doc) => (state.lean ? plain(doc) : doc));
  };

  const remove = (doc) => store.splice(store.indexOf(doc), 1);

  const Model = {
    __store: store,
    __reset() {
      store.length = 0;
      nextId = 1;
    },
    __insert(fields) {
      const now = new Date(Date.now() + nextId);
      const doc = {
        _id: `${idPrefix}${String(nextId++).padStart(23, '0')}`,
        ...defaults,
        createdAt: now,
        updatedAt: now,
        ...fields,
      };
      doc.save = jest.fn(async () => doc);
      store.push(doc);
      return doc;
    },
    create: jest.fn(async (fields) => plain(Model.__insert(fields))),
    find: jest.fn((filter) => makeQuery((state) => pick(filter, state))),
    findOne: jest.fn((filter) =>
      makeQuery((state) => pick(filter, state)[0] || null),
    ),
    countDocuments: jest.fn(
      async (filter) => store.filter((d) => matches(d, filter)).length,
    ),
    exists: jest.fn(async (filter) => {
      const doc = store.find((d) => matches(d, filter));
      return doc ? { _id: doc._id } : null;
    }),
    findOneAndDelete: jest.fn(async (filter) => {
      const doc = store.find((d) => matches(d, filter));
      if (!doc) return null;
      remove(doc);
      return plain(doc);
    }),
    deleteMany: jest.fn(async (filter) => {
      const doomed = store.filter((d) => matches(d, filter));
      doomed.forEach(remove);
      return { deletedCount: doomed.length };
    }),
    bulkWrite: jest.fn(async (operations) => {
      let modifiedCount = 0;
      for (const { updateOne } of operations) {
        const doc = store.find((d) => matches(d, updateOne.filter));
        if (doc) {
          Object.assign(doc, updateOne.update.$set);
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    }),
  };
  return Model;
}

module.exports = { createMemoryModel };
