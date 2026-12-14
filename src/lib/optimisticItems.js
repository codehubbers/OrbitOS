// Optimistic state for one collection of server items (#92), keyed by _id.
//
// For each item it keeps the copy the server last confirmed, plus the patch
// of every request still in flight. What the screen shows is always the
// confirmed copy with the pending patches applied in the order they were
// made. Requests can then finish in any order:
//   - a failure just drops its own patch, so changes that did save stay;
//   - a success updates the confirmed copy and drops its patch, so later
//     changes still in flight stay on top.
// A `null` patch is a pending delete: the item is hidden until it settles.
//
// Each request gets a sequence number when it is sent. A reply is only
// taken as the confirmed copy if no later request has been confirmed
// already, since a later reply reflects later server state. (That ranks
// replies by send order; the server could in theory handle two in the
// other order, which the next load corrects.) `order` is tracked on its own,
// because PUT /api/tasks/order confirms it for many items without
// returning them.
//
// A fresh load can be older than replies that arrive while it is in
// flight, so it only replaces what was confirmed before it was asked for
// (see reset). Deleted items are remembered, so a late reply for one never
// brings it back.

const idOf = (item) => String(item._id);

export function createOptimisticItems() {
  const confirmed = new Map(); // id -> item
  const pending = new Map(); // id -> [{ seq, patch }]
  const docSeq = new Map(); // id -> seq of the reply that set `confirmed`
  const orderSeq = new Map(); // id -> seq that last set confirmed `order`
  // When each was last confirmed or deleted, on the same counter, so a
  // load can tell what changed after it was asked for.
  const docAt = new Map();
  const orderAt = new Map();
  const gone = new Map(); // id -> when it was deleted
  let seq = 0;

  const stamp = () => {
    seq += 1;
    return seq;
  };

  const view = (id) => {
    const base = confirmed.get(id);
    if (!base) return null;
    let item = base;
    for (const { patch } of pending.get(id) || []) {
      if (patch === null) return null;
      item = { ...item, ...patch };
    }
    return item;
  };

  const setOrder = (id, item, requestSeq) => {
    orderSeq.set(id, requestSeq);
    orderAt.set(id, stamp());
    confirmed.set(id, item);
  };

  return {
    /** A fresh sequence number, e.g. for a request that has no patch. */
    stamp,

    /** Records a request's patch (null = delete); returns its sequence. */
    begin(id, patch) {
      const requestSeq = stamp();
      pending.set(id, [...(pending.get(id) || []), { seq: requestSeq, patch }]);
      return requestSeq;
    },

    /** Drops a settled request's patch. Safe to call more than once. */
    end(id, requestSeq) {
      const rest = (pending.get(id) || []).filter((p) => p.seq !== requestSeq);
      if (rest.length) pending.set(id, rest);
      else pending.delete(id);
    },

    /** Takes a server reply as the confirmed copy, unless it is stale. */
    confirm(id, item, requestSeq) {
      if (gone.has(id) || requestSeq < (docSeq.get(id) ?? 0)) return;
      docSeq.set(id, requestSeq);
      docAt.set(id, stamp());
      const current = confirmed.get(id);
      if (current && (orderSeq.get(id) ?? 0) > requestSeq) {
        confirmed.set(id, { ...item, order: current.order });
      } else {
        setOrder(id, item, requestSeq);
      }
    },

    /** Confirms a saved position, unless a later one was confirmed. */
    confirmOrder(id, order, requestSeq) {
      const current = confirmed.get(id);
      if (!current || requestSeq < (orderSeq.get(id) ?? 0)) return;
      setOrder(id, { ...current, order }, requestSeq);
    },

    /** The item no longer exists on the server. */
    forget(id) {
      confirmed.delete(id);
      pending.delete(id);
      docSeq.delete(id);
      orderSeq.delete(id);
      docAt.delete(id);
      orderAt.delete(id);
      gone.set(id, stamp());
    },

    /** Deleted, or being deleted: a 404 for it is expected. */
    removed(id) {
      return (
        gone.has(id) || (pending.get(id) || []).some((p) => p.patch === null)
      );
    },

    /**
     * Takes a fresh load as the confirmed copies. `since` is a stamp taken
     * just before it was requested: anything confirmed or deleted after
     * that is newer than the load and kept. Patches still in flight stay on
     * top either way.
     */
    reset(items, since) {
      const after = (map, id) => (map.get(id) ?? 0) > since;
      const next = new Map();
      items.forEach((item) => {
        const id = idOf(item);
        if (after(gone, id)) return;
        gone.delete(id);
        const current = confirmed.get(id);
        if (current && after(docAt, id)) next.set(id, current);
        else if (current && after(orderAt, id)) {
          next.set(id, { ...item, order: current.order });
        } else next.set(id, item);
      });
      // Created or changed after the load was asked for, so it may lack them.
      confirmed.forEach((item, id) => {
        if (!next.has(id) && after(docAt, id)) next.set(id, item);
      });
      confirmed.clear();
      next.forEach((item, id) => confirmed.set(id, item));
    },

    /** What the screen should show for `id`, or null if hidden/gone. */
    view,

    /** Every visible item. */
    views() {
      return [...confirmed.keys()].map(view).filter(Boolean);
    },
  };
}

/**
 * `items` with the entries for `ids` brought in line with `store`: replaced
 * in place, removed when hidden or gone, or appended when new.
 */
export function syncItems(items, ids, store) {
  let next = items;
  ids.forEach((id) => {
    const item = store.view(id);
    const index = next.findIndex((i) => String(i._id) === id);
    if (!item) {
      if (index !== -1) next = next.filter((_, k) => k !== index);
    } else if (index === -1) {
      next = [...next, item];
    } else if (next[index] !== item) {
      next = next.map((existing, k) => (k === index ? item : existing));
    }
  });
  return next;
}
