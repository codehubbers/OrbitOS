import { render, screen } from '@testing-library/react';
import DynamicApp from '@/components/DynamicApp';

it('says the download failed instead of running the 404 page', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 404,
    text: async () => '404: Not Found',
  });
  render(<DynamicApp appId="gone" />);
  expect(
    await screen.findByText("Error: Couldn't download the app (404)"),
  ).toBeInTheDocument();
});

it('renders the app it downloaded', async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    text: async () =>
      "function App() { return React.createElement('p', null, 'hello'); }",
  });
  render(<DynamicApp appId="hello" />);
  expect(await screen.findByText('hello')).toBeInTheDocument();
});
