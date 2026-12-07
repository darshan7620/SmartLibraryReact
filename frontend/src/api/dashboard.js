import * as dashboardService from '../services/dashboardService.js'
import { toApiError } from '../lib/errors.js'

/**
 * Dashboard adapter.
 *
 * Preserves the existing export name and response shape expected by
 * AdminOverviewPage, but computes stats locally from Local Storage.
 */

async function run(path, action) {
  try {
    return await action()
  } catch (error) {
    throw toApiError(error, path)
  }
}

/** GET /dashboard/stats (librarian/admin) - aggregate figures for the dashboard. */
export async function getDashboardStats() {
  return run('/api/v1/dashboard/stats', () => dashboardService.getDashboardStats())
}
