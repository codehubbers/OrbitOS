import { act, renderHook } from '@testing-library/react';
import useWeather from '@/hooks/useWeather';

const mockAuth = { user: null, isLoading: true, refreshUser: jest.fn() };
jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

it('keeps the city picked last when the replies arrive out of order', async () => {
  const replies = [];
  global.fetch = jest.fn(() => new Promise((resolve) => replies.push(resolve)));
  const answer = (index, city) =>
    act(async () => replies[index]({ ok: true, json: async () => ({ city }) }));

  const { result } = renderHook(() => useWeather());
  act(() => result.current.selectLocation({ name: 'Slow', latitude: 1 }));
  act(() => result.current.selectLocation({ name: 'Fast', latitude: 2 }));

  await answer(1, 'Fast');
  expect(result.current.loading).toBe(false);
  await answer(0, 'Slow');
  expect(result.current.location.name).toBe('Fast');
  expect(result.current.forecast).toEqual({ city: 'Fast' });
});
