// Quiet the game's console logging during tests.
import { vi } from 'vitest'

vi.spyOn(console, 'log').mockImplementation(() => {})
vi.spyOn(console, 'warn').mockImplementation(() => {})
