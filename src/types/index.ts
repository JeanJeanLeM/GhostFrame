/** Application error shown by the ErrorHandler toast. */
export interface AppError {
  code: string
  message: string
  details?: unknown
}
