// Registers @testing-library/jest-dom matchers (toBeDisabled, toHaveValue, ...)
// and augments vitest's `expect` types via the /vitest entry point.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, vi } from 'vitest'

beforeAll(() => {
  globalThis.fetch = vi.fn()
})

afterEach(() => {
  vi.restoreAllMocks()
})