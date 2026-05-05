import { render, screen } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  global.fetch = jest.fn(() => new Promise(() => {}));
  window.localStorage.clear();
});

afterEach(() => {
  jest.resetAllMocks();
});

test('renders the auth screen', async () => {
  render(<App />);
  expect(await screen.findByText(/Welcome back! Sign in to continue tracking\./i)).toBeInTheDocument();
});
