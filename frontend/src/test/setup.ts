import '@testing-library/jest-dom'
/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, afterAll, vi } from 'vitest'

beforeAll(() => {
  globalThis.fetch = vi.fn()
})

afterEach(() => {
  vi.restoreAllMocks()
})

afterAll(() => {
  vi.restoreAllMocks()
})