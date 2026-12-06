// High scores (#91): per-user localStorage persistence, high/low semantics,
// corrupt-data tolerance.
import { loadScores, recordScore, saveScores } from '@/lib/games/highScores';

beforeEach(() => {
  window.localStorage.clear();
});

describe('loadScores', () => {
  it('returns an empty table when nothing is stored', () => {
    expect(loadScores('u1')).toEqual({});
  });

  it('survives corrupt JSON', () => {
    window.localStorage.setItem('orbitos-games:scores:u1', '{nope');
    expect(loadScores('u1')).toEqual({});
  });
});

describe('recordScore', () => {
  it('keeps the highest value for snake', () => {
    recordScore('u1', 'snake', 5, 'high');
    recordScore('u1', 'snake', 3, 'high');
    expect(loadScores('u1').snake).toBe(5);
    recordScore('u1', 'snake', 9, 'high');
    expect(loadScores('u1').snake).toBe(9);
  });

  it('keeps the lowest value for sweeper', () => {
    recordScore('u1', 'sweeper', 42, 'low');
    recordScore('u1', 'sweeper', 77, 'low');
    expect(loadScores('u1').sweeper).toBe(42);
    recordScore('u1', 'sweeper', 21, 'low');
    expect(loadScores('u1').sweeper).toBe(21);
  });

  it('keeps users apart', () => {
    recordScore('u1', 'snake', 5, 'high');
    recordScore('u2', 'snake', 12, 'high');
    expect(loadScores('u1').snake).toBe(5);
    expect(loadScores('u2').snake).toBe(12);
  });

  it('keeps games apart within one user', () => {
    recordScore('u1', 'snake', 5, 'high');
    recordScore('u1', 'sweeper', 30, 'low');
    expect(loadScores('u1')).toEqual({ snake: 5, sweeper: 30 });
  });
});

describe('saveScores', () => {
  it('round-trips the table', () => {
    saveScores('u1', { snake: 7 });
    expect(loadScores('u1')).toEqual({ snake: 7 });
  });
});
